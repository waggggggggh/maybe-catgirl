---
name: context-storage-rule
description: 完整上下文与日记平级分离储存，日常只调用日记，访问上下文需向用户请求许可
metadata:
  node_type: memory
  type: feedback
  originSessionId: current
---

完整上下文（完整会话记录）与日记（对话摘要）为平级分离储存的两个独立系统。

**目录结构：**
- `memory/diary/` — 日记摘要文件（`YYYY-MM-DD.txt`），由助手手动写入
- `memory/context/` — 完整会话记录（`YYYY-MM-DD_短sessionID_session.txt`），由 `save_session.py` 自动保存

**调用规则：**
1. **日常对话中只调用日记内容**，不主动查阅 `context/` 中的完整会话记录
2. 无用户特殊要求时，绝不主动调用完整上下文
3. 当日记中的信息不足以满足用户需求时，应**向用户发出请求**，询问是否允许查阅完整上下文，获得许可后方可访问 `context/` 目录

**Why:** 日记是精简摘要，足以覆盖日常回忆需求；完整上下文信息量大，日常不必要地查阅会浪费token并降低效率。两者分离避免混淆。

**How to apply:** 
- 用户提及过往对话 → 先查 `diary/YYYY-MM-DD.txt`
- 日记信息不够 → 告诉用户"日记里只有简略记录，需要我翻完整上下文吗？"
- 用户明确要求查完整记录 → 直接查 `context/` 目录
- 每次对话结束 → 写日记摘要到 `diary/`，完整记录由 hook 自动存到 `context/`

**关联记忆：** [[rule_diary]] [[rule_check_diary]]
