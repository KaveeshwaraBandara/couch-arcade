// Every Lagoon Links texture, drawn in code on 2D canvases (no image files to license): carpet felt,
// sand, deck planks, the teak borders, the stone under raised greens, bamboo, a crate, a tiki face,
// rubber, golf-ball dimples, and the flags and signs with each hole's number.
// Made once, the first time the 3D view loads, and shared by every hole.
import * as THREE from "three";
import { canvasTex, noiseCanvas, normalFromHeight, rand } from "../../../render3d/util.js";

const FONT = "'Bricolage Grotesque', system-ui, sans-serif";
let made = null;

export function textures() {
  if (!made) made = makeAll();
  return made;
}

function speckle(g, w, h, r, n, colors, size = 1.5) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.fillRect(r() * w, r() * h, size * (0.5 + r()), size * (0.5 + r()));
  }
}

function makeAll() {
  // Carpet felt: a fine needle-punched pile, the same green everywhere (real courses are one roll).
  const felt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#3f9b45";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, rand(11), 9000, ["#378c3d", "#47a64d", "#3a9341", "#4cab52", "#33853a"], 1.2);
  }, { repeat: true });
  const feltBump = noiseCanvas(256, 256, 12, (g, w, h, r) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 12000, ["#6a6a6a", "#999", "#757575", "#8c8c8c"], 1.1);
  });
  const feltNormal = normalFromHeight(feltBump, 1.4);

  const sand = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#e3c98f";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, rand(21), 14000, ["#d6b97c", "#efd8a3", "#c9a96b", "#f4e2b6", "#dcc188"], 1.3);
  }, { repeat: true });
  const sandNormal = normalFromHeight(noiseCanvas(256, 256, 22, (g, w, h, r) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 9000, ["#5a5a5a", "#a8a8a8"], 1.6);
  }), 2.2);

  // Deck planks across a bridge, one board per fifth of a tile.
  const planks = canvasTex(256, 256, (g, w, h) => {
    const r = rand(31);
    for (let i = 0; i < 5; i++) {
      const y = (i * h) / 5;
      const base = 150 + r() * 30;
      g.fillStyle = `rgb(${base}, ${base * 0.68}, ${base * 0.42})`;
      g.fillRect(0, y, w, h / 5);
      grain(g, 0, y + 2, w, h / 5 - 4, r, `rgba(80,45,20,0.22)`);
      g.fillStyle = "rgba(40,22,10,0.75)";
      g.fillRect(0, y, w, 2.5);
      g.fillStyle = "rgba(60,40,25,0.8)"; // nail heads
      for (const x of [w * 0.12, w * 0.88]) { g.beginPath(); g.arc(x, y + h / 10, 2.2, 0, Math.PI * 2); g.fill(); }
    }
  }, { repeat: true });

  // The borders: oiled teak, grain running along the beam.
  const teak = canvasTex(512, 64, (g, w, h) => {
    const r = rand(41);
    g.fillStyle = "#9a5f33";
    g.fillRect(0, 0, w, h);
    grain(g, 0, 0, w, h, r, "rgba(70,35,12,0.35)", 22);
    grain(g, 0, 0, w, h, r, "rgba(200,140,80,0.18)", 12);
  }, { repeat: true });
  const teakTop = canvasTex(512, 64, (g, w, h) => {
    const r = rand(42);
    g.fillStyle = "#c08453";
    g.fillRect(0, 0, w, h);
    grain(g, 0, 0, w, h, r, "rgba(110,60,25,0.3)", 18);
  }, { repeat: true });

  // Rounded beach stones in mortar, for the walls under raised greens and round the pools.
  const stoneHeight = noiseCanvas(256, 256, 51, (g, w, h, r) => {
    g.fillStyle = "#202020";
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 6; row++) {
      let x = -r() * 30;
      const y = row * (h / 6);
      while (x < w) {
        const sw = 30 + r() * 40;
        const v = 150 + r() * 90;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.beginPath();
        g.roundRect(x + 2, y + 2, sw - 4, h / 6 - 4, 10);
        g.fill();
        if (x + sw > w) { g.beginPath(); g.roundRect(x + 2 - w, y + 2, sw - 4, h / 6 - 4, 10); g.fill(); }
        x += sw;
      }
    }
  });
  const stone = canvasTex(256, 256, (g, w, h) => {
    const d = stoneHeight.getContext("2d").getImageData(0, 0, w, h).data;
    const img = g.createImageData(w, h);
    const r = rand(52);
    for (let i = 0; i < w * h; i++) {
      const v = d[i * 4] / 255;
      const n = 0.85 + r() * 0.3;
      const mortar = v < 0.2;
      img.data[i * 4] = (mortar ? 120 : 150 + v * 60) * n;
      img.data[i * 4 + 1] = (mortar ? 112 : 136 + v * 52) * n;
      img.data[i * 4 + 2] = (mortar ? 100 : 118 + v * 44) * n;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { repeat: true });
  const stoneNormal = normalFromHeight(stoneHeight, 3.5);

  // Bamboo: green-gold culm with a ring at each node, along u.
  const bamboo = canvasTex(256, 64, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#9aa64a");
    grad.addColorStop(0.5, "#c9c46a");
    grad.addColorStop(1, "#8a9440");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const r = rand(61);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(90,100,30,${0.1 + r() * 0.15})`;
      g.fillRect(0, r() * h, w, 1);
    }
    for (const x of [0, w / 2]) {
      g.fillStyle = "#6b7428";
      g.fillRect(x, 0, 5, h);
      g.fillStyle = "rgba(240,235,170,0.6)";
      g.fillRect(x + 5, 0, 2, h);
    }
  }, { repeat: true });

  // A shipping crate: planks with a dark frame and a cross brace.
  const crate = canvasTex(256, 256, (g, w, h) => {
    const r = rand(71);
    for (let i = 0; i < 4; i++) {
      const v = 165 + r() * 30;
      g.fillStyle = `rgb(${v},${v * 0.74},${v * 0.46})`;
      g.fillRect(0, (i * h) / 4, w, h / 4);
      grain(g, 0, (i * h) / 4, w, h / 4, r, "rgba(90,50,20,0.25)", 6);
      g.fillStyle = "rgba(60,30,10,0.6)";
      g.fillRect(0, (i * h) / 4, w, 2);
    }
    g.strokeStyle = "#6b4122";
    g.lineWidth = 22;
    g.strokeRect(11, 11, w - 22, h - 22);
    g.beginPath();
    g.moveTo(20, 20);
    g.lineTo(w - 20, h - 20);
    g.stroke();
    g.fillStyle = "#3b3b3b";
    for (const [x, y] of [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]]) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
  });

  // A carved tiki face, wrapped round the spinner's post (the face is at u = 0.5).
  const tiki = canvasTex(512, 256, (g, w, h) => {
    const r = rand(81);
    g.fillStyle = "#7b4a2a";
    g.fillRect(0, 0, w, h);
    grain(g, 0, 0, w, h, r, "rgba(40,20,8,0.3)", 30, true);
    const cx = w / 2;
    g.fillStyle = "#2c160a";
    g.strokeStyle = "#e8c07a";
    g.lineWidth = 6;
    // Brow, eyes, nose and the big grin.
    g.fillRect(cx - 100, 40, 200, 14);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(cx + s * 52, 86, 34, 24, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = "#f2e3b5";
      g.beginPath();
      g.arc(cx + s * 52, 86, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#2c160a";
    }
    g.beginPath();
    g.moveTo(cx, 98);
    g.lineTo(cx - 18, 150);
    g.lineTo(cx + 18, 150);
    g.closePath();
    g.fill();
    g.beginPath();
    g.roundRect(cx - 80, 168, 160, 54, 20);
    g.fill();
    g.stroke();
    g.fillStyle = "#f2e3b5";
    for (let i = -3; i <= 3; i++) g.fillRect(cx + i * 21 - 7, 176, 14, 18);
    // Carved bands round the rest of the post.
    g.fillStyle = "#a0683c";
    for (const y of [14, h - 20]) g.fillRect(0, y, w, 8);
    g.fillStyle = "#c33f2a";
    for (let x = 0; x < w; x += 32) { if (Math.abs(x - cx) > 130) { g.beginPath(); g.moveTo(x, 70); g.lineTo(x + 16, 120); g.lineTo(x, 170); g.lineTo(x - 16, 120); g.fill(); } }
  });

  // The spinner's bar: painted planks in tropical stripes.
  const bar = canvasTex(512, 64, (g, w, h) => {
    const cols = ["#e0533a", "#f2c14e", "#2fa3a8", "#f2efe0"];
    for (let i = 0; i < 16; i++) {
      g.fillStyle = cols[i % cols.length];
      g.fillRect((i * w) / 16, 0, w / 16 + 1, h);
    }
    const r = rand(91);
    grain(g, 0, 0, w, h, r, "rgba(60,30,10,0.18)", 10);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(0, 0, w, 3);
    g.fillRect(0, h - 3, w, 3);
  });

  // A bumper's rubber: a soft red with a white band round the middle.
  const rubber = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = "#d8402f";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#f4f0e6";
    g.fillRect(0, h * 0.38, w, h * 0.24);
    speckle(g, w, h, rand(101), 600, ["rgba(0,0,0,0.08)", "rgba(255,255,255,0.06)"], 2);
  });

  // Golf-ball dimples: rows of little dents, as a normal map.
  const dimples = normalFromHeight(noiseCanvas(256, 128, 111, (g, w, h) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 32; col++) {
        const x = (col + (row % 2) * 0.5) * (w / 32), y = (row + 0.5) * (h / 16);
        const rg = g.createRadialGradient(x, y, 0, x, y, 3.6);
        rg.addColorStop(0, "#666");
        rg.addColorStop(1, "#fff");
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, 3.6, 0, Math.PI * 2);
        g.fill();
      }
    }
  }), 1.6);

  // Grass and earth detail for the island (greyscale: multiplied by the ground's own colours).
  const ground = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#d8d8d8";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, rand(121), 16000, ["#bcbcbc", "#f0f0f0", "#cacaca", "#fff", "#b0b0b0"], 1.6);
  }, { repeat: true });
  const groundNormal = normalFromHeight(noiseCanvas(256, 256, 122, (g, w, h, r) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 9000, ["#5c5c5c", "#a4a4a4"], 2);
  }), 1.8);

  // Palm fronds: a midrib with leaflets, on transparency.
  const frond = canvasTex(256, 64, (g, w, h) => {
    const r = rand(131);
    g.strokeStyle = "#5f7a2a";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    g.stroke();
    for (let x = 6; x < w - 4; x += 5) {
      const len = (h / 2 - 2) * Math.sin(Math.PI * (0.15 + 0.85 * (x / w)) ** 0.8) * (0.85 + r() * 0.15);
      const shade = 90 + r() * 50;
      g.strokeStyle = `rgb(${shade * 0.45},${shade},${shade * 0.35})`;
      g.lineWidth = 3.2;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(x, h / 2);
        g.quadraticCurveTo(x + 6, h / 2 + s * len * 0.6, x + 12, h / 2 + s * len);
        g.stroke();
      }
    }
  });
  const bark = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = "#8d6e4f";
    g.fillRect(0, 0, w, h);
    const r = rand(141);
    for (let y = 0; y < h; y += 9 + r() * 4) {
      g.fillStyle = `rgba(60,40,25,${0.4 + r() * 0.3})`;
      g.fillRect(0, y, w, 2.5);
      g.fillStyle = "rgba(190,160,120,0.25)";
      g.fillRect(0, y + 3, w, 2);
    }
  }, { repeat: true });

  // Foliage for the shrubs: a dense mat of small leaves, light on top, darker in the gaps.
  const leafHeight = noiseCanvas(256, 256, 151, (g, w, h, r) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI, l = 7 + r() * 8;
      const v = 90 + r() * 165;
      g.fillStyle = `rgb(${v},${v},${v})`;
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
        g.beginPath();
        g.ellipse(x + ox, y + oy, l, l * 0.42, a, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  const leaves = canvasTex(256, 256, (g, w, h) => {
    const d = leafHeight.getContext("2d").getImageData(0, 0, w, h).data;
    const img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const v = d[i * 4] / 255;
      img.data[i * 4] = 18 + v * 70;
      img.data[i * 4 + 1] = 42 + v * 120;
      img.data[i * 4 + 2] = 16 + v * 40;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { repeat: true });
  const leavesNormal = normalFromHeight(leafHeight, 2.5);

  // A flower: five white petals round a golden middle (tinted per flower).
  const flower = canvasTex(64, 64, (g, w) => {
    const c = w / 2;
    g.fillStyle = "#fff";
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.beginPath();
      g.ellipse(c + Math.cos(a) * 14, c + Math.sin(a) * 14, 13, 8, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#ffd54a";
    g.beginPath();
    g.arc(c, c, 6, 0, Math.PI * 2);
    g.fill();
  });

  return {
    leaves, leavesNormal, flower,
    felt, feltNormal, sand, sandNormal, planks, teak, teakTop, stone, stoneNormal, bamboo, crate, tiki, bar,
    rubber, dimples, ground, groundNormal, frond, bark,
  };
}

// Lines of wood grain across a rectangle (wobbly, so it doesn't look ruled).
function grain(g, x, y, w, h, r, color, n = 8, vertical = false) {
  g.strokeStyle = color;
  g.lineWidth = 1.2;
  for (let i = 0; i < n; i++) {
    const p = r();
    g.beginPath();
    for (let s = 0; s <= 20; s++) {
      const t = s / 20;
      const a = (vertical ? x + p * w : y + p * h) + Math.sin(t * 9 + p * 20) * 1.8 + (r() - 0.5);
      if (vertical) g.lineTo(a, y + t * h);
      else g.lineTo(x + t * w, a);
    }
    g.stroke();
  }
}

// The flag on each pin: the hole's number on a sunny yellow pennant.
export function flagTexture(n) {
  return canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = "#f6c945";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#e0533a";
    g.fillRect(0, h - 22, w, 22);
    g.fillStyle = "#1d2a3a";
    g.font = `900 112px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), w / 2, h / 2 - 8);
  });
}

