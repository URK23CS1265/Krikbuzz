"""Krikbuzz artwork: a floodlit cricket ground, modelled and rendered from scratch in Blender (Cycles).

python art/scene.py --shot wide|tall|ball [--out] [--width 2560] [--samples 200] --file out.exr
Then art/grade.py adds lens glow and colour. Needs: pip install bpy opencv-python-headless pillow (Python 3.13).
Nothing here copies a real ground, team or sponsor.
"""
import argparse, math, random
import bpy
import numpy as np
from mathutils import Matrix, Vector

p = argparse.ArgumentParser()
p.add_argument("--shot", default="wide", choices=["wide", "tall", "ball"])
p.add_argument("--out", action="store_true", help="stumps broken and lit red")
p.add_argument("--width", type=int, default=960)
p.add_argument("--samples", type=int, default=48)
p.add_argument("--file", required=True, help="with --spin, use %%02d for the frame number")
p.add_argument("--spin", type=int, default=0, help="ball only: frames in one full turn")
a = p.parse_args()
random.seed(7)
rng = np.random.default_rng(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


# ---------- materials ----------
def mat(name, color=(0.8, 0.8, 0.8), rough=0.5, emit=None, strength=0.0, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    for k, v in inputs.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m


def nodes(m):
    t = m.node_tree
    return t, t.nodes["Principled BSDF"], lambda kind, **kw: _new(t, kind, kw)


def _new(t, kind, kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.bl_rna.properties:
            setattr(n, k, v)
        else:
            n.inputs[k.replace("_", " ")].default_value = v
    return n


def noisy(m, scale, dark, light, bump=0.0, detail=8.0, stretch=(1, 1, 1), distance=0.002):
    """Break up a flat colour and surface with noise, the main thing that makes a render look real."""
    t, b, new = nodes(m)
    co = new("ShaderNodeTexCoord")
    mp = new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = stretch
    n = new("ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=0.65)
    r = new("ShaderNodeValToRGB")
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.3, 0.72
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*dark, 1), (*light, 1)
    t.links.new(co.outputs["Object"], mp.inputs[0])
    t.links.new(mp.outputs[0], n.inputs["Vector"])
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], b.inputs["Base Color"])
    if bump:
        k = new("ShaderNodeBump", Strength=bump, Distance=distance)
        t.links.new(n.outputs[0], k.inputs["Height"])
        t.links.new(k.outputs[0], b.inputs["Normal"])
    return m


def by_vertex(m, emit=False):
    t, b, new = nodes(m)
    c = new("ShaderNodeVertexColor")
    c.layer_name = "tint"
    t.links.new(c.outputs[0], b.inputs["Emission Color" if emit else "Base Color"])
    return m


# ---------- geometry ----------
def mesh(name, verts, faces, m, tint=None, smooth=False):
    me = bpy.data.meshes.new(name)
    verts, faces = np.asarray(verts, np.float32), np.asarray(faces, np.int32)
    k = faces.shape[1]
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, faces.size, k, dtype=np.int32))
    if tint is not None:
        at = me.color_attributes.new("tint", "FLOAT_COLOR", "POINT")
        at.data.foreach_set("color", np.c_[tint, np.ones(len(tint))].astype(np.float32).ravel())
    me.update()
    me.validate()
    if smooth:
        me.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    return o


CUBE = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (0, 1)], np.float32)
CUBE_F = np.array([[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]])


def boxes(name, pos, size, ang, m, tint=None):
    """Many boxes as one mesh, each turned to face the middle of the ground."""
    n = len(pos)
    v = CUBE[None] * np.asarray(size, np.float32).reshape(-1, 1, 3)
    c, s = np.cos(ang)[:, None], np.sin(ang)[:, None]
    x, y = v[..., 0] * c - v[..., 1] * s, v[..., 0] * s + v[..., 1] * c
    v = np.stack([x, y, v[..., 2] + 0 * x], -1) + np.asarray(pos)[:, None]
    f = CUBE_F[None] + (np.arange(n) * 8)[:, None, None]
    return mesh(name, v.reshape(-1, 3), f.reshape(-1, 4), m, None if tint is None else np.repeat(tint, 8, 0))


MID = np.array([0.0, 11.0])


