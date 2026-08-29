---
name: important-script-log
description: 🔴【最高优先级】重要本地脚本文件修改时，人工详细记录修改内容与历史
metadata:
  type: feedback
  priority: highest
  originSessionId: current
  modified: 2026-07-29T13:29:49.289Z
---

# 🔧 重要脚本变更日志 🔴 最高优先级

> 对本地重要脚本文件的每一次修改，**必须人工详细记录**——修改内容、修改原因、修改前后的差异。
> 此规则独立于自动化的 `file_change_log.md`（hook 机器日志），属于人工维护的详细变更历史。

## 触发条件
对以下文件进行 Write/Edit 操作时，自动触发本条规则：
- 启动脚本（`start-tool.bat`、`start-tool.sh` 等）
- 环境配置脚本（`.bashrc`、`.zshrc`、`.profile` 等）
- 系统交互脚本（`check_startup.sh` 等）
- 任何位于 `Desktop/`、`<user-home>\` 根目录、或用户明确标记为"重要"的脚本文件

## 记录内容
每次修改后，在变更日志中写入以下信息：

1. **文件路径**（绝对路径）
2. **修改时间**（精确到分钟）
3. **修改类型**（新增/编辑/删除）
4. **修改原因**（为什么要改）
5. **修改前内容**（旧代码片段，或说明"新建文件，无旧版"）
6. **修改后内容**（新代码片段）
7. **影响评估**（如果改错会有什么后果）

## 记录格式
```
### YYYY-MM-DD HH:MM — 文件路径

- **操作**：新增 / 编辑 / 删除
- **原因**：一句话说明
- **旧版**：
  ```代码块（旧内容关键部分）```
- **新版**：
  ```代码块（新内容关键部分）```
- **回滚方法**：如何恢复到修改前
```

## 日志文件
`<project-root>\memory\important_script_log.md`

## 重要文件清单（示例，动态维护）
以下文件属于"重要本地脚本"，修改时必须执行本规则：

| 文件路径 | 用途 |
|----------|------|
| `<desktop>\start-tool.bat` | 工具启动脚本（桌面副本） |
| `<user-home>\start-tool.bat` | 工具启动脚本（用户目录副本） |
| `<scripts>\check_startup.sh` | 时间/天气查询脚本 |
| `<scripts>\startup_log.txt` | 启动日志 |

用户可随时向清单中添加新文件。

## 关联记忆
[[rule_file_change_log]] — 自动化文件变更日志（互补但不重复）
[[rule_backup_before_edit]] — 修改前必须先备份
[[reference_claude_startup]] — 启动脚本配置参考
