// Timing measured from the reference capture. Times in ms from the start of the intro, distances in scroll px.
// One screen of the journey is 1333.33 px of wheel travel; the hero, the glass pyramids and the portal are 2.35, 3 and 5.5 screens tall.
export const SCREEN = 1 / 75e-5;
export const STOPS = 3; // glass pyramids
export const LOOP = (7.85 + STOPS) * SCREEN;
/** The portal and return tables below were measured with two stops; subtract this from the scroll position first. */
export const EXTRA = (STOPS - 2) * SCREEN;
const at = (n) => (n - .658) * SCREEN;
export const CUTS = { pyramidOut: [at(1.35), at(2.35)], cubesOut: [at(1.35 + STOPS), at(2.35 + STOPS)], portalOut: [at(6.85 + STOPS), at(7.85 + STOPS)] };
/** Places where the page comes to rest on its own. */
export const REST = { blocks: Array.from({ length: STOPS }, (_, i) => at(2.35 + i)), portalIn: at(2.65 + STOPS), figure: at(6.29 + STOPS) };
export const EASE = {
  linear: (x) => x, in2: (x) => x * x, in4: (x) => x ** 4, out2: (x) => 1 - (1 - x) ** 2, out3: (x) => 1 - (1 - x) ** 3, out4: (x) => 1 - (1 - x) ** 4, sineOut: (x) => Math.sin((x * Math.PI) / 2), expoOut: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  soft: bezier(.5, 0, .1, 1), glide: bezier(.6, 0, 0, 1),
};
function bezier(x1, y1, x2, y2) { const f = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3; return (x) => { if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; f(x1, x2, m) < x ? (lo = m) : (hi = m); } return f(y1, y2, (lo + hi) / 2); }; }

/** A handful of values that ease towards new targets. */
export class Tweens {
  constructor(values) { this.v = values; this.list = new Map(); }
  to(key, to, dur, ease = EASE.linear, delay = 0, from) { if (from !== undefined && !delay) this.v[key] = from; this.list.set(key, { to, dur, ease, t: -delay, from }); }
  tick(dt) { for (const [k, w] of this.list) { w.t += dt; if (w.t < 0) continue; w.from ??= this.v[k]; const x = Math.min(1, w.t / w.dur); this.v[k] = w.from + (w.to - w.from) * w.ease(x); if (x === 1) this.list.delete(k); } }
}

/**
 * Wheel travel in px. The page chases the wheel in two steps, and glides to the nearest resting place once it has been left alone for 1.4 s.
 */
export class Scroll {
  p = 0; near = 0; target = 0; idle = 0; seen = 0; glide = null;
  by(d) { this.glide = null; this.target += d; }
  to(p, dur) { this.glide = { from: this.p, to: p, dur: Math.max(.001, dur), t: 0 }; }
  tick(dt, free) {
    if (this.target !== this.seen) { this.seen = this.target; this.idle = 0; this.rest = false; } else this.idle += dt;
    if (this.glide) { const g = this.glide; g.t += dt; const x = Math.min(1, g.t / g.dur); this.p = this.near = this.target = this.seen = g.from + (g.to - g.from) * EASE.glide(x); this.idle = 0; this.rest = true; if (x === 1) this.glide = null; return; }
    const r = Math.min(5, dt * 60), lim = 100 * r; this.near += Math.max(-lim, Math.min(lim, (this.target - this.near) * (1 - .925 ** r))); this.p += (this.near - this.p) * (1 - .85 ** r);
    this.target = Math.max(this.p - 750, Math.min(this.p + 750, this.target)); if (Math.abs(this.p - this.target) < .1) this.p = this.near = this.target;
    if (free && !this.rest && this.idle > 1.4) { this.rest = true; this.settle(); }
  }
  settle() {
    const p = mod(this.target, LOOP), base = this.target - p, inside = ([a, b]) => p > a && p < b, half = ([a, b]) => p < (a + b) / 2, go = (to, dur) => this.to(base + to, dur), { pyramidOut: A, cubesOut: B, portalOut: C } = CUTS;
    if (inside(A)) return half(A) ? go(0, 3.38) : go(REST.blocks[0], 2);
    if (inside(B)) return half(B) ? go(REST.blocks.at(-1), 2) : go(REST.portalIn, 2.6);
    if (inside(C)) return half(C) ? go(REST.figure, 3.12) : go(LOOP, 3.32);
    const timed = (to, k, lo, hi) => { const d = Math.abs(to - p) / SCREEN; if (d > .0005) go(to, Math.min(hi, Math.max(lo, d * k))); };
    if (p >= A[1] && p <= B[0]) timed(REST.blocks.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a)), 6, 1.6, 2.4); else if (p >= B[1] && p <= C[0]) timed(REST.figure, 4, 2, 20);
  }
}
export const FOV = { pyramid: 30 };