def ring(name, profile, m, arc=(-100, 100), steps=160, tint=None):
    """Sweep a (radius, height) outline round the ground. Angle 0 is straight ahead of the camera."""
    t = np.radians(np.linspace(*arc, steps))
    pr = np.asarray(profile, np.float32)
    v = np.stack([MID[0] + np.outer(np.sin(t), pr[:, 0]), MID[1] + np.outer(np.cos(t), pr[:, 0]), np.tile(pr[:, 1], (steps, 1))], -1)
    k = len(pr)
    i, j = np.meshgrid(np.arange(steps - 1), np.arange(k - 1), indexing="ij")
    q = (i * k + j).ravel()
    f = np.stack([q, q + 1, q + k + 1, q + k], -1)
    return mesh(name, v.reshape(-1, 3), f, m, None if tint is None else np.repeat(tint(t), k, 0))


def area(loc, target, power, size, color=(1, 1, 1)):
    d = bpy.data.lights.new("a", "AREA")
    d.energy, d.size, d.color = power, size, color
    o = bpy.data.objects.new("a", d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o)


def lathe(name, outline, m, steps=48):
    """Turn a (radius, height) outline on a lathe."""
    t = np.linspace(0, 2 * np.pi, steps, endpoint=False)
    pr = np.asarray(outline, np.float32)
    k = len(pr)
    v = np.stack([np.outer(np.cos(t), pr[:, 0]), np.outer(np.sin(t), pr[:, 0]), np.tile(pr[:, 1], (steps, 1))], -1)
    i, j = np.meshgrid(np.arange(steps), np.arange(k - 1), indexing="ij")
    q, w = (i * k + j).ravel(), (((i + 1) % steps) * k + j).ravel()
    return mesh(name, v.reshape(-1, 3), np.stack([q, w, w + 1, q + 1], -1), m, smooth=True)


def ground():
    turf = noisy(mat("turf", rough=0.9), 1.6, (0.018, 0.075, 0.018), (0.045, 0.15, 0.03), bump=0.5, distance=0.02)
    # Mown bands, light and dark
    t, b, new = nodes(turf)
    co, wave = new("ShaderNodeTexCoord"), new("ShaderNodeTexWave", Scale=0.055, Distortion=0.0)
    mixer = new("ShaderNodeMixRGB", blend_type="MULTIPLY")
    ramp = new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.47, 0.53
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.62, 0.66, 0.6, 1), (1.25, 1.3, 1.15, 1)
    old = b.inputs["Base Color"].links[0].from_socket
    t.links.new(co.outputs["Object"], wave.inputs["Vector"])
    t.links.new(wave.outputs["Fac"], ramp.inputs[0])
    mixer.inputs[0].default_value = 1
    t.links.new(old, mixer.inputs[1])
    t.links.new(ramp.outputs[0], mixer.inputs[2])
    t.links.new(mixer.outputs[0], b.inputs["Base Color"])
    mesh("turf", [[-160, -60, 0], [160, -60, 0], [160, 170, 0], [-160, 170, 0]], [[0, 1, 2, 3]], turf)

    clay = noisy(mat("clay", rough=0.88), 9, (0.30, 0.20, 0.105), (0.52, 0.385, 0.225), bump=0.55, detail=12, distance=0.006)
    mesh("pitch", [[-1.52, -2, .004], [1.52, -2, .004], [1.52, 21.5, .004], [-1.52, 21.5, .004]], [[0, 1, 2, 3]], clay)

    # Painted lines, worn through in places
    paint = mat("paint", (0.86, 0.86, 0.82), 0.7)
    t, b, new = nodes(paint)
    co, n = new("ShaderNodeTexCoord"), new("ShaderNodeTexNoise", Scale=38.0, Detail=9.0, Roughness=0.7)
    r = new("ShaderNodeValToRGB")
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.36, 0.5
    t.links.new(co.outputs["Object"], n.inputs["Vector"])
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], b.inputs["Alpha"])
    for far in (0, 1):
        s, y = (1, 1.7) if not far else (-1, 21.8 - 1.7)
        for x0, x1, y0, y1 in [(-1.32, 1.32, y - .025, y + .025), (-1.5, 1.5, y + s * 1.22 - .025, y + s * 1.22 + .025), (-1.345, -1.295, min(y - s * .9, y + s * 1.22), max(y - s * .9, y + s * 1.22)), (1.295, 1.345, min(y - s * .9, y + s * 1.22), max(y - s * .9, y + s * 1.22))]:
            mesh("line", [[x0, y0, .0055], [x1, y0, .0055], [x1, y1, .0055], [x0, y1, .0055]], [[0, 1, 2, 3]], paint)

    # Real blades close to the lens
    n = 190000
    y = 0.15 + 9 * rng.random(n) ** 2.1
    x = np.where(rng.random(n) < .5, -1.42 - 3.6 * rng.random(n) ** 1.3, 1.42 + 3.6 * rng.random(n) ** 1.3)
    x += rng.normal(0, .03, n)
    h, w = rng.uniform(.012, .032, n), rng.uniform(.0012, .0024, n)
    th, lean = rng.uniform(0, 2 * np.pi, n), rng.uniform(0, .018, n)
    base = np.stack([x, y, np.zeros(n)], -1)
    side = np.stack([np.cos(th) * w, np.sin(th) * w, np.zeros(n)], -1)
    tip = base + np.stack([-np.sin(th) * lean, np.cos(th) * lean, h], -1)
    v = np.stack([base - side, base + side, tip], 1).reshape(-1, 3)
    g = rng.uniform(.55, 1.25, n)[:, None] * np.array([.055, .19, .035]) + rng.uniform(0, .02, n)[:, None]
    blade = by_vertex(mat("blade", rough=0.55))
    mesh("blades", v, np.arange(n * 3).reshape(-1, 3), blade, np.repeat(g, 3, 0))


