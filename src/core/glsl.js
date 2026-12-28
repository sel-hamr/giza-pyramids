// Shared GLSL. Colours are authored directly in display space (what you see is the hex you typed).
export const noise = /* glsl */ `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float vnoise2(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1,0)), f.x), mix(hash12(i + vec2(0,1)), hash12(i + vec2(1,1)), f.x), f.y);
}
float fbm2(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * vnoise2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
float fbm3(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
float fit(float x, float a, float b, float c, float d){ return c + (d - c) * clamp((x - a) / (b - a), 0., 1.); }
mat2 rot2(float a){ float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
vec3 rotAxis(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
// distance to the nearest edge of a jittered cell pattern
float cellEdge(vec2 p){
  vec2 n = floor(p), f = fract(p), mg, mr; float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i, j), o = hash22(n + g), r = g + o - f; float d = dot(r, r); if (d < md){ md = d; mr = r; mg = g; } }
  md = 8.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){ vec2 g = mg + vec2(i, j), o = hash22(n + g), r = g + o - f; if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(.5 * (mr + r), normalize(r - mr))); }
  return md;
}
`;

export const quadVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// Rock surface: normal + tone from the generated tiling texture, projected on three axes.
export const rock = /* glsl */ `
uniform sampler2D tRock;
vec4 rockTri(vec3 p, vec3 n, float s, out vec3 bump){
  vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z;
  vec4 a = texture2D(tRock, p.zy * s), b = texture2D(tRock, p.xz * s), c = texture2D(tRock, p.xy * s);
  vec2 da = a.yz * 2. - 1., db = b.yz * 2. - 1., dc = c.yz * 2. - 1.;
  bump = vec3(0., da.y, da.x) * w.x + vec3(db.x, 0., db.y) * w.y + vec3(dc.x, dc.y, 0.) * w.z;
  return a * w.x + b * w.y + c * w.z;
}
`;

// fragment shaders only: uses screen-space derivatives
export const network = /* glsl */ `
// thin triangulated network, about one pixel wide at any distance
vec2 triPt(vec2 c){ return vec2(c.x - c.y * .5, c.y * .866) + (hash22(c + 7.) - .5) * .42; }
float triSeg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0., 1.)); }
float triNet(vec2 p){ // jittered triangular lattice with straight, one pixel wide edges; some edges are missing
  vec2 s = vec2(p.x + p.y * .57735, p.y * 1.1547), c = floor(s); float w = max(length(dFdx(p)), length(dFdy(p))), k = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 n = c + vec2(i, j), a = triPt(n), b = triPt(n + vec2(1., 0.)), d = triPt(n + vec2(0., 1.)); vec2 h = hash22(n + 3.);
    k = max(k, smoothstep(w * 1.05, 0., triSeg(p, a, b)) * step(.22, h.x)); k = max(k, smoothstep(w * 1.05, 0., triSeg(p, a, d)) * step(.22, h.y)); k = max(k, smoothstep(w * 1.05, 0., triSeg(p, b, d)) * step(.3, fract(h.x + h.y)));
  }
  return k * clamp(.22 / w, 0., 1.);
}
`;

// One carved sign. q runs from 0 to 1 across the sign, id picks one of sixteen.
export const glyphs = /* glsl */ `
uniform sampler2D tGlyph;
float glyph(vec2 q, float id){ id = mod(floor(id), 16.); vec2 in01 = step(vec2(0.), q) * step(q, vec2(1.)); return texture2D(tGlyph, (vec2(mod(id, 4.), 3. - floor(id / 4.)) + clamp(q, .02, .98)) / 4.).r * in01.x * in01.y; }
`;

// Low afternoon sun from the right, shared by everything outdoors.
export const SUN = "normalize(vec3(.46, .50, .74))";
