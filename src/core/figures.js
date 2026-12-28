// The figures, described as signed distance functions: sampled as particles for the portal, or turned into a mesh for the glass.
const len = Math.hypot, { max, min, abs, sqrt, cos, sin, PI } = Math;
const clamp01 = (v) => max(0, min(1, v));
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const ell = (x, y, z, rx, ry, rz) => { const k0 = len(x / rx, y / ry, z / rz), k1 = len(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-6 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
const capsule = (x, y, z, ax, ay, az, bx, by, bz, r) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az, h = min(1, max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz))); return len(px - dx * h, py - dy * h, pz - dz * h) - r; };

const box3 = (x, y, z, a, b, c, r) => { const q = abs(x) - a + r, w = abs(y) - b + r, e = abs(z) - c + r; return len(max(q, 0), max(w, 0), max(e, 0)) + min(max(q, w, e), 0) - r; };

const stripe = (x, y) => sin((y + abs(x) * 0.35) * 118);
// striped headcloth: cap, wings widening to the shoulders, two bands down the chest, brow band
function nemes(x, y, z) {
  const far = len(x, y - 0.07, z) - 0.54; if (far > 0.1) return far; // nothing to work out this far away
  const ax = abs(x), down = clamp01((0.34 - y) / 0.42), wing = 0.155 + 0.125 * down ** 1.3, low = clamp01(-y / 0.3);
  let d = smin(ell(x, y - 0.29, z + 0.02, 0.178, 0.175, 0.185), box3(ax - wing * 0.5, y - 0.12, z + 0.05, wing * 0.5, 0.215, 0.07, 0.03), 0.05);
  d = max(d, -box3(x, y - 0.13, z - 0.2, 0.122, 0.2, 0.145, 0.06)); d = min(d, box3(ax - 0.17 + 0.04 * low, y + 0.17, z - 0.125 - 0.06 * low, 0.052, 0.155, 0.02, 0.012)) - 0.0028 * stripe(x, y);
  return min(d, max(ell(x, y - 0.29, z + 0.02, 0.189, 0.186, 0.196), abs(y - 0.335) - 0.017));
}
function face(x, y, z, nose = true) {
  const far = len(x, y - 0.15, z - 0.08) - 0.25; if (far > 0.1) return far;
  const ax = abs(x); let d = smin(ell(x, y - 0.17, z - 0.06, 0.128, 0.175, 0.125), ell(x, y - 0.045, z - 0.115, 0.062, 0.045, 0.06), 0.05); d = smin(d, ell(ax - 0.066, y - 0.125, z - 0.135, 0.042, 0.04, 0.035), 0.03);
  d = max(d, -ell(ax - 0.052, y - 0.222, z - 0.2, 0.043, 0.022, 0.034)); d = min(d, ell(ax - 0.052, y - 0.222, z - 0.152, 0.036, 0.015, 0.022));                  // eyes
  d = smin(d, nose ? capsule(x, y, z, 0, 0.245, 0.178, 0, 0.145, 0.212, 0.018) : capsule(x, y, z, 0, 0.245, 0.172, 0, 0.16, 0.176, 0.016), 0.022); d = smin(d, ell(x, y - 0.088, z - 0.178, 0.042, 0.015, 0.022), 0.008); // nose, lips
  d = min(d, capsule(ax, y, z, 0.022, 0.258, 0.182, 0.098, 0.262, 0.14, 0.0105)); return min(d, ell(ax - 0.137, y - 0.19, z - 0.055, 0.02, 0.045, 0.03));          // brows, ears
}
const beard = (x, y, z) => capsule(x, y, z, 0, 0.02, 0.17, 0, -0.17, 0.2, 0.025 + 0.012 * clamp01((0.02 - y) / 0.19));
const cobra = (x, y, z) => min(capsule(x, y, z, 0, 0.33, 0.185, 0, 0.395, 0.205, 0.012), ell(x, y - 0.385, z - 0.207, 0.027, 0.034, 0.011), ell(x, y - 0.425, z - 0.217, 0.013, 0.013, 0.02));

