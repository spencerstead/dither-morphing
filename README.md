# Dither Morph Section

A reusable, Vercel-ready WebGL component that converts multiple images into Bayer-dither particle fields and reorganizes those particles along curved flow paths while scrolling. Cursor interaction compresses the active field locally.

## Stack

- **Vite** for local development and optimized production bundling
- **regl** for WebGL state, buffers, shaders, and draw commands
- **d3-quadtree** for one-to-one nearest-neighbor particle matching
- Plain ES modules and CSS; no framework required

## Current features

- Scroll-driven image-to-image particle morphing
- Curved flow paths with nearest-neighbor particle assignment
- Cursor-based compression
- Constant micro-drift and low-amplitude noise-field movement
- Independent toggles and strength sliders for both movement layers
- Consulting and Systems color presets
- Append-only user image queue after the first upload
- PNG export with optional transparent background

## Project structure

```text
src/
  main.js                 Demo-page wiring, presets, controls, uploads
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

## Default presets

Both presets share the same rendering defaults:

```js
const common = {
  density: 210,
  pointSize: 0.67,
  radius: 0.34,
  pull: 0.58,
  contrast: 1.10,
  shape: 'square',
  colorMode: 'mono'
};
```

### Consulting

```js
{
  ...common,
  bgColor: '#253343',
  inkColor: '#627785'
}
```

### Systems

```js
{
  ...common,
  bgColor: '#F4F8FB',
  inkColor: '#C8D7E4'
}
```

## Embed in an existing website section

Install the renderer dependencies in the host site:

```bash
npm install regl d3-quadtree
```

Copy `src/lib/` into the host project, then mount the renderer onto a canvas:

```js
import { DitherMorph } from './lib/index.js';

const canvas = document.querySelector('#brand-dither-canvas');
const morph = new DitherMorph({ canvas });

morph.setSettings({
  density: 210,
  pointSize: 0.67,
  radius: 0.34,
  pull: 0.58,
  contrast: 1.10,
  shape: 'square',
  colorMode: 'mono',
  bgColor: '#253343',
  inkColor: '#627785',
  invert: false,
  microDrift: true,
  microDriftStrength: 0.85,
  noiseField: true,
  noiseFieldStrength: 0.95
});

morph.setImages([
  { source: imageElementOne, name: 'Image one', thumb: '' },
  { source: imageElementTwo, name: 'Image two', thumb: '' }
]);

morph.start();
```

### Append more images later

```js
morph.appendImages([
  { source: anotherImageElement, name: 'Image three', thumb: '' }
]);
```

The demo uses this method after the first user upload, so each subsequent upload extends the scroll queue.

### Pointer input

Pass section-relative clip-space coordinates from `-1` to `1`:

```js
canvas.addEventListener('pointermove', event => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
  morph.setPointer(x, y);
});

canvas.addEventListener('pointerleave', () => morph.clearPointer());
```

### Scroll input

```js
section.addEventListener('wheel', event => {
  event.preventDefault();
  morph.setTarget(morph.target + event.deltaY * 0.0015);
}, { passive: false });
```

### Transparent PNG export

```js
morph.exportPNG('dither.png', { transparentBackground: true });
```

### Cleanup

Call `morph.destroy()` when the section is removed or when a client-side route unmounts it.

## Performance notes

- Images are sampled only when the field is rebuilt, not every animation frame.
- Particle correspondence is computed once per adjacent image pair and cached.
- The animation uses one WebGL point draw call per frame.
- Idle movement is calculated in the vertex shader, so it adds no per-frame CPU particle updates.
- GPU buffers are reused rather than recreated during animation.
- The component observes its canvas size and rebuilds only after resize settles.
- Lower `density` on mobile or when the section occupies a small viewport.