def stadium():
    concrete = mat("concrete", (0.05, 0.055, 0.07), 0.85)
    tiers = [(74, 1.3, 25, .82, .43), (91, 14.6, 23, .82, .56)]
    cloth = by_vertex(mat("cloth", rough=0.8))
    skin = by_vertex(mat("skin", rough=0.6))
    glint = mat("glint", (0, 0, 0), 1, (1, .93, .8), 160)
    palette = np.array([[.62, .64, .7], [.03, .03, .05], [.06, .09, .22], [.26, .05, .07], [.42, .33, .12], [.06, .18, .3], [.2, .08, .17], [.13, .14, .17], [.32, .17, .08], [.07, .15, .11]])
    for r0, z0, rows, depth, rise in tiers:
        out = []
        for i in range(rows):
            out += [(r0 + i * depth, z0 + i * rise), (r0 + (i + 1) * depth, z0 + i * rise)]
        ring("steps", [(r0, 0 if z0 < 5 else z0 - 1.6)] + out, concrete)
        P, A = [], []
        for i in range(rows):
            r = r0 + (i + .55) * depth
            t = np.arange(math.radians(-82), math.radians(82), .56 / r)
            t = t[(rng.random(len(t)) < .93) & (np.abs((np.degrees(t) + 90) % 11.25 - 5.6) > .45)]  # aisles
            t += rng.normal(0, .0009, len(t))
            P.append(np.stack([MID[0] + np.sin(t) * r, MID[1] + np.cos(t) * r, np.full(len(t), z0 + i * rise)], -1))
            A.append(-t)
        P, A = np.concatenate(P), np.concatenate(A)
        n = len(P)
        tall = rng.uniform(.72, 1.0, n) + (rng.random(n) < .22) * .5
        shirt = palette[rng.choice(len(palette), n, p=[.15, .2, .17, .07, .05, .12, .06, .12, .03, .03])] * rng.uniform(.6, 1.15, (n, 1))
        boxes("people", P, np.stack([rng.uniform(.36, .48, n), np.full(n, .3), tall], -1), A, cloth, shirt)
        face = np.array([.36, .2, .12]) * rng.uniform(.45, 1.2, (n, 1))
        boxes("heads", P + np.stack([0 * tall, 0 * tall, tall + .02], -1), np.full((n, 3), (.19, .2, .24)), A, skin, face)
        k = rng.choice(n, int(n * .02), replace=False)  # phone lights
        boxes("phones", P[k] + np.c_[np.zeros((len(k), 2)), tall[k] + .12], np.full((len(k), 3), (.07, .03, .1)), A[k], glint)

    # LED boards: plain light, no adverts
    def glow(t):
        w = .5 + .5 * np.sin(t * 9)
        return np.outer(1 - w, [.16, .42, 1.0]) + np.outer(w, [.75, .85, 1.0])
    ring("ribbon", [(90.6, 12.6), (90.6, 14.1)], by_vertex(mat("led", (0, 0, 0), 1, (1, 1, 1), 11), True), tint=glow)
    ring("boards", [(66.5, .05), (66.3, 1.0)], by_vertex(mat("led2", (0, 0, 0), 1, (1, 1, 1), 7), True), tint=glow)

    # Roof with a lit edge and thin ribs
    roof = mat("roof", (.09, .1, .13), .45, Metallic=.6)
    ring("roof", [(87, 32.2), (113, 35.5), (113, 36.3), (86.6, 32.8), (87, 32.2)], roof)
    ring("rooflight", [(88.2, 32.1), (89.0, 32.2)], mat("strip", (0, 0, 0), 1, (.85, .93, 1), 60))
    t = np.radians(np.arange(-90, 91, 7.5))
    boxes("ribs", np.stack([MID[0] + np.sin(t) * 112, MID[1] + np.cos(t) * 112, 0 * t], -1), np.full((len(t), 3), (.8, 1.4, 36)), -t, roof)

    # Floodlight masts: two in view, two behind the camera
    lamp = mat("lamp", (0, 0, 0), 1, (.93, .97, 1), 260)
    steel = mat("steel", (.12, .13, .16), .4, Metallic=.8)
    for deg in ((-31, 31, -140, 140) if a.shot == "wide" else (-15.5, 15.5, -140, 140)):
        t = math.radians(deg)
        x, y = MID[0] + math.sin(t) * 121, MID[1] + math.cos(t) * 121
        boxes("mast", [[x, y, 0]], [[1.3, 1.3, 52]], np.array([-t]), steel)
        c, s = math.cos(-t), math.sin(-t)
        g = [(u, w) for u in np.linspace(-5.2, 5.2, 9) for w in np.linspace(0, 6.2, 6)]
        boxes("lamps", [[x + u * c + .9 * math.sin(-t), y + u * s - .9 * math.cos(-t), 49 + w] for u, w in g], np.full((len(g), 3), (.62, .3, .62)), np.full(len(g), -t), lamp)
        boxes("panel", [[x, y, 48.3]], [[12.4, .5, 8]], np.array([-t]), steel)
        area((x * .985, y * .985, 52), (0, 6, 0), 420000, 9, (.93, .97, 1))
    for deg in (-60, -20, 20, 60):  # spill on the crowd
        t = math.radians(deg)
        area((MID[0] + math.sin(t) * 40, MID[1] + math.cos(t) * 40, 40), (MID[0] + math.sin(t) * 95, MID[1] + math.cos(t) * 95, 14), 62000, 16, (.8, .88, 1))


