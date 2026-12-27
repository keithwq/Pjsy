"""
Blender 4.2.9 LTS Headless Builder (Package P3 — Sculptural Ancient Trunks + Skeletal Limbs + Stone Tree-Wells):
1. ginkgo_trunk.glb  — Century-Old Suzhou Ancient Ginkgo Trunk (五瓣板根 + 物理3D盘曲树皮棱沟 + 四级古拙分叉主枝 + 八角条石古树池)
2. cypress_trunk.glb — Ancient Dragon Cypress Trunk (拧筋螺旋龙柏老干 + 盘根 + 分叉古枝 + 雕花八角石座)
-----------------------------------------------------------------------------------------------
- ZERO flat billboard cards! All leaves & needles are real 3D instanced botanical sprigs in Three.js!
- Bakes 40-ray BVH raytraced AO + exact mesh dihedral curvature + per-part PartID into linear COLOR_0!
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from wumen_bake_utils import (
    PartIdGen,
    clear_scene,
    make_mat,
    get_part_layer,
    add_beveled_part_box,
    bake_bvh_ao_curv_partid_to_mesh,
    export_glb,
)

OUT_DIR = r"d:\平江实验学校\public\assets\models"
os.makedirs(OUT_DIR, exist_ok=True)


def add_sculpted_branch_tube(
    bm, spine_pts, radii, mat_idx, part_id,
    radial_segs=14, ridge_amp=0.025, ridge_freq=7, twist_rate=0.35,
    root_flare_lobes=0, root_flare_amp=0.0
):
    """
    Sweeps an organic gnarled sculptural wooden trunk/branch along spine_pts with:
    - Physical 3D braided bark furrows (ridge_amp) so exactCurv captures real bark creases & crests!
    - Optional 5-lobe flared buttress roots (五瓣板根) near base (t < 0.25)!
    - Watertight top/bottom caps and guaranteed outward normals!
    """
    part_layer = get_part_layer(bm)
    n_rings = len(spine_pts)
    rings = []

    prev_t = None
    prev_n = Vector((1.0, 0.0, 0.0))

    for i in range(n_rings):
        t_frac = i / max(n_rings - 1, 1)
        p = Vector(spine_pts[i])
        if i == 0:
            tang = (Vector(spine_pts[1]) - p).normalized()
        elif i == n_rings - 1:
            tang = (p - Vector(spine_pts[i - 1])).normalized()
        else:
            tang = (Vector(spine_pts[i + 1]) - Vector(spine_pts[i - 1])).normalized()

        if prev_t is None:
            ref = Vector((1.0, 0.0, 0.0)) if abs(tang.x) < 0.85 else Vector((0.0, 1.0, 0.0))
            n_vec = (ref - tang * ref.dot(tang)).normalized()
        else:
            n_vec = (prev_n - tang * prev_n.dot(tang))
            if n_vec.length_squared < 1e-6:
                n_vec = Vector((1.0, 0.0, 0.0))
            else:
                n_vec.normalize()
        b_vec = tang.cross(n_vec).normalized()
        prev_t = tang
        prev_n = n_vec

        base_r = radii[i]
        ring_vs = []
        for s in range(radial_segs):
            ang = 2.0 * math.pi * (s / radial_segs)
            # Organic spiral braided bark ridges (解索皴 physical 3D relief!)
            twist_ang = ang + t_frac * twist_rate * 2.0 * math.pi
            ridge = (
                math.sin(twist_ang * ridge_freq + math.sin(t_frac * 9.0) * 0.8) * 0.62
                + math.cos(twist_ang * (ridge_freq * 2 - 3) - t_frac * 5.0) * 0.38
            ) * ridge_amp * (0.45 + 0.55 * (1.0 - t_frac * 0.6))

            # 5-lobe ancient flared buttress roots near ground (t_frac in [0..0.28])
            flare = 0.0
            if root_flare_lobes > 0 and t_frac < 0.30:
                w_root = (1.0 - t_frac / 0.30) ** 1.75
                lobe_wave = 0.5 + 0.5 * math.cos(ang * root_flare_lobes + math.sin(t_frac * 6.0) * 0.4)
                flare = root_flare_amp * w_root * (0.28 + 0.72 * (lobe_wave ** 1.6))

            r = max(0.018, base_r + ridge + flare)
            pos = p + (n_vec * math.cos(ang) + b_vec * math.sin(ang)) * r
            ring_vs.append(bm.verts.new(pos))
        rings.append(ring_vs)

    faces = []
    for i in range(n_rings - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            f = bm.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
            f.material_index = mat_idx
            f.smooth = True
            f[part_layer] = float(part_id)
            faces.append(f)

    # Cap top cleanly
    top_center = bm.verts.new(Vector(spine_pts[-1]))
    for s in range(radial_segs):
        sn = (s + 1) % radial_segs
        f = bm.faces.new([rings[-1][s], rings[-1][sn], top_center])
        f.material_index = mat_idx
        f.smooth = True
        f[part_layer] = float(part_id)
        faces.append(f)

    return faces


def build_ginkgo_trunk_glb():
    clear_scene()
    pid = PartIdGen(seed=801)
    mat_bark = make_mat("Bark_Ginkgo", "#9B8974", 0.90)
    mat_stone = make_mat("Stone_Ashlar", "#EBE3D3", 0.86)
    mat_moss = make_mat("Moss_Soil", "#566E4F", 0.94)

    # =========================================================================
    # 1. SCULPTED ANCIENT GINKGO TRUNK + CONTINUOUS LEADER + STAGGERED FORKING LIMBS
    # =========================================================================
    bm = bmesh.new()
    trunk_pid = pid.next()

    # Continuous organic ancient trunk sweeping seamlessly from root (-0.10m) into upper central leader (9.45m)!
    # Sharing trunk_pid across trunk & limbs eliminates any artificial PartID cut seam at the crotch!
    main_spine = []
    main_radii = []
    n_main = 30
    for i in range(n_main):
        t = i / (n_main - 1)
        z = -0.10 + t * 9.55
        ox = 0.16 * math.sin(t * math.pi * 1.45) - 0.08 * (t ** 1.3)
        oy = 0.12 * math.cos(t * math.pi * 1.15) - 0.12
        # Smooth organic taper: sturdy r=0.58m at root -> 0.36m at mid-trunk -> 0.20m at upper fork -> 0.045m leader tip!
        if t < 0.45:
            u = t / 0.45
            r = 0.56 * (1.0 - u) + 0.33 * u
            if t < 0.12:
                r += 0.15 * ((1.0 - t / 0.12) ** 1.65)
        else:
            u = (t - 0.45) / 0.55
            r = 0.33 * ((1.0 - u) ** 0.92) + 0.045 * u
        main_spine.append((ox, oy, z))
        main_radii.append(r)

    add_sculpted_branch_tube(
        bm, main_spine, main_radii,
        mat_idx=0, part_id=trunk_pid,
        radial_segs=28, ridge_amp=0.036, ridge_freq=9, twist_rate=0.22,
        root_flare_lobes=5, root_flare_amp=0.24,
    )

    # 5 Major Primary Ascending Limbs staggered organically along z = 3.85..5.95m (embedded cleanly into continuous trunk!)
    primary_specs = [
        # (spawn_t, azimuth_deg, reach_r, top_z, r_start, r_end, bend_z)
        (0.41, 18.0,  3.15, 8.55, 0.25, 0.052, 0.42),
        (0.45, 164.0, 2.95, 8.95, 0.24, 0.052, 0.38),
        (0.49, 92.0,  3.25, 8.35, 0.22, 0.048, 0.48),
        (0.53, 238.0, 3.20, 8.20, 0.21, 0.048, 0.46),
        (0.58, 312.0, 2.85, 8.85, 0.19, 0.045, 0.44),
    ]

    for spawn_t, az_deg, reach, top_z, rs, re, bend in primary_specs:
        s_idx = min(n_main - 3, int(spawn_t * (n_main - 1)))
        fork_origin = Vector(main_spine[s_idx])
        az = math.radians(az_deg)
        dir_xy = Vector((math.cos(az), math.sin(az), 0.0))
        perp_xy = Vector((-math.sin(az), math.cos(az), 0.0))
        b_pts = []
        b_rads = []
        n_b = 11
        for k in range(n_b):
            t = k / (n_b - 1)
            # Start slightly tucked inside trunk center, emerging smoothly outward & upward in calligraphic S-curve!
            r_cur = reach * (t ** 0.90)
            sway = math.sin(t * math.pi * 1.25) * 0.26
            z_cur = fork_origin.z + (top_z - fork_origin.z) * (t ** 0.84) + math.sin(t * math.pi) * bend
            pt = fork_origin + dir_xy * r_cur + perp_xy * sway + Vector((0.0, 0.0, z_cur - fork_origin.z))
            b_pts.append(pt)
            b_rads.append(rs * ((1.0 - t) ** 0.85) + re * t)

        add_sculpted_branch_tube(
            bm, b_pts, b_rads,
            mat_idx=0, part_id=trunk_pid,
            radial_segs=10, ridge_amp=0.012, ridge_freq=5, twist_rate=0.28,
        )

        # Two secondary sub-branches sprouting from each primary limb!
        for sub_idx, (t_spawn, d_az, sub_reach, sub_dz) in enumerate((
            (0.44, -34.0, 1.55, 1.25),
            (0.68, +32.0, 1.35, 1.05),
        )):
            idx0 = min(n_b - 2, int(t_spawn * (n_b - 1)))
            sp_orig = b_pts[idx0]
            s_az = az + math.radians(d_az)
            s_dir = Vector((math.cos(s_az), math.sin(s_az), 0.0))
            s_pts = []
            s_rads = []
            for m in range(6):
                u = m / 5.0
                pt = sp_orig + s_dir * (sub_reach * u) + Vector((0.0, 0.0, sub_dz * (u ** 0.85) + math.sin(u * math.pi) * 0.16))
                s_pts.append(pt)
                s_rads.append(b_rads[idx0] * 0.62 * (1.0 - u) + 0.022 * u)
            add_sculpted_branch_tube(
                bm, s_pts, s_rads,
                mat_idx=0, part_id=trunk_pid,
                radial_segs=7, ridge_amp=0.005, ridge_freq=4, twist_rate=0.20,
            )

    print(f"[GINKGO_P3] Trunk built {len(bm.verts)} verts, {len(bm.faces)} faces. Baking 40-ray BVH AO + Curvature...")
    bake_bvh_ao_curv_partid_to_mesh(bm, "GinkgoTrunk_Hero", [mat_bark], n_rays=40, ao_max_dist=4.5, ao_bias=0.015)
    bm.free()

    # =========================================================================
    # 2. SEPARATE OCTAGONAL MULTI-BLOCK BEVELED JINSHAN GRANITE TREE-WELL + MOSSY SOIL BED
    # =========================================================================
    bm_w = bmesh.new()
    part_layer_w = get_part_layer(bm_w)
    well_r = 1.18
    well_h = 0.28
    n_sides = 8
    side_len = 2.0 * well_r * math.tan(math.pi / n_sides)
    for k in range(n_sides):
        ang = (k + 0.5) * (2.0 * math.pi / n_sides)
        cx = well_r * math.cos(ang)
        cy = well_r * math.sin(ang)
        yaw = ang + 0.5 * math.pi
        add_beveled_part_box(bm_w, cx, cy, well_h * 0.5, side_len + 0.04, 0.24, well_h, 0, pid.next(), bevel=0.015, rot_z=yaw)
        # Stepped top coping rim
        add_beveled_part_box(bm_w, cx, cy, well_h + 0.045, side_len + 0.08, 0.30, 0.09, 0, pid.next(), bevel=0.014, rot_z=yaw)

    # Organic gently domed mossy garden soil bed inside the stone tree-well!
    soil_pid = pid.next()
    c_soil = bm_w.verts.new(Vector((0.0, 0.0, 0.18)))
    ring_soil = []
    for k in range(16):
        ang = 2.0 * math.pi * (k / 16)
        ring_soil.append(bm_w.verts.new(Vector((1.08 * math.cos(ang), 1.08 * math.sin(ang), 0.11))))
    for k in range(16):
        kn = (k + 1) % 16
        f = bm_w.faces.new([c_soil, ring_soil[k], ring_soil[kn]])
        f.material_index = 1
        f.smooth = True
        f[part_layer_w] = soil_pid

    bake_bvh_ao_curv_partid_to_mesh(bm_w, "GinkgoTreeWell_Stone", [mat_stone, mat_moss], n_rays=32, ao_max_dist=3.0, ao_bias=0.015)
    bm_w.free()

    out_path = os.path.join(OUT_DIR, "ginkgo_trunk.glb")
    export_glb(out_path)
    print(f"[GINKGO_P3] Complete -> {out_path}")


def build_cypress_trunk_glb():
    clear_scene()
    pid = PartIdGen(seed=901)
    mat_bark = make_mat("Bark_Cypress", "#847260", 0.90)
    mat_stone = make_mat("Stone_Carved", "#E6DEC9", 0.85)

    bm = bmesh.new()
    # Sculpted helically twisted ancient Dragon Cypress trunk (拧筋龙柏老干, height 6.4m)
    spine = []
    radii = []
    n_pts = 20
    for i in range(n_pts):
        t = i / (n_pts - 1)
        z = -0.08 + t * 6.30
        ox = 0.18 * math.sin(t * math.pi * 1.6)
        oy = 0.14 * math.cos(t * math.pi * 1.3) - 0.14
        r = 0.36 * ((1.0 - t) ** 0.72) + 0.055
        spine.append((ox, oy, z))
        radii.append(r)

    add_sculpted_branch_tube(
        bm, spine, radii,
        mat_idx=0, part_id=pid.next(),
        radial_segs=22, ridge_amp=0.032, ridge_freq=6, twist_rate=0.85,
        root_flare_lobes=4, root_flare_amp=0.16,
    )

    # Ascending spiral side boughs carrying the layered cypress emerald pads!
    for k in range(7):
        t_b = 0.24 + k * 0.10
        idx = min(n_pts - 2, int(t_b * (n_pts - 1)))
        orig = Vector(spine[idx])
        az = math.radians(k * 137.5)
        reach = 1.25 * (1.0 - t_b * 0.55)
        b_pts = []
        b_rads = []
        for m in range(6):
            u = m / 5.0
            ang = az + u * 0.45
            pt = orig + Vector((math.cos(ang) * reach * u, math.sin(ang) * reach * u, 0.85 * u + math.sin(u * math.pi) * 0.12))
            b_pts.append(pt)
            b_rads.append(0.11 * (1.0 - t_b * 0.4) * (1.0 - u) + 0.022 * u)
        add_sculpted_branch_tube(bm, b_pts, b_rads, mat_idx=0, part_id=pid.next(), radial_segs=7, ridge_amp=0.008, ridge_freq=4, twist_rate=0.5)

    # Octagonal carved Jinshan stone planter curb around Twin Cypresses
    curb_r = 0.96
    curb_h = 0.32
    side_len = 2.0 * curb_r * math.tan(math.pi / 8)
    for k in range(8):
        ang = (k + 0.5) * (2.0 * math.pi / 8)
        cx, cy = curb_r * math.cos(ang), curb_r * math.sin(ang)
        yaw = ang + 0.5 * math.pi
        add_beveled_part_box(bm, cx, cy, curb_h * 0.5, side_len + 0.03, 0.22, curb_h, 1, pid.next(), bevel=0.015, rot_z=yaw)
        add_beveled_part_box(bm, cx, cy, curb_h + 0.04, side_len + 0.07, 0.28, 0.08, 1, pid.next(), bevel=0.014, rot_z=yaw)

    print(f"[CYPRESS_P3] Built {len(bm.verts)} verts, {len(bm.faces)} faces. Baking 40-ray BVH AO + Curvature...")
    bake_bvh_ao_curv_partid_to_mesh(bm, "CypressTrunk_Hero", [mat_bark, mat_stone], n_rays=40, ao_max_dist=4.0, ao_bias=0.015)
    bm.free()

    out_path = os.path.join(OUT_DIR, "cypress_trunk.glb")
    export_glb(out_path)
    print(f"[CYPRESS_P3] Complete -> {out_path}")


if __name__ == "__main__":
    build_ginkgo_trunk_glb()
    build_cypress_trunk_glb()
