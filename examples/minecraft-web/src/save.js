/* ============================================================
   save.js — 存档序列化（种子 + 玩家状态 + 方块改动差分），Base64 编解码
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const W = MC.W, H = MC.H, D = MC.D;

  // ---------- Base64 ----------
  const B64C = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64encode(u8) {
    let out = '';
    for (let i = 0; i < u8.length; i += 3) {
      const a = u8[i], b = i + 1 < u8.length ? u8[i + 1] : 0, c = i + 2 < u8.length ? u8[i + 2] : 0;
      out += B64C[a >> 2] + B64C[((a & 3) << 4) | (b >> 4)];
      out += i + 1 < u8.length ? B64C[((b & 15) << 2) | (c >> 6)] : '=';
      out += i + 2 < u8.length ? B64C[c & 63] : '=';
    }
    return out;
  }
  function b64decode(str) {
    str = str.replace(/=+$/, '');
    const out = new Uint8Array(Math.floor(str.length * 3 / 4));
    let o = 0, buf = 0, bits = 0;
    for (let i = 0; i < str.length; i++) {
      const v = B64C.indexOf(str[i]);
      if (v < 0) continue;
      buf = (buf << 6) | v; bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out[o++] = (buf >> bits) & 255;
      }
    }
    return out;
  }

  MC.Save = {
    serialize(world, meta) {
      // meta: {t, days, px,py,pz, yaw, pitch, hot, edits, inv, hp, mode}
      const edits = meta.edits || [];
      const buf = new Uint8Array(edits.length * 5);
      for (let i = 0; i < edits.length; i++) {
        const e = edits[i];
        const idx = e[0] + W * (e[1] + H * e[2]);
        buf[i * 5] = idx & 255;
        buf[i * 5 + 1] = (idx >> 8) & 255;
        buf[i * 5 + 2] = (idx >> 16) & 255;
        buf[i * 5 + 3] = (idx >> 24) & 255;
        buf[i * 5 + 4] = e[3];
      }
      const obj = {
        v: 2, seed: world.seed, t: meta.t, days: meta.days,
        px: meta.px, py: meta.py, pz: meta.pz,
        yaw: meta.yaw, pitch: meta.pitch, hot: meta.hot,
        inv: meta.inv || null, hp: meta.hp === undefined ? 20 : meta.hp,
        mode: meta.mode === undefined ? 1 : meta.mode,
        furnaces: meta.furnaces || null,
        edits: b64encode(buf)
      };
      return JSON.stringify(obj);
    },
    deserialize(str) {
      const o = JSON.parse(str);
      if (!o || (o.v !== 1 && o.v !== 2)) throw new Error('存档版本不兼容');
      const raw = b64decode(o.edits || '');
      const edits = [];
      for (let i = 0; i + 5 <= raw.length; i += 5) {
        const idx = raw[i] | (raw[i + 1] << 8) | (raw[i + 2] << 16) | (raw[i + 3] << 24);
        const x = idx % W;
        const y = Math.floor(idx / W) % H;
        const z = Math.floor(idx / (W * H));
        edits.push([x, y, z, raw[i + 4]]);
      }
      return {
        seed: o.seed >>> 0, t: o.t, days: o.days || 0,
        px: o.px, py: o.py, pz: o.pz, yaw: o.yaw, pitch: o.pitch,
        hot: o.hot || [], edits: edits,
        inv: o.inv || null, hp: o.hp === undefined ? 20 : o.hp,
        mode: o.mode === undefined ? 1 : o.mode,
        furnaces: o.furnaces || null
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
