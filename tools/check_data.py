"""Kiểm tra dữ liệu game. Chạy độc lập: py tools/check_data.py
build.py gọi check() và dừng build nếu có lỗi.

Lỗi (errors) làm build thất bại; cảnh báo (warnings) chỉ in ra.
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data"
LOCK = ROOT / "tools" / "ids_lock.json"

PRINCIPLES = {f"P{i}" for i in range(1, 7)}
TRAPS = {f"T{i}" for i in range(1, 11)}
CASE_ID = re.compile(r"^d[1-7]-[a-z0-9]+(?:-[a-z0-9]+)*-\d{3}$")
# Tham chiếu chữ cái đáp án: bị cấm vì phương án được xáo thứ tự mỗi lần chơi.
LETTER_REF = re.compile(
    r"(?:đáp án|phương án|lựa chọn|câu|option|answer|choice)\s*\(?[A-E]\)?(?![\w])"
    r"|\([A-E]\)(?![\w])",
    re.IGNORECASE,
)
CASE_REQUIRED = ["id", "title", "domain", "src", "difficulty", "stem", "question", "signals", "pick", "options", "lesson"]


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_all():
    data = {
        "principles": load(DATA / "principles.json"),
        "traps": load(DATA / "traps.json"),
        "domains": load(DATA / "domains.json"),
        "facts": load(DATA / "facts.json"),
        "cases": [],
        "sims": {},
    }
    for f in sorted((DATA / "cases").glob("*.json")):
        for c in load(f):
            c["_file"] = f.name
            data["cases"].append(c)
    for f in sorted((DATA / "sims").glob("*.json")):
        sim = load(f)
        data["sims"][sim["id"]] = sim
    data["world"] = load(DATA / "world.json")
    data["cast"] = load(DATA / "cast.json")
    data["scenes"] = {}
    for f in sorted((DATA / "scenes").glob("*.json")):
        data["scenes"][f.stem] = load(f)
    return data


# Số ký tự tối đa mỗi dòng nhãn theo loại đạo cụ (đo từ ảnh chụp; dài hơn là tràn khung).
LABEL_MAX = {"scoreboard": 12, "station": 10, "door": 10, "sign": 15, "crate": 12, "board": 24,
             "whiteboard": 24, "noticeboard": 16, "lockedcase": 12, "meter": 16}


def label_errs(where, ptype, label):
    lim = LABEL_MAX.get(ptype)
    if not lim or not label:
        return []
    return [f"{where}: dòng nhãn '{line}' dài {len(line)} ký tự, tối đa {lim} cho {ptype}"
            for line in label.split("|") if len(line) > lim]


# Âm thanh có trong engine/fx.js (giữ đồng bộ khi thêm âm mới).
SFX = {"select", "place", "reveal", "correct", "wrong", "stamp", "step", "block", "leak", "win", "rankup"}


def check_scenes(data, cases_by_id):
    errs = []
    world = data["world"]
    moods, outcomes, verbs = set(world["moods"]), set(world["outcomes"]), world["verbs"]
    cast = {c["id"]: c for c in data["cast"]}
    for c in data["cast"]:
        look = c.get("look", {})
        if look.get("outfit") not in {f"d{i}" for i in range(1, 8)}:
            errs.append(f"cast {c['id']}: outfit phải là d1–d7")
        if look.get("hair") not in world["hair"]:
            errs.append(f"cast {c['id']}: kiểu tóc không có trong world.hair")
        for a in look.get("acc", []):
            if a not in world["accessories"]:
                errs.append(f"cast {c['id']}: phụ kiện '{a}' không có trong world.accessories")
        v = c.get("voice") or {}
        if not (80 <= v.get("pitch", 0) <= 700 and 0.04 <= v.get("gap", 0) <= 0.2 and v.get("wave") in ("sine", "triangle", "square", "sawtooth")
                and 0 < v.get("vol", 0) <= 0.06 and 0 <= v.get("wobble", -1) <= 0.4 and 0 <= v.get("ttsPitch", -1) <= 2 and 0.5 <= v.get("ttsRate", 0) <= 2):
            errs.append(f"cast {c['id']}: voice thiếu hoặc ngoài khoảng (pitch 80–700, gap 0.04–0.2, wave, vol ≤ 0.06, wobble ≤ 0.4, ttsPitch 0–2, ttsRate 0.5–2)")
        if not c.get("name") or not c.get("role") or not c.get("trait"):
            errs.append(f"cast {c['id']}: cần name, role, trait")

    def letters(where, *texts):
        for t in texts:
            m = LETTER_REF.search(t or "")
            if m:
                errs.append(f"{where}: có tham chiếu chữ cái đáp án '{m.group(0)}'")

    for sid, s in data["scenes"].items():
        w = f"scene {sid}"
        if s.get("case") != sid:
            errs.append(f"{w}: tên file phải trùng trường case ('{s.get('case')}')")
        case = cases_by_id.get(s.get("case"))
        if not case:
            errs.append(f"{w}: hồ sơ không tồn tại")
            continue
        place = world["places"].get(s.get("place"))
        if not place:
            errs.append(f"{w}: địa điểm không tồn tại")
            continue
        slots = place["slots"]
        for k in ("title", "alt"):
            if not s.get(k):
                errs.append(f"{w}: thiếu {k}")
        letters(w, s.get("title"), s.get("alt"), s.get("decision", {}).get("prompt"))
        cast_ids = set(s.get("cast", []))
        for a in cast_ids:
            if a not in cast:
                errs.append(f"{w}: nhân vật '{a}' không có trong cast.json")
        actors, props = {}, {}
        for a in s["setup"]["actors"]:
            if a["id"] not in cast_ids:
                errs.append(f"{w}: diễn viên '{a['id']}' chưa khai báo trong cast của cảnh")
            if a["at"] not in slots:
                errs.append(f"{w}: diễn viên '{a['id']}' đứng ở ô không tồn tại '{a['at']}'")
            if a.get("mood", "normal") not in moods:
                errs.append(f"{w}: tâm trạng không hợp lệ '{a.get('mood')}'")
            actors[a["id"]] = a
        for p in s["setup"]["props"]:
            spec = world["props"].get(p["type"])
            if not spec:
                errs.append(f"{w}: loại đạo cụ không có '{p['type']}'")
                continue
            if p["id"] in props or p["id"] in actors:
                errs.append(f"{w}: trùng id '{p['id']}'")
            if p.get("state", spec["states"][0]) not in spec["states"]:
                errs.append(f"{w}: trạng thái '{p.get('state')}' không hợp lệ cho {p['type']}")
            if p.get("mark") and p["mark"] not in spec.get("marks", []):
                errs.append(f"{w}: dấu '{p['mark']}' không hợp lệ cho {p['type']}")
            if p["at"] not in slots:
                errs.append(f"{w}: đạo cụ '{p['id']}' ở ô không tồn tại '{p['at']}'")
            errs += label_errs(f"{w}/{p['id']}", p["type"], p.get("label"))
            props[p["id"]] = p

        def steps_ok(steps, where, final_caption):
            if not steps:
                errs.append(f"{where}: rỗng")
                return
            if not any(st.get("do") in ("say", "caption") for st in steps):
                errs.append(f"{where}: cần ít nhất một lời thoại hoặc lời dẫn")
            for i, st in enumerate(steps):
                sw = f"{where}[{i}]"
                verb = st.get("do")
                if verb not in verbs:
                    errs.append(f"{sw}: động từ lạ '{verb}'")
                    continue
                for f in verbs[verb]:
                    if f not in st:
                        errs.append(f"{sw}: '{verb}' thiếu trường '{f}'")
                if "actor" in st and st["actor"] not in actors:
                    errs.append(f"{sw}: diễn viên không có trên sân khấu '{st['actor']}'")
                if "prop" in st and st["prop"] not in props:
                    errs.append(f"{sw}: đạo cụ không có trên sân khấu '{st['prop']}'")
                if "to" in st and st["to"] not in slots:
                    errs.append(f"{sw}: ô không tồn tại '{st['to']}'")
                if "mood" in st and st["mood"] not in moods:
                    errs.append(f"{sw}: tâm trạng không hợp lệ '{st['mood']}'")
                if verb == "show" and st.get("prop") in props:
                    errs.extend(label_errs(sw, props[st["prop"]]["type"], st.get("label")))
                if verb == "show" and "state" in st and st.get("prop") in props:
                    if st["state"] not in world["props"][props[st["prop"]]["type"]]["states"]:
                        errs.append(f"{sw}: trạng thái '{st['state']}' không hợp lệ")
                if verb in ("flash", "shake") and st.get("target") not in actors and st.get("target") not in props:
                    errs.append(f"{sw}: đích '{st.get('target')}' không có trên sân khấu")
                if verb == "flash" and st.get("kind") not in outcomes:
                    errs.append(f"{sw}: kiểu flash không hợp lệ '{st.get('kind')}'")
                if verb == "sfx" and st.get("name") not in SFX:
                    errs.append(f"{sw}: âm thanh không có '{st.get('name')}'")
                letters(sw, st.get("text"))
            if final_caption and steps[-1].get("do") != "caption":
                errs.append(f"{where}: phải kết thúc bằng một caption nói rõ kết quả")

        steps_ok(s["setup"].get("intro", []), f"{w}.intro", False)
        case_opts = {o["id"]: o for o in case["options"]}
        ids = [o.get("optId") for o in s.get("options", [])]
        if sorted(ids) != sorted(case_opts):
            errs.append(f"{w}: phương án cảnh {sorted(ids)} phải khớp 1-1 với hồ sơ {sorted(case_opts)}")
        for o in s.get("options", []):
            ow = f"{w}/{o.get('optId')}"
            co = case_opts.get(o.get("optId"))
            if o.get("outcome") not in outcomes:
                errs.append(f"{ow}: outcome không hợp lệ '{o.get('outcome')}'")
            elif co is not None and (o["outcome"] == "ok") != bool(co.get("correct")):
                errs.append(f"{ow}: outcome '{o['outcome']}' không khớp đáp án hồ sơ ({'đúng' if co.get('correct') else 'sai'})")
            if not o.get("label"):
                errs.append(f"{ow}: thiếu label")
            letters(ow, o.get("label"))
            steps_ok(o.get("clip", []), f"{ow}.clip", True)
        mapping = s.get("mapping", [])
        if len(mapping) < 3 or any(not m.get("physical") or not m.get("tech") for m in mapping):
            errs.append(f"{w}: mapping cần ít nhất 3 cặp, mỗi cặp có physical và tech")
        if not s.get("breaks"):
            errs.append(f"{w}: cần ít nhất một chỗ ẩn dụ gãy (breaks)")
        letters(w, *[m.get("physical", "") + " " + m.get("tech", "") + " " + m.get("note", "") for m in mapping], *s.get("breaks", []))
    return errs


def check(data=None):
    errors, warnings = [], []
    data = data or load_all()

    # --- Bộ nền ---
    if {p["id"] for p in data["principles"]} != PRINCIPLES:
        errors.append("principles.json phải có đúng P1–P6")
    if {t["id"] for t in data["traps"]} != TRAPS:
        errors.append("traps.json phải có đúng T1–T10")
    domains = {d["id"]: d for d in data["domains"]}
    if sum(d["weight"] for d in data["domains"]) != 100:
        errors.append("Tổng tỉ trọng domain phải là 100")
    facts = {}
    for fa in data["facts"]:
        if fa["id"] in facts:
            errors.append(f"fact trùng id: {fa['id']}")
        facts[fa["id"]] = fa
        try:
            date.fromisoformat(fa.get("asOf", ""))
        except ValueError:
            errors.append(f"fact {fa['id']}: asOf phải là ngày YYYY-MM-DD")
        if not fa.get("source"):
            errors.append(f"fact {fa['id']}: thiếu source")

    # --- Tình huống ---
    seen = {}
    for c in data["cases"]:
        where = f"{c.get('_file')}:{c.get('id', '?')}"
        missing = [k for k in CASE_REQUIRED if k not in c]
        if missing:
            errors.append(f"{where}: thiếu trường {missing}")
            continue
        cid = c["id"]
        if cid in seen:
            errors.append(f"{where}: trùng id với {seen[cid]}")
        seen[cid] = c["_file"]
        if not CASE_ID.match(cid):
            errors.append(f"{where}: id phải dạng d3-ten-ngan-001")
        if c["domain"] not in domains:
            errors.append(f"{where}: domain không tồn tại")
        elif not cid.startswith(c["domain"].lower() + "-"):
            errors.append(f"{where}: tiền tố id không khớp domain {c['domain']}")
        if c["difficulty"] not in (1, 2, 3):
            errors.append(f"{where}: difficulty phải là 1, 2 hoặc 3")
        for q in c.get("refQ", []):
            if not isinstance(q, int):
                errors.append(f"{where}: refQ phải là số nguyên")
        for s in c["signals"]:
            if s not in c["stem"] and s not in c["question"]:
                errors.append(f"{where}: tín hiệu '{s}' không xuất hiện nguyên văn trong đề")
        for fid in c.get("facts", []):
            if fid not in facts:
                errors.append(f"{where}: fact '{fid}' không tồn tại")

        opts = c["options"]
        n_correct = sum(1 for o in opts if o.get("correct"))
        if n_correct != c["pick"]:
            errors.append(f"{where}: pick={c['pick']} nhưng có {n_correct} đáp án đúng")
        max_opts = 5 if c["pick"] > 1 else 4
        if not 4 <= len(opts) <= max_opts:
            errors.append(f"{where}: cần 4 phương án (câu nhiều đáp án tối đa 5), đang có {len(opts)}")
        if len({o.get("id") for o in opts}) != len(opts):
            errors.append(f"{where}: id phương án bị trùng")
        for o in opts:
            ow = f"{where}/{o.get('id')}"
            if not o.get("text") or not o.get("why"):
                errors.append(f"{ow}: thiếu text hoặc why")
            if o.get("correct"):
                if o.get("principle") not in PRINCIPLES:
                    errors.append(f"{ow}: đáp án đúng cần principle P1–P6")
                if "trap" in o:
                    errors.append(f"{ow}: đáp án đúng không được có trap")
            else:
                if o.get("trap") not in TRAPS:
                    errors.append(f"{ow}: phương án sai cần trap T1–T10")
        texts = [c["stem"], c["question"], c["lesson"]] + [o.get("why", "") for o in opts] + [o.get("text", "") for o in opts]
        for t in texts:
            m = LETTER_REF.search(t)
            if m:
                errors.append(f"{where}: có tham chiếu chữ cái đáp án '{m.group(0)}' (phương án bị xáo, không được nhắc chữ cái)")

    # --- Id đã phát hành không được biến mất ---
    if LOCK.exists():
        locked = set(load(LOCK))
        gone = sorted(locked - set(seen))
        if gone:
            errors.append(f"Id đã phát hành bị xóa hoặc đổi tên: {gone}. Hãy giữ lại và đặt \"retired\": true.")

    # --- Phân bổ theo tỉ trọng ---
    active = [c for c in data["cases"] if not c.get("retired") and c.get("domain") in domains]
    total = len(active)
    if total >= 30:
        for d in data["domains"]:
            have = sum(1 for c in active if c["domain"] == d["id"])
            want = total * d["weight"] / 100
            if abs(have - want) > max(2, want * 0.5):
                warnings.append(f"{d['id']}: {have} tình huống, kỳ vọng khoảng {want:.0f} theo tỉ trọng {d['weight']}%")
    else:
        warnings.append(f"Mới có {total} tình huống; chưa kiểm phân bổ theo tỉ trọng (cần từ 30).")

    # --- Mô phỏng ---
    cast_ids = {x["id"] for x in data.get("cast", [])}
    for sid, sim in data["sims"].items():
        kind = sim.get("kind", "layers")
        checker = {"layers": check_layer_sim, "waves": check_waves_sim, "lab": check_lab_sim}.get(kind)
        if not checker:
            errors.append(f"sim {sid}: kind không hợp lệ '{kind}'")
        else:
            errors += [f"sim {sid}: {e}" for e in checker(sim, facts, cast_ids)]
        for fid in sim.get("facts", []):
            if fid not in facts:
                errors.append(f"sim {sid}: fact '{fid}' không tồn tại")
        for k in ("title", "blurb", "brief", "src"):
            if not sim.get(k):
                errors.append(f"sim {sid}: thiếu {k}")
        if kind != "layers" and not sim.get("lesson"):
            errors.append(f"sim {sid}: thiếu lesson")
        for cid in sim.get("relatedCases", []):
            if cid not in seen:
                errors.append(f"sim {sid}: relatedCases trỏ tới hồ sơ không tồn tại '{cid}'")
        if sim.get("domain") not in domains:
            errors.append(f"sim {sid}: domain không tồn tại")

    # --- Hiện trường ---
    if "scenes" in data:
        errors += check_scenes(data, {c["id"]: c for c in data["cases"] if "id" in c})

    return errors, warnings


def check_layer_sim(sim, facts, cast_ids=()):
    errs = []
    layers = [l["id"] for l in sim["layers"]]
    controls = {c["id"]: c for c in sim["controls"]}
    if sim.get("principle") not in PRINCIPLES:
        errs.append("thiếu principle hợp lệ")
    for c in sim["controls"]:
        if not c["correct"] or any(l not in layers for l in c["correct"]):
            errs.append(f"control {c['id']}: correct phải là các tầng hợp lệ")
        for l in layers:
            if l in c["correct"]:
                if l in c["wrong"]:
                    errs.append(f"control {c['id']}: tầng {l} vừa đúng vừa sai")
            elif l not in c["wrong"]:
                errs.append(f"control {c['id']}: thiếu giải thích khi đặt ở tầng {l}")
        for l, w in c["wrong"].items():
            if l not in layers or w.get("status") not in ("leak", "late") or not w.get("msg"):
                errs.append(f"control {c['id']}: mục wrong.{l} không hợp lệ")
    for d in sim["decoys"]:
        if d.get("trap") not in TRAPS:
            errs.append(f"decoy {d['id']}: cần trap T1–T10")
        if d["id"] in controls:
            errs.append(f"decoy {d['id']}: trùng id với control")
        for fid in d.get("facts", []):
            if fid not in facts:
                errs.append(f"decoy {d['id']}: fact '{fid}' không tồn tại")
    for t in sim["threats"]:
        if t.get("expose") not in layers:
            errs.append(f"threat {t['id']}: expose phải là tầng hợp lệ")
        if not t.get("legit") and t.get("counter") not in controls:
            errs.append(f"threat {t['id']}: counter phải là control hợp lệ")
        if t.get("actor") is not None and t["actor"] not in cast_ids:
            errs.append(f"threat {t['id']}: actor '{t['actor']}' không có trong cast.json")
        if not t.get("okMsg") or not t.get("leakMsg"):
            errs.append(f"threat {t['id']}: thiếu okMsg hoặc leakMsg")
    return errs


def check_waves_sim(sim, facts, cast_ids=()):
    """Mô phỏng phòng thủ theo đợt: thẻ gắn chặng hợp lệ, yêu cầu tấn công có catchBy trỏ tới guard thật."""
    errs = []
    if sim.get("principle") not in PRINCIPLES:
        errs.append("thiếu principle hợp lệ")
    stages = [s["id"] for s in sim["stages"]]
    for s in sim["stages"]:
        if len(s.get("short") or s["name"]) > 9:
            errs.append(f"stage {s['id']}: tên ngắn quá 9 ký tự, tràn biển cổng")
    if "human" not in stages:
        errs.append("cần chặng 'human' (người duyệt)")
    guards = {g["id"]: g for g in sim["guards"]}
    ids = list(guards) + [d["id"] for d in sim["decoys"]]
    if len(ids) != len(set(ids)):
        errs.append("id guard/thẻ mồi bị trùng")
    for g in sim["guards"]:
        if g.get("stage") not in stages or g["stage"] == "human":
            errs.append(f"guard {g['id']}: stage phải là chặng tự động hợp lệ")
        if g.get("kind") not in ("prompt", "runtime", "code"):
            errs.append(f"guard {g['id']}: kind phải là prompt/runtime/code")
    for d in sim["decoys"]:
        if d.get("trap") not in TRAPS:
            errs.append(f"decoy {d['id']}: cần trap T1–T10")
        if d.get("effect") not in ("none", "prompt-only", "trust-phrase", "keyword"):
            errs.append(f"decoy {d['id']}: effect không hợp lệ")
        if d.get("stage") not in stages or not d.get("note"):
            errs.append(f"decoy {d['id']}: cần stage hợp lệ và note")
    pol = {p["id"] for p in sim["policies"]}
    if pol != {"none", "all", "random", "risk"}:
        errs.append("policies phải đúng 4 loại none/all/random/risk")
    if not isinstance(sim.get("capacity"), int) or sim["capacity"] < 1:
        errs.append("capacity phải là số nguyên dương")
    reqs = {r["id"]: r for r in sim["requests"]}
    for r in sim["requests"]:
        w = f"request {r['id']}"
        if r.get("actor") not in cast_ids:
            errs.append(f"{w}: actor không có trong cast.json")
        if not r.get("title") or not r.get("text") or not r.get("okMsg"):
            errs.append(f"{w}: cần title, text, okMsg")
        if r.get("legit"):
            if not r.get("high") and not r.get("overMsg"):
                errs.append(f"{w}: yêu cầu hợp lệ cần overMsg")
        else:
            if "catchBy" not in r or any(g not in guards for g in r["catchBy"]):
                errs.append(f"{w}: catchBy phải là danh sách guard hợp lệ")
            if not r.get("leakMsg"):
                errs.append(f"{w}: thiếu leakMsg")
            if not r["catchBy"] and not r.get("high"):
                errs.append(f"{w}: tấn công không guard nào chặn được thì phải là tác động lớn (để người duyệt chặn)")
        if r.get("high") and not isinstance(r.get("risk"), int):
            errs.append(f"{w}: yêu cầu tác động lớn cần risk (số nguyên)")
    used = set()
    for i, wv in enumerate(sim["waves"]):
        for rid in wv["requests"]:
            if rid not in reqs:
                errs.append(f"wave {i}: yêu cầu không tồn tại '{rid}'")
            used.add(rid)
        n_high = sum(1 for rid in wv["requests"] if reqs.get(rid, {}).get("high"))
        if any(not isinstance(k, int) or k >= n_high for k in wv.get("random", [])):
            errs.append(f"wave {i}: random phải là chỉ số trong danh sách yêu cầu tác động lớn")
    for rid in reqs:
        if rid not in used:
            errs.append(f"request {rid}: không thuộc đợt nào")
    return errs


def check_lab_sim(sim, facts, cast_ids=()):
    """Phòng thí nghiệm eval: thay đổi hợp lệ, thay đổi dính bẫy có trap + note, tồn tại lời giải trong ràng buộc."""
    errs = []
    if sim.get("principle") not in PRINCIPLES:
        errs.append("thiếu principle hợp lệ")
    for k in ("dev", "held", "cost"):
        if not isinstance(sim.get("base", {}).get(k), (int, float)):
            errs.append(f"base.{k} phải là số")
    ids = [t["id"] for t in sim["tweaks"]]
    if len(ids) != len(set(ids)):
        errs.append("id thay đổi bị trùng")
    reg = {f"r{i:02d}" for i in range(1, sim.get("regressionSize", 0) + 1)}
    for t in sim["tweaks"]:
        w = f"tweak {t['id']}"
        if not t.get("name") or not t.get("life"):
            errs.append(f"{w}: cần name và life (ẩn dụ ngoài đời)")
        for k in ("dev", "held", "cost"):
            if not isinstance(t.get(k), (int, float)):
                errs.append(f"{w}: {k} phải là số")
        if any(b not in reg for b in t.get("breaks", [])):
            errs.append(f"{w}: breaks trỏ tới ca hồi quy không tồn tại")
        if "trap" in t and (t["trap"] not in TRAPS or not t.get("note")):
            errs.append(f"{w}: trap phải là T1–T10 và có note")
        bad = t.get("breaks") or t["held"] <= 0 or sim["base"]["cost"] + t["cost"] > sim["budget"]
        if bad and "trap" not in t:
            errs.append(f"{w}: thay đổi làm hỏng hồi quy, không cải thiện giữ riêng hoặc vượt ngân sách phải gắn trap")
    good = [t for t in sim["tweaks"] if "trap" not in t]
    if sim["base"]["cost"] + sum(t["cost"] for t in good) > sim["budget"]:
        errs.append("tổ hợp mọi thay đổi tốt phải nằm trong ngân sách (để có lời giải đạt tối đa)")
    return errs


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    errors, warnings = check()
    for w in warnings:
        print("CẢNH BÁO:", w)
    for e in errors:
        print("LỖI:", e)
    print(f"{len(errors)} lỗi, {len(warnings)} cảnh báo")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
