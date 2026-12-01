// Sân khấu Hiện trường.
// Logic thuần (initial / reduce / run / finalState) tính trạng thái từ dữ liệu cảnh, không đụng DOM;
// phần vẽ (create) chỉ đồng bộ SVG theo trạng thái và phát hiệu ứng. Smoke test dùng phần thuần.
"use strict";
(function () {
  const { el } = G;
  const NS = "http://www.w3.org/2000/svg";
  const W = () => G.D.world;
  G.idx.cast = G.byId(G.D.cast || []);

  // ---------- Logic thuần ----------
  function slot(place, name) {
    const s = W().places[place].slots[name];
    return { x: s[0], y: s[1], z: s[2] != null ? s[2] : s[1] };
  }

  function initial(scene) {
    const st = { actors: {}, props: {}, lines: [], speaking: null, flash: null, shake: null };
    for (const a of scene.setup.actors) st.actors[a.id] = { at: a.at, mood: a.mood || "normal", dir: a.dir || 1, show: a.show !== false };
    for (const p of scene.setup.props) {
      st.props[p.id] = { type: p.type, at: p.at, state: p.state || W().props[p.type].states[0], show: p.show !== false, mark: p.mark || null, label: p.label || null };
    }
    return st;
  }

  function reduce(st, step) {
    const s = JSON.parse(JSON.stringify(st));
    s.speaking = null; s.flash = null; s.shake = null;
    const a = step.actor ? s.actors[step.actor] : null;
    const p = step.prop ? s.props[step.prop] : null;
    switch (step.do) {
      case "say": if (step.mood) a.mood = step.mood; s.speaking = step.actor; s.lines.push({ who: step.actor, text: step.text, mood: a.mood }); break;
      case "caption": s.lines.push({ who: null, text: step.text }); break;
      case "move": a.at = step.to; break;
      case "face": a.dir = step.dir; break;
      case "put": p.at = step.to; p.show = true; break;
      case "show": p.show = true; if (step.state) p.state = step.state; if (step.label != null) p.label = step.label; break;
      case "hide": p.show = false; break;
      case "mood": a.mood = step.mood; break;
      case "flash": s.flash = { target: step.target, kind: step.kind }; break;
      case "shake": s.shake = step.target; break;
      default: break;
    }
    if (step.text && step.do !== "say" && step.do !== "caption") s.lines.push({ who: null, text: step.text });
    return s;
  }

  const run = (st, steps) => steps.reduce(reduce, st);
  const afterIntro = (scene) => run(initial(scene), scene.setup.intro);
  const finalState = (scene, optId) => run(afterIntro(scene), scene.options.find((o) => o.optId === optId).clip);

  // Thời gian mỗi bước (ms). Lời thoại dài thì dừng lâu hơn; người chơi bấm để sang bước sau.
  function duration(step) {
    const len = (step.text || "").length;
    switch (step.do) {
      case "say": case "caption": return Math.min(5800, Math.max(1500, 900 + len * 42));
      case "move": case "put": return 760 + (step.text ? 700 : 0);
      case "flash": return 1200 + len * 20;
      case "mood": return 260;
      case "wait": return step.ms || 500;
      default: return step.text ? Math.max(900, 600 + len * 32) : 480;
    }
  }

  // ---------- Phần vẽ ----------
  const BUBBLE = `<g class="bubble"><path class="pp" d="M-12 -98h24a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9l-5 6-1-6h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z"/><circle class="dot" cx="-5.5" cy="-89.5" r="1.5"/><circle class="dot" cx="0" cy="-89.5" r="1.5"/><circle class="dot" cx="5.5" cy="-89.5" r="1.5"/></g>`;

  function create(scene) {
    const place = W().places[scene.place];
    const svg = G.art.svg(G.props.backdrop(scene.place), "0 0 400 220", "stage-svg", "", `--tint: var(--${place.tint})`);
    svg.removeAttribute("aria-hidden");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", scene.alt);
    const layer = document.createElementNS(NS, "g");
    layer.setAttribute("class", "things");
    svg.append(layer);

    const cur = el("div", { class: "sub-current", "aria-live": "polite" });
    const log = el("ol", { class: "sub-log" });
    const details = el("details", { class: "sub-details" }, el("summary", null, "Toàn bộ lời thoại"), log);
    const nextBtn = el("button", { class: "btn small", type: "button", onclick: () => advance() }, "Tiếp ▸");
    const skipBtn = el("button", { class: "btn small", type: "button", onclick: () => skip() }, "Bỏ qua ⏭");
    const controls = el("div", { class: "stage-controls", hidden: true }, nextBtn, skipBtn, el("span", { class: "kbd-hint" }, el("kbd", { text: "Space" }), " tiếp, ", el("kbd", { text: "Esc" }), " bỏ qua"));
    const wrap = el("div", { class: "stage" }, el("div", { class: "stage-frame" }, svg), el("div", { class: "subs" }, cur, details), controls, voicePicker(scene));
    svg.addEventListener("click", () => advance());

    const nodes = {};
    let st = initial(scene);
    let token = 0, fast = false, waiter = null, shownLines = 0, talkTimer = 0;

    function stopTalking(hideBubble) {
      if (talkTimer) { clearTimeout(talkTimer); talkTimer = 0; }
      for (const n of Object.values(nodes)) {
        n.pos.classList.remove("talking");
        if (hideBubble && n.bubble) n.bubble.style.opacity = "0";
      }
    }

    function makeNode(id, kind) {
      const pos = document.createElementNS(NS, "g");
      pos.setAttribute("class", "thing " + kind);
      pos.dataset.id = id;
      const anim = document.createElementNS(NS, "g");
      anim.setAttribute("class", "anim");
      const flip = document.createElementNS(NS, "g");
      const body = document.createElementNS(NS, "g");
      body.setAttribute("class", "sk");
      flip.append(body);
      anim.append(flip);
      pos.append(anim);
      let bubble = null;
      if (kind === "actor") {
        anim.insertAdjacentHTML("beforeend", BUBBLE);
        bubble = anim.lastElementChild;
        pos.style.setProperty("--tint", `var(--${G.idx.cast[id].look.outfit})`);
      }
      layer.append(pos);
      return (nodes[id] = { id, kind, pos, anim, flip, body, bubble, key: null, tr: null });
    }

    function sync(s, animate) {
      stopTalking(false);
      const items = [
        ...Object.entries(s.actors).map(([id, it]) => [id, "actor", it]),
        ...Object.entries(s.props).map(([id, it]) => [id, "prop", it]),
      ];
      for (const [id, kind, it] of items) {
        const n = nodes[id] || makeNode(id, kind);
        const key = kind === "actor" ? `${it.mood}|${it.dir}` : `${it.state}|${it.mark}|${it.label}`;
        if (n.key !== key) {
          n.body.innerHTML = kind === "actor" ? G.actors.figure(G.idx.cast[id].look, it.mood) : G.props.markup(it.type, it.state, it);
          n.flip.setAttribute("transform", `scale(${kind === "actor" ? it.dir : 1} 1)`);
          // Nhãn chữ (nhiều dòng, ngăn bởi "|"), gắn bằng textContent, ngoài bộ lọc nét vẽ tay để dễ đọc.
          if (n.label) { n.label.remove(); n.label = null; }
          if (it.label) {
            const L = G.props.label(it.type);
            n.label = document.createElementNS(NS, "text");
            n.label.setAttribute("class", L.cls);
            n.label.setAttribute("text-anchor", "middle");
            it.label.split("|").forEach((ln, i) => {
              const t = document.createElementNS(NS, "tspan");
              t.setAttribute("x", "0");
              t.setAttribute("y", String(L.y + i * L.gap));
              t.textContent = ln;
              n.label.append(t);
            });
            n.flip.append(n.label);
          }
          if (n.key !== null && animate) G.fx.pop(n.anim);
          n.key = key;
        }
        n.target = slot(scene.place, it.at);
        n.it = it;
      }
      // Thứ tự vẽ theo z; đổi thứ tự TRƯỚC khi đổi vị trí để không làm hỏng chuyển động.
      const order = items.map(([id]) => nodes[id]).sort((a, b) => a.target.z - b.target.z);
      if (order.some((n, i) => layer.children[i] !== n.pos)) {
        for (const n of order) layer.append(n.pos);
        layer.getBoundingClientRect();
      }
      for (const n of order) {
        const tr = `translate(${n.target.x}px, ${n.target.y}px)`;
        n.pos.style.transition = animate ? "" : "none";
        if (n.tr !== tr) {
          if (animate && n.tr && n.kind === "actor") {
            n.pos.classList.add("walking");
            setTimeout(() => n.pos.classList.remove("walking"), 760);
          }
          n.pos.style.transform = tr;
          n.tr = tr;
        }
        n.pos.style.opacity = n.it.show ? "1" : "0";
        n.pos.setAttribute("aria-hidden", "true");
        if (n.bubble) n.bubble.style.opacity = s.speaking === n.id ? "1" : "0";
      }
      if (!animate) layer.getBoundingClientRect();
    }

    function lineEl(l) {
      const who = l.who ? G.idx.cast[l.who] : null;
      return el("li", { class: "line " + (who ? "say" : "narr") },
        who ? G.actors.head(who.look, l.mood || "normal") : el("span", { class: "narr-mark", "aria-hidden": "true", text: "✎" }),
        el("div", null, who ? el("strong", { text: who.name + ": " }) : null, l.text));
    }
    function renderLines() {
      if (shownLines > st.lines.length) { log.replaceChildren(); shownLines = 0; }
      for (; shownLines < st.lines.length; shownLines++) log.append(lineEl(st.lines[shownLines]));
      const last = st.lines[st.lines.length - 1];
      G.fill(cur, last ? lineEl(last) : null);
    }

    function halo(n, kind) {
      try {
        const b = n.body.getBBox();
        const ring = document.createElementNS(NS, "ellipse");
        ring.setAttribute("class", "halo halo-" + kind);
        ring.setAttribute("cx", String(b.x + b.width / 2));
        ring.setAttribute("cy", String(b.y + b.height / 2));
        ring.setAttribute("rx", String(b.width / 2 + 7));
        ring.setAttribute("ry", String(b.height / 2 + 7));
        n.anim.prepend(ring);
        setTimeout(() => ring.remove(), 1500);
      } catch (e) { /* getBBox có thể lỗi khi phần tử ẩn */ }
    }

    function effects(step) {
      if (step.do === "sfx") G.fx.play(step.name);
      if (step.do === "say") {
        const who = G.idx.cast[step.actor];
        const mood = step.mood || (st.actors[step.actor] || {}).mood || "normal";
        const mode = G.fx.voiceMode();
        const actorNode = nodes[step.actor];
        if (mode === "tts") {
          if (actorNode && G.fx.soundOn) actorNode.pos.classList.add("talking");
          const p = G.fx.speak(step.actor, who && who.voice, step.text, mood);
          p.then(() => stopTalking(true));
          return p;
        }
        if (mode === "babble") {
          const sec = G.fx.babble(step.actor, who && who.voice, step.text, mood, duration(step) / 1000 * 0.92);
          if (sec > 0 && actorNode) {
            actorNode.pos.classList.add("talking");
            talkTimer = setTimeout(() => stopTalking(true), Math.ceil(sec * 1000) + 40);
          }
        } else G.fx.play("step");
      }
      if (step.do === "put" || step.do === "show") G.fx.play("place");
      if (step.do === "flash") {
        const n = nodes[step.target];
        if (!n) return;
        halo(n, step.kind);
        G.fx.burst(n.body, step.kind === "ok" ? "ok" : step.kind === "leak" ? "bad" : "accent", step.kind === "ok" ? 16 : 12);
        G.fx.play(step.kind === "ok" ? "block" : step.kind === "leak" ? "leak" : "stamp");
        if (step.kind !== "ok") G.fx.shake(n.anim);
      }
      if (step.do === "shake" && nodes[step.target]) G.fx.shake(nodes[step.target].anim);
    }

    // Chờ hết thời lượng bước; nếu có extra (giọng máy đang đọc) thì chờ cả hai. Bấm tiếp/bỏ qua thì tắt giọng và đi luôn.
    function wait(ms, extra) {
      if (fast || G.reducedMotion()) return Promise.resolve();
      return new Promise((res) => {
        let timeUp = false, spoke = !extra;
        const t = setTimeout(() => { timeUp = true; check(); }, ms);
        if (extra) extra.then(() => { spoke = true; check(); });
        function check() { if (timeUp && spoke) done(); }
        function done() { clearTimeout(t); if (waiter === cut) waiter = null; res(); }
        function cut() { stopTalking(true); G.fx.hush(); done(); }
        waiter = cut;
      });
    }
    function advance() { if (waiter) waiter(); }
    function skip() { fast = true; details.open = true; advance(); }

    function setState(s) {
      token++;
      if (waiter) waiter();
      st = s;
      sync(st, false);
      shownLines = 0;
      log.replaceChildren();
      renderLines();
    }

    async function play(steps) {
      const my = ++token;
      fast = false;
      controls.hidden = false;
      const still = G.reducedMotion();
      if (still) details.open = true;
      for (const step of steps) {
        if (my !== token || !wrap.isConnected) { stopTalking(true); if (!wrap.isConnected) G.fx.hush(); return st; }
        st = reduce(st, step);
        sync(st, !fast && !still);
        renderLines();
        const speech = !fast && !still ? effects(step) : null;
        await wait(duration(step), speech);
      }
      if (my === token) {
        st = { ...st, speaking: null };
        sync(st, false);
        controls.hidden = true;
      }
      return st;
    }

    // Nhảy tới sau bước thứ n của một chuỗi (dùng để chụp ảnh từng khung khi kiểm thử).
    function stepTo(base, steps, n) { setState(run(base, steps.slice(0, n))); }

    setState(st);
    const api = { el: wrap, play, setState, stepTo, advance, skip, get state() { return st; }, get playing() { return !controls.hidden; } };
    G.stage.last = api; // để smoke test điều khiển và chụp từng khung
    return api;
  }

  // Chọn giọng nhân vật: lí nhí (mặc định), giọng máy tiếng Việt (nếu máy có), tắt. Lưu trong settings.voice.
  function voicePicker(scene) {
    const actorId = (scene && scene.cast && scene.cast[0]) || "lan";
    const who = G.idx.cast && G.idx.cast[actorId];
    const testBtn = el("button", {
      id: "voice-test", class: "btn small", type: "button",
      onclick: () => {
        G.fx.hush();
        const mode = G.fx.voiceMode();
        const sample = who ? `Xin chào, đây là giọng của ${who.name}.` : "Xin chào, thử giọng nhân vật.";
        if (mode === "tts") G.fx.speak(actorId, who && who.voice, sample, "normal");
        else if (mode === "babble") G.fx.babble(actorId, who && who.voice, sample, "normal", 2.5);
      },
    }, "Nghe thử");
    const sel = el("select", {
      id: "voice-mode", class: "voice-select",
      onchange: (e) => {
        G.store.setSetting("voice", e.target.value);
        G.fx.hush();
        testBtn.disabled = e.target.value === "off";
      },
    });
    const note = el("span", { class: "small muted voice-note" });
    function fill() {
      const list = G.fx.viVoices();
      const has = list.length > 0;
      const cur = G.store.state.settings.voice || "babble";
      G.fill(sel,
        el("option", { value: "babble", selected: cur === "babble" || (cur === "tts" && !has) ? "" : null }, "Lí nhí"),
        el("option", { value: "tts", disabled: has ? null : "", selected: cur === "tts" && has ? "" : null }, "Đọc lời thoại (giọng máy)"),
        el("option", { value: "off", selected: cur === "off" ? "" : null }, "Tắt"));
      testBtn.disabled = sel.value === "off";
      if (!has) {
        note.textContent = "Trình duyệt này chưa có giọng tiếng Việt — mở bằng Microsoft Edge để đọc tự nhiên, hoặc cài gói Tiếng Việt trong Windows Speech.";
      } else if (list.length >= 2) {
        note.textContent = `Đã nhận ${list.length} giọng tiếng Việt (tự chia nam/nữ).`;
      } else {
        note.textContent = `Giọng máy: ${list[0].name.replace(/\s*-\s*Vietnamese.*$/i, "")}.`;
      }
    }
    fill();
    const onVoices = () => { if (sel.isConnected) fill(); else document.removeEventListener("ccap-voices", onVoices); };
    document.addEventListener("ccap-voices", onVoices);
    return el("div", { class: "voice-row small" }, el("label", { for: "voice-mode" }, "Giọng nhân vật: "), sel, testBtn, " ", note);
  }

  G.stage = { create, initial, reduce, run, afterIntro, finalState, duration, slot };
})();
