#!/usr/bin/env python3
"""Letras: baker com um LRCLIB de mentira, cache, formato .PSXLYRIC e leitura igual à da web.

  lyrics_test.py pasta_das_musicas pasta_de_saida
"""
import json
import os
import random
import shutil
import struct
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
SONGS, OUT = Path(sys.argv[1]), Path(sys.argv[2])
LRC = "[00:05.00]Verso d'água do sertão\n[00:09.5]Um verso bem comprido, feito só pra passar das quarenta e quatro letras\n[00:15.00]\n"
REPLY, ASKED = {}, []


class Fake(BaseHTTPRequestHandler):
    def do_GET(self):
        u = urlparse(self.path)
        ASKED.append((u.path, {k: v[0] for k, v in parse_qs(u.query).items()}, self.headers["User-Agent"]))
        code, body = REPLY.get(u.path, (404, {"code": 404}))
        self.send_response(code)
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
threading.Thread(target=srv.serve_forever, daemon=True).start()
os.environ |= {"LRCLIB_URL": f"http://127.0.0.1:{srv.server_port}", "LYRICS": "on", "no_proxy": "*"}
sys.path.insert(0, str(ROOT / "tools"))
import chart                                      # noqa: E402
from pipeline import lyrics_baker as lb           # noqa: E402


def song(name):
    d = OUT / name
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    shutil.copy(next(SONGS.glob("Frevo*/notes.chart")), d)
    (d / "song.wav").write_bytes(b"")
    return d


def find(d, title="Nome (Ao Vivo)", net=True):
    return lb.find([d / "song.wav"], chart.parse(d / "notes.chart", 0, 3000), "Zé & Cia", title, 100, 3000, net=net)


def hit(**kw):
    return {"trackName": "nome", "artistName": "Ze & CIA", "duration": 101, "syncedLyrics": LRC} | kw


def online():
    d = song("rede")
    REPLY["/api/get"] = (200, hit())
    lines, src = find(d)
    assert src == "LRCLIB" and lines[0] == (8000, 12000, "Verso d'água do sertão") and lines[1][1] == 18000, lines
    path, q, agent = ASKED[-1]
    assert q == {"artist_name": "Zé & Cia", "track_name": "Nome (Ao Vivo)", "duration": "100"} and "uitarr" not in agent
    n = len(ASKED)
    (d / "lyrics.lrc").write_text(LRC.replace("Verso", "Canto"), encoding="utf-8")          # corrigido à mão
    assert find(d)[0][0][2].startswith("Canto") and len(ASKED) == n, "o cache editado não foi usado"
    REPLY["/api/get"] = (200, hit(duration=140))                                           # outra gravação
    REPLY["/api/search"] = (200, [hit(artistName="Outro"), hit(syncedLyrics=None), hit(duration=104, syncedLyrics="[00:01.00]Achado")])
    assert find(song("busca"))[0][0][2] == "Achado"
    REPLY.clear()
    d = song("sem")
    assert find(d) == ([], "") and "[re:" in (d / "lyrics.lrc").read_text()
    n = len(ASKED)
    assert find(d) == ([], "") and len(ASKED) == n, "perguntou de novo o que já sabia"
    assert find(song("offline"), net=False) == ([], "") and len(ASKED) == n
    REPLY["/api/get"] = (500, {})
    d = song("caiu")
    assert find(d) == ([], "") and not (d / "lyrics.lrc").exists() and lb._down, "queda da rede virou 'sem letra'"
    return "LRCLIB, busca reserva, cache editável, sem letra e sem rede"


def events():
    d = song("eventos")
    p = d / "notes.chart"
    ev = '[Events]\n{\n' + "".join(f'  {t} = E "{e}"\n' for t, e in [
        (768, "section Verso"), (768, "phrase_start"), (768, "lyric Fo-"), (864, "lyric go"), (960, "lyric +"), (1056, "lyric a=ce-"), (1152, "lyric so#"), (1344, "phrase_end"),
        (1536, "phrase_start"), (1536, "lyric <i>São</i>"), (1632, "lyric João"), (1920, "phrase_end")]) + "}\n"
    p.write_text(chart.read_text(p) + ev, encoding="utf-8")
    lines, src = find(d, net=False)
    assert src == "notes.chart" and [x[2] for x in lines] == ["Fogo a-ceso", "São João"], lines
    assert lines[0][0] >= 3000 and lines[0][1] <= lines[1][0]
    return "eventos do notes.chart viram versos"


def binary():
    blob = lb.bake(lb.parse_lrc(LRC, 3000))
    n, = struct.unpack_from("<H", blob)
    rows = lb.unpack(blob)
    assert len(blob) == 2 + n * 56 and n == len(rows) == 3
    assert rows[0] == (8000, 12000, "Verso d'agua do sertao") and all(len(s) <= 44 for _, _, s in rows)
    assert rows[1][1] == rows[2][0] and rows[2][1] == 18000 and abs((rows[1][1] - rows[1][0]) - 2750) < 400, rows
    assert lb.ascii_only("Çedilha “ção” – ÀÉÎÕÜ ñ… 日本") == 'Cedilha "cao" - AEIOU n...'
    big = lb.bake([(i * 1000, i * 1000 + 900, "la") for i in range(400)], "comprida")
    assert len(big) <= 8192 and len(lb.unpack(big)) == lb.MAX_LINES
    return "ASCII, 44 letras, tempo dividido, 8 KB"


def same_as_web():
    rnd, cases = random.Random(3), ["", "[offset:+250]\r\n[00:01.5][00:04.25] Dois <00:02.00>tempos \r\n[00:03]x\r\nlixo", LRC]
    for _ in range(60):
        rows = [f"[{rnd.randrange(3):02d}:{rnd.randrange(60):02d}.{rnd.randrange(100):02d}]" + " ".join("çaãeio"[:rnd.randrange(1, 7)] * rnd.choice((1, 1, 2, 9)) for _ in range(rnd.randrange(24)))
                for _ in range(rnd.randrange(1, 30))]
        cases.append("\n".join(rows))
    js = "import{parseLrc,cut}from'./web/js/lyrics.js';let s='';for await(const c of process.stdin)s+=c;console.log(JSON.stringify(JSON.parse(s).map(t=>cut(parseLrc(t,2000)))))"
    r = subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(cases), capture_output=True, text=True, cwd=ROOT, check=True)
    for t, web in zip(cases, json.loads(r.stdout)):
        mine = [list(x) for x in lb.cut(lb.parse_lrc(t, 2000))]
        assert mine == web, f"{t!r}\n{mine}\n{web}"
    (OUT / "casos.json").write_text(json.dumps([{"lrc": t, "want": w} for t, w in zip(cases, json.loads(r.stdout))]))
    return f"{len(cases)} letras lidas igual em Python e na web"


OUT.mkdir(parents=True, exist_ok=True)
bad = 0
for f in (binary, events, online, same_as_web):
    try:
        print(f"  ok  {f()}")
    except Exception as e:                        # noqa: BLE001
        bad = 1
        print(f"  FALHOU {f.__name__}: {type(e).__name__} {e}")
sys.exit(bad)
