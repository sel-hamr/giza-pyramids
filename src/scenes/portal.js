import * as THREE from "three";
import { glyphs, noise, network, rock } from "../core/glsl.js";
import { Pass } from "../core/textures.js";
import { Layer, Line, Text } from "../core/text.js";
import { forge } from "../core/forge.js";
import { content } from "../content.js";
import { blurSprite } from "./cubes.js";
import { clamp01, fit, key, portalCam, portalSpin, portalYaw, smooth, ui, zoomFor } from "../core/motion.js";

let seed = 1234;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const COUNT = 60000, RING_Y = [-1.65, -4.15, -6.65], FIG_Y = -9.785, FLOOR_Y = -10.19;

/** Stone arc with a rounded profile, from angle a0 to a1. */
function arc(ri, ro, h, a0, a1, out) {
  const seg = [(a0 + a1) / 2, rnd(), rnd()];
  const prof = [], b = 0.022, w = ro - ri; // profile in (radius, height), counter-clockwise, with small chamfers and a step on the inner lip
  for (const [r, y] of [[ri, -h / 2 + b], [ri + b, -h / 2], [ro - b, -h / 2], [ro, -h / 2 + b], [ro, h / 2 - b - .008], [ro - b, h / 2 - .008], [ro - w * .2, h / 2 - .008], [ro - w * .23, h / 2], [ri + w * .2, h / 2], [ri + w * .17, h / 2 - .010], [ri + b, h / 2 - .010], [ri, h / 2 - .010 - b]]) prof.push([r, y]);
  const n = Math.max(4, Math.ceil((a1 - a0) / 0.045)), m = prof.length, base = out.pos.length / 3; let k = 0;
  const push = (r, y, a, nr, ny, na) => { const c = Math.cos(a), s = Math.sin(a); out.pos.push(r * c, y, r * s); out.nor.push(nr * c - na * s, ny, nr * s + na * c); out.uv.push((r - ri) / w, a); out.seg.push(...seg); k++; };
  for (let j = 0; j < m; j++) { const p = prof[j], q = prof[(j + 1) % m], nr = q[1] - p[1], ny = -(q[0] - p[0]), l = Math.hypot(nr, ny) || 1; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; push(p[0], p[1], a, nr / l, ny / l, 0); push(q[0], q[1], a, nr / l, ny / l, 0); if (i) { const z = base + k - 4; out.idx.push(z, z + 1, z + 2, z + 1, z + 3, z + 2); } } }
  for (const [a, s] of [[a0, -1], [a1, 1]]) { const c = base + k; push((ri + ro) / 2, 0, a, 0, 0, s); for (const p of prof) push(p[0], p[1], a, 0, 0, s); for (let j = 0; j < m; j++) out.idx.push(c, c + 1 + j, c + 1 + ((j + 1) % m)); }
}
function ringGeometry(kind) {
  const o = { pos: [], nor: [], uv: [], seg: [], idx: [] }, segs = kind === 1 ? [[0, 2.62], [2.632, 3.32], [3.332, 4.3], [4.312, 4.62], [4.632, 5.7], [5.712, 6.271]] : [[0, .82], [.832, 2.2], [2.212, 2.9], [2.912, 3.55], [3.562, 4.55], [4.562, 5.1], [5.112, 6.271]];
  for (const [a, b] of segs) arc(.335, .465, .085, a, b, o);
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute("position", new F(o.pos, 3)); g.setAttribute("normal", new F(o.nor, 3)); g.setAttribute("uv", new F(o.uv, 2)); g.setAttribute("aSeg", new F(o.seg, 3)); g.setIndex(o.idx); return g;
}

