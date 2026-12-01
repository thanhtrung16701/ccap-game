// Hiệu ứng: âm thanh (Web Audio), chuyển động (Web Animations), hạt tia lửa (canvas), XP và cấp bậc.
// Quy tắc: mọi hiệu ứng tự tắt khi prefers-reduced-motion; âm thanh tắt được và không bao giờ làm vỡ game.
"use strict";
G.fx = (function () {
  let ctx = null;
  const log = []; // tên âm thanh đã yêu cầu phát, để smoke test kiểm

  const soundOn = () => G.store.state.settings.sound !== false;

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  // Mỗi nốt: [tần số Hz, bắt đầu (giây), độ dài, dạng sóng, âm lượng, trượt tới Hz]
  const SOUNDS = {
    select: [[660, 0, 0.05, "triangle", 0.04]],
    place: [[330, 0, 0.05, "square", 0.025], [495, 0.04, 0.06, "triangle", 0.04]],
    reveal: [[392, 0, 0.05, "sine", 0.03]],
    correct: [[523, 0, 0.09, "triangle", 0.07], [659, 0.08, 0.09, "triangle", 0.07], [784, 0.16, 0.2, "triangle", 0.07]],
    wrong: [[233, 0, 0.12, "sawtooth", 0.03], [196, 0.11, 0.22, "sawtooth", 0.03]],
    stamp: [[110, 0, 0.08, "square", 0.04, 70]],
    step: [[520, 0, 0.025, "sine", 0.025]],
    block: [[880, 0, 0.05, "square", 0.025], [1320, 0.04, 0.09, "triangle", 0.04]],
    leak: [[420, 0, 0.3, "sawtooth", 0.03, 110]],
    win: [[523, 0, 0.08, "triangle", 0.06], [659, 0.07, 0.08, "triangle", 0.06], [784, 0.14, 0.08, "triangle", 0.06], [1047, 0.21, 0.3, "triangle", 0.07]],
    rankup: [[392, 0, 0.1, "triangle", 0.06], [523, 0.1, 0.1, "triangle", 0.06], [659, 0.2, 0.1, "triangle", 0.06], [784, 0.3, 0.35, "triangle", 0.07]],
  };

  function play(name) {
    log.push(name);
    if (log.length > 50) log.shift();
    if (!soundOn() || !SOUNDS[name]) return;
    const a = audio();
    if (!a) return;
    try {
      const t0 = a.currentTime + 0.01;
      for (const [f, off, dur, type, vol, slide] of SOUNDS[name]) {
        const o = a.createOscillator();
        const g = a.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, t0 + off);
        if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + off + dur);
        g.gain.setValueAtTime(0.0001, t0 + off);
        g.gain.exponentialRampToValueAtTime(vol, t0 + off + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + dur);
        o.connect(g).connect(a.destination);
        o.start(t0 + off);
        o.stop(t0 + off + dur + 0.03);
      }
    } catch (e) { /* âm thanh hỏng không được làm vỡ game */ }
  }

  // ---- Chuyển động ----
  const animate = (node, frames, opts) => {
    if (!node || G.reducedMotion() || !node.animate) return null;
    return node.animate(frames, opts);
  };
  const pop = (node) => animate(node, [{ transform: "scale(1)" }, { transform: "scale(1.035)" }, { transform: "scale(1)" }], { duration: 280, easing: "cubic-bezier(.3,1.6,.5,1)" });
  const shake = (node) => animate(node, [0, -7, 6, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380, easing: "ease-out" });

  // Chữ nổi lên rồi mờ dần (vd. "+10 XP").
  function floatText(anchor, text, cls) {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const n = G.el("div", { class: "float-text " + (cls || ""), "aria-hidden": "true", text });
    n.style.left = r.left + r.width / 2 + "px";
    n.style.top = r.top + "px";
    document.body.append(n);
    const a = animate(n, [{ transform: "translate(-50%, 0)", opacity: 0 }, { transform: "translate(-50%, -14px)", opacity: 1, offset: 0.2 }, { transform: "translate(-50%, -46px)", opacity: 0 }], { duration: 1100, easing: "ease-out" });
    if (a) a.onfinish = () => n.remove();
    else setTimeout(() => n.remove(), 1200);
  }

  // ---- Hạt tia lửa trên canvas phủ toàn màn hình; vòng vẽ tự dừng khi hết hạt ----
  let canvas = null, g2 = null, parts = [], raf = 0;
  function ensureCanvas() {
    if (canvas) return;
    canvas = G.el("canvas", { class: "fx-canvas", "aria-hidden": "true" });
    document.body.append(canvas);
    g2 = canvas.getContext("2d");
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
      g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener("resize", resize);
  }
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";

  // kind: "ok" (tia xanh + dấu cộng), "accent", "bad" (mảnh vỡ đỏ rơi xuống)
  function burst(anchor, kind = "ok", count = 22) {
    if (!anchor || G.reducedMotion()) return;
    ensureCanvas();
    const r = anchor.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const color = cssVar(kind === "bad" ? "--bad" : kind === "accent" ? "--accent" : "--ok");
    for (let i = 0; i < count; i++) {
      const ang = kind === "bad" ? Math.PI * (0.15 + 0.7 * Math.random()) : Math.random() * Math.PI * 2;
      const sp = (kind === "bad" ? 1.5 : 2.5) + Math.random() * 3.5;
      parts.push({
        x: cx + (Math.random() - 0.5) * r.width * 0.6, y: cy,
        vx: Math.cos(ang) * sp, vy: (kind === "bad" ? Math.abs(Math.sin(ang)) : Math.sin(ang)) * sp - (kind === "bad" ? 0 : 1.5),
        life: 0, max: 40 + Math.random() * 25, size: 2 + Math.random() * 3,
        shape: i % 3 === 0 ? "plus" : i % 3 === 1 ? "sq" : "line", rot: Math.random() * 6, color,
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    g2.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter((p) => p.life < p.max);
    for (const p of parts) {
      p.life++; p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.98; p.rot += 0.15;
      g2.globalAlpha = 1 - p.life / p.max;
      g2.strokeStyle = g2.fillStyle = p.color;
      g2.lineWidth = 1.6; g2.lineCap = "round";
      g2.save(); g2.translate(p.x, p.y); g2.rotate(p.rot);
      if (p.shape === "plus") { g2.beginPath(); g2.moveTo(-p.size, 0); g2.lineTo(p.size, 0); g2.moveTo(0, -p.size); g2.lineTo(0, p.size); g2.stroke(); }
      else if (p.shape === "sq") g2.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size);
      else { g2.beginPath(); g2.moveTo(-p.size, 0); g2.lineTo(p.size, 0); g2.stroke(); }
      g2.restore();
    }
    g2.globalAlpha = 1;
    raf = parts.length && !document.hidden ? requestAnimationFrame(tick) : 0;
    if (!raf) { parts = []; g2.clearRect(0, 0, innerWidth, innerHeight); }
  }

  // ---- Giọng nhân vật (Hiện trường) ----
  // Ba chế độ trong settings.voice: "babble" (mặc định, giọng lí nhí Formant-lite theo thanh điệu & nguyên âm), "tts" (giọng tiếng Việt của máy), "off".
  const TONE = { "\u0301": "sac", "\u0300": "huyen", "\u0309": "hoi", "\u0303": "nga", "\u0323": "nang" };
  const PAUSE_LEN = { ",": 0.85, ";": 0.95, ":": 0.95, ".": 1.5, "!": 1.45, "?": 1.5, "…": 2.1 };
  // Điểm cộng hưởng (Hz, quy chiếu giọng trung ~240 Hz) cho 4 nhóm màu nguyên âm tiếng Việt.
  const FORMANT = { round: 920, mid: 1350, open: 1850, bright: 2450 };

  function tailPunc(tok) {
    const m = tok.match(/(?:\.\.\.|[…,.!?:;])(?=["'”’»)\]]*$)/);
    if (!m) return null;
    const p = m[0] === "..." ? "…" : m[0];
    return { pause: PAUSE_LEN[p] || 1.3, end: ".!?…".includes(p) ? p : "" };
  }

  function vowelKind(core) {
    const b = core.replace(/^(?:qu|gi)(?=[aăâeêioôơuưy])/, "");
    if (/[aăâ]/.test(b)) return "open";
    if (/[eê]/.test(b)) return "bright";
    if (/[oôơ]/.test(b)) return "mid";
    if (/[uư]/.test(b)) return "round";
    if (/[iy]/.test(b)) return "bright";
    return "mid";
  }

  // Hàm thuần: mỗi âm tiết một mục { tone, vowel, stop, pause, end }.
  // pause > 0 khi đứng trước dấu câu (giữ tương thích với kiểm tra truthy s.pause).
  function syllables(text) {
    const out = [];
    for (const tok of String(text || "").normalize("NFD").split(/\s+/)) {
      const word = tok.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
      const tp = tailPunc(tok);
      if (!word) {
        if (out.length && (tp || /[,.!?…:;]/.test(tok))) {
          const last = out[out.length - 1];
          last.pause = tp ? tp.pause : 1.3;
          if (tp && tp.end) last.end = tp.end;
        }
        continue;
      }
      let tone = "ngang";
      for (const ch of word) if (TONE[ch]) tone = TONE[ch];
      const core = word.replace(/[\u0301\u0300\u0309\u0303\u0323]/g, "").normalize("NFC").toLowerCase();
      out.push({
        tone,
        vowel: vowelKind(core),
        stop: /(?:ch|[ptc])$/.test(core),
        pause: tp ? tp.pause : 0,
        end: tp ? tp.end : "",
      });
    }
    return out;
  }

  const MOOD = { normal: [1, 1, 1], happy: [1.14, 1.08, 1], angry: [0.9, 1.06, 1.3], panic: [1.22, 1.3, 1.1], smug: [0.94, 0.88, 1] }; // [cao độ, tốc độ, âm lượng]
  // Đường cao độ theo thanh: các mốc [thời điểm 0–1, hệ số tần số].
  const CONTOUR = {
    ngang: [[0, 1], [1, 0.99]],
    sac: [[0, 0.97], [0.35, 1.04], [1, 1.3]],
    huyen: [[0, 1.0], [1, 0.8]],
    hoi: [[0, 0.98], [0.55, 0.79], [1, 1.0]],
    nga: [[0, 1.0], [0.38, 0.87], [0.68, 1.08], [1, 1.32]],
    nang: [[0, 0.88], [1, 0.73]],
  };
  let live = [];
  let warmCurve = null;
  function getWarmCurve() {
    if (!warmCurve) {
      warmCurve = new Float32Array(257);
      for (let i = 0; i < 257; i++) {
        const x = i / 128 - 1;
        // Bão hòa bất đối xứng nhẹ (đi qua 0 tại x = 0) giúp giọng sine trầm có hài bậc 2–3 rõ trên loa nhỏ.
        warmCurve[i] = Math.tanh(1.55 * x + 0.2 * x * x);
      }
    }
    return warmCurve;
  }
  const jitter = (i) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x) - 0.5; };
  const hashText = (str) => {
    let h = 7;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return h & 2047;
  };

  function babble(id, v, text, mood, maxSec) {
    log.push("voice:" + id);
    if (log.length > 50) log.shift();
    if (!v || !soundOn()) return 0;
    const a = audio();
    if (!a) return 0;
    if (live.length > 120) hush(); // ngữ cảnh âm thanh bị treo thì oscillator không tự kết thúc
    const [pm, sm, vm] = MOOD[mood] || MOOD.normal;
    const gap = v.gap / sm;
    const syl = syllables(text);
    if (!syl.length) return 0;
    const limitSec = Math.max(0.45, maxSec || 3.6);
    const seed = hashText(String(text || ""));
    const reg = Math.pow(Math.max(90, v.pitch * pm) / 240, 0.35);

    // Xác định dấu kết vế của từng âm tiết để phủ ngữ điệu câu nhẹ lên trên thanh điệu.
    const clauseEnd = new Array(syl.length).fill("");
    const clausePos = new Array(syl.length).fill(0);
    let cStart = 0;
    for (let i = 0; i < syl.length; i++) {
      if (syl[i].end || i === syl.length - 1) {
        const e = syl[i].end || ".";
        const span = Math.max(1, i - cStart);
        for (let k = cStart; k <= i; k++) {
          clauseEnd[k] = e;
          clausePos[k] = (k - cStart) / span;
        }
        cStart = i + 1;
      }
    }

    try {
      // Nhánh lọc cộng hưởng dùng chung cho cả câu thoại (1 BiquadFilter cho toàn câu, không nhân bản theo âm tiết).
      let sink = a.destination;
      let flt = null;
      if (a.createBiquadFilter) {
        flt = a.createBiquadFilter();
        flt.type = "lowpass";
        const harsh = v.wave === "square" || v.wave === "sawtooth";
        flt.Q.value = harsh ? 1.85 : 2.15;
        const post = a.createGain();
        post.gain.value = harsh ? 0.9 : v.wave === "sine" && v.pitch < 200 ? 1.25 : 1.05;
        flt.connect(post).connect(a.destination);
        if (v.wave === "sine" && a.createWaveShaper) {
          const pre = a.createGain();
          const shaper = a.createWaveShaper();
          pre.gain.value = 18;
          shaper.curve = getWarmCurve();
          post.gain.value /= 15;
          pre.connect(shaper).connect(flt);
          sink = pre;
        } else {
          sink = flt;
        }
      }

      const t0 = a.currentTime + 0.02;
      let t = t0;
      for (let i = 0; i < syl.length; i++) {
        if (i >= 3 && t - t0 > limitSec) break;
        const s = syl[i];
        const ce = clauseEnd[i];
        const cp = clausePos[i];
        // Ngữ điệu cấp câu nhẹ (±5–9%) để không làm lệch 6 thanh điệu tiếng Việt.
        let inton = 1 + 0.02 - 0.05 * cp;
        if (ce === "?") inton = s.end === "?" ? 1.09 : cp > 0.7 ? 1.04 : 1.0;
        else if (s.end === "!") inton = 1.05;
        else if (s.end === ".") inton *= 0.97;

        const base = v.pitch * pm * inton * (1 + jitter(i + seed) * v.wobble);
        let dur = gap * (s.stop ? (s.tone === "nang" ? 0.44 : 0.56) : s.tone === "nang" ? 0.56 : 0.82);
        if (s.end === "…") dur *= 1.24;

        if (flt) {
          const fc = Math.max(650, Math.min(3600, (FORMANT[s.vowel] || 1350) * reg));
          flt.frequency.setValueAtTime(fc * 0.82, t);
          flt.frequency.exponentialRampToValueAtTime(fc, t + dur * 0.35);
          flt.frequency.exponentialRampToValueAtTime(fc * (s.stop ? 0.55 : 0.86), t + dur);
        }

        const o = a.createOscillator(), g = a.createGain();
        o.type = v.wave;
        const pts = CONTOUR[s.tone];
        o.frequency.setValueAtTime(base * pts[0][1], t);
        for (const [at, k] of pts.slice(1)) {
          let tail = mood === "smug" && at === 1 ? 0.92 : 1;
          if (s.end === "?" && at === 1) tail *= 1.05;
          o.frequency.linearRampToValueAtTime(base * k * tail, t + dur * at);
        }

        const accent = s.end === "!" ? 1.14 : s.end === "…" ? 0.86 : 1;
        const vol = Math.min(0.08, v.vol * vm * accent);
        const atk = Math.min(s.stop ? 0.008 : 0.014, dur * 0.3);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + atk);
        if (!s.stop && dur > atk * 2.2) g.gain.setValueAtTime(vol * 0.92, t + dur * 0.68);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(sink);
        o.start(t);
        o.stop(t + dur + 0.02);
        live.push(o);
        o.onended = () => { live = live.filter((x) => x !== o); };
        t += gap + (s.pause ? gap * s.pause : 0);
      }
      return Math.max(0, t - a.currentTime);
    } catch (e) { return 0; }
  }

  let viListCache = null;
  const isViVoice = (x) => /^vi\b|^vi-/i.test(x.lang || "") || /vietnam|tiếng việt/i.test(x.name || "");
  const voiceScore = (x) => (/natural/i.test(x.name || "") ? 4 : 0) + (/online|google/i.test(x.name || "") ? 2 : 0) + (x.localService === false ? 1 : 0);
  const isMaleVoice = (x) => /namminh|nam minh|\ban\b|minh|tuan|hung|\bmale\b/i.test(x.name || "");
  const isFemaleVoice = (x) => /hoaimy|hoai my|linh|mai|lan|ngoc|\bfemale\b/i.test(x.name || "");

  // Hàm thuần: xếp hạng danh sách giọng tiếng Việt và chọn giọng hợp giới tính nhân vật (nếu có cả nam và nữ).
  function selectViVoice(voices, actorId) {
    const list = (voices || []).filter(isViVoice).sort((a, b) => voiceScore(b) - voiceScore(a));
    if (!list.length) return null;
    if (!actorId || list.length === 1) return list[0];
    const who = G.idx.cast && Object.hasOwn(G.idx.cast, actorId) ? G.idx.cast[actorId] : null;
    const wantMale = who ? /^(?:Anh|Bác|Ông|Chú|Cậu|Gã)\b/i.test(who.name || "") : false;
    const pick = list.find((x) => (wantMale ? isMaleVoice(x) : isFemaleVoice(x)));
    return pick || list[0];
  }

  function viVoices() {
    const ss = window.speechSynthesis;
    if (!ss || !window.SpeechSynthesisUtterance) return [];
    if (!viListCache || !viListCache.length) {
      viListCache = (ss.getVoices() || []).filter(isViVoice).sort((a, b) => voiceScore(b) - voiceScore(a));
    }
    return viListCache;
  }

  function viVoice(actorId) {
    return selectViVoice(viVoices(), actorId);
  }

  function refreshVoices() {
    const prev = viListCache ? viListCache.map((x) => x.name).join("|") : "";
    viListCache = null;
    const cur = viVoices().map((x) => x.name).join("|");
    if (cur !== prev) document.dispatchEvent(new Event("ccap-voices"));
  }

  if (window.speechSynthesis) {
    if (window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
    }
    // Chrome/Edge mở từ file:// đôi khi nạp danh sách giọng trễ hoặc không bắn lại voiceschanged.
    for (const ms of [300, 1000, 2200]) {
      setTimeout(() => { if (!viVoices().length) refreshVoices(); }, ms);
    }
  }

  function speak(id, v, text, mood) {
    log.push("tts:" + id);
    const vv = viVoice(id);
    if (!vv || !soundOn()) return Promise.resolve();
    const [pm, sm] = MOOD[mood] || MOOD.normal;
    const neural = /natural|online/i.test(vv.name || "");
    const rawPitch = (v?.ttsPitch ?? 1) * pm;
    const pitch = neural ? Math.max(0.88, Math.min(1.18, 1 + (rawPitch - 1) * 0.28)) : Math.max(0.5, Math.min(1.8, rawPitch));
    const rate = Math.max(0.8, Math.min(1.35, (v?.ttsRate ?? 1) * sm));
    return new Promise((res) => {
      let settled = false;
      const done = () => { if (!settled) { settled = true; clearTimeout(guard); res(); } };
      const guard = setTimeout(done, 15000);
      try {
        const ss = window.speechSynthesis;
        const u = new SpeechSynthesisUtterance(text);
        u.voice = vv;
        u.lang = vv.lang || "vi-VN";
        u.pitch = pitch;
        u.rate = rate;
        u.volume = 0.92;
        u.onend = u.onerror = done;
        if (ss.paused) ss.resume();
        if (ss.speaking || ss.pending) ss.cancel();
        ss.speak(u);
      } catch (e) { done(); }
    });
  }

  function voiceMode() {
    const m = G.store.state.settings.voice || "babble";
    if (m === "tts" && !viVoice()) return "babble";
    return m === "off" || m === "tts" ? m : "babble";
  }

  function hush() {
    for (const o of live) { try { o.stop(); } catch (e) { /* đã dừng */ } }
    live = [];
    try { if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) window.speechSynthesis.cancel(); } catch (e) { /* bỏ qua */ }
  }

  return { play, log, pop, shake, burst, floatText, animate, syllables, babble, speak, viVoice, viVoices, selectViVoice, voiceMode, hush,
    get liveVoices() { return live.length; }, get soundOn() { return soundOn(); } };
})();

