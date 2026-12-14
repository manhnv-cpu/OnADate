```yaml
role: researcher
lens: prior-art
research_trigger: Lập danh sách tính năng BETO còn thiếu; cần prior-art ngoài CapCut (app khác + kỹ thuật dựng trend 2025-2026)
claims:
  - claim: Descript cho dựng video bằng cách sửa transcript tự động; có xoá filler word 1 click, Studio Sound, Eye Contact, Green Screen, Overdub/AI voice, captions + dịch.
    evidence: https://www.descript.com/video-editing (fetch 2026-12-14)
    confidence: medium
  - claim: Submagic có caption động (hàng chục style), tô màu từ khoá, emoji, B-roll tự động, SFX AI, xoá khoảng lặng + filler 1 click, Magic Clips (long-to-short + reframe theo người nói), 118 ngôn ngữ, xuất tới 4K 60fps.
    evidence: https://www.submagic.co/ (fetch 2026-12-14)
    confidence: medium
  - claim: OpusClip chọn đoạn nổi bật từ video dài thành short có caption/transition/CTA, ClipAnything theo prompt, ReframeAnything (object tracking giữ chủ thể ở giữa, có tracking thủ công), gói free 60 credit (hoặc 60 phút - trang tự mâu thuẫn).
    evidence: https://www.opus.pro/ (fetch 2026-12-14)
    confidence: medium
  - claim: DaVinci Resolve trang chủ liệt kê bản Free và Studio $295 (số bản ghi trên trang là 21); Magic Mask và text-based editing ghi là Studio-only; Speed Warp ghi Studio (trang Edit); speed ramp bằng curve editor + optical flow/frame blending; mọi thông số keyframe được.
    evidence: https://www.blackmagicdesign.com/products/davinciresolve ; https://www.blackmagicdesign.com/products/davinciresolve/edit (fetch 2026-12-14)
    confidence: medium
  - claim: Trong tập 13,5 triệu clip do OpusClip xử lý, caption có ở 80,2% clip, caption động 78,6%, B-roll 6,0%, text overlay riêng ~4,5%, nhạc dưới 2%. Đây là số liệu nội bộ của một vendor, mẫu thiên về clip do chính Opus tạo.
    evidence: https://www.opus.pro/blog/video-editing-tips (byline 2026-06-03, dateModified 2026-12-10)
    confidence: low
  - claim: Nguồn có số đo cụ thể duy nhất cho nhịp cắt là "brainrot stack" cắt mỗi 0,6-0,8 s, 2-3 lớp dọc xếp chồng; "greenscreen explain" đổi hình mỗi 4-6 s; vox/essay đổi chart mỗi 8-10 s. Không có dữ liệu hiệu quả đi kèm.
    evidence: https://www.opus.pro/blog/editing-aesthetics-dominating-short-form-2026 (2026-05-12, dateModified 2026-12-10)
    confidence: low
  - claim: Captions app (nay thuộc Mirage) ra liên tục 2025-2026 - AI Edit, per-shot eye contact/denoise (7/2025), dịch + dub inline (9/2025), long-to-short (3/2026), Chat to Edit thay Co-Editor (10/2026).
    evidence: https://captions.ai/help/whats-new.md (fetch 2026-12-14)
    confidence: medium
constraints:
  - Hết budget mặc định 5 search / 8 fetch. Nội dung fetch là bản TÓM TẮT do công cụ fetch trả về (mô hình nhỏ), không phải trích nguyên văn trang; số liệu quan trọng nên kiểm lại trên trang gốc trước khi đưa vào spec.
  - Nguồn nhóm "kỹ thuật trend" gần như toàn là blog của vendor (Opus) có lợi ích thương mại; không có báo cáo chính thức của TikTok/Instagram/YouTube trong phạm vi đã fetch.
  - Giá Submagic, Descript (hai mức mỗi gói), InShot, VN, Adobe Express không xác minh được ở mức nguồn chính thức.
options: []
risks:
  - Số "cắt 0,6-0,8 s", "hook 3 s" là heuristic của vendor; dùng làm ngưỡng cứng trong BETO có thể sai.
  - Tên bản Resolve "21" lấy từ trang hiện tại; nếu spec ghi bản khác cần đo lại.
unknowns: [xem mục cuối]
```

