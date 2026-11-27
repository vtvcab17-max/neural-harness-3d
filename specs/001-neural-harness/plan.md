# Technical Plan: 001 — Neural Harness 3D

**Command:** `/plan`  
**Stack:** Node.js 22 (ESM, zero dependencies) + HTML5 Canvas 3D + RFC 6455 WebSocket

## 1. System Architecture

```
[Claude Code Hooks] ──(stdin)──> bin/harness-hook.mjs ──(HTTP POST /ingest)──┐
[Claude/Codex JSONL] ──(fs.watch)──> server/watchers.mjs ────────────────────┼─> server/normalizer.mjs
[Spec-Kit .md files] ──(fs.watch)──> server/watchers.mjs ────────────────────┤         │
[claude.ai / chatgpt.com DOM] ──(WS producer)──> server/ws-server.mjs ───────┘         ▼
                                                                              Neural Event Bus
                                                                              (WS Broadcast /ws)
                                                                                       │
                                                                                       ▼
                                                                             public/index.html
                                                                      (3D Brain X/Y/Z + Binary Pulses)
```

## 2. Unified `NeuralEvent` Schema
```json
{
  "id": "evt_1732682000_ab12",
  "ts": 1732682000123,
  "source": "claude | chatgpt | speckit | harness",
  "eventType": "think | tool | code | spec | plan | task | hook | verify",
  "fromNode": "cl_think",
  "toNode": "cl_mcp",
  "tag": "CLAUDE:THINK",
  "summary": "Đang phân tích cấu trúc tệp server/index.mjs",
  "binary": "0100001101001100",
  "channel": "claude-hook | jsonl-watcher | browser-dom | speckit-watcher | cli"
}
```

## 3. Zero-API Ingestion Channels
1. **Claude Code Hooks (`.claude/settings.json`):**
   - Bắt `PreToolUse`, `PostToolUse`, `Notification`, `Stop` -> gọi `node bin/harness-hook.mjs` -> `POST http://127.0.0.1:8787/ingest`.
2. **Local Transcript Watchers (`server/watchers.mjs`):**
   - Theo dõi tăng dần (tail theo byte offset) các file `.jsonl` mới nhất trong `~/.claude/projects` và `~/.codex/sessions`.
   - Phân loại các block `thinking`, `tool_use`, `reasoning`, `function_call` -> phát xung tức thì.
3. **Spec-Kit File Watcher (`server/watchers.mjs`):**
   - Theo dõi `.specify/` và `specs/` -> ánh xạ trực tiếp tới `sk_const`, `sk_spec`, `sk_plan`, `sk_tasks`.
4. **Browser DOM Observer (`bridge/web-ai-observer.user.js`):**
   - Userscript chạy trên `https://claude.ai/*` và `https://chatgpt.com/*`, dùng `MutationObserver` phát hiện trạng thái đang suy nghĩ (Thinking / Reasoning) và đang trả lời (Streaming), gửi sự kiện nhẹ về `ws://127.0.0.1:8787/ws?role=producer`.

## 4. WebSocket Protocol (`/ws`)
- RFC 6455 server tự viết bằng `node:http` + `node:crypto` (không cần `npm install`).
- Client kết nối tới `/ws?role=viewer` nhận `{"type":"hello", ...}` kèm lịch sử 20 xung gần nhất và nhận mọi `{"type":"pulse", "event": NeuralEvent}` theo thời gian thực.
- Client kết nối tới `/ws?role=producer` gửi JSON thô vào server để chuẩn hóa và broadcast tới tất cả `viewer`.
