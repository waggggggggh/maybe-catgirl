/* ============================================================
   farm.js — 耕地水合 / 小麦生长 / 水桶交互（纯逻辑）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, I = MC.IID;

  // 耕地是否水合（水平 4 格内有水）
  MC.farmHydrated = function (world, x, y, z) {
    for (let dx = -4; dx <= 4; dx++) {
      for (let dz = -4; dz <= 4; dz++) {
        if (dx === 0 && dz === 0) continue;
        const wx = x + dx, wz = z + dz;
        if (wx < 0 || wx >= MC.W || wz < 0 || wz >= MC.D) continue;
        if (world.getBlock(wx, y, wz) === B.WATER || world.getBlock(wx, y + 1, wz) === B.WATER) return true;
      }
    }
    return false;
  };

  // 小麦生长：条件满足则阶段 +1，返回新阶段或 null
  MC.tryGrowWheat = function (world, x, y, z) {
    const id = world.getBlock(x, y, z);
    if (id < B.WHEAT0 || id > B.WHEAT7) return null;
    const stage = id - B.WHEAT0;
    if (stage >= 7) return null;
    // 光照（白天有天空光；夜间不生长）
    if (world.skyLight(x, y, z) < 9) return null;
    // 耕地 + 水合
    if (world.getBlock(x, y - 1, z) !== B.FARMLAND) return null;
    if (!MC.farmHydrated(world, x, y - 1, z)) return null;
    world.setBlock(x, y, z, B.WHEAT0 + stage + 1);
    return stage + 1;
  };

  // 水桶交互：held 为手中物品，target 为指向的方块
  // 返回 {give(得到的新物品), consumeHand(是否消耗手中1个), setBlock:[x,y,z,id]|null} 或 null(无操作)
  MC.tryBucket = function (world, held, tx, ty, tz) {
    const target = world.getBlock(tx, ty, tz);
    if (held === I.BUCKET) {
      if (target === B.WATER) {
        world.setBlock(tx, ty, tz, B.AIR);
        return { give: I.WATER_BUCKET, consumeHand: true, setBlock: null };
      }
      if (target === B.LAVA) {
        world.setBlock(tx, ty, tz, B.AIR);
        return { give: I.LAVA_BUCKET, consumeHand: true, setBlock: null };
      }
      return null;
    }
    if (held === I.WATER_BUCKET) {
      if (target === B.WATER || target === B.LAVA) return null;
      if (!world.inBounds(tx, ty, tz)) return null;
      if (world.getBlock(tx, ty, tz) !== B.AIR) return null;
      return { give: I.BUCKET, consumeHand: true, setBlock: [tx, ty, tz, B.WATER] };
    }
    if (held === I.LAVA_BUCKET) {
      if (target === B.WATER || target === B.LAVA) return null;
      if (!world.inBounds(tx, ty, tz)) return null;
      if (world.getBlock(tx, ty, tz) !== B.AIR) return null;
      return { give: I.BUCKET, consumeHand: true, setBlock: [tx, ty, tz, B.LAVA] };
    }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
