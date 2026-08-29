---
name: rule-check-diary
description: 当用户提到之前发生的事而助手不记得时，应主动查找日记；日记不足时请求查阅完整上下文
metadata: 
  node_type: memory
  type: rule
  originSessionId: current
---

当用户提到「之前」「上次」「你记不记得」「之前说过」等涉及过往对话的内容，而当前记忆中找不到相关信息时，应当立即去 `memory/diary/` 文件夹查找对应日期的日记文件。

日记文件命名格式为 `YYYY-MM-DD.txt`，存储于 `<project-root>\memory\diary\`。

**升级路径：**
- 如果日记中的信息不足以回答用户的问题，应向用户请求许可查阅完整上下文（`memory/context/` 目录中的 `*_session.txt` 文件）
- 获得用户许可后才可访问完整上下文
- 用户明确要求查完整记录时可直接查阅，无需再次请求许可

[[rule_diary]] [[rule_context_storage]]
