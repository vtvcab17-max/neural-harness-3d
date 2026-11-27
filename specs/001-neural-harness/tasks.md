# Task Breakdown: 001 — Neural Harness 3D

**Command:** `/tasks`

- [x] **T01** — Khởi tạo cấu trúc Spec-Kit (`.specify/memory/constitution.md`, `spec.md`, `plan.md`, `tasks.md`).
- [x] **T02** — Viết `server/normalizer.mjs`: chuẩn hóa sự kiện thô thành `NeuralEvent` (ánh xạ nút 3D, mã hóa nhị phân UTF-8, rút gọn nội dung).
- [x] **T03** — Viết `server/ws-server.mjs`: HTTP + RFC 6455 WebSocket server không phụ thuộc thư viện ngoài (`GET /`, `GET /health`, `POST /ingest`, `WS /ws`).
- [x] **T04** — Viết `server/watchers.mjs`: theo dõi thư mục Spec-Kit (`.specify/`, `specs/`) và log cục bộ của Claude Code (`~/.claude/projects`) & Codex CLI (`~/.codex/sessions`).
- [x] **T05** — Viết `server/index.mjs`: khởi chạy Agent Harness kết hợp server + watchers.
- [x] **T06** — Viết `bin/harness-hook.mjs`, `bin/harness-emit.mjs` và cấu hình mẫu `.claude/settings.json`.
- [x] **T07** — Viết `bridge/web-ai-observer.user.js`: Userscript quan sát DOM `claude.ai` & `chatgpt.com` không cần API key.
- [x] **T08** — Nối giao diện 3D Brain (`public/index.html`) trực tiếp vào WebSocket `ws://127.0.0.1:8787/ws` (Live mode + Demo mode + nút Test Pulse).
- [x] **T09** — Viết & chạy bộ test tự động `tests/harness.test.mjs`, khởi động thử daemon và kiểm chứng end-to-end.
