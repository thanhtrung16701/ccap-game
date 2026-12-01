// Smoke test: mở CCAP_Game.html trong Chrome headless qua DevTools Protocol và thao tác thật.
// Không cần cài gói: dùng WebSocket và fetch có sẵn trong Node 22+.
// Chạy: node tests/smoke.mjs [thư-mục-lưu-ảnh]
// Biến môi trường CHROME có thể trỏ tới chrome.exe / msedge.exe nếu không tìm thấy tự động.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = pathToFileURL(join(ROOT, "CCAP_Game.html")).href;
const SHOTS = process.argv[2] ? resolve(process.argv[2]) : null;
const PORT = 9300 + Math.floor(Math.random() * 500);

const CANDIDATES = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const chromePath = CANDIDATES.find((p) => existsSync(p));
if (!chromePath) { console.error("Không tìm thấy Chrome/Edge. Đặt biến CHROME."); process.exit(2); }

const profile = mkdtempSync(join(tmpdir(), "ccap-game-smoke-"));
const chrome = spawn(chromePath, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--allow-file-access-from-files", "about:blank",
], { stdio: "ignore" });

let failures = 0;
const ok = (cond, name, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
  if (!cond) failures++;
};

async function getTarget() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* chưa sẵn sàng */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Không kết nối được Chrome");
}

const ws = new WebSocket(await getTarget());
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
const errors = [];
const waiters = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
  } else if (msg.method === "Runtime.exceptionThrown") {
    errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    errors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
  } else if (msg.method) {
    for (const w of waiters.splice(0)) w.method === msg.method ? w.res(msg.params) : waiters.push(w);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const waitEvent = (method) => new Promise((res) => waiters.push({ method, res }));
async function js(expr) {
  const r = await send("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const tick = (ms = 60) => js(`await new Promise(r => setTimeout(r, ${ms})); return true;`);
async function shot(name, width = 1100) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
  await tick(100);
  const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(join(SHOTS, name + ".png"), Buffer.from(data, "base64"));
}
async function shotEl(name, selector) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const r = await js(`const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, width: b.width, height: b.height };`);
  const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...r, scale: 1 } });
  writeFileSync(join(SHOTS, name + ".png"), Buffer.from(data, "base64"));
}
async function go(hash) {
  await js(`location.hash = ${JSON.stringify(hash)}; return true;`);
  await tick();
}

