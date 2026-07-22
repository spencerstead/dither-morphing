import './styles.css';
import { DitherMorph } from './lib/DitherMorph.js';
import { createDemoCanvas, createThumbnail, fileToImage } from './lib/field.js';

const section = document.querySelector('.dither-section');
const canvas = document.querySelector('#glCanvas');
const status = document.querySelector('#status');
const thumbs = document.querySelector('#thumbs');
const fileInput = document.querySelector('#fileInput');
const presetButtons = [...document.querySelectorAll('[data-preset]')];

const controls = {
  density: document.querySelector('#density'),
  pointSize: document.querySelector('#pointSize'),
  radius: document.querySelector('#radius'),
  pull: document.querySelector('#pull'),
  contrast: document.querySelector('#contrast'),
  shape: document.querySelector('#shape'),
  colorMode: document.querySelector('#colorMode'),
  bgColor: document.querySelector('#bgColor'),
  inkColor: document.querySelector('#inkColor'),
  invert: document.querySelector('#invert'),
  microDrift: document.querySelector('#microDrift'),
  microDriftStrength: document.querySelector('#microDriftStrength'),
  noiseField: document.querySelector('#noiseField'),
  noiseFieldStrength: document.querySelector('#noiseFieldStrength'),
  transparentExport: document.querySelector('#transparentExport')
};

const COMMON_PRESET = {
  density: 210,
  pointSize: 0.67,
  radius: 0.34,
  pull: 0.58,
  contrast: 1.10,
  shape: 'square',
  colorMode: 'mono'
};

const PRESETS = {
  consulting: {
    ...COMMON_PRESET,
    bgColor: '#253343',
    inkColor: '#627785'
  },
  systems: {
    ...COMMON_PRESET,
    bgColor: '#F4F8FB',
    inkColor: '#C8D7E4'
  }
};

const settings = () => ({
  density: Number(controls.density.value),
  pointSize: Number(controls.pointSize.value),
  radius: Number(controls.radius.value),
  pull: Number(controls.pull.value),
  contrast: Number(controls.contrast.value),
  shape: controls.shape.value,
  colorMode: controls.colorMode.value,
  bgColor: controls.bgColor.value,
  inkColor: controls.inkColor.value,
  invert: controls.invert.checked,
  microDrift: controls.microDrift.checked,
  microDriftStrength: Number(controls.microDriftStrength.value),
  noiseField: controls.noiseField.checked,
  noiseFieldStrength: Number(controls.noiseFieldStrength.value),
  transparentExport: controls.transparentExport.checked
});

function updateControlOutput(name) {
  const input = controls[name];
  const output = document.querySelector(`#${name}Out`);
  if (!input || !output) return;
  output.value = input.type === 'range' && Number(input.step) < 1
    ? Number(input.value).toFixed(2)
    : input.value;
}

function syncAllOutputs() {
  Object.keys(controls).forEach(updateControlOutput);
}

function applyPreset(name, { rebuild = true } = {}) {
  const preset = PRESETS[name];
  if (!preset) return;

  for (const [key, value] of Object.entries(preset)) {
    if (controls[key]) controls[key].value = value;
  }

  presetButtons.forEach(button => {
    const isActive = button.dataset.preset === name;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });

  document.documentElement.style.setProperty('--bg', preset.bgColor);
  syncAllOutputs();
  morph.setSettings(settings());
  if (rebuild && morph.images.length) morph.rebuild(settings());
}

let lastFrameLabel = '';
let lastActiveIndex = -1;
let usingDemoImages = true;

const morph = new DitherMorph({
  canvas,
  onStatus: message => { status.textContent = message; },
  onFrame: ({ current, imageCount, activeCount }) => {
    const activeIndex = Math.round(current);
    const label = `${activeIndex + 1}/${imageCount} · ${activeCount.toLocaleString()} active Bayer cells`;
    if (label !== lastFrameLabel) {
      status.textContent = label;
      lastFrameLabel = label;
    }
    if (activeIndex !== lastActiveIndex) {
      [...thumbs.children].forEach((element, index) => element.classList.toggle('active', index === activeIndex));
      lastActiveIndex = activeIndex;
    }
  }
});

