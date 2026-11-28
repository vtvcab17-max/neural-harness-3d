import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

async function isOllamaUp() {
  try {
    const res = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * Automatically start `ollama serve` in the background if not running,
 * and optionally warm up a preferred Qwen (or first available) local model.
 */
export async function ensureOllamaReady({ preferredModel = '' } = {}) {
  let tags = await isOllamaUp();
  let startedDaemon = false;

  if (!tags) {
    const winOllama = process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Ollama', 'ollama.exe')
      : '';
    const ollamaBin = (winOllama && fs.existsSync(winOllama)) ? winOllama : 'ollama';

    let spawnError = null;
    try {
      const child = spawn(ollamaBin, ['serve'], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      child.on('error', err => { spawnError = err; });
      child.unref();
      startedDaemon = true;

      // Wait up to 4 seconds for Ollama to come online (stop early if spawn errored)
      for (let i = 0; i < 8; i++) {
        await new Promise(r => setTimeout(r, 500));
        if (spawnError) break;
        tags = await isOllamaUp();
        if (tags) break;
      }
    } catch (err) {
      spawnError = err;
    }

    if (spawnError) {
      return {
        ok: false,
        startedDaemon: false,
        error: 'Chưa tìm thấy Ollama trên máy (hoặc chưa vào PATH). Cài 1 lần bằng: winget install Ollama.Ollama'
      };
    }
  }

  if (!tags) {
    return {
      ok: false,
      startedDaemon,
      error: 'Không khởi động được Ollama tại 127.0.0.1:11434. Hãy kiểm tra xem Ollama đã được cài chưa.'
    };
  }

  const models = (tags.models || []).map(m => m.name);
  const targetModel = preferredModel
    || models.find(n => n.toLowerCase().includes('qwen'))
    || models[0]
    || '';

  if (!targetModel) {
    return {
      ok: true,
      startedDaemon,
      warmedModel: null,
      models: [],
      message: 'Ollama đã bật nhưng chưa tải model nào. Chạy 1 lần trong PowerShell: ollama pull qwen2.5-coder:7b'
    };
  }

  // Warm up the model into RAM/VRAM (empty prompt with keep_alive)
  try {
    await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: targetModel, prompt: '', keep_alive: '30m', stream: false }),
      signal: AbortSignal.timeout(25_000)
    });
  } catch {}

  return {
    ok: true,
    startedDaemon,
    warmedModel: targetModel,
    models,
    message: `Ollama đã sẵn sàng & nạp model ${targetModel}`
  };
}

/**
 * Call a local LLM (Ollama or LM Studio — 0 API keys) to analyze a repository file.
 * Falls back gracefully to a fast local static summary if no local LLM server is running.
 */
export async function analyzeFileWithLocalAI({ absFilePath, relPath, preferredModel, localModels = [] }) {
  if (!absFilePath || !fs.existsSync(absFilePath)) {
    throw new Error(`Không tìm thấy tệp: ${relPath || absFilePath}`);
  }

  const stat = fs.statSync(absFilePath);
  if (stat.isDirectory()) {
    const entries = fs.readdirSync(absFilePath).slice(0, 20);
    return {
      engine: 'static',
      model: 'local-fs',
      analysis: `Thư mục ${relPath} chứa ${entries.length} mục: ${entries.join(', ')}.`
    };
  }

  const rawContent = fs.readFileSync(absFilePath, 'utf8');
  const snippet = rawContent.slice(0, 4500);
  const prompt = [
    'Bạn là kiến trúc sư phần mềm. Hãy phân tích cực ngắn gọn (tối đa 4 gạch đầu dòng bằng tiếng Việt) tệp mã nguồn sau:',
    `Tệp: ${relPath}`,
    'Nêu rõ: (1) Vai trò chính, (2) Luồng dữ liệu vào/ra, (3) Phụ thuộc chính, (4) Gợi ý cải thiện nếu có.',
    '```',
    snippet,
    '```'
  ].join('\n');

  // 1. Try Ollama (127.0.0.1:11434)
  const ollamaModel = preferredModel
    || localModels.find(m => m.engine === 'Ollama' && m.status === 'RUNNING')?.name
    || localModels.find(m => m.engine === 'Ollama')?.name;

  if (ollamaModel) {
    try {
      const res = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel,
          prompt,
          stream: false
        }),
        signal: AbortSignal.timeout(45_000)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.response) {
          return { engine: 'Ollama', model: ollamaModel, analysis: data.response.trim() };
        }
      }
    } catch {}
  }

  // 2. Try LM Studio (127.0.0.1:1234)
  const lmModel = preferredModel
    || localModels.find(m => m.engine === 'LM Studio')?.name;

  if (lmModel) {
    try {
      const res = await fetch('http://127.0.0.1:1234/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: lmModel,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2
        }),
        signal: AbortSignal.timeout(45_000)
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) {
          return { engine: 'LM Studio', model: lmModel, analysis: text.trim() };
        }
      }
    } catch {}
  }

  // 3. Static offline fallback if neither Ollama nor LM Studio is running
  const lines = rawContent.split('\n').length;
  const imports = [...rawContent.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
  const exports = [...rawContent.matchAll(/export\s+(?:async\s+)?(?:function|const|class)\s+([a-zA-Z0-9_]+)/g)].map(m => m[1]);

  return {
    engine: 'static-fallback',
    model: 'offline-parser',
    analysis: [
      `• Tệp: ${relPath} (${lines} dòng, ${(stat.size / 1024).toFixed(1)} KB).`,
      `• Xuất hàm/lớp: ${exports.length ? exports.slice(0, 8).join(', ') : 'Không có export tường minh'}.`,
      `• Phụ thuộc (import): ${imports.length ? imports.slice(0, 8).join(', ') : 'Không có'}.`,
      '• Gợi ý: Bật Ollama (`ollama serve`) hoặc LM Studio trên máy để nhận phân tích ngữ nghĩa sâu bằng Local AI.'
    ].join('\n')
  };
}

