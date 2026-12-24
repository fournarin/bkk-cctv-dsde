<div align="center">

<br>

# Bangkok, 99 cameras

**When is this road quiet?**<br>
A 3D map of one week of Bangkok traffic, counted from 60,000 camera pictures.

<sub>By Narinthon Yangngam, on data from a six-person course project at Chulalongkorn University</sub>

[**Open the map**](https://bangkok-99-cameras.pages.dev/?lang=en) &nbsp;&nbsp;·&nbsp;&nbsp; [How the numbers are made](#behind-the-numbers)

<br>

<a href="https://bangkok-99-cameras.pages.dev/?lang=en"><img src="docs/media/hero.webp" width="100%" alt="The 3D map of Bangkok turning slowly while a weekday runs from early morning into night. The light follows the sun, and the clock, the list and the colours of 99 cameras change by the hour."></a>

</div>

<br>

Bangkok's traffic cameras show the road now. They do not say when it is usually quiet. This map does, for 99 places, and it shows how far to trust the answer.

It runs in the browser, in English and Thai, on a computer or a phone. No account needed.

<br>

## Pick a place

Every camera opens to its whole week. The picture behind each hour, the quietest hours to work or deliver, the hours that broke the pattern, and how wrong the model tends to be there.

<img src="docs/media/camera.webp" width="100%" alt="The page of the camera on Ratchaphruek Road near Thoet Thai 21. On an average weekday from 17:00 to 18:00 there are 17 vehicles in view, against 7.6 over the whole day. A grid shows seven days by fifteen hours, and below it the quietest two-hour windows.">

<br>

## Put two hours side by side

Drag the divider from the morning rush to the evening one, or from weekdays to the weekend. At 07:40, 51 places are busy. At 17:40, 67.

<img src="docs/media/compare.webp" width="100%" alt="The same city split in two, at 07:40 on the left in blue morning light and at 17:40 on the right in low evening sun. 51 places are busy on the left and 67 on the right.">

<br>

## Draw your way to work

Trace a line on the map. It finds the cameras along it, and the daytime hours with the fewest vehicles in view.

<img src="docs/media/route.webp" width="100%" alt="A line drawn along Phetchaburi Road meets four cameras. At 17:40 they show 18% more vehicles than average, and 06:00 to 08:00 is the lightest time before dark.">

<br>

## On a phone

<img src="docs/media/phones.webp" width="100%" alt="Three phones showing the city at 18:50, the page of one camera, and the comparison of 07:40 with 17:40.">

<br>

## What the week showed

| Finding | What the pictures say |
|:--|:--|
| **The evening rush reaches more places** | 67 are busy at 17:40, against 51 at 07:40. By place, 41 are heavier in the evening, 37 in the morning and 21 about even, where heavier means a gap of 10% or more. |
| **Most places keep their habit** | 55 of 99 were heavier in the same rush, by any margin, on all four weekdays checked. Chance alone would give about 12. |
| **Two sides of one road disagree** | In front of Big C Lat Phrao, the side towards Lat Phrao is relatively busier at 06:00 and the other side at 20:00, on every day with data. The swing is larger than chance (*p* = 0.001). |
| **Few hours broke the pattern** | Of 7,023 weekday hours, 66 stood clearly apart from the same hour on other days. |

The third finding comes from the group's study, which also tested rain, spillover along Ratchadaphisek Road, and daily rhythms. Read it in the [full report](reports/traffic_insights.md) (in Thai) or the [notebook](notebooks/traffic_data_science.ipynb).

<br>

## Behind the numbers

1. **Pictures.** 61,319 still frames from 100 city cameras, 25 to 31 August 2026.
2. **Counting.** A YOLO26s model, tuned on hand-labelled frames, counts vehicles inside a road area drawn for each camera.
3. **Cleaning.** One camera without usable counts is left out, and so are frozen and damaged frames. An hour with too few pictures stays empty. It never becomes zero.
4. **Comparing.** Each camera is compared only with itself. Busy means 10% or more above that place's own weekday average, after rounding.
5. **Drawing.** The city is built from open map data and lit from where the sun stood at that minute.

### What it cannot tell you

- Speed, or how many vehicles pass. These are vehicles in view in still pictures.
- Whether one road is busier than another. Cameras see different amounts of road.
- Any other week. This is one week, and one weekend. Weekday averages leave out Thursday, which has almost no morning pictures.
- An exact count. On 98 test pictures the model is off by 2.51 vehicles on average and tends to miss some. It finds 48% of motorcycles.
- Quiet hours after dark. The model's accuracy at night has not been measured on its own, so no hour after 18:00 is suggested.

Colour appears on a road only near a camera. Most building heights are estimates, stretched to read clearly, and the moving lights are an illustration. Camera pictures are 176 × 144 or smaller, to keep faces and number plates unreadable.

<br>

## Run it

You need [Node.js](https://nodejs.org) 22.

```bash
git clone https://github.com/fournarin/bkk-cctv-dsde.git
cd bkk-cctv-dsde/web
npm ci
npm run dev
```

The data is in the repo, so the map works right away at `localhost:3000`. `npm run build` writes a static site to `web/out`, and any static host can serve it. This one is on Cloudflare Pages.

| Where | What |
|:--|:--|
| [`web/`](web) | This site: Next.js, TypeScript, three.js with its own shaders, plain CSS |
| [`src/`](src), [`scripts/`](scripts), [`tests/`](tests) | The group's data pipeline and vehicle counting, in Python |
| [`data/`](data) | Counts, road areas, test labels and the tables built from them |
| [`dashboard/`](dashboard) | The group's first dashboard |
| [`docs/`](docs/developer_guide.md) | Guides to the pipeline |

<br>

## Credits

The map is Narinthon Yangngam's own version. It stands on a course project by group e3bandonkhumueangv2 for Data Science and Data Engineering at Chulalongkorn University. The original lives at [E3-Embed/bkk-cctv-dsde](https://github.com/E3-Embed/bkk-cctv-dsde).

| Team | Part in the course project |
|:--|:--|
| **Narinthon Yangngam** | Project lead, web scraping of five external sources, integration |
| **Rachatat Bunpat** | Data cleaning |
| **Kasidit Prachongkan** | Data engineering, computer vision |
| **Thakun Nantasuwan** | Data science, insights |
| **Athipat Saramat** | Data science, insights |
| **Punyawi Phatthanapradit** | Dashboard interface |

Camera pictures: Bangkok Metropolitan Administration. Map data: [Overture Maps](https://overturemaps.org) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Weather: [Open-Meteo](https://open-meteo.com). Reports: [Traffy Fondue](https://www.traffy.in.th). Built with [Next.js](https://nextjs.org), [three.js](https://threejs.org), [SunCalc](https://github.com/mourner/suncalc) and [Lucide](https://lucide.dev), and set in Inter and Anuphan.

## License

The site's code in [`web/`](web) is under the [MIT License](web/LICENSE). The figures in `web/src/data`, the pictures and the map data are not part of that; they stay with the group or their sources. The rest of the repo is the group's work, and its authors keep their rights.
