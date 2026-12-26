#!/usr/bin/env python3
"""Arte, notas e som do APK, a partir de shared/ e web/ (feitos por export_web.py): export_android.py PASTA"""
import json
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import ROOT, run                       # noqa: E402

BUNDLE = {"na-gruta-do-rei-da-montanha"}          # vai no APK; as que não couberem nos 2 MB são baixadas ao tocar
WEB, SHARED = ROOT / "web", ROOT / "shared"


def ogg(job):
    src, dst, opts = job
    if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
        run(["ffmpeg", "-v", "error", "-y", "-i", src, "-map_metadata", "-1", "-fflags", "+bitexact", "-c:a", "libvorbis", *opts, dst])


def main(out):
    a = out / "assets"
    for d in (out / "gen/br/guitarrero", a / "songs", a / "sfx", a / "charts", out / "res/drawable-nodpi"):
        d.mkdir(parents=True, exist_ok=True)
    # Os desenhos em alta da web pela metade: o dobro dos pontos do disco, para uma tela de até 720 linhas
    hd = json.loads((WEB / "assets/hd.json").read_text())
    atlas = Image.open(WEB / "assets/hd.webp").convert("RGBA")
    atlas = atlas.convert("RGBa").resize((hd["w"] // 2, hd["h"] // 2), Image.Resampling.BOX).convert("RGBA")
    atlas.save(a / "atlas.webp", quality=84, alpha_quality=88, method=6)
    pos = {n: [v // 2 for v in r] for n, r in hd["pos"].items()}
    (a / "atlas.json").write_text(json.dumps({"w": hd["w"] // 2, "h": hd["h"] // 2, "ids": hd["ids"], "pos": pos}, separators=(",", ":")))
    Image.open(WEB / "assets/turma.webp").resize((320, 416), Image.Resampling.LANCZOS).save(a / "turma.webp", quality=80, method=6)
    faces = Image.open(WEB / "assets/retratos.webp").convert("RGBA")
    faces.resize((faces.width * 3 // 4, faces.height * 3 // 4), Image.Resampling.LANCZOS).save(a / "retratos.webp", quality=74, alpha_quality=60, method=6)
    run([sys.executable, ROOT / "tools/wasm2java.py", WEB / "assets/cena.wasm", out / "gen/br/guitarrero/Cena.java", "br.guitarrero"])
    (out / "gen/br/guitarrero/Cena.bin").replace(a / "cena.bin")
    for f in ("GermaniaOne-Regular.ttf", "Sancreek-Regular.ttf"):
        shutil.copy(WEB / "assets" / f, a)
    shutil.copy(ROOT / "android/isrg-root-x1.pem", a)
    shutil.copy(SHARED / "catalog.json", a)
    for f in ("server.json", "phrases.json", "menus.json", "nomes.json"):
        shutil.copy(SHARED / f, a)
    shutil.copytree(ROOT / "android/voz", a / "voz", dirs_exist_ok=True)       # página da ligação direta, com os mesmos rtc.js e filters.js da web
    for f in ("rtc.js", "filters.js"):
        shutil.copy(WEB / "js" / f, a / "voz")
    shutil.rmtree(a / "charts")                    # sobra de quando a lista era outra
    shutil.copytree(SHARED / "charts", a / "charts", dirs_exist_ok=True)
    for f in (a / "songs").glob("*.ogg"):
        if f.stem not in BUNDLE:
            f.unlink()
    jobs = [(WEB / "songs" / f"{s}.mp3", a / "songs" / f"{s}.ogg", ["-b:a", "64k"]) for s in sorted(BUNDLE)]
    jobs += [(WEB / "assets" / f"{n}.mp3", a / "sfx" / f"{n}.ogg", ["-ac", "2" if n == "starpower" else "1", "-ar", "32000", "-q:a", "1"]) for n in ("miss", "miss2", "go", "ambience", "starpower", "gameover")]
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(ogg, jobs))
    icon = Image.open(ROOT / "assets/raw/icone.png").convert("RGB").resize((192, 192), Image.Resampling.LANCZOS)      # a turma: tools/icon.py
    icon.quantize(128, dither=Image.Dither.FLOYDSTEINBERG).save(out / "res/drawable-nodpi/icon.png", optimize=True)


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
