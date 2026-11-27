import crypto from 'node:crypto';

/**
 * Encode text into a clean binary bitstring (0/1) for synaptic pulses.
 */
export function textToBinary(text, maxBits = 24) {
  const input = String(text || '01').trim() || '01';
  const buf = Buffer.from(input, 'utf8');
  let bits = '';
  for (let i = 0; i < buf.length && bits.length < maxBits; i++) {
    bits += buf[i].toString(2).padStart(8, '0');
  }
  return bits.slice(0, maxBits);
}

const VALID_SOURCES = ['claude', 'chatgpt', 'antigravity', 'local', 'speckit', 'harness'];

/**
 * Route any raw event from Claude, ChatGPT, Antigravity, Local LLM, Spec-Kit, or Harness
 * to a specific (fromNode -> toNode) neural pathway in the 3D brain.
 */
function resolvePathway(source, eventType) {
  const key = `${source}:${eventType}`;
  const map = {
    'claude:think':       ['sk_spec', 'cl_think'],
    'claude:tool':        ['cl_think', 'cl_mcp'],
    'claude:code':        ['cl_mcp', 'cl_code'],
    'claude:response':    ['cl_code', 'hr_bus'],
    'claude:stop':        ['cl_code', 'hr_eval'],

    'chatgpt:think':      ['sk_plan', 'gp_reason'],
    'chatgpt:tool':       ['gp_reason', 'gp_tools'],
    'chatgpt:code':       ['gp_tools', 'gp_eval'],
    'chatgpt:response':   ['gp_eval', 'hr_bus'],
    'chatgpt:stop':       ['gp_eval', 'hr_eval'],

    'antigravity:think':  ['sk_tasks', 'ag_think'],
    'antigravity:tool':   ['ag_think', 'ag_tools'],
    'antigravity:sub':    ['ag_tools', 'ag_sub'],
    'antigravity:code':   ['ag_tools', 'hr_bus'],
    'antigravity:stop':   ['ag_sub', 'hr_eval'],

    'local:model':        ['hr_bus', 'lc_ollama'],
    'local:think':        ['lc_ollama', 'lc_infer'],
    'local:tool':         ['lc_infer', 'lc_embed'],
    'local:response':     ['lc_infer', 'hr_bus'],

    'speckit:const':      ['sk_const', 'sk_spec'],
    'speckit:spec':       ['sk_spec', 'sk_plan'],
    'speckit:plan':       ['sk_plan', 'sk_tasks'],
    'speckit:task':       ['sk_tasks', 'hr_bus'],

    'harness:hook':       ['hr_hooks', 'hr_bus'],
    'harness:sync':       ['hr_bus', 'ag_think'],
    'harness:verify':     ['hr_hooks', 'hr_eval']
  };

  if (map[key]) return map[key];
  if (source === 'claude') return ['cl_think', 'hr_bus'];
  if (source === 'chatgpt') return ['gp_reason', 'hr_bus'];
  if (source === 'antigravity') return ['ag_think', 'hr_bus'];
  if (source === 'local') return ['lc_ollama', 'lc_infer'];
  if (source === 'speckit') return ['sk_tasks', 'hr_bus'];
  return ['hr_hooks', 'hr_bus'];
}

const ACTION_LABELS = {
  think: 'Suy luận',
  tool: 'Gọi công cụ',
  code: 'Viết mã',
  response: 'Trả lời',
  stop: 'Hoàn tất',
  model: 'Mô hình đang nạp',
  sub: 'Tác vụ con',
  const: 'Hiến pháp Spec',
  spec: 'Đặc tả',
  plan: 'Lập kế hoạch',
  task: 'Cập nhật Task',
  hook: 'Bắt sự kiện',
  sync: 'Đồng bộ',
  verify: 'Kiểm định'
};

/**
 * Normalize raw payloads into a unified NeuralEvent with clear Vietnamese job metadata.
 */
export function normalizeEvent(raw = {}) {
  const sourceRaw = String(raw.source || 'harness').toLowerCase();
  const source = VALID_SOURCES.includes(sourceRaw) ? sourceRaw : 'harness';

  const eventTypeRaw = String(raw.eventType || raw.type || 'think').toLowerCase();
  const eventType = eventTypeRaw.replace(/[^a-z0-9_-]/g, '') || 'think';

  const [defaultFrom, defaultTo] = resolvePathway(source, eventType);
  const fromNode = raw.fromNode || defaultFrom;
  const toNode = raw.toNode || defaultTo;

  const summary = String(raw.summary || raw.message || raw.toolName || `${source} ${eventType}`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);

  const tag = String(raw.tag || `${source.toUpperCase()}:${eventType.toUpperCase()}`).slice(0, 32);
  const channel = String(raw.channel || 'ingest').slice(0, 32);
  const model = raw.model ? String(raw.model).slice(0, 64) : '';
  const status = raw.status || (eventType === 'stop' || eventType === 'verify' ? 'DONE' : 'RUNNING');
  const actionLabel = ACTION_LABELS[eventType] || eventType;

  const binary = raw.binary && /^[01]+$/.test(raw.binary)
    ? raw.binary.slice(0, 32)
    : textToBinary(`${tag}|${summary}`, 24);

  return {
    id: `evt_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    ts: Date.now(),
    source,
    eventType,
    actionLabel,
    status,
    model,
    fromNode,
    toNode,
    tag,
    summary,
    binary,
    channel
  };
}
