import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeEvent, textToBinary } from '../server/normalizer.mjs';
import { createHarnessServer } from '../server/ws-server.mjs';
import { scanRepository } from '../server/repo-scanner.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.resolve(__dirname, '../public');

test('scanRepository maps repo files and real import dependencies onto 3D coordinates', () => {
  const graph = scanRepository(projectRoot, 0, 1);
  assert.equal(graph.name, 'neural-harness-3d');
  assert.ok(graph.fileCount >= 8);
  assert.ok(graph.importCount >= 3);
  assert.ok(graph.nodes.some(n => n.relPath === 'server/index.mjs'));
});

test('textToBinary produces valid binary bitstrings', () => {
  const bits = textToBinary('AI', 16);
  assert.match(bits, /^[01]+$/);
  assert.equal(bits.length, 16);
});

test('normalizeEvent maps Claude, ChatGPT, and Spec-Kit to valid 3D pathways', () => {
  const cl = normalizeEvent({ source: 'claude', eventType: 'tool', summary: 'Read spec.md' });
  assert.equal(cl.fromNode, 'cl_think');
  assert.equal(cl.toNode, 'cl_mcp');
  assert.match(cl.binary, /^[01]+$/);

  const gp = normalizeEvent({ source: 'chatgpt', eventType: 'think', summary: 'Reason plan' });
  assert.equal(gp.fromNode, 'sk_plan');
  assert.equal(gp.toNode, 'gp_reason');

  const sk = normalizeEvent({ source: 'speckit', eventType: 'task', summary: 'Update tasks.md' });
  assert.equal(sk.fromNode, 'sk_tasks');
  assert.equal(sk.toNode, 'hr_bus');

  const ag = normalizeEvent({ source: 'antigravity', eventType: 'tool', summary: 'Run subagent' });
  assert.equal(ag.fromNode, 'ag_think');
  assert.equal(ag.toNode, 'ag_tools');
  assert.equal(ag.actionLabel, 'Gọi công cụ');

  const lc = normalizeEvent({ source: 'local', eventType: 'model', summary: 'Ollama qwen2.5' });
  assert.equal(lc.fromNode, 'hr_bus');
  assert.equal(lc.toNode, 'lc_ollama');
});

test('HTTP /ingest broadcasts live binary pulse to WebSocket viewer', async () => {
  const { server } = createHarnessServer({ publicDir });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const received = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?role=viewer`);

    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    const pulsePromise = new Promise(resolve => {
      ws.onmessage = ev => {
        const msg = JSON.parse(ev.data);
        received.push(msg);
        if (msg.type === 'pulse') resolve(msg.event);
      };
    });

    const res = await fetch(`http://127.0.0.1:${port}/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'claude',
        eventType: 'think',
        summary: 'Zero-API test impulse'
      })
    });
    assert.equal(res.status, 202);

    const pulseEvent = await pulsePromise;
    assert.equal(pulseEvent.source, 'claude');
    assert.equal(pulseEvent.summary, 'Zero-API test impulse');
    assert.match(pulseEvent.binary, /^[01]+$/);

    ws.close();
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('QA-1: validateCueSheet recovers cleanly from truncated/malformed JSON', async () => {
  const { validateCueSheet } = await import('../server/local-ai.mjs');
  const cue1 = validateCueSheet(null, 'Nang Co Tao 1128');
  assert.equal(cue1.title, 'Nang Co Tao 1128');
  assert.ok(cue1.bgm.bpm >= 60 && cue1.bgm.bpm <= 140);
  assert.ok(Array.isArray(cue1.sfx) && cue1.sfx.length >= 1);
  assert.equal(typeof cue1.mix.voiceLufs, 'number');

  const cue2 = validateCueSheet({ bgm: { bpm: 999 }, sfx: [{ atSec: 2, name: 'Lift' }] }, 'Fallback');
  assert.equal(cue2.bgm.bpm, 140);
  assert.equal(cue2.sfx[0].name, 'Lift');
});

test('QA-2: Roundtable handles special Windows shell characters safely via stdin without injection', async () => {
  const { runRoundtableCouncil } = await import('../server/council.mjs');
  const fuzzTopic = 'Video "1128.mp4" & echo INJECTED | dir\nLine2 %PATH%';
  const res = await runRoundtableCouncil({ topic: fuzzTopic, projectRoot });
  assert.ok(res.jobId.startsWith('job_'));
  assert.equal(res.proposals.length, 3);
  assert.equal(res.assignments.length, 4);
});

test('QA-3: CORS blocks untrusted external Origin headers', async () => {
  const { server } = createHarnessServer({ publicDir });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const evil = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Origin: 'https://evil.example.com' } });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);

    const local = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Origin: 'http://localhost:8787' } });
    assert.equal(local.headers.get('access-control-allow-origin'), 'http://localhost:8787');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
