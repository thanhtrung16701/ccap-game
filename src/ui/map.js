// Bản đồ Thị trấn Lục Bình và trang từng khu.
// Hình vẽ là chuỗi SVG tĩnh; tên công trình và số liệu gắn bằng textContent.
"use strict";
(function () {
  const { el } = G;
  const NS = "http://www.w3.org/2000/svg";

  // Hình công trình vẽ quanh gốc (0,0) = giữa mép dưới; mỗi loại một chi tiết riêng.
  const BUILDINGS = {
    "toa-hac-giay": `
      <rect class="sh" x="-30" y="-2" width="64" height="5"/>
      <rect class="tn" x="-28" y="-74" width="56" height="74" rx="2"/>
      <path class="ln thin" d="M-20 -62h10M-4 -62h8M10 -62h10M-20 -48h10M-4 -48h8M10 -48h10M-20 -34h10M-4 -34h8M10 -34h10"/>
      <rect class="pp" x="-7" y="-18" width="14" height="18"/>
      <path class="pp" d="M-14 -82l10-8 5 6 7-12 6 10 10-3-14 12z"/>`,
    xuong: `
      <rect class="sh" x="-36" y="-2" width="76" height="5"/>
      <rect class="pp" x="18" y="-66" width="10" height="30"/>
      <path class="ln thin smoke" d="M23 -70c-4-6 4-8 0-14"/>
      <path class="tn" d="M-34 0v-36l14-10v10l14-10v10l14-10v10l20-12v48z"/>
      <rect class="pp" x="-24" y="-20" width="14" height="20"/>
      <rect class="glassf" x="0" y="-26" width="22" height="10" rx="1"/>`,
    truong: `
      <rect class="sh" x="-32" y="-2" width="68" height="5"/>
      <rect class="tn" x="-30" y="-40" width="60" height="40" rx="2"/>
      <path class="pp" d="M-34 -40l34-18 34 18z"/>
      <path class="ln" d="M0 -58v-18"/><path class="af" d="M0 -76l12 4-12 4z"/>
      <rect class="pp" x="-6" y="-18" width="12" height="18"/>
      <rect class="glassf" x="-24" y="-30" width="12" height="10"/><rect class="glassf" x="12" y="-30" width="12" height="10"/>`,
    "hoi-truong": `
      <rect class="sh" x="-34" y="-2" width="72" height="5"/>
      <rect class="tn" x="-32" y="-46" width="64" height="46" rx="2"/>
      <rect class="glassf" x="-26" y="-40" width="52" height="18" rx="1"/>
      <path class="ln thin" d="M-26 -31h52M-9 -40v18M9 -40v18"/>
      <rect class="pp" x="-8" y="-16" width="16" height="16"/>
      <path class="ln" d="M-32 -46h64"/>`,
    "thu-vien": `
      <rect class="sh" x="-30" y="-2" width="64" height="5"/>
      <rect class="tn" x="-28" y="-42" width="56" height="42" rx="2"/>
      <path class="pp" d="M-32 -42q32-20 64 0z"/>
      <rect class="pp" x="-14" y="-34" width="28" height="12" rx="1"/>
      <path class="ln thin" d="M-10 -34v12M-5 -34v12M0 -34v12M5 -34v12M10 -34v12"/>
      <rect class="pp" x="-6" y="-16" width="12" height="16"/>`,
    "hanh-chinh": `
      <rect class="sh" x="-34" y="-2" width="72" height="5"/>
      <path class="pp" d="M-34 -40l34-16 34 16z"/>
      <rect class="tn" x="-30" y="-40" width="60" height="6"/>
      <path class="ln" d="M-24 -34v30M-12 -34v30M12 -34v30M24 -34v30"/>
      <rect class="pp" x="-34" y="-6" width="68" height="6"/>
      <rect class="pp" x="-5" y="-26" width="10" height="20"/>`,
  };

  const MAP_BG = `
    <rect class="grassf" x="0" y="0" width="420" height="240" rx="12"/>
    <path class="water" d="M-10 128c60-20 90 14 150 2s100-26 160-8 90 10 130-6v28c-40 16-70 4-130 6s-100 24-160 8-90-18-150 0z"/>
    <path class="lucbinh" d="M14 134c3-6 9-6 12 0-3 4-9 4-12 0zM140 136c3-6 9-6 12 0-3 4-9 4-12 0zM162 128c3-6 9-6 12 0-3 4-9 4-12 0zM262 122c3-6 9-6 12 0-3 4-9 4-12 0zM392 120c3-6 9-6 12 0-3 4-9 4-12 0z"/>
    <path class="road" d="M210 0v240M0 120h70M350 120h70"/>
    <path class="ln thin" d="M196 124h28v14h-28z"/>
    <path class="ln thin" d="M200 124v14M206 124v14M212 124v14M218 124v14"/>
    <circle class="tree" cx="40" cy="210" r="9"/><circle class="tree" cx="384" cy="34" r="9"/><circle class="tree" cx="150" cy="30" r="7"/><circle class="tree" cx="270" cy="214" r="8"/>`;

  // Hồ sơ thuộc một công trình: theo địa điểm của cảnh, hoặc theo domain nếu chưa có cảnh.
  G.buildingCases = function (bid) {
    const b = bid && Object.hasOwn(G.D.world.buildings, bid) ? G.D.world.buildings[bid] : null;
    if (!b) return [];
    return G.activeCases.filter((c) => {
      const s = G.D.scenes[c.id];
      return s ? G.D.world.places[s.place].building === bid : b.domains.includes(c.domain);
    });
  };

  function progress(bid) {
    const cs = G.buildingCases(bid);
    const done = cs.filter((c) => (G.store.state.cases[c.id] || {}).right > 0).length;
    return { done, total: cs.length };
  }

  G.views.map = function (root) {
    const svg = G.art.svg(MAP_BG, "0 0 420 240", "town-map", "", "");
    svg.removeAttribute("aria-hidden");
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", `Bản đồ ${G.D.world.town}`);
    const list = el("ul", { class: "district-list" });
    for (const [bid, b] of Object.entries(G.D.world.buildings)) {
      const p = progress(bid);
      const a = document.createElementNS(NS, "a");
      a.setAttribute("href", "#/khu/" + bid);
      a.setAttribute("class", "bld");
      a.setAttribute("aria-label", `${b.name}: ${b.domains.join(", ")}, đã làm đúng ${p.done}/${p.total} hồ sơ`);
      a.dataset.bld = bid;
      a.style.setProperty("--tint", `var(--${b.domains[0].toLowerCase()})`);
      const g = document.createElementNS(NS, "g");
      g.setAttribute("transform", `translate(${b.at[0]} ${b.at[1]})`);
      g.innerHTML = `<g class="sk">${BUILDINGS[bid] || BUILDINGS["hoi-truong"]}</g>`;
      const name = document.createElementNS(NS, "text");
      name.setAttribute("class", "bld-name");
      name.setAttribute("y", "13");
      name.setAttribute("text-anchor", "middle");
      name.textContent = b.name;
      const badge = document.createElementNS(NS, "g");
      badge.setAttribute("transform", "translate(34 -50)");
      badge.innerHTML = `<circle class="${p.total && p.done === p.total ? "okf" : "pp"}" r="11"/>`;
      const bt = document.createElementNS(NS, "text");
      bt.setAttribute("class", "bld-badge");
      bt.setAttribute("y", "3");
      bt.setAttribute("text-anchor", "middle");
      bt.textContent = `${p.done}/${p.total}`;
      badge.append(bt);
      g.append(name, badge);
      a.append(g);
      svg.append(a);
      list.append(el("li", null, el("a", { href: "#/khu/" + bid },
        el("strong", { text: b.name }), " ", el("span", { class: "muted small", text: `${b.domains.join(", ")} · ${p.done}/${p.total} hồ sơ đúng` }))));
    }
    root.append(
      el("h1", { text: G.D.world.town }),
      el("p", { class: "lead" }, `Mỗi công trình là một nhóm chủ đề trong đề thi. Vào một khu để gặp nhân vật, xem hiện trường và làm hồ sơ kỹ thuật.`),
      el("div", { class: "map-frame" }, svg),
      el("h2", { text: "Các khu" }),
      list
    );
  };

  G.views.district = function (root, bid) {
    const b = bid && Object.hasOwn(G.D.world.buildings, bid) ? G.D.world.buildings[bid] : null;
    if (!b) {
      root.append(el("h1", { text: "Không tìm thấy khu này" }), el("a", { href: "#/ban-do" }, "Về bản đồ"));
      return;
    }
    const cs = G.buildingCases(bid);
    const s = G.store.state.cases;
    const sims = Object.values(G.D.sims).filter((m) => b.domains.includes(m.domain));
    root.append(
      el("a", { href: "#/ban-do", class: "small back-link" }, "← Bản đồ thị trấn"),
      el("div", { class: "scene-head" },
        G.art.emblem(b.domains[0], 64),
        el("div", { class: "scene-meta" },
          el("div", { class: "file-label", text: `${G.D.world.town} · ${b.domains.join(", ")}` }),
          el("h1", { text: b.name }),
          el("div", { class: "row" }, b.domains.map((d) => G.domainChip(d))))),
      el("ul", { class: "case-list" },
        cs.map((c) => {
          const sc = G.D.scenes[c.id];
          const r = s[c.id];
          const st = !r ? "" : r.lastOk ? "ok" : "bad";
          return el("li", { class: "case-item" },
            el("a", { href: "#/case/" + c.id },
              el("span", { class: "status " + st, "aria-label": !r ? "chưa làm" : r.lastOk ? "lần gần nhất đúng" : "lần gần nhất sai" }),
              el("span", { class: "title" }, sc ? sc.title : c.title, el("span", { class: "muted small", text: sc ? ` · hồ sơ: ${c.title}` : "" })),
              sc ? el("span", { class: "chip", text: "có hiện trường" }) : null));
        })),
      sims.length ? el("h2", { text: "Mô phỏng" }) : null,
      sims.length ? el("div", { class: "row" }, sims.map((m) => el("a", { class: "btn", href: "#/sim/" + m.id }, m.title))) : null
    );
  };
})();
