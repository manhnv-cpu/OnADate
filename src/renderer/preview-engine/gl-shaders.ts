// GLSL of the compositor: one full-screen triangle per layer. The clip fragment shader embeds COLOR_ADJUST_GLSL (P12).
import { COLOR_ADJUST_GLSL } from './passes/color-adjust-pass';

export const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * uRect is where the picture sits (pixels, top-left origin). Kind 0 = video clip: black outside the picture (the export pads
 * the same way, so an upper track fully covers the lower one), colour adjust, fade to black, opacity. Kind 1 = overlay bitmap:
 * already premultiplied, transparent outside. Output is premultiplied (blend ONE, ONE_MINUS_SRC_ALPHA).
 */
export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform vec4 uRect;
uniform float uOpacity;
uniform float uBlackMix;
uniform vec3 uBcs;
uniform int uKind;
out vec4 outColor;
${COLOR_ADJUST_GLSL}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 uv = (p - uRect.xy) / uRect.zw;
  bool inside = uv.x >= 0.0 && uv.x < 1.0 && uv.y >= 0.0 && uv.y < 1.0;
  vec4 c = texture(uTex, clamp(uv, 0.0, 1.0));
  if (uKind == 1) {
    if (!inside) discard;
    outColor = c * uOpacity;
    return;
  }
  vec3 rgb = inside ? colorAdjust(c.rgb, uBcs) : vec3(0.0);
  rgb = mix(rgb, vec3(0.0), uBlackMix);
  outColor = vec4(rgb * uOpacity, uOpacity);
}`;
