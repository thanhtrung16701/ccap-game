# CLAUDE.md

Hướng dẫn cho Claude Code khi làm việc trong thư mục `Game/`.

## Đây là gì

Game học tập và mô phỏng cho nội dung CCAP (Claude Certified Architect – Professional). Đây là công cụ học **lâu dài**, không gắn với ngày thi nào (kỳ thi dự kiến 6/12/2026 đã bị hủy do phía tổ chức). Nguồn nội dung là [CCAP_ontap.md](CCAP_ontap.md): 6 nguyên tắc, 10 kiểu bẫy T1–T10, 7 domain với bảng "Quy tắc quyết định" (Tình huống → Chọn), bảng con số, checklist.

Mục tiêu: người chơi luyện **ra quyết định như kiến trúc sư**, không học thuộc tính năng. Mỗi dòng "Tình huống → Chọn" trong tài liệu là hạt giống cho một màn chơi hoặc một mô phỏng.

Toàn bộ chữ hiển thị cho người dùng, comment và README viết **tiếng Việt**. Thuật ngữ kỹ thuật (prompt caching, RBAC, HOTSPOT, defer_loading…) giữ nguyên tiếng Anh.

## Ranh giới thư mục (quan trọng)

- Chỉ đọc và ghi trong `d:\AI\Cert\Game`. **Không** đọc, sửa, import hay chạy script từ `d:\AI\Cert\CCAP` hoặc thư mục cha, kể cả khi thấy file liên quan. Dự án này tách biệt hoàn toàn với CCAP Study Hub.
- Cần nội dung gì thì lấy từ `CCAP_ontap.md`, hoặc hỏi người dùng. Không mượn dữ liệu câu hỏi từ nơi khác.
- Không sửa `CCAP_ontap.md`. Đây là tài liệu nguồn. Phát hiện sai hoặc mâu thuẫn thì báo người dùng.
- Số "câu 66, 138…" trong tài liệu là số câu của một ngân hàng đề bên ngoài, không có trong thư mục này. Chỉ giữ làm trường `refQ` (siêu dữ liệu), **không** chép lại nội dung câu và không bịa nội dung câu đó.

## Công nghệ và ràng buộc

- Sản phẩm là **một file HTML tự chứa** (HTML + CSS + JS thuần), mở là chạy, không cần server. Không tải thư viện từ CDN: game phải chơi được offline. Người chơi không cần cài gì.
- Nguồn nằm ở `src/` (nhiều file, dễ bảo trì), một script build bằng Python stdlib ghép thành `CCAP_Game.html`. File HTML sinh ra **không sửa tay**; sửa nguồn rồi build lại.
- Giữ code đủ gọn để về sau bọc thành PWA (manifest + service worker) mà không phải viết lại: không phụ thuộc `file://` ở logic, đường dẫn tương đối.
- Mọi "Claude" trong mô phỏng là **giả lập tất định** (kịch bản có sẵn, chạy cục bộ). Không gọi API thật, không cần API key. Nếu sau này muốn thêm lab gọi API thật thì phải hỏi người dùng trước, mặc định tắt, và không ghi key vào file.
- Bố cục co giãn tới màn hình điện thoại, thao tác chính dùng được bằng bàn phím, tương phản đủ ở cả sáng/tối.

## Tiến độ người chơi (dữ liệu lâu dài)

- Lưu `localStorage` key `ccap-game-v1`, bọc mọi đọc/ghi trong try/catch; không có storage thì game vẫn chạy.
- Có trường `schemaVersion` trong dữ liệu lưu. Đổi cấu trúc lưu thì viết hàm migrate, **không** làm mất tiến độ cũ.
- Tiến độ khóa theo **id ổn định** của tình huống/mô phỏng (vd. `d3-rbac-001`), không theo số thứ tự hay vị trí trong danh sách. Không đổi id đã phát hành; muốn thay nội dung lớn thì tạo id mới và đánh dấu id cũ `retired`.
- Có chức năng xuất/nhập tiến độ ra file JSON để sao lưu hoặc chuyển máy.

