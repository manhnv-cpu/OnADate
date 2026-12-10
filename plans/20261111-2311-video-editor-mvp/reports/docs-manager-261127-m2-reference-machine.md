# docs-manager 2026-11-27: máy chuẩn = Apple M2 16 GB

Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Nguồn quyết định: chủ sản phẩm 2026-11-27 (theo brief, PROJECT_STATUS.md không đọc, không sửa).
Ngưỡng số, OS floor macOS 13+ giữ nguyên.

## Đã sửa (file:dòng)
- requirements/ACCEPTANCE_CRITERIA.md:7 Máy chuẩn = Apple M2 16 GB (8 lõi); ghi M1 và 8 GB không kiểm, không cam kết.
- requirements/ACCEPTANCE_CRITERIA.md:30 AC-015, :45 AC-030, :55 AC-040: "M1 8 GB" -> "M2 16 GB". AC-016 (:31) ghi "Cùng project AC-015" nên thừa hưởng máy chuẩn, không sửa.
- requirements/FRD.md:72 NFR-001, :74 NFR-003: -> M2 16 GB.
- requirements/BRD.md:74, :77 (bảng chỉ số): -> M2 16 GB. BRD.md:49 giữ persona, thêm một ghi chú: MVP chỉ kiểm trên M2 16 GB, M1 và 8 GB không kiểm.
- requirements/OPEN_QUESTIONS.md:12 OQ-001: "trên M1 8 GB" -> máy chuẩn Apple M2 16 GB (M1 không kiểm). :81: bỏ "số liệu M1 8 GB lấy ở T-025/P14", ghi đo trên máy chuẩn M2 16 GB ở T-025.
- docs/ARCHITECTURE_DECISIONS.md:34 (điều kiện 6) và :42 (tiêu chí thoát 1): giữ chữ gốc "ghi ban đầu: M1 8 GB", thêm "chủ sản phẩm 2026-11-27: máy chuẩn = Apple M2 16 GB, M1 không kiểm".
- docs/TECHNICAL_DESIGN.md:68: bỏ điều kiện "chạy một lần trên M1 trước P09"; ghi M1 không kiểm; AC-015/AC-016 vẫn "chưa coi là đạt" cho tới khi T-025 xác nhận trên M2 16 GB và bản 3 lớp chữ chạy ở P14. :71: "thiết bị M1 (P14)" -> "M1 không kiểm (chủ sản phẩm 2026-11-27)".

## Rà soát
`rg -n -i 'M1 8|8 ?GB|MacBook Air M1|trên M1|\bM1\b' requirements docs` sau khi sửa: 9 dòng, tất cả đều nói M1 không kiểm hoặc là ghi chú lịch sử "ghi ban đầu":
- ACCEPTANCE_CRITERIA.md:7 (máy chuẩn M2, M1/8 GB không kiểm)
- BRD.md:49 (persona + ghi chú M2 16 GB)
- OPEN_QUESTIONS.md:12, :81 (M1 không kiểm)
- ARCHITECTURE_DECISIONS.md:34, :42 ("ghi ban đầu: M1 8 GB", M1 không kiểm)
- TECHNICAL_DESIGN.md:68, :71 (M1 không kiểm)
- Không còn "M1 8 GB" là máy chuẩn ở FRD, BRD bảng, AC.
Mọi AC hiệu năng có tên máy (AC-015, AC-030, AC-040) ghi M2 16 GB; AC-016 kế thừa từ AC-015.

## Không sửa / ghi nhận
- Không đụng plans/**, PROJECT_STATUS.md, src/**, tests/**, .claude/**. Không có hàng changelog nào bị sửa (checklist drift đã đọc, không có cụm cờ trạng thái nào được thêm).
- TECHNICAL_DESIGN.md:71 và OPEN_QUESTIONS.md:79 ghi "Apple M2"/"M2" không kèm RAM: số đo spike/tester cũ, chưa xác minh RAM của máy đo, nên không thêm "16 GB" vào số liệu đó.
- Gaps cho project-manager (changelog/roadmap): đổi máy chuẩn M1 -> M2 16 GB; docs trong plans/** (phase-14, phase-07, ...) có thể còn nhắc M1, planner xử lý.
- Gaps: BRD "Success metrics" và các chỗ khác ngoài requirements/docs (README.md không kiểm) chưa rà.

## Câu hỏi chưa giải quyết
1. Máy đo spike P00 và tester (tester-261124-t046-p08-verify.md) là M2 loại nào, RAM bao nhiêu?
   - Khuyến nghị: tester/dev xác nhận "M2 16 GB" trong báo cáo đo, rồi mới ghi RAM vào TECHNICAL_DESIGN.md:71 và OPEN_QUESTIONS.md:79.
   - Hệ quả nếu chọn sai: số đo bị coi là máy chuẩn trong khi thực tế máy khác (RAM thấp hơn/cao hơn), AC-030/AC-040 "đạt" sai nền.
   - Độ tin cậy: TECHNICAL_DESIGN.md:68 ghi 16 GB cho lần đo preview; spike/tester cũ chưa rõ (trung bình).
2. AC-015/AC-016 sau quyết định này: đã đạt trên máy chuẩn hay còn chờ bản 3 lớp chữ ở P14?
   - Khuyến nghị: giữ "chưa coi là đạt" tới khi bản 3 lớp chữ đo xong (đã viết vậy ở TECHNICAL_DESIGN.md:68); PM/tester xác nhận.
   - Hệ quả nếu chọn sai: gate P09/P14 mở sớm khi AC-015 thật ra chưa đo với tải đủ.
   - Độ tin cậy: trung bình (dựa trên chữ cũ của TECHNICAL_DESIGN.md:68; không đọc T-025).
3. Giữ ghi chú "chủ sản phẩm 2026-11-27" trong từng file hay chỉ ở ACCEPTANCE_CRITERIA.md:7?
   - Khuyến nghị: giữ như hiện tại (ngắn, truy được nguồn quyết định).
   - Hệ quả nếu chọn sai: chỉ phiền toái (ghi chú thừa); sửa là xoá chữ.
   - Độ tin cậy: cao.
