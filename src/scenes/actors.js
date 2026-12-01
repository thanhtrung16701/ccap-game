// Bộ dựng nhân vật: một khung hình chung, đổi tóc, áo (biến màu domain), phụ kiện và nét mặt.
// Gốc (0,0) = giữa hai bàn chân; nhân vật cao khoảng 72 đơn vị.
"use strict";
(function () {
  const HAIR_BACK = {
    long: `<path class="hairf" d="M-12 -58c-3 10-2 18 1 22h22c3-4 4-12 1-22z"/>`,
    hood: `<path class="tn" d="M-16 -50c0-15 7-21 16-21s16 6 16 21l-3 9h-26z"/>`,
  };
  const HAIR_FRONT = {
    bun: `<path class="hairf" d="M-11.5 -57a11.5 11.5 0 0 1 23 0c-3-4.5-7.5-6.5-11.5-6.5s-8.5 2-11.5 6.5z"/><circle class="hairf" cx="0" cy="-69.5" r="4.8"/><path class="as" d="M-4 -71l8 3"/>`,
    short: `<path class="hairf" d="M-11.5 -56c0-8.5 5-12 11.5-12s11.5 3.5 11.5 12c-3-4-6.5-6-9-6l-3 3-2-3c-3 0-6 2-9 6z"/>`,
    long: `<path class="hairf" d="M-11.5 -56c0-8.5 5-12 11.5-12s11.5 3.5 11.5 12c-4-3.5-8-5-11.5-5s-7.5 1.5-11.5 5z"/>`,
    cap: `<path class="tn" d="M-11.5 -60a11.5 9.5 0 0 1 23 0z"/><path class="ln" d="M-11.5 -60h27"/><circle class="dot" cx="0" cy="-69.5" r="1.3"/>`,
    hood: "",
    bald: `<path class="ln thin" d="M-5 -65q5-2 10 0"/>`,
  };

  function face(mood, masked) {
    const eye = masked ? "paperf" : "dot";
    const eyes = {
      normal: `<circle class="${eye}" cx="-4" cy="-57" r="1.4"/><circle class="${eye}" cx="4" cy="-57" r="1.4"/>`,
      happy: `<path class="ln thin" d="M-6 -56.5q2-2.6 4 0M2 -56.5q2-2.6 4 0"/>`,
      angry: `<circle class="${eye}" cx="-4" cy="-56.5" r="1.4"/><circle class="${eye}" cx="4" cy="-56.5" r="1.4"/><path class="ln" d="M-7.5 -62l5 2.2M7.5 -62l-5 2.2"/>`,
      panic: `<circle class="pp" cx="-4" cy="-57" r="2.4"/><circle class="pp" cx="4" cy="-57" r="2.4"/><circle class="dot" cx="-4" cy="-57" r="0.9"/><circle class="dot" cx="4" cy="-57" r="0.9"/>`,
      smug: `<path class="ln thin" d="M-6.5 -57h4.5M2 -57h4.5"/><path class="ln thin" d="M2 -61.5q2.5-1.5 5 0"/>`,
    }[mood];
    const mouth = {
      normal: `<path class="ln thin" d="M-3 -50.5q3 1.8 6 0"/>`,
      happy: `<path class="mouthf" d="M-4.5 -51.5q4.5 6 9 0z"/><circle class="blush" cx="-7.5" cy="-52" r="2"/><circle class="blush" cx="7.5" cy="-52" r="2"/>`,
      angry: `<path class="ln thin" d="M-3.5 -49.5q3.5-2.6 7 0"/>`,
      panic: `<ellipse class="mouthf" cx="0" cy="-50" rx="2.6" ry="3.2"/><path class="sweat" d="M12.5 -64q2.4 3.2 0 5.4q-2.4-2.2 0-5.4z"/>`,
      smug: `<path class="ln thin" d="M-3 -50.5q4.5 1.6 6.5-2.2"/>`,
    }[mood];
    return { eyes, mouth };
  }

  const ACC = {
    glasses: { over: `<circle class="glassln" cx="-4" cy="-57" r="3.4"/><circle class="glassln" cx="4" cy="-57" r="3.4"/><path class="ln thin" d="M-0.6 -57.5h1.2M-7.4 -58l-4 -1.5M7.4 -58l4 -1.5"/>` },
    tie: { body: `<path class="af" d="M0 -41.5l-2.4 3 2.4 13 2.4-13z"/>` },
    lanyard: { body: `<path class="ln thin" d="M-5.5 -42l5.5 12 5.5-12"/><rect class="pp" x="-4" y="-31" width="8" height="9" rx="1.2"/><rect class="tf2" x="-2.5" y="-29.5" width="5" height="3.5"/>` },
    mask: { mask: `<rect class="inkf" x="-11.5" y="-60.5" width="23" height="7" rx="3.5"/>` },
  };

  // look = { outfit: "d3", hair: "bun", acc: [...] }; trả về chuỗi SVG.
  function figure(look, mood = "normal", opts = {}) {
    const acc = look.acc || [];
    const masked = acc.includes("mask");
    const f = face(mood, masked);
    return `
      ${opts.headOnly ? "" : `
      <ellipse class="sh" cx="0" cy="1" rx="14" ry="3"/>
      <path class="ln" d="M-5 0v-17M5 0v-17"/>
      <path class="ln" d="M-5 0h-4.5M5 0h4.5"/>
      <path class="ln" d="M-11 -40l-6.5 17M11 -40l6.5 17"/>
      <circle class="pp" cx="-17.5" cy="-22" r="2.4"/><circle class="pp" cx="17.5" cy="-22" r="2.4"/>
      <path class="tn" d="M-13.5 -15.5l3.5-27h20l3.5 27z"/>
      <path class="ln thin" d="M-6 -42.5l6 5 6-5"/>
      ${acc.map((a) => (ACC[a] && ACC[a].body) || "").join("")}`}
      <path class="ln" d="M0 -42.5v-3"/>
      ${HAIR_BACK[look.hair] || ""}
      <circle class="pp" cx="0" cy="-56" r="11.5"/>
      ${f.mouth}
      ${masked ? ACC.mask.mask : ""}
      ${f.eyes}
      ${HAIR_FRONT[look.hair] || ""}
      ${acc.map((a) => (ACC[a] && ACC[a].over) || "").join("")}`;
  }

  G.actors = {
    figure,
    // Mặt nhỏ dùng ở phụ đề.
    head(look, mood) {
      return G.art.svg(figure(look, mood, { headOnly: true }), "-17 -76 34 34", "head-icon", "", `--tint: var(--${look.outfit})`);
    },
  };
})();
