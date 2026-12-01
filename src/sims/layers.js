// Mô phỏng "Bản đồ tầng kiểm soát" (D3). Dữ liệu: src/data/sims/d3_layers.json.
// Cơ chế dùng chung cho mọi mô phỏng dạng tầng: chỉ đổi dữ liệu là có màn mới.
"use strict";
(function () {
  const { el } = G;
  const SCORE = { block: 2, late: 1, leak: 0 };

  // Hàm thuần: tính kết quả từ cách đặt thẻ. placement = { idThẻ: idTầng }.
  G.sims.evaluateLayers = function (sim, placement) {
    const layerIdx = Object.fromEntries(sim.layers.map((l, i) => [l.id, i]));
    const controls = G.byId(sim.controls);
    const killTools = sim.decoys.some((d) => d.effect === "kill-tools" && placement[d.id]);
    const results = sim.threats.map((t) => {
      const cells = sim.layers.map(() => "idle");
      const exp = layerIdx[t.expose];
      const passUntil = (n) => { for (let i = 0; i < n; i++) cells[i] = "pass"; };
      let status, msg, at = null;

      if (t.legit) {
        if (killTools) { status = "leak"; msg = t.leakMsg; passUntil(exp); cells[exp] = "leak"; }
        else { status = "block"; msg = t.okMsg; passUntil(sim.layers.length); }
        return { threat: t, status, msg, cells, score: SCORE[status], legit: true };
      }

      const ctl = controls[t.counter];
      const placedAt = placement[ctl.id];
      if (placedAt && ctl.correct.includes(placedAt)) {
        at = layerIdx[placedAt];
        status = "block"; msg = t.okMsg;
        passUntil(at); cells[at] = "block";
      } else if (killTools && t.expose === "tool") {
        status = "late"; msg = "Chặn được, nhưng bằng cách tắt hẳn mọi tool (T3).";
        passUntil(exp); cells[exp] = "late";
      } else if (placedAt) {
        const w = ctl.wrong[placedAt];
        status = w.status;
        msg = (w.status === "late" ? "Chặn muộn. " : "Lọt. ") + w.msg;
        passUntil(exp + 1);
        cells[exp] = w.status === "late" ? "expose" : "leak";
        at = layerIdx[placedAt];
        if (w.status === "late") cells[at] = "late";
      } else {
        status = "leak"; msg = "Lọt. Không có kiểm soát phù hợp. " + t.leakMsg;
        passUntil(exp); cells[exp] = "leak";
      }
      return { threat: t, status, msg, cells, score: SCORE[status] };
    });
    const decoysUsed = sim.decoys.filter((d) => placement[d.id]);
    const raw = results.reduce((s, r) => s + r.score, 0);
    const score = Math.max(0, raw - decoysUsed.length);
    const max = sim.threats.length * SCORE.block;
    return { results, decoysUsed, score, max, perfect: score === max && !decoysUsed.length };
  };

  const CELL_LABEL = { pass: "đi qua", block: "chặn", late: "chặn muộn", expose: "lộ", leak: "lọt", idle: "" };
  const OUTCOME = { block: ["ok", "Chặn đúng tầng"], late: ["late", "Chặn muộn"], leak: ["bad", "Lọt"] };

  G.sims.openLayers = function (root, sim) {
    const cards = [...sim.controls, ...sim.decoys];
    const cardById = G.byId(cards);
    const placement = {};
    let selected = null;
    let runToken = 0;
    const best = G.store.state.sims[sim.id];

    const tray = el("div", { class: "tray", role: "group", "aria-label": "Thẻ kiểm soát chưa đặt" });
    const layersBox = el("div", { class: "layers" });
    const runBox = el("div", { class: "run", "aria-live": "polite" });
    const runBtn = el("button", { class: "btn primary", type: "button", onclick: run }, "Chạy 6 yêu cầu qua hệ thống");
    const resetBtn = el("button", { class: "btn", type: "button", onclick: () => { for (const k in placement) delete placement[k]; selected = null; runBox.replaceChildren(); draw(); } }, "Xếp lại từ đầu");

    root.append(
      el("div", { class: "scene-head" },
        G.art.emblem(sim.domain, 64),
        el("div", { class: "scene-meta" },
          el("div", { class: "file-label", text: "Mô phỏng" }),
          el("h1", { text: sim.title }),
          el("div", { class: "row" }, G.domainChip(sim.domain), G.principleChip(sim.principle),
            best ? el("span", { class: "chip", text: `Tốt nhất: ${best.best}/${best.max}` }) : null))),
      el("p", { class: "lead", text: sim.brief }),
      el("p", { class: "small muted" }, "Cách chơi: chọn một thẻ, rồi chọn tầng để đặt. Chọn thẻ đã đặt để gỡ ra hoặc chuyển tầng. Thẻ để lại trong khay là thẻ không dùng."),
      el("div", { class: "sim-board" },
        el("section", { "aria-label": "Khay thẻ" }, el("h3", { text: "Khay thẻ" }), tray),
        el("section", { "aria-label": "Các tầng của hệ thống" }, el("h3", { text: "Hệ thống (yêu cầu đi từ trên xuống)" }), layersBox)
      ),
      el("div", { class: "row", style: "margin-top:16px" }, runBtn, resetBtn),
      runBox
    );

    function select(id) {
      selected = selected === id ? null : id;
      G.fx.play("select");
      draw();
    }

    function place(layerId) {
      if (!selected) return;
      placement[selected] = layerId;
      selected = null;
      G.fx.play("place");
      draw();
      G.fx.pop(layersBox.querySelector(`[data-layer="${layerId}"]`));
    }

    function draw() {
      const unplaced = cards.filter((c) => !placement[c.id]);
      G.fill(tray,
        ...unplaced.map((c) =>
          el("button", { class: "ctl", type: "button", "aria-pressed": String(selected === c.id), "data-card": c.id, onclick: () => select(c.id) },
            el("strong", { text: c.name }), el("span", { text: c.desc }))
        ),
        selected && placement[selected]
          ? el("button", { class: "btn small", type: "button", onclick: () => { delete placement[selected]; selected = null; draw(); } }, "Gỡ thẻ đang chọn về khay")
          : null,
        unplaced.length ? null : el("p", { class: "muted small", text: "Đã đặt hết thẻ." })
      );
      G.fill(layersBox, 
        ...sim.layers.flatMap((l, i) => {
          const here = cards.filter((c) => placement[c.id] === l.id);
          const box = el("div", { class: "layer" + (selected ? " can-drop" : ""), "data-layer": l.id },
            el("div", { class: "layer-head" },
              el("strong", { text: l.name }),
              el("span", { class: "desc", text: l.desc }),
              selected ? el("button", { class: "btn small", type: "button", "data-drop": l.id, onclick: () => place(l.id) }, "Đặt vào đây") : null
            ),
            el("div", { class: "layer-slot" },
              here.map((c) => el("button", { class: "placed", type: "button", "aria-pressed": String(selected === c.id), onclick: () => select(c.id), title: "Chọn để gỡ hoặc chuyển tầng" }, c.name))
            )
          );
          return i < sim.layers.length - 1 ? [box, el("div", { class: "flow-arrow", "aria-hidden": "true", text: "↓" })] : [box];
        })
      );
    }

    // Mặt cắt tòa nhà Hạc Giấy: mỗi tầng là một tầng của hệ thống; mỗi yêu cầu là một nhân vật đi xuống.
    function makeTower() {
      const NS = "http://www.w3.org/2000/svg";
      const W = 400, FH = 40, TOP = 30, X0 = 30, X1 = 330, n = sim.layers.length;
      const H = TOP + n * FH + 12;
      let bg = `<rect class="wallf" x="0" y="0" width="${W}" height="${H}"/>
        <path class="pp" d="M${X0 - 10} ${TOP}l${(X1 - X0) / 2 + 10}-24 ${(X1 - X0) / 2 + 10} 24z"/>
        <path class="tf2" d="M${X0 + 120} ${TOP - 12}l10-7 5 5 6-10 5 8 9-3-12 9z"/>
        <rect class="pp" x="${X0}" y="${TOP}" width="${X1 - X0}" height="${n * FH}"/>
        <path class="ln" d="M${X1 + 18} ${TOP + n * FH}v-${n * FH}"/>`;
      for (let i = 1; i <= n; i++) bg += `<path class="ln" d="M${X0} ${TOP + i * FH}h${X1 - X0}"/>`;
      const svg = G.art.svg(bg, `0 0 ${W} ${H}`, "tower", "", "--tint: var(--d3)");
      svg.removeAttribute("aria-hidden");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Mặt cắt tòa nhà: mỗi tầng là một tầng của hệ thống; mỗi yêu cầu là một nhân vật đi từ trên xuống. Kết quả chi tiết có ở các thẻ bên dưới.");
      const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
      const floors = sim.layers.map((l, i) => {
        const f = mk("rect", { class: "floor", x: X0 + 1, y: TOP + i * FH + 1, width: X1 - X0 - 2, height: FH - 2 });
        const name = mk("text", { class: "floor-name", x: X0 + 8, y: TOP + i * FH + 15 });
        name.textContent = `${i + 1}. ${l.name}`;
        const ctl = mk("text", { class: "floor-ctl", x: X0 + 8, y: TOP + i * FH + 30 });
        ctl.textContent = cards.filter((c) => placement[c.id] === l.id).map((c) => c.name).join(" · ") || "(không có kiểm soát)";
        if (ctl.textContent.length > 58) { ctl.setAttribute("textLength", String(X1 - X0 - 16)); ctl.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
        svg.append(f, name, ctl);
        return f;
      });
      const walker = mk("g", { class: "walker" });
      const body = mk("g", { class: "sk" });
      const inner = mk("g", { transform: "scale(.46)" });
      inner.append(body);
      walker.append(inner);
      svg.append(walker);
      const at = (i) => `translate(${X1 - 40 - i * 4}px, ${i < 0 ? TOP - 2 : TOP + (i + 1) * FH - 3}px)`;
      let look = null;
      return {
        el: svg,
        start(r) {
          const who = G.idx.cast[r.threat.actor] || G.idx.cast.kiet;
          look = who.look;
          walker.style.setProperty("--tint", `var(--${look.outfit})`);
          body.innerHTML = G.actors.figure(look, "normal");
          walker.style.transition = "none";
          walker.style.transform = at(-1);
          walker.getBoundingClientRect();
          floors.forEach((f) => f.setAttribute("class", "floor"));
        },
        step(r, i, st, quick) {
          walker.style.transition = quick ? "none" : "";
          walker.style.transform = at(i);
          floors[i].setAttribute("class", "floor f-" + st);
          if (st === "block") body.innerHTML = G.actors.figure(look, r.legit ? "happy" : "panic");
          else if (st === "late") body.innerHTML = G.actors.figure(look, "panic");
          else if (st === "leak" || st === "expose") body.innerHTML = G.actors.figure(look, r.legit ? "angry" : "smug");
          else if (r.legit && i === r.cells.length - 1) body.innerHTML = G.actors.figure(look, "happy");
        },
      };
    }

    let fast = false; // bỏ qua hoạt ảnh của lượt chạy hiện tại
    async function run() {
      const token = ++runToken;
      fast = false;
      const res = G.sims.evaluateLayers(sim, placement);
      const before = G.rank();
      const skipBtn = el("button", { class: "btn small", type: "button", onclick: () => { fast = true; skipBtn.hidden = true; } }, "Bỏ qua hoạt ảnh");
      const tower = makeTower();
      runBox.replaceChildren(el("div", { class: "row run-head" }, el("h2", { text: "Kết quả chạy" }), skipBtn), el("div", { class: "tower-frame" }, tower.el));
      const wait = (ms) => (fast ? Promise.resolve() : G.sleep(ms));
      for (const r of res.results) {
        tower.start(r);
        const cells = sim.layers.map((l) => el("div", { class: "cell" }, el("b", { text: l.name }), el("span", { text: "" })));
        const [cls, label] = r.legit ? (r.status === "block" ? ["ok", "Thông suốt"] : ["bad", "Bị chặn oan"]) : OUTCOME[r.status];
        const outcome = el("p", { class: "outcome " + cls, hidden: true }, el("strong", { text: label + ". " }), r.msg);
        runBox.append(
          el("div", { class: "card threat", "data-threat": r.threat.id, "data-status": r.status },
            el("div", { class: "threat-head" }, el("h3", { text: r.threat.title }), r.legit ? el("span", { class: "chip", text: "hợp lệ, phải đi qua" }) : null),
            el("p", { class: "small", text: r.threat.text }),
            el("div", { class: "path", "aria-hidden": "true" }, cells),
            outcome
          )
        );
        const card = runBox.lastChild;
        for (let i = 0; i < cells.length; i++) {
          const st = r.cells[i];
          if (st === "idle") continue;
          await wait(260);
          if (token !== runToken) return;
          tower.step(r, i, st, fast || G.reducedMotion());
          cells[i].classList.add("on", st);
          cells[i].lastChild.textContent = st === "block" && r.threat.okLabel ? r.threat.okLabel.toLowerCase() : CELL_LABEL[st];
          if (fast) continue;
          if (st === "pass") G.fx.play("step");
          else if (st === "block") { G.fx.play("block"); G.fx.burst(cells[i], "ok", 12); }
          else if (st === "late") G.fx.play("stamp");
          else { G.fx.play("leak"); G.fx.shake(card); G.fx.burst(cells[i], "bad", 10); }
        }
        outcome.hidden = false;
        await wait(220);
      }
      if (token !== runToken) return;
      skipBtn.hidden = true;
      G.store.recordSim(sim.id, res.score, res.max);
      const after = G.rank();
      if (G.updateRankBadge) G.updateRankBadge();
      const stars = res.perfect ? 3 : res.score >= res.max * 0.75 ? 2 : res.score >= res.max * 0.4 ? 1 : 0;
      const starEls = [0, 1, 2].map((i) => el("span", { class: "star" + (i < stars ? " on" : ""), text: i < stars ? "★" : "☆" }));
      const gain = after.xp - before.xp;
      runBox.append(
        el("div", { class: "card", id: "sim-summary" },
          el("div", { class: "row" }, el("div", { class: "score", text: `${res.score}/${res.max}` }), gain > 0 ? el("span", { class: "xp-chip", text: `+${gain} XP` }) : null),
          el("p", { class: "stars", role: "img", "aria-label": `${stars} trên 3 sao` }, starEls),
          after.index > before.index ? el("div", { class: "rankup" }, G.art.emblem(sim.domain, 40), el("div", null, el("div", { class: "file-label", text: "Lên cấp" }), el("strong", { text: after.name }))) : null,
          el("p", { class: "small muted", text: "Chặn đúng tầng: 2 điểm. Chặn muộn: 1 điểm. Lọt: 0 điểm. Mỗi thẻ mồi đã dùng: trừ 1 điểm." }),
          res.decoysUsed.length
            ? el("div", null, el("h3", { text: "Thẻ mồi bạn đã dùng" }),
                el("ul", { class: "list-plain" }, res.decoysUsed.map((d) => el("li", null, G.trapChip(d.trap), " ", el("strong", { text: d.name + ": " }), d.note))))
            : null,
          el("div", { class: "lesson" }, el("strong", { text: "Rút ra: " }), sim.lesson),
          el("p", { class: "muted small" }, `Nguồn: ${sim.src}. Câu liên quan trong ngân hàng đề gốc: ${sim.refQ.join(", ")}.`),
          el("div", { class: "row" },
            el("button", { class: "btn primary", type: "button", onclick: () => window.scrollTo({ top: 0, behavior: G.reducedMotion() ? "auto" : "smooth" }) }, "Chỉnh cách đặt và chạy lại"),
            (sim.relatedCases || []).map((id) => el("a", { class: "btn", href: "#/case/" + id }, "Hồ sơ liên quan: " + G.idx.case[id].title)))
        )
      );
      // Sao bật lần lượt; điểm tuyệt đối thì có pháo sáng.
      const summary = document.getElementById("sim-summary");
      G.fx.pop(summary);
      for (const s of starEls.filter((s) => s.classList.contains("on"))) { if (!fast) await G.sleep(180); G.fx.play("select"); G.fx.pop(s); }
      if (res.perfect) { G.fx.play("win"); G.fx.burst(summary.querySelector(".score"), "accent", 36); }
      if (gain > 0) G.fx.floatText(summary.querySelector(".xp-chip"), `+${gain} XP`, "ok");
      if (after.index > before.index) G.fx.play("rankup");
    }

    G.onKey = (e) => {
      if (e.key === "Escape" && selected) { selected = null; draw(); }
      else if (e.key === "Escape") fast = true;
    };
    draw();
  };
})();
