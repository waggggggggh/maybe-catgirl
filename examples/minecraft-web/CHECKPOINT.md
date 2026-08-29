# 断点记录（CHECKPOINT）

> 此文件记录当前开发状态，供后续会话/轮次无缝续接。
> 最后更新：第 7 轮完成

## 当前状态

**交付物**：`index.html`（307KB 单文件，已构建）——双击即玩。
**测试**：`node test.js` → 56/56 通过；浏览器自检 56/56 ALLPASS；游戏运行 0 错误。

### 第 7 轮完成内容
1. ✅ **天气系统**（weather.js 纯状态机 + 渲染集成）：
   - 晴→雨/雷暴→晴 循环（雨 1-5 分钟，晴 3-8 分钟，25% 概率雷暴）
   - 雨天：天空转灰、雾距缩短、光照降至 72%；900 条雨丝粒子（相机周围 40 格，每秒 42-56 格下落，循环复用）；雪山区域自动变为慢速飘雪（高度≥雪线判定）
   - 雨天每 0.45s 熄灭露天火焰（天空光≥14，40% 概率）
   - 雷暴：更阴沉（光照 55%）、1400 条雨丝、每 6-16 秒闪电（屏幕闪亮 0.6s + 雷声 + 劈中地面点燃火焰）
   - 雨声环境音（循环噪声，雨/雷暴不同强度），天气切换自动淡入淡出
   - F3 显示天气；?weatherdemo=rain|storm 参数强制天气

## 剩余计划（第 8 轮候选）
1. **移动端触屏**（虚拟摇杆 + 点击挖掘/放置 + 快捷栏触控，大工程但值得）
2. **村民**？原版村民较晚（Beta 1.8+），可跳过
3. **红石电路**：大工程，可选
4. **更多细节**：雪地脚印？木牌？画？——小幅内容包
5. **音效**：雨滴落地声（可选）

## 工具命令
- 测试：`node test.js`（60 项）
- 构建：`node build.js`
- 无头验证（**必须带独立临时目录，避免污染用户真实 Edge 配置**）：
  `msedge --headless=new --disable-gpu-sandbox --enable-unsafe-swiftshader --use-angle=swiftshader --user-data-dir=%TEMP%\mcweb-edge --disk-cache-dir=%TEMP%\mcweb-edge-cache --window-size=1280,720 --virtual-time-budget=20000 --screenshot=out.png "file:///path/to/minecraft-web/index.html?..."`
  用完可删 `%TEMP%\mcweb-edge*`。
- 参数：`?selftest=1` `?autostart=1&seed=N&shot=1&nohud=1&mode=1&time=0.5&cam=x,y,z,yaw,pitch` `?weatherdemo=rain|storm` `?mobdemo=1&farmdemo=1&beddemo=1&firedemo=1&sanddemo=1&lavademo=1&tntdemo=1&invdemo=1&furdemo=1&torchdemo=1&touchdemo=1&diag=1&nostab=1&nofall=1`

## ⚠️ 磁盘教训（重要）
- 第 8 轮曾因未指定 `--user-data-dir`，无头运行把 ~1.3GB 缓存写进用户真实 Edge 配置目录，且 9538 个坠落实体导致帧率崩溃——均已修复。
- **永远给无头浏览器传 `--user-data-dir` 与 `--disk-cache-dir`（指向 %TEMP%）。**
- 用户系统盘空间紧张，后续验证注意清理临时截图与 %TEMP%\mcweb-edge*。



