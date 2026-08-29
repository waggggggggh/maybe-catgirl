/* ============================================================
   gravity.js — 重力方块：沙/沙砾坠落（Classic 0.0.14a 机制）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID;

  // 该方块是否会受重力下落
  MC.canFall = function (id) {
    return id === B.SAND || id === B.GRAVEL;
  };
  // 方块下方是否悬空（空气/水/非实体植物）
  MC.unsupported = function (world, x, y, z) {
    const below = world.getBlock(x, y - 1, z);
    if (below === B.AIR || below === B.WATER) return true;
    if (!MC.BLOCKS[below] || (!MC.BLOCKS[below].solid && !MC.BLOCKS[below].opaque)) return true;
    return false;
  };
  // 移除 (x,y,z) 处方块后，检查上方是否有重力方块需要坠落
  MC.triggerFalls = function (world, x, y, z) {
    const out = [];
    for (let yy = y + 1; yy < MC.H; yy++) {
      const b = world.getBlock(x, yy, z);
      if (!MC.canFall(b)) break;
      if (MC.unsupported(world, x, yy, z)) {
        out.push([x, yy, z, b]);
        // 继续向上找（同一列可能有多块悬空）
      } else {
        break;
      }
    }
    return out;
  };
  // 世界加载时的稳定化：把悬空的重力方块瞬间下落到支撑面（数据层处理，不产生实体）
  // 返回移动的方块数量
  MC.stabilizeFalls = function (world) {
    let moved = 0;
    for (let x = 0; x < MC.W; x++) {
      for (let z = 0; z < MC.D; z++) {
        let floorY = 1; // 基岩之上
        for (let y = 1; y < MC.H; y++) {
          const b = world.getBlock(x, y, z);
          if (MC.canFall(b)) {
            if (floorY < y) {
              world.setBlock(x, y, z, B.AIR);
              world.setBlock(x, floorY, z, b);
              moved++;
            }
            floorY++; // 该位置现在被沙占据，成为新的支撑面
          } else if (MC.isSolid(b)) {
            floorY = y + 1; // 实心块重置支撑面
          }
        }
      }
    }
    return moved;
  };
  // 坠落实体步进：返回 'falling' | 'landed'(已放置) | 'gone'(落入虚空)
  // ent: {x, y, z(浮点), id, vy}
  MC.fallStep = function (world, ent, dt) {
    ent.vy += 26 * dt;
    ent.y -= ent.vy * dt;
    const gx = Math.floor(ent.x), gy = Math.floor(ent.y), gz = Math.floor(ent.z);
    if (gy < 0) return 'gone';
    const below = world.getBlock(gx, gy, gz);
    const blk = MC.BLOCKS[below];
    if (MC.isSolid(below)) {
      // 落地
      world.setBlock(gx, gy + 1, gz, ent.id);
      return 'landed';
    }
    if (below !== B.AIR && below !== B.WATER && !blk.solid && !blk.opaque) {
      // 砸碎火把/花草等
      world.setBlock(gx, gy, gz, B.AIR);
    }
    return 'falling';
  };
})(typeof window !== 'undefined' ? window : globalThis);
