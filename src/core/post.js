import * as THREE from "three";
import { noise } from "./glsl.js";
import { Pass } from "./textures.js";

/** Transition between scenes, bloom and the final grade. */
export class Post {
  constructor(tRock) {
    const rt = (samples = 0) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.a = rt(4); this.b = rt(4); this.d = rt(4); this.comp = rt(0);
    this.levels = Array.from({ length: 6 }, () => rt(0)); this.ups = Array.from({ length: 5 }, () => rt(0));
    this.mix = new Pass(/* glsl */ `varying vec2 vUv; uniform sampler2D tA, tB, tD, tRock; uniform float uT, uD, uD2, uAspect, uTime, uLift, uSmear; uniform int uMode; ${noise}
      vec3 spectrum(float k){ return clamp(vec3(1.6 - abs(k - .08) * 3.4, 1.5 - abs(k - .5) * 3.4, 1.6 - abs(k - .92) * 3.4), 0., 1.); }
      vec3 split(sampler2D t, vec2 uv, vec2 dir, float j){ vec3 c = vec3(0.), w = vec3(0.); for (int i = 0; i < 8; i++){ float k = (float(i) + j) / 8.; vec3 s = spectrum(k); c += textureLod(t, clamp(uv + dir * (k - .5), .001, .999), 0.).rgb * s; w += s; } return c / w; }
      void main(){
        float j = hash12(gl_FragCoord.xy + floor(uTime * 24.) * 3.1);
        vec2 q = vec2(vUv.x * uAspect, vUv.y);
        if (uMode == 1){
          // sand climbs from the bottom edge; the old scene lifts away above it
          vec4 f = texture2D(tRock, q * .42);
          float n = fbm2(q * 1.5 + 4.) * .75 + f.r * .25, e = vUv.y + (n - .5) * .26, thr = -.17 + 1.44 * (uT + .045 * smoothstep(0., .1, uT)), d = e - thr;
          float band = smoothstep(.40, .04, d) * smoothstep(-.32, -.05, d);
          // the old picture breaks into blocks, then smears apart into its colours
          float big = step(.55, hash12(floor(q * vec2(9., 14.)) + 5.)); vec2 cell = floor(q * mix(vec2(74., 74.), vec2(26., 44.), big)); vec2 h = hash22(cell + 11.) - .5;
          vec2 soft = vec2(fbm2(q * vec2(2.4, 1.8) + 11.), fbm2(q * vec2(3.6, 1.5) + 23.)) - .48; float late = smoothstep(.22, .0, d);
          vec2 push = soft * vec2(.10, .14) * band * band + h * vec2(.05, .03) * late * band * step(.35, hash12(cell + 2.)); push.y -= band * band * .03;
          vec2 fringe = (vec2(soft.x * .30, .02 + soft.y * .34) + h * .03 * late) * band * sqrt(band);
          float lift = max(0., uT - .154); lift *= lift * uLift;
          vec3 A = split(tA, vUv - vec2(0., lift) + push, fringe, j), B = split(tB, vUv - push * .7, fringe * .5, j);
          float m = smoothstep(.13, -.15, d + (f.a - .5) * .05);
          vec3 c = mix(A, B, m), fog = mix(vec3(.779, .594, .402), vec3(.909, .744, .530), smoothstep(.1, .8, vUv.x * .5 + n * .6)); c = mix(c, fog, smoothstep(.24, .03, abs(d - .0)) * .62);
          gl_FragColor = vec4(c, 1.);
        } else if (uMode == 2){
          // a page opens: colours stream out from the middle, heat bends the picture, then it fades to the dark page
          vec2 c0 = vUv - .5, e = smoothstep(vec2(1.), vec2(.5), abs(vUv * 2. - 1.)); float reach = dot(c0, c0) * 8. * e.x * e.y * (.12 + .88 * j), jj = hash12(gl_FragCoord.yx + 7.);
          vec2 q2 = c0 * vec2(uAspect, 1.) * 1.6 * (1. - uD); vec4 f = texture2D(tRock, q2 + .37); vec2 bend = vec2((f.r - .5) * .9 + (f.y - .5) * .8, (f.r - .5) * .9 + (f.z - .5) * .8) * .16;
          float k = clamp((uD - .1) / .8, 0., 1.); vec2 oa = c0 * reach * (1. - pow(1. - uD, 3.)), od = c0 * reach * (1. - pow(uD2, 3.));
          vec3 A = split(tA, vUv + bend * k * k + oa * .5, oa, jj), D = split(tD, vUv + bend * (1. - k) + od * .5, od, jj);
          gl_FragColor = vec4(mix(A, D, clamp((uD - .4) / .6, 0., 1.)), 1.);
        } else if (uSmear > .001){
          // passing through a ring drags the picture along
          vec2 p = (vUv - .5) * vec2(uAspect, 1.); float a = atan(p.y, p.x), r = length(p); vec4 f = texture2D(tRock, vec2(a * .3183, r * 1.4)), g = texture2D(tRock, vec2(a * .3183 * 2., r * 3.) + .4);
          vec2 tang = vec2(-p.y, p.x) / max(r, .02), rad = p / max(r, .02); float w = uSmear * smoothstep(.04, .3, r);
          vec2 o = (tang * ((f.y - .5) * .34 + (g.y - .5) * .10 + (j - .5) * .10) + rad * ((g.z - .5) * .035 + (f.z - .5) * .03 + (j - .5) * .008)) * w; vec3 c = vec3(0.);
          for (int i = 0; i < 5; i++) c += textureLod(tA, vUv + (o + tang * (float(i) - 2.) * .018 * w) / vec2(uAspect, 1.), 0.).rgb; gl_FragColor = vec4(c / 5., 1.);
        } else gl_FragColor = vec4(texture2D(tA, vUv).rgb, 1.);
      }`, { tA: { value: this.a.texture }, tB: { value: this.b.texture }, tD: { value: this.d.texture }, tRock: { value: tRock }, uT: { value: 0 }, uD: { value: 0 }, uD2: { value: 0 }, uMode: { value: 0 }, uAspect: { value: 1 }, uTime: { value: 0 }, uLift: { value: 0.5 }, uSmear: { value: 0 } });
    this.bright = new Pass(`varying vec2 vUv; uniform sampler2D tIn; void main(){ vec3 c = min(texture2D(tIn, vUv).rgb, vec3(2.)); float l = dot(c, vec3(.36, .52, .12)); gl_FragColor = vec4(c * smoothstep(.80, 1.10, l), 1.); }`, { tIn: { value: null } });
    this.down = new Pass(`varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; void main(){ vec4 c = texture2D(tIn, vUv) * 4.; c += texture2D(tIn, vUv + uPx * vec2(-1., -1.)) + texture2D(tIn, vUv + uPx * vec2(1., -1.)) + texture2D(tIn, vUv + uPx * vec2(-1., 1.)) + texture2D(tIn, vUv + uPx); gl_FragColor = c / 8.; }`, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.up = new Pass(`varying vec2 vUv; uniform sampler2D tIn, tAdd; uniform vec2 uPx; void main(){ vec4 c = vec4(0.); c += texture2D(tIn, vUv + uPx * vec2(-2., 0.)) + texture2D(tIn, vUv + uPx * vec2(2., 0.)) + texture2D(tIn, vUv + uPx * vec2(0., 2.)) + texture2D(tIn, vUv + uPx * vec2(0., -2.)); c += 2. * (texture2D(tIn, vUv + uPx * vec2(-1., 1.)) + texture2D(tIn, vUv + uPx) + texture2D(tIn, vUv + uPx * vec2(1., -1.)) + texture2D(tIn, vUv - uPx)); gl_FragColor = c / 12. * .92 + texture2D(tAdd, vUv); }`, { tIn: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.final = new Pass(`varying vec2 vUv; uniform sampler2D tIn, tBloom; uniform float uTime; ${noise} void main(){ vec3 c = texture2D(tIn, vUv).rgb, b = texture2D(tBloom, vUv).rgb; c = 1. - (1. - clamp(c, 0., 1.)) * (1. - clamp(b * .28 * vec3(1.05, .95, .82), 0., 1.)); c += (hash12(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 160.; gl_FragColor = vec4(c, 1.); }`, { tIn: { value: this.comp.texture }, tBloom: { value: this.ups[0].texture }, uTime: { value: 0 } });
  }
  resize(w, h) {
    for (const t of [this.a, this.b, this.d, this.comp]) t.setSize(w, h);
    this.levels.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.ups.forEach((t, i) => t.setSize(this.levels[i].width, this.levels[i].height));
    this.mix.u.uAspect.value = w / h;
  }
  compose(renderer, mode, t, d, time, lift, smear = 0, d2 = 0) { const u = this.mix.u; u.uD2.value = d2; u.uSmear.value = smear; u.uMode.value = mode; u.uT.value = t; u.uD.value = d; u.uTime.value = time; u.uLift.value = lift; this.mix.render(renderer, this.comp); }
  finish(renderer, time) {
    this.bright.u.tIn.value = this.comp.texture; this.bright.render(renderer, this.levels[0]);
    for (let i = 1; i < 6; i++) { const s = this.levels[i - 1]; this.down.u.tIn.value = s.texture; this.down.u.uPx.value.set(1 / s.width, 1 / s.height); this.down.render(renderer, this.levels[i]); }
    let src = this.levels[5];
    for (let i = 4; i >= 0; i--) { this.up.u.tIn.value = src.texture; this.up.u.tAdd.value = this.levels[i].texture; this.up.u.uPx.value.set(1 / src.width, 1 / src.height); this.up.render(renderer, this.ups[i]); src = this.ups[i]; }
    this.final.u.uTime.value = time; this.final.render(renderer, null);
  }
}
