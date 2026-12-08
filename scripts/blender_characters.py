"""
Headless Blender 4.2 Unified 5-Class 19-Bone Rigged Character Generator
Generates 5 lightweight animated SkinnedMesh GLBs (< 420 KB each):
  - char_ming_teacher.glb   (Ming Jiajing 1541 Jiaoyu: Wushamao + Yuanlingpao + Rank Badge + Beard + Fan)
  - char_ming_student.glb   (Ming Jiajing 1541 Shengyuan: Fangjin + Cross-Collar Lanshan + Book)
  - char_modern_teacher.glb (Modern Teacher: Tailored Blazer + Glasses + Rigid Hand-Mounted Tablet)
  - char_modern_student.glb (Modern Pingjiang Student: Uniform + Red Scarf + Sleek Backpack + Sneakers)
  - char_modern_parent.glb  (Modern Parent / Security Guard: Trench/Casual Coat + Shoulder Bag)

Upgrades:
  - 8 biomechanical NLA AnimationClips: Idle, Walk, Jog, Sit, Lecture, Bow, Wave, RaiseHand
  - Rigid bone-pinned accessories (__RIGID__<bone>) -> ZERO wrist-tablet clipping or hat deformation!
  - Seamless hip-pelvis overlap on modern trousers -> ZERO hip micro-gap!
  - Sleek upper-back student backpack + seated forward lean -> clears chair backrests cleanly!
  - Crisp 256x256 East Asian face portraits -> keeps every GLB < 420 KB and textures tiny!
"""

import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def save_rgba_png(path, width, height, rgba_floats):
    import numpy as np
    import tempfile
    img = bpy.data.images.new(os.path.basename(path), width=width, height=height, alpha=True)
    img.pixels.foreach_set(np.asarray(rgba_floats, dtype=np.float32))
    img.filepath_raw = os.path.abspath(path)
    img.file_format = 'PNG'
    try:
        img.save()
    except RuntimeError:
        img.filepath_raw = os.path.join(tempfile.gettempdir(), os.path.basename(path))
        img.save()
    return img


def generate_face_portrait(path, role_kind):
    """Generates a clean, friendly stylized East Asian portrait PNG (avoids uncanny valley)."""
    import numpy as np

    S = 256
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    u = xx / S
    v = yy / S

    is_young = role_kind in ("modern_boy", "modern_girl")
    is_ming_t = role_kind == "ming_teacher"
    is_female = role_kind in ("modern_girl", "modern_teacher_f", "modern_parent_f")

    if is_young:
        skin_hi = np.array([0.95, 0.81, 0.70], dtype=np.float32)
        skin_lo = np.array([0.89, 0.72, 0.60], dtype=np.float32)
    elif is_ming_t:
        skin_hi = np.array([0.89, 0.73, 0.61], dtype=np.float32)
        skin_lo = np.array([0.80, 0.63, 0.51], dtype=np.float32)
    else:
        skin_hi = np.array([0.92, 0.77, 0.66], dtype=np.float32)
        skin_lo = np.array([0.84, 0.68, 0.56], dtype=np.float32)

    rad = np.sqrt(((u - 0.5) * 1.10) ** 2 + ((v - 0.52) * 1.02) ** 2)
    grad_t = np.clip(rad / 0.60, 0.0, 1.0)[..., None]
    rgb = skin_hi * (1.0 - grad_t) + skin_lo * grad_t

    # Soft warm blush
    cheek_r = 0.22 if (is_young or is_female) else 0.11
    for cx in (0.34, 0.66):
        d = ((u - cx) / 0.095) ** 2 + ((v - 0.42) / 0.065) ** 2
        w = np.exp(-d * 1.5)[..., None] * cheek_r
        rgb = rgb * (1.0 - w) + np.array([0.92, 0.54, 0.48], dtype=np.float32) * w

    # Subtle stylized nose bridge & tip shadow (no harsh white stripe)
    d_nh = ((u - 0.5) / 0.018) ** 2 + ((v - 0.46) / 0.055) ** 2
    nh = np.exp(-d_nh * 1.6)[..., None] * 0.07
    rgb = np.clip(rgb + nh * np.array([1.0, 0.94, 0.88], dtype=np.float32), 0.0, 1.0)
    d_ns = ((u - 0.5) / 0.024) ** 2 + ((v - 0.395) / 0.012) ** 2
    ns = np.exp(-d_ns * 1.8)[..., None] * 0.11
    rgb = rgb * (1.0 - ns) + np.array([0.56, 0.36, 0.28], dtype=np.float32) * ns

    # Soft-feathered curved eyebrows
    brow_col = np.array([0.24, 0.21, 0.20], dtype=np.float32) if is_ming_t else np.array([0.14, 0.11, 0.10], dtype=np.float32)
    brow_thick = 0.009 if not is_female else 0.0072
    for side in (-1, 1):
        bx_c = 0.5 + side * 0.115
        rel_x = (u - bx_c) * side
        arch_v = 0.628 - 0.035 * (rel_x ** 2) - 0.06 * np.maximum(0.0, rel_x - 0.02)
        dx_m = np.clip(1.0 - np.maximum(0.0, np.abs(rel_x) - 0.048) / 0.022, 0.0, 1.0)
        dy_m = np.exp(-((v - arch_v) / brow_thick) ** 2 * 1.4)
        alpha_b = (dx_m * dy_m * 0.78)[..., None]
        rgb = rgb * (1.0 - alpha_b) + brow_col * alpha_b

    # Friendly stylized eyes (soft off-white sclera, warm dark-brown iris, soft curved lash)
    for ex in (0.382, 0.618):
        ew = 0.050
        eh = 0.032 if is_young else (0.028 if is_female else 0.025)
        ed = ((u - ex) / ew) ** 2 + ((v - 0.545) / eh) ** 2
        sclera_m = np.clip(1.0 - np.maximum(0.0, ed - 0.78) * 4.5, 0.0, 1.0)[..., None]
        rgb = rgb * (1.0 - sclera_m) + np.array([0.94, 0.93, 0.91], dtype=np.float32) * sclera_m

        iris_r = eh * 0.88
        iris_d = np.sqrt(((u - ex) * 0.95) ** 2 + ((v - 0.545) * 1.0) ** 2)
        iris_m = np.clip(1.0 - np.maximum(0.0, (iris_d / iris_r) - 0.78) * 4.5, 0.0, 1.0)[..., None]
        rgb = rgb * (1.0 - iris_m) + np.array([0.20, 0.13, 0.10], dtype=np.float32) * iris_m

        pup_m = np.clip(1.0 - np.maximum(0.0, (iris_d / (iris_r * 0.52)) - 0.75) * 4.5, 0.0, 1.0)[..., None]
        rgb = rgb * (1.0 - pup_m) + np.array([0.07, 0.05, 0.04], dtype=np.float32) * pup_m

        # Soft eye catchlight (subtle, not laser-sharp)
        cat_d = np.sqrt((u - (ex - 0.008)) ** 2 + (v - 0.555) ** 2)
        cat_m = np.clip(1.0 - (cat_d / 0.0085), 0.0, 1.0)[..., None]
        rgb = np.clip(rgb + cat_m * 0.45, 0.0, 1.0)

        # Curved upper lash & subtle crease
        lash_v = 0.545 + eh * np.sqrt(np.clip(1.0 - ((u - ex) / (ew * 1.08)) ** 2, 0.0, 1.0))
        dx_l = np.clip(1.0 - np.maximum(0.0, np.abs(u - ex) - ew * 0.95) / 0.012, 0.0, 1.0)
        dy_l = np.exp(-((v - lash_v) / 0.0055) ** 2 * 1.6)
        lash_a = (dx_l * dy_l * 0.82)[..., None]
        rgb = rgb * (1.0 - lash_a) + np.array([0.11, 0.08, 0.07], dtype=np.float32) * lash_a

    # Gentle smile mouth
    lip_col = np.array([0.78, 0.42, 0.39], dtype=np.float32) if (is_female or is_young) else np.array([0.70, 0.42, 0.38], dtype=np.float32)
    lip_d = ((u - 0.5) / 0.052) ** 2 + ((v - 0.305) / 0.015) ** 2
    lip_m = np.clip(1.0 - np.maximum(0.0, lip_d - 0.65) * 3.0, 0.0, 1.0)[..., None] * 0.55
    rgb = rgb * (1.0 - lip_m) + lip_col * lip_m
    mouth_v = 0.304 + 2.4 * ((u - 0.5) ** 2)
    dx_m = np.clip(1.0 - np.maximum(0.0, np.abs(u - 0.5) - 0.042) / 0.012, 0.0, 1.0)
    dy_m = np.exp(-((v - mouth_v) / 0.0032) ** 2 * 1.6)
    ml_a = (dx_m * dy_m * 0.48)[..., None]
    rgb = rgb * (1.0 - ml_a) + np.array([0.46, 0.22, 0.20], dtype=np.float32) * ml_a

    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1).reshape(-1)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    return save_rgba_png(path, S, S, rgba)


