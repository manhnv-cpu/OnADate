# Tính năng BETO còn thiếu để dựng video theo trend (2026-12-14)

Tổng hợp từ 2 báo cáo nghiên cứu cùng ngày:
- `researcher-261214-capcut-features-2025-2026.md` (gọi tắt **[CC]**)
- `researcher-261214-other-editors-and-trend-techniques.md` (gọi tắt **[OT]**)

Mốc so sánh là `beto-exchange/capabilities/CAPABILITIES.md` (lập 14/12 từ commit `d74f367`). Mốc này đã được đối chiếu lại với code:
- `src/shared/project/project-schema-defs.ts` chỉ cho tỉ lệ `16:9`/`9:16`, không có speed/transform/keyframe.
- `position` trong schema chỉ áp cho text.
- `src/main` không dùng `setpts`, `atempo`, `loudnorm`, `acrossfade`, `chromakey`, `boxblur`, `zoompan`.

Chỉ là báo cáo: không tạo task, không đổi phạm vi. Thêm tính năng là thay đổi phạm vi, owner chốt.

## Độ tin cậy của nguồn
- **Số liệu dùng nhiều nhất chỉ có 2 nguồn.**
  - CapCut newsroom 29/12/2025 [CC]: chỉ có xếp hạng, không có con số. Lõi: Text, Effects, Extract audio, Overlay. AI: Auto captions, AutoCut, Voice filter, Text-to-speech.
  - Dataset 13,5 triệu clip của Opus [OT]: caption 80,2%, caption động 78,6%, B-roll 6,0%. Đây là số liệu của nhà cung cấp, mẫu lệch về clip do chính Opus tạo.
- Không lấy được nguồn chính thức nào của TikTok/Instagram/YouTube về nhịp cắt.
- Nhịp "0,6–0,8 s/cắt" và "hook 3 giây" là heuristic của blog nhà cung cấp.
- Mức phổ biến ghi "(suy)" là suy luận từ nguồn, không phải số đo.

## Bảng tính năng thiếu theo nhóm

Cột viết tắt:
- **Khả thi:** **D** = dễ (ffmpeg có sẵn filter, preview WebGL làm được); **V** = vừa (cần thêm mô hình dữ liệu hoặc UI mới); **K** = khó (cần AI/model hoặc engine mới).
- **KL** (khối lượng, thô): S ≤ 1 tuần, M 1–3 tuần, L > 3 tuần.

### 1. Nền tảng chuyển động (nhiều tính năng trend phụ thuộc nhóm này)
| Tính năng | App đã có | Phổ biến | Khả thi với BETO | Ưu tiên | KL |
|---|---|---|---|---|---|
| Transform clip: position / scale / crop / rotate / opacity | CapCut (keyframe position, scale, opacity) [CC]; Resolve [OT] | cao (suy) | V: thêm `transform` vào clip schema; export dùng `scale`/`crop`/`overlay`; preview dùng ma trận WebGL | **P1** | M |
| Keyframe theo thời gian cho transform, opacity, volume (có easing) | CapCut [CC]; Resolve "keyframe mọi thông số" [OT] | cao (suy: nền của zoom/pan trend) | V–K: nội suy phía preview; export bằng biểu thức ffmpeg theo `t` hoặc render từng đoạn | **P1** | L |
| Zoom punch-in / Ken Burns (preset dựng trên keyframe) | CapCut effects [CC]; trend [OT] | cao (suy; chưa có số đo) | D khi đã có keyframe | **P1** | S |
| Picture-in-picture / overlay có vị trí, split screen 2–3 lớp | CapCut "Overlay" top lõi 2025 [CC]; trend split screen [OT] | cao | D khi đã có transform | **P1** | S |
| Tỉ lệ 1:1, 4:5 | phổ biến mọi app | TB | D: thêm enum `aspect` + preset export | P2 | S |
| Auto reframe 16:9 → 9:16 bám chủ thể | CapCut [CC]; Opus ReframeAnything, Submagic [OT] | cao (suy) | K: cần detect/track chủ thể. Bản thủ công là keyframe position | P3 | L |
| Motion tracking (chữ/sticker bám chủ thể) | CapCut [CC] | TB | K | P3 | L |

