```yaml
role: researcher
lens: prior-art
research_trigger: Lập danh sách tính năng BETO còn thiếu; lăng kính CapCut (2025-2026), một researcher khác lo app khác
claims:
  - claim: Năm 2025, tính năng CapCut dùng nhiều nhất = Text, Effects, Extract audio, Overlay (lõi) và Auto captions, AutoCut, Voice filter, Text-to-speech (AI).
    evidence: https://www.capcut.com/newsroom/revealing-the-creative-trends-on-capcut-in-2025 (đăng 29/12/2025)
    confidence: high
  - claim: Speed curve preset gồm Montage, Bullet, Jump Cut, Hero (+ "and more"), có custom curve kéo điểm / Add Point.
    evidence: https://capcut.com/tools/speed-ramp (không ghi ngày; trang mô tả iPhone)
    confidence: medium
  - claim: AutoCut có Beat Sync (desktop) / Music Beat (mobile), Speech Pause Detection, AI Script/Text Prompt; desktop có tuỳ chọn sensitivity, min clip duration, transition style; không có trên Web (đầu 2026).
    evidence: https://www.capcut.com/help/how-to-use-auto-cut (3/2/2026)
    confidence: medium
  - claim: Trang CapCut PC (12/11/2026) liệt kê keyframe, motion tracking, chroma key, Auto Removal, HSL curves, auto captions 16+ ngôn ngữ + highlight từ khoá, Optical Flow, Auto Reframe, normalize loudness, vocal isolation, noise reduction, proxy mode, track magnet.
    evidence: https://capcut.com/resource/pc-professional-video-editor (12/11/2026)
    confidence: medium
  - claim: Làn sóng 2026 của CapCut thiên về AI generative (Seedance 2.0/2.5, EditPilot, Director Mode, Skills), không phải tính năng dựng cơ bản mới.
    evidence: https://www.capcut.com/newsroom/capcut-world-la (27/10/2026); https://pixflow.net/blog/capcut-2026-update/ (bên thứ ba, 2026)
    confidence: medium
constraints:
  - Free/Pro rất ít khi được ghi theo từng tính năng trong nguồn chính thức; phần lớn cột free/pro là "chưa ghi".
  - Nguồn thứ ba (Pixflow) nói 4K export gắn gói trả phí; trang PC chính thức nói 4K không watermark là free (xem Conflicts).
  - Nhiều trang capcut.com/resource và /create là bài SEO, độ tin thấp cho chi tiết kỹ thuật.
options: []
risks:
  - Tên/vị trí tính năng thay đổi theo bản cập nhật (CapCut tự ghi: UI đổi 7/1/2026).
  - Cột "phổ biến" cho tính năng ngoài danh sách thống kê 2025 là suy từ độ nổi bật trong nguồn, không có số liệu.
unknowns: [xem mục cuối]
```

## Questions
1. CapCut thêm/cập nhật gì trong 2025-2026? · đủ: tên + ngày + nguồn capcut.com
2. Tính năng nào creator dùng nhiều nhất cho video ngắn trend? · đủ: thống kê hoặc xếp hạng từ CapCut
3. Mỗi tính năng trong danh sách yêu cầu (speed ramp, keyframe, mask, ... reverse) có hành vi + free/pro + nguồn? · đủ: trang chính thức

Ngân sách: 5 tìm kiếm / 8 fetch (mặc định) đã dùng hết (5/8 search, 8/8 fetch). Nhiều mục không phủ được; ghi "chưa xác minh".

## Findings

### Q2 Tính năng dùng nhiều nhất (căn cứ mạnh nhất)
- Nguồn: bài newsroom CapCut "Revealing the creative trends on CapCut in 2025", 29/12/2025.
- Trích (qua tóm tắt fetch, không phải quote nguyên văn): lõi dùng nhiều nhất = Text, Effects, Extract audio, Overlay. AI dùng nhiều nhất = Auto captions, AutoCut, Voice filter, Text-to-speech.
- Xu hướng nội dung: caption là trung tâm kể chuyện (xem được khi tắt tiếng); giọng đọc/TTS cho tutorial, explainer, POV; AutoCut ghép clip nhanh.
- Bài không có số phần trăm, chỉ nói "billions of projects". Không nhắc template trong bài.
- Tier: official. Độ tin: cao.

