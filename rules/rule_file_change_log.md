---
name: file-change-log
description: 🔴【最高优先级】project路径下所有文件修改自动记录到 file_change_log.md（系统日志，不写入日记）
metadata:
  type: feedback
  priority: highest
  originSessionId: current
---

# 📋 文件变更日志规则 🔴 最高优先级

> project 路径下所有文件的创建、修改操作均自动记录到 `file_change_log.md`。
> **本日志为独立的系统操作日志，不写入日记，不在晚安清单中总结。**

## 自动化机制

**PostToolUse hook** (`log_file_change.py`) 在每次 Write/Edit 操作后自动触发，无需手动干预。
日志记录发生在文件修改操作完成时，即时写入，不属于任何对话结束流程。

## 收录范围

| 操作 | 收录 | 说明 |
|------|------|------|
| Write（新建/覆写） | ✅ | 包括记忆文件、规则文件、日记、脚本等 |
| Edit（编辑） | ✅ | 对已有文件的局部修改 |
| 日记写入 (diary/) | ✅ | 日记也是 project 路径下的文件，自动收录 |
| 文件删除 | ❌ | project 路径下禁止直接删除，须移至 G盘垃圾箱（见 [[rule_project_trash]]） |
| 对话记录 (context/) | ❌ | 每次对话自动保存，量大且非手动操作，不逐条收录 |

## 排除项
- `memory/context/` 目录下所有文件（对话记录自动保存，不逐条收录）
- `memory/file_change_log.md` 自身（避免递归写入）

## 日志文件
`<project-root>\memory\file_change_log.md`

## 与日记的关系
文件变更日志与日记**完全独立**：
- 日志：hook 自动记录，操作级粒度，按时间排序，纯机器生成
- 日记：对话结束手写总结，内容级粒度，关注"做了什么、为什么"，不逐条列出文件操作

## 关联记忆
[[rule_project_trash]]