def stumps(y, broken=False):
    wood = noisy(mat("ash", rough=.42, Coat_Weight=.35, Coat_Roughness=.25), 7, (.47, .27, .12), (.80, .58, .33), bump=.12, stretch=(9, 9, .55), distance=.0008)
    band = mat("band", (.02, .02, .025), .35)
    cap = mat("cap", (.55, .03, .02), .2, (1, .05, .02), 150) if broken else mat("cap", (.75, .78, .85), .16, (.8, .9, 1), .5)
    R, H = .0190, .711
    lean = {-1: (-.11, -.16), 0: (.06, -.55), 1: (.17, -.07)}
    for i in (-1, 0, 1):
        body = lathe("stump", [(0, 0), (R * .75, 0), (R, .012), (R, H - .068)], wood)
        ring1 = lathe("band", [(R * 1.012, .50), (R * 1.012, .512)], band)
        top = lathe("cap", [(R, H - .068), (R * 1.01, H - .066), (R * 1.01, H - .012), (R * .82, H - .002), (R * .55, H), (R * .5, H - .006), (0, H - .008)], cap)
        m = Matrix.Translation((i * .0952, y, .003))
        if broken:
            sx, sy = lean[i]
            m = m @ Matrix.Rotation(sx, 4, "Y") @ Matrix.Rotation(-sy, 4, "X")
        for o in (body, ring1, top):
            o.matrix_world = m
    r = .0068
    outline = [(0, 0), (r * .7, .001), (r * .8, .022), (r * 1.25, .026), (r * 1.35, .056), (r * 1.2, .085), (r * .8, .089), (r * .7, .108), (0, .109)]
    bail = mat("bail", (.6, .04, .02), .2, (1, .06, .02), 190) if broken else wood
    for k, x in enumerate((-.1025, .0035)):
        o = lathe("bail", outline, bail, 24)
        if broken:
            o.matrix_world = Matrix.Translation(((-.27, .30)[k], y - (.10, .16)[k], (.93, .86)[k])) @ Matrix.Rotation((1.0, 2.2)[k], 4, "Y") @ Matrix.Rotation((.5, -.7)[k], 4, "X")
        else:
            o.matrix_world = Matrix.Translation((x - .003, y, H + .0035)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    if broken:
        area((0, y - .35, .85), (0, y, .3), 26, .35, (1, .07, .03))


def ball():
    leather = noisy(mat("leather", rough=.3, Coat_Weight=.75, Coat_Roughness=.13), 26, (.23, .006, .008), (.42, .014, .014), bump=.16, detail=10, distance=.012)
    t, b, new = nodes(leather)
    co, n = new("ShaderNodeTexCoord"), new("ShaderNodeTexNoise", Scale=5.5, Detail=14.0, Roughness=0.78)
    r = new("ShaderNodeValToRGB")
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .42, .66
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (.8, .8, .8, 1), (.12, .12, .12, 1)
    t.links.new(co.outputs["Object"], n.inputs["Vector"])
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], b.inputs["Coat Weight"])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=160, ring_count=96, radius=1)
    s = bpy.context.object
    # The two halves meet in a slight ridge under the seam
    for v in s.data.vertices:
        v.co *= 1 + .018 * math.exp(-(v.co.z / .1) ** 2)
    s.data.polygons.foreach_set("use_smooth", np.ones(len(s.data.polygons), bool))
    s.data.materials.append(leather)
    thread = mat("thread", (.82, .76, .62), .7)
    parts = [s]
    for z, slant in ((-.108, .16), (-.066, -.13), (-.026, .1), (.026, -.1), (.066, .13), (.108, -.16)):
        n = 86
        for i in range(n):
            t = 2 * math.pi * (i + (.5 if slant > 0 else 0)) / n
            rr = math.sqrt(1 - z * z) * (1 + .018 * math.exp(-(z / .1) ** 2)) + .006
            bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1, location=(math.cos(t) * rr, math.sin(t) * rr, z))
            o = bpy.context.object
            o.scale = (.012, .027, .0105)
            o.rotation_euler = (slant * 2.2, 0, t)
            o.data.materials.append(thread)
            o.data.polygons.foreach_set("use_smooth", np.ones(len(o.data.polygons), bool))
            parts.append(o)
    hub = bpy.data.objects.new("ball", None)
    col.objects.link(hub)
    for o in parts:
        o.parent = hub
    hub.rotation_euler = (math.radians(14), math.radians(-38), math.radians(20))
    turn = bpy.data.objects.new("turn", None)
    col.objects.link(turn)
    hub.parent = turn
    return turn