## Lệnh

```powershell
py build.py                    # kiểm dữ liệu rồi ghép src/ thành CCAP_Game.html (lỗi dữ liệu thì dừng)
py tools/check_data.py         # chỉ kiểm dữ liệu
node tests/smoke.mjs [thư-mục-ảnh]   # mở game trong Chrome headless, thao tác thật, chụp ảnh nếu có tham số
```

Smoke test không cần cài gói (dùng WebSocket có sẵn của Node 22+ và DevTools Protocol), tự tìm Chrome/Edge hoặc đọc biến `CHROME`. Sau khi sửa giao diện, chạy với thư mục ảnh và **xem ảnh chụp**: test logic không bắt được lỗi hiển thị.

## Cấu trúc

Dữ liệu tách khỏi logic để thêm nội dung mà không đụng code game:

```
Game/
  CCAP_ontap.md          nguồn, chỉ đọc
  build.py               kiểm dữ liệu + ghép src/ thành CCAP_Game.html; cập nhật tools/ids_lock.json
  CCAP_Game.html         sản phẩm sinh ra, không sửa tay
  src/
    index.html           template, có chỗ giữ /*__CSS__*/ /*__DATA__*/ /*__JS__*/ /*__BUILD__*/
    styles.css           màu là biến trên :root, có bản tối
    data/
      principles.json traps.json domains.json facts.json
      cases/d1.json … d7.json      tình huống, mỗi domain một file
      sims/<id>.json               dữ liệu mô phỏng; trường kind: layers (d3_layers), waves (d5_waves), lab (d4_lab)
      world.json                   thị trấn, địa điểm và ô đứng [x, y, z], đạo cụ hợp lệ, động từ kịch bản, nhãn kết quả
      cast.json                    nhân vật cố định: ngoại hình, vai, tính cách
      scenes/<caseId>.json         Hiện trường của một hồ sơ (tên file = id hồ sơ)
    engine/core.js       G.el, G.fill, G.highlight, chỉ mục dữ liệu G.idx
    engine/store.js      tiến độ localStorage, schemaVersion, migrate, xuất/nhập
    engine/fx.js         G.fx: âm thanh Web Audio (play, log), giọng nhân vật (syllables, babble, speak, voiceMode, hush), pop/shake, burst (hạt canvas), floatText; G.xp(), G.rank() tính từ tiến độ
    ui/art.js            G.art: biểu tượng 7 domain, tranh bàn vẽ, icon loa; bộ lọc nét vẽ tay #sk (chuỗi SVG tĩnh, được dùng innerHTML)
    scenes/props.js      đạo cụ SVG và phông nền theo địa điểm
    scenes/actors.js     bộ dựng nhân vật (tóc, áo, phụ kiện, 5 nét mặt)
    scenes/stage.js      G.stage: logic thuần initial/reduce/run/afterIntro/finalState + sân khấu SVG, phụ đề, bỏ qua
    modes/cases.js       Hồ sơ tình huống (route #/case/<id>[/hien-truong|/ky-thuat])
    modes/scene.js       màn Hiện trường + G.sceneReplay (phát lại hậu quả sau khi chấm)
    sims/layers.js       kind "layers": G.sims.evaluateLayers (hàm thuần) + G.sims.openLayers; vẽ mặt cắt tòa nhà, mỗi yêu cầu là một nhân vật (trường actor của threat)
    sims/waves.js        kind "waves" (D5 phòng thủ theo đợt): G.sims.evaluateWave/evaluateWaves (thuần) + G.sims.openWaves; hành lang có cổng theo chặng
    sims/lab.js          kind "lab" (D4 phòng thí nghiệm eval): G.sims.labVersion/labBest/evaluateLab (thuần) + G.sims.openLab; biểu đồ dev vs giữ riêng
    sims/hub.js          G.sims.open: #/sim liệt kê mọi mô phỏng, #/sim/<id> mở theo kind
    ui/views.js ui/app.js   Tổng quan, Sổ tay; điều hướng theo hash (#/cases, #/case/<id>, #/sim, #/sim/<id>, #/notebook, #/ban-do, #/khu/<id>)
    ui/map.js            bản đồ Thị trấn Lục Bình (6 công trình) và trang từng khu; G.buildingCases(id)
  tools/check_data.py    kiểm dữ liệu
  tools/ids_lock.json    id tình huống đã phát hành (build tự ghi, không sửa tay)
  tests/smoke.mjs
```

