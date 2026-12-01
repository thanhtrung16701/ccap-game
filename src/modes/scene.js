// Màn "Hiện trường": cảnh nhập vai trước đề kỹ thuật, và hộp phát lại hậu quả sau khi chấm.
"use strict";
(function () {
  const { el } = G;
  const LETTERS = "ABCDE";
  const outcomeLabel = (o) => G.D.world.outcomes[o];

  function mappingCard(scene) {
    return el("div", { class: "card map-card" },
      el("h3", { text: "Hiện trường ↔ Kỹ thuật" }),
      el("div", { class: "table-wrap" },
        el("table", null,
          el("thead", null, el("tr", null, el("th", { text: "Ngoài đời" }), el("th", { text: "Trong hệ thống" }), el("th", { text: "Ghi chú" }))),
          el("tbody", null, scene.mapping.map((m) => el("tr", null, el("td", { text: m.physical }), el("td", null, el("strong", { text: m.tech })), el("td", { class: "muted", text: m.note || "" }))))
        )
      ),
      el("h3", { text: "Chỗ ẩn dụ này gãy" }),
      el("ul", { class: "list-plain" }, scene.breaks.map((b) => el("li", { text: b })))
    );
  }

  function castList(scene) {
    return el("ul", { class: "cast-list" },
      scene.cast.map((id) => {
        const c = G.idx.cast[id];
        return el("li", null, G.actors.head(c.look, "normal"), el("div", null, el("strong", { text: c.name }), el("span", { class: "muted small", text: ` · ${c.role}` }), el("div", { class: "small muted", text: c.trait })));
      })
    );
  }

  function outcomeBox(o) {
    const ok = o.outcome === "ok";
    return el("div", { class: `verdict outcome ${ok ? "ok" : o.outcome === "leak" ? "bad" : "warn"}`, "data-outcome": o.outcome },
      el("span", null, el("strong", { text: outcomeLabel(o.outcome) + ". " }), o.label));
  }

  G.modes.scenePlay = function (root, c, scene) {
    const place = G.D.world.places[scene.place];
    const player = G.stage.create(scene);
    const base = G.stage.afterIntro(scene);
    const decision = el("section", { class: "scene-decision", hidden: true });
    const results = el("section", { class: "scene-results", "aria-live": "polite" });

    root.append(
      el("div", { class: "row back-row" },
        el("a", { href: "#/cases", class: "small back-link" }, "← Danh sách hồ sơ"),
        el("a", { href: `#/case/${c.id}/ky-thuat`, class: "small back-link", id: "skip-scene" }, "Bỏ qua hiện trường →")),
      el("div", { class: "scene-head" },
        G.art.emblem(c.domain, 64),
        el("div", { class: "scene-meta" },
          el("div", { class: "file-label", text: `Hiện trường · ${G.D.world.town} · ${place.name}` }),
          el("h1", { text: scene.title }),
          el("div", { class: "row" }, G.domainChip(c.domain), el("span", { class: "chip", text: G.D.world.company }))
        )
      ),
      castList(scene),
      player.el,
      decision,
      results
    );

    // ---- Chọn hành động ----
    const order = G.shuffle(scene.options);
    const selected = new Set();
    let done = false;
    const btns = order.map((o, i) =>
      el("button", { class: "opt", type: "button", role: c.pick > 1 ? "checkbox" : "radio", "aria-checked": "false", "data-sopt": o.optId, onclick: () => toggle(o.optId) },
        el("span", { class: "key", text: LETTERS[i] }), el("span", { class: "opt-body", text: o.label })));
    const goBtn = el("button", { class: "btn primary", type: "button", disabled: true, id: "act-btn", onclick: act }, c.pick > 1 ? `Diễn thử ${c.pick} cách đã chọn` : "Diễn thử");
    const items = btns.map((b) => el("li", { class: "deal pre" }, b));
    G.fill(decision,
      el("h2", { text: scene.decision.prompt }),
      c.pick > 1 ? el("p", { class: "muted small", text: `Chọn đúng ${c.pick} cách.` }) : null,
      el("ul", { class: "options", role: c.pick > 1 ? "group" : "radiogroup", "aria-label": "Các cách xử lý" }, items),
      el("div", { class: "row" }, goBtn));

    async function showDecision() {
      decision.hidden = false;
      for (const it of items) { it.classList.add("in"); await G.sleep(90); }
    }

    function toggle(id) {
      if (done) return;
      if (c.pick === 1) { selected.clear(); selected.add(id); }
      else if (selected.has(id)) selected.delete(id);
      else if (selected.size < c.pick) selected.add(id);
      for (const b of btns) b.setAttribute("aria-checked", String(selected.has(b.dataset.sopt)));
      goBtn.disabled = selected.size !== c.pick;
      G.fx.play("select");
      G.fx.pop(btns[order.findIndex((o) => o.optId === id)]);
    }

    async function act() {
      if (done || selected.size !== c.pick) return;
      done = true;
      btns.forEach((b) => (b.disabled = true));
      goBtn.hidden = true;
      for (const it of items) it.classList.add("in");
      const chosen = order.filter((o) => selected.has(o.optId));
      for (const o of chosen) {
        const slotBox = el("div", { class: "clip-banner" }, el("span", { class: "file-label", text: "Đang diễn" }), " ", o.label);
        results.append(slotBox);
        player.setState(base);
        player.el.scrollIntoView({ block: "nearest", behavior: G.reducedMotion() ? "auto" : "smooth" });
        await player.play(o.clip);
        if (!root.isConnected) return;
        const box = outcomeBox(o);
        slotBox.replaceWith(box);
        if (o.outcome === "ok") { G.fx.play("correct"); G.fx.burst(box, "ok"); } else { G.fx.play("wrong"); G.fx.shake(box); }
        if (o !== chosen[chosen.length - 1]) await G.sleep(700);
      }
      const intuitionOk = chosen.every((o) => o.outcome === "ok");
      G.store.recordScene(c.id, chosen.map((o) => o.optId), intuitionOk);
      const skipBox = el("input", { type: "checkbox", id: "skip-scenes", checked: !!G.store.state.settings.skipScenes, onchange: (e) => G.store.setSetting("skipScenes", e.target.checked) });
      results.append(
        el("div", { class: "lesson" },
          el("strong", { text: intuitionOk ? "Trực giác tốt. " : "Chưa ổn. " }),
          intuitionOk
            ? "Cách bạn chọn giữ được an toàn. Giờ hãy gọi đúng tên kỹ thuật của nó."
            : "Có cách bạn chọn dẫn tới hậu quả. Hậu quả của các cách còn lại sẽ mở sau khi bạn làm hồ sơ kỹ thuật."),
        mappingCard(scene),
        el("div", { class: "row" },
          el("a", { class: "btn primary", href: `#/case/${c.id}/ky-thuat`, id: "to-tech" }, "Sang hồ sơ kỹ thuật →"),
          el("a", { class: "btn", href: "#/cases" }, "Về danh sách")),
        el("label", { class: "small muted skip-scenes", for: "skip-scenes" }, skipBox, " Lần sau mở thẳng hồ sơ kỹ thuật (vẫn xem lại hiện trường được)")
      );
    }

    G.onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onButton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
      if (player.playing && (e.key === " " || e.key === "ArrowRight" || (e.key === "Enter" && !onButton))) { player.advance(); e.preventDefault(); return; }
      if (player.playing && e.key === "Escape") { player.skip(); return; }
      const n = parseInt(e.key, 10);
      if (!decision.hidden && !done && n >= 1 && n <= order.length) { toggle(order[n - 1].optId); e.preventDefault(); }
      else if (!decision.hidden && !done && e.key === "Enter" && !onButton && !goBtn.disabled) { act(); e.preventDefault(); }
    };

    (async () => {
      await player.play(scene.setup.intro);
      if (root.isConnected) showDecision();
    })();
  };

  // Hộp phát lại hậu quả ở màn kỹ thuật (sau khi chấm). order = thứ tự phương án đang hiển thị.
  G.sceneReplay = function (c, scene, order) {
    let player = null;
    const stageBox = el("div", { class: "replay-stage" });
    const status = el("div", { "aria-live": "polite" });
    const buttons = order.map((o, i) => {
      const so = scene.options.find((x) => x.optId === o.id);
      return el("button", {
        class: "btn small", type: "button", "data-replay": o.id, title: so.label,
        onclick: async () => {
          if (!player) { player = G.stage.create(scene); stageBox.append(player.el); }
          G.fill(status, el("div", { class: "clip-banner" }, el("span", { class: "file-label", text: "Đang diễn" }), " ", so.label));
          player.setState(G.stage.afterIntro(scene));
          const endSt = await player.play(so.clip);
          if (!stageBox.isConnected || player.state !== endSt) return;
          G.fill(status, outcomeBox(so));
        },
      }, `▶ ${LETTERS[i]}`);
    });
    return el("section", { class: "card replay", id: "replay" },
      el("h3", { text: "Xem hậu quả từng phương án ở hiện trường" }),
      el("p", { class: "small muted", text: "Chữ cái theo thứ tự phương án ở trên. Bấm để xem cảnh diễn ra thế nào." }),
      el("div", { class: "row" }, buttons),
      status,
      stageBox);
  };
})();
