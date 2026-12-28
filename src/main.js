import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-700.css";
import * as THREE from "three";
import { content } from "./content.js";
import { Sound } from "./core/audio.js";
import { Hud } from "./core/hud.js";
import { CUTS, EASE, EXTRA, LOOP, REST, SCREEN, Scroll, Tweens, clamp01, fit, mod } from "./core/motion.js";
import { Post } from "./core/post.js";
import { setTextDpr } from "./core/text.js";
import { makeGlyphs, makeRock } from "./core/textures.js";
import { CubesScene } from "./scenes/cubes.js";
import { PyramidScene } from "./scenes/pyramid.js";
import { PortalScene } from "./scenes/portal.js";

const canvas = document.querySelector("canvas");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const inside = (a, x, y) => a && x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3];
const visit = (url) => url && window.open(url, "_blank", "noopener");

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.setClearColor(0xbe9971);
  await Promise.all([500, 600, 700].map((w) => document.fonts.load(`${w} 16px "IBM Plex Mono"`)));

  let dpr = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(4.2e6 / (innerWidth * innerHeight)))); setTextDpr(dpr);
  const rock = makeRock(renderer), glyphs = makeGlyphs(), post = new Post(rock), pyramid = new PyramidScene(rock, glyphs), cubes = new CubesScene(rock), portal = new PortalScene(rock, glyphs), hud = new Hud(dpr), sound = new Sound();
  const scroll = new Scroll(), view = new Tweens({ d1: 0, d2: 0, zoom: 0, sway: 1, z: 4, fade: 0, hint: 1 }), V = view.v;
  const S = { p: 0, speed: 0, x: 0, y: 0, px: 0, py: 0, nx: 0, ny: 0, open: { index: -1, time: 0, fade: 0 }, opening: false, wait: 0, hinted: true, clicked: false, hover: -1, moved: 0 };

  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); post.resize(Math.round(w * dpr), Math.round(h * dpr)); for (const s of [pyramid, cubes, portal]) s.resize(w, h, dpr); hud.resize(w, h); S.w = w; S.h = h; };
  resize(); addEventListener("resize", resize);

  // ---------- input ----------
  let start = null, T = 0;
  const ready = () => T > 5000 || calm;
  const scrollBy = (d) => { if (!ready()) return; if (S.opening) hud.scrollBy(d * .75, S.open.index); else if (S.wait <= 0) scroll.by(d); };
  const goTo = (p, dur) => scroll.to(Math.floor(scroll.p / LOOP) * LOOP + p, dur);
  const openPage = (i) => {
    if (S.wait > 0 || S.opening || S.zone !== "cubes") return;
    // the block is brought to the middle first, the page starts opening halfway through that move
    const off = Math.abs(REST.blocks[i] - mod(scroll.p, LOOP)) / SCREEN, dur = EASE.expoOut(fit(off, 0, .2, .05, 1)) * 1.5, a = dur * .5; goTo(REST.blocks[i], dur);
    view.to("d1", 1, 1.25, EASE.in4, a); view.to("d2", 1, 1.25, EASE.sineOut, a + .75); view.to("zoom", -3.5, 1.25 + a, EASE.in4); view.to("sway", 0, 1 + a, EASE.in2); V.z = 4; view.to("z", 2.5, 2, EASE.soft, a + .5); view.list.delete("fade"); V.fade = 1;
    S.open.index = i; S.open.time = -(a + 1.2); S.opening = true; S.wait = a + 2; sound.tick(900, .18, .07);
  };
  const closePage = () => {
    if (S.wait > 0 || !S.opening) return;
    view.to("d1", 0, 1.25, EASE.out3); view.to("d2", 0, .6, EASE.out3); view.to("zoom", 0, 1.45, EASE.out4); view.to("sway", 1, 1.45, EASE.out3); view.to("z", 4, .6); view.to("fade", 0, .15, EASE.out3); S.opening = false; S.wait = 1; sound.tick(600, .15, .06);
  };
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); scrollBy(e.deltaY * (e.deltaMode === 1 ? 33 : 1)); }, { passive: false });
  let touch = null;
  canvas.addEventListener("pointerdown", (e) => { S.moved = 0; if (e.pointerType !== "mouse") touch = [e.clientX, e.clientY]; });
  addEventListener("pointermove", (e) => { S.x = e.clientX; S.y = e.clientY; S.nx = (e.clientX / S.w) * 2 - 1; S.ny = 1 - (e.clientY / S.h) * 2; if (touch) { const dy = touch[1] - e.clientY; S.moved += Math.abs(dy) + Math.abs(touch[0] - e.clientX); scrollBy((dy * 2.5 * SCREEN) / S.h); touch = [e.clientX, e.clientY]; } });
  addEventListener("pointerup", () => (touch = null)); addEventListener("pointercancel", () => (touch = null));
  const what = () => {
    const { x, y } = S; if (!ready()) return null; if (inside(hud.areas.sound, x, y)) return ["sound"];
    if (S.opening) { if (inside(hud.areas.close, x, y)) return ["close"]; const h = hud.pages[S.open.index].hits.find((h) => inside([hud.px - 6 + h.x, h.y - 6 - hud.scroll, h.w + 12, 28], x, y)); return h && h.url ? ["url", h.url] : null; }
    if (inside(hud.areas.logo, x, y)) return ["home"];
    if (S.hover >= 0) return ["open", S.hover];
    if (S.zone === "portal" && portal.pickerOn) for (const k of ["box", "left", "right"]) if (inside(portal.hit[k], x, y)) return k === "box" ? (content.links[portal.index].url ? ["url", content.links[portal.index].url] : null) : ["turn", k === "left" ? -1 : 1];
    return null;
  };
  canvas.addEventListener("click", (e) => {
    if (S.moved > 12) return;
    // a tap has no hover before it, so look at what is under the finger now
    S.x = e.clientX; S.y = e.clientY; S.nx = (S.x / S.w) * 2 - 1; S.ny = 1 - (S.y / S.h) * 2; if (S.zone === "cubes" && !S.opening) S.hover = cubes.pick({ x: S.nx, y: S.ny }); const w = what(), first = !S.clicked; S.clicked = true;
    if (first && content.soundOnFirstClick && !calm && w?.[0] !== "sound") sound.toggle(true);
    if (!w) return;
    ({ sound: () => sound.toggle(), close: closePage, home: () => scroll.to(Math.round(scroll.p / LOOP) * LOOP, 2.4), open: () => openPage(w[1]), url: () => visit(w[1]), turn: () => { portal.go(w[1]); sound.tick(1300, .09); } })[w[0]]();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.opening) return closePage();
    const d = { ArrowDown: 150, ArrowUp: -150, PageDown: 900, PageUp: -900, " ": 900 }[e.key]; if (d && document.activeElement === document.body) { e.preventDefault(); scrollBy(d); }
    if (S.zone === "portal" && portal.pickerOn && (e.key === "ArrowLeft" || e.key === "ArrowRight")) portal.go(e.key === "ArrowLeft" ? -1 : 1);
  });
  buildAccessible({ sound, openPage, closePage, goTo });

  // ---------- frame ----------
  let last = 0, slow = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (start === null) { start = now; last = now; }
    const raw = (now - last) / 1000, dt = Math.min(.1, raw), t = (now - start) / 1000; last = now; T = calm ? 1e6 : now - start;
    if (import.meta.env.DEV && window.__force) { const f = window.__force; T = f.T ?? 1e6; scroll.p = scroll.near = scroll.target = scroll.seen = f.p ?? 0; scroll.glide = null; scroll.rest = true; } // jump to any state while developing
    // keep the frame rate up on slower machines by rendering fewer pixels
    if (T > 9000 && document.visibilityState === "visible") { slow = raw > .036 && raw < .2 ? slow + 1 : Math.max(0, slow - 2); if (slow > 50 && dpr > .75) { dpr = Math.max(.75, dpr - .25); slow = 0; resize(); } }

    const before = S.p; scroll.tick(dt, ready() && !S.opening && !touch && !calm); S.p = scroll.p; S.speed = dt ? Math.abs(S.p - before) / dt / 1600 : 0; view.tick(dt); S.wait -= dt;
    if (S.hinted && Math.abs(S.p) > 783) { S.hinted = false; view.to("hint", 0, .28); }
    S.px += (S.nx - S.px) * (1 - Math.exp(-3 * dt)); S.py += (S.ny - S.py) * (1 - Math.exp(-3 * dt));
    const p = mod(S.p, LOOP), pointer = { x: S.px, y: S.py, nx: S.nx, ny: S.ny }, cut = (c) => fit(p, ...CUTS[c]);
    const a = cut("pyramidOut"), b = cut("cubesOut"), c = cut("portalOut");
    let from, to = null, k = 0;
    if (p < CUTS.pyramidOut[1]) { from = "pyramid"; if (a > 0) { to = "cubes"; k = a; } } else if (p < CUTS.cubesOut[1]) { from = "cubes"; if (b > 0) { to = "portal"; k = b; } } else if (p < CUTS.portalOut[1]) { from = "portal"; if (c > 0) { to = "pyramid"; k = c; } } else from = "pyramid";
    S.zone = k > .5 ? to : from;

    if (S.opening) S.open.time += dt; S.open.fade = V.fade;
    const uses = (n) => from === n || to === n;
    if (uses("pyramid")) pyramid.update(T, p > LOOP / 2 ? p - EXTRA : p, t, pointer);
    if (uses("cubes")) { const h = S.zone === "cubes" && !S.opening && V.d1 < .02 && !touch ? cubes.pick({ x: S.nx, y: S.ny }) : -1; if (h >= 0 && h !== S.hover) sound.tick(2300, .04, .03); S.hover = h; cubes.update(p, t, dt, pointer, h, V); } else S.hover = -1;
    if (uses("portal")) portal.update(p - EXTRA, t, dt, pointer);

    const scenes = { pyramid, cubes, portal };
    if (V.d1 < 1) scenes[from].render(renderer, post.a);
    if (to) scenes[to].render(renderer, post.b);
    let mode = to ? 1 : 0; if (V.d1 > 0 && S.open.index >= 0) { cubes.renderDark(renderer, post.d, S.open.index, V.z, pointer); mode = 2; }
    post.compose(renderer, mode, k, V.d1, t, .626, from === "portal" ? portal.smear : 0, V.d2);
    hud.update(T, t, dt, { hint: V.hint, open: S.open, sound: sound.on });
    renderer.setRenderTarget(post.comp); renderer.render(hud.layer.scene, hud.layer.camera);
    post.finish(renderer, t); sound.update(S.speed, S.zone === "pyramid");
    canvas.style.cursor = what() ? "pointer" : "default";
  };
  requestAnimationFrame(frame);
}