- File JS mới phải thêm vào `JS_ORDER` trong `build.py` (build báo lỗi nếu quên). `core.js` nạp đầu, `app.js` nạp cuối.
- Dựng DOM bằng `G.el`; thay con của node bằng `G.fill`, không dùng `replaceChildren` với danh sách có thể chứa `null` (trình duyệt in ra chữ "null"). Không dùng `innerHTML` với dữ liệu.
- Phần tử ẩn dùng thuộc tính `hidden` (CSS đã ép `display: none`).
- Hiện dần: gắn class `pre` lúc tạo, thêm `in` khi hiện (giữ nguyên `pre`). Biến thể `.xxx.pre` mới phải được gỡ trong rule `.pre.in, …` ở `styles.css`, nếu không phần tử sẽ kẹt ở trạng thái xoay/dịch (smoke test có kiểm).
- Màu domain là biến `--d1`…`--d7`, nét vẽ dùng `--ink`, `--paper`; khai báo lại ở cả 2 khối giao diện tối. Biểu đồ dùng `--chart-1`, `--chart-2` (đã kiểm bằng validator của skill dataviz cho cả sáng và tối); chuỗi thứ hai còn phân biệt bằng nét đứt và hình điểm, có nhãn trực tiếp và bảng số liệu.
- Mô phỏng mới cùng kiểu đã có (layers, waves, lab) chỉ cần thêm file JSON trong `data/sims/` với `kind` tương ứng; kiểu mới thì thêm file trong `src/sims/` với một hàm chấm thuần, đăng ký trong `sims/hub.js` (OPEN) và thêm hàm `check_<kind>_sim` trong `check_data.py`.

Khi cấu trúc thực tế đổi, cập nhật lại mục này trong cùng lần làm.

## Chế độ chơi và mô phỏng

Mỗi chế độ phải đo đúng một kỹ năng, và mọi phản hồi gắn với nguyên tắc (P1–P6) hoặc kiểu bẫy (T1–T10) tương ứng.

| Chế độ | Kỹ năng | Ý tưởng |
| --- | --- | --- |
| Hồ sơ tình huống | Đọc đề, chọn phương án | Tình huống ngắn kiểu đề thi; tô sáng tín hiệu (BEFORE, p95, HIPAA…); chọn 1 hoặc nhiều đáp án |
| Thợ săn bẫy | Nhận kiểu bẫy | Cho các phương án nhiễu, người chơi gắn nhãn T1–T10 |
| Trước hết làm gì | Câu "BEFORE" | Sắp thứ tự Define → Identify → Outline → Reproduce → rồi mới triển khai |
| Mô phỏng theo domain | Hiểu cơ chế | 7 mô phỏng bên dưới |
| Trận thi thử | Quản lý thời gian | 63 câu / 120 phút theo tỉ lệ domain, cắm cờ câu khó, câu nhiều đáp án, HOTSPOT. Không còn mốc thi, dùng làm bài kiểm tổng hợp định kỳ |
| Ôn lại | Nhớ lâu | Hàng đợi lặp lại ngắt quãng theo nguyên tắc/bẫy hay sai |

Mô phỏng theo domain (ưu tiên theo tỉ trọng: D3, D1, D4, D5, D6, D2, D7):

