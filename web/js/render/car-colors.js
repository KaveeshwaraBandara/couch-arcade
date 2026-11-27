// Paints a Kenney car in any colour. The source cars are orange (hue ~24°) with white windows,
// so we swap the hue and saturation of the orange pixels and keep their light and shade.
// Plain canvas code (no PixiJS), so the phone's car picker can use it too.

import { CAR_MODELS } from "../sim/constants.js";

export { CAR_MODELS };

// Which of the 5 car shapes a car uses (players pick one later; until then it follows the colour).
export const carModel = (car) => car.model ?? car.color;

// A small picture of a car in a colour, as an image URL (for HTML such as the results podium).
const iconCache = new Map();
export function carIcon(model, hex) {
  const key = `${model % CAR_MODELS}:${hex}`;
  if (!iconCache.has(key)) {
    iconCache.set(key, loadImage(carImageUrl(model)).then((img) => recolorCar(img, hex).toDataURL()));
  }
  return iconCache.get(key);
}

export function carImageUrl(model) {
  return `${import.meta.env.BASE_URL}assets/cars/car_${(model % CAR_MODELS) + 1}.png`;
}

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Couldn't load ${url}`));
    img.src = url;
  });
}

// Returns a new canvas with the car's orange body repainted in `hex` (like "#3fa7ff").
export function recolorCar(img, hex) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  const [th, ts, tl] = rgbToHsl(...hexToRgb(hex));
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const [h, s, l] = rgbToHsl(px[i], px[i + 1], px[i + 2]);
    // Only the orange paint: saturated and in the orange hue band. Windows and outlines stay.
    if (s < 0.3 || h < 10 / 360 || h > 40 / 360) continue;
    const nl = Math.min(0.95, tl * (l / 0.5)); // 0.5 is the lightness of the main body colour
    const ns = Math.min(1, ts * (s / 0.82));
    const [r, gg, b] = hslToRgb(th, ns, nl);
    px[i] = r; px[i + 1] = gg; px[i + 2] = b;
  }
  g.putImageData(data, 0, 0);
  return c;
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(v * 255));
}
