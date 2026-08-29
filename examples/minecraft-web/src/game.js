/* ============================================================
   game.js — 游戏主逻辑：世界生成/交互/生存/背包/合成/生物/存档（仅浏览器）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  if (typeof document === 'undefined') return;

  const B = MC.BID, I = MC.IID, W = MC.W, H = MC.H, D = MC.D, C = MC.CHUNK;
  const SAVE_KEY = 'mcweb-save-v1';

  MC.Game = class Game {
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.opts = opts || {};
      this.renderer = new MC.Renderer(canvas);
      this.tiles = this.renderer.tiles;
      this.state = 'title';
      this.world = null;
      this.player = null;
      this.mode = opts.mode !== undefined ? opts.mode : 1;  // 0=创造 1=生存
      this.hotbarCreative = [B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.PLANK, B.LOG, B.GLASS, B.TORCH, B.BRICK];
      this.inv = new MC.Inv(36);
      this.cursorStack = null;      // 背包界面鼠标携带
      this.craftGrid = new Array(9).fill(null);
      this.craftW = 2;              // 2×2 或 3×3
      this.invOpen = false;
      this.sel = 0;
      this.time = 0.45;
      this.totalDays = 0;
      this.dayLen = this.opts.daylen || 480;
      this.keys = {};
      this.mouse = { l: false, r: false };
      this.editMap = new Map();
      this.dirty = new Map();
      this.particles = [];
      this.mobs = [];
      this.arrows = [];
      this.furnaceData = new Map();   // 方块索引 → 熔炉状态
      this.furnaceOpen = null;        // {x,y,z} 或 null
      this.tntFuses = new Map();      // 方块索引 → 剩余引信时间
      this.saplingAges = new Map();   // 方块索引 → 生长时间（秒）
      this.cropAges = new Map();      // 小麦生长时间
      this.growthTimer = 0;
      this.bowCharge = 0;
      this.fishing = null;          // {x,y,z,t,px,pz} 鱼漂状态
      this.fireAges = new Map();    // 火方块索引 → 年龄（秒）
      this.fireTimer = 0;
      this.fireDmgTimer = 0;
      this.weather = MC.weatherInit();
      this.rainDrops = [];       // {x,y,z,vy,snow}
      this.lightningT = 0;
      this.lightningFlash = 0;
      this.falling = [];         // 坠落的沙/沙砾 {x,y,z,id,vy}
      this.touch = { mx: 0, my: 0, jump: false, breakOn: false, placeOn: false };
      this.breakCd = 0; this.placeCd = 0;
      this.breakTarget = null; this.breakP = 0;
      this.drownTimer = 0; this.lavaTimer = 0;
      this.damageFlash = 0;
      this.eatCd = 0;
      this.debugOn = false;
      this.drawDist = 7;
      this.lastSpace = -10;
      this.stepTimer = 0;
      this.wasInWater = false;
      this.fps = 60;
      this._frameT = performance.now();
      this._fpsN = 0; this._fpsT = 0;
      this._rdTimer = 0;
      this._saveTimer = 0;
      this._spawnTimer = 0;
      this._pigTimer = 0;
      this.handMesh = null;
      this.handId = -1;
      this.highlight = null;
      this.particleVerts = new Float32Array(0);
      this.mobVerts = new Float32Array(0);
      this.shotMode = !!this.opts.shot;
      this.capture = false;
      this.ui = MC.UI;
      MC.UI.init(this);

      this._bindInput();
      if (this.opts.nohud) MC.UI.hideHud();
    }

    // ---------------- 生命周期 ----------------
    start(seed, saveData) {
      const startTime = performance.now();
      this.state = 'loading';
      MC.UI.showLoading('正在生成地形…');
      MC.UI.hideTitle();
      MC.UI.hidePause();
      MC.UI.hideDeath();
      if (!this.shotMode) this._lockPointer();
      setTimeout(() => {
        try {
          const data = saveData || this.load();
          const useSeed = data ? data.seed : seed;
          this.world = new MC.World(useSeed);
          this.world.generate();
          MC.UI.setLoadingText('正在计算光照…');
          MC.Light.skyAll(this.world);
          this.editMap = new Map();
          this.inv = new MC.Inv(40);
          this.cursorStack = null;
          this.craftGrid = new Array(9).fill(null);
          this.furnaceData = new Map();
          this.furnaceOpen = null;
          this.tntFuses = new Map();
          this.saplingAges = new Map();
          this.arrows = [];
          this.mode = this.opts.mode !== undefined ? this.opts.mode : (data ? data.mode : this.mode);
          if (data) {
            MC.UI.setLoadingText('正在恢复存档 (' + data.edits.length + ' 处改动)…');
            for (const e of data.edits) {
              this.world.setBlock(e[0], e[1], e[2], e[3]);
              this.editMap.set(this.world.idx3(e[0], e[1], e[2]), e[3]);
            }
            MC.Light.skyAll(this.world);
            MC.Light.fullBlockLight(this.world);
            this.time = data.t;
            this.totalDays = data.days || 0;
            if (data.inv) this.inv = MC.Inv.fromJSON(data.inv, 40);
            if (data.hot && data.hot.length === 9) this.hotbarCreative = data.hot.slice();
            if (data.furnaces) {
              for (const f of data.furnaces) {
                this.furnaceData.set(f[0], MC.furnaceFromJSON(f[1]));
              }
            }
            if (data.hp !== undefined && data.hp > 0) {
              this._pendingHp = data.hp;
            }
          }
          MC.UI.setLoadingText('正在构建网格…');
          const spawn = this.world.findSpawn();
          this.player = new MC.Player(this.world);
          if (data && data.px !== undefined) {
            this.player.pos = [data.px, data.py, data.pz];
            this.player.yaw = data.yaw; this.player.pitch = data.pitch;
          } else {
            this.player.pos = [spawn.x, spawn.y, spawn.z];
            this.player.yaw = Math.PI * 0.75;
            this.player.pitch = -0.08;
          }
          if (this._pendingHp !== undefined) { this.player.hp = this._pendingHp; this._pendingHp = undefined; }
          if (this.opts.cam) {
            const c = this.opts.cam;
            this.player.pos = [c[0], c[1], c[2]];
            this.player.yaw = c[3] || 0;
            this.player.pitch = c[4] || 0;
            this.shotMode = true;
          }
          if (this.opts.time !== undefined) { this.time = this.opts.time; this.timeFreeze = true; }
          if (this.opts.torchdemo) this._torchDemo();
          this._meshAll();
          this._spawnPigs();
          if (this.opts.mobdemo) this._mobDemo();
          if (this.opts.farmdemo) this._farmDemo();
          if (this.opts.beddemo) this._bedDemo();
          if (this.opts.firedemo) this._fireDemo();
          if (this.opts.sanddemo) this._sandDemo();
          if (this.opts.weatherdemo) {
            this.weather = { state: this.opts.weatherdemo === 'storm' ? 'storm' : 'rain', t: 0, next: 600 };
          }
          // 世界稳定化：悬空的沙/沙砾瞬间下落到支撑面
          if (!this.opts.nostab) {
            const t0 = performance.now();
            const moved = MC.stabilizeFalls(this.world);
            if (this.opts.diag) console.log('[stab] 稳定化 ' + moved + ' 块, 耗时 ' + (performance.now() - t0).toFixed(0) + 'ms');
            if (moved > 0) {
              MC.Light.skyAll(this.world);
              this._meshAll();
            }
          }
          this.handId = -1;
          this._rebuildHand();
          this.state = 'playing';
          MC.UI.hideLoading();
          MC.UI.showHud();
          this._refreshBars();
          this._refreshHotbar();
          if (this.opts.invdemo) this.toggleInventory(2);
          if (this.opts.furdemo) {
            this.inv.add(B.IRON, 3);
            this.inv.add(I.COAL, 3);
            const fx = Math.floor(this.player.pos[0]) + 2, fz = Math.floor(this.player.pos[2]);
            const fh = this.world.surfaceY(fx, fz);
            this.world.setBlock(fx, fh + 1, fz, B.FURNACE);
            this._relight(fx, fh + 1, fz);
            this.openFurnace(fx, fh + 1, fz);
            const fd = this._furnaceFd();
            fd.in = { id: B.IRON, n: 3 };
            fd.fuel = { id: I.COAL, n: 3 };
            MC.UI.refreshFurnace(this);
          }
          if (this.opts.tntdemo) {
            const fx2 = Math.floor(this.player.pos[0] - Math.sin(this.player.yaw) * 6);
            const fz2 = Math.floor(this.player.pos[2] - Math.cos(this.player.yaw) * 6);
            const fh2 = this.world.surfaceY(fx2, fz2);
            for (let dx = -1; dx <= 1; dx++) {
              for (let dz = -1; dz <= 1; dz++) {
                if (dx === 0 && dz === 0) continue;
                this.world.setBlock(fx2 + dx, fh2 + 1, fz2 + dz, B.TNT);
              }
            }
            this.world.setBlock(fx2, fh2 + 1, fz2, B.TNT);
            this._relight(fx2, fh2 + 1, fz2);
            // 演示模式：立即引爆（无头环境帧率低，引信难以在截图内走完）
            this._explodeAt(fx2, fh2 + 1, fz2, 4.2);
          }
          if (this.opts.lavademo) {
            // 受控测试场景：7×7 石台 + 中央 1 个岩浆方块
            const fx3 = Math.floor(this.player.pos[0] - Math.sin(this.player.yaw) * 8);
            const fz3 = Math.floor(this.player.pos[2] - Math.cos(this.player.yaw) * 8);
            const fh3 = this.world.surfaceY(fx3, fz3);
            for (let dx = -3; dx <= 3; dx++) {
              for (let dz = -3; dz <= 3; dz++) {
                this.world.setBlock(fx3 + dx, fh3 + 1, fz3 + dz, B.STONE);
              }
            }
            this.world.setBlock(fx3, fh3 + 2, fz3, B.LAVA);
            this._relight(fx3, fh3 + 1, fz3);
            this._meshAll();
            // 演示模式：把相机从斜上方对准岩浆块中心
            {
              const lx = fx3 + 0.5, ly = fh3 + 2.5, lz = fz3 + 0.5;
              this.player.pos = [lx + 5, ly + 5, lz + 3];
              this.player.yaw = Math.atan2(-(lx - this.player.pos[0]), -(lz - this.player.pos[2]));
              this.player.pitch = Math.atan2(ly - (this.player.pos[1] + 1.62), Math.hypot(lx - this.player.pos[0], lz - this.player.pos[2]));
              this.shotMode = true;
            }
            if (this.opts.diag) {
              // 转储岩浆所在区块网格的前若干顶点
              const mesh = MC.meshChunk(this.world, fx3 >> 4, fz3 >> 4, this.tiles);
              let lavaVerts = 0;
              for (let i = 0; i < mesh.opaque.length; i += 12) {
                const x = mesh.opaque[i], y = mesh.opaque[i + 1], z = mesh.opaque[i + 2];
                if (x >= fx3 - 0.1 && x <= fx3 + 1.1 && y >= fh3 + 1.5 && y <= fh3 + 3.1 && z >= fz3 - 0.1 && z <= fz3 + 1.1) {
                  lavaVerts++;
                }
              }
              console.log('[lava] 区块(' + (fx3 >> 4) + ',' + (fz3 >> 4) + ') opaque顶点数=' + (mesh.opaque.length / 12) +
                ' 岩浆附近顶点=' + lavaVerts + ' 岩浆方块=' + this.world.getBlock(fx3, fh3 + 2, fz3) +
                ' 平台=' + this.world.getBlock(fx3, fh3 + 1, fz3));
            }
          }
          const modeName = this.mode === 0 ? '创造' : '生存';
          MC.UI.showToast('世界生成完毕（' + ((performance.now() - startTime) / 1000).toFixed(1) + ' 秒）· 种子 ' + useSeed + ' · ' + modeName + '模式', 3500);
          if (!this.shotMode) {
            if (document.pointerLockElement !== this.canvas) {
              MC.UI.showToast('点击画面锁定鼠标开始操作', 4000);
            }
            MC.Audio.init();
            MC.Audio.musicStart();
          }
          this._frameT = performance.now();
          this._loop();
        } catch (e) {
          console.error(e);
          MC.UI.hideLoading();
          MC.UI.showToast('初始化失败: ' + e.message, 6000);
          this.state = 'title';
          MC.UI.showTitle();
        }
      }, 30);
    }
    _torchDemo() {
      const p = this.player.pos;
      const offs = [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 3]];
      for (const o of offs) {
        const x = Math.floor(p[0]) + o[0], z = Math.floor(p[2]) + o[1];
        if (x < 2 || x >= W - 2 || z < 2 || z >= D - 2) continue;
        const h = this.world.surfaceY(x, z);
        const b = this.world.getBlock(x, h, z);
        if (MC.isOpaque(b) && b !== B.LEAVES && b !== B.BIRCH_LEAVES) {
          this.world.setBlock(x, h + 1, z, B.TORCH);
        }
      }
      MC.Light.skyAll(this.world);
      MC.Light.fullBlockLight(this.world);
    }
    _spawnPigs() {
      const w = this.world;
      const rand = MC.mulberry32(w.seed ^ 0x707);
      const spawn = w.findSpawn();
      let count = 0, tries = 0;
      while (count < 24 && tries < 700) {
        tries++;
        const x = 8 + ((rand() * (W - 16)) | 0), z = 8 + ((rand() * (D - 16)) | 0);
        const d = Math.hypot(x - spawn.x, z - spawn.z);
        if (d < 8) continue;
        const h = w.surfaceY(x, z);
        if (h <= MC.WATER_LEVEL) continue;
        if (w.getBlock(x, h, z) !== B.GRASS) continue;
        const r = rand();
        const type = r < 0.4 ? 'pig' : r < 0.7 ? 'sheep' : 'cow';
        this.mobs.push(new MC.Mob(type, x + 0.5, h + 1, z + 0.5, w));
        count++;
      }
    }
    _mobDemo() {
      const p = this.player.pos;
      const w = this.world;
      const fx = -Math.sin(this.player.yaw), fz = -Math.cos(this.player.yaw);
      const rx = Math.cos(this.player.yaw), rz = -Math.sin(this.player.yaw);
      const spots = [
        [fx * 4 + rx * 1.5, fz * 4 + rz * 1.5],
        [fx * 7 - rx * 2.5, fz * 7 - rz * 2.5],
        [fx * 5.5 + rx * 3.5, fz * 5.5 + rz * 3.5],
        [fx * 8 + rx * 3, fz * 8 + rz * 3],
        [fx * 6 - rx * 4, fz * 6 - rz * 4],
        [fx * 9 - rx * 1, fz * 9 - rz * 1]
      ];
      const types = ['pig', 'creeper', 'zombie', 'skeleton', 'sheep', 'spider'];
      for (let i = 0; i < 6; i++) {
        const x = Math.floor(p[0] + spots[i][0]), z = Math.floor(p[2] + spots[i][1]);
        if (x < 2 || x >= W - 2 || z < 2 || z >= D - 2) continue;
        const h = w.surfaceY(x, z);
        this.mobs.push(new MC.Mob(types[i], x + 0.5, h + 1, z + 0.5, w));
      }
    }
    _bedDemo() {
      // 受控床场景：木地板 + 床 + 相机对准
      const p = this.player;
      const fx = Math.floor(p.pos[0] - Math.sin(p.yaw) * 7);
      const fz = Math.floor(p.pos[2] - Math.cos(p.yaw) * 7);
      const fh = this.world.surfaceY(fx, fz);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          this.world.setBlock(fx + dx, fh + 1, fz + dz, B.PLANK);
        }
      }
      this.world.setBlock(fx, fh + 2, fz, B.BED);
      this._relight(fx, fh + 2, fz);
      this._meshAll();
      const lx = fx + 0.5, ly = fh + 2.2, lz = fz + 0.5;
      this.player.pos = [lx + 4, ly + 3, lz + 3];
      this.player.yaw = Math.atan2(-(lx - this.player.pos[0]), -(lz - this.player.pos[2]));
      this.player.pitch = Math.atan2(ly - (this.player.pos[1] + 1.62), Math.hypot(lx - this.player.pos[0], lz - this.player.pos[2]));
      this.shotMode = true;
    }
    _fireDemo() {
      // 受控火焰场景：木屋一角 + 多处火焰
      const p = this.player;
      const fx = Math.floor(p.pos[0] - Math.sin(p.yaw) * 8);
      const fz = Math.floor(p.pos[2] - Math.cos(p.yaw) * 8);
      const fh = this.world.surfaceY(fx, fz);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          this.world.setBlock(fx + dx, fh + 1, fz + dz, B.PLANK);
        }
      }
      // 木墙 + 火焰
      for (let dx = -1; dx <= 1; dx++) this.world.setBlock(fx + dx, fh + 2, fz + 2, B.PLANK);
      const fires = [[0, 0], [1, 0], [-1, 1], [0, -1]];
      for (const f of fires) {
        this.world.setBlock(fx + f[0], fh + 2, fz + f[1], B.FIRE);
        this.fireAges.set(this.world.idx3(fx + f[0], fh + 2, fz + f[1]), 0);
      }
      this._relight(fx, fh + 2, fz);
      this._meshAll();
      const lx = fx + 0.5, ly = fh + 2.3, lz = fz + 0.5;
      this.player.pos = [lx + 5, ly + 3.5, lz + 4];
      this.player.yaw = Math.atan2(-(lx - this.player.pos[0]), -(lz - this.player.pos[2]));
      this.player.pitch = Math.atan2(ly - (this.player.pos[1] + 1.62), Math.hypot(lx - this.player.pos[0], lz - this.player.pos[2]));
      this.shotMode = true;
    }
    _sandDemo() {
      // 受控落沙场景：空中一排沙 + 悬空沙柱，相机对准
      const p = this.player;
      const fx = Math.floor(p.pos[0] - Math.sin(p.yaw) * 9);
      const fz = Math.floor(p.pos[2] - Math.cos(p.yaw) * 9);
      const fh = this.world.surfaceY(fx, fz);
      // 石台
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          this.world.setBlock(fx + dx, fh + 1, fz + dz, B.STONE);
        }
      }
      // 悬空沙柱（演示：手动生成坠落实体）
      for (let dx = -1; dx <= 1; dx++) {
        for (let k = 0; k < 3; k++) {
          this.world.setBlock(fx + dx, fh + 4 + k, fz, B.SAND);
        }
      }
      this._relight(fx, fh + 2, fz);
      this._meshAll();
      for (let dx = -1; dx <= 1; dx++) {
        for (let k = 0; k < 3; k++) {
          this._spawnFall(fx + dx, fh + 4 + k, fz, B.SAND);
        }
      }
      this._meshAll();
      const lx = fx + 0.5, ly = fh + 3.5, lz = fz + 0.5;
      this.player.pos = [lx + 6, ly + 2, lz + 4];
      this.player.yaw = Math.atan2(-(lx - this.player.pos[0]), -(lz - this.player.pos[2]));
      this.player.pitch = Math.atan2(ly - (this.player.pos[1] + 1.62), Math.hypot(lx - this.player.pos[0], lz - this.player.pos[2]));
      this.shotMode = true;
    }
    _farmDemo() {      // 受控农场场景：3×3 耕地 + 各阶段小麦 + 水渠，相机对准
      const p = this.player;
      const fx = Math.floor(p.pos[0] - Math.sin(p.yaw) * 8);
      const fz = Math.floor(p.pos[2] - Math.cos(p.yaw) * 8);
      const fh = this.world.surfaceY(fx, fz);
      // 先垫平台
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
          this.world.setBlock(fx + dx, fh + 1, fz + dz, B.DIRT);
        }
      }
      // 耕地 3×3 + 不同阶段小麦
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          this.world.setBlock(fx + dx, fh + 2, fz + dz, B.FARMLAND);
        }
      }
      this.world.setBlock(fx - 3, fh + 2, fz, B.WATER);
      const stages = [0, 2, 4, 6, 7, 1, 3, 5, 7];
      let si = 0;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          this.world.setBlock(fx + dx, fh + 3, fz + dz, B.WHEAT0 + stages[si++]);
        }
      }
      this._relight(fx, fh + 2, fz);
      this._meshAll();
      const lx = fx + 0.5, ly = fh + 3, lz = fz + 0.5;
      this.player.pos = [lx + 5, ly + 4, lz + 4];
      this.player.yaw = Math.atan2(-(lx - this.player.pos[0]), -(lz - this.player.pos[2]));
      this.player.pitch = Math.atan2(ly - (this.player.pos[1] + 1.62), Math.hypot(lx - this.player.pos[0], lz - this.player.pos[2]));
      this.shotMode = true;
    }

    _meshAll() {
      const w = this.world;
      for (let cz = 0; cz < MC.CZS; cz++) {
        for (let cx = 0; cx < MC.CXS; cx++) {
          this.renderer.setChunkMesh(cx, cz, MC.meshChunk(w, cx, cz, this.tiles));
        }
      }
    }

    resume() {
      MC.UI.hidePause();
      this.state = 'playing';
      if (!this.shotMode) this._lockPointer();
      this._frameT = performance.now();
      this._loop();
    }
    _lockPointer() {
      const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { });
    }
    respawn() {
      const s = this.world.findSpawn();
      this.player.pos = [s.x, s.y, s.z];
      this.player.vel = [0, 0, 0];
      this.player.hp = 20;
      this.player.air = 15;
      MC.UI.hideDeath();
      this.state = 'playing';
      MC.UI.showToast('已重生', 1500);
      if (!this.shotMode) this._lockPointer();
      this._frameT = performance.now();
      this._loop();
    }

    // ---------------- 输入 ----------------
    _bindInput() {
      window.addEventListener('keydown', (e) => {
        if (this.state === 'playing') {
          this.keys[e.code] = true;
          if (e.code === 'Space') {
            e.preventDefault();
            const now = performance.now() / 1000;
            if (now - this.lastSpace < 0.28) {
              if (this.mode === 0) {
                this.player.fly = !this.player.fly;
                MC.UI.showToast(this.player.fly ? '飞行模式：开启' : '飞行模式：关闭', 1200);
              }
            }
            this.lastSpace = now;
          }
          if (e.code === 'F3') { this.debugOn = !this.debugOn; }
          if (e.code === 'KeyM') {
            if (MC.Audio.musicOn) { MC.Audio.musicStop(); MC.UI.showToast('音乐：关', 1000); }
            else { MC.Audio.musicStart(); MC.UI.showToast('音乐：开', 1000); }
          }
          if (e.code === 'KeyF' && this.mode === 0) {
            this.player.fly = !this.player.fly;
            MC.UI.showToast(this.player.fly ? '飞行模式：开启' : '飞行模式：关闭', 1200);
          }
          if (e.code === 'KeyB') { MC.UI.togglePalette(); }
          if (e.code === 'KeyE') {
            if (this.furnaceOpen) this.closeFurnace();
            else if (this.mode === 0) MC.UI.togglePalette();
            else this.toggleInventory();
          }
          if (e.code === 'F2') this.capture = true;
          if (e.code === 'Escape') {
            if (this.furnaceOpen) this.closeFurnace();
            else MC.UI.togglePalette(false);
          }
          const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'].indexOf(e.code);
          if (n >= 0) this.selectSlot(n);
        }
      });
      window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
      window.addEventListener('blur', () => { this.keys = {}; this.mouse = { l: false, r: false }; });
      document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement === this.canvas) {
          MC.UI.hidePause();
        } else if (this.state === 'playing' && !this.shotMode) {
          const pal = document.getElementById('palette');
          const inv = document.getElementById('inventory');
          const fur = document.getElementById('furnace');
          if ((!pal || pal.classList.contains('hidden')) &&
            (!inv || inv.classList.contains('hidden')) &&
            (!fur || fur.classList.contains('hidden'))) {
            this.state = 'paused';
            MC.UI.showPause(this._pauseInfo());
          }
        }
      });
      document.addEventListener('mousemove', (e) => {
        if (this.state !== 'playing' || document.pointerLockElement !== this.canvas) return;
        const sens = 0.0023;
        this.player.yaw -= e.movementX * sens;
        this.player.pitch -= e.movementY * sens;
        const lim = Math.PI / 2 - 0.01;
        this.player.pitch = MC.clamp(this.player.pitch, -lim, lim);
      });
      this.canvas.addEventListener('mousedown', (e) => {
        if (this.state !== 'playing') return;
        if (document.pointerLockElement !== this.canvas && !this.shotMode) {
          const pal = document.getElementById('palette');
          const inv = document.getElementById('inventory');
          const fur = document.getElementById('furnace');
          if ((!pal || pal.classList.contains('hidden')) && (!inv || inv.classList.contains('hidden')) && (!fur || fur.classList.contains('hidden'))) this._lockPointer();
        }
        MC.Audio.init();
        MC.Audio.resume();
        if (e.button === 0) this.mouse.l = true;
        if (e.button === 2) this.mouse.r = true;
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouse.l = false;
        if (e.button === 2) {
          if (this.bowCharge > 0.15 && this.heldItem() === I.BOW && this.state === 'playing') this._fireBow();
          this.bowCharge = 0;
          this.mouse.r = false;
        }
      });
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('wheel', (e) => {
        if (this.state !== 'playing') return;
        const d = e.deltaY > 0 ? 1 : -1;
        this.selectSlot((this.sel + d + 9) % 9);
      });
      window.addEventListener('beforeunload', () => { this.save(false); });
    }

    selectSlot(i) {
      this.sel = i;
      this._refreshHotbar();
      this._rebuildHand();
    }
    selectBlock(id) {
      if (this.mode === 0) {
        this.hotbarCreative[this.sel] = id;
        this._refreshHotbar();
        this._rebuildHand();
      } else {
        // 生存模式：方块放入当前快捷栏格
        this.inv.slots[this.sel] = this.inv.item(id, 1);
        this._refreshHotbar();
        this._rebuildHand();
      }
      MC.UI.togglePalette(false);
    }

    // 当前手持物品（null=空手）
    heldItem() {
      if (this.mode === 0) return this.hotbarCreative[this.sel];
      const s = this.inv.slots[this.sel];
      return s ? s.id : null;
    }
    heldSlot() {
      return this.mode === 0 ? null : this.inv.slots[this.sel];
    }

    // ---------------- 背包与合成 ----------------
    toggleInventory(craftW) {
      if (this.invOpen) {
        this.closeInventory();
      } else {
        this.craftW = craftW || 2;
        this.invOpen = true;
        if (document.exitPointerLock) document.exitPointerLock();
        MC.UI.openInventory(this);
      }
    }
    closeInventory() {
      if (!this.invOpen) return;
      this.invOpen = false;
      // 光标物品放回背包
      if (this.cursorStack) {
        const left = this.cursorStack.n - this.inv.add(this.cursorStack.id, this.cursorStack.n);
        if (left <= 0) this.cursorStack = null;
        else { this.cursorStack.n = left; MC.UI.showToast('背包已满，物品仍在鼠标上', 2000); }
      }
      MC.UI.closeInventory();
      if (this.state === 'playing' && !this.shotMode) this._lockPointer();
    }
    // 背包格子点击：idx 0..8 快捷栏, 9..35 主格, 40..48 合成格, 49 结果格
    invClick(idx, button) {
      const s = this.cursorStack;
      if (idx === 49) {
        // 合成结果
        const res = MC.matchCraft(this.craftGrid, this.craftW, this.craftW);
        if (!res) return;
        const out = res.recipe.out;
        const once = () => {
          const made = MC.craftOnce(this.craftGrid, this.craftW, this.craftW);
          if (!made) return 0;
          this.inv.add(made.id, made.n);
          MC.Audio.playPop();
          return 1;
        };
        if (button === 2) { while (once() > 0 && MC.matchCraft(this.craftGrid, this.craftW, this.craftW)) { } }
        else once();
        MC.UI.refreshInventory(this);
        return;
      }
      if (idx >= 40 && idx < 40 + this.craftW * this.craftW) {
        const gi = idx - 40;
        const cell = this.craftGrid[gi];
        if (!s) {
          if (!cell) return;
          this.cursorStack = cell;
          this.craftGrid[gi] = null;
        } else {
          if (!cell) {
            if (button === 2) {
              this.craftGrid[gi] = this.inv.item(s.id, 1, s.dur);
              s.n--;
              if (s.n <= 0) this.cursorStack = null;
            } else {
              this.craftGrid[gi] = s;
              this.cursorStack = null;
            }
          } else {
            if (cell.id === s.id && ITEM(cell.id).stack > 1) {
              const max = ITEM(cell.id).stack;
              if (button === 2 && cell.n < max) { cell.n++; s.n--; if (s.n <= 0) this.cursorStack = null; }
              else { const take = Math.min(max - cell.n, s.n); cell.n += take; s.n -= take; if (s.n <= 0) this.cursorStack = null; }
            } else {
              this.craftGrid[gi] = s;
              this.cursorStack = cell;
            }
          }
        }
        MC.UI.refreshInventory(this);
        return;
      }
      // 护甲槽（36-39：头盔/胸甲/护腿/靴子）
      if (idx >= 36 && idx <= 39) {
        const kind = ['helmet', 'chest', 'leggings', 'boots'][idx - 36];
        const slot = this.inv.slots[idx];
        if (!s) {
          if (!slot) return;
          this.cursorStack = slot;
          this.inv.slots[idx] = null;
        } else {
          const a = MC.ITEMS[s.id] && MC.ITEMS[s.id].armor;
          if (!a || a.kind !== kind) return; // 不匹配的点击忽略
          this.inv.slots[idx] = s;
          this.cursorStack = slot;
        }
        MC.UI.refreshInventory(this);
        this._refreshBars();
        return;
      }
      // 背包格子
      const slot = idx < 9 ? this.inv.slots[idx] : this.inv.slots[idx];
      const setSlot = (v) => { this.inv.slots[idx] = v; };
      if (!s) {
        if (!slot) return;
        if (button === 2) {
          const take = Math.ceil(slot.n / 2);
          this.cursorStack = this.inv.item(slot.id, take, slot.dur);
          slot.n -= take;
          if (slot.n <= 0) setSlot(null);
        } else {
          this.cursorStack = slot;
          setSlot(null);
        }
      } else {
        if (!slot) {
          if (button === 2) {
            setSlot(this.inv.item(s.id, 1, s.dur));
            s.n--;
            if (s.n <= 0) this.cursorStack = null;
          } else {
            setSlot(s);
            this.cursorStack = null;
          }
        } else {
          if (slot.id === s.id && ITEM(slot.id).stack > 1) {
            const max = ITEM(slot.id).stack;
            if (button === 2 && slot.n < max) { slot.n++; s.n--; if (s.n <= 0) this.cursorStack = null; }
            else {
              const take = Math.min(max - slot.n, s.n);
              slot.n += take; s.n -= take;
              if (s.n <= 0) this.cursorStack = null;
            }
          } else {
            setSlot(s);
            this.cursorStack = slot;
          }
        }
      }
      this._refreshHotbar();
      MC.UI.refreshInventory(this);
    }

    panelOpen() {
      return this.invOpen || !!this.furnaceOpen;
    }
    openFurnace(x, y, z) {
      this.furnaceOpen = { x: x, y: y, z: z };
      if (document.exitPointerLock) document.exitPointerLock();
      MC.UI.openFurnace(this);
    }
    closeFurnace() {
      if (!this.furnaceOpen) return;
      this.furnaceOpen = null;
      if (this.cursorStack) {
        const left = this.cursorStack.n - this.inv.add(this.cursorStack.id, this.cursorStack.n);
        if (left <= 0) this.cursorStack = null;
        else { this.cursorStack.n = left; MC.UI.showToast('背包已满，物品仍在鼠标上', 2000); }
      }
      MC.UI.closeFurnace();
      this._refreshHotbar();
      if (this.state === 'playing' && !this.shotMode) this._lockPointer();
    }
    _furnaceFd() {
      if (!this.furnaceOpen) return null;
      const idx = this.world.idx3(this.furnaceOpen.x, this.furnaceOpen.y, this.furnaceOpen.z);
      let fd = this.furnaceData.get(idx);
      if (!fd) { fd = MC.newFurnaceData(); this.furnaceData.set(idx, fd); }
      return fd;
    }
    // 熔炉格子点击：60 输入 61 燃料 62 输出
    furnaceClick(idx, button) {
      const fd = this._furnaceFd();
      if (!fd) return;
      const s = this.cursorStack;
      const slotName = idx === 60 ? 'in' : idx === 61 ? 'fuel' : 'out';
      const slot = fd[slotName];
      const setSlot = (v) => { fd[slotName] = v; };
      if (idx === 62) {
        // 输出格：只取不放
        if (!s) {
          if (slot) { this.cursorStack = slot; setSlot(null); }
        } else if (slot && slot.id === s.id && (MC.ITEMS[s.id].stack || 64) > 1) {
          const max = MC.ITEMS[s.id].stack || 64;
          if (button === 2 && slot.n < max) { slot.n++; s.n--; if (s.n <= 0) this.cursorStack = null; }
          else { const take = Math.min(max - slot.n, s.n); slot.n += take; s.n -= take; if (s.n <= 0) this.cursorStack = null; }
        }
        MC.UI.refreshFurnace(this);
        return;
      }
      if (!s) {
        if (!slot) return;
        if (button === 2) {
          const take = Math.ceil(slot.n / 2);
          this.cursorStack = { id: slot.id, n: take };
          slot.n -= take;
          if (slot.n <= 0) setSlot(null);
        } else {
          this.cursorStack = slot;
          setSlot(null);
        }
      } else {
        if (!slot) {
          if (button === 2) {
            setSlot({ id: s.id, n: 1 });
            s.n--;
            if (s.n <= 0) this.cursorStack = null;
          } else {
            setSlot(s);
            this.cursorStack = null;
          }
        } else {
          if (slot.id === s.id && (MC.ITEMS[s.id].stack || 64) > 1) {
            const max = MC.ITEMS[s.id].stack || 64;
            if (button === 2 && slot.n < max) { slot.n++; s.n--; if (s.n <= 0) this.cursorStack = null; }
            else {
              const take = Math.min(max - slot.n, s.n);
              slot.n += take; s.n -= take;
              if (s.n <= 0) this.cursorStack = null;
            }
          } else {
            setSlot(s);
            this.cursorStack = slot;
          }
        }
      }
      MC.UI.refreshFurnace(this);
    }

    // ---------------- 交互 ----------------
    _eyeDir() {
      const p = this.player;
      const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
      return [-Math.sin(p.yaw) * cp, sp, -Math.cos(p.yaw) * cp];
    }
    // 视线命中的生物（在方块之前判定）
    _raycastMob(maxDist) {
      const p = this.player;
      const e = p.eye();
      const d = this._eyeDir();
      let best = null, bestT = maxDist;
      for (const m of this.mobs) {
        if (m.dead) continue;
        const cx = m.pos[0], cy = m.pos[1] + m.def.eyeH, cz = m.pos[2];
        const ox = cx - e[0], oy = cy - e[1], oz = cz - e[2];
        const t = ox * d[0] + oy * d[1] + oz * d[2];
        if (t < 0 || t > bestT) continue;
        const px = e[0] + d[0] * t - cx, py = e[1] + d[1] * t - cy, pz = e[2] + d[2] * t - cz;
        const dist2 = px * px + py * py + pz * pz;
        const r = m.def.radius;
        if (dist2 < r * r && t < bestT) { bestT = t; best = m; }
      }
      return best;
    }
    _tryAttack() {
      const p = this.player;
      const m = this._raycastMob(4.2);
      if (!m) return false;
      const held = this.heldItem();
      const dmg = MC.attackDamage(held);
      const dx = m.pos[0] - p.pos[0], dz = m.pos[2] - p.pos[2];
      const l = Math.hypot(dx, dz) || 1;
      m.damage(dmg, dx / l, dz / l);
      // 工具耐久
      const slot = this.heldSlot();
      if (slot && MC.useTool(slot)) {
        this.inv.slots[this.sel] = null;
        MC.UI.showToast(MC.ITEMS[slot.id].name + ' 损坏了', 1600);
        this._rebuildHand();
      }
      MC.Audio.playHit();
      if (m.dead) this._killMob(m);
      return true;
    }
    _killMob(m) {
      this._spawnPoof(m.pos[0], m.pos[1] + m.def.height / 2, m.pos[2]);
      if (m.type === 'pig') {
        this._giveItem(I.PORKCHOP, 1 + ((Math.random() * 2) | 0));
      } else if (m.type === 'sheep') {
        this._giveItem(B.WOOL_WHITE, 1 + ((Math.random() * 2) | 0));
      } else if (m.type === 'cow') {
        this._giveItem(I.LEATHER, (Math.random() * 3) | 0);
        this._giveItem(I.BEEF, 1 + ((Math.random() * 2) | 0));
      } else if (m.type === 'skeleton') {
        this._giveItem(I.BONE, (Math.random() * 3) | 0);
      } else if (m.type === 'spider') {
        this._giveItem(I.STRING, (Math.random() * 3) | 0);
      } else if (m.type === 'creeper') {
        this._giveItem(I.GUNPOWDER, (Math.random() * 3) | 0);
      }
    }
    _giveItem(id, n) {
      if (this.mode === 0) return;
      const got = this.inv.add(id, n);
      const name = MC.ITEMS[id].name;
      if (got > 0) MC.UI.showToast('+' + got + ' × ' + name, 1400);
      this._refreshHotbar();
    }
    _spawnPoof(x, y, z) {
      for (let i = 0; i < 16; i++) {
        this.particles.push({
          x: x, y: y, z: z,
          vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2.5,
          vz: (Math.random() - 0.5) * 3,
          life: 0.5 + Math.random() * 0.3, maxLife: 0.8,
          size: 0.1 + Math.random() * 0.08, id: B.WOOL || B.SNOW
        });
      }
    }
    _updateFurnaces(dt) {
      if (!this.furnaceData.size) return;
      let openFd = null;
      for (const [idx, fd] of this.furnaceData) {
        const produced = MC.furnaceTick(fd, dt);
        if (this.furnaceOpen && idx === this.world.idx3(this.furnaceOpen.x, this.furnaceOpen.y, this.furnaceOpen.z)) {
          openFd = fd;
          if (produced > 0) MC.Audio.playPop();
        }
      }
      if (openFd) MC.UI.refreshFurnace(this);
    }
    _tickGrowth(dt) {
      if (this.mode !== 1) return;
      const p = this.player;
      const w = this.world;
      for (let i = 0; i < 3; i++) {
        const x = Math.floor(p.pos[0] + (Math.random() - 0.5) * 70);
        const z = Math.floor(p.pos[2] + (Math.random() - 0.5) * 70);
        if (x < 1 || x >= W - 1 || z < 1 || z >= D - 1) continue;
        // 只处理随机列中某一高度附近的树苗/小麦
        for (let k = 0; k < 6; k++) {
          const y = 10 + ((Math.random() * (H - 20)) | 0);
          const b = w.getBlock(x, y, z);
          const idx = w.idx3(x, y, z);
          if (b === B.SAPLING) {
            const age = (this.saplingAges.get(idx) || 0) + dt;
            this.saplingAges.set(idx, age);
            if (age > 45 + Math.random() * 100) {
              if (MC.tryGrowSapling(w, x, y, z)) {
                this.saplingAges.delete(idx);
                this._afterTreeGrow(x, z);
                this._spawnPoof(x + 0.5, y + 0.5, z + 0.5);
              }
            }
            break;
          }
          if (b >= B.WHEAT0 && b <= B.WHEAT6) {
            const age = (this.cropAges.get(idx) || 0) + dt;
            this.cropAges.set(idx, age);
            if (age > 25 + Math.random() * 55) {
              const ns = MC.tryGrowWheat(w, x, y, z);
              if (ns !== null) {
                this.cropAges.delete(idx);
                this._markDirty(x, z, 0);
                if (ns === 7) this._spawnPoof(x + 0.5, y + 0.5, z + 0.5);
              }
            }
            break;
          }
        }
      }
    }
    // 破坏进度（生存模式按住左键）
    _updateBreak(dt) {
      if (!this.mouse.l || this.panelOpen()) {
        this.breakTarget = null;
        this.breakP = 0;
        return;
      }
      if (this.mode === 0) {
        if (this.breakCd <= 0) { this.breakCd = 0.22; this._tryAttack() || this._breakInstant(); }
        return;
      }
      if (this._tryAttack()) { this.breakTarget = null; this.breakP = 0; return; }
      const p = this.player;
      const e = p.eye();
      const d = this._eyeDir();
      const hit = p.raycast(e[0], e[1], e[2], d[0], d[1], d[2], 6.5);
      if (!hit) { this.breakTarget = null; this.breakP = 0; return; }
      const id = this.world.getBlock(hit.x, hit.y, hit.z);
      if (id === B.AIR || id === B.WATER || id === B.LAVA) { this.breakTarget = null; this.breakP = 0; return; }
      if (id === B.BEDROCK) { this.breakTarget = null; this.breakP = 0; return; }
      const key = hit.x + ',' + hit.y + ',' + hit.z;
      if (!this.breakTarget || this.breakTarget.key !== key) {
        this.breakTarget = { key: key, x: hit.x, y: hit.y, z: hit.z, tick: 0 };
        this.breakP = 0;
      }
      const need = MC.breakTime(id, this.heldItem());
      this.breakP += dt / need;
      this.breakTarget.tick -= dt;
      if (this.breakTarget.tick <= 0) {
        this.breakTarget.tick = 0.25;
        MC.Audio.playTick();
      }
      if (this.breakP >= 1) {
        this._breakBlock(hit.x, hit.y, hit.z, id);
        this.breakTarget = null;
        this.breakP = 0;
      }
    }
    _breakInstant() {
      const p = this.player;
      const e = p.eye();
      const d = this._eyeDir();
      const hit = p.raycast(e[0], e[1], e[2], d[0], d[1], d[2], 6.5);
      if (!hit) return;
      const id = this.world.getBlock(hit.x, hit.y, hit.z);
      if (id === B.AIR || id === B.WATER || id === B.LAVA) return;
      if (id === B.BEDROCK) { MC.UI.showToast('基岩无法破坏', 1200); return; }
      this._breakBlock(hit.x, hit.y, hit.z, id);
    }
    _breakBlock(x, y, z, id) {
      // TNT 被攻击 → 点燃而不是破坏
      if (id === B.TNT) {
        this._igniteTnt(x, y, z);
        return;
      }
      const idx = this.world.idx3(x, y, z);
      // 熔炉被破坏 → 掉落内容物
      if (id === B.FURNACE) {
        const fd = this.furnaceData.get(idx);
        if (fd && this.mode === 1) {
          for (const k of ['in', 'fuel', 'out']) {
            if (fd[k]) this._giveItem(fd[k].id, fd[k].n);
          }
        }
        this.furnaceData.delete(idx);
      }
      if (id === B.SAPLING) this.saplingAges.delete(idx);
      if (id === B.FIRE) this.fireAges.delete(idx);
      if (id === B.DOOR || id === B.DOOR_OPEN) {
        // 破坏门时同时清理上方虚影块（若有）
        if (this.world.getBlock(x, y + 1, z) === B.DOOR || this.world.getBlock(x, y + 1, z) === B.DOOR_OPEN) {
          this.world.setBlock(x, y + 1, z, B.AIR);
        }
      }
      this.world.setBlock(x, y, z, B.AIR);
      this.editMap.set(idx, B.AIR);
      this._relight(x, y, z);
      // 上方沙/沙砾坠落
      const falls = MC.triggerFalls(this.world, x, y, z);
      for (const f of falls) this._spawnFall(f[0], f[1], f[2], f[3]);
      this._spawnBreakParticles(x, y, z, id);
      MC.Audio.playBreak(id);
      // 掉落
      if (this.mode === 1) {
        // 小麦：始终掉种子，成熟额外掉小麦
        if (id >= B.WHEAT0 && id <= B.WHEAT7) {
          this._giveItem(I.SEEDS, 1);
          if (id === B.WHEAT7) this._giveItem(I.WHEAT, 1);
          this.cropAges.delete(idx);
        } else if (MC.canDrop(id, this.heldItem())) {
          const dr = MC.DROPS[id];
          if (dr) {
            if (typeof dr[0] === 'number') {
              this._giveItem(dr[0], dr[1]);
            } else if (Math.random() < dr.chance) {
              this._giveItem(dr.item, dr.n);
            }
          }
        }
        const slot = this.heldSlot();
        if (slot && MC.useTool(slot)) {
          this.inv.slots[this.sel] = null;
          MC.UI.showToast(MC.ITEMS[slot.id].name + ' 损坏了', 1600);
          this._rebuildHand();
          this._refreshHotbar();
        }
      }
    }
    _igniteTnt(x, y, z) {
      const idx = this.world.idx3(x, y, z);
      if (this.tntFuses.has(idx)) return;
      this.tntFuses.set(idx, 4);
      MC.Audio.playFuse();
      MC.UI.showToast('TNT 已点燃！快跑！', 1500);
    }
    _tryPlace() {
      const p = this.player;
      const e = p.eye();
      const d = this._eyeDir();
      const hit = p.raycast(e[0], e[1], e[2], d[0], d[1], d[2], 6.5);
      if (!hit) return;
      const targetId = this.world.getBlock(hit.x, hit.y, hit.z);
      // 右键工作台/熔炉打开界面
      if (targetId === B.CRAFT_TABLE && this.mode === 1) {
        this.toggleInventory(3);
        return;
      }
      if (targetId === B.FURNACE) {
        this.openFurnace(hit.x, hit.y, hit.z);
        return;
      }
      // 开关门
      if (targetId === B.DOOR || targetId === B.DOOR_OPEN) {
        const idx = this.world.idx3(hit.x, hit.y, hit.z);
        this.world.setBlock(hit.x, hit.y, hit.z, targetId === B.DOOR ? B.DOOR_OPEN : B.DOOR);
        this.editMap.set(idx, targetId === B.DOOR ? B.DOOR_OPEN : B.DOOR);
        MC.Light.skyChunk(this.world, hit.x >> 4, hit.z >> 4);
        this._markDirty(hit.x, hit.z, 1);
        MC.Audio.playPlace(targetId);
        return;
      }
      // 床：晚上睡觉
      if (targetId === B.BED) {
        const dayF = this._dayF();
        if (dayF > 0.18 && dayF < 0.75) {
          MC.UI.showToast('现在天还亮着，不能睡觉', 1500);
        } else {
          this._sleep();
        }
        return;
      }
      const held = this.heldItem();
      const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
      if (!this.world.inBounds(x, y, z)) return;
      const cur = this.world.getBlock(x, y, z);
      const b = p.box();
      // 骨粉：催熟树苗 / 种草
      if (held === I.BONEMEAL) {
        if (targetId === B.SAPLING) {
          if (MC.tryGrowSapling(this.world, hit.x, hit.y, hit.z)) {
            this.saplingAges.delete(this.world.idx3(hit.x, hit.y, hit.z));
            this._afterTreeGrow(hit.x, hit.z);
            MC.Audio.playPop();
            this._consumeHeld(1);
          }
        } else if (targetId === B.GRASS && cur === B.AIR) {
          const kinds = [B.TALLGRASS, B.TALLGRASS, B.DANDELION, B.POPPY, B.AZURE];
          this.world.setBlock(x, y, z, kinds[(Math.random() * kinds.length) | 0]);
          this._relight(x, y, z);
          MC.Audio.playPop();
          this._consumeHeld(1);
        } else if (targetId === B.FARMLAND && cur === B.AIR) {
          this.world.setBlock(x, y, z, B.WHEAT0);
          this._relight(x, y, z);
          MC.Audio.playPop();
          this._consumeHeld(1);
        }
        return;
      }
      // 水桶：取水/岩浆
      if (held === I.BUCKET) {
        const r = MC.tryBucket(this.world, held, hit.x, hit.y, hit.z);
        if (r) {
          this.editMap.set(this.world.idx3(hit.x, hit.y, hit.z), B.AIR);
          this._relight(hit.x, hit.y, hit.z);
          this._swapHeldTo(r.give);
          MC.Audio.playSplash();
        }
        return;
      }
      // 水桶/岩浆桶：倒出
      if (held === I.WATER_BUCKET || held === I.LAVA_BUCKET) {
        const r = MC.tryBucket(this.world, held, x, y, z);
        if (r) {
          this._placeFluid(r.setBlock[0], r.setBlock[1], r.setBlock[2], r.setBlock[3]);
          this._swapHeldTo(r.give);
          MC.Audio.playSplash();
        }
        return;
      }
      // 锄头：开垦耕地
      if (held === I.WOOD_HOE || held === I.STONE_HOE || held === I.IRON_HOE) {
        if ((targetId === B.GRASS || targetId === B.DIRT) && hit.ny === 1) {
          this.world.setBlock(hit.x, hit.y, hit.z, B.FARMLAND);
          this.editMap.set(this.world.idx3(hit.x, hit.y, hit.z), B.FARMLAND);
          this._relight(hit.x, hit.y, hit.z);
          MC.Audio.playTick();
          if (this.mode === 1) {
            const slot = this.heldSlot();
            if (slot && MC.useTool(slot)) {
              this.inv.slots[this.sel] = null;
              MC.UI.showToast(MC.ITEMS[slot.id].name + ' 损坏了', 1600);
              this._rebuildHand();
              this._refreshHotbar();
            }
          }
        }
        return;
      }
      // 种子：种在耕地上
      if (held === I.SEEDS) {
        if (targetId === B.FARMLAND && hit.ny === 1 && cur === B.AIR) {
          this.world.setBlock(x, y, z, B.WHEAT0);
          this.editMap.set(this.world.idx3(x, y, z), B.WHEAT0);
          this._relight(x, y, z);
          MC.Audio.playPop();
          this._consumeHeld(1);
        } else {
          MC.UI.showToast('种子只能种在耕地上', 1500);
        }
        return;
      }
      // 钓鱼竿：抛竿/收竿
      if (held === I.FISHING_ROD) {
        if (this.fishing) {
          // 收竿
          this.fishing = null;
          const caught = MC.rollFishing();
          if (caught) {
            this._giveItem(caught, 1);
            MC.UI.showToast('钓到了：' + MC.ITEMS[caught].name + '！', 2000);
          } else {
            MC.UI.showToast('鱼跑掉了…', 1400);
          }
          MC.Audio.playSplash();
          if (this.mode === 1) {
            const slot = this.heldSlot();
            if (slot && MC.useTool(slot)) {
              this.inv.slots[this.sel] = null;
              MC.UI.showToast('钓鱼竿损坏了', 1500);
              this._refreshHotbar();
              this._rebuildHand();
            }
          }
        } else {
          const w2 = this._raycastWater(e[0], e[1], e[2], d[0], d[1], d[2], 12);
          if (w2) {
            this.fishing = {
              x: w2.x + 0.5, y: w2.y + 1.15, z: w2.z + 0.5,
              t: 3 + Math.random() * 9,
              px: p.pos[0], pz: p.pos[2]
            };
            MC.Audio.playSplash();
            MC.UI.showToast('鱼钩入水，等待鱼儿上钩…', 1500);
          } else {
            MC.UI.showToast('要对着水面抛竿', 1500);
          }
        }
        return;
      }
      // 打火石：点燃可燃方块 / 放置火焰 / 点燃 TNT
      if (held === I.FLINT_STEEL) {
        if (targetId === B.TNT) {
          this._igniteTnt(hit.x, hit.y, hit.z);
          this._useFlint();
        } else if (MC.FLAMMABLE[targetId]) {
          // 在指向的方块表面点燃（优先上方）
          if (cur === B.AIR) {
            this.world.setBlock(x, y, z, B.FIRE);
            this.editMap.set(this.world.idx3(x, y, z), B.FIRE);
            this._relight(x, y, z);
            this.fireAges.set(this.world.idx3(x, y, z), 0);
          } else if (this.world.getBlock(hit.x, hit.y + 1, hit.z) === B.AIR) {
            this.world.setBlock(hit.x, hit.y + 1, hit.z, B.FIRE);
            this.editMap.set(this.world.idx3(hit.x, hit.y + 1, hit.z), B.FIRE);
            this._relight(hit.x, hit.y + 1, hit.z);
            this.fireAges.set(this.world.idx3(hit.x, hit.y + 1, hit.z), 0);
          }
          this._useFlint();
          MC.Audio.playStrike();
        }
        return;
      }
      if (cur !== B.AIR && cur !== B.WATER) return;
      if (x + 1 > b.x0 && x < b.x1 && y + 1 > b.y0 && y < b.y1 && z + 1 > b.z0 && z < b.z1) {
        MC.UI.showToast('不能放在自己身上', 1200);
        return;
      }
      if (held === null || held === undefined) return;
      const it = MC.ITEMS[held];
      // 树苗只能种在草/泥土上
      if (held === B.SAPLING && targetId !== B.GRASS && targetId !== B.DIRT) {
        MC.UI.showToast('树苗只能种在草方块或泥土上', 1500);
        return;
      }
      // 门（面板向上延伸 1.8 格，无上方实体块）
      if (held === B.DOOR) {
        this.world.setBlock(x, y, z, B.DOOR);
        this.editMap.set(this.world.idx3(x, y, z), B.DOOR);
        this._relight(x, y, z);
        MC.Audio.playPlace(B.DOOR);
        this._consumeHeld(1);
        return;
      }
      // 吃食物
      if (it.food) {
        if (p.hp >= p.maxHp) return;
        p.heal(it.food.heal);
        this._consumeHeld(1);
        MC.Audio.playEat();
        this._refreshBars();
        return;
      }
      if (!it.block) return;
      if (it.block === B.WATER || it.block === B.LAVA) {
        this._placeFluid(x, y, z, it.block);
      } else {
        this.world.setBlock(x, y, z, it.block);
        this.editMap.set(this.world.idx3(x, y, z), it.block);
        this._relight(x, y, z);
      }
      MC.Audio.playPlace(it.block);
      this._consumeHeld(1);
      this.placeCd = 0.22;
    }
    // 消耗手中物品 n 个（生存模式）
    _consumeHeld(n) {
      if (this.mode !== 1) return;
      const slot = this.heldSlot();
      if (!slot) return;
      slot.n -= n;
      if (slot.n <= 0) this.inv.slots[this.sel] = null;
      this._refreshHotbar();
      this._rebuildHand();
    }
    _hasArrows() {
      if (this.mode === 0) return true;
      return this.inv.count(I.ARROW) > 0;
    }
    // 手中物品变成另一个物品（如空桶→水桶）
    _swapHeldTo(id) {
      if (this.mode === 0) {
        this.hotbarCreative[this.sel] = id;
        this._refreshHotbar();
        this._rebuildHand();
        return;
      }
      const slot = this.heldSlot();
      if (slot) {
        slot.id = id;
        slot.n = 1;
        delete slot.dur;
        this._refreshHotbar();
        this._rebuildHand();
      }
    }
    // 射出蓄力箭
    _fireBow() {
      const charge = Math.min(1, this.bowCharge / 1.2);
      const p = this.player;
      const e = p.eye();
      const d = this._eyeDir();
      const speed = 12 + charge * 16;
      this.arrows.push({
        x: e[0] + d[0] * 0.6, y: e[1] + d[1] * 0.6, z: e[2] + d[2] * 0.6,
        vx: d[0] * speed, vy: d[1] * speed, vz: d[2] * speed,
        life: 5, owner: 'player', dmg: 2 + charge * 4
      });
      MC.Audio.playShoot();
      if (this.mode === 1) {
        let done = false;
        for (let i = 0; i < 36; i++) {
          const s = this.inv.slots[i];
          if (s && s.id === I.ARROW) {
            s.n--;
            if (s.n <= 0) this.inv.slots[i] = null;
            done = true;
            break;
          }
        }
        if (!done) MC.UI.showToast('没有箭了！', 1500);
        this._refreshHotbar();
        this._rebuildHand();
      }
    }
    // 睡眠：跳过早夜
    _sleep() {
      this.state = 'sleeping';
      MC.UI.showSleep(true);
      setTimeout(() => {
        this.time = 0.05;
        this.totalDays++;
        this.player.hp = this.player.maxHp;
        for (let i = this.mobs.length - 1; i >= 0; i--) {
          if (this.mobs[i].def.hostile) this.mobs.splice(i, 1);
        }
        MC.UI.showSleep(false);
        this.state = 'playing';
        MC.UI.showToast('天亮了，第 ' + (this.totalDays + 1) + ' 天', 2500);
        this._refreshBars();
        this._frameT = performance.now();
        this._loop();
      }, 1800);
    }
    // 沿视线找水面（射线拾取会跳过水，这里单独处理）
    _raycastWater(ox, oy, oz, dx, dy, dz, maxDist) {
      const steps = Math.floor(maxDist * 2);
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * maxDist;
        const x = Math.floor(ox + dx * t), y = Math.floor(oy + dy * t), z = Math.floor(oz + dz * t);
        const b = this.world.getBlock(x, y, z);
        if (b === B.WATER) return { x: x, y: y, z: z };
        if (MC.isSolid(b)) return null;
      }
      return null;
    }
    // 打火石耐久
    _useFlint() {
      if (this.mode !== 1) return;
      const slot = this.heldSlot();
      if (slot && MC.useTool(slot)) {
        this.inv.slots[this.sel] = null;
        MC.UI.showToast('打火石损坏了', 1500);
        this._refreshHotbar();
        this._rebuildHand();
      }
    }
    // 放置液体并处理与相邻液体的反应（水+岩浆=黑曜石/石头）
    _placeFluid(x, y, z, id) {
      this.world.setBlock(x, y, z, id);
      this.editMap.set(this.world.idx3(x, y, z), id);
      const reacts = MC.fluidReact(this.world, x, y, z, id);
      for (const r of reacts) {
        this.world.setBlock(r[0], r[1], r[2], r[3]);
        this.editMap.set(this.world.idx3(r[0], r[1], r[2]), r[3]);
        this._relight(r[0], r[1], r[2]);
      }
      this._relight(x, y, z);
    }
    // 雨/雪粒子更新与顶点生成
    _updateWeatherParticles(dt) {
      const raining = this.weather.state !== 'clear';
      const storm = this.weather.state === 'storm';
      const target = raining ? (storm ? 1400 : 900) : 0;
      const p = this.player;
      const camY = p.pos[1] + 1.62;
      // 数量调整
      while (this.rainDrops.length < target) {
        const x = p.pos[0] + (Math.random() - 0.5) * 40;
        const z = p.pos[2] + (Math.random() - 0.5) * 40;
        const h = this.world.surfaceY(Math.floor(x), Math.floor(z));
        const snow = h >= MC.SNOW_LINE;
        this.rainDrops.push({
          x: x, y: camY + Math.random() * 26, z: z,
          vy: snow ? 4 + Math.random() * 3 : 42 + Math.random() * 14,
          snow: snow
        });
      }
      if (this.rainDrops.length > target) this.rainDrops.length = target;
      // 更新
      for (const d of this.rainDrops) {
        d.y -= d.vy * dt;
        if (d.snow) {
          d.x += Math.sin(d.y * 0.5) * 0.8 * dt;
        }
        if (d.y < camY - 6) {
          d.y = camY + 24;
          d.x = p.pos[0] + (Math.random() - 0.5) * 40;
          d.z = p.pos[2] + (Math.random() - 0.5) * 40;
          const h2 = this.world.surfaceY(Math.floor(d.x), Math.floor(d.z));
          d.snow = h2 >= MC.SNOW_LINE;
          d.vy = d.snow ? 4 + Math.random() * 3 : 42 + Math.random() * 14;
        }
      }
      if (!raining) { this.weatherArr = null; return; }
      // 顶点：每条雨线 2 顶点（6 float）
      const arr = new Float32Array(this.rainDrops.length * 6);
      let o = 0;
      for (const d of this.rainDrops) {
        const len = d.snow ? 0.18 : 0.32;
        arr[o++] = d.x; arr[o++] = d.y; arr[o++] = d.z;
        arr[o++] = d.x; arr[o++] = d.y + len; arr[o++] = d.z;
      }
      this.weatherArr = arr;
    }
    // 闪电击中附近地面并点燃
    _lightningStrike() {
      const p = this.player;
      for (let t = 0; t < 10; t++) {
        const x = Math.floor(p.pos[0] + (Math.random() - 0.5) * 60);
        const z = Math.floor(p.pos[2] + (Math.random() - 0.5) * 60);
        if (x < 2 || x >= W - 2 || z < 2 || z >= D - 2) continue;
        const h = this.world.surfaceY(x, z);
        const b = this.world.getBlock(x, h, z);
        if (!MC.isOpaque(b)) continue;
        if (this.world.getBlock(x, h + 1, z) !== B.AIR) continue;
        this.world.setBlock(x, h + 1, z, B.FIRE);
        this.editMap.set(this.world.idx3(x, h + 1, z), B.FIRE);
        this.fireAges.set(this.world.idx3(x, h + 1, z), 0);
        this._relight(x, h + 1, z);
        MC.Audio.playThunder();
        return;
      }
      MC.Audio.playThunder();
    }
    // 生成坠落的沙/沙砾实体（同时移除原方块）
    _spawnFall(x, y, z, id) {
      this.world.setBlock(x, y, z, B.AIR);
      this.editMap.set(this.world.idx3(x, y, z), B.AIR);
      this.falling.push({ x: x, y: y, z: z, id: id, vy: 0 });
    }
    _updateFalling(dt) {
      if (!this.falling.length) return;
      const w = this.world;
      // 每帧最多处理 300 个坠落实体（防止极端情况卡顿）
      const maxSteps = 300;
      let steps = 0;
      for (let i = this.falling.length - 1; i >= 0 && steps < maxSteps; i--, steps++) {
        const f = this.falling[i];
        const res = MC.fallStep(w, f, dt);
        if (res === 'gone') {
          this.falling.splice(i, 1);
          continue;
        }
        if (res === 'landed') {
          const lx = Math.floor(f.x), ly = Math.floor(f.y) + 1, lz = Math.floor(f.z);
          this.editMap.set(w.idx3(lx, ly, lz), f.id);
          this._spawnBreakParticles(lx, ly, lz, f.id);
          MC.Audio.playPlace(f.id);
          MC.Light.skyChunk(w, lx >> 4, lz >> 4);
          this._markDirty(lx, lz, 1);
          // 砸到玩家
          const p = this.player;
          const b = p.box();
          if (lx + 1 > b.x0 && lx < b.x1 && ly + 1 > b.y0 && ly < b.y1 && lz + 1 > b.z0 && lz < b.z1) {
            this._damagePlayer(3);
          }
          this.falling.splice(i, 1);
        }
      }
    }
    _markDirty(x, z, r) {
      const ccx = x >> 4, ccz = z >> 4;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const cx = ccx + dx, cz = ccz + dz;
          if (cx < 0 || cx >= MC.CXS || cz < 0 || cz >= MC.CZS) continue;
          this.dirty.set(cx + ':' + cz, [cx, cz]);
        }
      }
    }
    _afterTreeGrow(x, z) {
      MC.Light.skyChunk(this.world, x >> 4, z >> 4);
      this._markDirty(x, z, 2);
    }
    _relight(x, y, z) {
      const w = this.world;
      MC.Light.skyChunk(w, x >> 4, z >> 4);
      MC.Light.blockRegion(w, x, z);
      const ccx = x >> 4, ccz = z >> 4;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = ccx + dx, cz = ccz + dz;
          if (cx < 0 || cx >= MC.CXS || cz < 0 || cz >= MC.CZS) continue;
          this.dirty.set(cx + ':' + cz, [cx, cz]);
        }
      }
    }
    _applyDirty(n) {
      let count = 0;
      for (const key of this.dirty.keys()) {
        if (count >= n) break;
        const v = this.dirty.get(key);
        this.dirty.delete(key);
        this.renderer.setChunkMesh(v[0], v[1], MC.meshChunk(this.world, v[0], v[1], this.tiles));
        count++;
      }
    }

    // ---------------- 粒子 ----------------
    _spawnBreakParticles(x, y, z, id) {
      const t = this.tiles[MC.getFaceTile(id, 0)];
      if (!t) return;
      for (let i = 0; i < 14; i++) {
        this.particles.push({
          x: x + 0.5 + (Math.random() - 0.5) * 0.7,
          y: y + 0.5 + (Math.random() - 0.5) * 0.7,
          z: z + 0.5 + (Math.random() - 0.5) * 0.7,
          vx: (Math.random() - 0.5) * 3.4,
          vy: Math.random() * 3.4 + 1,
          vz: (Math.random() - 0.5) * 3.4,
          life: 0.5 + Math.random() * 0.4,
          maxLife: 0.9,
          size: 0.09 + Math.random() * 0.12,
          id: id
        });
      }
    }
    _updateParticles(dt) {
      const ps = this.particles;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.life -= dt;
        if (p.life <= 0) { ps.splice(i, 1); continue; }
        p.vy -= 11 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (this.world.getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) !== B.AIR) p.vy *= 0.4;
      }
      if (ps.length === 0) { if (this.particleVerts.length) this.particleVerts = new Float32Array(0); return; }
      const arr = [];
      for (const p of ps) {
        const s = p.size * MC.clamp(p.life / p.maxLife, 0, 1);
        const m = MC.meshCube(p.id, this.tiles, { x: p.x, y: p.y, z: p.z, size: s, shade: 210 });
        for (let i = 0; i < m.length; i++) arr.push(m[i]);
      }
      this.particleVerts = new Float32Array(arr);
    }

    // ---------------- 生物 ----------------
    _updateMobs(dt) {
      const dayF = this._dayF();
      const p = this.player;
      for (let i = this.mobs.length - 1; i >= 0; i--) {
        const m = this.mobs[i];
        if (m.dead) { this.mobs.splice(i, 1); continue; }
        if (!this.shotMode) m.step(dt, { playerPos: p.pos, rng: Math.random, dayF: dayF });
        // 生物环境音（随机、按距离衰减）
        m.soundT = (m.soundT === undefined ? 3 + Math.random() * 8 : m.soundT) - dt;
        if (m.soundT <= 0) {
          m.soundT = 6 + Math.random() * 14;
          const d3 = Math.hypot(m.pos[0] - p.pos[0], m.pos[1] - p.pos[1], m.pos[2] - p.pos[2]);
          if (d3 < 16 && this.state === 'playing') {
            MC.Audio.playMobSound(m.type, 0.3 * (1 - d3 / 18));
          }
        }
        // 骷髅射箭
        if (m.shootReq) {
          const d = m.shootReq;
          const len = Math.hypot(d.x, d.y, d.z) || 1;
          this.arrows.push({
            x: m.pos[0], y: m.pos[1] + m.def.eyeH, z: m.pos[2],
            vx: (d.x / len) * 26, vy: (d.y / len) * 26, vz: (d.z / len) * 26,
            life: 4, owner: 'skeleton', dmg: 3
          });
          m.shootReq = null;
          MC.Audio.playShoot();
        }
        if (m.exploded) {
          this._explodeMob(m);
          this.mobs.splice(i, 1);
          continue;
        }
        // 白天怪物消失（蜘蛛除外：白天变中立）
        if (m.def.hostile && !m.def.spider && dayF > 0.7 && Math.hypot(m.pos[0] - p.pos[0], m.pos[2] - p.pos[2]) > 26) {
          this.mobs.splice(i, 1);
          continue;
        }
        // 近战伤害
        if (m.def.hostile && !m.def.explode && !m.def.ranged && m.attackCd <= 0) {
          const d3 = Math.hypot(m.pos[0] - p.pos[0], m.pos[1] - p.pos[1], m.pos[2] - p.pos[2]);
          if (d3 < 1.9) {
            const dx = p.pos[0] - m.pos[0], dz = p.pos[2] - m.pos[2];
            const l = Math.hypot(dx, dz) || 1;
            this._damagePlayer(m.def.dmg, dx / l, dz / l);
            m.attackCd = 1.0;
          }
        }
      }
      // 箭矢物理
      this._updateArrows(dt);
      // 夜间刷怪
      this._spawnTimer -= dt;
      if (this._spawnTimer <= 0 && dayF < 0.4 && this.state === 'playing') {
        this._spawnTimer = 2.5;
        this._spawnHostiles(dayF);
      }
      // 猪/羊/牛补充
      this._pigTimer -= dt;
      if (this._pigTimer <= 0) {
        this._pigTimer = 20;
        let passives = 0;
        for (const m of this.mobs) {
          if (!m.def.hostile) passives++;
        }
        if (passives < 9) {
          const w = this.world;
          for (let t = 0; t < 30; t++) {
            const x = 8 + ((Math.random() * (W - 16)) | 0), z = 8 + ((Math.random() * (D - 16)) | 0);
            const d = Math.hypot(x - p.pos[0], z - p.pos[2]);
            if (d < 20 || d > 60) continue;
            const h = w.surfaceY(x, z);
            if (h <= MC.WATER_LEVEL || w.getBlock(x, h, z) !== B.GRASS) continue;
            const r = Math.random();
            const type = r < 0.4 ? 'pig' : r < 0.7 ? 'sheep' : 'cow';
            this.mobs.push(new MC.Mob(type, x + 0.5, h + 1, z + 0.5, w));
            break;
          }
        }
      }
      // 构建生物顶点
      const arr = [];
      const w = this.world;
      for (const m of this.mobs) {
        const yaw = m.yaw;
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const flash = m.fuse > 0 ? (0.5 + 0.5 * Math.sin(performance.now() / 60)) * 0.9 : m.flash;
        const hx = Math.floor(m.pos[0]), hy = Math.floor(m.pos[1] + m.def.height * 0.5), hz = Math.floor(m.pos[2]);
        const sky = Math.max(2, w.skyLight(hx, hy, hz));
        const block = Math.max(2, w.blockLight(hx, hy, hz));
        const parts = MC.mobModel({ type: m.type, tiles: this.tiles, time: m.age * 6, sky: sky, block: block, flash: flash });
        for (let v = 0; v < parts.length; v += 12) {
          const lx = parts[v], ly = parts[v + 1], lz = parts[v + 2];
          const wx = lx * cy - lz * sy + m.pos[0];
          const wz = lx * sy + lz * cy + m.pos[2];
          arr.push(wx, ly + m.pos[1], wz,
            parts[v + 3], parts[v + 4], parts[v + 5], parts[v + 6], parts[v + 7],
            parts[v + 8], parts[v + 9], parts[v + 10], parts[v + 11]);
        }
      }
      // 箭矢
      for (const a of this.arrows) {
        const len = Math.hypot(a.vx, a.vy, a.vz) || 1;
        const yaw = Math.atan2(-a.vx, -a.vz);
        const pitch = Math.asin(MC.clamp(a.vy / len, -1, 1));
        const base = MC.meshBox(this.tiles, {
          x: 0, y: 0, z: 0.25, sx: 0.07, sy: 0.07, sz: 0.5,
          tint: [220, 210, 190], sky: 15, block: 15, shade: 255, faces: { 0: 'stick', 1: 'stick', 2: 'stick', 3: 'stick', 4: 'stick', 5: 'stick' }
        });
        const parts = MC.rotateVerts(base, yaw, pitch);
        for (let v = 0; v < parts.length; v += 12) {
          arr.push(parts[v] + a.x, parts[v + 1] + a.y, parts[v + 2] + a.z,
            parts[v + 3], parts[v + 4], parts[v + 5], parts[v + 6], parts[v + 7],
            parts[v + 8], parts[v + 9], parts[v + 10], parts[v + 11]);
        }
      }
      // 坠落的沙/沙砾
      for (const f of this.falling) {
        const hx2 = Math.floor(f.x), hy2 = Math.floor(f.y + 0.5), hz2 = Math.floor(f.z);
        const sky2 = Math.max(2, w.skyLight(hx2, hy2, hz2));
        const blk2 = Math.max(2, w.blockLight(hx2, hy2, hz2));
        const fparts = MC.meshCube(f.id, this.tiles, { x: f.x + 0.5, y: f.y + 0.5, z: f.z + 0.5, size: 0.98, sky: sky2, block: blk2, shade: 255 });
        for (let v = 0; v < fparts.length; v++) arr.push(fparts[v]);
      }
      // 鱼漂
      if (this.fishing) {
        const f = this.fishing;
        const bobY = f.y + Math.sin(performance.now() / 300) * 0.08;
        const bob = MC.meshCube(B.WOOL_RED, this.tiles, { x: f.x, y: bobY, z: f.z, size: 0.18, shade: 255 });
        for (let v = 0; v < bob.length; v++) arr.push(bob[v]);
      }
      this.mobVerts = arr.length ? new Float32Array(arr) : new Float32Array(0);
    }
    _updateArrows(dt) {
      const p = this.player;
      for (let i = this.arrows.length - 1; i >= 0; i--) {
        const a = this.arrows[i];
        a.life -= dt;
        if (a.life <= 0) { this.arrows.splice(i, 1); continue; }
        a.vy -= 18 * dt;
        a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
        // 撞方块
        const bx = Math.floor(a.x), by = Math.floor(a.y), bz = Math.floor(a.z);
        if (MC.isSolid(this.world.getBlock(bx, by, bz))) {
          this._spawnPoof(a.x, a.y, a.z);
          this.arrows.splice(i, 1);
          continue;
        }
        if (a.owner === 'player') {
          // 玩家箭矢命中生物
          let hitMob = false;
          for (const m of this.mobs) {
            if (m.dead) continue;
            const d3 = Math.hypot(a.x - m.pos[0], a.y - (m.pos[1] + m.def.height * 0.5), a.z - m.pos[2]);
            if (d3 < m.def.radius + 0.25) {
              const l = Math.hypot(a.vx, a.vz) || 1;
              m.damage(a.dmg, a.vx / l, a.vz / l);
              if (m.dead) this._killMob(m);
              hitMob = true;
              break;
            }
          }
          if (hitMob) {
            MC.Audio.playHit();
            this.arrows.splice(i, 1);
            continue;
          }
        } else {
          // 骷髅箭矢命中玩家
          const d3 = Math.hypot(a.x - p.pos[0], a.y - (p.pos[1] + 1.0), a.z - p.pos[2]);
          if (d3 < 0.6) {
            const l = Math.hypot(a.vx, a.vz) || 1;
            this._damagePlayer(3, a.vx / l, a.vz / l);
            this.arrows.splice(i, 1);
          }
        }
      }
    }
    _spawnHostiles(dayF) {
      const p = this.player;
      let zombies = 0, creepers = 0, skeletons = 0, spiders = 0;
      for (const m of this.mobs) {
        if (m.type === 'zombie') zombies++;
        else if (m.type === 'creeper') creepers++;
        else if (m.type === 'skeleton') skeletons++;
        else if (m.type === 'spider') spiders++;
      }
      const options = [];
      if (creepers < 3) options.push('creeper');
      if (zombies < 7) options.push('zombie');
      if (skeletons < 4) options.push('skeleton');
      if (spiders < 3) options.push('spider');
      if (!options.length) return;
      const type = options[(Math.random() * options.length) | 0];
      const w = this.world;
      for (let t = 0; t < 20; t++) {
        const a = Math.random() * Math.PI * 2;
        const r = 24 + Math.random() * 26;
        const x = Math.floor(p.pos[0] + Math.cos(a) * r);
        const z = Math.floor(p.pos[2] + Math.sin(a) * r);
        if (x < 4 || x >= W - 4 || z < 4 || z >= D - 4) continue;
        const h = w.surfaceY(x, z);
        if (h <= MC.WATER_LEVEL) continue;
        const g = w.getBlock(x, h, z);
        if (!MC.isOpaque(g) || g === B.LEAVES) continue;
        this.mobs.push(new MC.Mob(type, x + 0.5, h + 1, z + 0.5, w));
        return;
      }
    }
    _explodeMob(m) {
      this._explodeAt(Math.floor(m.pos[0]), Math.floor(m.pos[1] + 0.5), Math.floor(m.pos[2]), 3.4);
      const p = this.player;
      const d3 = Math.hypot(m.pos[0] - p.pos[0], m.pos[1] - p.pos[1], m.pos[2] - p.pos[2]);
      if (d3 < 6) {
        const dmg = Math.max(0, 8 - d3 * 1.8);
        const dx = p.pos[0] - m.pos[0], dz = p.pos[2] - m.pos[2];
        const l = Math.hypot(dx, dz) || 1;
        this._damagePlayer(dmg, dx / l, dz / l);
      }
      MC.Audio.playExplosion();
      this._spawnPoof(m.pos[0], m.pos[1] + 0.5, m.pos[2]);
    }
    // 定点爆炸：摧毁方块、连锁点燃 TNT、伤害玩家
    _explodeAt(cx, cy, cz, radius) {
      const w = this.world;
      const chain = [];
      const R = Math.ceil(radius);
      let n = 0;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          for (let dz = -R; dz <= R; dz++) {
            const d = Math.hypot(dx, dy, dz);
            if (d > radius * (0.7 + 0.3 * Math.random())) continue;
            const x = cx + dx, y = cy + dy, z = cz + dz;
            if (!w.inBounds(x, y, z)) continue;
            const b = w.getBlock(x, y, z);
            if (b === B.AIR || b === B.BEDROCK || b === B.WATER) continue;
            if (b === B.TNT && !(x === cx && y === cy && z === cz)) chain.push([x, y, z]);
            if (b === B.FURNACE) this.furnaceData.delete(w.idx3(x, y, z));
            if (b === B.SAPLING) this.saplingAges.delete(w.idx3(x, y, z));
            if (b === B.FIRE) this.fireAges.delete(w.idx3(x, y, z));
            w.setBlock(x, y, z, B.AIR);
            this.editMap.set(w.idx3(x, y, z), B.AIR);
            n++;
          }
        }
      }
      if (this.opts.diag) console.log('[tnt] 爆炸(' + cx + ',' + cy + ',' + cz + ') 摧毁 ' + n + ' 方块, 连锁 ' + chain.length);
      MC.Light.skyChunk(w, cx >> 4, cz >> 4);
      MC.Light.blockRegion(w, cx, cz);
      this._markDirty(cx, cz, 2);
      // 爆炸后上方沙/沙砾坠落
      const seen = new Set();
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          for (let dz = -R; dz <= R; dz++) {
            const x = cx + dx, y = cy + dy, z = cz + dz;
            if (!w.inBounds(x, y, z)) continue;
            const falls = MC.triggerFalls(w, x, y, z);
            for (const f of falls) {
              const k = f[0] + ',' + f[1] + ',' + f[2];
              if (seen.has(k)) continue;
              seen.add(k);
              this._spawnFall(f[0], f[1], f[2], f[3]);
            }
          }
        }
      }
      // 连锁
      for (const c of chain) this.tntFuses.set(w.idx3(c[0], c[1], c[2]), 0.35);
      // 玩家伤害
      const p = this.player;
      const d3 = Math.hypot(cx + 0.5 - p.pos[0], cy - p.pos[1], cz + 0.5 - p.pos[2]);
      if (d3 < radius + 2) {
        const dmg = Math.max(0, 8 - d3 * 1.8);
        if (dmg > 0) {
          const dx = p.pos[0] - cx, dz = p.pos[2] - cz;
          const l = Math.hypot(dx, dz) || 1;
          this._damagePlayer(dmg, dx / l, dz / l);
        }
      }
      MC.Audio.playExplosion();
    }
    _updateTnt(dt) {
      for (const [idx, fuse] of this.tntFuses) {
        const nf = fuse - dt;
        if (nf <= 0) {
          this.tntFuses.delete(idx);
          const x = idx % W, y = Math.floor(idx / W) % H, z = Math.floor(idx / (W * H));
          if (this.world.getBlock(x, y, z) === B.TNT) {
            this.world.setBlock(x, y, z, B.AIR);
            this.editMap.set(idx, B.AIR);
            this._explodeAt(x, y, z, 4.2);
          }
        } else {
          this.tntFuses.set(idx, nf);
        }
      }
    }
    _tickFires(dt) {
      if (!this.fireAges.size) return;
      const w = this.world;
      // 雨天熄灭露天火焰
      if (this.weather.state !== 'clear') {
        const fires = [];
        for (const [idx] of this.fireAges) {
          fires.push([idx % W, Math.floor(idx / W) % H, Math.floor(idx / (W * H))]);
        }
        const toDie = MC.rainExtinguish(w, fires, Math.random);
        for (const i of toDie) {
          const f = fires[i];
          const idx = w.idx3(f[0], f[1], f[2]);
          w.setBlock(f[0], f[1], f[2], B.AIR);
          this.editMap.set(idx, B.AIR);
          this.fireAges.delete(idx);
          MC.Light.skyChunk(w, f[0] >> 4, f[2] >> 4);
          MC.Light.blockRegion(w, f[0], f[2]);
          this._markDirty(f[0], f[2], 1);
        }
      }
      for (const [idx, age] of this.fireAges) {
        const x = idx % W, y = Math.floor(idx / W) % H, z = Math.floor(idx / (W * H));
        if (w.getBlock(x, y, z) !== B.FIRE) {
          this.fireAges.delete(idx);
          continue;
        }
        const na = age + dt;
        const ev = MC.fireTick(w, x, y, z, Math.random);
        // 蔓延
        for (const s of ev.spread) {
          const sx = s[0], sy = s[1], sz = s[2];
          w.setBlock(sx, sy, sz, B.FIRE);
          this.editMap.set(w.idx3(sx, sy, sz), B.FIRE);
          this.fireAges.set(w.idx3(sx, sy, sz), 0);
          this._relight(sx, sy, sz);
          if (s[3] === B.TNT) this.tntFuses.set(w.idx3(sx, sy, sz), 3);
        }
        // TNT 引燃
        for (const t of ev.igniteTnt) {
          this.tntFuses.set(w.idx3(t[0], t[1], t[2]), 3);
          MC.Audio.playFuse();
        }
        // 熄灭（老化或随机）
        if (ev.died || na > 18 + Math.random() * 22) {
          w.setBlock(x, y, z, B.AIR);
          this.editMap.set(idx, B.AIR);
          this.fireAges.delete(idx);
          MC.Light.skyChunk(w, x >> 4, z >> 4);
          MC.Light.blockRegion(w, x, z);
          this._markDirty(x, z, 1);
        } else {
          this.fireAges.set(idx, na);
        }
      }
    }

    // 触屏轻点：攻击生物或挖掘一次
    touchTap() {
      if (this.state !== 'playing' || this.panelOpen()) return;
      MC.Audio.init();
      MC.Audio.resume();
      if (this._tryAttack()) return;
      this._breakInstant();
    }
    // ---------------- 玩家伤害/死亡 ----------------
    _damagePlayer(dmg, kx, kz) {
      if (this.mode === 0) return;  // 创造无敌
      // 护甲减伤
      const [reduced] = MC.applyArmor(this.inv.slots, dmg);
      if (reduced < dmg && this.mode === 1) {
        const broken = MC.damageArmor(this.inv.slots);
        for (const i of broken) {
          MC.UI.showToast('护甲损坏了！', 1500);
        }
        if (broken.length) MC.UI.refreshInventoryIfOpen(this);
      }
      const actual = this.player.damage(reduced, kx, kz);
      if (actual > 0) {
        this.damageFlash = 1;
        MC.Audio.playHurt();
        this._refreshBars();
        if (this.player.hp <= 0) this._die();
      }
    }
    _die() {
      this.state = 'dead';
      if (document.exitPointerLock) document.exitPointerLock();
      MC.UI.showDeath();
    }

    // ---------------- 存档 ----------------
    save(manual) {
      if (!this.world || !this.player) return;
      const edits = [];
      for (const [idx, type] of this.editMap) {
        edits.push([idx % W, Math.floor(idx / W) % H, Math.floor(idx / (W * H)), type]);
      }
      // 熔炉内容（最多 64 台）
      const furnaces = [];
      for (const [idx, fd] of this.furnaceData) {
        if (furnaces.length >= 64) break;
        furnaces.push([idx, MC.furnaceToJSON(fd)]);
      }
      try {
        const str = MC.Save.serialize(this.world, {
          t: this.time, days: this.totalDays,
          px: this.player.pos[0], py: this.player.pos[1], pz: this.player.pos[2],
          yaw: this.player.yaw, pitch: this.player.pitch,
          hot: this.hotbarCreative, edits: edits,
          inv: this.inv.toJSON(), hp: Math.round(this.player.hp), mode: this.mode,
          furnaces: furnaces.length ? furnaces : null
        });
        localStorage.setItem(SAVE_KEY, str);
        if (manual) MC.UI.showToast('游戏已保存 ✓', 1600);
        return true;
      } catch (e) {
        if (manual) MC.UI.showToast('保存失败：' + e.message, 3000);
        return false;
      }
    }
    load() {
      try {
        const str = localStorage.getItem(SAVE_KEY);
        if (!str) return null;
        return MC.Save.deserialize(str);
      } catch (e) { return null; }
    }
    _pauseInfo() {
      return {
        seed: this.world.seed,
        days: this.totalDays,
        pos: this.player.pos.slice(),
        mode: this.mode
      };
    }

    // ---------------- 主循环 ----------------
    _loop() {
      if (this.state !== 'playing') return;
      const now = performance.now();
      let dt = (now - this._frameT) / 1000;
      this._frameT = now;
      if (dt > 0.1) dt = 0.1;
      if (dt <= 0) dt = 0.001;
      try {
        this._update(dt);
        this._render();
      } catch (e) {
        console.error('[game] 渲染异常: ' + (e && e.stack || e));
        this.state = 'error';
        return;
      }
      if (this.opts.diag) {
        this._diagN = (this._diagN || 0) + 1;
        if (this._diagN === 1) this.renderer.debugAttribs();
        if (this._diagN === 1 || this._diagN === 60) {
          console.log('[diag] frame=' + this._diagN + ' drawn=' + this.renderer.lastDrawn +
            ' chunks=' + this.renderer.chunks.size + ' mobs=' + this.mobs.length +
            ' tnt=' + this.tntFuses.size + ' edits=' + this.editMap.size +
            ' cam=' + this.player.pos.map(v => v.toFixed(1)).join(',') +
            ' fps=' + this.fps.toFixed(0) + ' hp=' + this.player.hp + ' mode=' + this.mode);
        }
      }
      if (this.capture) {
        this.capture = false;
        try {
          const a = document.createElement('a');
          a.download = 'minecraft-web-' + Date.now() + '.png';
          a.href = this.canvas.toDataURL('image/png');
          a.click();
          MC.UI.showToast('截图已保存 ✓', 1500);
        } catch (e) { }
      }
      requestAnimationFrame(() => this._loop());
    }

    _update(dt) {
      const p = this.player;
      if (!this.timeFreeze) {
        this.time += dt / this.dayLen;
        if (this.time >= 1) { this.time -= 1; this.totalDays++; }
      }
      this.breakCd -= dt; this.placeCd -= dt;
      this.eatCd -= dt;
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
      const input = {
        mx: (this.keys.KeyD ? 1 : 0) - (this.keys.KeyA ? 1 : 0) + this.touch.mx,
        my: (this.keys.KeyW ? 1 : 0) - (this.keys.KeyS ? 1 : 0) + this.touch.my,
        jump: !!this.keys.Space || this.touch.jump,
        sneak: !!(this.keys.ShiftLeft || this.keys.ShiftRight),
        sprint: !!(this.keys.ControlLeft || this.keys.ControlRight)
      };
      if (input.mx > 1) input.mx = 1;
      if (input.mx < -1) input.mx = -1;
      if (input.my > 1) input.my = 1;
      if (input.my < -1) input.my = -1;
      if (this.shotMode || this.invOpen) { input.mx = input.my = 0; input.jump = false; }
      p.step(dt, input);
      // 跌落伤害
      if (p.recentFallDamage > 0) {
        this._damagePlayer(p.recentFallDamage);
        p.recentFallDamage = 0;
      }
      // 溺水
      if (p.underwater && p.air <= 0) {
        this.drownTimer -= dt;
        if (this.drownTimer <= 0) { this.drownTimer = 0.8; this._damagePlayer(2); }
      } else this.drownTimer = 0;
      // 岩浆
      if (p.inLava) {
        this.lavaTimer -= dt;
        if (this.lavaTimer <= 0) { this.lavaTimer = 0.5; this._damagePlayer(4); }
      } else this.lavaTimer = 0;
      // 脚步
      if (p.onGround && !p.inWater && p.speed2D > 2 && !p.fly) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) { MC.Audio.playStep(); this.stepTimer = 0.42; }
      }
      if (p.inWater && !this.wasInWater) MC.Audio.playSplash();
      this.wasInWater = p.inWater;
      // 掉落虚空
      if (p.pos[1] < -8) {
        if (this.mode === 1) this._damagePlayer(20);
        const s = this.world.findSpawn();
        p.pos = [s.x, s.y, s.z];
        p.vel = [0, 0, 0];
      }
      // 挖掘/攻击/放置
      this._updateBreak(dt);
      // 弓蓄力（按住右键）
      if (this.mouse.r && !this.panelOpen() && this.heldItem() === I.BOW && this._hasArrows()) {
        this.bowCharge = Math.min(1.2, this.bowCharge + dt);
        this._bowTick = (this._bowTick || 0) - dt;
        if (this._bowTick <= 0) { this._bowTick = 0.25; MC.Audio.playTick(); }
      } else if (!this.mouse.r) {
        this.bowCharge = 0;
      }
      if (this.mouse.r && this.placeCd <= 0 && !this.panelOpen() && this.bowCharge <= 0.01) this._tryPlace();
      // 熔炉冶炼
      this._updateFurnaces(dt);
      // TNT 引信
      if (this.tntFuses.size) this._updateTnt(dt);
      // 火焰蔓延与熄灭
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = 0.45;
        this._tickFires(0.45);
      }
      // 火焰灼烧
      const fx4 = Math.floor(p.pos[0]), fy4 = Math.floor(p.pos[1] + 0.4), fz4 = Math.floor(p.pos[2]);
      if (this.world.getBlock(fx4, fy4, fz4) === B.FIRE) {
        this.fireDmgTimer -= dt;
        if (this.fireDmgTimer <= 0) { this.fireDmgTimer = 0.5; this._damagePlayer(1); }
      } else this.fireDmgTimer = 0;
      // 天气
      const prevWeather = this.weather.state;
      this.weather = MC.weatherStep(this.weather, dt);
      if (this.weather.state !== prevWeather) {
        if (this.weather.state === 'clear') MC.Audio.rainStop();
        else MC.Audio.rainStart(this.weather.state === 'storm');
      }
      this._updateWeatherParticles(dt);
      // 闪电
      if (this.weather.state === 'storm') {
        this.lightningT -= dt;
        if (this.lightningT <= 0) {
          this.lightningT = 6 + Math.random() * 10;
          this.lightningFlash = 0.6;
          this._lightningStrike();
        }
      } else this.lightningT = 0;
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.5);
      // 树苗生长
      this.growthTimer -= dt;
      if (this.growthTimer <= 0) {
        this.growthTimer = 0.6;
        this._tickGrowth(0.6);
      }
      // 视线高亮
      const e = p.eye();
      const d = this._eyeDir();
      const hit = p.raycast(e[0], e[1], e[2], d[0], d[1], d[2], 6.5);
      this.highlight = hit;
      // 钓鱼状态
      if (this.fishing) {
        this.fishing.t -= dt;
        if (Math.hypot(p.pos[0] - this.fishing.px, p.pos[2] - this.fishing.pz) > 7) {
          this.fishing = null;
          MC.UI.showToast('你走太远，鱼线断了', 1500);
        } else if (this.fishing.t <= 0) {
          // 鱼儿试探（冒泡提示）
          this._spawnPoof(this.fishing.x, this.fishing.y - 0.3, this.fishing.z);
          MC.Audio.playPop();
          MC.UI.showToast('有鱼上钩了！右键收竿！', 1800);
          this.fishing.t = 8; // 等待收竿
        }
      }
      // 粒子/生物/区块
      this._updateParticles(dt);
      this._updateMobs(dt);
      if (!this.opts.nofall) this._updateFalling(dt);
      this._applyDirty(2);
      // 自动存档
      this._saveTimer += dt;
      if (this._saveTimer > 25) {
        this._saveTimer = 0;
        if (this.editMap.size > 0) this.save(false);
      }
      // 视距自适应
      this._rdTimer += dt;
      if (this._rdTimer > 2) {
        this._rdTimer = 0;
        if (this.fps < 38 && this.drawDist > 5) this.drawDist--;
        else if (this.fps > 55 && this.drawDist < 8) this.drawDist++;
      }
      // FPS
      this._fpsN++; this._fpsT += dt;
      if (this._fpsT >= 0.5) {
        this.fps = this._fpsN / this._fpsT;
        this._fpsN = 0; this._fpsT = 0;
      }
      this.bobPhase = p.bob;
      this._clockAcc = (this._clockAcc || 0) + dt;
      if (this._clockAcc > 0.5) {
        this._clockAcc = 0;
        MC.UI.setClock(this._clockText());
        MC.UI.setDebug(this._debugText(), this.debugOn);
        this._refreshBars();
      }
    }

    _clockText() {
      const t = this.time;
      const names = ['日出', '上午', '正午', '下午', '日落', '夜晚', '午夜'];
      const idx = t < 0.02 || t >= 0.98 ? 6 : t < 0.13 ? 0 : t < 0.35 ? 1 : t < 0.42 ? 2
        : t < 0.6 ? 3 : t < 0.72 ? 4 : 5;
      const icon = (this._dayF() > 0.5) ? '☀' : '☾';
      return icon + ' 第 ' + (this.totalDays + 1) + ' 天 · ' + names[idx];
    }

    _dayF() {
      const sunH = Math.sin(2 * Math.PI * (this.time - 0.25));
      return MC.smoothstep(-0.12, 0.1, sunH);
    }

    _debugText() {
      const p = this.player;
      const e = p.eye();
      return [
        'Minecraft Web · F3 调试 · ' + (this.mode === 0 ? '创造' : '生存'),
        'FPS: ' + this.fps.toFixed(0) + ' | 视距: ' + this.drawDist + ' 区块 | 绘制: ' + (this.renderer.lastDrawn || 0),
        '位置: ' + p.pos.map(v => v.toFixed(2)).join(' / ') + ' (眼高 ' + e[1].toFixed(2) + ')',
        '朝向: ' + ((p.yaw * 180 / Math.PI) % 360).toFixed(1) + '° ' + (p.pitch * 180 / Math.PI).toFixed(1) + '°',
        '区块: ' + (Math.floor(p.pos[0]) >> 4) + ', ' + (Math.floor(p.pos[2]) >> 4),
        '状态: ' + (p.fly ? '飞行' : p.inWater ? '游泳' : p.onGround ? '地面' : '空中') +
          (p.underwater ? ' · 水下' : '') + ' | 生命: ' + p.hp + '/20 | 氧气: ' + p.air.toFixed(0),
        '生物: ' + this.mobs.length + ' | 种子: ' + this.world.seed + ' | 时刻: ' + this.time.toFixed(3) + ' | 改动: ' + this.editMap.size,
        '天气: ' + (this.weather.state === 'clear' ? '晴' : this.weather.state === 'rain' ? '雨' : '雷暴') +
          ' | 手持: ' + (this.heldItem() !== null && this.heldItem() !== undefined ? MC.ITEMS[this.heldItem()].name : '空')
      ].join('\n');
    }

    _refreshBars() {
      MC.UI.updateHearts(this.player.hp, this.player.maxHp, this.mode,
        MC.armorPoints(this.inv.slots));
    }
    _refreshHotbar() {
      const ids = this.mode === 0
        ? this.hotbarCreative
        : this.inv.slots.slice(0, 9).map(s => (s ? s.id : 0));
      const counts = this.mode === 0
        ? null
        : this.inv.slots.slice(0, 9).map(s => (s ? s.n : 0));
      MC.UI.setHotbar(ids, this.sel, counts, this.mode);
    }

    // 决定性的调试工具：在相机正前方 10 格处渲染一个 2×2 的纯白四边形
    _quadTestVerts() {
      const p = this.player;
      const e = p.eye();
      const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
      const fwd = [-Math.sin(p.yaw) * cp, sp, -Math.cos(p.yaw) * cp];
      const right = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)];
      const up = [
        right[1] * fwd[2] - right[2] * fwd[1],
        right[2] * fwd[0] - right[0] * fwd[2],
        right[0] * fwd[1] - right[1] * fwd[0]
      ];
      const cx = e[0] + fwd[0] * 10, cy = e[1] + fwd[1] * 10, cz = e[2] + fwd[2] * 10;
      const corners = [
        [cx - right[0] - up[0], cy - right[1] - up[1], cz - right[2] - up[2]],
        [cx + right[0] - up[0], cy + right[1] - up[1], cz + right[2] - up[2]],
        [cx + right[0] + up[0], cy + right[1] + up[1], cz + right[2] + up[2]],
        [cx - right[0] + up[0], cy - right[1] + up[1], cz - right[2] + up[2]]
      ];
      const out = [];
      for (const idx of [0, 1, 2, 0, 2, 3]) {
        out.push(corners[idx][0], corners[idx][1], corners[idx][2], 0, 0, 15, 15, 255, 255, 255, 255, 0);
      }
      return new Float32Array(out);
    }

    // ---------------- 渲染 ----------------
    _render() {
      const p = this.player;
      const dayF = this._dayF();
      const sunH = Math.sin(2 * Math.PI * (this.time - 0.25));
      const az = 2 * Math.PI * (this.time - 0.25);
      const el = Math.asin(MC.clamp(sunH, -1, 1));
      const sunDir = [Math.cos(el) * Math.sin(az), sunH, Math.cos(el) * Math.cos(az)];
      const moonDir = [-sunDir[0], -sunDir[1], -sunDir[2]];

      const dayTop = [0.30, 0.52, 0.93], dayHor = [0.72, 0.83, 1.0];
      const nightTop = [0.014, 0.02, 0.06], nightHor = [0.045, 0.06, 0.13];
      const sunLow = MC.clamp(1 - Math.abs(sunH) / 0.25, 0, 1);
      const nf = 1 - dayF;
      let skyTop = [MC.lerp(dayTop[0], nightTop[0], nf), MC.lerp(dayTop[1], nightTop[1], nf), MC.lerp(dayTop[2], nightTop[2], nf)];
      let skyHor = [MC.lerp(dayHor[0], nightHor[0], nf), MC.lerp(dayHor[1], nightHor[1], nf), MC.lerp(dayHor[2], nightHor[2], nf)];
      const sunsetTop = [0.32, 0.2, 0.55], sunsetHor = [1.0, 0.55, 0.25];
      const sm = sunLow * (0.25 + 0.75 * dayF);
      skyTop = [MC.lerp(skyTop[0], sunsetTop[0], sm * 0.8), MC.lerp(skyTop[1], sunsetTop[1], sm * 0.8), MC.lerp(skyTop[2], sunsetTop[2], sm * 0.8)];
      skyHor = [MC.lerp(skyHor[0], sunsetHor[0], sm), MC.lerp(skyHor[1], sunsetHor[1], sm), MC.lerp(skyHor[2], sunsetHor[2], sm)];

      const underwater = p.underwater;
      const ws = MC.weatherSky(this.weather.state);
      const fogColor = underwater ? [0.10, 0.24, 0.47] : skyHor.slice();
      let fogNear = underwater ? 1.2 : this.drawDist * 16 * 0.6;
      let fogFar = underwater ? 16 : this.drawDist * 16 * 0.94;
      let uSkyMul = 0.22 + 0.78 * dayF;
      // 天气影响
      if (ws.top) {
        skyTop = [MC.lerp(skyTop[0], ws.top[0], 0.85), MC.lerp(skyTop[1], ws.top[1], 0.85), MC.lerp(skyTop[2], ws.top[2], 0.85)];
        skyHor = [MC.lerp(skyHor[0], ws.hor[0], 0.85), MC.lerp(skyHor[1], ws.hor[1], 0.85), MC.lerp(skyHor[2], ws.hor[2], 0.85)];
        fogColor[0] = skyHor[0]; fogColor[1] = skyHor[1]; fogColor[2] = skyHor[2];
        uSkyMul *= ws.skyMul;
        fogFar *= ws.fogMul;
        fogNear *= 0.9;
      }
      // 闪电照亮
      if (this.lightningFlash > 0) {
        uSkyMul = Math.min(1.6, uSkyMul + this.lightningFlash * 0.8);
        skyTop = [MC.lerp(skyTop[0], 0.9, this.lightningFlash * 0.5), MC.lerp(skyTop[1], 0.9, this.lightningFlash * 0.5), MC.lerp(skyTop[2], 0.9, this.lightningFlash * 0.5)];
      }

      const bobAmp = MC.clamp(p.speed2D / 4.3, 0, 1) * (p.onGround && !p.fly ? 1 : 0);
      const bobY = Math.sin(this.bobPhase * 2) * 0.05 * bobAmp;
      const bobX = Math.cos(this.bobPhase) * 0.03 * bobAmp;

      const fov = 70 + (this.keys.ControlLeft || this.keys.ControlRight ? 5 : 0) + (p.fly ? 2 : 0);

      const state = {
        cam: { x: p.pos[0], y: p.pos[1] + bobY, z: p.pos[2], eyeH: 1.62, yaw: p.yaw, pitch: p.pitch, fov: fov },
        time: performance.now() / 1000,
        dayF: dayF,
        sunDir: sunDir, moonDir: moonDir,
        skyTop: skyTop, skyHor: skyHor,
        fogColor: fogColor, fogNear: fogNear, fogFar: fogFar,
        uSkyMul: uSkyMul,
        cloudLight: 0.38 + 0.62 * dayF,
        drawDist: this.drawDist,
        highlight: this.highlight ? { x: this.highlight.x, y: this.highlight.y, z: this.highlight.z } : null,
        hand: this.handMesh ? {
          mesh: this.handMesh,
          x: 0.63 + Math.sin(this.bobPhase * 2) * 0.012 * bobAmp + bobX * 0.2,
          y: -0.6 + bobY * 2.2,
          ry: 0.55 + Math.sin(this.bobPhase) * 0.05 * bobAmp,
          rx: -0.12,
          size: 0.3
        } : null,
        particles: this.particleVerts,
        mobs: this.mobVerts,
        underwater: underwater,
        skip: this.opts.skip || null,
        quadtest: this.opts.quadtest ? this._quadTestVerts() : null,
        weather: this.weatherArr ? {
          arr: this.weatherArr,
          color: this.weather.state === 'storm' ? [0.62, 0.68, 0.8, 0.6] : [0.55, 0.68, 0.92, 0.5]
        } : null
      };
      this.renderer.render(state);
      this.renderer.lastDrawn = state.drawnChunks;
      MC.UI.setDamageFlash(this.damageFlash);
    }

    _rebuildHand() {
      const held = this.heldItem();
      const id = held === null || held === undefined ? B.STONE : held;
      if (id === this.handId) return;
      this.handId = id;
      this.handMesh = MC.meshCube(id, this.tiles, { x: 0, y: 0, z: 0, size: 1, shade: 255 });
    }
  };
  // 工具函数：物品表查询
  function ITEM(id) { return MC.ITEMS[id] || { stack: 64 }; }
})(typeof window !== 'undefined' ? window : globalThis);