### Q1 Cập nhật 2025-2026 (theo thời gian)
| Ngày | Mục | Nguồn | Tier |
|---|---|---|---|
| 13/8/2025 | Trang liệt kê AI: AI Story Maker, AI Image/Video/Music, AutoCut, AI Clipper, Transcript tool, AI Video Translator, AI Avatar, Lipsync/Mimic Motion/AI Dialogue Scene, AI Remove, Auto Styles, Auto Enhance, Remove Background | https://www.capcut.com/resource/ai-editing-the-capcut-way | official (trang marketing) |
| 29/12/2025 | Báo cáo trend 2025 | newsroom (trên) | official |
| 7/1/2026 | CapCut ghi: vị trí tính năng/UI đổi sau cập nhật | https://www.capcut.com/help/capcut-ui-update-changes (chỉ thấy snippet tìm kiếm, không fetch) | không dùng làm căn cứ |
| 14/1/2026 | Quy tắc xuất 2K/4K phụ thuộc thiết bị/OS/nền tảng; 4K gắn gói trả phí (theo Pixflow) | https://pixflow.net/blog/capcut-2026-update/ | tier community/blog |
| 3/2/2026 | Trang help AutoCut (xem bảng) | https://www.capcut.com/help/how-to-use-auto-cut | official |
| 8/4/2026 | Gói Standard mới (mobile); Pro AI credits 550 -> 1.200; storage 100GB -> 1TB | Pixflow | blog |
| 22/6/2026 | Gói Ultra trên Pro (báo $79) | Pixflow | blog |
| 28/6/2026 | Director Mode trong Video Studio (desktop, web) | Pixflow | blog |
| 31/7/2026 | Seedance 2.5, Seedream 5.0 Pro (Seedream: chỉ gói trả phí) | Pixflow | blog |
| 7/8/2026 | Seedance 2.5 trên CapCut PC: AI video generation + AI edit + AI extend | https://www.capcut.com/resource/seedance-2-5-is-now-on-capcut-pc (chỉ snippet tìm kiếm, không fetch) | không dùng làm căn cứ |
| 11/9/2026 | EditPilot giới thiệu ở CapCut World Singapore (desktop) | Pixflow | blog |
| 27/10/2026 | CapCut World LA: EditPilot (mô tả timeline bằng ngôn ngữ tự nhiên, vd đổi màu 1 đối tượng), Generative/Interactive Edit (chọn vùng trong preview để sửa), web editor nâng cấp (AI image/video/audio, Interactive Edit, AI Extend, Intelligent Audio), AI Lab (mobile), personalized templates, agentic creation (pilot), CapCut for ChatGPT plugin, Skills Marketplace (web) | https://www.capcut.com/newsroom/capcut-world-la | official |
| 12/11/2026 | Trang CapCut PC: danh sách tính năng dựng (xem bảng) | https://capcut.com/resource/pc-professional-video-editor | official |

Nhận xét (của tôi): nguồn 2026 gần như chỉ nói AI generative; không thấy tính năng dựng cơ bản mới nào được công bố có ngày trong 2025-2026.

## Bảng tính năng

Ký hiệu phổ biến: cao = có trong thống kê 2025 của CapCut; TB/thấp = tôi gán theo độ nổi bật trong nguồn, không có số liệu (ghi "suy từ nguồn"). "chưa xác minh" = không thấy nguồn trong phạm vi tìm.

