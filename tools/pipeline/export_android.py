#!/usr/bin/env python3
"""Arte, notas e som do APK, a partir de shared/ e web/ (feitos por export_web.py): export_android.py PASTA"""
import hashlib
import json
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import ROOT, run                       # noqa: E402

BUNDLE = {"na-gruta-do-rei-da-montanha"}          # vai no APK; as que não couberem nos 2 MB são baixadas ao tocar
# O que só o PS1 desenha: o painel dele, a barraca do Seu Zé (fogo verde, violas e chapéus à venda) e as sobras. Aqui o lugar vai vazio
ONLY_PS1 = ("SIGN", "METER", "ROTULO", "BICA", "GUITAR", "VIOLA", "OSSO", "HAT_CARTOLA", "HAT_COROA", "POW_SACI", "POW_DOBRO", "CONTO", "FRET", "GEM_SP",
            *(f"BONFIRE_GR{i}" for i in range(6)), *(f"FLAME_RX{i}" for i in range(8)))
WEB, SHARED = ROOT / "web", ROOT / "shared"


def ogg(job):
    src, dst, opts = job
    if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
        run(["ffmpeg", "-v", "error", "-y", "-i", src, "-map_metadata", "-1", "-fflags", "+bitexact", "-c:a", "libvorbis", *opts, dst])


def hud(a):
    """Peças da HUD pela metade, uma a uma, para a cor da vizinha não entrar na beirada."""
    o = json.loads((WEB / "assets/hud.json").read_text())
    sheet = Image.open(WEB / "assets/hud.webp").convert("RGBA")
    out, x, y, row, pos = Image.new("RGBA", (1024, 2048)), 0, 0, 0, {}
    for n, (l, t, w, h) in o["pos"].items():
        w2, h2 = round(w / 2), round(h / 2)
        if x + w2 > out.width:
            x, y, row = 0, y + row + 2, 0
        out.paste(sheet.crop((l, t, l + w, t + h)).convert("RGBa").resize((w2, h2), Image.Resampling.LANCZOS).convert("RGBA"), (x, y))
        pos[n] = [x, y, w2, h2]
        x, row = x + w2 + 2, max(row, h2)
    out.crop((0, 0, out.width, y + row)).save(a / "hud.webp", quality=74, alpha_quality=88, method=6)
    (a / "hud.json").write_text(json.dumps(o | {"k": o["k"] / 2, "s": o["s"] / 2, "pos": pos}, separators=(",", ":")))


def paper(hd, to):
    """O papel e a moldura dos menus, para a página da câmera: a mesma conta de frame, em web/js/art.js."""
    sheet, b, m = Image.open(WEB / "assets/hd.webp").convert("RGBA"), 48, 256
    cut = lambda n: sheet.crop((hd["pos"][n][0], hd["pos"][n][1], hd["pos"][n][0] + hd["pos"][n][2], hd["pos"][n][1] + hd["pos"][n][3]))
    cut("PAPER").convert("RGB").resize((280, 448), Image.Resampling.LANCZOS).save(to / "papel.webp", quality=60, method=6)
    c = Image.new("RGBA", (m + 2 * b, m + 2 * b))
    for at in (0, b + m):
        c.paste(cut("BORDER_V").resize((b, m)), (at, b))
        c.paste(cut("BORDER_H").resize((m, b)), (b, at))
    for x in (0, b + m):
        for y in (0, b + m):
            c.paste(cut("CORNER").resize((b, b)), (x, y))
    c.resize((round((m + 2 * b) * 0.625), m + 2 * b), Image.Resampling.LANCZOS).save(to / "borda.webp", quality=70, method=6)


