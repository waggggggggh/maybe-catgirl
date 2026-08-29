/* ============================================================
   player.js — 玩家物理（AABB 碰撞、重力、游泳、飞行）与视线拾取（DDA）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID;

  MC.Player = class Player {
    constructor(world) {
      this.world = world;
      this.pos = [0, 64, 0];   // 脚部位置
      this.vel = [0, 0, 0];
      this.yaw = 0;            // 0 = 朝 -z
      this.pitch = 0;
      this.onGround = false;
      this.inWater = false;
      this.underwater = false;
      this.fly = false;
      this.bob = 0;
      this.speed2D = 0;
      this.halfW = 0.3;        // 半宽
      this.height = 1.8;       // 身高
      this.eyeH = 1.62;        // 眼睛高度
      // 生存属性
      this.hp = 20;
      this.maxHp = 20;
      this.invuln = 0;         // 受伤无敌时间
      this.air = 15;           // 氧气（秒）
      this.inLava = false;
      this.recentFallDamage = 0;  // 待结算的跌落伤害（game 读取后清零）
      this._airborne = false;
      this._fallPeak = 0;
    }
    eye() {
      return [this.pos[0], this.pos[1] + this.eyeH, this.pos[2]];
    }
    box() {
      return {
        x0: this.pos[0] - this.halfW, x1: this.pos[0] + this.halfW,
        y0: this.pos[1], y1: this.pos[1] + this.height,
        z0: this.pos[2] - this.halfW, z1: this.pos[2] + this.halfW
      };
    }
    solidInBox(x0, y0, z0, x1, y1, z1) {
      const w = this.world;
      for (let x = Math.floor(x0); x <= Math.floor(x1 - 1e-9); x++) {
        for (let y = Math.floor(y0); y <= Math.floor(y1 - 1e-9); y++) {
          for (let z = Math.floor(z0); z <= Math.floor(z1 - 1e-9); z++) {
            if (MC.isSolid(w.getBlock(x, y, z))) return true;
          }
        }
      }
      return false;
    }
    // 沿一个轴移动并处理碰撞
    moveAxis(i, delta) {
      if (delta === 0) return;
      this.pos[i] += delta;
      const b = this.box();
      const w = this.world;
      const eps = 1e-4;
      for (let x = Math.floor(b.x0); x <= Math.floor(b.x1 - 1e-9); x++) {
        for (let y = Math.floor(b.y0); y <= Math.floor(b.y1 - 1e-9); y++) {
          for (let z = Math.floor(b.z0); z <= Math.floor(b.z1 - 1e-9); z++) {
            if (!MC.isSolid(w.getBlock(x, y, z))) continue;
            if (i === 0) {
              if (delta > 0) this.pos[0] = Math.min(this.pos[0], x - this.halfW - eps);
              else this.pos[0] = Math.max(this.pos[0], x + 1 + this.halfW + eps);
            } else if (i === 1) {
              if (delta > 0) this.pos[1] = Math.min(this.pos[1], y - this.height - eps);
              else this.pos[1] = Math.max(this.pos[1], y + 1 + eps);
            } else {
              if (delta > 0) this.pos[2] = Math.min(this.pos[2], z - this.halfW - eps);
              else this.pos[2] = Math.max(this.pos[2], z + 1 + this.halfW + eps);
            }
            this.vel[i] = 0;
          }
        }
      }
    }
    step(dt, input) {
      const w = this.world;
      const fx = Math.floor(this.pos[0]), fz = Math.floor(this.pos[2]);
      const feetBlock = w.getBlock(fx, Math.floor(this.pos[1] + 0.2), fz);
      const chestBlock = w.getBlock(fx, Math.floor(this.pos[1] + 1.2), fz);
      this.inWater = feetBlock === B.WATER || chestBlock === B.WATER;
      const e = this.eye();
      this.underwater = w.getBlock(Math.floor(e[0]), Math.floor(e[1]), Math.floor(e[2])) === B.WATER;

      const mx = input.mx || 0, my = input.my || 0;
      const jump = !!input.jump, sneak = !!input.sneak, sprint = !!input.sprint;

      // 岩浆/氧气/无敌
      this.inLava = feetBlock === B.LAVA || chestBlock === B.LAVA;
      this.invuln = Math.max(0, this.invuln - dt);
      if (this.underwater) this.air = Math.max(0, this.air - dt);
      else this.air = Math.min(15, this.air + dt * 4);
      // 跌落追踪
      if (!this.onGround) {
        this._airborne = true;
        this._fallPeak = Math.max(this._fallPeak, this.pos[1]);
      }

      // 期望方向
      const fx2 = -Math.sin(this.yaw), fz2 = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let wx = fx2 * my + rx * mx, wz = fz2 * my + rz * mx;
      const len = Math.hypot(wx, wz);
      if (len > 1) { wx /= len; wz /= len; }

      if (this.fly) {
        const speed = 11.2;
        const k = Math.min(1, 9 * dt);
        this.vel[0] += (wx * speed - this.vel[0]) * k;
        this.vel[2] += (wz * speed - this.vel[2]) * k;
        const vyT = jump ? speed : (sneak ? -speed : 0);
        this.vel[1] += (vyT - this.vel[1]) * k;
      } else {
        const speed = (sprint ? 5.9 : 4.3) * (sneak ? 0.35 : 1) * (this.inWater ? 0.55 : 1);
        const k = Math.min(1, (this.onGround ? 14 : 3) * dt);
        this.vel[0] += (wx * speed - this.vel[0]) * k;
        this.vel[2] += (wz * speed - this.vel[2]) * k;
        if (this.inWater) {
          // 水中：低重力、上浮
          this.vel[1] -= 8 * dt;
          if (jump) this.vel[1] += (3.4 - this.vel[1]) * Math.min(1, 7 * dt);
          this.vel[1] = Math.max(this.vel[1], -2.4);
        } else {
          this.vel[1] -= 26 * dt;
          if (jump && this.onGround) this.vel[1] = 8.6;
        }
        this.vel[1] = Math.max(this.vel[1], -60);
      }

      // 潜行防跌落
      const oldX = this.pos[0], oldZ = this.pos[2];
      this.moveAxis(0, this.vel[0] * dt);
      this.moveAxis(2, this.vel[2] * dt);
      if (sneak && this.onGround && !this.fly && !this.inWater) {
        const g = this.solidInBox(
          this.pos[0] - this.halfW, this.pos[1] - 0.09, this.pos[2] - this.halfW,
          this.pos[0] + this.halfW, this.pos[1], this.pos[2] + this.halfW);
        if (!g) { this.pos[0] = oldX; this.pos[2] = oldZ; this.vel[0] = 0; this.vel[2] = 0; }
      }
      this.moveAxis(1, this.vel[1] * dt);

      // 世界边界
      const W = MC.W, D = MC.D;
      if (this.pos[0] < 0.3) { this.pos[0] = 0.3; this.vel[0] = 0; }
      if (this.pos[0] > W - 0.3) { this.pos[0] = W - 0.3; this.vel[0] = 0; }
      if (this.pos[2] < 0.3) { this.pos[2] = 0.3; this.vel[2] = 0; }
      if (this.pos[2] > D - 0.3) { this.pos[2] = D - 0.3; this.vel[2] = 0; }
      if (this.pos[1] < -12) { this.pos[1] = MC.H + 2; this.vel[1] = 0; }

      // 地面检测
      this.onGround = this.solidInBox(
        this.pos[0] - this.halfW, this.pos[1] - 0.08, this.pos[2] - this.halfW,
        this.pos[0] + this.halfW, this.pos[1] + 0.02, this.pos[2] + this.halfW);
      // 落地结算跌落伤害
      if (this.onGround && this._airborne) {
        const fall = this._fallPeak - this.pos[1];
        if (fall > 3.5) this.recentFallDamage = Math.min(30, (fall - 3.5) * 2);
        this._airborne = false;
        this._fallPeak = this.pos[1];
      }

      // 行走摆动
      this.speed2D = Math.hypot(this.vel[0], this.vel[2]);
      if (this.onGround && !this.fly) this.bob += this.speed2D * dt * 2.1;
    }

    // 受伤：返回实际造成的伤害（无敌时返回 0）
    damage(dmg, kx, kz) {
      if (this.invuln > 0) return 0;
      this.hp -= dmg;
      this.invuln = 0.6;
      if (kx || kz) {
        const l = Math.hypot(kx, kz) || 1;
        this.vel[0] += (kx / l) * 7;
        this.vel[2] += (kz / l) * 7;
        this.vel[1] = Math.max(this.vel[1], 3.5);
      }
      return dmg;
    }
    heal(n) {
      this.hp = Math.min(this.maxHp, this.hp + n);
    }

    // 视线射线拾取（DDA）
    raycast(ox, oy, oz, dx, dy, dz, maxDist) {
      maxDist = maxDist || 6.5;
      let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
      const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
      const tDX = Math.abs(1 / (dx || 1e-9)), tDY = Math.abs(1 / (dy || 1e-9)), tDZ = Math.abs(1 / (dz || 1e-9));
      let tMX = dx !== 0 ? ((dx > 0 ? x + 1 - ox : ox - x) * tDX) : Infinity;
      let tMY = dy !== 0 ? ((dy > 0 ? y + 1 - oy : oy - y) * tDY) : Infinity;
      let tMZ = dz !== 0 ? ((dz > 0 ? z + 1 - oz : oz - z) * tDZ) : Infinity;
      const w = this.world;
      let face = [0, 0, 0], px = x, py = y, pz = z, dist = 0;
      for (let i = 0; i < 256; i++) {
        if (tMX < tMY && tMX < tMZ) {
          x += stepX; dist = tMX; tMX += tDX; face = [-stepX, 0, 0];
        } else if (tMY < tMZ) {
          y += stepY; dist = tMY; tMY += tDY; face = [0, -stepY, 0];
        } else {
          z += stepZ; dist = tMZ; tMZ += tDZ; face = [0, 0, -stepZ];
        }
        if (dist > maxDist) return null;
        const id = w.getBlock(x, y, z);
        if (id !== B.AIR && id !== B.WATER && id !== B.LAVA) {
          return { x: x, y: y, z: z, nx: face[0], ny: face[1], nz: face[2], dist: dist, px: px, py: py, pz: pz };
        }
        px = x; py = y; pz = z;
      }
      return null;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
