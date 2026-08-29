/* ============================================================
   selftest.js — 自检测试套件（Node 与浏览器 ?selftest=1 共用）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  const B = MC.BID, W = MC.W, H = MC.H, D = MC.D;

  MC.selftest = {
    run() {
      const results = [];
      const t = (name, fn) => {
        const t0 = Date.now();
        try { fn(); results.push({ ok: true, name: name, ms: Date.now() - t0 }); }
        catch (e) { results.push({ ok: false, name: name, err: (e && e.message) || String(e) }); }
      };
      const eq = (a, b, msg) => { if (a !== b) throw new Error((msg || '') + ' 期望 ' + b + ' 实际 ' + a); };
      const ok = (c, msg) => { if (!c) throw new Error(msg || '断言失败'); };

      // ---- 随机数与噪声 ----
      t('RNG 确定性', () => {
        const a = MC.mulberry32(42), b = MC.mulberry32(42);
        for (let i = 0; i < 10; i++) eq(a(), b(), 'RNG 不一致');
      });
      t('2D 噪声范围与确定性', () => {
        const n1 = new MC.VNoise2(7), n2 = new MC.VNoise2(7);
        for (let i = 0; i < 2000; i++) {
          const v = n1.noise(i * 0.37, i * 0.91);
          if (!(v >= 0 && v <= 1)) throw new Error('噪声越界: ' + v);
          eq(v, n2.noise(i * 0.37, i * 0.91), '噪声不一致');
        }
      });
      t('3D 噪声范围', () => {
        const n = new MC.VNoise3(11);
        for (let i = 0; i < 2000; i++) {
          const v = n.noise(i * 0.31, i * 0.17, i * 0.23);
          if (!(v >= 0 && v <= 1)) throw new Error('噪声越界: ' + v);
        }
      });

      // ---- 世界生成 ----
      const seed = 20240719;
      const world = new MC.World(seed);
      t('世界生成', () => { world.generate(); });
      t('地形统计', () => {
        let land = 0, water = 0, bedrockOK = true, snowy = 0, sand = 0;
        for (let x = 0; x < W; x += 3) {
          for (let z = 0; z < D; z += 3) {
            const h = world.heightMap[x + z * W];
            const top = world.getBlock(x, h, z);
            if (top === B.GRASS || top === B.SNOW) land++;
            if (top === B.SNOW) snowy++;
            if (h < MC.WATER_LEVEL) water++;
            if (top === B.SAND) sand++;
            if (world.getBlock(x, 0, z) !== B.BEDROCK) bedrockOK = false;
          }
        }
        if (!bedrockOK) throw new Error('底部不是基岩');
        if (land < 3000) throw new Error('陆地太少: ' + land);
        if (water < 800) throw new Error('海洋/湖泊太少: ' + water);
        if (snowy < 50) throw new Error('没有雪顶');
        if (sand < 300) throw new Error('沙滩太少: ' + sand);
      });
      t('树木与花草生成', () => {
        let logs = 0, leaves = 0, flowers = 0;
        for (let cz = 0; cz < MC.CZS; cz++) {
          for (let cx = 0; cx < MC.CXS; cx++) {
            const ch = world.chunks[cz * MC.CXS + cx];
            for (let i = 0; i < ch.length; i += 7) {
              const b = ch[i];
              if (b === B.LOG || b === B.BIRCH_LOG) logs++;
              else if (b === B.LEAVES || b === B.BIRCH_LEAVES) leaves++;
              else if (b === B.DANDELION || b === B.POPPY || b === B.TALLGRASS) flowers++;
            }
          }
        }
        if (logs < 200) throw new Error('树木太少: ' + logs);
        if (leaves < logs * 3) throw new Error('树叶太少');
        if (flowers < 300) throw new Error('花草太少: ' + flowers);
      });
      t('矿脉生成', () => {
        let coal = 0, iron = 0, diamond = 0;
        for (let cz = 0; cz < MC.CZS; cz++) {
          for (let cx = 0; cx < MC.CXS; cx++) {
            const ch = world.chunks[cz * MC.CXS + cx];
            for (let i = 0; i < ch.length; i += 11) {
              const b = ch[i];
              if (b === B.COAL) coal++;
              else if (b === B.IRON) iron++;
              else if (b === B.DIAMOND) diamond++;
            }
          }
        }
        if (coal < 400) throw new Error('煤矿太少: ' + coal);
        if (iron < 150) throw new Error('铁矿太少: ' + iron);
        if (diamond < 30) throw new Error('钻石太少: ' + diamond);
      });
      t('出生点', () => {
        const s = world.findSpawn();
        ok(s.x > 0 && s.x < W && s.z > 0 && s.z < D, '出生点越界');
        const h = world.heightMap[Math.floor(s.x) + Math.floor(s.z) * W];
        if (h < MC.WATER_LEVEL + 1) throw new Error('出生点在水里');
      });

      // ---- 光照 ----
      t('天空光', () => {
        MC.Light.skyAll(world);
        let surfaceOK = 0, deepOK = 0;
        for (let i = 0; i < 200; i++) {
          const x = 10 + ((i * 37) % 200), z = 10 + ((i * 53) % 200);
          const h = world.heightMap[x + z * W];
          // 找该列最上层的不透明方块（树冠也算），其天空光应为 15
          let topY = -1;
          for (let y = MC.H - 1; y >= 0; y--) {
            if (MC.isOpaque(world.getBlock(x, y, z))) { topY = y; break; }
          }
          if (topY >= 0 && world.skyLight(x, topY, z) === 15) surfaceOK++;
          const y = Math.max(1, h - 25);
          if (world.skyLight(x, y, z) < 3) deepOK++;
        }
        if (surfaceOK < 180) throw new Error('地表天空光不为 15: ' + surfaceOK);
        if (deepOK < 170) throw new Error('地下不够暗: ' + deepOK);
      });
      t('方块光 BFS', () => {
        // 在高处放火把，水平传播应畅通
        const x = 130, z = 130, y = 60;
        world.setBlock(x, y, z, B.TORCH);
        MC.Light.blockRegion(world, x, z);
        const l = world.blockLight(x, y, z);
        if (l < 13 || l > 15) throw new Error('火把亮度错误: ' + l);
        if (world.blockLight(x + 3, y, z) < 8) throw new Error('光未水平传播');
        if (world.blockLight(x, y - 3, z) < 8) throw new Error('光未向下传播');
        world.setBlock(x, y, z, B.AIR);
        MC.Light.blockRegion(world, x, z);
        eq(world.blockLight(x, y, z), 0, '移除火把后光未消失');
      });

      // ---- 网格 ----
      const tiles = MC.makeTileUvs(MC.TILE_NAMES);
      t('区块网格构建', () => {
        const m = MC.meshChunk(world, 8, 8, tiles);
        if (m.opaque.length === 0) throw new Error('不透明网格为空');
        for (let i = 0; i < m.opaque.length; i++) {
          if (!isFinite(m.opaque[i])) throw new Error('网格含 NaN');
        }
        for (let i = 0; i < m.cutout.length; i++) {
          if (!isFinite(m.cutout[i])) throw new Error('cutout 网格含 NaN');
        }
        for (let i = 0; i < m.blend.length; i++) {
          if (!isFinite(m.blend[i])) throw new Error('blend 网格含 NaN');
        }
        if (m.opaque.length % 72 !== 0) throw new Error('顶点数不对齐');
      });
      t('水体网格', () => {
        // 找一个含水的区块
        let found = null;
        for (let cz = 0; cz < MC.CZS && !found; cz++) {
          for (let cx = 0; cx < MC.CXS && !found; cx++) {
            const ch = world.chunks[cz * MC.CXS + cx];
            for (let i = 0; i < ch.length; i++) {
              if (ch[i] === B.WATER) { found = [cx, cz]; break; }
            }
          }
        }
        if (!found) throw new Error('世界没有水');
        const m = MC.meshChunk(world, found[0], found[1], tiles);
        if (m.blend.length === 0) throw new Error('水域区块没有透明网格');
      });

      // ---- 玩家物理 ----
      const player = new MC.Player(world);
      t('玩家落地', () => {
        player.pos = [128, 68, 128];
        player.vel = [0, 0, 0];
        player.fly = false;
        for (let i = 0; i < 300; i++) player.step(1 / 60, {});
        if (!player.onGround) throw new Error('未落地');
        const g = player.solidInBox(
          player.pos[0] - 0.3, player.pos[1] - 0.1, player.pos[2] - 0.3,
          player.pos[0] + 0.3, player.pos[1] + 0.02, player.pos[2] + 0.3);
        if (!g) throw new Error('脚下没有实体支撑');
      });
      t('玩家水平碰撞', () => {
        // 前进 + 自动跳跃 4 秒，应能移动且不穿墙
        const s = world.findSpawn();
        player.pos = [s.x, s.y, s.z];
        player.vel = [0, 0, 0];
        for (let i = 0; i < 60; i++) player.step(1 / 60, {}); // 先站稳
        const x0 = player.pos[0], z0 = player.pos[2];
        for (let i = 0; i < 240; i++) player.step(1 / 60, { mx: 0, my: 1, jump: 1 });
        const moved = Math.hypot(player.pos[0] - x0, player.pos[2] - z0);
        if (moved < 2) throw new Error('玩家没有移动: ' + moved);
        const b = player.box();
        for (let x = Math.floor(b.x0); x <= Math.floor(b.x1 - 1e-9); x++) {
          for (let y = Math.floor(b.y0); y <= Math.floor(b.y1 - 1e-9); y++) {
            for (let z = Math.floor(b.z0); z <= Math.floor(b.z1 - 1e-9); z++) {
              if (MC.isSolid(world.getBlock(x, y, z))) throw new Error('玩家卡进方块');
            }
          }
        }
      });
      t('射线拾取', () => {
        const s = world.findSpawn();
        const h = world.heightMap[Math.floor(s.x) + Math.floor(s.z) * W];
        const hit = player.raycast(s.x, h + 5, s.z, 0, -1, 0, 10);
        if (!hit) throw new Error('未击中地面');
        eq(hit.y, h, '击中的方块不对');
        eq(hit.ny, 1, '法线方向不对');
      });

      // ---- 存档 ----
      t('存档往返', () => {
        const edits = [
          [130, 32, 130, B.PLANK],
          [131, 32, 130, B.GLASS],
          [200, 5, 201, B.TORCH]
        ];
        const str = MC.Save.serialize(world, {
          t: 0.5, days: 3, px: 1.5, py: 2.5, pz: 3.5, yaw: 0.7, pitch: -0.3,
          hot: [1, 2, 3, 4], edits: edits
        });
        const d = MC.Save.deserialize(str);
        eq(d.seed, seed, '种子不一致');
        eq(d.days, 3, '天数不一致');
        if (Math.abs(d.t - 0.5) > 1e-9) throw new Error('时间不一致');
        if (d.edits.length !== 3) throw new Error('改动数不一致');
        for (let i = 0; i < edits.length; i++) {
          for (let k = 0; k < 4; k++) eq(d.edits[i][k], edits[i][k], '改动 #' + i + ' 不一致');
        }
        eq(d.hot.length, 4, '快捷栏不一致');
      });
      t('存档应用到新世界', () => {
        const edits = [[131, 32, 131, B.BRICK], [132, 32, 131, B.BOOKSHELF]];
        const str = MC.Save.serialize(world, { t: 0.2, days: 1, px: 0, py: 0, pz: 0, yaw: 0, pitch: 0, hot: [], edits: edits });
        const d = MC.Save.deserialize(str);
        const w2 = new MC.World(d.seed);
        w2.generate();
        for (const e of d.edits) w2.setBlock(e[0], e[1], e[2], e[3]);
        eq(w2.getBlock(131, 32, 131), B.BRICK, '红砖未恢复');
        eq(w2.getBlock(132, 32, 131), B.BOOKSHELF, '书架未恢复');
        eq(w2.getBlock(131, 32, 130), world.getBlock(131, 32, 130), '其它方块被改动');
      });

      // ---- 背包 / 合成 / 工具 ----
      t('背包堆叠与移除', () => {
        const inv = new MC.Inv(36);
        eq(inv.add(B.DIRT, 100), 100, '应全部放入');
        eq(inv.count(B.DIRT), 100, '总数 100');
        eq(inv.add(B.DIRT, 100), 100, '再放 100');
        eq(inv.count(B.DIRT), 200, '总数 200');
        // 塞满剩余空间（泥土占 4 格：64+64+64+8，剩 32 格装石头）
        eq(inv.add(B.STONE, 64 * 36), 64 * 32, '塞满石头');
        eq(inv.canAdd(B.STONE, 5), 0, '石头已满');
        eq(inv.canAdd(B.DIRT, 5), 5, '泥土还可放');
        eq(inv.remove(B.DIRT, 50), 50, '移除 50');
        eq(inv.count(B.DIRT), 150, '剩余 150');
      });
      t('合成-木板与火把', () => {
        const grid = new Array(9).fill(null);
        grid[0] = { id: B.LOG, n: 2 };
        const res = MC.matchCraft(grid, 3, 3);
        ok(res && res.recipe.out[0] === B.PLANK, '未匹配木板');
        const made = MC.craftOnce(grid, 3, 3);
        eq(made.id, B.PLANK, '产物木板');
        eq(made.n, 4, '木板×4');
        eq(grid[0].n, 1, '原料减 1');
        const g2 = new Array(9).fill(null);
        g2[0] = { id: MC.IID.COAL, n: 3 };
        g2[3] = { id: MC.IID.STICK, n: 5 };
        const made2 = MC.craftOnce(g2, 3, 3);
        eq(made2.id, B.TORCH, '产物火把');
        eq(made2.n, 4, '火把×4');
      });
      t('合成-工作台与工具', () => {
        const g = new Array(9).fill(null);
        g[0] = { id: B.PLANK, n: 2 }; g[1] = { id: B.PLANK, n: 2 };
        g[2] = { id: B.PLANK, n: 2 }; g[3] = { id: B.PLANK, n: 2 };
        const made = MC.craftOnce(g, 2, 2);
        eq(made.id, B.CRAFT_TABLE, '应合成工作台');
        const g2 = new Array(9).fill(null);
        g2[0] = { id: B.PLANK, n: 3 }; g2[1] = { id: B.PLANK, n: 3 }; g2[2] = { id: B.PLANK, n: 3 };
        g2[4] = { id: MC.IID.STICK, n: 2 }; g2[7] = { id: MC.IID.STICK, n: 2 };
        ok(!MC.matchCraft(g2, 2, 2), '2×2 不应合成镐');
        const m = MC.matchCraft(g2, 3, 3);
        ok(m && m.recipe.out[0] === MC.IID.WOOD_PICK, '3×3 应合成木镐');
        const g3 = new Array(9).fill(null);
        g3[0] = { id: B.COBBLE, n: 3 }; g3[1] = { id: B.COBBLE, n: 3 }; g3[2] = { id: B.COBBLE, n: 3 };
        g3[4] = { id: MC.IID.STICK, n: 2 }; g3[7] = { id: MC.IID.STICK, n: 2 };
        const m2 = MC.matchCraft(g3, 3, 3);
        ok(m2 && m2.recipe.out[0] === MC.IID.STONE_PICK, '应合成石镐');
      });
      t('挖掘时间与掉落规则', () => {
        ok(MC.breakTime(B.STONE, null) > MC.breakTime(B.STONE, MC.IID.STONE_PICK), '石镐应更快');
        ok(MC.breakTime(B.STONE, MC.IID.STONE_PICK) < MC.breakTime(B.STONE, MC.IID.WOOD_PICK), '石镐快于木镐');
        eq(MC.canDrop(B.STONE, null), false, '徒手不掉落');
        eq(MC.canDrop(B.STONE, MC.IID.WOOD_PICK), true, '木镐可掉落');
        ok(MC.DROPS[B.COAL][0] === MC.IID.COAL, '煤矿掉煤炭');
        ok(MC.DROPS[B.GLASS] === null, '玻璃无掉落');
        eq(MC.attackDamage(MC.IID.STONE_SWORD), 5, '石剑伤害');
        eq(MC.attackDamage(null), 1, '空手伤害');
      });
      t('工具耐久', () => {
        const s = { id: MC.IID.WOOD_PICK, n: 1, dur: 3 };
        eq(MC.useTool(s), false, '第一次不坏');
        eq(MC.useTool(s), false, '第二次不坏');
        eq(MC.useTool(s), true, '第三次损坏');
      });

      // ---- 生物 ----
      t('生物模型网格', () => {
        for (const type of ['pig', 'zombie', 'creeper']) {
          const parts = MC.mobModel({ type: type, tiles: tiles, time: 0, sky: 15, block: 15 });
          ok(parts.length > 0, type + ' 模型为空');
          ok(parts.length % 12 === 0, type + ' 顶点数不对齐');
          for (let i = 0; i < parts.length; i++) {
            if (!isFinite(parts[i])) throw new Error(type + ' 模型含 NaN');
          }
        }
      });
      t('四边形必须输出 6 顶点', () => {
        // 每个四边形 = 两个三角形 = 6 顶点 × 12 float = 72 float
        const c = MC.meshCube(MC.BID.STONE, tiles, { x: 0, y: 0, z: 0, size: 1 });
        eq(c.length % 72, 0, 'meshCube 顶点数不是 6 的倍数: ' + c.length);
        eq(c.length, 72 * 6, 'meshCube 应为 6 面 × 6 顶点');
        const b = MC.meshBox(tiles, { x: 0, y: 0, z: 0, sx: 0.5, sy: 0.5, sz: 0.5 });
        eq(b.length % 72, 0, 'meshBox 顶点数不是 6 的倍数: ' + b.length);
        for (const type of ['pig', 'zombie', 'creeper', 'skeleton', 'sheep']) {
          const m = MC.mobModel({ type: type, tiles: tiles, time: 0, sky: 15, block: 15 });
          eq(m.length % 72, 0, type + ' 模型顶点数不是 6 的倍数: ' + m.length);
        }
      });
      t('生物落地', () => {
        const s = world.findSpawn();
        const m = new MC.Mob('pig', s.x + 5, s.y + 20, s.z + 5, world);
        let everGrounded = false;
        // rng 恒为 0.1 → 猪保持原地不动，只做自由落体
        for (let i = 0; i < 400; i++) {
          m.step(1 / 60, { playerPos: [s.x, s.y, s.z], rng: () => 0.1, dayF: 1 });
          if (m.onGround) everGrounded = true;
        }
        ok(everGrounded, '猪从未落地');
        ok(m.pos[1] > s.y - 2, '猪掉出世界');
      });
      t('僵尸追击玩家', () => {
        const s = world.findSpawn();
        let zx = Math.floor(s.x) + 14, zz = Math.floor(s.z) + 2;
        // 找无树空地
        for (let i = 0; i < 40; i++) {
          const h = world.surfaceY(zx, zz);
          if (h > MC.WATER_LEVEL && world.getBlock(zx, h + 1, zz) === B.AIR) break;
          zx += 1;
        }
        const h = world.surfaceY(zx, zz);
        const m = new MC.Mob('zombie', zx + 0.5, h + 1, zz + 0.5, world);
        const pp = [zx + 16, h + 1, zz];
        let minD = 1e9;
        for (let i = 0; i < 900; i++) {
          m.step(1 / 60, { playerPos: pp, rng: Math.random, dayF: 0.1 });
          minD = Math.min(minD, Math.hypot(m.pos[0] - pp[0], m.pos[2] - pp[2]));
        }
        if (minD >= 14) throw new Error('僵尸没有接近玩家: ' + minD.toFixed(1));
      });
      t('苦力怕引信爆炸', () => {
        const s = world.findSpawn();
        const m = new MC.Mob('creeper', s.x + 6, s.y, s.z + 6, world);
        for (let i = 0; i < 150; i++) {
          m.step(1 / 60, { playerPos: [m.pos[0] + 1, m.pos[1], m.pos[2]], rng: Math.random, dayF: 0.1 });
        }
        ok(m.exploded, '苦力怕应爆炸');
      });
      t('爆炸破坏方块', () => {
        const cx = 130, cz = 130;
        const h = world.heightMap[cx + cz * W];
        const y = h + 3;
        for (let dx = -4; dx <= 4; dx++) {
          for (let dz = -4; dz <= 4; dz++) world.setBlock(cx + dx, y, cz + dz, B.STONE);
        }
        const destroyed = MC.explode(world, cx, y, cz, 3.2, MC.mulberry32(9));
        if (destroyed.length < 4) throw new Error('爆炸破坏太少: ' + destroyed.length);
        eq(world.getBlock(cx, 0, cz), B.BEDROCK, '基岩不应被破坏');
        for (let dx = -4; dx <= 4; dx++) {
          for (let dz = -4; dz <= 4; dz++) world.setBlock(cx + dx, y, cz + dz, B.AIR);
        }
      });

      // ---- 生存 ----
      t('跌落伤害', () => {
        const s = world.findSpawn();
        const p2 = new MC.Player(world);
        p2.pos = [s.x, s.y + 16, s.z];
        p2.hp = 20;
        for (let i = 0; i < 400; i++) {
          p2.step(1 / 60, {});
          if (p2.recentFallDamage > 0) break;
        }
        ok(p2.recentFallDamage > 0, '高处跌落应有伤害: ' + p2.recentFallDamage);
        p2.damage(p2.recentFallDamage);
        ok(p2.hp < 20, '生命应减少: ' + p2.hp);
      });
      t('伤害无敌帧', () => {
        const p2 = new MC.Player(world);
        p2.hp = 20;
        eq(p2.damage(3), 3, '第一次受伤');
        eq(p2.damage(3), 0, '无敌帧内第二次不受伤');
      });

      // ---- 存档 v2 ----
      t('存档v2(背包/生命/模式)', () => {
        const inv = new MC.Inv(36);
        inv.add(B.PLANK, 20);
        inv.add(MC.IID.STONE_PICK, 1);
        const str = MC.Save.serialize(world, {
          t: 0.4, days: 2, px: 1, py: 2, pz: 3, yaw: 0, pitch: 0,
          hot: [1, 2, 3], edits: [], inv: inv.toJSON(), hp: 13, mode: 1
        });
        const d = MC.Save.deserialize(str);
        eq(d.hp, 13, '生命未保存');
        eq(d.mode, 1, '模式未保存');
        const inv2 = MC.Inv.fromJSON(d.inv, 36);
        eq(inv2.count(B.PLANK), 20, '木板未保存');
        eq(inv2.count(MC.IID.STONE_PICK), 1, '石镐未保存');
        ok(inv2.slots.some(s => s && s.id === MC.IID.STONE_PICK && s.dur === 132), '工具耐久未保存');
      });
      t('旧存档兼容', () => {
        const v1 = JSON.stringify({ v: 1, seed: 5, t: 0.5, days: 1, px: 1, py: 2, pz: 3, yaw: 0, pitch: 0, hot: [], edits: '' });
        const d = MC.Save.deserialize(v1);
        eq(d.seed, 5, '种子');
        eq(d.hp, 20, '默认生命 20');
        eq(d.mode, 1, '默认生存');
        ok(d.inv === null, '无背包');
        eq(d.edits.length, 0, '无改动');
      });

      // ---- 熔炉 / 生长 / 新方块 ----
      t('熔炉冶炼', () => {
        const fd = MC.newFurnaceData();
        fd.in = { id: B.IRON, n: 3 };
        fd.fuel = { id: MC.IID.COAL, n: 2 };
        let produced = 0;
        // 煤炭 80 秒 ×2 份 = 160 秒，3 个铁矿 ×10 秒 = 30 秒；跑 240 秒
        for (let i = 0; i < 240 * 60; i++) produced += MC.furnaceTick(fd, 1 / 60);
        eq(produced, 3, '应冶炼 3 个');
        eq(fd.out.id, MC.IID.IRON_INGOT, '产出铁锭');
        eq(fd.out.n, 3, '铁锭×3');
        eq(fd.in, null, '输入耗尽');
        eq(fd.fuel, null, '燃料耗尽');
      });
      t('熔炉燃料与输出上限', () => {
        const fd = MC.newFurnaceData();
        fd.in = { id: B.SAND, n: 64 };
        fd.fuel = { id: MC.IID.COAL, n: 1 };
        let produced = 0;
        for (let i = 0; i < 120 * 60; i++) produced += MC.furnaceTick(fd, 1 / 60);
        ok(produced > 0 && produced < 64, '产出受限: ' + produced);
        eq(fd.out.id, B.GLASS, '产出玻璃');
      });
      t('熔炉序列化', () => {
        const fd = MC.newFurnaceData();
        fd.in = { id: B.IRON, n: 2 };
        fd.fuel = { id: MC.IID.COAL, n: 1 };
        fd.out = { id: MC.IID.IRON_INGOT, n: 5 };
        fd.progress = 3.5; fd.burnLeft = 12;
        const fd2 = MC.furnaceFromJSON(MC.furnaceToJSON(fd));
        eq(fd2.in.id, B.IRON, '输入');
        eq(fd2.in.n, 2, '输入数量');
        eq(fd2.out.n, 5, '输出数量');
        eq(fd2.progress, 3.5, '进度');
        eq(fd2.burnLeft, 12, '燃烧');
      });
      t('树苗生长', () => {
        const s = world.findSpawn();
        const x = Math.floor(s.x) + 8, z = Math.floor(s.z) + 3;
        const h = world.surfaceY(x, z);
        if (h <= MC.WATER_LEVEL) return; // 跳过水域
        world.setBlock(x, h + 1, z, B.SAPLING);
        MC.Light.skyChunk(world, x >> 4, z >> 4);
        const grown = MC.tryGrowSapling(world, x, h + 1, z);
        ok(grown, '树苗应生长');
        const trunk = world.getBlock(x, h + 1, z);
        ok(trunk === B.LOG || trunk === B.BIRCH_LOG, '长出树干: ' + trunk);
        // 清理：砍掉这棵树（把新长出的木头清掉）
        for (let dy = 0; dy <= 7; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
              const b2 = world.getBlock(x + dx, h + 1 + dy, z + dz);
              if (b2 === B.LOG || b2 === B.BIRCH_LOG || b2 === B.LEAVES || b2 === B.BIRCH_LEAVES) {
                world.setBlock(x + dx, h + 1 + dy, z + dz, B.AIR);
              }
            }
          }
        }
        MC.Light.skyChunk(world, x >> 4, z >> 4);
      });
      t('骷髅远程AI', () => {
        const s = world.findSpawn();
        const m = new MC.Mob('skeleton', s.x + 8, s.y, s.z, world);
        const pp = [s.x, s.y, s.z];
        let shots = 0;
        for (let i = 0; i < 60 * 30; i++) {
          m.step(1 / 60, { playerPos: pp, rng: Math.random, dayF: 0.1 });
          if (m.shootReq) { shots++; m.shootReq = null; }
        }
        ok(shots >= 3, '骷髅 30 秒应射箭多次: ' + shots);
      });
      t('新方块数据完整', () => {
        for (const id of [B.FURNACE, B.TNT, B.SAPLING, B.FENCE, B.DOOR, B.WOOL_WHITE]) {
          ok(MC.BLOCKS[id], '方块 ' + id + ' 未定义');
          ok(MC.ITEMS[id], '物品 ' + id + ' 未定义');
          ok(MC.tileIndex(MC.ITEMS[id].icon) >= 0, '贴图缺失: ' + MC.ITEMS[id].icon);
        }
        ok(MC.SMELT_OF[B.IRON], '铁矿可冶炼');
        ok(MC.FUEL[MC.IID.COAL], '煤是燃料');
        ok(MC.RECIPES.some(r => r.out[0] === B.FURNACE), '有熔炉配方');
        ok(MC.RECIPES.some(r => r.out[0] === MC.IID.IRON_PICK), '有铁镐配方');
        ok(MC.RECIPES.some(r => r.out[0] === B.TNT), '有TNT配方');
      });
      t('新生物模型', () => {
        for (const type of ['skeleton', 'sheep']) {
          const parts = MC.mobModel({ type: type, tiles: tiles, time: 0, sky: 15, block: 15 });
          ok(parts.length > 0, type + ' 模型为空');
          for (let i = 0; i < parts.length; i++) {
            if (!isFinite(parts[i])) throw new Error(type + ' 模型含 NaN');
          }
        }
      });

      t('图集布局与UV', () => {
        const n = MC.TILE_NAMES.length;
        for (let i = 0; i < n; i++) {
          const r = MC.tileRect(i);
          if (r.x < 1 || r.y < 1 || r.x + r.w > MC.ATLAS_SIZE || r.y + r.h > MC.ATLAS_SIZE) {
            throw new Error('贴图 ' + i + ' 超出图集范围: ' + JSON.stringify(r));
          }
        }
        const uvs = MC.makeTileUvs(MC.TILE_NAMES);
        for (const name of MC.TILE_NAMES) {
          const t = uvs[name];
          if (!t || t.u0 < 0 || t.u1 > 1 || t.v0 < 0 || t.v1 > 1 || t.u0 >= t.u1 || t.v0 >= t.v1) {
            throw new Error('UV 非法: ' + name);
          }
        }
      });

      t('方块底面位置正确', () => {
        // 悬浮方块：所有顶点 y 必须在 [y, y+1] 内（底面不得掉到 y-1）
        const bx = 200, bz = 200, by = 60;
        world.setBlock(bx, by, bz, B.STONE);
        const m = MC.meshChunk(world, bx >> 4, bz >> 4, tiles);
        let faces = 0;
        for (let i = 0; i < m.opaque.length; i += 12) {
          const x = m.opaque[i], y = m.opaque[i + 1], z = m.opaque[i + 2];
          if (x >= bx - 0.01 && x <= bx + 1.01 && z >= bz - 0.01 && z <= bz + 1.01 &&
            y >= by - 1.5 && y <= by + 1.5) {
            faces++;
            if (y < by - 0.01 || y > by + 1.01) throw new Error('悬浮方块顶点越界: y=' + y);
          }
        }
        ok(faces >= 24, '悬浮方块应有 4 面以上: ' + faces);
        world.setBlock(bx, by, bz, B.AIR);
        // 手持方块：y 应在 [-0.5, 0.5]（size=1）
        const c = MC.meshCube(B.STONE, tiles, { x: 0, y: 0, z: 0, size: 1 });
        for (let i = 0; i < c.length; i += 12) {
          const y = c[i + 1];
          if (y < -0.51 || y > 0.51) throw new Error('手持方块顶点越界: y=' + y);
        }
      });

      // ---- 农场 / 水桶 / 弓箭 ----
      t('耕地水合检测', () => {
        const s = world.findSpawn();
        const x = Math.floor(s.x) + 6, z = Math.floor(s.z) + 2;
        const h = world.surfaceY(x, z);
        const fy = Math.max(1, h - 1);
        world.setBlock(x, fy, z, B.FARMLAND);
        // 无水：不水合
        eq(MC.farmHydrated(world, x, fy, z), false, '无水时不应水合');
        // 3 格外放水
        world.setBlock(x + 3, fy, z, B.WATER);
        eq(MC.farmHydrated(world, x, fy, z), true, '3格水应水合');
        // 清理
        world.setBlock(x, fy, z, B.AIR);
        world.setBlock(x + 3, fy, z, B.AIR);
      });
      t('小麦生长', () => {
        const s = world.findSpawn();
        const x = Math.floor(s.x) + 9, z = Math.floor(s.z) + 2;
        const h = world.surfaceY(x, z);
        if (h <= MC.WATER_LEVEL) return;
        const fy = h;
        world.setBlock(x, fy, z, B.FARMLAND);
        world.setBlock(x + 3, fy, z, B.WATER);
        world.setBlock(x, fy + 1, z, B.WHEAT0);
        MC.Light.skyChunk(world, x >> 4, z >> 4);
        // 白天天空光下应生长
        const ns = MC.tryGrowWheat(world, x, fy + 1, z);
        eq(ns, 1, '小麦应生长到阶段1');
        // 无耕地则不长
        world.setBlock(x, fy, z, B.DIRT);
        eq(MC.tryGrowWheat(world, x, fy + 1, z), null, '无耕地不应生长');
        // 清理
        world.setBlock(x, fy, z, B.AIR);
        world.setBlock(x, fy + 1, z, B.AIR);
        world.setBlock(x + 3, fy, z, B.AIR);
        MC.Light.skyChunk(world, x >> 4, z >> 4);
      });
      t('水桶交互', () => {
        const s = world.findSpawn();
        const x = Math.floor(s.x) + 12, z = Math.floor(s.z) + 2;
        const h = world.surfaceY(x, z);
        const wy = Math.max(2, h - 2);
        // 放一桶水
        world.setBlock(x, wy, z, B.WATER);
        const r1 = MC.tryBucket(world, MC.IID.BUCKET, x, wy, z);
        ok(r1 && r1.give === MC.IID.WATER_BUCKET, '空桶应取到水桶');
        eq(world.getBlock(x, wy, z), B.AIR, '水源应被取走');
        // 倒出（放置由游戏层用 setBlock 执行）
        const r2 = MC.tryBucket(world, MC.IID.WATER_BUCKET, x, wy, z);
        ok(r2 && r2.give === MC.IID.BUCKET, '水桶应倒出变空桶');
        if (r2.setBlock) world.setBlock(r2.setBlock[0], r2.setBlock[1], r2.setBlock[2], r2.setBlock[3]);
        eq(world.getBlock(x, wy, z), B.WATER, '水应被放回');
        // 岩浆桶
        world.setBlock(x, wy, z, B.LAVA);
        const r3 = MC.tryBucket(world, MC.IID.BUCKET, x, wy, z);
        ok(r3 && r3.give === MC.IID.LAVA_BUCKET, '空桶应取到岩浆桶');
        const r4 = MC.tryBucket(world, MC.IID.LAVA_BUCKET, x, wy, z);
        ok(r4 && r4.give === MC.IID.BUCKET, '岩浆桶应倒出变空桶');
        if (r4.setBlock) world.setBlock(r4.setBlock[0], r4.setBlock[1], r4.setBlock[2], r4.setBlock[3]);
        eq(world.getBlock(x, wy, z), B.LAVA, '岩浆应被放回');
        // 对非液体空桶无效
        eq(MC.tryBucket(world, MC.IID.BUCKET, x, wy + 2, z), null, '对空气取水无效');
        world.setBlock(x, wy, z, B.AIR);
      });
      t('新配方存在', () => {
        for (const out of [MC.IID.BOW, MC.IID.ARROW, MC.IID.BUCKET, MC.IID.BREAD,
          MC.IID.WOOD_HOE, MC.IID.STONE_HOE, MC.IID.IRON_HOE]) {
          ok(MC.RECIPES.some(r => r.out[0] === out), '缺少配方: ' + out);
        }
        // 弓配方匹配：[' SX','S X',' SX']，S=木棍 X=线
        const g = new Array(9).fill(null);
        g[1] = { id: MC.IID.STICK, n: 2 };
        g[2] = { id: MC.IID.STRING, n: 2 };
        g[3] = { id: MC.IID.STICK, n: 2 };
        g[5] = { id: MC.IID.STRING, n: 2 };
        g[7] = { id: MC.IID.STICK, n: 2 };
        g[8] = { id: MC.IID.STRING, n: 2 };
        const m = MC.matchCraft(g, 3, 3);
        ok(m && m.recipe.out[0] === MC.IID.BOW, '弓配方应匹配');
      });
      t('蜘蛛AI与模型', () => {
        const parts = MC.mobModel({ type: 'spider', tiles: tiles, time: 0, sky: 15, block: 15 });
        ok(parts.length > 0 && parts.length % 72 === 0, '蜘蛛模型非法');
        const s = world.findSpawn();
        const m = new MC.Mob('spider', s.x + 6, s.y, s.z, world);
        let minD = 1e9;
        const pp = [s.x, s.y, s.z];
        for (let i = 0; i < 600; i++) {
          m.step(1 / 60, { playerPos: pp, rng: Math.random, dayF: 0.1 });
          minD = Math.min(minD, Math.hypot(m.pos[0] - pp[0], m.pos[2] - pp[2]));
        }
        if (minD >= 5) throw new Error('蜘蛛夜间未追击: ' + minD.toFixed(1));
      });

      // ---- 牛 / 护甲 / 床 / 钓鱼 ----
      t('牛模型与数据', () => {
        const parts = MC.mobModel({ type: 'cow', tiles: tiles, time: 0, sky: 15, block: 15 });
        ok(parts.length > 0 && parts.length % 72 === 0, '牛模型非法');
        ok(MC.ITEMS[MC.IID.LEATHER] && MC.ITEMS[MC.IID.BEEF] && MC.ITEMS[MC.IID.COOKED_BEEF], '牛产物缺失');
        ok(MC.SMELT_OF[MC.IID.BEEF], '牛肉可烤');
        ok(MC.SMELT_OF[MC.IID.FISH], '鱼可烤');
      });
      t('护甲减伤', () => {
        const slots = new Array(40).fill(null);
        eq(MC.applyArmor(slots, 10)[0], 10, '无护甲不减伤');
        slots[36] = { id: MC.IID.IRON_HELMET, n: 1, dur: 165 };
        slots[37] = { id: MC.IID.IRON_CHEST, n: 1, dur: 240 };
        slots[38] = { id: MC.IID.IRON_LEGS, n: 1, dur: 225 };
        slots[39] = { id: MC.IID.IRON_BOOTS, n: 1, dur: 195 };
        const d = MC.applyArmor(slots, 10)[0];
        if (Math.abs(d - 4) > 0.01) throw new Error('铁甲应减伤到 4: ' + d);
        eq(MC.armorPoints(slots), 15, '护甲点 15');
        const broken = MC.damageArmor(slots);
        eq(broken.length, 0, '不应立即损坏');
        eq(slots[36].dur, 164, '耐久-1');
      });
      t('钓鱼收获表', () => {
        const r = MC.mulberry32(7);
        let fish = 0;
        const total = 200;
        for (let i = 0; i < total; i++) {
          if (MC.rollFishing(r) === MC.IID.FISH) fish++;
        }
        ok(fish > 80 && fish < 160, '鱼概率应在 ~62%: ' + fish);
      });
      t('床数据与配方', () => {
        ok(MC.BLOCKS[B.BED] && MC.ITEMS[B.BED], '床未定义');
        ok(MC.RECIPES.some(r => r.out[0] === B.BED), '床配方缺失');
        ok(MC.DROPS[B.BED], '床掉落缺失');
        ok(MC.RECIPES.some(r => r.out[0] === MC.IID.IRON_CHEST), '铁胸甲配方缺失');
        ok(MC.RECIPES.some(r => r.out[0] === MC.IID.FISHING_ROD), '钓鱼竿配方缺失');
      });

      // ---- 火焰 / 液体反应 ----
      t('火焰蔓延与熄灭', () => {
        const s = world.findSpawn();
        const x = Math.floor(s.x) + 20, z = Math.floor(s.z) + 4;
        const h = world.surfaceY(x, z);
        const y = Math.max(2, h - 2);
        // 平台 + 同层相邻木板 + 下层木板
        world.setBlock(x, y, z, B.STONE);
        world.setBlock(x + 1, y, z, B.PLANK);
        world.setBlock(x + 2, y + 1, z, B.PLANK); // 与火同层相邻
        world.setBlock(x + 1, y + 1, z, B.FIRE);
        const rng = MC.mulberry32(5);
        let spreadToPlank = false;
        for (let i = 0; i < 60 && !spreadToPlank; i++) {
          const ev = MC.fireTick(world, x + 1, y + 1, z, rng);
          if (ev.spread.some(sp => sp[0] === x + 2 && sp[1] === y + 1)) spreadToPlank = true;
        }
        ok(spreadToPlank, '火焰应蔓延到相邻木板');
        // 火焰不会把石头变成火
        const ev2 = MC.fireTick(world, x + 1, y + 1, z, MC.mulberry32(9));
        ok(!ev2.spread.some(sp => sp[0] === x), '火焰不应蔓延到石头');
        // TNT 引燃
        world.setBlock(x + 2, y + 1, z, B.TNT);
        const ev3 = MC.fireTick(world, x + 1, y + 1, z, () => 0.01);
        ok(ev3.igniteTnt.some(t => t[0] === x + 2), '火焰应引燃 TNT');
        // 清理
        for (const [bx, by2] of [[x, y], [x + 1, y], [x + 1, y + 1], [x + 2, y + 1]]) {
          world.setBlock(bx, by2, z, B.AIR);
        }
        MC.Light.skyChunk(world, x >> 4, z >> 4);
      });
      t('水岩浆反应', () => {
        const s = world.findSpawn();
        const x = Math.floor(s.x) + 24, z = Math.floor(s.z) + 4;
        const h = world.surfaceY(x, z);
        const y = Math.max(2, h - 2);
        // 岩浆源 + 在旁边倒水 → 黑曜石
        world.setBlock(x, y, z, B.LAVA);
        const reacts = MC.fluidReact(world, x + 1, y, z, B.WATER);
        ok(reacts.some(r => r[0] === x && r[3] === B.OBSIDIAN), '水+岩浆应产生黑曜石');
        // 水 + 在旁边倒岩浆 → 石头
        world.setBlock(x + 3, y, z, B.WATER);
        const reacts2 = MC.fluidReact(world, x + 4, y, z, B.LAVA);
        ok(reacts2.some(r => r[0] === x + 3 && r[3] === B.STONE), '岩浆+水应产生石头');
        // 清理
        for (const bx of [x, x + 1, x + 3, x + 4]) world.setBlock(bx, y, z, B.AIR);
      });
      t('黑曜石与打火石数据', () => {
        ok(MC.BLOCKS[B.OBSIDIAN] && MC.ITEMS[B.OBSIDIAN], '黑曜石未定义');
        ok(MC.BLOCKS[B.FIRE] && MC.BLOCKS[B.FIRE].special === 'fire', '火未定义');
        eq(MC.BREAK[B.OBSIDIAN].need, 3, '黑曜石需铁镐');
        ok(MC.canDrop(B.OBSIDIAN, MC.IID.IRON_PICK), '铁镐可挖黑曜石');
        eq(MC.canDrop(B.OBSIDIAN, MC.IID.STONE_PICK), false, '石镐不可挖黑曜石');
        ok(MC.RECIPES.some(r => r.out[0] === MC.IID.FLINT_STEEL), '打火石配方缺失');
        ok(MC.FLAMMABLE[B.PLANK] && !MC.FLAMMABLE[B.STONE] && !MC.FLAMMABLE[B.TNT], '可燃表错误');
      });

      // ---- 天气 ----
      t('天气状态机', () => {
        const rng = MC.mulberry32(3);
        let w = MC.weatherInit(rng);
        ok(w.state === 'clear' && w.next > 0, '初始应为晴天');
        // 快进直到变化
        for (let i = 0; i < 2000 && w.state === 'clear'; i++) w = MC.weatherStep(w, 1, rng);
        ok(w.state === 'rain' || w.state === 'storm', '应转为雨天或雷暴: ' + w.state);
        // 雨天持续有限
        for (let i = 0; i < 2000 && w.state !== 'clear'; i++) w = MC.weatherStep(w, 1, rng);
        eq(w.state, 'clear', '天气应回到晴天');
      });
      t('天气天空参数', () => {
        const c = MC.weatherSky('clear');
        eq(c.skyMul, 1, '晴天不改变光照');
        const r = MC.weatherSky('rain');
        ok(r.skyMul < 1 && r.fogMul < 1 && r.top, '雨天应变暗');
        const s = MC.weatherSky('storm');
        ok(s.skyMul < r.skyMul, '雷暴比雨天更暗');
      });
      t('雨天灭火', () => {
        const s = world.findSpawn();
        const x = Math.floor(s.x) + 30, z = Math.floor(s.z) + 4;
        const h = world.surfaceY(x, z);
        const y = h + 2;
        world.setBlock(x, y, z, B.FIRE);
        MC.Light.skyChunk(world, x >> 4, z >> 4);
        // 露天火焰（天空光 ≥14）应被雨熄灭
        let extinguished = false;
        for (let i = 0; i < 30 && !extinguished; i++) {
          const out = MC.rainExtinguish(world, [[x, y, z]], MC.mulberry32(11 + i));
          if (out.length > 0) extinguished = true;
        }
        ok(extinguished, '露天火焰应被雨熄灭');
        world.setBlock(x, y, z, B.AIR);
        MC.Light.skyChunk(world, x >> 4, z >> 4);
      });

      // ---- 重力方块 ----
      t('重力方块识别', () => {
        ok(MC.canFall(B.SAND) && MC.canFall(B.GRAVEL), '沙/沙砾应受重力');
        ok(!MC.canFall(B.STONE) && !MC.canFall(B.DIRT), '石头/泥土不应坠落');
      });
      t('悬空沙检测与触发', () => {
        const x = 210, z = 210;
        const h = world.surfaceY(x, z);
        const y = h + 4;
        world.setBlock(x, y, z, B.SAND);
        ok(MC.unsupported(world, x, y, z), '悬空沙应判定为无支撑');
        world.setBlock(x, y - 1, z, B.STONE);
        ok(!MC.unsupported(world, x, y, z), '有支撑时不应坠落');
        world.setBlock(x, y - 1, z, B.AIR);
        const trig = MC.triggerFalls(world, x, y - 1, z);
        ok(trig.length >= 1 && trig[0][0] === x && trig[0][1] === y, '移除支撑应触发坠落');
        world.setBlock(x, y, z, B.AIR);
      });
      t('坠落步进落地', () => {
        const x = 222, z = 222;
        const h = world.surfaceY(x, z);
        const y = h + 5;
        world.setBlock(x, y, z, B.SAND);
        const ent = { x: x, y: y, z: z, id: B.SAND, vy: 0 };
        let res = 'falling';
        for (let i = 0; i < 600 && res === 'falling'; i++) res = MC.fallStep(world, ent, 1 / 60);
        eq(res, 'landed', '沙应落地');
        const ly = Math.floor(ent.y) + 1;
        eq(world.getBlock(x, ly, z), B.SAND, '沙应放置在新位置');
        for (let yy = h; yy <= y; yy++) world.setBlock(x, yy, z, B.AIR);
      });
      t('稳定化扫描', () => {
        // 在洞穴上方放置悬空沙，稳定化应把它下落到最近的支撑面
        const x = 230, z = 230;
        const h = world.surfaceY(x, z);
        const y = h + 8;
        world.setBlock(x, y, z, B.GRAVEL);
        const moved = MC.stabilizeFalls(world);
        ok(moved >= 1, '稳定化应移动悬空沙砾');
        eq(world.getBlock(x, y, z), B.AIR, '原位置应为空气');
        // 沙砾应落在某处，且其下方有支撑（实心或沙）
        let gy = -1;
        for (let yy = h + 7; yy >= 1; yy--) {
          if (world.getBlock(x, yy, z) === B.GRAVEL) { gy = yy; break; }
        }
        ok(gy > 0, '沙砾应存在于下方某处');
        const below = world.getBlock(x, gy - 1, z);
        ok(MC.isSolid(below) || MC.canFall(below), '沙砾下方应有支撑: ' + below);
        // 正常有支撑的沙不应被移动
        const x2 = 236, z2 = 236;
        const h2 = world.surfaceY(x2, z2);
        world.setBlock(x2, h2 + 1, z2, B.SAND);
        MC.stabilizeFalls(world);
        ok(world.getBlock(x2, h2 + 1, z2) === B.SAND || MC.canFall(world.getBlock(x2, h2, z2)),
          '有支撑的沙不应凭空消失');
        world.setBlock(x2, h2 + 1, z2, B.AIR);
      });

      return results;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