def main(out):
    a = out / "assets"
    for d in (out / "gen/br/guitarrero", a / "songs", a / "sfx", a / "charts", out / "res/drawable-nodpi"):
        d.mkdir(parents=True, exist_ok=True)
    # Os desenhos em alta da web pela metade: o dobro dos pontos do disco, para uma tela de até 720 linhas
    hd = json.loads((WEB / "assets/hd.json").read_text())
    atlas = Image.open(WEB / "assets/hd.webp").convert("RGBA")
    atlas = atlas.convert("RGBa").resize((hd["w"] // 2, hd["h"] // 2), Image.Resampling.BOX).convert("RGBA")
    for n in ONLY_PS1:
        x, y, w, h = [v // 2 for v in hd["pos"][n]]
        atlas.paste((0, 0, 0, 0), (x, y, x + w, y + h))
    # O polegar da apresentação, deitado, no lugar que era da viola do Seu Zé
    thumb = Image.open(WEB / "assets/polegar.webp").convert("RGBa").rotate(-90, expand=True).resize((165, 84), Image.Resampling.LANCZOS).convert("RGBA")
    tx, ty = [v // 2 for v in hd["pos"]["VIOLA"][:2]]
    atlas.paste(thumb, (tx + 2, ty + 2))
    atlas.save(a / "atlas.webp", quality=80, alpha_quality=88, method=6)
    pos = {n: [v // 2 for v in r] for n, r in hd["pos"].items()} | {"THUMB": [tx + 2, ty + 2, *thumb.size]}
    (a / "atlas.json").write_text(json.dumps({"w": hd["w"] // 2, "h": hd["h"] // 2, "ids": hd["ids"], "pos": pos}, separators=(",", ":")))
    hud(a)
    faces = Image.open(WEB / "assets/retratos.webp").convert("RGBA")
    faces.resize((faces.width * 3 // 4, faces.height * 3 // 4), Image.Resampling.LANCZOS).save(a / "retratos.webp", quality=74, alpha_quality=60, method=6)
    amps = Image.open(WEB / "assets/amps.webp").convert("RGBA")
    amps.resize((amps.width * 3 // 5, amps.height * 3 // 5), Image.Resampling.LANCZOS).save(a / "amps.webp", quality=58, alpha_quality=70, method=6)
    stomps = Image.open(WEB / "assets/pedais.webp").convert("RGBA")
    stomps.resize((stomps.width // 2, stomps.height // 2), Image.Resampling.LANCZOS).save(a / "pedais.webp", quality=58, alpha_quality=70, method=6)
    Image.open(WEB / "assets/luas.webp").resize((1600, 160), Image.Resampling.LANCZOS).save(a / "luas.webp", quality=70, alpha_quality=70, method=6)
    Image.open(WEB / "assets/bateria.webp").resize((960, 768), Image.Resampling.LANCZOS).save(a / "bateria.webp", quality=80, alpha_quality=80, method=6)
    shutil.copy(WEB / "assets/moldura.webp", a)
    art = Image.open(WEB / "assets/opcoes.webp")
    art.resize((art.width * 3 // 4, art.height * 3 // 4), Image.Resampling.LANCZOS).save(a / "opcoes.webp", quality=72, method=6)
    keeps = Image.open(WEB / "assets/vida.webp").convert("RGBA")
    keeps.resize((keeps.width * 3 // 4, keeps.height * 3 // 4), Image.Resampling.LANCZOS).save(a / "vida.webp", quality=74, alpha_quality=70, method=6)
    run([sys.executable, ROOT / "tools/wasm2java.py", WEB / "assets/cena.wasm", out / "gen/br/guitarrero/Cena.java", "br.guitarrero"])
    (out / "gen/br/guitarrero/Cena.bin").replace(a / "cena.bin")
    run([sys.executable, ROOT / "tools/wasm2java.py", WEB / "assets/oficina/simples.wasm", out / "gen/br/guitarrero/Tinta.java", "br.guitarrero", "solta"])      # quem pinta os botões
    (out / "gen/br/guitarrero/Tinta.bin").replace(a / "tinta.bin")
    far = [WEB / "assets/feira.webp", WEB / "assets/encruzilhada.webp", *sorted((WEB / "assets/oficina").glob("*.webp"))]      # o que só serve a quem escolhe: a Feira, a Encruzilhada e os botões da Oficina, 2 MB, baixado na primeira vez (Nets.java)
    commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()       # de onde o aplicativo baixa quando o site já tem outra versão
    (a / "arquivos.json").write_text(json.dumps({"commit": commit} | {str(f.relative_to(WEB / "assets")): {"size": f.stat().st_size, "sha": hashlib.sha256(f.read_bytes()).hexdigest()} for f in far}))
    for f in ("GermaniaOne-Regular.ttf", "Sancreek-Regular.ttf"):
        shutil.copy(WEB / "assets" / f, a)
    shutil.copy(ROOT / "android/isrg-root-x1.pem", a)
    shutil.copy(SHARED / "catalog.json", a)
    for f in ("ps1.pak", "TEX.PAK"):                # o jogo do PS1 e a arte dele, para montar o disco (Burn.java)
        shutil.copy(WEB / "assets" / f, a)
    for f in ("server.json", "phrases.json", "nomes.json", "apresenta.json", "vida.json", "pedais.json", "oficina.json", "quintal.json", "treino.json", "causo.json", "causo-bonecos.json", "causo-arquivos.json"):
        shutil.copy(SHARED / f, a)
    shutil.copytree(ROOT / "android/voz", a / "voz", dirs_exist_ok=True)       # página da ligação direta, com os mesmos rtc.js, filters.js e share.js da web
    for f in ("rtc.js", "filters.js", "share.js"):
        shutil.copy(WEB / "js" / f, a / "voz")
    shutil.copytree(ROOT / "android/ouvido", a / "ouvido", dirs_exist_ok=True)   # página que separa os instrumentos; as redes, de 6 MB cada, o aplicativo baixa quando precisa (Nets.java)
    for f in ("band", "band-worker", "lift", "separa", "ear", "cifra", "cura", "riff", "ear-fit", "moves", "moves-fit", "transcribe", "harmony"):
        shutil.copy(WEB / "js" / f"{f}.js", a / "ouvido")
    for f in ("motor.wasm", "rapido.wasm", "redes.json"):
        shutil.copy(WEB / "assets/ouvido" / f, a / "ouvido")
    shutil.copytree(ROOT / "android/mao", a / "mao", dirs_exist_ok=True)       # página que lê a mão pela câmera; as redes o aplicativo baixa na primeira vez (Nets.java)
    for f in ("camera", "eye", "hands", "air", "arm", "armview", "libras", "escola", "maos", "hand-worker", "olho", "laudo"):
        shutil.copy(WEB / "js" / f"{f}.js", a / "mao")
    (a / "mao/base.css").write_text((WEB / "css/style.css").read_text().split("/* Até aqui, vai também na página da câmera do Android")[0])      # papel, letra e botões, os mesmos da web
    shutil.copy(WEB / "css/mao.css", a / "mao/maos.css")
    paper(hd, a / "mao")
    for f in ("olho.wasm", "olho-rapido.wasm", "arquivos.json", "sinais.webp", "LICENCA.txt"):
        shutil.copy(WEB / "assets/mao" / f, a / "mao")
    shutil.rmtree(a / "charts")                    # sobra de quando a lista era outra
    shutil.copytree(SHARED / "charts", a / "charts", dirs_exist_ok=True)
    for f in (a / "songs").glob("*.ogg"):
        if f.stem not in BUNDLE:
            f.unlink()
    jobs = [(WEB / "songs" / f"{s}.mp3", a / "songs" / f"{s}.ogg", ["-b:a", "64k"]) for s in sorted(BUNDLE)]
    quiet = {"ambience": "16000", "coruja": "16000", "angola": "16000", "fogueira": "22050"}             # a noite do menu toca baixinho e sem agudo: vai mais leve
    jobs += [(WEB / f"assets/{n}.mp3", a / f"sfx/{n}.ogg", ["-ac", "1", "-ar", rate, "-q:a", "0"]) for n, rate in quiet.items()]
    # O resto em Opus, metade do tamanho com o mesmo som. O SoundPool guarda até 1 MB aberto: em estéreo, uns 5,4 s; por isso cem e o uivo dos fogos da garrafa acabam um pouco antes, já quase mudos
    say = lambda rate, ch, *more: ["-c:a", "libopus", "-ar", "48000", "-b:a", rate, "-ac", ch, *more]
    jobs += [(f, a / "sfx" / f"{f.stem}.ogg", say("14k" if "-" in f.stem else "24k", "1")) for f in sorted((WEB / "assets/gritos").glob("*.mp3"))]
    jobs += [(WEB / f"assets/{n}.mp3", a / f"sfx/{n}.ogg", say(rate, ch)) for n, rate, ch in (*((n, "24k", "1") for n in ("taca", "taca-saci", "taca-et", "taca-lobisomem")), ("alavanca", "28k", "1"), ("volta", "28k", "1"), ("gameover", "28k", "1"), ("snap", "28k", "1"), ("wrong", "28k", "1"), ("fim", "40k", "2"), ("uivo", "32k", "2"))]
    jobs += [(WEB / "assets/cem.mp3", a / "sfx/cem.ogg", say("40k", "2", "-t", "5.4", "-af", "afade=t=out:st=5.1:d=0.3"))]
    jobs += [(WEB / f"assets/{n}.mp3", a / f"sfx/{n}.ogg", say("32k", "2", "-t", "5.3", "-af", "afade=t=out:st=4.3:d=1")) for n in ("azul", "roxo")]
    jobs += [(f, a / "sfx" / f"nav-{f.stem}.ogg", say("32k", "2")) for f in sorted((WEB / "assets/nav").glob("*.mp3"))]      # os sons do menu
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(ogg, jobs))
    icon = Image.open(ROOT / "assets/raw/icone.png").convert("RGB").resize((192, 192), Image.Resampling.LANCZOS)      # a turma: tools/icon.py
    icon.quantize(128, dither=Image.Dither.FLOYDSTEINBERG).save(out / "res/drawable-nodpi/icon.png", optimize=True)


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
