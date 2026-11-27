import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarnessServer } from './ws-server.mjs';
import { startWatchers } from './watchers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

const HOST = process.env.HARNESS_HOST || '127.0.0.1';
const PORT = Number(process.env.HARNESS_PORT || 8787);

let watchersHandle = null;

const { server, broadcastEvent, broadcastState } = createHarnessServer({
  publicDir,
  getState: () => (watchersHandle ? watchersHandle.getState() : null)
});

watchersHandle = startWatchers({
  projectRoot,
  onEvent: ev => broadcastEvent(ev),
  onStateChange: st => broadcastState(st)
});

server.listen(PORT, HOST, () => {
  console.log(`[Neural Harness 3D] Running on http://${HOST}:${PORT}`);
  console.log(`[Neural Harness 3D] WebSocket : ws://${HOST}:${PORT}/ws`);
  console.log(`[Neural Harness 3D] Sources   : Claude · ChatGPT · Antigravity · Local LLM (Ollama/LM Studio) · Spec-Kit`);

  broadcastEvent({
    source: 'harness',
    eventType: 'hook',
    tag: 'HARNESS:ONLINE',
    summary: `Sẵn sàng nhận dữ liệu thực tại ws://${HOST}:${PORT}/ws`,
    channel: 'system'
  });
});

process.on('SIGINT', () => {
  watchersHandle?.stop();
  server.close(() => process.exit(0));
});
