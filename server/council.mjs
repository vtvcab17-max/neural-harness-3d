import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chatWithLocalAI } from './local-ai.mjs';

/**
 * Safely run a local AI CLI (claude, codex, gemini) without API keys.
 */
function runLocalCli(bin, args, timeoutMs = 45_000) {
  return new Promise(resolve => {
    let out = '';
    let settled = false;
    const done = val => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    try {
      const child = spawn(bin, args, {
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
        shell: process.platform === 'win32'
      });
      const timer = setTimeout(() => {
        try { child.kill(); } catch {}
        done(out.trim() || null);
      }, timeoutMs);

      child.on('error', () => {
        clearTimeout(timer);
        done(null);
      });
      child.stdout.on('data', chunk => {
        out += chunk.toString('utf8');
      });
      child.on('close', () => {
        clearTimeout(timer);
        done(out.trim() || null);
      });
    } catch {
      done(null);
    }
  });
}

// 3 Senior Thinkers (Hội đồng suy luận)
const THINKERS = [
  {
    id: 'claude',
    name: 'Claude',
    role: 'Tư duy kiến trúc, kịch bản & cốt lõi',
    cli: 'claude',
    cliArgs: prompt => ['-p', prompt],
    node: 'cl_think'
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    role: 'Phản biện, sáng tạo & kiểm định chất lượng',
    cli: 'codex',
    cliArgs: prompt => ['exec', prompt],
    node: 'gp_reason'
  },
  {
    id: 'antigravity',
    name: 'Gemini / Antigravity',
    role: 'Tổng chỉ huy, tối ưu quy trình & chốt phương án',
    cli: 'gemini',
    cliArgs: prompt => ['-p', prompt],
    node: 'ag_think'
  }
];

// Junior Worker: Local AI (chỉ nhận lệnh thực thi hỗ trợ Audio Studio 3.0 & Media, KHÔNG tham gia vòng nghĩ)
const LOCAL_WORKER = {
  id: 'local',
  name: 'Local AI (Audio Studio Staff)',
  role: 'Nhân viên hỗ trợ Audio Studio 3.0 & hậu kỳ cục bộ',
  node: 'lc_infer'
};

function formatAttachmentsContext(attachments = []) {
  if (!Array.isArray(attachments) || !attachments.length) return '';
  return 'Tệp đính kèm từ người dùng:\n' + attachments.map(a => {
    const meta = `- ${a.name} (${a.mime || 'file'}, ${Math.round((a.size || 0) / 1024)} KB)`;
    if (a.textSnippet) return `${meta}\nNội dung trích xuất:\n${String(a.textSnippet).slice(0, 1500)}`;
    return meta;
  }).join('\n');
}

async function askThinker(member, prompt) {
  // Only invoke native CLI for the 3 thinkers (never offload thinking to Local AI)
  if (member.cli) {
    const cliReply = await runLocalCli(member.cli, member.cliArgs(prompt), 35_000);
    if (cliReply) {
      return { engine: `${member.cli}-cli`, text: cliReply.slice(0, 1200) };
    }
  }

  // Fast structured strategic fallback if that CLI is not installed yet
  const fallbacks = {
    claude: `[${member.role}] Đề xuất chia nhỏ mục tiêu thành cấu trúc rõ ràng (mở đầu → cao trào → kết), chuẩn hóa thông số kỹ thuật trước khi giao nhân viên Local xử lý Audio Studio.`,
    chatgpt: `[${member.role}] Rà soát điểm nghẽn về nhịp độ, độ khớp âm thanh/hình ảnh và các trường hợp lỗi định dạng để đảm bảo chất lượng đầu ra cao nhất.`,
    antigravity: `[${member.role}] Hợp nhất đề xuất theo quy trình Spec-Kit, giữ Local AI chuyên trách khâu Audio Studio 3.0 (SFX, nhạc nền, cue sheet) sau khi người dùng bấm Duyệt.`
  };
  return { engine: `${member.cli}-standby`, text: fallbacks[member.id] };
}

/**
 * Run Roundtable Council:
 * - Only Claude, ChatGPT, and Gemini/Antigravity participate in Thinking & Debate.
 * - Local AI (Ollama/Qwen) stays on standby as Audio Studio 3.0 support staff until approved.
 */
