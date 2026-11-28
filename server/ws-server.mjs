import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeEvent } from './normalizer.mjs';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function encodeWsFrame(text, opcode = 0x1) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;

  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function parseWsFrames(buffer) {
  const frames = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }

    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buffer.length) break;

    let maskKey = null;
    if (masked) {
      maskKey = buffer.subarray(cursor, cursor + 4);
      cursor += 4;
    }

    const payload = Buffer.allocUnsafe(payloadLen);
    for (let i = 0; i < payloadLen; i++) {
      payload[i] = masked ? (buffer[cursor + i] ^ maskKey[i % 4]) : buffer[cursor + i];
    }

    frames.push({ opcode, payload });
    offset = cursor + payloadLen;
  }

  return { frames, remaining: buffer.subarray(offset) };
}

export function createHarnessServer({ publicDir, historyLimit = 40, getState, getRepos, onAddRepo, onLocalAnalyze, onLocalChat, onLocalBoot, onCouncilStart, onCouncilExecute } = {}) {
  const clients = new Set();
  const history = [];
  const activeJobs = new Map(); // source -> latest event
  let totalEvents = 0;

  function broadcastFrame(obj) {
    const frame = encodeWsFrame(JSON.stringify(obj));
    for (const client of clients) {
      if (client.socket.writable && client.role !== 'producer') {
        try {
          client.socket.write(frame);
        } catch {
          clients.delete(client);
        }
      }
    }
  }

  function broadcastEvent(rawEvent) {
    const event = normalizeEvent(rawEvent);
    if (rawEvent.repoNodeId) event.repoNodeId = rawEvent.repoNodeId;
    if (rawEvent.repoName) event.repoName = rawEvent.repoName;
    totalEvents++;
    history.push(event);
    if (history.length > historyLimit) history.shift();
    activeJobs.set(event.source, event);

    broadcastFrame({ type: 'pulse', event, activeJobs: Object.fromEntries(activeJobs) });
    return event;
  }

  function broadcastState(state) {
    broadcastFrame({ type: 'state', state });
  }

  function broadcastRepos(repos) {
    broadcastFrame({ type: 'repos', repos });
  }

  function setCors(req, res) {
    const origin = req.headers.origin || '';
    const isLocalOrigin = !origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
    if (isLocalOrigin && origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }

  const server = http.createServer((req, res) => {
    setCors(req, res);
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        ok: true,
        clients: clients.size,
        totalEvents,
        recentCount: history.length,
        state: getState ? getState() : null
      }));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/ingest') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 512_000) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          const event = broadcastEvent(parsed);
          res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, event }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/repos') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, repos: getRepos ? getRepos() : [] }));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/repos/add') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 64_000) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          if (!onAddRepo) throw new Error('Repo manager chưa sẵn sàng');
          const repos = onAddRepo(parsed.path);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, repos }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/local/analyze') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 64_000) req.destroy();
      });
      req.on('end', async () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          if (!onLocalAnalyze) throw new Error('Local AI chưa được cấu hình');
          const result = await onLocalAnalyze(parsed);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/local/chat') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 12_000_000) req.destroy();
      });
      req.on('end', async () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          if (!onLocalChat) throw new Error('Local Chatbot chưa được cấu hình');
          const result = await onLocalChat(parsed);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/local/boot') {
      (async () => {
        try {
          if (!onLocalBoot) throw new Error('Auto-boot chưa được cấu hình');
          const result = await onLocalBoot();
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(result));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      })();
      return;
    }

    if (req.method === 'POST' && url.pathname === '/council/start') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 12_000_000) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          if (!onCouncilStart) throw new Error('Hội nghị Bàn tròn chưa được cấu hình');
          res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, async: true }));
          Promise.resolve(onCouncilStart(parsed))
            .then(result => broadcastFrame({ type: 'council_done', result }))
            .catch(err => broadcastFrame({ type: 'council_error', error: err.message }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/council/execute') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 12_000_000) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          if (!onCouncilExecute) throw new Error('Chưa cấu hình thực thi Bàn tròn');
          res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, async: true }));
          Promise.resolve(onCouncilExecute(parsed))
            .then(result => broadcastFrame({ type: 'council_exec_done', result }))
            .catch(err => broadcastFrame({ type: 'council_error', error: err.message }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const indexPath = path.join(publicDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(indexPath).pipe(res);
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    if (url.pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const role = url.searchParams.get('role') || 'viewer';
    const client = { socket, role };
    clients.add(client);

    if (role !== 'producer') {
      const hello = JSON.stringify({
        type: 'hello',
        server: 'neural-harness-3d',
        totalEvents,
        history,
        activeJobs: Object.fromEntries(activeJobs),
        state: getState ? getState() : null,
        repos: getRepos ? getRepos() : []
      });
      socket.write(encodeWsFrame(hello));
    }

    let recvBuf = Buffer.alloc(0);
    socket.on('data', chunk => {
      recvBuf = Buffer.concat([recvBuf, chunk]);
      const { frames, remaining } = parseWsFrames(recvBuf);
      recvBuf = remaining;

      for (const frame of frames) {
        if (frame.opcode === 0x8) {
          try { socket.write(encodeWsFrame('', 0x8)); } catch {}
          socket.end();
          clients.delete(client);
          return;
        }
        if (frame.opcode === 0x9) {
          try { socket.write(encodeWsFrame(frame.payload.toString('utf8'), 0xA)); } catch {}
          continue;
        }
        if (frame.opcode === 0x1) {
          try {
            const msg = JSON.parse(frame.payload.toString('utf8'));
            if (msg && (msg.source || msg.type === 'emit')) {
              broadcastEvent(msg.event || msg);
            }
          } catch {}
        }
      }
    });

    const cleanup = () => clients.delete(client);
    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });

  return {
    server,
    broadcastEvent,
    broadcastState,
    broadcastRepos,
    getStats: () => ({ clients: clients.size, totalEvents })
  };
}
