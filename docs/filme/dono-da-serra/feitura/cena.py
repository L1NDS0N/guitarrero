"""Ajuda para montar a cena no Blender. Medidas: 1 unidade = 100 das de feira.py; uma pessoa tem 4,3. Blender: x direita, y para o fundo, z para cima."""
import sys, math
sys.path.insert(0, "@REPO@/tools")
import bpy, numpy as np
from mathutils import Vector, Matrix

def limpa():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = "CYCLES"; c = s.cycles
    c.device = "CPU"; c.samples = 16; c.use_adaptive_sampling = True; c.adaptive_threshold = .05; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"
    c.max_bounces = 2; c.diffuse_bounces = 1; c.glossy_bounces = 1; c.transmission_bounces = 1; c.transparent_max_bounces = 3; c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 3; c.sample_clamp_direct = 12; c.use_light_tree = True
    s.render.resolution_x, s.render.resolution_y, s.render.fps = 1280, 720, 24
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
    s.render.use_persistent_data = True
    return s

def nos(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; return m, n, m.node_tree.links, n["Principled BSDF"]

MATS = {}
def mat_cor(rough=.75, spec=.25, thin=0., bump=0., scale=8., kind="cor"):
    """Cor por vértice, com um pouco de grão."""
    k = (kind, rough, spec, thin, bump, scale)
    if k in MATS: return MATS[k]
    m, n, l, b = nos(kind); MATS[k] = m
    a = n.new("ShaderNodeAttribute"); a.attribute_name = "cor"
    out = a.outputs["Color"]
    if bump:
        t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 3
        g = n.new("ShaderNodeTexCoord"); l.new(g.outputs["Object"], t.inputs["Vector"])
        r = n.new("ShaderNodeMapRange"); r.inputs["From Min"].default_value, r.inputs["From Max"].default_value, r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = .3, .7, .62, 1.25
        l.new(t.outputs["Fac" if "Fac" in t.outputs else 0], r.inputs["Value"])
        x = n.new("ShaderNodeVectorMath"); x.operation = "SCALE"; l.new(out, x.inputs[0]); l.new(r.outputs["Result"], x.inputs["Scale"]); out = x.outputs["Vector"]
        q = n.new("ShaderNodeBump"); q.inputs["Strength"].default_value = bump; q.inputs["Distance"].default_value = .05; l.new(t.outputs[0], q.inputs["Height"]); l.new(q.outputs["Normal"], b.inputs["Normal"])
    l.new(out, b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough; b.inputs["Specular IOR Level"].default_value = spec
    if thin:                                                       # folha e pano deixam passar luz
        tr = n.new("ShaderNodeBsdfTranslucent"); l.new(out, tr.inputs["Color"]); mx = n.new("ShaderNodeMixShader"); mx.inputs[0].default_value = thin
        l.new(b.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], n["Material Output"].inputs["Surface"])
    return m

def calcamento():
    """Rua de pedra: cada pedra de um tom, e a junta escura."""
    if "calc" in MATS: return MATS["calc"]
    m, n, l, b = nos("calc"); MATS["calc"] = m
    g = n.new("ShaderNodeTexCoord"); v = n.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = 1.9; l.new(g.outputs["Object"], v.inputs["Vector"])
    e = n.new("ShaderNodeTexVoronoi"); e.feature = "DISTANCE_TO_EDGE"; e.inputs["Scale"].default_value = 1.9; l.new(g.outputs["Object"], e.inputs["Vector"])
    j = n.new("ShaderNodeMapRange"); j.inputs["From Min"].default_value, j.inputs["From Max"].default_value = .01, .09; l.new(e.outputs["Distance"], j.inputs["Value"])
    s = n.new("ShaderNodeSeparateColor"); l.new(v.outputs["Color"], s.inputs[0]); r = n.new("ShaderNodeValToRGB"); l.new(s.outputs[0], r.inputs[0])
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (.055, .042, .036, 1), (.17, .125, .095, 1)
    x = n.new("ShaderNodeVectorMath"); x.operation = "SCALE"; l.new(r.outputs[0], x.inputs[0]); l.new(j.outputs[0], x.inputs["Scale"]); l.new(x.outputs[0], b.inputs["Base Color"])
    q = n.new("ShaderNodeBump"); q.inputs["Strength"].default_value = .6; q.inputs["Distance"].default_value = .08; l.new(j.outputs[0], q.inputs["Height"]); l.new(q.outputs[0], b.inputs["Normal"])
    b.inputs["Roughness"].default_value = .5; b.inputs["Specular IOR Level"].default_value = .4; return m

def mat_luz(cor, forca, name="luz"):
    m, n, l, b = nos(name); e = n.new("ShaderNodeEmission"); e.inputs["Color"].default_value = (*cor, 1); e.inputs["Strength"].default_value = forca
    l.new(e.outputs[0], n["Material Output"].inputs["Surface"]); return m

def malha(name, v, f, cor=None, normais=None, mats=(), idx=None, uv=None, liso=True):
    me = bpy.data.meshes.new(name)
    v, f = np.asarray(v, np.float32), np.asarray(f, np.int32)
    me.vertices.add(len(v)); me.vertices.foreach_set("co", v.ravel())
    me.loops.add(f.size); me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(len(f), dtype=np.int32) * f.shape[1])
    if idx is not None: me.polygons.foreach_set("material_index", np.asarray(idx, np.int32))
    me.polygons.foreach_set("use_smooth", np.full(len(f), liso))
    if uv is not None:
        u = me.uv_layers.new(name="uv"); u.data.foreach_set("uv", np.asarray(uv, np.float32)[f.ravel()].ravel())
    me.update(calc_edges=True)
    if cor is not None:
        a = me.color_attributes.new("cor", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.hstack([cor, np.ones((len(v), 1))]).astype(np.float32).ravel())
    if normais is not None: me.normals_split_custom_set_from_vertices(normais.astype(np.float32))
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def boneco(name, k=2.05):
    """Mamulengo de malha/<nome>.npz, com os pés em z = 0 e o rosto para -y."""
    d = np.load(f"malha/{name}.npz"); v, n, c, f, g = (d[q] for q in "vncfg")
    v, n = v[:, [0, 2, 1]] * k, n[:, [0, 2, 1]]; f = f[:, ::-1]
    glow = c.max(1) > 1.5; idx = glow[f].all(1).astype(int)
    m = mat_cor(.62, .3, kind="boneco")
    e = MATS.get("olho") or MATS.setdefault("olho", mat_luz((1., .50, .05), 7., "olho"))
    return malha(name, v, f, np.clip(c, 0, 1), n, (m, e), idx)

