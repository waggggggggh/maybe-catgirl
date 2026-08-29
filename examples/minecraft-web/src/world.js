/* ============================================================
   world.js — 世界数据与地形生成（纯逻辑，可被 Node 测试）
   地形：丘陵 + 山脉 + 海滩 + 海洋/湖泊 + 雪顶 + 洞穴 + 矿脉
         + 树木(橡树/白桦) + 花草 + 仙人掌
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, BL = MC.BLOCKS, W = MC.W, H = MC.H, D = MC.D, C = MC.CHUNK;

  MC.World = class World {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.chunks = new Array(MC.CXS * MC.CZS);
      this.skyL = new Array(MC.CXS * MC.CZS);
      this.blockL = new Array(MC.CXS * MC.CZS);
      this.heightMap = new Int16Array(W * D);
      this.genTime = 0;
    }
    chunkIndex(cx, cz) { return cz * MC.CXS + cx; }
    chunkOf(x, z) { return this.chunkIndex(Math.floor(x / C), Math.floor(z / C)); }
    idx3(x, y, z) { return x + W * (y + H * z); }
    inBounds(x, y, z) { return x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D; }
    getBlock(x, y, z) {
      if (!this.inBounds(x, y, z)) return B.AIR;
      const ch = this.chunks[this.chunkOf(x, z)];
      return ch ? ch[(y * C + (z & 15)) * C + (x & 15)] : B.AIR;
    }
    setBlock(x, y, z, t) {
      if (!this.inBounds(x, y, z)) return;
      const ch = this.chunks[this.chunkOf(x, z)];
      ch[(y * C + (z & 15)) * C + (x & 15)] = t;
    }
    skyLight(x, y, z) {
      if (!this.inBounds(x, y, z)) return 0;
      const ch = this.skyL[this.chunkOf(x, z)];
      return ch ? ch[(y * C + (z & 15)) * C + (x & 15)] : 0;
    }
    blockLight(x, y, z) {
      if (!this.inBounds(x, y, z)) return 0;
      const ch = this.blockL[this.chunkOf(x, z)];
      return ch ? ch[(y * C + (z & 15)) * C + (x & 15)] : 0;
    }
    setSkyLight(x, y, z, v) {
      if (!this.inBounds(x, y, z)) return;
      let ch = this.skyL[this.chunkOf(x, z)];
      if (!ch) { ch = new Uint8Array(C * H * C); this.skyL[this.chunkOf(x, z)] = ch; }
      ch[(y * C + (z & 15)) * C + (x & 15)] = v;
    }
    setBlockLight(x, y, z, v) {
      if (!this.inBounds(x, y, z)) return;
      let ch = this.blockL[this.chunkOf(x, z)];
      if (!ch) { ch = new Uint8Array(C * H * C); this.blockL[this.chunkOf(x, z)] = ch; }
      ch[(y * C + (z & 15)) * C + (x & 15)] = v;
    }
    surfaceY(x, z) { return this.heightMap[x + z * W]; }

    // 生态着色（草/树叶颜色随区域微变，更自然）
    getTint(x, z) {
      const k = MC.hash2i(x, z, this.seed ^ 0xdec0);
      // 4 种色调微差
      const i = (k * 4) | 0;
      const PAL = [
        [255, 255, 255], [246, 255, 240], [252, 255, 248], [238, 250, 244]
      ];
      return PAL[i];
    }

    // ---------------- 地形生成 ----------------
    generate() {
      const t0 = Date.now();
      const seed = this.seed;
      const n2c = new MC.VNoise2(seed);              // 大陆
      const n2h = new MC.VNoise2(seed ^ 0x9e3779b9); // 丘陵
      const n2m = new MC.VNoise2(seed ^ 0x85ebca6b); // 山脉遮罩
      const n2d = new MC.VNoise2(seed ^ 0x165667b1); // 山脉细节
      const n3 = new MC.VNoise3(seed ^ 0x27d4eb2d);  // 洞穴
      const WL = MC.WATER_LEVEL;

      // ---- 第一步：计算高度图 ----
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const cont = MC.fbm2(n2c, x * 0.0055, z * 0.0055, 4);
          const hills = MC.fbm2(n2h, x * 0.02 + 101, z * 0.02 + 77, 4);
          const mmask = MC.smoothstep(0.56, 0.72, MC.fbm2(n2m, x * 0.013 - 31, z * 0.013 + 53, 3));
          const mval = MC.fbm2(n2d, x * 0.05 + 7, z * 0.05 - 13, 4);
          let h = 10 + cont * 36 + hills * 8.5;
          h += mmask * (6 + mval * 24);
          h = Math.max(3, Math.min(H - 7, Math.floor(h)));
          this.heightMap[x + z * W] = h;
        }
      }
      // ---- 第二步：海滩平滑（近水的低地逐渐降到海平面+1，形成沙滩）----
      const hm = this.heightMap;
      for (let iter = 0; iter < 4; iter++) {
        for (let x = 1; x < W - 1; x++) {
          for (let z = 1; z < D - 1; z++) {
            const h = hm[x + z * W];
            if (h <= WL || h > WL + 5) continue;
            const n0 = hm[x - 1 + z * W], n1 = hm[x + 1 + z * W];
            const n2 = hm[x + (z - 1) * W], n3 = hm[x + (z + 1) * W];
            if (n0 <= WL || n1 <= WL || n2 <= WL || n3 <= WL) {
              hm[x + z * W] = WL + 1;
            }
          }
        }
      }

      // ---- 第三步：逐区块填充方块 ----
      for (let cz = 0; cz < MC.CZS; cz++) {
        for (let cx = 0; cx < MC.CXS; cx++) {
          const blocks = new Uint8Array(C * H * C);
          this.chunks[cz * MC.CXS + cx] = blocks;
          for (let lz = 0; lz < C; lz++) {
            const wz = cz * C + lz;
            for (let lx = 0; lx < C; lx++) {
              const wx = cx * C + lx;
              const h = this.heightMap[wx + wz * W];
              const beach = h <= WL + 3;
              const snowy = h >= MC.SNOW_LINE;
              for (let y = 0; y <= h; y++) {
                let t;
                if (y === 0) t = B.BEDROCK;
                else if (y < h - 3) t = B.STONE;
                else if (y < h - 1) t = beach ? B.SAND : B.DIRT;
                else t = beach ? B.SAND : (snowy ? B.SNOW : B.GRASS);
                if (y === h - 1 && snowy) t = B.GRASS; // 雪顶下保留草方块
                blocks[(y * C + lz) * C + lx] = t;
              }
            }
          }
        }
      }

      // ---- 第二步：矿脉（确定性簇状）----
      const veins = [
        { ore: B.COAL, count: 15, maxY: 64, size: 9, salt: 0x111 },
        { ore: B.IRON, count: 8, maxY: 54, size: 7, salt: 0x222 },
        { ore: B.GOLD, count: 4, maxY: 30, size: 6, salt: 0x333 },
        { ore: B.DIAMOND, count: 3, maxY: 15, size: 5, salt: 0x444 }
      ];
      for (let cz = 0; cz < MC.CZS; cz++) {
        for (let cx = 0; cx < MC.CXS; cx++) {
          for (const v of veins) {
            for (let n = 0; n < v.count; n++) {
              const hx = (MC.hash3i(cx * 16 + n * 7 + 1, cz, v.ore, seed ^ v.salt) * 16) | 0;
              const hz = (MC.hash3i(cx * 16 + n * 7 + 2, cz, v.ore, seed ^ v.salt) * 16) | 0;
              const hy = 2 + ((MC.hash3i(cx * 16 + n * 7 + 3, cz, v.ore, seed ^ v.salt) * (v.maxY - 3)) | 0);
              const wx0 = cx * 16, wz0 = cz * 16;
              if (hy >= this.heightMap[wx0 + hx + (wz0 + hz) * W] - 3) continue;
              let bx = hx, by = hy, bz = hz;
              for (let k = 0; k < v.size; k++) {
                const wx = wx0 + bx, wz = wz0 + bz;
                if (this.getBlock(wx, by, wz) === B.STONE) this.setBlock(wx, by, wz, v.ore);
                const d = MC.hash3i(bx + by * 13 + k * 7, bz, k, seed ^ v.salt ^ v.ore);
                const dir = (d * 6) | 0;
                const nx = bx + (dir === 0 ? 1 : dir === 1 ? -1 : 0);
                const ny = by + (dir === 2 ? 1 : dir === 3 ? -1 : 0);
                const nz = bz + (dir === 4 ? 1 : dir === 5 ? -1 : 0);
                if (nx < 1 || nx > 14 || nz < 1 || nz > 14 || ny < 1 || ny > H - 3) continue;
                bx = nx; by = ny; bz = nz;
              }
            }
          }
        }
      }

      // ---- 第三步：洞穴（3D 噪声 + 蠕虫隧道）----
      for (let cz = 0; cz < MC.CZS; cz++) {
        for (let cx = 0; cx < MC.CXS; cx++) {
          const blocks = this.chunks[cz * MC.CXS + cx];
          for (let lz = 0; lz < C; lz++) {
            const wz = cz * C + lz;
            for (let lx = 0; lx < C; lx++) {
              const wx = cx * C + lx;
              const h = this.heightMap[wx + wz * W];
              for (let y = 2; y < h - 2; y++) {
                const c1 = n3.noise(wx * 0.055, y * 0.09, wz * 0.055);
                const c2 = n3.noise(wx * 0.115 + 41, y * 0.12 + 17, wz * 0.115 + 89);
                const c = c1 * 0.7 + c2 * 0.45;
                const worm = Math.abs(n3.noise(wx * 0.085 + 9, y * 0.05 + 3, wz * 0.085 + 9) - 0.5) * 2;
                if (c > 0.55 || (y > 4 && worm < 0.05)) {
                  blocks[(y * C + lz) * C + lx] = B.AIR;
                }
              }
            }
          }
        }
      }

      // ---- 第四步：注水（海面以下全部填水，洞穴同样）----
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const h = this.heightMap[x + z * W];
          if (h >= WL) continue;
          for (let y = h + 1; y <= WL; y++) {
            if (this.getBlock(x, y, z) === B.AIR) this.setBlock(x, y, z, B.WATER);
          }
        }
      }

      // ---- 第五步：树木 / 花草 / 仙人掌（可跨区块写入）----
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const h = this.heightMap[x + z * W];
          const top = this.getBlock(x, h, z);
          const dsp = Math.hypot(x - W / 2, z - D / 2);
          if (top === B.GRASS) {
            const r = MC.hash2i(x, z, seed ^ 0x51ab);
            if (r < 0.02 && dsp > 7 && h < MC.SNOW_LINE - 2 && h > WL + 1) {
              this.plantTree(x, h, z);
            } else {
              const r2 = MC.hash2i(x, z, seed ^ 0x77f1);
              if (r2 < 0.05 && h > WL) {
                const kind = MC.hash2i(x, z, seed ^ 0x09af);
                const t = kind < 0.33 ? B.DANDELION : kind < 0.66 ? B.POPPY : B.TALLGRASS;
                this.setBlock(x, h + 1, z, t);
              }
            }
          } else if (top === B.SAND && h >= WL + 1) {
            if (MC.hash2i(x, z, seed ^ 0x3ad2) < 0.006) this.setBlock(x, h + 1, z, B.CACTUS);
          }
        }
      }
      this.genTime = Date.now() - t0;
    }

    plantTree(x, hy, z) {
      const birch = MC.hash2i(x, z, this.seed ^ 0xbcde) < 0.4;
      const log = birch ? B.BIRCH_LOG : B.LOG;
      const leaf = birch ? B.BIRCH_LEAVES : B.LEAVES;
      const trunk = 4 + ((MC.hash2i(x, z, this.seed ^ 0x77aa) * 3) | 0);
      for (let k = 1; k <= trunk; k++) this.setBlock(x, hy + k, z, log);
      const top = hy + trunk;
      for (let dy = -2; dy <= 1; dy++) {
        const r = (dy === 1 || dy === -2) ? 1 : 2;
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
            const yy = top + dy;
            if (this.getBlock(x + dx, yy, z + dz) === B.AIR) {
              this.setBlock(x + dx, yy, z + dz, leaf);
            }
          }
        }
      }
    }

    // 寻找出生点：离世界中心最近的陆地
    findSpawn() {
      const cx = W / 2, cz = D / 2;
      let best = null, bestD = 1e9;
      for (let x = 8; x < W - 8; x += 2) {
        for (let z = 8; z < D - 8; z += 2) {
          const h = this.heightMap[x + z * W];
          if (h >= MC.WATER_LEVEL + 1 && h < MC.SNOW_LINE) {
            const d = (x - cx) * (x - cx) + (z - cz) * (z - cz);
            if (d < bestD) { bestD = d; best = [x, z, h]; }
          }
        }
      }
      if (!best) best = [cx, cz, MC.WATER_LEVEL + 2];
      return { x: best[0] + 0.5, y: best[2] + 1, z: best[1] + 0.5 };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
