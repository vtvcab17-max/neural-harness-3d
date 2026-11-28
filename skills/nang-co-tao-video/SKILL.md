---
name: nang-co-tao-video
description: Quy trình chuẩn tạo video thẩm mỹ Nâng Cơ Táo (vùng má táo / rãnh cười) từ ảnh gốc của khách hàng dựa theo video mẫu (1128.mp4), kết hợp tách lớp CapCut, khóa danh tính khuôn mặt và Audio Studio 3.0 Cue Sheet.
---

# Skill: `nang-co-tao-video` — Quy trình sản xuất Video Nâng Cơ Táo

> Hợp nhất từ Hội nghị Bàn tròn 3 AI (**Claude** × **ChatGPT** × **Antigravity**) + Nhân viên **Local AI (`qwen3:8b`)** hỗ trợ **Audio Studio 3.0**.

## 1. Đầu vào chuẩn (Inputs)
- **Ảnh gốc khách hàng (`before.jpg/png`):** Chính diện, ánh sáng đều, không che vùng gò má / rãnh cười.
- **Ảnh sau thật (`after.jpg/png`, tùy chọn):**
  - Nếu **CÓ ảnh sau thật** → chế độ **Đối chiếu kết quả thật**.
  - Nếu **CHỈ CÓ 1 ảnh gốc** → chế độ **Mô phỏng**, BẮT BUỘC gắn nhãn **`MÔ PHỎNG THAM KHẢO`** xuyên suốt video.
- **Video mẫu (`ref.mp4`, ví dụ `1128.mp4`):** Dùng để trích nhịp cắt cảnh, FPS, tỷ lệ khung hình (9:16) và mốc âm thanh.
- **Biên độ nâng (`lift_strength`):** Mặc định `nhẹ (3–5%)` hoặc `vừa (6–8%)` theo tỷ lệ khuôn mặt (tuyệt đối không vượt quá 8% để tránh lệch mắt/mũi/viền hàm).

## 2. Quy trình thực hiện 5 bước

### Bước 1 — Tách cấu trúc & nhịp video mẫu (`FFmpeg` + `PySceneDetect`)
- Trích xuất: `fps`, `duration`, `resolution`, danh sách mốc chuyển cảnh (`timestamps.json`) và `ref_audio.wav`.
- Mục tiêu: khóa chính xác giây bắt đầu nâng cơ và giây chuyển sang đối chiếu.

### Bước 2 — Tạo lớp mô bám mặt & khóa danh tính (`MediaPipe FaceMesh`)
- Xác định landmarks khuôn mặt: chỉ tạo vùng mask cục bộ ở **má táo (malar/apple cheek)** và **rãnh cười (nasolabial fold)**.
- Khóa cứng 100% vùng không được biến đổi: **mắt, mũi, môi, tóc, viền hàm tổng thể và hậu cảnh**.
- Bảo toàn lỗ chân lông, sắc độ da và hướng ánh sáng gốc (cấm làm mịn kiểu "da nhựa").

### Bước 3 — Diễn giải nâng & Chuyển động 2.5D / First-Last Frame
- Xuất riêng **các lớp tách rời cho CapCut**:
  1. `layer_01_base.mp4`: Ảnh/chuyển động gốc giữ nguyên danh tính.
  2. `layer_02_anatomy_overlay.mov` (nền trong suốt): Lớp mô bám mặt + vector mũi tên hướng nâng cơ theo FaceMesh landmarks (không bị trượt lớp).
  3. `layer_03_lift_transition.mp4`: Chuyển động mượt Before → After khớp đúng timestamps mẫu.
  4. `layer_04_labels.png`: Nhãn chữ tối giản + nhãn **`MÔ PHỎNG THAM KHẢO`** (nếu chỉ có 1 ảnh).

### Bước 4 — Giao Nhân viên Local AI (`qwen3:8b`) xuất Audio Studio 3.0 Cue Sheet
- Đọc `timestamps.json` từ Bước 1, xuất file `audio-studio-cuesheet.json` theo schema chuẩn:
  ```json
  {
    "title": "Nang Co Tao — Customer Ref",
    "bgm": { "mood": "Luxury minimal aesthetic", "bpm": 92, "instruments": ["soft piano", "warm pad"], "gainDb": -14 },
    "sfx": [
      { "atSec": 0.5, "name": "Intro Airy Whoosh", "prompt": "subtle airy transition", "gainDb": -8 },
      { "atSec": 3.0, "name": "Cheek Lift Shimmer", "prompt": "delicate upward glass shimmer", "gainDb": -6 }
    ],
    "mix": { "voiceLufs": -16, "duckingDb": -8 }
  }
  ```
- Đưa Cue Sheet vào **Audio Studio 3.0** để render nhạc nền + SFX rồi mux vào dự án CapCut / `FFmpeg`.

### Bước 5 — Gate QA & Bảo mật bắt buộc trước khi bàn giao
- [ ] **Danh tính 100%:** Mắt, mũi, môi, hậu cảnh không méo, không trôi mặt giữa các frame.
- [ ] **Chất da thật:** Còn nguyên vân da, lỗ chân lông và đổ bóng tự nhiên.
- [ ] **Lớp mô bám khít:** Overlay giải phẫu không bị trượt khỏi gò má khi chuyển động.
- [ ] **Tuân thủ quảng cáo & riêng tư:** Có consent của khách hàng, gắn nhãn **`MÔ PHỎNG`** nếu không có ảnh sau thật, và **xóa ảnh tạm gốc** sau khi xuất xong.