- **D3 Tích hợp:** bản đồ các tầng (hiển thị → điều phối → truy xuất → model → tool). Người chơi đặt kiểm soát (RBAC, allow-list, secret store) vào tầng; một yêu cầu tấn công chạy qua và cho thấy nó bị chặn ở đâu hoặc lọt.
- **D1 Thiết kế giải pháp:** kéo thả khối để dựng workflow hoặc agent cho một bài toán; đồng hồ chi phí token, độ trễ và SLA.
- **D4 Eval:** tập dev và tập giữ riêng; chỉnh prompt nhiều vòng, điểm dev tăng nhưng held-out không tăng; chạy hồi quy theo phiên bản.
- **D5 Quản trị và an toàn:** các đợt tấn công (injection gián tiếp, tự xưng quản trị, rò rỉ qua tool gọi ra) đi qua chồng guardrail; ngân sách người duyệt có hạn nên phải lấy mẫu theo rủi ro.
- **D6 Bên liên quan:** soạn tóm tắt cho đúng người đọc (lãnh đạo, bảo mật, đội triển khai); lắp SLA đủ 4 thành phần; kiểm ADR thiếu phương án thay thế.
- **D2 Model, prompt, context:** xếp khối prompt (tĩnh trước, động sau) và xem cache hit và chi phí; thanh trượt effort trước khi đổi model; mô phỏng context đầy và compaction.
- **D7 Claude Code:** bộ settings ở 5 scope, người chơi tính quyền hiệu lực theo Managed > CLI > local > project > user; deny thắng bypassPermissions; chọn permission mode cho CI.

## Quy tắc viết nội dung

1. **Mỗi mục nội dung truy ngược được về một dòng trong `CCAP_ontap.md`.** Có `src` (domain, tên bảng/dòng) và `refQ` nếu tài liệu ghi. Không thêm "sự thật" kỹ thuật không có trong tài liệu. Cần bổ sung thì báo người dùng và đánh dấu `unverified: true` cho tới khi được xác nhận.
2. **Tình huống do ta viết lại**, bám cấu trúc đề thật: ngữ cảnh ngắn, câu hỏi ở cuối, 4 phương án (câu nhiều đáp án được 5). Không chép nguyên văn dòng bảng làm đề. Id dạng `d3-ten-ngan-001`; `signals` là các cụm xuất hiện nguyên văn trong đề.
3. **Phương án sai gắn mã bẫy** (`trap: "T1".."T10"`) và có một câu giải thích vì sao sai. Đáp án đúng gắn nguyên tắc (`principle: "P1".."P6"`). Phản hồi sau khi trả lời luôn nêu mã bẫy hoặc nguyên tắc đó.
4. **Giải thích không nhắc chữ cái đáp án** ("đáp án B…"), vì thứ tự phương án được xáo mỗi lần chơi. Tham chiếu bằng nội dung hoặc id nội bộ.
5. **Câu nhiều đáp án:** mỗi phương án đúng/sai độc lập, ghi rõ số đáp án cần chọn, chấm đúng-hoặc-sai cả câu như đề thật.
6. **Mỗi tình huống chỉ có một đáp án tốt nhất** thỏa mọi ràng buộc trong đề. Viết xong tự kiểm: có ràng buộc nào bị bỏ qua, có phương án sai nào vô tình đúng không.
7. **Không dạy mẹo chỉ đúng trong một bộ đề.** Loại các "cờ" mà tài liệu cảnh báo (đáp án dài nhất, bộ 4 đáp án ở A, "Files API luôn sai"). Game dạy lập luận, không dạy đoán.
8. **Con số và sự kiện có hạn dùng** (tham số đã loại bỏ, giá cache, giới hạn batch, lịch ngừng model) nằm trong `facts.json` duy nhất, mỗi mục có `asOf` (ngày nguồn, hiện là 20–21/11/2026) và `source`. Nơi khác tham chiếu từ file này, không gõ lại số. Vì dự án sống lâu, khi người dùng cập nhật `CCAP_ontap.md` hoặc báo thông tin đổi, rà `facts.json` và các tình huống dùng mục đó; mục quá cũ hiển thị nhãn "có thể đã lỗi thời" trong game.
9. **Phân bổ theo tỉ trọng:** D3 19, D1 17, D4 16, D5 14, D6 14, D2 13, D7 7 (%). Trận thi thử lấy 63 câu theo tỉ lệ này (khoảng 12/11/10/9/9/8/4).