## Questions
1. App ngoài CapCut có tính năng nổi bật nào 2025-2026 (Descript, Submagic, Opus Clip, Captions, Resolve, InShot, VN, Adobe)? · đủ khi: tính năng + hành vi + free/trả phí + URL.
2. Kỹ thuật dựng nào đang thịnh trên TikTok/Reels/Shorts 2025-2026, đo được ra sao? · đủ khi: con số (giây, %, tần suất) + nguồn.
3. Loudness/ducking, Voice Isolation, Magic Mask, Speed Warp: hành vi + gói nào? · đủ khi: trang chính thức nêu gói.

Phạm vi thực tế: Q1 trả lời một phần (Descript, Submagic, Opus, Captions, Resolve có nguồn fetch; InShot, VN, Adobe chỉ có lead từ kết quả tìm kiếm). Q2 một phần (chỉ nguồn vendor). Q3 một phần.

## Phần 1 - Bảng tính năng theo app

Ghi chú cột "Gói": F = free, P = trả phí. Ngày = ngày fetch 2026-12-14 (nếu nguồn có ngày khác thì ghi). "(lead)" = chỉ thấy trong kết quả tìm kiếm, chưa fetch trang, độ tin cậy thấp.

### 1A. Descript (https://www.descript.com/video-editing)
| Nhóm | Tính năng | Hành vi (1 câu) | Gói | Ghi chú |
|---|---|---|---|---|
| AI / cắt ghép | Dựng theo transcript | Sửa văn bản transcript tự động thì video bị cắt theo, như soạn tài liệu | P (gói Hobbyist/Creator/Business; trang không nói rõ có free) | Tính năng định danh của app. Chi tiết (word-level, ripple) chưa xác minh |
| Cắt ghép | Xoá filler word | Xoá "ừm, à" 1 click | P | Trang không nêu ngưỡng/độ chính xác |
| Âm thanh | Studio Sound | AI giảm ồn nền, tăng chất giọng | P | Không có số dB/LUFS |
| Âm thanh / AI | Overdub, Regenerate | Clone giọng hoặc giọng AI có sẵn; sửa lời bằng cách gõ chữ | P | Regenerate dùng cùng công nghệ Overdub |
| AI | Eye Contact | Chỉnh mắt nhìn thẳng ống kính khi đọc script | P | - |
| Hiệu ứng | Green Screen | Tách nền để thay nền | P | - |
| Chữ | Captions + dịch | Tạo phụ đề, có dịch | P | Style caption động chưa xác minh |
| Xuất | Giới hạn gói | Hobbyist 1080p, 10 giờ media, 400 AI credit; Creator 4K, 30 giờ, 800 credit; Business 40 giờ, 1.500 credit | P | Trang hiện 2 mức giá mỗi gói ($16/$24, $24/$35, $50/$65), không nói mức nào là hiện hành -> chưa xác minh giá |

### 1B. Submagic (https://www.submagic.co/)
| Nhóm | Tính năng | Hành vi | Gói | Ghi chú |
|---|---|---|---|---|
| Chữ | Caption động | "Dozens of animated styles" | Giá chưa xác minh (trang chỉ link tới Pricing) | - |
| Chữ | Highlight từ khoá | Tô màu từ quan trọng | idem | - |
| Chữ | Emoji tự động | Gắn emoji vào từ được highlight | idem | Tự động theo review trên trang |
| AI | B-roll tự động | Chèn B-roll ở bước AI edit | idem | Nguồn B-roll (stock/AI) chưa xác minh |
| Âm thanh | SFX AI | Liệt kê là tính năng, không có chi tiết | idem | - |
| Cắt ghép | Xoá khoảng lặng + filler | 1 click | idem | Ngưỡng im lặng chưa xác minh |
| AI | Magic Clips | Biến video dài thành nhiều short dọc, mỗi clip có caption và reframe theo người nói | idem | - |
| Chữ | Ngôn ngữ | 118 ngôn ngữ, "99% accuracy" (số tự báo) | idem | - |
| Xuất | Chất lượng | Tới 4K 60fps | idem | - |