| Nhóm | Tính năng (tên CapCut) | Hành vi (theo nguồn) | Free/Pro | Phổ biến | Nguồn + ngày |
|---|---|---|---|---|---|
| Tốc độ | Speed Curve / Speed Ramp | Preset Montage, Bullet, Jump Cut, Hero (+ "and more"); custom: kéo điểm trên curve, nút Add Point, xem trước | Trang ghi "everything is available for free"; Pixflow ghi nhiều effect là Pro. Chưa rõ preset nào Pro | TB-cao (nhiều trang/mẫu template speed ramp; suy từ nguồn) | https://capcut.com/tools/speed-ramp (không ngày); template: https://www.capcut.com/resource/best-speed-ramp-capcut-templates (chỉ snippet) |
| Tốc độ | Optical Flow (slow-mo mượt) | Tạo slow-motion bằng optical flow | chưa ghi | TB (suy) | https://capcut.com/resource/pc-professional-video-editor (12/11/2026). Trang speed-ramp KHÔNG nhắc optical flow |
| Chuyển động | Keyframe animation | Đặt điểm trên timeline đổi position, scale, opacity theo thời gian | chưa ghi (trang nói "no initial fee") | cao (suy: nền tảng cho zoom/pan trend) | PC page 12/11/2026 |
| Chuyển động | Motion tracking | Text/sticker bám theo chủ thể chuyển động | chưa ghi | TB | PC page 12/11/2026 |
| Chuyển động | Track Magnet / Auto Snapping | Giữ clip sát nhau, không khe hở | chưa ghi | TB | PC page 12/11/2026 |
| Cắt ghép | AutoCut (Beat Sync / Speech Pause / AI Script) | Phân tích audio/video, cắt theo nhịp nhạc hoặc khoảng lặng giọng, hoặc theo prompt; desktop có sensitivity, min clip duration, transition style; có thể chỉnh tay sau; không có trên Web | chưa ghi | cao (AutoCut nằm trong top AI 2025) | https://www.capcut.com/help/how-to-use-auto-cut (3/2/2026); thống kê: newsroom 29/12/2025 |
| Cắt ghép | Beat markers tự tạo (mobile: Beats > Auto-generate) | Tạo marker theo nhịp, trim clip khớp marker | chưa ghi | TB-cao (suy) | https://www.capcut.com/resource/how-to-sync-music-to-video-beats-in-capcut (chỉ snippet tìm kiếm); mức độ tin thấp |
| Cắt ghép | Proxy mode | Dùng bản độ phân giải thấp để dựng mượt, xuất từ bản gốc | chưa ghi | thấp (kỹ thuật) | PC page 12/11/2026 |
| Cắt ghép | Hardware acceleration, shortcut (Cmd+B split, Space, mũi tên frame) | Tăng tốc preview/render; phím tắt | chưa ghi | TB | PC page 12/11/2026 |
| Cắt ghép | Freeze frame, Reverse | chưa xác minh | chưa xác minh | chưa xác minh | không có nguồn trong phạm vi tìm |
| Cắt ghép | Picture-in-Picture / Overlay | "Overlay" nằm trong top tính năng lõi 2025 (chưa có mô tả hành vi) | chưa ghi | cao | newsroom 29/12/2025 |
| Cắt ghép | AI Clipper / long video to shorts | "Finds your best cuts automatically" | chưa ghi | chưa có số liệu | https://www.capcut.com/resource/ai-editing-the-capcut-way (13/8/2025) |
| Cắt ghép | Transcript tool | Sửa footage bằng eye-contact correction, xoá filler word, caption | chưa ghi | chưa có số liệu | cùng trang 13/8/2025 |
| Reframe/tỉ lệ | Auto Reframe | Bám chủ thể chính, đổi tỉ lệ sang dọc/vuông | chưa ghi | cao (suy: video ngắn 9:16) | PC page 12/11/2026 |
| Hiệu ứng | Effects (trong đó shake/glitch/motion blur/zoom) | "Effects" là tính năng lõi top 2025. Hướng dẫn bên thứ ba (VideoProc) nói effect Motion blur ở tab Basic, Shake lặp theo từng beat | chưa ghi; Pixflow: free thiếu nhiều effect | cao (Effects top 2025) | newsroom 29/12/2025; VideoProc chỉ snippet tìm kiếm. Tên effect shake/glitch/zoom cụ thể: chưa xác minh trên capcut.com |
| Hiệu ứng | Stabilize | chưa xác minh (tìm không thấy nguồn) | chưa xác minh | chưa xác minh | không có |
| Hiệu ứng | Mask | Chỉ nhắc trong FAQ trang PC, không mô tả | chưa ghi | chưa xác minh hành vi | PC page 12/11/2026 |
| Hiệu ứng | Chroma key | Key green-screen, chỉnh intensity và shadow | chưa ghi | TB (suy) | PC page 12/11/2026 |
| Hiệu ứng | Remove Background / Auto Removal | Một chạm tách người khỏi nền | chưa ghi; Pixflow: AI toolset nằm ở gói trả phí | TB-cao | PC page 12/11/2026; AI page 13/8/2025 |
| Hiệu ứng | Stickers | chưa xác minh | chưa xác minh | chưa xác minh | không có |
| Transition | Transitions | chưa xác minh hành vi cụ thể; AutoCut desktop có tuỳ chọn transition style | Pixflow: free thiếu nhiều transition | TB (suy) | How-to-use-auto-cut 3/2/2026; Pixflow 2026 |
| Chữ/phụ đề | Auto captions | Speech-to-text 16+ ngôn ngữ, tuỳ chọn highlight từ khoá (desktop). Lưu ý: bài CapCut khác ghi "20+" không tìm thấy; chỉ dùng số 16+ | chưa ghi; Pixflow: auto captions có trong khuyến nghị Pro | cao (top AI 2025) | PC page 12/11/2026; newsroom 29/12/2025 |
| Chữ/phụ đề | Caption templates / style (highlight, word, glow, monoline) | Preset phụ đề; word-by-word đồng bộ nhịp lời; text animation | chưa ghi | cao (suy: Text top 2025) | https://www.capcut.com/resource/caption-template (chỉ snippet tìm kiếm; độ tin thấp) |
| Chữ/phụ đề | Text (+ text animation) | "Text" là tính năng lõi dùng nhiều nhất 2025 | chưa ghi | cao | newsroom 29/12/2025 |
| Âm thanh | Text-to-speech | Giọng đọc không cần setup; dùng cho tutorial, explainer, POV | chưa ghi | cao (top AI 2025) | newsroom 29/12/2025 |
| Âm thanh | Voice filter (voice changer) | Hiệu ứng giọng biểu cảm | chưa ghi | cao (top AI 2025) | newsroom 29/12/2025 |
| Âm thanh | Extract audio | Tách audio khỏi video; Pixflow ghi 1 báo cáo user nói thành Pro (chưa xác nhận) | chưa chắc | cao (top lõi 2025) | newsroom 29/12/2025; Pixflow 2026 |
| Âm thanh | Audio tools: loudness normalization, AI vocal isolation, Audio Enhancer (noise reduction) | Chuẩn hoá âm lượng, tách giọng, giảm ồn | chưa ghi | TB (suy) | PC page 12/11/2026 |
| Âm thanh | Audio ducking | chưa xác minh | chưa xác minh | chưa xác minh | không có |
| Âm thanh | Sound effects library, Copyright Check | SFX nền/điện ảnh (free theo trang); kiểm bản quyền audio trước khi đăng | SFX: free (theo trang) | TB | PC page 12/11/2026 |
| Màu | Color grading: HSL, curves, brightness/contrast, filter phim | Chỉnh màu thủ công + filter | chưa ghi; PCMag qua Pixflow: Auto Adjust, Color Match, Color Correction slider là Pro | TB | PC page 12/11/2026; Pixflow 2026 |
| Màu | LUT | chưa xác minh | chưa xác minh | chưa xác minh | không có |
| Màu | Auto Enhance | Làm sáng màu, sắc nét | chưa ghi | TB | AI page 13/8/2025 |
| AI | AI Story Maker (script-to-video) | Chủ đề -> kịch bản + visual + animation | chưa ghi | chưa có số liệu | AI page 13/8/2025 |
| AI | AI Avatar, Lipsync, Mimic Motion, AI Dialogue Scene; thư viện 900+ avatar | Ảnh -> nhân vật nói/chuyển động | chưa ghi | chưa có số liệu | AI page 13/8/2025 |
| AI | Auto Styles (retouch) | Chỉnh khuôn mặt/makeup một chạm | chưa ghi | chưa có số liệu | AI page 13/8/2025 |
| AI | AI Remove, AI Video Translator, AI Image/Video/Music | Xoá đối tượng; dịch video; sinh ảnh/video/nhạc từ prompt | credit-based trên desktop/web (Pixflow, 25/3/2026) | thấp-TB (suy) | AI page 13/8/2025; Pixflow |
| AI | EditPilot (desktop) | Mô tả chỉnh sửa timeline bằng ngôn ngữ tự nhiên | chưa ghi | mới (10/2026), chưa có số liệu | newsroom 27/10/2026 |
| AI | Generative/Interactive Edit | Chọn vùng trong preview rồi sửa trực tiếp | chưa ghi | mới | newsroom 27/10/2026 |
| AI | Seedance 2.0/2.5, Director Mode, Kling/Veo/PixVerse làm model | Sinh/sửa/kéo dài video AI, tính credit | credit; Seedream 5.0 Pro chỉ trả phí (Pixflow) | thấp với dựng thường | Pixflow 2026 (blog) |
| Template | Templates (bao gồm template speed ramp, beat sync, caption) | Template cộng đồng; "Personalized templates" gợi ý theo lượng nội dung và style | premium templates là Pro (help 2/4/2026) | cao (suy từ số lượng trang template trên capcut.com; không có số) | newsroom 27/10/2026; https://www.capcut.com/help/capcut-pro-benefits-updates (2/4/2026) |
| Xuất | Export 4K | Xuất đến 4K; trang PC ghi "không watermark, free" | MÂU THUẪN (xem Conflicts) | TB | PC page 12/11/2026; Pixflow 14/1/2026 |
| Xuất | 60fps, HDR | chưa xác minh (trang PC không nhắc) | chưa xác minh | chưa xác minh | không có |

