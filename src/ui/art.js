// Minh họa SVG nét kỹ thuật, "vẽ tay" nhẹ nhờ bộ lọc #sk.
// Màu lấy từ biến CSS (--ink, --paper, --tint, --accent) nên tự đổi theo giao diện sáng/tối.
// Chỉ chứa chuỗi SVG tĩnh viết sẵn; không bao giờ ghép dữ liệu người dùng vào đây.
"use strict";
(function () {
  const NS = "http://www.w3.org/2000/svg";

  // Lớp CSS dùng trong hình: ln = nét, thin = nét mảnh, pp = nền giấy có viền, tn = màu domain có viền,
  // tf = màu domain mờ không viền, dot = chấm mực, as = nét màu nhấn, af = nền màu nhấn, sh = bóng đổ, grid = lưới mờ.
  const EMBLEMS = {
    D3: `
      <ellipse class="sh" cx="33" cy="54" rx="24" ry="3"/>
      <path class="ln" d="M3 41c7 0 7-9 11-9"/>
      <rect class="tn" x="14" y="24" width="14" height="16" rx="3"/>
      <path class="ln thin" d="M18 28v8M21.5 28v8"/>
      <path class="ln" d="M28 28.5h5.5M28 35.5h5.5"/>
      <rect class="pp" x="36" y="21" width="15" height="22" rx="3"/>
      <path class="ln thin" d="M39.5 28.5h4M39.5 35.5h4"/>
      <circle class="dot" cx="47.5" cy="24.5" r="1.1"/><circle class="dot" cx="47.5" cy="39.5" r="1.1"/>
      <path class="ln" d="M51 32c5 0 5-9 10-9"/>
      <path class="as" d="M34.5 17l1.5-5M38 18.5l3.5-3.5M31 18l-2-4"/>`,
    D1: `
      <ellipse class="sh" cx="33" cy="56" rx="24" ry="3"/>
      <rect class="pp" x="6" y="9" width="52" height="44" rx="3"/>
      <path class="grid" d="M6 20h52M6 31h52M6 42h52M17 9v44M28 9v44M39 9v44M50 9v44"/>
      <rect class="tn" x="10" y="14" width="13" height="9" rx="2"/>
      <rect class="tn" x="26" y="26" width="13" height="9" rx="2"/>
      <rect class="tn" x="42" y="38" width="13" height="9" rx="2"/>
      <path class="ln" d="M16.5 23v7.5h9.5M32.5 35v7.5h9.5"/>
      <path class="ln" d="M23 27.5l3 3-3 3M39 39.5l3 3-3 3"/>
      <circle class="dot" cx="9" cy="12" r="0.9"/><circle class="dot" cx="55" cy="12" r="0.9"/><circle class="dot" cx="9" cy="50" r="0.9"/><circle class="dot" cx="55" cy="50" r="0.9"/>`,
    D4: `
      <ellipse class="sh" cx="32" cy="57" rx="20" ry="3"/>
      <path class="tn" d="M21.5 40h21l5.6 9.3a3 3 0 0 1-2.6 4.7H18.5a3 3 0 0 1-2.6-4.7z"/>
      <path class="ln" d="M25 8h14M28 8v14L15.5 48.5A4 4 0 0 0 19 54.5h26a4 4 0 0 0 3.5-6L36 22V8"/>
      <path class="ln thin" d="M36 27h-3.5M36 31h-2.5M36 35h-3.5"/>
      <circle class="ln thin" cx="27" cy="47" r="1.8"/><circle class="ln thin" cx="34" cy="44" r="1.2"/><circle class="ln thin" cx="30" cy="36.5" r="1.3"/>
      <path class="as" d="M44 13l3.5 3.5L55 8"/>`,
    D5: `
      <ellipse class="sh" cx="33" cy="58" rx="20" ry="3"/>
      <path class="pp" d="M36 8l18 6v14c0 13-8 22-18 27-10-5-18-14-18-27V14z"/>
      <path class="tn" d="M28 9l18 6v14c0 13-8 22-18 27-10-5-18-14-18-27V15z"/>
      <circle class="dot" cx="14" cy="18" r="1.1"/><circle class="dot" cx="42" cy="18" r="1.1"/><circle class="dot" cx="28" cy="12.5" r="1.1"/>
      <circle class="pp" cx="28" cy="29" r="4.5"/>
      <path class="ln" d="M28 33.5v6"/>
      <path class="ln thin" d="M15 24c0 9 4 16 9 20"/>`,
    D6: `
      <ellipse class="sh" cx="32" cy="57" rx="24" ry="3"/>
      <rect class="pp" x="8" y="8" width="29" height="40" rx="3"/>
      <path class="ln thin" d="M13 16h19M13 21h19M13 26h12"/>
      <rect class="tn" x="13" y="36" width="4.5" height="7"/><rect class="tn" x="20" y="32" width="4.5" height="11"/><rect class="tn" x="27" y="38" width="4.5" height="5"/>
      <path class="tn" d="M35 29h19a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-9l-6 5.5V47h-4a4 4 0 0 1-4-4V33a4 4 0 0 1 4-4z"/>
      <circle class="dot" cx="40" cy="38" r="1.4"/><circle class="dot" cx="45" cy="38" r="1.4"/><circle class="dot" cx="50" cy="38" r="1.4"/>`,
    D2: `
      <ellipse class="sh" cx="32" cy="58" rx="20" ry="3"/>
      <path class="ln" d="M24 9v7M32 9v7M40 9v7M24 48v7M32 48v7M40 48v7M9 24h7M9 32h7M9 40h7M48 24h7M48 32h7M48 40h7"/>
      <rect class="pp" x="16" y="16" width="32" height="32" rx="4"/>
      <rect class="tn" x="23" y="23" width="18" height="18" rx="2"/>
      <circle class="dot" cx="20.5" cy="20.5" r="1.3"/>
      <path class="ln thin" d="M27 29h10M27 32.5h10M27 36h6"/>`,
    D7: `
      <ellipse class="sh" cx="30" cy="54" rx="24" ry="3"/>
      <rect class="pp" x="5" y="11" width="44" height="34" rx="4"/>
      <path class="ln" d="M5 19h44"/>
      <circle class="dot" cx="10" cy="15" r="1.2"/><circle class="dot" cx="14" cy="15" r="1.2"/><circle class="dot" cx="18" cy="15" r="1.2"/>
      <path class="as" d="M11 27l5 4-5 4"/>
      <rect class="af" x="19" y="34" width="8" height="2.2" rx="1"/>
      <path class="ln" d="M49 33.5v3M49 51.5v3M38.5 44h3M56.5 44h3M41.6 36.6l2.1 2.1M54.3 49.3l2.1 2.1M41.6 51.4l2.1-2.1M54.3 38.7l2.1-2.1"/>
      <circle class="tn" cx="49" cy="44" r="7.5"/>
      <circle class="pp" cx="49" cy="44" r="2.6"/>`,
  };

  // Bàn vẽ của kiến trúc sư: bản vẽ 5 tầng hệ thống, một gói tin chạy xuống và bị khiên chặn ở tầng truy xuất.
  const HERO = `
    <path class="ln" d="M8 150h304"/>
    <path class="sh" d="M60 147l200-6 6 4-200 6z"/>
    <g transform="rotate(-3 160 85)">
      <rect class="pp" x="44" y="22" width="216" height="118" rx="5"/>
      <path class="grid" d="M44 40h216M44 58h216M44 76h216M44 94h216M44 112h216M44 130h216M68 22v118M92 22v118M116 22v118M140 22v118M164 22v118M188 22v118M212 22v118M236 22v118"/>
      <circle class="dot" cx="50" cy="28" r="1.4"/><circle class="dot" cx="254" cy="28" r="1.4"/><circle class="dot" cx="50" cy="134" r="1.4"/><circle class="dot" cx="254" cy="134" r="1.4"/>
      <rect class="tn l1" x="72" y="32" width="128" height="14" rx="3"/>
      <rect class="tn l2" x="72" y="52" width="128" height="14" rx="3"/>
      <rect class="tn l3" x="72" y="72" width="128" height="14" rx="3"/>
      <rect class="tn l4" x="72" y="92" width="128" height="14" rx="3"/>
      <rect class="tn l5" x="72" y="112" width="128" height="14" rx="3"/>
      <path class="ln thin" d="M80 39h30M80 59h22M80 79h34M80 99h18M80 119h40"/>
      <path class="ln thin" d="M136 46v6M136 66v6M136 86v6M136 106v6"/>
      <path class="pp" d="M214 70l12 4v8c0 7-5 11-12 14-7-3-12-7-12-14v-8z"/>
      <path class="as" d="M209 81l3.5 3.5 7-7"/>
      <circle class="af packet" cx="136" cy="30" r="4"/>
      <path class="as" d="M232 36c6 0 10 4 10 10M232 30c10 0 16 6 16 16"/>
    </g>
    <path class="pp" d="M30 120h18v26a3 3 0 0 1-3 3H33a3 3 0 0 1-3-3z"/>
    <path class="ln" d="M48 126c6 0 6 12 0 12"/>
    <path class="ln thin steam" d="M35 112c-3-4 3-6 0-10M42 112c-3-4 3-6 0-10"/>
    <path class="pp" d="M120 148l70-3 2 4-70 3z"/>
    <path class="af" d="M190 145l7 1.5-5 2.5z"/>
    <path class="ln" d="M286 148h22M297 148l-8-46 14-26"/>
    <path class="tn" d="M296 70l18 8-6 12-18-8z"/>
    <path class="glow" d="M300 88l-40 56h50z"/>`;

  function svg(markup, viewBox, cls, label, style) {
    const tpl = document.createElement("template");
    tpl.innerHTML = `<svg xmlns="${NS}" viewBox="${viewBox}" class="art ${cls || ""}"${style ? ` style="${style}"` : ""} ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><g class="sk">${markup}</g></svg>`;
    return tpl.content.firstElementChild;
  }

  G.art = {
    svg,
    // Biểu tượng domain; size là cỡ hiển thị theo px.
    emblem(domainId, size = 48) {
      const n = svg(EMBLEMS[domainId] || EMBLEMS.D1, "0 0 64 64", "emblem", "", `--tint: var(--${domainId.toLowerCase()}); width:${size}px; height:${size}px`);
      n.dataset.domain = domainId;
      return n;
    },
    hero() {
      return svg(HERO, "0 0 320 160", "hero", "Bàn vẽ kiến trúc sư: một yêu cầu đi xuống qua 5 tầng và bị khiên chặn ở tầng giữa", "--tint: var(--d3)");
    },
    speaker(on) {
      return svg(on
        ? `<path class="tn" d="M3 8h4l5-4v12l-5-4H3z"/><path class="ln" d="M14.5 7c1.4 1.6 1.4 4.4 0 6M16.8 5c2.6 2.8 2.6 7.2 0 10"/>`
        : `<path class="tn" d="M3 8h4l5-4v12l-5-4H3z"/><path class="ln" d="M14.5 7.5l5 5M19.5 7.5l-5 5"/>`,
        "0 0 22 20", "icon", "", "--tint: var(--accent-soft)");
    },
    // Bộ lọc "vẽ tay" dùng chung, gắn một lần vào trang.
    install() {
      if (document.getElementById("art-defs")) return;
      const tpl = document.createElement("template");
      tpl.innerHTML = `<svg xmlns="${NS}" id="art-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
        <filter id="sk" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="1.4"/></filter>
      </defs></svg>`;
      document.body.prepend(tpl.content.firstElementChild);
    },
  };
})();
