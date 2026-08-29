#!/bin/bash
# 启动信息脚本（check_startup.py 的 bash 等价版）
# 用途：获取当前时间、日期与天气，用于对话开始时的环境确认
# 输出三节：TIME / WEATHER / WEEK_SCHEDULE
# 城市可通过环境变量 LOCATION 覆盖（默认 YourCity）

echo "=== TIME ==="
date "+%Y-%m-%d %H:%M:%S %A"

echo ""
echo "=== WEATHER ==="
# wttr.in 终端天气服务：城市, 天气图标, 温度, 风速, 湿度
curl -s "wttr.in/${LOCATION:-YourCity}?format=%C+%t+%w+%h&m" 2>/dev/null || echo "天气获取失败"

echo ""
echo "=== WEEK_SCHEDULE ==="
# 输出未来 7 天日期，方便对照日程
for i in $(seq 0 6); do
    date -d "+$i days" "+%m/%d %A" 2>/dev/null || date -v+"$i"d "+%m/%d %A" 2>/dev/null
done
