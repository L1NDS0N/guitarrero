"""Amostra "O dono da serra": python filme.py saida largura altura amostras passo ini fim [borda]  (quadros a 24 por segundo)"""
import sys, time, os
from cenario import *
from scipy.interpolate import PchipInterpolator as P_
FPS = 24
CORTE, CHEGA, FIM = 10.0, 30.0, 41.6
CRAC = 18.9
UIVO = 5.6
# ------------------------------------------------------------ a câmera
yk = P_([10, 11.6, 13.2, 14.8, 16.4, 17.9, CRAC, CRAC + 1.75, 22.4, 25.4, 27.6, 30], [-161, -154.5, -141, -123, -102, -82, -72.4, -71.9, -56, -21, -4.5, 5.4])
def pos(t):
    y = float(yk(t)); chao = float(altura(trilha(y), y))
    zz = float(P_([-161, -154, -147, -141, -132, -122, -102, -84, -72, -20, -3, 5.4], [49.4, 49.0, 48., 45.4, chaoz(-132) + 9, chaoz(-122) + 7.5, chaoz(-102) + 5.6, chaoz(-84) + 3.4, chaoz(-72) + 2.4, chaoz(-20) + 2.4, 3.0, 3.4])(y)) if y < -72 or y > -20 else chao + 2.4
    x = float(P_([-161, -152, -141, -128, -112], [4.4, 5.6, 5.4, 4.2, float(trilha(-112))])(y)) if y < -112 else float(trilha(y))
    if y > -14: k = float(suave(-14, 5.4, y)); x = x * (1 - k) - 5.6 * k
    return np.array([x, y, zz])
chaoz = lambda y: float(altura(trilha(y), y))
def quadro(t):
    """Onde a câmera está, para onde olha, o rolo e a lente, no segundo t."""
    if t < CORTE:                                                  # da mata até o alto da gruta, com a lua atrás do bicho
        k = float(suave(0, 1, t / CORTE)); k = .85 * k + .15 * t / CORTE
        d = 58 * (1 - k) + 12.8 * k; mira = 43.4 + 1.6 * k
        de = np.array([.25 * d + .9 * (1 - k) - .5 * k, -149 + d, 44.6 + 1.2 * k - .20 * d]); de[0] += .12 * math.sin(t * .9); de[2] += .08 * math.sin(t * 1.3)
        return de, np.array([.5 * k, -149, mira + .2]), .6 * math.sin(t * .5), 28
    if t < CHEGA:
        p = pos(t); q = pos(min(CHEGA, t + 1.0))
        a = float(suave(12.4, 16., t)); alvo = q + (q - p) * .6 + [0, 0, -.2]
        longe = np.array([0., -20., 6.]); alvo = longe * (1 - a) + alvo * a if t < 16 else alvo
        k = .8 * float(suave(CRAC - .32, CRAC - .02, t) * suave(CRAC + 2.7, CRAC + 2.1, t)); alvo = alvo * (1 - k) + np.array([float(trilha(-60)), -60, chaoz(-60) + 1.9]) * k
        k = float(suave(25.2, 27.8, t)); casa = np.array([-1.5, 20, 3.4]); alvo = alvo * (1 - k) + casa * k
        k = float(suave(27.4, 30, t)); alvo = alvo * (1 - k) + np.array([-5.6, 16, 2.75]) * k
        # passada: sobe e desce, balança; para no estalo
        v = float(yk.derivative()(t)); corre = float(suave(16.6, 18., t) * suave(28.8, 26.6, t)) * min(1, v / 9)
        fase = float(yk(t)) * .78
        p = p + np.array([.16 * math.sin(fase), 0, .17 * abs(math.sin(fase))]) * corre; alvo = alvo + np.array([0, 0, .16 * math.sin(fase * 2 + .6)]) * corre
        rolo = 1.8 * math.sin(fase) * corre
        u = t - CRAC
        if 0 < u < 2:                                              # pisou: a cabeça afunda, congela, espia dos dois lados
            p[2] -= .34 * math.exp(-u * 7) * math.sin(min(u * 26, 9.4)); alvo[2] -= 1.0 * math.exp(-u * 5)
            alvo[0] += 6.5 * float(suave(.55, .75, u) - suave(1.0, 1.2, u)) - 6.5 * float(suave(1.0, 1.2, u) - suave(1.5, 1.72, u))
        return p, alvo, rolo, 28
    # a conversa: de perto em quem fala, de longe quando o bicho reclama
    if 32.5 <= t < 35.95: k = (t - 32.5) / 3.4; return np.array([-4.85 + .25 * k, 9.1 + .25 * k, 3.55]), np.array([-3.75, 14.4, 3.22]), 0., 40.5
    if 37.3 <= t < 39.7: k = (t - 37.3) / 2.4; return np.array([-6.2 - .2 * k, 9.1 + .3 * k, 3.55]), np.array([-7.25, 14.4, 3.22]), 0., 40.5
    k = float(suave(30, 39, t)); q = .10 * math.sin(max(0, t - 35.95) * 5) * math.exp(-max(0, t - 35.95) * 1.5) if 35.95 <= t < 37.3 else 0
    return pos(CHEGA) + np.array([0, .5 * k, .05 * k]), np.array([-5.6, 16, 2.75 - .9 * float(suave(36.3, 37.1, t)) * (t < 37.3) + q]), 0., 28

