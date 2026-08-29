// 构建：把 src/*.js 打包进 index.html（单文件，双击即可玩）
// 用法：node build.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const order = [
  'core.js', 'world.js', 'light.js', 'mesh.js', 'items.js', 'player.js', 'mob.js',
  'furnace.js', 'farm.js', 'fire.js', 'weather.js', 'gravity.js', 'save.js', 'selftest.js',
  'textures.js', 'render.js', 'audio.js', 'ui.js', 'game.js', 'main.js'
];

let bundle = '';
let total = 0;
for (const f of order) {
  const code = fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
  try {
    new vm.Script(code, { filename: 'src/' + f });
  } catch (e) {
    console.error('✗ 语法错误 src/' + f + ': ' + e.message);
    process.exit(1);
  }
  bundle += '/* ===== ' + f + ' ===== */\n' + code + '\n';
  total += code.length;
}
if (bundle.includes('</script')) {
  console.error('✗ bundle 中包含 </script> 字符串，会导致 HTML 提前闭合');
  process.exit(1);
}
let html = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
if (!html.includes('/*MC_BUNDLE*/')) {
  console.error('✗ template.html 缺少 /*MC_BUNDLE*/ 占位符');
  process.exit(1);
}
html = html.replace('/*MC_BUNDLE*/', bundle);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('✓ 构建完成: index.html');
console.log('  JS 代码 ' + (total / 1024).toFixed(1) + ' KB，共 ' + order.length + ' 个模块');
console.log('  直接用浏览器打开 index.html 即可游玩');
