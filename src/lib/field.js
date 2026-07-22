const bayer8 = [
  0,48,12,60,3,51,15,63,
  32,16,44,28,35,19,47,31,
  8,56,4,52,11,59,7,55,
  40,24,36,20,43,27,39,23,
  2,50,14,62,1,49,13,61,
  34,18,46,30,33,17,45,29,
  10,58,6,54,9,57,5,53,
  42,26,38,22,41,25,37,21
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function hexToRgb(hex) {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function part1By1(number) {
  let n = number & 0x0000ffff;
  n = (n | (n << 8)) & 0x00ff00ff;
  n = (n | (n << 4)) & 0x0f0f0f0f;
  n = (n | (n << 2)) & 0x33333333;
  n = (n | (n << 1)) & 0x55555555;
  return n;
}

function morton(x, y) {
  return (part1By1(y) << 1) | part1By1(x);
}

export function getSourceDimensions(source) {
  return {
    width: source.naturalWidth || source.videoWidth || source.width,
    height: source.naturalHeight || source.videoHeight || source.height
  };
}

export function fitContain(sourceWidth, sourceHeight, destinationWidth, destinationHeight, padding = 0.065) {
  const maxWidth = destinationWidth * (1 - padding * 2);
  const maxHeight = destinationHeight * (1 - padding * 2);
  const scale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return { x: (destinationWidth - width) / 2, y: (destinationHeight - height) / 2, width, height };
}

export function createThumbnail(source) {
  const canvas = document.createElement('canvas');
  canvas.width = 220;
  canvas.height = 150;
  const context = canvas.getContext('2d');
  context.fillStyle = '#eee';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const dimensions = getSourceDimensions(source);
  const fit = fitContain(dimensions.width, dimensions.height, canvas.width, canvas.height, 0);
  context.drawImage(source, fit.x, fit.y, fit.width, fit.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export async function fileToImage(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file);
    } catch (error) {
      console.warn('createImageBitmap failed; using an HTMLImageElement.', error);
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Could not load ${file.name}`)); };
    image.src = url;
  });
}

export function createDemoCanvas(kind, label) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const context = canvas.getContext('2d');
  context.fillStyle = '#f7f5ef';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#111';
  context.fillStyle = '#111';
  context.lineWidth = 36;
  context.lineCap = 'round';
  context.lineJoin = 'round';

  if (kind === 0) {
    context.beginPath(); context.arc(600, 390, 250, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.moveTo(430, 390); context.quadraticCurveTo(600, 180, 770, 390); context.quadraticCurveTo(600, 600, 430, 390); context.stroke();
    context.beginPath(); context.arc(600, 390, 52, 0, Math.PI * 2); context.fill();
  } else if (kind === 1) {
    context.save(); context.translate(600, 390);
    for (let index = 0; index < 6; index += 1) { context.rotate(Math.PI / 3); context.strokeRect(-80, -280, 160, 220); }
    context.restore(); context.beginPath(); context.arc(600, 390, 110, 0, Math.PI * 2); context.stroke();
  } else {
    context.beginPath(); context.moveTo(310, 525); context.lineTo(600, 195); context.lineTo(890, 525); context.closePath(); context.stroke();
    context.beginPath(); context.moveTo(410, 525); context.lineTo(790, 525); context.stroke();
    context.beginPath(); context.arc(600, 435, 56, 0, Math.PI * 2); context.fill();
  }
  context.font = '700 34px Inter, Arial, sans-serif';
  context.textAlign = 'center';
  context.fillText(label, 600, 710);
  return canvas;
}

export function createDitherDataSet(source, { cols, rows, contrast, invert, colorMode, inkColor }) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#fff';
  context.fillRect(0, 0, cols, rows);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  const dimensions = getSourceDimensions(source);
  const fit = fitContain(dimensions.width, dimensions.height, cols, rows);
  context.drawImage(source, fit.x, fit.y, fit.width, fit.height);
  const pixels = context.getImageData(0, 0, cols, rows).data;
  const points = [];

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const pixelIndex = (y * cols + x) * 4;
      const red = pixels[pixelIndex] / 255;
      const green = pixels[pixelIndex + 1] / 255;
      const blue = pixels[pixelIndex + 2] / 255;
      const alpha = pixels[pixelIndex + 3] / 255;
      const luma = red * 0.2126 + green * 0.7152 + blue * 0.0722;
      let ink = invert ? luma : 1 - luma;
      ink = clamp((ink - 0.5) * contrast + 0.5, 0, 1) * alpha;
      const threshold = (bayer8[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
      if (ink <= threshold) continue;
      points.push({
        x: ((x + 0.5) / cols) * 2 - 1,
        y: 1 - ((y + 0.5) / rows) * 2,
        color: colorMode === 'mono' ? inkColor : [red, green, blue],
        order: morton(x, y)
      });
    }
  }
  points.sort((a, b) => a.order - b.order);
  return { points, activeCount: points.length };
}
