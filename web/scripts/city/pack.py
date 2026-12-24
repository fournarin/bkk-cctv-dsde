"""Packs Bangkok for the browser from Overture Maps, in half metres from ORIGIN: buildings, water, parks, main
roads, city rail lines in service, and the names of stations and main roads.

    python pack.py <folder with building, water, park, road, named and station .parquet> ../../public/live

Writes one city.bin and its index, city.json, which also holds the names. Buildings come most important first (large, tall, central),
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
# Rail lines in service, by the start of their name, with the colour each one wears in the city.
RAIL = {
    "รถไฟฟ้าบีทีเอส สายสุขุมวิท": "#6cc12f", "รถไฟฟ้าบีทีเอส สายสีลม": "#0b8f73", "รถไฟฟ้ามหานคร สายสีน้ำเงิน": "#2b62e3",
    "รถไฟฟ้ามหานคร สายสีม่วง": "#9b4fc4", "รถไฟฟ้ามหานคร สายสีเหลือง": "#f5c400", "รถไฟฟ้ามหานคร สายสีชมพู": "#ee6fa8",
    "รถไฟฟ้าสายสีทอง": "#b8963e", "รถไฟฟ้าเอราวัน": "#c5283d", "รถไฟฟ้าชานเมืองสายสีแดงเข้ม": "#b3202a", "รถไฟฟ้าชานเมืองสายสีแดงอ่อน": "#e2584d",
}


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


def rail(path):
    table, lines = shapes(path)
    box = shapely.box(-REACH, -REACH, REACH, REACH)
    names = table.names.map(lambda n: n["primary"] if n else "").to_numpy()
    built = (table.subtype.eq("rail") & table["class"].ne("unknown")).to_numpy()
    sizes, colours, points = [], [], []
    for number, name in enumerate(RAIL):
        merged = shapely.line_merge(shapely.union_all(shapely.intersection(lines[(names == name) & built], box)))
        for line in getattr(merged, "geoms", [merged]):
            if line.geom_type != "LineString" or line.length < 30:
                continue
            path_points = np.asarray(shapely.simplify(line, 3).coords)
            for start in range(0, len(path_points) - 1, 250):
                piece = path_points[start : start + 251]
                sizes.append(len(piece))
                colours.append(number)
                points.append(piece)
    return np.array(sizes, "u1"), np.array(colours, "u1"), small(np.vstack(points))


def both(names):
    """Thai and English name of a thing on the map."""
    spoken = dict(names["common"]) if names["common"] is not None else {}
    return spoken.get("th", names["primary"]), spoken.get("en", names["primary"])


def named(roads_path, stations_path):
    """Stations at their middle, and each main road once, at the middle of its longest stretch."""
    table, plans = shapes(stations_path)
    stations = {}
    for names, kind, plan in zip(table.names, table["class"], plans):
        if kind == "subway_station" and names and shapely.distance(plan, shapely.Point(0, 0)) < REACH:
            middle = plan.centroid
            stations.setdefault(both(names), [round(middle.x), round(-middle.y)])
    table, lines = shapes(roads_path)
    box = shapely.box(-REACH, -REACH, REACH, REACH)
    groups = {}
    for names, kind, line in zip(table.names, table["class"], lines):
        if names and kind in ("motorway", "trunk", "primary") and line.intersects(box):
            groups.setdefault(both(names), []).append(line)
    roads = []
    for name, parts in groups.items():
        whole = shapely.intersection(shapely.union_all(parts), box)
        merged = shapely.line_merge(whole) if whole.geom_type == "MultiLineString" else whole
        lines = [g for g in getattr(merged, "geoms", [merged]) if g.geom_type == "LineString"]
        if whole.length > 1800 and lines and name[0] != name[1]:
            middle = max(lines, key=lambda g: g.length).interpolate(0.5, normalized=True)
            roads.append((whole.length, [*name, round(middle.x), round(-middle.y)]))
    roads.sort(key=lambda r: -r[0])
    return [[*k, *v] for k, v in stations.items()], [r for _, r in roads[:60]]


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
    rail_size, rail_line, rail_points = rail(source / "named.parquet")
    parts = dict(
        corner=corner, water=water, waterFaces=water_faces, park=park, parkFaces=park_faces, road=road,
        rail=rail_points, railSize=rail_size, railLine=rail_line,
        size=size, height=height, roadSize=road_size, roadWidth=road_width,
    )
    index, blob = {"unit": UNIT, "railColours": list(RAIL.values()), "parts": {}}, b""
    index["stations"], index["roads"] = named(source / "named.parquet", source / "station.parquet")
    for name, array in parts.items():
        blob += b"\0" * (-len(blob) % 4)
        index["parts"][name] = {"at": len(blob), "count": int(array.size), "type": array.dtype.str[1:]}
        blob += array.tobytes()
    (out / "city.bin").write_bytes(blob)
    (out / "city.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")))
    print({k: v["count"] for k, v in index["parts"].items()}, len(blob) // 1024, "KB")
