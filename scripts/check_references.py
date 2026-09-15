# -*- coding: utf-8 -*-
"""引用检查器（reference checker）—— 校验 Yuki 记忆体系的内部引用是否断链

为什么要它：
    2026-09-14 模块化改造时，把记忆文件搬进 modules/ 后引用散在十几处，
    只靠人工 grep 找引用，漏改就会留下"指不到文件的路径"。
    本脚本在每次搬动/改名/删除记忆文件后跑一遍，几秒出结果。

用法：
    chcp 65001                      # 中文控制台先切 UTF-8
    python check_references.py            # 只检查；有断链则退出码 1
    python check_references.py --report   # 附带"引用最多的文件"排行
    python check_references.py --json     # 机器可读（供其他脚本消费）

判定原则：
    - 只对「记忆体系内部的引用」下结论：能落到 memory 根内的引用必须存在
    - 落到 memory 外的（桌面/F盘项目文件、pixiv 小说存档等）标为 external，不计断链
    - 跳过历史存档 context/ diary/ _backup —— 它们的旧路径是历史真实
    - 跳过代码块与文档示意文件名（rule_new.md / persona.md 之类）
"""

import os
import re
import sys
import json

# 记忆根与工作区：优先读环境变量，未设置时用占位值（部署时替换或导出 DSH_YUKI_*）
MEMORY = os.environ.get("DSH_YUKI_MEMORY_ROOT", r"<memory-root>")
WORKSPACE = os.environ.get("DSH_YUKI_PROJECT_ROOT", r"<workspace>")

WS_SKIP_DIRS = {"node_modules", "QQ聊天记录", "QQChatExporter", "backup_path", "Yuki-public",
                ".git", "context", "diary", "static", "_next"}
SKIP_PATH_PARTS = ("\\context\\", "\\diary\\", "_backup", "_archive-modules")

EXTS = (".md", ".txt", ".py", ".js", ".sh", ".json", ".yaml", ".yml", ".bat", ".ps1")
EXT_ALT = "|".join(e.lstrip(".") for e in EXTS)
FILE_TOKEN = re.compile(
    r"[A-Za-z0-9_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff.\-/\\]*\.(?:" + EXT_ALT + r")"
    r"(?![A-Za-z0-9])")
LINK_MD = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
LINK_WIKI = re.compile(r"\[\[([^\]|#\]]+)")
EXAMPLE_NAMES = {"rule_new.md", "rule_old.md", "persona.md", "README.md", "CHANGELOG.md",
                 "siliao.txt", "biao.txt", "sample.md", "example.md", "test.md"}


def is_skipped(path):
    p = path.lower()
    if any(s.lower() in p for s in SKIP_PATH_PARTS):
        return True
    if any(("\\" + d.lower() + "\\") in p for d in WS_SKIP_DIRS):
        return True
    return False


def collect():
    scan, mem_names = [], set()
    for root in (MEMORY, WORKSPACE):
        if not os.path.isdir(root):
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames
                           if d not in WS_SKIP_DIRS and not d.startswith(".")]
            inside_mem = os.path.abspath(dirpath).lower().startswith(os.path.abspath(MEMORY).lower())
            for fn in filenames:
                if inside_mem:
                    mem_names.add(fn.lower())
                    mem_names.add(os.path.splitext(fn)[0].lower())   # wiki 链接不带扩展名
                if not fn.lower().endswith((".md", ".txt")):
                    continue
                full = os.path.join(dirpath, fn)
                if is_skipped(full):
                    continue
                scan.append(full)
    return scan, mem_names


def resolve(tok, src, mem_names):
    """返回 'ok' | 'broken' | 'external'"""
    t = tok.strip().strip("`'\"").replace("/", os.sep)
    if not t or any(c in t for c in "<>*"):
        return "external"
    base = os.path.basename(t).lower()
    stem = os.path.splitext(base)[0]
    if re.match(r"^[A-Za-z]:[\\/]", t):
        if os.path.exists(t):
            return "ok"
        return "broken" if t.lower().startswith(os.path.abspath(MEMORY).lower()) else "external"
    if os.path.exists(os.path.join(os.path.dirname(src), t)):
        return "ok"
    for cand in (os.path.join(MEMORY, t), os.path.join(WORKSPACE, t)):
        if os.path.exists(cand):
            return "ok"
    if base in mem_names or stem in mem_names:
        return "ok"
    if t.split(os.sep)[0].lower().startswith(("rule_", "feedback_", "reference_")):
        return "broken"
    return "external"


def _utf8_stdout():
    """Windows 控制台默认 GBK，打印 ✓ 之类的符号会抛 UnicodeEncodeError（看起来像"检查失败"）。

    2026-09-15 修：实际检查已跑完并打印了结果，却因为最后那行 ✓ 崩掉、退出码变 1——
    一个"通过"的检查报失败，比检查本身出错更误导人。
    """
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass


def main():
    _utf8_stdout()
    verbose = "--report" in sys.argv
    as_json = "--json" in sys.argv
    scan, mem_names = collect()

    broken, external, ok_count, per_file, total = [], 0, 0, {}, 0
    for f in scan:
        try:
            with open(f, encoding="utf-8", errors="ignore") as fh:
                lines = fh.readlines()
        except OSError:
            continue
        in_fence = False
        for ln, line in enumerate(lines, 1):
            stripped = line.lstrip()
            if stripped.startswith("```") or stripped.startswith("~~~"):
                in_fence = not in_fence
                continue
            if in_fence:                       # 代码块里多为命令示例
                continue
            toks = [m.group(1) for m in LINK_MD.finditer(line)]
            toks += [m.group(1) for m in LINK_WIKI.finditer(line)]
            toks += [m.group(0) for m in FILE_TOKEN.finditer(line)]
            for tok in toks:
                if os.path.basename(tok.strip().strip("`'\"")).lower() in EXAMPLE_NAMES:
                    continue
                total += 1
                per_file[f] = per_file.get(f, 0) + 1
                st = resolve(tok, f, mem_names)
                if st == "ok":
                    ok_count += 1
                elif st == "external":
                    external += 1
                else:
                    broken.append({"file": f, "line": ln, "ref": tok})

    if as_json:
        print(json.dumps({"scanned": len(scan), "references": total, "resolved": ok_count,
                          "external": external, "broken": broken}, ensure_ascii=False, indent=2))
    else:
        print("引用检查（check_references.py）")
        print("  扫描文件   : %d" % len(scan))
        print("  引用总数   : %d" % total)
        print("  可解析     : %d" % ok_count)
        print("  外部引用   : %d （记忆体系外的项目文件，不计断链）" % external)
        print("  断链       : %d" % len(broken))
        if broken:
            print("\n【断链明细】")
            for b in broken[:300]:
                root = MEMORY if os.path.abspath(b["file"]).lower().startswith(os.path.abspath(MEMORY).lower()) else WORKSPACE
                print("  %s:%d  →  %s" % (os.path.relpath(b["file"], root), b["line"], b["ref"]))
        else:
            print("\n  没有断链 ✓")
        if verbose:
            print("\n引用最多的文件（改动这些时最该小心）：")
            for f, n in sorted(per_file.items(), key=lambda x: -x[1])[:15]:
                root = MEMORY if os.path.abspath(f).lower().startswith(os.path.abspath(MEMORY).lower()) else WORKSPACE
                print("  %4d 处  %s" % (n, os.path.relpath(f, root)))
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