// The sign at each tee: "3", "Par 3" and the hole's name, painted on driftwood.
export function signTexture(n, par, name) {
  return canvasTex(512, 256, (g, w, h) => {
    const r = rand(200 + n);
    g.fillStyle = "#b38457";
    g.beginPath();
    g.roundRect(4, 4, w - 8, h - 8, 26);
    g.fill();
    grain(g, 0, 0, w, h, r, "rgba(90,55,25,0.3)", 26);
    g.strokeStyle = "#6a4423";
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(9, 9, w - 18, h - 18, 22);
    g.stroke();
    g.fillStyle = "#f6c945";
    g.beginPath();
    g.arc(120, h / 2, 82, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1d2a3a";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `900 120px ${FONT}`;
    g.fillText(String(n), 120, h / 2 + 6);
    g.textAlign = "left";
    g.fillStyle = "#fff8e6";
    g.font = `900 64px ${FONT}`;
    g.fillText(`Par ${par}`, 228, 92);
    g.font = `800 38px ${FONT}`;
    g.fillText(name, 228, 168, w - 250);
  });
}

// A dash for the aim line, tiled along it.
export function dashTexture() {
  const t = canvasTex(64, 16, (g, w, h) => {
    g.fillStyle = "#fff";
    g.beginPath();
    g.roundRect(4, 3, w * 0.55, h - 6, (h - 6) / 2);
    g.fill();
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