## Conflicts between sources
- 4K export: trang CapCut PC (12/11/2026) ghi "Exports up to 4K without a watermark" là free. Pixflow (blog, mục 14/1/2026) ghi 4K gắn gói trả phí và tài khoản free không xuất sạch watermark khi dùng asset Pro. Cách đọc của tôi: 4K có thể free nhưng watermark/khoá xuất phát sinh khi dự án dùng asset Pro; chưa chứng minh được. Ưu tiên nguồn chính thức nhưng cần thử trong app.
- Speed curve: trang speed-ramp ghi "everything is available for free"; Pixflow ghi free thiếu nhiều effect/transition. Không mâu thuẫn trực tiếp về speed curve, nhưng không biết preset nào bị khoá.
- Auto captions ngôn ngữ: trang PC ghi 16+; câu hỏi gốc ví dụ "20+" không có nguồn xác nhận. Dùng 16+.
- Trang help "Pro benefits" (2/4/2026) không nói tính năng nào chuyển từ free sang Pro, chỉ nêu "multi-cam editing, advanced color grading" là Pro Tools bị khoá trước đó trên desktop.

## Top tính năng trend (dựa trên thống kê chính thức 2025)
1. Text + caption style (Text là lõi top; caption là trend trung tâm).
2. Auto captions.
3. Effects (shake/glitch/zoom: tên cụ thể chưa xác minh).
4. Overlay (PiP/sticker/ảnh phủ).
5. Extract audio.
6. AutoCut / Beat Sync.
7. Text-to-speech.
8. Voice filter.
9. Speed curve (Montage/Bullet/Hero/Jump Cut), keyframe (suy từ nguồn, không có số).
10. Auto Reframe và template.

