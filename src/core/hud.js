import * as THREE from "three";
import { Layer, Line, Text } from "./text.js";
import { content } from "../content.js";
import { EASE, clamp01, ui } from "./motion.js";

const canvasPlane = (w, h, dpr, draw) => {
  const c = document.createElement("canvas"); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
  const g = c.getContext("2d"); g.scale(dpr, dpr); g.strokeStyle = g.fillStyle = "#fff"; draw(g);
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.premultiplyAlpha = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(w / 2, -h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { tMap: { value: t }, uShow: { value: 0 }, uGain: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform float uShow, uGain; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } void main(){ float a = texture2D(tMap, vUv).a; if (h(floor(vUv * vec2(16., 4.))) > uShow * 1.01) discard; gl_FragColor = vec4(vec3(uGain), a); }` }));
  m.frustumCulled = false; return m;
};

// The wordmark: heavy letters built from strokes, 34 px tall. The A is a pyramid.
function drawLogo(g) {
  g.lineWidth = 10.5; g.lineJoin = "round"; g.lineCap = "butt"; const H = 34, m = 5.25;
  const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  g.beginPath(); g.moveTo(36, m); g.arcTo(m, m, m, H / 2, 9); g.arcTo(m, H - m, 18, H - m, 9); g.arcTo(36 - m, H - m, 36 - m, H / 2, 6); g.lineTo(36 - m, 18.5); g.lineTo(19, 18.5); g.stroke();
  line([46 + m, 0], [46 + m, H]); line([66, m], [92.5, m], [73.5, H - m], [101, H - m]);
  g.beginPath(); g.moveTo(107, H); g.lineTo(128.5, -1); g.lineTo(150, H); g.closePath(); g.fill();
}
const drawSpeaker = (on) => (g) => { g.lineWidth = 1.5; g.beginPath(); g.moveTo(1, 5); g.lineTo(4, 5); g.lineTo(9, 1); g.lineTo(9, 14); g.lineTo(4, 10); g.lineTo(1, 10); g.closePath(); g.stroke(); g.beginPath(); if (on) { g.arc(9.5, 7.5, 4.5, -0.9, 0.9); } else { g.moveTo(12, 5); g.lineTo(17, 10); g.moveTo(17, 5); g.lineTo(12, 10); } g.stroke(); };
const wrap = (s, n) => { const out = [""]; for (const w of s.split(" ")) { if ((out.at(-1) + " " + w).trim().length > n) out.push(""); out[out.length - 1] = (out.at(-1) + " " + w).trim(); } return out; };

export class Hud {
  constructor(dpr) {
    this.dpr = dpr; this.layer = new Layer(); const L = this.layer;
    this.logo = L.add(canvasPlane(158, 34, dpr, drawLogo)); this.icons = [false, true].map((on) => L.add(canvasPlane(18, 15, dpr, drawSpeaker(on))));
    this.logo.material.uniforms.uGain.value = 1.15;
    this.hint = L.add(new Text({ lines: content.scrollHint, size: 12.5, weight: 600, lineHeight: 13.2 / 12.5 }));
    this.sound = L.add(new Text({ lines: content.soundLabel, size: 12.1, weight: 600 })); this.state = L.add(new Text({ lines: "Off", size: 12.1, weight: 700 }));
    this.loader = L.add(new Text({ lines: "----------", size: 13, weight: 700, align: "center" }));
    // page of one pyramid
    this.close = L.add(new Text({ lines: "Close", size: 13, weight: 600, align: "center" }));
    this.corners = [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]].map((c) => { const l = new Line([[0, 0], [1, 0]], { width: 2 }); L.add(l.mesh); return { c, l }; });
    const s = 13.85, dim = 0.36;
    this.pages = content.pyramids.map((p) => {
      const t = [[`////// ${p.title}`, dim], [p.body.join(" "), .82], ["/// Discover", dim], [p.links.map((l) => l.label).join("   "), .82], ["/// Visit", dim], [p.visit.label, .82]].map(([lines, a]) => { const o = L.add(new Text({ lines, size: s, lineHeight: 18 / s, alpha: a })), long = lines.length > 100; o.show = 0; return { o, a, y: 0, len: long ? .75 : .25, gap: long ? .3 : .1 }; });
      t.reduce((d, x) => ((x.d = d), d + x.gap), 0); return { p, t, hits: [], end: 0 };
    });
  }
  resize(w, h) {
    this.w = w; this.h = h; this.layer.resize(w, h); const u = ui(w, h), base = h - u.top;
    this.logo.position.set(u.m, -u.top, 0); this.logo.scale.setScalar(u.s); for (const i of this.icons) { i.position.set(u.m, -(base - 20 * u.hud), 0); i.scale.setScalar(u.hud); }
    this.hint.scale(u.hud).at(u.m, base - 65 * u.hud); this.sound.scale(u.hud).at(u.m + 25 * u.hud, base - 19 * u.hud); this.state.scale(u.hud).at(u.m + 73.8 * u.hud, base - 19 * u.hud); this.loader.at(w / 2, h * .4915 - 9);
    // page text: one column, at most 500 px wide
    const f = u.page, col = Math.min(w - 40, 500), cw = 13.85 * f * .6, lh = 18 * f, sp = 27.8 * f; this.px = Math.max(20, (w - col) / 2);
    for (const pg of this.pages) {
      const body = pg.p.body.flatMap((b, i) => [...(i ? [""] : []), ...wrap(b, Math.floor(col / cw))]); pg.t[1].o.set(body); let y = 130;
      pg.t.forEach((x, i) => { x.o.scale(f); x.y = y; x.o.at(this.px, y); x.o.u.uFadeY.value.set(66, 102, h - 130, h - 78); y += (i === 1 ? body.length : 1) * lh + sp; }); pg.end = y;
      let x = 0; pg.hits = pg.p.links.map((l) => { const r = { x, w: l.label.length * cw, y: pg.t[3].y, url: l.url }; x += (l.label.length + 3) * cw; return r; }); pg.hits.push({ x: 0, w: pg.p.visit.label.length * cw, y: pg.t[5].y, url: pg.p.visit.url });
    }
    const c0 = u.close, cx = w - u.closeAt[0], cy = u.closeAt[1], bw = 86 * c0, bh = 36 * c0; this.close.scale(c0).at(cx, cy + 10 * c0); for (const { c, l } of this.corners) { const x = cx - bw / 2 + c[0] * bw, y = cy + c[1] * bh; l.set([[x, y + 8 * c[3]], [x, y], [x + 8 * c[2], y]]); }
    this.areas = { logo: [u.m, u.top, 158 * u.s, 34 * u.s], sound: [u.m - 6, base - 29 * u.hud, 116 * u.hud, 36 * u.hud], close: [cx - bw / 2 - 19, cy - 25, bw + 38, bh + 46] }; this.scroll = this.scrollTo = 0;
  }
  /** Scrolls the page text when it is taller than the window. */
  scrollBy(d, i) { this.scrollTo = Math.min(Math.max(0, this.pages[i].end - this.h + 90), Math.max(0, this.scrollTo + d)); }
  update(T, t, dt, { hint, open, sound }) {
    const intro = (a, d) => Math.min(1, Math.max(0, (T - a) / d));
    this.logo.visible = T > 5000; this.logo.material.uniforms.uShow.value = intro(5000, 550);
    this.hint.show = intro(5560, 1200) * hint; const s = intro(5750, 1000); this.sound.show = s; this.state.show = s;
    this.icons.forEach((m, i) => { m.visible = T > 5750 && !!i === sound; m.material.uniforms.uShow.value = intro(5750, 450); });
    const st = sound ? "On" : "Off"; if (this.state.lines[0] !== st) this.state.set(st);
    this.loader.show = T < 430 ? 1 : 0; if (T < 430) { const k = Math.floor(t * 14); this.loader.set(Array.from({ length: 10 }, (_, i) => "-=+*=-"[(i + k) % 6]).join("")); }
    const c = open.fade * clamp01(open.time / .25); this.close.show = c; this.close.alpha = open.fade; for (const { l } of this.corners) l.show = c;
    this.scroll += (this.scrollTo - this.scroll) * (1 - .9 ** (dt * 60)); if (open.time < 0) this.scroll = this.scrollTo = 0;
    this.pages.forEach((p, i) => p.t.forEach(({ o, y, a, d, len }) => { const on = i === open.index && open.fade > 0; o.show = on ? EASE.sineOut(clamp01((open.time - d) / len)) : 0; if (on) { o.alpha = a * open.fade; o.at(this.px, y - this.scroll); } }));
    this.layer.tick(t);
  }
}
