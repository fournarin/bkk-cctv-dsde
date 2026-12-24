"""Packs Bangkok for the browser: buildings, water, parks and main roads from Overture Maps, in half metres from ORIGIN.

    python pack.py <folder with building, water, park and road .parquet> ../../public/live

Writes one city.bin and its index, city.json. Buildings come most important first (large, tall, central),
so a phone can stop early. About 2% have a recorded height or number of floors; the rest are estimated
from the size of their plan.
"""
import json
import sys
from pathlib import Path

import mapbox_earcut
import numpy as np
import pandas as pd
import shapely

ORIGIN = (100.532, 13.757)
METRES = (111320 * np.cos(np.radians(ORIGIN[1])), 110600)
UNIT = 0.5
REACH = 11500
BUILDINGS = 130_000
STRETCH = 1.6  # taller than life, so that the skyline reads from far above
ROAD = {"motorway": 22, "trunk": 20, "primary": 16, "secondary": 11, "tertiary": 7}


def shapes(path, columns=None):
    table = pd.read_parquet(path, columns=columns)
    plans = shapely.from_wkb(table.geometry.values)
    return table, shapely.transform(plans, lambda c: np.column_stack([(c[:, i] - ORIGIN[i]) * METRES[i] for i in (0, 1)]))


def polygons(shape):
    return [p for p in getattr(shape, "geoms", [shape]) if p.geom_type == "Polygon" and not p.is_empty]


def small(points):
    return np.round(np.asarray(points) / UNIT).clip(-32767, 32767).astype("<i2")


def buildings(path):
    table, plans = shapes(path, ["height", "num_floors", "geometry"])
    area = shapely.area(plans)
    centre = shapely.centroid(plans)
    away = np.hypot(shapely.get_x(centre), shapely.get_y(centre))
    known = table.height.fillna(table.num_floors * 3.3).to_numpy()
    spread = np.random.default_rng(4).lognormal(0, 0.22, len(area))
    guess = np.clip(4 + area**0.42 * 0.95 * spread, 5, 45)
    height = np.where(np.isfinite(known) & (known > 2), known, guess)
    keep = (area > 70) & (area < 60000) & (away < REACH)
    rank = np.where(keep, area * np.sqrt(height) * np.exp(-((away / 6500) ** 2)), 0)
    best = np.argsort(-rank)[:BUILDINGS]
    sizes, heights, corners = [], [], []
    for plan, h in zip(shapely.simplify(plans[best], 2.5), height[best]):
        for part in polygons(plan):
            ring = np.asarray(shapely.orient_polygons(part).exterior.coords)[:-1]
            if 3 <= len(ring) < 256:
                sizes.append(len(ring))
                heights.append(min(h * STRETCH, 510) / 2)
                corners.append(ring)
    return np.array(sizes, "u1"), np.array(heights).round().astype("u1"), small(np.vstack(corners))


def flat(path, least, tolerance, pick=None):
    table, plans = shapes(path)
    if pick:
        plans = plans[pick(table).to_numpy()]
    box = shapely.box(-REACH, -REACH, REACH, REACH)
    areas = np.array([p for p in plans if p.geom_type in ("Polygon", "MultiPolygon")], dtype=object)
    whole = shapely.simplify(shapely.unary_union(shapely.intersection(shapely.make_valid(areas), box)), tolerance)
    points, faces, count = [], [], 0
    for part in polygons(whole):
        if part.area < least:
            continue
        rings = [np.asarray(r.coords)[:-1] for r in (part.exterior, *part.interiors)]
        flat_points = np.vstack(rings)
        ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
        faces.append(mapbox_earcut.triangulate_float64(flat_points, ends).astype(np.int64) + count)
        points.append(flat_points)
        count += len(flat_points)
    return small(np.vstack(points)), np.concatenate(faces).astype("<u4")


def roads(path):
    table, lines = shapes(path)
    box = shapely.box(-REACH, -REACH, REACH, REACH)
    sizes, widths, points = [], [], []
    for kind, width in ROAD.items():
        merged = shapely.line_merge(shapely.union_all(shapely.intersection(lines[table["class"].eq(kind).to_numpy()], box)))
        for line in getattr(merged, "geoms", [merged]):
            if line.geom_type != "LineString" or line.length < 40:
                continue
            path_points = np.asarray(shapely.segmentize(shapely.simplify(line, 3), 160).coords)
            for start in range(0, len(path_points) - 1, 250):
                piece = path_points[start : start + 251]
                sizes.append(len(piece))
                widths.append(width)
                points.append(piece)
    return np.array(sizes, "u1"), np.array(widths, "u1"), small(np.vstack(points))


if __name__ == "__main__":
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    size, height, corner = buildings(source / "building.parquet")
    water, water_faces = flat(source / "water.parquet", 3000, 4)
    green = lambda t: t["class"].isin(["park", "orchard", "recreation_ground", "golf_course"])
    park, park_faces = flat(source / "park.parquet", 4000, 4, green)
    road_size, road_width, road = roads(source / "road.parquet")
    parts = dict(
        corner=corner, water=water, waterFaces=water_faces, park=park, parkFaces=park_faces, road=road,
        size=size, height=height, roadSize=road_size, roadWidth=road_width,
    )
    index, blob = {"unit": UNIT, "parts": {}}, b""
    for name, array in parts.items():
        blob += b"\0" * (-len(blob) % 4)
        index["parts"][name] = {"at": len(blob), "count": int(array.size), "type": array.dtype.str[1:]}
        blob += array.tobytes()
    (out / "city.bin").write_bytes(blob)
    (out / "city.json").write_text(json.dumps(index, separators=(",", ":")))
    print({k: v["count"] for k, v in index["parts"].items()}, len(blob) // 1024, "KB")
