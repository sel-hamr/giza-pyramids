# GIZA

An interactive 3D landing page about the three pyramids of Giza. You scroll from the desert into three glass pyramids, then down through stone rings to a figure made of 60,000 grains of gold.

![The opening scene: a stone pyramid opens near the mouse and shows golden light inside](docs/intro.jpg)

## The journey

**Three glass pyramids.** Each one holds something tied to its king, and shows its height and slope today.

| Khufu | Khafre | Menkaure |
|---|---|---|
| ![Khufu's ship inside a glass pyramid](docs/khufu.jpg) | ![The Great Sphinx inside a glass pyramid](docs/khafre.jpg) | ![The king in the white crown inside a glass pyramid](docs/menkaure.jpg) |
| His cedar ship | The Great Sphinx | The king in the white crown |

**A page for each pyramid.** Click the glass to read its story and find links to learn more.

![The page about Khafre's pyramid](docs/page.jpg)

**The portal.** Stone rings with carved signs lead down to a pharaoh, the Sphinx and a cat. Each one links to a place to read more.

| Rings | Pharaoh | Sphinx |
|---|---|---|
| ![Stone rings with carved signs and golden light](docs/portal.jpg) | ![A pharaoh made of gold and blue grains](docs/pharaoh.jpg) | ![The Sphinx made of golden grains](docs/sphinx.jpg) |

**On a phone**

<p>
  <img src="docs/phone-intro.jpg" width="240" alt="The opening scene on a phone">
  <img src="docs/phone-khafre.jpg" width="240" alt="Khafre's glass pyramid on a phone">
  <img src="docs/phone-page.jpg" width="240" alt="The page about Menkaure on a phone">
</p>

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5178.

To make the version you put online:

```bash
npm run build
```

The result is in `dist/`. Any static host can serve it. The files expect to be at the root of a domain; for a sub-folder, set [`base`](https://vite.dev/config/shared-options.html#base) in `vite.config.js`.

## Controls

| Action | Mouse and keyboard | Touch |
|---|---|---|
| Travel | Wheel, arrow keys, Page Up / Page Down, Space | Swipe |
| Open a pyramid's page | Click the glass | Tap the glass |
| Close the page | Close button or Escape | Close button |
| Change the figure | Side arrows, or left / right keys | Side arrows |
| Sound | Button at the bottom left | Same |

The first click anywhere turns the sound on. Set `soundOnFirstClick` to `false` in `src/content.js` to stop that.

## Change the words

Every text, number and link is in [`src/content.js`](src/content.js). The layout adapts.

## How it is made

- [three.js](https://threejs.org) and [Vite](https://vite.dev), in plain JavaScript.
- No model or image files are loaded by the site. The pyramids, dunes, glass, carved signs and figures are all made in code.
- The figures are worked out in background workers, so the opening starts without waiting for them.
- The same text exists as real HTML for screen readers and search engines. Without WebGL it is shown as a plain page.
- Visitors who ask for reduced motion skip the opening animation.

| Path | What it does |
|---|---|
| `src/main.js` | Input, page opening, frame loop |
| `src/scenes/pyramid.js` | Desert and stone pyramid |
| `src/scenes/cubes.js` | The three glass pyramids |
| `src/scenes/portal.js` | Rings, floor, figures and links |
| `src/core/motion.js` | Timing, camera paths and scroll |
| `src/core/figures.js` | Shapes of the ship, Sphinx, king, pharaoh and cat |
| `src/core/post.js` | Transitions and glow |

## Credits

- The page structure, camera path and timing are modelled on [igloo.inc](https://www.igloo.inc/). None of its code, models, textures or text is used here. This project has no link with Igloo Inc.
- Facts come mainly from Wikipedia: [Great Pyramid](https://en.wikipedia.org/wiki/Great_Pyramid_of_Giza), [Khufu ship](https://en.wikipedia.org/wiki/Khufu_ship), [Khafre](https://en.wikipedia.org/wiki/Pyramid_of_Khafre), [Great Sphinx](https://en.wikipedia.org/wiki/Great_Sphinx_of_Giza), [Menkaure](https://en.wikipedia.org/wiki/Pyramid_of_Menkaure). Dates of the 4th dynasty are approximate.
- Font: [IBM Plex Mono](https://github.com/IBM/plex), under the SIL Open Font License.
