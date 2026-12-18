#version 300 es
// The wall, the tubes and the hardware, in linear light before the lens.
// World units are metres. The wall is the plane z = 0 and the camera looks down -z at it.
precision highp float;
precision highp sampler2D;

in vec2 vUv;
out vec4 outColor;

uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamFwd;
uniform vec2 uTan;

uniform sampler2D uSdf;    // r: distance from the middle of the tube (m), g: letter index
uniform vec4 uSdfRect;     // left, top, width, height (m)
uniform float uSdfTexel;   // size of one texel (m)
uniform sampler2D uE0;     // the sign's light, sharp
uniform sampler2D uE1;     // and a little softer
uniform sampler2D uGlow;   // the same light spread wide and smooth
uniform vec4 uEmRect;      // left, bottom, width, height (m)

uniform vec3 uGas;
uniform float uLevels[24];
uniform float uTubeR;
uniform float uStandoff;
uniform float uDadoY;
uniform vec2 uBox;
uniform vec2 uAnchor;
uniform vec2 uChain[10];
uniform vec2 uCable[2];
uniform float uLamp;
uniform float uPixel;      // size of one screen pixel on the wall (m)
uniform float uRange;      // 1 for float targets; larger when squeezing into 8 bits
uniform float uHw;         // scale of the transformer, cable and chain
uniform sampler2D uPlate;  // the lettering on the transformer's rating plate

const vec3 LAMP_POS = vec3(-2.9, 2.5, 3.4);
const vec3 LAMP_COL = vec3(0.56, 0.75, 1.0);
const vec3 AMBIENT = vec3(0.010, 0.014, 0.022);
const vec2 TILE = vec2(0.150, 0.075);
const float GROUT = 0.0030;
const float BEVEL = 0.0080;
const float MOULD = 0.034;
const float WASH = 40.0;       // how strongly the sign lights matt surfaces
const float MIRROR = 64.0;     // how bright the tubes look in the glaze
const float SHEEN = 62.0;      // the soft shine the sign leaves on glazed tile
const float TUBE_GAIN = 15.0;  // how bright the tubes are themselves
const float HW_Z = 0.05;       // the hardware stands this far off the wall
const vec2 BOX = vec2(0.135, 0.072);   // half size of the transformer
const float BEAD = 0.0078;
const vec2 PULL = vec2(0.018, 0.0255);  // half size of the ceramic pull
const float CABLE_R = 0.0055;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}

float sdBox(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0);
  return length(pa - ba * h);
}

// Distance to the edge of a rounded rectangle (negative inside) and the way out of it.
float edgeOf(vec2 q, vec2 halfSize, float radius, out vec2 dir) {
  vec2 d = abs(q) - (halfSize - radius);
  vec2 s = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0);
  if (d.x > 0.0 && d.y > 0.0) {
    float l = length(d);
    dir = s * d / l;
    return l - radius;
  }
  if (d.x > d.y) {
    dir = vec2(s.x, 0.0);
    return d.x - radius;
  }
  dir = vec2(0.0, s.y);
  return d.y - radius;
}

// ---------------------------------------------------------------- the sign's own data

vec2 sdfAt(vec2 w) {
  vec2 uv = vec2((w.x - uSdfRect.x) / uSdfRect.z, (uSdfRect.y - w.y) / uSdfRect.w);
  vec2 inside = clamp(uv, 0.0, 1.0);
  vec2 s = texture(uSdf, inside).rg;
  // Outside the texture, carry the distance on so shadows and edges stay smooth.
  return vec2(s.r + length((uv - inside) * uSdfRect.zw), s.g);
}

float tubeCover(vec2 w, float soft) {
  return smoothstep(uTubeR + soft, uTubeR - soft * 0.3, sdfAt(w).x);
}

float edgeFade(vec2 uv) {
  vec2 e = smoothstep(vec2(0.0), vec2(0.06), uv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - uv);
  return e.x * e.y;
}

// Light falling on a matt surface near the sign: the tubes, spread wide and smooth.
float signWash(vec2 w) {
  vec2 uv = (w - uEmRect.xy) / uEmRect.zw;
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return 0.0;
  return texture(uGlow, uv).r * edgeFade(uv);
}

// Which way the sign's light arrives at a point, read off the slope of the wash.
vec3 signDir(vec2 w) {
  const float e = 0.05;
  vec2 g = vec2(signWash(w + vec2(e, 0.0)) - signWash(w - vec2(e, 0.0)),
                signWash(w + vec2(0.0, e)) - signWash(w - vec2(0.0, e)));
  float l = length(g);
  // Where the light is even, it has no side: fade the lean out instead of snapping it.
  float sided = clamp(l / (signWash(w) * 0.6 + 1e-4), 0.0, 1.0);
  vec2 d = g / max(l, 1e-6) * sided;
  return normalize(vec3(d * 0.9, 0.5));
}