## Unknowns
- Stabilize, mask (hành vi), freeze frame, reverse, LUT, audio ducking, motion blur (trang chính thức), stickers, transitions cụ thể, 60fps/HDR có trong CapCut không? · tried: 5 search, 8 fetch, không có trang capcut.com help nào về các mục này trong phạm vi · would settle it: fetch `capcut.com/help` theo từng tính năng hoặc thử trực tiếp trên CapCut desktop.
- Số liệu mức dùng thực tế ngoài top-8 của 2025 · tried: newsroom 2025 chỉ có xếp hạng, không số · would settle it: báo cáo ngành bên thứ ba (Sensor Tower, v.v.) hoặc survey creator.

### Câu hỏi chưa giải quyết (kèm khuyến nghị)
1. BETO MVP có nên coi 60fps/HDR export là chuẩn so với CapCut không?
   - Khuyến nghị: không đưa vào danh sách "còn thiếu so với CapCut" cho đến khi kiểm tra export dialog CapCut thực tế; chỉ ghi 4K xác nhận.
   - Hệ quả nếu chọn sai: thêm việc không cần (HDR rất tốn công) hoặc bỏ sót tính năng creator kỳ vọng.
   - Độ tin cậy: thấp (không có nguồn).
2. Nhóm tính năng nào ưu tiên cho BETO: caption/text vs speed ramp vs beat sync?
   - Khuyến nghị: dùng thống kê CapCut 2025 làm căn cứ ưu tiên: text/caption và auto captions, effects, overlay, AutoCut/beat sync. Speed curve và keyframe giữ ở mức cao nhưng căn cứ chỉ là suy luận.
   - Hệ quả nếu chọn sai: dồn công sức vào tính năng ít được dùng (vd AI avatar/video generation).
   - Độ tin cậy: trung bình (thống kê chính thức nhưng ít chi tiết, không có số).