## Quy tắc thiết kế game

- **Luôn dạy sau khi chấm.** Trả lời xong là có giải thích ngắn: vì sao đúng, mỗi phương án sai dính bẫy gì, nguyên tắc nào áp dụng.
- **Mô phỏng phải cho thấy cơ chế**, không chỉ báo đúng/sai: thấy tấn công lọt ở tầng nào, cache miss vì sao, điểm held-out tụt ra sao. Đây là phần khác biệt so với một app làm đề, nên ưu tiên đầu tư.
- **Độ khó tăng bằng ràng buộc**, không bằng chữ nghĩa lắt léo: thêm một ràng buộc (SLA, HIPAA, đội 8 người) làm đổi đáp án, đúng cách đề thật làm.
- **Theo dõi theo nguyên tắc và kiểu bẫy**, không chỉ theo domain: "bạn hay sa vào T10" hữu ích hơn "yếu D5".
- Áp lực thời gian là tùy chọn, chỉ bắt buộc ở Trận thi thử.
- Tránh cơ chế gây nghiện hoặc phạt nặng (mất sạch streak, hết mạng). Sai là cơ hội học, đẩy câu vào hàng ôn lại.
- Công ty, ca bệnh, hợp đồng trong tình huống đều hư cấu; không dùng tên hay thương hiệu thật của tổ chức nào làm nhân vật.

## Hoạt ảnh, tạo hình và âm thanh

Hướng đã chốt: game phải có cảm giác chơi thật, không chỉ là trang làm đề. Làm Lớp 1 (cảm giác game cho mọi chế độ) và Lớp 2 (mỗi mô phỏng là một cảnh có hoạt ảnh). Lớp 3 (arcade) để sau.

