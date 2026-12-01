"""Ghép src/ thành một file CCAP_Game.html tự chứa.

Chạy: py build.py
- Kiểm dữ liệu trước (tools/check_data.py); có lỗi thì dừng, không ghi file.
- Sau khi build thành công, ghi các id tình huống vào tools/ids_lock.json
  để lần sau phát hiện id đã phát hành bị xóa hoặc đổi tên.
"""
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "CCAP_Game.html"
sys.path.insert(0, str(ROOT / "tools"))
import check_data  # noqa: E402

# Thứ tự nạp JS: core trước, app cuối.
JS_ORDER = [
    "engine/core.js",
    "engine/store.js",
    "engine/fx.js",
    "ui/art.js",
    "scenes/props.js",
    "scenes/actors.js",
    "scenes/stage.js",
    "modes/cases.js",
    "modes/scene.js",
    "sims/layers.js",
    "sims/waves.js",
    "sims/lab.js",
    "sims/hub.js",
    "ui/views.js",
    "ui/map.js",
    "ui/app.js",
]


def read(rel):
    return (SRC / rel).read_text(encoding="utf-8")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    data = check_data.load_all()
    errors, warnings = check_data.check(data)
    for w in warnings:
        print("CẢNH BÁO:", w)
    if errors:
        for e in errors:
            print("LỖI:", e)
        print(f"Build dừng: {len(errors)} lỗi dữ liệu.")
        return 1

    # Kiểm mọi file JS trong src/ đều có trong JS_ORDER, tránh quên nạp file mới.
    all_js = {p.relative_to(SRC).as_posix() for p in SRC.rglob("*.js")}
    missing = sorted(all_js - set(JS_ORDER))
    if missing:
        print("LỖI: file JS chưa có trong JS_ORDER của build.py:", missing)
        return 1

    for c in data["cases"]:
        c.pop("_file", None)
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("</", "<\\/")  # không để chuỗi dữ liệu đóng thẻ <script>

    js = "\n\n".join(f"// ===== {rel} =====\n" + read(rel) for rel in JS_ORDER)
    if "</script" in js.lower():
        print("LỖI: mã JS chứa chuỗi </script, sẽ làm vỡ file HTML.")
        return 1

    build_id = datetime.now().strftime("%Y-%m-%d %H:%M")
    html = read("index.html")
    for ph, val in (("/*__CSS__*/", read("styles.css")), ("/*__DATA__*/", payload), ("/*__JS__*/", js), ("/*__BUILD__*/", build_id)):
        if ph not in html:
            print(f"LỖI: template thiếu chỗ giữ {ph}")
            return 1
        html = html.replace(ph, val)
    OUT.write_text(html, encoding="utf-8")

    ids = sorted({c["id"] for c in data["cases"]} | set(json.loads(check_data.LOCK.read_text(encoding="utf-8")) if check_data.LOCK.exists() else []))
    check_data.LOCK.write_text(json.dumps(ids, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    n_active = sum(1 for c in data["cases"] if not c.get("retired"))
    print(f"Đã ghi {OUT.name}: {OUT.stat().st_size // 1024} KB, {n_active} hồ sơ, {len(data['sims'])} mô phỏng, build {build_id}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
