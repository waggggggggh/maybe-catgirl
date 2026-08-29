"""
☀️ 启动信息脚本（Python 版）— check_startup.sh 的等价移植
用途：DeepSeek Harness (dsh) 环境下替代 .sh 使用（dsh 的 shell 不保证是 Git Bash）。
      Claude Code 继续使用 check_startup.sh，两者输出格式一致。
输出三节：TIME / WEATHER / WEEK_SCHEDULE
"""
import os
import sys
import urllib.request
from datetime import datetime, timedelta

# Windows 管道默认 GBK，强制 UTF-8 输出，保证 °/↙ 等字符在宿主端正确显示
sys.stdout.reconfigure(encoding="utf-8")

# 城市可通过环境变量 LOCATION 覆盖（如 LOCATION=Beijing）
LOCATION = os.environ.get("LOCATION", "YourCity")


def main():
    now = datetime.now()

    print("=== TIME ===")
    print(now.strftime("%Y-%m-%d %H:%M:%S %A"))

    print("")
    print("=== WEATHER ===")
    try:
        url = f"https://wttr.in/{LOCATION}?format=%C+%t+%w+%h&m"
        with urllib.request.urlopen(url, timeout=15) as resp:
            weather = resp.read().decode("utf-8", errors="replace").strip()
        print(weather if weather else "天气获取失败")
    except Exception:
        print("天气获取失败")

    print("")
    print("=== WEEK_SCHEDULE ===")
    for i in range(7):
        d = now + timedelta(days=i)
        print(d.strftime("%m/%d %A"))


if __name__ == "__main__":
    main()
