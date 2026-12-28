import * as THREE from "three";

const CHARS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "©°";
const COLS = 16;
const atlases = new Map();
let dpr = 1;
export const setTextDpr = (v) => { if (v !== dpr) { dpr = v; atlases.clear(); } };

// Glyphs are rasterised at the exact size they are shown, so small text stays as crisp as DOM text.
function atlas(size, weight) {
  const key = `${size}|${weight}`;
  if (atlases.has(key)) return atlases.get(key);
  const px = size * dpr, cw = Math.ceil(px * 0.6) + 4, ch = Math.ceil(px * 1.4) + 4, rows = Math.ceil(CHARS.length / COLS);
  const c = document.createElement("canvas");
  c.width = cw * COLS; c.height = ch * rows;
  const g = c.getContext("2d");
  g.font = `${weight} ${px}px "IBM Plex Mono", monospace`;
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
  [...CHARS].forEach((s, i) => g.fillText(s, (i % COLS) * cw + 2, Math.floor(i / COLS) * ch + 2 + px * 1.02));
  const texture = new THREE.CanvasTexture(c);
  texture.flipY = false; texture.generateMipmaps = false; texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.premultiplyAlpha = true;
  const a = { texture, cw, ch, w: c.width, h: c.height };
  atlases.set(key, a);
  return a;
}

const vert = /* glsl */ `
attribute vec4 aGlyph; // char index, order 0..1, seed, line
varying vec2 vUv; varying vec4 vG; varying vec2 vP;
void main(){ vUv = uv; vG = aGlyph; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`;
const frag = /* glsl */ `
uniform sampler2D tMap; uniform vec3 uColor; uniform float uAlpha, uShow, uTick; uniform vec4 uCell, uFadeY; uniform vec2 uFadeX;
varying vec2 vUv; varying vec4 vG; varying vec2 vP;
float h(float p){ p = fract(p * .1031); p *= p + 33.33; return fract(p * (p + p)); }
void main(){
  // two fronts travel along the text: the first writes a random glyph, the second settles it
  float first = smoothstep(0., .16, uShow * 1.55 - vG.y), settled = step(vG.y, uShow * 1.55 - .5);
  if (first <= 0.) discard;
  float id = vG.x;
  if (settled < .5 && id > .5) id = 1. + floor(h(vG.z * 91.7 + floor(uTick) + vG.y * 57.) * 93.);
  vec2 cell = vec2(mod(id, ${COLS}.), floor(id / ${COLS}.));
  float a = texture2D(tMap, (cell + vUv) * uCell.xy).a;
  float edge = uFadeX.y > 0. ? smoothstep(uFadeX.y, uFadeX.y * .45, abs(vP.x - uFadeX.x)) : 1.;
  if (uFadeY.w > 0.) edge *= smoothstep(uFadeY.x, uFadeY.y, -vP.y) * smoothstep(uFadeY.w, uFadeY.z, -vP.y);
  gl_FragColor = vec4(uColor, a * first * uAlpha * edge);
}`;

