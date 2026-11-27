// Loads the game's images once and hands out PixiJS textures (Kenney CC0 art, see assets/CREDITS.md).
import { Assets, Texture } from "pixi.js";
import { COLORS } from "../sim/index.js";
import { CAR_MODELS, carImageUrl, loadImage, recolorCar } from "./car-colors.js";

const base = `${import.meta.env.BASE_URL}assets/`;

const FILES = {
  grass: "track/grass.png",
  asphalt: "track/asphalt.png",
  treeLarge: "track/tree_large.png",
  treeSmall: "track/tree_small.png",
  tiresRed: "track/tires_red.png",
  tiresWhite: "track/tires_white.png",
  cone: "track/cone.png",
  barrelRed: "track/barrel_red.png",
  barrelBlue: "track/barrel_blue.png",
  smoke: "fx/smoke.png",
  glow: "fx/glow.png",
  flame: "fx/flame.png",
  streak: "fx/streak.png",
  star: "fx/star.png",
};

export async function loadTextures() {
  const entries = Object.entries(FILES);
  const loaded = await Assets.load(entries.map(([, f]) => base + f));
  const tex = {};
  for (const [key, f] of entries) tex[key] = loaded[base + f];

  // Car images are recoloured per player colour on first use, then cached.
  const carImages = await Promise.all(Array.from({ length: CAR_MODELS }, (_, m) => loadImage(carImageUrl(m))));
  const carCache = new Map();
  tex.car = (model, color) => {
    const key = `${model % CAR_MODELS}:${color % COLORS.length}`;
    if (!carCache.has(key)) {
      carCache.set(key, Texture.from(recolorCar(carImages[model % CAR_MODELS], COLORS[color % COLORS.length])));
    }
    return carCache.get(key);
  };
  tex.grain = Texture.from(makeGrain(64));
  return tex;
}

// A small tile of random light and dark specks, laid over the asphalt so it doesn't look flat.
function makeGrain(size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rand() < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.floor(rand() * 22);
  }
  g.putImageData(img, 0, 0);
  return c;
}
