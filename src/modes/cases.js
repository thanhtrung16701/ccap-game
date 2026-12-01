// Chế độ "Hồ sơ tình huống": danh sách và màn chơi dạng cảnh.
"use strict";
(function () {
  const { el } = G;
  const LETTERS = "ABCDE";
  const dots = (n) => "●".repeat(n) + "○".repeat(3 - n);

  // Chọn tình huống tiếp theo: chưa làm → làm sai gần nhất → lâu chưa gặp.
  G.nextCase = function (excludeId) {
    const s = G.store.state.cases;
    const pool = G.activeCases.filter((c) => c.id !== excludeId);
    if (!pool.length) return G.activeCases[0] && G.activeCases[0].id;
    const unseen = pool.filter((c) => !s[c.id]);
    if (unseen.length) return unseen[0].id;
    const wrong = pool.filter((c) => s[c.id].lastOk === false);
    if (wrong.length) return wrong.sort((a, b) => s[a.id].last - s[b.id].last)[0].id;
    return pool.slice().sort((a, b) => s[a.id].last - s[b.id].last)[0].id;
  };

  // Tách đoạn đề thành câu để hiện lần lượt (giữ dấu ngoặc kép đi cùng câu).
  G.splitSentences = (text) => text.split(/(?<=[.!?]["”]?)\s+/).filter(Boolean);

  G.modes.casesList = function (root) {
    const s = G.store.state.cases;
    const done = G.activeCases.filter((c) => s[c.id]).length;
    root.append(
      el("h1", { text: "Hồ sơ tình huống" }),
      el("p", { class: "lead" }, "Mỗi hồ sơ là một quyết định kiến trúc. Đọc câu hỏi trước, quét tín hiệu, nhẩm đáp án kỳ vọng, rồi loại phương án theo kiểu bẫy."),
      el("div", { class: "row" },
        el("a", { class: "btn primary", href: "#/case/" + G.nextCase() }, done < G.activeCases.length ? "Mở hồ sơ tiếp theo" : "Ôn lại một hồ sơ"),
        el("span", { class: "muted small", text: `Đã làm ${done}/${G.activeCases.length}` })
      )
    );
    for (const d of G.D.domains) {
      const items = G.activeCases.filter((c) => c.domain === d.id);
      root.append(el("h2", { class: "domain-head" }, G.art.emblem(d.id, 34), el("span", null, `${d.id} · ${d.name} `, el("span", { class: "muted small", text: `${d.weight}% đề` }))));
      if (!items.length) {
        root.append(el("p", { class: "muted small", text: "Chưa có hồ sơ. Sẽ bổ sung ở các lát sau." }));
        continue;
      }
      root.append(
        el("ul", { class: "case-list" },
          items.map((c) => {
            const r = s[c.id];
            const st = !r ? "" : r.lastOk ? "ok" : "bad";
            const label = !r ? "chưa làm" : r.lastOk ? "lần gần nhất đúng" : "lần gần nhất sai";
            return el("li", { class: "case-item" },
              el("a", { href: "#/case/" + c.id },
                el("span", { class: "status " + st, title: label, "aria-label": label }),
                el("span", { class: "title" }, c.title),
                c.pick > 1 ? el("span", { class: "chip", text: `chọn ${c.pick}` }) : null,
                el("span", { class: "chip", text: dots(c.difficulty), title: "Độ khó" })
              )
            );
          })
        )
      );
    }
  };

  // phase: không có → hiện trường trước (nếu hồ sơ có cảnh và người chơi chưa chọn bỏ qua);
  // "hien-truong" → luôn mở cảnh; "ky-thuat" → đề kỹ thuật.
  G.modes.casePlay = function (root, id, phase) {
    const c = id && Object.hasOwn(G.idx.case, id) ? G.idx.case[id] : null;
    if (!c) {
      root.append(el("h1", { text: "Không tìm thấy hồ sơ" }), el("a", { href: "#/cases" }, "Về danh sách"));
      return;
    }
    const scene = Object.hasOwn(G.D.scenes, id) ? G.D.scenes[id] : null;
    if (scene && phase !== "ky-thuat" && (phase === "hien-truong" || !G.store.state.settings.skipScenes)) {
      G.modes.scenePlay(root, c, scene);
      return;
    }
    const order = G.shuffle(c.options);
    const selected = new Set();
    let done = false;
    let showSignals = !!G.store.state.settings.showSignals;

    // ---- Đề: mỗi câu một span để hiện lần lượt ----
    const sentences = G.splitSentences(c.stem).map((t) => el("span", { class: "sent pre" }));
    const sentTexts = G.splitSentences(c.stem);
    const renderStem = () => sentences.forEach((sp, i) => G.fill(sp, showSignals ? G.highlight(sentTexts[i], c.signals) : sentTexts[i], " "));
    renderStem();
    const stemP = el("p", { class: "stem" }, sentences);

    const sigBtn = el("button", { class: "btn small", type: "button", onclick: toggleSignals });
    const setSigLabel = () => { sigBtn.textContent = showSignals ? "Ẩn tín hiệu" : "Hiện tín hiệu"; sigBtn.setAttribute("aria-pressed", String(showSignals)); };
    setSigLabel();
    function toggleSignals() {
      showSignals = !showSignals;
      G.store.setSetting("showSignals", showSignals);
      setSigLabel();
      renderStem();
    }

    const optButtons = order.map((o, i) =>
      el("button", {
        class: "opt", type: "button", role: c.pick > 1 ? "checkbox" : "radio", "aria-checked": "false", "data-opt": o.id,
        onclick: () => toggle(o.id),
      },
        el("span", { class: "key", text: LETTERS[i] }),
        el("span", { class: "opt-body" }, el("span", { text: o.text }))
      )
    );
    const optItems = optButtons.map((b) => el("li", { class: "deal pre" }, b));
    const optList = el("ul", { class: "options", role: c.pick > 1 ? "group" : "radiogroup", "aria-label": "Các phương án" }, optItems);
    const submit = el("button", { class: "btn primary", type: "button", disabled: true, onclick: grade }, "Trả lời");
    const feedback = el("div", { "aria-live": "polite" });
    const sigRow = el("div", { class: "row pre" }, sigBtn);
    const question = el("p", { class: "question pre", text: c.question });
    const controls = el("div", { class: "row pre" }, submit,
      el("span", { class: "kbd-hint" }, "Phím ", el("kbd", { text: "1" }), "–", el("kbd", { text: String(order.length) }), " chọn, ", el("kbd", { text: "Enter" }), " trả lời, ", el("kbd", { text: "S" }), " tín hiệu"));
    const skipHint = el("p", { class: "skip-hint", "aria-hidden": "true", text: "Bấm bất kỳ đâu hoặc nhấn phím để hiện hết" });

    const sceneEl = el("article", { class: "case-scene" },
      el("div", { class: "scene-head" },
        G.art.emblem(c.domain, 64),
        el("div", { class: "scene-meta" },
          el("div", { class: "file-label", text: `Hồ sơ ${c.id}` }),
          el("h1", { text: c.title }),
          el("div", { class: "row" },
            G.domainChip(c.domain),
            el("span", { class: "chip", text: "Độ khó " + dots(c.difficulty) }),
            el("span", { class: "chip", text: c.pick > 1 ? `Chọn ${c.pick} đáp án` : "Chọn 1 đáp án" }))
        )
      ),
      stemP, sigRow, question, optList, controls, skipHint
    );
    root.append(
      el("div", { class: "row back-row" },
        el("a", { href: "#/cases", class: "small back-link" }, "← Danh sách hồ sơ"),
        scene ? el("a", { href: `#/case/${c.id}/hien-truong`, class: "small back-link" }, "↺ Xem lại hiện trường") : null),
      sceneEl, feedback);

    // ---- Hoạt ảnh mở hồ sơ: bỏ qua được bằng bấm hoặc phím ----
    const seq = [...sentences, sigRow, question, ...optItems, controls];
    let revealing = true;
    function finishReveal() {
      if (!revealing) return;
      revealing = false;
      for (const n of seq) n.classList.add("in");
      skipHint.hidden = true;
    }
    (async () => {
      G.fx.play("reveal");
      for (const n of seq) {
        if (!revealing || !sceneEl.isConnected) break;
        n.classList.add("in");
        await G.sleep(n.classList.contains("deal") ? 90 : n.classList.contains("sent") ? 260 : 160);
      }
      finishReveal();
    })();
    sceneEl.addEventListener("pointerdown", finishReveal, { capture: true });

    function toggle(optId) {
      if (done) return;
      finishReveal();
      if (c.pick === 1) {
        selected.clear();
        selected.add(optId);
      } else if (selected.has(optId)) selected.delete(optId);
      else if (selected.size < c.pick) selected.add(optId);
      for (const b of optButtons) b.setAttribute("aria-checked", String(selected.has(b.dataset.opt)));
      submit.disabled = selected.size !== c.pick;
      G.fx.play("select");
      G.fx.pop(optButtons[order.findIndex((o) => o.id === optId)]);
    }

    function grade() {
      if (done || selected.size !== c.pick) return;
      done = true;
      finishReveal();
      const correctIds = new Set(c.options.filter((o) => o.correct).map((o) => o.id));
      const ok = [...selected].every((x) => correctIds.has(x));
      const wrongTraps = c.options.filter((o) => selected.has(o.id) && !o.correct).map((o) => o.trap);
      const before = G.rank();
      G.store.recordCase(c, ok, wrongTraps);
      const after = G.rank();
      const gain = after.xp - before.xp;

      const explains = [];
      order.forEach((o, i) => {
        const b = optButtons[i];
        b.disabled = true;
        const chosen = selected.has(o.id);
        if (o.correct) b.classList.add("is-correct");
        else if (chosen) b.classList.add("is-wrong");
        const tag = o.correct ? (chosen ? "Đúng, bạn đã chọn" : "Đáp án đúng, bạn bỏ sót") : (chosen ? "Sai, bạn đã chọn" : "Sai");
        const ex = el("div", { class: "explain pre" }, o.correct ? G.principleChip(o.principle) : G.trapChip(o.trap), el("strong", { text: tag + ". " }), o.why);
        explains.push(ex);
        b.querySelector(".opt-body").append(ex);
        if (o.correct) b.append(el("span", { class: "stamp ok", "aria-hidden": "true", text: "✓" }));
        else if (chosen) b.append(el("span", { class: "stamp bad", "aria-hidden": "true", text: o.trap }));
      });

      submit.hidden = true;
      const next = G.nextCase(c.id);
      const verdict = el("div", { class: "verdict " + (ok ? "ok" : "bad"), tabindex: "-1" },
        el("span", { text: ok ? "Chính xác." : "Chưa đúng. Đọc lý do từng phương án ở trên." }),
        gain > 0 ? el("span", { class: "xp-chip", text: `+${gain} XP` }) : null);
      const rankUp = after.index > before.index
        ? el("div", { class: "rankup" }, G.art.emblem(c.domain, 40), el("div", null, el("div", { class: "file-label", text: "Lên cấp" }), el("strong", { text: after.name })))
        : null;
      G.fill(feedback,
        verdict,
        rankUp,
        el("div", { class: "lesson" }, el("strong", { text: "Rút ra: " }), c.lesson),
        c.facts && c.facts.length ? el("ul", { class: "list-plain small" }, c.facts.map(G.factLine)) : null,
        scene ? G.sceneReplay(c, scene, order) : null,
        el("p", { class: "muted small" },
          `Nguồn: ${c.src}.`,
          c.refQ && c.refQ.length ? ` Câu liên quan trong ngân hàng đề gốc: ${c.refQ.join(", ")}.` : ""
        ),
        el("div", { class: "row" },
          next ? el("a", { class: "btn primary", href: "#/case/" + next, id: "next-btn" }, "Hồ sơ tiếp theo") : null,
          el("a", { class: "btn", href: "#/cases" }, "Về danh sách"),
          el("span", { class: "kbd-hint" }, el("kbd", { text: "N" }), " hồ sơ tiếp theo")
        )
      );
      verdict.focus({ preventScroll: true });
      if (G.updateRankBadge) G.updateRankBadge();

      // Hiệu ứng: đúng thì nổ tia sáng, sai thì rung và đóng dấu mã bẫy. Giải thích hiện lần lượt.
      (async () => {
        if (ok) {
          G.fx.play("correct");
          G.fx.pop(verdict);
          G.fx.burst(verdict, "ok");
          if (gain > 0) G.fx.floatText(verdict.querySelector(".xp-chip"), `+${gain} XP`, "ok");
        } else {
          G.fx.play("wrong");
          optButtons.forEach((b) => { if (b.classList.contains("is-wrong")) G.fx.shake(b); });
          await G.sleep(220);
          if (optButtons.some((b) => b.classList.contains("is-wrong"))) G.fx.play("stamp");
        }
        for (const ex of explains) { ex.classList.add("in"); await G.sleep(80); }
        if (rankUp) { G.fx.play("rankup"); G.fx.pop(rankUp); G.fx.burst(rankUp, "accent", 34); }
      })();
    }

    G.onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      finishReveal();
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= order.length) { toggle(order[n - 1].id); e.preventDefault(); }
      else if (e.key === "Enter" && !done && !submit.disabled && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) { grade(); e.preventDefault(); }
      else if (e.key === "s" || e.key === "S") toggleSignals();
      else if ((e.key === "n" || e.key === "N") && done) { const b = document.getElementById("next-btn"); if (b) b.click(); }
    };
  };
})();