export async function runRoundtableCouncil({
  topic,
  attachments = [],
  projectRoot,
  contextSummary = '',
  onStep
}) {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) throw new Error('Vui lòng nhập chủ đề hoặc mục tiêu cho Hội nghị Bàn tròn');

  const attachContext = formatAttachmentsContext(attachments);
  const fullContext = [contextSummary, attachContext].filter(Boolean).join('\n\n');

  const emit = (source, eventType, fromNode, toNode, tag, summary, status = 'RUNNING') => {
    if (onStep) onStep({ source, eventType, fromNode, toNode, tag, summary, status, channel: 'council' });
  };

  // --- PHASE 1: 3 AI cấp cao nghiên cứu & đề xuất (Local AI KHÔNG nghĩ) ---
  emit('speckit', 'spec', 'sk_const', 'hr_bus', 'COUNCIL:PHASE1', `Vòng 1 — 3 AI (Claude, ChatGPT, Antigravity) nghiên cứu: "${cleanTopic.slice(0, 70)}"`);

  const proposals = await Promise.all(THINKERS.map(async m => {
    emit(m.id, 'think', 'hr_bus', m.node, `${m.id.toUpperCase()}:RESEARCH`, `${m.name} đang suy luận & đề xuất phương án...`);
    const res = await askThinker(
      m,
      `Chủ đề: "${cleanTopic}".\n${fullContext}\nHãy nghiên cứu và đưa ra phương án tốt nhất theo vai trò [${m.role}] (tối đa 3 gạch đầu dòng tiếng Việt).`
    );
    emit(m.id, 'response', m.node, 'hr_bus', `${m.id.toUpperCase()}:PROPOSAL`, `${m.name} (${res.engine}) đã nộp phương án`, 'DONE');
    return { member: m.id, name: m.name, role: m.role, engine: res.engine, text: res.text };
  }));

  // --- PHASE 2: Phản biện chéo giữa 3 AI & chốt phương án ---
  emit('harness', 'sync', 'cl_think', 'gp_reason', 'COUNCIL:PHASE2', 'Vòng 2 — Phản biện chéo & chốt phương án tối ưu');

  const digest = proposals.map(p => `- ${p.name}: ${p.text.slice(0, 260)}`).join('\n');
  const critiques = await Promise.all([
    (async () => {
      emit('chatgpt', 'think', 'cl_think', 'gp_reason', 'CHATGPT:DEBATE', 'ChatGPT phản biện rủi ro & tối ưu chất lượng');
      const r = await askThinker(
        THINKERS[1],
        `Dựa trên 3 đề xuất cho "${cleanTopic}":\n${digest}\nChỉ ra 2 rủi ro lớn nhất và cách tối ưu quy trình (ngắn gọn tiếng Việt).`
      );
      return { member: 'chatgpt', name: 'ChatGPT (Phản biện)', engine: r.engine, text: r.text };
    })(),
    (async () => {
      emit('antigravity', 'think', 'gp_reason', 'ag_think', 'ANTIGRAVITY:SYNTH', 'Gemini/Antigravity chốt phương án & phân việc cho nhân viên Local Audio Studio');
      const r = await askThinker(
        THINKERS[2],
        `Dựa trên 3 đề xuất cho "${cleanTopic}":\n${digest}\nChốt 1 phương án tối ưu nhất + đề xuất đầu việc giao cho nhân viên Local AI hỗ trợ Audio Studio 3.0 (ngắn gọn tiếng Việt).`
      );
      return { member: 'antigravity', name: 'Gemini / Antigravity (Chốt & Giao việc)', engine: r.engine, text: r.text };
    })()
  ]);

  // --- PHASE 3: Phân công nhiệm vụ (Local AI nhận việc hỗ trợ Audio Studio 3.0) ---
  const consensus = critiques[1].text;
  const assignments = [
    { owner: 'Claude',      source: 'claude',      task: `Xây dựng kịch bản / kiến trúc lõi cho: ${cleanTopic}`, status: 'PENDING_APPROVAL' },
    { owner: 'ChatGPT',     source: 'chatgpt',     task: `Kiểm định chất lượng, tối ưu nhịp độ & rà soát lỗi`, status: 'PENDING_APPROVAL' },
    { owner: 'Antigravity', source: 'antigravity', task: `Điều phối tổng thể, quản lý Repo 3D & chốt bản phát hành`, status: 'PENDING_APPROVAL' },
    { owner: 'Local AI (Audio Studio)', source: 'local', task: `Nhân viên hỗ trợ Audio Studio 3.0: tạo cue sheet âm thanh, prompt nhạc nền/SFX & chuẩn hóa audio cho: ${cleanTopic}`, status: 'PENDING_APPROVAL' }
  ];

  emit('speckit', 'plan', 'ag_think', 'sk_tasks', 'COUNCIL:DECIDED', '3 AI đã chốt phương án — chờ bạn bấm Duyệt để giao việc cho Local AI (Audio Studio)', 'DONE');

  const timestamp = new Date().toISOString();
  let savedPath = '';
  try {
    const outDir = path.join(projectRoot, 'specs', 'council');
    fs.mkdirSync(outDir, { recursive: true });
    savedPath = path.join(outDir, 'latest-roundtable.md');
    const md = [
      `# Biên bản Hội nghị Bàn tròn (3 AI Tư duy + Local AI hỗ trợ Audio Studio)`,
      `- **Thời gian:** ${timestamp}`,
      `- **Chủ đề:** ${cleanTopic}`,
      attachments.length ? `- **Tệp đính kèm:** ${attachments.map(a => a.name).join(', ')}` : '',
      '',
      '## 1. Đề xuất từ 3 AI Tư duy',
      ...proposals.map(p => `### ${p.name} (\`${p.engine}\`)\n${p.text}\n`),
      '## 2. Phản biện & Chốt phương án',
      ...critiques.map(c => `### ${c.name} (\`${c.engine}\`)\n${c.text}\n`),
      '## 3. Phân công (Local AI hỗ trợ Audio Studio 3.0)',
      ...assignments.map(a => `- [ ] **${a.owner}:** ${a.task}`),
      ''
    ].filter(Boolean).join('\n');
    fs.writeFileSync(savedPath, md, 'utf8');
  } catch {}

  return {
    topic: cleanTopic,
    timestamp,
    proposals,
    critiques,
    consensus,
    assignments,
    savedPath: savedPath ? path.relative(projectRoot, savedPath).replace(/\\/g, '/') : ''
  };
}