/** The canvas is invisible to screen readers and search engines, so the same content also exists as real HTML. */
function buildAccessible({ sound, openPage, closePage, goTo }) {
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }, main = document.querySelector("#content");
  main.append(el("h1", { textContent: content.name.join(" ") }), el("p", { textContent: content.intro.join(" ") }), el("h2", { textContent: "The three pyramids" }));
  const link = (l, name = l.label) => el("a", { textContent: name, href: l.url, target: "_blank", rel: "noopener" });
  content.pyramids.forEach((p, i) => main.append(el("h3", { textContent: p.title }), el("p", { textContent: `Built ${p.date.toLowerCase().replace("bc", "BC")}. Height today: ${p.height} metres.` }), ...p.body.map((b) => el("p", { textContent: b })), ...p.links.map((l) => link(l, `More about ${p.title}: ${l.label.slice(1, -1).toLowerCase()}`)), link(p.visit, `Visit ${p.title}`), el("button", { textContent: `Open ${p.title}`, onclick: () => { goTo(REST.blocks[i], 1.6); setTimeout(() => openPage(i), 1800); } })));
  main.append(el("button", { textContent: "Close page", onclick: closePage }), el("h2", { textContent: "Read more" }), ...content.links.map((l) => link(l)), el("button", { textContent: "Toggle sound", onclick: () => sound.toggle() }));
}

boot().catch((e) => { console.error(e); document.body.classList.add("plain"); });