/** Block of monospaced text, positioned in CSS pixels from the top-left corner. */
export class Text {
  constructor({ lines, size = 12.5, weight = 500, lineHeight = 1.15, align = "left", color = 0xffffff, alpha = 1, show = 0, spacing = 0 }) {
    Object.assign(this, { size, weight, lineHeight, align, spacing });
    this.material = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { tMap: { value: null }, uColor: { value: new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace) }, uAlpha: { value: alpha }, uShow: { value: show }, uTick: { value: 0 }, uCell: { value: new THREE.Vector4() }, uFadeX: { value: new THREE.Vector2() }, uFadeY: { value: new THREE.Vector4(0, 0, 0, 0) } },
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.x = 0; this.y = 0;
    this.set(lines);
  }
  set(lines) {
    this.lines = Array.isArray(lines) ? lines : [lines];
    const a = atlas(this.size, this.weight), adv = this.size * 0.6 + this.spacing, lh = this.size * this.lineHeight;
    const total = Math.max(1, this.lines.reduce((n, l) => n + l.length, 0)), w = a.cw / dpr, h = a.ch / dpr;
    const pos = [], uv = [], gl = [], idx = [];
    this.width = Math.max(...this.lines.map((l) => l.length)) * adv; this.height = this.lines.length * lh;
    let k = 0, n = 0;
    this.lines.forEach((line, li) => {
      const x0 = this.align === "right" ? -line.length * adv : this.align === "center" ? (-line.length * adv) / 2 : 0;
      [...line].forEach((s, i) => {
        const id = Math.max(0, CHARS.indexOf(s)), order = k++ / total;
        if (id === 0) return;
        const x = Math.round((x0 + i * adv) * dpr) / dpr - 2 / dpr, y = -Math.round(li * lh * dpr) / dpr + 2 / dpr;
        pos.push(x, y, 0, x + w, y, 0, x + w, y - h, 0, x, y - h, 0); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        for (let q = 0; q < 4; q++) gl.push(id, order, (n * 0.6180339) % 1, li);
        idx.push(n * 4, n * 4 + 2, n * 4 + 1, n * 4, n * 4 + 3, n * 4 + 2); n++;
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("aGlyph", new THREE.Float32BufferAttribute(gl, 4));
    g.setIndex(idx);
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
    this.material.uniforms.tMap.value = a.texture;
    this.material.uniforms.uCell.value.set(a.cw / a.w, a.ch / a.h, 0, 0);
  }
  at(x, y) { this.x = x; this.y = y; this.mesh.position.set(Math.round(x * dpr) / dpr, -Math.round((y - 2.3) * dpr) / dpr, 0); return this; }
  /** Size relative to the one it was created with. */
  scale(k) { this.base ??= this.size; if (Math.abs(this.size - this.base * k) > .01) { this.size = this.base * k; this.set(this.lines); } return this; }
  get u() { return this.material.uniforms; }
  set show(v) { this.material.uniforms.uShow.value = v; this.mesh.visible = v > 0; }
  set alpha(v) { this.material.uniforms.uAlpha.value = v; }
  tick(t) { this.material.uniforms.uTick.value = t * 18; }
  rebuild() { this.set(this.lines); this.at(this.x, this.y); }
}

/** Ortho layer whose units are CSS pixels, y going down as negative. */
export class Layer {
  constructor() { this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10); this.texts = []; }
  add(o) { if (o instanceof Text) { this.texts.push(o); this.scene.add(o.mesh); } else this.scene.add(o); return o; }
  resize(w, h) { Object.assign(this.camera, { left: 0, right: w, top: 0, bottom: -h }); this.camera.updateProjectionMatrix(); }
  tick(t) { for (const x of this.texts) x.tick(t); }
  rebuild() { for (const x of this.texts) x.rebuild(); }
}

/** Thin line strip in pixel space that draws itself from its first point to its last. */
export class Line {
  constructor(points, { color = 0xffffff, alpha = 1, width = 1.2 } = {}) {
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace) }, uAlpha: { value: alpha }, uShow: { value: 1 } },
      vertexShader: `attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha, uShow; varying float vT; void main(){ if (vT > uShow) discard; gl_FragColor = vec4(uColor, uAlpha); }`,
    });
    this.width = width;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material); this.mesh.frustumCulled = false;
    this.set(points);
  }
  set(points) {
    const pos = [], t = [], idx = []; let len = 0, total = 0;
    for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / d) * this.width / 2, ny = ((b[0] - a[0]) / d) * this.width / 2, k = pos.length / 3;
      pos.push(a[0] + nx, -(a[1] + ny), 0, a[0] - nx, -(a[1] - ny), 0, b[0] - nx, -(b[1] - ny), 0, b[0] + nx, -(b[1] + ny), 0);
      t.push(len / total, len / total, (len + d) / total, (len + d) / total); len += d;
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aT", new THREE.Float32BufferAttribute(t, 1)); g.setIndex(idx);
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
  }
  set show(v) { this.material.uniforms.uShow.value = v; this.mesh.visible = v > 0; }
  set alpha(v) { this.material.uniforms.uAlpha.value = v; }
}
