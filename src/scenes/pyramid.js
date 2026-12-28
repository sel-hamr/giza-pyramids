import * as THREE from "three";
import { SUN, glyphs, noise, rock } from "../core/glsl.js";
import { Pass } from "../core/textures.js";
import { Layer, Text } from "../core/text.js";
import { content } from "../content.js";
import * as M from "../core/motion.js";

const { key, fit, smooth, clamp01 } = M;

// ---------- small deterministic helpers ----------
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (h2(i, j) * (1 - f) + h2(i + 1, j) * f) * (1 - g) + (h2(i, j + 1) * (1 - f) + h2(i + 1, j + 1) * f) * g; };
const fbm = (x, y, o = 5) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); const t = 1.6 * x + 1.2 * y; y = 1.6 * y - 1.2 * x + 3.1; x = t + 1.7; a *= 0.5; } return s; };
const ridged = (x, y, o = 5) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(vn(x, y) * 2 - 1); s += a * n * n; const t = 1.6 * x + 1.2 * y; y = 1.6 * y - 1.2 * x + 3.1; x = t + 1.7; a *= 0.5; } return s; };

// Ground frame: r runs to the right of the resting view, f runs away from the camera.
const RX = 0.7317, RZ = 0.6816, FX = 0.6816, FZ = -0.7317;
const world = (r, f) => [r * RX + f * FX, r * RZ + f * FZ];
const CAM_D = 19.75, FOCAL = 1493, HORIZON = 291, CAM_Y = 2.652;
const BASE = -0.42, C = [0, -0.9];
// The pyramid: eight courses of stone and a gilded capstone. FACE is the direction of the side with the door.
const HALF = 2.9, COURSE = 0.41, STEP = 0.3, ROWS = 8, CAP = BASE + ROWS * COURSE, APEX = CAP + 0.68, FACE = (108 * Math.PI) / 180;

/** Wind-blown dunes: long gentle slopes with a sharp crest and a steep, shaded side. */
function dunes(r, f) {
  const ph = -r * 0.125 - f * 0.055 + fbm(r * 0.07 + 4, f * 0.07, 3) * 2.6, s = ph - Math.floor(ph), up = s / 0.68;
  const wave = s < 0.68 ? up * up * (3 - 2 * up) * 0.55 + up * 0.45 : (1 - (s - 0.68) / 0.32) ** 1.3;
  return wave * (0.3 + 1.25 * clamp01((fbm(r * 0.055 + 9, f * 0.055 + 2, 3) - 0.3) * 2.4)) + (fbm(r * 0.35, f * 0.35, 3) - 0.45) * 0.22;
}
function groundHeight(r, f) {
  const d = Math.hypot(r + 0.61, f - 0.66), open = smooth(d, 4, 8.5), size = f < 0 ? 0.62 : 0.62 + 0.75 * clamp01(f / 14); // lower in front so nothing hides the pyramid
  return BASE + open * (dunes(r, f) * size - 0.3 * size) + 0.2 * (fbm(r * 0.7 + 2, f * 0.7, 3) - 0.3) * smooth(d, 2.6, 4) * (1 - smooth(d, 5, 8));
}
const groundAt = (x, z) => groundHeight(x * RX + z * RZ, x * FX + z * FZ);

