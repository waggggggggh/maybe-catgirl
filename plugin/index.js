/**
 * yuki-bootstrap — 共享记忆桥接插件（DeepSeek Harness 侧）
 *
 * 与 Claude Code 共享同一套记忆体系（唯一真源）。
 * 记忆根路径通过配置或环境变量注入（见 README 部署示例），
 * 本文件不包含任何真实路径。
 *
 * 功能：
 *   B. 会话结束自动存档对话到共享 memory\context\（格式与 CC 的 save_session.py 一致）
 *   C. Write/Edit 类工具调用后自动追加 memory\file_change_log.md（与 CC 的 log_file_change.py 同格式）
 *   T1. yuki_memory_write / yuki_memory_append：向共享 memory 写文件（日记/画像/规则）
 *   T2. yuki_startup_info：运行共享 check_startup.py，输出 TIME/WEATHER/WEEK_SCHEDULE
 *   T3. yuki_look_screen：由同目录 screen_ocr_tool.js 注册（与 CC 共用 screen_ocr.py）
 *   D. 启动自检：校验 memoryRoot 与关键文件存在
 *
 * 设计说明：dsh 的 workspace-write 沙箱围栏只约束【模型工具调用】，不约束
 * 插件进程。本插件以可信代码读写共享 memory（跨工作区），模型侧通用 fs 工具
 * 仍受沙箱约束——边界即"工作区内自由、共享记忆走白名单工具"。
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'

const execFileAsync = promisify(execFile)

export const name = 'yuki-bootstrap'
export const inject = ['tools']

// 占位默认值：部署时必须通过 config.memoryRoot / config.projectRoot
// 或环境变量 DSH_YUKI_MEMORY_ROOT 注入真实路径（见 README）
const DEFAULT_MEMORY_ROOT = '/path/to/memory-root'
const DEFAULT_PROJECT_ROOT = '/path/to/project-root'
const LOG_FILE = 'file_change_log.md'
const EXCLUDE_PREFIXES = ['context'] // 相对 memoryRoot，不记入日志的目录

// ---------- 通用工具 ----------

function fmt(ts) {
  const d = new Date(ts)
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function today() {
  return fmt(Date.now()).slice(0, 10)
}

function within(root, target) {
  const rel = path.relative(path.resolve(root), path.resolve(target))
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

// ---------- C. 文件变更日志（与 log_file_change.py 同格式同范围） ----------

function appendFileLog(memoryRoot, projectRoot, action, filePath) {
  const logFile = path.join(memoryRoot, LOG_FILE)
  const absPath = path.resolve(filePath)
  if (!within(projectRoot, absPath)) return false
  for (const ex of EXCLUDE_PREFIXES) {
    if (within(path.join(memoryRoot, ex), absPath)) return false
  }
  if (path.resolve(logFile) === absPath) return false
  const rel = path.relative(projectRoot, absPath).split(path.sep).join('\\')
  const line = `| ${fmt(Date.now())} | ${action} | ${rel} |\n`
  if (!fs.existsSync(logFile)) {
    fs.mkdirSync(path.dirname(logFile), { recursive: true })
    fs.writeFileSync(logFile,
      '# 文件变更日志\n\n' +
      '> 自动记录 project 路径下所有文件的创建/修改操作。\n' +
      '> 对话记录（context/）不在收录范围内，仅在对话结束时总结。\n\n' +
      '| 时间 | 操作 | 文件 |\n' +
      '|------|------|------|\n', 'utf-8')
  }
  fs.appendFileSync(logFile, line, 'utf-8')
  return true
}

// ---------- B. 会话存档（与 save_session.py 同格式） ----------

function renderSession(session) {
  const lines = []
  let lastModel = ''
  for (const event of session.events) {
    const ts = fmt(event.time)
    switch (event.type) {
      case 'user/message': {
        const msg = event.data
        // 只存人类直接输入（kind='user'）；跳过 plugin 合成注入（AGENTS.md 等系统提醒）
        if (msg.source && msg.source.kind && msg.source.kind !== 'user') break
        const texts = []
        for (const b of msg.content) if (b.type === 'text') texts.push(b.text)
        const text = texts.join('\n')
        if (text.trim()) lines.push(`\n[${ts}] 用户: ${text}`)
        break
      }
      case 'assistant/message': {
        const msg = event.data.message
        const model = lastModel || ''
        const texts = []
        for (const b of msg.content) {
          if (b.type === 'text') {
            texts.push(b.text)
          } else if (b.type === 'reasoning') {
            const t = b.text
            lines.push(`\n[${ts}] 思考 (${model}): ${t.slice(0, 300)}${t.length > 300 ? '...' : ''}`)
          } else if (b.type === 'tool-call') {
            lines.push(`[${ts}] 工具调用 (${model}): ${b.name}(${(b.arguments ?? '').slice(0, 200)})`)
          }
        }
        if (texts.length) lines.push(`\n[${ts}] 助手 (${model}): ${texts.join('\n')}`)
        break
      }
      case 'tool/result':
        lines.push(`[${ts}] 工具返回`)
        break
      case 'request/header': {
        const cfg = event.data.header && event.data.header.config
        if (cfg && cfg.model) lastModel = cfg.model
        break
      }
    }
  }
  return lines.join('\n')
}

function archiveSession(memoryRoot, session) {
  const id = String(session.id ?? 'unknown')
  const sid = id.replace(/^session-/, '').slice(0, 8) || 'unknown'
  const out = path.join(memoryRoot, 'context', `${today()}_${sid}_session.txt`)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const header = `Session: ${id}\nSaved at: ${fmt(Date.now())}\n${'='.repeat(60)}\n`
  fs.writeFileSync(out, header + renderSession(session), 'utf-8')
  return out
}

// ---------- 插件主体 ----------

export function apply(ctx, config = {}) {
  const memoryRoot = path.resolve(config.memoryRoot ?? process.env.DSH_YUKI_MEMORY_ROOT ?? DEFAULT_MEMORY_ROOT)
  const projectRoot = path.resolve(config.projectRoot ?? DEFAULT_PROJECT_ROOT)
  const archiveCfg = { enabled: true, debounceMs: 10000, ...(config.archive ?? {}) }
  const fileLogCfg = { enabled: true, ...(config.fileLog ?? {}) }

  // D. 启动自检
  const persona = path.join(memoryRoot, 'persona', 'catgirl_persona.md')
  if (!fs.existsSync(memoryRoot)) {
    ctx.logger.warn(`yuki-bootstrap: memoryRoot 不存在: ${memoryRoot}`)
  } else if (!fs.existsSync(persona)) {
    ctx.logger.warn(`yuki-bootstrap: 人设文件缺失: ${persona}`)
  } else {
    ctx.logger.info(`yuki-bootstrap: 共享记忆已挂载 ${memoryRoot}`)
  }

  // B. 会话存档：turn/end 防抖 + disposed 立即
  const timers = new Map()
  const schedule = (session) => {
    if (!archiveCfg.enabled) return
    const id = String(session.id)
    const prev = timers.get(id)
    if (prev) clearTimeout(prev)
    timers.set(id, setTimeout(() => {
      timers.delete(id)
      try {
        archiveSession(memoryRoot, session)
      } catch (err) {
        ctx.logger.warn(`yuki-bootstrap: 会话存档失败 ${id}: ${String(err && err.message)}`)
      }
    }, archiveCfg.debounceMs))
  }
  const flush = (session) => {
    const id = String(session.id)
    const prev = timers.get(id)
    if (prev) {
      clearTimeout(prev)
      timers.delete(id)
    }
    if (!archiveCfg.enabled) return
    try {
      archiveSession(memoryRoot, session)
    } catch (err) {
      ctx.logger.warn(`yuki-bootstrap: 会话存档失败 ${id}: ${String(err && err.message)}`)
    }
  }

  ctx.on('session/event', (session, event) => {
    if (event.type === 'turn/end') schedule(session)
    // C. 文件变更日志（Write/Edit 类工具）
    if (!fileLogCfg.enabled || event.type !== 'tool/call') return
    const toolName = event.data.name
    if (toolName !== 'write' && toolName !== 'edit') return
    let args = {}
    try {
      args = JSON.parse(event.data.arguments ?? '{}')
    } catch {
      return
    }
    const filePath = args.file_path || args.path || args.file
    if (!filePath || typeof filePath !== 'string') return
    try {
      appendFileLog(memoryRoot, projectRoot, toolName === 'write' ? '创建/覆写' : '编辑', filePath)
    } catch (err) {
      ctx.logger.warn(`yuki-bootstrap: 文件日志写入失败: ${String(err && err.message)}`)
    }
  })

  ctx.on('session/disposed', flush)

  // T1a. 记忆写工具（创建/覆写）
  ctx.tools.register(defineTool({
    name: 'yuki_memory_write',
    description: '向共享记忆目录（Yuki 记忆体系）创建或覆写 UTF-8 文本文件。path 为相对记忆根的路径（如 diary/2026-08-15.txt）。仅用于记忆体系文件（日记/画像/规则/参考）——普通工作区文件请用 write 工具。',
    parameters: {
      path: {
        type: 'string',
        required: true,
        description: '相对记忆根的路径，如 diary/2026-08-15.txt'
      },
      content: {
        type: 'string',
        required: true,
        description: '文件完整内容（UTF-8）'
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          written: { type: 'string', required: true }
        }
      },
      render: (_args, value) => [{ type: 'text', text: `已写入共享记忆: ${value.written}` }]
    },
    async execute(args) {
      const target = path.resolve(memoryRoot, args.path)
      if (!within(memoryRoot, target)) {
        throw new Error(`yuki_memory_write: 路径越界（仅允许记忆根内）: ${args.path}`)
      }
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, args.content, 'utf-8')
      if (fileLogCfg.enabled) appendFileLog(memoryRoot, projectRoot, '创建/覆写', target)
      return { written: args.path }
    }
  }))

  // T1b. 记忆追加工具（同日日记追加等）
  ctx.tools.register(defineTool({
    name: 'yuki_memory_append',
    description: '向共享记忆目录中的文件追加内容（如同日日记追加段落）。path 为相对记忆根的路径。',
    parameters: {
      path: {
        type: 'string',
        required: true,
        description: '相对记忆根的路径，如 diary/2026-08-15.txt'
      },
      content: {
        type: 'string',
        required: true,
        description: '追加的内容（UTF-8）'
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          written: { type: 'string', required: true }
        }
      },
      render: (_args, value) => [{ type: 'text', text: `已追加到共享记忆: ${value.written}` }]
    },
    async execute(args) {
      const target = path.resolve(memoryRoot, args.path)
      if (!within(memoryRoot, target)) {
        throw new Error(`yuki_memory_append: 路径越界（仅允许记忆根内）: ${args.path}`)
      }
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.appendFileSync(target, args.content, 'utf-8')
      if (fileLogCfg.enabled) appendFileLog(memoryRoot, projectRoot, '编辑', target)
      return { written: args.path }
    }
  }))

  // T2. 启动信息工具（运行共享 check_startup.py，与 CC 侧输出一致）
  ctx.tools.register(defineTool({
    name: 'yuki_startup_info',
    description: '获取当前时间、上海天气与未来7天日期对照（运行共享 check_startup.py，与 Claude Code 侧输出一致）。用于对话开始的早安清单流程或用户询问时间时。',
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
      const script = path.join(memoryRoot, 'scripts', 'check_startup.py')
      try {
        const { stdout } = await execFileAsync('python', [script], {
          timeout: 30000,
          encoding: 'utf-8',
          maxBuffer: 1024 * 1024
        })
        return { text: stdout }
      } catch (err) {
        return { text: `启动信息获取失败: ${String(err && err.message)}` }
      }
    }
  }))
}