export class PortalScene {
  constructor(tRock, tGlyph) {
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(22, 1, 0.02, 120);
    const S = (this.shared = { uTime: { value: 0 }, uCamY: { value: 1.5 }, uFloor: { value: 0 }, uFigure: { value: 0 }, uGlow: { value: 1 }, uAlpha: { value: 0 }, uReveal: { value: 0 }, uCeil: { value: 0 }, tRock: { value: tRock }, tGlyph: { value: tGlyph }, uDpr: { value: 1 }, uAspect: { value: 1 } });
    const U = (x = {}) => ({ ...S, ...x }), V = `varying vec2 vUv; varying vec3 vP, vN, vL; void main(){ vUv = uv; vL = position; vN = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
    this.bg = new Pass(/* glsl */ `varying vec2 vUv; uniform float uTime, uCamY, uFloor, uAspect; ${noise}
      void main(){ vec2 p = vec2(vUv.x * uAspect, vUv.y); float n = fbm2(p * vec2(1.3, 2.6) + vec2(uTime * .03, uCamY * .1)), m = vnoise(vec3(p * .9 + 5., uTime * .05));
        vec3 a = mix(vec3(.704, .522, .350), vec3(.927, .764, .547), smoothstep(.25, 1.25, vUv.x * .75 + vUv.y * .5 + (m - .5) * .5)); a += (n - .48) * .10;
        vec3 b = mix(vec3(.734, .550, .369), vec3(.953, .802, .585), smoothstep(.3, 1.4, vUv.x * .62 + vUv.y * .66 + (m - .5) * .25)); b += (n - .48) * .05; b += .05 * smoothstep(.8, 1., vUv.y);
        gl_FragColor = vec4(mix(a, b, uFloor), 1.); }`, S);

    // ---------- rings ----------
    this.rings = RING_Y.map((y, i) => {
      const grp = new THREE.Group(); grp.position.y = y; grp.scale.set([.935, .935, .95][i], 1, [.935, .935, .95][i]);
      const mesh = new THREE.Mesh(ringGeometry(i), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U({ uLit: { value: 0 }, uFade: { value: 1 }, uOpen: { value: 0 } }), vertexShader: `attribute vec3 aSeg; uniform float uOpen; varying vec2 vUv; varying vec3 vP, vN, vL; void main(){ vUv = uv; vL = position; vN = normalize(mat3(modelMatrix) * normal); vec3 rad = vec3(cos(aSeg.x), 0., sin(aSeg.x)), tan3 = vec3(-rad.z, 0., rad.x), c0 = rad * .4, l = position - c0; float t1 = (aSeg.y - .5) * 2.1 * uOpen, t2 = (aSeg.z - .5) * 1.3 * uOpen; // drifting pieces tumble until the camera gets close
        mat3 R1 = mat3(1.); { float c = cos(t1), s = sin(t1); vec3 k = tan3; l = l * c + cross(k, l) * s + k * dot(k, l) * (1. - c); vec3 n0 = normal * c + cross(k, normal) * s + k * dot(k, normal) * (1. - c); float c2 = cos(t2), s2 = sin(t2); l = l * c2 + cross(rad, l) * s2 + rad * dot(rad, l) * (1. - c2); n0 = n0 * c2 + cross(rad, n0) * s2 + rad * dot(rad, n0) * (1. - c2); vN = normalize(mat3(modelMatrix) * n0); }
        vec3 q = c0 * (1. + uOpen * (.05 + .16 * aSeg.y)) + l + vec3(0., (aSeg.z - .4) * .34 * uOpen, 0.); vP = (modelMatrix * vec4(q, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, fragmentShader: /* glsl */ `${noise}${network}${rock}${glyphs} varying vec2 vUv; varying vec3 vP, vN, vL; uniform float uLit, uTime;
        void main(){ vec3 b, b2, n = normalize(vN); if (!gl_FrontFacing) n = -n; vec4 t = rockTri(vL, n, 1.7, b), f = rockTri(vL, n, 6., b2); n = normalize(n - b * .35 - b2 * .2);
          float l = clamp(dot(n, normalize(vec3(.35, .8, -.45))), 0., 1.), s = n.y * .5 + .5, r = length(vL.xz);
          float lip = max(smoothstep(.10, .0, vUv.x) , smoothstep(.93, 1., vUv.x)); vec3 c = mix(vec3(.357, .251, .172), vec3(.783, .599, .406), l * .62 + s * .14 + (t.r - .5) * .34 + (f.r - .5) * .2); c += vec3(.146, .097, .065) * lip * step(.2, vN.y);
          float ga = vUv.y * 5.41, gl = glyph(vec2(1. - fract(ga), (vUv.x - .17) / .64), floor(ga) * 7. + 3.) * step(.030, abs(vL.y)); c *= 1. - .40 * gl; c += vec3(.95, .60, .22) * gl * uLit * .35;
          float a = atan(vL.z, vL.x), ray = vnoise(vec3(cos(a) * 5., sin(a) * 5., uTime * .4)), g = smoothstep(mix(.40, .462, ray), .332, r); c += vec3(0.98, 0.664, 0.332) * uLit * (g * g * .60 + .015);
          gl_FragColor = vec4(c, 1.); }` }));
      const flat = (r, frag, dy) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U({ uLit: mesh.material.uniforms.uLit, uFade: mesh.material.uniforms.uFade }), vertexShader: V, fragmentShader: `${noise}${network} varying vec2 vUv; varying vec3 vL; uniform float uLit, uTime, uFade; ${frag}` })); m.position.y = dy; return m; };
      const glow = flat(.62, `void main(){ float r = length(vL.xz), a = atan(vL.z, vL.x); float ray = vnoise(vec3(cos(a) * 7., sin(a) * 7., uTime * .5)) * .65 + vnoise(vec3(cos(a) * 19., sin(a) * 19., uTime * .8)) * .35;
        float s = r - .335, k = exp(-abs(s) * (s > 0. ? mix(46., 15., ray * ray) : 30.)) * (.13 + ray * ray * .32) + exp(-pow((r - .334) / .010, 2.)) * .17; k *= smoothstep(.62, .42, r); gl_FragColor = vec4(vec3(1.08, 0.734, 0.367) * k * uLit, 1.); }`, .052);
      const field = flat(.335, `void main(){ float r = length(vL.xz); if (r > .335) discard; vec2 q = vL.xz * 38.; float e = triNet(q) * smoothstep(.36, .66, vnoise2(q * .22 + uTime * .2)); gl_FragColor = vec4(vec3(1.08, 0.734, 0.367) * (e * .13 * smoothstep(.15, .31, r) + .05 * smoothstep(.2, .335, r)) * smoothstep(.55, 1., uLit) * uFade, 1.); }`, 0);
      grp.add(mesh, glow, field); this.scene.add(grp); return { grp, lit: mesh.material.uniforms.uLit, fade: mesh.material.uniforms.uFade, open: mesh.material.uniforms.uOpen, y };
    });

    // ---------- swirling mist in the shaft ----------
    this.tunnel = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 9, 64, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: U(), vertexShader: V, fragmentShader: `${noise}${network} varying vec2 vUv; uniform float uTime; void main(){ float a = vUv.x * 6.2832; vec2 c = vec2(cos(a), sin(a)); float s = vnoise(vec3(c * 3.2 + vUv.y * 2.5, vUv.y * 13. - uTime * .22)) * vnoise(vec3(c * 1.4 - vUv.y * 2., vUv.y * 5.)); float e = smoothstep(0., .2, vUv.y) * smoothstep(1., .8, vUv.y); gl_FragColor = vec4(vec3(1.08, 0.734, 0.367) * smoothstep(.34, .78, s * 1.35) * .06 * e, 1.); }` }));
    this.tunnel.position.y = -3.4; this.scene.add(this.tunnel);

    // ---------- floor ----------
    const prof = [[0, .06], [.153, .06], [.155, .057], [.158, .057], [.160, .06], [.277, .06], [.2815, .056], [.282, .054], [.2835, -.005], [.284, -.006], [.418, -.006], [.420, -.010], [.424, -.010], [.426, -.006], [.560, -.005], [.562, -.009], [.566, -.009], [.568, -.005], [.6845, -.004], [.685, -.003], [.688, .011], [.6885, .012], [.8195, .010], [.820, .011], [.8235, .050], [.824, .051], [.830, .055], [1.05, .056], [1.38, .05], [1.46, .02], [1.6, -.12]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
    this.floor = new THREE.Mesh(new THREE.LatheGeometry(prof, 160), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: U(), vertexShader: V, fragmentShader: /* glsl */ `${noise}${network}${rock}${glyphs} varying vec3 vP, vN, vL; uniform float uReveal, uAlpha, uTime, uFloor, uCeil;
      void main(){ float r = length(vL.xz); vec3 b, b2, n = normalize(vN); if (n.y < 0.) n = -n; vec4 t = rockTri(vL, n, .62, b), f = rockTri(vL, n, 2.4, b2); n = normalize(n - b * .45 - b2 * .25);
        float l = clamp(dot(n, normalize(vec3(-.5, .75, .4))), 0., 1.), D = distance(cameraPosition, vP);
        vec3 c = mix(vec3(.433, .305, .208), vec3(.769, .583, .392), l * .5 + (t.r - .5) * .38 + (f.r - .5) * .2 + .14); c *= mix(.86, 1., smoothstep(.2, .7, r)); c *= 1. - .35 * smoothstep(.035, 0., r - .283) * step(.283, r);
        float ga = atan(vL.z, vL.x) / 6.28318 * 30., gl = glyph(vec2(fract(ga), (r - .447) / .092), floor(ga) * 5. + 2.); c *= 1. - .34 * gl; c += vec3(.95, .60, .22) * gl * uCeil * .16;
        // light channels
        float side = 1. - smoothstep(.25, .75, abs(normalize(vN).y)), va = .75 + .25 * vnoise(vec3(vL.xz * 3., uTime * .4)), lo = smoothstep(.06, -.004, vL.y);
        float ch = smoothstep(.8196, .8202, r) * smoothstep(.8242, .8234, r) + smoothstep(.6844, .685, r) * smoothstep(.6888, .6880, r) * mix(.38, .80, uCeil) + smoothstep(.2818, .2822, r) * smoothstep(.2842, .2836, r) * lo + (smoothstep(.028, 0., r - .824) * step(.824, r) + smoothstep(.02, 0., .824 - r) * step(r, .824) + smoothstep(.016, 0., abs(r - .688)) * .6) * .16 + smoothstep(.012, 0., abs(r - .288)) * .08;
        c = mix(c, vec3(1.08, 0.734, 0.367), clamp(ch * va * (.66 + .34 * uCeil), 0., 1.)); c += vec3(.115, .076, .050) * (smoothstep(.004, 0., abs(r - .160)) + smoothstep(.004, 0., abs(r - .426)) + smoothstep(.004, 0., abs(r - .568)));
        c = mix(c, vec3(.869, .697, .490), smoothstep(2.0, 6., D) * .9 + smoothstep(.95, 1.4, r) * .55);
        gl_FragColor = vec4(c, mix(uReveal, uAlpha, smoothstep(.826, .84, r)) * smoothstep(1.55, 1.15, r)); }` }));
    this.floor.position.y = FLOOR_Y; this.scene.add(this.floor);

    const add = (geo, frag, y, extra) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U(extra), vertexShader: V, fragmentShader: `${noise}${network} varying vec2 vUv; varying vec3 vL, vP; uniform float uTime, uFigure, uFloor, uAlpha, uFade, uCeil; ${frag}` })); m.position.y = y; this.scene.add(m); return m; };
    this.beam = add(new THREE.CylinderGeometry(.281, .281, 1.1, 96, 1, true), `void main(){ vec2 q = vec2(vUv.x * 84., vUv.y * 52.); float e = triNet(q), k = smoothstep(1., .3, vUv.y), a = smoothstep(.42, .72, vnoise(vec3(q * .13, uTime * .12))); gl_FragColor = vec4(vec3(1.08, 0.734, 0.367) * (e * (.003 + .034 * a) + .0015 + .005 * a) * k * uFigure, 1.); }`, -9.58);
    this.ceiling = add(new THREE.RingGeometry(.22, .34, 96, 1).rotateX(-Math.PI / 2), `void main(){ float r = length(vL.xz), a = atan(vL.z, vL.x); float k = smoothstep(.247, .253, r) * smoothstep(.305, .298, r) * 1.1 + exp(-abs(r - .276) * 60.) * .12; gl_FragColor = vec4(vec3(1.047, .954, .751) * k * uCeil * smoothstep(.0, .02, abs(fract(a * .1592 + .31) - .5) - .012), 1.); }`, -9.396);
    this.ceilingMist = add(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), `void main(){ float r = length(vL.xz), a = atan(vL.z, vL.x); float n = vnoise(vec3(cos(a) * 3. + r * 2., sin(a) * 3. + r * 2., r * 7. - uTime * .3)); gl_FragColor = vec4(vec3(1.08, 0.734, 0.367) * exp(-abs(r - .3) * 2.2) * n * .22 * uCeil, 1.); }`, -9.38);

    // ---------- particles ----------
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute, r4 = new Float32Array(COUNT * 4); for (let i = 0; i < r4.length; i++) r4[i] = rnd();
    this.data = []; this.formed = 0;
    g.setAttribute("position", new F(new Float32Array(COUNT * 3), 3)); g.setAttribute("aRand", new F(r4, 4));
    for (const n of ["A", "B"]) { g.setAttribute(`aPos${n}`, new F(new Float32Array(COUNT * 3), 3)); g.setAttribute(`aNor${n}`, new F(new Float32Array(COUNT * 3), 3)); g.setAttribute(`aTint${n}`, new F(new Float32Array(COUNT), 1)); }
    for (let k = 0; k < 3; k++) forge("dots", k, COUNT).then((d) => { this.data[k] = d; if (k === 0) for (const [n, v] of [["aPosA", d.pos], ["aNorA", d.nor], ["aTintA", d.tint]]) { g.attributes[n].array.set(v); g.attributes[n].needsUpdate = true; } if (this.pending) { const dir = this.pending; this.pending = 0; this.go(dir); } });
    this.figure = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U({ uMorph: { value: 0 }, uSpin: { value: 0 }, uPush: { value: new THREE.Vector3(9, 9, 9) }, uH: { value: 800 }, uDust: { value: 0 } }), vertexShader: /* glsl */ `${noise}
        attribute vec3 aPosA, aPosB, aNorA, aNorB; attribute float aTintA, aTintB; attribute vec4 aRand; uniform float uTime, uFigure, uGlow, uMorph, uSpin, uH, uDpr, uDust; uniform vec3 uPush; varying vec3 vC; varying float vG;
        vec3 flow(vec3 p){ return vec3(vnoise(p + 3.), vnoise(p.yzx + 17.), vnoise(p.zxy + 41.)) - .5; }
        void main(){
          float m = smoothstep(0., 1., clamp(uMorph * 1.6 - aRand.x * .6, 0., 1.)), busy = m * (1. - m) * 4.;
          vec3 p = mix(aPosA, aPosB, m) * .52, n = normalize(mix(aNorA, aNorB, m) + 1e-4);
          p += flow(p * 9. + uTime * .5) * .11 * busy + normalize(p + 1e-4) * busy * .05 * aRand.y;
          // before it takes shape the figure is a restless ball of light
          float k = smoothstep(0., 1., clamp(uFigure * 1.5 - aRand.z * .5, 0., 1.)); vec3 d = normalize(aRand.xyz - .5 + 1e-4); float rr = pow(aRand.w, .55) * .20 * (.5 + 1.1 * vnoise(d * 1.7 + uTime * .35)); vec3 ball = d * rr + flow(d * 3. + uTime * .6) * .09 + flow(d * 9. + rr * 30.) * .05;
          p = mix(ball, p, k); p += n * .004 * sin(uTime * 1.3 + aRand.x * 40.) + flow(p * 30. + uTime * .4) * .006;
          float loose = step(.9985, aRand.y) * k; p += loose * (flow(p * 5. + uTime * .3) * .12 + n * .02 * aRand.z);
          float a = uSpin, c = cos(a), s = sin(a); mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c); p = R * p; n = R * n;
          vec4 w = modelMatrix * vec4(p, 1.); vec3 away = w.xyz - uPush; float q = length(away); w.xyz += normalize(away + 1e-4) * .012 * smoothstep(.10, 0., q);
          vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, uH * .0096 / -mv.z * (.8 + .4 * aRand.w)) * step(aRand.x, uDust);
          vec3 L = normalize(vec3(-.62, .52, -.62)); float l = clamp(dot(n, L), 0., 1.), sky = n.y * .5 + .5, rim = pow(1. - abs(dot(n, normalize(cameraPosition - w.xyz))), 2.);
          float tint = mix(aTintA, aTintB, m), lum = clamp(l * .86 + sky * .20 + rim * .16, 0., 1.); vec3 lit = mix(mix(vec3(.33, .185, .085), vec3(1.05, .80, .43), lum), mix(vec3(.055, .085, .19), vec3(.30, .43, .68), lum), tint) * (.94 + .12 * aRand.x);
          vC = mix(lit, mix(vec3(.684, .503, .338), vec3(1.08, 0.734, 0.367), aRand.y), clamp(uGlow * (1. - k * .75) + busy * .3 * aRand.z, 0., 1.)); vC = mix(vC, vC * .72 + vec3(.0, .02, .05), k * (1. - k) * 3.2); vG = uGlow * (1. - k);
        }`,
      fragmentShader: `varying vec3 vC; varying float vG; void main(){ vec2 q = gl_PointCoord - .5; float r = dot(q, q) * 4.; if (r > 1.) discard; float sh = sqrt(1. - r); gl_FragColor = vec4(vC * mix(.66 + .4 * sh + .18 * (-q.y - q.x), 1.1, vG), 1.); }` }));
    this.figure.position.y = FIG_Y; this.figure.frustumCulled = false; this.scene.add(this.figure);
    this.halo = add(new THREE.PlaneGeometry(1.1, 1.1), `void main(){ float r = length(vUv - .5) * 2.; gl_FragColor = vec4(vec3(1.04, 0.705, 0.353) * exp(-r * r * 11.) * .10 * uFade * (1. - uFigure), 1.); }`, FIG_Y, { uFade: { value: 0 } });

    this.words = [["29.9792 N", 1.05, -9.70, 1.5, .11], ["31.1342 E", .98, -9.81, 1.6, .10], ["4TH DYNASTY", -.75, -9.70, 1.7, .11], ["2600 BC", -.95, -9.46, 1.4, .10], ["KHUFU", -1.5, -9.99, 1.2, .09]].map(([w, x, y, z, h], i) => {
      const { t, a } = blurSprite(w, 64, 11), m = new THREE.Mesh(new THREE.PlaneGeometry(h * 1.9 * a, h * 1.9), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, y, z); m.rotation.y = Math.PI; m.userData.o = .12 + (i % 2) * .03; this.scene.add(m); return m;
    });

    // ---------- link picker ----------
    this.layer = new Layer(); this.index = 0; this.slide = 0; this.from = 0; this.to = 0; this.morph = 1;
    this.links = content.links.map((l) => this.layer.add(new Text({ lines: l.label, size: 13.75, weight: 600, align: "center" })));
    this.box = [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]].map((c) => ({ c, line: new Line([[0, 0], [1, 0]], { width: 2 }) })); this.arrows = [-1, 1].map((d) => ({ d, line: new Line([[0, 0], [1, 0]], { width: 1.1 }) }));
    for (const b of [...this.box, ...this.arrows]) this.layer.add(b.line.mesh);
  }

  resize(w, h, dpr) { this.w = w; this.h = h; this.camera.aspect = w / h; this.layer.resize(w, h); this.shared.uDpr.value = dpr; this.shared.uAspect.value = w / h; this.camera.zoom = zoomFor(w, h, 1.5); this.figure.material.uniforms.uH.value = h * dpr * this.camera.zoom; this.ui = ui(w, h); for (const l of this.links) l.scale(this.ui.link); }

  go(dir) { // next / previous link: the particles reassemble into the next figure
    const n = this.links.length, to = (this.index + dir + n) % n; if (!this.data[to] || !this.data[this.index]) { this.pending = dir; return; } // still being worked out: turn as soon as it is ready
    this.index = to; this.slide = dir;
    const a = this.figure.geometry.attributes, u = this.figure.material.uniforms.uMorph, cur = u.value > 0.5 ? this.to : this.from;
    a.aPosA.array.set(this.data[cur].pos); a.aNorA.array.set(this.data[cur].nor); a.aTintA.array.set(this.data[cur].tint); a.aTintB.array.set(this.data[this.index].tint); this.from = cur; this.to = this.index; a.aPosB.array.set(this.data[this.to].pos); a.aNorB.array.set(this.data[this.to].nor);
    for (const k of ["aPosA", "aNorA", "aTintA", "aPosB", "aNorB", "aTintB"]) a[k].needsUpdate = true; u.value = 0;
  }

  update(p, t, dt, pointer) {
    const [y, z, rx, rz, fov] = key(portalCam, p), cam = this.camera, S = this.shared, u = this.figure.material.uniforms;
    cam.position.set(0, y, z); cam.rotation.set(rx + pointer.y * .006 + Math.sin(t * .7) * .002, key(portalYaw, p) + pointer.x * .006, rz); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    S.uTime.value = t; S.uCamY.value = y; const spin = key(portalSpin, p);
    S.uFloor.value = smooth(p, 7758, 9058); S.uAlpha.value = smooth(p, 7958, 8858); S.uReveal.value = smooth(p, 7008, 8058); S.uCeil.value = smooth(p, 9208, 9708); if (this.data[0]) this.formed = Math.min(1, this.formed + dt / 1.4); // the ball of light waits until the figure is worked out
    S.uFigure.value = smooth(p, 7700, 8960) * this.formed; S.uGlow.value = 1 - smooth(p, 7658, 8158) * this.formed;
    this.rings.forEach((r, i) => { r.grp.rotation.y = -spin * .616 + i * 1.9; const d = y - r.y; r.lit.value = (i ? smooth(d, 4.2, 2.3) : smooth(d, 3.2, 1.6)) * (i === 2 ? .5 + .5 * smooth(d, 1, 2.4) : 1); r.fade.value = smooth(d, .1, .9); r.open.value = i ? smooth(d, 3.1, 4.6) : smooth(d, 2.35, 3.5); r.grp.visible = d > -.1; });
    this.smear = this.rings.reduce((m, r) => { const d = y - r.y; return Math.max(m, smooth(d, 1.5, .8) * smooth(d, -.6, .1)); }, 0) * smooth(p, 5358, 5858) * (1 - .55 * smooth(p, 7158, 7658));
    for (const w of this.words) { w.material.opacity = w.userData.o * smooth(p, 9258, 9758); w.visible = p > 9258; }
    this.tunnel.rotation.y = spin; this.tunnel.visible = p < 8258;
    this.floor.visible = this.beam.visible = p > 6958; this.ceiling.visible = this.ceilingMist.visible = p > 8358;
    const fa = fit(p, 5208, 6558); this.figure.visible = this.halo.visible = fa > 0; u.uDust.value = fa ** 3 * 1.001; u.uSpin.value = Math.PI + Math.sin(t * .32) * .5 + (p - 9858) * .00045; this.halo.quaternion.copy(cam.quaternion); this.halo.material.uniforms.uFade.value = fa; 
    if (u.uMorph.value < 1 && this.from !== this.to) u.uMorph.value = Math.min(1, u.uMorph.value + dt / 1.5);
    const ray = new THREE.Vector3(pointer.x, pointer.y, .5).unproject(cam).sub(cam.position).normalize(); if (p > 9058) u.uPush.value.copy(cam.position).addScaledVector(ray, Math.max(.2, Math.hypot(z, .01) - .12)); else u.uPush.value.set(9, 9, 9);

    // picker
    const on = smooth(p, 9138, 9558) * (1 - smooth(p, 11108, 11408)), k = this.h / 800, cx = this.w / 2; this.pickerOn = on > .5; this.slide += -this.slide * (1 - Math.exp(-6 * dt)); if (Math.abs(this.slide) < .001) this.slide = 0;
    const U = this.ui, by = this.h - U.by, n = this.links.length, gap = 164 * U.gap, bw = 164 * U.box, bh = 44 * U.box;
    this.links.forEach((l, i) => { let o = i - this.index; if (o > n / 2) o -= n; if (o < -n / 2) o += n; const x = cx + (o + this.slide) * gap; l.at(x, by - 9 * U.link).show = on; l.alpha = 1; l.u.uFadeX.value.set(cx, 205 * U.fade); });
    for (const { c, line } of this.box) { const x = cx - bw / 2 + c[0] * bw, yy = by - bh / 2 + c[1] * bh; line.set([[x, yy + 9 * c[3]], [x, yy], [x + 9 * c[2], yy]]); line.show = on; }
    for (const { d, line } of this.arrows) { const H = Math.min(378 * k, cx - 29), len = Math.max(37, (68 * H) / 378), x1 = cx - 10 + d * H, x0 = x1 - d * len, yy = this.h * .4575 + (d < 0 ? 0 : 4); line.set([[x0, yy], [x1, yy], [x1 - d * 13, yy - 13]]); line.show = on; line.alpha = .9; }
    this.layer.tick(t); const H = Math.min(378 * k, cx - 29), wide = Math.max(60, H * .27), ay = this.h * .4575 - 34; this.hit = { box: [cx - bw / 2, by - bh / 2, bw, bh], left: [cx - 22 - H, ay, wide, 68], right: [cx + 2 + H - wide, ay, wide, 68] };
  }

  render(renderer, target) { this.bg.render(renderer, target); renderer.clearDepth(); renderer.render(this.scene, this.camera); renderer.render(this.layer.scene, this.layer.camera); }
}