function renderThumbs() {
  thumbs.replaceChildren(...morph.images.map((entry, index) => {
    const button = document.createElement('button');
    button.className = 'thumb';
    button.type = 'button';
    button.title = entry.name;
    const image = document.createElement('img');
    image.src = entry.thumb;
    image.alt = entry.name;
    button.append(image);
    button.addEventListener('click', () => morph.setTarget(index));
    return button;
  }));
}

function loadDemo() {
  const demos = [['Observe', 0], ['Assemble', 1], ['Ascend', 2]].map(([name, kind]) => {
    const source = createDemoCanvas(kind, name.toUpperCase());
    return { source, name, thumb: createThumbnail(source) };
  });
  usingDemoImages = true;
  morph.setSettings(settings());
  morph.setImages(demos);
  renderThumbs();
}

async function addFiles(files) {
  const imageFiles = [...files].filter(file => file.type.startsWith('image/'));
  if (!imageFiles.length) return;

  status.textContent = `Loading ${imageFiles.length} image${imageFiles.length === 1 ? '' : 's'}…`;
  const entries = [];

  for (const file of imageFiles) {
    try {
      const source = await fileToImage(file);
      entries.push({ source, name: file.name, thumb: createThumbnail(source) });
    } catch (error) {
      console.error(error);
    }
  }

  if (!entries.length) return;
  morph.setSettings(settings());

  if (usingDemoImages) {
    morph.setImages(entries);
    usingDemoImages = false;
  } else {
    morph.appendImages(entries);
  }

  renderThumbs();
  fileInput.value = '';
}

for (const [name, input] of Object.entries(controls)) {
  input.addEventListener('input', () => {
    updateControlOutput(name);
    morph.setSettings(settings());
    document.documentElement.style.setProperty('--bg', controls.bgColor.value);

    if (['density', 'contrast', 'colorMode', 'inkColor', 'invert'].includes(name)) {
      morph.scheduleRebuild();
    }
  });
}

presetButtons.forEach(button => {
  button.addEventListener('click', () => applyPreset(button.dataset.preset));
});

fileInput.addEventListener('change', event => addFiles(event.target.files));
document.querySelector('#exportBtn').addEventListener('click', () => {
  morph.exportPNG(undefined, { transparentBackground: controls.transparentExport.checked });
});
document.querySelector('#demoBtn').addEventListener('click', loadDemo);

section.addEventListener('wheel', event => {
  if (event.target.closest('.panel') || morph.images.length < 2) return;
  event.preventDefault();
  morph.setTarget(morph.target + event.deltaY * 0.0015);
  clearTimeout(morph.snapTimer);
  morph.snapTimer = setTimeout(() => morph.setTarget(Math.round(morph.target)), 130);
}, { passive: false });

canvas.addEventListener('pointermove', event => {
  const rect = canvas.getBoundingClientRect();
  morph.setPointer(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    1 - ((event.clientY - rect.top) / rect.height) * 2
  );
});
canvas.addEventListener('pointerleave', () => morph.clearPointer());

let dragDepth = 0;
section.addEventListener('dragenter', event => {
  event.preventDefault();
  dragDepth += 1;
  section.classList.add('dragging');
});
section.addEventListener('dragover', event => event.preventDefault());
section.addEventListener('dragleave', event => {
  event.preventDefault();
  dragDepth -= 1;
  if (dragDepth <= 0) {
    dragDepth = 0;
    section.classList.remove('dragging');
  }
});
section.addEventListener('drop', event => {
  event.preventDefault();
  dragDepth = 0;
  section.classList.remove('dragging');
  addFiles(event.dataTransfer.files);
});

applyPreset('consulting', { rebuild: false });
loadDemo();
morph.start();