- **Hoạt ảnh phải cho thấy cơ chế hoặc hậu quả của quyết định** (gói tin đi qua tầng nào, cache miss vì sao). Hoạt ảnh thuần trang trí chỉ để nhỏ và ngắn.
- **Công cụ:** CSS, Web Animations API, SVG, canvas 2D tự viết, Pointer Events, Web Audio. **Không** dùng Phaser, Three.js hay thư viện game khác; không file âm thanh hay ảnh ngoài (âm thanh tạo bằng code, hình vẽ bằng SVG nhúng).
- **Phong cách tạo hình:** kỹ thuật đơn giản nhưng có hồn, nét vẽ chi tiết: nét đường đều tay, bo đầu nét, bảng màu theo biến CSS (đổi theo giao diện sáng/tối), có chi tiết nhỏ (đinh vít, đèn tín hiệu, nhãn, bóng đổ nhẹ), có thể dùng bộ lọc SVG làm nét hơi rung như vẽ tay. Mỗi domain có một biểu tượng riêng, dùng nhất quán ở mọi nơi. Không vẽ thương hiệu hay logo thật.
- **Bỏ qua được:** mọi hoạt ảnh kéo dài hơn khoảng 1 giây phải bấm hoặc nhấn phím là nhảy tới kết quả; không bao giờ bắt người chơi chờ.
- **Tôn trọng `prefers-reduced-motion`:** khi bật, bỏ chuyển động, hiện kết quả ngay (qua `G.sleep` và `G.reducedMotion`). Thông tin quan trọng không chỉ truyền bằng chuyển động hay màu: luôn có chữ.
- **Kéo thả luôn có đường thay thế** bằng bàn phím hoặc bấm hai lần.
- **Tách logic khỏi phần vẽ:** chấm điểm và kết quả là hàm thuần (như `G.sims.evaluateLayers`); lớp vẽ chỉ phát lại kết quả. Smoke test gọi hàm thuần, và chạy cả khi bật lẫn tắt giảm chuyển động.
- **Âm thanh:** tạo bằng Web Audio, mặc định bật nhưng chỉ phát sau thao tác của người dùng, có nút tắt/bật lưu trong cài đặt, âm lượng nhỏ, ngắn. Phải chạy bình thường khi trình duyệt không có Web Audio.
- **Giọng nhân vật (Hiện trường):** 3 chế độ trong `settings.voice`, chọn ở ô "Giọng nhân vật" dưới sân khấu:
  - `babble` (mặc định): giọng lí nhí Web Audio, mỗi âm tiết một blip, cao độ đi theo dấu thanh tiếng Việt (sắc lên, huyền xuống, hỏi trũng, ngã gãy vút, nặng ngắn trầm), nghỉ ở dấu câu, tâm trạng đổi cao độ và tốc độ;
  - `tts`: đọc lời thoại bằng giọng tiếng Việt của hệ điều hành (Web Speech). Phụ thuộc máy; không có giọng `vi` thì lựa chọn bị vô hiệu và tự về `babble`;
  - `off`: chỉ còn tiếng bước.

  Giọng từng nhân vật khai báo trong `cast.json` (`voice`: pitch, gap, wave, vol, wobble, ttsPitch, ttsRate; `check_data.py` kiểm khoảng giá trị). Bấm tiếp/bỏ qua và đổi trang đều gọi `G.fx.hush()`. Giảm chuyển động hoặc tắt âm thanh chung thì không phát giọng.
- **Hiệu năng:** giữ số phần tử và hạt ở mức thấp, dừng vòng vẽ khi tab ẩn hoặc rời màn hình, không để rò bộ nhớ khi đổi trang.
- **Phần thưởng nhẹ, không phạt:** cấp bậc và thanh tiến độ tính từ dữ liệu đã có; không hết mạng, không mất streak (xem quy tắc thiết kế).

## Hiện trường và ẩn dụ

Mỗi hồ sơ có thể có một **Hiện trường**: cảnh đời thực nhập vai ở Thị trấn Lục Bình (công ty hư cấu Hạc Giấy Bảo Hiểm), chơi **trước** đề kỹ thuật. Người chơi chọn hành động vật lý tương ứng 1-1 với phương án của đề, xem đoạn hậu quả, rồi xem thẻ ánh xạ và sang hồ sơ kỹ thuật. Sau khi chấm đề kỹ thuật, mọi phương án đều phát lại được hậu quả.

