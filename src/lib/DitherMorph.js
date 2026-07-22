import createREGL from 'regl';
import { buildMorphPair } from './matching.js';
import { createDitherDataSet, hexToRgb } from './field.js';
import { fragmentShader, vertexShader } from './shaders.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, amount) => a + (b - a) * amount;

export class DitherMorph {
  constructor({ canvas, onStatus = () => {}, onFrame = () => {} }) {
    if (!(canvas instanceof HTMLCanvasElement)) throw new TypeError('DitherMorph requires a canvas element.');
    this.canvas = canvas;
    this.onStatus = onStatus;
    this.onFrame = onFrame;
    const contextOptions = { antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' };
    const gl = canvas.getContext('webgl', contextOptions) || canvas.getContext('experimental-webgl', contextOptions);
    if (!gl) throw new Error('WebGL is required.');
    this.regl = createREGL({ gl, profile: false });
    this.buffers = {
      position0: this.regl.buffer(),
      control: this.regl.buffer(),
      position1: this.regl.buffer(),
      color0: this.regl.buffer(),
      color1: this.regl.buffer(),
      presence0: this.regl.buffer(),
      presence1: this.regl.buffer()
    };
    this.drawPoints = this.regl({
      vert: vertexShader,
      frag: fragmentShader,
      attributes: {
        aPosition0: this.buffers.position0,
        aControl: this.buffers.control,
        aPosition1: this.buffers.position1,
        aColor0: this.buffers.color0,
        aColor1: this.buffers.color1,
        aPresence0: this.buffers.presence0,
        aPresence1: this.buffers.presence1
      },
      uniforms: {
        uMorph: this.regl.prop('morph'),
        uMouse: this.regl.prop('mouse'),
        uMouseActive: this.regl.prop('mouseActive'),
        uRadius: this.regl.prop('radius'),
        uPull: this.regl.prop('pull'),
        uAspect: this.regl.prop('aspect'),
        uPointSize: this.regl.prop('pointSize'),
        uDpr: this.regl.prop('dpr'),
        uCircle: this.regl.prop('circle'),
        uTime: this.regl.prop('time'),
        uIdleAmount: this.regl.prop('idleAmount'),
        uMicroDriftEnabled: this.regl.prop('microDriftEnabled'),
        uNoiseFieldEnabled: this.regl.prop('noiseFieldEnabled'),
        uMicroDriftStrength: this.regl.prop('microDriftStrength'),
        uNoiseFieldStrength: this.regl.prop('noiseFieldStrength'),
        uGridStep: this.regl.prop('gridStep')
      },
      primitive: 'points',
      count: this.regl.prop('count'),
      depth: { enable: false },
      blend: { enable: true, func: { srcRGB: 'src alpha', dstRGB: 'one minus src alpha', srcAlpha: 'one', dstAlpha: 'one minus src alpha' } }
    });
    this.images = [];
    this.dataSets = [];
    this.pairCache = new Map();
    this.current = 0;
    this.target = 0;
    this.activePair = '';
    this.particleCount = 0;
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0, active: 0, targetActive: 0 };
    this.settings = null;
    this.startTime = performance.now();
    this.resizeObserver = new ResizeObserver(() => this.scheduleRebuild());
    this.resizeObserver.observe(canvas);
  }

  setImages(images) {
    this.images = images;
    this.current = 0;
    this.target = 0;
    this.rebuild(this.settings);
  }

  appendImages(images) {
    this.images.push(...images);
    this.rebuild(this.settings);
  }

  setSettings(settings) {
    this.settings = { ...settings };
  }

  setTarget(value) { this.target = clamp(value, 0, Math.max(0, this.images.length - 1)); }
  setProgress(progress) { this.setTarget(clamp(progress, 0, 1) * Math.max(0, this.images.length - 1)); }
  setPointer(x, y, active = true) { this.mouse.targetX = x; this.mouse.targetY = y; this.mouse.targetActive = active ? 1 : 0; }
  clearPointer() { this.mouse.targetActive = 0; }

  scheduleRebuild(delay = 120) {
    clearTimeout(this.rebuildTimer);
    this.onStatus('Updating fields…');
    this.rebuildTimer = setTimeout(() => this.rebuild(this.settings), delay);
  }

  resize() {
    const dpr = Math.min(2.25, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width === width && this.canvas.height === height) return false;
    this.canvas.width = width;
    this.canvas.height = height;
    return true;
  }

