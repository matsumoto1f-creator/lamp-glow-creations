#version 300 es
// How much light each point of the sign gives off right now: tube coverage times the
// brightness of the letter it belongs to. Blurred copies of this light the wall.
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSdf;
uniform vec4 uSdfRect;
uniform vec4 uEmRect;
uniform float uTubeR;
uniform float uSoft;
uniform float uLevels[24];
void main() {
  vec2 w = uEmRect.xy + vUv * uEmRect.zw;
  vec2 uv = vec2((w.x - uSdfRect.x) / uSdfRect.z, (uSdfRect.y - w.y) / uSdfRect.w);
  float light = 0.0;
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
    vec2 s = texture(uSdf, uv).rg;
    float cover = smoothstep(uTubeR + uSoft, uTubeR - uSoft, s.r);
    int id = int(clamp(floor(s.g + 0.5), 0.0, 23.0));
    light = cover * uLevels[id];
  }
  outColor = vec4(light, 0.0, 0.0, 1.0);
}
