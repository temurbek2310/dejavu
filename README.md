# Déjà vu

A Three.js horror piece: a dark room in front of a mirror that shows each moment a few seconds before the room does. Something in it gets closer every time the moment repeats.

Open `dejavu.html` by double-clicking it. Nothing to install. It has sudden loud sounds and flashing light; if the system asks for reduced motion, the flashes become slow fades.

To change it:

- `npm install`
- `npm run build` packs `src/` and `index.html` into `dejavu.html`
- `npm run dev` serves it at http://localhost:5178
- `npm run bake` recomputes the light. Needed only after moving or reshaping an object in `src/layout.js` or `src/geometry.js`. Set `Q=0.2` in the environment for a quick, noisy version.

Where things are:

- `src/timeline.js`: every event and its time (`EV`), where the figure stands (`PLACES`), and how the pendulum slows (`phase`)
- `src/sound.js`: all sound, made in code. `SC` and `NEAR` list what is heard and when; `frame` sets the wind
- `src/figure.js`: the ghost girl: head, eyes, teeth, neck, hands, nightgown, hair, and how she breathes, tilts and opens her mouth
- `src/main.js`: the captions (`LINES`), camera and controls
- `src/shaders.js`: materials, glass, flame, smoke and mirror
- `tools/listen.js`: draws a spectrogram of the soundtrack in the dev page, for checking the mix
- `tools/look.js`: jumps to any moment in the dev page and holds it there
