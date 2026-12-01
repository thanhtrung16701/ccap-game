// Bộ đạo cụ và phông nền cho Hiện trường. Mỗi đạo cụ vẽ quanh gốc (0,0) = điểm giữa mép dưới.
// Chuỗi SVG tĩnh; nhãn chữ (sign) được gắn bằng textContent ở stage.js, không ghép vào chuỗi.
"use strict";
(function () {
  const folderClosed = `
    <path class="tn" d="M-12 0V-17h9l2.5 3H12V0z"/>
    <path class="pp" d="M-12.5 0l2-11.5h25l-2 11.5z"/>`;
  const folderOpen = `
    <path class="pp" d="M-17 0l2.5-15h14.5V0z"/>
    <path class="pp" d="M0 0V-15h14.5l2.5 15z"/>
    <path class="ln thin" d="M-13 -11h10M-13.5 -7.5h10.5M-14 -4h8M3 -11h10M3 -7.5h10.5M3 -4h7"/>`;
  const envelope = (seal) => `
    <rect class="pp" x="-13" y="-17" width="26" height="17" rx="1.5"/>
    <path class="ln thin" d="M-13 -17l13 9.5 13-9.5"/>
    ${seal}`;

  const PROPS = {
    counter: () => `
      <rect class="sh" x="-62" y="-2" width="128" height="6" rx="3"/>
      <rect class="pp" x="-60" y="-45" width="120" height="45" rx="2"/>
      <path class="ln thin" d="M-40 -40v35M-20 -40v35M0 -40v35M20 -40v35M40 -40v35"/>
      <rect class="tn" x="-65" y="-51" width="130" height="7.5" rx="2.5"/>
      <rect class="pp" x="-16" y="-34" width="32" height="10" rx="2"/>
      <circle class="dot" cx="-12" cy="-29" r="0.9"/><circle class="dot" cx="12" cy="-29" r="0.9"/>`,
    folder: (st, p) => {
      const mark = p.mark === "y-te" ? `<rect class="badf" x="${st === "closed" ? 3 : -11}" y="${st === "closed" ? -10 : -14}" width="8" height="8" rx="1.5"/><path class="paperst" d="M${st === "closed" ? 7 : -7} ${st === "closed" ? -8.5 : -12.5}v5M${st === "closed" ? 4.5 : -9.5} ${st === "closed" ? -6 : -10}h5"/>` : "";
      if (st === "open") return folderOpen + mark;
      if (st === "redacted") return folderOpen + `<rect class="inkf" x="-14" y="-12.5" width="11" height="3.2" rx="1"/><rect class="inkf" x="2.5" y="-9" width="11" height="3.2" rx="1"/><rect class="inkf" x="-14" y="-5.5" width="9" height="3" rx="1"/>` + mark;
      return folderClosed + mark;
    },
    pen: () => `
      <g transform="rotate(-28)"><rect class="inkf" x="-13" y="-5" width="21" height="5.5" rx="1.8"/><path class="pp" d="M8 -5h4l3 2.7-3 2.8h-4z"/><path class="ln thin" d="M-9 -5v5.5"/></g>`,
    note: () => `
      <g transform="rotate(-5)"><rect class="sh" x="-10" y="-19" width="23" height="20"/><rect class="notef" x="-12" y="-21" width="23" height="21"/><path class="ln thin" d="M-8 -15h15M-8 -10.5h15M-8 -6h10"/><rect class="tape" x="-6" y="-24" width="11" height="5"/></g>`,
    sign: () => `
      <path class="sh" d="M-36 0h74v3h-74z"/>
      <path class="pp" d="M-38 0l5-20h66l5 20z"/>
      <path class="ln thin" d="M-31 -16h62"/>`,
    stack: () => {
      let s = "";
      const tilts = [-3, 4, -6, 2, -2, 5];
      tilts.forEach((t, i) => { s += `<g transform="translate(${(i % 2 ? 3 : -3)} ${-i * 7}) rotate(${t})">${folderClosed}</g>`; });
      return s + `<path class="as" d="M-20 -48l4 4M22 -50l-4 5M0 -58v-6"/>`;
    },
    idcard: () => `
      <path class="ln thin" d="M-6 -14l6-9 6 9"/>
      <rect class="pp" x="-12" y="-15" width="24" height="15" rx="2"/>
      <rect class="tn" x="-9" y="-12" width="7.5" height="9" rx="1"/>
      <path class="ln thin" d="M1.5 -10h8M1.5 -6.5h6M1.5 -3h7"/>`,
    letter: (st) => {
      if (st === "open") return `<rect class="pp" x="-11" y="-22" width="22" height="22" rx="1"/><path class="ln thin" d="M-7 -17h14M-7 -13h14M-7 -9h10M-7 -5h12"/>`;
      if (st === "evil") return envelope(`<circle class="badf" cx="0" cy="-8" r="4.2"/><path class="paperst" d="M0 -10.5v3M0 -5.2v.3"/><path class="badst" d="M-13 -17l-3-6 6 3M13 -17l3-6-6 3"/>`);
      return envelope(`<circle class="af" cx="0" cy="-8" r="3.2"/>`);
    },
    glassbox: (st) => `
      <rect class="sh" x="-21" y="-1" width="44" height="4" rx="2"/>
      ${st === "full" ? `<g transform="translate(0 -3)">${PROPS.letter("evil")}</g>` : ""}
      <rect class="glass" x="-22" y="-28" width="44" height="28" rx="2.5"/>
      <path class="ln thin" d="M-17 -23l7 0M-17 -19l4 0"/>
      <path class="ln" d="M-22 -28l4-4h44l-4 4M22 -28v28l4-4v-28"/>`,
    mailbox: (st) => `
      <ellipse class="sh" cx="0" cy="1" rx="18" ry="3"/>
      <rect class="pp" x="-4" y="-8" width="8" height="8"/>
      <rect class="tn" x="-15" y="-48" width="30" height="40" rx="3"/>
      <path class="tn" d="M-17 -48a17 10 0 0 1 34 0z"/>
      <rect class="inkf" x="-10" y="-40" width="20" height="3.5" rx="1.7"/>
      <rect class="pp" x="-9" y="-30" width="18" height="10" rx="1.5"/>
      <path class="ln thin" d="M-6 -26.5h12M-6 -23.5h8"/>
      ${st === "locked" ? `<rect class="pp" x="-6" y="-19" width="12" height="9" rx="2"/><path class="ln" d="M-3.5 -19v-3a3.5 3.5 0 0 1 7 0v3"/><circle class="dot" cx="0" cy="-14.5" r="1.2"/>` : ""}
      ${st === "sending" ? `<path class="as" d="M-6 -52l-4 -7M0 -54v-8M6 -52l4 -7"/>` : ""}`,
    ledger: () => `
      <path class="sh" d="M-15 0h32v3h-32z"/>
      <path class="tn" d="M-15 0v-9h30v9z"/>
      <path class="pp" d="M-15 -9l2.5-4h30l-2.5 4z"/>
      <path class="ln thin" d="M-13 -4.5h26"/>
      <rect class="af" x="8" y="-14" width="3" height="9"/>`,
    cup: () => `
      <path class="pp" d="M-7 0l-1.5-14h17l-1.5 14z"/>
      <path class="ln" d="M8 -11c5 0 5 6 0 6"/>
      <path class="ln thin steam" d="M-3 -17c-2.5-3 2.5-4.5 0-8M3 -17c-2.5-3 2.5-4.5 0-8"/>`,
    gate: (st) => `
      <ellipse class="sh" cx="0" cy="1" rx="10" ry="2.5"/>
      <rect class="pp" x="-6" y="-44" width="12" height="44" rx="2"/>
      <rect class="tn" x="-8" y="-48" width="16" height="7" rx="2"/>
      <g class="gate-arm" transform="rotate(${st === "closed" ? 0 : 68} 0 -36)">
        <rect class="pp" x="-64" y="-39.5" width="60" height="7" rx="3.5"/>
        <rect class="badf" x="-56" y="-39.5" width="8" height="7"/><rect class="badf" x="-40" y="-39.5" width="8" height="7"/><rect class="badf" x="-24" y="-39.5" width="8" height="7"/>
      </g>
      <circle class="pp" cx="0" cy="-36" r="3"/>`,
    pile: () => {
      let s = "";
      [[-14, 0, -8], [10, 0, 6], [-2, -9, 3], [-18, -16, -14], [12, -17, 10], [0, -26, -4], [-8, -33, 9]].forEach(([x, y, r]) => {
        s += `<g transform="translate(${x} ${y}) rotate(${r})">${envelope(`<circle class="af" cx="0" cy="-8" r="2.6"/>`)}</g>`;
      });
      return s;
    },
  };

  // ---- Đạo cụ Lát 2b ----
  Object.assign(PROPS, {
    conveyor: (st) => {
      let r = "";
      for (let x = -176; x <= 176; x += 32) r += `<circle class="pp" cx="${x}" cy="-30" r="4.5"/><circle class="dot" cx="${x}" cy="-30" r="1"/>`;
      return `<rect class="sh" x="-190" y="-2" width="384" height="5" rx="2"/>
        <path class="ln" d="M-172 -24v24M-60 -24v24M60 -24v24M172 -24v24M-180 0h20M-70 0h20M50 0h20M162 0h20"/>
        <rect class="pp" x="-194" y="-37" width="388" height="14" rx="7"/>${r}
        ${st === "running" ? `<path class="as" d="M-150 -44h22l-5-4M-10 -44h22l-5-4M130 -44h22l-5-4"/>` : ""}`;
    },
    station: (st) => `
      <rect class="tn" x="-26" y="-46" width="52" height="46" rx="4"/>
      <rect class="pp" x="-21" y="-41" width="42" height="15" rx="2"/>
      <path class="ln thin" d="M-26 -20h52M-18 -8h16"/>
      <circle class="${st === "broken" ? "badf" : st === "fixed" ? "okf" : "okf"}" cx="15" cy="-10" r="3.2"/>
      ${st === "broken" ? `<path class="ln thin" d="M-6 -48c-4-6 4-8 0-14M4 -48c-4-6 4-8 0-14"/><path class="badst" d="M8 -14l-4 6"/>` : ""}
      ${st === "fixed" ? `<path class="okst" d="M-20 -52l4 4 8-8"/>` : ""}`,
    meter: (st) => {
      const ang = { low: -55, mid: 0, high: 55, wild: 80 }[st];
      return `<circle class="pp" cx="0" cy="-24" r="21"/>
        <path class="okst" d="M-15 -14a18 18 0 0 1 3-21"/><path class="warnst" d="M-9 -38a18 18 0 0 1 18 0"/><path class="badst" d="M12 -35a18 18 0 0 1 3 21"/>
        <g transform="rotate(${ang} 0 -24)"><path class="ln" d="M0 -24v-15"/></g><circle class="dot" cx="0" cy="-24" r="2.4"/>
        ${st === "wild" ? `<path class="badst" d="M-26 -42l-5-5M26 -42l5-5M0 -50v-7"/>` : ""}`;
    },
    board: () => `
      <rect class="sh" x="-80" y="-1" width="164" height="4"/>
      <rect class="woodf" x="-82" y="-72" width="164" height="72" rx="3"/>
      <rect class="chalkboard" x="-76" y="-66" width="152" height="60" rx="2"/>
      <path class="ln" d="M-60 0h30"/><rect class="paperf" x="-52" y="-4" width="10" height="3" rx="1"/>`,
    scoreboard: () => `
      <rect class="woodf" x="-46" y="-46" width="92" height="46" rx="3"/>
      <rect class="chalkboard" x="-41" y="-41" width="82" height="36" rx="2"/>
      <path class="ln thin" d="M-20 -46l20-12 20 12"/><circle class="dot" cx="0" cy="-58" r="1.6"/>`,
    whiteboard: () => `
      <path class="ln" d="M-50 0l8-30M50 0l-8-30M-44 0h-10M44 0h10"/>
      <rect class="pp" x="-64" y="-100" width="128" height="72" rx="3"/>
      <rect class="pp" x="-58" y="-28" width="116" height="5" rx="2"/>
      <rect class="af" x="30" y="-31" width="12" height="3.5" rx="1.5"/>`,
    schooldesk: () => `
      <ellipse class="sh" cx="0" cy="1" rx="30" ry="3"/>
      <path class="ln" d="M-24 0v-26M24 0v-26M-24 -12h48"/>
      <rect class="tn" x="-30" y="-32" width="60" height="7" rx="2"/>`,
    papers: (st) => `
      <g transform="rotate(-4)"><rect class="pp" x="-12" y="-16" width="24" height="16"/></g>
      <g transform="rotate(3)"><rect class="pp" x="-12" y="-17" width="24" height="16"/><path class="ln thin" d="M-8 -12h16M-8 -8h16M-8 -4h10"/></g>
      ${st === "graded" ? `<path class="badst" d="M2 -22l4 5 8-11"/>` : ""}`,
    binder: (st) => st === "open" ? `
      <path class="sh" d="M-36 0h74v3h-74z"/>
      <path class="pp" d="M-36 0l3-18h33v18z"/><path class="pp" d="M0 0V-18h33l3 18z"/>
      <path class="ln thin" d="M-30 -14h24M-30 -10h24M-31 -6h20M5 -14h24M5 -10h24M5 -6h18"/>
      <rect class="tn" x="-2" y="-19" width="4" height="19"/>` : `
      <path class="sh" d="M-28 0h58v3h-58z"/>
      <rect class="pp" x="-28" y="-22" width="56" height="22" rx="2"/>
      <path class="ln thin" d="M-24 -18h48M-24 -14h48M-24 -10h48M-24 -6h48"/>
      <rect class="tn" x="-30" y="-24" width="60" height="5" rx="2"/>
      <rect class="pp" x="-10" y="-17" width="20" height="8" rx="1"/>`,
    dial: (st) => {
      const ang = { low: -70, medium: -25, high: 25, max: 70 }[st];
      return `<rect class="pp" x="-16" y="-10" width="32" height="10" rx="2"/>
        <path class="ln thin" d="M-13 -22l-3-2M-6 -27l-1-3M6 -27l1-3M13 -22l3-2"/>
        <circle class="tn" cx="0" cy="-18" r="9"/>
        <g transform="rotate(${ang} 0 -18)"><path class="ln" d="M0 -18v-8"/></g>
        ${st === "max" ? `<path class="badst" d="M14 -30l5-5M-14 -30l-5-5"/>` : ""}`;
    },
    phone: (st) => `
      <path class="tn" d="M-14 0l3-12h22l3 12z"/>
      <path class="pp" d="M-15 -12c0-6 30-6 30 0l-4 2h-22z"/>
      <circle class="pp" cx="0" cy="-5" r="3"/>
      ${st === "ringing" ? `<path class="as" d="M-20 -18l-5-4M20 -18l5-4M0 -22v-6"/>` : ""}`,
    table: () => `
      <ellipse class="sh" cx="0" cy="1" rx="84" ry="3"/>
      <path class="ln" d="M-70 0v-28M70 0v-28M-58 0v-26M58 0v-26"/>
      <rect class="pp" x="-74" y="-28" width="148" height="10" rx="1"/>
      <rect class="tn" x="-82" y="-35" width="164" height="8" rx="3"/>`,
    noticeboard: () => `
      <rect class="sh" x="-44" y="-2" width="92" height="4"/>
      <rect class="woodf" x="-46" y="-72" width="92" height="72" rx="3"/>
      <rect class="tn" x="-41" y="-67" width="82" height="62" rx="2"/>
      <rect class="pp" x="-36" y="-62" width="72" height="36" rx="1"/>
      <circle class="badf" cx="0" cy="-62" r="2.2"/>
      <g transform="rotate(-6)"><rect class="pp" x="-34" y="-22" width="20" height="13"/></g>
      <g transform="rotate(5)"><rect class="pp" x="14" y="-22" width="20" height="13"/></g>`,
    lockedcase: () => `
      <rect class="sh" x="-44" y="-2" width="92" height="4"/>
      <rect class="tn" x="-46" y="-80" width="92" height="80" rx="4"/>
      <rect class="pp" x="-40" y="-74" width="80" height="54" rx="2"/>
      <rect class="glass" x="-40" y="-74" width="80" height="54" rx="2"/>
      <path class="ln thin" d="M-34 -68l10 0M-34 -64l6 0"/>
      <rect class="pp" x="-7" y="-15" width="14" height="11" rx="2"/>
      <path class="ln" d="M-4 -15v-3a4 4 0 0 1 8 0v3"/><circle class="dot" cx="0" cy="-9.5" r="1.3"/>`,
    crate: () => `
      <rect class="sh" x="-40" y="-2" width="84" height="5"/>
      <rect class="woodf" x="-40" y="-56" width="80" height="56" rx="2"/>
      <path class="ln" d="M-40 -38h80M-40 -19h80M-40 -56l80 56"/>
      <path class="ln thin" d="M-36 -50h8M28 -10h8"/>`,
  });
  // Lát 3: cửa phòng có nhãn (mỗi cửa là một tool/quyền) và chìa khóa (credential).
  Object.assign(PROPS, {
    door: (st) => `
      <rect class="sh" x="-26" y="-2" width="54" height="4"/>
      <rect class="tn" x="-26" y="-88" width="52" height="88" rx="2"/>
      ${st === "open" ? `<rect class="inkf" x="-21" y="-70" width="42" height="70"/>
      <path class="pp" d="M-21 0V-70l-12 6V6z"/><circle class="dot" cx="-30" cy="-30" r="1.6"/>` : `
      <rect class="pp" x="-21" y="-70" width="42" height="70"/>
      <path class="ln thin" d="M-16 -64h32v26h-32zM-16 -32h32v26h-32z"/>
      <circle class="dot" cx="15" cy="-34" r="1.8"/>`}
      ${st === "locked" ? `<rect class="badf" x="9" y="-41" width="10" height="8" rx="1.5"/><path class="ln" d="M11 -41v-3a3 3 0 0 1 6 0v3"/>` : ""}
      <rect class="pp" x="-22" y="-86" width="44" height="13" rx="1.5"/>`,
    key: (st) => st === "master" ? `
      <circle class="ln" cx="0" cy="-16" r="7"/>
      <g transform="rotate(-20 0 -9)"><rect class="af" x="-2" y="-14" width="4" height="14" rx="1"/><path class="ln thin" d="M2 -5h4M2 -2h3"/></g>
      <g transform="rotate(25 0 -9)"><rect class="af" x="-2" y="-14" width="4" height="14" rx="1"/><path class="ln thin" d="M2 -5h4M2 -2h3"/></g>
      <g transform="rotate(70 0 -9)"><rect class="af" x="-2" y="-14" width="4" height="14" rx="1"/></g>
      <g transform="rotate(-65 0 -9)"><rect class="af" x="-2" y="-14" width="4" height="14" rx="1"/></g>` : `
      <circle class="af" cx="-7" cy="-6" r="5"/><circle class="pp" cx="-7" cy="-6" r="1.8"/>
      <rect class="af" x="-2" y="-7.5" width="14" height="3" rx="1"/><path class="ln thin" d="M8 -4.5v3M11 -4.5v2.5"/>`,
  });
  PROPS.note = ((base) => (st) => st === "red" ? base().replace('class="notef"', 'class="badf"') : base())(PROPS.note);

  // Vị trí chữ nhãn theo loại đạo cụ: y của dòng đầu, khoảng cách dòng, lớp CSS.
  const LABEL = {
    sign: { y: -6, gap: 9, cls: "sign-label" },
    station: { y: -30.5, gap: 7, cls: "sign-label small" },
    board: { y: -50, gap: 13, cls: "chalk-label" },
    scoreboard: { y: -26, gap: 11, cls: "chalk-label" },
    whiteboard: { y: -82, gap: 12, cls: "sign-label board" },
    noticeboard: { y: -51, gap: 8.5, cls: "sign-label small" },
    lockedcase: { y: -56, gap: 10, cls: "sign-label small" },
    meter: { y: 9, gap: 8, cls: "sign-label small" },
    crate: { y: -26, gap: 9, cls: "sign-label" },
    door: { y: -77, gap: 8, cls: "sign-label small" },
  };

  // Phông nền theo địa điểm (vùng 400 x 220, sàn ở y = 200).
  function spines(x0, x1, yBase, seed) {
    let s = "", x = x0, i = seed;
    while (x < x1 - 6) {
      const w = 5 + (i * 7) % 5, h = 18 + (i * 13) % 14;
      s += `<rect class="${i % 3 === 0 ? "tf2" : "pp"}" x="${x}" y="${yBase - h}" width="${w}" height="${h}" rx="1"/>`;
      x += w + 1.5; i++;
    }
    return s;
  }
  const floor = `
    <rect class="wallf" x="0" y="0" width="400" height="200"/>
    <rect class="floorf" x="0" y="200" width="400" height="20"/>
    <path class="ln" d="M0 200h400"/>
    <path class="ln thin" d="M0 210h400M40 200l-8 20M120 200l-6 20M200 200v20M280 200l6 20M360 200l8 20"/>`;
  const BACKDROPS = {
    "kho-ho-so": `
      ${floor}
      <rect class="pp" x="28" y="48" width="124" height="152" rx="3"/>
      <path class="ln" d="M28 92h124M28 132h124M28 172h124"/>
      ${spines(32, 148, 92, 1)}${spines(32, 70, 132, 4)}${spines(136, 148, 132, 6)}${spines(32, 148, 172, 9)}
      <rect class="pp" x="64" y="36" width="52" height="12" rx="2"/>
      <path class="ln thin" d="M70 42h40"/>
      <rect class="pp" x="268" y="34" width="84" height="62" rx="3"/>
      <path class="ln thin" d="M310 34v62M268 65h84"/>
      <path class="cloud" d="M280 58c0-5 7-6 9-2 2-5 10-3 9 2 4 0 4 5 0 5h-17c-4 0-4-5-1-5z"/>
      <circle class="pp" cx="214" cy="52" r="13"/>
      <path class="ln" d="M214 52v-8M214 52l6 3"/>
      <circle class="dot" cx="214" cy="52" r="1.3"/>
      <rect class="pp" x="356" y="104" width="40" height="96" rx="2"/>
      <circle class="dot" cx="362" cy="152" r="1.8"/>`,
    sanh: `
      ${floor}
      <path class="tf2" d="M66 74l22-18 10 12 14-26 12 20 20-6-26 24z"/>
      <path class="ln" d="M66 74l22-18 10 12 14-26 12 20 20-6-26 24zM98 68l-4 12M112 42l-6 38"/>
      <rect class="pp" x="34" y="96" width="132" height="14" rx="2"/>
      <path class="ln thin" d="M44 103h112"/>
      <path class="pp" d="M162 200l-4-24h22l-4 24z"/>
      <path class="leaf" d="M169 176c-10-6-14-18-8-26 4 8 8 14 8 26zM169 176c8-8 18-10 22-4-8 2-14 2-22 4zM169 176c0-12 4-22 12-26 0 10-4 18-12 26z"/>
      <rect class="pp" x="312" y="112" width="48" height="88" rx="3"/>
      <rect class="glassf" x="318" y="120" width="36" height="28" rx="2"/>
      <path class="ln thin" d="M318 160h36"/>
      <rect class="pp" x="364" y="104" width="34" height="96" rx="2"/>
      <circle class="dot" cx="369" cy="152" r="1.8"/>
      <rect class="pp" x="366" y="86" width="30" height="12" rx="2"/>
      <path class="ln thin" d="M370 92h22"/>`,
  };

  Object.assign(BACKDROPS, {
    xuong: `
      ${floor}
      <path class="grid" d="M0 30h400M0 60h400M0 90h400M0 120h400M0 150h400M0 180h400M20 0v30M60 30v30M100 0v30M140 30v30M180 0v30M220 30v30M260 0v30M300 30v30M340 0v30M380 30v30M40 60v30M80 90v30M120 60v30M160 90v30M200 60v30M240 90v30M280 60v30M320 90v30M360 60v30"/>
      <rect class="glassf" x="40" y="16" width="56" height="30" rx="2"/><rect class="glassf" x="172" y="16" width="56" height="30" rx="2"/>
      <path class="ln thin" d="M68 16v30M200 16v30"/>
      <path class="ln" d="M0 58h400M0 64h400"/><circle class="pp" cx="300" cy="61" r="5"/>
      <path class="hazard" d="M0 200h400"/>
      <rect class="pp" x="300" y="40" width="40" height="14" rx="2"/><path class="ln thin" d="M306 47h28"/>`,
    "lop-hoc": `
      ${floor}
      <rect class="pp" x="12" y="40" width="42" height="56" rx="2"/>
      <path class="leaf" d="M20 84c4-12 10-18 18-20-4 8-8 14-18 20zM26 74c8-14 16-16 22-14-6 6-12 10-22 14z"/>
      <path class="ln thin" d="M18 50h30M18 56h20"/>
      <circle class="pp" cx="256" cy="34" r="12"/><path class="ln" d="M256 34v-7M256 34l5 3"/>
      <rect class="pp" x="350" y="104" width="44" height="96" rx="2"/><circle class="dot" cx="356" cy="152" r="1.8"/>
      <rect class="glassf" x="356" y="112" width="32" height="22" rx="2"/>`,
    "phong-hop": `
      ${floor}
      <rect class="glassf" x="236" y="24" width="140" height="78" rx="3"/>
      <path class="ln" d="M236 24h140v78h-140z"/>
      <path class="skyline" d="M240 102v-26h12v-12h10v20h8v-30h14v38h10v-18h16v24h12v-34h14v40h14v-14h12v12z"/>
      <path class="ln thin" d="M306 24v78"/>
      <path class="pp" d="M18 200l-4-26h24l-4 26z"/>
      <path class="leaf" d="M26 174c-10-6-14-18-8-26 4 8 8 14 8 26zM26 174c8-8 18-10 22-4-8 2-14 2-22 4zM26 174c0-12 4-22 12-26 0 10-4 18-12 26z"/>
      <rect class="pp" x="170" y="30" width="44" height="16" rx="2"/><path class="ln thin" d="M176 38h32"/>`,
    "phong-doc": `
      ${floor}
      <rect class="pp" x="112" y="30" width="176" height="96" rx="3"/>
      <path class="ln" d="M112 62h176M112 94h176"/>
      ${spines(116, 284, 62, 2)}${spines(116, 284, 94, 5)}${spines(116, 200, 126, 8)}
      <path class="ln" d="M200 0v18"/><path class="pp" d="M186 18h28l6 12h-40z"/><path class="glow" d="M180 30h40l30 100h-100z"/>
      <rect class="pp" x="356" y="104" width="40" height="96" rx="2"/><circle class="dot" cx="362" cy="152" r="1.8"/>`,
    "toa-hanh-chinh": `
      ${floor}
      <rect class="pp" x="150" y="16" width="100" height="22" rx="2"/>
      <path class="ln thin" d="M158 24h84M158 30h60"/>
      <rect class="pp" x="298" y="104" width="46" height="96" rx="2"/><circle class="dot" cx="336" cy="152" r="1.8"/>
      <rect class="pp" x="304" y="88" width="34" height="12" rx="2"/><path class="ln thin" d="M308 94h26"/>
      <path class="ln thin" d="M0 160h300M346 160h54"/>`,
    "van-phong": `
      ${floor}
      <path class="ln thin" d="M0 104h400"/>
      <rect class="glassf" x="290" y="22" width="48" height="44" rx="2"/><rect class="glassf" x="344" y="22" width="48" height="44" rx="2"/>
      <path class="ln thin" d="M314 22v44M368 22v44M290 44h48M344 44h48"/>
      <circle class="pp" cx="232" cy="26" r="11"/><path class="ln" d="M232 26v-6M232 26l5 3"/>
      <rect class="pp" x="10" y="16" width="170" height="14" rx="2"/>
      <path class="ln thin" d="M18 23h154"/>
      <path class="pp" d="M386 200l-3-20h16l-3 20z"/>
      <path class="leaf" d="M391 180c-8-5-10-14-6-20 3 6 6 10 6 20zM391 180c2-10 6-16 9-18 0 8-3 14-9 18z"/>`,
  });

  G.props = {
    types: Object.keys(PROPS),
    markup(type, state, p) { return PROPS[type](state, p || {}); },
    label(type) { return LABEL[type] || LABEL.sign; },
    backdrop(place) { return BACKDROPS[place] || floor; },
  };
})();
