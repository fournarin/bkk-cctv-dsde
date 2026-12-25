# Contributing

Bug reports, fixes, translations and corrections are welcome, in Thai or English.
You don't have to write code. If you know these roads and something on the map looks wrong, that helps a lot.

## Where to start

- [Good first issues](https://github.com/fournarin/bkk-cctv-dsde/labels/good%20first%20issue) are small and say which file to open.
- [Help wanted](https://github.com/fournarin/bkk-cctv-dsde/labels/help%20wanted) ones take longer.
- Got a question? Open an [issue](https://github.com/fournarin/bkk-cctv-dsde/issues).

Leave a comment when you take an issue, so two people don't do the same work. For anything bigger than a small fix,
open an issue first and we can agree on it before you start.

## What you can change

The site in [`web/`](web), and its guide in [`docs/map.md`](docs/map.md).

The rest is finished course work by a group of six: `src`, `scripts`, `tests`, `data`, `notebooks`, `reports`, `dashboard`.
Please leave it as it is. If you find a mistake there, open an issue and I'll take it up with them.

## Set up

You need [Node.js](https://nodejs.org) 22 and a browser with WebGL 2. The data is already in the repo.

```bash
git clone https://github.com/fournarin/bkk-cctv-dsde.git
cd bkk-cctv-dsde/web
npm ci
npm run dev      # http://localhost:3000, add ?lang=en for English
```

Before a pull request:

```bash
npm run lint
npm run build    # checks the types too, and needs internet for the fonts
```

The [site's README](web/README.md) says what each folder holds and how the data files are made. The figures can be made
again in a few seconds with Python, without the original pictures:

```bash
pip install pandas numpy
python web/scripts/build_opening.py    # from the root of the repo
python web/scripts/build_week.py
```

If you changed nothing, `git status` stays clean afterwards.

## What the numbers can't say

The page is careful about this, and a change should be too.

- They are vehicles in view in still pictures. Not speed, and not how many pass.
- A camera is only compared with itself. One sees two lanes, another sees eight.
- An hour without enough pictures stays empty. It is never zero.
- No quiet hours are suggested after 18:00, because the model hasn't been checked on its own after dark.
- It is one week in August 2026. It doesn't predict another one.

## Pictures

Camera pictures in the repo are 176 × 144 or smaller, so faces and number plates can't be read. Don't add larger ones, or
paste them in an issue. If you find one where you can read a plate or recognise someone, open an issue with only the camera
number, the day and the hour, and I'll take it out.

## Pull requests

- Send them to `main` in `fournarin/bkk-cctv-dsde`. GitHub may offer the group's `E3-Embed` repo as the base, so check before you press the button.
- One change at a time. A merge to `main` updates the live site.
- If it changes how the page looks, add a screenshot, and a phone-sized one if the layout moved.
- All text is in `web/src/lib/copy.ts`, in Thai and English. If you only write one of them, leave the other to me.
- AI tools are fine. Read what they wrote and try it in a browser before you send it.

What you contribute goes under the [MIT license](web/LICENSE), like the rest of the site. [LICENSE.md](LICENSE.md) says what covers the rest.
Please also read the [code of conduct](.github/CODE_OF_CONDUCT.md). It's short.
