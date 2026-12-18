#version 300 es
// The lens: everything on screen goes through the same fast film at night.
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uWide;
uniform vec2 uRes;
uniform float uExposure;
uniform float uBloomGain;
uniform float uHalation;
uniform float uGrain;
uniform float uGrainSeed;
uniform float uGrainSize;
uniform float uRange;
uniform float uDistort;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 filmic(vec3 x) {
  // Narkowicz's fit of the ACES curve.
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  // A little barrel distortion, and colours that part company towards the corners.
  vec2 uv = 0.5 + c * (1.0 + r2 * uDistort) / (1.0 + 0.5 * uDistort);
  vec2 fringe = c * r2 * 0.007;
  vec3 col;
  col.r = texture(uScene, uv + fringe).r;
  col.g = texture(uScene, uv).g;
  col.b = texture(uScene, uv - fringe).b;
  vec3 bloom = texture(uBloom, uv).rgb;
  vec3 wide = texture(uWide, uv).rgb;
  col = (col + bloom * uBloomGain) * uRange;
  // Halation: bright light that passes through the film and scatters back red.
  col += wide * uRange * vec3(1.0, 0.34, 0.16) * uHalation;

  col = filmic(col * uExposure);

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec2 cell = floor(gl_FragCoord.xy / uGrainSize);
  float g = hash12(cell + uGrainSeed * 61.7) + hash12(cell * 1.7 + uGrainSeed * 17.3) - 1.0;
  // Film grain lives in the mid-tones; blacks and blown highlights stay clean.
  col += g * uGrain * (0.25 + 3.0 * lum * (1.0 - lum));

  col *= 1.0 - smoothstep(0.18, 0.62, r2) * 0.42;
  outColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
}
