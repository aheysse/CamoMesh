// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// A small WebGL2 viewer: orbit camera (Z up, like a printer), print bed grid,
// flat-shaded triangles coloured by filament state, and an optional scene behind them
// (a panorama drawn into a cube map, see scenes.js). No dependencies.
import { SCENE_VS, SCENE_BY_ID, sceneUrl, PANO_FS, AXES_FS } from './scenes.js';

const MESH_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in uint aState;
uniform mat4 uView, uProj;
uniform vec3 uFlip;   // (1 when the model is shown upside down, the sums of its y and z bounds)
flat out uint vState;
out vec3 vViewPos;
out vec3 vBary;
void main() {
  vec3 p = uFlip.x > 0.5 ? vec3(aPos.x, uFlip.y - aPos.y, uFlip.z - aPos.z) : aPos;
  vec4 vp = uView * vec4(p, 1.0);
  vViewPos = vp.xyz;
  vState = aState;
  int k = gl_VertexID % 3;
  vBary = vec3(k == 0 ? 1.0 : 0.0, k == 1 ? 1.0 : 0.0, k == 2 ? 1.0 : 0.0);
  gl_Position = uProj * vp;
}`;

const MESH_FS = `#version 300 es
precision highp float;
flat in uint vState;
in vec3 vViewPos;
in vec3 vBary;
uniform vec3 uPalette[18];
uniform float uWire;
out vec4 outColor;
void main() {
  vec3 n = normalize(cross(dFdx(vViewPos), dFdy(vViewPos)));
  vec3 l = normalize(vec3(-0.35, 0.55, 1.0));
  float d = abs(dot(n, l));
  vec3 base = uPalette[min(vState, 17u)];
  vec3 c = base * (0.42 + 0.58 * d) + 0.05 * pow(d, 20.0);
  if (uWire > 0.5) {
    vec3 fw = fwidth(vBary);
    vec3 a = smoothstep(vec3(0.0), fw * 1.1, vBary);
    float e = min(min(a.x, a.y), a.z);
    c = mix(c * 0.45, c, e);
  }
  outColor = vec4(c, 1.0);
}`;

// The scene behind everything: a full-screen triangle that looks up the cube map along each pixel's ray.
const SKY_FS = `#version 300 es
precision highp float;
uniform vec3 uFwd, uRight, uUp;
uniform vec2 uTan, uPix;
uniform samplerCube uCube;
out vec4 outColor;
void main() {
  vec2 ndc = gl_FragCoord.xy / uPix * 2.0 - 1.0;
  outColor = vec4(texture(uCube, normalize(uFwd + uRight * (ndc.x * uTan.x) + uUp * (ndc.y * uTan.y))).rgb, 1.0);
}`;

const LINE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;
uniform mat4 uView, uProj;
out vec4 vCol;
void main() { vCol = aCol; gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

const LINE_FS = `#version 300 es
precision mediump float;
in vec4 vCol;
out vec4 outColor;
void main() { outColor = vCol; }`;

function compile(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('could not load ' + url));
    img.src = url;
  });
}

// column-major 4x4 helpers
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function ortho(w, h, near, far) {
  const nf = 1 / (near - far);
  return new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, 2 * nf, 0, 0, 0, (far + near) * nf, 1]);
}
function lookAt(eye, t, up) {
  let zx = eye[0] - t[0], zy = eye[1] - t[1], zz = eye[2] - t[2];
  let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]), -(yx * eye[0] + yy * eye[1] + yz * eye[2]), -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
  ]);
}

export class Viewer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('This browser does not support WebGL2, which the 3D view needs.');
    this.gl = gl;
    this.meshProg = compile(gl, MESH_VS, MESH_FS);
    this.lineProg = compile(gl, LINE_VS, LINE_FS);
    this.uMesh = Object.fromEntries(['uView', 'uProj', 'uPalette', 'uWire', 'uFlip'].map((n) => [n, gl.getUniformLocation(this.meshProg, n)]));
    this.uLine = Object.fromEntries(['uView', 'uProj'].map((n) => [n, gl.getUniformLocation(this.lineProg, n)]));
    this.palette = new Float32Array(18 * 3).fill(0.7);
    this.mesh = null;
    this.lines = null;
    this.bedTri = null;
    this.wire = false;
    this.flip = false;               // show the model upside down, the plate side up
    this.flipSums = [0, 0];          // ymin + ymax and zmin + zmax of the mesh
    this.scene = 'plain';
    this.cube = null;                // the scene's cube map, or null for the theme's background
    this._sceneSeq = 0;              // the latest setScene call
    this.perspective = true;
    this.target = [0, 0, 10];
    this.dist = 300;
    this.az = -Math.PI / 2 - 0.55;
    this.el = 0.55;
    this.fov = 35 * Math.PI / 180;
    this.theme = { bg: [0.94, 0.94, 0.93], bed: [0.86, 0.86, 0.84, 1], grid: [0.62, 0.62, 0.6, 0.55], grid5: [0.5, 0.5, 0.48, 0.8] };
    this.setBed(256, 256);
    this._dirty = true;
    this._bindInput();
    const ro = new ResizeObserver(() => this.requestRender());
    ro.observe(canvas);
    const loop = () => { if (this._dirty) { this._dirty = false; this._draw(); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  requestRender() { this._dirty = true; }

  setTheme(dark) {
    this.theme = dark
      ? { bg: [0.11, 0.12, 0.12], bed: [0.17, 0.18, 0.18, 1], grid: [0.32, 0.33, 0.33, 0.7], grid5: [0.42, 0.43, 0.43, 0.9] }
      : { bg: [0.94, 0.94, 0.93], bed: [0.86, 0.86, 0.84, 1], grid: [0.62, 0.62, 0.6, 0.55], grid5: [0.5, 0.5, 0.48, 0.8] };
    this.setBed(this.bedW, this.bedH);
  }

  /** Bed of w x h mm, centred on the origin (models are shown centred too). */
  setBed(w, h) {
    const gl = this.gl;
    this.bedW = w; this.bedH = h;
    const v = [];
    const push = (x1, y1, x2, y2, c) => v.push(x1, y1, 0, ...c, x2, y2, 0, ...c);
    const x0 = -w / 2, y0 = -h / 2;
    for (let x = 0; x <= w + 1e-6; x += 10) push(x0 + x, y0, x0 + x, y0 + h, Math.round(x) % 50 === 0 ? this.theme.grid5 : this.theme.grid);
    for (let y = 0; y <= h + 1e-6; y += 10) push(x0, y0 + y, x0 + w, y0 + y, Math.round(y) % 50 === 0 ? this.theme.grid5 : this.theme.grid);
    push(x0, y0, x0 + 18, y0, [0.85, 0.25, 0.2, 1]);           // x axis
    push(x0, y0, x0, y0 + 18, [0.25, 0.65, 0.3, 1]);           // y axis
    this.lines = this._lineBuffer(new Float32Array(v), this.lines);
    const z = -0.02, c = this.theme.bed;
    const t = [x0, y0, z, ...c, x0 + w, y0, z, ...c, x0 + w, y0 + h, z, ...c, x0, y0, z, ...c, x0 + w, y0 + h, z, ...c, x0, y0 + h, z, ...c];
    this.bedTri = this._lineBuffer(new Float32Array(t), this.bedTri);
    this.requestRender();
  }

  _lineBuffer(data, old) {
    const gl = this.gl;
    if (old) { gl.deleteBuffer(old.buf); gl.deleteVertexArray(old.vao); }
    const vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
    return { vao, buf, count: data.length / 7 };
  }

  /** positions: 9 floats per triangle; states: 1 byte per triangle (0 = body colour). */
  setMesh(positions, states) {
    const gl = this.gl;
    if (this.mesh) { gl.deleteBuffer(this.mesh.pb); gl.deleteBuffer(this.mesh.sb); gl.deleteVertexArray(this.mesh.vao); }
    const n = positions.length / 9;
    let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      const y = positions[i + 1], z = positions[i + 2];
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    this.flipSums = n ? [y0 + y1, z0 + z1] : [0, 0];
    const sv = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) { const s = states ? states[i] : 0; sv[i * 3] = s; sv[i * 3 + 1] = s; sv[i * 3 + 2] = s; }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const sb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, sv, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_BYTE, 0, 0);
    gl.bindVertexArray(null);
    this.mesh = { vao, pb, sb, count: n * 3 };
    this.requestRender();
  }

  /** colours[state] = '#rrggbb' for states 0..17 (0 = unpainted body). */
  setPalette(colours) {
    for (let i = 0; i < 18; i++) {
      const h = colours[i] || '#b4b4b0';
      this.palette[i * 3] = parseInt(h.slice(1, 3), 16) / 255;
      this.palette[i * 3 + 1] = parseInt(h.slice(3, 5), 16) / 255;
      this.palette[i * 3 + 2] = parseInt(h.slice(5, 7), 16) / 255;
    }
    this.requestRender();
  }

  /** Show the model turned over (180 degrees about the bed's X axis), plate side up. The view only. */
  setFlip(on) {
    this.flip = !!on;
    this.requestRender();
  }

  /**
   * Put a scene from scenes.js behind the model, or 'plain' for the theme's background. A photo scene
   * loads its panorama and draws it into a cube map; the old scene stays until the new one is ready.
   * Resolves to true once it shows, false if it can't (the background is then plain), or null if a later
   * call replaced it.
   */
  async setScene(id) {
    const gl = this.gl, s = SCENE_BY_ID[id];
    const seq = ++this._sceneSeq;
    const show = (cube, name) => {
      if (this.cube) gl.deleteTexture(this.cube);
      this.cube = cube;
      this.scene = name;
      this.requestRender();
    };
    if (!s || !(s.file || s.axes)) { show(null, 'plain'); return !!s; }
    if (id === this.scene && this.cube) return true;
    try {
      const img = s.file ? await loadImage(sceneUrl(s)) : null;
      if (seq !== this._sceneSeq) return null;
      show(this._drawCube(s, img), id);
      return true;
    } catch (err) {
      console.warn('CamoMesh: the scene could not be shown', err);
      if (seq !== this._sceneSeq) return null;
      show(null, 'plain');
      return false;
    }
  }

  /** The scene's cube map: its panorama (or the axes check) drawn into each face. */
  _drawCube(s, img) {
    const gl = this.gl;
    if (!this.skyProg) {
      this.skyProg = compile(gl, SCENE_VS, SKY_FS);
      this.uSky = Object.fromEntries(['uFwd', 'uRight', 'uUp', 'uTan', 'uPix', 'uCube'].map((n) => [n, gl.getUniformLocation(this.skyProg, n)]));
      this.emptyVao = gl.createVertexArray();
    }
    const prog = s.axes ? (this.axesProg ||= compile(gl, SCENE_VS, AXES_FS)) : (this.panoProg ||= compile(gl, SCENE_VS, PANO_FS));
    const at = (n) => gl.getUniformLocation(prog, n);
    let pano = null;
    if (img) {
      pano = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, pano);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);         // round the horizon
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    const size = Math.min(1024, gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE));
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.RGBA8, size, size);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, p, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.useProgram(prog);
    gl.uniform1f(at('uSize'), size);
    gl.uniform1f(at('uTurn'), (s.turn || 0) * Math.PI / 180);
    gl.uniform1f(at('uLods'), img ? Math.floor(Math.log2(Math.max(img.width, img.height))) : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pano);
    gl.uniform1i(at('uPano'), 0);
    gl.viewport(0, 0, size, size);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);
    try {
      for (let face = 0; face < 6; face++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('cube face not drawable');
        gl.uniform1i(at('uFace'), face);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    } catch (err) {
      gl.deleteTexture(tex);
      throw err;
    } finally {
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      if (pano) gl.deleteTexture(pano);
    }
    return tex;
  }

  fit(size, keepAngles = false) {
    const r = Math.max(10, Math.hypot(size[0], size[1], size[2]) / 2);
    this.target = [0, 0, size[2] / 2];
    this.dist = r / Math.sin(this.fov / 2) * 1.08;
    if (!keepAngles) { this.az = -Math.PI / 2 - 0.55; this.el = 0.55; }
    this.requestRender();
  }

  /** 'above' (three-quarter view), 'below' (looking up at the plate side) or 'top'. */
  setView(name) {
    if (name === 'below') this.el = -0.9;
    else if (name === 'top') this.el = 1.45;
    else this.el = 0.55;
    this.az = -Math.PI / 2 - 0.55;
    this.requestRender();
  }

  _eye() {
    const c = Math.cos(this.el);
    return [this.target[0] + this.dist * c * Math.cos(this.az), this.target[1] + this.dist * c * Math.sin(this.az), this.target[2] + this.dist * Math.sin(this.el)];
  }

  _matrices() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    const eye = this._eye();
    const view = lookAt(eye, this.target, [0, 0, 1]);
    const far = this.dist * 6 + 2000, near = Math.max(0.5, this.dist / 200);
    const proj = this.perspective ? perspective(this.fov, w / h, near, far)
      : ortho(2 * this.dist * Math.tan(this.fov / 2) * w / h, 2 * this.dist * Math.tan(this.fov / 2), -far, far);
    return { view, proj, eye, w, h };
  }

  _draw() {
    const gl = this.gl, c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    gl.viewport(0, 0, W, H);
    const bg = this.theme.bg;
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { view, proj, eye, w, h } = this._matrices();
    if (this.cube) this._drawSky(eye, w, h, W, H);
    gl.enable(gl.DEPTH_TEST);
    const below = eye[2] < 0;                      // looking up through the bed: hide it
    gl.useProgram(this.lineProg);
    gl.uniformMatrix4fv(this.uLine.uView, false, view);
    gl.uniformMatrix4fv(this.uLine.uProj, false, proj);
    if (!below) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 4);
      gl.bindVertexArray(this.bedTri.vao); gl.drawArrays(gl.TRIANGLES, 0, this.bedTri.count);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindVertexArray(this.lines.vao); gl.drawArrays(gl.LINES, 0, this.lines.count);
      gl.disable(gl.BLEND);
    }
    if (this.mesh) {
      gl.useProgram(this.meshProg);
      gl.uniformMatrix4fv(this.uMesh.uView, false, view);
      gl.uniformMatrix4fv(this.uMesh.uProj, false, proj);
      gl.uniform3fv(this.uMesh.uPalette, this.palette);
      gl.uniform1f(this.uMesh.uWire, this.wire ? 1 : 0);
      gl.uniform3f(this.uMesh.uFlip, this.flip ? 1 : 0, this.flipSums[0], this.flipSums[1]);
      gl.bindVertexArray(this.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.mesh.count);
    }
    gl.bindVertexArray(null);
  }

  /** The scene, seen along the camera's rays. Always with perspective: ortho rays are all parallel. */
  _drawSky(eye, w, h, W, H) {
    const gl = this.gl, t = this.target;
    let fx = t[0] - eye[0], fy = t[1] - eye[1], fz = t[2] - eye[2];
    const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
    let rx = fy, ry = -fx;                                         // forward x up (0, 0, 1)
    const rl = Math.hypot(rx, ry) || 1; rx /= rl; ry /= rl;
    const ux = ry * fz, uy = -rx * fz, uz = rx * fy - ry * fx;     // right x forward
    const th = Math.tan(this.fov / 2);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.uniform3f(this.uSky.uFwd, fx, fy, fz);
    gl.uniform3f(this.uSky.uRight, rx, ry, 0);
    gl.uniform3f(this.uSky.uUp, ux, uy, uz);
    gl.uniform2f(this.uSky.uTan, th * w / h, th);
    gl.uniform2f(this.uSky.uPix, W, H);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cube);
    gl.uniform1i(this.uSky.uCube, 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
  }

  /** The ray through a client point, in the mesh's own coordinates (undoing the flip, if it's on). */
  ray(clientX, clientY) {
    const r = this._worldRay(clientX, clientY);
    if (!this.flip) return r;
    const [sy, sz] = this.flipSums;
    return { o: [r.o[0], sy - r.o[1], sz - r.o[2]], d: [r.d[0], -r.d[1], -r.d[2]] };
  }

  _worldRay(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const { eye, w, h } = this._matrices();
    const nx = ((clientX - r.left) / w) * 2 - 1, ny = 1 - ((clientY - r.top) / h) * 2;
    let fx = this.target[0] - eye[0], fy = this.target[1] - eye[1], fz = this.target[2] - eye[2];
    const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
    let rx = fy * 1 - fz * 0, ry = fz * 0 - fx * 1, rz = 0;           // forward x up(0,0,1)
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl;
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    const th = Math.tan(this.fov / 2), tw = th * w / h;
    if (this.perspective) {
      const dx = fx + rx * nx * tw + ux * ny * th, dy = fy + ry * nx * tw + uy * ny * th, dz = fz + rz * nx * tw + uz * ny * th;
      const dl = Math.hypot(dx, dy, dz);
      return { o: eye, d: [dx / dl, dy / dl, dz / dl] };
    }
    const s = this.dist;
    return { o: [eye[0] + (rx * nx * tw + ux * ny * th) * s - fx * s * 4, eye[1] + (ry * nx * tw + uy * ny * th) * s - fy * s * 4, eye[2] + (rz * nx * tw + uz * ny * th) * s - fz * s * 4], d: [fx, fy, fz] };
  }

  _bindInput() {
    const c = this.canvas;
    let mode = null, lx = 0, ly = 0, moved = 0;
    const pointers = new Map();
    let pinch = null;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
        mode = 'pinch';
        return;
      }
      mode = e.button === 2 || e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
      lx = e.clientX; ly = e.clientY; moved = 0;
    });
    c.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (mode === 'pinch' && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.dist *= pinch.d / Math.max(d, 1);
        pinch.d = d;
        this.requestRender();
        return;
      }
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (mode === 'orbit') {
        this.az -= dx * 0.008;
        this.el = Math.max(-1.5, Math.min(1.5, this.el + dy * 0.008));
      } else if (mode === 'pan') {
        const k = this.dist * Math.tan(this.fov / 2) * 2 / (c.clientHeight || 1);
        const ca = Math.cos(this.az), sa = Math.sin(this.az);
        // right vector is (-sin az, cos az, 0); up is approximately z (and the view-up)
        this.target[0] -= (-sa * dx) * k + (-ca * Math.sin(this.el) * -dy) * k;
        this.target[1] -= (ca * dx) * k + (-sa * Math.sin(this.el) * -dy) * k;
        this.target[2] += dy * k * Math.cos(this.el);
      }
      this.requestRender();
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (mode === 'orbit' && moved < 4 && e.type === 'pointerup' && this.onClick) this.onClick(e);
      if (pointers.size === 0) mode = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.dist *= Math.exp(e.deltaY * 0.0012);
      this.dist = Math.max(5, Math.min(5000, this.dist));
      this.requestRender();
    }, { passive: false });
    c.addEventListener('dblclick', () => this.onDoubleClick && this.onDoubleClick());
  }
}
