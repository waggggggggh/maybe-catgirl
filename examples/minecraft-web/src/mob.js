/* ============================================================
   mob.js — 生物：物理移动、AI（猪/僵尸/苦力怕）、爆炸（纯逻辑）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, W = MC.W, H = MC.H, D = MC.D;

  MC.MOB_DEFS = {
    pig: { hp: 10, speed: 1.4, halfW: 0.34, height: 0.9, eyeH: 0.8, hostile: false, dmg: 0, radius: 0.55 },
    sheep: { hp: 8, speed: 1.3, halfW: 0.34, height: 0.85, eyeH: 0.75, hostile: false, dmg: 0, radius: 0.55 },
    cow: { hp: 10, speed: 1.3, halfW: 0.34, height: 0.95, eyeH: 0.85, hostile: false, dmg: 0, radius: 0.55 },
    zombie: { hp: 20, speed: 3.0, halfW: 0.3, height: 1.8, eyeH: 1.6, hostile: true, dmg: 3, radius: 0.5 },
    skeleton: { hp: 20, speed: 2.8, halfW: 0.3, height: 1.8, eyeH: 1.6, hostile: true, ranged: true, dmg: 0, radius: 0.5 },
    spider: { hp: 16, speed: 3.4, halfW: 0.42, height: 0.9, eyeH: 0.7, hostile: true, spider: true, dmg: 2, radius: 0.6 },
    creeper: { hp: 20, speed: 2.55, halfW: 0.3, height: 1.7, eyeH: 1.4, hostile: true, dmg: 0, radius: 0.5, explode: true }
  };

  MC.Mob = class Mob {
    constructor(type, x, y, z, world) {
      this.type = type;
      this.def = MC.MOB_DEFS[type];
      this.world = world;
      this.pos = [x, y, z];
      this.vel = [0, 0, 0];
      this.yaw = 0;
      this.hp = this.def.hp;
      this.seedPhase = Math.random() * Math.PI * 2;
      this.attackCd = 0;
      this.flash = 0;
      this.fuse = 0;          // 苦力怕引信
      this.exploded = false;
      this.wanderT = 0;
      this.wanderX = 0; this.wanderZ = 0;
      this.stuckT = 0;
      this.onGround = false;
      this.inWater = false;
      this.age = 0;
      this.dead = false;
      this.maxHp = this.def.hp;
    }
    box() {
      return {
        x0: this.pos[0] - this.def.halfW, x1: this.pos[0] + this.def.halfW,
        y0: this.pos[1], y1: this.pos[1] + this.def.height,
        z0: this.pos[2] - this.def.halfW, z1: this.pos[2] + this.def.halfW
      };
    }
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
              if (delta > 0) this.pos[0] = Math.min(this.pos[0], x - this.def.halfW - eps);
              else this.pos[0] = Math.max(this.pos[0], x + 1 + this.def.halfW + eps);
            } else if (i === 1) {
              if (delta > 0) this.pos[1] = Math.min(this.pos[1], y - this.def.height - eps);
              else this.pos[1] = Math.max(this.pos[1], y + 1 + eps);
            } else {
              if (delta > 0) this.pos[2] = Math.min(this.pos[2], z - this.def.halfW - eps);
              else this.pos[2] = Math.max(this.pos[2], z + 1 + this.def.halfW + eps);
            }
            this.vel[i] = 0;
          }
        }
      }
    }
    // ctx: {playerPos, rng(可选), dayF}
    step(dt, ctx) {
      const def = this.def;
      const rand = ctx.rng || Math.random;
      this.age += dt;
      this.attackCd -= dt;
      this.flash = Math.max(0, this.flash - dt * 4);
      const fx = Math.floor(this.pos[0]), fz = Math.floor(this.pos[2]);
      const feetB = this.world.getBlock(fx, Math.floor(this.pos[1] + 0.15), fz);
      this.inWater = feetB === B.WATER;
      const speed = def.speed * (this.inWater ? 0.5 : 1);

      let dx = 0, dz = 0;
      const dxp = ctx.playerPos[0] - this.pos[0], dzp = ctx.playerPos[2] - this.pos[2];
      const distP = Math.hypot(dxp, dzp);
      const hurt = this.hp < this.maxHp;
      const night = ctx.dayF !== undefined ? ctx.dayF < 0.5 : true;

      if (def.hostile && night) {
        if (def.ranged) {
          // 骷髅：保持距离，侧移并射箭
          this.shootCd = (this.shootCd === undefined ? 1.2 : this.shootCd) - dt;
          this.shootReq = null;
          const dirX = dxp / Math.max(0.5, distP), dirZ = dzp / Math.max(0.5, distP);
          if (distP < 15 && distP > 5.5) {
            const side = Math.sin(this.age * 0.9 + this.seedPhase) > 0 ? 1 : -1;
            dx = -dirZ * side; dz = dirX * side;
            this.yaw = Math.atan2(-dirX, -dirZ);
            if (this.shootCd <= 0) {
              this.shootCd = 2 + Math.random() * 1.2;
              const aimY = (ctx.playerPos[1] + 1.2 - (this.pos[1] + def.eyeH)) / Math.max(6, distP);
              this.shootReq = { x: dirX, y: aimY + 0.04, z: dirZ };
            }
          } else if (distP <= 5.5) {
            dx = -dirX; dz = -dirZ;
            this.yaw = Math.atan2(-dx, -dz);
          } else {
            dx = 0; dz = 0;
          }
        } else {
          // 追击玩家（带横向摆动绕开障碍）
          if (distP > 0.6) { dx = dxp / distP; dz = dzp / distP; }
          const wig = Math.sin(this.age * 4.7 + (this.seedPhase || 0)) * 0.45;
          const wdx = dx - dz * wig, wdz = dz + dx * wig;
          const wl = Math.hypot(wdx, wdz) || 1;
          dx = wdx / wl; dz = wdz / wl;
          this.yaw = Math.atan2(-dx, -dz);
          // 卡住时跳跃
          if (this.stuckT > 0.3 && this.onGround) {
            this.vel[1] = 8.2;
            this.stuckT = 0;
          }
        }
        if (def.explode && distP < 3.1 && Math.abs(ctx.playerPos[1] - this.pos[1]) < 3) {
          this.fuse += dt;
          if (this.fuse >= 1.4) this.exploded = true;
        } else if (def.explode) {
          this.fuse = Math.max(0, this.fuse - dt * 2.5);
        }
      } else {
        // 被动或白天：漫游；被打后逃跑
        if (hurt && distP < 8) {
          dx = -dxp / Math.max(0.5, distP);
          dz = -dzp / Math.max(0.5, distP);
          this.yaw = Math.atan2(-dx, -dz);
        } else {
          this.wanderT -= dt;
          if (this.wanderT <= 0) {
            this.wanderT = 2 + rand() * 3;
            if (rand() < 0.3) { this.wanderX = 0; this.wanderZ = 0; }
            else {
              const a = rand() * Math.PI * 2;
              this.wanderX = Math.cos(a); this.wanderZ = Math.sin(a);
              this.yaw = a;
            }
          }
          dx = this.wanderX; dz = this.wanderZ;
        }
        this.fuse = 0;
      }

      // 物理
      const oldX = this.pos[0], oldZ = this.pos[2];
      this.vel[0] += (dx * speed - this.vel[0]) * Math.min(1, 8 * dt);
      this.vel[2] += (dz * speed - this.vel[2]) * Math.min(1, 8 * dt);
      if (this.inWater) {
        this.vel[1] -= 6 * dt;
        this.vel[1] = Math.max(this.vel[1], -1.6);
      } else {
        this.vel[1] -= 26 * dt;
      }
      this.vel[1] = Math.max(this.vel[1], -50);
      this.moveAxis(0, this.vel[0] * dt);
      this.moveAxis(2, this.vel[2] * dt);
      if (Math.hypot(this.pos[0] - oldX, this.pos[2] - oldZ) < (speed * dt * 0.3) && (dx || dz)) {
        this.stuckT += dt;
      } else this.stuckT = 0;
      this.moveAxis(1, this.vel[1] * dt);
      // 世界边界
      this.pos[0] = MC.clamp(this.pos[0], 0.3, W - 0.3);
      this.pos[2] = MC.clamp(this.pos[2], 0.3, D - 0.3);
      if (this.pos[1] < -10) { this.dead = true; }
      // 地面检测
      const b = this.box();
      this.onGround = this._solidBelow(b);
    }
    _solidBelow(b) {
      const w = this.world;
      for (let x = Math.floor(b.x0); x <= Math.floor(b.x1 - 1e-9); x++) {
        for (let z = Math.floor(b.z0); z <= Math.floor(b.z1 - 1e-9); z++) {
          if (MC.isSolid(w.getBlock(x, Math.floor(b.y0 - 0.08), z))) return true;
        }
      }
      return false;
    }
    damage(dmg, kx, kz) {
      this.hp -= dmg;
      this.flash = 0.25;
      this.vel[0] += kx * 6;
      this.vel[2] += kz * 6;
      if (this.hp <= 0) this.dead = true;
    }
  };

  // 爆炸：摧毁方块（保留基岩），返回被摧毁的方块坐标列表
  MC.explode = function (world, cx, cy, cz, radius, rng) {
    const rand = rng || Math.random;
    const destroyed = [];
    const R = Math.ceil(radius);
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        for (let dz = -R; dz <= R; dz++) {
          const d = Math.hypot(dx, dy, dz);
          if (d > radius * (0.7 + 0.3 * rand())) continue;
          const x = cx + dx, y = cy + dy, z = cz + dz;
          if (!world.inBounds(x, y, z)) continue;
          const b = world.getBlock(x, y, z);
          if (b === B.AIR || b === B.BEDROCK || b === B.WATER) continue;
          world.setBlock(x, y, z, B.AIR);
          destroyed.push([x, y, z]);
        }
      }
    }
    return destroyed;
  };
})(typeof window !== 'undefined' ? window : globalThis);