### 2. Tốc độ & thời gian
| Tính năng | App đã có | Phổ biến | Khả thi | Ưu tiên | KL |
|---|---|---|---|---|---|
| Đổi tốc độ hằng (0,25×–4×), giữ cao độ audio | mọi app | cao | D–V: `setpts` + `atempo`; ảnh hưởng timeline µs và proxy | **P1** | M |
| Speed ramp / speed curve (preset Montage, Bullet, Jump Cut, Hero, custom) | CapCut [CC]; Resolve curve editor [OT] | cao (suy) | V–K: tốc độ biến thiên cần ánh xạ thời gian theo đoạn | P2 | L |
| Slow-mo mượt (optical flow / frame blending) | CapCut Optical Flow [CC]; Resolve Speed Warp (Studio) [OT] | TB | V: `minterpolate` chậm, cần render nền | P3 | M |
| Freeze frame, reverse | Resolve; CapCut chưa xác minh [CC] | TB (chưa xác minh) | D: trích khung / filter `reverse` (tốn RAM, nên render ra file trung gian) | P2 | S |

### 3. Chữ & phụ đề (nhóm trend mạnh nhất theo cả 2 nguồn)
| Tính năng | App đã có | Phổ biến | Khả thi | Ưu tiên | KL |
|---|---|---|---|---|---|
| Phụ đề tự động từ giọng nói (có tiếng Việt) | CapCut 16+ ngôn ngữ [CC]; Submagic 118 ngôn ngữ, Captions, Descript, Resolve [OT] | **cao** (top AI 2025 [CC]; caption 80,2% [OT]) | K: chạy model local (vd whisper.cpp) hoặc dịch vụ ngoài. Thêm phụ thuộc mới, owner chốt | **P1** | L |
| Phụ đề động từng từ: highlight / karaoke, pop, preset style | CapCut caption templates [CC]; Submagic, Captions, Opus [OT] | **cao** (78,6% caption động [OT]) | V: cần timing theo từ; burn-in bằng ASS (libass) hoặc render text từng đoạn | **P1** | M |
| Text animation (pop, typewriter, bounce, slide) | CapCut [CC] | cao (Text top lõi 2025) | V: dùng chung cơ chế keyframe + text | **P1** | M |
| Vị trí / style phụ đề tuỳ chỉnh (an toàn với UI nền tảng, ~15% đáy) | mọi app [OT] | cao | D: hiện cố định y 0,9 | P2 | S |
| Emoji tự động theo từ khoá | Submagic, Captions [OT] | TB | V–K | P3 | M |
| Font ngoài bộ cài sẵn | mọi app | TB | D–V: nạp font file + đưa vào export | P2 | S |

### 4. Cắt ghép thông minh
| Tính năng | App đã có | Phổ biến | Khả thi | Ưu tiên | KL |
|---|---|---|---|---|---|
| Xoá khoảng lặng tự động (silence removal) | CapCut AutoCut Speech Pause [CC]; Descript, Submagic [OT] | cao (trend talking-head hard-cut [OT]) | D–V: `silencedetect` có sẵn trong ffmpeg đi kèm → đề xuất điểm cắt | **P1** | M |
| Beat markers + cắt theo nhịp nhạc (beat sync) | CapCut AutoCut Beat Sync, beat markers [CC] | TB–cao (suy) | V: cần phát hiện onset/nhịp (không có filter sẵn) | P2 | M |
| Dựng theo transcript, xoá filler word | Descript, Resolve Studio, CapCut Transcript tool [CC][OT] | TB | K: phụ thuộc phụ đề tự động | P3 | L |
| Long video → nhiều short | CapCut AI Clipper; Opus, Captions [OT] | TB (chưa có số liệu) | K | P3 | L |