# ---------- the shot ----------
world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value, bg.inputs[1].default_value = (.10, .21, .56, 1), 1.0

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
col.objects.link(cam)
scene.camera = cam
c = cam.data
if a.shot == "ball":
    turn = ball()
    cam.location = (0, -7.4, .5)
    cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    c.lens = 110
    scene.render.film_transparent = True
    bg.inputs[0].default_value = (.03, .045, .08, 1)
    area((-4.6, -2.2, 5.4), (0, 0, 0), 900, 2.6, (.92, .96, 1))
    area((5.2, 1.4, 3.4), (0, 0, 0), 700, 1.6, (.9, .95, 1))
    area((-3.4, 4.2, .6), (0, 0, 0), 420, 2.0, (.75, .87, 1))
    ratio = 1
else:
    ground()
    stadium()
    stumps(1.7, a.out)
    stumps(20.1)
    wide = a.shot == "wide"
    cam.location = (.70, 0, .43) if wide else (.20, -.55, .47)
    cam.rotation_euler = (math.radians(90 + (5.2 if wide else 8.6)), 0, 0)
    c.lens, c.sensor_width = (27, 36) if wide else (24, 24)
    c.dof.use_dof = True
    c.dof.focus_distance = 1.7 - cam.location.y
    c.dof.aperture_fstop = 1.9 if wide else 1.7
    c.dof.aperture_blades = 9
    area((-1.9, 3.2, 1.6), (0, 1.7, .4), 46, .8, (.72, .86, 1))  # rim lights lift the stumps off the background
    area((2.1, 2.9, 1.3), (0, 1.7, .4), 34, .8, (1, .93, .84))
    ratio = 9 / 16 if wide else 16 / 9

r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y = a.width, round(a.width * ratio)
cy = scene.cycles
cy.samples, cy.use_adaptive_sampling, cy.adaptive_threshold = a.samples, True, .02
cy.use_denoising, cy.denoiser = True, "OPENIMAGEDENOISE"
cy.max_bounces, cy.sample_clamp_indirect = 6, 4
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
cy.device = "GPU"
r.image_settings.file_format = "OPEN_EXR"
r.image_settings.color_mode = "RGBA"
r.image_settings.color_depth = "16"
for i in range(a.spin or 1):
    if a.spin:
        turn.rotation_euler = (0, 0, 2 * math.pi * i / a.spin)
    r.filepath = a.file % i if a.spin else a.file
    bpy.ops.render.render(write_still=True)