  rebuild(settings = this.settings) {
    if (!settings || !this.images.length) return;
    this.settings = { ...settings };
    this.resize();
    const aspect = Math.max(0.45, this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight));
    this.rows = Number(settings.density);
    this.cols = Math.max(40, Math.round(this.rows * aspect));
    this.onStatus(`Building ${this.images.length} Bayer fields…`);
    const inkColor = hexToRgb(settings.inkColor);
    this.dataSets = this.images.map(image => createDitherDataSet(image.source, {
      cols: this.cols,
      rows: this.rows,
      contrast: Number(settings.contrast),
      invert: settings.invert,
      colorMode: settings.colorMode,
      inkColor
    }));
    this.pairCache.clear();
    this.activePair = '';
    this.updatePair();
    this.onStatus(`${this.images.length} images · ${this.dataSets[Math.round(this.current)]?.activeCount.toLocaleString() || 0} active Bayer cells`);
  }

  updatePair() {
    if (!this.dataSets.length) return;
    const last = this.dataSets.length - 1;
    const index0 = Math.floor(clamp(this.current, 0, last));
    const index1 = Math.min(last, index0 + 1);
    const key = `${index0}:${index1}`;
    if (key === this.activePair) return;
    this.activePair = key;
    let pair = this.pairCache.get(key);
    if (!pair) {
      pair = buildMorphPair(this.dataSets[index0], this.dataSets[index1], { cols: this.cols, rows: this.rows });
      this.pairCache.set(key, pair);
    }
    this.particleCount = pair.count;
    for (const keyName of ['position0', 'control', 'position1', 'color0', 'color1', 'presence0', 'presence1']) {
      this.buffers[keyName]({ data: pair[keyName], usage: 'dynamic' });
    }
  }

  render({ transparentBackground = false } = {}) {
    if (!this.settings || !this.dataSets.length) return;
    if (this.resize()) this.scheduleRebuild();
    this.current = lerp(this.current, this.target, 0.09);
    if (Math.abs(this.current - this.target) < 0.0001) this.current = this.target;
    this.mouse.x = lerp(this.mouse.x, this.mouse.targetX, 0.16);
    this.mouse.y = lerp(this.mouse.y, this.mouse.targetY, 0.16);
    this.mouse.active = lerp(this.mouse.active, this.mouse.targetActive, 0.12);
    this.updatePair();

    const last = this.dataSets.length - 1;
    const clampedCurrent = clamp(this.current, 0, last);
    const morph = clampedCurrent - Math.floor(clampedCurrent);
    const background = hexToRgb(this.settings.bgColor);
    const dpr = Math.min(2.25, window.devicePixelRatio || 1);
    const pointSize = Math.min(this.canvas.clientWidth / this.cols, this.canvas.clientHeight / this.rows) * Number(this.settings.pointSize);
    const time = (performance.now() - this.startTime) * 0.001;
    const idleAmount = 1;

    this.regl.poll();
    this.regl.clear({ color: [...background, transparentBackground ? 0 : 1], depth: 1 });
    this.drawPoints({
      morph,
      mouse: [this.mouse.x, this.mouse.y],
      mouseActive: this.mouse.active,
      radius: Number(this.settings.radius),
      pull: Number(this.settings.pull),
      aspect: this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight),
      pointSize,
      dpr,
      circle: this.settings.shape === 'circle' ? 1 : 0,
      time,
      idleAmount,
      microDriftEnabled: this.settings.microDrift ? 1 : 0,
      noiseFieldEnabled: this.settings.noiseField ? 1 : 0,
      microDriftStrength: Number(this.settings.microDriftStrength ?? 0.85),
      noiseFieldStrength: Number(this.settings.noiseFieldStrength ?? 0.95),
      gridStep: [2 / Math.max(1, this.cols), 2 / Math.max(1, this.rows)],
      count: this.particleCount
    });
    this.onFrame({ current: clampedCurrent, imageCount: this.images.length, activeCount: this.dataSets[Math.round(clampedCurrent)]?.activeCount || 0 });
  }

  start() {
    if (this.frameLoop) return;
    this.frameLoop = this.regl.frame(() => this.render());
  }

  stop() {
    this.frameLoop?.cancel();
    this.frameLoop = null;
  }

  exportPNG(filename = `dither-morph-${Date.now()}.png`, { transparentBackground = false } = {}) {
    this.render({ transparentBackground });
    const link = document.createElement('a');
    link.download = filename;
    link.href = this.canvas.toDataURL('image/png');
    link.click();
    if (transparentBackground) this.render();
  }

  destroy() {
    clearTimeout(this.rebuildTimer);
    this.stop();
    this.resizeObserver.disconnect();
    this.regl.destroy();
  }
}
