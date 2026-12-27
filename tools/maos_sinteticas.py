#!/usr/bin/env python3
"""Mãos sintéticas: medem a leitura da câmera sem câmera (tests/maos/) e desenham os sinais de Libras (web/assets/mao/sinais.webp).

Uso (pip install bpy mediapipe opencv-python), à mão:
  python3 tools/maos_sinteticas.py fotos  GLB_DIR pasta/ [PARTE/TOTAL]   imagens das poses e das sequências, já espelhadas como selfie
  python3 tools/maos_sinteticas.py ler    hand_landmarker.task pasta/    lê as imagens no MediaPipe e grava tests/maos/*.json
  python3 tools/maos_sinteticas.py letras GLB_DIR hand_landmarker.task pasta/ [PARTE/TOTAL]   as seis letras lidas, para tests/maos/letras.json
  python3 tools/maos_sinteticas.py cartas GLB_DIR pasta/                 tests/maos/letras.webp, as mesmas letras para o teste da web
  python3 tools/maos_sinteticas.py clipe  GLB_DIR pasta/                 tests/maos/gestos.webp, a câmera de mentira do teste da web
  python3 tools/maos_sinteticas.py sinais GLB_DIR pasta/                 folha das letras V E A U L O

GLB_DIR tem left.glb e right.glb do generic-hand de @webxr-input-profiles/assets (MIT, web/assets/mao/LICENCA.txt).

As contas da pose ficam num espaço só para as duas mãos, em cm: X para o lado do polegar, Y para os dedos, Z para fora da palma.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FINGERS = ["thumb", "index", "middle", "ring", "pinky"]
PARTS = [["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"]] + [
    ["phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"]] * 4
CHAIN = [[(f if f == "thumb" else f + "-finger") + "-" + p for p in ps] for f, ps in zip(FINGERS, PARTS)]
PINCH = ["pinca_indicador", "pinca_medio", "pinca_anelar"]
VARIATIONS = 12

# ------------------------------------------------ poses: ângulos em graus a partir da malha em repouso (quase reta)
# dedo: dobra na base, para o lado (+ = para o polegar), dobra no meio, dobra na ponta
# polegar: atravessa a palma, sai para a frente, gira no próprio eixo, dobra na base, dobra na ponta
OPEN, LOOSE, SHUT = (0, 0, 2, 2), (22, 0, 32, 18), (82, 0, 100, 50)
THUMB, THUMB_LOOSE, THUMB_IN = (0, 0, 0, 0, 0), (5, 12, 0, 10, 12), (38, 32, 25, 25, 30)
UP = (-3, 0, 0, 0)

# contatos: (parte, parte, folga em cm). Parte: ("pad", dedo) polpa, e o dedo cede; ("tip", dedo) ponta, e o dedo fica na pose;
# ("back" costas | "side" lado do polegar | "edge" o outro lado, dedo, osso, quanto ao longo dele)
POSES = {
    "aberta": ([THUMB, OPEN, OPEN, OPEN, OPEN], []),
    "relaxada": ([THUMB_LOOSE, LOOSE, LOOSE, (26, 0, 36, 20), (28, 0, 36, 20)], []),
    "punho": ([THUMB_IN, SHUT, SHUT, SHUT, SHUT], [(("pad", 0), ("back", 2, 1, .45), 0)]),
    "V": ([THUMB_IN, (-3, 9, 0, 0), (-3, -9, 0, 0), SHUT, SHUT], [(("pad", 0), ("back", 3, 1, .55), 0)]),
    "E": ([(40, 20, 0, 45, 45), (30, -2, 105, 58), (32, 0, 105, 58), (32, 0, 105, 58), (32, 4, 99, 58)],
          [(("tip", 1), ("edge", 0, 1, .8), 0), (("tip", 2), ("edge", 0, 2, .3), 0), (("tip", 3), ("edge", 0, 2, 1), 0)]),
    "E_aberto": ([(36, 24, 0, 40, 40), (24, -2, 88, 40), (26, 0, 88, 40), (26, 0, 88, 40), (26, 4, 84, 40)], []),      # a outra forma do E, sem encostar no polegar
    "A": ([(8, 14, 0, 0, 0), SHUT, SHUT, SHUT, SHUT], [(("pad", 0), ("side", 1, 1, .1), 0)]),
    "U": ([THUMB_IN, (-3, -4, 0, 0), (-3, 5, 0, 0), SHUT, SHUT], [(("pad", 0), ("back", 3, 1, .55), 0)]),
    "L": ([(-8, 0, 0, -6, -6), (-3, 3, 0, 0), SHUT, SHUT, SHUT], []),
    "O": ([(34, 58, 20, 38, 38), (58, -4, 52, 46), (58, 0, 52, 46), (58, 4, 52, 46), (58, 8, 52, 46)],
          [(("pad", 0, 2, 1), ("pad", 2, 2, 1), .1), (("pad", 0, 2, 1), ("pad", 1, 2, 1), 1), (("pad", 0, 2, 1), ("pad", 3, 2, 1), 1.2),
           (("pad", 3, 2, 1), ("pad", 4, 2, 1), 1.2)]),
    "R": ([THUMB_IN, (8, -13, 6, 2), (-12, 15, 8, 4), SHUT, SHUT], [(("pad", 0), ("back", 3, 1, .55), 0)]),
    "S": ([THUMB_IN, SHUT, SHUT, SHUT, SHUT], [(("pad", 0), ("back", 2, 1, .3), 0)]),
    "I": ([THUMB_IN, SHUT, SHUT, SHUT, UP], [(("pad", 0), ("back", 2, 1, .45), 0)]),
    "C": ([(8, 42, 15, 8, 12), (32, 0, 42, 22), (32, 0, 42, 22), (32, 0, 42, 22), (32, 0, 42, 22)], []),
    "B": ([(50, 25, 10, 35, 40), (-3, -4, 0, 0), UP, (-3, 5, 0, 0), (-3, 10, 0, 0)], []),
    "W": ([THUMB_IN, (-3, 9, 0, 0), UP, (-3, -8, 0, 0), (76, 0, 85, 45)], [(("pad", 0), ("back", 4, 1, .8), 0)]),
    "5": ([(-10, 0, 0, -4, -4), (-3, 7, 0, 0), UP, (-3, -7, 0, 0), (-3, -12, 0, 0)], []),
}
for k, name in enumerate(PINCH, 1):
    fingers = [(15, 0, 18, 10)] * 4
    fingers[k - 1] = (45, 0, 45, 25)
    thumb = (10 + 8 * k, 30, 15, 12, 18)
    POSES[name] = ([thumb] + fingers, [(("pad", 0), ("pad", k), 0)])
    POSES["quase_" + name[6:]] = ([thumb] + fingers, [(("pad", 0), ("pad", k), 3)])

LOW = np.radians([-20, -15, -25, -10, -10] + [-12, -16, 0, 0] * 4)
HIGH = np.radians([65, 60, 45, 60, 75] + [92, 16, 108, 65] * 4)


def about(axis, a):
    x, y, z = axis
    c, s = math.cos(a), math.sin(a)
    k = 1 - c
    return np.array([[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
                     [z * x * k - y * s, z * y * k + x * s, c + z * z * k]])


def unit(v):
    return v / np.linalg.norm(v)


class Hand:
    """Esqueleto da malha: ângulos -> transformação de cada osso, e o ajuste que encosta as polpas sem um dedo atravessar o outro."""

    def __init__(self, heads, bend, verts, owner):
        self.rest = [np.array([heads[b] for b in c]) for c in CHAIN]
        self.bend = [np.array([unit(bend[b]) for b in c]) for c in CHAIN]
        self.palm = np.array([heads[f + "-finger-metacarpal"] for f in FINGERS[1:]])
        self.balls = []                                             # (dedo ou 5 = palma, osso, centro, raio)
        for f, chain in enumerate(CHAIN):
            for j in range(3):
                a, b = self.rest[f][j], self.rest[f][j + 1]
                skin = verts[owner == chain[j]]
                t = np.clip((skin - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
                r = np.median(np.linalg.norm(skin - a - t[:, None] * (b - a), axis=1))
                self.balls += [(f, j, a + (b - a) * u, r) for u in np.linspace(.1, 1 if j == 2 else .9, 5)]
        for f in range(1, 5):
            self.balls += [(5, 0, self.palm[f - 1] + (self.rest[f][0] - self.palm[f - 1]) * u, 1.15) for u in np.linspace(.1, .95, 6)]
        self.who = np.array([(f, j) for f, j, _, _ in self.balls])
        self.mid = np.array([c for _, _, c, _ in self.balls])
        self.rad = np.array([r for *_, r in self.balls])
        i, j = np.triu_indices(len(self.balls), 1)
        far = np.linalg.norm(self.mid[i] - self.mid[j], axis=1) - self.rad[i] - self.rad[j]
        ok = (self.who[i, 0] != self.who[j, 0]) & ((far > .1) | ((self.who[i, 1] > 0) & (self.who[j, 0] < 5)))
        ok &= ~((self.who[i, 0] == 0) & (self.who[i, 1] == 0))      # a base do polegar é carne da palma
        self.i, self.j = i[ok], j[ok]

    def bones(self, q):
        """(R, t) de cada osso, em relação ao repouso."""
        out, n = [], 0
        for f in range(5):
            rest, bend = self.rest[f], self.bend[f]
            along = unit(rest[1] - rest[0])
            front = np.cross(bend[0], along)
            if f == 0:
                turns = [about(front, -q[1]) @ about(bend[0], q[0]) @ about(along, q[2]), about(bend[1], q[3]), about(bend[2], q[4])]
                n = 5
            else:
                turns = [about(front, -q[n + 1]) @ about(bend[0], q[n]), about(bend[1], q[n + 2]), about(bend[2], q[n + 3])]
                n += 4
            r, t, chain = np.eye(3), np.zeros(3), []
            for k, turn in enumerate(turns):
                t = r @ (rest[k] - turn @ rest[k]) + t
                r = r @ turn
                chain.append((r, t))
            out.append(chain)
        return out

    def spot(self, bones, where):
        kind, f, *at = where
        j, u = at if at else (2, 1 if kind == "tip" else .72)
        a, b = self.rest[f][j], self.rest[f][j + 1]
        side = self.bend[f][j]
        out = {"pad": np.cross(side, unit(b - a)), "side": side, "tip": unit(b - a), "edge": -side, "back": -np.cross(side, unit(b - a))}[kind]
        r, t = bones[f][j]
        reach = self.rad[(self.who[:, 0] == f) & (self.who[:, 1] == j)][0]
        return r @ (a + (b - a) * u + out * reach) + t, r @ out

    def cost(self, q, goal, touch):
        bones = self.bones(q)
        loose = {w[1] for a, b, _ in touch for w in (a, b) if w[0] == "pad"} | {0}
        out = [(q - goal) * np.repeat([(1.5 if f else .6) if f in loose else 4 for f in range(5)], [5, 4, 4, 4, 4])]
        for a, b, gap in touch:
            (pa, na), (pb, nb) = self.spot(bones, a), self.spot(bones, b)
            out += [(pa - pb) * 4 if not gap else [4 * (np.linalg.norm(pa - pb) - gap)], (na + nb) * (.2 if gap or b[0] == "edge" else .5)]
        c = np.array([bones[f][j][0] @ m + bones[f][j][1] if f < 5 else m for (f, j), m in zip(self.who, self.mid)])
        gap = np.linalg.norm(c[self.i] - c[self.j], axis=1) - (self.rad[self.i] + self.rad[self.j]) * .96
        out.append(np.minimum(gap, 0) * 5)
        return np.concatenate(out)

    def solve(self, goal, touch, q=None, steps=40):
        """Mínimos quadrados: fica perto da pose pedida, encosta o que é para encostar e desfaz o que se atravessa."""
        q, damp = np.clip(goal if q is None else q, LOW, HIGH), .05
        r = self.cost(q, goal, touch)
        for _ in range(steps):
            jac = np.array([(self.cost(q + d, goal, touch) - r) / 1e-4 for d in np.eye(len(q)) * 1e-4]).T
            new = np.clip(q - np.linalg.solve(jac.T @ jac + damp * np.eye(len(q)), jac.T @ r), LOW, HIGH)
            rn = self.cost(new, goal, touch)
            if rn @ rn < r @ r:
                done = r @ r - rn @ rn < 1e-5
                q, r, damp = new, rn, damp / 3
                if done:
                    break
            else:
                damp *= 5
        return q

    def gap(self, q, k):
        b = self.bones(q)
        return float(np.linalg.norm(self.spot(b, ("pad", 0))[0] - self.spot(b, ("pad", k))[0]))


def angles(name):
    return np.radians(np.concatenate(POSES[name][0]).astype(float))


# ------------------------------------------------ Blender: malha, pele, luz e foto


class Studio:
    def __init__(self, glb, size=(640, 480), samples=16, sleeve=((0, .9), (.15, 1), (1, 1.05), (6, 1.15), (30, 1.5))):
        global bpy, Matrix
        import bpy
        from mathutils import Matrix
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = s = bpy.context.scene
        self.rig, self.mesh, self.frame = {}, {}, {}
        for side in ("left", "right"):
            self.load(Path(glb) / (side + ".glb"), side)
        r = s.render
        r.engine, r.film_transparent, r.use_persistent_data = "CYCLES", True, True
        r.resolution_x, r.resolution_y = size
        s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = samples, samples > 16, 3  # na foto, o grão faz as vezes do ruído da câmera
        s.view_settings.view_transform = "Standard"
        self.cam = self.put(bpy.data.cameras.new("cam"))
        self.cam.data.sensor_fit, self.cam.data.angle = "VERTICAL", math.radians(48)
        s.camera = self.cam
        self.key = self.put(bpy.data.lights.new("key", "AREA"))
        self.key.data.size = 40
        s.world = bpy.data.worlds.new("w")
        s.world.use_nodes = True
        self.sleeve = self.tube(sleeve)

    def put(self, data):
        o = bpy.data.objects.new(data.name, data)
        self.scene.collection.objects.link(o)
        return o

    def load(self, path, side):
        old = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        new = [o for o in bpy.data.objects if o not in old]
        rig = next(o for o in new if o.type == "ARMATURE")
        mesh = next(o for o in new if o.type == "MESH" and o.parent == rig)
        for o in new:
            if o not in (rig, mesh):
                bpy.data.objects.remove(o)
        head = {b.name: np.array(b.head_local) * 100 for b in rig.data.bones}
        up = unit(head["middle-finger-phalanx-proximal"] - head["wrist"])
        out = head["index-finger-phalanx-proximal"] - head["pinky-finger-phalanx-proximal"]
        out = unit(out - up * (out @ up))
        front = np.cross(out, up) * (1 if side == "right" else -1)
        m = np.array([out, up, front])                              # Blender -> espaço da pose; na esquerda é espelhado
        base = head["middle-finger-phalanx-proximal"]
        self.frame[side] = (m, base)
        bpy.context.view_layer.objects.active = mesh
        bpy.ops.object.select_all(action="DESELECT")
        mesh.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=1e-5)                 # a costura das texturas abriria fendas ao alisar
        bpy.ops.object.mode_set(mode="OBJECT")
        mesh.modifiers.clear()
        mesh.modifiers.new("liso", "SUBSURF").levels = 2
        bpy.ops.object.convert(target="MESH")
        mesh.data.shade_smooth()
        verts = (np.array([v.co for v in mesh.data.vertices]) * 100 - base) @ m.T
        names = [g.name for g in mesh.vertex_groups]
        owner = np.array([names[max(v.groups, key=lambda g: g.weight).group] for v in mesh.data.vertices])
        sign = 1 if side == "right" else -1
        bend = {b.name: -m @ np.array(b.x_axis) * sign for b in rig.data.bones}
        head = {n: m @ (h - base) for n, h in head.items()}
        self.hand, self.head = Hand(head, bend, verts, owner), head  # a direita, lida por último, serve às duas: são espelhadas
        self.paint(mesh, verts)
        for w in ("ARMATURE", "CORRECTIVE_SMOOTH"):
            mod = mesh.modifiers.new(w, w)
            if w == "ARMATURE":
                mod.object, mod.use_deform_preserve_volume = rig, True
            else:                                                   # sem ele a dobra funda do dedo murcha
                mod.iterations, mod.factor = 6, .5
        self.rig[side], self.mesh[side] = rig, mesh

    def paint(self, mesh, verts):
        """Guarda em cada ponto o que o material precisa: quanto é palma (r) e quanto é unha (g)."""
        color = np.zeros((len(verts), 4), np.float32)
        color[:, 3] = 1
        normal = np.array([v.normal for v in mesh.data.vertices])
        normal = normal @ list(self.frame.values())[-1][0].T
        color[:, 0] = np.clip(normal[:, 2] * 1.2 + .5, 0, 1)
        for f in range(5):
            a, b = [np.array(self.head[n]) for n in CHAIN[f][2:4]]
            rig = self.hand
            along, back = unit(b - a), -np.cross(rig.bend[f][2], unit(b - a))
            side = np.cross(along, back)
            p = verts - b
            u, v = p @ along, p @ side
            wide = rig.rad[(rig.who[:, 0] == f) & (rig.who[:, 1] == 2)][0]
            shape = 1 - ((np.abs((u + .25 * wide) / (.95 * wide)) ** 3) + np.abs(v / (.72 * wide)) ** 3)
            color[:, 1] = np.maximum(color[:, 1], np.clip(shape * 3, 0, 1) * np.clip(normal @ back * 4 - 1, 0, 1) * (np.linalg.norm(p, axis=1) < 2))
        layer = mesh.data.color_attributes.new("tinta", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", color.ravel())

    def tube(self, steps):
        """Manga: cobre o corte do punho da malha. steps: (altura, largura) de cada anel."""
        ring = 32
        v = [(3.4 * w * math.cos(a), -y, 2.5 * w * math.sin(a)) for y, w in steps for a in np.linspace(0, 2 * math.pi, ring, False)]
        f = [(k * ring + i, k * ring + (i + 1) % ring, (k + 1) * ring + (i + 1) % ring, (k + 1) * ring + i)
             for k in range(len(steps) - 1) for i in range(ring)] + [tuple(range(ring)), tuple(range(len(v) - 1, len(v) - 1 - ring, -1))]
        me = bpy.data.meshes.new("manga")
        me.from_pydata(v, [], f)
        me.shade_smooth()
        o = self.put(me)
        me.materials.append(bpy.data.materials.new("manga"))
        me.materials[0].use_nodes = True
        return o

    def dress(self, mat):
        for m in self.mesh.values():
            m.data.materials.clear()
            m.data.materials.append(mat)

    def pose(self, side, q, turn=(0, 0, 0), at=(0, 0), far=45):
        """turn: graus em volta de X, Y e Z da câmera; at: onde a mão fica na imagem, em cm; far: distância."""
        rig = self.rig[side]
        m, base = self.frame[side]
        for f, chain in enumerate(self.hand.bones(q)):
            for n, bone in enumerate(CHAIN[f]):
                r, t = chain[min(n, 2)]
                d = np.eye(4)
                d[:3, :3] = m.T @ r @ m
                d[:3, 3] = (m.T @ t + base - d[:3, :3] @ base) / 100
                rig.pose.bones[bone].matrix = Matrix(d) @ rig.data.bones[bone].matrix_local
        x, y, z = np.radians(turn)
        r = about((0, 0, 1), z) @ about((0, 1, 0), y) @ about((1, 0, 0), x)
        flip = np.diag([1 if side == "right" else -1, 1, 1])
        hub = np.array([0, -2, 0])                                  # gira em volta do meio da palma
        w = np.eye(4)
        w[:3, :3] = r @ flip @ m * 100
        w[:3, 3] = -r @ (flip @ m @ base + hub) + [*at, 0]
        rig.matrix_world = Matrix(w)
        wrist = flip @ self.head["wrist"]
        w = np.eye(4)
        w[:3, :3], w[:3, 3] = r, r @ (wrist + [0, -1.6, 0] - hub) + [*at, 0]
        self.sleeve.matrix_world = Matrix(w)
        self.cam.matrix_world = Matrix.Translation((0, 0, far))
        for s, o in self.mesh.items():
            o.hide_render = s != side

    def light(self, where, power, color, ambient):
        d = Matrix.Translation(where)
        self.key.matrix_world = d @ d.to_translation().to_track_quat("Z", "Y").to_matrix().to_4x4()
        self.key.data.energy, self.key.data.color = power, color
        bg = self.scene.world.node_tree.nodes["Background"]
        bg.inputs[0].default_value, bg.inputs[1].default_value = (*ambient, 1), 1

    def shoot(self, path):
        import cv2
        self.scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        return cv2.imread(str(path), cv2.IMREAD_UNCHANGED)


def tint(mat):
    """Nós comuns aos dois materiais: principled, tinta da malha (palma, unha) e um misturador."""
    mat.use_nodes = True
    nt = mat.node_tree
    a = nt.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "tinta"
    split = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(a.outputs[0], split.inputs[0])

    def mix(fac, x, y):
        n = nt.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        nt.links.new(fac, n.inputs[0])
        for slot, v in ((6, x), (7, y)):
            nt.links.new(v, n.inputs[slot]) if hasattr(v, "links") else setattr(n.inputs[slot], "default_value", (*v, 1))
        return n.outputs[2]

    def noise(scale, detail=3, stretch=None):
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
        at = nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"]
        if stretch:
            k = nt.nodes.new("ShaderNodeMapping")
            k.inputs["Scale"].default_value = stretch
            nt.links.new(at, k.inputs[0])
            at = k.outputs[0]
        nt.links.new(at, n.inputs["Vector"])
        return n.outputs[0]

    def bump(height, strength, dist):
        n = nt.nodes.new("ShaderNodeBump")
        n.inputs["Strength"].default_value, n.inputs["Distance"].default_value = strength, dist
        nt.links.new(height, n.inputs["Height"])
        nt.links.new(n.outputs[0], nt.nodes["Principled BSDF"].inputs["Normal"])
    return nt, nt.nodes["Principled BSDF"], split.outputs, mix, noise, bump


def skin(tone):
    """tone: 0 claro, 1 escuro. A palma escurece bem menos que o dorso."""
    mat = bpy.data.materials.new("pele")
    nt, p, (palm, nail, _), mix, noise, bump = tint(mat)
    back = np.array([.72, .42, .29]) * (1 - tone) + np.array([.07, .032, .02]) * tone
    inner = np.array([.75, .43, .31]) * (1 - tone) + np.array([.33, .17, .11]) * tone
    c = mix(palm, back, inner)
    c = mix(noise(9), c, inner * [1, .72, .68])
    nt.links.new(mix(nail, c, back * .5 + np.array([.4, .24, .2])), p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = .5
    bump(noise(120), .15, .1)
    return mat


def wood():
    mat = bpy.data.materials.new("madeira")
    nt, p, (palm, nail, _), mix, noise, bump = tint(mat)
    grain = noise(7, 6, (6, 6, .7))
    c = mix(grain, (.30, .095, .018), (.95, .46, .11))
    nt.links.new(mix(nail, c, (1, .56, .19)), p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = .42
    bump(noise(16, 1), .5, .25)                                     # marca de formão
    return mat


# ------------------------------------------------ folha dos sinais

VIEW = {"O": (0, -66, 0), "A": (0, 8, 0)}                            # o buraco do O só aparece de lado


def signs(glb, out):
    from PIL import Image
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    studio = Studio(glb, (768, 768), 48, ((0, .92), (.2, 1.05), (1.1, 1.08), (1.4, 1)))
    studio.dress(wood())
    studio.sleeve.data.materials[0] = wood()
    studio.light((-34, -10, 28), 34000, (1, .6, .28), (.07, .05, .06))
    top = studio.put(bpy.data.lights.new("alto", "AREA"))
    top.data.size, top.data.energy, top.data.color = 20, 26000, (1, .8, .58)
    d = Matrix.Translation((22, 38, 18))
    top.matrix_world = d @ d.to_translation().to_track_quat("Z", "Y").to_matrix().to_4x4()
    sheet = Image.new("RGBA", (768 * 6, 768))
    for i, c in enumerate("VEAULO"):
        studio.pose("right", studio.hand.solve(angles(c), POSES[c][1]), turn=VIEW.get(c, (0, 0, 0)), at=(0, -.9), far=100)
        studio.cam.data.angle = math.radians(13)
        studio.shoot(out / f"sinal_{c}.png")
        sheet.paste(Image.open(out / f"sinal_{c}.png"), (768 * i, 0))
    sheet.save(out / "sinais.png")
    small = sheet.resize((256 * 6, 256), Image.LANCZOS)
    dest = ROOT / "web/assets/mao/sinais.webp"
    dest.parent.mkdir(exist_ok=True)
    small.save(dest, quality=86, method=6)
    print(dest, dest.stat().st_size)


# ------------------------------------------------ fotos da medida


def backdrop(rng, light):
    import cv2
    base = rng.uniform(50, 190) + rng.uniform(-35, 35, 3)
    img = np.full((480, 640, 3), base, np.float32)
    if rng.random() < .6:                                           # parede com manchas, como um cômodo fora de foco
        for cells, k in ((3, 32), (8, 22), (24, 9)):
            spots = rng.normal(0, k, (cells, cells, 1)) + rng.normal(0, k / 3, (cells, cells, 3))
            img += cv2.resize(spots.astype(np.float32), (640, 480), interpolation=cv2.INTER_CUBIC)
    return img * light


def snap(studio, rng, tone, dim, path, side, q, **view):
    import cv2
    raw = path.with_suffix(".png")
    rgba = studio.shoot(raw).astype(np.float32)
    raw.unlink()
    a = rgba[..., 3:] / 255
    img = rgba[..., :3] * a + backdrop(rng, .35 if dim else 1) * (1 - a)
    img = cv2.GaussianBlur(img, (0, 0), .7) + rng.normal(0, 7 if dim else 2.5, img.shape)
    cv2.imwrite(str(path), np.clip(img, 0, 255).astype(np.uint8)[:, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])


def scenery(studio, rng, n):
    """Pele, luz e manga de uma variação. Devolve (tom, pouca luz?)."""
    tone, dim = (n * 5 % VARIATIONS) / (VARIATIONS - 1), n % 3 == 2
    studio.dress(skin(tone))
    studio.sleeve.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*rng.uniform(.02, .6, 3), 1)
    k = .22 if dim else 1
    warm = rng.uniform(.65, 1)
    studio.light((rng.uniform(-45, 45), rng.uniform(5, 55), rng.uniform(35, 70)), 42000 * k, (1, (1 + warm) / 2, warm), np.array([.42, .4, .4]) * k)
    return tone, dim


def photos(glb, out, part="0/1"):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    k, total = map(int, part.split("/"))
    studio = Studio(glb)
    jobs = [(p, s, n) for p in POSES for n in range(VARIATIONS) for s in (0, 1)] + [(p, s, -1) for p in PINCH for s in (0, 1)]
    solved = {}
    for job, (name, side, n) in enumerate(jobs):
        still = n >= 0
        if job % total != k or (out / f"{name}-{side}-{n if still else 'seq.json'}{'.jpg' if still else ''}").exists():
            continue
        rng = np.random.default_rng(1000 + job)
        if name not in solved:
            solved[name] = studio.hand.solve(angles(name), POSES[name][1])
        hand = ["left", "right"][side]
        if still:
            goal = angles(name) + np.radians(rng.normal(0, 3.5, 21))
            q = studio.hand.solve(goal, POSES[name][1], solved[name] + goal - angles(name), 6)
            view = dict(turn=(rng.uniform(-15, 15), rng.uniform(-15, 15), rng.uniform(-20, 20)), far=rng.uniform(32, 60))
            view["at"] = rng.uniform(-1, 1, 2) * [.2, .1] * view["far"]
            tone, dim = scenery(studio, rng, n)
            studio.pose(hand, q, **view)
            snap(studio, rng, tone, dim, out / f"{name}-{side}-{n}.jpg", hand, q)
            continue
        a = angles("aberta")
        tone, dim = scenery(studio, rng, PINCH.index(name) * 2 + side)
        view = dict(turn=(rng.uniform(-8, 8), rng.uniform(-8, 8), rng.uniform(-10, 10)), far=rng.uniform(38, 48))
        wall, gaps = int(rng.integers(1 << 30)), []
        for i, t in enumerate([0, .12, .35, .65, .9, 1, 1, .88, .6, .3, .1, 0]):
            q = a + (solved[name] - a) * t
            gaps.append(round(studio.hand.gap(q, PINCH.index(name) + 1), 2))
            studio.pose(hand, q, **view)
            snap(studio, np.random.default_rng(wall), tone, dim, out / f"{name}-{side}-seq{i:02}.jpg", hand, q)
        (out / f"{name}-{side}-seq.json").write_text(json.dumps(gaps))


def letters(glb, model, out, part="0/1"):
    """Os seis sinais, as duas formas do E e o O de frente e de lado: tests/maos/letras.json, um pedaço por processo; depois é juntar os pedaços numa lista só."""
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions, vision
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    k, total = map(int, part.split("/"))
    eye = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(model)), num_hands=1))
    studio, got, solved = Studio(glb), [], {}
    jobs = [(c, side, n) for c in ("V", "E", "E_aberto", "A", "U", "L", "O", "O") for side in (0, 1) for n in range(VARIATIONS)]
    for job, (c, side, n) in enumerate(jobs):
        if job % total != k:
            continue
        rng = np.random.default_rng(7000 + job)
        goal = angles(c) + np.radians(rng.normal(0, 4, 21))
        solved.setdefault(c, studio.hand.solve(angles(c), POSES[c][1]))
        q = studio.hand.solve(goal, POSES[c][1], solved[c] + goal - angles(c), 6)
        turned = rng.uniform(25, 75) if c == "O" and job >= len(jobs) - 2 * VARIATIONS else rng.uniform(-22, 22)
        tone, dim = scenery(studio, rng, n)
        studio.pose(["left", "right"][side], q, turn=(rng.uniform(-18, 18), turned * (-1 if side else 1), rng.uniform(-18, 18)), far=rng.uniform(32, 55))
        path = out / f"letra-{job}.jpg"
        snap(studio, rng, tone, dim, path, side, q)
        r = eye.detect(mp.Image.create_from_file(str(path)))
        got.append({"pose": c[0], "side": side, "n": n, "turn": round(turned), "points": [[round(p.x, 4), round(p.y, 4)] for p in r.hand_landmarks[0]] if r.hand_landmarks else None})
    (out / f"letras-{k}.json").write_text(json.dumps(got))


def clip(glb, out):
    """Folha com que o teste da web faz as vezes da câmera: uma linha por dedo (os três da esquerda, dois da direita), oito passos da mão aberta à pinça."""
    from PIL import Image
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    studio, w, h = Studio(glb), 200, 300
    sheet = Image.new("RGB", (w * 8, h * 5))
    for row, (name, side) in enumerate([(p, 0) for p in PINCH] + [(p, 1) for p in PINCH[:2]]):
        rng, a = np.random.default_rng(4), angles("aberta")
        end = studio.hand.solve(angles(name), POSES[name][1])
        for i, t in enumerate([0, .15, .35, .6, .8, .92, 1, 1]):
            tone, dim = scenery(studio, np.random.default_rng(4), 1)
            q = a + (end - a) * t
            studio.pose(["left", "right"][side], q, turn=(4, 0, 4), far=34)
            snap(studio, np.random.default_rng(9), tone, dim, out / "passo.jpg", side, q)
            sheet.paste(Image.open(out / "passo.jpg").crop((160, 0, 480, 480)).resize((w, h), Image.LANCZOS), (i * w, row * h))
    sheet.save(ROOT / "tests/maos/gestos.webp", quality=66, method=6)


def cards(glb, out):
    """As seis letras com a mão esquerda (em cima) e a direita, para a câmera de mentira do teste da web: tests/maos/letras.webp."""
    from PIL import Image
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    studio, w, h = Studio(glb), 200, 300
    sheet = Image.new("RGB", (w * 6, h * 2))
    for i, c in enumerate("VEAULO"):
        q = studio.hand.solve(angles(c), POSES[c][1])
        for side in (0, 1):
            tone, dim = scenery(studio, np.random.default_rng(4), 1)
            studio.pose(["left", "right"][side], q, turn=(0, (55 if c == "O" else 0) * (-1 if side else 1), 0), far=34)
            snap(studio, np.random.default_rng(9), tone, dim, out / "carta.jpg", side, q)
            sheet.paste(Image.open(out / "carta.jpg").crop((160, 0, 480, 480)).resize((w, h), Image.LANCZOS), (i * w, side * h))
    sheet.save(ROOT / "tests/maos/letras.webp", quality=66, method=6)


# ------------------------------------------------ leitura no MediaPipe


def read(model, out):
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions, vision
    out, mode = Path(out), vision.RunningMode

    def reader(running):
        return vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=model), num_hands=2, running_mode=running))

    def grab(r, i=0):
        return [[round(v, 4) for v in (p.x, p.y, p.z)] for p in r.hand_landmarks[i]]

    def image(name):
        return mp.Image.create_from_file(str(out / name))
    hands, still = [], reader(mode.IMAGE)
    print("pose, lidas de quantas, rótulo igual à mão de verdade")
    for name in POSES:
        got = []
        for side in (0, 1):
            for n in range(VARIATIONS):
                r = still.detect(image(f"{name}-{side}-{n}.jpg"))
                if r.hand_landmarks:
                    label = r.handedness[0][0]
                    got.append({"pose": name, "side": side, "n": n, "points": grab(r), "handed": label.category_name, "score": round(label.score, 3)})
        same = sum(h["handed"] == ["Left", "Right"][h["side"]] for h in got)
        print(f"{name:16} {len(got):2}/{2 * VARIATIONS}  {same}/{len(got)}")
        hands += got
    moves = []
    for finger, name in enumerate(PINCH, 1):
        for side in (0, 1):
            gaps, video = json.loads((out / f"{name}-{side}-seq.json").read_text()), reader(mode.VIDEO)
            frames = [video.detect_for_video(image(f"{name}-{side}-seq{i:02}.jpg"), i * 33) for i in range(len(gaps))]
            moves.append({"finger": finger, "side": side, "touch": gaps.index(min(gaps)), "gap": gaps,
                          "frames": [grab(r) if r.hand_landmarks else None for r in frames]})
    dest = ROOT / "tests/maos"
    dest.mkdir(exist_ok=True)
    for name, data in (("poses", hands), ("gestos", moves)):
        text = ",\n".join(json.dumps(d, separators=(",", ":")) for d in data)
        (dest / (name + ".json")).write_text(f"[\n{text}\n]\n")


if __name__ == "__main__":
    {"fotos": photos, "ler": read, "sinais": signs, "clipe": clip, "letras": letters, "cartas": cards}[sys.argv[1]](*sys.argv[2:])
