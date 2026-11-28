import fs from 'node:fs';
import path from 'node:path';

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
