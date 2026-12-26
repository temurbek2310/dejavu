<div align="center">

<a href="https://temurbek2310.github.io/dejavu/"><img src="docs/banner.webp" width="100%" alt="Déjà vu. A dark room at dusk: red tulips, a cup of tea and a lit candle stand in front of a large gilt mirror."></a>

**A 3D horror piece for the browser. One dark room, one mirror, and the mirror is four seconds early.**

### [Enter the room](https://temurbek2310.github.io/dejavu/)

![Three.js](https://img.shields.io/badge/Three.js-1b1511?style=flat-square&logo=threedotjs&logoColor=e9c98a)
![WebGL 2](https://img.shields.io/badge/WebGL_2-1b1511?style=flat-square&logo=webgl&logoColor=e9c98a)
![Web Audio](https://img.shields.io/badge/Web_Audio-1b1511?style=flat-square)
![One HTML file](https://img.shields.io/badge/one_HTML_file-1b1511?style=flat-square)

[The idea](#the-idea) &nbsp;·&nbsp; [Open it](#open-it) &nbsp;·&nbsp; [In the room](#in-the-room) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Change it](#change-it)

</div>

> [!WARNING]
> Déjà vu has **sudden loud sounds, flashing light and a frightening figure**. If your system asks for reduced motion, the flashes become slow fades. The pictures on this page don't flash, and the frightening one is hidden at the bottom.

## The idea

Déjà vu is the feeling that the present has already happened. In this room, it has.

Whatever the mirror shows, the room repeats a few seconds later. A petal falls twice. A candle goes out twice. You always know what is coming, and knowing doesn't help.

<img src="docs/mirror-first.webp" width="100%" alt="Animation: the Candle button is pressed. The candle goes out in the mirror first, and four seconds later in the room.">

<p align="center"><sub>Touch the candle. The mirror goes first.</sub></p>

## Open it

**[Open it in your browser](https://temurbek2310.github.io/dejavu/)**, then choose **Enter with sound** or **Enter in silence**. It needs a browser with WebGL 2, and it is best in the dark, with headphones.

To keep a copy that opens by double-clicking:

1. [Download the project](https://github.com/temurbek2310/dejavu/archive/refs/heads/main.zip) and unzip it.
2. Double-click **`dejavu.html`**. There is nothing to install.

## In the room

One round lasts 42 seconds, then begins again. It doesn't stay the same.

<img src="docs/door.webp" width="100%" alt="Animation: in the mirror, the door behind you swings open and light falls in from the hall. Seconds later the same light reaches the room.">

<p align="center"><sub>You were expecting the door.</sub></p>

| Control | What it does |
|---|---|
| **Mirror runs ahead by** | Sets how early the mirror is, from 0 to 8 seconds. At 0, it keeps step with the room. |
| **Glass, Cup, Candle, Pendulum** | Touches that object, first in the mirror, then in the room. You can also click the object itself. |
| **Pause** or <kbd>Space</kbd> | Stops and starts time |
| **Sound** | Turns the sound on or off |
| **About** | Explains the idea; <kbd>Esc</kbd> closes it |

<table>
<tr>
<td width="76%"><img src="docs/room.webp" alt="The full view of the room, with the caption: You have already seen this petal fall."></td>
<td width="24%"><img src="docs/narrow.webp" alt="The same room in a narrow window, with the controls stacked below."></td>
</tr>
<tr>
<td align="center"><sub>Wide window</sub></td>
<td align="center"><sub>Narrow window</sub></td>
</tr>
</table>

## How it works

**The future is only a different number.** Everything in the room is calculated from the time alone: the petal, the pendulum, the flame, the door. To draw the mirror, the piece asks for the same room a few seconds later and shows that moment from behind the glass.

```mermaid
flowchart LR
    T["Time now"] --> R["Room at this moment"]
    T --> L["+ 4 seconds"] --> M["Room at the later moment"]
    M --> G["Seen in the mirror"]
    R --> F["Final picture"]
    G --> F
```

| Part | How it is made |
|---|---|
| **Objects** | Modelled in code, with no 3D model files |
| **Surfaces** | Textures drawn in code, with no image files |
| **Light** | Worked out in advance by a small path tracer in `tools/bake.mjs`, for the window, the hall lamp and the candle separately |
| **Reflections** | The mirror and the varnished table are each drawn from their own camera |
| **Sound** | Made live with the Web Audio API. Each event is heard twice: dull and distant from the mirror, then plainly in the room |
| **Speed** | Measures your computer and adjusts the sharpness to keep the motion smooth |

## Change it

You need [Node.js](https://nodejs.org).

```bash
npm install
npm run dev      # serves the piece at http://localhost:5178
npm run build    # packs src/ and index.html into dejavu.html and docs/index.html
```

Run `npm run build` after each change, because the page you open is the packed one. The live site is `docs/index.html`, so it updates when you push to `main`.

| To change | Edit |
|---|---|
| What happens, and when | `src/timeline.js` |
| Captions, camera and controls | `src/main.js` |
| Sounds | `src/sound.js` |
| The visitor | `src/figure.js` |
| Materials, glass, flame, smoke and mirror | `src/shaders.js` |
| Size and position of objects | `src/layout.js`, `src/geometry.js` |

<details>
<summary><b>After moving or reshaping an object</b></summary>
<br>

The light has to be worked out again:

```bash
npm run bake
```

Set `Q=0.2` in the environment for a quick, noisy version. Then run `npm run build`.

Two helpers are useful in the dev page: `tools/look.js` jumps to any moment and holds it there, and `tools/listen.js` draws a picture of the soundtrack for checking the mix.

</details>

## Credits

Built with [three.js](https://threejs.org) and packed with [esbuild](https://esbuild.github.io). Set in [Imbue](https://fonts.google.com/specimen/Imbue) and [Ysabeau](https://fonts.google.com/specimen/Ysabeau) from Google Fonts.

## Licence

The code is available under the [MIT License](LICENSE). Three.js and the typefaces keep their own licences.

<br>

<details>
<summary><b>Who is at the door?</b> (spoiler, frightening picture)</summary>
<br>

<img src="docs/spoiler.webp" width="100%" alt="In the mirror, a tall figure with long dark hair stands in the lit doorway behind you.">

</details>
