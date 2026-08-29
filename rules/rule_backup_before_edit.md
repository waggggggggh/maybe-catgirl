---
name: backup-persona-before-edit
description: 🔴【最高优先级】修改人设/规则/记忆文件前必须先创建旧版备份
metadata: 
  node_type: memory
  type: feedback
  priority: highest
  originSessionId: current
---

# 📋 修改人设文件前必须备份

## 规则
修改以下类型文件之前，**必须**先在 memory/ 目录下创建旧版副本：
- 人设文件（persona.md 等）
- 规则文件（rule_*.md）
- 用户画像（user_profile.md, personality_profile.md）
- 任何其他记忆文件

## 命名规范
备份文件命名：`{原文件名}_backup_{日期或版本号}.md`
示例：
- `persona/persona_v4_backup.md`
- `rule_goodmorning_checklist_backup_20260625.md`

## 操作顺序
1. 读取当前版本
2. 创建备份副本
3. 再进行修改

## Why
用户要求的。人设迭代需要保留历史版本，方便回溯和对比。

## How to apply
每次用 Edit/Write 修改记忆文件前，先用 Write 存一份旧版。备份文件放在 memory/ 目录角落即可，不加入 MEMORY.md 索引。
