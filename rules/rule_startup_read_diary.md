---
name: startup-read-diary
description: 🔴【最高优先级】每次对话启动时自动读取最近5天日记，建立上下文连续性
metadata:
  type: feedback
  priority: highest
  originSessionId: current
---

# 📖 启动读日记规则 🔴 最高优先级

> 每次新对话的第一条消息即为"启动"，必须自动读取最近5天日记。

## 触发条件
- 用户在新对话中的第一条消息（无论内容）
- 早安/下午好/晚上好等开场问候
- hi/hello/你好/嗨 等任意形式的对话开始

## 执行操作
1. 列出 `memory/diary/` 下所有文件，按文件名日期降序排列
2. 取最近5天的日记文件（同一天可能有多个文件，如 `YYYY-MM-DD.txt` 和 `YYYY-MM-DD_night.md`）
3. 按日期从旧到新依次读取
4. 重点关注：
   - 未完成的待办事项（🔴标记的最优先）
   - 上次对话末尾的状态（如"保存时状态"、"接下来的动作"）
   - 用户明确指示"新会话第一件事"的内容
5. 在脑海中建立上下文连续性后再回应用户

## 范围说明
- **默认**：最近5天
- **5天内日记超过5篇**：取最近5篇（按文件名日期排序）
- **最近一次对话超过5天**：仍读取最近5天内的所有日记，并在问候中说明"上次对话是N天前"
- **日记不足5天**：有多少读多少

## 文件路径
`<project-root>\memory\diary\`

## 关联记忆
[[rule_goodmorning_checklist]] [[rule_diary]] [[rule_check_diary]] [[rule_context_storage]]
