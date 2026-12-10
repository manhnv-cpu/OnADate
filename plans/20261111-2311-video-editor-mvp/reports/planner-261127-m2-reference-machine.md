# Planner 2026-11-27 — máy chuẩn = Apple M2 16 GB (T-025 follow-up, plan pass)

Nguồn: `PROJECT_STATUS.md:128-131` (Owner decisions 2026-11-27). Ngưỡng không đổi; chỉ đổi máy đo. Không sửa `progress.md`, `reports/**` (trừ file này), `requirements/**`, `docs/**`, `PROJECT_STATUS.md`, `src/**`, `tests/**`, `.claude/**`.

## Thay đổi (file:line sau khi sửa)
| File:line | Trước | Sau |
|---|---|---|
| plan.md:7 | `test:perf` M2 + hệ số 1,4, xác nhận M1 8 GB trước RC | máy chuẩn Apple M2 16 GB từ 2026-11-27, ngưỡng không đổi; hệ số 1,4 giữ tới khi chủ sản phẩm quyết |
| plan.md:20 | P09 cổng T-025 (M1) | cổng T-025 (máy chuẩn M2 16 GB) |
| plan.md:21 | P09a status "số M1 → T-025" | "số đo máy chuẩn → T-025" |
| plan.md:39 | AC-015/016 trên M1 8 GB | trên máy chuẩn M2 16 GB |
| plan.md:45 | AC-030 (M2; M1 ở T-025/P14) | (máy chuẩn M2 16 GB; bản đủ chữ ở P14) |
| plan.md:57 | D4 runner tự host M1 | runner tự host Apple Silicon |
| plan.md:67 | Q1 (giữ nguyên, lịch sử) | thêm "Đã giải quyết 2026-11-27 (câu hỏi trên là lịch sử)" + quyết định |
| phase-00:31 | — | thêm 1 dòng ghi chú 2026-11-27; dòng 30, 107 giữ nguyên làm lịch sử |
| phase-02:72 | runner tự host M1 | runner tự host Apple Silicon |
| phase-04:68 | perf (M1 8 GB) | (M2 16 GB) |
| phase-05:60 | p95 kéo trên M1 8 GB | trên máy chuẩn M2 16 GB |
| phase-07:57, :65 | M1 8 GB | máy chuẩn M2 16 GB |
| phase-08-export-pipeline-core:24, :96 | 150 s M1; (M2; M1 ở T-025/P14) | trên M2 16 GB; (M2 16 GB) |
| phase-08-segment-export:76 | (M2; M1 ở T-025/P14) | (máy chuẩn M2 16 GB; bản đủ chữ ở P14) |
| phase-09:11 | cổng chờ số M1 8 GB | số trên máy chuẩn M2 16 GB (quyết định 2026-11-27) |
| phase-09:24, :56, :61, :64, :78, :89 | M1 / M1 8 GB | M2 |
| phase-09:67-72 | bảng "Dùng số M1 nào / M1 xấu thì" + hàng SSIM M1 (VideoToolbox khác máy) | "Dùng số T-025 nào / Số xấu thì"; hàng SSIM bỏ, bước 8 gộp vào hàng "không (một máy chuẩn ⇒ hết ca SSIM lệch giữa hai máy)" |
| phase-09a:89 | số M1 đo ở phiên M1 P09/T-025 | số M2 ở bảng là số máy chuẩn; không còn phiên đo riêng |
| phase-13:53 | AC-042 chạy trên máy M1 | trên máy chuẩn M2 16 GB |
| phase-14:1, :10, :24, :31, :36 | M1 / MacBook Air M1 8 GB | máy chuẩn (Apple) M2 16 GB; :24 thêm "M1/8 GB không xác minh, không cam kết" |

Kích thước: phase-09 trước khi sửa đã 15467 B (vượt 15360 từ trước). Để về 15315 B: bỏ 1 gạch đầu dòng Risk trùng với phần mở đầu Implementation Steps (khoá `out/` qua `with-out-lock.mjs`, dòng 55 vẫn còn) và gộp câu ghi thời lượng ở bước 8. Mọi phase < 15360 B; plan.md 75 dòng.

## rg cuối
`rg -n -i 'M1 8|trên M1|máy M1|số M1' plans/20261111-2311-video-editor-mvp --glob '!**/reports/**' --glob '!**/progress.md'` (glob `!reports/**` trong brief không loại được đường dẫn có tiền tố, dùng `!**/reports/**`):
```
phase-00-spike-adr-001-gate.md:30   (lịch sử spike; ghi chú 2026-11-27 ở :31)
phase-00-spike-adr-001-gate.md:107  (lịch sử spike; cùng ghi chú :31)
plan.md:67                          (Q1 lịch sử; cùng dòng ghi "Đã giải quyết 2026-11-27 (câu hỏi trên là lịch sử)")
```

## Ghi chú quy trình
- `WS/.claude` không có trong `src/OnADate`; không có `.claude/state/plan-attestations/` ở cả repo lẫn workspace root ⇒ không có attestation để re-attest (dù sao brief cấm ghi `.claude/**`).
- Không có cụm cờ trạng thái (`TBD`, `⏳`, `CÒN TREO`, `chờ chốt`) mới.

## Câu hỏi chưa giải quyết
1. Hệ số an toàn ×1,4 trên M2 (PROJECT_STATUS.md:131) giữ hay bỏ? plan.md:7 hiện ghi "giữ tới khi chủ sản phẩm quyết".
   Khuyến nghị: bỏ, vì hệ số chỉ có lý do khi M2 đo thay cho M1; giờ M2 là máy chuẩn, ngưỡng gốc là ngưỡng đo trực tiếp. Sau khi chủ sản phẩm trả lời, sửa 1 cụm ở plan.md:7.
   Hệ quả nếu chọn sai: giữ khi không cần thì một AC (vd AC-030 ở mức ≤ 150 s / 1,4) có thể bị báo trượt dù đạt ngưỡng thật. Bỏ khi chủ sản phẩm muốn biên an toàn thì máy yếu hơn M2 16 GB không có dự phòng (đã nói rõ là không cam kết).
   Độ tin cậy: trung bình.
2. Buổi usability AC-038 (phase-14:31) và luồng update AC-042 (phase-13:53) giờ ghi "máy chuẩn M2 16 GB". Cả hai không phải tiêu chí hiệu năng. Có cần ghim máy không?
   Khuyến nghị: giữ M2 16 GB cho AC-038 để thời gian ≤ 10 phút không bị máy chậm làm lệch. AC-042 chạy trên máy Apple Silicon nào có macOS 13+ cũng được, nhưng chưa nới để tránh mở thêm phạm vi.
   Hệ quả nếu chọn sai: ghim quá chặt chỉ làm khó xếp lịch, không đổi kết quả. Nới quá lỏng thì số AC-038 khó so giữa các buổi.
   Độ tin cậy: trung bình.
