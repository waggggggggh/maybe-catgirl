/* ============================================================
   mesh.js — 区块网格构建（含 AO 环境光遮蔽、面朝向明暗、水波动画标记）
   顶点布局(12 float)：x,y,z, u,v, sky, block, shade, tr,tg,tb, anim
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, C = MC.CHUNK, H = MC.H;

  // 面定义：法线、基准点(方块+法线)、切向量 A/B（满足 A×B = 法线，逆时针）
  // 顶点顺序 (0,0) (1,0) (1,1) (0,1)，三角形 (0,1,2)(0,2,3)
  const FACES = [
    { n: [0, 1, 0], A: [0, 0, 1], B: [1, 0, 0], shade: 1.0 },   // 顶
    { n: [0, -1, 0], A: [1, 0, 0], B: [0, 0, 1], shade: 0.5 },  // 底
    { n: [0, 0, 1], A: [1, 0, 0], B: [0, 1, 0], shade: 0.8 },   // +z
    { n: [0, 0, -1], A: [-1, 0, 0], B: [0, 1, 0], shade: 0.8 }, // -z
    { n: [1, 0, 0], A: [0, 0, -1], B: [0, 1, 0], shade: 0.6 },  // +x
    { n: [-1, 0, 0], A: [0, 0, 1], B: [0, 1, 0], shade: 0.6 }   // -x
  ];
  const DIRS = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]];

  function pushVert(list, x, y, z, u, v, sky, block, shade, tint, anim) {
    list.push(x, y, z, u, v, sky, block, shade, tint[0], tint[1], tint[2], anim);
  }
  // 输出一个四边形（6 顶点 = 两个三角形：0,1,2 + 0,2,3）
  function pushQuad(list, x, y, z, u, v, sky, block, shade, tint, anim) {
    pushVert(list, x[0], y[0], z[0], u[0], v[0], sky, block, shade, tint, anim);
    pushVert(list, x[1], y[1], z[1], u[1], v[1], sky, block, shade, tint, anim);
    pushVert(list, x[2], y[2], z[2], u[2], v[2], sky, block, shade, tint, anim);
    pushVert(list, x[3], y[3], z[3], u[3], v[3], sky, block, shade, tint, anim);
    pushVert(list, x[0], y[0], z[0], u[0], v[0], sky, block, shade, tint, anim);
    pushVert(list, x[2], y[2], z[2], u[2], v[2], sky, block, shade, tint, anim);
  }

  // 构建单个方块的立方体网格（用于手持方块与粒子）
  MC.meshCube = function (id, tiles, opts) {
    const out = [];
    const s = opts.size / 2;
    const cx = opts.x, cy = opts.y, cz = opts.z;
    const light = opts.light || 15;
    const sky = opts.sky === undefined ? light : opts.sky;
    const blk = opts.block === undefined ? light : opts.block;
    const tint = opts.tint || [255, 255, 255];
    const shade = opts.shade || 255;
    for (let f = 0; f < 6; f++) {
      const face = FACES[f], t = tiles[MC.getFaceTile(id, f)];
      if (!t) continue;
      const u = [t.u0, t.u1, t.u1, t.u0];
      const v = [t.v1, t.v1, t.v0, t.v0];
      const xs = [], ys = [], zs = [];
      for (let c = 0; c < 4; c++) {
        const ca = c === 1 || c === 2 ? 1 : 0, cb = c === 2 || c === 3 ? 1 : 0;
        // 底面在 -s 半高的边界（即 cy-s），而非 cy-2s
        xs.push(cx + (face.n[0] > 0 ? s : 0) + (face.A[0] * ca + face.B[0] * cb) * s);
        ys.push(cy + (face.n[1] > 0 ? s : 0) + (face.A[1] * ca + face.B[1] * cb) * s);
        zs.push(cz + (face.n[2] > 0 ? s : 0) + (face.A[2] * ca + face.B[2] * cb) * s);
      }
      pushQuad(out, xs, ys, zs, u, v, sky, blk, shade, tint, 0);
    }
    return new Float32Array(out);
  };

  // 构建任意缩放的长方体（用于生物模型），每面可指定贴图
  // opts: {x,y,z 中心, sx,sy,sz 尺寸, tint, faces:{0..5:贴图名}, sky, block, shade, anim}
  MC.meshBox = function (tiles, opts) {
    const out = [];
    const hx = opts.sx / 2, hy = opts.sy / 2, hz = opts.sz / 2;
    const tint = opts.tint || [255, 255, 255];
    const sky = opts.sky === undefined ? 15 : opts.sky;
    const block = opts.block === undefined ? 15 : opts.block;
    const shade = opts.shade === undefined ? 255 : opts.shade;
    const faces = opts.faces || {};
    for (let f = 0; f < 6; f++) {
      const t = tiles[faces[f] || 'mob'];
      if (!t) continue;
      const face = FACES[f];
      const u = [t.u0, t.u1, t.u1, t.u0];
      const v = [t.v1, t.v1, t.v0, t.v0];
      const hA = face.A[0] !== 0 ? hx : (face.A[1] !== 0 ? hy : hz);
      const hB = face.B[0] !== 0 ? hx : (face.B[1] !== 0 ? hy : hz);
      const xs = [], ys = [], zs = [];
      for (let c = 0; c < 4; c++) {
        const ca = c === 1 || c === 2 ? 1 : 0, cb = c === 2 || c === 3 ? 1 : 0;
        xs.push(opts.x + face.n[0] * hx + face.A[0] * ca * hA + face.B[0] * cb * hB);
        ys.push(opts.y + face.n[1] * hy + face.A[1] * ca * hA + face.B[1] * cb * hB);
        zs.push(opts.z + face.n[2] * hz + face.A[2] * ca * hA + face.B[2] * cb * hB);
      }
      pushQuad(out, xs, ys, zs, u, v, sky, block, shade, tint, 0);
    }
    return out;
  };

  // 旋转顶点数组（先绕 Y 轴 yaw，再绕 X 轴 pitch），用于箭矢等
  MC.rotateVerts = function (parts, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const out = new Array(parts.length);
    for (let v = 0; v < parts.length; v += 12) {
      let x = parts[v], y = parts[v + 1], z = parts[v + 2];
      let rx = x * cy - z * sy, rz = x * sy + z * cy;
      x = rx; z = rz;
      const ry = y * cp - z * sp, rz2 = y * sp + z * cp;
      y = ry; z = rz2;
      out[v] = x; out[v + 1] = y; out[v + 2] = z;
      for (let k = 3; k < 12; k++) out[v + k] = parts[v + k];
    }
    return out;
  };

  // 生物模型（本地坐标，朝向 -z），返回顶点数组
  // opts: {type, tiles, time, sky, block, flash(0..1 白闪), fuse(0..1 苦力怕闪烁)}
  MC.mobModel = function (opts) {
    const tiles = opts.tiles;
    const t = opts.time || 0;
    const flash = opts.flash || 0;
    const sky = opts.sky === undefined ? 15 : opts.sky;
    const block = opts.block === undefined ? 15 : opts.block;
    const L = (r, g, b) => [Math.round(MC.lerp(r, 255, flash)), Math.round(MC.lerp(g, 255, flash)), Math.round(MC.lerp(b, 255, flash))];
    const box = (x, y, z, sx, sy, sz, tint, faces) => MC.meshBox(tiles, {
      x: x, y: y, z: z, sx: sx, sy: sy, sz: sz, tint: tint, faces: faces || {}, sky: sky, block: block
    });
    const out = [];
    const walk = Math.sin(t * 9);
    if (opts.type === 'pig') {
      const pink = L(238, 150, 160);
      const body = pink;
      out.push(...box(0, 0.62, 0, 0.86, 0.55, 0.62, body));
      out.push(...box(0, 0.86, -0.42, 0.5, 0.42, 0.4, pink));
      out.push(...box(0.3, 0.22 + Math.max(0, walk) * 0.1, 0.2, 0.18, 0.42, 0.18, L(226, 138, 148)));
      out.push(...box(-0.3, 0.22 + Math.max(0, -walk) * 0.1, 0.2, 0.18, 0.42, 0.18, L(226, 138, 148)));
      out.push(...box(0.3, 0.22 + Math.max(0, -walk) * 0.1, -0.2, 0.18, 0.42, 0.18, L(226, 138, 148)));
      out.push(...box(-0.3, 0.22 + Math.max(0, walk) * 0.1, -0.2, 0.18, 0.42, 0.18, L(226, 138, 148)));
      out.push(...box(0, 1.04, -0.62, 0.22, 0.1, 0.14, L(200, 116, 126)));
    } else if (opts.type === 'zombie') {
      const grn = L(96, 158, 90);
      const dark = L(76, 128, 72);
      out.push(...box(0, 1.0, 0, 0.62, 0.72, 0.38, grn));
      out.push(...box(0, 1.42, -0.36, 0.5, 0.5, 0.5, grn));
      out.push(...box(0.42, 0.98, 0, 0.14, 0.72, 0.24, grn));
      out.push(...box(-0.42, 0.98, 0, 0.14, 0.72, 0.24, grn));
      out.push(...box(0.16, 0.32 + Math.max(0, walk) * 0.1, 0.12, 0.2, 0.62, 0.2, dark));
      out.push(...box(-0.16, 0.32 + Math.max(0, -walk) * 0.1, 0.12, 0.2, 0.62, 0.2, dark));
      out.push(...box(0.16, 0.32 + Math.max(0, -walk) * 0.1, -0.12, 0.2, 0.62, 0.2, dark));
      out.push(...box(-0.16, 0.32 + Math.max(0, walk) * 0.1, -0.12, 0.2, 0.62, 0.2, dark));
    } else if (opts.type === 'skeleton') {
      const bone = L(216, 216, 208);
      const dark = L(180, 180, 172);
      out.push(...box(0, 1.0, 0, 0.52, 0.62, 0.3, bone));
      out.push(...box(0, 1.4, -0.3, 0.44, 0.44, 0.44, bone));
      out.push(...box(0.4, 1.0, 0, 0.12, 0.62, 0.14, bone));
      out.push(...box(-0.4, 1.0, 0, 0.12, 0.62, 0.14, bone));
      out.push(...box(0.14, 0.3 + Math.max(0, walk) * 0.1, 0.1, 0.14, 0.6, 0.14, dark));
      out.push(...box(-0.14, 0.3 + Math.max(0, -walk) * 0.1, 0.1, 0.14, 0.6, 0.14, dark));
      out.push(...box(0.14, 0.3 + Math.max(0, -walk) * 0.1, -0.1, 0.14, 0.6, 0.14, dark));
      out.push(...box(-0.14, 0.3 + Math.max(0, walk) * 0.1, -0.1, 0.14, 0.6, 0.14, dark));
    } else if (opts.type === 'spider') {
      const body = L(52, 48, 46);
      const dark = L(38, 34, 33);
      out.push(...box(0, 0.42, 0, 0.86, 0.36, 0.7, body));
      out.push(...box(0, 0.5, -0.48, 0.42, 0.34, 0.36, body));
      // 眼睛（红色发光感）
      out.push(...box(0.11, 0.6, -0.66, 0.07, 0.07, 0.05, L(255, 60, 60)));
      out.push(...box(-0.11, 0.6, -0.66, 0.07, 0.07, 0.05, L(255, 60, 60)));
      // 8 条腿
      for (let side = -1; side <= 1; side += 2) {
        for (let k = 0; k < 4; k++) {
          const lx = 0.28 * side + (side > 0 ? 0.12 : -0.12) * (k % 2);
          const lz = -0.28 + k * 0.16;
          const lift = Math.sin(t * 9 + k * 1.7) * 0.06;
          out.push(...box(lx, 0.3 + lift, lz, 0.07, 0.28, 0.07, dark));
          out.push(...box(lx + 0.24 * side, 0.08, lz + (k < 2 ? -0.06 : 0.06), 0.06, 0.2, 0.06, dark));
        }
      }
    } else if (opts.type === 'sheep') {
      const wool = L(232, 232, 224);
      const face = L(214, 206, 196);
      out.push(...box(0, 0.55, 0, 0.88, 0.5, 0.62, wool, { 0: 'woolWhite', 2: 'woolWhite', 3: 'woolWhite', 4: 'woolWhite', 5: 'woolWhite' }));
      out.push(...box(0, 0.78, -0.45, 0.4, 0.34, 0.34, face));
      out.push(...box(0.26, 0.22 + Math.max(0, walk) * 0.08, 0.2, 0.16, 0.44, 0.16, L(190, 186, 178)));
      out.push(...box(-0.26, 0.22 + Math.max(0, -walk) * 0.08, 0.2, 0.16, 0.44, 0.16, L(190, 186, 178)));
      out.push(...box(0.26, 0.22 + Math.max(0, -walk) * 0.08, -0.2, 0.16, 0.44, 0.16, L(190, 186, 178)));
      out.push(...box(-0.26, 0.22 + Math.max(0, walk) * 0.08, -0.2, 0.16, 0.44, 0.16, L(190, 186, 178)));
    } else if (opts.type === 'cow') {
      const brown = L(132, 96, 60);
      const dark = L(100, 72, 46);
      const tan = L(196, 164, 128);
      out.push(...box(0, 0.6, 0, 0.9, 0.55, 0.7, brown));
      out.push(...box(0, 0.62, -0.28, 0.5, 0.4, 0.5, brown, { 1: 'mob' }));
      out.push(...box(0, 0.9, -0.56, 0.42, 0.36, 0.36, brown));
      out.push(...box(0, 0.88, -0.76, 0.2, 0.12, 0.1, tan));  // 口鼻
      out.push(...box(-0.3, 1.05, -0.62, 0.06, 0.12, 0.06, tan));
      out.push(...box(0.3, 1.05, -0.62, 0.06, 0.12, 0.06, tan));
      out.push(...box(0.26, 0.25 + Math.max(0, walk) * 0.08, 0.22, 0.18, 0.5, 0.18, dark));
      out.push(...box(-0.26, 0.25 + Math.max(0, -walk) * 0.08, 0.22, 0.18, 0.5, 0.18, dark));
      out.push(...box(0.26, 0.25 + Math.max(0, -walk) * 0.08, -0.22, 0.18, 0.5, 0.18, dark));
      out.push(...box(-0.26, 0.25 + Math.max(0, walk) * 0.08, -0.22, 0.18, 0.5, 0.18, dark));
    } else {
      // creeper
      const grn = L(84, 168, 72);
      const dark = L(60, 128, 52);
      const face = flash > 0.5 ? 'mob' : 'creeperFace';
      out.push(...box(0, 0.85, 0, 0.72, 0.95, 0.44, grn));
      out.push(...box(0, 1.5, -0.38, 0.56, 0.56, 0.56, L(88, 174, 76), { 3: face }));
      out.push(...box(0.22, 0.22, 0.16, 0.2, 0.44, 0.2, dark));
      out.push(...box(-0.22, 0.22, 0.16, 0.2, 0.44, 0.2, dark));
      out.push(...box(0.22, 0.22, -0.16, 0.2, 0.44, 0.2, dark));
      out.push(...box(-0.22, 0.22, -0.16, 0.2, 0.44, 0.2, dark));
    }
    return out;
  };

  // 构建一个区块的网格
  MC.meshChunk = function (world, cx, cz, tiles) {
    const ox = cx * C, oz = cz * C;
    const op = [], cut = [], blend = [];
    const blocks = world.chunks[cz * MC.CXS + cx];
    const W = MC.W, D = MC.D;

    for (let lz = 0; lz < C; lz++) {
      const wz = oz + lz;
      for (let lx = 0; lx < C; lx++) {
        const wx = ox + lx;
        const tintCol = world.getTint(wx, wz);
        for (let y = 0; y < H; y++) {
          const id = blocks[(y * C + lz) * C + lx];
          if (id === B.AIR) continue;
          const cfg = MC.BLOCKS[id];
          const sky = world.skyLight(wx, y, wz), blk = world.blockLight(wx, y, wz);
          const emissive = cfg.emit > 0;
          const ES = emissive ? 15 : sky, EB = emissive ? 15 : blk;
          const tint = cfg.tint ? tintCol : [255, 255, 255];

          if (cfg.cross) {
            // 十字植物：两个对角四边形，双面可见
            const t = tiles[cfg.faces];
            if (!t) continue;
            const u = [t.u0, t.u1, t.u1, t.u0], v = [t.v1, t.v1, t.v0, t.v0];
            const q1 = [[wx, y, wz], [wx + 1, y + 1, wz], [wx + 1, y + 1, wz + 1], [wx, y, wz + 1]];
            const q2 = [[wx + 1, y, wz], [wx, y + 1, wz], [wx, y + 1, wz + 1], [wx + 1, y, wz + 1]];
            const xs1 = q1.map(p => p[0]), ys1 = q1.map(p => p[1]), zs1 = q1.map(p => p[2]);
            const xs2 = q2.map(p => p[0]), ys2 = q2.map(p => p[1]), zs2 = q2.map(p => p[2]);
            pushQuad(cut, xs1, ys1, zs1, u, v, sky, blk, 255, tint, 0);
            pushQuad(cut, xs2, ys2, zs2, u, v, sky, blk, 255, tint, 0);
            continue;
          }

          if (cfg.special === 'torch') {
            const ts = tiles.torchStick, tf = tiles.torchFlame;
            if (ts && tf) {
              const uS = [ts.u0, ts.u1, ts.u1, ts.u0], vS = [ts.v1, ts.v1, ts.v0, ts.v0];
              const uF = [tf.u0, tf.u1, tf.u1, tf.u0], vF = [tf.v1, tf.v1, tf.v0, tf.v0];
              // 木棍（两个垂直小面）+ 火焰（两个交叉面，发光）
              const stick1 = [[wx + 0.5, y + 0.06, wz + 0.56], [wx + 0.5, y + 0.5, wz + 0.56], [wx + 0.5, y + 0.5, wz + 0.44], [wx + 0.5, y + 0.06, wz + 0.44]];
              const stick2 = [[wx + 0.56, y + 0.06, wz + 0.5], [wx + 0.56, y + 0.5, wz + 0.5], [wx + 0.44, y + 0.5, wz + 0.5], [wx + 0.44, y + 0.06, wz + 0.5]];
              const fl1 = [[wx + 0.5, y + 0.48, wz + 0.58], [wx + 0.5, y + 0.8, wz + 0.58], [wx + 0.5, y + 0.8, wz + 0.42], [wx + 0.5, y + 0.48, wz + 0.42]];
              const fl2 = [[wx + 0.58, y + 0.48, wz + 0.5], [wx + 0.58, y + 0.8, wz + 0.5], [wx + 0.42, y + 0.8, wz + 0.5], [wx + 0.42, y + 0.48, wz + 0.5]];
              pushQuad(cut, stick1.map(p => p[0]), stick1.map(p => p[1]), stick1.map(p => p[2]), uS, vS, sky, blk, 255, [255, 255, 255], 0);
              pushQuad(cut, stick2.map(p => p[0]), stick2.map(p => p[1]), stick2.map(p => p[2]), uS, vS, sky, blk, 255, [255, 255, 255], 0);
              pushQuad(cut, fl1.map(p => p[0]), fl1.map(p => p[1]), fl1.map(p => p[2]), uF, vF, 15, 15, 255, [255, 255, 255], 0);
              pushQuad(cut, fl2.map(p => p[0]), fl2.map(p => p[1]), fl2.map(p => p[2]), uF, vF, 15, 15, 255, [255, 255, 255], 0);
            }
            continue;
          }

          if (cfg.special === 'fence') {
            // 两个交叉薄板组成的栅栏柱
            const sh = 255;
            const parts1 = MC.meshBox(tiles, { x: wx + 0.5, y: y + 0.5, z: wz + 0.5, sx: 0.14, sy: 1.0, sz: 1.0, tint: [255, 255, 255], sky: sky, block: blk, shade: sh });
            const parts2 = MC.meshBox(tiles, { x: wx + 0.5, y: y + 0.5, z: wz + 0.5, sx: 1.0, sy: 1.0, sz: 0.14, tint: [255, 255, 255], sky: sky, block: blk, shade: sh });
            for (let v = 0; v < parts1.length; v++) op.push(parts1[v]);
            for (let v = 0; v < parts2.length; v++) op.push(parts2[v]);
            continue;
          }
          if (cfg.special === 'door' || cfg.special === 'doorOpen') {
            // 门板（高 1.8，闭合/打开两种朝向）
            const open = cfg.special === 'doorOpen';
            const parts = MC.meshBox(tiles, {
              x: wx + 0.5, y: y + 0.9, z: wz + 0.5,
              sx: open ? 0.19 : 0.94, sy: 1.8, sz: open ? 0.94 : 0.19,
              tint: [255, 255, 255], sky: sky, block: blk, shade: 255
            });
            for (let v = 0; v < parts.length; v++) op.push(parts[v]);
            continue;
          }
          if (cfg.special === 'wheat') {
            // 小麦：十字植物，高度随生长阶段变化，成熟变金黄
            const stage = cfg.stage || 0;
            const t = tiles.wheat;
            if (t) {
              const u = [t.u0, t.u1, t.u1, t.u0], v = [t.v1, t.v1, t.v0, t.v0];
              const hh = 0.35 + (stage / 7) * 0.6;
              const yTop = y + hh;
              const q1 = [[wx, y, wz], [wx + 1, yTop, wz], [wx + 1, yTop, wz + 1], [wx, y, wz + 1]];
              const q2 = [[wx + 1, y, wz], [wx, yTop, wz], [wx, yTop, wz + 1], [wx + 1, y, wz + 1]];
              const tintW = stage >= 7 ? [238, 200, 90] : tintCol;
              pushQuad(cut, q1.map(p => p[0]), q1.map(p => p[1]), q1.map(p => p[2]), u, v, sky, blk, 255, tintW, 0);
              pushQuad(cut, q2.map(p => p[0]), q2.map(p => p[1]), q2.map(p => p[2]), u, v, sky, blk, 255, tintW, 0);
            }
            continue;
          }

          if (cfg.special === 'bed') {
            // 床：木框 + 红色床垫 + 白色枕头（低矮家具）
            const wood = MC.meshBox(tiles, { x: wx + 0.5, y: y + 0.06, z: wz + 0.5, sx: 0.94, sy: 0.12, sz: 0.94, tint: [255, 255, 255], sky: sky, block: blk, shade: 255, faces: { 0: 'plank', 1: 'plank', 2: 'plank', 3: 'plank', 4: 'plank', 5: 'plank' } });
            const mat = MC.meshBox(tiles, { x: wx + 0.5, y: y + 0.24, z: wz + 0.5, sx: 0.9, sy: 0.24, sz: 0.9, tint: [255, 255, 255], sky: sky, block: blk, shade: 255, faces: { 0: 'bedBlanket', 1: 'bedBlanket', 2: 'bedBlanket', 3: 'bedBlanket', 4: 'bedBlanket', 5: 'bedBlanket' } });
            const pillow = MC.meshBox(tiles, { x: wx + 0.5, y: y + 0.33, z: wz + 0.78, sx: 0.82, sy: 0.16, sz: 0.3, tint: [255, 255, 255], sky: sky, block: blk, shade: 255, faces: { 0: 'woolWhite', 1: 'woolWhite', 2: 'woolWhite', 3: 'woolWhite', 4: 'woolWhite', 5: 'woolWhite' } });
            for (const p of [wood, mat, pillow]) for (let v = 0; v < p.length; v++) op.push(p[v]);
            continue;
          }

          if (cfg.special === 'fire') {
            // 火焰：两个交叉面 + 一个中心面（比火把大），发光
            const t = tiles.fire;
            if (t) {
              const u = [t.u0, t.u1, t.u1, t.u0], v = [t.v1, t.v1, t.v0, t.v0];
              const y0 = y + 0.06, y1 = y + 0.72;
              const q1 = [[wx + 0.5, y0, wz + 0.5], [wx + 0.5, y1, wz + 0.5], [wx + 0.5, y1, wz + 0.5], [wx + 0.5, y0, wz + 0.5]];
              const qA = [[wx + 0.5, y0, wz + 0.18], [wx + 0.5, y1, wz + 0.18], [wx + 0.5, y1, wz + 0.82], [wx + 0.5, y0, wz + 0.82]];
              const qB = [[wx + 0.18, y0, wz + 0.5], [wx + 0.18, y1, wz + 0.5], [wx + 0.82, y1, wz + 0.5], [wx + 0.82, y0, wz + 0.5]];
              pushQuad(cut, qA.map(p => p[0]), qA.map(p => p[1]), qA.map(p => p[2]), u, v, 15, 15, 255, [255, 255, 255], 0);
              pushQuad(cut, qB.map(p => p[0]), qB.map(p => p[1]), qB.map(p => p[2]), u, v, 15, 15, 255, [255, 255, 255], 0);
            }
            continue;
          }

          // 普通立方体
          for (let f = 0; f < 6; f++) {
            const d = DIRS[f];
            const nid = world.getBlock(wx + d[0], y + d[1], wz + d[2]);
            let visible;
            if (id === B.WATER) visible = nid !== B.WATER && !MC.isOpaque(nid);
            else if (id === B.LAVA) visible = nid !== B.LAVA && !MC.isOpaque(nid);
            else if (id === B.GLASS) visible = !MC.isOpaque(nid) && nid !== B.GLASS;
            else visible = !MC.isOpaque(nid);
            if (!visible) continue;

            const t = tiles[MC.getFaceTile(id, f)];
            if (!t) continue;
            const face = FACES[f];
            const useAO = cfg.opaque;      // 透明方块不做 AO
            const waterLower = (id === B.WATER && nid === B.AIR && f !== 1);

            const xs = [], ys = [], zs = [], us = [], vs = [];
            for (let c = 0; c < 4; c++) {
              const ca = c === 1 || c === 2 ? 1 : 0, cb = c === 2 || c === 3 ? 1 : 0;
              // 面的基准点：沿法线为正的轴偏移 1（底面在 y 而非 y-1）
              const bx = wx + (face.n[0] > 0 ? 1 : 0);
              const by = y + (face.n[1] > 0 ? 1 : 0);
              const bz = wz + (face.n[2] > 0 ? 1 : 0);
              let px = bx + face.A[0] * ca + face.B[0] * cb;
              let py = by + face.A[1] * ca + face.B[1] * cb;
              let pz = bz + face.A[2] * ca + face.B[2] * cb;
              if (waterLower && (f === 0 || cb === 1)) py -= 0.12;
              xs.push(px); ys.push(py); zs.push(pz);
              // UV：v0 对应贴图顶部 → cb=1(面上端) 取 v0
              us.push(ca ? t.u1 : t.u0);
              vs.push(cb ? t.v0 : t.v1);
            }

            let shade = face.shade;
            if (useAO) {
              const aoSum = [];
              for (let c = 0; c < 4; c++) {
                const ca = c === 1 || c === 2 ? 1 : 0, cb = c === 2 || c === 3 ? 1 : 0;
                const sa = ca ? 1 : -1, sb = cb ? 1 : -1;
                const s1 = world.getBlock(
                  wx + face.n[0] + face.A[0] * sa, y + face.n[1] + face.A[1] * sa, wz + face.n[2] + face.A[2] * sa);
                const s2 = world.getBlock(
                  wx + face.n[0] + face.B[0] * sb, y + face.n[1] + face.B[1] * sb, wz + face.n[2] + face.B[2] * sb);
                const c3 = world.getBlock(
                  wx + face.n[0] + face.A[0] * sa + face.B[0] * sb,
                  y + face.n[1] + face.A[1] * sa + face.B[1] * sb,
                  wz + face.n[2] + face.A[2] * sa + face.B[2] * sb);
                const o1 = MC.isOpaque(s1) ? 1 : 0, o2 = MC.isOpaque(s2) ? 1 : 0, o3 = MC.isOpaque(c3) ? 1 : 0;
                const ao = (o1 && o2) ? 0 : (3 - (o1 + o2 + o3));
                aoSum.push(ao);
              }
              // 每个顶点独立 shade：平滑 AO
              const shadeArr = aoSum.map(a => Math.round((a / 3) * face.shade * 255));
              const anim = 0;
              pushVert4(cutOrOp(op, cut, blend, id), xs, ys, zs, us, vs, ES, EB, shadeArr, tint, anim, id);
            } else {
              const shadeArr = [Math.round(face.shade * 255), Math.round(face.shade * 255), Math.round(face.shade * 255), Math.round(face.shade * 255)];
              const anim = (id === B.WATER) ? 1 : 0;
              pushVert4(cutOrOp(op, cut, blend, id), xs, ys, zs, us, vs, ES, EB, shadeArr, tint, anim, id);
            }
          }
        }
      }
    }

    return {
      opaque: new Float32Array(op),
      cutout: new Float32Array(cut),
      blend: new Float32Array(blend)
    };
  };

  // 根据方块类型选择缓冲
  function cutOrOp(op, cut, blend, id) {
    if (id === B.WATER || id === B.GLASS) return blend;
    if (id === B.LEAVES || id === B.BIRCH_LEAVES) return cut;
    return op;
  }

  function pushVert4(list, xs, ys, zs, us, vs, sky, block, shadeArr, tint, anim, id) {
    for (let c = 0; c < 4; c++) {
      list.push(xs[c], ys[c], zs[c], us[c], vs[c], sky, block, shadeArr[c], tint[0], tint[1], tint[2], anim);
    }
    list.push(xs[0], ys[0], zs[0], us[0], vs[0], sky, block, shadeArr[0], tint[0], tint[1], tint[2], anim);
    list.push(xs[2], ys[2], zs[2], us[2], vs[2], sky, block, shadeArr[2], tint[0], tint[1], tint[2], anim);
  }
})(typeof window !== 'undefined' ? window : globalThis);
