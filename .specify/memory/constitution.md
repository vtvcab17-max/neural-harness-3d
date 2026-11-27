# Neural Harness 3D — Project Constitution

> Managed via **Spec-Kit** (`.specify/memory/constitution.md`)

## Core Principles

1. **Zero-API-Key Local-First Architecture**
   - Hệ thống tuyệt đối không yêu cầu Anthropic API Key hay OpenAI API Key.
   - Mọi luồng tư duy & hành động của Claude và ChatGPT đều được thu thập cục bộ qua 4 kênh không dùng API:
     1. **Claude Code Local Hooks** (`PreToolUse`, `PostToolUse`, `Notification`, `Stop`).
     2. **Local Session Transcript Watchers** (`~/.claude/projects/**/*.jsonl` và `~/.codex/sessions/**/*.jsonl`).
     3. **Passive Browser DOM Observer** (`web-ai-observer.user.js` chạy trên tab `claude.ai` và `chatgpt.com` của chính người dùng).
     4. **Spec-Kit File Watcher** (`.specify/**` và `specs/**`).

2. **Minimalist 3D Spatial Representation**
   - Không gian 3 chiều gồm 3 trục rõ ràng: `X` (Hoành — phân tách bán cầu Claude `-X` / ChatGPT `+X`), `Y` (Tung — độ sâu tầng xử lý), `Z` (Cao/Chiều sâu — từ Đặc tả `+Z` tới Kiểm định `-Z`).
   - Bảng màu tối giản: cấu trúc tĩnh trung tính, chỉ các dây thần kinh và nút đang hoạt động mới phát sáng.
   - Xung điện chạy dọc theo dây thần kinh phải được mã hóa thành dãy số hệ nhị phân (`0` và `1`).

3. **Zero External Runtime Dependencies**
   - Agent Harness WebSocket Server sử dụng thuần Node.js 22+ built-in modules (`http`, `crypto`, `fs`, `path`) để đảm bảo chạy ngay không cần cài đặt nặng hay phụ thuộc mạng.

4. **Privacy & Sanitization**
   - Harness chỉ lắng nghe trên `127.0.0.1` (loopback).
   - Mọi dữ liệu gửi lên giao diện 3D đều được rút gọn tiêu đề và chuyển thành xung nhị phân, không gửi dữ liệu ra máy chủ bên ngoài.
