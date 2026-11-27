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

/**
 * Route any raw event from Claude, ChatGPT, Spec-Kit, or Harness
 * to a specific (fromNode -> toNode) neural pathway in the 3D brain.
 */
function resolvePathway(source, eventType) {
  const key = `${source}:${eventType}`;
  const map = {
    'claude:think':    ['sk_spec', 'cl_think'],
    'claude:tool':     ['cl_think', 'cl_mcp'],
    'claude:code':     ['cl_mcp', 'cl_code'],
    'claude:response': ['cl_code', 'hr_bus'],
    'claude:stop':     ['cl_code', 'hr_eval'],

    'chatgpt:think':    ['sk_plan', 'gp_reason'],
    'chatgpt:tool':     ['gp_reason', 'gp_tools'],
    'chatgpt:code':     ['gp_tools', 'gp_eval'],
    'chatgpt:response': ['gp_eval', 'hr_bus'],
    'chatgpt:stop':     ['gp_eval', 'hr_eval'],

    'speckit:const':   ['sk_const', 'sk_spec'],
    'speckit:spec':    ['sk_spec', 'sk_plan'],
    'speckit:plan':    ['sk_plan', 'sk_tasks'],
    'speckit:task':    ['sk_tasks', 'hr_bus'],

    'harness:hook':    ['hr_hooks', 'hr_bus'],
    'harness:sync':    ['hr_bus', 'gp_reason'],
    'harness:verify':  ['hr_hooks', 'hr_eval']
  };

  if (map[key]) return map[key];
  if (source === 'claude') return ['cl_think', 'hr_bus'];
  if (source === 'chatgpt') return ['gp_reason', 'hr_bus'];
  if (source === 'speckit') return ['sk_tasks', 'hr_bus'];
  return ['hr_hooks', 'hr_bus'];
}

/**
 * Normalize raw payloads from Claude Code Hooks, JSONL watchers,
 * Browser DOM Observer, Spec-Kit watcher, or CLI into a unified NeuralEvent.
 */
export function normalizeEvent(raw = {}) {
  const sourceRaw = String(raw.source || 'harness').toLowerCase();
  const source = ['claude', 'chatgpt', 'speckit', 'harness'].includes(sourceRaw)
    ? sourceRaw
    : 'harness';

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
  const binary = raw.binary && /^[01]+$/.test(raw.binary)
    ? raw.binary.slice(0, 32)
    : textToBinary(`${tag}|${summary}`, 24);

  return {
    id: `evt_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    ts: Date.now(),
    source,
    eventType,
    fromNode,
    toNode,
    tag,
    summary,
    binary,
    channel
  };
}
