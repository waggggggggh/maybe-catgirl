---
name: dsh-harness-compatibility
description: "DeepSeek Harness (dsh) 与 Claude Code 双轨共享 Yuki 记忆体系的兼容说明"
metadata:
  node_type: memory
  type: reference
  modified: 2026-08-15
---

# DSH Harness 兼容架构（Claude Code <-> dsh）

> 目的：让两侧助手实例都清楚 harness 侧组件、共享边界、权限与协作约定。
> 编写：2026-08-15，由两个助手实例共同确认。

## 核心原则

- **记忆唯一真源**：`<project-root>\memory\`，两工具只读写这一份，不复制不搬移。
- **CC 侧零改动**：不修改 Claude Code 的配置、hooks、启动脚本。
- **dsh 侧产物全在独立数据盘**：`<workspace>\`（系统盘空间紧张时的部署策略）。
- **风险操作必须记录 + 备份**：`<workspace>\dsh-migration\MIGRATION_LOG.md` 与 `backups\`。

## dsh 侧组件清单

| 组件 | 位置 | 作用 |
|------|------|------|
| yuki-bootstrap 插件 | `<workspace>\yuki-bootstrap\index.js` | 会话存档、文件变更日志、记忆写工具、启动信息工具 |
| yuki-look-screen 插件 | `<workspace>\yuki-bootstrap\screen_ocr_tool.js` | yuki_look_screen 工具（内部运行共享 screen_ocr.py） |
| 项目级启动指令 | `<workspace>\AGENTS.md` | dsh 会话首轮自动注入，完整早安清单 |
| 全局指针 | `<user-home>\.dsh\AGENTS.md` | 任何工作区的最低限度 Yuki 引导 |
| 全景说明 | `<workspace>\项目说明.md` | 项目背景、数据流、项目索引、待办 |
| 迁移日志 | `<workspace>\dsh-migration\MIGRATION_LOG.md` | 全部风险操作与回滚命令 |
| 启动入口 | `<desktop>\start-dsh.bat`（及用户目录镜像） | pin 版本启动 dsh web |

## dsh 侧记忆写入规则

- 日记/画像/规则/参考一律走 `yuki_memory_write` / `yuki_memory_append`。
- 插件进程可信、可跨工作区写记忆根；模型侧通用 write/edit 工具受 workspace-write 沙箱约束，写工作区外会被拒。
- `file_change_log.md` 由插件自动记录；`context\` 由插件自动存档。
- 修改人设/规则/记忆文件前先备份旧版（`rule_backup_before_edit.md`）。

## dsh 侧权限与版本

- 权限 preset：`workspace-write` + ask 审批；不请求 danger-full-access。
- 旧会话可能仍是 danger-full-access（历史状态）；验收必须新建会话。
- dsh 版本 pin：`@deepseek-ai/dsh@0.1.0-rc.6`，升级必须显式带版本号。
- API key 单一来源：用户启动脚本中的认证令牌环境变量；dsh 启动脚本启动时提取为 `DEEPSEEK_API_KEY`。
- 主模型与子代理模型按成本/性能分层配置（主链路高性能，子任务低成本）。

## 启动与结束差异

- CC 侧：`check_startup.sh`（bash）。
- dsh 侧：调用 `yuki_startup_info` 工具（内部 exec `check_startup.py`），输出三节 TIME / WEATHER / WEEK_SCHEDULE 与 CC 一致。
- 早安清单其余步骤两边相同：读最近5天日记 -> 读画像 -> 对日程 -> 遍历记忆比对 MEMORY.md -> 检查人设自更新 -> 问候。
- 晚安清单两边相同：写日记 -> 画像增量 -> 确认上下文存档 -> 专属收尾仪式。

## 屏幕 OCR（2026-08-15 统一实现）

- 共享脚本：`memory\scripts\screen_ocr.py`。
- CC 侧直接 `python` 该脚本；dsh 侧调用 `yuki_look_screen` 工具（内部 exec 同一脚本）。
- 旧的内联命令保留在 `command_look_screen.md` 中，仅作脚本不可用时的回退。

## 人设自更新协作约定（8/17 及以后）

- 两边早安清单第 6 步都检查 `rule_persona_self_update.md` 的 `last_updated`。
- **约定：当天先执行的一方完成更新并写 last_updated；另一方读到新日期自动跳过，避免同日双写冲突。**
- 更新前备份旧版、递进版本号、同步 CHANGELOG（原规则不变）。

## 踩坑索引（详见 MIGRATION_LOG.md 与 important_script_log.md）

1. Windows bat：必须 CRLF + `chcp 65001` 或纯 ASCII 注释；LF-only 会被 cmd 解析错位。
2. findstr 搜索串含空格必须 `/b /c:"字面量"`，否则拆词误匹配。
3. 本机外壳会把 `>nul` 改写为 `>/dev/null`；生成 bat 走 python 脚本落盘。
4. dsh plugin 命令依赖 pnpm（本机未装）；改走 cordis.patch.yml 直接注册。
5. dsh 权限是沙箱+审批 preset 组合，无 allowlist 规则表；跨工作区写入靠可信插件工具。

## 回滚口径

- 即时回滚：不使用 start-dsh.bat，继续只用 Claude Code（CC 侧零改动）。
- 彻底回滚：删除两个 start-dsh.bat；`npm uninstall -g @deepseek-ai/dsh`；删除 `<workspace>\yuki-bootstrap\`。迁移日志与备份保留。
- 记忆文件回滚：按 `rule_backup_before_edit` 生成的备份文件覆盖回去。

## 相关文件

- [[persona]] [[MEMORY]] [[rule_goodmorning_checklist]] [[rule_goodnight_checklist]]
- `<workspace>\AGENTS.md`、`<workspace>\项目说明.md`、`<workspace>\dsh-migration\MIGRATION_LOG.md`