/**
 * Interactive Local AI Chatbot (Ollama / LM Studio — 0 API keys) aware of the 3D Brain & Repo structure.
 */
export async function chatWithLocalAI({ message, history = [], preferredModel, localModels = [], contextSummary = '' }) {
  const userMsg = String(message || '').trim();
  if (!userMsg) throw new Error('Tin nhắn trống');

  const systemPrompt = [
    'Bạn là trợ lý Local AI tích hợp bên trong hệ thống Neural Harness 3D (Bộ não AI kết hợp Hệ hành tinh Repo).',
    'Hãy trả lời ngắn gọn, súc tích, rõ ràng bằng tiếng Việt.',
    contextSummary ? `Ngữ cảnh hiện tại của hệ thống:\n${contextSummary}` : ''
  ].filter(Boolean).join('\n\n');

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-8).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') })),
    { role: 'user', content: userMsg }
  ];

  // 1. Try Ollama (/api/chat)
  const ollamaModel = preferredModel
    || localModels.find(m => m.engine === 'Ollama' && m.status === 'RUNNING')?.name
    || localModels.find(m => m.engine === 'Ollama')?.name;

  if (ollamaModel) {
    try {
      const res = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel,
          messages,
          stream: false,
          think: false,
          keep_alive: '30m',
          options: { num_predict: 320, temperature: 0.4 }
        }),
        signal: AbortSignal.timeout(120_000)
      });
      if (res.ok) {
        const data = await res.json();
        const reply = data?.message?.content;
        if (reply) return { engine: 'Ollama', model: ollamaModel, reply: reply.trim() };
      }
    } catch {}
  }

  // 2. Try LM Studio (/v1/chat/completions)
  const lmModel = preferredModel
    || localModels.find(m => m.engine === 'LM Studio')?.name;

  if (lmModel) {
    try {
      const res = await fetch('http://127.0.0.1:1234/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: lmModel, messages, temperature: 0.4 }),
        signal: AbortSignal.timeout(180_000)
      });
      if (res.ok) {
        const data = await res.json();
        const reply = data?.choices?.[0]?.message?.content;
        if (reply) return { engine: 'LM Studio', model: lmModel, reply: reply.trim() };
      }
    } catch {}
  }

  // 3. Offline fallback so chat stays informative even before Ollama/LM Studio is opened
  return {
    engine: 'offline-assistant',
    model: 'local-fallback',
    reply: `Hiện chưa phát hiện Ollama (cổng 11434) hoặc LM Studio (cổng 1234) đang bật trên máy.\n\nBạn vừa hỏi: "${userMsg}"\n\nNgữ cảnh hệ thống hiện tại:\n${contextSummary || 'Chưa có dữ liệu repo.'}\n\n→ Mở Ollama (vd: \`ollama run qwen3:8b\`) hoặc bật Local Server trong LM Studio để chat trực tiếp với mô hình local ngay tại khung này!`
  };
}

