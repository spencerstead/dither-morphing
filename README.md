# Dither Morph Section

A reusable, Vercel-ready WebGL component that converts multiple images into Bayer-dither particle fields and reorganizes those particles along curved flow paths while scrolling. Cursor interaction compresses the active field locally.

## Stack

- **Vite** for local development and optimized production bundling
- **regl** for WebGL state, buffers, shaders, and draw commands
- **d3-quadtree** for one-to-one nearest-neighbor particle matching
- Plain ES modules and CSS; no framework required

## Project structure

```text
src/
  main.js                 Demo-page wiring and controls
  styles.css              Demo and section styling
  lib/
    DitherMorph.js        Reusable renderer/component class
    field.js              Bayer sampling and image loading
    matching.js           Quadtree matching and curved flow paths
    shaders.js            Vertex and fragment shaders
    index.js              Public exports
public/
  favicon.svg
index.html                Vite demo entry
vite.config.js
vercel.json
```

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

The production bundle is written to `dist/`.

## Deploy to Vercel

Push the folder to a Git repository and import it in Vercel, or run:

```bash
npx vercel
npx vercel --prod
```

Vercel will use the Vite build command and deploy `dist/`.

## Embed in an existing website section

Install the renderer dependencies in the host site:

```bash
npm install regl d3-quadtree
```

Copy `src/lib/` into the host project, then mount the renderer onto a canvas:

```js
import { DitherMorph, fileToImage, createThumbnail } from './lib/index.js';

const canvas = document.querySelector('#brand-dither-canvas');
const morph = new DitherMorph({ canvas });

const settings = {
  density: 132,
  pointSize: 0.82,
  radius: 0.34,
  pull: 0.58,
  contrast: 1.2,
  shape: 'square',
  colorMode: 'mono',
  bgColor: '#f4f3ef',
  inkColor: '#111111',
  invert: false,
  microDrift: true,
  noiseField: true,
  transparentExport: false
};

morph.setSettings(settings);
morph.setImages([
  { source: imageElementOne, name: 'Image one', thumb: '' },
  { source: imageElementTwo, name: 'Image two', thumb: '' }
]);

function frame() {
  morph.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

The containing section must give the canvas a real rendered size:

```css
.brand-dither-section {
  position: relative;
  min-height: 720px;
  overflow: hidden;
}

#brand-dither-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
```

### Pointer input

Pass section-relative clip-space coordinates from `-1` to `1`:

```js
canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
  morph.setPointer(x, y);
});

canvas.addEventListener('pointerleave', () => morph.clearPointer());
```

### Scroll input

```js
section.addEventListener('wheel', (event) => {
  event.preventDefault();
  morph.setTarget(morph.target + event.deltaY * 0.0015);
}, { passive: false });
```

### Cleanup

Call `morph.destroy()` when the section is removed or when a client-side route unmounts it.

## Performance notes

- Images are sampled only when the field is rebuilt, not every animation frame.
- Particle correspondence is computed once per adjacent image pair and cached.
- The animation uses one WebGL point draw call per frame.
- GPU buffers are reused rather than recreated during animation.
- The component observes its canvas size and rebuilds only after resize settles.
- Lower `density` on mobile or when the section occupies a small viewport.


## New in this version

- **Micro-drift toggle**: subtle per-particle idle motion when the field is at rest.
- **Noise field toggle**: a low-amplitude evolving flow field that gently animates the static image.
- **Transparent PNG export option**: export the current frame without the background color.

### Export with transparency

```js
morph.exportPNG('dither.png', { transparentBackground: true });
```