// ---------- blocks ----------
function buildBlocks() {
  const pos = [], nor = [], cen = [], dir = [], info = [], box = [], idx = [], edges = [], who = [], blocks = [];
  const add = (dims, place, height, fixed, lit = 0) => {
    const r = 0.05, n = 9, id = rnd(), id2 = rnd();
    const axis = (half) => { const k = Math.min(0.45, r / half); return [-1, -1 + 0.35 * k, -1 + k, -0.5, 0, 0.5, 1 - k, 1 - 0.35 * k, 1]; };
    const A = dims.map((d) => axis(d / 2)), c = place(0, 0, 0), base = pos.length / 3, me = blocks.length;
    blocks.push({ c: new THREE.Vector3(...c.p), r: [id, id2, (id * 57.31 + id2 * 13.7) % 1], free: fixed ? 0 : smooth(c.p[1], 0.2, 0.7), bounce: 0, wait: 0, d: 0, at: new THREE.Vector3(...c.p), out: new THREE.Vector3(...c.p).normalize().multiplyScalar(0.2) });
    const face = (ai, bi, ci, sign) => {
      const start = pos.length / 3;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const l = [0, 0, 0]; l[ai] = A[ai][i]; l[bi] = A[bi][j]; l[ci] = sign;
        const p = l.map((v, q) => (v * dims[q]) / 2), inner = p.map((v, q) => Math.max(-dims[q] / 2 + r, Math.min(dims[q] / 2 - r, v)));
        const e = p.map((v, q) => v - inner[q]), m = Math.hypot(...e) || 1, nn = e.map((v) => v / m), out = inner.map((v, q) => v + nn[q] * r);
        const w = place(out[0], out[1], out[2]), wob = (fbm(w.p[0] * 2.3 + w.p[1] * 3 + id * 9, w.p[2] * 2.3 - w.p[1] * 2, 3) - 0.45) * 0.085;
        const N = [0, 1, 2].map((q) => w.u[q] * nn[0] + w.v[q] * nn[1] + w.w[q] * nn[2]);
        pos.push(...[0, 1, 2].map((q) => w.p[q] - c.p[q] + N[q] * wob)); nor.push(...N);
        cen.push(...c.p); dir.push(...c.w); info.push(id, fixed ? 0 : height, lit + (1 - lit) * (l[2] * 0.5 + 0.5), id2); box.push(...l); who.push(me);
      }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = start + i * n + j, b = a + n; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    };
    face(0, 1, 2, 1); face(1, 0, 2, -1); face(1, 2, 0, 1); face(2, 1, 0, -1); face(2, 0, 1, 1); face(0, 2, 1, -1);

    const P = (a, b, q) => place((a * dims[0]) / 2, (b * dims[1]) / 2, (q * dims[2]) / 2).p;
    for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { edges.push(...P(...a, 1), ...P(...b, 1)); if (id > 0.45) edges.push(...P(...a, -1), ...P(...b, -1)); }
  };
  const T = 0.6, GAP = 0.016;
  // a stone on one side of the pyramid: along the side, up, outwards
  const stone = (side, along, y, out, dims, height, fixed, lit = 0, taper = 0) => {
    const a = FACE + (side * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
    add(dims, (u, v, w) => { const k = 1 - taper * (v / dims[1] + 0.5), q = along + u * k, o = out + w * k; return { p: [C[0] + o * ca + q * sa, y + v, C[1] + o * sa - q * ca], u: [sa, 0, -ca], v: [0, 1, 0], w: [ca, 0, sa] }; }, height, fixed, lit);
  };
  for (let row = 0; row < ROWS; row++) {
    const half = HALF - row * STEP, y = BASE + (row + 0.5) * COURSE, height = fit(row, 0, ROWS - 1, 0.08, 1);
    for (let side = 0; side < 4; side++) {
      const runs = side === 0 && row < 2 ? [[-half, -0.4], [0.4, half - T]] : side === 0 && row === 2 ? [[-half, -0.72], [-0.72, 0.72], [0.72, half - T]] : [[-half, half - T]];
      for (const [a, b] of runs) {
        const n = Math.max(1, Math.round((b - a) / 0.86 + (row % 2) * 0.4)), cuts = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * (i + (i && i < n ? (rnd() - 0.5) * 0.42 : 0))) / n);
        for (let i = 0; i < n; i++) stone(side, (cuts[i] + cuts[i + 1]) / 2, y, half - T / 2 + (rnd() - 0.5) * 0.035, [cuts[i + 1] - cuts[i] - GAP, COURSE - GAP, T], height, row === 0);
      }
    }
  }
  stone(0, 0, (CAP + APEX) / 2, 0, [1.0, APEX - CAP, 1.0], 1, false, 1, 0.97); // capstone
  // door: two leaning posts and a lintel
  for (const s of [-1, 1]) stone(0, s * 0.57, BASE + 0.41, HALF + 0.12, [0.32, 0.82, 0.62], 0.1, true, 0.6, 0.1);
  stone(0, 0, BASE + 0.95, HALF + 0.14, [1.62, 0.25, 0.7], 0.2, true, 0.6);
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
  g.setAttribute("position", new F(pos, 3)); g.setAttribute("normal", new F(nor, 3)); g.setAttribute("aCenter", new F(cen, 3)); g.setAttribute("aDir", new F(dir, 3)); g.setAttribute("aInfo", new F(info, 4)); g.setAttribute("aBox", new F(box, 3)); g.setAttribute("aWho", new F(who, 1)); g.setIndex(idx);
  const e = new THREE.BufferGeometry(); e.setAttribute("position", new F(edges, 3));
  return { geometry: g, edges: e, blocks };
}

const explode = /* glsl */ `
uniform float uBlow; uniform sampler2D tMove;
attribute vec3 aCenter, aDir; attribute vec4 aInfo; attribute float aWho;
float amount(){ return texelFetch(tMove, ivec2(int(aWho + .5), 0), 0).r; } // how far this block has moved out, see moveBlocks()
vec3 burst(vec3 local, float e, out vec3 k, out float ang){
  k = normalize(cross(aDir, vec3(aInfo.x - .5, 1.2, aInfo.w - .5)) + vec3(.001));
  float b = .60 * uBlow * smoothstep(.08, .75, aInfo.y + (aInfo.w - .5) * .3);
  ang = cos(e * 2. + aInfo.x * 30.) * e * .8 + (aInfo.w - .5) * 9. * b;
  vec3 c = aCenter + aCenter * e + aDir * b * (1.5 + aInfo.w * 2.4) + vec3(0., b * (.1 + (.9 + 2.6 * b) * aInfo.x), 0.);
  return c + rotAxis(local, k, ang);
}`;