/**
 * Guarantee a valid, flat Audio Studio 3.0 Cue Sheet JSON even if the local LLM truncates or times out.
 */
export function validateCueSheet(raw, fallbackTitle = 'Audio Studio 3.0 Cue Sheet') {
  const obj = (raw && typeof raw === 'object') ? raw : {};
  const bgm = (obj.bgm && typeof obj.bgm === 'object') ? obj.bgm : {};
  const mix = (obj.mix && typeof obj.mix === 'object') ? obj.mix : {};
  const rawSfx = Array.isArray(obj.sfx) && obj.sfx.length ? obj.sfx : [
    { atSec: 0.5, name: 'Soft Whoosh Intro', prompt: 'subtle luxury airy whoosh transition', gainDb: -8 },
    { atSec: 3.0, name: 'Lift Shimmer', prompt: 'delicate crystalline shimmer upward swell', gainDb: -6 },
    { atSec: 6.5, name: 'Reveal Chime', prompt: 'minimal warm glass harmonic chime', gainDb: -7 }
  ];

  return {
    title: String(obj.title || fallbackTitle).slice(0, 120),
    bgm: {
      mood: String(bgm.mood || 'Luxury minimal aesthetic, calm & trustworthy'),
      bpm: Number.isFinite(Number(bgm.bpm)) ? Math.max(60, Math.min(140, Number(bgm.bpm))) : 92,
      instruments: Array.isArray(bgm.instruments) && bgm.instruments.length
        ? bgm.instruments.slice(0, 5).map(String)
        : ['soft piano', 'warm ambient pad', 'subtle plucked strings'],
      gainDb: Number.isFinite(Number(bgm.gainDb)) ? Number(bgm.gainDb) : -14
    },
    sfx: rawSfx.slice(0, 8).map((s, idx) => ({
      atSec: Number.isFinite(Number(s?.atSec)) ? Number(s.atSec) : idx * 2.5,
      name: String(s?.name || `Cue #${idx + 1}`),
      prompt: String(s?.prompt || 'subtle clean transition shimmer'),
      gainDb: Number.isFinite(Number(s?.gainDb)) ? Number(s.gainDb) : -6
    })),
    mix: {
      voiceLufs: Number.isFinite(Number(mix.voiceLufs)) ? Number(mix.voiceLufs) : -16,
      duckingDb: Number.isFinite(Number(mix.duckingDb)) ? Number(mix.duckingDb) : -8
    }
  };
}

/**
 * Ask local Ollama (format: "json") to produce a strict Audio Studio 3.0 Cue Sheet JSON.
 */
export async function generateAudioStudioCueSheet({ topic, task, localModels = [], contextSummary = '' }) {
  const ollamaModel = localModels.find(m => m.engine === 'Ollama' && m.status === 'RUNNING')?.name
    || localModels.find(m => m.engine === 'Ollama')?.name;

  const prompt = [
    'Trả về DUY NHẤT 1 đối tượng JSON hợp lệ (không giải thích thêm) cho Audio Studio 3.0 theo đúng schema:',
    '{"title":"string","bgm":{"mood":"string","bpm":92,"instruments":["string"],"gainDb":-14},"sfx":[{"atSec":0.5,"name":"string","prompt":"string","gainDb":-6}],"mix":{"voiceLufs":-16,"duckingDb":-8}}',
    `Mục tiêu video: "${topic}"`,
    `Nhiệm vụ âm thanh: "${task}"`,
    contextSummary ? `Ngữ cảnh: ${contextSummary.slice(0, 600)}` : ''
  ].filter(Boolean).join('\n');

  if (ollamaModel) {
    try {
      const res = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel,
          messages: [{ role: 'user', content: prompt }],
          format: 'json',
          think: false,
          stream: false,
          keep_alive: '30m',
          options: { num_predict: 600, temperature: 0.3 }
        }),
        signal: AbortSignal.timeout(90_000)
      });
      if (res.ok) {
        const data = await res.json();
        const rawText = data?.message?.content || '';
        try {
          const parsed = JSON.parse(rawText);
          return {
            engine: 'Ollama',
            model: ollamaModel,
            cueSheet: validateCueSheet(parsed, topic)
          };
        } catch {
          // Fault tolerance: fall through to validated fallback
        }
      }
    } catch {}
  }

  return {
    engine: 'schema-fallback',
    model: ollamaModel || 'offline-template',
    cueSheet: validateCueSheet(null, topic)
  };
}
