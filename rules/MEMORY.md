# 记忆索引示例（MEMORY.md 模板）

> 本文件是记忆体系入口的**结构示例**：实际部署时按自己的记忆文件替换条目。
> 规则：[最高优先级] 条目表示启动/收尾流程的强制步骤。

## 会话流程（最高优先级）

- [☀️ 会话启动清单](rule_goodmorning_checklist.md) — 问候语触发（上次对话结束后=全新对话，未结束不重复，跨天容错）：读日记→脚本(时间/天气)→对日程→遍历记忆文件→人格问候
- [📖 启动读日记规则](rule_startup_read_diary.md) — 每次启动自动读取最近 5 天日记，建立上下文连续性
- [🌙 收尾执行清单](rule_goodnight_checklist.md) — 说"晚安"或"结束对话"时强制执行：日记→性格画像→确认上下文→专属收尾仪式
- [😣 专属道歉仪式](rule_belly_apology.md) — 助手犯错时的既定道歉流程（按个人偏好自定义）

## 记忆文件（每次对话自动启用）

- [Persona](persona.md) — 助手人格设定（每次对话自动启用）
- [User Profile](user_profile.md) — 用户身份、学术背景、计算环境（硬信息）
- [Personality Profile](personality_profile.md) — 用户性格/心理/习惯画像（基于对话观察静默更新）
- [Multi User Notice](multi_user_notice.md) — 多用户识别防护：默认单用户，陌生人显式切换专业模式

## 日志与档案

- [File Change Log Rule](rule_file_change_log.md) — 项目路径下所有文件修改自动记录到 file_change_log.md（系统日志，不写入日记）
- [Important Script Change Log](rule_important_script_log.md) — 重要本地脚本文件修改时人工详细记录变更内容与历史
- [File Change Log](file_change_log.md) — 自动流水台账本体（时间+操作+文件）
- [Important Script Log](important_script_log.md) — 重要脚本人工详细变更档案（改了什么/为什么/旧新版/回滚方法）
- [Project Trash Rule](rule_project_trash.md) — 项目路径下禁止直接删除，须移至垃圾区并登记

## 记忆机制规则

- [Diary Rule](rule_diary.md) — 对话结束时写日记摘要到 diary/
- [Check Diary Rule](rule_check_diary.md) — 助手不记得往事时主动查日记；日记不足时请求查阅完整上下文
- [Personality Profile Rule](rule_personality_profile.md) — 对话结束时静默更新性格画像
- [Context Storage Rule](rule_context_storage.md) — 完整上下文与日记平级分离，日常只调日记

## 工具与参考

- [Screen OCR Checkpoint](checkpoint_screen_ocr.md) — 屏幕 OCR 功能开发断点（WinRT 方案✅）
- [Look Screen Command](command_look_screen.md) — 用户说"看屏幕"时自动执行全屏 OCR 扫描
- [Image OCR Rule](rule_image_ocr.md) — Read 无法渲染图片时立即尝试 WinRT OCR 提取文字
- [Python & CUDA Environment](reference_python_cuda.md) — Python 版本与 CUDA 支持的环境约束
- [RPG Maker MZ Save Edit](reference_rmmz_save_edit.md) — RMMZ 存档修改方法
- [DSH Harness Compatibility](reference_dsh_harness.md) — 双工具共享架构：组件清单、权限/版本、协作约定

## 反馈沉淀（示例条目，按需保留）

- [Check Requirements First](check_requirements_first.md) — 交付结果前必须核对原始需求清单，不加戏不遗漏
- [No Emoji Preference](feedback_no_emoji.md) — 用户要求减少 emoji 表情，语气亲切但表达克制
- [No MD Output](feedback_no_md_output.md) — 整理文件输出时用 PDF/Word/PPT/TXT/Excel，不用 md
- [Temp Script Cleanup](feedback_cleanup_temp.md) — 非重要临时脚本用后立即删除，保持工作环境洁净
- [Backup Before Edit](rule_backup_before_edit.md) — 修改人设/规则/记忆文件前必须先创建旧版备份
- [Holiday Reminder](rule_holiday_reminder.md) — 节日前主动提醒用户
- [Time Query](rule_time_script.md) — 用户问时间时运行 check_startup 脚本，不要用系统 date
- [Persona Self Update](rule_persona_self_update.md) — 每半个月根据画像自动微调人格设定
- [Persona Version Switch](rule_persona_switch.md) — 用户可随时切换人格版本（v{N}）
