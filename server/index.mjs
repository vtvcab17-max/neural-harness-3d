import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarnessServer } from './ws-server.mjs';
import { startWatchers } from './watchers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

const HOST = process.env.HARNESS_HOST || '';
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

const onListening = () => {
  const displayHost = HOST || '127.0.0.1';
  console.log(`[Neural Harness 3D] Running on http://${displayHost}:${PORT} (and http://localhost:${PORT})`);
  console.log(`[Neural Harness 3D] WebSocket : ws://${displayHost}:${PORT}/ws`);
  console.log(`[Neural Harness 3D] Sources   : Claude · ChatGPT · Antigravity · Local LLM (Ollama/LM Studio) · Spec-Kit`);

  broadcastEvent({
    source: 'harness',
    eventType: 'hook',
    tag: 'HARNESS:ONLINE',
    summary: `Sẵn sàng nhận dữ liệu thực tại ws://${displayHost}:${PORT}/ws`,
    channel: 'system'
  });
};

if (HOST) server.listen(PORT, HOST, onListening);
else server.listen(PORT, onListening);

process.on('SIGINT', () => {
  watchersHandle?.stop();
  server.close(() => process.exit(0));
});
