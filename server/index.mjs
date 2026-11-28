import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarnessServer } from './ws-server.mjs';
import { startWatchers } from './watchers.mjs';
import { createRepoManager } from './repo-scanner.mjs';
import { analyzeFileWithLocalAI, chatWithLocalAI, ensureOllamaReady } from './local-ai.mjs';
import { runRoundtableCouncil, executeApprovedAssignments } from './council.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

const HOST = process.env.HARNESS_HOST || '';
const PORT = Number(process.env.HARNESS_PORT || 8787);

const extraRepos = (process.env.WATCH_REPOS || '')
  .split(/[;,]/)
  .map(s => s.trim())
  .filter(Boolean);

let watchersHandle = null;
let repoManager = null;

async function bootLocalEngine() {
  const result = await ensureOllamaReady();
  if (result.ok) {
    broadcastEvent({
      source: 'local',
      eventType: 'model',
      tag: 'LOCAL:READY',
      model: result.warmedModel || '',
      summary: result.message,
      channel: 'auto-boot'
    });
  }
  return result;
}

const { server, broadcastEvent, broadcastState, broadcastRepos } = createHarnessServer({
  publicDir,
  getState: () => (watchersHandle ? watchersHandle.getState() : null),
  getRepos: () => (repoManager ? repoManager.getGraphs() : []),
  onAddRepo: repoPath => repoManager.addRepo(repoPath),
  onLocalBoot: bootLocalEngine,
  onCouncilStart: async ({ topic, attachments = [] }) => {
    const graphs = repoManager ? repoManager.getGraphs() : [];
    const contextSummary = graphs.map(g =>
      `- Repo ${g.name} (${g.fileCount} tệp, ${g.importCount} import): ${g.nodes.filter(n => n.isFile).slice(0, 12).map(n => n.relPath).join(', ')}`
    ).join('\n');
    const localModels = watchersHandle?.getState()?.localModels || [];
    return runRoundtableCouncil({
      topic,
      attachments,
      projectRoot,
      localModels,
      contextSummary,
      onStep: ev => broadcastEvent(ev)
    });
  },
  onCouncilExecute: async ({ topic, assignments = [], attachments = [] }) => {
    const graphs = repoManager ? repoManager.getGraphs() : [];
    const contextSummary = graphs.map(g =>
      `- Repo ${g.name} (${g.fileCount} tệp, ${g.importCount} import)`
    ).join('\n');
    const localModels = watchersHandle?.getState()?.localModels || [];
    return executeApprovedAssignments({
      topic,
      assignments,
      attachments,
      projectRoot,
      localModels,
      contextSummary,
      onStep: ev => broadcastEvent(ev)
    });
  },
  onLocalAnalyze: async ({ nodeId, model }) => {
    const node = repoManager?.findNodeById(nodeId);
    if (!node) throw new Error('Không tìm thấy tệp/hành tinh cần phân tích');

    broadcastEvent({
      source: 'local',
      eventType: 'think',
      tag: 'LOCAL:ANALYZE',
      model: model || '',
      summary: `Local AI đang đọc & phân tích ${node.relPath}`,
      channel: 'local-ai',
      repoNodeId: node.id
    });

    const localModels = watchersHandle?.getState()?.localModels || [];
    const result = await analyzeFileWithLocalAI({
      absFilePath: node.absPath,
      relPath: node.relPath,
      preferredModel: model,
      localModels
    });

    broadcastEvent({
      source: 'local',
      eventType: 'response',
      status: 'DONE',
      tag: `LOCAL:${result.engine.toUpperCase()}`,
      model: result.model,
      summary: `Hoàn tất phân tích ${node.relPath} (${result.model})`,
      channel: 'local-ai',
      repoNodeId: node.id
    });

    return { ...result, relPath: node.relPath };
  },
  onLocalChat: async ({ message, history, model, attachments = [] }) => {
    const graphs = repoManager ? repoManager.getGraphs() : [];
    const repoCtx = graphs.map(g =>
      `- Repo ${g.name} (${g.fileCount} tệp, ${g.importCount} import): ${g.nodes.filter(n => n.isFile).slice(0, 15).map(n => n.relPath).join(', ')}`
    ).join('\n');
    const attCtx = Array.isArray(attachments) && attachments.length
      ? 'Tệp đính kèm:\n' + attachments.map(a => `- ${a.name} (${a.mime || 'file'})${a.textSnippet ? `\n${String(a.textSnippet).slice(0, 1500)}` : ''}`).join('\n')
      : '';
    const contextSummary = [repoCtx, attCtx].filter(Boolean).join('\n\n');

    broadcastEvent({
      source: 'local',
      eventType: 'think',
      tag: 'LOCAL:CHAT',
      model: model || '',
      summary: `Chatbot Local nhận câu hỏi: ${String(message || '').slice(0, 100)}`,
      channel: 'local-chat'
    });

    const localModels = watchersHandle?.getState()?.localModels || [];
    const result = await chatWithLocalAI({
      message,
      history,
      preferredModel: model,
      localModels,
      contextSummary
    });

    broadcastEvent({
      source: 'local',
      eventType: 'response',
      status: 'DONE',
      tag: `LOCAL:${result.engine.toUpperCase()}`,
      model: result.model,
      summary: `Chatbot (${result.model}) đã trả lời`,
      channel: 'local-chat'
    });

    return result;
  }
});

watchersHandle = startWatchers({
  projectRoot,
  onEvent: ev => broadcastEvent(ev),
  onStateChange: st => broadcastState(st)
});

repoManager = createRepoManager({
  initialPaths: [projectRoot, ...extraRepos],
  onGraphChange: graphs => broadcastRepos(graphs),
  onFileActivity: ({ repoName, relPath, nodeId }) => {
    broadcastEvent({
      source: relPath.includes('spec') ? 'speckit' : 'harness',
      eventType: 'code',
      tag: `REPO:${repoName.toUpperCase().slice(0, 12)}`,
      summary: `Tệp thay đổi: ${relPath}`,
      channel: 'repo-watcher',
      repoName,
      repoNodeId: nodeId
    });
  }
});

const onListening = () => {
  const displayHost = HOST || '127.0.0.1';
  console.log(`[Neural Harness 3D] Running on http://${displayHost}:${PORT} (and http://localhost:${PORT})`);
  console.log(`[Neural Harness 3D] WebSocket : ws://${displayHost}:${PORT}/ws`);
  console.log(`[Neural Harness 3D] Repos     : ${repoManager.getGraphs().map(r => `${r.name} (${r.fileCount} files, ${r.importCount} imports)`).join(', ')}`);

  broadcastEvent({
    source: 'harness',
    eventType: 'hook',
    tag: 'HARNESS:ONLINE',
    summary: `Sẵn sàng theo dõi AI & cấu trúc Repo 3D tại ws://${displayHost}:${PORT}/ws`,
    channel: 'system'
  });

  // Auto-boot Ollama + warm up Qwen in background (non-blocking)
  if (process.env.AUTO_BOOT_OLLAMA !== '0') {
    bootLocalEngine().then(r => {
      if (r.ok) console.log(`[Neural Harness 3D] Local AI  : ${r.message}`);
      else console.log(`[Neural Harness 3D] Local AI  : ${r.error}`);
    }).catch(() => {});
  }
};

if (HOST) server.listen(PORT, HOST, onListening);
else server.listen(PORT, onListening);

process.on('SIGINT', () => {
  watchersHandle?.stop();
  repoManager?.stop();
  server.close(() => process.exit(0));
});
