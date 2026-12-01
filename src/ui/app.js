// Điều hướng theo hash và khởi động. File này nạp cuối cùng.
"use strict";
(function () {
  const ROUTES = {
    "": [G.views.home, "Tổng quan"],
    cases: [G.modes.casesList, "Tình huống"],
    case: [G.modes.casePlay, "Hồ sơ"],
    sim: [G.sims.open, "Mô phỏng"],
    notebook: [G.views.notebook, "Sổ tay"],
    "ban-do": [G.views.map, "Bản đồ"],
    khu: [G.views.district, "Khu"],
  };

  function render() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    const key = ROUTES[parts[0]] ? parts[0] : "";
    const [view, label] = ROUTES[key];
    const main = document.getElementById("main");
    G.onKey = null;
    G.fx.hush();
    main.replaceChildren();
    try {
      view(main, ...parts.slice(1));
    } catch (err) {
      console.error(err);
      main.replaceChildren(G.el("h1", { text: "Có lỗi khi hiển thị trang này" }), G.el("pre", { text: String(err && err.stack || err) }));
    }
    const navKey = key === "case" ? "cases" : key === "khu" ? "ban-do" : key;
    for (const a of document.querySelectorAll("[data-nav]")) {
      if (a.dataset.nav === navKey) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    document.title = (key ? label + " · " : "") + "Phòng Kiến trúc sư";
    if (G.updateRankBadge) G.updateRankBadge();
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }

  function applyTheme() {
    const t = G.store.state.settings.theme;
    if (t) document.documentElement.setAttribute("data-theme", t);
    else document.documentElement.removeAttribute("data-theme");
  }

  document.getElementById("theme-btn").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    G.store.setSetting("theme", cur === "dark" ? "light" : "dark");
    applyTheme();
  });

  // Huy hiệu cấp bậc trên thanh đầu trang.
  G.updateRankBadge = function () {
    const r = G.rank();
    G.fill(document.getElementById("rank-badge"),
      G.el("span", { class: "rank-name", text: r.name }),
      G.el("span", { class: "rank-xp", text: `${r.xp} XP` }));
  };

  const soundBtn = document.getElementById("sound-btn");
  function drawSoundBtn() {
    const on = G.fx.soundOn;
    G.fill(soundBtn, G.art.speaker(on));
    soundBtn.setAttribute("aria-pressed", String(on));
    soundBtn.setAttribute("aria-label", on ? "Âm thanh đang bật, bấm để tắt" : "Âm thanh đang tắt, bấm để bật");
  }
  soundBtn.addEventListener("click", () => {
    G.store.setSetting("sound", !G.fx.soundOn);
    drawSoundBtn();
    G.fx.play("select");
  });

  document.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (G.onKey) G.onKey(e);
  });

  G.syncChrome = function () {
    G.fx.hush();
    applyTheme();
    drawSoundBtn();
    G.updateRankBadge();
  };

  window.addEventListener("hashchange", render);
  G.store.load();
  G.art.install();
  G.syncChrome();
  render();
})();
