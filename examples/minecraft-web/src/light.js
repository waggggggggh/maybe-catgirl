/* ============================================================
   light.js — 光照：天空光（逐列）+ 方块光（火把/岩浆 BFS）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, W = MC.W, H = MC.H, D = MC.D, C = MC.CHUNK;

  MC.Light = {
    // 逐列计算天空光：顶层 15，空气每格 -1，水每格 -2，不透明方块阻断
    skyChunk(world, cx, cz) {
      const blocks = world.chunks[cz * MC.CXS + cx];
      let arr = world.skyL[cz * MC.CXS + cx];
      if (!arr) { arr = new Uint8Array(C * H * C); world.skyL[cz * MC.CXS + cx] = arr; }
      for (let lz = 0; lz < C; lz++) {
        for (let lx = 0; lx < C; lx++) {
          const off0 = lz * C + lx;
          // 找到该列最上层的不透明方块
          let top = -1;
          for (let y = H - 1; y >= 0; y--) {
            if (MC.isOpaque(blocks[y * C * C + off0])) { top = y; break; }
          }
          // 顶部及之上全为 15
          for (let y = H - 1; y > top; y--) arr[y * C * C + off0] = 15;
          if (top >= 0) arr[top * C * C + off0] = 15;
          // 向下衰减：空气 -1，水 -2
          let level = 15;
          for (let y = top - 1; y >= 0; y--) {
            const o = y * C * C + off0;
            const b = blocks[o];
            level = Math.max(0, level - (b === B.WATER ? 2 : 1));
            arr[o] = level;
          }
        }
      }
    },
    skyAll(world) {
      for (let cz = 0; cz < MC.CZS; cz++) for (let cx = 0; cx < MC.CXS; cx++) this.skyChunk(world, cx, cz);
    },

    // 以 (ex,ez) 为中心重算方块光（半径 R 的盒子，BFS 传播）
    blockRegion(world, ex, ez, R) {
      R = R || 17;
      const x0 = Math.max(0, ex - R), x1 = Math.min(W - 1, ex + R);
      const z0 = Math.max(0, ez - R), z1 = Math.min(D - 1, ez + R);
      const bw = x1 - x0 + 1, bd = z1 - z0 + 1;
      const n = bw * H * bd;
      if (!this._val || this._val.length < n) this._val = new Uint8Array(n);
      if (!this._q || this._q.length < n) this._q = new Int32Array(n);
      const val = this._val, q = this._q;
      val.fill(0);
      let head = 0, tail = 0;
      const local = (x, y, z) => (y * bd + (z - z0)) * bw + (x - x0);
      // 播种发光源（火把/岩浆），其余清零
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          for (let y = 0; y < H; y++) {
            const b = world.getBlock(x, y, z);
            const e = (MC.BLOCKS[b] && MC.BLOCKS[b].emit) || 0;
            if (e > 1) {
              val[local(x, y, z)] = e;
              q[tail++] = (y << 16) | (z << 8) | x;
            }
          }
        }
      }
      // BFS 传播（穿过空气/水，被不透明方块阻挡；水额外衰减）
      while (head < tail) {
        const p = q[head++];
        const px = p & 255, pz = (p >> 8) & 255, py = p >> 16;
        const l = val[local(px, py, pz)];
        if (l <= 1) continue;
        const candidates = [
          [px - 1, py, pz], [px + 1, py, pz],
          [px, py - 1, pz], [px, py + 1, pz],
          [px, py, pz - 1], [px, py, pz + 1]
        ];
        for (let k = 0; k < 6; k++) {
          const nx = candidates[k][0], ny = candidates[k][1], nz = candidates[k][2];
          if (nx < x0 || nx > x1 || nz < z0 || nz > z1 || ny < 0 || ny >= H) continue;
          const nb = world.getBlock(nx, ny, nz);
          if (MC.isOpaque(nb)) continue;
          const nl = l - (nb === B.WATER ? 2 : 1);
          if (nl < 1) continue;
          const li = local(nx, ny, nz);
          if (val[li] >= nl) continue;
          val[li] = nl;
          q[tail++] = (ny << 16) | (nz << 8) | nx;
        }
      }
      // 写回世界
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          for (let y = 0; y < H; y++) {
            world.setBlockLight(x, y, z, val[local(x, y, z)]);
          }
        }
      }
    },

    // 全图方块光重算（加载存档后使用）
    fullBlockLight(world) {
      for (let i = 0; i < world.blockL.length; i++) {
        if (world.blockL[i]) world.blockL[i].fill(0);
      }
      const done = new Set();
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          for (let y = 0; y < H; y++) {
            const b = world.getBlock(x, y, z);
            if ((MC.BLOCKS[b] && MC.BLOCKS[b].emit) > 0) {
              const key = (x >> 4) + ':' + (z >> 4);
              if (done.has(key)) continue;
              done.add(key);
              this.blockRegion(world, x, z);
            }
          }
        }
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
