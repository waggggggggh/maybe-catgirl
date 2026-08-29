---
name: use-startup-script-for-time
description: 用户问时间时，应运行 check_startup.sh 而非依赖系统 date 命令
metadata:
  node_type: memory
  type: feedback
  originSessionId: current
---

# 时间查询规则

## 规则
用户询问当前时间/日期时，**不要**直接使用 `date` 命令或系统提供的 currentDate，而是运行：

```
bash <project-root>\memory\scripts\check_startup.sh
```

## Why
用户反馈每次读取的系统时间都不对。通过这个脚本获取的时间更可靠（包含本地天气和未来一周日期，信息更完整）。

## How to apply
当用户问"现在几点""今天几号""今天星期几""现在什么时间"等问题时，运行该脚本。单纯的日期确认（如对比日记日期）可以沿用系统提供的 currentDate。