- **Ẩn dụ giữ đúng cơ chế, không chỉ chủ đề:** thứ tự, tầng chặn và hậu quả trong cảnh phải giống hệ thống thật (thủ thư lọc trước khi lấy ra = RBAC ở tầng truy xuất).
- **Ẩn dụ là học cụ do ta viết, không phải sự thật từ `CCAP_ontap.md`.** Khẳng định kỹ thuật chỉ nằm ở đề kỹ thuật và `facts.json`.
- Mỗi cảnh bắt buộc có `mapping` (ít nhất 3 cặp ngoài đời ↔ trong hệ thống) và `breaks` (ít nhất 1 chỗ ẩn dụ gãy, để người chơi không suy diễn sai).
- `outcome` của từng phương án khớp đề: `ok` khi và chỉ khi phương án đó đúng; sai thì chọn nhãn đúng bản chất bẫy: `half` (đúng một phần, T1/T10), `waste` (tốn kém, khó đoán, T2), `miss` (lệch trọng tâm, đo sai, vi phạm ràng buộc), `late` (chặn muộn, T7), `leak` (rò rỉ, T4/T5/T6), `over` (chặn quá tay, T3). Danh sách nằm trong `world.json`. Mỗi clip kết thúc bằng một `caption` nói rõ kết quả và bài học.
- Nhãn hành động (`label`) viết theo đời thực, không nhắc chữ cái đáp án, không lộ thuật ngữ đáp án.
- **Giọng vui, nhân vật có tính cách** (cô Lan khó tính, chị Mai cả tin, bác Bảo làm đúng luật từng chữ…), nhưng hài hước phục vụ trí nhớ, không che cơ chế. Tên đều bịa; kiểm để không trùng tên tổ chức thật (vd. không dùng "Bảo Minh").
- Mọi thông tin của cảnh đều có chữ: `alt` mô tả toàn cảnh, lời thoại và lời dẫn hiện ở phụ đề và bản ghi "Toàn bộ lời thoại".
- **Thêm cảnh mới:** chỉ viết JSON trong `data/scenes/`. Thiếu đạo cụ hay địa điểm thì thêm vào `world.json` và `scenes/props.js` (vẽ quanh gốc = giữa mép dưới). Ô đứng sau quầy phải đủ cao để đồ trên quầy không che mặt; nhân vật không được ra ngoài khung 400 × 220.
- Khi viết, dò `optId` với file hồ sơ: check_data báo lỗi nếu lệch 1-1 hoặc `outcome` không khớp đáp án.
- **Mọi hồ sơ mới đều phải có hiện trường** (smoke test kiểm). Mỗi địa điểm thuộc một công trình (`building`) trên bản đồ; hồ sơ hiện lên khu theo địa điểm cảnh của nó.
- Bố cục: đồ đặt trên bàn/quầy không được đứng trước mặt nhân vật ngồi sau (để lệch sang hai bên); nhãn nhiều dòng (`|`) phải vừa khung đạo cụ; `check_data.py` (`LABEL_MAX`) chặn dòng nhãn quá dài theo loại đạo cụ (bảng điểm 12 ký tự, biển 15, cửa 10…). Luôn xem ảnh `20-<hồ sơ>-<phương án>.png` do smoke test chụp.
- Đạo cụ có nhãn đổi được trong clip bằng `{"do": "show", "prop": …, "label": "dòng 1|dòng 2"}` (bảng điểm, bảng trắng, tủ nội quy…).

## Kiểm tra trước khi coi là xong

Có script kiểm dữ liệu độc lập trong `tools/` (Python stdlib), chạy trong bước build và làm build **thất bại** nếu sai. Nó kiểm:

- Số đáp án đúng khớp khai báo; mọi phương án sai có `trap` hợp lệ T1–T10; mọi đáp án đúng có `principle` P1–P6.
- Không giải thích nào chứa tham chiếu chữ cái đáp án.
- Id duy nhất và không đổi so với bản trước (không xóa id đã phát hành, chỉ `retired`); mọi `src` trỏ tới domain tồn tại.
- Mọi mục `facts` mà tình huống hoặc mô phỏng tham chiếu đều tồn tại. (Script không tự phát hiện được con số gõ tay trong đề, nên người viết phải tự giữ quy tắc 8.)
- Phân bổ số tình huống theo domain không lệch quá xa tỉ trọng.

Trước khi báo hoàn thành: `py build.py` sạch lỗi, `node tests/smoke.mjs <thư-mục-ảnh>` đạt hết, đã xem ảnh chụp (máy tính và điện thoại). Chế độ hoặc mô phỏng mới phải có kiểm tra tương ứng trong smoke test. Nếu không chạy được trình duyệt thì nói rõ là chưa kiểm giao diện.

## Cách làm việc (lát dọc, không gắn mốc thi)

