# Bangkok, 99 cameras

The site behind [bangkok-99-cameras.pages.dev](https://bangkok-99-cameras.pages.dev/?lang=en). What it does and what its figures mean is in [Inside the map](../docs/map.md).

```bash
npm ci
npm run dev      # http://localhost:3000
npm run lint
npm run build    # static files in out/
```

## Where things are

| Path | What |
|:--|:--|
| `src/components` | The page: map, list, camera, comparison, timeline |
| `src/lib/live` | The city: camera moves, light, shaders, labels |
| `src/lib/day.ts`, `week.ts` | Every figure on the page starts here |
| `src/lib/copy.ts` | All words, in Thai and English |
| `src/data` | Figures by hour and by day |
| `public/day`, `week`, `live` | Camera pictures and the 3D city |

## Making the data again

Run these from the root of the repo. The picture steps need the course image archive, which is not in git.

| Command | Makes |
|:--|:--|
| `python web/scripts/build_opening.py [--frames <folder>]` | Hourly averages in `src/data/opening.json`, and Tuesday's pictures in `public/day` |
| `python web/scripts/build_week.py [--picks picks.json]` | The whole week, unusual hours, rain and reports in `src/data/week.json` |
| `python web/scripts/build_week.py --sheets cctv_images.zip --picks picks.json --out web/public/week` | One sheet of pictures for each camera |
| `python web/scripts/city/pack.py <overture> web/public/live` | Buildings, roads, river and rail from Overture Maps. Also needs `pip install shapely mapbox_earcut` |

Pictures on the site are never larger than 176 × 144, to keep faces and number plates unreadable.

[MIT License](LICENSE) for the code. The figures, pictures and map data keep the terms of their sources.