3. Free/Pro từng tính năng có cần xác minh trước khi so sánh cạnh tranh không?
   - Khuyến nghị: có, nếu BETO dự định positioning "miễn phí"; thử tài khoản free trên desktop Mac để xem nhãn Pro cho speed curve, auto captions, transitions.
   - Hệ quả nếu chọn sai: nhận định sai về lợi thế giá/chức năng so với CapCut.
   - Độ tin cậy: thấp (nguồn mâu thuẫn, nhiều trang không gắn nhãn).
4. Mảng AI generative (Seedance, EditPilot, Director Mode) có thuộc phạm vi BETO không?
   - Khuyến nghị: để ngoài MVP; ghi nhận là xu hướng 2026 của CapCut, tốn credit và phụ thuộc cloud (không phù hợp app Electron + ffmpeg cục bộ).
   - Hệ quả nếu chọn sai: tốn ngân sách và phụ thuộc dịch vụ ngoài sớm.
   - Độ tin cậy: trung bình (đây là nhận định của tôi dựa trên thực tế nguồn nói credit-based trên desktop/web).

## Sources
- https://www.capcut.com/newsroom/capcut-world-la · fetched 2026-12-14 · CapCut World LA, 27/10/2026 · official
- https://www.capcut.com/newsroom/revealing-the-creative-trends-on-capcut-in-2025 · fetched 2026-12-14 · 29/12/2025 · official
- https://pixflow.net/blog/capcut-2026-update/ · fetched 2026-12-14 · changelog bên thứ ba, 2026 · blog
- https://www.capcut.com/resource/ai-editing-the-capcut-way · fetched 2026-12-14 · 13/8/2025 · official (marketing)
- https://capcut.com/resource/pc-professional-video-editor · fetched 2026-12-14 · 12/11/2026 · official (marketing)
- https://www.capcut.com/help/capcut-pro-benefits-updates · fetched 2026-12-14 · 2/4/2026 · official help
- https://capcut.com/tools/speed-ramp · fetched 2026-12-14 · không ngày · official
- https://www.capcut.com/help/how-to-use-auto-cut · fetched 2026-12-14 · 3/2/2026 · official help
- Chỉ thấy trong kết quả tìm kiếm, KHÔNG fetch (không dùng làm căn cứ chính): capcut.com/help/capcut-ui-update-changes; capcut.com/resource/seedance-2-5-is-now-on-capcut-pc; capcut.com/resource/how-to-sync-music-to-video-beats-in-capcut; capcut.com/resource/caption-template; capcut.com/resource/best-speed-ramp-capcut-templates; VideoProc motion-blur tutorial