// ---- XP và cấp bậc: tính từ tiến độ đã lưu, không thêm trường mới ----
// Hồ sơ: lần đầu đúng +10, mỗi lần đúng thêm +2 (tối đa 3 lần). Mô phỏng: cộng điểm tốt nhất.
G.RANKS = [
  { xp: 0, name: "Thực tập sinh" },
  { xp: 30, name: "Kỹ sư tích hợp" },
  { xp: 80, name: "Kỹ sư giải pháp" },
  { xp: 160, name: "Kiến trúc sư" },
  { xp: 300, name: "Kiến trúc sư trưởng" },
  { xp: 500, name: "Kiến trúc sư chính" },
];
G.caseXp = (r) => (r && r.right > 0 ? 10 + 2 * Math.min(r.right - 1, 3) : 0);
G.xp = function (state = G.store.state) {
  let xp = 0;
  for (const [id, r] of Object.entries(state.cases)) if (Object.hasOwn(G.idx.case, id)) xp += G.caseXp(r);
  for (const [id, r] of Object.entries(state.sims)) if (Object.hasOwn(G.D.sims, id)) xp += Number(r.best) || 0;
  return xp;
};
G.rank = function (xp = G.xp()) {
  let i = 0;
  while (i + 1 < G.RANKS.length && xp >= G.RANKS[i + 1].xp) i++;
  const cur = G.RANKS[i], next = G.RANKS[i + 1] || null;
  return { index: i, name: cur.name, xp, from: cur.xp, to: next ? next.xp : null, nextName: next ? next.name : null };
};
