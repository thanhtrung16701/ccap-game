// Các màn hình tĩnh: Tổng quan, Sổ tay.
"use strict";
(function () {
  const { el } = G;

  G.views.home = function (root) {
    const st = G.store.state;
    const activeDone = G.activeCases.filter((c) => st.cases[c.id]).length;
    const answered = Object.values(st.cases);
    const right = answered.reduce((s, r) => s + r.right, 0);
    const total = answered.reduce((s, r) => s + r.right + r.wrong, 0);
    const sims = G.sims.list();
    const simsPlayed = sims.filter((m) => st.sims[m.id]);
    const simBest = simsPlayed.reduce((s, m) => s + st.sims[m.id].best, 0), simMax = simsPlayed.reduce((s, m) => s + st.sims[m.id].max, 0);

    const rk = G.rank();
    const pct = rk.to ? Math.round((100 * (rk.xp - rk.from)) / (rk.to - rk.from)) : 100;
    root.append(
      el("section", { class: "hero-wrap" },
        el("div", { class: "hero-text" },
          el("h1", { text: "Phòng Kiến trúc sư" }),
          el("p", { class: "lead" }, "Luyện ra quyết định như một kiến trúc sư giải pháp Claude: đọc tình huống, nhận ra bẫy, đặt kiểm soát đúng tầng. Mọi phản hồi gắn với 6 nguyên tắc và 10 kiểu bẫy."),
          el("div", { class: "rank-card" },
            el("div", { class: "row" }, el("span", { class: "file-label", text: "Cấp bậc" }), el("strong", { text: rk.name }), el("span", { class: "muted small", text: `${rk.xp} XP` })),
            el("div", { class: "bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct), "aria-label": "Tiến độ tới cấp tiếp theo" }, el("i", { style: `width:${pct}%` })),
            el("p", { class: "small muted", text: rk.to ? `Còn ${rk.to - rk.xp} XP để lên ${rk.nextName}. Hồ sơ đúng lần đầu +10, mô phỏng cộng điểm tốt nhất.` : "Đã đạt cấp cao nhất." })
          ),
          el("div", { class: "row" }, el("a", { class: "btn primary", href: "#/case/" + G.nextCase() }, "Mở hồ sơ tiếp theo"), el("a", { class: "btn", href: "#/sim" }, "Vào mô phỏng"))
        ),
        G.art.hero()
      ),
      el("div", { class: "grid" },
        el("a", { class: "card card-link", href: "#/cases" },
          el("h3", { text: "Hồ sơ tình huống" }),
          el("p", { class: "muted small", text: "Tình huống ngắn kiểu đề thi, có giải thích theo nguyên tắc và kiểu bẫy." }),
          el("div", { class: "stat", text: `${activeDone}/${G.activeCases.length}` }),
          el("span", { class: "muted small", text: "hồ sơ đã làm" })),
        el("a", { class: "card card-link", href: "#/sim" },
          el("h3", { text: `Mô phỏng (${sims.length})` }),
          el("p", { class: "muted small", text: sims.map((m) => m.title).join(" · ") }),
          el("div", { class: "stat", text: `${simsPlayed.length}/${sims.length}` }),
          el("span", { class: "muted small", text: simsPlayed.length ? `mô phỏng đã chơi, tổng điểm tốt nhất ${simBest}/${simMax}` : "chưa chơi" })),
        el("a", { class: "card card-link", href: "#/notebook" },
          el("h3", { text: "Sổ tay" }),
          el("p", { class: "muted small", text: "6 nguyên tắc, 10 kiểu bẫy, con số cần nhớ kèm ngày nguồn. Sao lưu tiến độ." }),
          el("div", { class: "stat", text: total ? Math.round((100 * right) / total) + "%" : "—" }),
          el("span", { class: "muted small", text: total ? `trả lời đúng (${right}/${total} lượt)` : "chưa có lượt trả lời" }))
      )
    );

    // Bẫy hay sa vào: hữu ích hơn "yếu domain nào".
    const traps = Object.entries(st.traps).filter(([, v]) => v.hit).sort((a, b) => b[1].hit - a[1].hit);
    root.append(el("h2", { text: "Bẫy bạn hay sa vào" }));
    if (!traps.length) {
      root.append(el("p", { class: "muted", text: "Chưa có dữ liệu. Làm vài hồ sơ để game biết bạn hay chọn nhầm kiểu phương án nào." }));
    } else {
      const top = traps[0][1].hit;
      root.append(
        el("div", { class: "card" },
          traps.slice(0, 5).map(([id, v]) =>
            el("div", { style: "margin:6px 0" },
              el("div", { class: "row" }, G.trapChip(id), el("span", { class: "muted small", text: `${v.hit} lần` })),
              el("div", { class: "bar", role: "img", "aria-label": `${v.hit} lần` }, el("i", { style: `width:${(100 * v.hit) / top}%` }))
            )
          ),
          el("p", { class: "small muted", text: "Dấu hiệu của từng kiểu bẫy có trong Sổ tay." })
        )
      );
    }

    root.append(el("h2", { text: "Độ phủ theo domain" }));
    root.append(
      el("div", { class: "table-wrap" },
        el("table", null,
          el("thead", null, el("tr", null, ["Domain", "Tỉ trọng đề", "Hồ sơ hiện có", "Ý chính"].map((h) => el("th", { text: h })))),
          el("tbody", null,
            G.D.domains.map((d) =>
              el("tr", null,
                el("td", null, el("span", { class: "domain-cell" }, G.art.emblem(d.id, 28), `${d.id} · ${d.name}`)),
                el("td", { text: d.weight + "%" }),
                el("td", { text: String(G.activeCases.filter((c) => c.domain === d.id).length) }),
                el("td", { class: "muted", text: d.idea })
              )
            )
          )
        )
      )
    );
  };

  G.views.notebook = function (root) {
    root.append(
      el("h1", { text: "Sổ tay" }),
      el("p", { class: "lead", text: "Khi phân vân giữa hai phương án, hỏi lần lượt 6 câu này. Phương án vi phạm một nguyên tắc gần như chắc chắn sai." }),
      el("h2", { text: "6 nguyên tắc" }),
      el("ol", { class: "list-plain" }, G.D.principles.map((p) => el("li", null, G.principleChip(p.id), " ", p.text))),
      el("h2", { text: "10 kiểu bẫy" }),
      el("div", { class: "table-wrap" },
        el("table", null,
          el("thead", null, el("tr", null, el("th", { text: "Kiểu bẫy" }), el("th", { text: "Dấu hiệu trong phương án" }))),
          el("tbody", null, G.D.traps.map((t) => el("tr", null, el("td", null, G.trapChip(t.id)), el("td", { text: t.signs }))))
        )
      ),
      el("h2", { text: "Con số và sự thật" }),
      el("p", { class: "small muted", text: `Các con số có hạn dùng. Mục có nguồn cũ hơn ${G.FACT_STALE_DAYS} ngày được gắn nhãn "có thể đã lỗi thời".` }),
      el("ul", { class: "list-plain" }, G.D.facts.map((f) => G.factLine(f.id)))
    );

    // Sao lưu và khôi phục tiến độ.
    const msg = el("p", { class: "small", "aria-live": "polite" });
    const fileInput = el("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        G.store.importJSON(await f.text());
        if (G.syncChrome) G.syncChrome();
        msg.textContent = "Đã khôi phục tiến độ.";
      } catch (err) {
        msg.textContent = "Không khôi phục được: " + err.message;
      }
      e.target.value = "";
    } });
    root.append(
      el("h2", { text: "Tiến độ" }),
      el("p", { class: "small muted", text: "Tiến độ lưu trong trình duyệt này. Xuất ra file để sao lưu hoặc chuyển sang máy khác." }),
      el("div", { class: "row" },
        el("button", { class: "btn", type: "button", onclick: () => {
          const blob = new Blob([G.store.exportJSON()], { type: "application/json" });
          const a = el("a", { href: URL.createObjectURL(blob), download: `ccap-game-tien-do-${new Date().toISOString().slice(0, 10)}.json` });
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          msg.textContent = "Đã tạo file sao lưu.";
        } }, "Xuất tiến độ"),
        el("button", { class: "btn", type: "button", onclick: () => fileInput.click() }, "Nhập tiến độ"),
        el("button", { class: "btn", type: "button", onclick: () => {
          if (confirm("Xóa toàn bộ tiến độ trong trình duyệt này? Không hoàn tác được.")) {
            G.store.reset();
            if (G.syncChrome) G.syncChrome();
            msg.textContent = "Đã xóa tiến độ.";
          }
        } }, "Xóa tiến độ"),
        fileInput
      ),
      msg
    );
  };
})();
