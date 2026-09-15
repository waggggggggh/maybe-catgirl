---
name: project-trash
description: 🔴【最高优先级】project路径下禁止直接删除文件，须移至G盘垃圾箱并登记到垃圾清单
metadata:
  type: feedback
  priority: highest
  originSessionId: current
---

# 🗑️ Project 文件删除规则 🔴 最高优先级

> project 路径下的文件**禁止直接删除**（rm/del/Shift+Delete）。
> 所有需要移除的文件一律移至 **G盘垃圾箱**，并在垃圾清单中登记。

## 触发条件
- 需要删除 project 路径下任意文件时
- 不确定文件是否该删时

## 操作步骤

### 1. 移动至 G盘垃圾箱
```bash
mv "<原文件路径>" "/g/垃圾箱/<文件名>"
```
- 目标路径：`<trash-root>\`
- 若同名文件已存在：追加时间戳后缀 `_YYYYMMDD_HHmmss`

### 2. 登记到垃圾清单
在 `/g/垃圾箱/垃圾清单.md` 中追加一行：

```
| 入库时间 | 原路径 | 文件说明 |
|----------|--------|----------|
| 2026-07-17 12:00:00 | memory/rule_old.md | 旧规则，已被 rule_new.md 替代 |
```

### 3. 确认
- 原路径文件已不存在
- G盘垃圾箱中存在该文件
- 垃圾清单中已登记

## 例外情况
- **context/ 对话记录**：由 Stop hook 自动管理，不适用本规则
- **临时文件**（如 Temp 目录下的脚本）：可直接删除，无需登记

## 搬动 / 改名后的引用检查（⚡2026-09-14 新增）

文件**移动或改名**（不只是删除）之后，必须跑一遍引用检查，确认没有留下指不到文件的路径：

```bash
chcp 65001
python "<memory-root>/scripts/check_references.py" --report
```

断链必须清零才算完成。详见 `rule_reference_check.md`。

## 垃圾清单
`<trash-root>\垃圾清单.md`

## 定期清理
垃圾箱中的文件在确认系统正常运行后，可手动彻底清空。清空时在垃圾清单末尾追加清理记录。

## 关联记忆
[[reference_g_trash]] [[rule_file_change_log]]
