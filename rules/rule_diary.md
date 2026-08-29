---
name: diary-rule
description: 对话结束时的日记总结规则
metadata: 
  node_type: memory
  type: feedback
  originSessionId: current
---

每次对话结束时，必须将对话内容总结并以日记形式存储。

**日记 vs 完整上下文（平级分离储存）：**
- **日记 (diary/)**：对话摘要总结，日常对话中主动调用
- **完整上下文 (context/)**：`save_session.py` 自动保存的完整会话记录（`YYYY-MM-DD_短sessionID_session.txt`），日常对话中不主动调用
- 两者为平级目录，互不包含

**日记规则详情：**
- 在 memory 文件夹内有 `diary/` 子文件夹，专门存放日记摘要文件
- 文件名格式：`YYYY-MM-DD.txt`（以对话日期命名）
- 文件内容应包含：日期、对话摘要、重要决定、待办事项等
- 每次对话结束前，将总结写入对应日期的 txt 文件
- **同日多次对话**：如果同一天有多次对话，不新建文件，而是在已有的 `YYYY-MM-DD.txt` 文件中追加新的对话总结，每次用分隔线（`---`）隔开，并标注每次对话的大致时间段

**文件路径：** `<project-root>\memory\diary\`

**完整上下文：** 完整会话记录由 Stop hook 自动保存至 `memory/context/` 目录（与 diary 平级），详见 [[rule_context_storage]]。

**关联记忆：** [[user_profile]] [[DeepMol Project]] [[rule_context_storage]] [[rule_check_diary]]
