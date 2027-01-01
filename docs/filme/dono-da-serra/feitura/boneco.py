"""Os mamulengos do jogo (tools/causo.py e troupe.py) viram malha pintada para o Blender: python boneco.py nome... -> malha/nome.npz"""
import sys, inspect, time
sys.path.insert(0, "@REPO@/tools")
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from skimage.measure import marching_cubes
import causo, troupe
from render3d import V, rot, length
from troupe import lump, mx

src = inspect.getsource(troupe.wolf).replace('rot("x", 8)', 'rot("x", C.get("nod", 8))').replace(
    'h, V(0, -0.17, -0.12), V(0, -0.245, -0.44), 0.09', 'h, V(0, -0.17, -0.12), V(0, -0.245 - C.get("open", 0), -0.44 + C.get("open", 0) * .5), 0.09')
ns = dict(vars(troupe)); exec(src, ns); wolf = ns["wolf"]
def lobo(p, C):
    return wolf(p, C)
W = {"lobo": (lobo, dict(nod=8, look=0)), "lobo_uiva": (lobo, dict(nod=58, look=0, open=.12)), "lobo_meio": (lobo, dict(nod=30, look=0, open=.03))}

def get(name):
    if name in W: return W[name], (V(-1.35, -.02, -1.35), V(1.35, 3.9, .75)), .0165
    fn, yaw, C = causo.P[name]
    return (fn, C), (V(-.95, -.08, -1.0), V(.95, 2.75, .95)), .0115

def field(a):
    name, ys, xs, zs = a
    (fn, C), _, _ = get(name)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij") if False else np.meshgrid(xs, ys, zs, indexing="xy")
    p = np.stack([X.ravel(), Y.ravel(), Z.ravel()], -1)
    # primeiro grosso: longe da peça não precisa de conta fina
    return np.minimum.reduce([k[3] for k in fn(p, C)]).reshape(len(ys), len(xs), len(zs)).astype(np.float32)

def tint(a):
    name, p = a
    (fn, C), _, _ = get(name)
    dist = lambda q: np.minimum.reduce([k[3] for k in fn(q, C)])
    parts = fn(p, C); m = np.stack([k[3] for k in parts]).argmin(0)
    alb, gl, keep = np.zeros((len(p), 3)), np.zeros(len(p)), np.zeros(len(p), bool)
    for k, (c, g, pat, _) in enumerate(parts):
        s = m == k
        if not s.any(): continue
        base = np.tile(np.array(c, float), (s.sum(), 1))
        clean = isinstance(pat, tuple) and pat[0] in ("liso", "rosto")
        f = pat[1] if isinstance(pat, tuple) and pat[0] == "liso" else pat
        alb[s] = f(base, p[s]) if callable(f) else troupe.paint(base, f, p[s], None)
        gl[s], keep[s] = g, clean
    side = lambda q, e: np.stack([dist(q + V(*(e if j == k else 0 for j in range(3)))) - dist(q - V(*(e if j == k else 0 for j in range(3)))) for k in range(3)], -1)
    unit = lambda v: v / mx(length(v), 1e-9)[:, None]
    n = unit(side(p, .004))
    big = 1.8 if name in W else 1
    cut = unit(side(troupe.knife(p, V(.085, .15, .085) * big), .02))
    n = unit(np.where((((cut * n).sum(-1) > .72) & ~keep)[:, None], .72 * n + .28 * cut, n))
    v = .55 * lump(p, (46, 3.2, 46)) + .45 * lump(p, (120, 7, 120))
    glow = alb.max(-1) > 1.5
    chip = lump(p, (16, 5, 16)) * .7 + v * .45
    worn = ((chip - .74) * 14).clip(0, 1) * (alb.mean(-1) > .035) * ~glow * ~keep
    bare = V(.44, .25, .115) * (.5 + .9 * v)[:, None]
    alb = np.where((glow | keep)[:, None], alb, alb * (.62 + .72 * v)[:, None] * (1 - worn[:, None]) + bare * worn[:, None])
    return np.hstack([n, alb, (gl * (1 - .7 * worn))[:, None]]).astype(np.float32)

def split(v, f, pick):
    """Cada triângulo escolhido vira quatro."""
    keep, t = f[~pick], f[pick]
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel()
    mid = v[u].mean(1); n = len(t); a, b, c = (inv[i * n:(i + 1) * n] + len(v) for i in range(3))
    new = np.concatenate([np.stack(q, 1) for q in ((t[:, 0], a, c), (a, t[:, 1], b), (c, b, t[:, 2]), (a, b, c))])
    return np.concatenate([v, mid]), np.concatenate([keep, new]), np.concatenate([np.zeros(len(keep), bool), np.ones(len(new), bool)])

def make(name, ex):
    t0 = time.time(); (fn, C), (lo, hi), h = get(name)
    ax = [np.arange(lo[i], hi[i], h) for i in range(3)]
    slabs = np.array_split(ax[1], 40)
    vol = np.concatenate(list(ex.map(field, [(name, s, ax[0], ax[2]) for s in slabs])), 0)        # y, x, z
    vol[0] = np.maximum(vol[0], .01)
    v, f, _, _ = marching_cubes(vol, 0.)
    v = np.stack([v[:, 1] * h + lo[0], v[:, 0] * h + lo[1], v[:, 2] * h + lo[2]], -1)
    # o rosto pintado pede malha mais fina
    if name not in W:
        c = v[f].mean(1); sit = -.0
        front = (c[:, 1] > 1.45) & (c[:, 2] < -.18) & (abs(c[:, 0]) < .42)
        v, f, k = split(v, f, front); v, f, k = split(v, f, k)
    chunks = np.array_split(v, max(4, len(v) // 40000))
    q = np.concatenate(list(ex.map(tint, [(name, c) for c in chunks])))
    # sentido dos triângulos pela normal
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    flip = (np.cross(b - a, c - a) * q[f[:, 0], :3]).sum(-1) < 0
    f[flip] = f[flip][:, ::-1]
    np.savez_compressed(f"malha/{name}.npz", v=v.astype(np.float32), f=f.astype(np.int32), n=q[:, :3], c=q[:, 3:6], g=q[:, 6])
    print(name, len(v), len(f), round(time.time() - t0, 1), "s", flush=True)

if __name__ == "__main__":
    with ProcessPoolExecutor(4) as ex:
        for n in sys.argv[1:]: make(n, ex)