def mundo(W, name="cenario", lampadas=1.):
    """O que feira.py e palcos.py montaram em f.W."""
    import feira as F
    v, t = np.concatenate(W.v), np.concatenate(W.t)
    p, n, c, uv = v[:, :3][:, [0, 2, 1]] / 100, v[:, 3:6][:, [0, 2, 1]], v[:, 6:9], v[:, 9:11]
    tri = t[:, :3]; a, b, d = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]
    fl = (np.cross(b - a, d - a) * n[tri[:, 0]]).sum(1) < 0; tri = np.where(fl[:, None], tri[:, ::-1], tri)
    mats = []
    for i, (kind, tex, spec, gloss, scale, thin, *em) in enumerate(W.mats):
        if kind == F.BULB: mats.append(mat_luz(tuple(np.array(em) / max(em)), max(em) * 1.6, f"b{i}"))
        elif kind == F.PRINT:
            m, q, l, s = nos(f"p{i}"); im = W.tex[tex].transpose(1) if False else W.tex[tex]
            w, h = im.size; I = bpy.data.images.new(f"t{i}", w, h); px = np.ones((h, w, 4), np.float32); px[..., :3] = np.asarray(im)[::-1] / 255.; I.pixels.foreach_set(px.ravel()); I.update()
            x = q.new("ShaderNodeTexImage"); x.image = I; x.extension = "EXTEND"; l.new(x.outputs["Color"], s.inputs["Base Color"]); s.inputs["Roughness"].default_value = .8; mats.append(m)
        elif kind == F.LEAF: mats.append(mat_cor(.6, .3, 0, kind="folha"))
        elif kind == F.CLOTH: mats.append(mat_cor(.9, .1, min(.5, thin * .6), kind="pano"))
        elif kind == F.GROUND: mats.append(calcamento())
        elif kind == F.SHINY: mats.append(mat_cor(.4, .5, kind="brilho"))
        elif kind in (F.WOOD, F.RAW): mats.append(mat_cor(.75, .3, 0, .35, 5., "madeira"))
        else: mats.append(mat_cor(.85, .2, 0, .25, 2.2, "barro"))
    uv = uv * [1, -1] + [0, 1]
    o = malha(name, p, tri, c, n, mats, t[:, 3], uv)
    for i, (x, y, z, r, cr, cg, cb, _) in enumerate(W.lamps):
        if abs(x) + abs(y) + abs(z) > 15000: continue
        m = max(cr, cg, cb); luz(f"l{i}", (x / 100, z / 100, y / 100), (cr / m, cg / m, cb / m), m / 1e4 * lampadas, max(r / 100, .12))
    return o