### 1C. Opus Clip (https://www.opus.pro/)
| Nhóm | Tính năng | Hành vi | Gói | Ghi chú |
|---|---|---|---|---|
| AI | Long-to-short | Chọn highlight từ video dài, sắp lại thành short có caption, transition, CTA cuối | F (có giới hạn) + P | - |
| AI | ClipAnything | Cắt clip nhiều thể loại (vlog, game, thể thao, phỏng vấn) + tìm khoảnh khắc bằng prompt tự nhiên | - | - |
| Tỉ lệ | ReframeAnything | Đổi tỉ lệ cho từng nền tảng, AI object tracking giữ chủ thể ở giữa; có tracking thủ công | - | Tracking thủ công là chi tiết đáng chú ý cho BETO |
| Chữ | Caption tự động, sửa được | Độ chính xác trang ghi 99% (và 97% ở structured data) - tự mâu thuẫn | - | - |
| Xuất/Template | Brand template, team workspace, API, publish 1 click | - | - | - |
| Gói | Free-forever | 7 ngày trial Pro không cần thẻ; sau đó free "60 credits/tháng" (text) hay "60 phút xử lý/tháng" (structured data) | F | Trang tự không thống nhất |
| Chưa thấy trên trang | Virality score, B-roll | "Không có trên trang này" - không phải nghĩa là app không có | - | chưa xác minh |

### 1D. Captions app / Mirage (https://captions.ai/help/whats-new.md, ngày từng mục theo trang)
| Nhóm | Tính năng | Hành vi | Ngày |
|---|---|---|---|
| AI | Gen AI (ảnh, video, nhạc, SFX, voiceover) | Tạo B-roll/nhạc/âm ngay trong app | 3/2025 |
| Chữ | Multi-language captions | Caption ngôn ngữ gốc + bản dịch cùng lúc | 4/2025 |
| AI | Per-shot Eye Contact & Denoise | Áp từng shot, không chỉ cả video | 7/2025 |
| AI | Inline Transcribe/Translate/Dub | Làm trong lúc dựng | 9/2025 |
| Màu | AI Edit Looks presets | Preset grade/contrast/tone áp cả AI Edit | 10/2025 |
| AI | AI Edit styles mới (Byline, Kai, Grit, Rocket, Sonnet) | 5 style, mỗi style có look + motion riêng | 11/2025 |
| Tỉ lệ | Horizontal AI Edit | Xuất 16:9 | 12/2025 |
| AI | AI Edit V3 | Engine mới, cắt gọn hơn, nhịp tự nhiên hơn (mô tả của trang) | 1/2026 |
| AI | Multiclip AI Edit | Ghép nhiều clip trong 1 phiên | 2/2026 |
| Chữ | AI Emoji cải tiến | Huấn luyện lại model vị trí/thời điểm emoji | 2/2026 |
| AI | Long-to-Short | Tìm đoạn mạnh nhất từ footage dài | 3/2026; iOS 6/2026 |
| Chữ | Negative captions, Background stroke, custom caption template đồng bộ cloud | Style caption mới/lưu template | 3/2026, 6/2026 |
| AI | Clips Chat; Chat to Edit (thay Co-Editor) | Yêu cầu bằng lời để dựng | 8/2026; 10/2026 |
| Giới hạn | Caption tối đa 10 phút (12/2025), transcribe 30 phút (2/2026) | - | - |
Gói free: lead (search) nói free không có AI credit và chỉ 1 caption template - chưa fetch xác minh.

