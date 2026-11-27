# Feature Specification: 001 — Neural Harness 3D (Zero-API Telemetry Brain)

**Command:** `/specify`  
**Status:** Approved & In Implementation

## 1. Problem Statement
Người dùng muốn quan sát trực tiếp **Claude** và **ChatGPT** đang suy nghĩ gì, gọi công cụ gì, và phối hợp với đặc tả **Spec-Kit** như thế nào dưới dạng một **bộ não 3D toàn dây thần kinh chạy xung điện nhị phân**, nhưng **không sử dụng API Key trả phí** (Anthropic/OpenAI API).

## 2. User Stories
- **US-1 (Live 3D Brain):** Là người dùng, tôi muốn mở giao diện web 3D có 3 trục `X, Y, Z`, màu sắc tối giản, và thấy các dây thần kinh phát sáng cùng chuỗi nhị phân (`010110...`) chạy theo thời gian thực khi Claude hoặc ChatGPT hoạt động.
- **US-2 (Zero-API Claude Observation):** Là người dùng Claude Code hoặc `claude.ai`, tôi muốn hệ thống tự bắt sự kiện suy nghĩ (`thinking`) và gọi công cụ (`tool_use`) qua Local Hooks / JSONL Transcript / Browser DOM Observer mà không cần API key.
- **US-3 (Zero-API ChatGPT Observation):** Là người dùng ChatGPT Web hoặc Codex CLI, tôi muốn hệ thống tự bắt tiến trình suy luận (`reasoning`) và thực thi (`tool_call`) qua Local Session Watcher / Browser DOM Observer.
- **US-4 (Spec-Kit Living Memory):** Khi tôi chỉnh sửa `constitution.md`, `spec.md`, `plan.md`, hoặc `tasks.md`, thùy trước trán (Spec-Kit Core) phải tự phát sáng và bắn xung nhị phân vào Agent Harness.
- **US-5 (Offline / Demo Fallback):** Khi chưa có phiên AI nào đang chạy, giao diện vẫn có nút chuyển giữa chế độ **Live WebSocket** và **Demo Simulator** hoặc gửi xung thử nghiệm thủ công.

## 3. Acceptance Criteria
1. Server Agent Harness khởi chạy bằng `node server/index.mjs` trên `127.0.0.1:8787`, phục vụ đồng thời UI 3D (`/`), endpoint nạp sự kiện (`POST /ingest`), và WebSocket (`/ws`).
2. Mọi sự kiện vào Harness đều được chuẩn hóa thành `NeuralEvent` với tọa độ nguồn/đích, nhóm (`claude | chatgpt | speckit | harness`), thẻ (`tag`), mô tả ngắn (`summary`) và chuỗi bit nhị phân (`binary`).
3. Toàn bộ test tự động (`node --test tests/harness.test.mjs`) vượt qua 100%.