def generate_ming_badge(path):
    """Generates an embroidered gold & azure Ming civil official rank badge PNG (128x128)."""
    import numpy as np

    S = 128
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    u = xx / S
    v = yy / S

    rgb = np.zeros((S, S, 3), dtype=np.float32)
    rgb[:] = np.array([0.09, 0.21, 0.26], dtype=np.float32)

    border = (u < 0.07) | (u > 0.93) | (v < 0.07) | (v > 0.93)
    inner_line = ((np.abs(u - 0.11) < 0.015) | (np.abs(u - 0.89) < 0.015) | (np.abs(v - 0.11) < 0.015) | (np.abs(v - 0.89) < 0.015)) & (~border)
    gold = np.array([0.88, 0.70, 0.28], dtype=np.float32)
    rgb[border] = gold
    rgb[inner_line] = gold * 0.95

    wave = v < (0.22 + 0.03 * np.sin(u * 28.0))
    rgb[wave & (~border)] = np.array([0.32, 0.62, 0.68], dtype=np.float32)
    bird = (((u - 0.5) / 0.18) ** 2 + ((v - 0.53) / 0.11) ** 2 < 1.0) | (((u - 0.42) / 0.12) ** 2 + ((v - 0.62) / 0.06) ** 2 < 1.0)
    rgb[bird] = np.array([0.94, 0.82, 0.44], dtype=np.float32)

    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1).reshape(-1)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    return save_rgba_png(path, S, S, rgba)