// A pharaoh: headcloth, cobra, beard and a broad collar. Height is about 1, facing +z.
function pharaoh(x, y, z) {
  const d = max(ell(x, y + 0.43, z + 0.01, 0.37, 0.215, 0.17), -(y + 0.475));
  return min(smin(d, capsule(x, y, z, 0, 0.02, 0.01, 0, -0.22, 0, 0.082), 0.05), nemes(x, y, z), face(x, y, z), beard(x, y, z), cobra(x, y, z));
}
// blue enamel: the stripes of the headcloth, eyes, brows and rows of the collar
pharaoh.tint = (x, y, z) => {
  const ax = abs(x); if (ax < 0.125 && y > -0.03 && y < 0.31 && z > 0.05) return (abs(y - 0.262) < 0.016 && ax > 0.015) || len((ax - 0.052) / 0.036, (y - 0.222) / 0.015) < 0.62 ? 1 : 0;
  if (ax < 0.045 && z > 0.12) return y < 0 && sin(y * 190) > 0.55 ? 1 : 0; if (abs(y - 0.335) < 0.02) return 0;
  if (y > -0.02 || (ax > 0.09 && ax < 0.235 && y > -0.335 && z > 0.09)) return stripe(x, y) > 0.1 ? 1 : 0;
  const r = len(x * 0.85, (y + 0.10) * 1.1); return r < 0.345 && sin(r * 150) > 0.15 ? 1 : 0;
};
// The Great Sphinx, lying on a low base, turned to the right by `turn`. Its nose has been missing for centuries.
const HEAD = 0.56;
function sphinx(turn) {
 const C = cos(turn), S = sin(turn), local = (x, z) => [x * C - z * S, x * S + z * C + 0.04];
 const body = (x, y, z) => {
  const [u, w] = local(x, z), au = abs(u), hx = u / HEAD, hy = (y - 0.10) / HEAD, hz = (w - 0.13) / HEAD;
  let d = box3(u, y + 0.30, w + 0.12, 0.115, 0.125, 0.35, 0.09); d = smin(d, ell(au - 0.10, y + 0.32, w + 0.34, 0.085, 0.145, 0.16), 0.05); d = smin(d, ell(u, y + 0.19, w - 0.13, 0.13, 0.21, 0.13), 0.07);
  d = smin(d, box3(au - 0.09, y + 0.405, w - 0.34, 0.043, 0.04, 0.24, 0.03), 0.03); d = smin(d, box3(au - 0.165, y + 0.412, w + 0.22, 0.036, 0.034, 0.14, 0.025), 0.02);
  d = min(d, capsule(u, y, w, 0.205, -0.42, -0.40, 0.215, -0.42, -0.02, 0.019)); d = smin(d, capsule(u, y, w, 0, -0.06, 0.14, 0, 0.12, 0.14, 0.055), 0.05);
  d = min(d, box3(u, y + 0.468, w - 0.03, 0.235, 0.024, 0.57, 0.008)); return min(d, min(nemes(hx, hy, hz), face(hx, hy, hz, false)) * HEAD);
 };
 body.tint = (x, y, z) => { const [u, w] = local(x, z), hx = u / HEAD, hy = (y - 0.10) / HEAD, hz = (w - 0.13) / HEAD; return min(nemes(hx, hy, hz), face(hx, hy, hz, false)) < 0.012 ? pharaoh.tint(hx, hy, hz) : 0; };
 return body;
}