// The tubes as a glossy surface sees them: nearly sharp.
float signMirror(vec2 w) {
  vec2 uv = (w - uEmRect.xy) / uEmRect.zw;
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return 0.0;
  return (texture(uE0, uv).r * 0.55 + texture(uE1, uv).r * 0.45) * edgeFade(uv);
}

vec3 lampAt(vec3 p, out vec3 L) {
  vec3 to = LAMP_POS - p;
  float d2 = dot(to, to);
  L = to * inversesqrt(d2);
  // The lamp throws a pool of light across the upper left of the wall.
  float pool = smoothstep(3.4, 0.2, length(p.xy - vec2(-0.8, 0.55)));
  return LAMP_COL * uLamp * (18.0 / d2) * mix(0.3, 1.0, pool);
}

// ---------------------------------------------------------------- the wall

struct Surf {
  vec3 n;
  vec3 albedo;
  float gloss;
  float occ;
};

Surf wallAt(vec2 p) {
  Surf s;
  s.n = vec3(0.0, 0.0, 1.0);
  s.albedo = vec3(0.030, 0.031, 0.030);   // dark grout, so the glaze outshines the joints
  s.gloss = 0.0;
  s.occ = 0.45;
  float aa = uPixel * 1.2;

  // A half-round capping tile runs along the top of the dado.
  float my = p.y - (uDadoY - MOULD);
  if (my >= 0.0 && my <= MOULD) {
    float lx = mod(p.x + 0.04, 0.150);
    float joint = min(lx, 0.150 - lx);
    float body = smoothstep(0.0011, 0.0011 + aa * 2.0, joint)
               * smoothstep(0.0, aa * 2.0, my) * smoothstep(0.0, aa * 2.0, MOULD - my);
    float t = (my / MOULD) * 2.0 - 1.0;
    vec3 n = normalize(vec3(0.0, t * 0.95, sqrt(max(1.0 - t * t * 0.9, 0.03))));
    float cellId = floor((p.x + 0.04) / 0.150);
    n.xy += (hash22(vec2(cellId, 91.0)) - 0.5) * 0.02;
    s.n = normalize(mix(s.n, n, body));
    s.albedo = mix(s.albedo, vec3(0.020, 0.050, 0.038), body);
    s.gloss = body;
    s.occ = mix(0.45, mix(0.6, 1.0, smoothstep(-1.0, -0.4, t)), body);
    return s;
  }

  bool lower = p.y < uDadoY - MOULD;
  vec2 size = lower ? vec2(0.150, 0.150) : TILE;
  float y0 = lower ? uDadoY - MOULD : uDadoY;
  float rowF = (p.y - y0) / size.y;
  float row = floor(rowF);
  float shift = lower ? 0.04 : mod(row, 2.0) * 0.5 * size.x + 0.04;
  float colF = (p.x + shift) / size.x;
  vec2 cell = vec2(floor(colF), row + (lower ? 400.0 : 0.0));
  vec2 q = (vec2(fract(colF), fract(rowF)) - 0.5) * size;

  vec2 dir;
  float e = edgeOf(q, 0.5 * size - 0.5 * GROUT, 0.0028, dir);
  float tile = smoothstep(aa, -aa, e);

  vec2 rnd = hash22(cell);
  float inset = clamp(-e / BEVEL, 0.0, 1.0);
  // Pillowed edge: flat in the middle, falling away towards the grout.
  float slope = (1.0 - inset) * (1.0 - inset) * 0.95;
  vec2 tilt = (rnd - 0.5) * 0.034;
  vec2 wave = vec2(vnoise(p * 21.0 + rnd * 40.0), vnoise(p * 21.0 + 17.0 + rnd * 40.0)) - 0.5;
  vec3 n = normalize(vec3(dir * slope + tilt + wave * 0.026, 1.0));

  // A blue-green glaze reflects almost no red, so red neon shows on it as shine, not as brown.
  vec3 glaze = lower ? vec3(0.006, 0.034, 0.030) : vec3(0.014, 0.090, 0.074);
  glaze *= 0.82 + 0.36 * hash12(cell + 3.7);
  // Where the glaze runs thin over the edge, the pale clay shows through.
  vec3 thin = lower ? vec3(0.014, 0.055, 0.048) : vec3(0.028, 0.120, 0.100);
  glaze = mix(thin, glaze, smoothstep(0.0, 0.75, inset));

  s.n = normalize(mix(s.n, n, tile));
  s.albedo = mix(s.albedo, glaze, tile);
  s.gloss = tile * (0.72 + 0.28 * vnoise(p * 3.7 + 9.0));
  s.occ = mix(0.45, mix(0.7, 1.0, smoothstep(0.0, 0.5, inset)), tile);
  return s;
}

