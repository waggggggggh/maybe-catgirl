/* ============================================================
   furnace.js — 熔炉数据与冶炼 tick（纯逻辑）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const I = MC.IID, IT = MC.ITEMS;

  // 单个熔炉状态：{in, fuel, out: {id,n}|null, progress, burnLeft}
  MC.newFurnaceData = function () {
    return { in: null, fuel: null, out: null, progress: 0, burnLeft: 0 };
  };
  MC.furnaceCanSmelt = function (fd) {
    if (!fd.in) return null;
    const rec = MC.SMELT_OF[fd.in.id];
    if (!rec) return null;
    if (fd.out && (fd.out.id !== rec.out || fd.out.n >= (IT[rec.out].stack || 64))) return null;
    return rec;
  };
  // 冶炼 tick（dt 秒），返回本次产出数量（用于音效/UI 更新）
  MC.furnaceTick = function (fd, dt) {
    let produced = 0;
    if (fd.burnLeft > 0) {
      fd.burnLeft -= dt;
      const rec = MC.furnaceCanSmelt(fd);
      if (rec) {
        fd.progress += dt;
        while (fd.progress >= rec.time && MC.furnaceCanSmelt(fd)) {
          fd.progress -= rec.time;
          fd.in.n -= 1;
          if (fd.in.n <= 0) fd.in = null;
          if (!fd.out) fd.out = { id: rec.out, n: 1 };
          else fd.out.n += 1;
          produced++;
        }
      } else {
        fd.progress = 0;
      }
      if (fd.burnLeft <= 0) fd.burnLeft = 0;
    } else {
      // 尝试点火（与原版一致：即使没有可冶炼物也会消耗燃料）
      if (fd.fuel) {
        const ft = MC.FUEL[fd.fuel.id];
        if (ft) {
          fd.fuel.n -= 1;
          if (fd.fuel.n <= 0) fd.fuel = null;
          fd.burnLeft = ft;
        }
      }
      fd.progress = Math.max(0, fd.progress - dt * 0.5);
    }
    return produced;
  };
  // 序列化：[in, fuel, out, progress, burnLeft]（stack 为 [id,n]）
  MC.furnaceToJSON = function (fd) {
    const s = (st) => st ? [st.id, st.n] : null;
    return [s(fd.in), s(fd.fuel), s(fd.out), Math.round(fd.progress * 10) / 10, Math.round(fd.burnLeft * 10) / 10];
  };
  MC.furnaceFromJSON = function (a) {
    const fd = MC.newFurnaceData();
    if (!a || !a.length) return fd;
    const d = (v) => v ? { id: v[0], n: v[1] } : null;
    fd.in = d(a[0]); fd.fuel = d(a[1]); fd.out = d(a[2]);
    fd.progress = a[3] || 0; fd.burnLeft = a[4] || 0;
    return fd;
  };

  // 树苗生长：尝试在 (x,y,z) 处把树苗长成树；成功返回 true
  MC.tryGrowSapling = function (world, x, y, z) {
    if (world.getBlock(x, y, z) !== MC.BID.SAPLING) return false;
    // 需要光照
    if (world.skyLight(x, y, z) < 8 && world.blockLight(x, y, z) < 8) return false;
    // 上方需要 2 格空间
    for (let k = 1; k <= 2; k++) {
      if (world.getBlock(x, y + k, z) !== MC.BID.AIR) return false;
    }
    world.setBlock(x, y, z, MC.BID.AIR);
    world.plantTree(x, y - 1, z);
    return true;
  };
})(typeof window !== 'undefined' ? window : globalThis);
