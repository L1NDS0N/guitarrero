#!/usr/bin/env python3
"""Peças esculpidas da HUD (balança com o galo, botija, Seu Zé no trapézio), à mão, como a foto da turma: elas não mudam a cada build.

Uso: pip install bpy; python3 tools/hud3d.py pasta/ [PEÇA,PEÇA] desenha cada camada numa imagem; python3 tools/hud3d.py junta pasta/ grava
assets/raw/hud3d.webp e hud3d.json. O tools/hud_art.py leva a folha para a web e o Android. O PS1 não usa estes desenhos.

Cada camada sai sozinha, com o fundo transparente e a mesma câmera das outras do conjunto: o jogo é quem gira e empilha.
O eixo X vai para a direita, Z para cima, e a câmera olha de -Y.
"""
import json
import math
import os
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import motifs                                                   # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/raw/hud3d.webp"
PI = math.pi
TMP = Path(tempfile.mkdtemp())

# ------------------------------------------------ materiais: nós do Cycles


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def node(nt, kind, **k):
    """Nó com as entradas pelo nome ou número: _Scale=3, _0=1; o resto é propriedade."""
    n = nt.nodes.new("ShaderNode" + kind)
    for a, v in k.items():
        if a[0] == "_":
            n.inputs[int(a[1:]) if a[1:].isdigit() else a[1:]].default_value = v
        else:
            setattr(n, a, v)
    return n


def wire(nt, *pairs):
    for a, b in pairs:
        nt.links.new(a, b)


