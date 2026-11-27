import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

function createJsonlTailer(filePath, onLine) {
  let offset = 0;
  try {
    offset = fs.statSync(filePath).size;
  } catch {
    offset = 0;
  }

  return function readNewLines() {
    try {
      const stat = fs.statSync(filePath);
      if (stat.size <= offset) return;
      const len = stat.size - offset;
      const fd = fs.openSync(filePath, 'r');
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, offset);
      fs.closeSync(fd);
      offset = stat.size;

      const lines = buf.toString('utf8').split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          onLine(JSON.parse(line));
        } catch {}
      }
    } catch {}
  };
}

function findNewestFile(rootDir, predicate, maxDepth = 4) {
  if (!fs.existsSync(rootDir)) return null;
  let newest = null;

  function walk(dir, depth) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile() && predicate(ent.name, full)) {
        try {
          const mtimeMs = fs.statSync(full).mtimeMs;
          if (!newest || mtimeMs > newest.mtimeMs) {
            newest = { filePath: full, mtimeMs };
          }
        } catch {}
      }
    }
  }

  walk(rootDir, 0);
  return newest ? newest.filePath : null;
}

/**
 * Parse Spec-Kit tasks.md files so the UI displays a clear structured task board.
 */
export function readSpecKitTasks(projectRoot) {
  const specsDir = path.join(projectRoot, 'specs');
  const tasks = [];
  if (!fs.existsSync(specsDir)) return tasks;

  function scan(dir, depth) {
    if (depth > 3) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) scan(full, depth + 1);
      else if (ent.isFile() && ent.name.toLowerCase() === 'tasks.md') {
        try {
          const lines = fs.readFileSync(full, 'utf8').split('\n');
          for (const line of lines) {
            const m = line.match(/^\s*-\s*\[(x|X| )\]\s*(.+)$/);
            if (m) {
              tasks.push({
                done: m[1].toLowerCase() === 'x',
                title: m[2].replace(/\*\*/g, '').trim()
              });
            }
          }
        } catch {}
      }
    }
  }

  scan(specsDir, 0);
  return tasks;
}

/**
 * Start all zero-API local watchers:
 * 1. Spec-Kit (.specify/, specs/)
 * 2. Claude Code (~/.claude/projects/**\/*.jsonl)
 * 3. Codex CLI / ChatGPT (~/.codex/sessions/**\/*.jsonl)
 * 4. Antigravity (~/.gemini/jetski/brain/**\/transcript.jsonl)
 * 5. Local LLM Models (Ollama 127.0.0.1:11434 + LM Studio 127.0.0.1:1234)
 */
