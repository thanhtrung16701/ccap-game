// Mô phỏng "Phòng thí nghiệm eval" (D4). Dữ liệu: src/data/sims/d4_lab.json (kind: "lab").
// Hàm thuần: G.sims.labVersion, G.sims.labBest, G.sims.evaluateLab. Phần vẽ chỉ hiển thị kết quả.
"use strict";
(function () {
  const { el } = G;
  const key = (ids) => [...ids].sort().join("+") || "goc";
  const clamp = (x) => Math.max(0, Math.min(99, x));

  // Điểm của một phiên bản chỉ phụ thuộc tập thay đổi đã áp dụng (cộng dồn, không phụ thuộc thứ tự).
  G.sims.labVersion = function (sim, ids) {
    const tw = G.byId(sim.tweaks);
    let dev = sim.base.dev, held = sim.base.held, cost = sim.base.cost;
    const broken = new Set();
    for (const id of ids) {
      const t = tw[id];
      dev += t.dev; held += t.held; cost += t.cost;
      (t.breaks || []).forEach((b) => broken.add(b));
    }
    return { ids: [...ids], key: key(ids), dev: clamp(dev), held: clamp(held), cost: Math.round(cost * 100) / 100, broken: [...broken].sort() };
  };

  // Điểm giữ riêng tốt nhất đạt được mà vẫn trong ngân sách và không làm hỏng ca hồi quy.
  G.sims.labBest = function (sim) {
    const n = sim.tweaks.length;
    let best = G.sims.labVersion(sim, []);
    for (let m = 1; m < 1 << n; m++) {
      const v = G.sims.labVersion(sim, sim.tweaks.filter((_, i) => m & (1 << i)).map((t) => t.id));
      if (v.cost <= sim.budget && !v.broken.length && v.held > best.held) best = v;
    }
    return best;
  };

  // log = { ship: [id thay đổi của bản ra mắt], regression: [key các bản đã chạy hồi quy], peeks: [key các bản đã mở tập giữ riêng, theo thứ tự] }
  G.sims.evaluateLab = function (sim, log) {
    const v = G.sims.labVersion(sim, log.ship);
    const best = G.sims.labBest(sim);
    const base = sim.base.held;
    const qPts = Math.round(6 * Math.max(0, Math.min(1, (v.held - base) / Math.max(1, best.held - base))));
    const parts = [];
    parts.push({ id: "quality", max: 6, pts: qPts, ok: qPts === 6,
      msg: `Điểm giữ riêng của bản ra mắt: ${v.held}% (bản tốt nhất trong ràng buộc: ${best.held}%). Điểm dev của nó: ${v.dev}%.` });
    const inBudget = v.cost <= sim.budget;
    parts.push({ id: "budget", max: 2, pts: inBudget ? 2 : 0, ok: inBudget,
      msg: inBudget ? `Chi phí ${v.cost}× trong ngân sách ${sim.budget}×.` : `Chi phí ${v.cost}× vượt ngân sách ${sim.budget}× đã nêu (T2: làm to hơn).` });
    const ran = (log.regression || []).includes(v.key);
    const regPts = v.broken.length ? 0 : ran ? 2 : 1;
    parts.push({ id: "regression", max: 2, pts: regPts, ok: regPts === 2,
      msg: v.broken.length ? `Bản ra mắt làm hỏng ${v.broken.length}/${sim.regressionSize} ca hồi quy${ran ? " (bạn đã thấy mà vẫn ra mắt)" : " mà bạn chưa chạy bộ hồi quy để biết"}.`
        : ran ? "Đã chạy bộ hồi quy trên đúng bản ra mắt: không ca nào hỏng." : "Không ca nào hỏng, nhưng bạn chưa chạy hồi quy trên bản này: lần này là may." });
    const peeks = log.peeks || [];
    const heldOk = peeks.length === 1 && peeks[0] === v.key;
    parts.push({ id: "heldout", max: 2, pts: heldOk ? 2 : 0, ok: heldOk,
      msg: heldOk ? "Mở tập giữ riêng đúng một lần, trên đúng bản ra mắt."
        : !peeks.length ? "Chưa đo trên tập giữ riêng: con số bạn có trong tay chỉ là điểm dev."
        : peeks.length > 1 ? `Đã mở tập giữ riêng ${peeks.length} lần để so các bản: dùng nó để chọn thì nó thành tập dev thứ hai.`
        : "Tập giữ riêng được đo trên một bản khác bản ra mắt." });
    const score = parts.reduce((s, p) => s + p.pts, 0), max = parts.reduce((s, p) => s + p.max, 0);
    return { version: v, best, parts, score, max, perfect: score === max };
  };

  // Biểu đồ đường: điểm dev (nét liền, tròn) và điểm giữ riêng (nét đứt, vuông) theo phiên bản. Một trục: phần trăm.
  function drawChart(svgHost, versions, showHeld) {
    const NS = "http://www.w3.org/2000/svg";
    const W = 400, H = 190, L = 34, R = 78, T = 14, B = 26, Y0 = 60, Y1 = 100;
    const n = Math.max(versions.length, 2);
    const x = (i) => L + (i * (W - L - R)) / (n - 1);
    const y = (v) => T + ((Y1 - v) * (H - T - B)) / (Y1 - Y0);
    const mk = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
    const svg = mk("svg", { viewBox: `0 0 ${W} ${H}`, class: "lab-chart", role: "img", "aria-label": "Biểu đồ điểm theo phiên bản. Số liệu đầy đủ ở bảng phiên bản bên dưới." });
    for (let v = Y0; v <= Y1; v += 10) {
      svg.append(mk("line", { class: "grid", x1: L, x2: W - R + 8, y1: y(v), y2: y(v) }), mk("text", { class: "axis", x: L - 6, y: y(v) + 3, "text-anchor": "end" }, v + "%"));
    }
    versions.forEach((v, i) => svg.append(mk("text", { class: "axis", x: x(i), y: H - 8, "text-anchor": "middle" }, "v" + i)));
    const series = [
      { id: "dev", cls: "s-dev", name: "Dev", pts: versions.map((v, i) => [i, v.dev]) },
      { id: "held", cls: "s-held", name: "Giữ riêng", pts: versions.map((v, i) => (showHeld || v.peeked ? [i, v.held] : null)).filter(Boolean) },
    ];
    for (const s of series) {
      if (!s.pts.length) continue;
      if (s.pts.length > 1) svg.append(mk("polyline", { class: "line " + s.cls, points: s.pts.map(([i, v]) => `${x(i)},${y(v)}`).join(" ") }));
      for (const [i, v] of s.pts) {
        const g = mk("g", { class: "pt" });
        g.append(s.id === "dev" ? mk("circle", { class: "mark " + s.cls, cx: x(i), cy: y(v), r: 4.5 }) : mk("rect", { class: "mark " + s.cls, x: x(i) - 4.5, y: y(v) - 4.5, width: 9, height: 9, rx: 1.5 }),
          mk("circle", { class: "hit", cx: x(i), cy: y(v), r: 11 }), mk("title", {}, `v${i} · ${s.name}: ${v}%`));
        svg.append(g);
      }
      const [li, lv] = s.pts[s.pts.length - 1];
      const other = series.find((o) => o !== s && o.pts.length && o.pts[o.pts.length - 1][0] === li);
      const dy = other && Math.abs(other.pts[other.pts.length - 1][1] - lv) < 4 ? (s.id === "dev" ? -7 : 9) : 3;
      svg.append(mk("text", { class: "dlabel", x: x(li) + 9, y: y(lv) + dy }, `${s.name} ${lv}%`));
    }
    svgHost.replaceChildren(svg);
  }

  G.sims.openLab = function (root, sim) {
    const tw = G.byId(sim.tweaks);
    let applied = []; // thay đổi đang áp dụng, theo thứ tự
    const versions = [];
    const regression = new Set();
    const peeks = [];
    let shipped = null;
    const best = G.store.state.sims[sim.id];

    const pushVersion = () => {
      const v = G.sims.labVersion(sim, applied);
      v.label = applied.length ? tw[applied[applied.length - 1]].name : "Bản gốc";
      v.peeked = peeks.includes(v.key);
      v.reg = regression.has(v.key);
      versions.push(v);
      return v;
    };
    pushVersion();

    const tweaksBox = el("div", { class: "tray" });
    const chartBox = el("div", { class: "lab-chart-box" });
    const legend = el("p", { class: "lab-legend small" },
      el("span", { class: "key s-dev" }, "● Dev (nét liền)"), " ", el("span", { class: "key s-held" }, "■ Giữ riêng (nét đứt, chỉ hiện khi đã mở)"));
    const statBox = el("div", { class: "lab-stats", "aria-live": "polite" });
    const regBox = el("div", { class: "reg-grid", "aria-label": "Bộ hồi quy" });
    const tableBox = el("div");
    const actions = el("div", { class: "row" });
    const resultBox = el("div", { "aria-live": "polite" });
    const bi = el("div", { class: "lab-bi", "aria-hidden": "true" });

    root.append(
      el("div", { class: "scene-head" },
        G.art.emblem(sim.domain, 64),
        el("div", { class: "scene-meta" },
          el("div", { class: "file-label", text: "Mô phỏng" }),
          el("h1", { text: sim.title }),
          el("div", { class: "row" }, G.domainChip(sim.domain), G.principleChip(sim.principle),
            best ? el("span", { class: "chip", text: `Tốt nhất: ${best.best}/${best.max}` }) : null))),
      el("p", { class: "lead", text: sim.brief }),
      el("p", { class: "small muted", text: sim.metaphor }),
      el("div", { class: "row" },
        el("span", { class: "chip", text: `Ngân sách chi phí ≤ ${sim.budget}× bản gốc` }), el("span", { class: "chip", text: "Tập dev: 200 câu" }),
        el("span", { class: "chip", text: "Tập giữ riêng: 200 câu, niêm phong" }), el("span", { class: "chip", text: `Bộ hồi quy: ${sim.regressionSize} ca` })),
      el("div", { class: "sim-board" },
        el("section", { "aria-label": "Các thay đổi prompt" }, el("h3", { text: "Thay đổi có thể thử" }), el("p", { class: "small muted", text: "Mỗi thay đổi tạo một phiên bản mới; điểm dev đo ngay." }), tweaksBox),
        el("section", { "aria-label": "Bàn thí nghiệm" }, el("h3", { text: "Bàn thí nghiệm" }),
          el("div", { class: "lab-bench" }, el("div", { class: "lab-chart-wrap" }, legend, chartBox), bi),
          statBox, regBox, actions)),
      el("h3", { text: "Bảng phiên bản" }), tableBox, resultBox);

    const cur = () => versions[versions.length - 1];

    function drawBi(mood) {
      bi.innerHTML = "";
      const svg = G.art.svg(`<g class="sk" transform="translate(30 96)">${G.actors.figure(G.idx.cast.bi.look, mood)}</g>`, "0 0 60 100", "lab-bi-svg", "", "--tint: var(--d4)");
      bi.append(svg);
    }

    function draw() {
      const v = cur();
      const done = !!shipped;
      G.fill(tweaksBox, ...sim.tweaks.map((t) => {
        const isOn = applied.includes(t.id);
        return el("button", { class: "ctl", type: "button", "data-tweak": t.id, disabled: isOn || done ? "" : null, "aria-pressed": String(isOn), onclick: () => apply(t.id) },
          el("strong", { text: (isOn ? "✓ " : "") + t.name }), el("span", { text: "Ngoài đời: " + t.life }));
      }));
      drawChart(chartBox, versions, done);
      G.fill(statBox,
        el("div", null, el("b", { text: `v${versions.length - 1}` }), el("span", { text: v.label })),
        el("div", null, el("b", { text: `${v.dev}%` }), el("span", { text: "điểm dev" })),
        el("div", null, el("b", { text: v.peeked || done ? `${v.held}%` : "niêm phong" }), el("span", { text: "giữ riêng" })),
        el("div", { class: v.cost > sim.budget ? "over" : "" }, el("b", { text: `${v.cost}×` }), el("span", { text: "chi phí" })));
      G.fill(regBox,
        el("span", { class: "small", text: v.reg || done ? `Hồi quy: ${sim.regressionSize - v.broken.length}/${sim.regressionSize} đạt` : "Hồi quy: chưa chạy trên bản này" }),
        el("div", { class: "reg-cells" }, Array.from({ length: sim.regressionSize }, (_, i) => {
          const id = "r" + String(i + 1).padStart(2, "0");
          const st = !(v.reg || done) ? "" : v.broken.includes(id) ? "bad" : "good";
          return el("i", { class: "reg " + st, title: id + (st === "bad" ? ": hỏng" : st ? ": đạt" : "") });
        })));
      G.fill(actions, done ? null : [
        el("button", { class: "btn", type: "button", id: "lab-reg", onclick: runRegression, disabled: v.reg ? "" : null }, "Chạy bộ hồi quy"),
        el("button", { class: "btn", type: "button", id: "lab-held", onclick: peek, disabled: v.peeked ? "" : null }, "Mở tập giữ riêng"),
        el("button", { class: "btn", type: "button", id: "lab-undo", onclick: undo, disabled: applied.length ? null : "" }, "Hoàn tác thay đổi cuối"),
        el("button", { class: "btn primary", type: "button", id: "lab-ship", onclick: ship }, `Ra mắt v${versions.length - 1}`)]);
      G.fill(tableBox, el("table", { class: "wave-table lab-table" },
        el("thead", null, el("tr", null, ["Bản", "Thay đổi", "Dev", "Giữ riêng", "Chi phí", "Hồi quy"].map((h) => el("th", { text: h })))),
        el("tbody", null, versions.map((x, i) => el("tr", { class: i === versions.length - 1 ? "cur" : "" },
          el("td", { text: "v" + i }), el("td", { text: x.label }), el("td", { text: x.dev + "%" }),
          el("td", { text: x.peeked || done ? x.held + "%" : "niêm phong" }), el("td", { text: x.cost + "×" }),
          el("td", { text: x.reg || done ? `${sim.regressionSize - x.broken.length}/${sim.regressionSize}` : "chưa chạy" }))))));
    }

    function apply(id) {
      if (applied.includes(id) || shipped) return;
      const prev = cur();
      applied = [...applied, id];
      const v = pushVersion();
      G.fx.play("place");
      drawBi(v.dev > prev.dev ? "smug" : "normal");
      draw();
      G.fx.floatText(statBox.children[1], `${v.dev - prev.dev >= 0 ? "+" : ""}${v.dev - prev.dev} dev`, v.dev >= prev.dev ? "ok" : "bad");
    }
    function undo() {
      if (!applied.length || shipped) return;
      applied = applied.slice(0, -1);
      versions.pop();
      G.fx.play("select");
      draw();
    }
    function runRegression() {
      const v = cur();
      regression.add(v.key);
      v.reg = true;
      G.fx.play(v.broken.length ? "wrong" : "correct");
      draw();
      if (v.broken.length) { G.fx.shake(regBox); drawBi("panic"); }
    }
    function peek() {
      const v = cur();
      peeks.push(v.key);
      versions.forEach((x) => { if (x.key === v.key) x.peeked = true; });
      G.fx.play("reveal");
      drawBi(v.dev - v.held > 4 ? "panic" : "happy");
      draw();
    }

    async function ship() {
      const before = G.rank();
      shipped = applied.slice();
      const res = G.sims.evaluateLab(sim, { ship: shipped, regression: [...regression], peeks });
      G.store.recordSim(sim.id, res.score, res.max);
      const after = G.rank();
      if (G.updateRankBadge) G.updateRankBadge();
      draw();
      const v = res.version;
      drawBi(v.dev - v.held > 4 ? "panic" : "happy");
      const stars = res.perfect ? 3 : res.score >= res.max * 0.75 ? 2 : res.score >= res.max * 0.4 ? 1 : 0;
      const starEls = [0, 1, 2].map((i) => el("span", { class: "star" + (i < stars ? " on" : ""), text: i < stars ? "★" : "☆" }));
      const gain = after.xp - before.xp;
      const used = shipped.map((id) => tw[id]).filter((t) => t.trap);
      const summary = el("div", { class: "card", id: "sim-summary" },
        el("h2", { text: `Đã ra mắt v${versions.length - 1}` }),
        el("p", null, `Lộ diện: đường nét đứt trên biểu đồ là điểm giữ riêng của mọi phiên bản. Bản ra mắt có dev ${v.dev}%, giữ riêng ${v.held}%`, v.dev - v.held > 4 ? el("strong", { text: `: chênh ${v.dev - v.held} điểm, phần lớn mức tăng dev là học tủ.` }) : "."),
        el("div", { class: "row" }, el("div", { class: "score", text: `${res.score}/${res.max}` }), gain > 0 ? el("span", { class: "xp-chip", text: `+${gain} XP` }) : null),
        el("p", { class: "stars", role: "img", "aria-label": `${stars} trên 3 sao` }, starEls),
        after.index > before.index ? el("div", { class: "rankup" }, G.art.emblem(sim.domain, 40), el("div", null, el("div", { class: "file-label", text: "Lên cấp" }), el("strong", { text: after.name }))) : null,
        el("ul", { class: "list-plain lab-parts" }, res.parts.map((p) => el("li", { "data-part": p.id, "data-ok": String(p.ok) }, el("strong", { text: `${p.pts}/${p.max} · ` }), p.msg))),
        used.length ? el("div", null, el("h3", { text: "Thay đổi dính bẫy trong bản ra mắt" }),
          el("ul", { class: "list-plain" }, used.map((t) => el("li", null, G.trapChip(t.trap), " ", el("strong", { text: t.name + ": " }), t.note)))) : null,
        el("div", { class: "lesson" }, el("strong", { text: "Rút ra: " }), sim.lesson),
        el("p", { class: "muted small" }, `Nguồn: ${sim.src}. Câu liên quan trong ngân hàng đề gốc: ${sim.refQ.join(", ")}. Số điểm trong mô phỏng là giả lập để minh họa cơ chế.`),
        el("div", { class: "row" },
          el("button", { class: "btn primary", type: "button", onclick: restart }, "Làm lại từ bản gốc"),
          (sim.relatedCases || []).map((id) => el("a", { class: "btn", href: "#/case/" + id }, "Hồ sơ liên quan: " + G.idx.case[id].title))));
      resultBox.replaceChildren(summary);
      G.fx.pop(summary);
      if (!G.reducedMotion()) chartBox.scrollIntoView({ behavior: "smooth", block: "center" });
      const line = chartBox.querySelector(".line.s-held");
      if (line && !G.reducedMotion() && line.getTotalLength) {
        const len = line.getTotalLength();
        line.animate([{ strokeDashoffset: len, strokeDasharray: `${len}` }, { strokeDashoffset: 0, strokeDasharray: `${len}` }], { duration: 900, easing: "ease-out" });
      }
      for (const s of starEls.filter((s) => s.classList.contains("on"))) { await G.sleep(180); G.fx.play("select"); G.fx.pop(s); }
      if (res.perfect) { G.fx.play("win"); G.fx.burst(summary.querySelector(".score"), "accent", 36); }
      if (gain > 0) G.fx.floatText(summary.querySelector(".xp-chip"), `+${gain} XP`, "ok");
      if (after.index > before.index) G.fx.play("rankup");
    }

    function restart() {
      applied = []; versions.length = 0; regression.clear(); peeks.length = 0; shipped = null;
      pushVersion();
      resultBox.replaceChildren();
      drawBi("normal");
      draw();
      window.scrollTo({ top: 0, behavior: G.reducedMotion() ? "auto" : "smooth" });
    }

    drawBi("normal");
    draw();
  };
})();
