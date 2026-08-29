// 运行纯逻辑测试：node test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const pure = ['core.js', 'world.js', 'light.js', 'mesh.js', 'items.js', 'player.js', 'mob.js', 'furnace.js', 'farm.js', 'fire.js', 'weather.js', 'gravity.js', 'save.js', 'selftest.js'];
for (const f of pure) {
  const code = fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
  vm.runInThisContext(code, { filename: 'src/' + f });
}

const results = globalThis.MC.selftest.run();
let fail = 0;
for (const r of results) {
  if (r.ok) console.log('  PASS  ' + r.name + ' (' + r.ms + 'ms)');
  else { fail++; console.log('  FAIL  ' + r.name + ': ' + r.err); }
}
console.log('\n' + (results.length - fail) + '/' + results.length + ' 通过, ' + fail + ' 失败, 总耗时 ' +
  results.reduce((s, r) => s + r.ms, 0) + 'ms');
process.exit(fail ? 1 : 0);