def make_mat(name, color, roughness=0.72, metallic=0.0, image=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    return mat


def create_continuous_body_and_limbs(cfg, mats):
    """
    Continuous Catmull-Clark subdivided body with seamless hip/pelvis overlap (zero hip micro-gap!).
    Front faces -Y, Z-up, feet flush at z=0.0.
    """
    H = cfg["height"]
    s = H / 1.72
    wide_sleeve = cfg["wide_sleeve"]
    robe_skirt = cfg["robe_skirt"]
    long_coat = cfg.get("long_coat", False)

    bm = bmesh.new()
    n_ring = 14
    hem_z = 0.62 * s if long_coat else 0.715 * s
    sections = [
        (hem_z, 0.184 * s, 0.126 * s, 0.0, mats["robe_lower"]),
        (hem_z + 0.025 * s, 0.182 * s, 0.125 * s, 0.0, mats["robe_lower"]),
        (0.84 * s, 0.172 * s, 0.118 * s, 0.0, mats["robe_lower"]),
        (0.95 * s, 0.160 * s, 0.112 * s, 0.0, mats["robe"]),
        (1.04 * s, 0.155 * s, 0.108 * s, 0.0, mats["robe"]),
        (1.16 * s, 0.178 * s, 0.120 * s, -0.004 * s, mats["robe"]),
        (1.28 * s, 0.195 * s, 0.125 * s, -0.006 * s, mats["robe"]),
        (1.36 * s, 0.178 * s, 0.108 * s, -0.002 * s, mats["robe"]),
        (1.395 * s, 0.115 * s, 0.082 * s, 0.0, mats["robe"]),
        (1.405 * s, 0.088 * s, 0.072 * s, 0.0, mats["collar"]),
        (1.43 * s, 0.066 * s, 0.064 * s, 0.0, mats["collar"]),
        (1.49 * s, 0.044 * s, 0.045 * s, 0.004 * s, mats["skin"]),
    ]

    rings = []
    for z, rx, ry, y_off, m_idx in sections:
        ring = []
        for i in range(n_ring):
            a = 2 * math.pi * i / n_ring
            v = bm.verts.new((rx * math.cos(a), y_off + ry * math.sin(a), z))
            ring.append(v)
        rings.append((ring, m_idx))

    for r_i in range(len(rings) - 1):
        r0, m0 = rings[r_i]
        r1, m1 = rings[r_i + 1]
        for k in range(n_ring):
            k2 = (k + 1) % n_ring
            f = bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
            f.material_index = m1 if r_i >= 8 else m0
            f.smooth = True

    bm.faces.new(rings[-1][0]).material_index = mats["skin"]

    def add_arm_tube(side_sign):
        arm_profile = [
            (Vector((side_sign * 0.142 * s, 0.00, 1.32 * s)), 0.064 * s, 0.062 * s, mats["robe"]),
            (Vector((side_sign * 0.198 * s, -0.004 * s, 1.31 * s)), 0.062 * s, 0.060 * s, mats["sleeve"]),
            (Vector((side_sign * 0.226 * s, -0.010 * s, 1.19 * s)), (0.068 if wide_sleeve else 0.049) * s, (0.066 if wide_sleeve else 0.048) * s, mats["sleeve"]),
            (Vector((side_sign * 0.238 * s, -0.018 * s, 1.07 * s)), (0.078 if wide_sleeve else 0.044) * s, (0.074 if wide_sleeve else 0.044) * s, mats["sleeve"]),
            (Vector((side_sign * 0.244 * s, -0.024 * s, 0.95 * s)), (0.092 if wide_sleeve else 0.039) * s, (0.088 if wide_sleeve else 0.039) * s, mats["sleeve"]),
            (Vector((side_sign * 0.246 * s, -0.026 * s, 0.87 * s)), (0.096 if wide_sleeve else 0.037) * s, (0.092 if wide_sleeve else 0.037) * s, mats["cuff"]),
            (Vector((side_sign * 0.242 * s, -0.026 * s, 0.855 * s)), 0.028 * s, 0.028 * s, mats["skin"]),
            (Vector((side_sign * 0.240 * s, -0.030 * s, 0.79 * s)), 0.022 * s, 0.030 * s, mats["skin"]),
            (Vector((side_sign * 0.236 * s, -0.034 * s, 0.74 * s)), 0.014 * s, 0.020 * s, mats["skin"]),
        ]
        n_arm = 12
        prev_ar = None
        for idx, (pt, rx_a, ry_a, m_i) in enumerate(arm_profile):
            ar = []
            t_dir = (arm_profile[min(len(arm_profile) - 1, idx + 1)][0] - arm_profile[max(0, idx - 1)][0]).normalized()
            up_ref = Vector((0, 1, 0))
            axis_x = up_ref.cross(t_dir).normalized()
            axis_y = t_dir.cross(axis_x).normalized()
            for j in range(n_arm):
                a = 2 * math.pi * j / n_arm
                offset = axis_x * (math.cos(a) * rx_a) + axis_y * (math.sin(a) * ry_a)
                ar.append(bm.verts.new(pt + offset))
            if prev_ar is not None:
                for j in range(n_arm):
                    j2 = (j + 1) % n_arm
                    f = bm.faces.new((prev_ar[j], prev_ar[j2], ar[j2], ar[j]))
                    f.material_index = m_i
                    f.smooth = True
            else:
                bm.faces.new(list(reversed(ar))).material_index = mats["robe"]
            prev_ar = ar
        f_tip = bm.faces.new(prev_ar)
        f_tip.material_index = mats["skin"]
        f_tip.smooth = True

    add_arm_tube(-1)
    add_arm_tube(1)

    bottom_ring = rings[0][0]
    f_bot = bm.faces.new(list(reversed(bottom_ring)))
    f_bot.material_index = mats["robe_lower"]

    if not robe_skirt:
        # Seamless deep-overlapping pelvis block so walking/sitting never reveals a hip seam
        pelvis_rings = []
        for pz, prx, pry in (
            (0.66 * s, 0.172 * s, 0.114 * s),
            (0.76 * s, 0.174 * s, 0.116 * s),
            (0.88 * s, 0.170 * s, 0.114 * s),
        ):
            pring = []
            for k in range(n_ring):
                a = 2 * math.pi * k / n_ring
                pring.append(bm.verts.new((prx * math.cos(a), pry * math.sin(a), pz)))
            pelvis_rings.append(pring)
        for pr_i in range(len(pelvis_rings) - 1):
            r0, r1 = pelvis_rings[pr_i], pelvis_rings[pr_i + 1]
            for k in range(n_ring):
                k2 = (k + 1) % n_ring
                f = bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
                f.material_index = mats["pants"]
                f.smooth = True
        bm.faces.new(list(reversed(pelvis_rings[0]))).material_index = mats["pants"]
        bm.faces.new(pelvis_rings[-1]).material_index = mats["pants"]

    for side_sign in (-1, 1):
        lx = side_sign * 0.088 * s
        leg_profile = [
            (0.89 * s, 0.095 * s, 0.098 * s, 0.0, mats["pants"]),
            (0.74 * s, 0.090 * s, 0.094 * s, 0.0, mats["pants"]),
            (0.58 * s, 0.076 * s, 0.082 * s, 0.0, mats["pants"]),
            (0.45 * s, 0.068 * s, 0.072 * s, -0.004 * s, mats["pants"]),
            (0.26 * s, 0.060 * s, 0.064 * s, 0.002 * s, mats["pants"]),
            (0.08 * s, 0.052 * s, 0.056 * s, 0.0, mats["pants"]),
            (0.065 * s, 0.048 * s, 0.062 * s, -0.012 * s, mats["shoe"]),
            (0.024 * s, 0.050 * s, 0.096 * s, -0.036 * s, mats["shoe"]),
            (0.002, 0.050 * s, 0.098 * s, -0.036 * s, mats["sole"]),
        ]
        prev_lr = None
        n_leg = 10
        for lz, lrx, lry, ly_off, m_i in leg_profile:
            lr = []
            for k in range(n_leg):
                a = 2 * math.pi * k / n_leg
                lr.append(bm.verts.new((lx + lrx * math.cos(a), ly_off + lry * math.sin(a), lz)))
            if prev_lr is not None:
                for k in range(n_leg):
                    k2 = (k + 1) % n_leg
                    f = bm.faces.new((prev_lr[k], prev_lr[k2], lr[k2], lr[k]))
                    f.material_index = m_i
                    f.smooth = True
            else:
                bm.faces.new(lr).material_index = mats["pants"]
            prev_lr = lr
        f_sole = bm.faces.new(list(reversed(prev_lr)))
        f_sole.material_index = mats["sole"]

    if robe_skirt:
        for front_sign in (-1, 1):
            skirt_rings = []
            for row, (sz, sw, sd, m_i) in enumerate([
                (0.95 * s, 0.165 * s, 0.115 * s, mats["robe"]),
                (0.72 * s, 0.188 * s, 0.132 * s, mats["robe"]),
                (0.42 * s, 0.208 * s, 0.145 * s, mats["robe"]),
                (0.28 * s, 0.215 * s, 0.150 * s, mats["cuff"]),
            ]):
                row_v = []
                for j in range(9):
                    u = -1.0 + 2.0 * (j / 8.0)
                    ang = u * 1.15
                    vx = math.sin(ang) * sw
                    vy = front_sign * math.cos(ang) * sd
                    row_v.append(bm.verts.new((vx, vy, sz)))
                skirt_rings.append((row_v, m_i))
            for r in range(len(skirt_rings) - 1):
                r0, m0 = skirt_rings[r]
                r1, m1 = skirt_rings[r + 1]
                for j in range(8):
                    quad = (r0[j], r1[j], r1[j + 1], r0[j + 1]) if front_sign < 0 else (r0[j], r0[j + 1], r1[j + 1], r1[j])
                    f = bm.faces.new(quad)
                    f.material_index = m1 if r == len(skirt_rings) - 2 else m0
                    f.smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("CharacterBody")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("BodyMesh", mesh)
    for m in mats["list"]:
        obj.data.materials.append(m)
    bpy.context.scene.collection.objects.link(obj)

    sub = obj.modifiers.new("Subsurf", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    return obj


def build_sculpted_head_mesh(cfg, mats, face_mat):
    s = cfg["height"] / 1.72
    hc = Vector((0.0, 0.0, 1.56 * s))

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.095 * s)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        norm_z = z / (0.095 * s)
        jaw_scale = 0.80 if norm_z < -0.25 else 0.96
        x *= 0.90 * jaw_scale
        z *= 1.14
        if y < -0.02 * s:
            nose_w = math.exp(-((x / (0.020 * s)) ** 2) - (((z - (-0.012 * s)) / (0.026 * s)) ** 2))
            chin_w = math.exp(-((x / (0.026 * s)) ** 2) - (((z - (-0.072 * s)) / (0.022 * s)) ** 2))
            y -= (nose_w * 0.011 + chin_w * 0.005) * s
        v.co = hc + Vector((x, y, z))

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        f.material_index = 0
        f.smooth = True
        for l in f.loops:
            rel = l.vert.co - hc
            if rel.y <= 0.012 * s:
                theta = math.atan2(rel.x, max(0.005, -rel.y))
                u = max(0.04, min(0.96, 0.5 + theta / (math.pi * 0.78)))
                vv = max(0.04, min(0.96, 0.50 + (rel.z / (0.112 * s)) * 0.52))
                l[uv_layer].uv = (u, vv)
            else:
                l[uv_layer].uv = (0.04, 0.94)

    for side in (-1, 1):
        res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.018 * s)
        for v in res["verts"]:
            v.co.x = v.co.x * 0.45 + side * 0.086 * s
            v.co.y = v.co.y * 0.75 + 0.012 * s
            v.co.z = v.co.z * 1.28 + hc.z - 0.005 * s
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

    mesh = bpy.data.meshes.new("HeadMesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("HeadMesh", mesh)
    obj.data.materials.append(face_mat)
    obj.data.materials.append(mats["skin_mat"])
    bpy.context.scene.collection.objects.link(obj)
    # Tag head strictly to Head bone for clean neck-head tracking & 1st-person head hide
    vg = obj.vertex_groups.new(name="__RIGID__Head")
    vg.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    return obj


def add_garment_accessories(role, cfg, mats, badge_img=None):
    """Builds headwear & props tagged with __RIGID__<bone> so they NEVER deform or clip wrists!"""
    s = cfg["height"] / 1.72
    acc_objs = []

    def make_bmesh_obj(name, bm, mat, bone_name):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        for f in bm.faces:
            f.smooth = True
        m = bpy.data.meshes.new(name)
        bm.to_mesh(m)
        bm.free()
        o = bpy.data.objects.new(name, m)
        o.data.materials.append(mat)
        bpy.context.scene.collection.objects.link(o)
        vg = o.vertex_groups.new(name=f"__RIGID__{bone_name}")
        vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        acc_objs.append((o, bone_name))
        return o

    hc = Vector((0.0, 0.0, 1.56 * s))
    bm_hair = bmesh.new()
    bmesh.ops.create_uvsphere(bm_hair, u_segments=16, v_segments=12, radius=0.104 * s)
    for v in bm_hair.verts:
        v.co.x *= 0.94
        v.co.z *= 1.05
        v.co += hc + Vector((0, 0.018 * s, 0.024 * s))
    del_faces = [f for f in bm_hair.faces if f.calc_center_median().y < -0.048 * s and f.calc_center_median().z < hc.z + 0.054 * s]
    bmesh.ops.delete(bm_hair, geom=del_faces, context='FACES')
    make_bmesh_obj("Hair", bm_hair, mats["hair_mat"], "Head")

    if role == "ming_teacher":
        bm_hat = bmesh.new()
        bmesh.ops.create_cone(bm_hat, cap_ends=True, cap_tris=False, segments=16, radius1=0.098 * s, radius2=0.092 * s, depth=0.08 * s, matrix=Matrix.Translation(hc + Vector((0, 0.008 * s, 0.095 * s))))
        bmesh.ops.create_cone(bm_hat, cap_ends=True, cap_tris=False, segments=14, radius1=0.082 * s, radius2=0.074 * s, depth=0.075 * s, matrix=Matrix.Translation(hc + Vector((0, 0.040 * s, 0.135 * s))))
        for side in (-1, 1):
            m = Matrix.Translation(hc + Vector((side * 0.175 * s, 0.058 * s, 0.105 * s))) @ Euler((0, side * -0.06, side * -0.14)).to_matrix().to_4x4()
            bmesh.ops.create_cube(bm_hat, size=1.0, matrix=m @ Matrix.Diagonal((0.18 * s, 0.046 * s, 0.008 * s, 1.0)))
        make_bmesh_obj("Wushamao", bm_hat, mats["dark_cloth_mat"], "Head")

        bm_b = bmesh.new()
        bmesh.ops.create_cone(bm_b, cap_ends=True, segments=8, radius1=0.018 * s, radius2=0.004 * s, depth=0.11 * s, matrix=Matrix.Translation(hc + Vector((0, -0.074 * s, -0.135 * s))) @ Euler((math.radians(175), 0, 0)).to_matrix().to_4x4())
        make_bmesh_obj("Beard", bm_b, mats["beard_mat"], "Head")

        bm_bg = bmesh.new()
        bmesh.ops.create_cube(bm_bg, size=1.0, matrix=Matrix.Translation((0, -0.128 * s, 1.23 * s)) @ Matrix.Diagonal((0.155 * s, 0.014 * s, 0.155 * s, 1.0)))
        uv_bg = bm_bg.loops.layers.uv.new("UVMap")
        for f in bm_bg.faces:
            for l in f.loops:
                l[uv_bg].uv = ((l.vert.co.x / (0.155 * s)) + 0.5, ((l.vert.co.z - 1.23 * s) / (0.155 * s)) + 0.5)
        badge_mat = make_mat("ming_rank_badge", (0.86, 0.72, 0.34), roughness=0.55, image=badge_img)
        make_bmesh_obj("RankBadge", bm_bg, badge_mat, "Chest")

        bm_belt = bmesh.new()
        bmesh.ops.create_cone(bm_belt, cap_ends=True, segments=16, radius1=0.165 * s, radius2=0.158 * s, depth=0.045 * s, matrix=Matrix.Translation((0, 0, 1.01 * s)) @ Matrix.Diagonal((1.0, 0.74, 1.0, 1.0)))
        make_bmesh_obj("Belt", bm_belt, mats["gold_mat"], "Spine")

        bm_fan = bmesh.new()
        bmesh.ops.create_cube(bm_fan, size=1.0, matrix=Matrix.Translation((0.238 * s, -0.115 * s, 0.76 * s)) @ Matrix.Diagonal((0.018 * s, 0.20 * s, 0.028 * s, 1.0)))
        make_bmesh_obj("Fan", bm_fan, mats["gold_mat"], "Hand.R")

    elif role == "ming_student":
        bm_cap = bmesh.new()
        bmesh.ops.create_cone(bm_cap, cap_ends=True, segments=16, radius1=0.095 * s, radius2=0.094 * s, depth=0.025 * s, matrix=Matrix.Translation(hc + Vector((0, 0.01 * s, 0.068 * s))))
        m_sq = Matrix.Translation(hc + Vector((0, 0.016 * s, 0.148 * s))) @ Euler((-0.08, 0, 0)).to_matrix().to_4x4()
        bmesh.ops.create_cube(bm_cap, size=1.0, matrix=m_sq @ Matrix.Diagonal((0.175 * s, 0.185 * s, 0.145 * s, 1.0)))
        bmesh.ops.bevel(bm_cap, geom=bm_cap.edges[:], offset=0.010 * s, segments=1, affect='EDGES')
        make_bmesh_obj("Fangjin", bm_cap, mats["dark_cloth_mat"], "Head")

        bm_trim = bmesh.new()
        for side in (-1, 1):
            mt = Matrix.Translation((side * 0.044 * s, -0.114 * s, 1.25 * s)) @ Euler((0.18, 0, side * 0.40)).to_matrix().to_4x4()
            bmesh.ops.create_cube(bm_trim, size=1.0, matrix=mt @ Matrix.Diagonal((0.028 * s, 0.018 * s, 0.27 * s, 1.0)))
        bmesh.ops.create_cone(bm_trim, cap_ends=True, segments=16, radius1=0.164 * s, radius2=0.160 * s, depth=0.044 * s, matrix=Matrix.Translation((0, 0, 1.00 * s)) @ Matrix.Diagonal((1.0, 0.72, 1.0, 1.0)))
        make_bmesh_obj("SashTrim", bm_trim, mats["dark_cloth_mat"], "Spine")

        bm_bk = bmesh.new()
        bmesh.ops.create_cube(bm_bk, size=1.0, matrix=Matrix.Translation((-0.245 * s, -0.09 * s, 0.77 * s)) @ Matrix.Diagonal((0.028 * s, 0.14 * s, 0.20 * s, 1.0)))
        make_bmesh_obj("ClassicBook", bm_bk, mats["book_mat"], "Hand.L")

    elif role == "modern_teacher":
        bm_gl = bmesh.new()
        for side in (-1, 1):
            bmesh.ops.create_cube(bm_gl, size=1.0, matrix=Matrix.Translation(hc + Vector((side * 0.031 * s, -0.096 * s, 0.008 * s))) @ Matrix.Diagonal((0.036 * s, 0.008 * s, 0.018 * s, 1.0)))
        bmesh.ops.create_cube(bm_gl, size=1.0, matrix=Matrix.Translation(hc + Vector((0, -0.098 * s, 0.012 * s))) @ Matrix.Diagonal((0.024 * s, 0.006 * s, 0.005 * s, 1.0)))
        make_bmesh_obj("Glasses", bm_gl, mats["metal_mat"], "Head")

        # Tablet cleanly seated forward of palm & rigidly weighted to Hand.R (zero wrist clipping!)
        bm_tab = bmesh.new()
        mt = Matrix.Translation((0.258 * s, -0.105 * s, 0.755 * s)) @ Euler((0.08, 0.0, 0.12)).to_matrix().to_4x4()
        bmesh.ops.create_cube(bm_tab, size=1.0, matrix=mt @ Matrix.Diagonal((0.016 * s, 0.155 * s, 0.205 * s, 1.0)))
        bmesh.ops.bevel(bm_tab, geom=bm_tab.edges[:], offset=0.003 * s, segments=1, affect='EDGES')
        make_bmesh_obj("Tablet", bm_tab, mats["metal_mat"], "Hand.R")

    elif role == "modern_student":
        bm_sc = bmesh.new()
        bmesh.ops.create_cone(bm_sc, cap_ends=True, segments=8, radius1=0.054 * s, radius2=0.008 * s, depth=0.22 * s, matrix=Matrix.Translation((0, -0.120 * s, 1.15 * s)) @ Euler((math.radians(172), 0, 0)).to_matrix().to_4x4())
        make_bmesh_obj("RedScarf", bm_sc, mats["red_mat"], "Chest")

        # Sleek upper-back backpack positioned high enough to clear classroom chair backrests
        bm_bp = bmesh.new()
        bmesh.ops.create_cube(bm_bp, size=1.0, matrix=Matrix.Translation((0, 0.145 * s, 1.18 * s)) @ Matrix.Diagonal((0.22 * s, 0.095 * s, 0.25 * s, 1.0)))
        bmesh.ops.bevel(bm_bp, geom=bm_bp.edges[:], offset=0.018 * s, segments=1, affect='EDGES')
        make_bmesh_obj("Backpack", bm_bp, mats["pack_mat"], "Chest")

    elif role == "modern_parent":
        # Everyday commuter crossbody/shoulder bag + coat lapel
        bm_bag = bmesh.new()
        bmesh.ops.create_cube(bm_bag, size=1.0, matrix=Matrix.Translation((-0.205 * s, 0.04 * s, 0.90 * s)) @ Matrix.Diagonal((0.085 * s, 0.22 * s, 0.24 * s, 1.0)))
        bmesh.ops.bevel(bm_bag, geom=bm_bag.edges[:], offset=0.014 * s, segments=1, affect='EDGES')
        make_bmesh_obj("ShoulderBag", bm_bag, mats["pack_mat"], "Spine")

    return acc_objs


def create_armature(height):
    s = height / 1.72
    arm_data = bpy.data.armatures.new("CharacterRig")
    arm_obj = bpy.data.objects.new("CharacterRig", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connected=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = parent
            b.use_connect = connected
        return b

    hips = add_bone("Hips", (0, 0, 0.84 * s), (0, 0, 0.96 * s))
    spine = add_bone("Spine", (0, 0, 0.96 * s), (0, 0, 1.14 * s), hips, True)
    chest = add_bone("Chest", (0, 0, 1.14 * s), (0, 0, 1.38 * s), spine, True)
    neck = add_bone("Neck", (0, 0, 1.38 * s), (0, 0, 1.49 * s), chest, True)
    add_bone("Head", (0, 0, 1.49 * s), (0, 0, 1.69 * s), neck, True)

    for side_str, sg in (("L", -1), ("R", 1)):
        sh = add_bone(f"Shoulder.{side_str}", (sg * 0.05 * s, 0, 1.32 * s), (sg * 0.21 * s, 0, 1.30 * s), chest, False)
        ua = add_bone(f"UpperArm.{side_str}", (sg * 0.21 * s, 0, 1.30 * s), (sg * 0.24 * s, -0.015 * s, 1.08 * s), sh, True)
        fa = add_bone(f"Forearm.{side_str}", (sg * 0.24 * s, -0.015 * s, 1.08 * s), (sg * 0.245 * s, -0.028 * s, 0.85 * s), ua, True)
        add_bone(f"Hand.{side_str}", (sg * 0.245 * s, -0.028 * s, 0.85 * s), (sg * 0.238 * s, -0.036 * s, 0.75 * s), fa, True)

        th = add_bone(f"Thigh.{side_str}", (sg * 0.088 * s, 0, 0.83 * s), (sg * 0.088 * s, -0.004 * s, 0.45 * s), hips, False)
        sn = add_bone(f"Shin.{side_str}", (sg * 0.088 * s, -0.004 * s, 0.45 * s), (sg * 0.088 * s, -0.005 * s, 0.065 * s), th, True)
        add_bone(f"Foot.{side_str}", (sg * 0.088 * s, -0.005 * s, 0.065 * s), (sg * 0.088 * s, -0.10 * s, 0.02 * s), sn, True)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def assign_smooth_capsule_weights(mesh_obj, arm_obj, height):
    """Assigns rigid weights for tagged accessories/head and smooth capsule weights for organic limbs."""
    s = height / 1.72
    bones = arm_obj.data.bones
    vgroups = {b.name: mesh_obj.vertex_groups.new(name=b.name) for b in bones}

    # Build lookup of vertex index -> rigid target bone from temporary __RIGID__* groups
    rigid_map = {}
    rigid_groups = [vg for vg in mesh_obj.vertex_groups if vg.name.startswith("__RIGID__")]
    rigid_idx_to_bone = {vg.index: vg.name[len("__RIGID__"):] for vg in rigid_groups}

    for v in mesh_obj.data.vertices:
        for g in v.groups:
            if g.group in rigid_idx_to_bone and g.weight > 0.5:
                rigid_map[v.index] = rigid_idx_to_bone[g.group]
                break

    def seg_dist(p, a, b):
        ab = b - a
        l2 = ab.length_squared
        if l2 < 1e-8:
            return (p - a).length
        t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
        return (p - (a + ab * t)).length

    bone_segs = []
    for b in bones:
        falloff = 0.08 * s
        if b.name in ("Hips", "Spine", "Chest"):
            falloff = 0.13 * s
        elif b.name in ("Head", "Neck"):
            falloff = 0.09 * s
        bone_segs.append((b.name, b.head_local.copy(), b.tail_local.copy(), falloff))

    for v in mesh_obj.data.vertices:
        if v.index in rigid_map:
            btarget = rigid_map[v.index]
            if btarget in vgroups:
                vgroups[btarget].add([v.index], 1.0, 'REPLACE')
                continue

        p = v.co
        weights = {}
        in_left = p.x < -0.165 * s
        in_right = p.x > 0.165 * s
        is_head = p.z >= 1.44 * s
        is_leg = p.z <= 0.78 * s and abs(p.x) < 0.175 * s and abs(p.y) < 0.118 * s

        for bname, a, b, rad in bone_segs:
            if bname.endswith(".L") and p.x > 0.02 * s:
                continue
            if bname.endswith(".R") and p.x < -0.02 * s:
                continue
            if (in_left or in_right) and bname in ("Hips", "Spine", "Thigh.L", "Thigh.R", "Shin.L", "Shin.R"):
                continue
            if is_leg and bname in ("UpperArm.L", "UpperArm.R", "Forearm.L", "Forearm.R", "Hand.L", "Hand.R", "Chest", "Head", "Neck"):
                continue
            if is_head and bname not in ("Head", "Neck", "Chest"):
                continue
            if not (in_left or in_right) and p.z < 1.22 * s and bname in ("UpperArm.L", "UpperArm.R", "Forearm.L", "Forearm.R", "Hand.L", "Hand.R"):
                continue

            d = seg_dist(p, a, b)
            w = math.exp(-((d / rad) ** 2) * 1.45)
            if w > 0.01:
                weights[bname] = w

        if not weights:
            weights["Hips"] = 1.0

        top = sorted(weights.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(w for _, w in top)
        for bname, w in top:
            vgroups[bname].add([v.index], w / tot, 'REPLACE')

    for vg in rigid_groups:
        mesh_obj.vertex_groups.remove(vg)

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm_obj


def bake_animations(arm_obj, height, role):
    """Creates 11 biomechanical animation Actions pushed onto NLA tracks:
    Idle, Walk, Jog, Sit, Lecture, Bow, Wave, RaiseHand, Calisthenics, Talk, UmbrellaWalk."""
    s = height / 1.72
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='POSE')
    pb = arm_obj.pose.bones

    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    def clear_pose():
        for b in pb:
            b.rotation_mode = 'XYZ'
            b.rotation_euler = (0.0, 0.0, 0.0)
            b.location = (0.0, 0.0, 0.0)

    def key_all(frame):
        for b in pb:
            b.keyframe_insert(data_path="rotation_euler", frame=frame)
            if b.name == "Hips":
                b.keyframe_insert(data_path="location", frame=frame)

    def make_clip(name, total_frames, eval_fn, step=3):
        act = bpy.data.actions.new(name)
        arm_obj.animation_data.action = act
        for f in range(1, total_frames + 1, step):
            u = (f - 1) / (total_frames - 1)
            clear_pose()
            eval_fn(u)
            key_all(f)
        if (total_frames - 1) % step != 0:
            clear_pose()
            eval_fn(1.0)
            key_all(total_frames)

        track = arm_obj.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, act)
        strip.name = name
        arm_obj.animation_data.action = None

    def anim_idle(u):
        p = u * 2 * math.pi
        pb["Hips"].location = (math.sin(p) * 0.008 * s, math.sin(p * 2) * 0.003 * s, 0)
        pb["Hips"].rotation_euler = (0.01, 0.0, math.sin(p) * 0.018)
        pb["Spine"].rotation_euler = (0.02 + math.sin(p * 2) * 0.016, math.sin(p) * 0.015, -math.sin(p) * 0.014)
        pb["Chest"].rotation_euler = (math.sin(p * 2) * 0.018, math.sin(p) * 0.02, 0)
        pb["Neck"].rotation_euler = (-0.01, math.sin(p * 0.5) * 0.04, 0)
        pb["Head"].rotation_euler = (math.sin(p * 2) * 0.022, math.sin(p) * 0.09, math.sin(p * 0.5) * 0.02)
        pb["Shoulder.L"].rotation_euler = (0, 0, -0.02 - math.sin(p * 2) * 0.015)
        pb["Shoulder.R"].rotation_euler = (0, 0, 0.02 + math.sin(p * 2) * 0.015)
        pb["UpperArm.L"].rotation_euler = (math.sin(p) * 0.035, 0.05, 0.04)
        pb["UpperArm.R"].rotation_euler = (-math.sin(p) * 0.035, -0.05, -0.04)
        pb["Forearm.L"].rotation_euler = (-0.20 + math.sin(p) * 0.03, 0, 0)
        pb["Forearm.R"].rotation_euler = (-0.20 - math.sin(p) * 0.03, 0, 0)

    def anim_walk(u):
        p = u * 2 * math.pi
        sL = math.sin(p)
        sR = math.sin(p + math.pi)
        cL = math.cos(p)
        cR = math.cos(p + math.pi)
        # Asymmetric biomechanical stride: double-frequency vertical bounce + lateral weight shift + pelvic roll
        bob = abs(cL) * 0.030 * s
        lat = math.cos(p) * 0.014 * s
        pb["Hips"].location = (lat, bob, 0)
        pb["Hips"].rotation_euler = (0.035, sL * 0.075, -cL * 0.045)
        pb["Spine"].rotation_euler = (0.02, -sL * 0.035, cL * 0.025)
        pb["Chest"].rotation_euler = (0.045, -sL * 0.09, cL * 0.022)
        pb["Neck"].rotation_euler = (-0.02, sL * 0.03, 0)
        pb["Head"].rotation_euler = (-0.02 + math.sin(p * 2) * 0.015, sL * 0.035, -cL * 0.018)
        pb["Shoulder.L"].rotation_euler = (0, -sL * 0.06, -cL * 0.02)
        pb["Shoulder.R"].rotation_euler = (0, -sR * 0.06, cL * 0.02)
        # Asymmetric hip flexion (strong forward swing, slightly softer push-off) & delayed knee bend
        thL = sL * 0.46 + (0.06 if sL > 0 else 0.0)
        thR = sR * 0.46 + (0.06 if sR > 0 else 0.0)
        pb["Thigh.L"].rotation_euler = (thL, 0, 0.02)
        pb["Thigh.R"].rotation_euler = (thR, 0, -0.02)
        pb["Shin.L"].rotation_euler = (max(0.04, -cL * 0.68 + max(0, -sL) * 0.14), 0, 0)
        pb["Shin.R"].rotation_euler = (max(0.04, -cR * 0.68 + max(0, -sR) * 0.14), 0, 0)
        pb["Foot.L"].rotation_euler = (-sL * 0.22 + max(0, cL) * 0.10, 0, 0)
        pb["Foot.R"].rotation_euler = (-sR * 0.22 + max(0, cR) * 0.10, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-sL * 0.38, 0.04, 0.05)
        pb["UpperArm.R"].rotation_euler = (-sR * 0.38, -0.04, -0.05)
        # Forearm lags behind upper arm by ~0.35 rad for natural pendulum motion
        lagL = math.sin(p - 0.35)
        lagR = math.sin(p + math.pi - 0.35)
        pb["Forearm.L"].rotation_euler = (-0.30 - max(-0.12, -lagL) * 0.28, 0, 0)
        pb["Forearm.R"].rotation_euler = (-0.30 - max(-0.12, -lagR) * 0.28, 0, 0)

    def anim_jog(u):
        p = u * 2 * math.pi
        sL = math.sin(p)
        sR = math.sin(p + math.pi)
        cL = math.cos(p)
        cR = math.cos(p + math.pi)
        pb["Hips"].location = (cL * 0.016 * s, abs(cL) * 0.056 * s, 0)
        pb["Hips"].rotation_euler = (0.08, sL * 0.09, -cL * 0.05)
        pb["Chest"].rotation_euler = (0.16, -sL * 0.12, cL * 0.03)
        pb["Head"].rotation_euler = (-0.10, sL * 0.04, 0)
        pb["Shoulder.L"].rotation_euler = (0, -sL * 0.08, 0)
        pb["Shoulder.R"].rotation_euler = (0, -sR * 0.08, 0)
        pb["Thigh.L"].rotation_euler = (sL * 0.68, 0, 0)
        pb["Thigh.R"].rotation_euler = (sR * 0.68, 0, 0)
        pb["Shin.L"].rotation_euler = (max(0.10, -cL * 1.08), 0, 0)
        pb["Shin.R"].rotation_euler = (max(0.10, -cR * 1.08), 0, 0)
        pb["Foot.L"].rotation_euler = (-sL * 0.25, 0, 0)
        pb["Foot.R"].rotation_euler = (-sR * 0.25, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-sL * 0.60, 0.05, 0.06)
        pb["UpperArm.R"].rotation_euler = (-sR * 0.60, -0.05, -0.06)
        pb["Forearm.L"].rotation_euler = (-0.92 + math.sin(p - 0.4) * 0.18, 0, 0)
        pb["Forearm.R"].rotation_euler = (-0.92 + math.sin(p + math.pi - 0.4) * 0.18, 0, 0)

    def anim_sit(u):
        p = u * 2 * math.pi
        # Slight forward lean keeps backpack cleanly clear of chair backrest + natural reading/note-taking motion!
        pb["Hips"].location = (0, -0.34 * s, -0.08 * s)
        pb["Spine"].rotation_euler = (0.10 + math.sin(p) * 0.02, 0, 0)
        pb["Chest"].rotation_euler = (0.04 + math.sin(p * 2) * 0.015, math.sin(p) * 0.03, 0)
        pb["Thigh.L"].rotation_euler = (-1.48, 0, 0.04)
        pb["Thigh.R"].rotation_euler = (-1.48, 0, -0.04)
        pb["Shin.L"].rotation_euler = (1.48, 0, 0)
        pb["Shin.R"].rotation_euler = (1.48, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-0.42, 0.04, 0)
        pb["UpperArm.R"].rotation_euler = (-0.44 + math.sin(p * 2) * 0.04, -0.04, 0)
        pb["Forearm.L"].rotation_euler = (-0.56 + math.sin(p) * 0.04, 0, 0)
        pb["Forearm.R"].rotation_euler = (-0.58 + math.sin(p * 3) * 0.06, 0, 0)
        pb["Head"].rotation_euler = (0.10 + math.sin(p * 2) * 0.04, math.sin(p) * 0.09, 0)

    def anim_lecture(u):
        p = u * 2 * math.pi
        pb["Chest"].rotation_euler = (0.03, math.sin(p) * 0.09, 0)
        pb["Head"].rotation_euler = (0.02, math.sin(p) * 0.24, 0)
        pb["UpperArm.R"].rotation_euler = (-0.38 + math.sin(p * 2) * 0.18, -0.08, -0.05)
        pb["Forearm.R"].rotation_euler = (-0.54 + math.sin(p * 2 - 0.3) * 0.20, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-0.20 + math.cos(p) * 0.06, 0.06, 0)
        pb["Forearm.L"].rotation_euler = (-0.34, 0, 0)

    def anim_bow(u):
        p = u * 2 * math.pi
        b = max(0.0, math.sin(p)) * 0.30
        pb["Spine"].rotation_euler = (b, 0, 0)
        pb["Head"].rotation_euler = (b * 0.35, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-0.58 - b * 0.4, 0, 0.22)
        pb["UpperArm.R"].rotation_euler = (-0.58 - b * 0.4, 0, -0.22)
        pb["Forearm.L"].rotation_euler = (-0.65, 0, 0)
        pb["Forearm.R"].rotation_euler = (-0.65, 0, 0)

    def anim_wave(u):
        p = u * 2 * math.pi
        pb["Spine"].rotation_euler = (0.02, -0.04, 0)
        pb["Head"].rotation_euler = (-0.03, math.sin(p) * 0.09, 0)
        pb["UpperArm.R"].rotation_euler = (-2.35, -0.15, -0.28 + math.sin(p * 2) * 0.16)
        pb["Forearm.R"].rotation_euler = (-0.35, 0, math.sin(p * 2 - 0.3) * 0.30)
        pb["UpperArm.L"].rotation_euler = (-0.08, 0.06, 0)
        pb["Forearm.L"].rotation_euler = (-0.22, 0, 0)

    def anim_raise_hand(u):
        p = u * 2 * math.pi
        pb["Spine"].rotation_euler = (0.04, 0, 0)
        pb["Head"].rotation_euler = (-0.04, math.sin(p * 0.5) * 0.06, 0)
        pb["UpperArm.R"].rotation_euler = (-2.68 + math.sin(p) * 0.06, 0, -0.08)
        pb["Forearm.R"].rotation_euler = (-0.16, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-0.22, 0.04, 0)
        pb["Forearm.L"].rotation_euler = (-0.34, 0, 0)

    def anim_sit_raise_hand(u):
        p = u * 2 * math.pi
        pb["Hips"].location = (0, -0.34 * s, -0.08 * s)
        pb["Spine"].rotation_euler = (0.06 + math.sin(p) * 0.02, 0, 0)
        pb["Chest"].rotation_euler = (0.03, 0, 0)
        pb["Thigh.L"].rotation_euler = (-1.48, 0, 0.04)
        pb["Thigh.R"].rotation_euler = (-1.48, 0, -0.04)
        pb["Shin.L"].rotation_euler = (1.48, 0, 0)
        pb["Shin.R"].rotation_euler = (1.48, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-0.42, 0.04, 0)
        pb["Forearm.L"].rotation_euler = (-0.56, 0, 0)
        pb["UpperArm.R"].rotation_euler = (-2.62 + math.sin(p) * 0.06, 0, -0.08)
        pb["Forearm.R"].rotation_euler = (-0.18, 0, 0)
        pb["Head"].rotation_euler = (-0.02, math.sin(p * 0.5) * 0.06, 0)

    # 9. Calisthenics (Campus Morning Broadcast Exercises: side raise -> overhead stretch -> chest expansion -> torso twist)
    def anim_calisthenics(u):
        # 4 rhythmic 8-beat phases across u in [0, 1]
        ph = u * 4.0
        if ph < 1.0:
            # Phase 1: Side-lateral arm raise + light knee bounce
            k = math.sin(ph * math.pi)
            pb["Hips"].location = (0, -0.028 * k * s, 0)
            pb["Thigh.L"].rotation_euler = (-0.12 * k, 0, 0)
            pb["Thigh.R"].rotation_euler = (-0.12 * k, 0, 0)
            pb["Shin.L"].rotation_euler = (0.24 * k, 0, 0)
            pb["Shin.R"].rotation_euler = (0.24 * k, 0, 0)
            pb["UpperArm.L"].rotation_euler = (-0.10 * k, 0, 1.48 * k)
            pb["UpperArm.R"].rotation_euler = (-0.10 * k, 0, -1.48 * k)
            pb["Forearm.L"].rotation_euler = (-0.15, 0, 0)
            pb["Forearm.R"].rotation_euler = (-0.15, 0, 0)
        elif ph < 2.0:
            # Phase 2: Overhead upward stretch + head slight lift
            k = math.sin((ph - 1.0) * math.pi)
            pb["Hips"].location = (0, 0.022 * k * s, 0)
            pb["Spine"].rotation_euler = (-0.06 * k, 0, 0)
            pb["Head"].rotation_euler = (-0.14 * k, 0, 0)
            pb["UpperArm.L"].rotation_euler = (-2.65 * k, 0, 0.25 * k)
            pb["UpperArm.R"].rotation_euler = (-2.65 * k, 0, -0.25 * k)
            pb["Forearm.L"].rotation_euler = (-0.12, 0, 0)
            pb["Forearm.R"].rotation_euler = (-0.12, 0, 0)
        elif ph < 3.0:
            # Phase 3: Chest expansion swing (bent elbows -> open wide)
            k = math.sin((ph - 2.0) * math.pi)
            pb["Chest"].rotation_euler = (-0.06 * k, 0, 0)
            pb["UpperArm.L"].rotation_euler = (-1.15, 0, 0.15 + 1.15 * k)
            pb["UpperArm.R"].rotation_euler = (-1.15, 0, -0.15 - 1.15 * k)
            pb["Forearm.L"].rotation_euler = (-1.35 * (1.0 - 0.85 * k), 0, 0)
            pb["Forearm.R"].rotation_euler = (-1.35 * (1.0 - 0.85 * k), 0, 0)
        else:
            # Phase 4: Torso side-twist & alternating arm stretch
            tw = math.sin((ph - 3.0) * 2.0 * math.pi)
            pb["Spine"].rotation_euler = (0.04, tw * 0.28, 0)
            pb["Chest"].rotation_euler = (0.02, tw * 0.26, 0)
            pb["Head"].rotation_euler = (0, -tw * 0.18, 0)
            pb["UpperArm.L"].rotation_euler = (-1.35 * max(0, tw) - 0.25, 0, 0.65 * abs(tw))
            pb["UpperArm.R"].rotation_euler = (-1.35 * max(0, -tw) - 0.25, 0, -0.65 * abs(tw))
            pb["Forearm.L"].rotation_euler = (-0.28, 0, 0)
            pb["Forearm.R"].rotation_euler = (-0.28, 0, 0)

    # 10. Talk (Friendly animated conversation gesture)
    def anim_talk(u):
        p = u * 2 * math.pi
        pb["Spine"].rotation_euler = (0.03, math.sin(p) * 0.05, 0)
        pb["Chest"].rotation_euler = (0.02, math.sin(p) * 0.07, 0)
        pb["Head"].rotation_euler = (math.sin(p * 2) * 0.08, math.sin(p) * 0.12, 0)
        pb["UpperArm.R"].rotation_euler = (-0.52 + math.sin(p * 2) * 0.16, -0.10, -0.12)
        pb["Forearm.R"].rotation_euler = (-0.75 + math.sin(p * 2 - 0.35) * 0.22, 0, 0)
        pb["UpperArm.L"].rotation_euler = (-0.36 + math.cos(p) * 0.12, 0.08, 0.08)
        pb["Forearm.L"].rotation_euler = (-0.62 + math.cos(p) * 0.16, 0, 0)

    # 11. UmbrellaWalk (Rainy day walk: right hand holds umbrella aloft, left arm swings naturally)
    def anim_umbrella_walk(u):
        anim_walk(u)
        p = u * 2 * math.pi
        pb["Shoulder.R"].rotation_euler = (0, 0, 0.06)
        pb["UpperArm.R"].rotation_euler = (-0.88 + math.sin(p) * 0.03, -0.08, -0.10)
        pb["Forearm.R"].rotation_euler = (-1.12, 0, 0)
        pb["Hand.R"].rotation_euler = (0.18, 0, 0)

    make_clip("Idle", 36, anim_idle, step=3)
    make_clip("Walk", 24, anim_walk, step=2)
    make_clip("Jog", 16, anim_jog, step=2)
    make_clip("Sit", 36, anim_sit, step=3)
    make_clip("Lecture", 42, anim_lecture, step=3)
    make_clip("Bow", 42, anim_bow, step=3)
    make_clip("Wave", 36, anim_wave, step=3)
    make_clip("RaiseHand", 36, anim_raise_hand, step=3)
    make_clip("SitRaiseHand", 36, anim_sit_raise_hand, step=3)
    make_clip("Calisthenics", 48, anim_calisthenics, step=2)
    make_clip("Talk", 36, anim_talk, step=3)
    make_clip("UmbrellaWalk", 24, anim_umbrella_walk, step=2)

    clear_pose()
    bpy.ops.object.mode_set(mode='OBJECT')


def generate_character_atlas(path, role, cfg, face_rgba, badge_rgba=None):
    """
    Packs face portrait (left 256x256) + 4x4 swatch palette (right 256x256) into ONE 512x256 RGBA atlas
    so every character exports as ONE single-primitive SkinnedMesh (1 Draw Call, 1 BoneTexture!).
    Row 0 (bottom v in [0, 0.25]): robe, cuff, collar, skin
    Row 1 (v in [0.25, 0.50]):     pants, shoe, sole, hair
    Row 2 (v in [0.50, 0.75]):     beard, dark_cloth, gold, metal
    Row 3 (top v in [0.75, 1.0]):  book, red, pack, badge
    """
    import numpy as np

    W, H = 512, 256
    atlas = np.ones((H, W, 4), dtype=np.float32)
    atlas[:, :256, :] = face_rgba.reshape((256, 256, 4))

    robe_col = cfg["robe_col"]
    pants_col = (robe_col[0] * 0.88, robe_col[1] * 0.88, robe_col[2] * 0.88) if cfg["robe_skirt"] else (0.14, 0.16, 0.20)
    swatches = [
        # Row 0 (bottom: y 0..64 in Blender bottom-up image coordinates)
        (0, 0, robe_col),
        (1, 0, cfg["cuff_col"]),
        (2, 0, (0.94, 0.93, 0.90)),
        (3, 0, (0.86, 0.70, 0.58)),
        # Row 1 (y 64..128)
        (0, 1, pants_col),
        (1, 1, (0.92, 0.92, 0.90) if role == "modern_student" else (0.12, 0.12, 0.14)),
        (2, 1, (0.18, 0.19, 0.21) if role == "modern_student" else (0.86, 0.85, 0.82)),
        (3, 1, cfg["hair_col"]),
        # Row 2 (y 128..192)
        (0, 2, (0.32, 0.30, 0.28)),
        (1, 2, (0.09, 0.09, 0.11)),
        (2, 2, (0.82, 0.66, 0.28)),
        (3, 2, (0.18, 0.20, 0.24)),
        # Row 3 (top: y 192..256)
        (0, 3, (0.15, 0.23, 0.44)),
        (1, 3, (0.85, 0.13, 0.12)),
        (2, 3, (0.20, 0.38, 0.56) if role == "modern_student" else (0.26, 0.22, 0.20)),
        (3, 3, (0.86, 0.72, 0.34)),
    ]

    for col, row, rgb in swatches:
        x0, x1 = 256 + col * 64, 256 + (col + 1) * 64
        y0, y1 = row * 64, (row + 1) * 64
        atlas[y0:y1, x0:x1, 0] = rgb[0]
        atlas[y0:y1, x0:x1, 1] = rgb[1]
        atlas[y0:y1, x0:x1, 2] = rgb[2]
        atlas[y0:y1, x0:x1, 3] = 1.0

    if badge_rgba is not None:
        # Downsample 128x128 badge to 64x64 into swatch (col=3, row=3)
        b_arr = badge_rgba.reshape((128, 128, 4))[::2, ::2, :]
        atlas[192:256, 256 + 192:256 + 256, :] = b_arr

    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    return save_rgba_png(path, W, H, atlas.reshape(-1))


def bake_single_material_atlas_uvs(obj, atlas_mat):
    """
    Remaps all multi-material polygons on the joined character mesh into the single 512x256 atlas UV space
    and collapses obj.data.materials to [atlas_mat] -> 1 Draw Call per character!
    """
    mesh = obj.data
    mat_names = [m.name.split('.')[0] if m else "" for m in mesh.materials]

    # Material name -> swatch (col, row) in right half of 512x256 atlas
    swatch_lookup = {
        "cuff": (1, 0),
        "shirt_white": (2, 0),
        "skin_warm": (3, 0),
        "pants": (0, 1),
        "shoe_upper": (1, 1),
        "shoe_sole": (2, 1),
        "hair_black": (3, 1),
        "hair_silver": (0, 2),
        "cloth_dark": (1, 2),
        "gold_ornament": (2, 2),
        "dark_metal": (3, 2),
        "cloth_indigo": (0, 3),
        "red_scarf": (1, 3),
        "uniform_lake_blue": (2, 3),
    }

    def resolve_cell(mname):
        if mname == "face_skin":
            return "FACE"
        if mname == "ming_rank_badge":
            return "BADGE"
        if mname.endswith("_robe"):
            return (0, 0)
        if mname.endswith("_cuff"):
            return (1, 0)
        if mname.endswith("_pants"):
            return (0, 1)
        return swatch_lookup.get(mname, (0, 0))

    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")

    for face in bm.faces:
        mname = mat_names[face.material_index] if face.material_index < len(mat_names) else ""
        cell = resolve_cell(mname)
        if cell == "FACE":
            for loop in face.loops:
                u, v = loop[uv_layer].uv
                loop[uv_layer].uv = (0.01 + max(0.0, min(1.0, u)) * 0.48, 0.01 + max(0.0, min(1.0, v)) * 0.98)
        elif cell == "BADGE":
            for loop in face.loops:
                u, v = loop[uv_layer].uv
                bu = 0.5 + (3 + 0.08 + max(0.0, min(1.0, u)) * 0.84) * 0.125
                bv = (3 + 0.08 + max(0.0, min(1.0, v)) * 0.84) * 0.25
                loop[uv_layer].uv = (bu, bv)
        else:
            col, row = cell
            uc = 0.5 + (col + 0.5) * 0.125
            vc = (row + 0.5) * 0.25
            for loop in face.loops:
                loop[uv_layer].uv = (uc, vc)
        face.material_index = 0

    bm.to_mesh(mesh)
    bm.free()

    mesh.materials.clear()
    mesh.materials.append(atlas_mat)


def build_single_character(role, out_glb, custom_tex_dir):
    clear_scene()
    cfgs = {
        "ming_teacher": {"height": 1.76, "wide_sleeve": True, "robe_skirt": True, "face": "ming_teacher", "robe_col": (0.12, 0.32, 0.36), "cuff_col": (0.08, 0.18, 0.22), "hair_col": (0.04, 0.035, 0.035)},
        "ming_student": {"height": 1.68, "wide_sleeve": True, "robe_skirt": True, "face": "ming_scholar", "robe_col": (0.56, 0.72, 0.68), "cuff_col": (0.07, 0.08, 0.10), "hair_col": (0.035, 0.03, 0.03)},
        "modern_teacher": {"height": 1.73, "wide_sleeve": False, "robe_skirt": False, "face": "modern_teacher_f", "robe_col": (0.20, 0.25, 0.32), "cuff_col": (0.20, 0.25, 0.32), "hair_col": (0.04, 0.035, 0.035)},
        "modern_student": {"height": 1.50, "wide_sleeve": False, "robe_skirt": False, "face": "modern_boy", "robe_col": (0.11, 0.17, 0.34), "cuff_col": (0.18, 0.50, 0.68), "hair_col": (0.035, 0.03, 0.03)},
        "modern_parent": {"height": 1.70, "wide_sleeve": False, "robe_skirt": False, "long_coat": True, "face": "modern_parent_f", "robe_col": (0.64, 0.54, 0.42), "cuff_col": (0.58, 0.48, 0.37), "hair_col": (0.05, 0.04, 0.035)},
    }
    cfg = cfgs[role]

    import numpy as np
    face_png = os.path.join(custom_tex_dir, f"face_{cfg['face']}.png")
    face_img = generate_face_portrait(face_png, cfg["face"])
    face_px = np.empty(256 * 256 * 4, dtype=np.float32)
    face_img.pixels.foreach_get(face_px)

    badge_img = generate_ming_badge(os.path.join(custom_tex_dir, "ming_rank_badge.png")) if role == "ming_teacher" else None
    badge_px = None
    if badge_img is not None:
        badge_px = np.empty(128 * 128 * 4, dtype=np.float32)
        badge_img.pixels.foreach_get(badge_px)

    atlas_png = os.path.join(custom_tex_dir, f"atlas_{role}.png")
    atlas_img = generate_character_atlas(atlas_png, role, cfg, face_px, badge_px)
    atlas_mat = make_mat(f"char_{role}_atlas", (1.0, 1.0, 1.0), roughness=0.74, image=atlas_img)

    skin_col = (0.86, 0.70, 0.58)
    skin_mat = make_mat("skin_warm", skin_col, roughness=0.66)
    face_mat = make_mat("face_skin", skin_col, roughness=0.64, image=face_img)
    robe_mat = make_mat(f"{role}_robe", cfg["robe_col"], roughness=0.78)
    pants_col = (cfg["robe_col"][0] * 0.88, cfg["robe_col"][1] * 0.88, cfg["robe_col"][2] * 0.88) if cfg["robe_skirt"] else (0.14, 0.16, 0.20)
    pants_mat = make_mat(f"{role}_pants", pants_col, roughness=0.80)
    cuff_mat = make_mat(f"{role}_cuff", cfg["cuff_col"], roughness=0.76)
    collar_mat = make_mat("shirt_white", (0.94, 0.93, 0.90), roughness=0.78)
    shoe_mat = make_mat("shoe_upper", (0.92, 0.92, 0.90) if role == "modern_student" else (0.12, 0.12, 0.14), roughness=0.64)
    sole_mat = make_mat("shoe_sole", (0.18, 0.19, 0.21) if role == "modern_student" else (0.86, 0.85, 0.82), roughness=0.84)

    mats = {
        "robe": 0, "robe_lower": 0, "sleeve": 0, "cuff": 1, "collar": 2,
        "skin": 3, "pants": 4, "shoe": 5, "sole": 6,
        "list": [robe_mat, cuff_mat, collar_mat, skin_mat, pants_mat, shoe_mat, sole_mat],
        "skin_mat": skin_mat,
        "hair_mat": make_mat("hair_black", cfg["hair_col"], roughness=0.82),
        "beard_mat": make_mat("hair_silver", (0.32, 0.30, 0.28), roughness=0.84),
        "dark_cloth_mat": make_mat("cloth_dark", (0.09, 0.09, 0.11), roughness=0.78),
        "gold_mat": make_mat("gold_ornament", (0.82, 0.66, 0.28), roughness=0.38, metallic=0.55),
        "metal_mat": make_mat("dark_metal", (0.18, 0.20, 0.24), roughness=0.34, metallic=0.65),
        "book_mat": make_mat("cloth_indigo", (0.15, 0.23, 0.44), roughness=0.78),
        "red_mat": make_mat("red_scarf", (0.85, 0.13, 0.12), roughness=0.72),
        "pack_mat": make_mat("uniform_lake_blue", (0.20, 0.38, 0.56) if role == "modern_student" else (0.26, 0.22, 0.20), roughness=0.76),
    }

    body_obj = create_continuous_body_and_limbs(cfg, mats)
    head_obj = build_sculpted_head_mesh(cfg, mats, face_mat)
    acc_objs = add_garment_accessories(role, cfg, mats, badge_img=badge_img)

    bpy.ops.object.select_all(action='DESELECT')
    all_parts = [body_obj, head_obj] + [o for o, _ in acc_objs]
    for o in all_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.join()

    # Collapse ALL 12 material slots into ONE 512x256 texture atlas -> 1 Draw Call & 1 BoneTexture per character!
    bake_single_material_atlas_uvs(body_obj, atlas_mat)

    arm_obj = create_armature(cfg["height"])
    assign_smooth_capsule_weights(body_obj, arm_obj, cfg["height"])
    bake_animations(arm_obj, cfg["height"], role)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_glb),
        export_format='GLB',
        use_selection=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_skins=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_yup=True,
        export_image_format='JPEG',
        export_jpeg_quality=85,
    )
    kb = os.path.getsize(out_glb) / 1024.0
    print(f"[BLENDER CHAR OK] {role}: {kb:.1f} KB -> {out_glb}")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--custom-tex", required=True)
    parser.add_argument("--previews", default=None)
    args = parser.parse_args(argv)

    for role in ("ming_teacher", "ming_student", "modern_teacher", "modern_student", "modern_parent"):
        out_p = os.path.join(args.out_dir, f"char_{role}.glb")
        build_single_character(role, out_p, args.custom_tex)

    generate_face_portrait(os.path.join(args.custom_tex, "face_modern_girl.png"), "modern_girl")
    generate_face_portrait(os.path.join(args.custom_tex, "face_modern_teacher_m.png"), "modern_teacher_m")
    generate_face_portrait(os.path.join(args.custom_tex, "face_modern_parent_m.png"), "modern_parent_m")


if __name__ == "__main__":
    main()
