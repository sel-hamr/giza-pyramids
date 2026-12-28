import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { noise, rock } from "../core/glsl.js";
import { Pass } from "../core/textures.js";
import { Layer, Line, Text } from "../core/text.js";
import { content } from "../content.js";
import { forge } from "../core/forge.js";
import { EASE, clamp01, cubesY, zoomFor, fit, key, smooth } from "../core/motion.js";

let seed = 91;
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const CAM_Z = 5.5, STEP = 5.75;

/** Glass block: a sphere pushed onto a set of random cutting planes, with chipped patches. */
function crystal(size, planes, rough, reach = 1.25, soft = 0, yaw = 0) {
  let g = new THREE.IcosahedronGeometry(1, 62); g.deleteAttribute("uv"); g.deleteAttribute("normal"); g = mergeVertices(g, 1e-5);
  const p = g.attributes.position, v = new THREE.Vector3(), chip = new Float32Array(p.count), normal = new Float32Array(p.count * 3);
  const sn = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j), c = f(z - k), m = (q, w, e) => q + (w - q) * e; return m(m(m(sn(i, j, k), sn(i + 1, j, k), a), m(sn(i, j + 1, k), sn(i + 1, j + 1, k), a), b), m(m(sn(i, j, k + 1), sn(i + 1, j, k + 1), a), m(sn(i, j + 1, k + 1), sn(i + 1, j + 1, k + 1), a), b), c); };
  const at = (x, y, z, out) => { // point of the surface in direction (x, y, z)
    const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; let d = reach;
    for (const [nx, ny, nz, h] of planes) { const k = nx * x + ny * y + nz * z; if (k > 1e-3) { const q = h / k, m = soft ? Math.max(soft - Math.abs(d - q), 0) / soft : 0; d = Math.min(d, q) - m * m * soft * 0.25; } }
    const patch = clamp01((vn(x * 2.1 + rough * 9, y * 2.1, z * 2.1) - 0.56) * 5.5) * (1 - smooth(z * Math.cos(yaw) - x * Math.sin(yaw), 0.30, 0.62)), a = vn(x * 7.5, y * 7.5, z * 7.5), b = vn(x * 15 + 4, y * 15, z * 15);
    d -= (Math.abs(a - 0.5) * 1.3 + b * 0.35) * 0.15 * patch * rough; out[0] = x * d * size[0]; out[1] = y * d * size[1]; out[2] = z * d * size[2]; return patch;
  };
  const o = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], e = 0.011;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const { x, y, z } = v; chip[i] = at(x, y, z, o); p.setXYZ(i, ...o);
    let tx = -z, ty = 0, tz = x, l = Math.hypot(tx, tz); if (l < 1e-3) { tx = 1; tz = 0; l = 1; } tx /= l; tz /= l; const bx = y * tz - z * ty, by = z * tx - x * tz, bz = x * ty - y * tx;
    at(x + tx * e, y + ty * e, z + tz * e, a); at(x + bx * e, y + by * e, z + bz * e, b);
    const ux = a[0] - o[0], uy = a[1] - o[1], uz = a[2] - o[2], wx = b[0] - o[0], wy = b[1] - o[1], wz = b[2] - o[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const m = Math.hypot(nx, ny, nz) || 1, sg = nx * x + ny * y + nz * z < 0 ? -1 : 1; normal.set([(nx / m) * sg, (ny / m) * sg, (nz / m) * sg], i * 3);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3)); g.setAttribute("aChip", new THREE.BufferAttribute(chip, 1));
  return g;
}
// four sides leaning in and a flat base, turned by `turn`
const pyramidPlanes = (turn) => { const o = [[0, -1, 0, .74]]; for (let i = 0; i < 4; i++) { const a = turn + (i * Math.PI) / 2; o.push([.872 * Math.cos(a), .49, .872 * Math.sin(a), .505 + rnd() * .02]); } return o; };
/** The piece inside the glass: Khufu's ship, the Sphinx, the king. */
const relic = async (i, k, y) => { const { pos, nor, index } = await forge("solid", i), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g.scale(k, k, k).translate(0, y, 0); };