1. **Lát 1 (xong 01/12/2026):** khung + build + kiểm dữ liệu + smoke test + Hồ sơ tình huống với 5 tình huống mẫu (D1, D3, D4, D5, D6) + mô phỏng D3 + Sổ tay + xuất/nhập tiến độ.
2. **Lát 1b (xong 01/12/2026) – Lớp 1 "cảm giác game":** `engine/fx.js` (hiệu ứng, âm thanh), `ui/art.js` (minh họa SVG), cảnh mở hồ sơ, cấp bậc ở Tổng quan. Áp dụng cho mọi chế độ.
3. **Lát 2a (xong 01/12/2026) – Hiện trường:** engine cảnh (`scenes/`), thế giới và dàn nhân vật, 2 cảnh mẫu `d3-rbac-001`, `d5-injection-001` với hậu quả riêng cho mọi phương án, thẻ ánh xạ, phát lại ở màn kỹ thuật, kiểm dữ liệu cảnh, smoke test và chụp từng khung.
4. **Lát 2b (xong 01/12/2026, chờ duyệt):** 6 hồ sơ mới có hiện trường (D2 caching, D2 effort, D7 managed, D4 hồi quy, D1 orchestrator, D6 hội đồng), hiện trường cho D1/D4/D6 cũ, 5 địa điểm mới, 17 nhân vật, bản đồ thị trấn, mặt cắt tòa nhà trong mô phỏng D3. Tổng 11 hồ sơ, đủ 7 domain.
4b. **Lát 2c (xong 01/12/2026, chờ duyệt):** 19 hồ sơ mới, mỗi hồ sơ có hiện trường, lấy từ bảng "Quy tắc quyết định" (D3 allow-list, token theo người dùng, secret store, API trực tiếp, Tool Search; D1 subagent, giá trị, review theo rủi ro; D4 chẩn đoán, SMART, cách chấm; D5 người duyệt, công bằng, ngoài phạm vi; D6 khám phá, thay đổi phạm vi; D2 trích nguyên văn, chỉ dẫn mâu thuẫn; D7 hook "ask"). Thêm địa điểm `van-phong` (tòa Hạc Giấy), đạo cụ `door` và `key`, kiểm độ dài nhãn. Tổng 30 hồ sơ, phân bổ khớp tỉ trọng (D3 6, D1 5, D4 5, D5 4, D6 4, D2 4, D7 2).
4c. **Tiếp theo (đề xuất):** người dùng duyệt nội dung; rồi sang Lát 3, hoặc viết thêm hồ sơ cho các dòng quy tắc còn lại (giữ tỉ trọng).
5. **Lát 3 (xong 01/12/2026, chờ duyệt):** mô phỏng D5 "Phòng thủ theo đợt" (7 guardrail theo 5 chặng, 4 thẻ mồi, 4 cách dùng người duyệt với 3 lượt mỗi đợt, 3 đợt / 18 yêu cầu, chỉnh được giữa các đợt) và D4 "Phòng thí nghiệm eval" (6 thay đổi prompt, tập dev hiện ngay, tập giữ riêng niêm phong, bộ hồi quy 20 ca, ngân sách; ra mắt thì lộ đường giữ riêng). Trang danh sách mô phỏng `#/sim`. Số điểm trong mô phỏng là giả lập minh họa cơ chế.
6. **Lát 4:** mô phỏng D2, D1, D6, D7; hàng ôn lại theo lặp lại ngắt quãng.
7. **Tùy chọn, làm sau cùng:** Lớp 3 kiểu arcade (Thợ săn bẫy, Trước hết làm gì, Trận thi thử dạng "boss"), PWA, nội dung mới theo `CCAP_ontap.md` cập nhật.

Không dựng nhiều mô phỏng cùng lúc; xong một lát, chạy được, rồi mới sang lát sau. Thay đổi lớn về cấu trúc dữ liệu thì cập nhật các mục liên quan trong file này. Không tự commit hay cài gói toàn cục khi chưa được yêu cầu.
