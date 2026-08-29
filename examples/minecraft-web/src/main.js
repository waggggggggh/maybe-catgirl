/* ============================================================
   main.js — 入口：解析 URL 参数、启动游戏或运行自检（仅浏览器）
   参数：?seed=N &?time=0..1 &?cam=x,y,z,yaw,pitch &?shot &?nohud
        &?torchdemo &?daylen=秒 &?autostart &?selftest
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});
  if (typeof document === 'undefined') return;

  const q = new URLSearchParams(location.search);

  function parseCam() {
    const c = q.get('cam');
    if (!c) return null;
    const p = c.split(',').map(Number);
    if (p.length < 5 || p.some(isNaN)) return null;
    return p;
  }

  const opts = {
    seed: q.has('seed') ? (parseInt(q.get('seed'), 10) || 0) : null,
    time: q.has('time') ? Math.min(1, Math.max(0, parseFloat(q.get('time')))) : undefined,
    cam: parseCam(),
    shot: q.has('shot') || q.has('cam'),
    nohud: q.has('nohud'),
    torchdemo: q.has('torchdemo'),
    mobdemo: q.has('mobdemo'),
    farmdemo: q.has('farmdemo'),
    beddemo: q.has('beddemo'),
    firedemo: q.has('firedemo'),
    weatherdemo: q.get('weatherdemo') || null,
    touchdemo: q.has('touchdemo'),
    sanddemo: q.has('sanddemo'),
    nostab: q.has('nostab'),
    nofall: q.has('nofall'),
    invdemo: q.has('invdemo'),
    furdemo: q.has('furdemo'),
    tntdemo: q.has('tntdemo'),
    lavademo: q.has('lavademo'),
    quadtest: q.has('quadtest'),
    mode: q.has('mode') ? (parseInt(q.get('mode'), 10) === 0 ? 0 : 1) : undefined,
    daylen: q.has('daylen') ? (parseFloat(q.get('daylen')) || 480) : 480,
    autostart: q.has('autostart'),
    diag: q.has('diag'),
    skip: q.get('skip') || null
  };

  window.addEventListener('DOMContentLoaded', () => {
    // 自检模式：不启动 WebGL，直接运行纯逻辑测试
    if (q.has('selftest')) {
      document.getElementById('title').classList.add('hidden');
      const results = MC.selftest.run();
      let fail = 0;
      for (const r of results) {
        if (r.ok) console.log('[selftest] PASS ' + r.name + ' (' + r.ms + 'ms)');
        else { fail++; console.log('[selftest] FAIL ' + r.name + ': ' + r.err); }
      }
      console.log('[selftest] SUMMARY ' + (results.length - fail) + '/' + results.length + (fail ? ' FAIL' : ' ALLPASS'));
      MC.UI.showSelftest(results);
      return;
    }
    let game = null;
    try {
      game = new MC.Game(document.getElementById('game'), opts);
      window.game = game;
    } catch (e) {
      console.error(e);
      const el = document.getElementById('title');
      el.classList.remove('hidden');
      el.querySelector('.subtitle').textContent = '初始化失败：' + e.message + '（请使用支持 WebGL 的现代浏览器）';
      return;
    }
    if (opts.autostart || opts.shot || opts.cam) {
      game.start(opts.seed || 20240719);
    } else {
      MC.UI.showTitle();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
