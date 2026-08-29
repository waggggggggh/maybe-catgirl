/* ============================================================
   items.js — 背包 / 合成 / 工具耐久 / 伤害数值（纯逻辑）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, I = MC.IID, IT = MC.ITEMS;

  // ---------------- 背包 ----------------
  MC.Inv = class Inv {
    constructor(size) {
      this.size = size || 40;   // 36 主格 + 4 护甲格
      this.slots = new Array(this.size).fill(null);
    }
    // 格子内容 {id, n, dur}
    item(id, n, dur) {
      return { id: id, n: n || 1, dur: dur === undefined ? IT[id].tool ? IT[id].tool.dur : undefined : dur };
    }
    stackMax(id) { return (IT[id] && IT[id].stack) || 64; }
    // 尝试放入 id×n，返回实际放入数量
    add(id, n) {
      const max = this.stackMax(id);
      let left = n;
      // 先填充已有堆
      for (const s of this.slots) {
        if (!s || s.id !== id) continue;
        if (s.n >= max) continue;
        const take = Math.min(max - s.n, left);
        s.n += take; left -= take;
        if (left <= 0) return n;
      }
      // 再找空格
      for (let i = 0; i < this.slots.length && left > 0; i++) {
        if (!this.slots[i]) {
          const take = Math.min(max, left);
          this.slots[i] = this.item(id, take);
          left -= take;
        }
      }
      return n - left;
    }
    // 能放入多少
    canAdd(id, n) {
      const max = this.stackMax(id);
      let room = 0;
      for (const s of this.slots) {
        if (!s) room += max;
        else if (s.id === id) room += max - s.n;
        if (room >= n) return n;
      }
      return room;
    }
    // 移除 n 个，返回实际移除数量（跨堆）
    remove(id, n) {
      let left = n;
      for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
        const s = this.slots[i];
        if (!s || s.id !== id) continue;
        const take = Math.min(s.n, left);
        s.n -= take; left -= take;
        if (s.n <= 0) this.slots[i] = null;
      }
      return n - left;
    }
    count(id) {
      let c = 0;
      for (const s of this.slots) if (s && s.id === id) c += s.n;
      return c;
    }
    // 序列化 [id,n,dur] 三元组
    toJSON() {
      return this.slots.map(s => s ? (s.dur !== undefined ? [s.id, s.n, s.dur] : [s.id, s.n]) : 0);
    }
    static fromJSON(arr, size) {
      const inv = new MC.Inv(size || 36);
      for (let i = 0; i < inv.size && i < arr.length; i++) {
        const v = arr[i];
        if (v && v.length) inv.slots[i] = inv.item(v[0], v[1], v[2]);
      }
      return inv;
    }
  };

  // ---------------- 合成 ----------------
  // 在 grid（宽 w 高 h 的数组，空为 null）中匹配配方，返回 {recipe, dx, dy} 或 null
  MC.matchCraft = function (grid, w, h) {
    for (const r of MC.RECIPES) {
      const ph = r.grid.length, pw = r.grid[0].length;
      if (pw > w || ph > h) continue;
      for (let dy = 0; dy <= h - ph; dy++) {
        for (let dx = 0; dx <= w - pw; dx++) {
          let ok = true;
          // 网格中配方外的格子必须为空
          for (let gy = 0; gy < h && ok; gy++) {
            for (let gx = 0; gx < w && ok; gx++) {
              const inPat = gx >= dx && gx < dx + pw && gy >= dy && gy < dy + ph;
              const cell = grid[gy * w + gx];
              if (inPat) {
                const ch = r.grid[gy - dy][gx - dx];
                if (ch === ' ') {
                  if (cell !== null) ok = false;
                } else {
                  if (cell === null || cell.id !== r.mat[ch]) ok = false;
                }
              } else if (cell !== null) ok = false;
            }
          }
          if (ok) return { recipe: r, dx: dx, dy: dy };
        }
      }
    }
    return null;
  };
  // 执行合成一次：消耗原料，返回产物 {id, n}
  MC.craftOnce = function (grid, w, h) {
    const m = MC.matchCraft(grid, w, h);
    if (!m) return null;
    const r = m.recipe;
    const ph = r.grid.length, pw = r.grid[0].length;
    for (let gy = 0; gy < ph; gy++) {
      for (let gx = 0; gx < pw; gx++) {
        const ch = r.grid[gy][gx];
        if (ch === ' ') continue;
        const cell = grid[(gy + m.dy) * w + (gx + m.dx)];
        cell.n -= 1;
        if (cell.n <= 0) grid[(gy + m.dy) * w + (gx + m.dx)] = null;
      }
    }
    return { id: r.out[0], n: r.out[1] };
  };

  // ---------------- 挖掘与伤害 ----------------
  // 计算挖掘某方块所需时间（秒）；heldId 为手中的物品
  MC.breakTime = function (blockId, heldId) {
    const b = MC.BREAK[blockId];
    if (!b) return 0.05;
    const tool = heldId ? IT[heldId] && IT[heldId].tool : null;
    let t = b.time;
    if (b.need > 0) {
      if (!tool || tool.kind !== 'pick' || tool.tier < b.need) {
        return t * 2.5; // 工具不对：更慢，且不掉落
      }
      t /= tool.speed;
    } else if (b.tool && tool && tool.kind === b.tool) {
      t /= tool.speed;
    } else if (tool && tool.kind === 'sword') {
      t *= 1.2;
    }
    return t;
  };
  // 挖掘是否掉落
  MC.canDrop = function (blockId, heldId) {
    const b = MC.BREAK[blockId];
    if (!b) return false;
    if (!MC.DROPS[blockId]) return false;
    if (b.need > 0) {
      const tool = heldId ? IT[heldId] && IT[heldId].tool : null;
      return !!(tool && tool.kind === 'pick' && tool.tier >= b.need);
    }
    return true;
  };
  // 手持物品对生物的伤害
  MC.attackDamage = function (heldId) {
    if (heldId !== undefined && heldId !== null && IT[heldId] && IT[heldId].tool) {
      return IT[heldId].tool.dmg;
    }
    return 1;
  };
  // 工具使用一次，返回是否损坏
  MC.useTool = function (slot) {
    if (!slot || !IT[slot.id] || !IT[slot.id].tool) return false;
    slot.dur = (slot.dur === undefined ? IT[slot.id].tool.dur : slot.dur) - 1;
    return slot.dur <= 0;
  };

  // ---------------- 护甲 ----------------
  // slots: 背包槽位数组（护甲在 36-39）。返回 [减免后伤害, 减免前伤害]
  MC.applyArmor = function (slots, dmg) {
    let points = 0;
    const worn = [];
    for (let i = 36; i <= 39 && i < slots.length; i++) {
      const s = slots[i];
      if (!s) continue;
      const a = IT[s.id] && IT[s.id].armor;
      if (!a) continue;
      points += a.points;
      worn.push(s);
    }
    if (points === 0) return [dmg, dmg];
    const factor = 1 - Math.min(0.8, points * 0.04);
    return [dmg * factor, dmg];
  };
  // 护甲耐久消耗，返回损坏的护甲槽索引列表
  MC.damageArmor = function (slots) {
    const broken = [];
    for (let i = 36; i <= 39 && i < slots.length; i++) {
      const s = slots[i];
      if (!s) continue;
      const a = IT[s.id] && IT[s.id].armor;
      if (!a) continue;
      s.dur = (s.dur === undefined ? a.dur : s.dur) - 1;
      if (s.dur <= 0) broken.push(i);
    }
    for (const i of broken) slots[i] = null;
    return broken;
  };
  // 护甲总点数
  MC.armorPoints = function (slots) {
    let points = 0;
    for (let i = 36; i <= 39 && i < slots.length; i++) {
      const s = slots[i];
      if (!s) continue;
      const a = IT[s.id] && IT[s.id].armor;
      if (a) points += a.points;
    }
    return points;
  };

  // ---------------- 钓鱼 ----------------
  // 起竿收获：返回物品 id 或 null（什么都没钓到）
  MC.rollFishing = function (rng) {
    const r = (rng || Math.random)();
    if (r < 0.62) return I.FISH;
    if (r < 0.86) {
      const junk = [I.STICK, I.BONE, I.LEATHER_BOOTS, I.STRING];
      return junk[(Math.random() * junk.length) | 0];
    }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
