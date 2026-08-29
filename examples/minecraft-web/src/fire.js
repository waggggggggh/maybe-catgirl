/* ============================================================
   fire.js — 火焰蔓延 / 熄灭 / TNT 引燃 / 水岩浆反应（纯逻辑）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, I = MC.IID;

  // 火焰 tick：返回 {died, spread:[[x,y,z,旧方块]], igniteTnt:[[x,y,z]]}
  MC.fireTick = function (world, x, y, z, rng) {
    const rand = rng || Math.random;
    const ev = { died: false, spread: [], igniteTnt: [] };
    const below = world.getBlock(x, y - 1, z);
    // 下方是 TNT → 引燃
    if (below === B.TNT && rand() < 0.7) {
      ev.igniteTnt.push([x, y - 1, z]);
    }
    // 向下烧穿可燃支撑物
    if (MC.FLAMMABLE[below] && rand() < 0.22) {
      ev.spread.push([x, y - 1, z, below]);
    }
    // 蔓延到相邻 4 格
    if (rand() < 0.55) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const d of dirs) {
        const nx = x + d[0], nz = z + d[1];
        const b = world.getBlock(nx, y, nz);
        if (MC.FLAMMABLE[b]) {
          if (rand() < 0.35) ev.spread.push([nx, y, nz, b]);
        } else if (b === B.TNT) {
          if (rand() < 0.8) ev.igniteTnt.push([nx, y, nz]);
        }
      }
    }
    // 非可燃支撑上火焰更快熄灭
    if (!MC.FLAMMABLE[below] && rand() < 0.22) ev.died = true;
    return ev;
  };

  // 水/岩浆放置后的邻接反应：返回转换列表 [[x,y,z,新方块]]
  MC.fluidReact = function (world, x, y, z, id) {
    const out = [];
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const d of dirs) {
      const nx = x + d[0], ny = y + d[1], nz = z + d[2];
      if (!world.inBounds(nx, ny, nz)) continue;
      const nb = world.getBlock(nx, ny, nz);
      if (id === B.WATER && nb === B.LAVA) out.push([nx, ny, nz, B.OBSIDIAN]);
      else if (id === B.LAVA && nb === B.WATER) out.push([nx, ny, nz, B.STONE]);
    }
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
