# Inside the map

[The city through the day](#the-city-through-the-day) &nbsp;·&nbsp; [Pick a place](#pick-a-place) &nbsp;·&nbsp; [Compare](#compare) &nbsp;·&nbsp; [Draw your route](#draw-your-route) &nbsp;·&nbsp; [What the week showed](#what-the-week-showed) &nbsp;·&nbsp; [Behind the numbers](#behind-the-numbers) &nbsp;·&nbsp; [Run it yourself](#run-it-yourself)

<br>

## The city through the day

Press play, or drag the clock. The light follows the sun, and the colours of 99 cameras change with the hour. Orange and red are above that place's own weekday average, blue is below, and pale is about the same.

<img src="media/hero.webp" width="100%" alt="The 3D map of Bangkok turning slowly while a weekday runs from early morning into night. The clock, the list and the colours of 99 cameras change by the hour.">

| To see | Use |
|:--|:--|
| Which places are busy at one hour | **By hour** |
| Which are heavier in the morning, and which in the evening | **AM or PM** |
| When each place is at its busiest | **Peak hour** |
| Another kind of day, or one real day | **Weekdays**, **Weekend**, **Pick a day** |
| The busiest, the quietest and the most unusual places | The list on the left |
| Only the city | The thin line at the edge of the list hides it |
| The main points in a minute | **Tour** |

Drag to move and right-drag to turn. On a phone, one finger moves, and two turn and zoom. With a keyboard, the arrow keys move, and plus and minus zoom.

<br>

## Pick a place

Every camera opens to its whole week.

<img src="media/camera.webp" width="100%" alt="The page of the camera on Ratchaphruek Road near Thoet Thai 21. On an average weekday from 17:00 to 18:00 there are 17 vehicles in view, against 7.6 over the whole day. A grid shows seven days by fifteen hours, and below it the quietest two-hour windows.">

- **The picture behind each hour.** Move over the grid, or tap it on a phone. A real picture from that hour comes up beside the hour's average.
- **Find a time.** Say how many hours you need, how early you can start and when you must be done. It lists the quietest windows before dark, and on how many days each one held.
- **Unusual.** The hours that stood clearly apart from the other days.
- **Nearby.** The closest cameras and how far they are, and how many reports people sent to Traffy Fondue around here that week.
- **Reliability.** How many usable pictures there are, and how wrong the model tends to be with this much traffic.

Set it beside another place, copy a link to the same view, or download the week as CSV. On a computer you can print it too.

<br>

## Compare

One city, two moments. Drag the divider across, all the way to either edge.

<img src="media/compare.webp" width="100%" alt="The same city split in two, at 07:40 on the left in blue morning light and at 17:40 on the right in low evening sun. 51 places are busy on the left and 67 on the right.">

Choose **Two times** for two hours of the same day, or **Weekday/weekend** for the same hour on two kinds of day. At 07:40, 51 places are busy. At 17:40, 67.

<br>

## Draw your route

Press **My route** and trace the way you go. The map finds the cameras along the line, and the daytime hours with the fewest vehicles in view.

<img src="media/route.webp" width="100%" alt="A line drawn along Phetchaburi Road meets four cameras. At 17:40 they show 18% more vehicles than average, and 06:00 to 08:00 is the lightest time before dark.">

Fewer vehicles in view does not mean a faster trip. The pictures cannot tell speed.

A route has its own link, so it can be shared, and its figures download as CSV.

<br>

## What the week showed

| Finding | What the pictures say |
|:--|:--|
| **The evening rush reaches more places** | 67 are busy at 17:40, against 51 at 07:40. By place, 41 are heavier in the evening, 37 in the morning and 21 about even, where heavier means a gap of 10% or more. |
| **Most places keep their habit** | 55 of 99 were heavier in the same rush, by any margin, on all four weekdays checked. Chance alone would give about 12. |
| **Two sides of one road disagree** | In front of Big C Lat Phrao, the side towards Lat Phrao is relatively busier at 06:00 and the other side at 20:00, on every day with data. The swing is larger than chance (*p* = 0.001). |
| **Few hours broke the pattern** | Of 7,023 weekday hours, 66 stood clearly apart from the same hour on other days. |

The third finding comes from the group's study, which also tested rain, spillover along Ratchadaphisek Road, and daily rhythms. Read it in the [full report](../reports/traffic_insights.md) (in Thai) or the [notebook](../notebooks/traffic_data_science.ipynb).

<br>

## Behind the numbers

The course gave the pictures, and the group counted the vehicles. This site starts from those counts.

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

## Run it yourself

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
| [`web/`](../web) | This site: Next.js, TypeScript, three.js with its own shaders, plain CSS |
| [`src/`](../src), [`scripts/`](../scripts), [`tests/`](../tests) | The group's data pipeline and vehicle counting, in Python |
| [`data/`](../data) | Counts, road areas, test labels and the tables built from them |
| [`dashboard/`](../dashboard) | The group's first dashboard |
| [`docs/`](developer_guide.md) | Guides to the pipeline |

<br>

[Open the map](https://bangkok-99-cameras.pages.dev/?lang=en) &nbsp;·&nbsp; [Back to the front page](../README.md)