// Khufu's ship: a long hull with raised ends, a cabin and five pairs of oars.
function ship(x, y, z) {
  const q = x / 0.5, r = sqrt(max(0, 1 - q * q)), keel = 0.17 * q * q - 0.13, h = 0.085 * r + 0.016, w = 0.125 * r + 0.014, az = abs(z);
  let d = max((len((y - keel) / h, z / w) - 1) * min(h, w) * 0.8, y - keel - 0.018, abs(x) - 0.5);
  d = min(d, capsule(x, y, z, 0.485, 0.035, 0, 0.555, 0.30, 0, 0.02), ell(x - 0.56, y - 0.325, z, 0.036, 0.032, 0.036), capsule(x, y, z, -0.485, 0.035, 0, -0.565, 0.20, 0, 0.02), capsule(x, y, z, -0.565, 0.20, 0, -0.50, 0.31, 0, 0.018), ell(x + 0.485, y - 0.32, z, 0.036, 0.03, 0.034));
  d = min(d, box3(x + 0.12, y + 0.045, z, 0.15, 0.075, 0.066, 0.008), box3(x + 0.12, y - 0.036, z, 0.175, 0.012, 0.084, 0.006), box3(x - 0.17, y - 0.02, z, 0.085, 0.010, 0.066, 0.006), capsule(abs(x - 0.17), y, az, 0.072, -0.10, 0.052, 0.072, 0.02, 0.052, 0.011));
  for (let i = 0; i < 5; i++) { const o = 0.30 - i * 0.135; d = min(d, capsule(x, y, az, o, -0.05, 0.075, o - 0.09, -0.27, 0.19, 0.0125), ell(x - o + 0.105, y + 0.30, az - 0.205, 0.028, 0.055, 0.014)); }
  return d;
}
// Menkaure in the white crown.
function king(x, y, z) {
  const s = 0.86, Y = (y + 0.21) / s; x /= s; z /= s;
  let c = smin(ell(x, Y - 0.36, z + 0.03, 0.166, 0.20, 0.178), ell(x, Y - 0.54, z + 0.055, 0.118, 0.20, 0.122), 0.08); c = smin(c, capsule(x, Y, z, 0, 0.6, -0.06, 0, 0.74, -0.065, 0.05), 0.07); c = smin(c, ell(x, Y - 0.775, z + 0.065, 0.07, 0.062, 0.07), 0.03);
  c = max(c, (0.285 + (z - 0.18) * 0.56 - Y) * 0.87);
  let d = max(ell(x, Y + 0.33, z + 0.01, 0.32, 0.17, 0.15), -(Y + 0.32)); d = smin(d, capsule(x, Y, z, 0, 0.05, 0, 0, -0.22, 0, 0.082), 0.05); d = min(d, ell(x, Y - 0.17, z + 0.02, 0.12, 0.15, 0.13));
  return min(d, c, face(x, Y, z), beard(x, Y, z), cobra(x, Y + 0.02, z - 0.004)) * s;
}
// A seated cat with a collar and an earring, tail curled round its feet.
function cat(x, y, z) {
  const ax = abs(x), cone = (ox, y0, y1, oz, r) => { const h = clamp01((y - y0) / (y1 - y0)); return len(ax - ox - 0.022 * h, (y - max(y0, min(y1, y))) * 1.0, (z - oz) * 1.7) - r * (1 - h) - 0.004; };
  let d = ell(x, y + 0.24, z + 0.05, 0.135, 0.255, 0.165); d = smin(d, ell(x, y + 0.02, z - 0.02, 0.1, 0.19, 0.105), 0.09);
  d = smin(d, ell(ax - 0.105, y + 0.37, z + 0.045, 0.075, 0.125, 0.17), 0.04); d = smin(d, capsule(ax, y, z, 0.052, -0.06, 0.07, 0.056, -0.45, 0.125, 0.034), 0.035); d = smin(d, ell(ax - 0.058, y + 0.465, z - 0.155, 0.04, 0.03, 0.065), 0.02);
  d = smin(d, capsule(x, y, z, 0, 0.1, 0.02, 0, 0.23, 0.035, 0.066), 0.05); d = smin(d, ell(x, y - 0.29, z - 0.045, 0.108, 0.09, 0.105), 0.03); d = smin(d, ell(x, y - 0.262, z - 0.138, 0.047, 0.036, 0.045), 0.025);
  d = smin(d, cone(0.062, 0.345, 0.5, 0.02, 0.048), 0.012); d = max(d, -(ell(ax - 0.045, y - 0.305, z - 0.142, 0.021, 0.012, 0.016)));
  d = min(d, len(len(x, z - 0.028) - 0.088, (y - 0.125) * 0.8) - 0.02); d = min(d, ell(x, y - 0.075, z - 0.128, 0.03, 0.03, 0.012));
  const a = Math.atan2(z - 0.01, x), t = clamp01((a + 1.2) / 2.6); return min(d, len(len(x, z - 0.01) - 0.205, y + 0.462) - (a > -1.2 && a < 1.5 ? 0.034 - 0.012 * t : -0.1));
}
cat.tint = (x, y, z) => (abs(y - 0.125) < 0.035 && len(x, z - 0.028) < 0.125 && sin(Math.atan2(z - 0.028, x) * 22) > -0.1) || (abs(y - 0.305) < 0.014 && abs(abs(x) - 0.045) < 0.022 && z > 0.12) ? 1 : 0;
export const shapes = [pharaoh, sphinx(0.60), cat];
export const relics = [ship, sphinx(1.08), king];

