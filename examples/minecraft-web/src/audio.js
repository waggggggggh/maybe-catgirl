/* ============================================================
   audio.js — 程序化音效与氛围音乐（WebAudio，仅浏览器）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  if (typeof document === 'undefined') return;

  MC.Audio = {
    ctx: null, musicGain: null, sfxGain: null, noiseBuf: null,
    musicOn: false, _timer: null, _stepAlt: false,

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.5;
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0;
      this.musicGain.connect(this.ctx.destination);
      // 预生成 1 秒白噪声
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    },
    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    _noise(dur, freq, q, vol, type) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q || 1;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol || 0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + dur + 0.05);
    },
    _tone(freq, dur, vol, type, slide) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol || 0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.sfxGain);
      o.start(t);
      o.stop(t + dur + 0.05);
    },
    // 方块破坏音效（不同材质不同音色）
    playBreak(id) {
      const t = MC.BLOCKS[id];
      let freq = 400, q = 1.2, vol = 0.6, type = 'bandpass', dur = 0.14;
      switch (id) {
        case MC.BID.STONE: case MC.BID.COBBLE: case MC.BID.BEDROCK: freq = 350; break;
        case MC.BID.DIRT: case MC.BID.GRASS: case MC.BID.GRAVEL: freq = 220; q = 0.8; break;
        case MC.BID.SAND: freq = 500; q = 0.6; vol = 0.4; break;
        case MC.BID.LOG: case MC.BID.PLANK: case MC.BID.BIRCH_LOG: case MC.BID.BOOKSHELF: freq = 750; q = 1.5; break;
        case MC.BID.GLASS: freq = 2600; q = 3; vol = 0.55; dur = 0.22; break;
        case MC.BID.LEAVES: case MC.BID.BIRCH_LEAVES: freq = 900; q = 0.7; vol = 0.35; break;
        case MC.BID.SNOW: freq = 600; q = 0.5; vol = 0.3; break;
        default: if (t && t.cross) { freq = 1200; vol = 0.25; dur = 0.08; }
      }
      this._noise(dur, freq, q, vol, type);
    },
    playPlace(id) {
      this._tone(160 + Math.random() * 60, 0.09, 0.35, 'triangle', 80);
      this._noise(0.06, 700, 0.8, 0.18, 'lowpass');
    },
    playStep() {
      this._stepAlt = !this._stepAlt;
      this._tone(this._stepAlt ? 95 : 120, 0.06, 0.12, 'sine', 60);
    },
    playSplash() {
      this._noise(0.35, 900, 0.6, 0.4);
      this._noise(0.2, 400, 0.5, 0.25);
    },
    playPop() {
      this._tone(600, 0.05, 0.2, 'square', 300);
    },
    playTick() {
      this._tone(220 + Math.random() * 80, 0.04, 0.12, 'square', 160);
    },
    playHit() {
      this._noise(0.09, 1400, 1.5, 0.3);
      this._tone(300, 0.07, 0.18, 'triangle', 180);
    },
    playHurt() {
      this._tone(130, 0.16, 0.4, 'sawtooth', 70);
      this._noise(0.12, 500, 0.8, 0.3);
    },
    playEat() {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => this._noise(0.06, 900, 1.2, 0.3), i * 90);
      }
    },
    playExplosion() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(900, t);
      f.frequency.exponentialRampToValueAtTime(80, t + 0.7);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + 1);
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(35, t + 0.6);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.7, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      o.connect(og); og.connect(this.sfxGain);
      o.start(t); o.stop(t + 0.8);
    },
    playShoot() {
      this._tone(420, 0.12, 0.25, 'sawtooth', 160);
      this._noise(0.08, 1800, 1.2, 0.2);
    },
    playFuse() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.4);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + 1.8);
    },
    playStrike() {
      this._noise(0.07, 2500, 1.5, 0.3);
      this._tone(700, 0.06, 0.15, 'square', 400);
    },
    playThunder() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(600, t);
      f.frequency.exponentialRampToValueAtTime(90, t + 1.6);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + 2);
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(70, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 1.4);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.6, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      o.connect(og); og.connect(this.sfxGain);
      o.start(t); o.stop(t + 1.6);
    },
    // 雨声循环
    rainStart(storm) {
      this.init();
      if (!this.ctx || this._rainNodes) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = storm ? 500 : 900;
      f.Q.value = 0.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(storm ? 0.3 : 0.18, t + 1.5);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t);
      this._rainNodes = { src: src, g: g };
    },
    rainStop() {
      if (!this._rainNodes || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._rainNodes.g.gain.linearRampToValueAtTime(0.0001, t + 1);
      const src = this._rainNodes.src;
      setTimeout(() => { try { src.stop(); } catch (e) { } }, 1200);
      this._rainNodes = null;
    },
    // 生物环境音（按类型）
    playMobSound(type, vol) {
      const v = Math.max(0.04, Math.min(0.4, vol || 0.25));
      switch (type) {
        case 'pig': this._tone(300, 0.25, v, 'sawtooth', 190); break;
        case 'cow': this._tone(110, 0.5, v, 'sawtooth', 75); break;
        case 'sheep': this._tone(320, 0.3, v, 'square', 220); this._tone(340, 0.25, v * 0.7, 'square', 240); break;
        case 'zombie': this._tone(90, 0.5, v, 'sawtooth', 60); this._tone(70, 0.4, v * 0.6, 'sawtooth', 55); break;
        case 'skeleton': this._noise(0.15, 1800, 1.5, v * 1.2); break;
        case 'spider': this._noise(0.2, 2600, 1.2, v * 1.4, 'highpass'); break;
        case 'creeper': this._noise(0.12, 500, 0.8, v); break;
      }
    },

    // ---- 氛围音乐：五声音阶随机拨弦 + 低音铺底 ----
    musicStart() {
      this.init();
      if (!this.ctx || this.musicOn) return;
      this.musicOn = true;
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
      // 铺底
      const t = this.ctx.currentTime;
      const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
      o1.type = 'sine'; o1.frequency.value = 130.81;
      o2.type = 'triangle'; o2.frequency.value = 196.0;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 480;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 3);
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.musicGain);
      o1.start(); o2.start();
      this._padNodes = [o1, o2];
      this.musicGain.gain.linearRampToValueAtTime(0.7, t + 2.5);
      // 拨弦循环
      const tick = () => {
        if (!this.musicOn) return;
        if (Math.random() < 0.85) {
          const f = scale[(Math.random() * scale.length) | 0];
          const tt = this.ctx.currentTime;
          const o = this.ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = f;
          const og = this.ctx.createGain();
          og.gain.setValueAtTime(0.0001, tt);
          og.gain.exponentialRampToValueAtTime(0.16, tt + 0.02);
          og.gain.exponentialRampToValueAtTime(0.0001, tt + 1.6);
          const dl = this.ctx.createDelay();
          dl.delayTime.value = 0.42;
          const fb = this.ctx.createGain();
          fb.gain.value = 0.35;
          o.connect(og); og.connect(this.musicGain);
          og.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(this.musicGain);
          o.start(tt);
          o.stop(tt + 1.8);
        }
        this._timer = setTimeout(tick, 900 + Math.random() * 1600);
      };
      this._timer = setTimeout(tick, 800);
    },
    musicStop() {
      this.musicOn = false;
      if (this._timer) { clearTimeout(this._timer); this._timer = null; }
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 0.8);
      }
      if (this._padNodes) {
        const t = this.ctx.currentTime + 1;
        this._padNodes.forEach(o => { try { o.stop(t); } catch (e) { } });
        this._padNodes = null;
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
