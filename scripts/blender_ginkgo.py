"""
Headless Blender 4.2 Lightweight Botanical Cycles Ginkgo Generator (< 300 KB GLB!)
1. Renders a rich deep-autumn warm-gold 512x512 RGBA ginkgo frond texture (`public/textures/custom/ginkgo_frond.png`)
   calibrated to avoid HDRI IBL white wash-out in Three.js.
2. Exports an InstancedMesh-ready century-old Ginkgo Tree GLB (`public/models/ginkgo_tree.glb`, < 300 KB):
   - Clean 3-part hierarchy: `ginkgo/trunk`, `ginkgo/canopy`, `ginkgo/tree_ring`
   - Optimized 190 curved 2x2 botanical frond sprays (zero plastic spheres, lush 3D volume)
   - Strips shared bark/stone/frond textures from GLB so frontend mounts global singletons (0 duplicate GPU uploads!)
"""

import argparse
import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Euler, Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_image(path, colorspace='sRGB'):
    img = bpy.data.images.load(os.path.abspath(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def setup_cycles(samples=24):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.cycles.transparent_max_bounces = 16


def render_ginkgo_frond_texture(out_png):
    """Render a 3D ginkgo twig cluster with rich, saturated deep-autumn gold leaves -> 512x512 RGBA."""
    clear_scene()
    setup_cycles(samples=28)
    scene = bpy.context.scene
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.film_transparent = True
    is_webp = out_png.lower().endswith('.webp')
    scene.render.image_settings.file_format = 'WEBP' if is_webp else 'PNG'
    if is_webp:
        scene.render.image_settings.quality = 84
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = -0.35

    world = bpy.data.worlds.new("FrondWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.95, 0.85, 0.65, 1.0)
    bg.inputs["Strength"].default_value = 0.55

    sun = bpy.data.lights.new("Sun", type='SUN')
    sun.energy = 2.4
    sun.angle = math.radians(20)
    sun_obj = bpy.data.objects.new("Sun", sun)
    sun_obj.rotation_euler = (math.radians(28), math.radians(-18), math.radians(30))
    scene.collection.objects.link(sun_obj)

    mat_twig = bpy.data.materials.new("Twig")
    mat_twig.use_nodes = True
    bsdf_t = mat_twig.node_tree.nodes["Principled BSDF"]
    bsdf_t.inputs["Base Color"].default_value = (0.16, 0.11, 0.06, 1.0)
    bsdf_t.inputs["Roughness"].default_value = 0.86

    bm_twig = bmesh.new()
    twig_paths = [
        [(0.0, -0.86, 0.0), (-0.02, -0.40, 0.01), (0.04, 0.15, 0.02), (-0.02, 0.65, 0.01)],
        [(-0.01, -0.52, 0.0), (-0.28, -0.18, 0.015), (-0.52, 0.22, 0.02), (-0.64, 0.48, 0.01)],
        [(0.02, -0.35, 0.0), (0.28, -0.02, 0.015), (0.50, 0.30, 0.02), (0.62, 0.56, 0.01)],
        [(0.02, 0.05, 0.015), (-0.24, 0.36, 0.02), (-0.42, 0.62, 0.01)],
        [(0.02, 0.10, 0.015), (0.26, 0.42, 0.02), (0.40, 0.66, 0.01)],
    ]
    for path in twig_paths:
        prev_ring = None
        for idx, pt in enumerate(path):
            r = 0.018 * (1.0 - idx * 0.22)
            ring = []
            for k in range(6):
                a = 2 * math.pi * k / 6
                v = bm_twig.verts.new((pt[0] + math.cos(a) * r, pt[1], pt[2] + math.sin(a) * r))
                ring.append(v)
            if prev_ring is not None:
                for k in range(6):
                    k2 = (k + 1) % 6
                    bm_twig.faces.new((prev_ring[k], prev_ring[k2], ring[k2], ring[k]))
            prev_ring = ring
    mesh_twig = bpy.data.meshes.new("Twigs")
    bm_twig.to_mesh(mesh_twig)
    bm_twig.free()
    obj_twig = bpy.data.objects.new("Twigs", mesh_twig)
    obj_twig.data.materials.append(mat_twig)
    scene.collection.objects.link(obj_twig)

    # Saturated deep-autumn amber & warm golden ginkgo palette (prevents bright-white HDRI blowout!)
    leaf_mats = []
    palettes = [
        (0.84, 0.50, 0.02),
        (0.90, 0.60, 0.03),
        (0.74, 0.40, 0.02),
        (0.92, 0.66, 0.04),
        (0.66, 0.34, 0.02),
    ]
    for idx, col in enumerate(palettes):
        m = bpy.data.materials.new(f"Leaf_{idx}")
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*col, 1.0)
        b.inputs["Roughness"].default_value = 0.62
        if "Subsurface Weight" in b.inputs:
            b.inputs["Subsurface Weight"].default_value = 0.18
        leaf_mats.append(m)

    rng = random.Random(1541)
    bm_leaves = bmesh.new()
    anchors = []
    for path in twig_paths:
        for t in (0.28, 0.50, 0.72, 0.90, 0.98):
            i0 = min(len(path) - 2, int(t * (len(path) - 1)))
            lt = t * (len(path) - 1) - i0
            p = Vector(path[i0]).lerp(Vector(path[i0 + 1]), lt)
            anchors.append(p)
    for _ in range(38):
        a = rng.uniform(0, 2 * math.pi)
        r = math.sqrt(rng.random()) * 0.76
        anchors.append(Vector((math.cos(a) * r, math.sin(a) * r * 0.92 + 0.04, rng.uniform(-0.02, 0.07))))

    for i, anc in enumerate(anchors):
        scale = rng.uniform(0.15, 0.25)
        yaw = rng.uniform(-math.pi, math.pi)
        pitch = rng.uniform(-0.28, 0.28)
        roll = rng.uniform(-0.22, 0.22)
        rot = Euler((pitch, roll, yaw), 'XYZ').to_matrix().to_4x4()
        mat_idx = i % len(leaf_mats)

        v_base = bm_leaves.verts.new(anc + rot @ Vector((0, -0.05 * scale, 0)))
        v_center = bm_leaves.verts.new(anc + rot @ Vector((0, 0.22 * scale, 0.02 * scale)))
        rim_pts = []
        steps = 10
        for k in range(steps + 1):
            u = k / steps
            ang = math.radians(-78 + u * 156)
            cleft = 1.0 - 0.34 * math.exp(-((u - 0.5) / 0.11) ** 2)
            wave = math.sin(u * math.pi * 6) * 0.025
            rad = scale * (0.95 + wave) * cleft
            px = math.sin(ang) * rad
            py = math.cos(ang) * rad
            pz = math.sin(u * math.pi) * 0.03 * scale
            rim_pts.append(bm_leaves.verts.new(anc + rot @ Vector((px, py, pz))))

        for k in range(steps):
            f = bm_leaves.faces.new((v_center, rim_pts[k], rim_pts[k + 1]))
            f.material_index = mat_idx
            f.smooth = True
        f_l = bm_leaves.faces.new((v_base, rim_pts[0], v_center))
        f_l.material_index = mat_idx
        f_r = bm_leaves.faces.new((v_base, v_center, rim_pts[-1]))
        f_r.material_index = mat_idx

    mesh_leaves = bpy.data.meshes.new("Leaves3D")
    bm_leaves.to_mesh(mesh_leaves)
    bm_leaves.free()
    obj_leaves = bpy.data.objects.new("Leaves3D", mesh_leaves)
    for m in leaf_mats:
        obj_leaves.data.materials.append(m)
    scene.collection.objects.link(obj_leaves)

    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 1.88
    cam = bpy.data.objects.new("OrthoCam", cam_data)
    cam.location = (0, 0, 2.5)
    cam.rotation_euler = (0, 0, 0)
    scene.collection.objects.link(cam)
    scene.camera = cam

    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    scene.render.filepath = os.path.abspath(out_png)
    bpy.ops.render.render(write_still=True)


def add_branch_tube(bm, pts, radii, segs=6, uv_layer=None):
    rings = []
    cum_len = 0.0
    prev_p = Vector(pts[0])
    for idx, (pt, rad) in enumerate(zip(pts, radii)):
        p = Vector(pt)
        if idx > 0:
            cum_len += (p - prev_p).length
        prev_p = p

        if idx < len(pts) - 1:
            tangent = (Vector(pts[idx + 1]) - p).normalized()
        else:
            tangent = (p - Vector(pts[idx - 1])).normalized()
        up = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((1, 0, 0))
        side_x = tangent.cross(up).normalized()
        side_y = side_x.cross(tangent).normalized()

        ring = []
        for k in range(segs):
            a = 2.0 * math.pi * k / segs
            wob = 1.0 + 0.08 * math.sin(a * 3 + idx * 1.1) if idx == 0 else 1.0
            offset = (side_x * math.cos(a) + side_y * math.sin(a)) * (rad * wob)
            v = bm.verts.new(p + offset)
            ring.append(v)
        rings.append((ring, cum_len))

    for i in range(len(rings) - 1):
        r0, len0 = rings[i]
        r1, len1 = rings[i + 1]
        for k in range(segs):
            k2 = (k + 1) % segs
            f = bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
            f.smooth = True
            if uv_layer is not None:
                u0 = k / segs
                u1 = (k + 1) / segs
                v0 = len0 * 0.45
                v1 = len1 * 0.45
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)


def make_scalar_mat(name, color, rough=0.80):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    return mat


def build_ginkgo_tree(frond_png, pbr_dir, out_glb, preview_png=None):
    clear_scene()
    setup_cycles(samples=20)
    scene = bpy.context.scene

    root = bpy.data.objects.new("ginkgo", None)
    scene.collection.objects.link(root)

    # Export scalar-only materials (frontend pbrMaterials.js mounts shared 512px bark, granite & frond singleton!)
    mat_bark = make_scalar_mat("ginkgo_bark", (0.56, 0.48, 0.39), rough=0.92)
    mat_outer = make_scalar_mat("ginkgo_frond_outer", (0.94, 0.72, 0.14), rough=0.68)
    mat_inner = make_scalar_mat("ginkgo_frond_inner", (0.68, 0.44, 0.08), rough=0.72)
    mat_stone = make_scalar_mat("granite_stone", (0.76, 0.75, 0.72), rough=0.82)

    # 1. Sculpted Bark Trunk + 3-Tier Branches (low-poly, organic silhouette)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    add_branch_tube(
        bm,
        [(0, 0, -0.05), (0.04, 0.02, 0.75), (-0.03, 0.05, 1.9), (0.05, -0.04, 3.2), (0.02, 0.03, 4.4)],
        [0.62, 0.41, 0.33, 0.26, 0.18],
        segs=10,
        uv_layer=uv,
    )

    rng = random.Random(1541)
    twig_tips = []
    for k in range(6):
        ang = k * (2 * math.pi / 6) + rng.uniform(-0.22, 0.22)
        z0 = 2.9 + (k % 3) * 0.38
        r_mid = 1.45 + rng.uniform(-0.15, 0.25)
        r_end = 2.55 + rng.uniform(-0.2, 0.3)
        z_end = 6.2 + rng.uniform(0.1, 1.2)
        p0 = (0.0, 0.0, z0)
        p1 = (math.cos(ang) * r_mid * 0.55, math.sin(ang) * r_mid * 0.55, z0 + 1.2)
        p2 = (math.cos(ang) * r_mid, math.sin(ang) * r_mid, z0 + 2.3)
        p3 = (math.cos(ang + 0.08) * r_end, math.sin(ang + 0.08) * r_end, z_end)
        add_branch_tube(bm, [p0, p1, p2, p3], [0.15, 0.10, 0.07, 0.03], segs=6, uv_layer=uv)
        twig_tips.append(Vector(p3))

        for s in range(3):
            sa = ang + (s - 1) * 0.52 + rng.uniform(-0.12, 0.12)
            base_pt = Vector(p2 if s != 1 else p1)
            sr = rng.uniform(1.1, 1.65)
            sz = rng.uniform(1.1, 2.0)
            s_mid = base_pt + Vector((math.cos(sa) * sr * 0.5, math.sin(sa) * sr * 0.5, sz * 0.55))
            s_tip = base_pt + Vector((math.cos(sa) * sr, math.sin(sa) * sr, sz))
            add_branch_tube(bm, [base_pt, s_mid, s_tip], [0.065, 0.038, 0.015], segs=5, uv_layer=uv)
            twig_tips.append(s_tip)

    add_branch_tube(bm, [(0, 0, 3.8), (0.08, -0.06, 5.8), (-0.06, 0.08, 7.6), (0.04, 0.02, 8.9)], [0.16, 0.10, 0.055, 0.018], segs=6, uv_layer=uv)
    for k in range(5):
        a = k * (2 * math.pi / 5) + 0.3
        b_pt = Vector((0.0, 0.0, 6.4 + k * 0.35))
        t_pt = b_pt + Vector((math.cos(a) * 1.45, math.sin(a) * 1.45, 1.4 + rng.uniform(0, 0.8)))
        add_branch_tube(bm, [b_pt, b_pt.lerp(t_pt, 0.55), t_pt], [0.052, 0.032, 0.014], segs=5, uv_layer=uv)
        twig_tips.append(t_pt)

    mesh_trunk = bpy.data.meshes.new("trunk")
    bm.to_mesh(mesh_trunk)
    bm.free()
    obj_trunk = bpy.data.objects.new("ginkgo/trunk", mesh_trunk)
    obj_trunk.data.materials.append(mat_bark)
    obj_trunk.parent = root
    scene.collection.objects.link(obj_trunk)

    # 2. Lush 190 Curved 2x2 Bent Frond Cards (optimized for InstancedMesh, < 220 KB!)
    bm_fol = bmesh.new()
    uv_fol = bm_fol.loops.layers.uv.new("UVMap")

    total_cards = 190
    for i in range(total_cards):
        tip = twig_tips[i % len(twig_tips)]
        is_inner = (i % 3 == 0)
        rad = rng.uniform(0.12, 0.90) if is_inner else rng.uniform(0.32, 1.38)
        theta = rng.uniform(0, 2 * math.pi)
        phi = rng.uniform(-0.55, 0.75)
        pos = tip + Vector((
            math.cos(theta) * math.cos(phi) * rad,
            math.sin(theta) * math.cos(phi) * rad,
            math.sin(phi) * rad * 0.75 + (0.25 if not is_inner else -0.25),
        ))
        pos.z = max(4.05, min(9.85, pos.z))

        card_s = rng.uniform(1.38, 1.95)
        rot = Euler((
            rng.uniform(-0.85, 0.85),
            rng.uniform(-0.85, 0.85),
            rng.uniform(0, 2 * math.pi),
        ), 'XYZ').to_matrix().to_4x4()

        # Bent cross-V 2-quad card (6 verts -> crisp 3D volume, ultra-low poly for InstancedMesh!)
        v00 = bm_fol.verts.new(pos + rot @ Vector((-0.5 * card_s, -0.5 * card_s, -0.10 * card_s)))
        v10 = bm_fol.verts.new(pos + rot @ Vector((0.0, -0.5 * card_s, 0.06 * card_s)))
        v20 = bm_fol.verts.new(pos + rot @ Vector((0.5 * card_s, -0.5 * card_s, -0.10 * card_s)))
        v01 = bm_fol.verts.new(pos + rot @ Vector((-0.5 * card_s, 0.5 * card_s, -0.10 * card_s)))
        v11 = bm_fol.verts.new(pos + rot @ Vector((0.0, 0.5 * card_s, 0.06 * card_s)))
        v21 = bm_fol.verts.new(pos + rot @ Vector((0.5 * card_s, 0.5 * card_s, -0.10 * card_s)))

        mat_idx = 1 if is_inner or pos.z < 5.5 else 0
        f1 = bm_fol.faces.new((v00, v10, v11, v01))
        f1.material_index = mat_idx
        f1.smooth = True
        f1.loops[0][uv_fol].uv = (0.0, 0.0)
        f1.loops[1][uv_fol].uv = (0.5, 0.0)
        f1.loops[2][uv_fol].uv = (0.5, 1.0)
        f1.loops[3][uv_fol].uv = (0.0, 1.0)

        f2 = bm_fol.faces.new((v10, v20, v21, v11))
        f2.material_index = mat_idx
        f2.smooth = True
        f2.loops[0][uv_fol].uv = (0.5, 0.0)
        f2.loops[1][uv_fol].uv = (1.0, 0.0)
        f2.loops[2][uv_fol].uv = (1.0, 1.0)
        f2.loops[3][uv_fol].uv = (0.5, 1.0)

    mesh_fol = bpy.data.meshes.new("canopy")
    bm_fol.to_mesh(mesh_fol)
    bm_fol.free()
    obj_fol = bpy.data.objects.new("ginkgo/canopy", mesh_fol)
    obj_fol.data.materials.append(mat_outer)
    obj_fol.data.materials.append(mat_inner)
    obj_fol.parent = root
    scene.collection.objects.link(obj_fol)

    # 3. Granite Tree Protection Ring (`ginkgo/tree_ring`)
    bm_r = bmesh.new()
    uv_r = bm_r.loops.layers.uv.new("UVMap")
    segs_r = 16
    r_in, r_out, h_r = 1.08, 1.32, 0.34
    v_bi, v_bo, v_ti, v_to = [], [], [], []
    for k in range(segs_r):
        a = 2 * math.pi * k / segs_r
        ca, sa = math.cos(a), math.sin(a)
        v_bi.append(bm_r.verts.new((r_in * ca, r_in * sa, 0.0)))
        v_bo.append(bm_r.verts.new((r_out * ca, r_out * sa, 0.0)))
        v_ti.append(bm_r.verts.new((r_in * ca, r_in * sa, h_r)))
        v_to.append(bm_r.verts.new((r_out * ca, r_out * sa, h_r)))
    for k in range(segs_r):
        k2 = (k + 1) % segs_r
        faces = [
            bm_r.faces.new((v_ti[k], v_to[k], v_to[k2], v_ti[k2])),
            bm_r.faces.new((v_bo[k], v_bo[k2], v_to[k2], v_to[k])),
            bm_r.faces.new((v_bi[k2], v_bi[k], v_ti[k], v_ti[k2])),
        ]
        for f in faces:
            for l in f.loops:
                p = l.vert.co
                l[uv_r].uv = ((p.x + p.y) * 0.5, p.z * 0.5)
    mesh_ring = bpy.data.meshes.new("tree_ring")
    bm_r.to_mesh(mesh_ring)
    bm_r.free()
    obj_ring = bpy.data.objects.new("ginkgo/tree_ring", mesh_ring)
    obj_ring.data.materials.append(mat_stone)
    obj_ring.parent = root
    scene.collection.objects.link(obj_ring)

    # Export ultra-lightweight GLB (< 250 KB, zero packed shared textures!)
    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (root, obj_trunk, obj_fol, obj_ring):
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_glb),
        export_format='GLB',
        use_selection=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_yup=True,
    )

    if preview_png:
        # Attach textures temporarily for preview render
        for mat, tint in ((mat_outer, (0.95, 0.78, 0.22)), (mat_inner, (0.72, 0.46, 0.10))):
            nt = mat.node_tree
            bsdf = nt.nodes["Principled BSDF"]
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = load_image(frond_png, 'sRGB')
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs[7].default_value = (*tint, 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs[6])
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])

        world = bpy.data.worlds.new("PrevWorld")
        scene.world = world
        world.use_nodes = True
        bg = world.node_tree.nodes["Background"]
        bg.inputs["Color"].default_value = (0.72, 0.80, 0.88, 1.0)
        bg.inputs["Strength"].default_value = 0.72
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.exposure = 0.0

        sun = bpy.data.lights.new("Sun", type='SUN')
        sun.energy = 3.4
        sun.angle = math.radians(6)
        so = bpy.data.objects.new("Sun", sun)
        so.rotation_euler = (math.radians(48), math.radians(15), math.radians(-35))
        scene.collection.objects.link(so)

        cam_d = bpy.data.cameras.new("Cam")
        cam_o = bpy.data.objects.new("Cam", cam_d)
        cam_o.location = (8.5, -10.5, 5.4)
        direction = Vector((0, 0, 4.8)) - cam_o.location
        cam_o.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(cam_o)
        scene.camera = cam_o
        scene.render.resolution_x = 640
        scene.render.resolution_y = 640
        scene.render.film_transparent = False
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = os.path.abspath(preview_png)
        bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--frond", required=True)
    parser.add_argument("--pbr", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--preview", default=None)
    args = parser.parse_args(argv)

    render_ginkgo_frond_texture(args.frond)
    build_ginkgo_tree(args.frond, args.pbr, args.out, args.preview)
    kb = os.path.getsize(args.out) / 1024.0
    fkb = os.path.getsize(args.frond) / 1024.0
    print(f"[BLENDER GINKGO OK] ginkgo_tree.glb={kb:.1f} KB, ginkgo_frond.png={fkb:.1f} KB")


if __name__ == "__main__":
    main()
