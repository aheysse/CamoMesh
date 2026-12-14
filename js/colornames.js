// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Plain English names for colours, so a picked colour gets a readable label.
const NAMES = [
  ['Black', '#1C1C1A'], ['Charcoal', '#3A3C3A'], ['Dark grey', '#555855'], ['Grey', '#808380'], ['Stone grey', '#9A9E9A'],
  ['Light grey', '#C4C7C3'], ['Off-white', '#E9E8E1'], ['White', '#F7F7F4'],
  ['Sand', '#D8C8A2'], ['Desert tan', '#E5D7B3'], ['Khaki', '#B5A77E'], ['Light khaki', '#CFC39A'], ['Tan', '#C2A27A'],
  ['Caramel', '#AE835B'], ['Light brown', '#A88C68'], ['Brown', '#7A5A40'], ['Earth brown', '#8B6B4A'], ['Bark brown', '#5E4634'],
  ['Dark brown', '#4A3628'], ['Dark chocolate', '#3E2A1E'], ['Clay', '#A86F4A'], ['Rust', '#8E4A2A'],
  ['Olive', '#6B6A3C'], ['Olive green', '#68724D'], ['Light olive', '#8C8A5A'], ['Sage', '#8E9470'], ['Moss green', '#5E6A3A'],
  ['Forest green', '#3E4F35'], ['Dark green', '#2F3D28'], ['Jungle green', '#4A5A38'], ['Pale olive', '#B7B08A'],
  ['Green', '#4F7A3A'], ['Leaf green', '#7EA04E'], ['Mint', '#A8D0B0'],
  ['Navy', '#2B3A4E'], ['Slate blue', '#5F6F80'], ['Blue grey', '#8A98A8'], ['Blue', '#3A64A8'], ['Sky blue', '#8CB8DA'],
  ['Red', '#A83A2E'], ['Orange', '#C8742E'], ['Yellow', '#D8B83A'], ['Purple', '#5E4A7A'], ['Pink', '#D89AA8'],
];

export function lab(hex) {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const x = (0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047;
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const z = (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

const TABLE = NAMES.map(([n, h]) => [n, lab(h)]);

/** CIEDE2000 colour difference between two Lab colours (how different they look). */
export function labDist(p, q) {
  const [L1, a1, b1] = p, [L2, a2, b2] = q;
  const d2r = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (b, a) => { if (b === 0 && a === 0) return 0; const v = Math.atan2(b, a) / d2r; return v < 0 ? v + 360 : v; };
  const h1p = h(b1, a1p), h2p = h(b2, a2p);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * d2r);
  const Lpm = (L1 + L2) / 2, Cpm = (C1p + C2p) / 2;
  let hpm = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hpm = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
    else hpm = (h1p + h2p) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hpm - 30) * d2r) + 0.24 * Math.cos(2 * hpm * d2r) + 0.32 * Math.cos((3 * hpm + 6) * d2r) - 0.2 * Math.cos((4 * hpm - 63) * d2r);
  const dTheta = 30 * Math.exp(-(((hpm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lpm - 50) ** 2) / Math.sqrt(20 + (Lpm - 50) ** 2), Sc = 1 + 0.045 * Cpm, Sh = 1 + 0.015 * Cpm * T;
  const Rt = -Math.sin(2 * dTheta * d2r) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}

export function nearestColorName(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 'Colour';
  const L = lab(hex);
  let best = 'Colour', bd = Infinity;
  for (const [n, c] of TABLE) {
    const d = (L[0] - c[0]) ** 2 + (L[1] - c[1]) ** 2 + (L[2] - c[2]) ** 2;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
