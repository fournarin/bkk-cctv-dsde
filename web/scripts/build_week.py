"""Everything the camera page shows for one week: hour by hour figures, unusual hours, weather, reports, picture sheets.

    python web/scripts/build_week.py                        # numbers, to src/data/week.json
    python web/scripts/build_week.py --picks picks.json     # also lists the picture to show for each hour
    python web/scripts/build_week.py --sheets <archive.zip> --picks picks.json --out <folder>

The last step needs only Pillow and numpy, and reads the course image archive (not in git). It writes one sheet a
camera: seven days down, fifteen hours across, at half the original size so faces and number plates cannot be read.
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np

HOURS = list(range(6, 21))
DAYS = [f"2026-08-{d}" for d in range(25, 32)]
ROOT = Path(__file__).resolve().parents[2]
TILE = (176, 144)

# Cameras checked by hand that should show no road. 414 looks at the street
# under Memorial Bridge, and the name and coordinates of 1188 disagree. An
# empty road in names.csv alone would fall back to the nearest mapped road.
NO_ROAD = {414, 1188}


def frames():
    import pandas as pd

    table = pd.read_csv(
        ROOT / "data/processed/yolo26s_finetuned_gpu/image_cv.csv.gz",
        usecols=["camera_id", "image_path", "captured_at", "processing_status", "n_vehicle", "blur_score"], parse_dates=["captured_at"],
    )
    index = pd.read_csv(ROOT / "data/raw/image_index.csv.gz", usecols=["image_path", "bytes"])
    quality = pd.read_csv(ROOT / "data/processed/image_quality.csv.gz", usecols=["image_path", "is_blank", "is_corrupted", "is_garbled"])
    table = table.merge(index, on="image_path", validate="one_to_one").merge(quality, on="image_path", how="left")
    table = table.sort_values(["camera_id", "captured_at"])
    before = table.groupby("camera_id")[["bytes", "blur_score"]].shift()
    table["stuck"] = table["bytes"].eq(before["bytes"]) & table["blur_score"].eq(before["blur_score"])
    table["broken"] = table[["is_blank", "is_corrupted", "is_garbled"]].eq(True).any(axis=1)
    table["usable"] = table["processing_status"].eq("done") & ~table["stuck"] & ~table["broken"]
    table["day"], table["hour"] = table["captured_at"].dt.strftime("%Y-%m-%d"), table["captured_at"].dt.hour
    return table.loc[table["hour"].isin(HOURS)]


def unusual(hours):
    """Weekday hours far from the same hour on the other weekdays.

    All four must hold: outside everything seen on the other days, at least half as much again (or half as much),
    at least four vehicles apart, and more than three standard errors apart. At least three other days are needed.
    """
    import pandas as pd

    found = []
    working = hours.loc[pd.to_datetime(hours["day"]).dt.dayofweek.lt(5)]
    tested = 0
    for (camera, hour), group in working.groupby(["camera_id", "hour"]):
        for row in group.itertuples():
            others = group.loc[group["day"].ne(row.day), "mean"]
            if len(others) < 3:
                continue
            tested += 1
            usual = others.mean()
            error = max(0.5, float(np.sqrt(row.var / row.size + others.var() / len(others))))
            gap = row.mean - usual
            outside = row.mean > others.max() or row.mean < others.min()
            if outside and abs(gap) >= 4 and abs(gap) / error > 3 and (row.mean >= 1.5 * usual or row.mean <= 0.5 * usual):
                found.append([int(camera), DAYS.index(row.day), hour, round(row.mean, 1), round(usual, 1)])
    print(len(found), "unusual hours out of", tested, "tested")
    return found, tested


def agrees(name, road):
    """False when a place is already named after another road: at a junction the nearest road may be the one crossing it."""
    said = re.search(r"ถนน(\S+)", name)
    road = road.removeprefix("ถนน")
    return not said or road in name or (said[1].endswith("ฯ") and road.startswith(said[1][:-1]))


def numbers():
    import pandas as pd

    table = frames()
    good = table.loc[table["usable"]]
    hours = good.groupby(["camera_id", "day", "hour"])["n_vehicle"].agg(["mean", "var", "size"]).reset_index()
    hours["size"] = hours["size"].astype(int)
    hours = hours.loc[hours["size"].ge(3)]
    odd, tested = unusual(hours)
    run = json.loads((ROOT / "data/processed/yolo26s_finetuned_gpu/run.json").read_text())
    weather = pd.read_csv(ROOT / "data/external/weather_hourly.csv", usecols=["camera_id", "time", "precipitation"], parse_dates=["time"])
    # Open-Meteo stamps rain at the end of the hour it fell in.
    weather["time"] -= pd.Timedelta(hours=1)
    weather["day"], weather["hour"] = weather["time"].dt.strftime("%Y-%m-%d"), weather["time"].dt.hour
    reports = pd.read_csv(ROOT / "data/external/osm_camera_features.csv").set_index("camera_id")
    names_table = pd.read_csv(ROOT / "web/scripts/names.csv").set_index("id")
    names = names_table["th"]
    cameras = {}
    for camera, own in table.groupby("camera_id"):
        cells = hours.loc[hours["camera_id"].eq(camera)].set_index(["day", "hour"])["mean"]
        rain = weather.loc[weather["camera_id"].eq(camera)].set_index(["day", "hour"])["precipitation"]
        area = run["rois"].get(str(camera), {}).get("polygon", [])
        near = reports.loc[camera] if camera in reports.index else None
        # The nearest road on the map is sometimes the expressway overhead, not the street in the picture.
        named = near is not None and pd.notna(near["road_name"]) and not re.match("ทางพิเศษ|ทางยกระดับ|สะพาน", near["road_name"]) and agrees(names[camera], near["road_name"])
        override = names_table.loc[camera] if camera in names_table.index else None
        has_override = override is not None and pd.notna(override["road_en"])
        cameras[int(camera)] = {
            "week": [[None if (d, h) not in cells.index else round(float(cells[d, h]), 1) for h in HOURS] for d in DAYS],
            "rain": [[round(float(rain.get((d, h), 0)), 1) for h in HOURS] for d in DAYS],
            "sent": int(len(own)), "stuck": int(own["stuck"].sum()), "failed": int((~own["usable"] & ~own["stuck"]).sum()),
            "area": [[round(x, 3), round(y, 3)] for x, y in area],
            "road": [override["road_th"], override["road_en"], None] if has_override else None if camera in NO_ROAD or not named else [near["road_name"], near["road_name_en"], int(near["road_lanes"]) if pd.notna(near["road_lanes"]) else None],
            "reports": None if near is None else [int(near[f"traffy_week_{k}_500m"]) for k in ("traffic", "flood", "road")],
        }
    return {"days": DAYS, "tested": tested, "unusual": odd, "cameras": cameras}


def picks():
    """For each hour the three pictures whose count is nearest to the average of the hour, best first."""
    table = frames()
    table = table.loc[table["usable"]].copy()
    table["off"] = (table["n_vehicle"] - table.groupby(["camera_id", "day", "hour"])["n_vehicle"].transform("mean")).abs()
    chosen = {}
    for (camera, day, hour), group in table.sort_values("off").groupby(["camera_id", "day", "hour"]):
        slot = DAYS.index(day) * len(HOURS) + hour - HOURS[0]
        chosen.setdefault(str(camera), {})[slot] = [p.rsplit("_", 2)[1] + "_" + p.rsplit("_", 1)[1][:6] for p in group["image_path"].head(3)]
    return chosen


def sheets(archive: Path, chosen: dict, out: Path):
    import io
    import zipfile

    from PIL import Image

    out.mkdir(parents=True, exist_ok=True)
    pack = zipfile.ZipFile(archive)
    where = {}
    for name in pack.namelist():
        if name.endswith(".jpg"):
            parts = name.split("/")
            where[parts[-2], name[-19:-4]] = name
    for camera, slots in chosen.items():
        if (out / f"{camera}.webp").exists():
            continue
        sheet = Image.new("RGB", (TILE[0] * len(HOURS), TILE[1] * len(DAYS)), (28, 30, 36))
        for slot, stamps in slots.items():
            for stamp in stamps:
                try:
                    tile = Image.open(io.BytesIO(pack.read(where[camera, stamp]))).convert("RGB").resize(TILE, Image.LANCZOS)
                except (KeyError, OSError):
                    continue
                foot = np.asarray(tile)[-6:].astype(int)
                if (foot[..., 1] - foot[..., [0, 2]].max(axis=2) > 90).mean() < 0.5:
                    break
            else:
                continue
            sheet.paste(tile, (int(slot) % len(HOURS) * TILE[0], int(slot) // len(HOURS) * TILE[1]))
        sheet.save(out / f"{camera}.webp", quality=60, method=4)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--picks", type=Path)
    parser.add_argument("--sheets", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.sheets:
        sheets(args.sheets, json.loads(args.picks.read_text()), args.out)
    else:
        (ROOT / "web/src/data/week.json").write_text(json.dumps(numbers(), ensure_ascii=False, separators=(",", ":")))
        if args.picks:
            args.picks.write_text(json.dumps(picks(), separators=(",", ":")))
