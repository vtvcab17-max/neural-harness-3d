# Neural Harness 3D — Zero-API Spec-Kit + Agent Harness

Quan sát trực tiếp luồng tư duy & hành động của **Claude**, **ChatGPT**, và **Spec-Kit** dưới dạng bộ não 3D toàn dây thần kinh chạy xung điện nhị phân (`0/1`) trong không gian 3 trục `X, Y, Z` — **hoàn toàn không cần API Key**.

## 1. Cấu trúc Spec-Kit
- `.specify/memory/constitution.md` — Hiến pháp kiến trúc (Zero-API, tối giản, chạy cục bộ)
- `specs/001-neural-harness/spec.md` — `/specify`
- `specs/001-neural-harness/plan.md` — `/plan`
- `specs/001-neural-harness/tasks.md` — `/tasks`

## 2. Khởi chạy Agent Harness WebSocket Server
```bash
npm start
# Server chạy tại http://127.0.0.1:8787
# WebSocket tại ws://127.0.0.1:8787/ws
```

## 3. 4 Kênh kết nối KHÔNG DÙNG API KEY
1. **Claude Code Hooks (`.claude/settings.json`):**
   - Tự động bắt `PreToolUse`, `PostToolUse`, `Notification`, `Stop` qua `bin/harness-hook.mjs` → `POST /ingest`.
2. **Local Transcript Watchers (`server/watchers.mjs`):**
   - Tự động tail file `.jsonl` cục bộ của **Claude Code** (`~/.claude/projects`) và **Codex CLI** (`~/.codex/sessions`).
3. **Browser DOM Observer (`bridge/web-ai-observer.user.js`):**
   - Cài vào Tampermonkey/Violentmonkey để quan sát thụ động tab `https://claude.ai/*` và `https://chatgpt.com/*` đang mở của chính bạn và đẩy xung qua `ws://127.0.0.1:8787/ws?role=producer`.
4. **Spec-Kit File Watcher (`server/watchers.mjs`):**
   - Chỉnh sửa bất kỳ file `.md` nào trong `.specify/` hoặc `specs/` sẽ lập tức phát xung trắng từ vùng Spec-Kit Core.

## 4. Bắn xung thử từ dòng lệnh
```bash
node bin/harness-emit.mjs --source claude --type think "Phân tích kiến trúc"
node bin/harness-emit.mjs --source chatgpt --type tool "Kiểm tra edge-cases"
```

## 5. Chạy kiểm thử tự động
```bash
npm test
```