def material(name, build):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        build(m.node_tree, next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"))
    return m


def ramp(nt, *stops):
    r = node(nt, "ValToRGB")
    e = r.color_ramp.elements
    for i, (p, c) in enumerate(stops):
        q = e[i] if i < 2 else e.new(p)
        q.position, q.color = p, (*c, 1)
    return r


def shifted(nt, scale):
    """Coordenada do objeto, esticada, com um desvio sorteado para cada peça."""
    mp, ad = node(nt, "Mapping"), node(nt, "VectorMath", operation="ADD")
    mp.inputs["Scale"].default_value = scale
    wire(nt, (node(nt, "TexCoord").outputs["Object"], mp.inputs[0]), (mp.outputs[0], ad.inputs[0]), (node(nt, "ObjectInfo").outputs["Random"], ad.inputs[1]))
    return ad.outputs[0]


def wood(color, rough=.55, fine=1):
    def f(nt, b):
        n, r, bp = node(nt, "TexNoise", _Scale=4, _Detail=7, _Distortion=1.6), ramp(nt, (.35, [c * .45 for c in color]), (.68, [min(1, c * 1.15) for c in color])), node(nt, "Bump", _Strength=.35, _Distance=.008)
        wire(nt, (shifted(nt, (9 * fine, 9 * fine, 1.1 * fine)), n.inputs["Vector"]), (n.outputs["Fac"], r.inputs[0]), (r.outputs[0], b.inputs["Base Color"]), (n.outputs["Fac"], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
        b.inputs["Roughness"].default_value = rough
    return material(f"wood{color}{fine}", f)


def painted(color, worn=.62):
    """Madeira pintada, com a tinta falhando."""
    def f(nt, b):
        n, r = node(nt, "TexNoise", _Scale=2.2, _Detail=8, _Roughness=.62), ramp(nt, (worn, color), (worn + .03, (.27, .13, .055)))
        g, m, h = node(nt, "TexNoise", _Scale=5, _Detail=6, _Distortion=1.2), node(nt, "MixRGB", blend_type="MULTIPLY", _0=.55), node(nt, "HueSaturation", _Value=1.5)
        bp, at = node(nt, "Bump", _Strength=.4, _Distance=.006), shifted(nt, (14, 14, 2.2))
        wire(nt, (at, n.inputs["Vector"]), (n.outputs["Fac"], r.inputs[0]), (at, g.inputs["Vector"]), (r.outputs[0], m.inputs[1]), (g.outputs["Fac"], m.inputs[2]), (m.outputs[0], h.inputs["Color"]),
             (h.outputs[0], b.inputs["Base Color"]), (n.outputs["Fac"], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
        b.inputs["Roughness"].default_value = .5
    return material(f"paint{color}{worn}", f)


def brass(color=(.86, .50, .17), rough=.24):
    def f(nt, b):
        b.inputs["Metallic"].default_value = 1
        tc, n, r = node(nt, "TexCoord"), node(nt, "TexNoise", _Scale=5, _Detail=9, _Roughness=.7), ramp(nt, (.36, [c * .42 for c in color]), (.60, color))
        k, q, bp = node(nt, "MapRange", _1=.3, _2=.7, _3=rough + .22, _4=rough), node(nt, "TexNoise", _Scale=14, _Detail=4), node(nt, "Bump", _Strength=.22, _Distance=.03)
        wire(nt, (tc.outputs["Object"], n.inputs["Vector"]), (n.outputs["Fac"], r.inputs[0]), (r.outputs[0], b.inputs["Base Color"]), (n.outputs["Fac"], k.inputs[0]), (k.outputs[0], b.inputs["Roughness"]),
             (tc.outputs["Object"], q.inputs["Vector"]), (q.outputs["Fac"], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
    return material(f"brass{color}{rough}", f)


def enamel(color, emit=0.):
    def f(nt, b):
        for k, v in (("Base Color", (*color, 1)), ("Roughness", .28), ("Coat Weight", .6), ("Emission Color", (*color, 1)), ("Emission Strength", emit)):
            b.inputs[k].default_value = v
    return material(f"enamel{color}{emit}", f)


def flat(color, rough=.9):
    def f(nt, b):
        b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*color, 1), rough
    return material(f"flat{color}", f)


def clay():
    def f(nt, b):
        c = (.42, .135, .045)
        n, r, m = node(nt, "TexNoise", _Scale=2.4, _Detail=8, _Roughness=.65), ramp(nt, (.32, (.45,) * 3), (.62, (1, 1, 1))), node(nt, "MixRGB", blend_type="MULTIPLY", _0=1)
        n2, bp, at = node(nt, "TexNoise", _Scale=21, _Detail=5), node(nt, "Bump", _Strength=.6, _Distance=.02), shifted(nt, (1, 1, 1))
        m.inputs[1].default_value = (*c, 1)
        wire(nt, (at, n.inputs["Vector"]), (n.outputs["Fac"], r.inputs[0]), (r.outputs[0], m.inputs[2]), (m.outputs[0], b.inputs["Base Color"]), (at, n2.inputs["Vector"]), (n2.outputs["Fac"], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
        b.inputs["Roughness"].default_value = .62
    return material("clay", f)


def picture(name, im):
    p = TMP / f"{name}.png"
    if not p.exists():
        im().save(p)
    return bpy.data.images.load(str(p), check_existing=True)


def carved(figure, color):
    """Gravura das cores do jogo (motifs.py) em relevo; fora do traço é transparente."""
    def f(nt, b):
        t, bp = node(nt, "TexImage"), node(nt, "Bump", _Strength=1, _Distance=.05)
        t.image = picture(figure.__name__, lambda: Image.fromarray((motifs.mask(figure) * 255).astype(np.uint8)))
        wire(nt, (t.outputs[0], b.inputs["Alpha"]), (t.outputs[0], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
        b.inputs["Base Color"].default_value = (*color, 1)
        b.inputs["Metallic"].default_value = .8 if color[0] > .7 else 0
        b.inputs["Roughness"].default_value = .3
    return material(f"carved{figure.__name__}{color}", f)


def filtered(name, mid, rim, light, light_rim, power, gloss=.6, blend=.5, end=.92, start=.12):
    """Vidro ou cachaça: filtra o que está atrás (miolo e beirada), soma luz própria e reflete."""
    def f(nt, b):
        lw = node(nt, "LayerWeight", _Blend=blend)
        a, z = ramp(nt, (start, mid), (end, rim)), ramp(nt, (start, light), (end, light_rim))
        t, em, ad = node(nt, "BsdfTransparent"), node(nt, "Emission", _Strength=power), node(nt, "AddShader")
        gl, fr, mu, mx = node(nt, "BsdfGlossy", _Roughness=.05), node(nt, "Fresnel", _IOR=1.45), node(nt, "Math", operation="MULTIPLY", _1=gloss), node(nt, "MixShader")
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        wire(nt, (lw.outputs["Facing"], a.inputs[0]), (lw.outputs["Facing"], z.inputs[0]), (a.outputs[0], t.inputs[0]), (z.outputs[0], em.inputs[0]), (t.outputs[0], ad.inputs[0]), (em.outputs[0], ad.inputs[1]),
             (fr.outputs[0], mu.inputs[0]), (mu.outputs[0], mx.inputs[0]), (ad.outputs[0], mx.inputs[1]), (gl.outputs[0], mx.inputs[2]), (mx.outputs[0], out.inputs[0]))
    return material(name, f)


def charred(power, ash):
    """Carvão rachado: a brasa aparece nas fendas, a cinza por cima."""
    def f(nt, b):
        tc = node(nt, "TexCoord").outputs["Object"]
        v, n = node(nt, "TexVoronoi", _Scale=5.5), node(nt, "TexNoise", _Scale=3, _Detail=5)
        v.feature = "DISTANCE_TO_EDGE"
        r, k, m, q = ramp(nt, (0, (1, 1, 1)), (.13, (0, 0, 0))), ramp(nt, (.42, (0, 0, 0)), (.58, (1, 1, 1))), node(nt, "MixRGB", blend_type="MULTIPLY", _0=1), node(nt, "MixRGB", blend_type="MULTIPLY", _0=1)
        q.inputs[2].default_value = (1, .16, .015, 1)
        z, c, bp = node(nt, "TexNoise", _Scale=4, _Detail=8), ramp(nt, (.62 - ash * .3, (.012, .010, .010)), (.72 - ash * .3, (.36, .34, .33))), node(nt, "Bump", _Strength=.8, _Distance=.05)
        wire(nt, (tc, v.inputs["Vector"]), (tc, n.inputs["Vector"]), (v.outputs["Distance"], r.inputs[0]), (n.outputs["Fac"], k.inputs[0]), (r.outputs[0], m.inputs[1]), (k.outputs[0], m.inputs[2]), (m.outputs[0], q.inputs[1]),
             (q.outputs[0], b.inputs["Emission Color"]), (tc, z.inputs["Vector"]), (z.outputs["Fac"], c.inputs[0]), (c.outputs[0], b.inputs["Base Color"]), (v.outputs["Distance"], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
        b.inputs["Emission Strength"].default_value, b.inputs["Roughness"].default_value = power, .9
    return material(f"charred{power}{ash}", f)


def bark():
    def f(nt, b):
        n, r, bp = node(nt, "TexNoise", _Scale=2.4, _Detail=8, _Distortion=.8), ramp(nt, (.36, (.045, .020, .010)), (.66, (.36, .185, .085))), node(nt, "Bump", _Strength=.9, _Distance=.05)
        wire(nt, (shifted(nt, (7, 7, 1.3)), n.inputs["Vector"]), (n.outputs["Fac"], r.inputs[0]), (r.outputs[0], b.inputs["Base Color"]), (n.outputs["Fac"], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
        b.inputs["Roughness"].default_value = .85
    return material("bark", f)


def heartwood():
    def f(nt, b):
        w, r = node(nt, "TexWave", _Scale=5.5, _Distortion=1.6, _Detail=2), ramp(nt, (0, (.52, .28, .11)), (1, (.80, .52, .25)))
        w.wave_type, w.rings_direction = "RINGS", "Z"
        wire(nt, (node(nt, "TexCoord").outputs["Object"], w.inputs["Vector"]), (w.outputs["Fac"], r.inputs[0]), (r.outputs[0], b.inputs["Base Color"]))
        b.inputs["Roughness"].default_value = .7
    return material("heartwood", f)

# ------------------------------------------------ formas


def link(o, parent=None):
    bpy.context.collection.objects.link(o)
    o.parent = parent
    return o


def empty(p=(0, 0, 0), parent=None):
    o = link(bpy.data.objects.new("e", None), parent)
    o.location = p
    return o


def mesh(v, faces, m, parent=None, smooth=True, p=(0, 0, 0)):
    me = bpy.data.meshes.new("m")
    me.from_pydata(np.asarray(v, float).tolist(), [], faces)
    me.materials.append(m)
    me.polygons.foreach_set("use_smooth", [smooth] * len(faces))
    o = link(bpy.data.objects.new("m", me), parent)
    o.location = p
    return o


def bevel(o, w, seg=2, angle=False):
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments = w, seg
    if angle:
        b.limit_method = "ANGLE"
    return o


def box(w, d, h, m, p=(0, 0, 0), parent=None, r=.012):
    v = [[x * w / 2, y * d / 2, z * h / 2] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    o = mesh(v, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], m, parent, False, p)
    return bevel(o, min(r, w * .3, d * .3, h * .3)) if r else o


def tube(r1, r2, h, m, p=(0, 0, 0), parent=None, seg=16, rot=None):
    a = np.linspace(0, 2 * PI, seg, endpoint=False)
    v = np.concatenate([np.c_[np.cos(a) * r1, np.sin(a) * r1, -h / 2 * np.ones(seg)], np.c_[np.cos(a) * r2, np.sin(a) * r2, h / 2 * np.ones(seg)]])
    o = mesh(v, [[i, (i + 1) % seg, seg + (i + 1) % seg, seg + i] for i in range(seg)] + [list(range(seg))[::-1], list(range(seg, 2 * seg))], m, parent, True, p)
    o.data.polygons.foreach_set("use_smooth", [seg > 7] * seg + [False] * 2)
    if rot:
        o.rotation_euler = rot
    return o


FRONT = (PI / 2, 0, 0)                                          # disco de frente para a câmera


def turned(profile, m, p=(0, 0, 0), parent=None, seg=56):
    """Peça de torno: perfil (raio, altura) girado."""
    pr, a = np.array(profile, float), np.linspace(0, 2 * PI, seg, endpoint=False)
    v = np.stack([np.outer(pr[:, 0], np.cos(a)), np.outer(pr[:, 0], np.sin(a)), np.outer(pr[:, 1], np.ones(seg))], 2).reshape(-1, 3)
    return mesh(v, [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(len(pr) - 1) for j in range(seg)], m, parent, True, p)


def slab(outline, d, m, p=(0, 0, 0), parent=None, r=.03):
    """Tábua recortada: contorno em XZ com espessura em Y."""
    n = len(outline)
    v = [(x, -d / 2, z) for x, z in outline] + [(x, d / 2, z) for x, z in outline]
    return bevel(mesh(v, [list(range(n)), list(range(n, 2 * n))[::-1]] + [[(i + 1) % n, i, n + i, n + (i + 1) % n] for i in range(n)], m, parent, False, p), r, 3, True)


def panel(w, h, m, p, parent):
    me = bpy.data.meshes.new("p")
    me.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [[0, 1, 2, 3]])
    me.uv_layers.new().data.foreach_set("uv", [0, 0, 1, 0, 1, 1, 0, 1])
    me.materials.append(m)
    o = link(bpy.data.objects.new("p", me), parent)
    o.location, o.rotation_euler = p, FRONT
    return o


def smooth(p, times=2):
    for _ in range(times):
        p = [p[0]] + [(a[0] * k + b[0] * (1 - k), a[1] * k + b[1] * (1 - k)) for a, b in zip(p, p[1:]) for k in (.75, .25)] + [p[-1]]
    return p


def oval(cx, cz, rx, rz, a0=0., a1=2 * PI, n=16):
    return [(cx + math.cos(t) * rx, cz + math.sin(t) * rz) for t in np.linspace(a0, a1, n, endpoint=a1 - a0 < 6.2)]


def limb(a, b, w, d, m, parent, r):
    """Tábua de um ponto a outro."""
    a, b = mathutils.Vector(a), mathutils.Vector(b)
    o = box(w, d, (b - a).length, m, (a + b) / 2, parent, r)
    o.rotation_mode, o.rotation_quaternion = "QUATERNION", (b - a).to_track_quat("Z", "Y")
    return o


def pipe(points, r, m, parent):
    for a, b in zip(points, points[1:]):
        o = tube(r, r, math.dist(a, b) * 1.08, m, tuple((x + y) / 2 for x, y in zip(a, b)), parent, 18)
        o.rotation_mode, o.rotation_quaternion = "QUATERNION", mathutils.Vector([y - x for x, y in zip(a, b)]).to_track_quat("Z", "Y")


def lamp(kind, p, power, color, size=.3, at=None, parent=None):
    li = bpy.data.lights.new("l", kind)
    li.energy, li.color = power, color
    if kind == "AREA":
        li.size = size
    else:
        li.shadow_soft_size = size
    o = link(bpy.data.objects.new("l", li), parent)
    o.location = p
    if at:
        o.rotation_euler = (mathutils.Vector(at) - mathutils.Vector(p)).to_track_quat("-Z", "Y").to_euler()


def lights(extra=False):
    """A luz do jogo: fogueira quente de baixo, luar frio por cima."""
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = (.16, .15, .20, 1), .8
    for p, e, c, s, z in (((-4, -6, 7), 620, (1, .92, .80), 2.6, 1.2), ((5, -4, 1.2), 420, (1, .45, .16), 2.2, 1.4), ((2, 5, 6), 420, (.45, .62, 1), 2.5, 1.6), ((0, -8, 1.5), 90, (1, .85, .7), 3, 1.2)):
        lamp("AREA", p, e, c, s, (0, 0, z))
    if extra:
        lamp("POINT", (-1, -3.2, 2.2), 70, (1, .86, .70), .8)

# ------------------------------------------------ balança


COLORS = [(.62, .028, .014), (.85, .48, .02), (.05, .34, .06)]
LEVEL, PIVOT = 1.92, 1.68                                       # altura dos pratos em repouso; eixo do travessão


def scale_base(g):
    mb, md = painted((.30, .018, .010), .58), wood((.36, .17, .07), .55, .8)
    slab([(-2.2, 0), (2.2, 0), (1.86, 1.24), (-1.86, 1.24)], 1.2, mb, (0, 0, .08), g, .07)
    box(4.6, 1.4, .18, md, (0, 0, .05), g, .05)
    box(3.9, 1.30, .15, md, (0, 0, 1.36), g, .05)
    for s in (-1, 1):
        slab([(-.19, 0), (0, -.25), (.19, 0), (0, .25)], .08, painted((.80, .45, .06), .66), (s * 1.60, -.60, .72), g, .02)
    e, r0, r1 = empty((0, -.72, .17), g), 1.12, .62
    slab(oval(0, 0, r0 + .09, r0 + .09, -.09, PI + .09, 48), .12, md, (0, .09, 0), e, .03)
    slab(oval(0, 0, r0, r0, 0, PI, 40), .04, enamel((.62, .50, .30)), (0, .02, 0), e, .005)
    # as cores viram onde o jogo avisa: 33% e 62%
    for lo, hi, color, n in ((0, 1 / 3, 0, 4), (1 / 3, .62, 1, 3), (.62, 1, 2, 4)):
        for i in range(n):
            a, b = PI * (1 - lo - (hi - lo) * i / n) - .022, PI * (1 - lo - (hi - lo) * (i + 1) / n) + .022
            slab(oval(0, 0, r0 * .96, r0 * .96, a, b, 6) + oval(0, 0, r1, r1, b, a, 6), .09, enamel(COLORS[color], .05), (0, -.03, 0), e, .018)


def scale_needle(g):
    e = empty((0, -.88, .17), g)
    slab([(-.11, -.06), (.11, -.06), (.06, .76), (0, 1.06), (-.06, .76)], .08, enamel((.03, .015, .01)), (0, 0, 0), e, .015)
    tube(.17, .17, .14, brass(), (0, -.03, 0), e, 28, FRONT)


def scale_beam(g):
    slab([(-1.45, -.08), (-1.45, .08), (0, .16), (1.45, .08), (1.45, -.08), (0, -.16)], .20, painted((.02, .20, .09), .62), (0, 0, PIVOT), g, .04)


WEIGHTS = [((-.66, .26), .35, .60), ((.02, .42), .31, .54), ((.66, .26), .27, .45), ((-.50, -.50), .235, .40), ((.08, -.58), .185, .31), ((.58, -.48), .15, .25)]


def scale_plate(g, side):
    x, md = side * 1.45, wood((.36, .17, .07), .55, .8)
    tube(.085, .085, 1.1, md, (x, 0, LEVEL - .55), g, 14)
    q = empty((x, 0, LEVEL), g)
    q.rotation_euler = (-.05, 0, 0)
    turned([(0, 0), (.92, 0), (1.04, .10), (1.08, .27), (1.02, .27), (.95, .13), (.88, .06), (.001, .06)], painted((.50, .24, .03), .58), (0, 0, 0), q, 10)
    if side > 0:                                                # os pesinhos: a medida a vencer
        for (px, py), r, h in WEIGHTS:
            m, r, h = painted((.55, .29, .04) if int(r * 100) % 2 else (.05, .17, .36), .64), r * .86, h * .86
            turned([(0, 0), (r * .96, 0), (r, h * .05), (r, h * .90), (r * .93, h), (r * .30, h * 1.02), (r * .24, h * 1.10), (r * .26, h * 1.17), (r * .52, h * 1.27), (r * .56, h * 1.37), (r * .40, h * 1.47), (.001, h * 1.50)],
                   m, (px * .86, py * .86, .05), q, 40)


def scale_log(g, kind):
    """Uma acha, de topo para a câmera; o jogo empilha seis."""
    side = {"wood": bark, "fire": lambda: charred(3.2, 0), "ember": lambda: charred(7, .12), "coal": lambda: charred(1.3, .75)}[kind]()
    top, r, seg = heartwood() if kind == "wood" else side, .27, 22
    a = np.linspace(0, 2 * PI, seg, endpoint=False)
    ir = r * (1 + .06 * np.sin(a * 3 + 2) + .03 * np.sin(a * 7))
    v = np.concatenate([np.c_[np.cos(a) * ir, np.sin(a) * ir, 0 * a + z] for z in (-.6, -.57, .6)])
    o = mesh(v, [[k * seg + j, k * seg + (j + 1) % seg, (k + 1) * seg + (j + 1) % seg, (k + 1) * seg + j] for k in range(2) for j in range(seg)] + [list(range(seg))[::-1], list(range(2 * seg, 3 * seg))], side, g)
    o.data.materials.append(top)
    for p in list(o.data.polygons)[-2:]:
        p.material_index, p.use_smooth = 1, False
    o.location, o.rotation_euler = (-1.45, 0, LEVEL + .06 + r), (-PI / 2, 0, 0)


def feather(cx, cz, length, a0, bend, w0, w1, n=10):
    x, z, a, up, down = cx, cz, a0, [], []
    for i in range(n + 1):
        t = i / n
        w = w0 + (w1 - w0) * t + .05 * math.sin(t * PI)
        up.append((x - math.sin(a) * w, z + math.cos(a) * w))
        down.append((x + math.sin(a) * w, z - math.cos(a) * w))
        x, z, a = x + math.cos(a) * length / n, z + math.sin(a) * length / n, a + bend / n
    return down + up[::-1]


def rooster(g, pose):
    """Galo de tábuas recortadas, espetado no travessão como cata-vento. pose: calm, proud, sing, low."""
    proud, low, sing = pose in ("proud", "sing"), pose == "low", pose == "sing"
    red, gold, green, blue, cream = painted((.36, .022, .012), .6), painted((.62, .34, .06), .62), painted((.02, .20, .10), .62), painted((.04, .14, .32), .62), painted((.72, .55, .32), .66)
    beak, ink = painted((.80, .46, .07), .72), enamel((.01, .01, .01))
    h = empty((0, -.16, PIVOT - .12), g)
    tube(.055, .055, .95, wood((.36, .17, .07), .5, .8), (0, 0, .45), h, 14)
    k, front = 1.22 if proud else 1. if low else 1.1, (.52 if proud else .34 if low else .42)
    b = empty((0, 0, .98 if low else 1.16), h)
    b.scale, b.rotation_euler = (k, k, k), (0, .34 if proud else -.42 if low else .06, 0)
    tail = empty((.27, .02, .10), b)
    tail.rotation_euler = (0, 1.15 if low else -.46 if proud else -.32, 0)
    for i, m in enumerate((green, blue, gold, red)):
        slab(feather(0, 0, .92 - .12 * i, 1.80 - .34 * i, -1.9, .088, .055), .09, m, (0, .05 * i - .05, 0), tail, .015)
    slab([(math.cos(t) * (.44 if math.cos(t) > 0 else front), math.sin(t) * (.28 if low else .34)) for t in np.linspace(0, 2 * PI, 32, endpoint=False)], .34, red, (0, 0, 0), b, .07)
    for x, z in ((-.62, 0), (-.45, -.18)) if low else ((-.62, .10), (-.66, -.08), (-.52, -.24), (-.38, .02), (-.36, -.18)):
        slab(oval(0, 0, .085, .085, PI * .5, PI * 1.5, 10), .04, cream, (x * front / .70, -.175, z), b, .008)
    wing = empty((-.08, -.20, .08), b)
    wing.rotation_euler = (0, .30 if low else -.32 if proud else 0, 0)
    for i, m in enumerate((gold, green, gold)):
        slab(feather(0, -.02 - .085 * i, .52 - .06 * i, -.05 - .10 * i, -.35, .07, .035), .07, m, (0, -.02 * i, 0), wing, .015)
    n = empty((-.27, 0, .12), b)
    n.rotation_euler = (0, -1.30 if low else .30 if sing else 0, 0)
    slab([(-.13, -.18), (.20, -.12), (.13, .22), (.12, .44), (0, .54), (-.13, .46), (-.16, .24)], .26, gold, (0, 0, 0), n, .05)
    for i in range(3):
        slab([(-.12 + .09 * i, -.10), (-.05 + .09 * i, -.10), (-.085 + .09 * i, -.24)], .05, green, (0, -.14, .02), n, .008)
    for x, z, r in ((-.11, .55, .08), (.01, .62, .10), (.13, .55, .085)):
        slab(oval(x, z, r, r * 1.25, n=14), .10, red, (0, 0, 0), n, .02)
    if sing:
        slab([(-.12, .47), (-.38, .56), (-.13, .38)], .12, beak, (0, 0, 0), n, .02)
        slab([(-.13, .36), (-.33, .24), (-.12, .29)], .12, beak, (0, 0, 0), n, .02)
        slab([(-.12, .40), (-.24, .38), (-.12, .33)], .08, enamel((.5, .02, .02)), (0, 0, 0), n, .01)
    else:
        slab([(-.13, .47), (-.40, .37), (-.14, .31)], .12, beak, (0, 0, 0), n, .02)
    slab([(-.18, .31), (-.08, .31), (-.08, .12), (-.17, .13)], .10, red, (0, -.03, 0), n, .03)
    tube(.058, .058, .04, enamel((.95, .88, .70)), (-.03, -.14, .41), n, 18, FRONT)
    if sing or low:
        slab([(-.09, 0), (.03, 0), (.03, .022), (-.09, .022)], .05, ink, (0, -.15, .40), n, .004)
    else:
        tube(.030, .030, .05, ink, (-.038, -.15, .41), n, 12, FRONT)

# ------------------------------------------------ botija


def coin(p, rot, parent, r=.21, face=True):
    e = empty(p, parent)
    e.rotation_euler = rot
    bevel(tube(r, r, .045, brass((1, .62, .12), .2), (0, 0, 0), e, 30), .012)
    if face:
        panel(r * 1.35, r * 1.35, carved(motifs.sol, (.75, .36, .05)), (0, 0, .026), e).rotation_euler = (0, 0, 0)


POT = [(0, 0), (.62, 0), (.72, .05), (1.12, .55), (1.30, 1.05), (1.24, 1.50), (1.02, 1.82), (.92, 1.96), (.98, 2.06), (1.10, 2.14), (1.10, 2.22), (1.02, 2.25), (.92, 2.18), (.84, 1.98), (.92, 1.80), (1.12, 1.45), (1.16, 1.05), (.98, .6), (.5, .14), (0, .12)]


def pot(g, holdout=False):
    parts = [turned(smooth(POT), clay(), (0, 0, 0), g, 72)]
    for s in (-1, 1):
        pts = [(s * (.98 + .42 * math.sin(t * PI)), 0, 2.02 - .62 * t) for t in np.linspace(0, 1, 9)]
        for a, b in zip(pts, pts[1:]):
            parts.append(tube(.10, .10, math.dist(a, b) * 1.25, clay(), ((a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2), g, 14, (0, math.atan2(b[0] - a[0], b[2] - a[2]), 0)))
    for i in range(22):                                         # losangos de engobe no ombro
        a = i * 2 * PI / 22
        o = slab([(-.09, 0), (0, -.11), (.09, 0), (0, .11)], .04, painted((.80, .58, .34), .62), (math.sin(a) * 1.165, -math.cos(a) * 1.165, 1.62), g, .01)
        o.rotation_euler = (-.62, 0, a)
        parts.append(o)
    for o in parts:
        o.is_holdout = holdout


GOLD = {1: (1.66, .08, .74, 44), 2: (1.72, .14, .78, 50), 3: (2.02, .22, .72, 56), 4: (2.16, .52, .96, 90), 5: (2.16, .72, 1.04, 110)}      # altura, monte, raio, moedas
SPILL = [(-1, -.62, 2.12, .9, -.5), (-.62, -.95, 2.05, 1.15, -.2), (.35, -1.06, 2.08, 1.05, .1), (.92, -.66, 2.10, .8, .7), (-1.24, -.42, 1.86, 1.2, -1), (1.10, -.62, 1.84, 1.2, .6), (-.72, -1.12, 1.76, 1.3, -.2), (.78, -1.08, 1.70, 1.3, .3)]


def gold(g, level):
    pot(g, True)
    rd, (h, dome, r, n) = np.random.default_rng(3), GOLD[level]
    turned([(.001, h - .06 + dome), (r * .5, h - .06 + dome * .74), (r * .93, h - .08)], brass((1, .62, .12), .2), (0, 0, 0), g, 30)
    for i in range(n):
        q, a = math.sqrt((i + .5) / n), i * 2.39996
        x, y = math.cos(a) * q * r * .95, math.sin(a) * q * r * .95
        z = h + dome * (1 - q * q) + rd.uniform(-.02, .05)
        coin((x, y, z), (rd.normal(0, .42) - y * .3, rd.normal(0, .42) + x * .3, rd.random() * 6), g, face=y < .2)
    if level == 5:                                              # transborda
        for x, y, z, rx, ry in SPILL:
            coin((x, y, z), (rx, ry, x), g)

# ------------------------------------------------ Seu Zé e o trapézio

SEAT, TOP, BIC = -1.02, 5.6, (.028, -.24)                       # onde ele senta; altura da verga; boca da torneira
FACE = dict(ie=.33, oe=.36, id=.33, od=.36, ar=.07, gr=.10, le=0, ld=0, lt=0, px=.03, pz=0, ri=0, w=.17, o=.08, c=.03, de=.05, me=-.05, md=-.05, bi=0)
FACES = dict(                                                   # sobrancelhas, pálpebras, olhar, boca, dentes e bigode
    angry=dict(ie=.17, id=.17, oe=.37, od=.40, ar=.02, gr=.15, le=.34, ld=.34, lt=.55, px=.065, pz=-.015, w=.19, o=.12, c=-.05, de=.2, me=.10, md=-.10),
    sulky=dict(ie=.19, id=.20, oe=.27, od=.27, ar=.02, gr=.15, le=.52, ld=.52, lt=.10, px=-.075, pz=-.03, w=.10, o=.035, c=-.05, de=0, me=-.13, md=-.13, bi=1),
    wary=dict(ie=.17, oe=.26, id=.33, od=.33, ar=.06, gr=.13, le=.55, ld=.12, lt=.15, px=.075, pz=-.02, w=.13, o=.03, c=.05, de=0, me=-.10, md=.06),
    happy={},
    lively=dict(ie=.38, oe=.39, id=.38, od=.39, ar=.10, o=.16, w=.20, c=.05, de=.06, me=.02, md=.02, px=.05),
    laugh=dict(ie=.36, oe=.33, id=.36, od=.33, ar=.12, ri=1, o=.27, w=.25, c=.08, de=.07, me=.10, md=.10))


def skin():
    return wood((.27, .115, .05), .55, 1.2)


def face(h, f):
    hair, ink, white, red, pe, y, zo = painted((.74, .70, .62), .76), enamel((.012, .008, .006)), enamel((.92, .88, .76)), painted((.55, .13, .07), .72), skin(), -.41, .09
    for s, inner, outer, lid in ((-1, f["ie"], f["oe"], f["le"]), (1, f["id"], f["od"], f["ld"])):
        cx = s * .23
        if f["ri"]:                                             # olho fechado de tanto rir
            slab(oval(cx, zo - .05, .14, .13, PI * .96, PI * .04, 14) + oval(cx, zo - .065, .105, .085, PI * .04, PI * .96, 14), .05, ink, (0, y, 0), h, .008)
        else:
            tube(.150, .150, .03, ink, (cx, y + .012, zo), h, 30, FRONT)
            tube(.135, .135, .05, white, (cx, y, zo), h, 30, FRONT)
            tube(.066, .066, .05, ink, (cx + f["px"], y - .022, zo + f["pz"]), h, 20, FRONT)
            tube(.02, .02, .03, white, (cx + f["px"] + .022, y - .045, zo + f["pz"] + .025), h, 10, FRONT)
            if lid > .04:
                r = .152
                xs = np.linspace(-r * .985, r * .985, 17)
                arc = np.sqrt(r * r - xs * xs)
                cut = np.clip(r * (1 - 2 * lid) + f["lt"] * s * xs, -arc * .98, arc * .98)
                slab([(cx + x, zo + a) for x, a in zip(xs, arc)] + [(cx + x, zo + c) for x, c in zip(xs[::-1], cut[::-1])], .10, pe, (0, y - .018, 0), h, .012)
        t = np.linspace(0, 1, 9)
        c, e = inner + (outer - inner) * t + f["ar"] * np.sin(t * PI), f["gr"] * (.62 + .38 * np.sin(t * PI)) / 2
        xs = .05 + .36 * t
        slab([(s * x, a + b) for x, a, b in zip(xs, c, e)] + [(s * x, a - b) for x, a, b in zip(xs[::-1], c[::-1], e[::-1])], .10, hair, (0, y - .055, 0), h, .02)
        if f["o"] > .05 and f["c"] > 0:
            tube(.095, .095, .04, red, (s * .375, y, -.13 + .05 * f["ri"]), h, 20, FRONT)
    w, o, c, shut = f["w"], max(.025, f["o"]), f["c"], f["de"] >= .15        # a boca, embaixo do bigode
    xs, z0 = np.linspace(-1, 1, 15), -.285 + .03 * f["ri"]
    up = z0 + c * xs * xs
    dn = up - o * (np.clip(1 - abs(xs) ** 6, .35, 1) if shut else np.sqrt(np.clip(1 - xs * xs * .98, 0, 1)))
    slab([(w * x, a) for x, a in zip(xs, up)] + [(w * x, a) for x, a in zip(xs[::-1], dn[::-1])], .05, painted((.30, .018, .012), .9), (0, y, 0), h, .01)
    if f["de"] > .01:
        k, b = .80, np.maximum(dn + .012, up - min(f["de"], o * .9))
        slab([(w * k * x, a - .012) for x, a in zip(xs, up)] + [(w * k * x, a) for x, a in zip(xs[::-1], b[::-1])], .05, enamel((.95, .92, .82)), (0, y - .018, 0), h, .006)
        if shut:
            for i in range(-3, 4):
                box(.010, .02, o * .92, ink, (w * k * i / 4, y - .045, z0 + c * .15 - o * .5), h, 0)
            box(w * 1.5, .02, .012, ink, (0, y - .045, z0 - o * .5), h, 0)
    if f["o"] > .2:
        slab(oval(0, z0 - o * .92, w * .55, .09, PI, 0, 12), .05, painted((.70, .10, .08), .9), (0, y - .012, 0), h, .01)
    if f["bi"]:
        slab([(-.12, -.335), (-.06, -.315), (.06, -.315), (.12, -.335), (.09, -.40), (-.09, -.40)], .15, painted((.42, .10, .07), .85), (0, y - .03, 0), h, .025)
    for s, m in ((-1, f["me"]), (1, f["md"])):                  # bigode: a ponta sobe, cai ou torce
        t = np.linspace(0, 1, 12)
        x, c, e = .02 + .42 * t, -.185 - .055 * np.sin(t * PI * .8) + m * t ** 2.2, (.062 + .030 * np.sin(np.clip(t * 1.4, 0, 1) * PI)) * (1 - t ** 3 * .86)
        slab([(s * a, b + d) for a, b, d in zip(x, c, e)] + [(s * a, b - d) for a, b, d in zip(x[::-1], c[::-1], e[::-1])], .11, hair, (0, y - .055, 0), h, .02)
    slab([(-.10, -.13), (.10, -.13), (.065, .12), (-.065, .12)], .20, pe, (0, y - .065, 0), h, .04)


def ze_head(g, name):
    f = {**FACE, **FACES[name]}
    red, straw = painted((.40, .022, .012), .6), wood((.66, .43, .17), .9, 2.2)
    frown = min(1, max(0, (.33 - (f["ie"] + f["id"]) / 2) / .16))
    h = empty((SEAT, .06, 1.62 - .05 * frown), g)
    h.rotation_euler = (.10 * frown - .05 - .10 * f["ri"], .04, .18)
    box(1, .78, .98, skin(), (0, 0, 0), h, .07)
    face(h, f)
    for s in (-1, 1):
        box(.10, .5, .50, painted((.70, .66, .58), .74), (s * .50, .05, .12), h, .03)
        box(.10, .18, .20, skin(), (s * .53, -.10, -.02), h, .04)
    turned([(.001, .48), (.28, .48), (.42, .41), (.50, .05), (.80, -.02), (.82, .04), (.52, .14)], straw, (0, .04, .46), h, 48)
    turned([(.505, .05), (.525, .06), (.505, .20), (.49, .20)], red, (0, .04, .46), h, 48)


def ze_body(g):
    cream, red = painted((.62, .55, .42), .70), painted((.40, .022, .012), .6)
    b = empty((SEAT, .12, 0), g)
    b.rotation_euler = (0, .03, 0)
    box(1.02, .56, 1.10, cream, (0, 0, .58), b, .09)
    box(.76, .06, .86, painted((.02, .20, .10), .64), (0, -.30, .50), b, .03)
    panel(.42, .42, carved(motifs.mandacaru, (.82, .62, .20)), (0, -.335, .62), b)
    box(.72, .60, .14, red, (0, -.01, 1.12), b, .05)


def ze_leg(g):
    """Uma peça só, da cintura à barra: malha contínua, com o joelho na beirada da tábua."""
    path, k = [(0, .06, .165), (0, -.12, .165), (0, -.30, .165), (0, -.47, .165)], .19
    n0 = len(path)
    path += [(0, -.47 - k * math.sin(a), -.025 + k * math.cos(a)) for a in np.linspace(0, PI / 2, 11)[1:]]
    end = path[-1]
    path += [(0, end[1], end[2] - d) for d in (.04, .09, .15, .24, .34, .44, .50, .505, .55, .595, .60)]
    c, seg = np.array(path, float), 24
    c[:, 0] += SEAT
    n, t = len(c), np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    a = np.linspace(0, 2 * PI, seg, endpoint=False)
    px, pz = [np.sign(v) * abs(v) ** .5 for v in (np.cos(a), np.sin(a))]
    ring = []
    for i in range(n):
        u = np.cross([1, 0, 0], t[i])
        w = (1 if i < n0 + 10 else 1 - .10 * (i - n0 - 10) / 11) * (1.10 if i >= n - 4 else 1)
        ring.append(c[i] + np.outer(px * .138 * w, [1, 0, 0]) + np.outer(pz * .140 * w, u))
    mesh(np.concatenate(ring), [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(n - 1) for j in range(seg)] + [list(range(seg))[::-1], list(range((n - 1) * seg, n * seg))],
         painted((.05, .13, .30), .80), g)
    boot, b = wood((.10, .045, .02), .5, 1), empty(tuple(c[-1]), g)
    box(.25, .26, .24, boot, (0, 0, -.04), b, .06)
    box(.32, .52, .20, boot, (0, -.12, -.165), b, .085)
    box(.335, .54, .05, painted((.03, .018, .012), .9), (0, -.12, -.262), b, .02)


TIP = {"rest": (BIC[0], -.40, 2.46), "pull": (BIC[0] - .355, -.40, 1.61), "offer": (-.06, -.72, 1.60), "sulk": (SEAT + .60, -.62, .34)}      # onde fica a mão


def ze_arm(g, pose):
    """Ombro, cotovelo e mão. De cara fechada ela descansa no joelho, longe do rosto: o fio sobe por fora do chapéu."""
    v, cream = mathutils.Vector, painted((.62, .55, .42), .70)
    sh, hand = v((SEAT + .42, -.08, .98)), v(TIP[pose])
    elbow = (sh + hand) / 2 + v({"rest": (-.06, -.30, -.30), "pull": (.10, -.30, -.30), "offer": (.10, -.30, -.30), "sulk": (.16, -.18, -.04)}[pose])
    limb(sh, elbow, .30, .30, cream, g, .08)
    limb(elbow, elbow.lerp(hand, .82), .24, .24, skin(), g, .07)
    m = empty(hand, g)
    box(.34, .26, .32, skin(), (0, 0, 0), m, .09)
    for i in range(3):
        box(.125, .20, .20, skin(), (-.11 + .11 * i, -.10, .09), m, .05)


def ze_lever(g):
    e = empty((BIC[0], BIC[1], 1.96), g)
    box(.085, .08, .50, brass(), (0, 0, .23), e, .03)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.095, segments=18, ring_count=10)
    o = bpy.context.object
    o.data.materials.append(painted((.40, .022, .012), .6))
    o.parent, o.location = e, (0, 0, .50)
    tube(.085, .085, .10, brass(), (0, 0, 0), e, 20, FRONT)


def ze_still(g):
    """A tábua e, em cima dela, o alambique com a serpentina até a boca da torneira."""
    copper, dark, x, a = brass((.92, .36, .16), .20), brass((.62, .24, .11), .32), -.34, (1.02, .40)
    box(3.95, .95, .15, wood((.40, .19, .08), .55, .7), (.09, 0, -.08), g, .04)
    for s in (-1, 1):
        turned([(.06, -.07), (.12, -.05), (.13, 0), (.12, .05), (.06, .07)], painted((.62, .46, .25), .85), (.09 + s * (3.95 / 2 - .13), 0, .05), g, 16)
    e = empty((.30, .10, 0), g)
    e.scale = (.80,) * 3
    tube(.62, .70, .42, flat((.33, .10, .05)), (*a, .21), e, 24)
    lamp("POINT", (a[0], -.9, .35), 14, (1, .42, .10), .2, None, e)
    turned(smooth([(.001, 0), (.60, .02), (.84, .30), (.90, .72), (.78, 1.10), (.46, 1.28), (.38, 1.34), (.38, 1.46), (.60, 1.68), (.62, 1.94), (.42, 2.22), (.17, 2.42), (.13, 2.60), (.001, 2.62)]), copper, (*a, .42), e, 64)
    for z, r in ((1.16, .915), (1.80, .40)):
        tube(r, r, .07, dark, (*a, z), e, 64)
    for i in range(12):
        t = i * PI / 6
        tube(.035, .035, .04, dark, (a[0] + math.cos(t) * .93, a[1] + math.sin(t) * .93, 1.16), e, 8, (PI / 2, 0, t + PI / 2))
    pipe([(*a, 2.98)] + [(a[0] + (x - a[0]) * t, a[1] - .62 * t, 3.02 + .24 * math.sin(t * PI) - .30 * t * t) for t in np.linspace(.05, 1, 12)] + [(x, -.22, 2.62), (x, -.22, 2.54)], .085, copper, e)
    tube(.13, .11, .26, brass(), (x, -.22, 2.42), e, 24)


NECK = ([.07, .12, 1.08, 1.20, 1.32, 1.45, 1.56, 1.62, 1.95], [.33, .395, .395, .375, .335, .245, .155, .132, .118])     # altura e raio por dentro do vidro
FULL = 1.59                                                     # nível cheio, na medida do frasco


def radius(z):
    return float(np.interp(z, *NECK))


def ze_bottle(g, part):
    """glass e lit: o vidro, sem e com o contorno azulado; liquid e shine: a cachaça cheia, apagada e acesa. O jogo corta no nível."""
    b = empty((BIC[0], BIC[1], 0), g)
    b.scale = (.80,) * 3
    k = 1 if part in ("lit", "shine") else 0
    if part in ("glass", "lit"):
        vi = filtered(f"vi{k}", (.90, .96, .94), (.20, .40, .38), (.05, .09, .09), (.10 + .05 * k, .26 + .30 * k, .26 + .90 * k), .35 + 1.7 * k, .9, .42, .90, .38)
        turned(smooth([(.001, .03), (.38, 0), (.44, .05), (.44, 1.10), (.38, 1.32), (.17, 1.60), (.14, 1.98), (.18, 2), (.18, 2.10), (.13, 2.10)]), vi, (0, 0, 0), b, 64)
        turned([(.145, 1.72), (.17, 1.74), (.17, 1.88), (.145, 1.90)], painted((.70, .52, .28), .7), (0, 0, 0), b, 30)

        def label(nt, s):
            t = node(nt, "TexImage")
            t.image = picture("label", paper)
            wire(nt, (t.outputs[0], s.inputs["Base Color"]))
            s.inputs["Roughness"].default_value = .8
        n = 14                                                  # rótulo pequeno, colado no vidro
        a, u = np.linspace(-.72, .72, n), np.linspace(0, 1, n)
        me = bpy.data.meshes.new("r")
        me.from_pydata([(math.sin(t) * .452, -math.cos(t) * .452, z) for z in (.20, .40) for t in a], [], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)])
        me.uv_layers.new().data.foreach_set("uv", [float(c) for i in range(n - 1) for c in (u[i], 0, u[i + 1], 0, u[i + 1], 1, u[i], 1)])
        me.materials.append(material("label", label))
        link(bpy.data.objects.new("r", me), b)
        return
    li = filtered(f"li{k}", (1, .76, .36), (.50, .13, .008), (1, .36, .010), (.50, .10, .002), .18 + .95 * k, .25, .5, .50)
    turned([(.001, .07), (.33, .07)] + [(radius(t), t) for t in np.linspace(.12, FULL, 50)] + [(.001, FULL)], li, (0, 0, 0), b, 56)
    rd, drop = np.random.default_rng(4), filtered(f"bo{k}", (1, .85, .5), (.95, .50, .10), (1, .55, .10), (1, .78, .34), .35 + .7 * k, 1, .6)
    for _ in range(26):
        r, z, t = .014 + .020 * rd.random(), .15 + rd.random() * 1.3, rd.random() * 2 * PI
        rr = (radius(z) - .06) * (.35 + .6 * rd.random())
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=12, ring_count=8)
        o = bpy.context.object
        o.data.materials.append(drop)
        o.parent, o.location = b, (math.cos(t) * rr, math.sin(t) * rr, z)
    if k:
        for z in (.25, .85, 1.4):
            lamp("POINT", (0, 0, z), 30, (1, .42, .05), .18, None, b)


def paper():
    from PIL import ImageDraw, ImageFont
    im = Image.new("RGB", (800, 200), (214, 196, 150))
    d = ImageDraw.Draw(im)
    for x in (0, 780):
        d.rectangle((x, 0, x + 20, 200), fill=(170, 34, 24))
    d.text((400, 104), "CACHAÇA", font=ImageFont.truetype(str(ROOT / "web/assets/Sancreek-Regular.ttf"), 150), anchor="mm", fill=(96, 14, 12))
    return im

# ------------------------------------------------ a tolda, para a entrada da música


def cloth(g, x0, x1, z0, z1, y, folds, m, seed=0):
    """Pano franzido de x0 a x1."""
    n, rows = folds * 10 + 1, 9
    x, k = np.linspace(x0, x1, n), np.random.default_rng(seed).uniform(-.5, .5, folds + 2)
    ph = np.linspace(0, folds, n)
    wave = np.cos(ph * 2 * PI + np.interp(ph, np.arange(folds + 2), k) * 2)
    v = [(a, y + .075 * w * (.55 + .45 * r / (rows - 1)), z1 + (z0 - z1) * r / (rows - 1)) for r in range(rows) for a, w in zip(x, wave)]
    return mesh(v, [[r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i] for r in range(rows - 1) for i in range(n - 1)], m, g)


def sign():
    from PIL import ImageDraw, ImageFont
    im = Image.new("RGB", (1520, 380), (150, 96, 50))
    grain = np.asarray(im).astype(float) * (.86 + .14 * np.sin(np.arange(380) * .21 + 3 * np.sin(np.arange(380) * .013))[:, None, None])
    im = Image.fromarray(grain.astype(np.uint8))
    font = ImageFont.truetype(str(ROOT / "web/assets/Sancreek-Regular.ttf"), 268)
    m = Image.new("L", im.size)
    ImageDraw.Draw(m).text((760, 200), "GUITARRÊRO", font=font, anchor="mm", fill=255)
    ImageDraw.Draw(im).text((760, 200), "GUITARRÊRO", font=font, anchor="mm", fill=(24, 10, 6), stroke_width=16, stroke_fill=(24, 10, 6))
    t = ((np.arange(380) - 90) / 220).clip(0, 1)[:, None]
    c = np.array([255, 232, 96]) * (1 - t) + np.array([236, 84, 20]) * t
    im.paste(Image.fromarray(np.repeat(c[:, None], 1520, 1).astype(np.uint8)), (0, 0), m)
    return im


def tent(g):
    """Tolda de mamulengo com a cortina fechada, a chita embaixo e o letreiro."""
    post, tile = wood((.40, .19, .08), .55, .7), painted((.30, .05, .03), .60)
    red = flat((.50, .010, .008), .8)
    for s in (-1, 1):
        box(.20, .24, 5.9, post, (s * 2.02, 0, 2.95), g, .04)
    box(4.7, .5, .20, post, (0, -.10, 2.36), g, .05)
    box(4.24, .26, .18, post, (0, 0, 4.82), g, .04)
    box(4.24, .26, .18, post, (0, 0, 6.0), g, .04)
    cloth(g, -1.94, 1.94, 2.40, 4.80, .20, 15, red, 1)
    cloth(g, -1.94, 1.94, 4.36, 4.78, -.02, 9, red, 2)
    cloth(g, -1.94, 1.94, 0, 2.30, .06, 9, red, 3)

    def board(nt, b):
        t = node(nt, "TexImage")
        t.image = picture("sign", sign)
        wire(nt, (t.outputs[0], b.inputs["Base Color"]), (t.outputs[0], b.inputs["Emission Color"]))
        b.inputs["Emission Strength"].default_value, b.inputs["Roughness"].default_value = .25, .6
    panel(3.90, 1.02, material("sign", board), (0, -.08, 5.41), g)
    for i in range(15):                                         # telhas
        turned([(.17, -.34), (.19, .34)], tile, (-2.32 + i * .331, -.12, 6.20), g, 14).rotation_euler = (-1.02, 0, 0)
    rd, leaf = np.random.default_rng(7), flat((.02, .13, .03))
    for i in range(23):                                         # chita: flores pintadas no pano
        row, col = divmod(i, 6)
        x, z = -1.62 + col * .65 + (row % 2) * .30, 2.0 - row * .52
        if x > 1.8:
            continue
        r = .20 + .05 * rd.random()
        e = empty((x, -.12, z), g)
        petal = flat([(.72, .30, .03), (.78, .62, .40), (.66, .05, .12)][i % 3])
        for a in (.5, 2.6, 4.4):
            slab(oval(math.cos(a) * r * 1.25, math.sin(a) * r * 1.25, r * .42, r * .30), .01, leaf, (0, .03, 0), e, 0)
        for k in range(6):
            a = k * PI / 3 + i
            slab(oval(math.cos(a) * r * .62, math.sin(a) * r * .62, r * .40, r * .40, n=12), .02, petal, (0, 0, 0), e, 0)
        slab(oval(0, 0, r * .28, r * .28, n=12), .02, flat((.10, .03, .01)), (0, -.02, 0), e, 0)

# ------------------------------------------------ a praça: casario de porta e janela e a plateia de costas


def plaster(color):
    """Parede caiada: tinta gasta, mancha de umidade e reboco irregular."""
    def f(nt, b):
        at = shifted(nt, (1, 1, 1))
        n, r = node(nt, "TexNoise", _Scale=1.7, _Detail=9, _Roughness=.68), ramp(nt, (.36, [c * .42 for c in color]), (.60, color))
        q, k, m = node(nt, "TexNoise", _Scale=3.4, _Detail=8, _Roughness=.7), ramp(nt, (.66, (0, 0, 0)), (.69, (1, 1, 1))), node(nt, "MixRGB")
        z, bp, bq = node(nt, "TexNoise", _Scale=16, _Detail=5), node(nt, "Bump", _Strength=.7, _Distance=.03), node(nt, "Bump", _Strength=.8, _Distance=-.05)
        m.inputs[2].default_value = (.17, .105, .07, 1)         # onde o reboco caiu aparece o barro
        wire(nt, (at, n.inputs["Vector"]), (at, q.inputs["Vector"]), (at, z.inputs["Vector"]), (n.outputs["Fac"], r.inputs[0]), (q.outputs["Fac"], k.inputs[0]), (k.outputs[0], m.inputs[0]), (r.outputs[0], m.inputs[1]), (m.outputs[0], b.inputs["Base Color"]),
             (z.outputs["Fac"], bp.inputs["Height"]), (k.outputs[0], bq.inputs["Height"]), (bp.outputs[0], bq.inputs["Normal"]), (bq.outputs[0], b.inputs["Normal"]))
        b.inputs["Roughness"].default_value = .92
    return material(f"plaster{color}", f)


def house(g, w, h, wall, trim, holes, tiles):
    """holes: (x, "porta", "acesa" ou "janela"); tiles: beiral de telhas; sem ele, platibanda."""
    pw, pt, dark, glow = plaster(wall), plaster(trim), wood((.10, .055, .03), .7), enamel((.95, .46, .10), .55)
    box(w, 1.4, h, pw, (0, .7, h / 2), g, .03)
    box(w + .02, 1.5, .34, plaster(tuple(c * .5 for c in wall)), (0, .7, .17), g, .02)       # rodapé
    for s in (-1, 1):
        box(.16, .12, h, pt, (s * (w / 2 - .08), -.02, h / 2), g, .02)
    if tiles:
        clay_, n = painted((.34, .085, .035), .56), round(w / .21)
        box(w + .14, .5, .08, dark, (0, -.05, h - .02), g, .02)
        for row in range(3):
            for i in range(n):
                turned([(.115, -.30), (.10, .30)], clay_, ((i + .5 - n / 2) * w / n, -.20 + row * .36, h + .10 + row * .21), g, 12).rotation_euler = (-1.03, 0, 0)
    else:
        box(w + .10, .34, .10, pt, (0, -.04, h - .02), g, .03)
        box(w + .06, .26, .07, pt, (0, -.02, h - .62), g, .02)
        for i in range(round(w / .42)):
            box(.20, .10, .24, pt, ((i + .5 - round(w / .42) / 2) * w / round(w / .42), -.01, h - .34), g, .03)
        slab(oval(0, 0, w * .23, .34, 0, PI, 20), .2, pt, (0, .06, h + .02), g, .03)
    for x, kind in holes:
        hw, hh, z = (.72, 1.72, .86) if kind == "porta" else (.70, .92, 1.36)
        e = empty((x, 0, z), g)
        box(hw + .26, .12, hh + .26, pt, (0, -.02, .03), e, .03)
        box(hw + .02, .10, hh + .02, dark, (0, -.05, 0), e, 0)
        if kind == "acesa":
            box(hw - .06, .04, hh - .06, glow, (0, -.09, 0), e, 0)
            for a, b in ((hw, .05), (.05, hh)):
                box(a, .05, b, dark, (0, -.12, 0), e, .01)
            for s in (-1, 1):                                   # folhas abertas
                box(.30, .04, hh, painted((.05, .12, .13), .62), (s * (hw / 2 + .24), -.12, 0), e, .01)
            lamp("AREA", (0, -.35, .1), 9, (1, .55, .18), .7, (0, -3, -1.6), e)
            lamp("POINT", (0, -.7, 0), 16, (1, .50, .15), .2, None, e)
        else:
            leaf = painted((.05, .12, .13) if kind == "janela" else (.20, .06, .03), .60)
            for s in (-1, 1):
                box(hw / 2 - .03, .06, hh - .04, leaf, (s * hw / 4, -.10, 0), e, .015)
                for q in (-.25, .25):
                    box(hw / 2 - .16, .03, hh * .36, leaf, (s * hw / 4, -.14, q * hh), e, .02)
    box(w + .1, .9, .10, plaster((.20, .17, .16)), (0, -.35, .03), g, .03)                   # calçada


def dusk(view):
    """Noite na praça: luar frio por cima e a luz quente da tolda, que nas casas vem da direita e na plateia vem da frente dela."""
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = (.10, .13, .26, 1), .42
    if view == "casa":
        lamp("AREA", (6.5, -4.5, 1.6), 560, (1, .42, .13), 1.2, (0, 0, 1.4))
        lamp("AREA", (-5, -5, 8), 150, (.42, .56, 1), 2.5, (0, 0, 1.5))
    else:
        lamp("AREA", (0, 3.6, 3.0), 1300, (1, .46, .14), 3.4, (0, 0, .9))
        for s in (-1, 1):                                       # o varal de lâmpadas, por cima e um pouco atrás
            lamp("AREA", (s * 3.4, .5, 3.4), 260, (1, .52, .20), .7, (0, 0, 1))
        lamp("AREA", (-3, -5, 3), 20, (.45, .58, 1), 2.5, (0, 0, 1))


def person(g, kind):
    """Boneco de costas para nós, sentado num tamborete: tronco e ombros de pano, cabeça de madeira, cabelo ou chapéu de palha."""
    shirt = {"chapeu": (.30, .235, .16), "coque": (.26, .035, .11), "menina": (.05, .13, .30)}[kind]
    skin, hair = wood((.27, .115, .045), .5), wood((.030, .017, .012), .6, 2.2)

    def weave(nt, b):
        t, n, m = node(nt, "TexWave", _Scale=3.2, _Distortion=.4), node(nt, "TexNoise", _Scale=60, _Detail=3), node(nt, "MixRGB", blend_type="MULTIPLY", _0=.6 if kind == "menina" else .22)
        t.bands_direction = "Z" if kind == "menina" else "X"
        r, bp, at = ramp(nt, (.45, (.35, .5, .8)), (.55, (1, 1, 1))), node(nt, "Bump", _Strength=.4, _Distance=.02), node(nt, "TexCoord").outputs["Object"]
        m.inputs[1].default_value = (*shirt, 1)
        wire(nt, (at, t.inputs["Vector"]), (at, n.inputs["Vector"]), (t.outputs["Fac"], r.inputs[0]), (r.outputs[0], m.inputs[2]), (m.outputs[0], b.inputs["Base Color"]), (n.outputs["Fac"], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
        b.inputs["Roughness"].default_value = .95
    cloth_ = material(f"weave{kind}", weave)
    body = turned(smooth([(.02, 1.02), (.22, 1.01), (.62, .90), (.74, .62), (.66, .1), (.70, -.32), (.01, -.36)]), cloth_, (0, 0, 0), g)
    body.scale = (1, .62, 1)
    for s in (-1, 1):
        a = turned(smooth([(.01, .14), (.17, .10), (.20, -.2), (.16, -.86), (.01, -.90)]), cloth_, (s * .72, .02, .72), g, 24)
        a.rotation_euler = (0, -s * .13, 0)
    seat = wood((.30, .15, .065), .6)
    turned(smooth([(.01, .06), (.74, .06), (.79, .0), (.74, -.07), (.01, -.07)]), seat, (0, 0, -.50), g).scale = (1, .7, 1)
    for s in (-1, 1):
        for y in (-.30, .34):
            limb((s * .50, y, -.52), (s * .64, y * 1.3, -1.56), .12, .12, seat, g, .02)
        limb((s * .56, -.34, -1.12), (s * -.56, -.34, -1.12), .07, .07, seat, g, .02) if s > 0 else None
    if kind == "chapeu":                                        # calça e sandália, por trás do tamborete
        for s in (-1, 1):
            limb((s * .30, .42, -.45), (s * .28, .55, -1.45), .30, .30, flat((.05, .06, .10)), g, .10)
            box(.24, .46, .10, seat, (s * .28, .50, -1.50), g, .04)
    else:                                                       # saia rodada, caída por cima do assento
        ang, k = np.linspace(0, 2 * PI, 96, endpoint=False), 7
        rings = [(.68, -.22, 0), (.80, -.42, .01), (.86, -.70, .04), (.92, -1.02 if kind == "coque" else -.86, .07)]
        v = [(math.cos(t) * (r + w * math.cos(t * 13)), math.sin(t) * (r + w * math.cos(t * 13)) * .72, z) for r, z, w in rings for t in ang]
        mesh(v, [[i * 96 + j, i * 96 + (j + 1) % 96, (i + 1) * 96 + (j + 1) % 96, (i + 1) * 96 + j] for i in range(3) for j in range(96)], cloth_, g)
    turned([(.17, .9), (.15, 1.25)], skin, (0, 0, 0), g, 24)
    turned(smooth([(.27, 0), (.23, .06), (.19, .10)]), cloth_, (0, 0, .95), g, 24)            # gola
    head = turned(smooth([(.01, -.42), (.22, -.40), (.36, -.16), (.37, .14), (.26, .36), (.01, .42)]), skin if kind == "chapeu" else hair, (0, 0, 1.56), g)
    head.scale = (1, .95, 1)
    for s in (-1, 1):
        o = turned(smooth([(.01, -.10), (.07, 0), (.01, .10)]), skin, (s * .37, .02, 1.50), g, 16)
        o.scale = (.6, 1, 1)
    if kind == "chapeu":
        turned(smooth([(.385, -.10), (.39, .06), (.30, .24)]), hair, (0, -.012, 1.50), g)

        def straw(nt, b):
            t, n, m, bp = node(nt, "TexWave", _Scale=9, _Distortion=1.2, _Detail=2), node(nt, "TexNoise", _Scale=26, _Detail=4), node(nt, "Math", operation="MULTIPLY"), node(nt, "Bump", _Strength=.9, _Distance=.03)
            t.wave_type, t.rings_direction = "RINGS", "Z"
            r, at = ramp(nt, (.12, (.26, .13, .035)), (.42, (.72, .46, .17))), node(nt, "TexCoord").outputs["Object"]
            wire(nt, (at, t.inputs["Vector"]), (at, n.inputs["Vector"]), (t.outputs["Fac"], m.inputs[0]), (n.outputs["Fac"], m.inputs[1]), (m.outputs[0], r.inputs[0]), (r.outputs[0], b.inputs["Base Color"]), (m.outputs[0], bp.inputs["Height"]), (bp.outputs[0], b.inputs["Normal"]))
            b.inputs["Roughness"].default_value = .8
        hat = empty((0, 0, 1.70), g)
        turned(smooth([(.01, .44), (.24, .45), (.34, .34), (.39, .03), (.60, -.03), (.82, .05), (.83, .03), (.60, -.06), (.38, -.02)]), material("straw", straw), (0, 0, 0), hat)
        turned([(.385, .02), (.372, .13)], enamel((.24, .02, .02)), (0, 0, .01), hat)
        hat.rotation_euler = (.05, .04, 0)
    elif kind == "coque":
        turned(smooth([(.01, -.18), (.17, -.14), (.20, 0), (.16, .14), (.01, .18)]), hair, (0, -.02, 2.08), g)
        turned([(.13, -.03), (.14, 0), (.13, .03)], enamel((.55, .05, .06)), (0, -.02, 1.95), g)
    else:
        for s in (-1, 1):
            turned(smooth([(.01, .16), (.13, .12), (.15, -.02), (.10, -.18), (.01, -.24)]), hair, (s * .45, -.02, 1.58), g, 24).rotation_euler = (0, -s * .3, 0)
            turned([(.08, -.03), (.10, 0), (.08, .03)], enamel((.80, .08, .06)), (s * .37, -.02, 1.70), g, 16).rotation_euler = (0, s * 1.2, 0)

# ------------------------------------------------ câmeras e folha


SCALE = dict(size=(560, 480), eye=(0, -10, 3.4), at=(0, 0, 1.95), mm=54)
JAR = dict(size=(440, 440), eye=(0, -9, 5.0), at=(0, 0, 1.36), mm=72)
COIN = dict(size=(120, 120), eye=(0, -9, 2.5), at=(0, 0, 0), mm=130)
ZE = dict(size=(580, 620), eye=(.09, -13, 2.6), at=(.09, 0, 1.62), mm=71, extra=True)
TENT = dict(size=(640, 860), eye=(0, -17, 3.3), at=(0, 0, 3.12), mm=88)
PARTS = {"S_BASE": (SCALE, scale_base), "S_NEEDLE": (SCALE, scale_needle), "S_BEAM": (SCALE, scale_beam), "S_PLATE0": (SCALE, scale_plate, -1), "S_PLATE1": (SCALE, scale_plate, 1)}
PARTS |= {f"S_LOG{i}": (SCALE, scale_log, k) for i, k in enumerate(("wood", "fire", "ember", "coal"))}
PARTS |= {f"S_COCK{i}": (SCALE, rooster, k) for i, k in enumerate(("calm", "proud", "sing", "low"))}
PARTS |= {"J_POT": (JAR, pot)} | {f"J_GOLD{i}": (JAR, gold, i) for i in GOLD}
PARTS |= {f"J_COIN{i}": (COIN, lambda g, r: coin((0, 0, 0), r, g, 1), r) for i, r in enumerate(((.9, .2, 0), (1.35, .5, 0), (.35, -.4, 0)))}
PARTS |= {"Z_STILL": (ZE, ze_still), "Z_BODY": (ZE, ze_body), "Z_LEG": (ZE, ze_leg), "Z_LEVER": (ZE, ze_lever)}
PARTS |= {f"Z_HEAD{i}": (ZE, ze_head, k) for i, k in enumerate(FACES)} | {f"Z_ARM{i}": (ZE, ze_arm, k) for i, k in enumerate(TIP)}
PARTS |= {f"Z_{k.upper()}": (ZE, ze_bottle, k) for k in ("glass", "lit", "liquid", "shine")}
PARTS |= {"T_TENT": (TENT, tent)}
HOUSE = dict(size=(330, 330), eye=(0, -26, 2.6), at=(0, 0, 1.72), mm=196, night="casa")
CROWD = dict(size=(200, 350), eye=(0, -12, 2.5), at=(0, 0, .42), mm=102.5, night="gente")
PARTS |= {"T_HOUSE0": (HOUSE, house, 3.9, 2.9, (.10, .27, .20), (.62, .56, .44), ((-1.15, "acesa"), (.95, "porta")), False),
          "T_HOUSE1": (HOUSE, house, 3.6, 2.6, (.46, .10, .055), (.60, .52, .40), ((-1.05, "porta"), (.95, "janela")), True),
          "T_HOUSE2": (HOUSE, house, 3.3, 3.3, (.13, .22, .42), (.64, .58, .48), ((-.85, "porta"), (.85, "acesa")), False),
          "T_HOUSE3": (HOUSE, house, 4.1, 2.5, (.58, .34, .08), (.62, .56, .46), ((-1.4, "janela"), (0, "porta"), (1.4, "acesa")), True)}
PARTS |= {f"T_CROWD{i}": (CROWD, person, k) for i, k in enumerate(("chapeu", "coque", "menina"))}
# A perna é esculpida no eixo do tronco (knee) e o jogo a repete em leg0 e leg1, de um lado e do outro; o .072 é a perspectiva: o joelho está mais perto da câmera que o tronco.
# Pontos que o jogo precisa: eixos, assento das achas, boca da torneira, mãos e a ponta dos fios, em pontos da folha
MARKS = {"S": (SCALE, {"needle": (0, -.88, .17), "pivot": (0, 0, PIVOT), "left": (-1.45, 0, LEVEL), "right": (1.45, 0, LEVEL), "log": (-1.45, -.6, LEVEL + .33), "log_x": (-1.45 + .55, -.6, LEVEL + .33), "log_z": (-1.45, -.6, LEVEL + .80), "foot": (0, -.7, -.04), "fire": (-1.45, -.6, LEVEL + .5)}),
         "J": (JAR, {"mouth": (0, -.3, 2.2), "foot": (0, -.6, 0)}),
         "T": (TENT, {"left": (-1.92, .1, 2.46), "right": (1.92, .1, 4.72)}),
         "Z": (ZE, {"top": (.09, 0, TOP), "rope0": (.09 - 1.845, 0, .1), "rope1": (.09 + 1.845, 0, .1), "knee": (SEAT, -.66, -.02), "leg0": (SEAT + .072 - .245, -.66, -.02), "leg1": (SEAT + .072 + .245, -.66, -.02), "neck": (SEAT, .06, 1.15), "crown": (SEAT - .05, .05, 2.42), "lever": (BIC[0], BIC[1], 1.96),
                    "spout": (BIC[0], -.10, 1.83), "bottom": (BIC[0], BIC[1], .056), "full": (BIC[0], BIC[1], FULL * .8), "wide": (BIC[0] + .316, BIC[1], .4), "fire": (1.116, -.4, .16), "shoulder": (SEAT + .42, -.08, .98),
                    **{f"hand{i}": (p[0], p[1], p[2] + .14) for i, p in enumerate(TIP.values())}})}


def camera(eye, at, mm, size, **_):
    sc = bpy.context.scene
    c = link(bpy.data.objects.new("cam", bpy.data.cameras.new("cam")))
    c.data.sensor_width, c.data.lens, c.location = 36, mm, eye
    c.rotation_euler = (mathutils.Vector(at) - mathutils.Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = size
    bpy.context.view_layer.update()
    return sc, c


def shoot(path, spp=32, **view):
    dusk(view["night"]) if "night" in view else lights(view.get("extra"))
    sc, _ = camera(**view)
    sc.render.engine = "CYCLES"
    for k, v in dict(samples=spp, use_adaptive_sampling=True, adaptive_threshold=.035, use_denoising=True, denoiser="OPENIMAGEDENOISE", max_bounces=3, diffuse_bounces=2, glossy_bounces=2, transparent_max_bounces=40, caustics_reflective=False,
                     caustics_refractive=False, sample_clamp_indirect=3).items():
        setattr(sc.cycles, k, v)
    v, r, i = sc.view_settings, sc.render, sc.render.image_settings
    v.view_transform, v.look, v.exposure = "Standard", "None", -.1
    r.film_transparent, r.threads_mode, r.threads = True, "FIXED", 3
    if hasattr(i, "media_type"):
        i.media_type = "IMAGE"
    i.file_format, i.color_mode, i.color_depth = "OPEN_EXR", "RGBA", "16"
    r.filepath = str(TMP / "x.exr")
    bpy.ops.render.render(write_still=True)
    develop(path, *view["size"])


def develop(path, w, h):
    """Luz somada não estoura para o amarelo: guarda a cor e aumenta a cobertura só até deixar ver através."""
    im = bpy.data.images.load(str(TMP / "x.exr"))
    p = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(p)
    p = p.reshape(h, w, 4)[::-1].astype(float) * [.93, .93, .93, 1]
    c, a = np.maximum(p[..., :3], 0), np.clip(p[..., 3], 0, 1)
    a2 = np.where(a > .985, 1, 1 - (1 - a) * np.exp(-np.clip(c.max(-1) - a, 0, None) * .42))
    q = c / np.maximum(a2, 1e-4)[..., None]
    mq = q.max(-1)
    hue = q * np.where(mq > 1, 1 / np.maximum(mq, 1e-6), 1)[..., None]
    br = np.clip((mq - 1) * .30, 0, .70)[..., None]
    warm = np.clip(.5 + (hue[..., :1] - hue[..., 2:3]) * 1.2, 0, 1)
    warm = warm * warm * (3 - 2 * warm)
    hue = hue * (1 - br) + (np.array([1, .56, .045]) * warm + np.array([.45, .80, 1]) * (1 - warm)) * br
    q = np.where((a < .985)[..., None], hue, np.clip(q, 0, 1))
    s = np.where(q <= .0031308, q * 12.92, 1.055 * np.maximum(q, 1e-6) ** (1 / 2.4) - .055)
    Image.fromarray((np.dstack([s, a2]).clip(0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(path)


def marks():
    from bpy_extras.object_utils import world_to_camera_view
    out = {}
    for k, (view, pts) in MARKS.items():
        clear()
        sc, c = camera(**view)
        w, h = view["size"]
        out[k] = {n: [round(q.x * w, 1), round((1 - q.y) * h, 1)] for n, p in pts.items() for q in [world_to_camera_view(sc, c, mathutils.Vector(p))]}
    return out


def pack(folder):
    """Folha com as peças recortadas; at: canto de cada recorte na imagem do conjunto."""
    items, x, y, row, width, pos, at = [], 0, 0, 0, 1400, {}, {}
    for n in PARTS:
        im = Image.open(folder / f"{n}.png")
        b = im.getchannel("A").point(lambda v: 255 if v > 6 else 0).getbbox()
        items.append((n, im.crop(b), b))
    for n, im, b in sorted(items, key=lambda r: -r[1].height):
        if x + im.width > width:
            x, y, row = 0, y + row + 2, 0
        pos[n], at[n] = [x, y, im.width, im.height], [b[0], b[1]]
        x, row = x + im.width + 2, max(row, im.height)
    sheet = Image.new("RGBA", (width, y + row))
    for n, im, _ in items:
        sheet.paste(im, tuple(pos[n][:2]))
    sheet.save(OUT, lossless=True, quality=100, method=6)
    OUT.with_suffix(".json").write_text(json.dumps({"pos": pos, "at": at, "marks": json.loads((folder / "marks.json").read_text())}, separators=(",", ":")) + "\n")
    print(sheet.size, OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    if sys.argv[1] == "junta":
        pack(Path(sys.argv[2]))
        sys.exit()
    import bpy
    import mathutils
    folder = Path(sys.argv[1])
    folder.mkdir(exist_ok=True)
    (folder / "marks.json").write_text(json.dumps(marks()))
    for name in sys.argv[2].split(",") if len(sys.argv) > 2 else PARTS:
        view, build, *args = PARTS[name]
        clear()
        build(empty(), *args)
        shoot(folder / f"{name}.png", **view)
        print("ok", name, flush=True)
    os._exit(0)
