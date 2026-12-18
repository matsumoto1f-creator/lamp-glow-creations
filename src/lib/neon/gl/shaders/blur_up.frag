#version 300 es
// Double-size copy with an eight-tap tent, plus the sharper level it is being added to.
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform sampler2D uAdd;
uniform vec2 uTexel;
uniform float uTexGain;
uniform float uAddGain;
void main() {
  vec2 h = uTexel * 0.5;
  vec4 s = texture(uTex, vUv + vec2(-h.x * 2.0, 0.0));
  s += texture(uTex, vUv + vec2(-h.x, h.y)) * 2.0;
  s += texture(uTex, vUv + vec2(0.0, h.y * 2.0));
  s += texture(uTex, vUv + vec2(h.x, h.y)) * 2.0;
  s += texture(uTex, vUv + vec2(h.x * 2.0, 0.0));
  s += texture(uTex, vUv + vec2(h.x, -h.y)) * 2.0;
  s += texture(uTex, vUv + vec2(0.0, -h.y * 2.0));
  s += texture(uTex, vUv + vec2(-h.x, -h.y)) * 2.0;
  outColor = s / 12.0 * uTexGain + texture(uAdd, vUv) * uAddGain;
}