float chainDist(vec2 p) {
  float d = sdSeg(p, uAnchor, uChain[0]);
  for (int i = 0; i < 9; i++) d = min(d, sdSeg(p, uChain[i], uChain[i + 1]));
  return d;
}

// Everything that can cast a shadow, as one soft mask.
float hardwareMask(vec2 p, float soft) {
  if (abs(p.x - uBox.x) > 0.6) return 0.0;
  vec2 unused;
  float d = edgeOf(p - uBox, BOX * uHw, 0.009 * uHw, unused);
  d = min(d, sdSeg(p, uCable[0], uCable[1]) - CABLE_R * uHw);
  d = min(d, length(p - uCable[1]) - 0.011 * uHw);
  d = min(d, chainDist(p) - BEAD * uHw);
  vec2 pull = PULL * uHw;
  d = min(d, length((p - uChain[9]) / pull) * pull.x - pull.x);
  return smoothstep(soft, -soft, d);
}

vec3 shadeWall(vec3 P, Surf s, vec3 V, float lampShadow) {
  vec3 L;
  vec3 lamp = lampAt(P, L) * lampShadow;
  vec3 H = normalize(L + V);
  float ndl = max(dot(s.n, L), 0.0);
  float ndh = max(dot(s.n, H), 0.0);
  float fresL = 0.04 + 0.96 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  float spec = pow(ndh, 1100.0) * 100.0 + pow(ndh, 48.0) * 0.5;

  vec3 col = s.albedo * (AMBIENT + lamp * ndl) * s.occ;
  col += lamp * spec * fresL * s.gloss;

  // The sign lights the wall softly, from its own side, and the hardware shades it ...
  vec3 Ls = signDir(P.xy);
  // A flat tile takes the light as it comes; a bevel turned to the sign takes more.
  float lean = clamp(1.0 + 1.1 * (dot(s.n, Ls) - Ls.z), 0.4, 1.9);
  float cut = 1.0 - 0.7 * hardwareMask(P.xy + Ls.xy / Ls.z * HW_Z, 0.014 * uHw);
  col += s.albedo * uGas * signWash(P.xy) * WASH * s.occ * lean * cut;
  // ... and the glaze shows the tubes themselves, doubled a little way behind the glass.
  vec3 R = reflect(-V, s.n);
  if (R.z > 0.03) {
    vec2 hit = P.xy + R.xy * (uStandoff / R.z);
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(V, s.n), 0.0), 5.0);
    col += uGas * (signMirror(hit) * MIRROR + signWash(hit) * SHEEN * cut) * fres * s.gloss;
  }
  return col;
}

// ---------------------------------------------------------------- hardware

vec3 litObject(vec3 P, vec3 n, vec3 V, vec3 albedo, float metal, float shine) {
  vec3 L;
  vec3 lamp = lampAt(P, L);
  vec3 H = normalize(L + V);
  float ndl = max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, H), 0.0), shine) * (shine * 0.05 + 0.4);
  vec3 neon = uGas * signWash(P.xy) * WASH;
  vec3 Ls = signDir(P.xy);
  float toSign = clamp(1.0 + 1.3 * (dot(n, Ls) - Ls.z), 0.2, 2.2);
  vec3 diffuse = albedo * (AMBIENT + lamp * ndl + neon * 0.85 * toSign) * (1.0 - metal);
  vec3 tint = mix(vec3(0.05), albedo, metal);
  // Metal has no colour of its own: it shows a dulled copy of whatever lights it.
  vec3 gleam = tint * (lamp * (spec + 0.3 * ndl * metal) + neon * 0.4 * toSign + AMBIENT * 2.0);
  return diffuse + gleam;
}

void over(inout vec4 acc, vec3 col, float a) {
  acc.rgb = acc.rgb * (1.0 - a) + col * a;
  acc.a = acc.a * (1.0 - a) + a;
}