export function startWatchers({ projectRoot, onEvent, onStateChange }) {
  const cleanups = [];
  const state = {
    specTasks: readSpecKitTasks(projectRoot),
    localModels: [],
    channels: {
      claude: false,
      chatgpt: false,
      antigravity: false,
      local: false,
      speckit: fs.existsSync(path.join(projectRoot, 'specs'))
    }
  };

  const notifyState = () => onStateChange && onStateChange({ ...state });

  // 1. Spec-Kit file watcher
  const specDirs = [path.join(projectRoot, '.specify'), path.join(projectRoot, 'specs')];
  for (const dir of specDirs) {
    if (!fs.existsSync(dir)) continue;
    let lastEmit = 0;
    try {
      const watcher = fs.watch(dir, { recursive: true }, (_eventType, filename) => {
        if (!filename || !filename.endsWith('.md')) return;
        const now = Date.now();
        if (now - lastEmit < 300) return;
        lastEmit = now;

        const base = path.basename(filename).toLowerCase();
        let eventType = 'spec';
        if (base.includes('constitution')) eventType = 'const';
        else if (base.includes('plan')) eventType = 'plan';
        else if (base.includes('task')) {
          eventType = 'task';
          state.specTasks = readSpecKitTasks(projectRoot);
          notifyState();
        }

        onEvent({
          source: 'speckit',
          eventType,
          tag: `SPECKIT:${eventType.toUpperCase()}`,
          summary: `Cập nhật tài liệu ${filename}`,
          channel: 'speckit-watcher'
        });
      });
      cleanups.push(() => watcher.close());
    } catch {}
  }

  // 2. Local JSONL Transcript Watchers (Claude Code, Codex CLI, Antigravity)
  const transcriptTargets = [
    {
      source: 'claude',
      dir: process.env.CLAUDE_TRANSCRIPTS_DIR || path.join(os.homedir(), '.claude', 'projects'),
      match: name => name.endsWith('.jsonl'),
      parse(obj) {
        const content = obj?.message?.content;
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === 'thinking') {
              return {
                source: 'claude',
                eventType: 'think',
                tag: 'CLAUDE:THINK',
                summary: String(block.thinking || 'Claude đang suy luận').slice(0, 150),
                channel: 'claude-jsonl'
              };
            }
            if (block.type === 'tool_use') {
              return {
                source: 'claude',
                eventType: 'tool',
                tag: 'CLAUDE:TOOL',
                summary: `Gọi công cụ ${block.name || 'tool'}`,
                channel: 'claude-jsonl'
              };
            }
          }
        }
        return null;
      }
    },
    {
      source: 'chatgpt',
      dir: process.env.CODEX_SESSIONS_DIR || path.join(os.homedir(), '.codex', 'sessions'),
      match: name => name.endsWith('.jsonl'),
      parse(obj) {
        const type = String(obj?.type || '').toLowerCase();
        if (type.includes('reason')) {
          return {
            source: 'chatgpt',
            eventType: 'think',
            tag: 'CHATGPT:REASON',
            summary: String(obj.summary || obj.text || 'Codex đang suy luận').slice(0, 150),
            channel: 'codex-jsonl'
          };
        }
        if (type.includes('function') || type.includes('tool') || type.includes('command')) {
          return {
            source: 'chatgpt',
            eventType: 'tool',
            tag: 'CHATGPT:TOOL',
            summary: `Thực thi ${obj.name || obj.command || 'tool call'}`,
            channel: 'codex-jsonl'
          };
        }
        return null;
      }
    },
    {
      source: 'antigravity',
      dir: process.env.ANTIGRAVITY_BRAIN_DIR || path.join(os.homedir(), '.gemini', 'jetski', 'brain'),
      match: name => name === 'transcript.jsonl',
      parse(obj) {
        const raw = JSON.stringify(obj);
        if (raw.includes('invoke_subagent')) {
          return {
            source: 'antigravity',
            eventType: 'sub',
            tag: 'ANTIGRAVITY:SUB',
            summary: 'Điều phối subagent xử lý tác vụ song song',
            channel: 'antigravity-log'
          };
        }
        if (obj?.tool || obj?.toolName || raw.includes('toolSummary')) {
          const tool = obj?.toolSummary || obj?.toolName || obj?.tool || 'công cụ hệ thống';
          return {
            source: 'antigravity',
            eventType: 'tool',
            tag: 'ANTIGRAVITY:TOOL',
            summary: `Thực thi: ${String(tool).slice(0, 130)}`,
            channel: 'antigravity-log'
          };
        }
        if (obj?.thought || obj?.thinking || obj?.role === 'assistant') {
          const txt = obj?.thought || obj?.thinking || obj?.text || 'Antigravity đang lập kế hoạch';
          return {
            source: 'antigravity',
            eventType: 'think',
            tag: 'ANTIGRAVITY:THINK',
            summary: String(txt).slice(0, 150),
            channel: 'antigravity-log'
          };
        }
        return null;
      }
    }
  ];

  const activeTailers = new Map();
  const transcriptTimer = setInterval(() => {
    let changed = false;
    for (const target of transcriptTargets) {
      const newest = findNewestFile(target.dir, target.match, 5);
      const found = Boolean(newest);
      if (state.channels[target.source] !== found) {
        state.channels[target.source] = found;
        changed = true;
      }
      if (!newest) continue;

      let entry = activeTailers.get(target.source);
      if (!entry || entry.filePath !== newest) {
        entry = {
          filePath: newest,
          read: createJsonlTailer(newest, obj => {
            const ev = target.parse(obj);
            if (ev) onEvent(ev);
          })
        };
        activeTailers.set(target.source, entry);
      }
      entry.read();
    }
    if (changed) notifyState();
  }, 1200);
  cleanups.push(() => clearInterval(transcriptTimer));

  // 3. Local LLM Probe (Ollama & LM Studio — zero API key)
  let lastModelSignature = '';
  async function probeLocalModels() {
    const detected = [];

    // Ollama running models (RAM/VRAM)
    try {
      const res = await fetch('http://127.0.0.1:11434/api/ps', { signal: AbortSignal.timeout(900) });
      if (res.ok) {
        const data = await res.json();
        for (const m of (data.models || [])) {
          detected.push({ engine: 'Ollama', name: m.name || m.model, status: 'RUNNING' });
        }
      }
    } catch {}

    // Ollama installed models fallback if none currently hot in VRAM
    if (detected.length === 0) {
      try {
        const res = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(900) });
        if (res.ok) {
          const data = await res.json();
          for (const m of (data.models || []).slice(0, 5)) {
            detected.push({ engine: 'Ollama', name: m.name, status: 'READY' });
          }
        }
      } catch {}
    }

    // LM Studio local server
    try {
      const res = await fetch('http://127.0.0.1:1234/v1/models', { signal: AbortSignal.timeout(900) });
      if (res.ok) {
        const data = await res.json();
        for (const m of (data.data || []).slice(0, 5)) {
          detected.push({ engine: 'LM Studio', name: m.id, status: 'READY' });
        }
      }
    } catch {}

    const sig = JSON.stringify(detected);
    const hasLocal = detected.length > 0;
    if (sig !== lastModelSignature || state.channels.local !== hasLocal) {
      lastModelSignature = sig;
      state.localModels = detected;
      state.channels.local = hasLocal;
      notifyState();

      if (hasLocal) {
        const activeNames = detected.map(m => `${m.engine}:${m.name} (${m.status})`).join(', ');
        onEvent({
          source: 'local',
          eventType: 'model',
          tag: 'LOCAL:MODELS',
          model: detected[0].name,
          summary: `Phát hiện mô hình cục bộ: ${activeNames}`,
          channel: 'local-probe'
        });
      }
    }
  }

  probeLocalModels();
  const localTimer = setInterval(probeLocalModels, 3500);
  cleanups.push(() => clearInterval(localTimer));

  return {
    getState: () => ({ ...state }),
    stop() {
      for (const fn of cleanups) {
        try { fn(); } catch {}
      }
    }
  };
}
