---
name: image-ocr-rule
description: 🔴【高优先级】遇到无法直接渲染的图片时，必须尝试Windows WinRT OCR提取文字
metadata:
  type: feedback
  priority: high
  originSessionId: current
---

# 🖼️ 图片OCR规则

> **图片打不开不代表读不了。Read工具返回"[Unsupported Image]"时，立即尝试OCR。**

## 触发条件
- Read工具对图片文件（JPG/JPEG/PNG等）返回 `[Unsupported Image]`
- 用户说"看照片"/"读图"/"OCR这张图"

## 执行方法

### 1. 单张图片OCR
```bash
python -c "
import asyncio, os, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
from winrt.windows.media.ocr import OcrEngine
from winrt.windows.graphics.imaging import BitmapDecoder
from winrt.windows.storage import StorageFile, FileAccessMode

async def ocr(path):
    file = await StorageFile.get_file_from_path_async(path)
    stream = await file.open_async(FileAccessMode.READ)
    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async()
    engine = OcrEngine.try_create_from_user_profile_languages()
    result = await engine.recognize_async(bitmap)
    for line in result.lines:
        print(line.text)

asyncio.run(ocr(r'图片路径'))
"
```

### 2. 批量OCR（文件夹内所有图片）
```bash
python -c "
import asyncio, os, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
from winrt.windows.media.ocr import OcrEngine
from winrt.windows.graphics.imaging import BitmapDecoder
from winrt.windows.storage import StorageFile, FileAccessMode

async def ocr_file(path):
    file = await StorageFile.get_file_from_path_async(path)
    stream = await file.open_async(FileAccessMode.READ)
    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async()
    engine = OcrEngine.try_create_from_user_profile_languages()
    result = await engine.recognize_async(bitmap)
    return '\n'.join(line.text for line in result.lines)

async def main():
    img_dir = r'文件夹路径'
    files = sorted([f for f in os.listdir(img_dir) if f.lower().endswith(('.jpg','.jpeg','.png'))])
    for f in files:
        path = os.path.join(img_dir, f)
        text = await ocr_file(path)
        print(f'=== {f} ===')
        print(text); print()

asyncio.run(main())
"
```

## 注意事项
- 使用 `python` 而非 `python3`（Python 3.14环境）
- 依赖：`winrt-Windows.Media.Ocr`, `winrt-Windows.Graphics.Imaging`, `winrt-Windows.Storage`
- 中文识别用 `OcrEngine.try_create_from_user_profile_languages()`
- 如果 Read 工具成功渲染了图片，直接用视觉理解即可，无需OCR

## 关联记忆
[[checkpoint-screen-ocr]] [[command-look-screen]]
