"""O lugar da amostra: a rua de Pedra do Causo à noite (palcos.rua), o mato na frente dela e a serra com a gruta do lobisomem."""
from cena import *
import palcos, feira as F
from skimage.measure import marching_cubes

LOBO = Vector((0., -149., 40.75))
R = np.random.default_rng(81)
G = np.random.default_rng(5).random((64, 64))
def ruido(x, y):
    i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    g = lambda a, b: G[a & 63, b & 63]
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
fbm = lambda x, y, n=4: sum(ruido(x * 2.03 ** k + 7 * k, y * 2.03 ** k + 3 * k) * .5 ** (k + 1) for k in range(n))
suave = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
trilha = lambda y: 5.5 * np.sin(y * .085) * suave(-8, -26, y) + 1.5 * suave(-4, -14, y)          # o caminho por onde o bicho desce
def altura(x, y):
    """A serra: a encosta sobe da mata (y = -72) até o pé da gruta (y = -141); a rua é plana."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    s = suave(-72, -146, y)
    h = 33 * s ** 1.15 - 15 * suave(12, 70, abs(x)) * s - 22 * suave(-172, -215, y)
    h = h + (fbm(x * .05 + 9, y * .05) - .45) * 11 * s * suave(4, 16, abs(x - trilha(y))) + (fbm(x * .16, y * .16 + 4) - .45) * 3.2 * suave(-14, -40, y)
    longe = suave(30, 75, abs(x)) * suave(10, -30, y) * suave(-130, -90, y) * 9 * fbm(x * .03 + 2, y * .03 + 5)
    return h + longe + .25 * (fbm(x * .5, y * .5) - .45) * suave(-3, -12, y)

def terreno():
    ys = np.concatenate([np.linspace(-260, -160, 60, endpoint=False), np.linspace(-160, -60, 200, endpoint=False), np.linspace(-60, 2, 150)])
    xs = np.sinh(np.linspace(-3.6, 3.6, 300)) / np.sinh(3.6) * 170
    X, Y = np.meshgrid(xs, ys); Z = altura(X, Y)
    Z = np.where(Y > -2, np.minimum(Z, -.05), Z)
    v = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(len(v)).reshape(X.shape)
    f = np.concatenate([np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3)])
    inc = np.hypot(*np.gradient(Z, ys, xs)); pedra = suave(.55, 1.1, inc)[..., None]
    cam = suave(2.6, .8, abs(X - trilha(Y)) + .8 * fbm(X, Y))[..., None] * suave(-100, -70, Y)[..., None]
    terra, capim, rocha, po = (np.array(F.hexa(c)) for c in ("5a4028", "4a5a2c", "6a5e58", "9a7448"))
    k = fbm(X * .3, Y * .3)[..., None]
    c = (terra * (1 - k) + capim * k) * (1 - pedra) + rocha * pedra; c = c * (1 - cam) + po * cam
    c = c * (.7 + .7 * fbm(X * 1.1, Y * 1.1)[..., None])
    return malha("terreno", v, f, c.reshape(-1, 3), None, (mat_cor(.92, .15, 0, .5, 1.1, "terra"),))

def gruta():
    """O lajedo: o lobisomem fica em cima, e a boca da gruta, com um resto de fogo lá dentro, embaixo dele."""
    h = .42
    x, y, z = np.arange(-23, 23, h), np.arange(-178, -138, h), np.arange(22, 46, h)
    X, Y, Z = np.meshgrid(x, y, z, indexing="ij")
    n = fbm(X * .16 + Z * .11, Y * .16 + Z * .13, 4) - .46; m = fbm(X * .5 + Z * .3, Y * .5 - Z * .4, 3) - .44
    topo = 41 - 7 * suave(5, 19, abs(X + 1)) - 4 * suave(-156, -172, Y)
    calma = suave(1.2, 5, np.hypot(X, Y + 149)) * .85 + .15
    d = np.maximum.reduce([abs(X + 1) - 15 - (41 - Z) * .55, abs(Y + 158) - 13 - (41 - Z) * .16, (Z - topo) * .9]) - (6 * n * suave(43, 36, Z) + 1.7 * m) * np.where(Z > 38.5, calma, 1)
    boca = np.maximum(np.hypot((X + 1.2) / 5.2, np.maximum(Z - 31, 0) / 6.6) - 1, 0 * X - 1) * 4.6 - .9 * m
    d = np.maximum(d, -np.maximum(boca, -(Y + 160)))
    v, f, _, _ = marching_cubes(d.astype(np.float32), 0.)
    v = v * h + [x[0], y[0], z[0]]; f = f[:, ::-1]
    k = fbm(v[:, 0] * .4 + v[:, 2] * .3, v[:, 1] * .4 + v[:, 2] * .5)[:, None]
    c = np.array(F.hexa("8a786c")) * (.5 + 1.1 * k) + np.array(F.hexa("8a4a28")) * .25 * (1 - k)
    luz("fogo", (-1.2, -155, 33.6), (1, .42, .12), 1500, .8); luz("fogo2", (-1.2, -148, 32.6), (1, .45, .14), 260, .6)
    return malha("gruta", v, f, c, None, (mat_cor(.9, .25, 0, .7, .9, "rocha"),), liso=False)

def moldes():
    """Plantas do sertão, uma malha de cada, para espalhar."""
    out = {}
    def tira(name, fn):
        F.W = F.World(); F.R = np.random.default_rng(hash(name) % 999 if False else sum(map(ord, name))); fn()
        o = mundo(F.W, "m_" + name); o.hide_render = True; o.location = (0, 500, 0); out[name] = o.data
    tira("mandacaru", lambda: palcos.cactus(0, 0, .85)); tira("mandacaru2", lambda: palcos.cactus(0, 0, 1.25))
    tira("arvore", lambda: F.tree(0, 0, 1.15, 4)); tira("arvore2", lambda: F.tree(0, 0, 1.4, 9)); tira("arvore3", lambda: F.tree(0, 0, .8, 12))
    def moita(cor, alto, n, seco=0):
        def go():
            r = F.R; c = np.array(F.hexa(cor))
            for i in range(n):
                a, t = r.uniform(0, 6.28), r.uniform(.25, 1.1); L = alto * r.uniform(.6, 1.15); w = r.uniform(5, 11) * (1 - .6 * seco)
                u = np.linspace(0, 1, 7); dx, dz = math.cos(a), math.sin(a)
                P = np.stack([dx * (10 + L * np.sin(t) * u), L * np.cos(t) * u + L * .1 * np.sin(u * 3) - L * .45 * t * u ** 2.4, dz * (10 + L * np.sin(t) * u)], 1)
                s = np.array([-dz, 0, dx]) * w; k = (np.sin(np.clip(u * 1.05 + .08, 0, 1) * math.pi) ** .6)[:, None]
                G_ = np.stack([P - s * k, P + [0, -w * .35, 0], P + s * k], 1); N = np.broadcast_to([0, 1., 0], G_.shape)
                F.W.grid(G_, N, G_[..., :2], c * r.uniform(.55, 1.35) * r.uniform(.88, 1.12, 3), F.leaf())
        return go
    tira("moita", moita("4f7a34", 150, 60)); tira("moita2", moita("3f6a3a", 230, 70)); tira("capim", moita("a08a48", 95, 70, 1)); tira("macambira", moita("5f8a5a", 120, 34))
    def carnauba():
        r = F.R
        F.W.tube([(0, 0, 0), (14, 330, 4), (6, 700, 0), (0, 1050, 0)], [26, 21, 18, 16], F.hexa("6a5a44"), F.raw(), 9)
        for i in range(34):
            a, e = i * 2.4, r.uniform(-.5, 1.2); L = r.uniform(150, 200); d = np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)]); q = np.array([0, 1050, 0]) + d * 40
            F.W.tube([q, q + d * L * .7], 3, F.hexa("5a6a34"), F.raw(), 4)
            s = np.cross(d, [0, 1, 0.01]); s /= np.linalg.norm(s); w = np.cross(s, d)
            for j in range(11):
                b = (j - 5) * .24; t = d * math.cos(b) + s * math.sin(b); o = q + d * L * .7; p = o + t * 125 - np.array([0, 16, 0]); z = (s * math.cos(b) - d * math.sin(b)) * 11
                F.W.put([o, (o + p) / 2 - z + w * 3, p, (o + p) / 2 + z + w * 3], [w] * 4, [(0, 0)] * 4, np.array(F.hexa("5f8a3c")) * r.uniform(.6, 1.2), [(0, 1, 2), (0, 2, 3)], F.leaf())
    tira("carnauba", carnauba)
    def pedra():
        r = F.R
        t = np.linspace(-1.5, 1.5, 9); a = np.linspace(0, 2 * math.pi, 13); n = np.stack([np.outer(np.cos(t), np.cos(a)), np.repeat(np.sin(t)[:, None], 13, 1), np.outer(np.cos(t), np.sin(a))], -1)
        q = 1 + .5 * (fbm(n[..., 0] * 2 + 9, n[..., 1] * 2 + n[..., 2] * 3) - .45); q[:, -1] = q[:, 0]
        F.W.grid(n * q[..., None] * [80, 52, 66], n, n[..., :2], F.hexa("7a6e66"), F.clay())
    tira("pedra", pedra)
    return out

def planta(d, x, y, k, yaw=None, z=None):
    from mathutils import Euler
    s = k * R.uniform(.85, 1.15)
    m = Matrix.Translation((x, y, float(altura(x, y)) - .06 if z is None else z)) @ Euler((R.normal(0, .05), R.normal(0, .05), R.uniform(0, 6.28) if yaw is None else yaw)).to_matrix().to_4x4() @ Matrix.Diagonal((s, s, s * R.uniform(.9, 1.1), 1))
    JUNTA.append((d, m))

JUNTA = []
def dados(me):
    if me.name in dados.c: return dados.c[me.name]
    n, k = len(me.vertices), len(me.polygons); v = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", v); f = np.empty(k * 3, np.int32); me.loops.foreach_get("vertex_index", f)
    c = np.empty(n * 4, np.float32); me.color_attributes["cor"].data.foreach_get("color", c); nn = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", nn)
    v, f, c, nn = v.reshape(-1, 3), f.reshape(-1, 3), c.reshape(-1, 4)[:, :3], nn.reshape(-1, 3)
    if n > 25000:                                                  # copa de árvore: menos folhas, maiores
        q = len(v) - 7600 * 4; F4 = v[q:].reshape(-1, 4, 3); pick = np.random.default_rng(1).random(7600) < .36
        g = F4[pick]; g = (g - g.mean(1, keepdims=True)) * 1.65 + g.mean(1, keepdims=True); i = q + np.arange(len(g))[:, None] * 4
        f = np.concatenate([f[(f < q).all(1)], i + [0, 1, 3], i + [0, 3, 2]]); v = np.concatenate([v[:q], g.reshape(-1, 3)])
        c = np.concatenate([c[:q], c[q:].reshape(-1, 4, 3)[pick].reshape(-1, 3)]); nn = np.concatenate([nn[:q], nn[q:].reshape(-1, 4, 3)[pick].reshape(-1, 3)])
    dados.c[me.name] = v, f, c, nn; return dados.c[me.name]
dados.c = {}
def fecha_mato():
    V_, F_, C_, n = [], [], [], 0
    for me, m in JUNTA:
        v, f, c, _ = dados(me); m = np.array(m); V_.append(v @ m[:3, :3].T + m[:3, 3]); F_.append(f + n); C_.append(c * R.uniform(.75, 1.25)); n += len(v)
    # onde a câmera para no estalo (18,9 s): sem folha de copa colada na lente
    V, F = np.concatenate(V_), np.concatenate(F_); g = V[F].mean(1); perto = (np.linalg.norm(g - [2.3, -72.2, 2.35], axis=1) < 3.4) & (g[:, 2] > 2.2); F_ = [F[~perto]]; print("folhas tiradas", int(perto.sum()))
    print("mato", n, "pontos", sum(map(len, F_)), "triângulos")
    return malha("mato", np.concatenate(V_), np.concatenate(F_), np.concatenate(C_), None, (mat_cor(.6, .3, 0, kind="folha"),), liso=False)

def mato(M):
    n = 0
    def solta(nome, quantos, y0, y1, perto, largo, k, dx=0):
        nonlocal n
        for _ in range(quantos):
            y = R.uniform(y0, y1); lado = R.choice([-1, 1]); x = trilha(y) + lado * (perto + abs(R.normal(0, 1)) ** 1.2 * largo)
            if y > -9 and abs(x) < 9: continue
            planta(M[nome], x, y, k); n += 1
    solta("moita", 420, -78, -7, 1.7, 9, .95); solta("moita2", 230, -78, -9, 2.6, 13, 1.); solta("capim", 420, -80, -6, 1.3, 8, .9); solta("macambira", 130, -90, -8, 1.6, 9, 1.)
    solta("arvore", 60, -76, -12, 5, 18, 1.1); solta("arvore2", 46, -80, -12, 6, 24, 1.1); solta("arvore3", 60, -78, -10, 3.6, 13, 1.1)
    solta("carnauba", 60, -76, -10, 6, 26, 1.1); solta("mandacaru", 60, -128, -9, 6, 16, 1.); solta("mandacaru2", 26, -120, -12, 5, 20, 1.1); solta("pedra", 90, -138, -10, 2.2, 14, .9)
    solta("moita", 200, -134, -78, 3, 16, 1.); solta("capim", 260, -136, -78, 2, 12, 1.); solta("arvore3", 30, -112, -78, 9, 22, .9); solta("carnauba", 16, -100, -78, 12, 22, 1.)
    for x, y, k, q, z in ((-9.5, -152, .85, "mandacaru", 39.2), (-6.2, -147.4, .7, "macambira", 40.2), (6.8, -147.6, .8, "capim", 39.8), (9.4, -150.5, .7, "mandacaru", 38.6)): planta(M[q], x, y, k, z=z)
    for _ in range(170):                                          # a beira da rua: capim tapando a emenda do calçamento
        x = R.uniform(-22, 24); planta(M[R.choice(['capim', 'moita'])], x, R.uniform(-3.5, 3.4) if abs(x) > 6 else R.uniform(1.2, 3.2), .32 if abs(x) < 6 else .6, z=-.1)
    fecha_mato()
    return n

def rua():
    F.W = F.World()
    for l in (F.COVERS, F.BULBS, F.FLAGS, F.PEOPLE): l.clear()
    F.LOOKS.clear(); F.R = np.random.default_rng(168)
    velho = palcos.hills; palcos.hills = lambda c: None
    chao = F.ground
    palcos.rua(1); palcos.hills = velho
    # mais gente e mais luz para quem chega de longe
    P = F.person
    P(560, 0 + 2360, -.2, F.RED, F.DARK, F.PARDA, hat="couro", pose="palma"); P(300, 2820, .3, F.PINK, F.YELLOW, F.MOCA, pose="alto", dress=True, hair=True); P(760, 2920, .1, F.WHITE, F.BLUE, F.VELHO, hat="palha", pose="cintura")
    P(180, 3700, .3, F.GREEN, F.DARK, F.PRETA, hat="palha", pose="alto"); P(900, 3900, -.3, F.ORANGE, F.TEAL, F.MORENA, pose="palma", dress=True, hat="lenco", hair=F.YELLOW)
    F.string_lights((-1180, 560, 1560), (-60, 600, 1560), 50, 8); F.string_lights((-60, 640, 2700), (1500, 700, 3400), 90, 9, True); F.string_lights((60, 640, 3700), (1500, 700, 4300), 90, 9, False)
    return mundo(F.W, "rua", 1.)

def ceu(lua=(-.25, -1., .20)):
    s = bpy.context.scene; w = bpy.data.worlds.new("noite"); s.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links; b = n["Background"]
    W_, H_ = 2048, 1024
    yy, xx = np.mgrid[0:H_, 0:W_]; el = ((yy + .5) / H_ - .5) * math.pi; az = ((xx + .5) / W_ - .5) * 2 * math.pi
    d = np.stack([np.cos(el) * np.sin(az), np.cos(el) * np.cos(az), np.sin(el)], -1)          # az 0 = +y
    e = d[..., 2]
    low, half, high = np.array([.060, .062, .150]), np.array([.026, .036, .120]), np.array([.008, .014, .060])
    t1, t2 = suave(-.02, .16, e)[..., None], suave(.10, .55, e)[..., None]
    c = (low * (1 - t1) + half * t1) * (1 - t2) + high * t2
    nuv = suave(.50, .74, fbm(d[..., 0] * 3 / (abs(e) + .25) + 5, d[..., 1] * 3 / (abs(e) + .25) + 9, 5))[..., None] * suave(.0, .2, e)[..., None]
    L = np.array(lua) / np.linalg.norm(lua); q = np.arccos(np.clip(d @ L, -1, 1))[..., None]
    c = c * (1 - .3 * nuv) + nuv * np.array([.050, .058, .115]) * (1 + 5 * np.exp(-q * 5)) + np.exp(-q * 6.5) * np.array([.16, .20, .34])
    r = np.random.default_rng(3); st = r.random((H_, W_)); br = np.where(st > .9982, r.random((H_, W_)) ** 3 * 2.4 + .15, 0)[..., None]
    c = c + br * np.array([.9, .95, 1.15]) * (1 - nuv[..., :1]) * (e > .02)[..., None]
    c = np.where(e[..., None] < 0, low, c)
    I = bpy.data.images.new("ceu", W_, H_, float_buffer=True); I.colorspace_settings.name = "Linear Rec.709"; px = np.ones((H_, W_, 4), np.float32); px[..., :3] = c; I.pixels.foreach_set(px.ravel()); I.update()
    t = n.new("ShaderNodeTexEnvironment"); t.image = I; g = n.new("ShaderNodeTexCoord"); m = n.new("ShaderNodeMapping"); m.inputs["Rotation"].default_value = (0, 0, 0)
    l.new(g.outputs["Generated"], t.inputs["Vector"]); l.new(t.outputs["Color"], b.inputs["Color"]); b.inputs["Strength"].default_value = 1.5
    # equiretangular do Blender: o meio da imagem olha para +x; gira para +y
    v = n.new("ShaderNodeVectorRotate"); v.rotation_type = "Z_AXIS"; v.inputs["Angle"].default_value = -math.pi / 2; l.new(g.outputs["Generated"], v.inputs["Vector"]); l.new(v.outputs[0], t.inputs["Vector"])
    # a lua: um disco grande, de cinema, com as manchas
    D = 900.; P = Vector(L * D); raio = 92.
    a = np.linspace(0, 2 * math.pi, 97)[:-1]; rr = np.linspace(0, 1, 40)[1:]
    pts = [(0., 0.)] + [(q * math.cos(k), q * math.sin(k)) for q in rr for k in a]; pts = np.array(pts); N_ = len(a)
    f = [(0, 1 + i, 1 + (i + 1) % N_) for i in range(N_)]
    for j in range(len(rr) - 1):
        o0, o1 = 1 + j * N_, 1 + (j + 1) * N_
        for i in range(N_): k = (i + 1) % N_; f += [(o0 + i, o1 + i, o1 + k), (o0 + i, o1 + k, o0 + k)]
    X, Y = pts.T; mancha = suave(.42, .60, fbm(X * 1.7 + 3, Y * 1.7 + 8, 4)); fina = fbm(X * 9, Y * 9, 3)
    lum = (1 - .42 * mancha - .22 * (fina - .45)) * (1 - .22 * np.hypot(X, Y) ** 6)
    c = lum[:, None] * np.array([1., .93, .76])
    m, n2, l2, b2 = nos("lua"); e2 = n2.new("ShaderNodeEmission"); at = n2.new("ShaderNodeAttribute"); at.attribute_name = "cor"; l2.new(at.outputs["Color"], e2.inputs["Color"]); e2.inputs["Strength"].default_value = 1.25; l2.new(e2.outputs[0], n2["Material Output"].inputs["Surface"])
    o = malha("lua", np.hstack([pts * raio, np.zeros((len(pts), 1))]), np.array(f), c, None, (m,)); o.location = P; o.rotation_mode = "QUATERNION"; o.rotation_quaternion = (-P).to_track_quat("Z", "Y")
    o.visible_diffuse = o.visible_glossy = o.visible_shadow = False
    S = luz("luar", (0, 0, 60), (.55, .70, 1.), 3.2, kind="SUN"); S.data.angle = math.radians(2.); S.rotation_mode = "QUATERNION"; S.rotation_quaternion = Vector(L * 1. + np.array([.35, .0, .55])).to_track_quat("Z", "Y")
    return S

def serras():
    for d, h, seed, c in ((330, 60, 3, (.020, .026, .070)), (230, 34, 8, (.012, .016, .044))):
        r = np.random.default_rng(seed); a = np.linspace(0, 2 * math.pi, 500)
        y = sum(h * k * np.sin(a * q + r.uniform(0, 6)) for k, q in ((.30, 5), (.18, 11), (.10, 23), (.05, 47))) + h * .55
        # no lado da lua a serra é baixa
        P = np.stack([np.sin(a) * d, np.cos(a) * d - 60, np.maximum(y, 4)], 1); Q = P * [1, 1, 0] - [0, 0, 60]
        v = np.concatenate([P, Q]); i = np.arange(499); f = np.concatenate([np.stack([i, i + 1, i + 501], 1), np.stack([i, i + 501, i + 500], 1)])
        malha(f"serra{d}", v, f, None, None, (mat_luz(tuple(np.array(c) / max(c)), max(c), f"serra{d}"),))

def tudo():
    s = limpa(); ceu(); serras(); terreno(); gruta(); M = moldes(); n = mato(M); r = rua(); print("plantas", n); return s, M