vec4 hardware(vec3 P, vec3 V) {
  vec4 acc = vec4(0.0);
  vec2 p = P.xy;
  if (abs(p.x - uBox.x) > 0.6) return acc;
  float aa = uPixel * 1.1;

  // Cable from the box to a ceramic stud beside the sign.
  vec2 ca = uCable[0];
  vec2 cb = uCable[1];
  float rc = CABLE_R * uHw;
  float ac = smoothstep(rc + aa, rc - aa, sdSeg(p, ca, cb));
  if (ac > 0.0) {
    vec2 along = normalize(cb - ca);
    vec2 side = vec2(-along.y, along.x);
    float k = clamp(dot(p - ca, side) / rc, -1.0, 1.0);
    vec3 n = normalize(vec3(side * k, sqrt(max(1.0 - k * k, 0.0)) + 0.05));
    over(acc, litObject(P, n, V, vec3(0.045), 0.0, 28.0), ac);
  }
  float rs = 0.011 * uHw;
  float aStud = smoothstep(rs + aa, rs - aa, length(p - cb));
  if (aStud > 0.0) {
    vec2 k = (p - cb) / rs;
    vec3 n = normalize(vec3(k, sqrt(max(1.0 - dot(k, k), 0.0)) + 0.05));
    // A black rubber boot where the cable meets the glass.
    over(acc, litObject(P, n, V, vec3(0.035, 0.036, 0.038), 0.0, 60.0), aStud);
  }

  // The transformer: black enamel, a brass rating plate, a bushing for the chain.
  // The box has thickness: its lower right side shows, in shade.
  vec2 sideDir;
  float aSide = smoothstep(aa, -aa, edgeOf(p - uBox - vec2(0.008, -0.010) * uHw, BOX * uHw, 0.009 * uHw, sideDir));
  if (aSide > 0.0) {
    over(acc, litObject(P, normalize(vec3(0.45, -0.55, 0.70)), V, vec3(0.010), 0.0, 30.0), aSide);
  }
  vec2 bd;
  float eb = edgeOf(p - uBox, BOX * uHw, 0.009 * uHw, bd);
  float ab = smoothstep(aa, -aa, eb);
  if (ab > 0.0) {
    float inset = clamp(-eb / (0.008 * uHw), 0.0, 1.0);
    float slope = (1.0 - inset) * (1.0 - inset) * 1.4;
    vec3 n = normalize(vec3(bd * slope, 1.0));
    // Black stove enamel, with the faint orange peel that kind of paint has.
    n.xy += (vec2(vnoise(p * 260.0), vnoise(p * 260.0 + 31.0)) - 0.5) * 0.04 * inset;
    n = normalize(n);
    vec3 body = litObject(P, n, V, vec3(0.020, 0.021, 0.023), 0.0, 160.0);
    vec2 pp = (p - uBox) / uHw - vec2(-0.040, 0.020);
    float plate = smoothstep(aa, -aa, sdBox(pp, vec2(0.056, 0.022), 0.0025) * uHw);
    vec2 puv = vec2(pp.x / 0.112 + 0.5, 0.5 - pp.y / 0.044);
    float ink = texture(uPlate, clamp(puv, 0.0, 1.0)).r;
    vec3 brass = litObject(P, vec3(0.0, 0.0, 1.0), V, vec3(0.55, 0.38, 0.14), 1.0, 40.0);
    body = mix(body, brass * (1.0 - 0.82 * ink), plate);
    float bush = smoothstep(0.010 * uHw + aa, 0.010 * uHw - aa, length(p - uAnchor - vec2(0.0, 0.008 * uHw)));
    body = mix(body, litObject(P, vec3(0.0, 0.0, 1.0), V, vec3(0.5, 0.36, 0.14), 1.0, 60.0), bush);
    // Two slotted screws hold the cover on.
    for (int i = 0; i < 2; i++) {
      vec2 sc = (p - uBox) / uHw - (i == 0 ? vec2(0.112, 0.050) : vec2(-0.112, -0.050));
      float sr = 0.0075;
      float head = smoothstep(sr * uHw + aa, sr * uHw - aa, length(sc) * uHw);
      if (head > 0.0) {
        vec2 kk = sc / sr;
        vec3 sn = normalize(vec3(kk * 0.5, 1.0));
        vec3 steel = litObject(P, sn, V, vec3(0.50, 0.50, 0.48), 1.0, 50.0);
        float slot = smoothstep(0.0012, 0.0006, abs(sc.y - sc.x * (i == 0 ? 0.6 : -0.4)));
        body = mix(body, steel * (1.0 - 0.75 * slot), head);
      }
    }
    over(acc, body, ab);
  }

  // The chain: a fine cord, nickel beads, a ceramic pull.
  float aCord = smoothstep(0.0022 * uHw + aa, 0.0022 * uHw - aa, chainDist(p));
  if (aCord > 0.0) {
    over(acc, litObject(P, vec3(0.0, 0.0, 1.0), V, vec3(0.45, 0.42, 0.36), 1.0, 30.0) * 0.6, aCord);
  }
  for (int i = 0; i < 9; i++) {
    float bead = BEAD * uHw;
    vec2 k = (p - uChain[i]) / bead;
    float d = dot(k, k);
    if (d < 1.6) {
      float a = smoothstep(bead + aa, bead - aa, length(p - uChain[i]));
      vec3 n = normalize(vec3(k, sqrt(max(1.0 - d, 0.0)) + 0.05));
      over(acc, litObject(P, n, V, vec3(0.82, 0.80, 0.74), 1.0, 90.0), a);
    }
  }
  vec2 pull = PULL * uHw;
  vec2 hk = (p - uChain[9]) / pull;
  float hd = dot(hk, hk);
  if (hd < 1.6) {
    float soft = aa / pull.x;
    float a = smoothstep(1.0 + soft, 1.0 - soft, sqrt(hd));
    vec3 n = normalize(vec3(hk, sqrt(max(1.0 - hd, 0.0)) + 0.05));
    over(acc, litObject(P, n, V, vec3(0.92, 0.90, 0.86), 0.0, 320.0), a);
  }
  return acc;
}

