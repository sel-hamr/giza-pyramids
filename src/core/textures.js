import * as THREE from "three";
import { noise, quadVert } from "./glsl.js";

const tri = new THREE.BufferGeometry();
tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** One full-screen shader pass. */
export class Pass {
  constructor(fragmentShader, uniforms = {}, opts = {}) {
    this.material = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...opts });
    this.u = this.material.uniforms;
    this.scene = new THREE.Scene();
    const mesh = new THREE.Mesh(tri, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }
  render(renderer, target = null) { renderer.setRenderTarget(target); renderer.render(this.scene, cam); }
}

/** Tiling rock texture made on the GPU: R tone, GB slope, A fine grain. */
export function makeRock(renderer, size = 1024) {
  const height = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  const out = new THREE.WebGLRenderTarget(size, size, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
  const tile = /* glsl */ `
    varying vec2 vUv;
    ${noise}
    float pn(vec2 p, float per, float seed){
      vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
      #define H(o) hash12(mod(i + o, per) + seed)
      return mix(mix(H(vec2(0)), H(vec2(1,0)), f.x), mix(H(vec2(0,1)), H(vec2(1,1)), f.x), f.y);
    }
    float tfbm(vec2 uv, float per, float seed, int oct){ float a = .5, s = 0.; for (int i = 0; i < 9; i++){ if (i >= oct) break; s += a * pn(uv * per, per, seed + float(i) * 17.); per *= 2.; a *= .54; } return s; }
    float ridge(vec2 uv, float per, float seed){ float a = .5, s = 0.; for (int i = 0; i < 6; i++){ float n = 1. - abs(pn(uv * per, per, seed + float(i) * 31.) * 2. - 1.); s += a * n * n; per *= 2.; a *= .5; } return s; }`;
  new Pass(`${tile}
    void main(){
      vec2 w = vUv + .035 * vec2(tfbm(vUv, 4., 3., 4), tfbm(vUv, 4., 51., 4));
      float big = tfbm(w, 5., 11., 8), r = ridge(w, 6., 71.), pits = smoothstep(.62, .8, tfbm(w, 24., 91., 4));
      float h = big * .62 + r * .34 - pits * .13;
      gl_FragColor = vec4(h, big, r, tfbm(vUv, 128., 7., 3));
    }`).render(renderer, height);
  new Pass(`varying vec2 vUv; uniform sampler2D tH; uniform float uPx;
    void main(){
      vec4 c = texture2D(tH, vUv);
      float dx = texture2D(tH, vUv + vec2(uPx, 0.)).r - texture2D(tH, vUv - vec2(uPx, 0.)).r;
      float dy = texture2D(tH, vUv + vec2(0., uPx)).r - texture2D(tH, vUv - vec2(0., uPx)).r;
      gl_FragColor = vec4(clamp(c.r * 1.35 - .1, 0., 1.), clamp(vec2(dx, dy) * 9. + .5, 0., 1.), c.a);
    }`, { tH: { value: height.texture }, uPx: { value: 1 / size } }).render(renderer, out);
  renderer.setRenderTarget(null);
  height.dispose();
  out.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return out.texture;
}

/** Sixteen simple carved signs in a 4 x 4 sheet, drawn here so no font is needed. */
export function makeGlyphs() {
  const n = 128, c = document.createElement("canvas"); c.width = c.height = n * 4; const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, n * 4, n * 4); g.strokeStyle = g.fillStyle = "#fff"; g.lineWidth = 9; g.lineJoin = g.lineCap = "round";
  const L = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }, O = (x, y, r, r2 = r, a = 0, b = 7) => { g.beginPath(); g.ellipse(x, y, r, r2, 0, a, b); g.stroke(); }, D = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const signs = [
    () => { O(64, 36, 16, 20); L([64, 58], [64, 112]); L([34, 66], [94, 66]); },                                                            // ankh
    () => { g.beginPath(); g.moveTo(16, 58); g.quadraticCurveTo(62, 22, 112, 58); g.quadraticCurveTo(62, 86, 16, 58); g.stroke(); D(64, 56, 11); L([20, 36], [64, 22], [110, 36]); L([58, 78], [52, 108]); L([78, 76], [98, 100], [108, 90]); }, // eye
    () => { O(64, 64, 38); D(64, 64, 9); },                                                                                                  // sun
    () => { for (const y of [40, 64, 88]) L(...Array.from({ length: 9 }, (_, i) => [16 + i * 12, y + (i % 2 ? -9 : 9)])); },                  // water
    () => { g.beginPath(); g.moveTo(52, 112); g.lineTo(52, 40); g.quadraticCurveTo(54, 14, 82, 20); g.quadraticCurveTo(92, 60, 70, 104); g.closePath(); g.stroke(); }, // feather
    () => { L([22, 104], [40, 100], [92, 66], [88, 36], [102, 30], [84, 20], [70, 34], [58, 62], [22, 104]); L([62, 88], [62, 112], [78, 112]); D(86, 30, 3); }, // falcon
    () => { g.beginPath(); g.moveTo(14, 92); g.bezierCurveTo(40, 56, 56, 122, 80, 84); g.bezierCurveTo(92, 62, 84, 40, 104, 34); g.stroke(); D(106, 32, 8); }, // snake
    () => { L([18, 52], [110, 52]); O(64, 52, 46, 40, 0, Math.PI); },                                                                         // basket
    () => { L([64, 20], [64, 112]); for (const y of [30, 44, 58]) L([38, y], [90, y]); L([44, 112], [84, 112]); },                            // pillar
    () => { L([56, 112], [56, 30], [92, 22], [80, 40]); L([44, 112], [56, 100], [68, 112]); },                                                // sceptre
    () => { O(64, 68, 26, 34); L([64, 46], [64, 102]); L([40, 52], [88, 52]); L([42, 44], [22, 24]); L([86, 44], [106, 24]); L([38, 82], [18, 100]); L([90, 82], [110, 100]); }, // scarab
    () => { for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 5; L([64, 66], [64 + 44 * Math.cos(a), 66 + 44 * Math.sin(a)]); } }, // star
    () => { g.beginPath(); g.moveTo(48, 112); g.lineTo(48, 44); g.arc(68, 44, 20, Math.PI, 0.4); g.stroke(); },                                // crook
    () => { L([22, 100], [22, 30], [106, 30], [106, 100], [80, 100], [80, 60]); },                                                           // house
    () => { L([18, 104], [64, 24], [110, 104], [18, 104]); L([41, 64], [87, 64]); },                                                         // pyramid
    () => { L([36, 110], [36, 36]); L([64, 110], [64, 24]); L([92, 110], [92, 36]); O(36, 26, 8); O(92, 26, 8); L([24, 110], [104, 110]); }, // reeds
  ];
  signs.forEach((f, i) => { g.save(); g.translate((i % 4) * n, Math.floor(i / 4) * n); g.translate(64, 64); g.scale(0.86, 0.86); g.translate(-64, -64); f(); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
