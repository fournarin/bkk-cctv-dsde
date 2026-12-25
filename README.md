<div align="center">

<br>

<a href="https://bangkok-99-cameras.pages.dev/?lang=en"><img src="docs/media/banner.webp" width="75%" alt="BANGKOK. The 3D city plays inside the letters, and each letter is at its own hour between dawn and night."></a>

<br>

**One week. 99 cameras. When is this road quiet?**

A 3D map of Bangkok traffic, counted from 60,000 camera pictures.<br>
<sub>By Narinthon Yangngam, on data from a group course project</sub>

[**Open the map**](https://bangkok-99-cameras.pages.dev/?lang=en) &nbsp;&nbsp;·&nbsp;&nbsp; [Inside the map](docs/map.md)

</div>

<br>

<a href="https://bangkok-99-cameras.pages.dev/?lang=en"><img src="docs/media/demo.webp" width="100%" alt="The map in use. A day passes from dawn to night over the 3D city, one camera opens to its whole week, a divider compares 07:40 with 17:40, and a line drawn along a road finds its four cameras."></a>

<br>

Bangkok's traffic cameras show the road now, not when it tends to be quiet. This map shows how one week went at 99 places, with real pictures from the hours behind the numbers. It runs in the browser, in English and Thai.

<br>

## What you can do

**Watch a day pass.** Press play. The light follows the sun, and 99 places change colour by the hour.

**Pick a place.** See its whole week, a picture from each hour, and the quietest time to work or deliver there.

**Compare.** Drag a divider between two hours, or between weekdays and the weekend.

**Draw your route.** Trace the way you go. It finds the cameras on it and the lightest hours before dark.

[See each one in detail](docs/map.md)

<br>

## On a phone

<img src="docs/media/phones.webp" width="100%" alt="Three phones showing the city at 18:50, the page of one camera, and the comparison of 07:40 with 17:40.">

<br><br>

## What the week showed

- **The evening rush reaches more places.** 67 are busy at 17:40, against 51 at 07:40.
- **Most places keep their habit.** At 55 of 99, the same rush, morning or evening, was the heavier one on all four weekdays checked. Chance alone would give about 12.
- **Few hours broke the pattern.** 66 of 7,023 stood clearly apart from the same hour on other days.

<br>

## How far to trust it

A model counts the vehicles in still pictures from 25 to 31 August 2026. Each place is compared only with itself, and busy means 10% or more above its own weekday average.

It cannot tell speed, how many vehicles pass, or what another week looks like. On 98 test pictures it is off by 2.5 vehicles on average, and it misses about half of all motorcycles. Accuracy after dark has not been measured on its own, so the map suggests no quiet hours after 18:00. [How the numbers are made](docs/map.md#behind-the-numbers)

<br>

## Run it

You need [Node.js](https://nodejs.org) 22. The data is already in the repo.

```bash
git clone https://github.com/fournarin/bkk-cctv-dsde.git
cd bkk-cctv-dsde/web
npm ci
npm run dev
```

Then open `localhost:3000`.

Built with Next.js, TypeScript and three.js, with custom shaders. The group's data pipeline is in [`src/`](src) and explained in the [developer guide](docs/developer_guide.md).

<br>

## Contributing

You're welcome to help, in Thai or English. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, and the [good first issues](https://github.com/fournarin/bkk-cctv-dsde/labels/good%20first%20issue) are a place to start. If you know these roads and something looks wrong, [tell me](https://github.com/fournarin/bkk-cctv-dsde/issues).

<br>

## Credits

This site is Narinthon Yangngam's own version. The vehicle counts and the first study come from a six-person course project at Chulalongkorn University, which Narinthon was part of. The team and their work are in the [original repo](https://github.com/E3-Embed/bkk-cctv-dsde#team).

Pictures from the Bangkok Metropolitan Administration. Map data from [Overture Maps](https://overturemaps.org) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Weather from [Open-Meteo](https://open-meteo.com), reports from [Traffy Fondue](https://www.traffy.in.th). Sun positions from [SunCalc](https://github.com/mourner/suncalc), icons from [Lucide](https://lucide.dev), set in Inter and Anuphan.

[MIT License](web/LICENSE) for the site's code in [`web/`](web). The data, the pictures and the rest of the repo stay with the group or their sources. [What covers what](LICENSE.md).
