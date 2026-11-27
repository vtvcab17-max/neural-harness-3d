import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/**
 * Tail a JSONL file from its current byte offset and emit parsed lines.
 */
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
        } catch {
          // Skip partial/non-JSON line
        }
      }
    } catch {
      // File may have been rotated
    }
  };
}

/**
 * Find the most recently modified .jsonl file inside a directory tree (depth <= 3).
 */
function findNewestJsonl(rootDir, maxDepth = 3) {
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
      } else if (ent.isFile() && ent.name.endsWith('.jsonl')) {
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
 * Start all zero-API local watchers:
 * 1. Spec-Kit watcher (.specify/ and specs/)
 * 2. Claude Code local transcript watcher (~/.claude/projects/**\/*.jsonl)
 * 3. Codex CLI / ChatGPT local session watcher (~/.codex/sessions/**\/*.jsonl)
 */
export function startWatchers({ projectRoot, onEvent }) {
  const cleanups = [];

  // 1. Spec-Kit file watcher
  const specDirs = [
    path.join(projectRoot, '.specify'),
    path.join(projectRoot, 'specs')
  ];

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
        else if (base.includes('task')) eventType = 'task';

        onEvent({
          source: 'speckit',
          eventType,
          tag: `SPECKIT:${eventType.toUpperCase()}`,
          summary: `Cập nhật đặc tả ${filename}`,
          channel: 'speckit-watcher'
        });
      });
      cleanups.push(() => watcher.close());
    } catch {
      // Ignore platforms without recursive fs.watch support
    }
  }

  // 2. Local JSONL Transcript Watchers (Claude Code & Codex CLI) — polling every 1.2s
  const transcriptTargets = [
    {
      source: 'claude',
      dir: process.env.CLAUDE_TRANSCRIPTS_DIR || path.join(os.homedir(), '.claude', 'projects'),
      parse(obj) {
        const content = obj?.message?.content;
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === 'thinking') {
              return {
                source: 'claude',
                eventType: 'think',
                tag: 'CLAUDE:THINK',
                summary: String(block.thinking || 'Extended thinking').slice(0, 140),
                channel: 'jsonl-watcher'
              };
            }
            if (block.type === 'tool_use') {
              return {
                source: 'claude',
                eventType: 'tool',
                tag: 'CLAUDE:TOOL',
                summary: `Gọi công cụ ${block.name || 'tool'}`,
                channel: 'jsonl-watcher'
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
      parse(obj) {
        const type = String(obj?.type || '').toLowerCase();
        if (type.includes('reason')) {
          return {
            source: 'chatgpt',
            eventType: 'think',
            tag: 'CHATGPT:REASON',
            summary: String(obj.summary || obj.text || 'Codex reasoning step').slice(0, 140),
            channel: 'jsonl-watcher'
          };
        }
        if (type.includes('function') || type.includes('tool') || type.includes('command')) {
          return {
            source: 'chatgpt',
            eventType: 'tool',
            tag: 'CHATGPT:TOOL',
            summary: `Thực thi ${obj.name || obj.command || 'tool call'}`,
            channel: 'jsonl-watcher'
          };
        }
        return null;
      }
    }
  ];

  const activeTailers = new Map();

  const timer = setInterval(() => {
    for (const target of transcriptTargets) {
      const newest = findNewestJsonl(target.dir);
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
  }, 1200);

  cleanups.push(() => clearInterval(timer));

  return function stopWatchers() {
    for (const fn of cleanups) {
      try { fn(); } catch {}
    }
  };
}
