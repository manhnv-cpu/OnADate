// Shader program and offscreen capture helpers of the compositor.
import { FRAGMENT_SHADER, VERTEX_SHADER } from './gl-shaders';

export type Uniforms = Record<'size' | 'rect' | 'opacity' | 'blackMix' | 'bcs' | 'kind' | 'tex', WebGLUniformLocation | null>;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('PREVIEW_GL_UNAVAILABLE');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('PREVIEW_SHADER_COMPILE_FAILED');
  return shader;
}

export function buildProgram(gl: WebGL2RenderingContext): { program: WebGLProgram; uniforms: Uniforms } {
  const program = gl.createProgram();
  if (!program) throw new Error('PREVIEW_GL_UNAVAILABLE');
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('PREVIEW_SHADER_LINK_FAILED');
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  const uniforms: Uniforms = { size: at('uSize'), rect: at('uRect'), opacity: at('uOpacity'), blackMix: at('uBlackMix'), bcs: at('uBcs'), kind: at('uKind'), tex: at('uTex') };
  return { program, uniforms };
}

/** Runs `drawInto` against an offscreen RGBA8 framebuffer of width x height and returns its pixels, top row first. Throws RangeError for a size the GPU cannot hold. */
export function readOffscreen(gl: WebGL2RenderingContext, width: number, height: number, drawInto: () => void): Uint8ClampedArray<ArrayBuffer> {
  const max = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > max || height > max) throw new RangeError('capture size out of range');
  const fbo = gl.createFramebuffer();
  const rb = gl.createRenderbuffer();
  if (!fbo || !rb) throw new Error('PREVIEW_GL_UNAVAILABLE');
  try {
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('PREVIEW_GL_UNAVAILABLE');
    drawInto();
    const pixels = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return flipRows(pixels, width, height);
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteRenderbuffer(rb);
  }
}

/** readPixels rows run bottom-up. */
function flipRows(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const flipped = new Uint8ClampedArray(new ArrayBuffer(pixels.length));
  const row = width * 4;
  for (let y = 0; y < height; y++) flipped.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  return flipped;
}

export function pngDataUrl(rgba: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): string {
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx2d = out.getContext('2d');
  if (!ctx2d) throw new Error('PREVIEW_GL_UNAVAILABLE');
  ctx2d.putImageData(new ImageData(rgba, width, height), 0, 0);
  return out.toDataURL('image/png');
}
