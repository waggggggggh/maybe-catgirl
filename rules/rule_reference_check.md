---
name: reference-check
description: 搬动/改名/删除记忆文件后必须跑引用检查，找出断链（附工具与判读方法）
metadata:
  node_type: memory
  type: rule
---

# 引用检查规则

## 何时跑

**任何一次「记忆文件的移动 / 改名 / 删除 / 合并」之后，必须跑一遍引用检查**，确认没有留下指不到文件的路径。

不限于记忆根：`<workspace>` 里的文件（`AGENTS.md`、项目说明、迁移日志）也一并被检查。

## 怎么跑

```bash
chcp 65001                                            # 中文控制台先切 UTF-8
python "<memory-root>\scripts\check_references.py" --report
```

退出码：**0 = 无断链；1 = 有断链**（可在自动化里直接判定）。

## 怎么判读

| 输出类别 | 含义 | 要不要处理 |
|---|---|---|
| **断链** | 引用的文件**应当存在却找不到** | 🔴 必须处理：改引用，或把文件放回去 |
| 外部引用 | 指向记忆体系外的项目文件（桌面/F盘/pixiv 小说等） | 不用管，本工具无法核验 |
| 可解析 | 引用有效 | — |

「引用最多的文件」排行告诉你：**下次改动哪份文件风险最高**（改动前先看它的引用方）。

## 已验证（2026-09-14）

- 回滚后的正常状态：**0 断链**（1306 处引用，800 可解析，506 外部）
- 故意破坏测试：把 `rule_holiday_reminder.md` 临时移出记忆根 → 工具立刻报出 **5 处断链**：
  `MEMORY.md:39`、`user_birthday.md:16`、`AGENTS.md:53`、`模块化架构设计.md:101`
- 放回后复检：恢复 **0 断链** ✓

结论：工具对本类问题**敏感且不误报**。

## 工具会自动忽略的（避免噪音）

- 代码块（``` 围栏内，多为命令示例）
- 文档示意文件名：`rule_new.md` `rule_old.md` `persona.md` `README.md` 等（白名单在脚本 `EXAMPLE_NAMES`）
- 历史存档：`context/` `diary/` `_backup/` `_archive-modules-*` —— 它们的旧路径是历史真实，不改写
- 第三方与大目录：`node_modules` `QQChatExporter` `static` `_next` `backup_path` `Name-public`

## 配套动作

1. 搬动前：**先看被搬文件的引用方**（跑一次 `--report`，看"引用最多的文件"里有没有它）
2. 搬动后：跑检查 → 断链清零
3. 把结果记进当天日记（搬了什么、断链几处、怎么修的）

**工具位置**：`memory/scripts/check_references.py`（CC 与 dsh 共用，纯 Python 标准库，无第三方依赖）
