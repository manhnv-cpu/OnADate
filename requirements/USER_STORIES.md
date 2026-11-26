# User Stories

> Owner: `business-analyst` · Status: DRAFT v0.1 — 2026-11-11

Persona: **P1 "Creator vlog"** (`requirements/BRD.md`), làm vlog ~5 phút, 16:9 là chính, có cả 9:16.
Mỗi story có ít nhất 1 AC trong `requirements/ACCEPTANCE_CRITERIA.md`.

## Stories

| ID | Persona | Story | Priority (MoSCoW) | Related FR |
|---|---|---|---|---|
| US-001 | P1 | Là creator, tôi muốn tạo project mới và chọn 16:9 hoặc 9:16, 30 hoặc 60 fps, để khung hình đúng nền tảng tôi đăng. | Must | FR-001, FR-029 |
| US-002 | P1 | Là creator, tôi muốn lưu project và mở lại (kể cả từ danh sách gần đây), để dựng tiếp nhiều buổi. | Must | FR-001, FR-030 |
| US-003 | P1 | Là creator, tôi muốn app tự lưu và khôi phục sau khi crash, để không mất công dựng. | Must | FR-002 |
| US-004 | P1 | Là creator, tôi muốn trỏ lại file media khi tôi đã chuyển thư mục/ổ đĩa, để project không hỏng. | Must | FR-003 |
| US-005 | P1 | Là creator, tôi muốn undo/redo, để thử cắt mà không sợ sai. | Must | FR-004 |
| US-006 | P1 | Là creator, tôi muốn import clip điện thoại (kể cả 4K, VFR) và thấy thumbnail/waveform, để chọn đoạn nhanh. | Must | FR-005, FR-006, FR-007 |
| US-007 | P1 | Là creator, tôi muốn kéo clip lên timeline và sắp xếp, có snap theo khung và mép clip, để ghép đúng nhịp. | Must | FR-008, FR-012 |
| US-008 | P1 | Là creator, tôi muốn trim đầu/cuối clip, để bỏ đoạn thừa. | Must | FR-009 |
| US-009 | P1 | Là creator, tôi muốn split clip tại playhead, để cắt bỏ đoạn giữa. | Must | FR-010 |
| US-010 | P1 | Là creator, tôi muốn xoá clip và nối các clip còn lại liền nhau, để không có khoảng đen. | Must | FR-011 |
| US-011 | P1 | Là creator, tôi muốn xem preview mượt và tua nhanh tới bất kỳ chỗ nào, để kiểm tra bản dựng. | Must | FR-013 |
| US-012 | P1 | Là creator, tôi muốn thêm chữ (tiêu đề, chú thích) với font, cỡ, màu, vị trí, thời gian, để video rõ ý. | Must | FR-014 |
| US-013 | P1 | Là creator, tôi muốn import file SRT và sửa cue, để có phụ đề mà không gõ lại. | Must | FR-015, FR-016 |
| US-014 | P1 | Là creator, tôi muốn export phụ đề ra SRT, để tải lên YouTube riêng. | Should | FR-017 |
| US-015 | P1 | Là creator, tôi muốn phụ đề được in cứng vào video khi export (tắt được), để xem được trên mọi nền tảng. | Must | FR-018 |
| US-016 | P1 | Là creator, tôi muốn thêm nhạc nền, để video có không khí. | Must | FR-019 |
| US-017 | P1 | Là creator, tôi muốn chỉnh âm lượng từng clip và từng track, để nhạc không át giọng nói. | Must | FR-020 |
| US-018 | P1 | Là creator, tôi muốn tách audio khỏi clip video, để dùng tiếng của clip này trên hình của clip khác. | Must | FR-021 |
| US-019 | P1 | Là creator, tôi muốn fade in/out audio, để nhạc vào/ra không bị giật. | Should | FR-022 |
| US-020 | P1 | Là creator, tôi muốn chỉnh độ sáng, tương phản, bão hoà, để sửa clip quay thiếu sáng. | Should | FR-023 |
| US-021 | P1 | Là creator, tôi muốn crossfade giữa hai clip, để chuyển cảnh mềm. | Must | FR-024 |
| US-022 | P1 | Là creator, tôi muốn fade từ đen ở đầu và về đen ở cuối, để mở/kết video. | Should | FR-025 |
| US-023 | P1 | Là creator, tôi muốn export MP4 bằng preset 1080p/720p/dọc và chọn chất lượng, để đăng ngay không cần hiểu codec. | Must | FR-026, FR-027 |
| US-024 | P1 | Là creator, tôi muốn thấy tiến độ export và huỷ được, để không phải chờ khi phát hiện lỗi. | Must | FR-028 |
| US-025 | P1 | Là creator, tôi muốn cài app từ DMG không bị macOS chặn và được cập nhật tự động, để dùng an toàn. | Must | FR-031, NFR-010, NFR-014 |
| US-026 | P1 | Là creator, tôi muốn app không sập khi gặp file lỗi hay khi export lỗi, và file xuất khớp tiếng/hình, để tin vào kết quả. | Must | NFR-005, NFR-007, NFR-011, NFR-012 |

## Ghi chú
- US-025 và US-026 là story mang yêu cầu phi chức năng; người nghiệm thu là người phát hành và QA.
- Thứ tự giao hàng do planner chốt trong T-006; Must phải xong trước Should.
