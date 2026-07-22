# Dither Morph Section

A reusable, Vercel-ready WebGL component that converts multiple images into Bayer-dither particle fields and reorganizes those particles along curved flow paths while scrolling. Cursor interaction compresses the active field locally.

## Stack

- **Vite** for local development and optimized production bundling
- **regl** for WebGL state, reusable buffers, shaders, and draw commands
- **d3-quadtree** for one-to-one nearest-neighbor particle matching
- Plain ES modules and CSS; no framework required

## Structure

```text
src/
  main.js                 Demo wiring and controls
  styles.css              Section and demo styling
  lib/
    DitherMorph.js        Reusable renderer class
    field.js              Bayer sampling and image loading
    matching.js           Quadtree matching and curved paths
    shaders.js            Vertex and fragment shaders
    index.js              Public exports
public/favicon.svg
index.html
vite.config.js
vercel.json
```

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

Vite writes the production bundle to `dist/`.

## Deploy to Vercel

Push the folder to GitHub and import it in Vercel, or run:

```bash
npx vercel
npx vercel --prod
```

## Embed it in a website section

Install the renderer dependencies in the host project:

```bash
npm install regl d3-quadtree
```

Copy `src/lib/` into the host project and mount it on a canvas:

```js
import { DitherMorph } from './lib/index.js';

const canvas = document.querySelector('#brand-dither-canvas');
const morph = new DitherMorph({ canvas });

morph.setSettings({
  density: 132,
  pointSize: 0.82,
  radius: 0.34,
  pull: 0.58,
  contrast: 1.2,
  shape: 'square',
  colorMode: 'mono',
  bgColor: '#f4f3ef',
  inkColor: '#111111',
  invert: false
});

morph.setImages([
  { source: imageElementOne, name: 'Image one', thumb: '' },
  { source: imageElementTwo, name: 'Image two', thumb: '' }
]);

morph.start();
```

The section and canvas need explicit dimensions:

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

```js
canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
  morph.setPointer(x, y);
});

canvas.addEventListener('pointerleave', () => morph.clearPointer());
```

### Scroll progress

The renderer does not own the page scroll. Map any normalized section progress into `setProgress(0…1)`:

```js
function updateFromPageScroll() {
  const rect = section.getBoundingClientRect();
  const travel = window.innerHeight + rect.height;
  const progress = Math.min(1, Math.max(0, (window.innerHeight - rect.top) / travel));
  morph.setProgress(progress);
}

window.addEventListener('scroll', updateFromPageScroll, { passive: true });
```

The same method can be driven by GSAP ScrollTrigger, Lenis, Framer Motion, or another scroll system already used by the host site.

### Cleanup

Call `morph.destroy()` when a client-side route or component unmounts the section.

## Performance design

- Source images are sampled only during field rebuilds, not every frame.
- Adjacent-image correspondence is computed with a quadtree and cached.
- Rendering uses one WebGL point draw call per frame.
- GPU buffers are reused as image pairs change.
- Resize work is debounced through `ResizeObserver`.
- The demo avoids unnecessary per-frame DOM writes.
- Reduce `density` for small mobile sections.