export const introCam = [[1500,-14,21,14,-0.972,-0.513,-0.624],[2100,-14,21,14,-0.972,-0.513,-0.624],[2400,-13.999,20.975,14.001,-0.971,-0.514,-0.623],[2700,-13.994,20.787,14.005,-0.966,-0.516,-0.621],[3000,-13.981,20.335,14.016,-0.955,-0.523,-0.614],[3300,-13.957,19.459,14.036,-0.932,-0.535,-0.601],[3600,-13.911,17.828,14.075,-0.885,-0.559,-0.575],[3900,-13.83,14.914,14.144,-0.787,-0.604,-0.517],[4200,-13.731,11.371,14.228,-0.636,-0.661,-0.425],[4500,-13.657,8.753,14.29,-0.499,-0.7,-0.337],[4800,-13.608,6.996,14.331,-0.395,-0.722,-0.269],[5100,-13.574,5.762,14.36,-0.316,-0.736,-0.216],[5400,-13.549,4.862,14.382,-0.255,-0.743,-0.174],[5700,-13.53,4.192,14.397,-0.208,-0.747,-0.141],[6000,-13.516,3.69,14.409,-0.173,-0.749,-0.115],[6300,-13.505,3.315,14.418,-0.147,-0.75,-0.097],[6600,-13.498,3.042,14.425,-0.128,-0.751,-0.085],[6900,-13.492,2.851,14.429,-0.116,-0.752,-0.077],[7200,-13.489,2.73,14.432,-0.107,-0.753,-0.072],[7500,-13.487,2.666,14.433,-0.103,-0.753,-0.07],[7800,-13.487,2.652,14.434,-0.1,-0.75,-0.068]];
export const outline = [[500,.002],[700,.013],[900,.049],[1100,.134],[1300,.3],[1500,.575],[1700,.795],[1900,.916],[2100,.973],[2300,.995],[2500,1]];
export const outlineAlpha = [[2300,.997],[2600,.935],[2900,.58],[3200,.299],[3500,.173],[3800,.101],[4100,.055],[4400,.026],[4700,.009],[5000,0]];
export const net = [[500,.014],[800,.054],[1100,.12],[1400,.206],[1700,.309],[2000,.422],[2300,.539],[2600,.655],[2900,.761],[3200,.854],[3500,.926],[3800,.976],[4100,.998],[4400,1]];
export const netAlpha = [[2300,1],[2900,.97],[3200,.89],[3500,.745],[3800,.5],[4100,.255],[4400,.107],[4700,.03],[5000,0]];
export const pyramidGlow = [[1300,0],[1500,.017],[1700,.054],[1900,.132],[2100,.346],[2300,.715],[2500,.852],[2700,.921],[2900,.96],[3100,.983],[3300,.995],[3500,1]];
export const ground = [[1200,.002],[1500,.007],[1800,.017],[2100,.035],[2400,.062],[2700,.106],[3000,.183],[3300,.335],[3600,.547],[3900,.678],[4200,.758],[4500,.815],[4800,.857],[5100,.889],[5400,.915],[5700,.935],[6000,.952],[6600,.976],[7200,.99],[7800,.998],[8400,1]];
export const sky = [[1800,0],[2000,.004],[2200,.019],[2400,.051],[2600,.108],[2800,.197],[3000,.325],[3200,.5],[3400,.675],[3600,.803],[3800,.892],[4000,.949],[4200,.981],[4400,.996],[4600,1]];

export const pyramidCam = [[0,-13.487,2.652,14.434,-0.1,-0.75,-0.068],[152,-13.54,2.63,14.6,-0.1,-0.744,-0.068],[305,-13.65,2.6,15.15,-0.099,-0.73,-0.066],[457,-13.795,2.575,15.804,-0.098,-0.714,-0.064],[609,-13.955,2.555,16.634,-0.097,-0.696,-0.061],[765,-14.129,2.54,17.529,-0.095,-0.677,-0.058],[921,-14.345,2.53,18.631,-0.089,-0.656,-0.053],[1077,-14.526,2.52,19.552,-0.083,-0.639,-0.048],[1233,-14.676,2.51,20.317,-0.078,-0.628,-0.045],[1385,-14.823,2.5,21.068,-0.073,-0.616,-0.042],[1537,-14.944,2.5,21.682,-0.07,-0.606,-0.04],[1689,-15.052,2.5,22.233,-0.067,-0.597,-0.037],[1841,-15.128,2.5,22.621,-0.064,-0.59,-0.034],[2142,-15.226,2.5,23.123,-0.062,-0.582,-0.031],[2343,-15.248,2.5,23.242,-0.061,-0.579,-0.03]];
export const pyramidReturn = [[10943,-13.25,11.9,13.25,0.262,-0.772,0.187],[11143,-13.25,10.193,13.25,0.205,-0.776,0.146],[11293,-13.25,9.069,13.25,0.161,-0.781,0.116],[11443,-13.25,8.108,13.25,0.122,-0.783,0.089],[11593,-13.25,7.172,13.25,0.084,-0.785,0.063],[11743,-13.25,6.362,13.25,0.051,-0.786,0.04],[11893,-13.25,5.586,13.25,0.019,-0.787,0.018],[12043,-13.25,5,13.25,-0.005,-0.787,0.001],[12193,-13.25,4.494,13.25,-0.026,-0.787,-0.013],[12343,-13.25,3.999,13.25,-0.046,-0.787,-0.028],[12493,-13.25,3.625,13.251,-0.061,-0.786,-0.038],[12643,-13.259,3.334,13.297,-0.073,-0.785,-0.047],[12793,-13.289,3.083,13.444,-0.083,-0.78,-0.054],[12943,-13.351,2.859,13.753,-0.09,-0.772,-0.059],[13093,-13.452,2.687,14.261,-0.097,-0.756,-0.066],[13133,-13.487,2.652,14.434,-0.1,-0.75,-0.068]];

