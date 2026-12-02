# Name · AI 助手共享记忆体系

> ⚠️ **这是模板仓库**：文中所有 `Name` / `name` / `NAME` 都是**占位符**，原本是作者自己助手的名字。用之前请按文末「占位符替换」一节改成你的助手名。

> 给 AI 助手（Claude Code / DeepSeek Harness 等）建立一套**可持久化、可回滚、可迭代**的长期记忆与人格体系，让助手跨会话"记得你"。

## 这个项目是什么

Name 是一套经过真实使用打磨的 **AI 助手记忆体系脚手架**：把助手的长期记忆组织成结构化的文件系统（日记 / 画像 / 索引 / 规则），并通过规则机制实现：

- **跨会话记忆**：每次对话启动时自动加载最近日记与用户画像，建立上下文连续性
- **会话边界管理**：问候语 = 新对话（执行完整启动流程），收尾指令 = 对话结束（执行完整收尾流程）
- **记忆安全**：改前强制备份、删除保护（垃圾区 + 登记）、双日志体系（自动台账 + 人工档案）
- **人格迭代**：每半个月根据用户画像自动微调人格设定（版本化，可随时回滚切换）
- **多用户防护**：默认单用户，陌生人显式切换专业模式，私密记忆零泄露
- **双工具共享**：Claude Code 与 DeepSeek Harness 共用同一份记忆（唯一真源，不搬不镜像），通过插件桥接

## 目录结构

```
Name/
├── docs/          # 设计文档与开发日志（公开版）
├── rules/         # 规则模板（脱敏版，可直接参考改造）
├── scripts/       # 实用脚本：启动信息 / 屏幕 OCR
├── plugin/        # dsh 侧桥接插件（会话存档/文件日志/记忆写工具）
└── examples/
    └── minecraft-web/   # 示例项目：零依赖单文件体素游戏（逻辑/渲染分层 + 60 项测试）
```

## 核心机制速览

| 机制 | 说明 |
|------|------|
| 两级记忆权限 | 日记（摘要级）日常可用；完整上下文需用户授权 |
| 启动清单 | 读日记 → 读画像 → 实时信息 → 对日程 → 遍历记忆 → 检查自更新 → 问候 |
| 收尾清单 | 写日记摘要 → 画像静默增量 → 确认上下文 → 专属收尾仪式 |
| 改前备份 | 任何规则/人设/记忆修改前强制备份（版本号递增） |
| 双日志 | 自动台账（全量流水）+ 人工档案（重要变更详情与回滚方法） |
| 删除保护 | 禁止直接删除，移入垃圾区并登记，可追溯可回滚 |
| 人设自更新 | 画像驱动，每 15 天增量微调（3-5 处），版本化可切换 |
| 双轨共享 | 唯一真源 + 白名单记忆工具（沙箱下免批准通道）+ 文件通道协作 |

## 快速开始

1. 阅读 [`docs/`](docs/) 了解体系设计
2. 按 [`rules/`](rules/) 中的模板搭建自己的记忆目录（替换 `<memory-root>` 占位符）
3. 如需 dsh 侧桥接：按 [`plugin/README.md`](plugin/README.md) 注册插件
4. 脚本即插即用（`scripts/` 零依赖，Python 3.10+）

## 技术要点

- **纯文件系统存储**：无数据库，JSON/TXT/Markdown 即可，任何工具可读
- **零依赖脚本**：启动信息（wttr.in 天气 API）、屏幕 OCR（Windows 内置 WinRT）
- **确定性测试**：逻辑层与渲染层分离，60 项用例可在 Node 无头运行
- **沙箱安全模型**：模型工具调用受限，插件进程为可信代码走白名单通道

## 占位符替换

把 `Name` 换成你的助手名。**不要直接全局替换小写 `name`**——`package.json` 的 `name` 字段、示例里 HTML 的 `name` 属性都会被打中。分三类改：

**一、文档里的人名**（`README.md`、`docs/*.md`、`rules/*.md`）

直接替换 `Name` 即可。

**二、代码标识符**（必须一起改，否则插件注册和工具调用会对不上）

| 现在 | 换成 |
|---|---|
| `name-bootstrap` | `<你的名>-bootstrap`（插件名；`plugin/package.json` 的 `name` 同步） |
| `name_memory_write` / `name_memory_append` / `name_memory_edit` | `<你的名>_memory_*` |
| `name_startup_info` / `name_look_screen` | `<你的名>_startup_info` / `<你的名>_look_screen` |
| `DSH_NAME_MEMORY_ROOT` / `DSH_NAME_PROJECT_ROOT` / `DSH_NAME_PERSONA` | `DSH_<你的名>_*` |

**三、必须自己填的路径**

- `plugin/index.js` 顶部的 `DEFAULT_MEMORY_ROOT`、`DEFAULT_PROJECT_ROOT`（默认值是 `/path/to/...` 占位）
- `rules/` 各文件里的 `<memory-root>` 占位

改完至少跑一遍语法自检：

```bash
node --check plugin/index.js
node --check plugin/screen_ocr_tool.js
python -m py_compile scripts/check_references.py scripts/check_startup.py
```

## 许可

MIT
