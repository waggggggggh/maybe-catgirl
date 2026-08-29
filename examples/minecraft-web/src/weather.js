/* ============================================================
   weather.js — 天气状态机 / 雨天灭火 / 天空参数（纯逻辑）
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC || (root.MC = {});

  // 天气状态推进：{state, t(当前天气已持续秒数), next(下次变化倒计时)}
  // 返回新状态对象（不修改原对象）
  MC.weatherStep = function (w, dt, rng) {
    const rand = rng || Math.random;
    const next = { state: w.state, t: w.t + dt, next: w.next - dt };
    if (next.next <= 0) {
      if (w.state === 'clear') {
        // 晴 → 雨（有小概率是雷暴）
        next.state = rand() < 0.25 ? 'storm' : 'rain';
        next.t = 0;
        next.next = 60 + rand() * 240;  // 持续 1-5 分钟
      } else {
        next.state = 'clear';
        next.t = 0;
        next.next = 180 + rand() * 300; // 晴 3-8 分钟
      }
    }
    return next;
  };
  // 初始天气
  MC.weatherInit = function (rng) {
    const rand = rng || Math.random;
    return { state: 'clear', t: 0, next: 60 + rand() * 180 };
  };
  // 天气对天空/光照的影响：返回 {skyTop, skyHor, skyMul, fogMul}（在晴天基础上混合）
  MC.weatherSky = function (state) {
    if (state === 'clear') return { top: null, hor: null, skyMul: 1, fogMul: 1 };
    if (state === 'rain') {
      return {
        top: [0.42, 0.46, 0.52], hor: [0.62, 0.66, 0.72],
        skyMul: 0.72, fogMul: 0.7
      };
    }
    return {
      top: [0.30, 0.32, 0.38], hor: [0.48, 0.50, 0.56],
      skyMul: 0.55, fogMul: 0.6
    };
  };
  // 雨天熄灭露天火焰：fires 为 [[x,y,z]...]，返回应熄灭的索引列表
  MC.rainExtinguish = function (world, fires, rng) {
    const rand = rng || Math.random;
    const out = [];
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      if (world.skyLight(f[0], f[1], f[2]) >= 14 && rand() < 0.4) out.push(i);
    }
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
