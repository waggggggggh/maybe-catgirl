---
name: feedback_docx_template
description: python-docx无法完美保留模板样式，格式类任务应让用户手动在Word中操作
metadata: 
  node_type: memory
  type: feedback
  originSessionId: current
---

# python-docx 模板填空的局限性

**问题：** 用 python-docx 基于模板 .docx 填空时，无法完美保留模板的原生样式链（Heading 2 / Body Text Indent / Normal (Web) / Caption 等）。新增段落会丢失样式继承，字体、对齐、缩进等细节容易出错。

**Why:** python-docx 操作 XML 级别时，模板中预定义的样式 ID、段落间的样式继承关系、以及 Shift+Enter 行内换行等精细排版难以通过代码复现。

**How to apply:** 
- 格式类任务（模板填空、排版调整）优先建议用户在 Word 中手动完成
- python-docx 仅适用于：纯文本提取、批量替换文字内容（不改变段落结构）、读取格式信息
- 不要试图用代码"克隆模板格式再填内容"，效果比不上手动操作
- 相关：[[feedback_docx_font]]（插入段落须复制 rPr 字体属性）