/** Turns a distance function into a smooth mesh (surface nets). */
export function solid(sdf, step = 0.0135, box = [0.62, 0.56, 0.44]) {
  const n = box.map((b) => Math.ceil((2 * b) / step) + 1), [X, Y] = n, D = new Float32Array(n[0] * n[1] * n[2]), S = [1, X, X * Y], C = 6, pos = [], index = [], id = new Int32Array(D.length).fill(-1), v = (i, a) => i * step - box[a];
  for (let k = 0; k < n[2]; k += C) for (let j = 0; j < Y; j += C) for (let i = 0; i < X; i += C) { // look closely only where the surface can be
    const h = (C - 1) / 2, m = sdf(v(i + h, 0), v(j + h, 1), v(k + h, 2)), far = abs(m) > step * 9;
    for (let c = k; c < min(k + C, n[2]); c++) for (let b = j; b < min(j + C, Y); b++) for (let a = i; a < min(i + C, X); a++) D[a + X * (b + Y * c)] = far ? m : sdf(v(a, 0), v(b, 1), v(c, 2));
  }
  const p = [0, 0, 0], sum = [0, 0, 0];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    const o = i + X * (j + Y * k); let hits = 0; sum.fill(0);
    for (let a = 0; a < 3; a++) for (let e = 0; e < 4; e++) { p.fill(0); p[(a + 1) % 3] = e & 1; p[(a + 2) % 3] = e >> 1; const f = o + p[0] + S[1] * p[1] + S[2] * p[2], d0 = D[f], d1 = D[f + S[a]]; if (d0 < 0 === d1 < 0) continue; p[a] = d0 / (d0 - d1); hits++; for (let c = 0; c < 3; c++) sum[c] += p[c]; }
    if (hits) { id[o] = pos.length / 3; pos.push(v(i + sum[0] / hits, 0), v(j + sum[1] / hits, 1), v(k + sum[2] / hits, 2)); }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
    const o = i + X * (j + Y * k); for (let a = 0; a < 3; a++) { const d0 = D[o] < 0; if (d0 === D[o + S[a]] < 0) continue; const b = S[(a + 1) % 3], c = S[(a + 2) % 3], q = [id[o - b - c], id[o - c], id[o], id[o - b]]; if (!d0) q.reverse(); index.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  }
  const nor = new Float32Array(pos.length), e = 0.004;
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), c = sdf(x, y, z + e) - sdf(x, y, z - e), l = len(a, b, c) || 1; nor.set([a / l, b / l, c / l], i); }
  return { pos: new Float32Array(pos), nor, index: new Uint32Array(index) };
}

export function sample(sdf, count, rand) {
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), tint = new Float32Array(count), e = 0.004;
  for (let i = 0; i < count; ) {
    let x = (rand() - 0.5) * 1.05, y = (rand() - 0.5) * 1.15, z = (rand() - 0.5) * 0.75, d = sdf(x, y, z); if (abs(d) > 0.11) continue;
    let nx = 0, ny = 1, nz = 0;
    for (let k = 0; k < 4; k++) { nx = sdf(x + e, y, z) - sdf(x - e, y, z); ny = sdf(x, y + e, z) - sdf(x, y - e, z); nz = sdf(x, y, z + e) - sdf(x, y, z - e); const l = len(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; x -= nx * d; y -= ny * d; z -= nz * d; d = sdf(x, y, z); }
    if (abs(d) > 0.004) continue;
    pos.set([x, y, z], i * 3); nor.set([nx, ny, nz], i * 3); tint[i] = sdf.tint?.(x, y, z) ?? 0; i++;
  }
  return { pos, nor, tint };
}
