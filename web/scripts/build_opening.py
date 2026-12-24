"""Build the opening view: 99 cameras through one Tuesday, 25 August 2026.

    python web/scripts/build_opening.py                    # numbers only
    python web/scripts/build_opening.py --frames <folder>  # numbers and picture sheets

<folder> holds <camera_id>/20260825_HHMMSS.jpg from the course image archive. The
originals are not in git. Sheets are published at half the original size (176x144)
or smaller, so faces and number plates cannot be read.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
DAY = pd.Timestamp("2026-08-25")
HOURS = list(range(6, 21))
MORNING, EVENING = [7, 8], [16, 17, 18]
# A camera leans to one rush when it shows at least 10% more vehicles than the other.
LEAN = 1.10
STEPS = list(range(6 * 60 + 10, 20 * 60 + 41, 30))  # 06:10 to 20:40
COLUMNS, SHEET_ROWS = 10, 10


def camera_hours() -> pd.DataFrame:
    frames = pd.read_csv(
        ROOT / "data/processed/yolo26s_finetuned_gpu/image_cv.csv.gz",
        usecols=["camera_id", "image_path", "captured_at", "processing_status", "n_vehicle", "blur_score"],
        parse_dates=["captured_at"],
    )
    index = pd.read_csv(ROOT / "data/raw/image_index.csv.gz", usecols=["image_path", "bytes"])
    frames = frames.merge(index, on="image_path", validate="one_to_one").sort_values(["camera_id", "captured_at"])
    # A stuck camera sends the same file again and again: same size, same sharpness.
    before = frames.groupby("camera_id")[["bytes", "blur_score"]].shift()
    stuck = frames["bytes"].eq(before["bytes"]) & frames["blur_score"].eq(before["blur_score"])
    print("repeated frames left out:", int(stuck.sum()))
    frames = frames.loc[frames["processing_status"].eq("done") & ~stuck]
    frames = frames.assign(time=frames["captured_at"].dt.floor("h"))
    hours = frames.groupby(["camera_id", "time"])["n_vehicle"].agg(["mean", "size"]).reset_index()
    hours = hours.loc[hours["size"].ge(3)]
    hours["hour"], hours["date"] = hours["time"].dt.hour, hours["time"].dt.normalize()
    return hours.loc[hours["hour"].isin(HOURS)]


def evening_to_morning(hours: pd.DataFrame) -> pd.Series:
    """Vehicles in view in the evening rush divided by the morning rush.

    Both rushes come from the same camera, so its view and any choice of "normal" cancel out.
    """
    table = hours.groupby(["camera_id", "hour"])["mean"].mean().unstack().reindex(columns=HOURS)
    return table[EVENING].mean(axis=1) / table[MORNING].mean(axis=1)


def split(ratio: pd.Series, threshold: float) -> pd.Series:
    return pd.Series(np.select([ratio.le(1 / threshold), ratio.ge(threshold)], ["morning", "evening"], "even"), index=ratio.index)


def same_way(weekdays: pd.DataFrame) -> dict:
    """How many cameras lean the same way on every weekday that has both rushes."""
    days = {}
    for day, hours in weekdays.groupby("date"):
        days[str(day.date())] = evening_to_morning(hours).dropna().gt(1)
    table = pd.DataFrame(days).dropna().astype(bool)
    agree = table.all(axis=1) | ~table.any(axis=1)
    return {"days": len(days), "cameras": int(agree.sum()), "chance": round(len(table) / 2 ** (len(days) - 1))}


def broken_frames() -> set[str]:
    quality = pd.read_csv(ROOT / "data/processed/image_quality.csv.gz")
    bad = quality[["is_blank", "is_corrupted", "is_garbled"]].any(axis=1)
    parts = quality.loc[bad, "image_path"].str.extract(r"^(\d+)/.*_(\d{8}_\d{6})\.jpg$")
    return set(parts[0] + "/" + parts[1])


def half_decoded(tile: np.ndarray) -> bool:
    """True when the last rows are the flat green or grey of a cut-off JPEG."""
    foot = tile[-6:].astype(int)
    green = (foot[..., 1] - foot[..., [0, 2]].max(axis=2) > 90).mean()
    return green > 0.5 or tile.std() < 8 or np.ptp(tile[-10:], axis=1).max() < 6


def sheets(folder: Path, ids: list[int]) -> None:
    from PIL import Image

    out = WEB / "public/day"
    out.mkdir(parents=True, exist_ok=True)
    late, broken = [], broken_frames()
    for step, minute in enumerate(STEPS):
        big = Image.new("RGB", (176 * COLUMNS, 144 * SHEET_ROWS))
        for slot, camera in enumerate(ids):
            files = {}
            for path in (folder / str(camera)).glob("20260825_*.jpg"):
                if f"{camera}/{path.stem}" in broken:
                    continue
                stamp = path.stem[-6:]
                files[int(stamp[:2]) * 60 + int(stamp[2:4]) + int(stamp[4:]) / 60] = path
            for taken in sorted(files, key=lambda value: abs(value - minute)):
                try:
                    with Image.open(files[taken]) as source:
                        tile = source.convert("RGB").resize((176, 144), Image.LANCZOS)
                except OSError:
                    continue
                if not half_decoded(np.asarray(tile)):
                    break
            if abs(taken - minute) > 12:
                late.append((camera, minute, round(taken - minute)))
            big.paste(tile, (slot % COLUMNS * 176, slot // COLUMNS * 144))
        big.save(out / f"{step:02d}.webp", quality=62, method=6)
        big.resize((96 * COLUMNS, 79 * SHEET_ROWS), Image.LANCZOS).save(out / f"{step:02d}-s.webp", quality=60, method=6)
    print("frames more than 12 minutes from their step:", late)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--frames", type=Path)
    args = parser.parse_args()

    hours = camera_hours()
    # Thursday 27 August has almost no frames from 07:00 to 08:59, so it cannot compare the two rushes.
    weekdays = hours.loc[hours["date"].dt.dayofweek.lt(5) & hours["date"].ne("2026-08-27")]
    ratio = evening_to_morning(weekdays)
    groups = split(ratio, LEAN)
    shown = weekdays.loc[weekdays["date"].eq(DAY)].pivot(index="camera_id", columns="hour", values="mean")
    shown = shown.reindex(index=ratio.index, columns=HOURS)
    assert len(shown) == 99
    print("hours without new frames on the day:", {int(i): int(n) for i, n in shown.isna().sum(axis=1).items() if n})
    names = pd.read_csv(WEB / "scripts/names.csv").set_index("id")
    places = pd.read_csv(ROOT / "data/external/cameras.csv").set_index("camera_id")
    assert set(names.index) == set(shown.index)

    ids = sorted(int(i) for i in shown.index)
    cameras = [{
        "id": i, "th": names.th[i], "en": names.en[i],
        "lat": round(float(places.lat[i]), 5), "lon": round(float(places.lon[i]), 5),
        "group": groups[i], "ratio": round(float(ratio[i]), 3),
        "hours": [None if np.isnan(v) else round(float(v), 1) for v in shown.loc[i]],
        "mean": round(float(shown.loc[i].mean()), 2),
    } for i in ids]
    def count(threshold: float) -> dict[str, int]:
        return {name: int(split(ratio, threshold).eq(name).sum()) for name in ["morning", "even", "evening"]}

    # How far the one day on the wall agrees with the groups.
    alone = evening_to_morning(weekdays.loc[weekdays["date"].eq(DAY)]).dropna()
    today = split(alone, LEAN)
    leaning = groups.reindex(alone.index)
    the_day = {
        "differ": int(today.ne(leaning).sum()),
        "opposite": int((today.ne(leaning) & today.ne("even") & leaning.ne("even")).sum()),
        "missing": len(groups) - len(alone),
    }

    data = {
        "date": str(DAY.date()), "hours": HOURS, "steps": STEPS, "sheet": [COLUMNS, SHEET_ROWS],
        "lean": LEAN, "counts": count(LEAN), "sensitivity": {f"{t:.2f}": count(t) for t in [1.05, 1.10, 1.15, 1.20]},
        "sameWay": same_way(weekdays), "theDay": the_day, "cameras": cameras,
    }
    (WEB / "src/data/opening.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(json.dumps(data["sensitivity"]), json.dumps(data["sameWay"]), json.dumps(the_day), sep="\n")
    if args.frames:
        sheets(args.frames, ids)


if __name__ == "__main__":
    main()
