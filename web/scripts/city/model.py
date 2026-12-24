"""Builds the city model from Overture Maps: every building over 90 m2 and the water, in metres from ORIGIN.

    pip install overturemaps pandas pyarrow shapely mapbox_earcut numpy
    BOX=100.38,13.66,100.66,13.86
    overturemaps download --bbox=$BOX -f geoparquet --type=building -o building.parquet
    overturemaps download --bbox=$BOX -f geoparquet --type=water -o water.parquet
    python model.py building.parquet water.parquet city.npz

About 2% of the buildings have a recorded height or number of floors. The others get an estimate from
the size of their plan, so the skyline is an impression, not a survey.
"""
import sys

import mapbox_earcut
import numpy as np
import pandas as pd
import shapely

ORIGIN = (100.532, 13.757)
METRES = (111320 * np.cos(np.radians(ORIGIN[1])), 110600)
WEST, EAST, SOUTH, NORTH = -9500, 11500, -10500, 11000


def to_metres(lonlat):
    return np.column_stack([(lonlat[:, i] - ORIGIN[i]) * METRES[i] for i in (0, 1)])


def shapes(path, columns=None):
    table = pd.read_parquet(path, columns=columns)
    return table, shapely.transform(shapely.from_wkb(table.geometry.values), to_metres)


def triangles(rings):
    points = np.vstack(rings)
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    return points, mapbox_earcut.triangulate_float64(points, ends).reshape(-1, 3).astype(np.int64)


def buildings(path):
    table, plans = shapes(path, ["height", "num_floors", "geometry"])
    west, south, east, north = shapely.bounds(plans).T
    area = shapely.area(plans)
    keep = (area > 90) & (area < 60000) & (west > WEST) & (east < EAST) & (south > SOUTH) & (north < NORTH)
    known = table.height.fillna(table.num_floors * 3.3).to_numpy()
    spread = np.random.default_rng(4).lognormal(0, 0.22, len(area))
    guess = np.clip(4 + area**0.42 * 0.95 * spread, 5, 45)
    heights = np.where(np.isfinite(known) & (known > 2), known, guess)

    points, faces, count = [], [], 0
    for plan, height in zip(shapely.simplify(plans[keep], 1.5), heights[keep]):
        for part in getattr(plan, "geoms", [plan]):
            if part.geom_type != "Polygon" or part.is_empty:
                continue
            ring = np.asarray(part.exterior.coords)[:-1]
            if len(ring) < 3:
                continue
            if not part.exterior.is_ccw:
                ring = ring[::-1]
            n = len(ring)
            _, roof = triangles([ring])
            i = np.arange(n)
            j = (i + 1) % n
            points += [np.column_stack([ring, np.zeros(n)]), np.column_stack([ring, np.full(n, height)])]
            walls = [np.column_stack([i, j, j + n]), np.column_stack([i, j + n, i + n])]
            faces.append(np.vstack([roof + n, *walls]) + count)
            count += 2 * n
    return np.vstack(points).astype(np.float32), np.vstack(faces).astype(np.int32)


def water(path):
    _, plans = shapes(path)
    areas = np.array([p for p in plans if p.geom_type in ("Polygon", "MultiPolygon")], dtype=object)
    areas = shapely.intersection(shapely.make_valid(areas), shapely.box(-14000, -14000, 14000, 16000))
    whole = shapely.simplify(shapely.unary_union(areas), 4)
    points, faces, count = [], [], 0
    for part in getattr(whole, "geoms", [whole]):
        if part.geom_type != "Polygon" or part.area < 4000:
            continue
        p, f = triangles([np.asarray(r.coords)[:-1] for r in (part.exterior, *part.interiors)])
        points.append(np.column_stack([p, np.full(len(p), 1.5)]))
        faces.append(f + count)
        count += len(p)
    return np.vstack(points).astype(np.float32), np.vstack(faces).astype(np.int32)


if __name__ == "__main__":
    building_file, water_file, target = sys.argv[1:4]
    city, city_faces = buildings(building_file)
    river, river_faces = water(water_file)
    np.savez(target, city=city, city_faces=city_faces, water=river, water_faces=river_faces)
    print(len(city), "building points,", len(river), "water points")
