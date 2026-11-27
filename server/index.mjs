import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarnessServer } from './ws-server.mjs';
import { startWatchers } from './watchers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

const HOST = process.env.HARNESS_HOST || '127.0.0.1';
const PORT = Number(process.env.HARNESS_PORT || 8787);

const { server, broadcastEvent } = createHarnessServer({ publicDir });
const stopWatchers = startWatchers({
  projectRoot,
  onEvent: ev => broadcastEvent(ev)
});

server.listen(PORT, HOST, () => {
  console.log(`[Neural Harness 3D] Running on http://${HOST}:${PORT}`);
  console.log(`[Neural Harness 3D] WebSocket : ws://${HOST}:${PORT}/ws`);
  console.log(`[Neural Harness 3D] Ingest API: POST http://${HOST}:${PORT}/ingest`);
  console.log(`[Neural Harness 3D] Mode      : Zero-API Local-First (Hooks + JSONL + Browser DOM + Spec-Kit)`);

  broadcastEvent({
    source: 'harness',
    eventType: 'hook',
    tag: 'HARNESS:ONLINE',
    summary: `Agent Harness sẵn sàng tại ws://${HOST}:${PORT}/ws`,
    channel: 'system'
  });
});

process.on('SIGINT', () => {
  stopWatchers();
  server.close(() => process.exit(0));
});