export const blurSprite = (text, size, blur) => {
  const c = document.createElement("canvas"), g = c.getContext("2d"); g.font = `600 ${size}px "IBM Plex Mono"`; g.letterSpacing = "6px";
  c.width = Math.ceil(g.measureText(text).width + blur * 8); c.height = Math.ceil(size * 1.4 + blur * 8);
  g.font = `600 ${size}px "IBM Plex Mono"`; g.letterSpacing = "6px"; g.fillStyle = "#fff"; g.textBaseline = "middle"; g.filter = `blur(${blur}px)`; g.fillText(text, blur * 4, c.height / 2);
  const t = new THREE.CanvasTexture(c); return { t, a: c.width / c.height };
};

export class CubesScene {
  constructor(tRock) {
    this.camera = new THREE.PerspectiveCamera(41.3, 1, 0.1, 60); this.back = new THREE.Scene(); this.glass = new THREE.Scene();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.shared = { uTime: { value: 0 }, uCamY: { value: 0 }, uAspect: { value: 1 }, uDark: { value: 0 }, tRock: { value: tRock }, tBack: { value: this.rt.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 } };
    this.bg = new Pass(/* glsl */ `varying vec2 vUv; uniform float uTime, uCamY, uAspect, uDark, uDpr; uniform vec2 uRes; ${noise}
      void main(){
        vec2 p = vec2(vUv.x * uAspect, vUv.y) ; vec2 q = p + vec2(0., uCamY * .16);
        float a = vnoise(vec3(q * vec2(1.5, .55) + 3., uTime * .05)), b = vnoise(vec3(q * vec2(1.0, .5) + 11., uTime * .035 + 4.));
        vec3 c = mix(vec3(.52, .375, .26), vec3(.775, .595, .405), smoothstep(.08, .62, a * .6 + b * .4 + (vUv.y - .5) * .12));
        c += (fbm2(q * vec2(1.4, 5.) + uTime * .02) - .48) * .03 + .05 * smoothstep(-8.5, -11., uCamY) * smoothstep(1., .1, vUv.x);
        // dot grid, 59 px apart, drifting with the camera
        vec2 px = vec2(vUv.x, 1. - vUv.y) * uRes / uDpr - vec2(2.5, 49. + uCamY * 100.), g = abs(fract(px / 59.2 + .5) - .5) * 59.2; c += .13 * smoothstep(1.15, .35, length(g));
        float hz = vnoise(vec3(p * vec2(.8, .9) + 21., uTime * .06)), beam = smoothstep(1.15, .0, length((vUv - vec2(.98, 1.02)) * vec2(1., 1.15))), mid = smoothstep(.62, .0, length((vUv - vec2(.52, .5)) * vec2(.8, 1.)));
        vec3 d = vec3(.040, .062, .118) + vec3(.40, .28, .125) * beam * beam * (.7 + .6 * hz) + vec3(.15, .115, .085) * mid * smoothstep(.25, .8, hz + vUv.y * .25); d *= .82 + .36 * hz;
        gl_FragColor = vec4(mix(c, d, uDark), 1.);
      }`, this.shared);
    this.copy = new Pass(`varying vec2 vUv; uniform sampler2D tBack; void main(){ gl_FragColor = texture2D(tBack, vUv); }`, this.shared);

    // blurred words floating behind the glass
    const words = ["2600 BC", "KHUFU", "GIZA", "29.9792 N", "KHAFRE", "31.1342 E", "MENKAURE", "51.8°"]; this.sprites = [];
    for (let i = 0; i < 28; i++) {
      const { t, a } = blurSprite(words[i % words.length], 64, 9 + (i % 3) * 3), h = 0.5 + rnd() * 0.5;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(h * a, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.07 + rnd() * 0.09, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      const z = -1.5 - rnd() * 3; m.position.set((rnd() - 0.5) * 9.5, 1.5 - (i / 28) * 26.7, z); this.back.add(m); this.sprites.push(m);
    }

    const inner = (piece) => { const g = new THREE.Group(), mat = new THREE.ShaderMaterial({ transparent: true, uniforms: this.shared,
      vertexShader: `varying vec3 vN, vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `varying vec3 vN, vP; uniform float uDark; ${rock} void main(){ vec3 b, n = normalize(vN); vec4 t = rockTri(vP, n, .5, b); n = normalize(n - b * .25); float l = clamp(dot(n, normalize(vec3(.4, .75, .5))), 0., 1.), r = pow(1. - abs(dot(n, normalize(cameraPosition - vP))), 2.5); vec3 c = mix(vec3(.27, .125, .045), vec3(.93, .64, .235), l * .85 + r * .35) * (.99 + .29 * t.r) + vec3(.95, .80, .5) * pow(clamp(dot(reflect(-normalize(vec3(.4, .75, .5)), n), normalize(cameraPosition - vP)), 0., 1.), 18.) * .5; float edge = pow(1. - abs(dot(n, normalize(cameraPosition - vP))), 3.) * smoothstep(-.1, .8, dot(n, normalize(vec3(.8, .5, -.1)))); gl_FragColor = vec4(mix(c, vec3(.075, .072, .105) + c * .10 + vec3(.62, .42, .17) * edge, uDark), mix(1., .42 + .5 * edge, uDark)); }` });
      piece.then((x) => g.add(new THREE.Mesh(x, mat))); return g; };

    this.items = [
      { geo: crystal([1.14, 1.40, 1.14], pyramidPlanes(.42), .55, 1.85, .08, .24), inner: inner(relic(0, 1.34, -.40)), yaw: .24, roll: -.04, dark: .35, streak: 1, mark: [0, 0] },
      { geo: crystal([1.12, 1.38, 1.12], pyramidPlanes(1.04), .95, 1.85, .07, -.34), inner: inner(relic(1, 1.36, -.32)), yaw: -.34, roll: -.07, dark: -.4, streak: .8, mark: [1, 0] }, // casing left at the top
      { geo: crystal([1.04, 1.28, 1.04], pyramidPlanes(.40), .75, 1.85, .08, .2), inner: inner(relic(2, 1.36, -.26)), yaw: .2, roll: .05, dark: -.35, streak: 1, mark: [0, 1] }, // red granite below
    ].map((d, i) => {
      const y = -STEP * (i + 1), uniforms = { ...this.shared, uHover: { value: 0 }, uHit: { value: new THREE.Vector3(9, 9, 9) }, uStreak: { value: d.streak }, uMark: { value: new THREE.Vector2(...d.mark) } };
      const mesh = new THREE.Mesh(d.geo, new THREE.ShaderMaterial({ uniforms,
        vertexShader: `attribute float aChip; varying vec3 vN, vP, vL, vLN; varying float vC; void main(){ vC = aChip; vL = position; vLN = normal; vN = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
        fragmentShader: /* glsl */ `${noise}${rock} varying vec3 vN, vP, vL, vLN; varying float vC; uniform sampler2D tBack; uniform vec2 uRes; uniform float uTime, uHover, uStreak; uniform vec3 uHit; uniform vec2 uMark;
          float soft(vec3 r, vec3 d, float w){ return smoothstep(1. - w, 1., dot(r, normalize(d))); }
          vec3 env(vec3 r){ return mix(vec3(.302, .213, .146), vec3(.790, .607, .413), smoothstep(-.7, .8, r.y)) + vec3(1.037, .943, .740) * (soft(r, vec3(-.6, .9, .45), .16) * .34 + soft(r, vec3(.95, .25, .5), .1) * .45 + soft(r, vec3(-0.220, -0.156, -0.109), .06) * .14); }
          void main(){
            vec3 b1, b2, ln = normalize(vLN); vec3 sp = mix(vec3(1.), vec3(2.6, .34, 2.6), uStreak);
            vec4 t = rockTri(vL * sp, ln, .55, b1), s = rockTri(vL * sp + 2., ln, 1.9, b2);
            float dusty = clamp(smoothstep(.35, .95, vC) * .55 + smoothstep(.55, .78, t.r) * .14 + uHover * smoothstep(.75, .1, distance(vP, uHit) + (t.r - .5) * .5), 0., 1.);
            vec3 rp = vL * mix(vec3(9., 34., 9.), vec3(46., 3.5, 46.), uStreak); vec3 ripple = vec3(vnoise(rp), vnoise(rp + 31.), vnoise(rp + 67.)) - .5;
            vec3 n = normalize(vN - b1 * (.14 + .34 * dusty) - b2 * (.12 + .36 * dusty) + ripple * .055), v = normalize(cameraPosition - vP);
            float nv = clamp(dot(n, v), 0., 1.), fr = .04 + .96 * pow(1. - nv, 4.);
            vec2 uv = gl_FragCoord.xy / uRes; vec3 vn = (viewMatrix * vec4(n, 0.)).xyz; vec2 off = -vn.xy * vec2(uRes.y / uRes.x, 1.) * (.060 + .05 * (1. - nv));
            // six wavelength samples: red bends least, blue most
            vec3 c = vec3(0.), ws = vec3(0.); float j = hash12(gl_FragCoord.xy + floor(uTime * 20.)) * .9;
            for (int i = 0; i < 6; i++){ float k = (float(i) + j) / 6.; vec3 w = clamp(vec3(1.6 - abs(k - .08) * 3.4, 1.5 - abs(k - .5) * 3.4, 1.6 - abs(k - .92) * 3.4), 0., 1.); c += textureLod(tBack, uv + off * mix(.91, 1.10, k) + b2.xy * .012 * dusty, 0.).rgb * w; ws += w; }
            c /= ws;
            c = mix(c, c * c * 1.12, .62);                                                       // thicker glass reads darker
            c *= mix(vec3(.98, .80, .52), vec3(1.0, .885, .66), nv);
            c = mix(c, env(reflect(-v, n)), clamp(fr * .8 + .10, 0., 1.));
            c = mix(c, c * vec3(1.04, .70, .60) * (.86 + .3 * s.r), uMark.y * smoothstep(-.44, -.50, vL.y + (s.r - .5) * .26 + (t.r - .5) * .14) * .72);
            c = mix(c, mix(vec3(.60, .50, .40), vec3(1.02, .95, .82), .25 + .75 * clamp(dot(n, normalize(vec3(-.45, .55, .7))), 0., 1.)) * (.86 + .28 * t.r), uMark.x * smoothstep(.46, .52, vL.y + (s.r - .5) * .22 + (t.r - .5) * .18) * .54);
            float rim = pow(1. - nv, 2.); c = mix(c, vec3(.579, .410, .275), rim * .35);
            c = mix(c, mix(vec3(.632, .454, .305), vec3(.965, .826, .613), s.r * .6 + t.a * .4) * (.72 + .5 * clamp(dot(n, normalize(vec3(-.3, .8, .5))), 0., 1.)), dusty * .42);
            c += vec3(1.08, 0.734, 0.367) * pow(max(0., dot(reflect(-normalize(vec3(-.5, .9, .7)), n), v)), 60.) * .22;
            gl_FragColor = vec4(c, 1.);
          }` }));
      mesh.position.y = y; mesh.frustumCulled = false; d.inner.position.y = y; this.glass.add(mesh); this.back.add(d.inner);
      return { mesh, inner: d.inner, y, uniforms, hover: 0, yaw: d.yaw, roll: d.roll, dark: d.dark };
    });

    // thin wireframe shards orbiting each block
    this.shards = this.items.map((it) => {
      const P = Array.from({ length: 15 }, (_, i) => { const a = i * 2.4, y = 1 - (2 * (i + .5)) / 15, r = Math.sqrt(1 - y * y); return [r * Math.cos(a) * 1.35, y * 1.5, r * Math.sin(a) * 1.35]; }), pos = [], pp = [];
      P.forEach((a, i) => { pp.push(...a); for (let j = i + 1; j < P.length; j++) if (Math.hypot(a[0] - P[j][0], a[1] - P[j][1], a[2] - P[j][2]) < 1.35 && rnd() < .3) pos.push(...a, ...P[j]); });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); const h = new THREE.BufferGeometry(); h.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3));
      const grp = new THREE.Group(); grp.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .2, depthWrite: false })), new THREE.Points(h, new THREE.PointsMaterial({ color: 0xffffff, size: .022, transparent: true, opacity: .75, depthWrite: false })));
      grp.position.y = it.y; this.glass.add(grp); return grp;
    });

    // the open page looks at the piece from close by, with a little dust in the air
    this.darkCam = new THREE.PerspectiveCamera(48, 1, 0.1, 60); const dust = new Float32Array(90 * 3); for (let i = 0; i < 90; i++) dust.set([(rnd() - .5) * 5, (rnd() - .5) * 3, rnd() * 2.6 - 1.2], i * 3);
    this.dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dust, 3)), new THREE.ShaderMaterial({ uniforms: this.shared, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime; uniform vec2 uRes; varying float vA; void main(){ vec3 p = position; p += .12 * sin(uTime * vec3(.211, .146, .099) + position.yzx * 9.); vec4 v = viewMatrix * modelMatrix * vec4(p, 1.); vA = .10 + .28 * fract(position.x * 7.3); gl_PointSize = uRes.y * .0055 / -v.z * (.7 + fract(position.y * 5.1) * 2.); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(.758, .572, .384), vA * smoothstep(.5, .1, length(gl_PointCoord - .5))); }` })); this.dust.frustumCulled = false; this.dust.visible = false; this.back.add(this.dust);

    this.layer = new Layer();
    this.labels = content.pyramids.map((p) => ({
      title: this.layer.add(new Text({ lines: [p.code, p.name], size: 17.5, weight: 700, lineHeight: 18 / 17.5 })),
      tl: new Line([[0, 0], [1, 0]]), temp: this.layer.add(new Text({ lines: ["HEIGHT", "SLOPE"], size: 12.6, weight: 700, lineHeight: 16 / 12.6 })), num: this.layer.add(new Text({ lines: ["0.0 M", "0.0°"], size: 12.6, weight: 700, align: "right", lineHeight: 16 / 12.6 })),
      date: this.layer.add(new Text({ lines: [p.date, p.action], size: 15.8, weight: 700, align: "right", lineHeight: 16.5 / 15.8 })), dl: new Line([[0, 0], [1, 0]]),
    }));
    for (const l of this.labels) this.layer.add(l.tl.mesh), this.layer.add(l.dl.mesh);
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.camera.aspect = this.darkCam.aspect = w / h; this.rt.setSize(w * dpr, h * dpr); this.layer.resize(w, h); this.camera.zoom = zoomFor(w, h, 1.25); this.k = (h / 800) * this.camera.zoom; for (const l of this.labels) for (const t of [l.title, l.temp, l.num, l.date]) t.scale(this.k);
    this.shared.uRes.value.set(w * dpr, h * dpr); this.shared.uAspect.value = w / h; this.shared.uDpr.value = dpr;
  }

  /** Index of the block under the pointer, or -1. */
  pick(pointer) {
    this.ray ??= new THREE.Raycaster(); this.ray.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), this.camera);
    for (let i = 0; i < this.items.length; i++) { const o = this.ray.ray, c = new THREE.Vector3(0, this.items[i].y, 0), e = new THREE.Vector3(.85, 1.3, .8), a = o.origin.clone().sub(c).divide(e), d = o.direction.clone().divide(e), A = d.dot(d), B = a.dot(d), D = B * B - A * (a.dot(a) - 1); if (D > 0) { this.hit = o.at((-B - Math.sqrt(D)) / A, new THREE.Vector3()); return i; } }
    return -1;
  }

  update(p, t, dt, pointer, hovered, view = { zoom: 0, sway: 1 }) {
    const y = cubesY(p), cam = this.camera; this.y = y;
    cam.position.set(pointer.x * .05, y, CAM_Z + view.zoom); cam.rotation.set(-.01 + pointer.y * .006, .008 - pointer.x * .008, -.011); cam.fov = key([[815, 45], [1030, 42.6], [1440, 42.15], [2045, 41.69], [2945, 41.3], [3845, 41.1], [5045, 41.05]], p); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.shared.uTime.value = t; this.shared.uCamY.value = y;
    const v = new THREE.Vector3();
    this.items.forEach((it, i) => {
      const d = y - it.y; // 0 when centred
      for (const o of [it.mesh, it.inner]) o.rotation.set(d * .55 + Math.sin(t * .5 + i) * .05 * view.sway, d * -.42 + Math.sin(t * .37 + i * 2) * .1 * view.sway + it.yaw, d * .18 + it.roll);
      this.shards[i].rotation.set(d * 1.05 + t * .05, d * -.9 + .4, t * .03); it.mesh.visible = it.inner.visible = this.shards[i].visible = Math.abs(d) < 4.2;
      it.hover += ((hovered === i ? 1 : 0) - it.hover) * (1 - Math.exp(-5 * dt)); it.uniforms.uHover.value = it.hover; if (hovered === i && this.hit) it.uniforms.uHit.value.lerp(this.hit, 1 - Math.exp(-8 * dt));
      // labels ride with the block
      const L = this.labels[i], k = this.k; v.set(0, it.y, 0).project(cam); const cx = (v.x * .5 + .5) * this.w, cy = (.5 - v.y * .5) * this.h, s = (a, b) => smooth(d, a, b) , on = (a) => Math.min(fit(d, a, a - .75), 1) * smooth(d, -1.95, -1.55);
      const a = on(1.75), b = on(1.35), c = on(.95), tx = cx - 226 * k, ty = cy - 343 * k;
      L.title.at(tx, ty).show = a; L.tl.set([[tx, ty + 53 * k], [tx + 116 * k, ty + 53 * k], [tx + 186 * k, ty + 123 * k]]); L.tl.show = a;
      L.temp.at(cx + 148 * k, cy - 225 * k).show = b; const f = content.pyramids[i], up = EASE.out3(b), l1 = `${(f.height * up).toFixed(1)} M`; // the numbers count up as the pyramid arrives
      if (L.num.lines[0] !== l1) L.num.set([l1, `${(f.slope * up).toFixed(1)}°`]); L.num.at(cx + 261 * k, cy - 225 * k).show = b;
      L.date.at(cx + 263 * k, cy + 80 * k).show = c; L.dl.set([[cx + 263 * k, cy + 129 * k], [cx + 96 * k, cy + 129 * k]]); L.dl.show = c;
    });
    this.layer.tick(t);
  }

  render(renderer, target, labels = 1) {
    this.bg.render(renderer, this.rt); renderer.clearDepth(); renderer.render(this.back, this.camera);
    this.copy.render(renderer, target); renderer.clearDepth(); renderer.render(this.glass, this.camera);
    if (labels) renderer.render(this.layer.scene, this.layer.camera);
  }
  /** Dark backdrop used behind an open page. */
  renderDark(renderer, target, i, z, pointer) {
    const it = this.items[i], cam = this.darkCam, others = [...this.sprites, ...this.items.filter((o) => o !== it).map((o) => o.inner)], vis = others.map((o) => o.visible), was = it.inner.rotation.clone(), t = this.shared.uTime.value;
    others.forEach((o) => (o.visible = false)); this.shared.uDark.value = 1; this.dust.visible = it.inner.visible = true; this.dust.position.y = it.y;
    cam.position.set(-.10 + pointer.x * .05 + Math.sin(t * .21) * .02, it.y + pointer.y * .04 + Math.sin(t * .17) * .02, z); cam.lookAt(-.10, it.y, 0); cam.updateProjectionMatrix(); it.inner.rotation.set(Math.sin(t * .3) * .1, it.dark + Math.sin(t * .23) * .14, Math.sin(t * .19) * .06);
    this.bg.render(renderer, target); renderer.clearDepth(); renderer.setRenderTarget(target); renderer.render(this.back, cam);
    others.forEach((o, k) => (o.visible = vis[k])); it.inner.rotation.copy(was); this.dust.visible = false; this.shared.uDark.value = 0;
  }
}