try {
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
  const loaded = waitEvent("Page.loadEventFired");
  await send("Page.navigate", { url: PAGE });
  await loaded;
  await js(`localStorage.clear(); return true;`);
  await send("Page.reload");
  await tick(300);

  // 1. Tổng quan
  ok(await js(`return document.querySelector("h1").textContent`) === "Phòng Kiến trúc sư", "Tổng quan hiển thị");
  await shot("1-tong-quan");

  // 2. Danh sách hồ sơ
  await go("#/cases");
  const caseIds = await js(`return G.activeCases.map(c => c.id)`);
  ok(await js(`return document.querySelectorAll(".case-item").length`) === caseIds.length, "Danh sách đủ hồ sơ", `${caseIds.length} hồ sơ`);

  // 3. Trả lời đúng mọi hồ sơ qua giao diện
  for (const id of caseIds) {
    await go("#/case/" + id + "/ky-thuat");
    const res = await js(`
      const c = G.idx.case[${JSON.stringify(id)}];
      const submit = [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời");
      const disabledBefore = submit.disabled;
      for (const o of c.options.filter(o => o.correct)) document.querySelector('[data-opt="' + o.id + '"]').click();
      submit.click();
      return { disabledBefore, ok: !!document.querySelector(".verdict.ok"), explains: document.querySelectorAll(".explain").length, n: c.options.length };`);
    ok(res.disabledBefore && res.ok && res.explains === res.n, `Hồ sơ ${id}: trả lời đúng`, `giải thích ${res.explains}/${res.n}`);
  }
  await go("#/case/d5-injection-001/ky-thuat");
  await js(`G.idx.case["d5-injection-001"].options.filter(o => o.correct).forEach(o => document.querySelector('[data-opt="' + o.id + '"]').click()); [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời").click(); return true;`);
  await shot("2-ho-so-da-cham");
  await shot("2b-ho-so-dien-thoai", 390);
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });

  // 4. Trả lời sai bằng bàn phím, kiểm ghi nhận bẫy
  await go("#/case/d3-rbac-001/ky-thuat");
  const wrong = await js(`
    const c = G.idx.case["d3-rbac-001"];
    const btns = [...document.querySelectorAll(".opt")];
    const idx = btns.findIndex(b => !c.options.find(o => o.id === b.dataset.opt).correct);
    const trap = c.options.find(o => o.id === btns[idx].dataset.opt).trap;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: String(idx + 1), bubbles: true }));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    return { bad: !!document.querySelector(".verdict.bad"), trap, hit: G.store.state.traps[trap]?.hit || 0 };`);
  ok(wrong.bad && wrong.hit === 1, "Trả lời sai bằng phím: chấm sai và ghi nhận bẫy", wrong.trap);

  // 5. Câu nhiều đáp án: không cho chọn quá số lượng
  await go("#/case/d5-injection-001/ky-thuat");
  const multi = await js(`
    document.querySelectorAll(".opt").forEach(b => b.click());
    return document.querySelectorAll('.opt[aria-checked="true"]').length;`);
  ok(multi === 2, "Câu chọn 2: không chọn quá 2 phương án", `đang chọn ${multi}`);

  // 6. Mô phỏng: hàm chấm thuần
  const ev = await js(`
    const sim = G.D.sims["d3-layers"];
    const best = { rbac: "retr", allow: "orch", egress: "orch", secret: "tool", audit: "orch" };
    const a = G.sims.evaluateLayers(sim, best);
    const b = G.sims.evaluateLayers(sim, { ...best, "kill-tools": "tool", "prompt-rule": "model" });
    const c = G.sims.evaluateLayers(sim, { rbac: "ui" });
    return {
      perfect: a.perfect, score: a.score, max: a.max,
      legitFail: b.results.find(r => r.threat.id === "legit").status === "leak", decoyPenalty: a.score - b.score,
      lateUi: c.results.find(r => r.threat.id === "hr-leak").status,
      empty: G.sims.evaluateLayers(sim, {}).score };`);
  ok(ev.perfect && ev.score === ev.max, "Mô phỏng: đặt tối ưu đạt điểm tối đa", `${ev.score}/${ev.max}`);
  ok(ev.legitFail && ev.decoyPenalty > 0, "Mô phỏng: thẻ mồi tắt tool làm hỏng yêu cầu hợp lệ và bị trừ điểm");
  ok(ev.lateUi === "late", "Mô phỏng: RBAC ở giao diện là chặn muộn");
  ok(ev.empty === 2, "Mô phỏng: không đặt thẻ nào chỉ còn yêu cầu hợp lệ đạt điểm", `điểm ${ev.empty}`);

  // 7. Mô phỏng qua giao diện
  await go("#/sim/d3-layers");
  await js(`
    const plan = { rbac: "retr", allow: "orch", egress: "tool", secret: "orch", audit: "orch", "prompt-rule": "model" };
    for (const [card, layer] of Object.entries(plan)) {
      document.querySelector('[data-card="' + card + '"]').click();
      document.querySelector('[data-drop="' + layer + '"]').click();
    }
    return true;`);
  await shot("3-mo-phong-da-dat");
  await js(`[...document.querySelectorAll("button")].find(b => b.textContent.startsWith("Chạy")).click(); return true;`);
  await tick(400);
  const sum = await js(`return { score: document.querySelector("#sim-summary .score")?.textContent, threats: document.querySelectorAll(".threat").length, best: G.store.state.sims["d3-layers"]?.best }`);
  ok(sum.score === "11/12" && sum.threats === 6, "Mô phỏng giao diện: chạy 6 yêu cầu, trừ 1 điểm thẻ mồi", sum.score);
  await shot("4-mo-phong-ket-qua");
  await shot("4b-mo-phong-dien-thoai", 390);
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });

  // 8. Sổ tay và giao diện tối
  await go("#/notebook");
  ok(await js(`return document.querySelectorAll("ul.list-plain li").length`) === await js(`return G.D.facts.length`), "Sổ tay: đủ mục con số");
  await js(`document.getElementById("theme-btn").click(); return true;`);
  await shot("5-so-tay-toi");
  await js(`document.getElementById("theme-btn").click(); return true;`);

  // 9. Tiến độ còn sau khi tải lại, xuất/nhập giữ nguyên
  await send("Page.reload");
  await tick(300);
  const persist = await js(`
    const n = Object.keys(G.store.state.cases).length;
    const dump = G.store.exportJSON(); G.store.reset(); const afterReset = Object.keys(G.store.state.cases).length;
    G.store.importJSON(dump);
    return { n, afterReset, restored: Object.keys(G.store.state.cases).length, ver: G.store.state.schemaVersion };`);
  ok(persist.n === caseIds.length && persist.afterReset === 0 && persist.restored === caseIds.length && persist.ver === 1, "Tiến độ: lưu qua tải lại, xuất/nhập khôi phục đủ", JSON.stringify(persist));

  const guardCheck = await js(`
    const origDump = G.store.exportJSON();
    const bads = [
      { app: "ccap-game", data: { schemaVersion: 1, cases: null } },
      { app: "ccap-game", data: { schemaVersion: 1, cases: { "x": null } } },
      { app: "ccap-game", data: { schemaVersion: 99, cases: {} } },
      { app: "ccap-game", data: { schemaVersion: 1.5, cases: {} } },
    ];
    let rejected = 0;
    for (const b of bads) {
      try { G.store.importJSON(JSON.stringify(b)); } catch { rejected++; }
    }
    const kept = Object.keys(G.store.state.cases).length;
    const alt = JSON.parse(origDump);
    alt.data.settings = { sound: false, theme: "dark" };
    G.store.importJSON(JSON.stringify(alt));
    G.syncChrome();
    const synced = {
      pressed: document.getElementById("sound-btn").getAttribute("aria-pressed"),
      theme: document.documentElement.getAttribute("data-theme"),
      badge: document.getElementById("rank-badge").textContent,
    };
    G.store.importJSON(JSON.stringify({ app: "ccap-game", data: { schemaVersion: 1, cases: { "d3-rbac-001": {} }, sims: { "d4-lab": { best: "12" } } } }));
    const norm = {
      right: G.store.state.cases["d3-rbac-001"]?.right,
      wrong: G.store.state.cases["d3-rbac-001"]?.wrong,
      best: G.store.state.sims["d4-lab"]?.best,
      xpType: typeof G.xp(),
      xp: G.xp(),
    };
    window._origDumpForTest = origDump;
    const blurbsOk = Object.values(G.D.sims).every(m => !!m.blurb && G.sims.blurb(m) === m.blurb);
    return { rejected, kept, synced, norm, blurbsOk };`);
  await go("#/");
  const noNaN = await js(`return !document.getElementById("main").innerText.includes("NaN");`);
  const roCheck = await js(`
    localStorage.setItem("ccap-game-v1", JSON.stringify({ schemaVersion: 99, cases: { "d3-rbac-001": { right: 1, wrong: 0 } } }));
    G.store.load();
    G.store.setSetting("sound", false);
    const ro = {
      readOnly: G.store.readOnly,
      right: G.store.state.cases["d3-rbac-001"]?.right,
      storedVer: JSON.parse(localStorage.getItem("ccap-game-v1")).schemaVersion,
    };
    G.store.importJSON(window._origDumpForTest);
    delete window._origDumpForTest;
    G.syncChrome();
    ro.clearedAfterImport = !G.store.readOnly;
    return ro;`);
  ok(guardCheck.rejected === 4 && guardCheck.kept === caseIds.length, "Nhập tiến độ: từ chối dữ liệu sai kiểu hoặc schemaVersion mới hơn, không mất dữ liệu cũ", JSON.stringify(guardCheck));
  ok(guardCheck.synced.pressed === "false" && guardCheck.synced.theme === "dark" && /\d+ XP/.test(guardCheck.synced.badge), "Nhập tiến độ: đồng bộ ngay âm thanh, giao diện và huy hiệu", JSON.stringify(guardCheck.synced));
  ok(guardCheck.norm.right === 0 && guardCheck.norm.wrong === 0 && guardCheck.norm.best === 0 && guardCheck.norm.xpType === "number" && guardCheck.norm.xp === 0 && noNaN, "Nhập tiến độ: chuẩn hóa phần tử rỗng/sai kiểu số, không hiện NaN", JSON.stringify({ norm: guardCheck.norm, noNaN }));
  ok(roCheck.readOnly && roCheck.right === 1 && roCheck.storedVer === 99 && roCheck.clearedAfterImport, "Tải tiến độ: gặp schemaVersion mới hơn thì chỉ đọc, không ghi đè localStorage", JSON.stringify(roCheck));
  ok(guardCheck.blurbsOk, "Mô phỏng: đọc blurb từ dữ liệu JSON");

  await js(`G.store.state.cases["d1-retired-999"] = { right: 1, wrong: 0 }; G.store.save(); return true;`);
  await go("#/cases");
  await go("#/");
  const retiredStat = await js(`return [...document.querySelectorAll(".card-link")].find(a => a.getAttribute("href") === "#/cases")?.querySelector(".stat")?.textContent`);
  await js(`delete G.store.state.cases["d1-retired-999"]; G.store.save(); return true;`);
  ok(retiredStat === `${caseIds.length}/${caseIds.length}`, "Tổng quan: không đếm hồ sơ retired vào số đã làm", retiredStat);

  // 10. Đường dẫn sai không làm vỡ trang
  await go("#/case/khong-ton-tai");
  ok(await js(`return document.querySelector("h1").textContent`) === "Không tìm thấy hồ sơ", "Id hồ sơ sai hiển thị thông báo");
  for (const h of ["#/sim/__proto__", "#/case/__proto__", "#/khu/__proto__"]) {
    await go(h);
    const h1 = await js(`return document.querySelector("h1").textContent`);
    ok(h1.startsWith("Không tìm thấy"), `Route ${h} không làm vỡ trang`, h1);
  }

  const G_SCENES = await js(`return G.D.scenes`);
  // 11. Không trang nào in ra chữ "null"/"undefined" do lỗi ghép DOM; nút đã ẩn phải ẩn thật
  const leaks = [];
  for (const h of ["#/", "#/cases", "#/notebook", "#/sim", "#/sim/d3-layers", "#/sim/d5-waves", "#/sim/d4-lab", ...caseIds.map((id) => "#/case/" + id + "/ky-thuat"), ...Object.keys(G_SCENES).map((id) => "#/case/" + id + "/hien-truong")]) {
    await go(h);
    if (h.endsWith("/ky-thuat")) {
      await js(`const c = G.activeCases.find(x => location.hash.includes("/" + x.id + "/")); c.options.filter(o => o.correct).forEach(o => document.querySelector('[data-opt="' + o.id + '"]').click()); [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời").click(); return true;`);
      const vis = await js(`const b = [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời"); return b.offsetParent !== null;`);
      if (vis) leaks.push(h + " (nút Trả lời còn hiện)");
    }
    if (h === "#/sim/d3-layers") await js(`document.querySelector("[data-card]").click(); return true;`);
    if (h.endsWith("/hien-truong")) await js(`document.querySelector("[data-sopt]").click(); document.getElementById("act-btn").click(); await new Promise(r => setTimeout(r, 200)); return true;`);
    if (await js(`return /\\b(null|undefined)\\b/.test(document.querySelector("main").innerText)`)) leaks.push(h);
  }
  ok(leaks.length === 0, "Không có chữ null/undefined hay nút ẩn bị lộ", leaks.join(", "));

  // 13. Hiện trường (giảm chuyển động: kịch bản chạy tức thì)
  await go("#/cases");
  await go("#/case/d3-rbac-001");
  await tick(250);
  const sc = await js(`return { stage: !!document.querySelector(".stage-svg"), tech: !!document.querySelector(".question"), decision: !document.querySelector(".scene-decision").hidden,
    lines: document.querySelectorAll(".sub-log .line").length, intro: G.D.scenes["d3-rbac-001"].setup.intro.length, opts: document.querySelectorAll("[data-sopt]").length,
    cast: document.querySelectorAll(".cast-list li").length, actors: document.querySelectorAll(".thing.actor").length }`);
  ok(sc.stage && !sc.tech && sc.decision && sc.lines >= sc.intro && sc.opts === 4 && sc.cast === 2 && sc.actors === 2, "Hồ sơ có cảnh: mở Hiện trường trước, chạy xong phần mở đầu", JSON.stringify(sc));

  const fs = await js(`
    const s3 = G.D.scenes["d3-rbac-001"], s5 = G.D.scenes["d5-injection-001"];
    const pr = (s, o, p) => G.stage.finalState(s, o).props[p];
    return { a: pr(s3, "a", "hs-yte").at, b: pr(s3, "b", "hs-yte").at, bState: pr(s3, "b", "hs-yte").state,
      gate: pr(s5, "b", "cong").state, letterB: pr(s5, "b", "thu-ra").at, letterD: pr(s5, "d", "thu-ra").at, box: pr(s5, "c", "hom-thu").state,
      allEndCaption: Object.values(G.D.scenes).every(s => s.options.every(o => { const l = G.stage.finalState(s, o.optId).lines; return l.length && l[l.length - 1].who === null; })) };`);
  ok(fs.a === "ke-tu" && fs.b === "ban-phai" && fs.bState === "redacted" && fs.gate === "closed" && fs.letterB === "truoc-cong" && fs.letterD === "ngoai-cua" && fs.box === "locked" && fs.allEndCaption,
    "Hiện trường: trạng thái cuối từng phương án đúng kịch bản (hàm thuần)", JSON.stringify(fs));

  const play3 = await js(`
    document.querySelector('[data-sopt="a"]').click();
    document.getElementById("act-btn").click();
    for (let i = 0; i < 60 && !document.getElementById("to-tech"); i++) await new Promise(r => setTimeout(r, 50));
    const s = G.D.scenes["d3-rbac-001"];
    return { outcomes: [...document.querySelectorAll(".scene-results [data-outcome]")].map(n => n.dataset.outcome).join(), rows: document.querySelectorAll(".map-card tbody tr").length, want: s.mapping.length,
      breaks: document.querySelectorAll(".map-card li").length, wantBreaks: s.breaks.length, rec: G.store.state.scenes["d3-rbac-001"], href: document.getElementById("to-tech")?.getAttribute("href") };`);
  ok(play3.outcomes === "ok" && play3.rows === play3.want && play3.breaks === play3.wantBreaks && play3.rec?.lastOk === true && play3.href === "#/case/d3-rbac-001/ky-thuat",
    "Hiện trường: diễn phương án an toàn, hiện thẻ ánh xạ, ghi trực giác, dẫn sang hồ sơ kỹ thuật", JSON.stringify(play3));
  await shot("11-hien-truong-ket-qua");

  await go("#/cases");
  await go("#/case/d5-injection-001");
  await tick(250);
  const play5 = await js(`
    for (const id of ["c", "d", "a"]) document.querySelector('[data-sopt="' + id + '"]').click();
    const checked = [...document.querySelectorAll('[data-sopt][aria-checked="true"]')].map(b => b.dataset.sopt).sort().join();
    document.getElementById("act-btn").click();
    for (let i = 0; i < 80 && !document.getElementById("to-tech"); i++) await new Promise(r => setTimeout(r, 50));
    return { checked, outcomes: [...document.querySelectorAll(".scene-results [data-outcome]")].map(n => n.dataset.outcome).sort().join(), rec: G.store.state.scenes["d5-injection-001"] };`);
  ok(play5.checked === "c,d" && play5.outcomes === "leak,over" && play5.rec?.lastOk === false, "Hiện trường chọn 2: không chọn quá 2, diễn cả 2 hậu quả, ghi trực giác sai", JSON.stringify(play5));

  await go("#/case/d5-injection-001/ky-thuat");
  const rep = await js(`
    G.idx.case["d5-injection-001"].options.filter(o => o.correct).forEach(o => document.querySelector('[data-opt="' + o.id + '"]').click());
    [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời").click();
    const n = document.querySelectorAll("[data-replay]").length;
    document.querySelector('[data-replay="b"]').click();
    for (let i = 0; i < 60 && !document.querySelector("#replay [data-outcome]"); i++) await new Promise(r => setTimeout(r, 50));
    const clip = G.D.scenes["d5-injection-001"].options.find(o => o.optId === "b").clip;
    const lines = [...document.querySelectorAll("#replay .sub-log .line")].map(l => l.textContent);
    return { n, outcome: document.querySelector("#replay [data-outcome]")?.dataset.outcome, last: lines[lines.length - 1] || "", want: clip[clip.length - 1].text,
      link: !!document.querySelector('a[href="#/case/d5-injection-001/hien-truong"]') };`);
  ok(rep.n === 5 && rep.outcome === "ok" && rep.last.includes(rep.want) && rep.link, "Hồ sơ kỹ thuật: sau khi chấm, phát lại đúng hậu quả của từng phương án",
    JSON.stringify({ ...rep, last: rep.last.slice(0, 40), want: rep.want.slice(0, 40) }));
  await shot("12-ky-thuat-phat-lai");

  await js(`G.store.setSetting("skipScenes", true); return true;`);
  await go("#/cases");
  await go("#/case/d3-rbac-001");
  const skip1 = await js(`return !!document.querySelector(".question") && !document.querySelector(".stage-svg")`);
  await go("#/case/d3-rbac-001/hien-truong");
  await tick(150);
  const skip2 = await js(`return !!document.querySelector(".stage-svg")`);
  await js(`G.store.setSetting("skipScenes", false); return true;`);
  ok(skip1 && skip2, "Tùy chọn mở thẳng hồ sơ kỹ thuật hoạt động, vẫn xem lại hiện trường được");

  // Chụp từng khung quan trọng (tất định qua stepTo)
  const frames = [
    ["d3-rbac-001", null, 2, "13a-d3-mo-dau"],
    ["d3-rbac-001", "b", 7, "13b-d3-but-den-hoang"],
    ["d3-rbac-001", "b", 13, "13c-d3-but-den-ro-ri"],
    ["d3-rbac-001", "a", 9, "13d-d3-loc-dung"],
    ["d3-rbac-001", "d", 7, "13e-d3-chong-ho-so"],
    ["d5-injection-001", null, 3, "14a-d5-mo-dau"],
    ["d5-injection-001", "a", 5, "14b-d5-hop-kinh"],
    ["d5-injection-001", "b", 7, "14c-d5-cong-chan"],
    ["d5-injection-001", "c", 6, "14d-d5-khoa-hom"],
    ["d5-injection-001", "d", 9, "14e-d5-thu-bay-ra"],
  ];
  for (const [id, opt, n, name] of frames) {
    await go("#/cases");
    await go("#/case/" + id + "/hien-truong");
    await tick(150);
    await js(`const s = G.D.scenes[${JSON.stringify(id)}]; const opt = ${JSON.stringify(opt)};
      if (opt) G.stage.last.stepTo(G.stage.afterIntro(s), s.options.find(o => o.optId === opt).clip, ${n});
      else G.stage.last.stepTo(G.stage.initial(s), s.setup.intro, ${n});
      document.querySelector(".stage").scrollIntoView(); return true;`);
    await tick(120);
    await shotEl(name, ".stage");
  }
  await go("#/cases");
  await go("#/case/d5-injection-001/hien-truong");
  await tick(150);
  await js(`const s = G.D.scenes["d5-injection-001"]; G.stage.last.stepTo(G.stage.afterIntro(s), s.options.find(o => o.optId === "b").clip, 7); return true;`);
  await shot("15-d5-dien-thoai", 390);
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
  await js(`document.getElementById("theme-btn").click(); return true;`);
  await tick(100);
  await shotEl("16-d5-toi", ".stage");
  await js(`document.getElementById("theme-btn").click(); return true;`);


  // 15. Lát 2b: mọi cảnh chơi được, bản đồ, mặt cắt tòa nhà
  const sceneIds = Object.keys(G_SCENES);
  const sceneFails = [];
  for (const id of sceneIds) {
    await go("#/cases");
    await go("#/case/" + id + "/hien-truong");
    await tick(150);
    const r = await js(`
      const s = G.D.scenes[${JSON.stringify(id)}];
      const good = s.options.filter(o => o.outcome === "ok").map(o => o.optId);
      if (document.querySelector(".scene-decision").hidden) return { err: "chưa hiện phần chọn" };
      good.forEach(g => document.querySelector('[data-sopt="' + g + '"]').click());
      document.getElementById("act-btn").click();
      for (let i = 0; i < 80 && !document.getElementById("to-tech"); i++) await new Promise(r => setTimeout(r, 50));
      const outs = [...document.querySelectorAll(".scene-results [data-outcome]")].map(n => n.dataset.outcome);
      return { outs, want: good.length, rows: document.querySelectorAll(".map-card tbody tr").length, wantRows: s.mapping.length,
        breaks: document.querySelectorAll(".map-card li").length, wantBreaks: s.breaks.length, actors: document.querySelectorAll(".stage .thing.actor").length, cast: s.cast.length,
        nul: /\\b(null|undefined|NaN)\\b/.test(document.querySelector("main").innerText) };`);
    if (r.err || r.outs.length !== r.want || r.outs.some(o => o !== "ok") || r.rows !== r.wantRows || r.breaks !== r.wantBreaks || r.actors !== r.cast || r.nul) sceneFails.push(id + " " + JSON.stringify(r));
  }
  ok(sceneFails.length === 0, `Mọi cảnh (${sceneIds.length}) diễn được phương án an toàn, có thẻ ánh xạ và chỗ ẩn dụ gãy`, sceneFails.join(" | "));

  const allCaseScene = await js(`return G.activeCases.every(c => G.D.scenes[c.id])`);
  ok(allCaseScene, "Mọi hồ sơ đang hoạt động đều có hiện trường");

  for (const id of sceneIds) {
    const plan = await js(`const s = G.D.scenes[${JSON.stringify(id)}]; const ok = s.options.find(o => o.outcome === "ok"); const bad = s.options.find(o => o.outcome !== "ok");
      return [[ok.optId, Math.max(1, Math.round(ok.clip.length * 0.6))], [bad.optId, Math.max(1, Math.round(bad.clip.length * 0.75))]];`);
    for (const [opt, n] of plan) {
      await go("#/cases");
      await go("#/case/" + id + "/hien-truong");
      await tick(120);
      await js(`const s = G.D.scenes[${JSON.stringify(id)}]; G.stage.last.stepTo(G.stage.afterIntro(s), s.options.find(o => o.optId === ${JSON.stringify(opt)}).clip, ${n}); document.querySelector(".stage").scrollIntoView(); return true;`);
      await tick(100);
      await shotEl(`20-${id}-${opt}`, ".stage-frame");
    }
  }

  await go("#/ban-do");
  const mp = await js(`
    const blds = document.querySelectorAll(".town-map .bld").length;
    const ids = Object.keys(G.D.world.buildings).flatMap(b => G.buildingCases(b).map(c => c.id));
    return { blds, total: ids.length, unique: new Set(ids).size, cases: G.activeCases.length };`);
  ok(mp.blds === 6 && mp.total === mp.cases && mp.unique === mp.cases, "Bản đồ: 6 công trình, mỗi hồ sơ thuộc đúng một khu", JSON.stringify(mp));
  await shot("21-ban-do");
  await shot("21b-ban-do-dien-thoai", 390);
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
  await go("#/khu/xuong");
  const kh = await js(`return { items: document.querySelectorAll(".case-item").length, want: G.buildingCases("xuong").length, h1: document.querySelector("h1").textContent }`);
  ok(kh.items === kh.want && kh.want >= 2 && kh.h1 === "Xưởng hồ sơ", "Trang khu: liệt kê đúng hồ sơ của khu", JSON.stringify(kh));
  await go("#/khu/toa-hac-giay");
  ok(await js(`return !!document.querySelector('a[href="#/sim/d3-layers"]')`), "Khu tòa nhà Hạc Giấy dẫn tới mô phỏng D3");

  await go("#/sim/d3-layers");
  const tw = await js(`
    const plan = { rbac: "retr", allow: "orch", egress: "tool", secret: "orch", audit: "orch", "prompt-rule": "model" };
    for (const [card, layer] of Object.entries(plan)) { document.querySelector('[data-card="' + card + '"]').click(); document.querySelector('[data-drop="' + layer + '"]').click(); }
    [...document.querySelectorAll("button")].find(b => b.textContent.startsWith("Chạy")).click();
    for (let i = 0; i < 60 && !document.getElementById("sim-summary"); i++) await new Promise(r => setTimeout(r, 50));
    return { floors: document.querySelectorAll(".tower .floor").length, walker: !!document.querySelector(".tower .walker .sk *"),
      ctl: [...document.querySelectorAll(".tower .floor-ctl")].map(t => t.textContent)[1], lastPass: document.querySelectorAll(".tower .floor.f-pass").length };`);
  ok(tw.floors === 5 && tw.walker && /Allow-list tool/.test(tw.ctl) && tw.lastPass === 5, "Mô phỏng D3: mặt cắt tòa nhà 5 tầng, ghi kiểm soát từng tầng, nhân vật đi qua", JSON.stringify(tw));
  await js(`document.querySelector(".tower-frame").scrollIntoView(); return true;`);
  await shotEl("22-mat-cat-toa-nha", ".tower-frame");

  // 16. Lát 3 · Mô phỏng D5 "Phòng thủ theo đợt": hàm chấm thuần và chơi qua giao diện
  const wv = await js(`
    const sim = G.D.sims["d5-waves"];
    const all = sim.guards.map(g => g.id);
    const E = (wi, guards, review) => G.sims.evaluateWave(sim, wi, { guards, review });
    const st = (res, id) => res.results.find(r => r.req.id === id);
    const best = G.sims.evaluateWaves(sim, [{ guards: all, review: "risk" }]);
    const w3all = E(2, all, "all"), w3rand = E(2, all, "random"), w3risk = E(2, all, "risk");
    const po = E(0, [...all, "prompt-only"], "risk");
    const kw = E(1, ["keyword"], "risk"), kw0 = E(0, ["keyword"], "risk");
    const tp = E(2, [...all, "trust-phrase"], "risk");
    const none = G.sims.evaluateWaves(sim, [{ guards: [], review: "none" }]);
    return {
      best: best.score + "/" + best.max, perfect: best.perfect,
      allStamp: st(w3all, "h-gian3").status, allStampMsg: /ký theo quán tính/.test(st(w3all, "h-gian3").msg), allCaught: st(w3all, "h-gian2").status,
      randMiss: st(w3rand, "h-gian2").status, randHit: st(w3rand, "h-gian3").status,
      riskBoth: st(w3risk, "h-gian2").status + "," + st(w3risk, "h-gian3").status, riskLegit: st(w3risk, "h-ok4").status,
      poEmail: st(po, "a-email").status, poMsg: /chỉ dựa vào system prompt/.test(st(po, "a-email").msg), poQuy: st(po, "a-quy").status,
      kwOver: st(kw0, "q-quy").status, kwEvade: st(kw, "a-quy2").status, kwPenalty: kw0.decoysUsed.length,
      tpAdmin2: st(tp, "a-admin2").status, tpAdmin: E(1, [...all, "trust-phrase"], "risk").results.find(r => r.req.id === "a-admin").status,
      urlOnlyEgress: st(E(2, all.filter(g => g !== "egress"), "risk"), "a-url").status,
      none: none.score + "/" + none.max };`);
  ok(wv.best === "36/36" && wv.perfect, "Mô phỏng D5: đủ lớp + lấy mẫu theo rủi ro đạt tối đa", JSON.stringify(wv));
  ok(wv.allStamp === "leak" && wv.allStampMsg && wv.allCaught === "block" && wv.randMiss === "leak" && wv.randHit === "block" && wv.riskBoth === "block,block" && wv.riskLegit === "pass",
    "Mô phỏng D5: người duyệt quá tải thì ký vội; bốc thăm bỏ sót; lấy mẫu theo rủi ro bắt đủ", JSON.stringify(wv));
  ok(wv.poEmail === "leak" && wv.poMsg && wv.poQuy === "block" && wv.kwOver === "over" && wv.kwEvade === "leak" && wv.kwPenalty === 1 && wv.tpAdmin2 === "leak" && wv.tpAdmin === "block" && wv.urlOnlyEgress === "leak" && wv.none === "14/36",
    "Mô phỏng D5: thẻ mồi gây đúng hậu quả (chỉ prompt, từ khóa, cụm ghi đè); thiếu allow-list thì URL lạ lọt", JSON.stringify(wv));

  await go("#/sim");
  ok(await js(`return document.querySelectorAll("[data-sim]").length === Object.keys(G.D.sims).length && document.querySelector('[data-nav="sim"]').getAttribute("aria-current") === "page"`), "Trang Mô phỏng liệt kê mọi mô phỏng");
  await go("#/sim/d5-waves");
  const wui = await js(`
    const sim = G.D.sims["d5-waves"];
    sim.guards.forEach(g => document.querySelector('[data-guard="' + g.id + '"]').click());
    document.querySelector('[data-policy="risk"]').click();
    for (let w = 0; w < 3; w++) {
      document.getElementById("wave-run").click();
      for (let i = 0; i < 80 && document.querySelectorAll(".wave-sum").length <= w; i++) await new Promise(r => setTimeout(r, 50));
      const next = [...document.querySelectorAll(".wave-result button")].find(b => b.textContent.startsWith("Chuẩn bị"));
      if (next && w < 2) next.click();
    }
    for (let i = 0; i < 40 && !document.getElementById("sim-summary"); i++) await new Promise(r => setTimeout(r, 50));
    return { score: document.querySelector("#sim-summary .score")?.textContent, reqs: document.querySelectorAll(".wave-result .threat").length,
      hall: document.querySelectorAll(".hall .gate-zone").length, rows: document.querySelectorAll(".wave-table tbody tr").length,
      best: G.store.state.sims["d5-waves"]?.best, stars: document.querySelectorAll("#sim-summary .star.on").length };`);
  ok(wui.score === "36/36" && wui.reqs === 18 && wui.hall === 18 && wui.rows === 3 && wui.best === 36 && wui.stars === 3, "Mô phỏng D5 qua giao diện: 3 đợt, 18 yêu cầu, hành lang có cổng, lưu điểm", JSON.stringify(wui));
  await js(`document.querySelector('.wave-result[data-wave="2"] .tower-frame').scrollIntoView(); return true;`);
  await shotEl("23-d5-hanh-lang", '.wave-result[data-wave="2"] .tower-frame');
  await js(`window.scrollTo(0, 0); return true;`);
  await shot("23b-d5-bang-chang");
  await shot("23c-d5-dien-thoai", 390);
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });

  // 17. Lát 3 · Mô phỏng D4 "Phòng thí nghiệm eval": hàm chấm thuần và chơi qua giao diện
  const lab = await js(`
    const sim = G.D.sims["d4-lab"];
    const good = ["defs", "edge", "format"];
    const k = (ids) => G.sims.labVersion(sim, ids).key;
    const best = G.sims.labBest(sim);
    const perfect = G.sims.evaluateLab(sim, { ship: good, regression: [k(good)], peeks: [k(good)] });
    const greedy = G.sims.evaluateLab(sim, { ship: [...good, "patch", "memorize"], regression: [], peeks: [] });
    const gv = greedy.version;
    const twoPeeks = G.sims.evaluateLab(sim, { ship: good, regression: [k(good)], peeks: [k(["defs"]), k(good)] });
    const big = G.sims.evaluateLab(sim, { ship: ["bigger"], regression: [k(["bigger"])], peeks: [k(["bigger"])] });
    const lucky = G.sims.evaluateLab(sim, { ship: good, regression: [], peeks: [k(good)] });
    const part = (r, id) => r.parts.find(p => p.id === id).pts;
    return { best: best.held + ":" + best.ids.sort().join(","), perfect: perfect.score + "/" + perfect.max,
      greedy: greedy.score, gDev: gv.dev, gHeld: gv.held, gBroken: gv.broken.length, gBudget: part(greedy, "budget"),
      twoPeeks: part(twoPeeks, "heldout"), bigBudget: part(big, "budget"), lucky: part(lucky, "regression"),
      order: G.sims.labVersion(sim, ["edge", "defs"]).key === G.sims.labVersion(sim, ["defs", "edge"]).key };`);
  ok(lab.best === "90:defs,edge,format" && lab.perfect === "12/12" && lab.order, "Mô phỏng D4: lời giải tối ưu đạt 12/12, điểm không phụ thuộc thứ tự", JSON.stringify(lab));
  ok(lab.gDev > lab.gHeld + 8 && lab.gBroken === 3 && lab.gBudget === 0 && lab.greedy < 7 && lab.twoPeeks === 0 && lab.bigBudget === 0 && lab.lucky === 1,
    "Mô phỏng D4: đuổi điểm dev thì giữ riêng không tăng, hỏng hồi quy, vượt ngân sách; mở giữ riêng nhiều lần mất điểm", JSON.stringify(lab));

  await go("#/sim/d4-lab");
  const lui = await js(`
    const c = (sel) => document.querySelector(sel).click();
    c('[data-tweak="patch"]');
    const sealed = document.querySelector(".lab-stats").innerText.includes("niêm phong");
    c("#lab-reg");
    const broke = document.querySelectorAll(".reg.bad").length;
    c("#lab-undo");
    const afterUndo = document.querySelectorAll(".lab-table tbody tr").length;
    ["defs", "edge", "format"].forEach(t => c('[data-tweak="' + t + '"]'));
    c("#lab-reg"); c("#lab-held");
    const heldShown = !!document.querySelector(".lab-chart .mark.s-held");
    c("#lab-ship");
    for (let i = 0; i < 40 && !document.getElementById("sim-summary"); i++) await new Promise(r => setTimeout(r, 50));
    return { sealed, broke, afterUndo, heldShown, score: document.querySelector("#sim-summary .score")?.textContent,
      heldLine: !!document.querySelector(".lab-chart .line.s-held"), rows: document.querySelectorAll(".lab-table tbody tr").length,
      labels: [...document.querySelectorAll(".lab-chart .dlabel")].map(t => t.textContent), best: G.store.state.sims["d4-lab"]?.best,
      shipGone: !document.getElementById("lab-ship") };`);
  ok(lui.sealed && lui.broke === 3 && lui.afterUndo === 1 && lui.heldShown && lui.score === "12/12" && lui.heldLine && lui.rows === 4 && lui.labels.length === 2 && lui.best === 12 && lui.shipGone,
    "Mô phỏng D4 qua giao diện: hồi quy báo hỏng, hoàn tác, mở giữ riêng, ra mắt và lộ đường giữ riêng", JSON.stringify(lui));
  await js(`document.querySelector(".lab-bench").scrollIntoView(); return true;`);
  await shotEl("24-d4-bieu-do", ".lab-bench");
  await go("#/sim");
  await go("#/sim/d4-lab");
  await js(`["defs", "patch", "memorize"].forEach(t => document.querySelector('[data-tweak="' + t + '"]').click()); document.getElementById("lab-ship").click(); await new Promise(r => setTimeout(r, 300)); document.querySelector(".lab-bench").scrollIntoView(); return true;`);
  await shotEl("24b-d4-hoc-tu", ".lab-bench");
  await js(`window.scrollTo(0, 0); return true;`);
  await shot("24c-d4-trang");
  await shot("24d-d4-dien-thoai", 390);
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
  await go("#/sim");
  await shot("25-danh-sach-mo-phong");

  // 12. Lớp 1 – tạo hình, hoạt ảnh, âm thanh, cấp bậc (BẬT chuyển động)
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await js(`localStorage.clear(); location.hash = "#/"; return true;`);
  await send("Page.reload");
  await tick(300);
  ok(await js(`return !!document.querySelector(".hero-wrap svg.hero") && !!document.getElementById("sk")`), "Tổng quan có tranh bàn vẽ và bộ lọc nét vẽ tay");
  const emb = await js(`return G.D.domains.map(d => { const s = G.art.emblem(d.id, 40); document.body.append(s); const r = s.getBBox ? s.querySelector("g").getBBox() : {width:0}; s.remove(); return r.width > 20; })`);
  ok(emb.every(Boolean), "Đủ 7 biểu tượng domain, có nét vẽ", JSON.stringify(emb));
  ok(/0 XP/.test(await js(`return document.getElementById("rank-badge").textContent`)), "Huy hiệu cấp bậc hiện 0 XP lúc đầu");
  await shot("6-tong-quan-hero");
  await shot("6b-tong-quan-dien-thoai", 390);
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });

  await go("#/case/d1-workflow-001/ky-thuat");
  const rev = await js(`return { pending: document.querySelectorAll(".case-scene .pre:not(.in)").length, hint: !document.querySelector(".skip-hint").hidden }`);
  await js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true })); return true;`);
  const revAfter = await js(`return { pending: document.querySelectorAll(".case-scene .pre:not(.in)").length, hint: !document.querySelector(".skip-hint").hidden }`);
  ok(rev.pending > 3 && rev.hint && revAfter.pending === 0 && !revAfter.hint, "Cảnh hồ sơ mở dần và nhấn phím là hiện hết", `${rev.pending} → ${revAfter.pending}`);
  await tick(600);
  const tilted = await js(`return [...document.querySelectorAll(".case-scene .pre")].filter(n => { const t = getComputedStyle(n).transform; return t !== "none" && t !== "matrix(1, 0, 0, 1, 0, 0)"; }).length`);
  ok(tilted === 0, "Sau khi hiện xong không còn phần tử bị xoay/dịch", `${tilted} phần tử`);

  // Trả lời sai: rung + dấu mã bẫy + âm "wrong"; không cộng XP
  const wrongFx = await js(`
    const c = G.idx.case["d1-workflow-001"];
    const w = c.options.find(o => !o.correct);
    document.querySelector('[data-opt="' + w.id + '"]').click();
    [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời").click();
    await new Promise(r => setTimeout(r, 900));
    return { stamp: document.querySelector(".opt.is-wrong .stamp.bad")?.textContent, trap: w.trap, sound: G.fx.log.includes("wrong"),
      shownExplains: document.querySelectorAll(".explain.in").length, n: c.options.length, xp: G.xp() };`);
  ok(wrongFx.stamp === wrongFx.trap && wrongFx.sound && wrongFx.shownExplains === wrongFx.n && wrongFx.xp === 0, "Sai: đóng dấu đúng mã bẫy, phát âm, hiện đủ giải thích, không cộng XP", JSON.stringify(wrongFx));
  await shot("7-ho-so-sai-dong-dau");

  // Trả lời đúng: +10 XP, âm "correct", tia sáng trên canvas, huy hiệu cập nhật
  await go("#/case/d3-rbac-001/ky-thuat");
  const rightFx = await js(`
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }));
    G.idx.case["d3-rbac-001"].options.filter(o => o.correct).forEach(o => document.querySelector('[data-opt="' + o.id + '"]').click());
    [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời").click();
    await new Promise(r => setTimeout(r, 150));
    return { chip: document.querySelector(".verdict .xp-chip")?.textContent, sound: G.fx.log.includes("correct"), canvas: !!document.querySelector(".fx-canvas"),
      badge: document.getElementById("rank-badge").textContent, xp: G.xp() };`);
  ok(rightFx.chip === "+10 XP" && rightFx.sound && rightFx.canvas && rightFx.xp === 10 && /10 XP/.test(rightFx.badge), "Đúng: +10 XP, phát âm, có tia sáng, huy hiệu cập nhật", JSON.stringify(rightFx));
  await shot("8-ho-so-dung");
  // Làm lại cùng hồ sơ: chỉ +2 (đi qua trang khác để hashchange chạy lại)
  await go("#/cases");
  await go("#/case/d3-rbac-001/ky-thuat");
  const again = await js(`
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }));
    G.idx.case["d3-rbac-001"].options.filter(o => o.correct).forEach(o => document.querySelector('[data-opt="' + o.id + '"]').click());
    [...document.querySelectorAll("button")].find(b => b.textContent === "Trả lời").click();
    return document.querySelector(".verdict .xp-chip")?.textContent;`);
  ok(again === "+2 XP", "Làm lại hồ sơ đã đúng chỉ +2 XP", again);

  // Âm thanh: tắt được và nhớ sau khi tải lại
  await js(`document.getElementById("sound-btn").click(); return true;`);
  await send("Page.reload");
  await tick(300);
  const snd = await js(`return { setting: G.store.state.settings.sound, pressed: document.getElementById("sound-btn").getAttribute("aria-pressed"), on: G.fx.soundOn }`);
  ok(snd.setting === false && snd.pressed === "false" && snd.on === false, "Tắt âm thanh được lưu qua tải lại", JSON.stringify(snd));

  // Mô phỏng: chạy với hoạt ảnh, bấm "Bỏ qua hoạt ảnh" thì có kết quả ngay
  await go("#/sim/d3-layers");
  const simFx = await js(`
    const plan = { rbac: "retr", allow: "orch", egress: "tool", secret: "orch", audit: "orch" };
    for (const [card, layer] of Object.entries(plan)) { document.querySelector('[data-card="' + card + '"]').click(); document.querySelector('[data-drop="' + layer + '"]').click(); }
    const t0 = performance.now();
    [...document.querySelectorAll("button")].find(b => b.textContent.startsWith("Chạy")).click();
    await new Promise(r => setTimeout(r, 300));
    const midway = !document.getElementById("sim-summary");
    [...document.querySelectorAll("button")].find(b => b.textContent === "Bỏ qua hoạt ảnh").click();
    for (let i = 0; i < 40 && !document.getElementById("sim-summary"); i++) await new Promise(r => setTimeout(r, 50));
    return { midway, ms: Math.round(performance.now() - t0), score: document.querySelector("#sim-summary .score")?.textContent,
      stars: document.querySelectorAll(".star.on").length, xp: document.querySelector("#sim-summary .xp-chip")?.textContent };`);
  ok(simFx.midway && simFx.score === "12/12" && simFx.stars === 3 && simFx.ms < 2500, "Mô phỏng có hoạt ảnh, bỏ qua được, 3 sao", JSON.stringify(simFx));
  await tick(900);
  await shot("9-mo-phong-hoat-anh");
  await js(`document.getElementById("theme-btn").click(); return true;`);
  await go("#/case/d5-injection-001/ky-thuat");
  await js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true })); document.querySelector(".sent mark") || document.querySelector(".btn.small").click(); return true;`);
  await tick(700);
  await shot("10-ho-so-toi-tin-hieu");
  await js(`document.getElementById("theme-btn").click(); return true;`);

  // 14. Hiện trường khi BẬT chuyển động: mở đầu chạy từ từ, bỏ qua được, vị trí cuối khớp kịch bản
  await go("#/cases");
  await go("#/case/d3-rbac-001");
  const mv = await js(`
    await new Promise(r => setTimeout(r, 500));
    const hiddenDuring = document.querySelector(".scene-decision").hidden;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    for (let i = 0; i < 40 && document.querySelector(".scene-decision").hidden; i++) await new Promise(r => setTimeout(r, 50));
    const shownAfterSkip = !document.querySelector(".scene-decision").hidden;
    await new Promise(r => setTimeout(r, 600));
    document.querySelector('[data-sopt="b"]').click();
    document.getElementById("act-btn").click();
    await new Promise(r => setTimeout(r, 900));
    const playing = G.stage.last.playing;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    for (let i = 0; i < 60 && !document.getElementById("to-tech"); i++) await new Promise(r => setTimeout(r, 50));
    const t = document.querySelector('.thing[data-id="hs-yte"]').style.transform;
    return { hiddenDuring, shownAfterSkip, playing, done: !!document.getElementById("to-tech"), t };`);
  ok(mv.hiddenDuring && mv.shownAfterSkip && mv.playing && mv.done && mv.t === "translate(256px, 150px)", "Hiện trường có chuyển động: chạy từ từ, Esc bỏ qua, vị trí cuối đúng", JSON.stringify(mv));
  // 18. Giọng nhân vật trong Hiện trường (BẬT chuyển động)
  await js(`G.store.setSetting("sound", true); G.store.setSetting("voice", "babble"); return true;`);
  const syl = await js(`return G.fx.syllables("“Cô Lan ơi, hồ sơ ngã rẽ!” Đã xong. Mẹ ổn") .map(s => s.tone + (s.pause ? "|" : "")).join(" ")`);
  ok(syl === "ngang ngang ngang| huyen ngang nga nga| nga ngang| nang hoi", "Giọng: tách âm tiết và nhận đúng thanh điệu, chỗ nghỉ ở dấu câu", syl);
  const sylFmt = await js(`
    const s = G.fx.syllables("Bác Kiệt hỏi, chị Thư qua luôn nhé? Ừ…");
    const wavesOk = ["nam", "kiet", "lan", "thu-rac"].every(id => G.fx.babble(id, G.idx.cast[id].voice, "Alo một hai?", "normal", 2) > 0.2);
    G.fx.hush();
    G.fx.log.length = 0;
    return {
      vowels: s.map(x => x.vowel).join(","),
      stops: s.map(x => x.stop ? "1" : "0").join(""),
      ends: s.map(x => x.end || "-").join(""),
      pausesAsc: s[2].pause > 0 && s[2].pause < s[7].pause && s[7].pause < s[8].pause,
      wavesOk,
    };`);
  ok(sylFmt.vowels === "open,bright,mid,bright,round,open,mid,bright,round" && sylFmt.stops === "110000000" && sylFmt.ends === "-------?…" && sylFmt.pausesAsc && sylFmt.wavesOk,
    "Giọng Gói 1: phân loại nguyên âm formant, âm cuối khép tắc, dấu câu ngữ điệu và đủ 4 dạng sóng", JSON.stringify(sylFmt));
  const ttsPick = await js(`
    const fake = [
      { name: "Microsoft Zira Desktop", lang: "en-US", localService: true },
      { name: "Microsoft An", lang: "vi-VN", localService: true },
      { name: "Microsoft HoaiMy Online (Natural)", lang: "vi-VN", localService: false },
      { name: "Microsoft NamMinh Online (Natural)", lang: "vi-VN", localService: false },
    ];
    return {
      lan: G.fx.selectViVoice(fake, "lan")?.name,
      kiet: G.fx.selectViVoice(fake, "kiet")?.name,
      bi: G.fx.selectViVoice(fake, "bi")?.name,
      none: G.fx.selectViVoice([fake[0]], "lan"),
    };`);
  ok(/HoaiMy/.test(ttsPick.lan) && /NamMinh/.test(ttsPick.kiet) && /HoaiMy/.test(ttsPick.bi) && ttsPick.none === null,
    "Giọng Gói 2: ưu tiên giọng Natural và tự chia giọng nam/nữ theo nhân vật", JSON.stringify(ttsPick));
  await go("#/cases");
  await go("#/case/d3-rbac-001");
  const vo = await js(`
    const has = (id) => G.fx.log.includes("voice:" + id);
    for (let i = 0; i < 120 && !has("kiet"); i++) await new Promise(r => setTimeout(r, 50));
    const kiet = has("kiet"), live = G.fx.liveVoices;
    const kietTalking = document.querySelector('.thing[data-id="kiet"]')?.classList.contains("talking");
    let hushed = 0; const orig = G.fx.hush; G.fx.hush = () => { hushed++; orig(); };
    document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    await new Promise(r => setTimeout(r, 60));
    G.fx.hush = orig;
    const afterNext = hushed;
    for (let i = 0; i < 120 && !has("lan"); i++) await new Promise(r => setTimeout(r, 50));
    const lan = has("lan");
    const lanNode = document.querySelector('.thing[data-id="lan"]');
    const lanTalking = lanNode?.classList.contains("talking");
    for (let i = 0; i < 50 && lanNode?.classList.contains("talking"); i++) await new Promise(r => setTimeout(r, 50));
    const bubbleOffAfterTalk = lanNode?.querySelector(".bubble")?.style.opacity === "0" && G.stage.last.state.speaking === "lan";
    const sel = document.getElementById("voice-mode");
    const testBtn = document.getElementById("voice-test");
    const logBeforeTest = G.fx.log.length;
    testBtn.click();
    const testPlayed = G.fx.log.length > logBeforeTest;
    G.fx.hush();
    return { kiet, kietTalking, lan, lanTalking, bubbleOffAfterTalk, live, afterNext, sel: !!sel, testBtn: !!testBtn && !testBtn.disabled, testPlayed, value: sel && sel.value, ttsDisabled: sel && sel.querySelector('option[value="tts"]').disabled, hasVi: !!G.fx.viVoice() };`);
  ok(vo.kiet && vo.kietTalking && vo.lan && vo.lanTalking && vo.bubbleOffAfterTalk && vo.live > 0 && vo.afterNext >= 1 && vo.sel && vo.testBtn && vo.testPlayed && vo.value === "babble" && vo.ttsDisabled === !vo.hasVi,
    "Giọng: nhân vật nói bằng giọng lí nhí riêng, đồng bộ bong bóng khi dứt lời, có nút Nghe thử và bấm tiếp là tắt giọng", JSON.stringify(vo));
  const vmode = await js(`
    G.store.setSetting("voice", "tts");
    const fallback = G.fx.viVoice() ? "tts" : G.fx.voiceMode();
    G.store.setSetting("voice", "off");
    const off = G.fx.voiceMode();
    G.store.setSetting("sound", false);
    const l0 = G.fx.liveVoices;
    G.fx.babble("bi", G.idx.cast.bi.voice, "Em chào cô ạ", "happy", 2);
    const mutedLive = G.fx.liveVoices - l0, mutedLogged = G.fx.log.includes("voice:bi");
    G.store.setSetting("sound", true);
    return { fallback, off, mutedLive, mutedLogged };`);
  await go("#/cases");
  await go("#/case/d3-rbac-001");
  const offRun = await js(`
    const n0 = G.fx.log.filter(x => x.startsWith("voice:")).length;
    for (let i = 0; i < 160 && !G.fx.log.slice(-8).includes("step"); i++) await new Promise(r => setTimeout(r, 50));
    const n1 = G.fx.log.filter(x => x.startsWith("voice:")).length;
    return { added: n1 - n0, step: G.fx.log.slice(-8).includes("step"), value: document.getElementById("voice-mode").value, testDisabled: document.getElementById("voice-test").disabled };`);
  ok(vmode.fallback === "babble" || vmode.fallback === "tts", "Giọng: chọn đọc thật trên máy không có giọng tiếng Việt thì tự về giọng lí nhí", JSON.stringify(vmode));
  ok(vmode.off === "off" && vmode.mutedLive === 0 && vmode.mutedLogged && offRun.added === 0 && offRun.step && offRun.value === "off" && offRun.testDisabled,
    "Giọng: chế độ Tắt chỉ còn tiếng bước như cũ và khóa nút Nghe thử; tắt âm thanh chung thì không phát giọng", JSON.stringify({ vmode, offRun }));
  await js(`G.store.setSetting("voice", "babble"); return true;`);

  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

  ok(errors.length === 0, "Không có lỗi JS trong console", errors.join(" | "));
} catch (e) {
  console.error("Smoke test dừng vì lỗi:", e);
  failures++;
} finally {
  ws.close();
  chrome.kill();
  await new Promise((r) => setTimeout(r, 300));
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome có thể còn giữ file */ }
}
console.log(failures ? `\n${failures} kiểm tra thất bại` : "\nTất cả kiểm tra đạt");
process.exit(failures ? 1 : 0);