def luz(name, at, cor, w, r=.2, kind="POINT"):
    L = bpy.data.lights.new(name, kind); L.color = cor; L.energy = w
    if kind == "POINT": L.shadow_soft_size = r
    o = bpy.data.objects.new(name, L); o.location = at; bpy.context.scene.collection.objects.link(o); return o

def camera(foco=35.):
    c = bpy.data.cameras.new("cam"); c.lens = foco; c.clip_end = 2000; c.clip_start = .05; o = bpy.data.objects.new("cam", c); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o
    o.rotation_mode = "QUATERNION"; return o

def olha(o, de, para, rolo=0.):
    d = Vector(para) - Vector(de); q = d.to_track_quat("-Z", "Y"); o.location = de
    from mathutils import Quaternion
    o.rotation_quaternion = q @ Quaternion((0, 0, 1), math.radians(rolo))

def nevoa(cor=(.030, .046, .105), dens=.010, forca=1.):
    """Névoa dentro das tintas: quanto mais longe da câmera, mais cor de noite. Devolve os nós, para animar."""
    g = bpy.data.node_groups.new("nevoa", "ShaderNodeTree"); g.interface.new_socket("de", in_out="INPUT", socket_type="NodeSocketShader"); g.interface.new_socket("para", in_out="OUTPUT", socket_type="NodeSocketShader")
    n, l = g.nodes, g.links; i, o = n.new("NodeGroupInput"), n.new("NodeGroupOutput")
    c = n.new("ShaderNodeCameraData"); d = n.new("ShaderNodeValue"); d.name = "dens"; d.outputs[0].default_value = dens
    geo = n.new("ShaderNodeNewGeometry"); z = n.new("ShaderNodeSeparateXYZ"); l.new(geo.outputs["Position"], z.inputs[0])
    def conta(op, a, b=None):
        m = n.new("ShaderNodeMath"); m.operation = op
        for k, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): m.inputs[k].default_value = v
            else: l.new(v, m.inputs[k])
        return m.outputs[0]
    baixo = conta("ADD", conta("EXPONENT", conta("MULTIPLY", conta("MAXIMUM", z.outputs[2], 0.), -.07)), .35)      # mais grossa rente ao chão
    f = conta("SUBTRACT", 1., conta("EXPONENT", conta("MULTIPLY", conta("MULTIPLY", c.outputs["View Distance"], d.outputs[0]), conta("MULTIPLY", baixo, -1.))))
    p = n.new("ShaderNodeLightPath"); f = conta("MULTIPLY", f, p.outputs["Is Camera Ray"])
    e = n.new("ShaderNodeEmission"); e.name = "cor"; e.inputs["Color"].default_value = (*cor, 1); e.inputs["Strength"].default_value = forca
    m = n.new("ShaderNodeMixShader"); l.new(f, m.inputs[0]); l.new(i.outputs[0], m.inputs[1]); l.new(e.outputs[0], m.inputs[2]); l.new(m.outputs[0], o.inputs[0])
    for mt in bpy.data.materials:
        if (mt.name.startswith(("lua", "serra", "cortina", "vaga")) or (mt.name[0] == "b" and mt.name[1:2].isdigit())) or not mt.use_nodes: continue
        t = mt.node_tree; out = t.nodes["Material Output"]; k = out.inputs["Surface"].links
        if not k: continue
        q = t.nodes.new("ShaderNodeGroup"); q.node_tree = g; de = k[0].from_socket; t.links.new(de, q.inputs[0]); t.links.new(q.outputs[0], out.inputs["Surface"])
    return d.outputs[0], e.inputs["Strength"], e.inputs["Color"]
