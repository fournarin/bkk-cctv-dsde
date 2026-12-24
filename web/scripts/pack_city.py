"""Packs the rendered city for the web: pictures, camera and the colour of the air.

    python3 scripts/pack_city.py <folder with wide/ and tall/>
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image

WEB = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
out = WEB / "public/city"
out.mkdir(parents=True, exist_ok=True)
SHAPES = ["wide", "tall"]
minutes = sorted(set.intersection(*[{int(p.stem) for p in (source / s).glob("[0-9]*.png")} for s in SHAPES]))


def warm(picture: Image.Image, minute: int) -> Image.Image:
    """Takes the grey out of the middle of the day, when the rendered air comes out almost white."""
    amount = max(0.0, min(1.0, (minute - 370) / 200, (1040 - minute) / 200))
    scale = [1 + 0.03 * amount, 1 - 0.07 * amount, 1 - 0.18 * amount]
    return Image.merge("RGB", [c.point(lambda v, s=s: min(255, round(v * s))) for c, s in zip(picture.split(), scale)])


def sun(minute: int) -> list[float]:
    """Height and side of the sun over Bangkok on 25 August."""
    turn = math.radians((minute / 60 - 12.33) * 15)
    here, tilt = math.radians(13.75), math.radians(10.9)
    height = math.asin(math.sin(here) * math.sin(tilt) + math.cos(here) * math.cos(tilt) * math.cos(turn))
    return [round(math.degrees(height), 2), round(-math.cos(tilt) * math.sin(turn), 3)]


for old in out.glob("*.webp"):
    if int(old.stem[-4:]) not in minutes:
        old.unlink()
views, air = {}, []
for shape in SHAPES:
    for minute in minutes:
        with Image.open(source / shape / f"{minute:04d}.png") as picture:
            picture = warm(picture.convert("RGB"), minute)
        if shape == "wide":
            air.append(list(picture.crop((0, 0, picture.width, 40)).resize((1, 1), Image.BOX).getpixel((0, 0))))
        picture.save(out / f"{shape}-{minute:04d}.webp", quality=82, method=6)
    views[shape] = {"size": picture.size, "camera": json.loads((source / shape / "camera.json").read_text())}
data = {"minutes": minutes, "views": views, "air": air, "sun": [sun(m) for m in minutes]}
(WEB / "src/data/city.json").write_text(json.dumps(data, separators=(",", ":")))
print(len(minutes), "times of day,", sum(p.stat().st_size for p in out.glob("*.webp")) // 1024, "KB")
