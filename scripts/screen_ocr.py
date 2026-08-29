"""全屏截图 + Windows OCR（Yuki 共享脚本：Claude Code 与 dsh 共用）。

来源：command_look_screen.md 的内联命令，2026-08-15 落成独立脚本。
dsh 侧由 yuki_look_screen 工具 exec 本脚本；CC 侧可直接 python 本脚本。
依赖：Pillow + winrt-Windows.Media.Ocr 等 winrt 包。
"""

import asyncio
import io
import os
import sys

# 保证中文输出在管道/重定向下不乱码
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
    if engine is None:
        print('OCR引擎不可用：未找到用户配置文件语言')
        return

    print(f'🔤 OCR引擎: {engine.recognizer_language.display_name}')
    result = await engine.recognize_async(bitmap)
    print(f'📋 识别行数: {len(result.lines)}')
    print()
    print('=' * 65)
    print('  🖥️  屏幕内容')
    print('=' * 65)
    for i, line in enumerate(result.lines):
        text = line.text.strip()
        if text:
            if line.words:
                min_y = min(w.bounding_rect.y for w in line.words)
                if min_y < 100:
                    zone = '🔝'
                elif min_y < img.size[1] * 0.3:
                    zone = '📌'
                elif min_y < img.size[1] * 0.7:
                    zone = '📍'
                else:
                    zone = '🔽'
                print(f'  [{zone}] {text}')
            else:
                print(f'  {text}')
    print('=' * 65)
    cnt = sum(1 for line in result.lines if line.text.strip())
    print(f'  💡 共 {cnt} 行有效文本')


if __name__ == '__main__':
    asyncio.run(scan())