### 1E. DaVinci Resolve (https://www.blackmagicdesign.com/products/davinciresolve ; .../edit)
| Nhóm | Tính năng | Hành vi | Gói | Ghi chú |
|---|---|---|---|---|
| AI / hiệu ứng | Magic Mask | Nằm trong danh sách add-on Studio | P (Studio $295, trả 1 lần theo trang) | Hành vi chi tiết chưa lấy được (trang không mô tả) |
| AI / cắt ghép | Text-based editing | Transcribe clip để dựng theo văn bản | P theo trang chính; trang Edit liệt kê chung "subtitles or text based editing" | Hai trang không cùng nói rõ gói -> xem Conflict |
| Tốc độ | Speed Warp | Retime nâng cao bằng AI (Neural Engine) | P | - |
| Tốc độ | Speed ramp bằng curve editor | Vẽ đường tốc độ; chọn optical flow / frame blending / nearest | Gói không nêu (có thể F) | Đây là khối "speed ramp" của editor chuyên nghiệp |
| Chuyển động | Keyframe mọi thông số + keyframe/curve editor | Nút diamond trong inspector | Gói không nêu | - |
| Chữ | Auto subtitle + import/export TTML, SRT, VTT | Sinh phụ đề đúng thời gian | Không nêu | - |
| Chữ | "More than 100 Fusion title tools" | - | Không nêu | - |
| AI | Facial recognition | Gom clip vào bin theo người | P | - |
| Âm thanh | Voice Isolation | Chỉ nhắc là Fairlight AI effect | chưa xác minh gói | Dialogue Leveler, auto ducking: trang Edit không nhắc -> chưa xác minh |
| Tỉ lệ | Smart reframe | Gắn vào Neural Engine (Studio) | P | Trang Edit không nhắc |
| Giá | Free vs Studio | Bản Free và Studio $295 | - | Số bản trên trang: 21 |

### 1F. Lead chưa fetch (độ tin cậy thấp, chỉ từ kết quả tìm kiếm, KHÔNG dùng làm căn cứ spec)
- InShot (App Store listing): keyframe animation, auto captions (speech-to-text), bilingual subtitles, nền tự xoá 1 chạm, AI Cut (xoá lặng + filler), voice enhance, chroma key. Giá US: $4,99/tháng, $17,99/năm, $49,99 vĩnh viễn (search snippet, theo vùng). URL: https://apps.apple.com/app/id997362197
- Adobe Premiere Rush: ngừng tải 30/9/2025, hỗ trợ kỹ thuật hết 30/9/2026; thay bằng Premiere trên iPhone/Android. URL: https://helpx.adobe.com/premiere-rush/kb/end-of-life.html
- Adobe Premiere trên iPhone: auto caption có animation, khử nền, speech enhancement, Firefly generative, audio keyframes (bản cập nhật 8/2026 theo snippet). URL: https://helpx.adobe.com/premiere/mobile/whats-new/whats-new.html
- VN Video Editor, Adobe Express: chưa xác minh (không có nguồn nào).

## Phần 2 - Bảng kỹ thuật trend

Căn cứ phổ biến: "vendor-dataset" = số liệu nội bộ Opus (13,5 triệu clip do engine Opus xử lý, thiên về clip do Opus tạo, không phải toàn cảnh nền tảng). "blog vendor" = bài của hãng công cụ. Chưa có nguồn chính thức TikTok/IG/YT được fetch.

