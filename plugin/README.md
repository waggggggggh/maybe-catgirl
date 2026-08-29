# yuki-bootstrap

共享记忆桥接插件（DeepSeek Harness 侧），与 Claude Code 共用同一套记忆体系（唯一真源，不搬不镜像）。

## 功能

- **会话存档**：turn/end 防抖 10s（或会话销毁时立即）把对话转成可读文本，写入共享 `memory\context\{日期}_{会话id前8位}_session.txt`（格式与 CC 的 save_session.py 一致）
- **文件变更日志**：Write/Edit 类工具调用后自动追加 `memory\file_change_log.md`（与 CC 的 log_file_change.py 同格式同范围）
- **yuki_memory_write / yuki_memory_append**：记忆根内写入/追加工具（沙箱下唯一免批准通道，仅允许记忆根内路径，越界即拒绝）
- **yuki_startup_info**：运行共享 `check_startup.py` 输出时间/天气/未来 7 天
- **yuki_look_screen**：运行共享 `screen_ocr.py` 输出全屏 OCR 结果（由同目录 `screen_ocr_tool.js` 注册）

## 配置（web profile 的 cordis.patch.yml）

```yaml
- insert:
    - id: yuki-bootstrap
      name: 'file:///path/to/yuki-bootstrap/index.js'
      config:
        memoryRoot: '/path/to/memory-root'
        projectRoot: '/path/to/project-root'
        archive: { enabled: true, debounceMs: 10000 }
        fileLog: { enabled: true }
```

如需看屏幕 OCR 工具，在 cordis.patch.yml 中追加第二段：

```yaml
- insert:
    - id: yuki-look-screen
      name: 'file:///path/to/yuki-bootstrap/screen_ocr_tool.js'
      config:
        memoryRoot: '/path/to/memory-root'
```

`memoryRoot` 缺省时依次取环境变量 `DSH_YUKI_MEMORY_ROOT` → 内置占位常量（部署时必须注入真实路径）。

## 维护

- 插件依赖 `@deepseek-ai/dsh-tools@0.1.0-rc.6` 安装在插件目录（版本 pin，与 dsh 全局版本一致）
- 改代码后重启 dsh 生效；模块级验证：`node --check index.js && node --check screen_ocr_tool.js && node -e "import('file:///path/to/yuki-bootstrap/index.js')" && node -e "import('file:///path/to/yuki-bootstrap/screen_ocr_tool.js')"`
