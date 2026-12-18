#version 300 es
// Half-size copy with a soft five-tap filter (dual Kawase).
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
vec4 pick(vec2 uv) {
  vec4 c = texture(uTex, uv);
  // The first bloom step keeps only what is brighter than the threshold.
  if (uThreshold > 0.0) {
    float m = max(c.r, max(c.g, c.b));
    c.rgb *= max(m - uThreshold, 0.0) / max(m, 1e-4);
  }
  return c;
}
void main() {
  vec4 s = pick(vUv) * 4.0;
  s += pick(vUv - uTexel);
  s += pick(vUv + uTexel);
  s += pick(vUv + vec2(uTexel.x, -uTexel.y));
  s += pick(vUv - vec2(uTexel.x, -uTexel.y));
  outColor = s / 8.0;
}
