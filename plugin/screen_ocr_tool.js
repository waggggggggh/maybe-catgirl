/**
 * yuki-look-screen — Yuki 看屏幕 OCR 工具（DeepSeek Harness 侧）
 *
 * 与 Claude Code 共用 memory\scripts\screen_ocr.py：
 * dsh 侧经 yuki_look_screen 工具调用，CC 侧直接 python 该脚本。
 * 独立成一个插件文件，避免改 index.js 的主流程；cordis.patch.yml 中
 * 作为第二个 insert 条目注册。
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'

const execFileAsync = promisify(execFile)

export const name = 'yuki-look-screen'
export const inject = ['tools']

// 占位默认值：部署时通过 config.memoryRoot 或环境变量 DSH_YUKI_MEMORY_ROOT 注入（见 README）
const DEFAULT_MEMORY_ROOT = '/path/to/memory-root'

export function apply(ctx, config = {}) {
  const memoryRoot = path.resolve(config.memoryRoot ?? process.env.DSH_YUKI_MEMORY_ROOT ?? DEFAULT_MEMORY_ROOT)

  ctx.tools.register(defineTool({
    name: 'yuki_look_screen',
    description: '全屏截图并用 Windows OCR 识别当前屏幕文字（运行共享 screen_ocr.py）。用户说“看屏幕/看看屏幕/屏幕上有啥/监测屏幕”等时使用。',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string', required: true }
        }
      },
      render: (_args, value) => [{ type: 'text', text: value.text }]
    },
    async execute() {
      const script = path.join(memoryRoot, 'scripts', 'screen_ocr.py')
      try {
        const { stdout } = await execFileAsync('python', [script], {
          timeout: 60000,
          encoding: 'utf-8',
          maxBuffer: 1024 * 1024
        })
        return { text: stdout }
      } catch (err) {
        return { text: `屏幕OCR失败: ${String(err && err.message)}` }
      }
    }
  }))
}
