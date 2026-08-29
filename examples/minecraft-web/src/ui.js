/* ============================================================
   ui.js — 界面：标题/暂停/快捷栏/方块选择/背包合成/生命/死亡（仅浏览器）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  if (typeof document === 'undefined') return;

  const $ = (id) => document.getElementById(id);

  MC.UI = {
    game: null,
    hotbarSel: 0,

    init(game) {
      this.game = game;
      this._buildHotbar();
      this._buildPalette();
      this._buildInventory();
      this._buildFurnace();
      this._wireTitle();
      this._wirePause();
      this._wireDeath();
      if (this.game.opts.touchdemo || ('ontouchstart' in window) || navigator.maxTouchPoints > 0) {
        document.body.classList.add('touch');
        this._wireTouch();
      }
    },

    // ---------------- 触屏操作 ----------------
    _wireTouch() {
      const game = this.game;
      const joy = $('joy'), knob = $('joy-knob');
      let joyId = null, jcx = 0, jcy = 0;
      const joyStart = (e) => {
        if (joyId !== null) return;
        joyId = e.changedTouches[0].identifier;
        const r = joy.getBoundingClientRect();
        jcx = r.left + r.width / 2; jcy = r.top + r.height / 2;
        e.preventDefault();
      };
      const joyMove = (e) => {
        if (joyId === null) return;
        let t = null;
        for (const tt of e.changedTouches) if (tt.identifier === joyId) t = tt;
        if (!t) return;
        let dx = t.clientX - jcx, dy = t.clientY - jcy;
        const l = Math.hypot(dx, dy);
        const max = 42;
        if (l > max) { dx = dx / l * max; dy = dy / l * max; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        game.touch.mx = dx / max;
        game.touch.my = -dy / max;
        e.preventDefault();
      };
      const joyEnd = (e) => {
        for (const tt of e.changedTouches) {
          if (tt.identifier === joyId) {
            joyId = null;
            knob.style.transform = 'translate(0,0)';
            game.touch.mx = 0; game.touch.my = 0;
          }
        }
        e.preventDefault();
      };
      joy.addEventListener('touchstart', joyStart, { passive: false });
      joy.addEventListener('touchmove', joyMove, { passive: false });
      joy.addEventListener('touchend', joyEnd, { passive: false });
      joy.addEventListener('touchcancel', joyEnd, { passive: false });

      // 视角拖动（画布空白处）
      let lookId = null, lx = 0, ly = 0, tapX = 0, tapY = 0, tapT = 0;
      const cv = game.canvas;
      cv.addEventListener('touchstart', (e) => {
        if (e.target !== cv) return;
        const t = e.changedTouches[0];
        lookId = t.identifier; lx = t.clientX; ly = t.clientY;
        tapX = t.clientX; tapY = t.clientY; tapT = performance.now();
      }, { passive: true });
      cv.addEventListener('touchmove', (e) => {
        if (lookId === null || game.panelOpen() || game.state !== 'playing') return;
        for (const t of e.changedTouches) {
          if (t.identifier === lookId) {
            const sens = 0.005;
            game.player.yaw -= (t.clientX - lx) * sens;
            game.player.pitch -= (t.clientY - ly) * sens;
            game.player.pitch = MC.clamp(game.player.pitch, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
            lx = t.clientX; ly = t.clientY;
          }
        }
      }, { passive: true });
      cv.addEventListener('touchend', (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === lookId) {
            lookId = null;
            // 轻点 = 攻击/挖掘
            if (performance.now() - tapT < 350 &&
              Math.hypot(t.clientX - tapX, t.clientY - tapY) < 10 &&
              game.state === 'playing' && !game.panelOpen()) {
              game.touchTap();
            }
          }
        }
      }, { passive: true });

      // 按钮
      const btnHold = (id, setter) => {
        const el = $(id);
        el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); setter(true); el.classList.add('on'); }, { passive: false });
        el.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); setter(false); el.classList.remove('on'); }, { passive: false });
        el.addEventListener('touchcancel', (e) => { setter(false); el.classList.remove('on'); }, { passive: false });
      };
      btnHold('t-jump', (v) => { game.touch.jump = v; });
      btnHold('t-break', (v) => { game.touch.breakOn = v; game.mouse.l = v; });
      btnHold('t-place', (v) => { game.touch.placeOn = v; game.mouse.r = v; });
      $('t-inv').addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (game.state !== 'playing') return;
        if (game.mode === 0) this.togglePalette();
        else game.toggleInventory();
      }, { passive: false });
      $('t-pause').addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (game.state === 'playing') {
          game.state = 'paused';
          this.showPause(game._pauseInfo());
        }
      }, { passive: false });
    },

    _icon(id, size) {
      const atlas = this.game.renderer.atlasCanvas;
      const name = (MC.ITEMS[id] && MC.ITEMS[id].icon) || 'stone';
      const i = MC.tileIndex(name);
      if (i < 0) return null;
      const r = MC.tileRect(i);
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(atlas, r.x, r.y, r.w, r.h, 0, 0, size, size);
      return c;
    },

    _buildHotbar() {
      const bar = $('hotbar');
      bar.innerHTML = '';
      this.slots = [];
      for (let i = 0; i < 9; i++) {
        const d = document.createElement('div');
        d.className = 'slot';
        const img = document.createElement('div');
        img.className = 'slot-icon';
        const num = document.createElement('span');
        num.className = 'slot-num';
        num.textContent = String(i + 1);
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        const name = document.createElement('span');
        name.className = 'slot-name';
        d.appendChild(img); d.appendChild(num); d.appendChild(cnt); d.appendChild(name);
        d.addEventListener('mousedown', (e) => {
          e.preventDefault();
          this.game.selectSlot(i);
        });
        d.addEventListener('contextmenu', (e) => e.preventDefault());
        bar.appendChild(d);
        this.slots.push({ div: d, img: img, name: name, cnt: cnt });
      }
    },
    setHotbar(ids, sel, counts, mode) {
      this.hotbarSel = sel;
      for (let i = 0; i < 9; i++) {
        const id = ids[i] || 0;
        const s = this.slots[i];
        s.img.innerHTML = '';
        if (id > 0) {
          const icon = this._icon(id, 40);
          if (icon) s.img.appendChild(icon);
          s.name.textContent = MC.ITEMS[id] ? MC.ITEMS[id].name : '';
        } else {
          s.name.textContent = '';
        }
        s.cnt.textContent = counts && id > 0 && counts[i] > 1 ? counts[i] : '';
        s.div.className = 'slot' + (i === sel ? ' sel' : '');
      }
    },

    _buildPalette() {
      const grid = $('palette-grid');
      grid.innerHTML = '';
      for (let id = 1; id < MC.BLOCKS.length; id++) {
        const b = MC.BLOCKS[id];
        if (b.hidden) continue;
        const cell = document.createElement('div');
        cell.className = 'pal-item';
        cell.title = b.name;
        const icon = this._icon(id, 36);
        if (icon) cell.appendChild(icon);
        const nm = document.createElement('span');
        nm.textContent = b.name;
        cell.appendChild(nm);
        cell.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.game.selectBlock(id);
        });
        grid.appendChild(cell);
      }
    },
    togglePalette(show) {
      const p = $('palette');
      const want = show === undefined ? p.classList.contains('hidden') : show;
      p.classList.toggle('hidden', !want);
      if (want) {
        if (document.exitPointerLock) document.exitPointerLock();
      } else if (this.game.state === 'playing' && !this.game.shotMode && !this.game.invOpen) {
        this.game.canvas.requestPointerLock && this.game.canvas.requestPointerLock();
      }
      return want;
    },

    // ---------------- 背包与合成 ----------------
    _buildInventory() {
      const mkSlot = (idx, cls) => {
        const d = document.createElement('div');
        d.className = 'inv-slot ' + (cls || '');
        d.dataset.idx = idx;
        const img = document.createElement('div');
        img.className = 'slot-icon';
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        d.appendChild(img); d.appendChild(cnt);
        d.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.game.invClick(idx, e.button === 2 ? 2 : 1);
        });
        d.addEventListener('contextmenu', (e) => e.preventDefault());
        return d;
      };
      this.invCraftSlots = [];
      for (let i = 0; i < 9; i++) {
        const d = mkSlot(40 + i, 'inv-craft-slot');
        $('inv-craft').appendChild(d);
        this.invCraftSlots.push(d);
      }
      this.invResultSlot = mkSlot(49, 'inv-result');
      $('inv-result-box').appendChild(this.invResultSlot);
      this.invMainSlots = [];
      for (let i = 0; i < 27; i++) {
        const d = mkSlot(9 + i);
        $('inv-main').appendChild(d);
        this.invMainSlots.push(d);
      }
      this.invHotSlots = [];
      for (let i = 0; i < 9; i++) {
        const d = mkSlot(i);
        $('inv-hotbar').appendChild(d);
        this.invHotSlots.push(d);
      }
      this.invArmorSlots = [];
      for (let i = 0; i < 4; i++) {
        const d = mkSlot(36 + i, 'inv-armor-slot');
        d.title = ['头盔', '胸甲', '护腿', '靴子'][i];
        $('inv-armor').appendChild(d);
        this.invArmorSlots.push(d);
      }
    },
    openInventory(game) {
      this.game = game;
      $('inventory').classList.remove('hidden');
      this._setCraftSize(game.craftW);
      this.refreshInventory(game);
    },
    closeInventory() {
      $('inventory').classList.add('hidden');
    },
    _setCraftSize(n) {
      for (let i = 0; i < 9; i++) {
        const gx = i % 3, gy = Math.floor(i / 3);
        const show = n === 3 || (gx < 2 && gy < 2);
        this.invCraftSlots[i].classList.toggle('hidden', !show);
      }
      const grid = $('inv-craft');
      grid.classList.toggle('craft3', n === 3);
    },
    _fillSlot(el, stack, count) {
      el.querySelector('.slot-icon').innerHTML = '';
      el.querySelector('.slot-count').textContent = '';
      if (stack) {
        const icon = this._icon(stack.id, 32);
        if (icon) el.querySelector('.slot-icon').appendChild(icon);
        if (stack.n > 1) el.querySelector('.slot-count').textContent = stack.n;
      }
    },
    refreshInventory(game) {
      this.game = game;
      for (let i = 0; i < 27; i++) this._fillSlot(this.invMainSlots[i], game.inv.slots[9 + i]);
      for (let i = 0; i < 9; i++) this._fillSlot(this.invHotSlots[i], game.inv.slots[i]);
      for (let i = 0; i < 4; i++) this._fillSlot(this.invArmorSlots[i], game.inv.slots[36 + i]);
      for (let i = 0; i < 9; i++) this._fillSlot(this.invCraftSlots[i], game.craftGrid[i]);
      // 合成结果预览
      const res = MC.matchCraft(game.craftGrid, game.craftW, game.craftW);
      if (res) this._fillSlot(this.invResultSlot, game.inv.item(res.recipe.out[0], res.recipe.out[1]));
      else this._fillSlot(this.invResultSlot, null);
      // 光标物品
      const cur = $('inv-cursor');
      cur.querySelector('.slot-icon').innerHTML = '';
      cur.querySelector('.slot-count').textContent = '';
      if (game.cursorStack) {
        const icon = this._icon(game.cursorStack.id, 32);
        if (icon) cur.querySelector('.slot-icon').appendChild(icon);
        if (game.cursorStack.n > 1) cur.querySelector('.slot-count').textContent = game.cursorStack.n;
      }
    },

    // ---------------- 熔炉 ----------------
    _buildFurnace() {
      const mk = (idx) => {
        const d = document.createElement('div');
        d.className = 'inv-slot';
        d.dataset.idx = idx;
        const img = document.createElement('div');
        img.className = 'slot-icon';
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        d.appendChild(img); d.appendChild(cnt);
        d.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.game.furnaceClick(idx, e.button === 2 ? 2 : 1);
        });
        d.addEventListener('contextmenu', (e) => e.preventDefault());
        return d;
      };
      this.furSlots = {};
      this.furSlots[60] = mk(60);
      this.furSlots[61] = mk(61);
      this.furSlots[62] = mk(62);
      $('furnace-in-box').appendChild(this.furSlots[60]);
      $('furnace-fuel-box').appendChild(this.furSlots[61]);
      $('furnace-out-box').appendChild(this.furSlots[62]);
    },
    openFurnace(game) {
      this.game = game;
      $('furnace').classList.remove('hidden');
      this.refreshFurnace(game);
    },
    closeFurnace() {
      $('furnace').classList.add('hidden');
    },
    refreshFurnace(game) {
      this.game = game;
      const fd = game._furnaceFd();
      if (!fd) return;
      this._fillSlot(this.furSlots[60], fd.in);
      this._fillSlot(this.furSlots[61], fd.fuel);
      this._fillSlot(this.furSlots[62], fd.out);
      const rec = MC.furnaceCanSmelt(fd);
      const bar = $('furnace-progress-fill');
      bar.style.width = (rec ? Math.min(100, fd.progress / rec.time * 100) : 0) + '%';
      $('furnace-fire').textContent = fd.burnLeft > 0 ? '🔥' : '';
      // 光标物品
      const cur = $('inv-cursor');
      cur.querySelector('.slot-icon').innerHTML = '';
      cur.querySelector('.slot-count').textContent = '';
      if (game.cursorStack) {
        const icon = this._icon(game.cursorStack.id, 32);
        if (icon) cur.querySelector('.slot-icon').appendChild(icon);
        if (game.cursorStack.n > 1) cur.querySelector('.slot-count').textContent = game.cursorStack.n;
      }
    },

    // ---------------- 生命与死亡 ----------------
    updateHearts(hp, max, mode, armor) {
      const bar = $('hearts');
      if (mode === 0) { bar.classList.add('hidden'); return; }
      bar.classList.remove('hidden');
      const full = Math.floor(hp / 2);
      const half = hp % 2 === 1;
      let s = '';
      for (let i = 0; i < 10; i++) {
        if (i < full) s += '❤';
        else if (i === full && half) s += '❥';
        else s += '♡';
      }
      if (armor > 0) s += ' <span class="armor">⛨' + armor + '</span>';
      bar.innerHTML = s;
    },
    showSleep(show) {
      const f = $('sleep-fade');
      if (show) f.classList.add('show');
      else f.classList.remove('show');
    },
    refreshInventoryIfOpen(game) {
      if (!$('inventory').classList.contains('hidden')) this.refreshInventory(game);
    },
    setDamageFlash(v) {
      $('dmg-flash').style.opacity = (v * 0.55).toFixed(2);
    },
    showDeath() {
      $('death').classList.remove('hidden');
      $('death').classList.add('show');
    },
    hideDeath() {
      $('death').classList.add('hidden');
    },

    _wireDeath() {
      $('btn-respawn').addEventListener('click', () => this.game.respawn());
      $('btn-quit-title').addEventListener('click', () => {
        this.hideDeath();
        this.game.save(true);
        location.reload();
      });
    },

    // ---------------- 标题与暂停 ----------------
    _wireTitle() {
      $('btn-start').addEventListener('click', () => {
        const seedStr = $('seed-input').value.trim();
        const seed = seedStr ? (parseInt(seedStr, 10) || this._strHash(seedStr)) : this._randomSeed();
        this.game.mode = $('mode-creative').checked ? 0 : 1;
        this.game.start(seed);
      });
      $('btn-random').addEventListener('click', () => {
        $('seed-input').value = String(this._randomSeed());
      });
      $('seed-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') $('btn-start').click();
      });
    },
    _strHash(s) {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    },
    _randomSeed() { return (Math.random() * 0x7fffffff) | 0; },

    _wirePause() {
      $('btn-resume').addEventListener('click', () => this.game.resume());
      $('btn-save').addEventListener('click', () => this.game.save(true));
      $('btn-newworld').addEventListener('click', () => this.game.start(this._randomSeed()));
      $('btn-help').addEventListener('click', () => $('pause-help').classList.toggle('hidden'));
      $('btn-fullscreen').addEventListener('click', () => this._toggleFullscreen());
    },
    _toggleFullscreen() {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    },

    showTitle() {
      $('title').classList.remove('hidden');
      $('hud').classList.add('hidden');
      $('pause').classList.add('hidden');
      $('loading').classList.add('hidden');
      $('inventory').classList.add('hidden');
      $('death').classList.add('hidden');
    },
    hideTitle() { $('title').classList.add('hidden'); },

    showLoading(text) {
      $('loading').classList.remove('hidden');
      this.setLoadingText(text);
    },
    setLoadingText(text) { $('loading-text').textContent = text; },
    hideLoading() { $('loading').classList.add('hidden'); },

    showPause(data) {
      $('pause').classList.remove('hidden');
      $('pause-info').textContent = '种子: ' + data.seed + ' · 第 ' + (data.days + 1) + ' 天 · ' +
        (data.mode === 0 ? '创造模式' : '生存模式') + ' · 位置 ' + data.pos.map(v => v.toFixed(0)).join(', ');
    },
    hidePause() { $('pause').classList.add('hidden'); },

    showToast(msg, ms) {
      const t = $('toast');
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2200);
    },

    setClock(text) { $('clock').textContent = text; },
    setDebug(text, show) {
      const d = $('debug');
      d.textContent = text;
      d.classList.toggle('hidden', !show);
    },
    showHud() { $('hud').classList.remove('hidden'); },
    hideHud() { $('hud').classList.add('hidden'); },

    showSelftest(results) {
      const pre = $('selftest-pre');
      const lines = [];
      let fail = 0;
      for (const r of results) {
        if (r.ok) lines.push('PASS ' + r.name + ' (' + r.ms + 'ms)');
        else { fail++; lines.push('FAIL ' + r.name + ': ' + r.err); }
      }
      lines.push('');
      lines.push(results.length - fail + '/' + results.length + ' 通过');
      pre.textContent = lines.join('\n');
      $('selftest').classList.remove('hidden');
      document.title = (fail === 0 ? 'SELFTEST PASS ' : 'SELFTEST FAIL ') + (results.length - fail) + '/' + results.length;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