/**
 * Execute approved assignments:
 * - 3 Senior AIs finalize specs/checks
 * - Local AI (Ollama/Qwen) executes its assigned Audio Studio 3.0 support task!
 */
export async function executeApprovedAssignments({
  topic,
  assignments = [],
  attachments = [],
  projectRoot,
  localModels = [],
  contextSummary = '',
  onStep
}) {
  const fullContext = [contextSummary, formatAttachmentsContext(attachments)].filter(Boolean).join('\n\n');
  const emit = (source, eventType, fromNode, toNode, tag, summary, status = 'RUNNING') => {
    if (onStep) onStep({ source, eventType, fromNode, toNode, tag, summary, status, channel: 'council-exec' });
  };

  emit('harness', 'sync', 'sk_tasks', 'hr_bus', 'COUNCIL:APPROVED', 'Đã duyệt — giao nhiệm vụ Audio Studio 3.0 cho Local AI & đồng bộ 3 AI');

  const results = await Promise.all(assignments.map(async a => {
    if (a.source === 'local') {
      emit('local', 'tool', 'hr_bus', LOCAL_WORKER.node, 'LOCAL:AUDIO_STUDIO', 'Local AI đang thực thi nhiệm vụ hỗ trợ Audio Studio 3.0...');
      const localRes = await chatWithLocalAI({
        message: [
          `Bạn là nhân viên hỗ trợ Audio Studio 3.0 nhận lệnh từ Hội đồng 3 AI cho mục tiêu: "${topic}".`,
          `Nhiệm vụ được giao: "${a.task}".`,
          'Hãy tạo nhanh (ngắn gọn, rõ ràng bằng tiếng Việt):',
          '1) Gợi ý nhạc nền (mood, BPM, nhạc cụ) cho Audio Studio 3.0',
          '2) Danh sách 3-4 hiệu ứng âm thanh (SFX) theo mốc thời gian',
          '3) Thông số mix/voiceover khuyến nghị.'
        ].join('\n'),
        localModels,
        contextSummary: fullContext
      });
      emit('local', 'stop', LOCAL_WORKER.node, 'hr_eval', 'LOCAL:AUDIO_DONE', `Local AI hoàn tất gói hỗ trợ Audio Studio (${localRes.model})`, 'DONE');
      return { owner: a.owner, source: 'local', task: a.task, engine: `${localRes.engine}:${localRes.model}`, output: localRes.reply, status: 'DONE' };
    }

    const thinker = THINKERS.find(m => m.id === a.source) || THINKERS[0];
    emit(thinker.id, 'tool', 'hr_bus', thinker.node, `${thinker.id.toUpperCase()}:EXEC`, `${thinker.name} xác nhận & triển khai phần việc...`);
    const res = await askThinker(thinker, `Nhiệm vụ đã duyệt: "${a.task}" cho "${topic}". Trả về checklist hành động ngắn gọn.`);
    emit(thinker.id, 'stop', thinker.node, 'hr_eval', `${thinker.id.toUpperCase()}:DONE`, `${thinker.name} hoàn tất (${res.engine})`, 'DONE');
    return { owner: a.owner, source: a.source, task: a.task, engine: res.engine, output: res.text, status: 'DONE' };
  }));

  let reportPath = '';
  try {
    const outDir = path.join(projectRoot, 'specs', 'council');
    fs.mkdirSync(outDir, { recursive: true });
    reportPath = path.join(outDir, 'latest-execution.md');
    const md = [
      `# Báo cáo Thực thi & Gói hỗ trợ Audio Studio 3.0`,
      `- **Mục tiêu:** ${topic}`,
      `- **Thời gian:** ${new Date().toISOString()}`,
      '',
      ...results.map(r => `## ${r.owner} (\`${r.engine}\`)\n**Nhiệm vụ:** ${r.task}\n\n${r.output}\n`)
    ].join('\n');
    fs.writeFileSync(reportPath, md, 'utf8');
  } catch {}

  emit('harness', 'verify', 'hr_eval', 'sk_const', 'COUNCIL:EXECUTED', 'Hoàn tất thực thi & bàn giao gói Audio Studio 3.0', 'DONE');

  return {
    topic,
    results,
    reportPath: reportPath ? path.relative(projectRoot, reportPath).replace(/\\/g, '/') : ''
  };
}
