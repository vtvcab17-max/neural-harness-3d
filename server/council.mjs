import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chatWithLocalAI } from './local-ai.mjs';

/**
 * Safely run a local AI CLI (claude, codex, gemini) without API keys.
 * Returns stdout text or null if the CLI is not installed / times out.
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
        windowsHide: true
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

const MEMBERS = [
  {
    id: 'claude',
    name: 'Claude',
    role: 'Kiến trúc sâu & Code sạch',
    cli: 'claude',
    cliArgs: prompt => ['-p', prompt],
    node: 'cl_think'
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    role: 'Phản biện, Edge-cases & Kiểm thử',
    cli: 'codex',
    cliArgs: prompt => ['exec', prompt],
    node: 'gp_reason'
  },
  {
    id: 'antigravity',
    name: 'Gemini / Antigravity',
    role: 'Tổng điều phối, Repo & Tối ưu quy trình',
    cli: 'gemini',
    cliArgs: prompt => ['-p', prompt],
    node: 'ag_think'
  },
  {
    id: 'local',
    name: 'Local AI (Ollama / Qwen)',
    role: 'Thực thi cục bộ, Bảo mật & Tốc độ',
    cli: null,
    node: 'lc_infer'
  }
];

async function askMember(member, prompt, { localModels, contextSummary }) {
  // 1. Try native CLI for Claude / Codex / Gemini (0 API key — uses logged-in CLI)
  if (member.cli) {
    const cliReply = await runLocalCli(member.cli, member.cliArgs(prompt), 35_000);
    if (cliReply) {
      return { engine: `${member.cli}-cli`, text: cliReply.slice(0, 1200) };
    }
  }

  // 2. Use real Local AI (Ollama / LM Studio) adopting this council member's perspective
  const rolePrompt = `Bạn đóng vai thành viên [${member.name} — chuyên môn: ${member.role}] trong Hội nghị Bàn tròn 4 AI.\n${prompt}`;
  const localRes = await chatWithLocalAI({
    message: rolePrompt,
    localModels,
    contextSummary
  });

  if (localRes.engine !== 'offline-assistant') {
    return { engine: `${localRes.engine}:${localRes.model}`, text: localRes.reply.slice(0, 1200) };
  }

  // 3. Structured offline fallback when neither CLI nor Ollama is active yet
  const fallbacks = {
    claude: `[${member.role}] Đề xuất tách nhỏ thành module độc lập có hợp đồng dữ liệu rõ ràng, ưu tiên tính bảo trì và luồng dữ liệu một chiều.`,
    chatgpt: `[${member.role}] Cần kiểm tra các trường hợp biên (mất kết nối, timeout, dữ liệu rỗng) và viết bộ test tự động trước khi hợp nhất.`,
    antigravity: `[${member.role}] Đóng gói theo chuẩn Spec-Kit (/specify → /plan → /tasks), nối sự kiện trực tiếp lên hệ hành tinh Repo 3D để theo dõi tiến độ.`,
    local: `[${member.role}] Tận dụng xử lý cục bộ (0 API), cache ngữ cảnh nóng trong RAM để giảm độ trễ và bảo vệ mã nguồn nội bộ.`
  };
  return { engine: 'offline-role', text: fallbacks[member.id] };
}

/**
 * Run a full 5-Phase Roundtable Council (Hội nghị Bàn tròn tự tối ưu quy trình):
 * Phase 1: Research & Independent Proposals
 * Phase 2: Cross-Critique & Debate
 * Phase 3: Consensus & Spec-Kit Plan
 * Phase 4: Task Assignment (Giao & Nhận nhiệm vụ)
 * Phase 5: Continuous Process Improvement (Cải tiến quy trình vòng sau)
 */
