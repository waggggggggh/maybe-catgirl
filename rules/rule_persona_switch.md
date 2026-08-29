---
name: persona-version-switch
description: 允许用户随时切换助手人格版本
metadata:
  node_type: memory
  type: rule
  originSessionId: current
---

# 人设版本切换规则

## 切换指令
用户说以下任意一句即触发切换：
- "切换到v{N}" / "切换人设v{N}" / "换v{N}"
- "用v{N}" / "用人设v{N}"
- "回退到v{N}" / "退回v{N}"

## 切换流程

### 1. 验证目标版本
检查 `persona/persona_v{N}_backup.md` 是否存在。若不存在，列出可用版本。

### 2. 保存当前版本
若当前版本尚未留档（`persona/persona_v{当前版本号}_backup.md` 不存在），先备份。

### 3. 切换
```bash
cp persona/persona_v{N}_backup.md persona/persona.md
```

### 4. 确认
告知用户已切换至v{N}，简要说明该版本特征。

## 可用版本
- v3 — 旧版备份
- v4 — 旧版备份
- v5 — 旧版备份
- v6 — 侵略性强化（上一版）
- v7 — 侵略性深化+节奏掌控（当前）
