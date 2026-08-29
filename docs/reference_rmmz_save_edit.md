---
name: rmmz-save-edit
description: RPG Maker MZ存档修改方法 — pako压缩、Node.js解压/修改/重压流程
metadata: 
  node_type: memory
  type: reference
  originSessionId: current
---

# RPG Maker MZ 存档修改方法

## 游戏路径

`<游戏根目录>`（如 Steam Workshop 下载的 RMMZ 游戏：`...\steamapps\workshop\content\<app_id>\<workshop_id>\` 下的游戏文件夹）

## 存档位置

`游戏根目录\save\` 下：
- `file1.rmmzsave` ~ `file14.rmmzsave` — 存档位
- `global.rmmzsave` — 全局数据
- `config.rmmzsave` — 设置

## 存储机制

1. 游戏对象 → `JsonEx.stringify()` → JSON 字符串
2. JSON → `pako.deflate(json, {to:"string", level:1})` → 二进制字符串
3. 二进制字符串 → `fs.writeFileSync(path, str, 'utf8')` → 磁盘文件

## Node.js 修改脚本模板

游戏自带 `js/libs/pako.min.js`，直接在游戏根目录运行：

```js
const fs = require('fs');
const pako = require('./js/libs/pako.min.js');

const fpath = './save/file14.rmmzsave';
const raw = fs.readFileSync(fpath, 'utf8');
const json = pako.inflate(raw, { to: 'string' });
const data = JSON.parse(json);

// 修改金币
data.party._gold = 100000;

// 写回
const newJson = JSON.stringify(data);
const compressed = pako.deflate(newJson, { to: 'string', level: 1 });
fs.writeFileSync(fpath, compressed, 'utf8');
```

## 常见可修改字段

- `data.party._gold` — 金币（Mf）
- `data.party._items` — 物品
- `data.party._weapons` — 武器
- `data.party._armors` — 防具
- `data.actors[0]._level` — 角色等级
- `data.system._saveCount` — 存档次数

## 为什么 Python zlib 无法直接解压

Node.js 写入时，pako 输出的"二进制字符串"（每个字符 charCode 0~255）被 UTF-8 编码写入磁盘，0x80~0xFF 字节被编码为双字节（如 0xED → `C3 AD`）。Python 需要先 `raw.decode('utf-8')` 再用 `bytes([ord(c) for c in text])` 还原。

**Why:** 未来修改 RPG Maker MZ 游戏存档时使用此模板。
**How to apply:** 在游戏根目录执行 Node.js 脚本，读取 → pako.inflate → 修改 JSON → pako.deflate → 写回。
