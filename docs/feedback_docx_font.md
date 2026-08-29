---
name: feedback-docx-font
description: 用python-docx插入段落时必须复制字体属性（rPr），否则字体会丢失
metadata: 
  node_type: memory
  type: feedback
  originSessionId: current
---

## 问题

用 python-docx 向已有 .docx 文件中插入新段落时，只复制了段落属性（`w:pPr`，缩进/间距等），但 run 属性（`w:rPr`）创建了空元素，没有复制字体名称（`w:rFonts`）、字号（`w:sz`）等。导致新插入文本使用了 Word 默认字体（如等线），而原文使用宋体/其他字体，造成全文字体不一致。

## 正确做法

插入段落时，除了复制 `pPr`，还要从参考段落中复制 `rPr`：

```python
# 获取参考段落的 run properties
ref_run = ref_para._element.find(qn('w:r'))
ref_rPr = ref_run.find(qn('w:rPr')) if ref_run is not None else None

# 创建 run 时复制 rPr
r = etree.SubElement(new_para, qn('w:r'))
if ref_rPr is not None:
    r.append(deepcopy(ref_rPr))
else:
    rPr = etree.SubElement(r, qn('w:rPr'))
```

**Why:** 正式文档常用宋体/黑体等特定字体，不复制 rPr 会导致插入段落的字体回退到 Word 默认字体，破坏全文一致性。

**How to apply:** 每次用 python-docx 插入段落时，同步复制参考段落的 pPr 和 rPr，不只是 pPr。