### 5. Hiệu ứng & transition
| Tính năng | App đã có | Phổ biến | Khả thi | Ưu tiên | KL |
|---|---|---|---|---|---|
| Transition trend: whip pan, zoom, slide, flash, wipe, glitch | CapCut (chưa xác minh từng loại) [CC] | TB (suy) | D–V: `xfade` có sẵn nhiều kiểu (wipe, slide, zoomin, fadewhite…), preview cần shader tương ứng | P2 | M |
| Effect: shake, blur, glitch, motion blur, flash | CapCut Effects top lõi 2025 [CC] | cao (top lõi) | V: một phần ffmpeg (`boxblur`, `crop` theo `t`); shake cần keyframe | P2 | M |
| Sticker / ảnh PNG overlay | CapCut (chưa xác minh) [CC] | TB | D khi có transform | P2 | S |
| Chroma key (green screen) | CapCut [CC]; Descript [OT]; trend green screen explain [OT] | TB | D–V: `chromakey`/`colorkey` cần có trong build ffmpeg của BETO (chưa kiểm) | P2 | M |
| Remove background bằng AI (không cần phông xanh) | CapCut [CC] | TB–cao | K: cần model segmentation | P3 | L |
| Stabilize | Resolve; CapCut chưa xác minh | thấp–TB | V: `vidstab` (cần build ffmpeg có lib) | P3 | M |

### 6. Âm thanh
| Tính năng | App đã có | Phổ biến | Khả thi | Ưu tiên | KL |
|---|---|---|---|---|---|
| Chuẩn hoá loudness theo nền tảng (LUFS) | CapCut [CC]; trend [OT] | TB | V: `loudnorm` không có trong build ffmpeg đi kèm (chưa kiểm build của OnADate); có thể dùng `volumedetect` + gain | P2 | S |
| Ducking nhạc theo giọng | trend [OT]; CapCut chưa xác minh | TB | D–V: `sidechaincompress` (cần kiểm build), hoặc keyframe volume | P2 | M |
| Audio crossfade | mọi app | TB | D: `acrossfade` | P2 | S |
| Khử ồn / tách giọng | CapCut [CC]; Descript Studio Sound, Resolve Voice Isolation [OT] | TB | V–K: `afftdn`/`arnndn` (chất lượng thấp hơn AI) | P3 | M |
| Text-to-speech, voice changer | CapCut (top AI 2025) [CC] | cao | K: TTS tiếng Việt cần model/dịch vụ | P3 | L |
| Thư viện SFX | CapCut [CC]; Submagic [OT] | TB | V: bản quyền nội dung là vấn đề chính | P3 | M |

### 7. Màu
| Tính năng | App đã có | Phổ biến | Khả thi | Ưu tiên | KL |
|---|---|---|---|---|---|
| Nhiệt độ màu, tint, HSL, curves | CapCut [CC] | TB | V: `colortemperature`, `curves`, `hue` + shader preview | P2 | M |
| LUT (.cube) | Resolve; CapCut chưa xác minh | TB | V: `lut3d` + preview 3D texture | P2 | M |
| Filter/look preset | CapCut [CC]; Captions AI Edit Looks [OT] | TB | D sau khi có LUT/curves | P3 | S |

### 8. Điều khiển & xuất file
| Tính năng | App đã có | Phổ biến | Khả thi | Ưu tiên | KL |
|---|---|---|---|---|---|
| Export không cần giao diện (CLI) | API của Opus [OT] | — (cần cho đội studio) | V: đã có FR-001 trong `beto-exchange` | **P1** | M |
| Template (lưu và áp lại bố cục, style, hiệu ứng) | CapCut templates [CC] | cao (suy) | V: định dạng template dựa trên project JSON | P2 | M |
| Export 4K / 60fps | CapCut (4K), Submagic (4K 60fps) [CC][OT] | TB | D–V: nâng giới hạn preset; 60fps project đã có trong schema | P3 | S |
| AI generative (EditPilot, Seedance, AI avatar, script-to-video) | CapCut 2026 [CC] | thấp với dựng thường | K: ngoài phạm vi một editor offline | Ngoài phạm vi | — |

