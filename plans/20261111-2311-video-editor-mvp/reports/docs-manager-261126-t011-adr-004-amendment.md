# docs-manager T-011: ADR-004 Amendment 2026-11-26 (Accepted)

Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate

## Đã thay đổi (chỉ `docs/ARCHITECTURE_DECISIONS.md`)
- :5 dòng tóm tắt trạng thái: thêm "Amendment 2026-11-26 về khung tạm dừng/chụp đọc từ media gốc, **Accepted** ngày 2026-11-26, chủ sản phẩm duyệt".
- :29 ADR-001 điều kiện 1: câu cuối đổi thành "... co ảnh cùng một bộ lọc: đã xử lý bằng ADR-004 Amendment 2026-11-26; E3 đo lại ở P09 bước 7." (thay cụm cũ "đo lại E3 trong golden test P07").
- :87-95 mục mới "ADR-004 Amendment 2026-11-26 (Accepted)" ngay sau Amendment 2026-11-24, trước ADR-005. Nội dung lấy từ planner report §5 (`planner-261126-t011-preview-export-1080p.md:122-128`), chỉ đổi Status thành Accepted, 2026-11-26, chủ sản phẩm duyệt. Context, Options (tách 2 dòng con A1/A2), Decision, Consequences, Related requirements giữ nguyên ý.

Không chạm: `docs/API_CONTRACT.md`, `docs/TECHNICAL_DESIGN.md`, src, tests, plans (trừ file báo cáo này).

## Đã kiểm chứng
- `rg -n "2026-11-26|Proposed" docs/ARCHITECTURE_DECISIONS.md` ra: :5, :29, :87, :88 chứa 2026-11-26; "Proposed" còn ở :10 (template), :98 (ADR-005), :106 (ADR-006). Không còn "Proposed" nào gắn với amendment.
- `rg -n "^### ADR|^#### ADR"`: amendment ở :87, nằm giữa ADR-004 (:73) và ADR-005 (:97); thứ tự đúng.
- File 111 dòng. Mọi mệnh đề trong amendment chép từ §5; không thêm dữ kiện.

## Chưa kiểm chứng
- Không đối chiếu với code: amendment mô tả quyết định chưa cài (T-055 đang chạy). Các tên `media:stillFrame`, `clipSourceChain`, `captureFrame`, `IPC_CONTRACT_VERSION` 3 chép từ planner report, không `rg` trong src.
- Số liệu SSIM 0,8198 / 0,9338, "3-11×", "~0,2-1 s" lấy từ report, không đo lại.
- Tham chiếu "AC-016/017/021/026/027", "P09 bước 7" không đối chiếu với `requirements/BRD.md` hay plan P09.

## Còn lại
- `docs/TECHNICAL_DESIGN.md`: cập nhật sau khi code landed.
- `docs/API_CONTRACT.md` v3: developer (T-055).
- Changelog/roadmap/PROJECT_STATUS: project-manager / PM.

## Câu hỏi mở
1. Câu ADR-001 điều kiện 1 (:29) nói "đã xử lý bằng ADR-004 Amendment" trong khi code chưa landed: giữ chữ "đã xử lý" (nghĩa: đã quyết định) hay đổi thành "sẽ xử lý bằng ... (code: phase 09a)" cho tới khi E3 xanh?
   - Khuyến nghị: đổi thành "xử lý bằng quyết định ... ; thực thi ở phase 09a/T-055; E3 đo lại ở P09 bước 7" sau khi PM xác nhận. Chữ §5 ("done by") mang nghĩa đã quyết định, nhưng người đọc có thể hiểu là đã cài.
   - Hệ quả nếu chọn sai: người đọc tưởng điều kiện 1 đã thoả bằng code trong khi E3 chưa đo lại; có thể bỏ qua P09 bước 7.
   - Độ tin cậy: trung bình.
2. Câu gốc ghi "đo lại E3 trong golden test P07", §5 ghi "E3 re-measured in P09 step 7". Tôi theo §5 (P09 bước 7) và xoá "P07". Còn dòng ADR-001 điều kiện 1 "Xem lại ADR-004/005 trước P07/P08" giữ nguyên. Có đúng P09 là phase golden test hiện nay không?
   - Khuyến nghị: PM xác nhận số phase trong plan.md; nếu P09 đúng thì giữ.
   - Hệ quả nếu chọn sai: trỏ sai phase, người đọc đi tìm phép đo ở phase khác.
   - Độ tin cậy: trung bình-cao (§5 và planner §6 cùng nói P09 step 7).
