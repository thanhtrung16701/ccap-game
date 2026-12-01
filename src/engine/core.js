// Tiện ích chung và chỉ mục dữ liệu. File này nạp đầu tiên.
"use strict";
const G = (window.G = { modes: {}, sims: {}, views: {} });

// Tạo phần tử DOM. Không dùng innerHTML với dữ liệu để tránh chèn mã.
G.el = function (tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid instanceof Node ? kid : String(kid));
  }
  return n;
};

// Thay toàn bộ con của node, bỏ qua null/false (replaceChildren gốc sẽ in chữ "null").
G.fill = function (node, ...kids) {
  node.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
  return node;
};

G.shuffle = function (arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

G.byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

// Tô sáng các cụm tín hiệu trong đoạn văn, trả về DocumentFragment.
G.highlight = function (text, phrases) {
  const ranges = [];
  for (const p of phrases || []) {
    let i = text.indexOf(p);
    while (p && i !== -1) {
      ranges.push([i, i + p.length]);
      i = text.indexOf(p, i + p.length);
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push(r.slice());
  }
  const frag = document.createDocumentFragment();
  let pos = 0;
  for (const [a, b] of merged) {
    if (a > pos) frag.append(text.slice(pos, a));
    frag.append(G.el("mark", { text: text.slice(a, b) }));
    pos = b;
  }
  if (pos < text.length) frag.append(text.slice(pos));
  return frag;
};

G.reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
G.sleep = (ms) => new Promise((r) => setTimeout(r, G.reducedMotion() ? 0 : ms));

// ---- Dữ liệu ----
G.D = window.GAME_DATA;
G.idx = {
  principle: G.byId(G.D.principles),
  trap: G.byId(G.D.traps),
  domain: G.byId(G.D.domains),
  fact: G.byId(G.D.facts),
  case: G.byId(G.D.cases),
};
G.domainOrder = G.D.domains.map((d) => d.id); // đã xếp theo tỉ trọng giảm dần
G.activeCases = G.D.cases
  .filter((c) => !c.retired)
  .sort((a, b) => G.domainOrder.indexOf(a.domain) - G.domainOrder.indexOf(b.domain) || a.id.localeCompare(b.id));

G.trapChip = (id) => G.el("span", { class: "chip trap", title: G.idx.trap[id].signs }, `${id} · ${G.idx.trap[id].name}`);
G.principleChip = (id) => G.el("span", { class: "chip principle", title: G.idx.principle[id].text }, `${id} · ${G.idx.principle[id].name}`);
G.domainChip = (id) => G.el("span", { class: "chip" }, `${id} · ${G.idx.domain[id].name}`);

// Sự kiện có hạn dùng: quá 180 ngày kể từ ngày nguồn thì gắn nhãn cảnh báo.
G.FACT_STALE_DAYS = 180;
G.factIsStale = function (fact, now = new Date()) {
  const age = (now - new Date(fact.asOf + "T00:00:00")) / 86400000;
  return age > G.FACT_STALE_DAYS;
};
G.factLine = function (id) {
  const f = G.idx.fact[id];
  return G.el(
    "li",
    null,
    G.el("strong", { text: f.topic + ": " }),
    f.text,
    " ",
    G.el("span", { class: "muted small", text: `(nguồn đọc ngày ${f.asOf})` }),
    G.factIsStale(f) ? [" ", G.el("span", { class: "chip warn", text: "có thể đã lỗi thời" })] : null
  );
};