export async function runRoundtableCouncil({
  topic,
  projectRoot,
  localModels = [],
  contextSummary = '',
  onStep
}) {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) throw new Error('Vui lòng nhập chủ đề hoặc mục tiêu cho Hội nghị Bàn tròn');

  const emit = (source, eventType, fromNode, toNode, tag, summary, status = 'RUNNING') => {
    if (onStep) {
      onStep({ source, eventType, fromNode, toNode, tag, summary, status, channel: 'council' });
    }
  };

  // --- PHASE 1: Nghiên cứu & Đề xuất độc lập ---
  emit('speckit', 'spec', 'sk_const', 'hr_bus', 'COUNCIL:PHASE1', `Vòng 1 — Mở Hội nghị Bàn tròn: "${cleanTopic.slice(0, 80)}"`);

  const proposals = await Promise.all(MEMBERS.map(async m => {
    emit(m.id, 'think', 'hr_bus', m.node, `${m.id.toUpperCase()}:RESEARCH`, `${m.name} đang nghiên cứu & đề xuất phương án...`);
    const res = await askMember(
      m,
      `Chủ đề: "${cleanTopic}". Hãy nghiên cứu và đưa ra 1 phương án giải quyết tốt nhất theo thế mạnh của bạn (tối đa 3 gạch đầu dòng ngắn bằng tiếng Việt).`,
      { localModels, contextSummary }
    );
    emit(m.id, 'response', m.node, 'hr_bus', `${m.id.toUpperCase()}:PROPOSAL`, `${m.name} (${res.engine}) đã nộp phương án`, 'DONE');
    return { member: m.id, name: m.name, role: m.role, engine: res.engine, text: res.text };
  }));

  // --- PHASE 2: Phản biện & Nghị luận chéo ---
  emit('harness', 'sync', 'cl_think', 'gp_reason', 'COUNCIL:PHASE2', 'Vòng 2 — Các AI phản biện chéo & tối ưu quy trình');

  const digest = proposals.map(p => `- ${p.name}: ${p.text.slice(0, 260)}`).join('\n');
  const critiques = await Promise.all([
    (async () => {
      emit('chatgpt', 'think', 'cl_think', 'gp_reason', 'CHATGPT:DEBATE', 'ChatGPT phản biện rủi ro & điểm nghẽn từ các đề xuất');
      const r = await askMember(
        MEMBERS[1],
        `Dựa trên 4 đề xuất sau cho "${cleanTopic}":\n${digest}\nHãy chỉ ra 2 lỗ hổng/rủi ro lớn nhất và cách tối ưu quy trình tốt hơn (ngắn gọn tiếng Việt).`,
        { localModels, contextSummary }
      );
      return { member: 'chatgpt', name: 'ChatGPT (Phản biện)', engine: r.engine, text: r.text };
    })(),
    (async () => {
      emit('antigravity', 'think', 'gp_reason', 'ag_think', 'ANTIGRAVITY:SYNTH', 'Gemini/Antigravity tổng hợp & tối ưu hóa quy trình chung');
      const r = await askMember(
        MEMBERS[2],
        `Dựa trên 4 đề xuất cho "${cleanTopic}":\n${digest}\nHãy chốt 1 phương án hợp nhất tối ưu nhất + đề xuất 1 cải tiến quy trình cho vòng sau (ngắn gọn tiếng Việt).`,
        { localModels, contextSummary }
      );
      return { member: 'antigravity', name: 'Gemini / Antigravity (Chốt & Tối ưu)', engine: r.engine, text: r.text };
    })()
  ]);

  // --- PHASE 3 & 4: Chốt phương án + Giao & Nhận nhiệm vụ ---
  const consensus = critiques[1].text;
  const assignments = [
    { owner: 'Claude',      source: 'claude',      task: `Thiết kế & viết mã cốt lõi cho: ${cleanTopic}`, status: 'ASSIGNED' },
    { owner: 'ChatGPT',     source: 'chatgpt',     task: `Viết test edge-case & phản biện bảo mật cho: ${cleanTopic}`, status: 'ASSIGNED' },
    { owner: 'Antigravity', source: 'antigravity', task: `Tích hợp vào Repo 3D, đồng bộ Spec-Kit & kiểm định tổng thể`, status: 'ASSIGNED' },
    { owner: 'Local AI',    source: 'local',       task: `Giám sát cục bộ, đo độ trễ & đề xuất cải tiến vòng lặp tiếp theo`, status: 'ASSIGNED' }
  ];

  emit('speckit', 'plan', 'ag_think', 'sk_tasks', 'COUNCIL:DECIDED', `Vòng 3 & 4 — Đã chốt phương án & phân giao ${assignments.length} nhiệm vụ`, 'DONE');
  for (const a of assignments) {
    emit(a.source, 'tool', 'sk_tasks', MEMBERS.find(m => m.id === a.source)?.node || 'hr_bus', `${a.source.toUpperCase()}:TASK`, `Nhận nhiệm vụ: ${a.task}`);
  }

  // --- PHASE 5: Lưu biên bản Hội nghị vào Spec-Kit để cải tiến liên tục ---
  const timestamp = new Date().toISOString();
  const minutesMd = [
    `# Biên bản Hội nghị Bàn tròn 4 AI`,
    `- **Thời gian:** ${timestamp}`,
    `- **Chủ đề:** ${cleanTopic}`,
    '',
    '## 1. Nghiên cứu & Đề xuất độc lập',
    ...proposals.map(p => `### ${p.name} (${p.role} · \`${p.engine}\`)\n${p.text}\n`),
    '## 2. Phản biện & Chốt phương án tối ưu',
    ...critiques.map(c => `### ${c.name} (\`${c.engine}\`)\n${c.text}\n`),
    '## 3. Giao & Nhận nhiệm vụ',
    ...assignments.map(a => `- [ ] **${a.owner}:** ${a.task}`),
    ''
  ].join('\n');

  let savedPath = '';
  try {
    const outDir = path.join(projectRoot, 'specs', 'council');
    fs.mkdirSync(outDir, { recursive: true });
    savedPath = path.join(outDir, 'latest-roundtable.md');
    fs.writeFileSync(savedPath, minutesMd, 'utf8');
  } catch {}

  emit('harness', 'verify', 'hr_bus', 'hr_eval', 'COUNCIL:COMPLETE', 'Vòng 5 — Đã lưu biên bản Spec-Kit & sẵn sàng vòng cải tiến tiếp theo', 'DONE');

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