| # | Kỹ thuật | Hành vi đo được | Nền tảng | Cần tính năng editor | Nguồn + ngày | Mức phổ biến + căn cứ |
|---|---|---|---|---|---|---|
| 1 | Phụ đề động highlight từ | Caption có ở 80,2% clip; animated 78,6%; "one or two words per beat"; đặt text trên ~15% đáy khung để tránh UI nền tảng; kiểu "3 màu, trắng + màu nhấn, nhảy theo cụm" | TikTok/Reels/Shorts (9:16) | ASR có timestamp theo TỪ; style caption theo từ (màu, scale, pop, stroke/nền); highlight từ đang nói; safe area; sửa chữ; template lưu được | https://www.opus.pro/blog/video-editing-tips (2026-06-03); .../editing-aesthetics-dominating-short-form-2026 (2026-05-12); Submagic, Captions (fetch 2026-12-14) | Cao. Căn cứ: vendor-dataset + 3 app độc lập (Submagic, Captions, Opus) đều có |
| 2 | Jump cut nhịp rất nhanh ("brainrot stack") | Cắt mỗi 0,6-0,8 s; 2-3 lớp dọc xếp chồng | TikTok/Reels | Cắt/ripple nhanh; multi-track; xoá khoảng lặng; shortcut cắt | .../editing-aesthetics-dominating-short-form-2026 (2026-05-12) | Trung bình. 1 blog vendor, không có số hiệu quả. Tổng quát chỉ nói "cắt mỗi vài giây" |
| 3 | Split screen / xếp lớp | 2-3 layer dọc cùng lúc | TikTok/Reels | Layout preset; position/scale/crop từng clip; nhiều track video | idem | Trung bình-thấp (1 aesthetic trong danh sách 11) |
| 4 | Hook 3 giây đầu | "Win the first 3 seconds or lose the view" | Cả 3 | Cắt từ giữa clip lên đầu; text hook overlay; thumbnail/đầu video chỉnh được | https://www.opus.pro/blog/video-editing-tips (2026-06-03) | Cao về đồng thuận, thấp về căn cứ số: các con số 1,5 s / 70% completion ở nguồn khác CHƯA xác minh |
| 5 | B-roll overlay | Chỉ 6,0% clip dùng B-roll (vendor-dataset); vox/essay đổi chart/map mỗi 8-10 s | Cả 3 | Track overlay; cắt chèn lên giọng; auto B-roll gợi ý (Submagic, Captions Gen AI) | .../video-editing-tips; .../editing-aesthetics (2026) | Thấp trong dataset nhưng app AI đều coi là tính năng chủ lực -> chưa rõ nhu cầu thật |
| 6 | Green screen explain | Người nói ở 1/3 trái hoặc phải; thay hình nền mỗi 4-6 s | TikTok/Reels/Shorts | Chroma key hoặc AI tách nền; PiP; đổi nền theo nhịp | .../editing-aesthetics (2026-05-12); Descript Green Screen (2026-12-14) | Trung bình, 1 blog |
| 7 | Talking-head tĩnh + hard-cut | 1 góc, không cắt hình, không B-roll; "hard-cut paragraphs only"; caption lệch tâm nhẹ | Cả 3 | Silence/filler removal; caption | .../editing-aesthetics (2026) | Trung bình, bài nói "dozens of $1M-ARR creators" không có dataset |
| 8 | Audio ducking + loudness | Hạ nhạc dưới thoại; "normalize to the platform"; thu 20-30 s room tone | Cả 3 | Ducking tự động hoặc keyframe âm lượng; loudness normalize; đo LUFS | .../video-editing-tips (2026) | Nguồn KHÔNG cho số dB hay LUFS -> chưa xác minh. Nhạc chỉ <2% clip (dataset thiên lệch) |
| 9 | Audio-reactive loop | Loop 8-30 s, không narrative, hình chạy theo đỉnh âm | TikTok/Reels | Phân tích âm thanh -> điều khiển thông số (beat sync) | .../editing-aesthetics (2026) | Thấp; 1 mục |
| 10 | Text overlay riêng | ~4,5% clip | - | Text layer + animation | .../video-editing-tips | Thấp trong dataset |
| 11 | Long-to-short / repurpose | Tính năng chủ lực của Opus, Submagic, Captions (3/2026) | Cả 3 | Chọn đoạn từ transcript, reframe 9:16, caption | các trang app, 2026 | Cao ở mức "app đều làm"; hiệu quả với viewer chưa xác minh |
| 12 | Dịch + dub caption đa ngôn ngữ | Captions: caption + bản dịch cùng lúc (4/2025), dub inline (9/2025); Submagic 118 ngôn ngữ | Cả 3 | Dịch caption, nhiều track chữ | https://captions.ai/help/whats-new.md | Trung bình |
| 13 | Zoom punch-in (vd 100->115% trong 0,2 s) | CHƯA XÁC MINH - không nguồn nào đã fetch nêu số | - | Keyframe scale + easing (Resolve có keyframe mọi thông số) | - | Chưa xác minh |
| 14 | Speed ramp | CHƯA XÁC MINH số đo trend; editor chuyên nghiệp: curve editor + optical flow | - | Speed curve; frame interpolation | https://www.blackmagicdesign.com/products/davinciresolve/edit | Chưa xác minh mức phổ biến |
| 15 | Beat sync | CHƯA XÁC MINH (chỉ có audio-reactive loop ở #9) | - | Beat detection, snap clip theo nhịp | - | Chưa xác minh |

Ghi chú cách đọc: các kỹ thuật 1, 4, 11 có nhiều nguồn độc lập nhất; 13-15 là dự đoán từ kiến thức chung của người hỏi, báo cáo này KHÔNG có bằng chứng.

## Findings (Q1, Q2, Q3)

### Q1 Tính năng nổi bật
- Answer: ba nhóm lặp lại ở nhiều app độc lập: (a) caption word-level động + emoji + template, (b) dựng/cắt dựa transcript (Descript, Resolve Studio, Submagic xoá lặng), (c) AI long-to-short + reframe (Opus, Submagic, Captions). Thêm AI hỗ trợ giọng (Studio Sound, Eye Contact, Denoise).
- Evidence: "Edit video by editing its automatic transcript" (tóm tắt fetch) · https://www.descript.com/video-editing · 2026-12-14 · tier vendor
- Confidence: medium · bản tóm tắt qua công cụ fetch, chưa kiểm trên trang gốc.

### Q2 Kỹ thuật trend
- Answer: chỉ caption động và hook 3 s có nhiều nguồn; nhịp cắt, split screen, green screen explain chỉ có số từ 1 blog vendor; zoom/ramp/beat sync không có số.
- Evidence: "Captions in 80.2% of clips; animated captions in 78.6%" (tóm tắt fetch) · https://www.opus.pro/blog/video-editing-tips · 2026-06-03 · tier vendor
- Confidence: low-medium · tự báo cáo của vendor, mẫu thiên lệch.

### Q3 Loudness, ducking, Voice Isolation, Magic Mask, Speed Warp
- Answer: Magic Mask, Speed Warp, facial recognition ghi Studio; Voice Isolation chỉ được nhắc là Fairlight AI effect, không rõ gói; ducking/Dialogue Leveler không có trong trang đã fetch. Số LUFS/dB: không nguồn nào nêu. Descript có Studio Sound (giảm ồn) nhưng không có ducking trong trang.
- Evidence: "DaVinci Resolve Studio has advanced speed warp" (tóm tắt fetch) · https://www.blackmagicdesign.com/products/davinciresolve/edit · 2026-12-14 · tier official
- Confidence: medium cho gói Studio; low cho phần còn lại (chưa xác minh).

## Conflicts between sources
1. Trang chủ Resolve (tóm tắt) xếp text-based editing vào add-on Studio; trang Edit chỉ nói "transcribe clips for subtitles or text based editing" không nêu gói. Đọc của tôi: coi là Studio cho tới khi kiểm trang Tech Specs.
2. Opus: "60 credits/tháng" vs "60 phút xử lý/tháng" trên cùng trang; độ chính xác caption 99% vs 97%. Đọc của tôi: không dùng làm ràng buộc.
3. Descript: mỗi gói hiện hai mức giá. Chưa rõ mức nào hiện hành (có thể là trả theo tháng vs theo năm - đây là suy đoán của tôi, trang không nói).

## Options
Không được yêu cầu. Quan sát (không phải quyết định): các tính năng xuất hiện ở từ 3 app trở lên trong dữ liệu đã fetch là word-level captions + style, silence/filler removal, long-to-short + reframe 9:16, auto B-roll/emoji, dịch/dub caption.

## Unknowns (cần quyết ở cuối)
1. Nguồn chính thức nền tảng (TikTok Creative Center, Meta, YouTube) có xác nhận nhịp cắt/hook/độ dài caption không?
   - Khuyến nghị: Giao researcher khác fetch TikTok Creative Center + YouTube Creator Academy + Meta for Creators trước khi đặt ngưỡng cứng trong spec; trước mắt coi "hook 3 s", "cắt 0,6-0,8 s" chỉ là gợi ý.
   - Hệ quả nếu chọn sai: BETO xây preset/mặc định theo heuristic vendor, người dùng thực tế dựng nhịp khác -> mặc định ít giá trị.
   - Độ tin cậy: thấp (hiện chỉ có blog vendor).
2. Số đo zoom punch-in, speed ramp, beat sync trong video trend là bao nhiêu?
   - Khuyến nghị: Không đặt số cụ thể trong spec; làm keyframe scale + speed curve + easing có tham số chỉnh được, thu số từ người dùng thật khi có.
   - Hệ quả nếu chọn sai: ép preset sai (vd zoom quá chậm/nhanh) hoặc bỏ sót tính năng creator cần.
   - Độ tin cậy: thấp (0 nguồn đã fetch).
3. InShot, VN Video Editor, Adobe Premiere iPhone/Express: tính năng + giá thật 2025-2026?
   - Khuyến nghị: Fetch App Store/Play listing + trang whats-new chính thức (helpx.adobe.com/premiere/mobile/whats-new/whats-new.html, inshot.com, vlognow.me) ở lượt nghiên cứu sau; dùng mục 1F chỉ như gợi ý.
   - Hệ quả nếu chọn sai: danh sách tính năng thiếu thiếu nhóm "mobile editor" (keyframe nhanh, template, auto cut) hoặc đánh giá sai giá cạnh tranh.
   - Độ tin cậy: thấp (chỉ snippet tìm kiếm).
4. Voice Isolation, auto ducking, Dialogue Leveler của Resolve thuộc gói nào và làm gì (dB/LUFS)? Hành vi Magic Mask?
   - Khuyến nghị: Fetch tài liệu Resolve (manual/Fairlight) hoặc trang Tech Specs trước khi so sánh gói; nếu BETO muốn ducking, tham chiếu manual thay vì trang marketing.
   - Hệ quả nếu chọn sai: ghi nhầm tính năng free/Studio, thiết kế ducking sai ngưỡng.
   - Độ tin cậy: thấp.
5. Dựng theo transcript của Descript đi sâu tới đâu (xoá chữ = ripple cut, undo, word-level, quản lý khoảng lặng)? Có phần free không?
   - Khuyến nghị: Fetch trang help Descript "Edit video by editing text" trước khi chốt phạm vi "dựng theo transcript" cho BETO.
   - Hệ quả nếu chọn sai: scope MVP phình nếu hiểu là toàn bộ Descript, hoặc quá hẹp nếu chỉ làm caption.
   - Độ tin cậy: thấp-trung bình (chỉ trang marketing).
6. Auto B-roll của Submagic/Captions lấy nguồn nào (stock, AI generate, thư viện riêng) và giấy phép ra sao?
   - Khuyến nghị: Kiểm help center từng app; BETO nếu muốn tính năng này cần quyết sớm có kho B-roll bản quyền hay chỉ gợi ý từ thư viện người dùng.
   - Hệ quả nếu chọn sai: rủi ro bản quyền hoặc phí API phát sinh.
   - Độ tin cậy: thấp (chưa thấy trong nguồn đã fetch).

## Sources
- https://www.blackmagicdesign.com/products/davinciresolve · fetched 2026-12-14 · DaVinci Resolve trang chủ · tier official (tóm tắt qua công cụ fetch)
- https://www.blackmagicdesign.com/products/davinciresolve/edit · fetched 2026-12-14 · Resolve Edit page · tier official (tóm tắt)
- https://www.submagic.co/ · fetched 2026-12-14 · Submagic · tier vendor (tóm tắt)
- https://www.opus.pro/ · fetched 2026-12-14 · OpusClip · tier vendor (tóm tắt)
- https://www.descript.com/video-editing · fetched 2026-12-14 · Descript · tier vendor (tóm tắt)
- https://captions.ai/help/whats-new.md · fetched 2026-12-14 · Captions What's New · tier official/help center (tóm tắt)
- https://www.opus.pro/blog/editing-aesthetics-dominating-short-form-2026 · fetched 2026-12-14 · Opus blog (byline 2026-05-12, dateModified 2026-12-10) · tier vendor
- https://www.opus.pro/blog/video-editing-tips · fetched 2026-12-14 · Opus blog (byline 2026-06-03, dateModified 2026-12-10) · tier vendor
- https://apps.apple.com/app/id997362197 · not fetched (chỉ thấy trong kết quả search) - InShot App Store
- https://helpx.adobe.com/premiere-rush/kb/end-of-life.html · not fetched (chỉ thấy trong kết quả search) - Rush EOL
- https://helpx.adobe.com/premiere/mobile/whats-new/whats-new.html · not fetched (chỉ thấy trong kết quả search) - Premiere iPhone what's new
- https://www.capcut.com/create/short-form-video-hooks và các blog dev.to/shortgenius/klap trong kết quả tìm kiếm · not fetched; không có claim nào dựa vào chúng
