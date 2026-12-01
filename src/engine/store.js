// Lưu tiến độ người chơi vào localStorage.
// Quy tắc: khóa theo id ổn định; đổi cấu trúc thì tăng VERSION và thêm bước migrate, không xóa tiến độ cũ.
"use strict";
G.store = (function () {
  const KEY = "ccap-game-v1";
  const VERSION = 1;
  const isPlainObj = (x) => Boolean(x && typeof x === "object" && !Array.isArray(x));
  const num = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);
  const int = (x) => Math.floor(num(x));
  let state = blank();
  let readOnly = false;

  function blank() {
    // scenes: thêm từ Lát 2a. Trường mới thêm được tự bù bằng migrate() nên không cần tăng VERSION.
    return { schemaVersion: VERSION, cases: {}, traps: {}, principles: {}, sims: {}, scenes: {}, settings: {} };
  }

  // Mỗi bước migrate nâng từ phiên bản n lên n+1. Thêm bước mới vào đây khi đổi cấu trúc.
  const MIGRATIONS = {
    // 1: (s) => { ...; s.schemaVersion = 2; return s; },
  };

  function cleanMap(raw, shape) {
    const out = {};
    if (!isPlainObj(raw)) return out;
    for (const [k, v] of Object.entries(raw)) {
      if (k === "__proto__" || !isPlainObj(v)) continue;
      out[k] = shape(v);
    }
    return out;
  }

  function migrate(s) {
    if (!isPlainObj(s)) return blank();
    if (typeof s.schemaVersion !== "number") s.schemaVersion = 1;
    while (s.schemaVersion < VERSION && MIGRATIONS[s.schemaVersion]) s = MIGRATIONS[s.schemaVersion](s);
    const optLast = (v) => (typeof v.last === "number" && Number.isFinite(v.last) ? { last: v.last } : {});
    const optOk = (v) => (typeof v.lastOk === "boolean" ? { lastOk: v.lastOk } : {});
    return {
      schemaVersion: VERSION,
      cases: cleanMap(s.cases, (v) => ({ right: int(v.right), wrong: int(v.wrong), ...optOk(v), ...optLast(v) })),
      traps: cleanMap(s.traps, (v) => ({ hit: int(v.hit) })),
      principles: cleanMap(s.principles, (v) => ({ right: int(v.right), wrong: int(v.wrong) })),
      sims: cleanMap(s.sims, (v) => ({ runs: int(v.runs), best: num(v.best), max: num(v.max), ...optLast(v) })),
      scenes: cleanMap(s.scenes, (v) => ({
        plays: int(v.plays),
        ok: int(v.ok),
        ...(Array.isArray(v.lastChoice) ? { lastChoice: v.lastChoice.filter((x) => typeof x === "string") } : {}),
        ...optOk(v),
        ...optLast(v),
      })),
      settings: isPlainObj(s.settings)
        ? Object.fromEntries(Object.entries(s.settings).filter(([k]) => k !== "__proto__"))
        : {},
    };
  }

  function load() {
    readOnly = false;
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (isPlainObj(raw) && typeof raw.schemaVersion === "number" && raw.schemaVersion > VERSION) {
        readOnly = true;
        state = migrate({ ...raw, schemaVersion: VERSION });
        return;
      }
      state = migrate(raw);
    } catch (e) {
      state = blank();
    }
  }

  function save() {
    if (readOnly) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      /* không có storage: game vẫn chạy, chỉ không nhớ tiến độ */
    }
  }

  function bump(map, id, field) {
    map[id] = map[id] || {};
    map[id][field] = (map[id][field] || 0) + 1;
  }

  // Ghi một lượt trả lời tình huống.
  function recordCase(c, ok, chosenWrongTraps) {
    const r = (state.cases[c.id] = state.cases[c.id] || { right: 0, wrong: 0 });
    r[ok ? "right" : "wrong"]++;
    r.lastOk = ok;
    r.last = Date.now();
    for (const o of c.options) if (o.correct) bump(state.principles, o.principle, ok ? "right" : "wrong");
    for (const t of chosenWrongTraps) bump(state.traps, t, "hit");
    save();
  }

  function recordSim(id, score, max) {
    const r = (state.sims[id] = state.sims[id] || { runs: 0, best: 0, max });
    r.runs++;
    r.best = Math.max(r.best, score);
    r.max = max;
    r.last = Date.now();
    save();
  }

  // Ghi một lượt chơi Hiện trường: các cách đã chọn và trực giác có khớp cách an toàn không. Không cộng XP.
  function recordScene(id, optIds, intuitionOk) {
    const r = (state.scenes[id] = state.scenes[id] || { plays: 0, ok: 0 });
    r.plays++;
    if (intuitionOk) r.ok++;
    r.lastChoice = optIds;
    r.lastOk = intuitionOk;
    r.last = Date.now();
    save();
  }

  function setSetting(k, v) {
    state.settings[k] = v;
    save();
  }

  function exportJSON() {
    return JSON.stringify({ app: "ccap-game", exportedAt: new Date().toISOString(), data: state }, null, 2);
  }

  function importJSON(text) {
    const obj = JSON.parse(text);
    if (!isPlainObj(obj) || obj.app !== "ccap-game" || !isPlainObj(obj.data)) {
      throw new Error("File không phải bản sao lưu của game này.");
    }
    const ver = obj.data.schemaVersion;
    if (ver != null && (typeof ver !== "number" || !Number.isInteger(ver) || ver < 1)) {
      throw new Error("Phiên bản dữ liệu sao lưu không hợp lệ.");
    }
    if (typeof ver === "number" && ver > VERSION) {
      throw new Error(`Bản sao lưu thuộc phiên bản mới hơn (${ver} > ${VERSION}).`);
    }
    for (const k of ["cases", "traps", "principles", "sims", "scenes", "settings"]) {
      if (k in obj.data && !isPlainObj(obj.data[k])) {
        throw new Error(`Trường '${k}' trong bản sao lưu không hợp lệ.`);
      }
    }
    for (const k of ["cases", "traps", "principles", "sims", "scenes"]) {
      if (obj.data[k] && Object.values(obj.data[k]).some((v) => !isPlainObj(v))) {
        throw new Error(`Dữ liệu trong '${k}' không hợp lệ.`);
      }
    }
    readOnly = false;
    state = migrate(obj.data);
    save();
  }

  function reset() {
    readOnly = false;
    state = blank();
    save();
  }

  return {
    load, save, recordCase, recordSim, recordScene, setSetting, exportJSON, importJSON, reset,
    get state() { return state; },
    get readOnly() { return readOnly; },
  };
})();