// y, z, rx, rz, fov
const P = Math.PI;
export const portalCam = [[3637,1.5,-1.9,-1.81,0.002,22],[3793,1.5,-1.737,-1.79,0.002,22.008],[4043,1.483,-1.203,-1.724,0.001,22.059],[4293,1.398,-0.792,-1.669,0.001,22.155],[4543,1.252,-0.498,-1.63,0.001,22.29],[4793,1.055,-0.297,-1.605,0.001,22.464],[5043,0.773,-0.148,-1.589,0.002,22.693],[5293,0.421,-0.059,-1.58,0.01,22.97],[5543,0.037,-0.018,-1.576,0.031,23.264],[5793,-0.434,-0.002,-1.574,0.081,23.623],[6043,-0.964,0,-1.573,0.174,24.022],[6293,-1.586,0,-1.57,0.337,24.472],[6543,-2.261,0,-1.567,0.586,24.952],[6793,-3.004,0,-1.564,0.951,25.478],[7043,-3.802,0,-1.561,1.45,26.044],[7293,-4.64,-0.009,-1.563,2.04,26.621],[7543,-5.48,-0.032,-1.571,2.453,27.137],[7793,-6.298,-0.08,-1.589,2.725,27.6],[8043,-7.167,-0.194,-1.639,2.924,28.047],[8293,-7.923,-0.476,-1.812,3.048,28.449],[8543,-8.475,-0.81,-2.109,3.114,28.775],[8793,-8.92,-1.058,-2.438,P,29.084],[9043,-9.244,-1.216,-2.704,P,29.348],[9293,-9.474,-1.315,-2.89,P,29.568],[9543,-9.625,-1.373,-3.005,P,29.732],[9793,-9.73,-1.414,-3.082,P,29.865],[10043,-9.793,-1.445,-3.126,P,29.952],[10293,-9.825,-1.477,-3.147,P,29.995],[10543,-9.83,-1.52,-3.15,P,30],[10793,-9.83,-1.619,-3.147,P,30],[11043,-9.83,-1.766,-3.138,P,30],[11293,-9.83,-1.949,-3.121,P,30],[11543,-9.83,-2.156,-3.096,P,30],[11793,-9.83,-2.377,-3.065,P,30],[12043,-9.83,-2.644,-3.023,P,30],[12293,-9.83,-2.845,-2.989,P,30]];
export const portalYaw = [[4043,-.006],[4543,-.008],[5043,-.01],[5543,-.011],[6043,-.012],[6543,-.011],[7043,-.003],[7543,.006],[8043,.007],[11043,.007],[12043,.009]];
export const cubesY = (p) => 4.145 - 0.0043125 * p;
export const portalSpin = [[5243,0],[5943,0.02],[6443,0.17],[7043,0.59],[7543,1.314],[8043,1.79],[8643,1.984],[9143,2.036],[9743,2.042]];

/** Sample a keyframe table at x; returns a number, or an array when rows hold several values. */
export function key(table, x) {
  const n = table.length;
  let i = 1;
  while (i < n - 1 && table[i][0] < x) i++;
  const a = table[i - 1], b = table[i], k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  if (a.length === 2) return a[1] + (b[1] - a[1]) * k;
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
}
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const fit = (x, a, b, c = 0, d = 1) => c + (d - c) * clamp01((x - a) / (b - a));
export const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mod = (x, n) => ((x % n) + n) % n;

/** Interface sizes for phones, normal and large windows. */
export const ui = (w, h) => w < 640 || h < 640 ? { m: 25, top: 25, s: .875, logoH: 33.6, hud: 1, close: .895, page: 1, box: .833, link: .9375, gap: .857, fade: .715, by: 105, closeAt: [68, 22] }
  : w < 1600 || h < 800 ? { m: 50, top: 45, s: 1, logoH: 33.6, hud: 1, close: 1, page: 1, box: 1, link: 1, gap: 1, fade: 1, by: 64.5, closeAt: [101.5, 43] }
  : { m: 125, top: 90, s: 1.25, logoH: 42, hud: 1.278, close: 1.263, page: 1.333, box: 1.222, link: 1.25, gap: 1.43, fade: 1.43, by: 110, closeAt: [190, 87.5] };
/** The camera steps back in narrow windows so nothing is cut off. */
export const zoomFor = (w, h, k) => Math.min(1, (w / h) * k);
