/* ============================================================
   textures.js — 程序化生成 16×16 贴图图集 + 云贴图（仅浏览器）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  if (typeof document === 'undefined') return;

  MC.Textures = {
    build(gl) {
      const S = MC.ATLAS_SIZE, T = MC.TILE_SIZE, PER = S / T;
      const canvas = document.createElement('canvas');
      canvas.width = S; canvas.height = S;
      const ctx = canvas.getContext('2d');

      function px(x, y, r, g, b, a) {
        ctx.fillStyle = 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (a === undefined ? 1 : a) + ')';
        ctx.fillRect(x, y, 1, 1);
      }
      function fill(ox, oy, w, h, r, g, b, a) {
        ctx.fillStyle = 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (a === undefined ? 1 : a) + ')';
        ctx.fillRect(ox, oy, w, h);
      }
      function noiseFill(ox, oy, size, base, amp, rnd, alpha) {
        for (let j = 0; j < size; j++) {
          for (let i = 0; i < size; i++) {
            const n = rnd();
            px(ox + i, oy + j,
              base[0] + (n - 0.5) * amp[0],
              base[1] + (n - 0.5) * amp[1],
              base[2] + (n - 0.5) * amp[2], alpha);
          }
        }
      }
      function blobs(ox, oy, n, r, g, b, sizeMax, rnd, alpha) {
        for (let k = 0; k < n; k++) {
          const bx = ox + (rnd() * 16) | 0, by = oy + (rnd() * 16) | 0;
          const s = 1 + (rnd() * sizeMax) | 0;
          fill(bx, by, s, s, r, g, b, alpha === undefined ? 1 : alpha);
        }
      }
      function stoneBase(ox, oy, rnd) {
        noiseFill(ox, oy, 16, [127, 127, 127], [26, 26, 26], rnd);
        blobs(ox, oy, 8, 105, 105, 105, 2, rnd, 0.5);
        blobs(ox, oy, 7, 150, 150, 150, 2, rnd, 0.45);
      }
      function rings(ox, oy, base, ring) {
        noiseFill(ox, oy, 16, base, [16, 14, 10], MC.mulberry32(ox * 3 + oy));
        for (let r = 1; r <= 5; r++) {
          ctx.strokeStyle = 'rgba(' + ring[0] + ',' + ring[1] + ',' + ring[2] + ',0.85)';
          ctx.strokeRect(ox + r - 0.5, oy + r - 0.5, 16 - r * 2 + 1, 16 - r * 2 + 1);
        }
        fill(ox + 7, oy + 7, 2, 2, ring[0], ring[1], ring[2], 0.9);
      }
      function flowerHead(ox, oy, petal, center) {
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2;
          const fx = ox + 7.5 + Math.cos(a) * 2.2, fy = oy + 6.5 + Math.sin(a) * 2.2;
          ctx.fillStyle = 'rgba(' + petal[0] + ',' + petal[1] + ',' + petal[2] + ',1)';
          ctx.fillRect(fx - 1, fy - 1, 3, 3);
        }
        fill(ox + 7, oy + 6, 2, 2, center[0], center[1], center[2]);
        // 花茎
        fill(ox + 7, oy + 8, 1, 8, 52, 120, 40);
      }

      const draws = {
        grassTop: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [103, 165, 66], [34, 30, 22], r);
          blobs(ox, oy, 10, 78, 132, 50, 1, r, 0.8);
        },
        grassSide: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [134, 96, 67], [30, 22, 16], r);
          for (let j = 0; j < 4; j++) {
            for (let i = 0; i < 16; i++) {
              const n = r();
              px(ox + i, oy + j, 103 + (n - 0.5) * 34, 165 + (n - 0.5) * 30, 66 + (n - 0.5) * 22);
            }
          }
          for (let i = 0; i < 16; i++) {
            if (r() < 0.55) px(ox + i, oy + 4, 103 + (r() - 0.5) * 34, 150 + (r() - 0.5) * 30, 60 + (r() - 0.5) * 22);
          }
        },
        dirt: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [134, 96, 67], [30, 22, 16], r);
          blobs(ox, oy, 7, 96, 66, 46, 1, r, 0.8);
          blobs(ox, oy, 4, 160, 122, 88, 1, r, 0.7);
        },
        stone: (ox, oy, r) => stoneBase(ox, oy, r),
        sand: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [219, 207, 163], [22, 20, 16], r);
          blobs(ox, oy, 6, 238, 228, 190, 1, r, 0.7);
          blobs(ox, oy, 5, 198, 186, 144, 1, r, 0.6);
        },
        water: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [44, 98, 210], [26, 30, 26], r, 0.62);
          for (let k = 0; k < 7; k++) {
            const wy = oy + (r() * 15) | 0, wx = ox + (r() * 12) | 0;
            fill(wx, wy, 1 + ((r() * 4) | 0), 1, 74, 130, 238, 0.35);
          }
        },
        bedrock: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [58, 58, 58], [46, 46, 46], r);
          blobs(ox, oy, 12, 20, 20, 20, 3, r, 0.9);
          blobs(ox, oy, 10, 105, 105, 105, 2, r, 0.8);
        },
        logSide: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [100, 76, 46], [26, 20, 13], r);
          for (let i = 0; i < 16; i++) {
            if (r() < 0.35) fill(ox + i, oy, 1, 16, 68 + (r() * 18) | 0, 50 + (r() * 14) | 0, 30 + (r() * 10) | 0, 0.8);
          }
        },
        logTop: (ox, oy, r) => rings(ox, oy, [168, 134, 84], [128, 96, 52]),
        leaves: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [52, 118, 40], [26, 26, 20], r);
          blobs(ox, oy, 8, 36, 86, 28, 1, r, 0.85);
          for (let k = 0; k < 26; k++) {
            const hx = ox + (r() * 16) | 0, hy = oy + (r() * 16) | 0;
            ctx.clearRect(hx, hy, 1, 1); // 镂空
          }
        },
        plank: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [178, 139, 79], [20, 16, 12], r);
          for (let row = 0; row < 4; row++) {
            const y = oy + row * 4;
            fill(ox, y + 3, 16, 1, 110, 80, 45, 0.85);
            const joint = ((row * 5) % 16) + (r() * 4 | 0) - 2;
            fill(ox + ((joint + 16) % 16), y, 1, 3, 120, 88, 50, 0.8);
            fill(ox + 2, y + 2, 1, 1, 90, 64, 36, 0.9);
            fill(ox + 13, y + 2, 1, 1, 90, 64, 36, 0.9);
          }
        },
        cobble: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [122, 122, 122], [22, 22, 22], r);
          for (let j = 0; j < 3; j++) {
            for (let i = 0; i < 4; i++) {
              const c = 105 + (r() * 45) | 0;
              ctx.fillStyle = 'rgb(' + c + ',' + c + ',' + c + ')';
              ctx.fillRect(ox + i * 4 + 0.5, oy + j * 5 + 0.5, 3.5, 4.5);
              ctx.strokeStyle = 'rgba(75,75,75,0.9)';
              ctx.strokeRect(ox + i * 4 + 0.5, oy + j * 5 + 0.5, 3.5, 4.5);
              fill(ox + i * 4 + 1, oy + j * 5 + 1, 2, 1, Math.min(255, c + 35), Math.min(255, c + 35), Math.min(255, c + 35), 0.6);
            }
          }
        },
        glass: (ox, oy, r) => {
          ctx.strokeStyle = 'rgba(205,222,235,0.95)';
          ctx.lineWidth = 1;
          ctx.strokeRect(ox + 0.5, oy + 0.5, 15, 15);
          fill(ox + 1, oy + 1, 14, 14, 205, 222, 235, 0.16);
          for (let k = 0; k < 3; k++) {
            const gx = ox + 2 + (r() * 10) | 0, gy = oy + 2 + (r() * 10) | 0;
            fill(gx, gy, 2, 1, 255, 255, 255, 0.3);
          }
        },
        coal: (ox, oy, r) => { stoneBase(ox, oy, r); blobs(ox, oy, 7, 25, 25, 25, 2, r); },
        iron: (ox, oy, r) => { stoneBase(ox, oy, r); blobs(ox, oy, 7, 216, 175, 147, 2, r); },
        gold: (ox, oy, r) => { stoneBase(ox, oy, r); blobs(ox, oy, 7, 247, 226, 106, 2, r); },
        diamond: (ox, oy, r) => { stoneBase(ox, oy, r); blobs(ox, oy, 7, 86, 229, 221, 2, r); },
        snow: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [240, 246, 250], [12, 14, 16], r);
          blobs(ox, oy, 5, 214, 226, 238, 2, r, 0.7);
        },
        dandelion: (ox, oy, r) => {
          for (let k = 0; k < 8; k++) {
            const fx = ox + 7.5 + Math.cos(k * Math.PI / 4) * 2.1, fy = oy + 5.5 + Math.sin(k * Math.PI / 4) * 2.1;
            fill(fx | 0, fy | 0, 2, 2, 250, 220, 60);
          }
          fill(ox + 7, oy + 5, 2, 2, 255, 245, 140);
          fill(ox + 7, oy + 7, 1, 9, 52, 120, 40);
          fill(ox + 7, oy + 12, 3, 1, 52, 120, 40);
        },
        poppy: (ox, oy, r) => flowerHead(ox, oy, [205, 32, 40], [70, 25, 25]),
        tallgrass: (ox, oy, r) => {
          const blades = [[3, 6], [6, 9], [9, 7], [11, 10], [13, 6]];
          for (const b of blades) {
            fill(ox + b[0], oy + 16 - b[1], 1, b[1], 60 + (r() * 25) | 0, 132 + (r() * 25) | 0, 46 + (r() * 20) | 0);
            if (r() < 0.5) fill(ox + b[0] + 1, oy + 16 - Math.max(1, b[1] - 2), 1, Math.max(1, b[1] - 2), 70, 140, 52, 0.9);
          }
        },
        cactus: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [72, 124, 50], [18, 18, 14], r);
          for (let i = 3; i < 16; i += 4) fill(ox + i, oy, 1, 16, 50, 95, 36, 0.85);
          for (let i = 0; i < 16; i += 4) fill(ox + i, oy, 1, 16, 100, 160, 70, 0.5);
          for (const y of [4, 8, 12]) fill(ox, oy + y, 16, 1, 40, 80, 28, 0.35);
        },
        gravel: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [127, 116, 104], [32, 30, 28], r);
          for (let k = 0; k < 40; k++) {
            const c = r();
            const v = c < 0.5 ? [88, 82, 74] : c < 0.8 ? [150, 140, 128] : [58, 54, 48];
            fill(ox + (r() * 16) | 0, oy + (r() * 16) | 0, 1, 1, v[0], v[1], v[2]);
          }
        },
        birchLogSide: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [216, 212, 199], [14, 14, 12], r);
          for (let k = 0; k < 12; k++) {
            fill(ox + (r() * 15) | 0, oy + (r() * 14) | 0, 1 + (r() * 2) | 0, 1, 60, 58, 52, 0.8);
          }
        },
        birchLogTop: (ox, oy, r) => rings(ox, oy, [232, 228, 214], [168, 162, 148]),
        birchLeaves: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [124, 168, 74], [24, 24, 18], r);
          blobs(ox, oy, 7, 100, 142, 58, 1, r, 0.85);
          for (let k = 0; k < 22; k++) {
            ctx.clearRect(ox + (r() * 16) | 0, oy + (r() * 16) | 0, 1, 1);
          }
        },
        torchStick: (ox, oy, r) => {
          fill(ox + 6, oy + 6, 4, 10, 120, 86, 48);
          fill(ox + 7, oy + 6, 2, 10, 148, 110, 64);
          fill(ox + 6, oy + 6, 1, 10, 92, 66, 36);
        },
        torchFlame: (ox, oy, r) => {
          const rows = [[4, 2], [4, 3], [4, 4], [4, 5], [4, 5], [3, 4], [2, 3], [1, 2]];
          for (let k = 0; k < rows.length; k++) {
            const half = rows[k][0], yy = 2 + k, len = rows[k][1];
            fill(ox + 8 - half, oy + yy, half * 2, len, 255, 150, 30, 0.95);
          }
          const rows2 = [[3, 2], [3, 3], [3, 4], [2, 3], [1, 2], [1, 1]];
          for (let k = 0; k < rows2.length; k++) {
            const half = rows2[k][0], yy = 3 + k, len = rows2[k][1];
            fill(ox + 8 - half, oy + yy, half * 2, len, 255, 230, 90);
          }
          fill(ox + 7, oy + 3, 2, 2, 255, 252, 200);
        },
        lava: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [190, 80, 10], [34, 22, 10], r);
          blobs(ox, oy, 8, 255, 190, 60, 2, r, 0.95);
          blobs(ox, oy, 6, 255, 110, 20, 1, r, 0.9);
        },
        azure: (ox, oy, r) => flowerHead(ox, oy, [120, 180, 255], [240, 220, 90]),
        brick: (ox, oy, r) => {
          fill(ox, oy, 16, 16, 190, 190, 190);
          for (let row = 0; row < 4; row++) {
            const off = row % 2 === 0 ? 0 : 2;
            for (let i = -1; i < 4; i++) {
              const bx = ox + i * 4 + off;
              for (let j = 0; j < 3; j++) {
                for (let k = 0; k < 4; k++) {
                  const n = r();
                  px(Math.min(ox + 15, bx + k), oy + row * 4 + j,
                    158 + (n - 0.5) * 16, 84 + (n - 0.5) * 10, 60 + (n - 0.5) * 10);
                }
              }
            }
            fill(ox, oy + row * 4 + 3, 16, 1, 200, 200, 200);
          }
        },
        bookshelf: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [178, 139, 79], [18, 14, 10], r);
          for (const rowY of [1, 9]) {
            fill(ox + 1, oy + rowY, 14, 6, 70, 50, 30);
            const colors = [[170, 60, 50], [60, 110, 170], [60, 150, 80], [200, 170, 90], [150, 80, 160], [80, 150, 150]];
            let x = 2;
            while (x < 14) {
              const w = 1 + (r() * 2) | 0;
              const c = colors[(r() * colors.length) | 0];
              fill(ox + x, oy + rowY, w, 6, c[0], c[1], c[2]);
              fill(ox + x, oy + rowY + 5, w, 1, 45, 32, 20, 0.8);
              x += w + 1;
            }
          }
          fill(ox, oy + 8, 16, 1, 110, 80, 45);
        },
        craftTable: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [178, 139, 79], [18, 14, 10], r);
          ctx.strokeStyle = 'rgba(120,88,50,0.95)';
          ctx.strokeRect(ox + 2.5, oy + 2.5, 11, 11);
          ctx.strokeRect(ox + 4.5, oy + 4.5, 7, 7);
          fill(ox + 5, oy + 5, 1, 1, 90, 64, 36);
          fill(ox + 10, oy + 5, 1, 1, 90, 64, 36);
          fill(ox + 5, oy + 10, 1, 1, 90, 64, 36);
          fill(ox + 10, oy + 10, 1, 1, 90, 64, 36);
        },
        craftTableSide: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [172, 134, 76], [16, 12, 8], r);
          fill(ox, oy + 3, 16, 1, 120, 88, 50, 0.8);
          fill(ox, oy + 12, 16, 1, 120, 88, 50, 0.8);
          fill(ox + 4, oy + 7, 8, 1, 110, 80, 45, 0.7);
        },
        mob: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [232, 232, 232], [18, 18, 18], r);
        },
        creeperFace: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [74, 165, 66], [20, 22, 18], r);
          fill(ox + 4, oy + 4, 2, 2, 20, 20, 20);
          fill(ox + 10, oy + 4, 2, 2, 20, 20, 20);
          fill(ox + 6, oy + 9, 4, 1, 20, 20, 20);
          fill(ox + 6, oy + 12, 1, 2, 20, 20, 20);
          fill(ox + 9, oy + 12, 1, 2, 20, 20, 20);
        },
        woodPick: (ox, oy, r) => itemTool(ox, oy, [140, 100, 60], 'pick', r),
        woodAxe: (ox, oy, r) => itemTool(ox, oy, [140, 100, 60], 'axe', r),
        woodShovel: (ox, oy, r) => itemTool(ox, oy, [140, 100, 60], 'shovel', r),
        woodSword: (ox, oy, r) => itemTool(ox, oy, [140, 100, 60], 'sword', r),
        stonePick: (ox, oy, r) => itemTool(ox, oy, [150, 150, 150], 'pick', r),
        stoneAxe: (ox, oy, r) => itemTool(ox, oy, [150, 150, 150], 'axe', r),
        stoneShovel: (ox, oy, r) => itemTool(ox, oy, [150, 150, 150], 'shovel', r),
        stoneSword: (ox, oy, r) => itemTool(ox, oy, [150, 150, 150], 'sword', r),
        porkchop: (ox, oy, r) => {
          fill(ox + 4, oy + 4, 8, 8, 232, 140, 150);
          blobs(ox + 4, oy + 4, 6, 200, 110, 120, 1, r, 0.9);
          fill(ox + 4, oy + 5, 8, 2, 245, 170, 175, 0.9);
          fill(ox + 10, oy + 6, 3, 2, 235, 240, 235, 0.9);
        },
        coalItem: (ox, oy, r) => {
          for (let k = 0; k < 6; k++) {
            fill(ox + 2 + (r() * 10) | 0, oy + 2 + (r() * 10) | 0, 2 + (r() * 3) | 0, 2 + (r() * 3) | 0, 30, 30, 32);
          }
          blobs(ox + 2, oy + 2, 4, 60, 60, 66, 2, r, 0.8);
        },
        stick: (ox, oy, r) => {
          fill(ox + 6, oy + 2, 3, 12, 150, 116, 76);
          fill(ox + 7, oy + 2, 1, 12, 180, 142, 96);
          fill(ox + 6, oy + 2, 1, 12, 110, 84, 54);
        },
        furnaceTop: (ox, oy, r) => {
          stoneBase(ox, oy, r);
          ctx.strokeStyle = 'rgba(90,90,90,0.9)';
          ctx.strokeRect(ox + 2.5, oy + 2.5, 11, 11);
        },
        furnaceSide: (ox, oy, r) => {
          stoneBase(ox, oy, r);
          fill(ox + 5, oy + 4, 6, 7, 30, 30, 32);
          fill(ox + 6, oy + 5, 4, 5, 80, 40, 10, 0.9);
          blobs(ox + 6, oy + 6, 3, 255, 120, 30, 1, r, 0.8);
        },
        woolWhite: (ox, oy, r) => woolTile(ox, oy, [232, 232, 228], r),
        woolRed: (ox, oy, r) => woolTile(ox, oy, [198, 62, 58], r),
        woolOrange: (ox, oy, r) => woolTile(ox, oy, [228, 140, 50], r),
        woolYellow: (ox, oy, r) => woolTile(ox, oy, [232, 214, 66], r),
        woolGreen: (ox, oy, r) => woolTile(ox, oy, [94, 168, 60], r),
        woolBlue: (ox, oy, r) => woolTile(ox, oy, [70, 110, 200], r),
        woolPurple: (ox, oy, r) => woolTile(ox, oy, [158, 84, 190], r),
        tntTop: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [204, 60, 40], [24, 16, 12], r);
          ctx.strokeStyle = 'rgba(120,25,15,0.9)';
          ctx.strokeRect(ox + 2.5, oy + 2.5, 11, 11);
          fill(ox + 6, oy + 6, 4, 4, 235, 235, 230, 0.9);
        },
        tntSide: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [206, 62, 42], [24, 16, 12], r);
          fill(ox + 2, oy + 7, 12, 3, 232, 230, 222);
          fill(ox + 3, oy + 8, 2, 2, 30, 30, 32);   // T
          fill(ox + 5, oy + 7, 1, 2, 30, 30, 32);
          fill(ox + 7, oy + 8, 2, 2, 30, 30, 32);   // N
          fill(ox + 8, oy + 7, 1, 3, 30, 30, 32);
          fill(ox + 10, oy + 8, 2, 1, 30, 30, 32);  // T
          fill(ox + 10, oy + 9, 1, 1, 30, 30, 32);
        },
        sapling: (ox, oy, r) => {
          fill(ox + 7, oy + 8, 2, 7, 110, 84, 54);
          fill(ox + 5, oy + 4, 2, 2, 74, 140, 50);
          fill(ox + 9, oy + 6, 2, 2, 60, 122, 42);
          fill(ox + 6, oy + 2, 2, 2, 90, 160, 58);
          fill(ox + 10, oy + 9, 2, 2, 60, 122, 42);
        },
        fence: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [178, 139, 79], [18, 14, 10], r);
          for (let y = 0; y < 16; y += 5) fill(ox, oy + y, 16, 1, 110, 80, 45, 0.8);
          fill(ox + 7, oy, 2, 16, 150, 116, 76, 0.9);
        },
        door: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [172, 134, 76], [16, 12, 8], r);
          for (let y = 0; y < 16; y += 5) fill(ox, oy + y, 16, 1, 120, 88, 50, 0.75);
          fill(ox + 11, oy + 6, 2, 3, 200, 170, 110);
          fill(ox + 12, oy + 7, 1, 1, 110, 80, 45);
        },
        ironPick: (ox, oy, r) => itemTool(ox, oy, [210, 210, 214], 'pick', r),
        ironAxe: (ox, oy, r) => itemTool(ox, oy, [210, 210, 214], 'axe', r),
        ironShovel: (ox, oy, r) => itemTool(ox, oy, [210, 210, 214], 'shovel', r),
        ironSword: (ox, oy, r) => itemTool(ox, oy, [210, 210, 214], 'sword', r),
        ironIngot: (ox, oy, r) => ingotTile(ox, oy, [214, 214, 220], r),
        goldIngot: (ox, oy, r) => ingotTile(ox, oy, [248, 216, 90], r),
        cookedPork: (ox, oy, r) => {
          fill(ox + 4, oy + 4, 8, 8, 168, 104, 66);
          blobs(ox + 4, oy + 4, 6, 140, 84, 52, 1, r, 0.9);
          fill(ox + 4, oy + 4, 8, 2, 190, 126, 82, 0.9);
          fill(ox + 10, oy + 5, 3, 2, 226, 214, 190, 0.9);
        },
        gunpowder: (ox, oy, r) => {
          for (let k = 0; k < 14; k++) {
            const c = r();
            fill(ox + 1 + (r() * 13) | 0, oy + 1 + (r() * 13) | 0, 1 + (r() * 2) | 0, 1 + (r() * 2) | 0,
              c < 0.5 ? 90 : c < 0.8 ? 130 : 60, 90, 96);
          }
        },
        bone: (ox, oy, r) => {
          fill(ox + 3, oy + 4, 3, 5, 228, 228, 220);
          fill(ox + 5, oy + 2, 4, 3, 228, 228, 220);
          fill(ox + 6, oy + 5, 2, 6, 228, 228, 220);
          fill(ox + 8, oy + 9, 4, 2, 228, 228, 220);
          fill(ox + 9, oy + 11, 2, 2, 228, 228, 220);
          fill(ox + 3, oy + 3, 3, 2, 214, 214, 206);
          fill(ox + 7, oy + 8, 4, 2, 214, 214, 206);
          fill(ox + 9, oy + 12, 2, 2, 214, 214, 206);
          fill(ox + 3, oy + 8, 3, 2, 214, 214, 206);
        },
        bonemeal: (ox, oy, r) => {
          for (let k = 0; k < 16; k++) {
            fill(ox + 1 + (r() * 13) | 0, oy + 1 + (r() * 13) | 0, 1 + (r() * 2) | 0, 1 + (r() * 2) | 0, 235, 235, 228);
          }
        },
        farmland: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [104, 72, 48], [18, 14, 10], r);
          for (let y = 1; y < 16; y += 3) fill(ox, oy + y, 16, 1, 82, 56, 38, 0.85);
        },
        wheat: (ox, oy, r) => {
          fill(ox + 7, oy + 4, 2, 11, 150, 128, 70);
          fill(ox + 8, oy + 4, 1, 11, 178, 150, 88);
          for (let k = 0; k < 6; k++) {
            const yy = oy + 3 + k * 2;
            fill(ox + 4 + (k % 2) * 6, yy, 2, 2, 200, 178, 96);
            fill(ox + 6 + (k % 2) * 2, yy + 1, 2, 1, 226, 202, 110);
          }
        },
        string: (ox, oy, r) => {
          for (let k = 0; k < 5; k++) {
            const x0 = ox + 2 + (r() * 10) | 0, y0 = oy + 2 + (r() * 10) | 0;
            ctx.strokeStyle = 'rgba(235,235,235,0.9)';
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(x0 + 3 + r() * 4, y0 - 2, x0 + 6 + r() * 4, y0 + 2);
            ctx.stroke();
          }
        },
        seeds: (ox, oy, r) => {
          for (let k = 0; k < 7; k++) {
            fill(ox + 2 + (r() * 12) | 0, oy + 2 + (r() * 12) | 0, 1, 2, 200 + (r() * 30) | 0, 178 + (r() * 20) | 0, 96);
          }
        },
        wheatItem: (ox, oy, r) => {
          fill(ox + 7, oy + 3, 2, 10, 150, 128, 70);
          for (let k = 0; k < 4; k++) {
            const yy = oy + 2 + k * 3;
            fill(ox + 3 + (k % 2) * 7, yy, 3, 2, 226, 202, 110);
            fill(ox + 7, yy + 1, 2, 1, 226, 202, 110);
          }
        },
        bread: (ox, oy, r) => {
          fill(ox + 3, oy + 4, 10, 7, 210, 156, 88);
          blobs(ox + 3, oy + 4, 8, 176, 126, 66, 1, r, 0.9);
          fill(ox + 3, oy + 4, 10, 2, 232, 180, 108, 0.9);
          for (let k = 0; k < 3; k++) {
            fill(ox + 4 + (r() * 7) | 0, oy + 5 + (r() * 4) | 0, 1, 1, 160, 112, 60, 0.8);
          }
        },
        bow: (ox, oy, r) => {
          ctx.strokeStyle = 'rgba(150,116,76,1)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(ox + 8, oy + 8, 5, -1.2, 1.2);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(235,235,235,0.9)';
          ctx.beginPath();
          ctx.moveTo(ox + 12.5, oy + 3.5);
          ctx.lineTo(ox + 12.5, oy + 12.5);
          ctx.stroke();
          fill(ox + 6, oy + 5, 1, 1, 130, 100, 66);
          fill(ox + 9, oy + 5, 1, 1, 130, 100, 66);
        },
        arrowItem: (ox, oy, r) => {
          fill(ox + 7, oy + 2, 1, 10, 150, 116, 76);
          fill(ox + 4, oy + 11, 3, 3, 220, 220, 216);
          fill(ox + 3, oy + 12, 1, 1, 220, 220, 216);
          fill(ox + 8, oy + 12, 1, 1, 220, 220, 216);
          fill(ox + 7, oy + 1, 1, 1, 210, 210, 214);
        },
        bucket: (ox, oy, r) => {
          ctx.strokeStyle = 'rgba(110,110,116,1)';
          ctx.lineWidth = 1;
          ctx.strokeRect(ox + 3.5, oy + 5.5, 9, 7);
          ctx.strokeRect(ox + 3.5, oy + 4.5, 9, 1);
          ctx.beginPath();
          ctx.arc(ox + 8, oy + 4.5, 3, Math.PI, 0);
          ctx.stroke();
          fill(ox + 4, oy + 6, 8, 1, 160, 160, 168, 0.6);
        },
        waterBucket: (ox, oy, r) => {
          ctx.strokeStyle = 'rgba(110,110,116,1)';
          ctx.lineWidth = 1;
          ctx.strokeRect(ox + 3.5, oy + 5.5, 9, 7);
          ctx.strokeRect(ox + 3.5, oy + 4.5, 9, 1);
          ctx.beginPath();
          ctx.arc(ox + 8, oy + 4.5, 3, Math.PI, 0);
          ctx.stroke();
          fill(ox + 4, oy + 6, 8, 6, 60, 110, 220, 0.9);
        },
        lavaBucket: (ox, oy, r) => {
          ctx.strokeStyle = 'rgba(110,110,116,1)';
          ctx.lineWidth = 1;
          ctx.strokeRect(ox + 3.5, oy + 5.5, 9, 7);
          ctx.strokeRect(ox + 3.5, oy + 4.5, 9, 1);
          ctx.beginPath();
          ctx.arc(ox + 8, oy + 4.5, 3, Math.PI, 0);
          ctx.stroke();
          fill(ox + 4, oy + 6, 8, 6, 220, 90, 20, 0.95);
          blobs(ox + 4, oy + 6, 4, 255, 190, 60, 1, r, 0.9);
        },
        woodHoe: (ox, oy, r) => itemTool(ox, oy, [140, 100, 60], 'hoe', r),
        stoneHoe: (ox, oy, r) => itemTool(ox, oy, [150, 150, 150], 'hoe', r),
        ironHoe: (ox, oy, r) => itemTool(ox, oy, [210, 210, 214], 'hoe', r),
        bed: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [190, 60, 50], [18, 12, 10], r);
          fill(ox + 1, oy + 1, 14, 8, 200, 70, 58, 0.9);
          fill(ox + 1, oy + 1, 14, 3, 226, 90, 74, 0.9);
          fill(ox + 1, oy + 10, 14, 5, 236, 236, 230);
          fill(ox + 1, oy + 10, 14, 1, 214, 214, 206);
        },
        bedBlanket: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [196, 62, 52], [18, 12, 10], r);
          for (let y = 0; y < 16; y += 4) fill(ox, oy + y, 16, 1, 168, 50, 42, 0.7);
        },
        leather: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [168, 116, 76], [22, 16, 12], r);
          blobs(ox, oy, 6, 140, 94, 60, 1, r, 0.8);
          fill(ox + 2, oy + 2, 12, 1, 190, 136, 92, 0.7);
        },
        beef: (ox, oy, r) => {
          fill(ox + 4, oy + 4, 8, 8, 176, 60, 60);
          blobs(ox + 4, oy + 4, 5, 140, 46, 46, 1, r, 0.9);
          fill(ox + 4, oy + 5, 8, 2, 235, 220, 210, 0.8);
        },
        cookedBeef: (ox, oy, r) => {
          fill(ox + 4, oy + 4, 8, 8, 130, 84, 52);
          blobs(ox + 4, oy + 4, 6, 104, 64, 38, 1, r, 0.9);
          fill(ox + 4, oy + 4, 8, 2, 158, 106, 66, 0.9);
        },
        leatherHelmet: (ox, oy, r) => armorIcon(ox, oy, [168, 116, 76], 'helmet', r),
        leatherChest: (ox, oy, r) => armorIcon(ox, oy, [168, 116, 76], 'chest', r),
        leatherLegs: (ox, oy, r) => armorIcon(ox, oy, [168, 116, 76], 'leggings', r),
        leatherBoots: (ox, oy, r) => armorIcon(ox, oy, [168, 116, 76], 'boots', r),
        ironHelmet: (ox, oy, r) => armorIcon(ox, oy, [205, 205, 210], 'helmet', r),
        ironChest: (ox, oy, r) => armorIcon(ox, oy, [205, 205, 210], 'chest', r),
        ironLegs: (ox, oy, r) => armorIcon(ox, oy, [205, 205, 210], 'leggings', r),
        ironBoots: (ox, oy, r) => armorIcon(ox, oy, [205, 205, 210], 'boots', r),
        fishingRod: (ox, oy, r) => {
          fill(ox + 6, oy + 2, 2, 12, 150, 116, 76);
          fill(ox + 7, oy + 2, 1, 12, 180, 142, 96);
          ctx.strokeStyle = 'rgba(235,235,235,0.85)';
          ctx.beginPath();
          ctx.moveTo(ox + 8, oy + 2);
          ctx.quadraticCurveTo(ox + 13, oy + 6, ox + 8, oy + 13);
          ctx.stroke();
          fill(ox + 7, oy + 13, 2, 2, 190, 60, 50);
        },
        fish: (ox, oy, r) => {
          fill(ox + 3, oy + 6, 10, 4, 150, 130, 96);
          fill(ox + 12, oy + 7, 3, 2, 150, 130, 96);
          fill(ox + 2, oy + 7, 2, 2, 150, 130, 96);
          fill(ox + 7, oy + 5, 1, 1, 90, 90, 96);
          fill(ox + 2, oy + 5, 2, 1, 130, 112, 82);
        },
        cookedFish: (ox, oy, r) => {
          fill(ox + 3, oy + 6, 10, 4, 190, 138, 66);
          fill(ox + 12, oy + 7, 3, 2, 190, 138, 66);
          fill(ox + 2, oy + 7, 2, 2, 190, 138, 66);
          fill(ox + 7, oy + 5, 1, 1, 120, 84, 40);
          blobs(ox + 4, oy + 6, 4, 160, 110, 50, 1, r, 0.8);
        },
        fire: (ox, oy, r) => {
          const rows = [[5, 1], [6, 2], [7, 3], [8, 4], [7, 4], [6, 3], [5, 2], [3, 1]];
          for (let k = 0; k < rows.length; k++) {
            const half = rows[k][0], yy = 2 + k * 1.5, len = rows[k][1];
            fill(ox + 8 - half, oy + yy, half * 2, len, 255, 120 + k * 8, 30, 0.95);
          }
          const rows2 = [[4, 2], [5, 3], [4, 2], [3, 1]];
          for (let k = 0; k < rows2.length; k++) {
            const half = rows2[k][0], yy = 4 + k * 2, len = rows2[k][1];
            fill(ox + 8 - half, oy + yy, half * 2, len, 255, 210, 80);
          }
          fill(ox + 7, oy + 4, 2, 2, 255, 248, 190);
        },
        obsidian: (ox, oy, r) => {
          noiseFill(ox, oy, 16, [28, 18, 44], [12, 8, 14], r);
          blobs(ox, oy, 8, 52, 36, 82, 2, r, 0.85);
          blobs(ox, oy, 6, 14, 9, 24, 2, r, 0.8);
        },
        flintSteel: (ox, oy, r) => {
          fill(ox + 4, oy + 4, 7, 5, 210, 210, 214);
          fill(ox + 4, oy + 4, 7, 1, 170, 170, 176);
          fill(ox + 4, oy + 8, 7, 1, 150, 150, 156);
          fill(ox + 9, oy + 5, 1, 3, 160, 160, 168);
          fill(ox + 6, oy + 6, 2, 1, 255, 200, 80);
          fill(ox + 5, oy + 7, 1, 1, 255, 160, 40);
        }
      };
      // 护甲图标
      function armorIcon(ox, oy, c, kind, r) {
        const dk = [c[0] * 0.7 | 0, c[1] * 0.7 | 0, c[2] * 0.7 | 0];
        const lt = [Math.min(255, c[0] + 45), Math.min(255, c[1] + 45), Math.min(255, c[2] + 45)];
        if (kind === 'helmet') {
          for (let i = 0; i < 8; i++) fill(ox + 4 + i, oy + 3, 1, 2, lt[0], lt[1], lt[2]);
          for (let i = 0; i < 10; i++) fill(ox + 3 + i, oy + 5, 1, 3, c[0], c[1], c[2]);
          for (let i = 0; i < 6; i++) fill(ox + 5 + i, oy + 8, 1, 2, dk[0], dk[1], dk[2]);
          fill(ox + 7, oy + 10, 2, 2, dk[0], dk[1], dk[2]);
        } else if (kind === 'chest') {
          fill(ox + 4, oy + 2, 8, 3, c[0], c[1], c[2]);
          fill(ox + 3, oy + 5, 3, 6, c[0], c[1], c[2]);
          fill(ox + 10, oy + 5, 3, 6, c[0], c[1], c[2]);
          fill(ox + 5, oy + 11, 6, 2, c[0], c[1], c[2]);
          fill(ox + 5, oy + 5, 6, 6, dk[0], dk[1], dk[2]);
          fill(ox + 6, oy + 6, 4, 4, c[0], c[1], c[2]);
        } else if (kind === 'leggings') {
          fill(ox + 5, oy + 2, 6, 3, c[0], c[1], c[2]);
          fill(ox + 5, oy + 5, 2, 8, c[0], c[1], c[2]);
          fill(ox + 9, oy + 5, 2, 8, c[0], c[1], c[2]);
          fill(ox + 5, oy + 6, 6, 4, dk[0], dk[1], dk[2]);
        } else if (kind === 'boots') {
          fill(ox + 3, oy + 8, 5, 4, c[0], c[1], c[2]);
          fill(ox + 9, oy + 8, 4, 4, c[0], c[1], c[2]);
          fill(ox + 3, oy + 7, 5, 2, lt[0], lt[1], lt[2]);
          fill(ox + 9, oy + 7, 4, 2, lt[0], lt[1], lt[2]);
          fill(ox + 3, oy + 11, 5, 1, dk[0], dk[1], dk[2]);
          fill(ox + 9, oy + 11, 4, 1, dk[0], dk[1], dk[2]);
        }
      }
      function woolTile(ox, oy, c, r) {
        noiseFill(ox, oy, 16, c, [16, 16, 16], r);
        for (let k = 0; k < 10; k++) {
          const wx = ox + (r() * 14) | 0, wy = oy + (r() * 14) | 0;
          ctx.strokeStyle = 'rgba(' + Math.max(0, c[0] - 40) + ',' + Math.max(0, c[1] - 40) + ',' + Math.max(0, c[2] - 40) + ',0.55)';
          ctx.beginPath();
          ctx.arc(wx + 0.5, wy + 0.5, 1.4 + r() * 1.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      function ingotTile(ox, oy, c, r) {
        const dk = [c[0] * 0.7 | 0, c[1] * 0.7 | 0, c[2] * 0.7 | 0];
        for (let j = 0; j < 5; j++) {
          for (let i = 0; i < 8; i++) {
            const n = r();
            px(ox + 4 + i, oy + 6 + j, c[0] + (n - 0.5) * 18, c[1] + (n - 0.5) * 18, c[2] + (n - 0.5) * 18);
          }
        }
        fill(ox + 4, oy + 5, 8, 1, dk[0], dk[1], dk[2]);
        fill(ox + 4, oy + 10, 8, 1, dk[0], dk[1], dk[2]);
        fill(ox + 4, oy + 6, 1, 4, dk[0], dk[1], dk[2]);
        fill(ox + 11, oy + 6, 1, 4, dk[0], dk[1], dk[2]);
        fill(ox + 7, oy + 5, 2, 6, Math.min(255, c[0] + 40), Math.min(255, c[1] + 40), Math.min(255, c[2] + 40), 0.8);
      }
      // 工具图标（镐/斧/锹/剑）
      function itemTool(ox, oy, col, kind, r) {
        const c = col, dk = [c[0] * 0.6 | 0, c[1] * 0.6 | 0, c[2] * 0.6 | 0], lt = [Math.min(255, c[0] + 60), Math.min(255, c[1] + 60), Math.min(255, c[2] + 60)];
        const stickCol = [150, 116, 76];
        if (kind === 'pick') {
          for (let i = 0; i < 5; i++) fill(ox + 4 + i, oy + 3, 1, 1, lt[0], lt[1], lt[2]);
          for (let i = 0; i < 7; i++) fill(ox + 3 + i, oy + 4, 1, 1, c[0], c[1], c[2]);
          for (let i = 0; i < 9; i++) fill(ox + 2 + i, oy + 5, 1, 1, dk[0], dk[1], dk[2]);
          fill(ox + 7, oy + 6, 1, 8, stickCol[0], stickCol[1], stickCol[2]);
          fill(ox + 8, oy + 6, 1, 8, stickCol[0] * 0.8 | 0, stickCol[1] * 0.8 | 0, stickCol[2] * 0.8 | 0);
        } else if (kind === 'axe') {
          fill(ox + 3, oy + 3, 3, 1, c[0], c[1], c[2]);
          fill(ox + 4, oy + 4, 2, 1, c[0], c[1], c[2]);
          fill(ox + 5, oy + 5, 2, 1, c[0], c[1], c[2]);
          fill(ox + 6, oy + 6, 2, 1, dk[0], dk[1], dk[2]);
          fill(ox + 7, oy + 7, 2, 1, dk[0], dk[1], dk[2]);
          fill(ox + 8, oy + 8, 2, 1, c[0], c[1], c[2]);
          fill(ox + 9, oy + 9, 1, 1, lt[0], lt[1], lt[2]);
          fill(ox + 9, oy + 4, 1, 8, stickCol[0], stickCol[1], stickCol[2]);
          fill(ox + 10, oy + 4, 1, 8, stickCol[0] * 0.8 | 0, stickCol[1] * 0.8 | 0, stickCol[2] * 0.8 | 0);
        } else if (kind === 'shovel') {
          fill(ox + 5, oy + 3, 4, 3, c[0], c[1], c[2]);
          fill(ox + 4, oy + 4, 6, 1, dk[0], dk[1], dk[2]);
          fill(ox + 6, oy + 6, 2, 8, stickCol[0], stickCol[1], stickCol[2]);
          fill(ox + 7, oy + 6, 1, 8, stickCol[0] * 0.8 | 0, stickCol[1] * 0.8 | 0, stickCol[2] * 0.8 | 0);
          fill(ox + 5, oy + 5, 1, 1, lt[0], lt[1], lt[2]);
        } else if (kind === 'hoe') {
          fill(ox + 4, oy + 3, 7, 2, c[0], c[1], c[2]);
          fill(ox + 10, oy + 3, 2, 2, dk[0], dk[1], dk[2]);
          fill(ox + 5, oy + 5, 1, 2, dk[0], dk[1], dk[2]);
          fill(ox + 5, oy + 4, 1, 9, stickCol[0], stickCol[1], stickCol[2]);
          fill(ox + 6, oy + 4, 1, 9, stickCol[0] * 0.8 | 0, stickCol[1] * 0.8 | 0, stickCol[2] * 0.8 | 0);
          fill(ox + 4, oy + 4, 1, 1, lt[0], lt[1], lt[2]);
        } else if (kind === 'sword') {
          fill(ox + 7, oy + 2, 2, 8, lt[0], lt[1], lt[2]);
          fill(ox + 8, oy + 2, 1, 8, c[0], c[1], c[2]);
          fill(ox + 7, oy + 6, 1, 8, dk[0], dk[1], dk[2]);
          fill(ox + 5, oy + 10, 4, 1, c[0], c[1], c[2]);
          fill(ox + 7, oy + 11, 1, 3, stickCol[0], stickCol[1], stickCol[2]);
          fill(ox + 8, oy + 11, 1, 3, stickCol[0] * 0.8 | 0, stickCol[1] * 0.8 | 0, stickCol[2] * 0.8 | 0);
        }
      }

      // 绘制全部贴图（格子间留 1px 边距，最后复制边像素防 mipmap 渗色）
      const names = MC.TILE_NAMES;
      for (let i = 0; i < names.length; i++) {
        const rect = MC.tileRect(i);
        const rnd = MC.mulberry32(1234 + i * 7919);
        const d = draws[names[i]];
        if (d) d(rect.x, rect.y, rnd);
      }
      // 复制 1px 边到四周边距
      for (let i = 0; i < names.length; i++) {
        const r = MC.tileRect(i);
        const px = ctx.getImageData(r.x, r.y, MC.TILE_SIZE, MC.TILE_SIZE);
        // 左/右/上/下边
        ctx.putImageData(ctx.getImageData(r.x, r.y, 1, MC.TILE_SIZE), r.x - 1, r.y);
        ctx.putImageData(ctx.getImageData(r.x + MC.TILE_SIZE - 1, r.y, 1, MC.TILE_SIZE), r.x + MC.TILE_SIZE, r.y);
        ctx.putImageData(ctx.getImageData(r.x, r.y, MC.TILE_SIZE, 1), r.x, r.y - 1);
        ctx.putImageData(ctx.getImageData(r.x, r.y + MC.TILE_SIZE - 1, MC.TILE_SIZE, 1), r.x, r.y + MC.TILE_SIZE);
        // 四角
        ctx.putImageData(ctx.getImageData(r.x, r.y, 1, 1), r.x - 1, r.y - 1);
        ctx.putImageData(ctx.getImageData(r.x + MC.TILE_SIZE - 1, r.y, 1, 1), r.x + MC.TILE_SIZE, r.y - 1);
        ctx.putImageData(ctx.getImageData(r.x, r.y + MC.TILE_SIZE - 1, 1, 1), r.x - 1, r.y + MC.TILE_SIZE);
        ctx.putImageData(ctx.getImageData(r.x + MC.TILE_SIZE - 1, r.y + MC.TILE_SIZE - 1, 1, 1), r.x + MC.TILE_SIZE, r.y + MC.TILE_SIZE);
        void px;
      }

      // ---- 上传图集 ----
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      // 限制最大 mip 级别：16px 贴图最小保持 1 像素，避免相邻贴图混色
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 4);
      gl.generateMipmap(gl.TEXTURE_2D);

      // ---- 云贴图 ----
      const cc = document.createElement('canvas');
      cc.width = 128; cc.height = 128;
      const cctx = cc.getContext('2d');
      const crnd = MC.mulberry32(555);
      for (let k = 0; k < 70; k++) {
        const cx = crnd() * 128, cy = crnd() * 128, r = 5 + crnd() * 18;
        const g = cctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(255,255,255,' + (0.28 + crnd() * 0.3) + ')');
        g.addColorStop(0.7, 'rgba(255,255,255,0.16)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        cctx.fillStyle = g;
        cctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      const cloudTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, cloudTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cc);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.generateMipmap(gl.TEXTURE_2D);

      return { tex: tex, cloudTex: cloudTex, canvas: canvas, cloudCanvas: cc };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
