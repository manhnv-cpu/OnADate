// WebGL2 compositor: every layer is one textured quad, premultiplied-alpha blending (throwaway spike code).
// uniforms: quad (x,y,w,h px that the quad covers), content (x,y,w,h px where the texture is mapped),
// padAlpha (alpha of area of the quad outside `content`: 1 => opaque black letterbox as in xfade on padded frames),
// alpha (layer opacity).
const VS = `#version 300 es
in vec2 corner;
uniform vec2 res; uniform vec4 quad;
out vec2 vpx;
void main(){
  vec2 px = quad.xy + corner * quad.zw;
  vpx = px;
  gl_Position = vec4(px.x / res.x * 2.0 - 1.0, 1.0 - px.y / res.y * 2.0, 0.0, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 vpx; out vec4 o;
uniform sampler2D tex; uniform vec4 content; uniform float padAlpha; uniform float alpha;
void main(){
  vec2 uv = (vpx - content.xy) / content.zw;
  bool inside = all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)));
  vec4 c = inside ? texture(tex, uv) : vec4(0.0, 0.0, 0.0, padAlpha);
  o = c * alpha;
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

export function createCompositor(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, desynchronized: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl2 unavailable');
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'corner');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['res', 'quad', 'tex', 'content', 'padAlpha', 'alpha'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform2f(U.res, canvas.width, canvas.height);
  gl.uniform1i(U.tex, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0, 0, canvas.width, canvas.height);

  return {
    gl,
    createTexture() {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    },
    upload(tex, source, premultiply) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!premultiply);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },
    clear() { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); },
    // quad / content: {x,y,w,h}
    draw(tex, quad, content, alpha, padAlpha) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform4f(U.quad, quad.x, quad.y, quad.w, quad.h);
      gl.uniform4f(U.content, content.x, content.y, content.w, content.h);
      gl.uniform1f(U.alpha, alpha);
      gl.uniform1f(U.padAlpha, padAlpha);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
