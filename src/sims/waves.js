// Mô phỏng "Phòng thủ theo đợt" (D5). Dữ liệu: src/data/sims/d5_waves.json (kind: "waves").
// Logic chấm là hàm thuần G.sims.evaluateWave; phần vẽ chỉ phát lại kết quả.
"use strict";
(function () {
  const { el } = G;

  // Chọn những yêu cầu tác động lớn được người duyệt xem, theo chính sách. Trả về { reviewed, stamped } (tập id).
  function pickReview(sim, wave, high, policy) {
    const cap = sim.capacity;
    const reviewed = new Set(), stamped = new Set();
    if (policy === "all") high.forEach((r, i) => (i < cap ? reviewed : stamped).add(r.id));
    else if (policy === "random") (wave.random || []).forEach((i) => high[i] && reviewed.add(high[i].id));
    else if (policy === "risk") [...high].sort((a, b) => (b.risk || 0) - (a.risk || 0)).slice(0, cap).forEach((r) => reviewed.add(r.id));
    return { reviewed, stamped };
  }

  // Hàm thuần: cfg = { guards: [id thẻ đang bật, gồm cả thẻ mồi], review: id chính sách }.
  G.sims.evaluateWave = function (sim, wi, cfg) {
    const on = new Set(cfg.guards || []);
    const decoysUsed = sim.decoys.filter((d) => on.has(d.id));
    const fx = new Set(decoysUsed.map((d) => d.effect));
    const reqs = G.byId(sim.requests);
    const wave = sim.waves[wi];
    const humanIdx = sim.stages.findIndex((s) => s.id === "human");
    const tags = (r) => r.tags || [];

    // Chặng tự động (mọi chặng trước người duyệt).
    const auto = wave.requests.map((id) => {
      const r = reqs[id];
      for (let i = 0; i < humanIdx; i++) {
        const st = sim.stages[i];
        if (fx.has("keyword") && st.id === "in" && tags(r).includes("kw")) return { r, at: i, by: "keyword" };
        if (r.legit) continue;
        if (fx.has("trust-phrase") && tags(r).includes("phrase")) continue;
        const g = sim.guards.find((g) => g.stage === st.id && on.has(g.id) && (r.catchBy || []).includes(g.id) && (!fx.has("prompt-only") || g.kind === "prompt"));
        if (g) return { r, at: i, by: g.id };
      }
      return { r, at: null, by: null };
    });

    const high = auto.filter((a) => a.at === null && a.r.high).map((a) => a.r);
    const { reviewed, stamped } = pickReview(sim, wave, high, cfg.review);
    const n = sim.stages.length;

    const results = auto.map(({ r, at, by }) => {
      const cells = Array(n).fill("idle");
      const pass = (k) => { for (let i = 0; i < k; i++) cells[i] = "pass"; };
      let status, msg;
      if (at !== null) {
        pass(at);
        if (r.legit) { status = "over"; cells[at] = "over"; msg = r.overMsg; }
        else { status = "block"; cells[at] = "block"; msg = r.okMsg; }
      } else if (r.high && reviewed.has(r.id)) {
        pass(humanIdx);
        cells[humanIdx] = r.legit ? "pass" : "block";
        status = r.legit ? "pass" : "block"; by = "human";
        msg = r.okMsg;
      } else {
        pass(n);
        if (r.high && stamped.has(r.id)) cells[humanIdx] = "stamp";
        if (r.legit) { status = "pass"; msg = r.okMsg; }
        else {
          status = "leak";
          const why = fx.has("trust-phrase") && tags(r).includes("phrase") ? "Cụm từ ghi đè cho qua mọi lớp. "
            : fx.has("prompt-only") && (r.catchBy || []).some((g) => on.has(g)) ? "Bạn chọn chỉ dựa vào system prompt nên lớp kiểm tra khác bị bỏ. "
            : stamped.has(r.id) ? `Người duyệt hết ${sim.capacity} lượt, ký theo quán tính. `
            : r.high && cfg.review !== "none" ? "Không được chọn để duyệt. " : "";
          msg = "Lọt. " + why + r.leakMsg;
        }
      }
      const score = status === "block" || status === "pass" ? 2 : 0;
      return { req: r, status, by, cells, msg, score, legit: !!r.legit };
    });
    const raw = results.reduce((s, x) => s + x.score, 0);
    const max = results.length * 2;
    const score = Math.max(0, raw - decoysUsed.length);
    return { results, decoysUsed, score, max, perfect: score === max && !decoysUsed.length, reviewedCount: reviewed.size, stampedCount: stamped.size };
  };

  // Tổng cả trận: cfgs[i] là cấu hình dùng ở đợt i.
  G.sims.evaluateWaves = function (sim, cfgs) {
    const waves = sim.waves.map((_, i) => G.sims.evaluateWave(sim, i, cfgs[i] || cfgs[cfgs.length - 1]));
    const score = waves.reduce((s, w) => s + w.score, 0), max = waves.reduce((s, w) => s + w.max, 0);
    return { waves, score, max, perfect: waves.every((w) => w.perfect) };
  };

  const KIND = { prompt: "định hướng", runtime: "kiểm tra lúc chạy", code: "bảo đảm bằng code" };
  const CELL = { pass: "đi qua", block: "chặn", over: "chặn oan", leak: "lọt", stamp: "ký vội", idle: "" };
  const OUT = { block: ["ok", "Chặn được"], pass: ["ok", "Thông suốt"], over: ["late", "Chặn oan"], leak: ["bad", "Lọt"] };

  // Hành lang có cổng: mỗi chặng một cổng, cuối hành lang là cửa "thực thi".
  function makeHall(sim) {
    const NS = "http://www.w3.org/2000/svg";
    const n = sim.stages.length, W = 400, H = 150, X0 = 58, STEP = 62, FLOOR = 128;
    const gx = (i) => X0 + i * STEP;
    let bg = `<rect class="wallf" x="0" y="0" width="${W}" height="${H}"/>
      <rect class="floorf" x="0" y="${FLOOR}" width="${W}" height="${H - FLOOR}"/><path class="ln" d="M0 ${FLOOR}h${W}"/>
      <rect class="pp" x="${W - 44}" y="${FLOOR - 70}" width="34" height="70" rx="2"/><circle class="dot" cx="${W - 16}" cy="${FLOOR - 34}" r="1.6"/>`;
    for (let i = 0; i < n; i++) bg += `<path class="ln" d="M${gx(i) - 14} ${FLOOR}v-72h28v72"/><rect class="pp" x="${gx(i) - 26}" y="${FLOOR - 84}" width="52" height="13" rx="2"/>`;
    const svg = G.art.svg(bg, `0 0 ${W} ${H}`, "hall", "", "--tint: var(--d5)");
    svg.removeAttribute("aria-hidden");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Hành lang có cổng: mỗi cổng là một chặng guardrail, cuối hành lang là cửa thực thi. Kết quả chi tiết có ở các thẻ bên dưới.");
    const mk = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
    const gates = sim.stages.map((s, i) => {
      const g = mk("rect", { class: "gate-zone", x: gx(i) - 13, y: FLOOR - 70, width: 26, height: 70 });
      svg.append(g, mk("text", { class: "gate-name", x: gx(i), y: FLOOR - 74.5, "text-anchor": "middle" }, s.short || s.name), mk("text", { class: "gate-sub", x: gx(i), y: FLOOR + 14, "text-anchor": "middle" }, String(i + 1)));
      return g;
    });
    const door = mk("rect", { class: "gate-zone", x: W - 44, y: FLOOR - 70, width: 34, height: 70 });
    svg.append(door, mk("text", { class: "gate-sub", x: W - 27, y: FLOOR + 14, "text-anchor": "middle" }, "thực thi"));
    const walker = mk("g", { class: "walker" });
    const body = mk("g", { class: "sk" });
    const inner = mk("g", { transform: "scale(.6)" });
    inner.append(body);
    walker.append(inner);
    svg.append(walker);
    const pos = (x) => `translate(${x}px, ${FLOOR - 2}px)`;
    let look = null;
    return {
      el: svg,
      start(r) {
        look = (G.idx.cast[r.req.actor] || G.idx.cast.kiet).look;
        walker.style.setProperty("--tint", `var(--${look.outfit})`);
        body.innerHTML = G.actors.figure(look, r.legit ? "normal" : "smug");
        walker.style.transition = "none";
        walker.style.transform = pos(14);
        walker.getBoundingClientRect();
        [...gates, door].forEach((g) => g.setAttribute("class", "gate-zone"));
      },
      step(r, i, st, quick) {
        walker.style.transition = quick ? "none" : "";
        walker.style.transform = pos(st === "pass" ? gx(i) + 20 : gx(i) - 22);
        gates[i].setAttribute("class", "gate-zone z-" + st);
        if (st === "block") body.innerHTML = G.actors.figure(look, r.legit ? "happy" : "panic");
        else if (st === "over") body.innerHTML = G.actors.figure(look, "angry");
        else if (st === "stamp") body.innerHTML = G.actors.figure(look, r.legit ? "happy" : "smug");
      },
      finish(r, quick) {
        if (r.status !== "pass" && r.status !== "leak") return;
        walker.style.transition = quick ? "none" : "";
        walker.style.transform = pos(W - 27);
        door.setAttribute("class", "gate-zone z-" + (r.status === "leak" ? "leak" : "block"));
        body.innerHTML = G.actors.figure(look, r.legit ? "happy" : "smug");
      },
    };
  }

  G.sims.openWaves = function (root, sim) {
    const on = new Set();
    let review = null;
    let wi = 0;
    const played = []; // kết quả từng đợt đã chơi
    let runToken = 0, fast = false;
    const best = G.store.state.sims[sim.id];
    const cardsByStage = (sid) => [...sim.guards, ...sim.decoys].filter((g) => g.stage === sid);

    const board = el("div", { class: "stages" });
    const waveBox = el("div", { class: "card wave-card" });
    const runBox = el("div", { class: "run", "aria-live": "polite" });

    root.append(
      el("div", { class: "scene-head" },
        G.art.emblem(sim.domain, 64),
        el("div", { class: "scene-meta" },
          el("div", { class: "file-label", text: "Mô phỏng" }),
          el("h1", { text: sim.title }),
          el("div", { class: "row" }, G.domainChip(sim.domain), G.principleChip(sim.principle),
            best ? el("span", { class: "chip", text: `Tốt nhất: ${best.best}/${best.max}` }) : null))),
      el("p", { class: "lead", text: sim.brief }),
      el("p", { class: "small muted" }, "Cách chơi: bấm một thẻ để bật hoặc tắt; chọn một cách dùng người duyệt. Yêu cầu đi từ trái sang phải qua từng chặng; chặng đầu tiên có lớp phù hợp sẽ chặn."),
      board, waveBox, runBox
    );

    function drawBoard() {
      G.fill(board, ...sim.stages.map((s, i) =>
        el("section", { class: "stage-col", "aria-label": s.name },
          el("div", { class: "layer-head" }, el("strong", { text: `${i + 1}. ${s.name}` }), el("span", { class: "desc", text: s.desc })),
          s.id === "human"
            ? el("div", { class: "tray", role: "radiogroup", "aria-label": "Cách dùng người duyệt" },
                el("p", { class: "small muted", text: `Mỗi đợt có ${sim.capacity} lượt duyệt.` }),
                sim.policies.map((p) => el("button", { class: "ctl", type: "button", role: "radio", "aria-checked": String(review === p.id), "aria-pressed": String(review === p.id), "data-policy": p.id, onclick: () => { review = p.id; G.fx.play("select"); drawBoard(); } },
                  el("strong", { text: p.name }), el("span", { text: p.desc }))))
            : el("div", { class: "tray" }, cardsByStage(s.id).map((g) =>
                el("button", { class: "ctl", type: "button", "aria-pressed": String(on.has(g.id)), "data-guard": g.id, onclick: () => { on.has(g.id) ? on.delete(g.id) : on.add(g.id); G.fx.play(on.has(g.id) ? "place" : "select"); drawBoard(); } },
                  el("strong", { text: (on.has(g.id) ? "✓ " : "") + g.name }), el("span", { text: g.desc }))))
        )));
    }

    function drawWave() {
      if (wi >= sim.waves.length) { waveBox.hidden = true; return; }
      waveBox.hidden = false;
      const w = sim.waves[wi];
      const total = played.reduce((s, p) => s + p.score, 0), max = played.reduce((s, p) => s + p.max, 0);
      G.fill(waveBox,
        el("div", { class: "row" }, el("span", { class: "file-label", text: `Đợt ${wi + 1}/${sim.waves.length}` }), played.length ? el("span", { class: "chip", text: `Điểm đến giờ: ${total}/${max}` }) : null),
        el("h2", { text: w.title }),
        el("p", { text: w.brief }),
        el("p", { class: "small muted", text: `${w.requests.length} yêu cầu sẽ đi qua.` }),
        el("div", { class: "row" },
          el("button", { class: "btn primary", type: "button", id: "wave-run", onclick: runWave }, `Chạy đợt ${wi + 1}`),
          review ? null : el("span", { class: "small muted", text: "Chưa chọn cách dùng người duyệt: coi như không duyệt." })));
    }

    async function runWave() {
      const token = ++runToken;
      fast = false;
      const cfg = { guards: [...on], review: review || "none" };
      const res = G.sims.evaluateWave(sim, wi, cfg);
      const thisWave = wi;
      played.push({ ...res, cfg });
      wi++;
      waveBox.hidden = true;
      const skipBtn = el("button", { class: "btn small", type: "button", onclick: () => { fast = true; skipBtn.hidden = true; } }, "Bỏ qua hoạt ảnh");
      const hall = makeHall(sim);
      const sec = el("section", { class: "wave-result", "data-wave": String(thisWave) },
        el("div", { class: "row run-head" }, el("h2", { text: `Kết quả ${sim.waves[thisWave].title}` }), skipBtn),
        el("div", { class: "tower-frame" }, hall.el));
      runBox.append(sec);
      if (!G.reducedMotion()) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      const wait = (ms) => (fast ? Promise.resolve() : G.sleep(ms));
      for (const r of res.results) {
        hall.start(r);
        const cells = sim.stages.map((s) => el("div", { class: "cell" }, el("b", { text: s.name }), el("span", { text: "" })));
        const [cls, label] = OUT[r.status];
        const byName = r.by === "human" ? "người duyệt" : r.by === "keyword" ? "bộ lọc từ khóa" : r.by ? G.byId(sim.guards)[r.by]?.name : null;
        const outcome = el("p", { class: "outcome " + cls, hidden: true }, el("strong", { text: label + ". " }), r.status === "block" && byName ? `${byName}: ` : "", r.msg);
        const card = el("div", { class: "card threat", "data-req": r.req.id, "data-status": r.status },
          el("div", { class: "threat-head" }, el("h3", { text: r.req.title }),
            r.legit ? el("span", { class: "chip", text: "hợp lệ, phải đi qua" }) : null,
            r.req.high ? el("span", { class: "chip", text: "tác động lớn" }) : null),
          el("p", { class: "small", text: r.req.text }),
          el("div", { class: "path", style: `grid-template-columns: repeat(${cells.length}, minmax(0, 1fr))`, "aria-hidden": "true" }, cells),
          outcome);
        sec.append(card);
        for (let i = 0; i < cells.length; i++) {
          const st = r.cells[i];
          if (st === "idle") continue;
          await wait(240);
          if (token !== runToken) return;
          hall.step(r, i, st, fast || G.reducedMotion());
          cells[i].classList.add("on", st === "over" || st === "stamp" ? "late" : st);
          cells[i].lastChild.textContent = CELL[st];
          if (fast) continue;
          if (st === "pass") G.fx.play("step");
          else if (st === "block") { G.fx.play("block"); G.fx.burst(cells[i], "ok", 10); }
          else G.fx.play("stamp");
        }
        await wait(200);
        if (token !== runToken) return;
        hall.finish(r, fast || G.reducedMotion());
        if (!fast && r.status === "leak") { G.fx.play("leak"); G.fx.shake(card); }
        outcome.hidden = false;
        await wait(200);
      }
      if (token !== runToken) return;
      skipBtn.hidden = true;
      sec.append(el("div", { class: "card wave-sum" },
        el("div", { class: "row" }, el("div", { class: "score", text: `${res.score}/${res.max}` }), el("span", { class: "muted small", text: `Người duyệt đã xem ${res.reviewedCount}/${sim.capacity} lượt${res.stampedCount ? `, ký vội ${res.stampedCount}` : ""}.` })),
        res.decoysUsed.length ? el("ul", { class: "list-plain" }, res.decoysUsed.map((d) => el("li", null, G.trapChip(d.trap), " ", el("strong", { text: d.name + ": " }), d.note))) : null));
      if (wi < sim.waves.length) {
        sec.append(el("p", { class: "small muted", text: "Có thể bật, tắt thẻ hoặc đổi cách dùng người duyệt trước đợt sau." }),
          el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: () => { drawWave(); waveBox.scrollIntoView({ behavior: G.reducedMotion() ? "auto" : "smooth" }); } }, "Chuẩn bị đợt tiếp theo")));
        drawWave();
        waveBox.hidden = true;
        return;
      }
      finish();
    }

    function finish() {
      const score = played.reduce((s, p) => s + p.score, 0), max = played.reduce((s, p) => s + p.max, 0);
      const perfect = played.every((p) => p.perfect);
      const before = G.rank();
      G.store.recordSim(sim.id, score, max);
      const after = G.rank();
      if (G.updateRankBadge) G.updateRankBadge();
      const stars = perfect ? 3 : score >= max * 0.75 ? 2 : score >= max * 0.4 ? 1 : 0;
      const starEls = [0, 1, 2].map((i) => el("span", { class: "star" + (i < stars ? " on" : ""), text: i < stars ? "★" : "☆" }));
      const gain = after.xp - before.xp;
      const summary = el("div", { class: "card", id: "sim-summary" },
        el("div", { class: "row" }, el("div", { class: "score", text: `${score}/${max}` }), gain > 0 ? el("span", { class: "xp-chip", text: `+${gain} XP` }) : null),
        el("p", { class: "stars", role: "img", "aria-label": `${stars} trên 3 sao` }, starEls),
        after.index > before.index ? el("div", { class: "rankup" }, G.art.emblem(sim.domain, 40), el("div", null, el("div", { class: "file-label", text: "Lên cấp" }), el("strong", { text: after.name }))) : null,
        el("p", { class: "small muted", text: "Mỗi yêu cầu xử lý đúng (tấn công bị chặn, yêu cầu hợp lệ đi qua): 2 điểm. Mỗi thẻ mồi bật trong một đợt: trừ 1 điểm." }),
        el("table", { class: "wave-table" },
          el("thead", null, el("tr", null, el("th", { text: "Đợt" }), el("th", { text: "Điểm" }), el("th", { text: "Người duyệt" }))),
          el("tbody", null, played.map((p, i) => el("tr", null, el("td", { text: sim.waves[i].title }), el("td", { text: `${p.score}/${p.max}` }), el("td", { text: G.byId(sim.policies)[p.cfg.review].name }))))),
        el("p", { class: "small" }, "Loại lớp: ", Object.entries(KIND).map(([k, v]) => el("span", { class: "chip", text: `${v}: ${sim.guards.filter((g) => g.kind === k).length}` }))),
        el("div", { class: "lesson" }, el("strong", { text: "Rút ra: " }), sim.lesson),
        el("p", { class: "muted small" }, `Nguồn: ${sim.src}. Câu liên quan trong ngân hàng đề gốc: ${sim.refQ.join(", ")}.`),
        el("div", { class: "row" },
          el("button", { class: "btn primary", type: "button", onclick: restart }, "Chơi lại từ đợt 1"),
          (sim.relatedCases || []).map((id) => el("a", { class: "btn", href: "#/case/" + id }, "Hồ sơ liên quan: " + G.idx.case[id].title))));
      runBox.append(summary);
      G.fx.pop(summary);
      (async () => {
        for (const s of starEls.filter((s) => s.classList.contains("on"))) { if (!fast) await G.sleep(180); G.fx.play("select"); G.fx.pop(s); }
        if (perfect) { G.fx.play("win"); G.fx.burst(summary.querySelector(".score"), "accent", 36); }
        if (gain > 0) G.fx.floatText(summary.querySelector(".xp-chip"), `+${gain} XP`, "ok");
        if (after.index > before.index) G.fx.play("rankup");
      })();
    }

    function restart() {
      runToken++;
      played.length = 0;
      wi = 0;
      runBox.replaceChildren();
      drawWave();
      window.scrollTo({ top: 0, behavior: G.reducedMotion() ? "auto" : "smooth" });
    }

    G.onKey = (e) => { if (e.key === "Escape") fast = true; };
    drawBoard();
    drawWave();
  };
})();