def fala(t):
    """Volume da fala de cada vizinha no quadro, de falas.npz (som.py): boca aberta quando passa do meio."""
    return {k: float(np.interp(t, FA["t"], FA[k])) for k in ("z", "e")} if FA is not None else dict(z=0, e=0)
FA = np.load("falas.npz") if os.path.exists("falas.npz") else None

def monta():
    s, M = tudo()
    B = {}
    B["lobo"] = [boneco(n) for n in ("lobo", "lobo_meio", "lobo_uiva")]
    for o in B["lobo"]: o.location = LOBO
    for k, n, x, g in (("z", "zefinha", -7.35, .30), ("e", "nenzinha", -3.65, -.30)):
        B[k] = [boneco(n + q) for q in ("", "_fala", "_fala_boca")]
        for o in B[k]: o.location = (x, 14.7, .28); o.rotation_euler[2] = g
    o = boneco("doutor"); o.location = (15.5, 14.5, 0); o.rotation_euler[2] = -.7
    # cordinhas de mamulengo
    FIOS = B['fio'] = []
    fio = mat_luz((.9, .8, .6), .22, "vaga_fio")
    def corda(a, pai, k=2.05):
        c = bpy.data.curves.new("fio", "CURVE"); c.dimensions = "3D"; c.bevel_depth = .009; q = c.splines.new("POLY"); q.points.add(1)
        q.points[0].co = (a[0] * k, a[2] * k, a[1] * k, 1); q.points[1].co = (a[0] * k * .9, a[2] * k, a[1] * k + 16, 1); c.materials.append(fio)
        o = bpy.data.objects.new("fio", c); bpy.context.scene.collection.objects.link(o); o.parent = pai; o.visible_shadow = False; FIOS.append((o, a))
    for a in ((0, 2.95, -.4), (-.98, 2.7, -.62), (.98, 2.7, -.62)): corda(a, B["lobo"][0])
    for k in "ze":
        for a in ((0, 2.1, 0), (-.2, 1.0, -.42), (.2, 1.0, -.42)): corda(a, B[k][0])
    luz("frente", (6, -132, 45), (.42, .58, 1.), 1900, 3.); luz("brasa", (-2, -141, 37), (1, .5, .2), 500, 1.5)
    luz("porta", (-5.5, 9.5, 5.6), (1, .74, .46), 260, .8)
    # vaga-lumes e olhos no mato
    r = np.random.default_rng(4); vg = []
    v, f = np.array([(0, 0, 1), (1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, -1)], float), np.array([(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (5, 2, 1), (5, 3, 2), (5, 4, 3), (5, 1, 4)])
    mv = mat_luz((.75, 1., .25), 14, "vaga_lume"); base = malha("vaga", v * .022, f, None, None, (mv,)); base.hide_render = True
    for i in range(110):
        y = r.uniform(-84, -6); x = float(trilha(y)) + r.normal(0, 4); z = float(altura(x, y)) + r.uniform(.8, 4.4)
        o = bpy.data.objects.new("vaga", base.data); bpy.context.scene.collection.objects.link(o); vg.append((o, np.array([x, y, z]), r.uniform(0, 6.28, 4)))
    ma = mat_luz((1., .72, .10), 5, "vaga_olho"); olhos = []
    for y, l, z in ((-64, -3.6, 1.3), (-52, 3.8, 1.0), (-33, -3.4, 1.9)):
        e = malha("olhos", np.concatenate([v * [.11, .05, .13] + [q * .19, 0, 0] for q in (-1, 1)]), np.concatenate([f, f + 6]), None, None, (ma,)); x = float(trilha(y)) + l; e.location = (x, y, float(altura(x, y)) + z); olhos.append((e, y))
    B['luz'] = luz('passo', (0, 0, 0), (.50, .68, 1.), 0, 1.2)
    N = nevoa()
    return s, B, vg, olhos, N

def poe(s, cam, B, vg, olhos, N, t):
    de, para, rolo, lente = quadro(t); olha(cam, de, para, rolo); cam.data.lens = lente
    cam.data.dof.use_dof = lente > 40; cam.data.dof.focus_distance = float(np.linalg.norm(np.array(para) - np.array(de))) - .5; cam.data.dof.aperture_fstop = .22
    # névoa: rala no alto, grossa no mato, quase nada na rua
    N[0].default_value = float(np.interp(t, [0, 10, 10.01, 15, 18, 25, 28.5], [.004, .003, .0045, .006, .017, .015, .0045])); k = float(suave(16, 19, t) * suave(28, 24, t))
    N[2].default_value = (.030 + .012 * k, .046 + .034 * k, .105 + .045 * k, 1)
    # o lobisomem: olha para a vila, ergue a cabeça e uiva
    u = 0 if t < UIVO - .35 else 1 if t < UIVO - .12 else 2 if t < UIVO + 3.3 else 1 if t < UIVO + 3.55 else 0
    if t >= CORTE: u = 0
    for i, o in enumerate(B["lobo"]):
        o.hide_render = i != u; o.rotation_euler = (.025 * math.sin(t * 2.1) - (.05 if u == 2 else 0), .02 * math.sin(t * 1.4), math.radians(203) + .10 * math.sin(t * .8) if t < CORTE else math.radians(180))
        if t < CORTE: o.rotation_euler[2] = math.radians(229) + .06 * math.sin(t * 1.1)
    q = np.array(de) - (np.array(para) - de) / np.linalg.norm(np.array(para) - de) * 1.0; B['luz'].location = (q[0], q[1], q[2] + 2.2); B['luz'].data.energy = 420 * float(suave(16.5, 18.5, t) * suave(27., 25., t))
    for o, a in B['fio']: o.hide_render = lente > 40 or (CORTE + 3 < t < 26)
    F_ = fala(t)
    for k, f0 in (("z", 0.), ("e", 1.9)):
        viva = {"z": (30.4, 32.4, 37.3, 39.6), "e": (32.5, 36.0)}[k]; fala_ = any(a <= t < b for a, b in zip(viva[::2], viva[1::2]))
        i = 0 if not fala_ else 2 if F_[k] > .5 else 1
        for j, o in enumerate(B[k]): o.hide_render = j != i; o.rotation_euler[0] = .035 * math.sin(t * 1.9 + f0) + (.02 * math.sin(t * 9) if fala_ else 0)
    for o, p, q in vg:
        o.location = p + .5 * np.array([math.sin(t * .9 + q[0]), math.sin(t * .7 + q[1]), .6 * math.sin(t * 1.1 + q[2])]); a = max(0, math.sin(t * 2.2 + q[3])) ** .6 * 1.0; o.scale = (a, a, a); o.hide_render = a < .05 or t > 26.4 or float(np.linalg.norm(np.array(o.location) - np.array(de))) < 3.2
    for e, y in olhos: pisca = 1 if (t * .73 + y) % 1.9 > .14 else .08; e.scale = (1, 1, pisca)

if __name__ == "__main__":
    out, w, h, spp, passo, a, b = sys.argv[1], *map(int, sys.argv[2:6]), *map(float, sys.argv[6:8])
    os.makedirs(out, exist_ok=True); s, B, vg, olhos, N = monta(); cam = camera(28)
    s.render.resolution_x, s.render.resolution_y, s.cycles.samples = w, h, spp
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_depth = "8"; s.render.image_settings.compression = 20
    borra = "borra" in sys.argv
    if "borda" in sys.argv:
        s.render.use_border = True; s.render.use_crop_to_border = False; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = .17, .83, 0, .92
    s.render.use_motion_blur = borra; s.render.motion_blur_shutter = .45; s.render.film_transparent = False
    t0 = time.time(); n = 0
    for f in range(int(round(a * FPS)), int(round(b * FPS)), passo):
        dst = f"{out}/{f:05d}.png"
        if os.path.exists(dst) and os.path.getsize(dst) > 1000: continue
        t = f / FPS
        if borra:                                                  # a câmera nos quadros vizinhos, para o borrão
            for k in (-1, 0, 1):
                tt = max(CORTE, t + k / FPS) if t >= CORTE else min(CORTE - .001, t + k / FPS); de, para, rolo, _ = quadro(tt); olha(cam, de, para, rolo)
                if k > -1 and cam.rotation_quaternion.dot(q0) < 0: cam.rotation_quaternion.negate()
                q0 = cam.rotation_quaternion.copy(); cam.keyframe_insert("location", frame=f + k); cam.keyframe_insert("rotation_quaternion", frame=f + k)
        poe(s, cam, B, vg, olhos, N, t); s.frame_set(f) if borra else None
        s.render.filepath = dst; bpy.ops.render.render(write_still=True); n += 1
        print("quadro", f, round((time.time() - t0) / n, 2), flush=True)
