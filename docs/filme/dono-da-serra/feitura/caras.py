from filme import *
s, B, vg, olhos, N = monta(); cam = camera(28); s.render.resolution_x, s.render.resolution_y, s.cycles.samples = 960, 540, 8
for i, t in enumerate((34.0, 38.2, 36.9, 31.0)):
    poe(s, cam, B, vg, olhos, N, t); s.render.filepath = f"prova/cara{i}.png"; bpy.ops.render.render(write_still=True)