export class PyramidScene {
  constructor(tRock, tGlyph) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(M.FOV.pyramid, 1, 0.1, 900);
    this.shared = { uTime: { value: 0 }, uExplode: { value: 0 }, uBlow: { value: 0 }, uSeam: { value: 0 }, uIn: { value: 0 }, uGround: { value: 0 }, uSky: { value: 0 }, tRock: { value: tRock }, tGlyph: { value: tGlyph }, uView: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector3(0, -50, 0) } };
    const U = (extra = {}) => ({ ...this.shared, ...extra });

    this.sky = new Pass(/* glsl */ `
      varying vec2 vUv; uniform float uSky, uTime; uniform vec2 uView;
      ${noise}
      void main(){
        vec2 p = vUv; float n = fbm2(p * vec2(2.2, 7.) + vec2(uTime * .012, 0.)), m = fbm2(p * vec2(1.3, 3.4) + 9. + uTime * .006);
        float up = p.y + (m - .5) * .10 + (.5 - p.x) * .10;
        vec3 sky = mix(vec3(.955, .795, .575), vec3(.835, .665, .505), smoothstep(.60, .78, up)); // gold at the horizon, dusty blue above
        sky = mix(sky, vec3(.385, .445, .525), smoothstep(.68, 1.06, up)); sky += vec3(.15, .10, .035) * smoothstep(.45, 1.15, p.x) * smoothstep(1.1, .55, p.y);
        sky += (n - .48) * vec3(.11, .085, .06);
        float v = length((p - .5) * vec2(1., .9));
        vec3 intro = vec3(.745, .600, .445) * (1. - .045 * smoothstep(.3, .72, v) * smoothstep(0., .02, uSky + .02));
        gl_FragColor = vec4(mix(intro, sky, uSky), 1.);
      }`, U());

    const { geometry, edges, blocks } = buildBlocks(); this.pieces = blocks; this.move = new THREE.DataTexture(new Float32Array(blocks.length * 4), blocks.length, 1, THREE.RGBAFormat, THREE.FloatType); this.mouse = new THREE.Vector3(0, 6, 0); this.near = []; this.lastQ = new THREE.Vector3(); this.clock = 0;
    this.blocks = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: U({ tMove: { value: this.move } }),
      vertexShader: /* glsl */ `${noise}${explode}
        attribute vec3 aBox; varying vec3 vN, vP, vRest, vBox; varying vec4 vI;
        void main(){
          vec3 k; float a; float e = amount(); vec3 p = burst(position, e, k, a);
          vN = rotAxis(normal, k, a); vRest = aCenter + position; vBox = aBox; vI = vec4(aInfo.x, aInfo.y, aInfo.z, max(min(1., e * 2.6), .4 * uBlow * smoothstep(.2, .7, aInfo.y)));
          vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `${noise}${rock}${glyphs}
        uniform float uIn, uSeam, uTime; varying vec3 vN, vP, vRest, vBox; varying vec4 vI;
        void main(){
          float cut = mix(3.9, -1.1, uIn) + (vnoise(vRest * 3.) - .5) * .12 * step(uIn, .999);
          if (vRest.y < cut && uIn < .9999) discard;
          if (!gl_FrontFacing){ float g = smoothstep(.5, 0., vRest.y - cut) * step(uIn, .9999); gl_FragColor = vec4(mix(mix(vec3(.30, .20, .13), vec3(.95, .68, .34), step(.9999, uIn)), vec3(1.5, 1.3, .9), g), 1.); return; }
          float gold = step(${CAP.toFixed(3)}, vRest.y), outer = smoothstep(.55, .98, vI.z), ex = clamp(vI.w, 0., 1.);
          vec3 b1, b2, b3, n = normalize(vN); if (gold > .5){ n = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, cameraPosition - vP) < 0.) n = -n; }
          // sandstone: thin horizontal beds, pits and worn corners
          vec4 t = rockTri(vRest + vI.x * 5., n, .42, b1), bed = rockTri(vRest * vec3(.35, 2.6, .35) + vI.x * 3., n, .9, b2), pit = rockTri(vRest + vI.x, n, 2.7, b3); vec3 v = normalize(cameraPosition - vP);
          vec2 q = abs(vBox.xy); float sign0 = step(.70, vI.x) * step(.97, vBox.z) * (1. - gold), id = floor(vI.w * 0. + vI.x * 97.);
          vec2 gq = vBox.xy * vec2(1.35, .62) + vec2(.5); float carve = sign0 * glyph(vec2(fract(gq.x * 1.), gq.y), id + floor(gq.x));
          n = normalize(n - (b1 * .4 + b2 * .55 + b3 * .45) * mix(1., .14, gold));
          float sun = clamp(dot(n, ${SUN}), 0., 1.), sky = n.y * .5 + .5, tone = t.r * .35 + bed.r * .4 + pit.a * .25;
          vec3 stone = mix(vec3(.62, .45, .295), vec3(.95, .765, .53), tone) * (.93 + .14 * vI.x); stone *= 1. - .42 * carve;
          vec3 c = stone * (vec3(.42, .37, .41) * (.45 + .75 * sky) + vec3(1.06, .90, .67) * sun * 1.12);
          float spec = pow(clamp(dot(reflect(-${SUN}, n), v), 0., 1.), 14.), nv = clamp(dot(n, v), 0., 1.);
          c = mix(c, mix(vec3(.46, .27, .09), vec3(1.05, .79, .34), clamp(sun * 1.25 + .12 * sky, 0., 1.)) + vec3(.9, .72, .4) * spec * .8, gold);
          c = mix(c, vec3(.90, .72, .52), pow(1. - nv, 3.) * .35);
          c *= mix(.70, 1., smoothstep(-.45, .1, vP.y));                                   // contact shadow
          // lamplight from inside: strong on the inner half of every side, a thin line on the outer edge
          float edge = smoothstep(.88, 1., max(q.x, q.y)) * outer, inner = pow(1. - vI.z, 1.25), lit = smoothstep(.02, .45, ex);
          vec3 lamp = mix(vec3(.80, .44, .16), vec3(1.08, .80, .43), smoothstep(.15, .95, inner + ex * .2)) * (.84 + .3 * t.r) * (.82 + .22 * sky);
          c = mix(c, lamp, clamp(inner * inner * .35 * lit + inner * 1.15 * lit + inner * uSeam * .5, 0., 1.));
          c += vec3(.95, .58, .20) * (edge * (lit * .42 + uSeam * .05) + carve * lit * .7) * (.55 + .45 * t.r);
          // materialise front
          float front = smoothstep(.75, .0, vRest.y - cut) * step(uIn, .9999);
          c = mix(c, vec3(1.5, 1.32, .95), clamp(front, 0., 1.));
          gl_FragColor = vec4(c, 1.);
        }`,
    }));
    this.blocks.frustumCulled = false; this.scene.add(this.blocks);

    // the lit chamber behind the stones
    const inside = HALF - 0.35, tall = (inside * COURSE) / STEP;
    this.core = new THREE.Mesh(new THREE.ConeGeometry(inside * Math.SQRT2, tall, 4, 1, true).translate(0, BASE + tall / 2, 0).rotateY((135 * Math.PI) / 180 - FACE), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: U(),
      vertexShader: `varying vec3 vP; varying vec2 vU; void main(){ vU = uv; vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: /* glsl */ `${noise} varying vec3 vP; varying vec2 vU; uniform float uIn, uTime, uExplode, uSeam, uBlow;
        void main(){
          if (uIn < .9999) discard;
          float row = floor(vU.y * 9.), cnt = 4. * max(1., floor(7. * (1. - row / 9.)));
          vec2 c = vec2(fract(vU.x * cnt + row * .5), fract(vU.y * 9.)), q = min(c, 1. - c);
          float joint = smoothstep(.0, .05, q.x) * smoothstep(.0, .07, q.y), id = hash12(vec2(row, floor(vU.x * cnt + row * .5)));
          vec3 col = mix(vec3(.86, .47, .16), vec3(.99, .66, .29), id * .8) * (.92 + .08 * sin(uTime * .9 + id * 6.)); col = mix(vec3(1.10, .86, .50), col, joint * .85);
          gl_FragColor = vec4(col * mix(.6, 1., max(uSeam, uExplode)), 1.);
        }`,
    }));
    this.core.position.set(C[0], 0, C[1]); this.scene.add(this.core);

    this.buildGround(U); this.buildMountains(U); this.buildLines(edges, U); this.buildDust(U); this.buildText();
  }

  buildGround(U) {
    const nr = 250, nf = 250, pos = [], idx = [], F = THREE.Float32BufferAttribute;
    for (let j = 0; j <= nf; j++) for (let i = 0; i <= nr; i++) { // denser near the camera axis
      const a = (i / nr) * 2 - 1, b = j / nf, r = Math.sign(a) * (Math.abs(a) * 11 + Math.abs(a) ** 3 * 15), f = -16.5 + b * 24 + b ** 3 * 16, [x, z] = world(r, f);
      pos.push(x, groundHeight(r, f), z);
    }
    for (let j = 0; j < nf; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, b = a + nr + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new F(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    this.groundMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, uniforms: U(),
      vertexShader: `varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `${noise}${rock} varying vec3 vP, vN; uniform float uGround, uTime, uExplode, uSeam, uBlow; uniform vec3 uMouse;
        const vec2 A = vec2(${Math.cos(FACE).toFixed(5)}, ${Math.sin(FACE).toFixed(5)});
        // length of the way through the pyramid towards the sun: soft long shadow
        float shade(vec3 p, vec3 L){
          vec2 q = p.xz - vec2(${C[0].toFixed(1)}, ${C[1].toFixed(1)}), l = L.xz, B = vec2(A.y, -A.x); vec3 o = vec3(dot(q, A), p.y - (${BASE}), dot(q, B)), d = vec3(dot(l, A), L.y, dot(l, B)); float near = 0., far = 60.;
          for (int i = 0; i < 4; i++){ float s = i < 2 ? 1. : -1.; vec3 n = i == 0 || i == 2 ? vec3(s, ${(STEP / COURSE).toFixed(4)}, 0.) : vec3(0., ${(STEP / COURSE).toFixed(4)}, s); float a = dot(n, o) - ${HALF.toFixed(2)}, b = dot(n, d), t = -a / b; if (b > 0.) far = min(far, t); else near = max(near, t); }
          return smoothstep(0., .9, far - near);
        }
        void main(){
          vec2 c = vP.xz - vec2(0., -.9); float d = length(c);
          // reveal grows out of the pyramid with a ragged glowing edge
          if (uGround < .07) discard; float radius = 2.9 + (uGround - .07) * 27. + pow(uGround, 6.) * 30., rag = (fbm2(vP.xz * .8) - .5) * 5. * smoothstep(.09, .3, uGround) + (vnoise2(vP.xz * 4.) - .5) * .5;
          float k = radius - d + rag; if (uGround < .999 && k < 0.) discard;
          vec3 n = normalize(vN), b1, b2; vec4 t = rockTri(vP, n, .15, b1), grain = rockTri(vP, n, 3.1, b2); vec2 w = vP.xz; float D = distance(cameraPosition, vP), steep = smoothstep(.93, .80, n.y);
          // wind ripples, fading where they would be thinner than a pixel; the steep sides are smooth
          float bend = fbm2(w * .32) * 5. + fbm2(w * 1.4) * 1.3, p1 = dot(w, vec2(.52, .85)) * 21. + bend * 2.6, p2 = dot(w, vec2(.62, .78)) * 7.5 + bend * 1.7; float r1 = cos(p1) * smoothstep(1.9, .5, fwidth(p1)), r2 = cos(p2) * smoothstep(1.9, .5, fwidth(p2));
          float calm = smoothstep(.25, .6, fbm2(w * .22 + 5.)); n = normalize(n + vec3(.52, 0., .85) * (r1 * .085 * calm + r2 * .035) * (1. - .85 * steep) - b1 * .10 - b2 * .13);
          vec3 L = ${SUN}, v = normalize(cameraPosition - vP); float dark = shade(vP, L) * (1. - .8 * uBlow), sun = clamp(dot(n, L), 0., 1.) * (1. - dark), sky = n.y * .5 + .5;
          vec3 sand = mix(vec3(.80, .60, .405), vec3(.93, .735, .52), clamp(t.r * .55 + grain.a * .45, 0., 1.));
          vec3 col = sand * (vec3(.40, .35, .41) * (.35 + .75 * sky) + vec3(.88, .73, .54) * sun);
          col += vec3(.30, .21, .11) * pow(1. - clamp(dot(n, v), 0., 1.), 4.) * (1. - dark) * .5; col += step(.9965, hash12(floor(w * 90.))) * smoothstep(16., 5., D) * sun * .35;
          // lamplight from the door and the joints
          vec2 door = c - A * 3.7; float spill = .34 * exp(-max(0., d - 3.4) * 1.5) + .52 * exp(-dot(door, door) * .8) + .20 * exp(-length(door - A * 1.2) * .9);
          col += vec3(1., .72, .36) * .7 * col.r * clamp(1. - distance(uMouse, vec3(vP.x, 0., vP.z)) / 5., 0., 1.) * smoothstep(-.5, 2., uMouse.y) * smoothstep(.9, 1., uGround);
          col += vec3(.62, .36, .12) * spill * (.6 + .5 * t.r) * mix(.45, 1., max(uExplode, uSeam)) * clamp(1. - 2.2 * uBlow, 0., 1.);
          vec2 sq = abs(vec2(dot(c, A), dot(c, vec2(A.y, -A.x)))); float gap = max(sq.x, sq.y) - ${HALF.toFixed(2)}; col *= mix(.58, 1., smoothstep(-.05, .42, gap));
          col = mix(col, vec3(.925, .755, .555), 1. - exp(-max(0., D - 18.) * .030));
          float wind = smoothstep(.52, .85, fbm2(vP.xz * vec2(.5, .22) + vec2(uTime * .55, uTime * .16))) * .20; col = mix(col, vec3(.97, .81, .60), wind);
          float rim = uGround < .999 ? smoothstep(1.9, 0., k) : 0.; col = mix(col, vec3(1.25, 1.06, .74), rim * rim * mix(.9, .35, smoothstep(.2, .5, uGround)));
          gl_FragColor = vec4(col, uGround < .999 ? smoothstep(0., .12, k) : 1.);
        }`,
    }));
    this.scene.add(this.groundMesh);
  }

  buildMountains(U) {
    // each ridge is described by its skyline in the resting frame (px, py at 1280 x 800) and its distance
    const list = [
      { sky: [[-900, 292], [-300, 284], [0, 276], [240, 282], [520, 288], [800, 280], [1040, 270], [1300, 279], [1700, 288], [2300, 294]], D: 150, dep: 46, tone: [0.80, 0.63, 0.47], hi: [0.94, 0.78, 0.57], seed: 3, order: 0 },
      { sky: [[-900, 330], [-420, 312], [-120, 318], [120, 330], [380, 322], [640, 312], [900, 305], [1100, 296], [1290, 303], [1560, 318], [2200, 330]], D: 66, dep: 20, tone: [0.66, 0.48, 0.355], hi: [0.945, 0.765, 0.545], seed: 23, order: 4 },
      { sky: [[-1100, 372], [-520, 338], [-160, 346], [40, 331], [210, 344], [420, 366], [700, 372], [980, 360], [1160, 341], [1330, 352], [1640, 372], [2300, 384]], D: 45, dep: 14, tone: [0.575, 0.405, 0.30], hi: [0.95, 0.755, 0.52], seed: 31, order: 5 },
    ];
    const skyline = (pts, x) => { let i = 1; while (i < pts.length - 1 && pts[i][0] < x) i++; const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], q = pts[Math.max(0, i - 2)], w = pts[Math.min(pts.length - 1, i + 1)], h = x1 - x0, t = (x - x0) / h, m0 = ((y1 - q[1]) / (x1 - q[0] || 1)) * h, m1 = ((w[1] - y0) / (w[0] - x0 || 1)) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1; };
    this.mountains = list.map((m) => {
      const s = m.D / FOCAL, near = false, x0 = m.sky[0][0], x1 = m.sky.at(-1)[0], W = (x1 - x0) * s, top = CAM_Y + (HORIZON - Math.min(...m.sky.map((k) => k[1]))) * s, base = near ? -3.2 : -5 - m.D * 0.02, H = top;
      const nr = 230, nf = 70, pos = [], idx = [], grid = [];
      for (let j = 0; j <= nf; j++) for (let i = 0; i <= nr; i++) {
        const px = x0 + ((x1 - x0) * i) / nr, u = (px - 640) * s, b = (j / nf) * 1.5 - 1, v = b * m.dep, k = near ? 0.55 : 9 / (900 * s), off = 1 - Math.exp(-((b / 0.22) ** 2));
        const crest = CAM_Y + (HORIZON - skyline(m.sky, px)) * s, fall = b < 0 ? 0.55 * Math.exp(-((b * 1.75) ** 2)) + 0.45 * (1 + b) ** 1.25 : 1 - 0.7 * b;
        const wx = (fbm(u * k * 0.5 + m.seed, v * k * 0.5, 3) - 0.47) * 1.8, gully = ridged(u * k * 0.62 + wx + m.seed, v * k * 0.3 + m.seed * 1.7, near ? 6 : 5), n2 = fbm(u * k * 1.3 + m.seed, v * k * 1.3 + wx, 6);
        const y = base + (crest - base) * fall * (1 + off * ((gully - 0.44) * 0.05 + (n2 - 0.48) * 0.10));
        const [x, z] = world(u, m.D - CAM_D + v); pos.push(x, y, z); grid.push(i / nr, j / nf);
      }
      for (let j = 0; j < nf; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, b = a + nr + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(grid, 2)); g.setIndex(idx); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide,
        uniforms: U({ uLo: { value: new THREE.Vector3(...m.tone) }, uHi: { value: new THREE.Vector3(...m.hi) }, uScale: { value: near ? 0.28 : 1.5 / (900 * s) }, uTop: { value: H }, uBase: { value: near ? -3 : CAM_Y + (HORIZON - 470) * s }, uHaze: { value: near ? 0.15 : 1 } }),
        vertexShader: `varying vec3 vP, vN; varying vec2 vG; void main(){ vP = position; vN = normal; vG = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `${noise}${rock} varying vec3 vP, vN; varying vec2 vG; uniform vec3 uLo, uHi; uniform float uScale, uTop, uBase, uHaze, uTime, uSky;
          void main(){
            vec3 n = normalize(vN), b1, b2; vec4 t = rockTri(vP, n, uScale, b1), s = rockTri(vP, n, uScale * 3.7, b2); vec3 b3; vec4 q = rockTri(vP, n, uScale * 11., b3); n = normalize(n - b1 * .12 - b2 * .10 - b3 * .06);
            float sun = clamp(dot(n, ${SUN}), 0., 1.);
            vec3 c = mix(uLo, uHi, clamp(sun * 1.35 - .08 + (t.r - .5) * .12 + (s.r - .5) * .1 + (q.r - .5) * .06, 0., 1.));
            float h = (vP.y - uBase) / (uTop - uBase), mist = smoothstep(.75, .0, h + (fbm2(vec2(gl_FragCoord.x * .004 - uTime * .02, gl_FragCoord.y * .012)) - .5) * .5);
            c = mix(c, vec3(.925, .755, .555), mist * .75 * uHaze);
            vec2 e = min(vG, 1. - vG); gl_FragColor = vec4(c, smoothstep(.38, 1., uSky) * smoothstep(0., .10, e.x) * smoothstep(0., .22, vG.y));
          }`,
      }));
      mesh.renderOrder = -10 + m.order; this.scene.add(mesh); return mesh;
    });
    // px, apex and foot height on screen, half width in px, distance; `cased` keeps some smooth stone at the top
    for (const m of [{ px: 1012, top: 158, foot: 312, half: 176, D: 128, order: 1, haze: 0.42 }, { px: 1206, top: 236, foot: 306, half: 78, D: 118, order: 2, haze: 0.38 }, { px: 314, top: 128, foot: 340, half: 240, D: 94, order: 3, haze: 0.28, cased: 1 }]) {
      const s = m.D / FOCAL, tall = (m.foot - m.top) * s, wide = (m.half * s) / 1.31, steps = 58, prof = [];
      for (let i = 0; i < steps; i++) { const r = wide * Math.SQRT2 * (1 - i / steps), worn = 1 + (h2(i, m.D) - 0.5) * 0.05 * (m.cased && i > steps * 0.76 ? 0 : 1); prof.push(new THREE.Vector2(r * worn, (tall * i) / steps), new THREE.Vector2(r * worn, (tall * (i + 1)) / steps)); }
      prof.push(new THREE.Vector2(0.001, tall));
      const [x, z] = world((m.px - 640) * s, m.D - CAM_D), mesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 4).rotateY((135 * Math.PI) / 180 - FACE).translate(x, CAM_Y + (HORIZON - m.foot) * s, z), new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, uniforms: U({ uTall: { value: tall }, uFoot: { value: CAM_Y + (HORIZON - m.foot) * s }, uHaze: { value: m.haze }, uCased: { value: m.cased ?? 0 }, uMid: { value: new THREE.Vector2(x, z) } }),
        vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `${noise}${rock} varying vec3 vP; uniform float uTall, uFoot, uHaze, uCased, uSky, uTime; uniform vec2 uMid; const vec2 A = vec2(${Math.cos(FACE).toFixed(5)}, ${Math.sin(FACE).toFixed(5)});
          void main(){
            float h = (vP.y - uFoot) / uTall; vec2 c = vP.xz - uMid, q = vec2(dot(c, A), dot(c, vec2(A.y, -A.x))); // which of the four sides
            vec2 s = abs(q.x) > abs(q.y) ? A * sign(q.x) : vec2(A.y, -A.x) * sign(q.y); vec3 b, n = normalize(vec3(s.x, .72, s.y)); vec4 t = rockTri(vP / uTall * 9., n, .9, b);
            float smoothTop = uCased * step(.76 + (t.r - .5) * .10, h), course = .5 + .5 * cos(h * 58. * 6.2832); n = normalize(n - b * mix(.5, .12, smoothTop));
            float sun = clamp(dot(n, ${SUN}), 0., 1.); vec3 stone = mix(vec3(.74, .55, .37), vec3(.95, .76, .53), t.r) * mix(.88 + .12 * course, 1.06, smoothTop);
            vec3 col = stone * (vec3(.47, .41, .45) + vec3(1.04, .88, .66) * sun * .85); float mist = smoothstep(.55, -.05, h + (fbm2(vec2(gl_FragCoord.x * .004 - uTime * .02, gl_FragCoord.y * .012)) - .5) * .4);
            col = mix(col, vec3(.925, .765, .570), clamp(uHaze + mist * .6, 0., 1.)); gl_FragColor = vec4(col, smoothstep(.38, 1., uSky) * smoothstep(-.02, .10, h));
          }`,
      }));
      mesh.renderOrder = -10 + m.order; this.scene.add(mesh); this.mountains.push(mesh);
    }
  }

  buildLines(edges, U) {
    const mat = (frag, extra) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: U(extra), vertexShader: `attribute float aT; varying float vT; varying vec3 vP; void main(){ vT = aT; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fragmentShader: frag });
    edges.setAttribute("aT", new THREE.BufferAttribute(new Float32Array(edges.attributes.position.count), 1));
    this.outline = new THREE.LineSegments(edges, mat(`varying vec3 vP; uniform float uK, uA; void main(){ float c = mix(4.4, -1., uK); if (vP.y < c) discard; float f = smoothstep(1.2, 0., vP.y - c); gl_FragColor = vec4(vec3(1., .95, .84), uA * (.22 + .42 * f * f)); }`, { uK: { value: 0 }, uA: { value: 0 } }));
    // loose triangle network around the pyramid
    const pos = [], t = [], n = 25, S = 1.2, P = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i - n / 2 + (rnd() - 0.5) * 0.85) * S, z = (j - n / 2 + (rnd() - 0.5) * 0.85) * S; P.push([x, Math.max(-1.6, groundAt(x, z)) + rnd() ** 1.6 * 4.2, z]); }
    const link = (a, b) => { const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, d = Math.hypot(mx, mz) / 16; if (rnd() < 0.5 || Math.hypot(mx, mz + 0.9) < 3.3) return; pos.push(...a, ...b); t.push(d, d + 0.04); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = P[j * (n + 1) + i], b = P[j * (n + 1) + i + 1], c = P[(j + 1) * (n + 1) + i], d = P[(j + 1) * (n + 1) + i + 1]; link(a, b); link(a, c); link(rnd() < 0.5 ? a : b, rnd() < 0.5 ? d : c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aT", new THREE.Float32BufferAttribute(t, 1));
    this.net = new THREE.LineSegments(g, mat(`varying float vT; uniform float uK, uA; void main(){ float k = uK * 1.15 - vT; if (k < 0.) discard; gl_FragColor = vec4(vec3(1., .95, .84), uA * (.11 + .3 * smoothstep(.12, 0., k))); }`, { uK: { value: 0 }, uA: { value: 0 } }));
    this.outline.frustumCulled = this.net.frustumCulled = false; this.outline.renderOrder = this.net.renderOrder = 20;
    this.scene.add(this.outline, this.net);
  }

  buildDust(U) {
    const n = 420, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([rnd(), rnd(), rnd()], i * 3); s[i] = rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aS", new THREE.BufferAttribute(s, 1));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U({ uDpr: { value: 1 } }),
      vertexShader: `attribute float aS; uniform float uTime, uSky, uDpr; varying float vA; void main(){ vec3 q = fract(position + vec3(-uTime * (.035 + aS * .06), uTime * .006 + .02 * sin(uTime * .7 + aS * 40.), uTime * (.012 + aS * .02))); vec3 w = (q - .5) * vec3(24., 8., 24.) + vec3(-4., 2.7, 4.); vec4 m = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * m; gl_PointSize = uDpr * (1.1 + aS * aS * 2.2) / -m.z; vA = uSky * (.25 + .5 * aS) * smoothstep(0., .1, q.y) * smoothstep(1., .9, q.y); }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., .88, .66, vA * .8 * smoothstep(.5, .15, d)); }` }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 10; this.scene.add(this.dust);
  }

  buildText() {
    this.layer = new Layer();
    const dark = 0x452a1a, s = 13.75;
    this.copy = this.layer.add(new Text({ lines: content.place, size: s, color: dark, alpha: 0.85 }));
    this.company = this.layer.add(new Text({ lines: content.name, size: s, weight: 600, lineHeight: 17 / s }));
    this.manTitle = this.layer.add(new Text({ lines: content.introTitle, size: s, align: "right", color: dark, alpha: 0.7 }));
    this.man = this.layer.add(new Text({ lines: content.intro, size: s, weight: 600, align: "right", lineHeight: 14.4 / s }));
    // markers that hop between blocks
    this.marks = Array.from({ length: 5 }, () => ({ text: this.layer.add(new Text({ lines: "00", size: 11, weight: 700 })), n: -1 }));
    this.markGeo = new THREE.BufferGeometry(); this.markGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((5 + 10) * 6), 3));
    this.markLines = new THREE.LineSegments(this.markGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthTest: false })); this.markLines.frustumCulled = false; this.layer.add(this.markLines);
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.camera.aspect = w / h; this.layer.resize(w, h); this.shared.uView.value.set(w * dpr, h * dpr); this.dust.material.uniforms.uDpr.value = dpr * h / 40;
    const u = M.ui(w, h); this.camera.zoom = M.zoomFor(w, h, 1.25); for (const t of [this.copy, this.company, this.manTitle, this.man]) t.scale(u.s);
    this.copy.at(u.m, u.top + u.logoH + 14.4 * u.s); this.company.at(u.m, u.top + u.logoH + 45.4 * u.s); this.manTitle.at(w - u.m, u.top + 4 * u.s); this.man.at(w - u.m, u.top + 36 * u.s);
  }

  /** T: ms since the intro started (Infinity once it is over). p: looped scroll. */
  update(T, p, t, pointer) {
    const intro = T < 7800, back = p > 10858, s = this.shared, cam = this.camera;
    let c = back ? key(M.pyramidReturn, p) : key(M.pyramidCam, p);
    if (intro) { const i = key(M.introCam, T), a = key(M.pyramidCam, 0); c = c.map((v, k) => v + i[k] - a[k]); }
    // slow handheld drift plus a touch of pointer parallax
    const k = intro ? smooth(T, 5000, 7800) : 1;
    cam.position.set(c[0], c[1], c[2]);
    cam.rotation.set(c[3] + k * (Math.sin(t * 0.9) * 0.004 + pointer.y * 0.008), c[4] + k * (Math.sin(t * 0.63 + 1) * 0.003 - pointer.x * 0.01), c[5]);
    cam.fov = M.FOV.pyramid; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    s.uTime.value = t; s.uIn.value = intro ? key(M.pyramidGlow, T) : 1;
    s.uGround.value = intro ? key(M.ground, T) : 1; s.uSky.value = intro ? key(M.sky, T) : 1;
    s.uSeam.value = intro ? smooth(T, 4400, 5400) : 1;
    s.uBlow.value = back ? 1 - fit(p, 11600, 13130) ** 1.6 : 0;
    s.uExplode.value = (intro ? smooth(T, 4650, 5900) : 1) * (back ? 0.35 + 0.65 * smooth(p, 12358, 13130) : 1 - 0.35 * smooth(p, 518, 2258));
    this.outline.material.uniforms.uK.value = key(M.outline, T + 90); this.outline.material.uniforms.uA.value = key(M.outlineAlpha, T) * (.07 + .55 * smooth(T, 1180, 1800)); this.outline.visible = T > 410 && T < 5000;
    this.net.material.uniforms.uK.value = key(M.net, T); this.net.material.uniforms.uA.value = key(M.netAlpha, T) * (.05 + .67 * smooth(T, 1280, 2050)); this.net.visible = T > 500 && T < 5000;
    this.blocks.visible = T > 1200; this.core.visible = this.blocks.visible; this.groundMesh.visible = T > 1900;
    for (const m of this.mountains) m.visible = T > 1900;
    const show = (a, d, q, e) => (intro ? fit(T, a, a + d) : back ? fit(p, q, q + e) : 1);
    this.manTitle.show = show(4620, 1000, 12640, 400); this.man.show = show(4760, 1500, 12720, 400); this.copy.show = show(4900, 1000, 12330, 330); this.company.show = show(5180, 1600, 12420, 480);
    const dt = Math.min(0.1, Math.max(0, t - this.clock)); this.clock = t; this.moveBlocks(t, dt, pointer, intro ? fit(T, 2600, 4600) : 1, back ? fit(p, 10858, 13133) : 1);
    this.layer.tick(t); this.updateMarks(dt, (intro ? smooth(T, 4600, 5400) : 1) * (back ? smooth(p, 12258, 12558) : 1 - smooth(p, 362, 830)));
  }

  /** Every block breathes a little; the ones within 1 to 3 units of the pointer are pushed out and lag behind it. */
  moveBlocks(t, dt, pointer, breath, reach) {
    const n = dt * 60, lag = (k) => 1 - (1 - k) ** n, cam = this.camera, data = this.move.image.data, fwd = cam.getWorldDirection(new THREE.Vector3());
    const ray = new THREE.Vector3(pointer.nx, pointer.ny, 0.5).unproject(cam).sub(cam.position).normalize(), hit = cam.position.clone().addScaledVector(ray, 19.25 / ray.dot(fwd));
    this.mouse.lerp(hit, lag(0.05)); this.shared.uMouse.value.lerp(hit, lag(0.03));
    this.pieces.forEach((b, i) => {
      const [rx, ry, rz] = b.r, idle = 0.2 * (Math.sin(b.c.x - 2 * t) * 0.5 + 0.5) * (Math.cos(t) * 0.5 + 0.5) * (0.5 + 1.5 * rz) * breath;
      const push = (1 - smooth(b.c.distanceTo(this.mouse), 1, 3)) * (0.5 + 0.3 * Math.sin(t + rx * 12.342) * ry) * reach, goal = Math.max(idle, push) * b.free;
      b.wait += (goal - b.wait) * lag(0.06); b.d += (b.wait - b.d) * lag(0.06); b.at.copy(b.c).multiplyScalar(1 + b.d); data[i * 4] = b.d;
    });
    this.move.needsUpdate = true;
  }

  /** Small numbered markers on the (at most five) loose blocks nearest to the pointer, each joined to its closest neighbours. */
  updateMarks(dt, alpha) {
    const near = this.near, q = this.camera.position.clone().sub(this.mouse).normalize().add(this.mouse), moved = q.distanceTo(this.lastQ) > 0.05; if (moved) this.lastQ.copy(q);
    const want = this.pieces.filter((b) => b.d > 0.1 && b.at.distanceTo(q) < 2).sort((a, b) => a.at.distanceToSquared(q) - b.at.distanceToSquared(q)).slice(0, 5);
    // one marker changes at a time: 0.1 s to appear, 0.06 s to go
    const busy = near.find((m) => m.v !== m.to);
    if (busy) { busy.v = busy.to ? Math.min(1, busy.v + dt / 0.1) : Math.max(0, busy.v - dt / 0.06); if (!busy.v && !busy.to) { near.splice(near.indexOf(busy), 1); this.joinMarks(); } }
    else { const gone = moved || alpha < 0.01 ? near.findLast((m) => !want.includes(m.b)) : null, fresh = near.length < 5 && want.find((b) => !near.some((m) => m.b === b)); if (gone) gone.to = 0; else if (fresh) { const slot = [0, 1, 2, 3, 4].find((i) => !near.some((m) => m.slot === i)); this.marks[slot].text.set(String(10 + Math.floor(Math.random() * 90))); near.push({ b: fresh, v: 0, to: 1, slot, links: [] }); this.joinMarks(); } }
    const v = new THREE.Vector3(), a = this.markGeo.attributes.position; let k = 0; const seg = (x0, y0, x1, y1) => { a.setXYZ(k++, x0, -y0, 0); a.setXYZ(k++, x1, -y1, 0); };
    for (const m of this.marks) m.text.show = 0;
    for (const m of near) {
      v.copy(m.b.at).add(m.b.out).project(this.camera); m.x = (v.x * 0.5 + 0.5) * this.w; m.y = (0.5 - v.y * 0.5) * this.h; const tx = this.marks[m.slot].text;
      tx.at(m.x < this.w / 2 ? m.x - 22 : m.x + 9, m.y - 16); tx.show = alpha > 0.01 ? m.v * m.v : 0; tx.alpha = alpha; seg(m.x - 3.5 * m.v, m.y, m.x + 3.5 * m.v, m.y); seg(m.x, m.y - 3.5 * m.v, m.x, m.y + 3.5 * m.v);
    }
    for (const m of near) for (const o of m.links) { const [f, g] = m.v >= o.v ? [m, o] : [o, m]; seg(f.x, f.y, f.x + (g.x - f.x) * g.v, f.y + (g.y - f.y) * g.v); }
    this.markGeo.setDrawRange(0, k); a.needsUpdate = true; this.markLines.visible = k > 0 && alpha > 0.01; this.markLines.material.opacity = alpha * 0.55;
  }
  joinMarks() {
    const near = this.near, count = new Map(near.map((m) => [m, 0])); for (const m of near) m.links = [];
    for (const m of near) for (const o of near.filter((x) => x !== m).sort((x, y) => x.b.at.distanceTo(m.b.at) - y.b.at.distanceTo(m.b.at))) if (count.get(m) < 2 && count.get(o) < 2 && !o.links.includes(m)) { m.links.push(o); count.set(m, count.get(m) + 1); count.set(o, count.get(o) + 1); }
  }

  render(renderer, target) {
    this.sky.render(renderer, target); renderer.clearDepth(); renderer.render(this.scene, this.camera); renderer.render(this.layer.scene, this.layer.camera);
  }
}
