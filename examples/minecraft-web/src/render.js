/* ============================================================
   render.js — WebGL 渲染引擎（区块网格 / 天空 / 云 / 水面 / 手持 / 粒子）
   顶点布局(12 float)：x,y,z, u,v, sky, block, shade, tr,tg,tb, anim
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  if (typeof document === 'undefined') return;

  // ---------------- 矩阵工具（列主序）----------------
  const M4 = {
    ident() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
    mul(a, b) {
      const o = new Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        }
      }
      return o;
    },
    persp(fovY, aspect, near, far) {
      const f = 1 / Math.tan(fovY / 2);
      return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
    },
    ortho(l, r, b, t, n, f) {
      return [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0,
        -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1];
    },
    lookAt(ex, ey, ez, cx, cy, cz, ux, uy, uz) {
      let zx = ex - cx, zy = ey - cy, zz = ez - cz;
      let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
      let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
      let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
        -(xx * ex + xy * ey + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1];
    },
    translate(m, x, y, z) { return M4.mul(m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); },
    rotY(m, a) {
      const c = Math.cos(a), s = Math.sin(a);
      return M4.mul(m, [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    },
    rotX(m, a) {
      const c = Math.cos(a), s = Math.sin(a);
      return M4.mul(m, [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
    },
    scale(m, s) { return M4.mul(m, [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]); }
  };

  const VSTRIDE = 48; // 12 floats

  const VS_WORLD = [
    'attribute vec3 aPos; attribute vec2 aUV; attribute float aSky;',
    'attribute float aBlock; attribute float aShade; attribute vec3 aTint;',
    'attribute float aAnim;',
    'uniform mat4 uView; uniform mat4 uProj; uniform mat4 uModel;',
    'uniform float uSkyMul; uniform float uTime;',
    'varying vec2 vUV; varying vec3 vTint; varying float vLight; varying float vDist;',
    'void main(){',
    '  vec4 wp = uView * uModel * vec4(aPos, 1.0);',
    '  gl_Position = uProj * wp;',
    '  vUV = aUV + aAnim * vec2(sin(uTime * 1.4 + aPos.y * 4.0), cos(uTime * 1.1 + aPos.x * 4.0)) * 0.016;',
    '  vTint = aTint / 255.0;',
    '  float L = max(aSky * uSkyMul, aBlock) / 15.0;',
    '  vLight = (0.05 + 0.95 * pow(L, 1.35)) * (aShade / 255.0);',
    '  vDist = -wp.z;',
    '}'
  ].join('\n');
  const FS_OPAQUE = [
    'precision mediump float;',
    'uniform sampler2D uTex; uniform vec3 uFogColor; uniform float uFogNear, uFogFar;',
    'varying vec2 vUV; varying vec3 vTint; varying float vLight; varying float vDist;',
    'void main(){',
    '  vec4 t = texture2D(uTex, vUV);',
    '  vec3 col = t.rgb * vTint * vLight;',
    '  float f = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);',
    '  col = mix(col, uFogColor, f * f);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');
  const FS_CUTOUT = FS_OPAQUE.replace('vec3 col = t.rgb * vTint * vLight;',
    'if (t.a < 0.5) discard;\n  vec3 col = t.rgb * vTint * vLight;');
  const FS_BLEND = FS_OPAQUE.replace('gl_FragColor = vec4(col, 1.0);',
    'gl_FragColor = vec4(col, t.a);');

  const VS_SKY = [
    'attribute vec2 aP;',
    'varying vec2 vP;',
    'void main(){ vP = aP; gl_Position = vec4(aP, 0.9999, 1.0); }'
  ].join('\n');
  const FS_SKY = [
    'precision mediump float;',
    'uniform vec3 uFwd, uRight, uUp; uniform vec2 uTan;',
    'uniform vec3 uSkyTop, uSkyHor, uSunDir, uMoonDir;',
    'uniform float uDayF, uTime;',
    'varying vec2 vP;',
    'float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'void main(){',
    '  vec3 ray = normalize(uFwd + uRight * (vP.x * uTan.x) + uUp * (vP.y * uTan.y));',
    '  float g = clamp(ray.y * 3.0, 0.0, 1.0);',
    '  vec3 col = mix(uSkyHor, uSkyTop, pow(g, 0.6));',
    '  col = mix(uSkyHor * 0.5, col, smoothstep(-0.32, 0.0, ray.y));',
    '  float sd = dot(ray, uSunDir);',
    '  float sunDisc = smoothstep(0.9994, 0.99985, sd);',
    '  float sunGlow = pow(max(sd, 0.0), 24.0) * 0.3 + pow(max(sd, 0.0), 6.0) * 0.12;',
    '  col += vec3(1.0, 0.9, 0.7) * (sunDisc * 1.15 + sunGlow);',
    '  float md = dot(ray, uMoonDir);',
    '  float moonDisc = smoothstep(0.99972, 0.99992, md);',
    '  float moonGlow = pow(max(md, 0.0), 30.0) * 0.16;',
    '  col += vec3(0.85, 0.88, 0.96) * (moonDisc + moonGlow);',
    '  float starFade = 1.0 - smoothstep(0.08, 0.45, uDayF);',
    '  if (starFade > 0.01 && ray.y > 0.02) {',
    '    vec2 sp = ray.xz / (ray.y + 0.22);',
    '    vec2 cell = floor(sp * 90.0);',
    '    vec2 f = fract(sp * 90.0);',
    '    float h = h21(cell + 17.0);',
    '    float d = length(f - 0.5);',
    '    float star = smoothstep(0.22, 0.0, d) * step(0.993, h) * starFade;',
    '    star *= 0.7 + 0.3 * sin(uTime * 2.5 + h * 40.0);',
    '    col += vec3(1.0) * star * 0.85;',
    '  }',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  const VS_CLOUD = [
    'attribute vec2 aPos; attribute vec2 aCell; attribute float aSize;',
    'uniform mat4 uView, uProj; uniform vec2 uOrigin; uniform float uTime;',
    'varying vec2 vUV; varying float vDist;',
    'void main(){',
    '  vec3 wp3 = vec3(uOrigin.x + aCell.x * 26.0, 110.0 + (aSize - 20.0) * 0.3, uOrigin.y + aCell.y * 26.0);',
    '  wp3 += vec3(aPos.x * aSize + uTime * 1.4, 0.0, aPos.y * aSize);',
    '  vec4 wp = uView * vec4(wp3, 1.0);',
    '  gl_Position = uProj * wp;',
    '  vUV = (wp3.xz / 96.0) + vec2(0.5);',
    '  vDist = -wp.z;',
    '}'
  ].join('\n');
  const FS_CLOUD = [
    'precision mediump float;',
    'uniform sampler2D uCloud; uniform vec3 uFogColor;',
    'uniform float uFogNear, uFogFar, uLight;',
    'varying vec2 vUV; varying float vDist;',
    'void main(){',
    '  float a = texture2D(uCloud, vUV).a;',
    '  if (a < 0.05) discard;',
    '  vec3 col = mix(uFogColor, vec3(uLight), min(a, 1.0));',
    '  float f = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);',
    '  col = mix(col, uFogColor, f * 0.85);',
    '  gl_FragColor = vec4(col, a * 0.8);',
    '}'
  ].join('\n');

  const VS_LINE = [
    'attribute vec3 aPos;',
    'uniform mat4 uView, uProj;',
    'void main(){ gl_Position = uProj * uView * vec4(aPos, 1.0); }'
  ].join('\n');
  const FS_LINE = [
    'precision mediump float;',
    'uniform vec4 uColor;',
    'void main(){ gl_FragColor = uColor; }'
  ].join('\n');

  const VS_QUAD = [
    'attribute vec2 aP; varying vec2 vP;',
    'void main(){ vP = aP; gl_Position = vec4(aP, 0.0, 1.0); }'
  ].join('\n');
  const FS_OVERLAY = [
    'precision mediump float;',
    'uniform vec4 uColor;',
    'void main(){ gl_FragColor = uColor; }'
  ].join('\n');

  MC.Renderer = class Renderer {
    constructor(canvas) {
      const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' })
        || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });
      if (!gl) throw new Error('无法初始化 WebGL，请更换浏览器');
      this.gl = gl;
      const tex = MC.Textures.build(gl);
      this.atlas = tex.tex;
      this.cloudTex = tex.cloudTex;
      this.atlasCanvas = tex.canvas;
      this.tiles = MC.makeTileUvs(MC.TILE_NAMES);

      this.prog = {};
      this.prog.world = this._worldProgram(FS_OPAQUE);
      this.prog.cutout = this._worldProgram(FS_CUTOUT);
      this.prog.blend = this._worldProgram(FS_BLEND);
      this.prog.sky = this._program(VS_SKY, FS_SKY, ['aP']);
      this.prog.cloud = this._program(VS_CLOUD, FS_CLOUD, ['aPos', 'aCell', 'aSize']);
      this.prog.line = this._program(VS_LINE, FS_LINE, ['aPos']);
      this.prog.overlay = this._program(VS_QUAD, FS_OVERLAY, ['aP']);

      this.chunks = new Map(); // 'cx:cz' -> {o,c,b, cx, cz}
      this.fullscreenBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fullscreenBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      this.cloudBuf = null;
      this.particleBuf = gl.createBuffer();
      this.handBuf = gl.createBuffer();
      this.lineBuf = gl.createBuffer();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
    }

    _compile(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error('着色器编译失败: ' + gl.getShaderInfoLog(sh));
      }
      return sh;
    }
    _program(vsSrc, fsSrc, attrs) {
      const gl = this.gl;
      const p = gl.createProgram();
      gl.attachShader(p, this._compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(p, this._compile(gl.FRAGMENT_SHADER, fsSrc));
      for (let i = 0; i < attrs.length; i++) gl.bindAttribLocation(p, i, attrs[i]);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error('着色器链接失败: ' + gl.getProgramInfoLog(p));
      }
      const L = {};
      for (let i = 0; i < attrs.length; i++) L[attrs[i]] = i;
      gl.useProgram(p);
      const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < nu; i++) {
        const info = gl.getActiveUniform(p, i);
        L[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name);
      }
      return { p: p, L: L };
    }
    _worldProgram(fs) {
      const prog = this._program(VS_WORLD, fs, ['aPos', 'aUV', 'aSky', 'aBlock', 'aShade', 'aTint', 'aAnim']);
      const gl = this.gl;
      gl.useProgram(prog.p);
      gl.uniform1i(prog.L.uTex, 0);
      return prog;
    }

    // 上传/更新区块网格
    setChunkMesh(cx, cz, mesh) {
      const gl = this.gl;
      const key = cx + ':' + cz;
      let e = this.chunks.get(key);
      if (!mesh) {
        if (e) {
          for (const k of ['o', 'c', 'b']) if (e[k]) gl.deleteBuffer(e[k].buf);
          this.chunks.delete(key);
        }
        return;
      }
      if (!e) { e = { cx: cx, cz: cz }; this.chunks.set(key, e); }
      const up = (slot, arr) => {
        if (arr && arr.length) {
          if (!e[slot]) e[slot] = { buf: gl.createBuffer(), n: 0 };
          gl.bindBuffer(gl.ARRAY_BUFFER, e[slot].buf);
          gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
          e[slot].n = arr.length / 12;
        } else if (e[slot]) {
          gl.deleteBuffer(e[slot].buf);
          e[slot] = null;
        }
      };
      up('o', mesh.opaque);
      up('c', mesh.cutout);
      up('b', mesh.blend);
    }

    _bindAttribs(prog) {
      const gl = this.gl;
      const L = prog.L;
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, VSTRIDE, 0);
      gl.enableVertexAttribArray(L.aUV);
      gl.vertexAttribPointer(L.aUV, 2, gl.FLOAT, false, VSTRIDE, 12);
      gl.enableVertexAttribArray(L.aSky);
      gl.vertexAttribPointer(L.aSky, 1, gl.FLOAT, false, VSTRIDE, 20);
      gl.enableVertexAttribArray(L.aBlock);
      gl.vertexAttribPointer(L.aBlock, 1, gl.FLOAT, false, VSTRIDE, 24);
      gl.enableVertexAttribArray(L.aShade);
      gl.vertexAttribPointer(L.aShade, 1, gl.FLOAT, false, VSTRIDE, 28);
      gl.enableVertexAttribArray(L.aTint);
      gl.vertexAttribPointer(L.aTint, 3, gl.FLOAT, false, VSTRIDE, 32);
      gl.enableVertexAttribArray(L.aAnim);
      gl.vertexAttribPointer(L.aAnim, 1, gl.FLOAT, false, VSTRIDE, 44);
    }
    // 诊断：输出链接后实际属性位置（用于排查）
    debugAttribs() {
      const gl = this.gl;
      const p = this.prog.world.p;
      const names = ['aPos', 'aUV', 'aSky', 'aBlock', 'aShade', 'aTint', 'aAnim'];
      let s = '[gl] world属性位置:';
      for (const n of names) s += ' ' + n + '=' + gl.getAttribLocation(p, n);
      console.log(s);
      console.log('[gl] VSTRIDE=' + VSTRIDE);
    }

    _frustumPlanes(pv) {
      const m = pv, p = [];
      // 列主序：第 r 行元素为 m[r], m[4+r], m[8+r], m[12+r]；行4 = m[3],m[7],m[11],m[15]
      p.push([m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]]);   // left
      p.push([m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]]);   // right
      p.push([m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]]);   // bottom
      p.push([m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]]);   // top
      p.push([m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]]);  // near
      p.push([m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]]);  // far
      for (const pl of p) {
        const l = Math.hypot(pl[0], pl[1], pl[2]) || 1;
        pl[0] /= l; pl[1] /= l; pl[2] /= l; pl[3] /= l;
      }
      return p;
    }
    _boxVisible(planes, x0, y0, z0, x1, y1, z1) {
      for (const pl of planes) {
        const px = pl[0] > 0 ? x1 : x0, py = pl[1] > 0 ? y1 : y0, pz = pl[2] > 0 ? z1 : z0;
        if (pl[0] * px + pl[1] * py + pl[2] * pz + pl[3] < 0) return false;
      }
      return true;
    }

    setClouds() {
      const gl = this.gl;
      const data = [];
      for (let i = -5; i <= 5; i++) {
        for (let j = -5; j <= 5; j++) {
          const h = MC.hash2i(i + 100, j + 100, 777);
          if (h < 0.12) continue;
          const size = 15 + h * 9;
          const x = i, y = j;
          // 6 顶点 = 两个三角形
          data.push(-1, -1, x, y, size, 1, -1, x, y, size, 1, 1, x, y, size,
            -1, -1, x, y, size, 1, 1, x, y, size, -1, 1, x, y, size);
        }
      }
      if (!this.cloudBuf) this.cloudBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      this.cloudCount = data.length / 5;
    }

    render(s) {
      const gl = this.gl;
      const skip = s.skip ? String(s.skip).split(',') : [];
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(gl.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(gl.canvas.clientHeight * dpr));
      if (gl.canvas.width !== w || gl.canvas.height !== h) {
        gl.canvas.width = w; gl.canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(s.fogColor[0], s.fogColor[1], s.fogColor[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // 相机
      const cam = s.cam;
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      const fwd = [-sy * cp, sp, -cy * cp];
      const right = [cy, 0, -sy];
      const up = [
        right[1] * fwd[2] - right[2] * fwd[1],
        right[2] * fwd[0] - right[0] * fwd[2],
        right[0] * fwd[1] - right[1] * fwd[0]
      ];
      const eye = [cam.x, cam.y + cam.eyeH, cam.z];
      const view = M4.lookAt(eye[0], eye[1], eye[2], eye[0] + fwd[0], eye[1] + fwd[1], eye[2] + fwd[2], up[0], up[1], up[2]);
      const aspect = w / h;
      const proj = M4.persp(cam.fov * Math.PI / 180, aspect, 0.05, 1200);
      const pv = M4.mul(proj, view);
      const planes = this._frustumPlanes(pv);
      const ident = M4.ident();
      const drawDist = s.drawDist || 7;
      const maxD2 = (drawDist * 16 + 8) * (drawDist * 16 + 8);

      // 可见区块
      const visO = [], visB = [];
      for (const e of this.chunks.values()) {
        const ccx = e.cx * 16 + 8, ccz = e.cz * 16 + 8;
        const dx = ccx - eye[0], dz = ccz - eye[2];
        if (dx * dx + dz * dz > maxD2) continue;
        if (!this._boxVisible(planes, e.cx * 16, 0, e.cz * 16, e.cx * 16 + 16, MC.H, e.cz * 16 + 16)) continue;
        if (e.o || e.c) visO.push(e);
        if (e.b) visB.push(e);
      }
      visB.sort((a, b) => {
        const da = (a.cx * 16 + 8 - eye[0]) ** 2 + (a.cz * 16 + 8 - eye[2]) ** 2;
        const db = (b.cx * 16 + 8 - eye[0]) ** 2 + (b.cz * 16 + 8 - eye[2]) ** 2;
        return db - da;
      });
      s.drawnChunks = visO.length;

      // ---- 1. 天空 ----
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      if (!skip.includes('sky')) {
        const ps = this.prog.sky;
        gl.useProgram(ps.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.fullscreenBuf);
        gl.enableVertexAttribArray(ps.L.aP);
        gl.vertexAttribPointer(ps.L.aP, 2, gl.FLOAT, false, 0, 0);
        gl.uniform3fv(ps.L.uFwd, fwd);
        gl.uniform3fv(ps.L.uRight, right);
        gl.uniform3fv(ps.L.uUp, up);
        gl.uniform2f(ps.L.uTan, Math.tan(cam.fov * Math.PI / 360) * aspect, Math.tan(cam.fov * Math.PI / 360));
        gl.uniform3fv(ps.L.uSkyTop, s.skyTop);
        gl.uniform3fv(ps.L.uSkyHor, s.skyHor);
        gl.uniform3fv(ps.L.uSunDir, s.sunDir);
        gl.uniform3fv(ps.L.uMoonDir, s.moonDir);
        gl.uniform1f(ps.L.uDayF, s.dayF);
        gl.uniform1f(ps.L.uTime, s.time);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.enable(gl.DEPTH_TEST);

      // ---- 2/3. 世界（不透明 + 镂空 + 生物）----
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      if (!skip.includes('opaque')) this._drawWorld(visO, 'o', view, proj, ident, s);
      if (s.mobs && s.mobs.length > 0) this._drawMobs(s.mobs, view, proj, s);
      gl.disable(gl.CULL_FACE);
      if (!skip.includes('cutout')) this._drawWorld(visO, 'c', view, proj, ident, s);
      if (s.quadtest) this._drawQuadTest(s.quadtest, view, proj, s);

      // ---- 4. 云 ----
      if (!skip.includes('clouds')) {
        if (!this.cloudBuf) this.setClouds();
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        const pc = this.prog.cloud;
        gl.useProgram(pc.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudBuf);
        gl.enableVertexAttribArray(pc.L.aPos);
        gl.vertexAttribPointer(pc.L.aPos, 2, gl.FLOAT, false, 20, 0);
        gl.enableVertexAttribArray(pc.L.aCell);
        gl.vertexAttribPointer(pc.L.aCell, 2, gl.FLOAT, false, 20, 8);
        gl.enableVertexAttribArray(pc.L.aSize);
        gl.vertexAttribPointer(pc.L.aSize, 1, gl.FLOAT, false, 20, 16);
        gl.uniformMatrix4fv(pc.L.uView, false, view);
        gl.uniformMatrix4fv(pc.L.uProj, false, proj);
        gl.uniform2f(pc.L.uOrigin, Math.floor(eye[0] / 26) * 26, Math.floor(eye[2] / 26) * 26);
        gl.uniform1f(pc.L.uTime, s.time);
        gl.uniform1f(pc.L.uLight, s.cloudLight);
        gl.uniform3fv(pc.L.uFogColor, s.fogColor);
        gl.uniform1f(pc.L.uFogNear, s.fogNear);
        gl.uniform1f(pc.L.uFogFar, s.fogFar);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.cloudTex);
        gl.drawArrays(gl.TRIANGLES, 0, this.cloudCount);
      }

      // ---- 5. 透明（水/玻璃，远→近）----
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      if (!skip.includes('blend')) this._drawWorld(visB, 'b', view, proj, ident, s);
      gl.depthMask(true);

      // ---- 6. 高亮框 ----
      if (s.highlight) {
        gl.disable(gl.BLEND);
        this._drawHighlight(s.highlight, view, proj);
      }

      // ---- 7. 粒子 ----
      if (s.particles && s.particles.length > 0) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        this._drawParticles(s.particles, view, proj, s);
      }

      // ---- 8. 手持方块 ----
      if (s.hand) {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        this._drawHand(s.hand, s);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);

      // ---- 8.5 天气粒子（雨/雪）----
      if (s.weather) this._drawWeather(s.weather.arr, view, proj, s.weather.color);

      // ---- 9. 水下遮罩 ----
      if (s.underwater) {
        gl.enable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        const po = this.prog.overlay;
        gl.useProgram(po.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.fullscreenBuf);
        gl.enableVertexAttribArray(po.L.aP);
        gl.vertexAttribPointer(po.L.aP, 2, gl.FLOAT, false, 0, 0);
        gl.uniform4f(po.L.uColor, 0.06, 0.16, 0.45, 0.42);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.DEPTH_TEST);
      }
      gl.disable(gl.BLEND);
    }

    _drawWorld(list, slot, view, proj, model, s) {
      const gl = this.gl;
      const prog = slot === 'o' ? this.prog.world : (slot === 'c' ? this.prog.cutout : this.prog.blend);
      const L = prog.L;
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(L.uView, false, view);
      gl.uniformMatrix4fv(L.uProj, false, proj);
      gl.uniformMatrix4fv(L.uModel, false, model);
      gl.uniform1f(L.uSkyMul, s.uSkyMul);
      gl.uniform1f(L.uTime, s.time);
      gl.uniform3fv(L.uFogColor, s.fogColor);
      gl.uniform1f(L.uFogNear, s.fogNear);
      gl.uniform1f(L.uFogFar, s.fogFar);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlas);
      let bound = null;
      for (const e of list) {
        const buf = e[slot];
        if (!buf || buf.n === 0) continue;
        if (bound !== buf.buf) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buf.buf);
          this._bindAttribs(prog);
          bound = buf.buf;
        }
        gl.drawArrays(gl.TRIANGLES, 0, buf.n);
      }
    }

    _drawQuadTest(arr, view, proj, s) {
      const gl = this.gl;
      if (!this.quadBuf) this.quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      const prog = this.prog.world, L = prog.L;
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(L.uView, false, view);
      gl.uniformMatrix4fv(L.uProj, false, proj);
      gl.uniformMatrix4fv(L.uModel, false, M4.ident());
      gl.uniform1f(L.uSkyMul, 1);
      gl.uniform1f(L.uTime, s.time);
      gl.uniform3fv(L.uFogColor, s.fogColor);
      gl.uniform1f(L.uFogNear, 1000);
      gl.uniform1f(L.uFogFar, 1001);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlas);
      this._bindAttribs(prog);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    _drawMobs(arr, view, proj, s) {
      const gl = this.gl;
      if (!this.mobBuf) this.mobBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.mobBuf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      const prog = this.prog.world, L = prog.L;
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(L.uView, false, view);
      gl.uniformMatrix4fv(L.uProj, false, proj);
      gl.uniformMatrix4fv(L.uModel, false, M4.ident());
      gl.uniform1f(L.uSkyMul, s.uSkyMul);
      gl.uniform1f(L.uTime, s.time);
      gl.uniform3fv(L.uFogColor, s.fogColor);
      gl.uniform1f(L.uFogNear, s.fogNear);
      gl.uniform1f(L.uFogFar, s.fogFar);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlas);
      this._bindAttribs(prog);
      gl.drawArrays(gl.TRIANGLES, 0, arr.length / 12);
    }

    _drawHighlight(h, view, proj) {
      const gl = this.gl;
      const e = 0.004;
      const x0 = h.x - e, y0 = h.y - e, z0 = h.z - e, x1 = h.x + 1 + e, y1 = h.y + 1 + e, z1 = h.z + 1 + e;
      const v = [
        x0, y0, z0, x1, y0, z0, x1, y0, z0, x1, y1, z0, x1, y1, z0, x0, y1, z0, x0, y1, z0, x0, y0, z0,
        x0, y0, z1, x1, y0, z1, x1, y0, z1, x1, y1, z1, x1, y1, z1, x0, y1, z1, x0, y1, z1, x0, y0, z1,
        x0, y0, z0, x0, y0, z1, x1, y0, z0, x1, y0, z1, x1, y1, z0, x1, y1, z1, x0, y1, z0, x0, y1, z1
      ];
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
      const p = this.prog.line, L = p.L;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(L.uView, false, view);
      gl.uniformMatrix4fv(L.uProj, false, proj);
      gl.uniform4f(L.uColor, 0.05, 0.05, 0.05, 1.0);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, 24);
    }

    // 天气粒子（雨/雪线）
    _drawWeather(arr, view, proj, color) {
      const gl = this.gl;
      if (!arr || !arr.length) return;
      if (!this.weatherBuf) this.weatherBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.weatherBuf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      const p = this.prog.line, L = p.L;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(L.uView, false, view);
      gl.uniformMatrix4fv(L.uProj, false, proj);
      gl.uniform4f(L.uColor, color[0], color[1], color[2], color[3]);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.LINES, 0, arr.length / 3);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    _drawParticles(arr, view, proj, s) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      const prog = this.prog.blend, L = prog.L;
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(L.uView, false, view);
      gl.uniformMatrix4fv(L.uProj, false, proj);
      gl.uniformMatrix4fv(L.uModel, false, M4.ident());
      gl.uniform1f(L.uSkyMul, 1);
      gl.uniform1f(L.uTime, s.time);
      gl.uniform3fv(L.uFogColor, s.fogColor);
      gl.uniform1f(L.uFogNear, s.fogNear);
      gl.uniform1f(L.uFogFar, s.fogFar);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlas);
      this._bindAttribs(prog);
      gl.drawArrays(gl.TRIANGLES, 0, arr.length / 12);
    }

    _drawHand(hand, s) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.handBuf);
      gl.bufferData(gl.ARRAY_BUFFER, hand.mesh, gl.DYNAMIC_DRAW);
      const prog = this.prog.blend, L = prog.L;
      gl.useProgram(prog.p);
      let model = M4.ident();
      model = M4.translate(model, hand.x, hand.y, 0);
      model = M4.rotY(model, hand.ry);
      model = M4.rotX(model, hand.rx);
      model = M4.scale(model, hand.size);
      gl.uniformMatrix4fv(L.uView, false, M4.ident());
      gl.uniformMatrix4fv(L.uProj, false, M4.ortho(-1, 1, 1, -1, -1, 1));
      gl.uniformMatrix4fv(L.uModel, false, model);
      gl.uniform1f(L.uSkyMul, 1);
      gl.uniform1f(L.uTime, s.time);
      gl.uniform3fv(L.uFogColor, [1, 1, 1]);
      gl.uniform1f(L.uFogNear, 1000);
      gl.uniform1f(L.uFogFar, 1001);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlas);
      this._bindAttribs(prog);
      gl.drawArrays(gl.TRIANGLES, 0, hand.mesh.length / 12);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
