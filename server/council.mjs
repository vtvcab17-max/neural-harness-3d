import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { generateAudioStudioCueSheet } from './local-ai.mjs';

let activeJobId = null;

function killProcessTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } else {
      child.kill('SIGKILL');
    }
  } catch {}
}

/**
 * Safely run a local AI CLI passing the prompt via STDIN (never via shell args)
 * to eliminate Windows command injection, quote/newline breakage, and 8191-char limits.
 */
export function runLocalCli(bin, staticArgs, promptText, timeoutMs = 35_000) {
  return new Promise(resolve => {
    let out = '';
    let settled = false;
    const done = val => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    try {
      const cmd = process.platform === 'win32' ? `${bin}.cmd` : bin;
      const child = spawn(cmd, staticArgs, {
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
        shell: false
      });

      const timer = setTimeout(() => {
        killProcessTree(child);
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

      // Feed prompt safely over stdin
      if (child.stdin) {
        child.stdin.on('error', () => {});
        child.stdin.write(String(promptText || ''));
        child.stdin.end();
      }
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
    staticArgs: ['-p'],
    node: 'cl_think'
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    role: 'Phản biện, sáng tạo & kiểm định chất lượng',
    cli: 'codex',
    staticArgs: ['exec', '-'],
    node: 'gp_reason'
  },
  {
    id: 'antigravity',
    name: 'Gemini / Antigravity',
    role: 'Tổng chỉ huy, tối ưu quy trình & chốt phương án',
    cli: 'gemini',
    staticArgs: ['-p'],
    node: 'ag_think'
  }
];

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
  if (member.cli) {
    const cliReply = await runLocalCli(member.cli, member.staticArgs, prompt, 35_000);
    if (cliReply) {
      return { engine: `${member.cli}-cli`, text: cliReply.slice(0, 1200) };
    }
  }

  const fallbacks = {
    claude: `[${member.role}] Đề xuất chia nhỏ mục tiêu thành cấu trúc rõ ràng (mở đầu → cao trào → kết), chuẩn hóa thông số kỹ thuật trước khi giao nhân viên Local xử lý Audio Studio.`,
    chatgpt: `[${member.role}] Rà soát điểm nghẽn về nhịp độ, độ khớp âm thanh/hình ảnh và các trường hợp lỗi định dạng để đảm bảo chất lượng đầu ra cao nhất.`,
    antigravity: `[${member.role}] Hợp nhất đề xuất theo quy trình Spec-Kit, giữ Local AI chuyên trách khâu Audio Studio 3.0 (JSON Cue Sheet: BGM, SFX, mix) sau khi người dùng bấm Duyệt.`
  };
  return { engine: `${member.cli}-standby`, text: fallbacks[member.id] };
}

export async function runRoundtableCouncil({
  topic,
  attachments = [],
  projectRoot,
  contextSummary = '',
  onStep
}) {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) throw new Error('Vui lòng nhập chủ đề hoặc mục tiêu cho Hội nghị Bàn tròn');

  if (activeJobId) {
    throw new Error(`Đang có phiên Hội nghị (${activeJobId}) đang chạy. Vui lòng đợi hoàn tất.`);
  }
  const jobId = `job_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  activeJobId = jobId;

  try {
    const attachContext = formatAttachmentsContext(attachments);
    const fullContext = [contextSummary, attachContext].filter(Boolean).join('\n\n');

    const emit = (source, eventType, fromNode, toNode, tag, summary, status = 'RUNNING') => {
      if (onStep) onStep({ source, eventType, fromNode, toNode, tag, summary, status, channel: 'council' });
    };

    emit('speckit', 'spec', 'sk_const', 'hr_bus', 'COUNCIL:PHASE1', `[${jobId}] 3 AI bắt đầu nghiên cứu: "${cleanTopic.slice(0, 70)}"`);

    const proposals = await Promise.all(THINKERS.map(async m => {
      emit(m.id, 'think', 'hr_bus', m.node, `${m.id.toUpperCase()}:RESEARCH`, `${m.name} đang suy luận & đề xuất phương án...`);
      const res = await askThinker(
        m,
        `Chủ đề: "${cleanTopic}".\n${fullContext}\nHãy nghiên cứu và đưa ra phương án tốt nhất theo vai trò [${m.role}] (tối đa 3 gạch đầu dòng tiếng Việt).`
      );
      emit(m.id, 'response', m.node, 'hr_bus', `${m.id.toUpperCase()}:PROPOSAL`, `${m.name} (${res.engine}) đã nộp phương án`, 'DONE');
      return { member: m.id, name: m.name, role: m.role, engine: res.engine, text: res.text };
    }));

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
        emit('antigravity', 'think', 'gp_reason', 'ag_think', 'ANTIGRAVITY:SYNTH', 'Gemini/Antigravity chốt phương án & phân việc cho Local Audio Studio');
        const r = await askThinker(
          THINKERS[2],
          `Dựa trên 3 đề xuất cho "${cleanTopic}":\n${digest}\nChốt 1 phương án tối ưu nhất + đầu việc giao cho nhân viên Local AI hỗ trợ Audio Studio 3.0 (ngắn gọn tiếng Việt).`
        );
        return { member: 'antigravity', name: 'Gemini / Antigravity (Chốt & Giao việc)', engine: r.engine, text: r.text };
      })()
    ]);

    const consensus = critiques[1].text;
    const assignments = [
      { owner: 'Claude',      source: 'claude',      task: `Xây dựng kịch bản / kiến trúc lõi cho: ${cleanTopic}`, status: 'PENDING_APPROVAL' },
      { owner: 'ChatGPT',     source: 'chatgpt',     task: `Kiểm định chất lượng, tối ưu nhịp độ & rà soát lỗi`, status: 'PENDING_APPROVAL' },
      { owner: 'Antigravity', source: 'antigravity', task: `Điều phối tổng thể, quản lý Repo 3D & chốt bản phát hành`, status: 'PENDING_APPROVAL' },
      { owner: 'Local AI (Audio Studio)', source: 'local', task: `Xuất Audio Studio 3.0 Cue Sheet JSON (nhạc nền, BPM, mốc SFX, mix) cho: ${cleanTopic}`, status: 'PENDING_APPROVAL' }
    ];

    emit('speckit', 'plan', 'ag_think', 'sk_tasks', 'COUNCIL:DECIDED', '3 AI đã chốt phương án — chờ bấm Duyệt để giao việc cho Local AI (Audio Studio)', 'DONE');

    const timestamp = new Date().toISOString();
    let savedPath = '';
    try {
      const outDir = path.join(projectRoot, 'specs', 'council');
      fs.mkdirSync(outDir, { recursive: true });
      savedPath = path.join(outDir, 'latest-roundtable.md');
      const md = [
        `# Biên bản Hội nghị Bàn tròn (${jobId})`,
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
      jobId,
      topic: cleanTopic,
      timestamp,
      proposals,
      critiques,
      consensus,
      assignments,
      savedPath: savedPath ? path.relative(projectRoot, savedPath).replace(/\\/g, '/') : ''
    };
  } finally {
    activeJobId = null;
  }
}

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

  emit('harness', 'sync', 'sk_tasks', 'hr_bus', 'COUNCIL:APPROVED', 'Đã duyệt — giao nhiệm vụ Audio Studio 3.0 JSON cho Local AI & đồng bộ 3 AI');

  let audioCueSheet = null;

  const results = await Promise.all(assignments.map(async a => {
    if (a.source === 'local') {
      emit('local', 'tool', 'hr_bus', LOCAL_WORKER.node, 'LOCAL:AUDIO_STUDIO', 'Local AI đang tạo Audio Studio 3.0 Cue Sheet JSON...');
      const cueRes = await generateAudioStudioCueSheet({
        topic,
        task: a.task,
        localModels,
        contextSummary: fullContext
      });
      audioCueSheet = cueRes.cueSheet;
      emit('local', 'stop', LOCAL_WORKER.node, 'hr_eval', 'LOCAL:AUDIO_DONE', `Local AI hoàn tất Cue Sheet JSON (${cueRes.model})`, 'DONE');
      return {
        owner: a.owner,
        source: 'local',
        task: a.task,
        engine: `${cueRes.engine}:${cueRes.model}`,
        cueSheet: cueRes.cueSheet,
        output: JSON.stringify(cueRes.cueSheet, null, 2),
        status: 'DONE'
      };
    }

    const thinker = THINKERS.find(m => m.id === a.source) || THINKERS[0];
    emit(thinker.id, 'tool', 'hr_bus', thinker.node, `${thinker.id.toUpperCase()}:EXEC`, `${thinker.name} xác nhận & triển khai phần việc...`);
    const res = await askThinker(thinker, `Nhiệm vụ đã duyệt: "${a.task}" cho "${topic}". Trả về checklist hành động ngắn gọn.`);
    emit(thinker.id, 'stop', thinker.node, 'hr_eval', `${thinker.id.toUpperCase()}:DONE`, `${thinker.name} hoàn tất (${res.engine})`, 'DONE');
    return { owner: a.owner, source: a.source, task: a.task, engine: res.engine, output: res.text, status: 'DONE' };
  }));

  let reportPath = '';
  let cueSheetPath = '';
  try {
    const outDir = path.join(projectRoot, 'specs', 'council');
    fs.mkdirSync(outDir, { recursive: true });
    reportPath = path.join(outDir, 'latest-execution.md');
    const md = [
      `# Báo cáo Thực thi & Audio Studio 3.0 Cue Sheet`,
      `- **Mục tiêu:** ${topic}`,
      `- **Thời gian:** ${new Date().toISOString()}`,
      '',
      ...results.map(r => `## ${r.owner} (\`${r.engine}\`)\n**Nhiệm vụ:** ${r.task}\n\n${r.cueSheet ? '```json\n' + r.output + '\n```' : r.output}\n`)
    ].join('\n');
    fs.writeFileSync(reportPath, md, 'utf8');

    if (audioCueSheet) {
      cueSheetPath = path.join(outDir, 'audio-studio-cuesheet.json');
      fs.writeFileSync(cueSheetPath, JSON.stringify(audioCueSheet, null, 2) + '\n', 'utf8');
    }
  } catch {}

  emit('harness', 'verify', 'hr_eval', 'sk_const', 'COUNCIL:EXECUTED', 'Hoàn tất thực thi & xuất audio-studio-cuesheet.json', 'DONE');

  return {
    topic,
    results,
    audioCueSheet,
    reportPath: reportPath ? path.relative(projectRoot, reportPath).replace(/\\/g, '/') : '',
    cueSheetPath: cueSheetPath ? path.relative(projectRoot, cueSheetPath).replace(/\\/g, '/') : ''
  };
}