// ---------------------------------------------------------------- the tubes

vec4 tubes(vec3 P, vec3 V) {
  vec2 sd = sdfAt(P.xy);
  float aa = max(uPixel, uSdfTexel * 0.5) * 0.9;
  float a = smoothstep(uTubeR + aa, uTubeR - aa, sd.x);
  if (a <= 0.0) return vec4(0.0);

  float e = uSdfTexel * 1.5;
  vec2 g = vec2(sdfAt(P.xy + vec2(e, 0.0)).x - sdfAt(P.xy - vec2(e, 0.0)).x,
                sdfAt(P.xy + vec2(0.0, e)).x - sdfAt(P.xy - vec2(0.0, e)).x);
  g /= max(length(g), 1e-6);
  float k = clamp(sd.x / uTubeR, 0.0, 1.0);
  vec3 n = normalize(vec3(g * k, sqrt(max(1.0 - k * k, 0.0)) + 0.04));
  float level = uLevels[int(clamp(floor(sd.y + 0.5), 0.0, 23.0))];

  // Unlit, it is milky glass under the street lamp.
  vec3 L;
  vec3 lamp = lampAt(P, L);
  vec3 H = normalize(L + V);
  float wrap = max(dot(n, L), 0.0) * 0.75 + 0.25;
  vec3 glass = vec3(0.60, 0.62, 0.64) * (AMBIENT * 3.0 + lamp * wrap);
  glass += lamp * pow(max(dot(n, H), 0.0), 420.0) * 20.0;
  glass += vec3(0.5) * uGas * signWash(P.xy) * 5.0;

  // Lit, the gas fills it: even across the tube, hottest along the middle.
  vec3 lit = uGas * TUBE_GAIN * (0.72 + 0.28 * n.z) + vec3(TUBE_GAIN * 0.22) * pow(n.z, 3.0);
  vec3 col = glass * (1.0 - 0.9 * min(level, 1.0)) + lit * level;
  return vec4(col, a);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(uCamFwd + uCamRight * (ndc.x * uTan.x) + uCamUp * (ndc.y * uTan.y));
  vec3 V = -dir;

  vec3 P = uCamPos + dir * (-uCamPos.z / dir.z);
  Surf s = wallAt(P.xy);

  // Shadows the street lamp throws on the wall, from the tubes and from the hardware.
  vec2 toLamp = (LAMP_POS.xy - P.xy) / LAMP_POS.z;
  float shadow = max(tubeCover(P.xy + toLamp * uStandoff, 0.0065),
                    hardwareMask(P.xy + toLamp * HW_Z, 0.007));
  vec3 col = shadeWall(P, s, V, 1.0 - 0.74 * shadow);

  vec3 Ph = uCamPos + dir * ((HW_Z - uCamPos.z) / dir.z);
  vec4 hw = hardware(Ph, V);
  col = col * (1.0 - hw.a) + hw.rgb;

  vec3 Pt = uCamPos + dir * ((uStandoff - uCamPos.z) / dir.z);
  vec4 tube = tubes(Pt, V);
  col = mix(col, tube.rgb, tube.a);

  outColor = vec4(col / uRange, 1.0);
}
