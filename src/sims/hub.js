// Điều phối mô phỏng: #/sim liệt kê, #/sim/<id> mở theo kind (layers, waves, lab).
"use strict";
(function () {
  const { el } = G;
  const OPEN = { layers: () => G.sims.openLayers, waves: () => G.sims.openWaves, lab: () => G.sims.openLab };

  G.sims.kind = (sim) => sim.kind || "layers";
  G.sims.list = () => Object.values(G.D.sims).sort((a, b) => G.D.domains.findIndex((d) => d.id === a.domain) - G.D.domains.findIndex((d) => d.id === b.domain));
  G.sims.blurb = (sim) => sim.blurb;

  G.sims.open = function (root, simId) {
    if (!simId) return listView(root);
    const sim = simId && Object.hasOwn(G.D.sims, simId) ? G.D.sims[simId] : null;
    const open = sim && OPEN[G.sims.kind(sim)] && OPEN[G.sims.kind(sim)]();
    if (!open) {
      root.append(el("h1", { text: "Không tìm thấy mô phỏng" }), el("a", { href: "#/sim" }, "Về danh sách mô phỏng"));
      return;
    }
    root.append(el("a", { href: "#/sim", class: "small back-link" }, "← Mọi mô phỏng"));
    open(root, sim);
  };

  function listView(root) {
    const st = G.store.state.sims;
    root.append(
      el("h1", { text: "Mô phỏng" }),
      el("p", { class: "lead", text: "Mỗi mô phỏng cho thấy cơ chế phía sau một nhóm quy tắc: tấn công lọt ở đâu, điểm giữ riêng tụt ra sao. Điểm tốt nhất được cộng vào XP." }),
      el("div", { class: "grid" }, G.sims.list().map((m) => {
        const r = st[m.id];
        return el("a", { class: "card card-link", href: "#/sim/" + m.id, "data-sim": m.id },
          el("div", { class: "row" }, G.art.emblem(m.domain, 36), G.domainChip(m.domain)),
          el("h3", { text: m.title }),
          el("p", { class: "muted small", text: G.sims.blurb(m) }),
          el("div", { class: "stat", text: r ? `${r.best}/${r.max}` : "—" }),
          el("span", { class: "muted small", text: r ? `điểm tốt nhất sau ${r.runs} lần chơi` : "chưa chơi" }));
      }))
    );
  }
})();