## Top 10 đề xuất P1 (theo thứ tự)
1. **Transform clip** (position/scale/crop/opacity). Nền của PiP, split screen, zoom, Ken Burns, sticker; không có thì clip lệch tỉ lệ chỉ letterbox.
2. **Keyframe + easing** cho transform, opacity, volume. Biến hầu hết hiệu ứng trend thành preset, không phải code riêng từng effect.
3. **Phụ đề động từng từ** (highlight/karaoke, preset style). Caption động là tín hiệu trend mạnh nhất có số liệu (78,6% [OT]).
4. **Phụ đề tự động từ giọng nói** (có tiếng Việt). Top AI 2025 của CapCut, và là đầu vào cho mục 3 và cho dựng theo transcript.
5. **Đổi tốc độ hằng** + giữ cao độ. Tính năng cơ bản app nào cũng có; là bước đầu của speed ramp.
6. **Zoom punch-in / Ken Burns preset.** Rẻ khi đã có keyframe, dùng rất nhiều trong talking-head.
7. **PiP / overlay có vị trí + split screen preset.** "Overlay" nằm trong top tính năng lõi 2025 của CapCut.
8. **Text animation** (pop, typewriter, bounce). Text là tính năng lõi số 1 năm 2025 của CapCut.
9. **Xoá khoảng lặng tự động.** `silencedetect` đã có trong ffmpeg đi kèm; hợp trend talking-head hard-cut.
10. **CLI export (FR-001).** Đội studio cần để dựng tự động; mở đường cho template.

Thứ tự phụ thuộc: 1 → 2 → (6, 7, 8). 4 → 3. Mục 5, 9, 10 độc lập.

## Chưa kiểm chứng
- Build ffmpeg của OnADate (`vendor/ffmpeg`) có các filter `chromakey`, `loudnorm`, `sidechaincompress`, `vidstab`, `minterpolate`, `lut3d`, `ass`/`subtitles` (libass) hay không. Mới biết build đi kèm BETO.app thiếu `ebur128`/`select`/`eq`.
- Free/Pro của từng tính năng CapCut: phần lớn nguồn không ghi.
- InShot, VN, Adobe Express: chưa fetch được nguồn, chỉ có snippet [OT].
- Ước lượng khối lượng là thô, chưa qua planner.

## Câu hỏi treo

**Q1. Có đưa AI (phụ đề tự động, sau này TTS/tách nền) vào BETO không, và chạy local hay qua dịch vụ ngoài?**
- Khuyến nghị: chạy local bằng model nhỏ (vd whisper.cpp) cho phụ đề tự động trước. Không gửi media của người dùng ra ngoài, hợp với app offline hiện tại.
- Hệ quả nếu chọn sai: local thì bản cài to hơn và chạy chậm trên máy yếu (đổi model được). Dịch vụ ngoài thì lộ media và tốn phí theo phút, khó rút lại khi người dùng đã quen.
- Độ tin cậy: trung bình. Chưa đo tốc độ và độ chính xác tiếng Việt của model local trên máy mục tiêu.

**Q2. Thứ tự làm: nhóm chuyển động (transform + keyframe) trước, hay nhóm phụ đề trước?**
- Khuyến nghị: transform + keyframe trước. Nó mở khoá 4 trong top 10 và dùng chung cho text animation.
- Hệ quả nếu chọn sai: làm phụ đề trước thì có giá trị nhanh cho trend caption, nhưng text animation phải viết riêng rồi refactor khi có keyframe. Làm keyframe trước thì đội studio chờ caption lâu hơn khoảng 3–4 tuần.
- Độ tin cậy: trung bình. Dựa trên phụ thuộc kỹ thuật; chưa có dữ liệu đội studio cần gì nhất (edith và trend-advisor sẽ cho thêm sau khi phân tích video mẫu).

**Q3. Có nên kiểm build `vendor/ffmpeg` trước khi lập plan?**
- Khuyến nghị: có. Chạy `vendor/ffmpeg/... -filters` và đối chiếu danh sách filter ở mục "Chưa kiểm chứng", vì nhiều ước lượng "D" phụ thuộc vào đó.
- Hệ quả nếu chọn sai: bỏ qua thì plan có thể giả định filter không tồn tại, phải build lại ffmpeg (tốn tuần). Kiểm thì chỉ mất vài phút.
- Độ tin cậy: cao. Đã thấy build đi kèm BETO.app thiếu nhiều filter.
