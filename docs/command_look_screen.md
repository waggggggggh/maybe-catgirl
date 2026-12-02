---
name: command-look-screen
description: "用户说\"看屏幕\"/\"看看屏幕\"/\"屏幕上有啥\"/\"监测屏幕\"时，执行全屏OCR扫描"
metadata: 
  node_type: memory
  type: project
  originSessionId: current
---

# 看屏幕命令

当用户说以下任一关键词时，立即执行全屏OCR扫描：
- "看屏幕" / "看看屏幕" / "看下屏幕"
- "屏幕上有啥" / "屏幕上有什么" / "屏幕内容"
- "监测屏幕" / "扫一下屏幕"
- "现在在干嘛" / "桌面上有什么"

## 执行方法（统一共享脚本）

首选运行独立脚本（CC 与 dsh 共用同一实现；dsh 侧由 `name_look_screen` 工具 exec 本脚本，脚本路径按部署环境配置）：

```bash
python /path/to/scripts/screen_ocr.py
```

脚本内容与下方内联命令等价，输出格式不变。以下内联命令仅作脚本不可用时的回退。

<details>
<summary>回退：内联一键命令（旧版）</summary>

```bash
python -c "
import asyncio, os, io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
from PIL import ImageGrab
from winrt.windows.media.ocr import OcrEngine
from winrt.windows.graphics.imaging import BitmapDecoder
from winrt.windows.storage import StorageFile, FileAccessMode

async def scan():
    img = ImageGrab.grab()
    print(f'📸 屏幕尺寸: {img.size[0]} x {img.size[1]}')
    path = os.path.abspath('_fullscreen_scan.png')
    img.save(path)
    file = await StorageFile.get_file_from_path_async(path)
    stream = await file.open_async(FileAccessMode.READ)
    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async()
    engine = OcrEngine.try_create_from_user_profile_languages()
    print(f'🔤 OCR引擎: {engine.recognizer_language.display_name}')
    result = await engine.recognize_async(bitmap)
    print(f'📋 识别行数: {len(result.lines)}')
    print()
    print('='*65)
    print('  🖥️  屏幕内容')
    print('='*65)
    for i, line in enumerate(result.lines):
        text = line.text.strip()
        if text:
            if line.words:
                min_y = min(w.bounding_rect.y for w in line.words)
                if min_y < 100: zone = '🔝'
                elif min_y < img.size[1]*0.3: zone = '📌'
                elif min_y < img.size[1]*0.7: zone = '📍'
                else: zone = '🔽'
                print(f'  [{zone}] {text}')
            else:
                print(f'  {text}')
    print('='*65)
    cnt = sum(1 for l in result.lines if l.text.strip())
    print(f'  💡 共 {cnt} 行有效文本')

asyncio.run(scan())
"
```

</details>

## 依赖
- `PIL` (Pillow) — 截屏
- `winrt-Windows.Media.Ocr` 等包 — Windows 内置 OCR
- Python 3.14

## 输出格式
- 全屏尺寸
- OCR引擎语言
- 识别的文本，按垂直位置分区域标注（🔝顶部/📌上部/📍中部/🔽下部）
- 总行数统计

[[checkpoint-screen-ocr]]
