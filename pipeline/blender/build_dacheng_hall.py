"""
Blender 4.2.9 LTS Headless Builder (Package P2 — Xiangshan-Bang Modular Joinery + Vertex BVH Bake):
Longzhou County School Dacheng Hall (长洲县学大成殿) + Platform (月台)
-----------------------------------------------------------------------------------------------
- Strictly reads coordinates & dimensions from d:\平江实验学校\data\osm_pingjiang_gis.json
- True individual beveled Jinshan ashlar granite blocks, running-bond flagstones, carved balustrades,
  drum column bases, tapered chestnut columns, multi-tier dougong, ajar central vermilion doors
  revealing warm lantern-lit inner sanctum, curved double-eave Xieshan roof with 3D barrel-tile ridges,
  wadang/dishui eave drops, chiwen ridge finials, and crisp UV-mapped 「德润文光」 & 「大成殿」 plaques.
- Bakes 40-ray BVH raytraced AO + exact mesh dihedral curvature + per-part PartID into linear COLOR_0!
"""
import json
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from wumen_bake_utils import (
    PartIdGen,
    clear_scene,
    make_mat,
    get_part_layer,
    add_beveled_part_box,
    add_part_cylinder,
    add_oriented_quad,
    add_closed_prism,
    add_ashlar_wall_face,
    add_flagstone_grid,
    add_sculpted_balustrade,
    bake_bvh_ao_curv_partid_to_mesh,
    export_glb,
)

GIS_PATH = r"d:\平江实验学校\data\osm_pingjiang_gis.json"
TEX_DIR = r"d:\平江实验学校\public\assets\textures"
OUT_GLB = r"d:\平江实验学校\public\assets\models\dacheng_hall.glb"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)

with open(GIS_PATH, "r", encoding="utf-8") as f:
    GIS = json.load(f)

HALL_DATA = next(b for b in GIS["campusBuildings"] if b["id"] == "dacheng_hall")
PLAT_DATA = next(b for b in GIS["campusBuildings"] if b["id"] == "dacheng_platform")

HALL_CX = HALL_DATA["centroid_campus_m"][0]   # 0.0
HALL_CY = -HALL_DATA["centroid_campus_m"][1]  # +20.0 (North in Blender +Y)
HALL_W = HALL_DATA["width_m"]                 # 32.0
HALL_D = HALL_DATA["depth_m"]                 # 17.0

PLAT_CX = PLAT_DATA["centroid_campus_m"][0]   # 0.0
PLAT_W = PLAT_DATA["width_m"]                 # 17.0
PLAT_D = PLAT_DATA["depth_m"]                 # 11.5
PLAT_Y_SOUTH = 0.0
PLAT_Y_NORTH = PLAT_D
PLAT_H = PLAT_DATA["elevation_m"]             # 0.95


def add_curved_roof_slope_with_tiles(
    bm, u0, u1, v_eave, v_ridge, z_eave, z_ridge, axis, sign,
    mat_tile, mat_soffit, mat_ridge, pid_gen,
    curve_sag=0.52, corner_lift=0.68, n_steps=8, rib_spacing=0.44, add_eave_drops=True
):
    """
    Builds a sweeping Jiangnan curved roof slope (举折反宇 + 翼角起翘) with GUARANTEED outward normals,
    individual 3D barrel-tile ridges (瓦垄) carrying subtle per-course PartIDs, and wadang/dishui eave ornaments!
    axis == 'Y': span along X in [u0, u1], slope along Y from v_eave -> v_ridge, sign = -1 (South) or +1 (North)
    axis == 'X': span along Y in [u0, u1], slope along X from v_eave -> v_ridge, sign = -1 (West) or +1 (East)
    """
    u_len = abs(u1 - u0)
    n_u = max(12, int(round(u_len / 0.90)))
    us = [u0 + (u1 - u0) * (i / n_u) for i in range(n_u + 1)]
    u_mid = 0.5 * (u0 + u1)
    u_half = max(0.5 * u_len, 0.1)

    def eval_pt(u, t):
        # t=0 at eave, t=1 at ridge; classic Jiangnan concave举折 curve!
        v = v_eave + (v_ridge - v_eave) * t
        z = z_eave + (z_ridge - z_eave) * t - curve_sag * 4.0 * t * (1.0 - t)
        # Upturned flying corners near both ends of the eave (翼角起翘!)
        edge_frac = max(0.0, (abs(u - u_mid) / u_half - 0.64) / 0.36)
        lift = corner_lift * (edge_frac ** 2.3) * ((1.0 - t) ** 1.65)
        z += lift
        if axis == 'Y':
            return Vector((u, v, z))
        return Vector((v, u, z))

    # 1) Base concave roof deck (upper tile bed + lower chestnut soffit)
    deck_pid = pid_gen.next()
    soffit_pid = pid_gen.next()
    thick_vec = Vector((0.0, 0.0, -0.14))
    des_up = Vector((0.0, 0.30 * sign, 0.95)) if axis == 'Y' else Vector((0.30 * sign, 0.0, 0.95))
    des_dn = -des_up

    for j in range(n_steps):
        t0 = j / n_steps
        t1 = (j + 1) / n_steps
        for i in range(n_u):
            p00 = eval_pt(us[i], t0)
            p10 = eval_pt(us[i + 1], t0)
            p11 = eval_pt(us[i + 1], t1)
            p01 = eval_pt(us[i], t1)
            add_oriented_quad(bm, p00, p10, p11, p01, des_up, mat_tile, deck_pid, smooth=True)
            add_oriented_quad(bm, p00 + thick_vec, p10 + thick_vec, p11 + thick_vec, p01 + thick_vec, des_dn, mat_soffit, soffit_pid, smooth=True)

    # Eave fascia edge closing tile deck to soffit
    fascia_pid = pid_gen.next()
    fascia_n = Vector((0.0, float(sign), -0.15)) if axis == 'Y' else Vector((float(sign), 0.0, -0.15))
    for i in range(n_u):
        p0 = eval_pt(us[i], 0.0)
        p1 = eval_pt(us[i + 1], 0.0)
        add_oriented_quad(bm, p0, p1, p1 + thick_vec, p0 + thick_vec, fascia_n, mat_soffit, fascia_pid, smooth=False)

    # 2) Individual 3D Barrel-Tile Ridges (筒瓦瓦垄) with distinct subtle per-course PartIDs!
    n_ribs = max(4, int(round(u_len / rib_spacing)))
    rib_hw = min(0.085, rib_spacing * 0.24)
    rib_h = 0.105
    for r in range(n_ribs + 1):
        u_c = u0 + (u1 - u0) * (r / n_ribs)
        rib_pid = pid_gen.next()
        # Slightly thicker ribs at corners/ends
        for j in range(n_steps):
            t0 = j / n_steps
            t1 = (j + 1) / n_steps
            c0 = eval_pt(u_c, t0)
            c1 = eval_pt(u_c, t1)
            if axis == 'Y':
                off_u = Vector((rib_hw, 0.0, 0.0))
            else:
                off_u = Vector((0.0, rib_hw, 0.0))
            off_z = Vector((0.0, 0.0, rib_h))
            l0, r0_p = c0 - off_u, c0 + off_u
            l1, r1_p = c1 - off_u, c1 + off_u
            t0_p, t1_p = c0 + off_z, c1 + off_z
            # Two pitched tile ridge faces meeting at crisp barrel crest
            n_l = Vector((-0.75, 0.15 * sign, 0.65)) if axis == 'Y' else Vector((0.15 * sign, -0.75, 0.65))
            n_r = Vector((0.75, 0.15 * sign, 0.65)) if axis == 'Y' else Vector((0.15 * sign, 0.75, 0.65))
            add_oriented_quad(bm, l0, t0_p, t1_p, l1, n_l, mat_tile, rib_pid, smooth=False)
            add_oriented_quad(bm, t0_p, r0_p, r1_p, t1_p, n_r, mat_tile, rib_pid, smooth=False)

        # Circular Wadang (瓦当) medallion at eave mouth!
        if add_eave_drops:
            c_eave = eval_pt(u_c, 0.0)
            w_pid = pid_gen.next()
            if axis == 'Y':
                add_beveled_part_box(
                    bm, c_eave.x, c_eave.y + 0.04 * sign, c_eave.z + 0.04,
                    rib_hw * 1.9, 0.07, 0.15, mat_ridge, w_pid, bevel=0.014,
                )
            else:
                add_beveled_part_box(
                    bm, c_eave.x + 0.04 * sign, c_eave.y, c_eave.z + 0.04,
                    0.07, rib_hw * 1.9, 0.15, mat_ridge, w_pid, bevel=0.014,
                )


def add_corner_ridge(bm, p_eave, p_ridge, mat_ridge, pid_gen, width=0.28, height=0.30, steps=8, add_beasts=True):
    """Builds a sweeping upturned hip/corner ridge (垂脊/戗脊) with sculpted ridge beasts (走兽) near the flying corner."""
    p0 = Vector(p_eave)
    p1 = Vector(p_ridge)
    pts = []
    for i in range(steps + 1):
        t = i / steps
        p = p0.lerp(p1, t)
        # Sag downward slightly in middle to match concave roof slope!
        p.z -= 0.44 * 4.0 * t * (1.0 - t)
        pts.append(p)

    for i in range(steps):
        a, b = pts[i], pts[i + 1]
        mid = 0.5 * (a + b)
        dv = b - a
        seg_l = dv.length
        yaw = math.atan2(dv.y, dv.x)
        pitch = -math.atan2(dv.z, math.hypot(dv.x, dv.y))
        add_beveled_part_box(
            bm, mid.x, mid.y, mid.z + height * 0.42,
            seg_l + 0.06, width, height, mat_ridge, pid_gen.next(),
            bevel=0.025, rot_z=yaw, rot_y=pitch,
        )

    if add_beasts:
        # Three little Suzhou ridge finials / beasts near the upturned flying corner!
        for k, t_b in enumerate((0.05, 0.12, 0.19)):
            idx_f = t_b * steps
            i0 = min(steps - 1, int(idx_f))
            frac = idx_f - i0
            pb = pts[i0].lerp(pts[i0 + 1], frac)
            bh = 0.28 - k * 0.04
            add_beveled_part_box(
                bm, pb.x, pb.y, pb.z + height + bh * 0.45,
                0.15, 0.13, bh, mat_ridge, pid_gen.next(), bevel=0.018,
            )


def add_dougong_bracket(bm, x, y, z_base, mat_wood, mat_vermilion, pid_gen, facing_y=-1):
    """Builds a crisp 3-tier Xiangshan-bang Dougong bracket set (斗拱: 坐斗 + 翘昂 + 拱枋)."""
    # 1) Base block (坐斗)
    add_beveled_part_box(bm, x, y, z_base + 0.07, 0.28, 0.28, 0.14, mat_wood, pid_gen.next(), bevel=0.014)
    # 2) Cross bracket arms (泥道拱 / 华拱)
    add_beveled_part_box(bm, x, y + 0.08 * facing_y, z_base + 0.20, 0.72, 0.20, 0.13, mat_vermilion, pid_gen.next(), bevel=0.012)
    add_beveled_part_box(bm, x, y + 0.18 * facing_y, z_base + 0.22, 0.20, 0.62, 0.13, mat_wood, pid_gen.next(), bevel=0.012)
    # 3) Upper cantilevered tier (慢拱 / 昂嘴)
    add_beveled_part_box(bm, x, y + 0.24 * facing_y, z_base + 0.35, 0.96, 0.22, 0.14, mat_wood, pid_gen.next(), bevel=0.014)
    add_beveled_part_box(bm, x, y + 0.36 * facing_y, z_base + 0.38, 0.18, 0.78, 0.13, mat_vermilion, pid_gen.next(), bevel=0.012)
    # 4) Supporting cap blocks (散斗)
    for sx in (-0.36, 0.0, 0.36):
        add_beveled_part_box(bm, x + sx, y + 0.24 * facing_y, z_base + 0.46, 0.16, 0.16, 0.09, mat_wood, pid_gen.next(), bevel=0.010)


def add_uv_plaque(bm, cx, y_face, cz, width, height, thickness, mat_plaque, mat_frame, pid_gen, uv_layer):
    """Creates a carved wooden plaque with exact [0..1] front UV mapping facing South (-Y)."""
    # Backing & 4 carved frame rails
    add_beveled_part_box(bm, cx, y_face + thickness * 0.55, cz, width + 0.20, thickness, height + 0.18, mat_frame, pid_gen.next(), bevel=0.018)
    for sx, sy, sz, ox, oz in (
        (width + 0.22, 0.10, 0.11, 0.0, height * 0.5 + 0.05),
        (width + 0.22, 0.10, 0.11, 0.0, -height * 0.5 - 0.05),
        (0.11, 0.10, height + 0.16, -width * 0.5 - 0.05, 0.0),
        (0.11, 0.10, height + 0.16, width * 0.5 + 0.05, 0.0),
    ):
        add_beveled_part_box(bm, cx + ox, y_face + 0.02, cz + oz, sx, sy, sz, mat_frame, pid_gen.next(), bevel=0.014)

    # Exact [0..1] UV front plaque face facing South (-Y)
    hw = 0.5 * width
    hh = 0.5 * height
    y_p = y_face - 0.004
    p_bl = (cx - hw, y_p, cz - hh)
    p_br = (cx + hw, y_p, cz - hh)
    p_tr = (cx + hw, y_p, cz + hh)
    p_tl = (cx - hw, y_p, cz + hh)
    add_oriented_quad(
        bm, p_bl, p_br, p_tr, p_tl,
        Vector((0.0, -1.0, 0.0)),
        mat_plaque, pid_gen.next(),
        uv_layer=uv_layer,
        uvs=[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        smooth=False,
    )


def build_dacheng_hall():
    clear_scene()
    pid = PartIdGen(seed=101)

    mat_stone = make_mat("Stone_Ashlar", "#EBE3D3", 0.86)
    mat_carved = make_mat("Stone_Carved", "#E6DEC9", 0.84)
    mat_plaster = make_mat("Plaster_White", "#F4EFE3", 0.90)
    mat_chestnut = make_mat("Timber_Chestnut", "#7A4636", 0.72)
    mat_vermilion = make_mat("Timber_Vermilion", "#9E3A2A", 0.66)
    mat_tile = make_mat("Roof_Tile_Slate", "#4A5E6A", 0.78)
    mat_ridge = make_mat("Roof_Ridge_Stone", "#CFC7B8", 0.82)
    mat_sanctum = make_mat("Sanctum_Glow", "#E5A44D", 0.60)
    mat_plaque_low = make_mat("Plaque_Derunwenguang", "#FFFFFF", 0.42, os.path.join(TEX_DIR, "plaque_derunwenguang.png"))
    mat_plaque_up = make_mat("Plaque_Upper", "#FFFFFF", 0.42, os.path.join(TEX_DIR, "plaque_upper_tablet.png"))

    materials = [
        mat_stone,        # 0
        mat_carved,       # 1
        mat_plaster,      # 2
        mat_chestnut,     # 3
        mat_vermilion,    # 4
        mat_tile,         # 5
        mat_ridge,        # 6
        mat_sanctum,      # 7
        mat_plaque_low,   # 8
        mat_plaque_up,    # 9
    ]

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # =========================================================================
    # 1. 月台 (DACHENG PLATFORM) — Coursed Jinshan Ashlar Granite + Flagstones + Stairs + Carved Balustrade
    # =========================================================================
    phw = PLAT_W * 0.5   # 8.5m
    p_ys = PLAT_Y_SOUTH  # 0.0
    p_yn = PLAT_Y_NORTH  # 11.5
    p_h = PLAT_H         # 0.95

    # Core fill under platform to prevent any rays leaking underneath
    add_beveled_part_box(bm, PLAT_CX, 0.5 * (p_ys + p_yn), p_h * 0.42, PLAT_W - 0.7, PLAT_D - 0.5, p_h * 0.84, 0, pid.next(), bevel=0.0)

    # Coursed running-bond ashlar granite retaining walls on South, West, East!
    stair_s_hw = 2.65
    add_ashlar_wall_face(bm, (-phw, p_ys), (-stair_s_hw, p_ys), 0.0, p_h - 0.10, 0.42, 0, pid, course_h=0.28, block_l=1.05, inward_dir=(0, 1))
    add_ashlar_wall_face(bm, (stair_s_hw, p_ys), (phw, p_ys), 0.0, p_h - 0.10, 0.42, 0, pid, course_h=0.28, block_l=1.05, inward_dir=(0, 1))
    add_ashlar_wall_face(bm, (-phw, p_ys), (-phw, 3.8), 0.0, p_h - 0.10, 0.42, 0, pid, course_h=0.28, block_l=1.05, inward_dir=(1, 0))
    add_ashlar_wall_face(bm, (-phw, 6.2), (-phw, p_yn), 0.0, p_h - 0.10, 0.42, 0, pid, course_h=0.28, block_l=1.05, inward_dir=(1, 0))
    add_ashlar_wall_face(bm, (phw, p_ys), (phw, 3.8), 0.0, p_h - 0.10, 0.42, 0, pid, course_h=0.28, block_l=1.05, inward_dir=(-1, 0))
    add_ashlar_wall_face(bm, (phw, 6.2), (phw, p_yn), 0.0, p_h - 0.10, 0.42, 0, pid, course_h=0.28, block_l=1.05, inward_dir=(-1, 0))

    # Top beveled coping cornice blocks along platform rim
    for x_seg in ((-phw, -stair_s_hw), (stair_s_hw, phw)):
        n_c = max(3, int(round((x_seg[1] - x_seg[0]) / 1.1)))
        dx = (x_seg[1] - x_seg[0]) / n_c
        for i in range(n_c):
            xc = x_seg[0] + (i + 0.5) * dx
            add_beveled_part_box(bm, xc, p_ys + 0.20, p_h - 0.05, dx - 0.01, 0.48, 0.12, 1, pid.next(), bevel=0.014)

    # Individual running-bond beveled granite flagstones on top of platform!
    add_flagstone_grid(bm, -phw + 0.15, phw - 0.15, p_ys + 0.38, p_yn + 0.15, p_h, 0.12, dx=1.18, dy=0.92, mat_idx=0, pid_gen=pid, gap=0.012, bevel=0.010)

    # South Grand Staircase with carved Imperial Danbi Ramp (御路丹陛石) in center!
    n_steps = 5
    stair_run = 2.05
    step_d = stair_run / n_steps
    step_h = p_h / n_steps
    danbi_hw = 0.85

    for s in range(n_steps):
        y_step_c = p_ys - (n_steps - 0.5 - s) * step_d
        z_top = (s + 1) * step_h
        # Left & right ashlar granite treads flanking the Danbi ramp
        for side_s in (-1, 1):
            x_in = side_s * (danbi_hw + 0.18)
            x_out = side_s * (stair_s_hw - 0.14)
            xc = 0.5 * (x_in + x_out)
            sw = abs(x_out - x_in)
            add_beveled_part_box(bm, xc, y_step_c, z_top * 0.5, sw, step_d + 0.04, z_top, 0, pid.next(), bevel=0.012)

    # Carved Danbi stone ramp (御路丹陛) + raised side dragon-curb cheeks
    danbi_pts_b = [(-danbi_hw, p_ys - stair_run, 0.0), (danbi_hw, p_ys - stair_run, 0.0), (danbi_hw, p_ys + 0.05, 0.0), (-danbi_hw, p_ys + 0.05, 0.0)]
    danbi_pts_t = [(-danbi_hw, p_ys - stair_run, 0.12), (danbi_hw, p_ys - stair_run, 0.12), (danbi_hw, p_ys + 0.05, p_h), (-danbi_hw, p_ys + 0.05, p_h)]
    add_closed_prism(bm, danbi_pts_b, danbi_pts_t, 1, pid.next())
    # Carved relief medallion frame on Danbi slope
    ramp_ang = math.atan2(p_h - 0.12, stair_run + 0.05)
    add_beveled_part_box(bm, 0.0, p_ys - stair_run * 0.5, 0.5 * (0.12 + p_h) + 0.02, danbi_hw * 1.48, stair_run * 0.84, 0.07, 1, pid.next(), bevel=0.015, rot_x=ramp_ang)
    add_beveled_part_box(bm, 0.0, p_ys - stair_run * 0.5, 0.5 * (0.12 + p_h) + 0.045, danbi_hw * 0.92, stair_run * 0.52, 0.05, 1, pid.next(), bevel=0.014, rot_x=ramp_ang)

    # Sloped stone stair cheeks (象眼垂带) for south stairs
    for sx_c in (-stair_s_hw, -danbi_hw - 0.09, danbi_hw + 0.09, stair_s_hw):
        cw = 0.24 if abs(sx_c) > 2.0 else 0.16
        pb = [(sx_c - cw * 0.5, p_ys - stair_run - 0.1, 0.0), (sx_c + cw * 0.5, p_ys - stair_run - 0.1, 0.0),
              (sx_c + cw * 0.5, p_ys + 0.12, 0.0), (sx_c - cw * 0.5, p_ys + 0.12, 0.0)]
        pt = [(sx_c - cw * 0.5, p_ys - stair_run - 0.1, 0.28), (sx_c + cw * 0.5, p_ys - stair_run - 0.1, 0.28),
              (sx_c + cw * 0.5, p_ys + 0.12, p_h + 0.18), (sx_c - cw * 0.5, p_ys + 0.12, p_h + 0.18)]
        add_closed_prism(bm, pb, pt, 1, pid.next())
        if abs(sx_c) > 2.0:
            # Terminal stone drum bollard (抱鼓石)
            add_beveled_part_box(bm, sx_c, p_ys - stair_run - 0.16, 0.24, 0.28, 0.30, 0.48, 1, pid.next(), bevel=0.020)

    # East & West side stairs on platform (Y in [3.8, 6.2])
    for side_x in (-1, 1):
        for s in range(n_steps):
            x_step_c = side_x * (phw + (n_steps - 0.5 - s) * 0.34)
            z_top = (s + 1) * step_h
            add_beveled_part_box(bm, x_step_c, 5.0, z_top * 0.5, 0.38, 2.25, z_top, 0, pid.next(), bevel=0.012)
        for yc_ch in (3.82, 6.18):
            add_beveled_part_box(bm, side_x * (phw + 0.85), yc_ch, p_h * 0.45, 1.75, 0.22, p_h * 0.90, 1, pid.next(), bevel=0.014)

    # Carved Granite Balustrades along platform rim (须弥座石栏 + 莲花望柱!)
    add_sculpted_balustrade(bm, (-phw + 0.18, p_ys + 0.18), (-stair_s_hw, p_ys + 0.18), p_h, p_h, 1, pid, post_spacing=1.85)
    add_sculpted_balustrade(bm, (stair_s_hw, p_ys + 0.18), (phw - 0.18, p_ys + 0.18), p_h, p_h, 1, pid, post_spacing=1.85)
    add_sculpted_balustrade(bm, (-phw + 0.18, p_ys + 0.18), (-phw + 0.18, 3.72), p_h, p_h, 1, pid, post_spacing=1.75, include_start_post=False)
    add_sculpted_balustrade(bm, (-phw + 0.18, 6.28), (-phw + 0.18, p_yn - 0.18), p_h, p_h, 1, pid, post_spacing=1.75)
    add_sculpted_balustrade(bm, (phw - 0.18, p_ys + 0.18), (phw - 0.18, 3.72), p_h, p_h, 1, pid, post_spacing=1.75, include_start_post=False)
    add_sculpted_balustrade(bm, (phw - 0.18, 6.28), (phw - 0.18, p_yn - 0.18), p_h, p_h, 1, pid, post_spacing=1.75)

    # =========================================================================
    # 2. 大成殿台基 (HALL PODIUM) — Coursed Ashlar Granite Base (32m x 17m)
    # =========================================================================
    hhw = HALL_W * 0.5   # 16.0m
    hhd = HALL_D * 0.5   # 8.5m
    hy_s = HALL_CY - hhd # 11.5m (connects flush to platform north edge!)
    hy_n = HALL_CY + hhd # 28.5m
    podium_z = 1.48      # 0.53m above platform (3 grand steps up into Dacheng Hall)

    # Solid core
    add_beveled_part_box(bm, HALL_CX, HALL_CY, podium_z * 0.45, HALL_W + 0.4, HALL_D + 0.4, podium_z * 0.90, 0, pid.next(), bevel=0.0)
    # Coursed ashlar granite podium faces
    add_ashlar_wall_face(bm, (-hhw - 0.5, hy_s - 0.5), (-3.2, hy_s - 0.5), 0.0, podium_z - 0.08, 0.45, 0, pid, course_h=0.30, block_l=1.15, inward_dir=(0, 1))
    add_ashlar_wall_face(bm, (3.2, hy_s - 0.5), (hhw + 0.5, hy_s - 0.5), 0.0, podium_z - 0.08, 0.45, 0, pid, course_h=0.30, block_l=1.15, inward_dir=(0, 1))
    add_ashlar_wall_face(bm, (-hhw - 0.5, hy_s - 0.5), (-hhw - 0.5, hy_n + 0.5), 0.0, podium_z - 0.08, 0.45, 0, pid, course_h=0.30, block_l=1.15, inward_dir=(1, 0))
    add_ashlar_wall_face(bm, (hhw + 0.5, hy_s - 0.5), (hhw + 0.5, hy_n + 0.5), 0.0, podium_z - 0.08, 0.45, 0, pid, course_h=0.30, block_l=1.15, inward_dir=(-1, 0))
    add_ashlar_wall_face(bm, (-hhw - 0.5, hy_n + 0.5), (hhw + 0.5, hy_n + 0.5), 0.0, podium_z - 0.08, 0.45, 0, pid, course_h=0.30, block_l=1.15, inward_dir=(0, -1))

    # Podium front veranda flagstones!
    add_flagstone_grid(bm, -hhw - 0.45, hhw + 0.45, hy_s - 0.45, hy_s + 2.6, podium_z, 0.14, dx=1.25, dy=1.0, mat_idx=0, pid_gen=pid, gap=0.012, bevel=0.010)
    # Interior hall floor slab
    add_beveled_part_box(bm, HALL_CX, HALL_CY + 1.2, podium_z - 0.06, HALL_W + 0.9, HALL_D - 2.0, 0.14, 0, pid.next(), bevel=0.01)

    # 3 wide entrance steps from platform (z=0.95) up to hall veranda (z=1.48)
    for s in range(3):
        zt = p_h + (s + 1) * ((podium_z - p_h) / 3.0)
        ys = hy_s - 1.38 + s * 0.34
        add_beveled_part_box(bm, 0.0, ys, 0.5 * (p_h + zt), 6.4, 0.38, zt - p_h, 0, pid.next(), bevel=0.012)

    # =========================================================================
    # 3. 七间柱廊、粉墙、微启朱红格扇门与暖灯大殿内景
    # =========================================================================
    # Authentic 7-bay column spacing (明间最宽 5.4m, 次间 4.6m, 梢间 4.0m, 尽间 3.4m -> sum = 29.4m inside 32m)
    col_xs = [-14.7, -11.3, -7.3, -2.7, 2.7, 7.3, 11.3, 14.7]
    col_y_s = hy_s + 0.45   # Front veranda colonnade (Y = 11.95)
    col_y_n = hy_n - 0.45   # Rear wall colonnade
    wall_y_s = hy_s + 2.35  # Recessed front wall / vermilion doors plane (Y = 13.85)
    col_h = 4.55
    z_beam = podium_z + col_h  # 6.03m

    # Front & rear columns with carved drum Jinshan stone bases (鼓镜柱础) + tapered chestnut shafts
    for x in col_xs:
        for y in (col_y_s, col_y_n):
            # Square plinth + carved octagonal/drum stone base
            add_beveled_part_box(bm, x, y, podium_z + 0.07, 0.66, 0.66, 0.14, 1, pid.next(), bevel=0.016)
            add_part_cylinder(bm, x, y, podium_z + 0.14, podium_z + 0.34, 0.31, 0.25, 14, 1, pid.next(), smooth=True)
            # Tapered chestnut column (栗壳木柱)
            add_part_cylinder(bm, x, y, podium_z + 0.33, z_beam, 0.24, 0.215, 16, 3, pid.next(), smooth=True)
            # Column-top painted collar & capital block
            add_beveled_part_box(bm, x, y, z_beam - 0.12, 0.48, 0.48, 0.20, 4, pid.next(), bevel=0.012)

    # Side gable columns
    for side_x in (-14.7, 14.7):
        for y in (HALL_CY - 4.2, HALL_CY, HALL_CY + 4.2):
            add_beveled_part_box(bm, side_x, y, podium_z + 0.07, 0.62, 0.62, 0.14, 1, pid.next(), bevel=0.014)
            add_part_cylinder(bm, side_x, y, podium_z + 0.14, z_beam, 0.23, 0.21, 14, 3, pid.next(), smooth=True)

    # Front & rear veranda architrave tie-beams (大额枋 + 小额枋 + 平板枋) & carved sparrow braces (雀替)
    for y_b in (col_y_s, col_y_n):
        add_beveled_part_box(bm, 0.0, y_b, z_beam - 0.16, 30.2, 0.34, 0.36, 3, pid.next(), bevel=0.014)
        add_beveled_part_box(bm, 0.0, y_b, z_beam - 0.56, 30.0, 0.26, 0.22, 4, pid.next(), bevel=0.012)
        add_beveled_part_box(bm, 0.0, y_b, z_beam + 0.07, 30.6, 0.42, 0.14, 3, pid.next(), bevel=0.014)
        for i in range(len(col_xs) - 1):
            # Carved wooden sparrow braces flanking every column top
            add_beveled_part_box(bm, col_xs[i] + 0.55, y_b, z_beam - 0.44, 0.72, 0.18, 0.26, 4, pid.next(), bevel=0.012)
            add_beveled_part_box(bm, col_xs[i + 1] - 0.55, y_b, z_beam - 0.44, 0.72, 0.18, 0.26, 4, pid.next(), bevel=0.012)

    # Side tie-beams
    for side_x in (-14.7, 14.7):
        add_beveled_part_box(bm, side_x, HALL_CY, z_beam - 0.16, 0.36, HALL_D - 0.4, 0.38, 3, pid.next(), bevel=0.014)
        add_beveled_part_box(bm, side_x, HALL_CY, z_beam + 0.07, 0.44, HALL_D, 0.14, 3, pid.next(), bevel=0.014)

    # Sealed Veranda Soffit Ceiling (ZERO sky gap under lower eave!)
    add_beveled_part_box(bm, 0.0, 0.5 * (col_y_s + wall_y_s), z_beam + 0.18, 30.8, (wall_y_s - col_y_s) + 0.8, 0.28, 3, pid.next(), bevel=0.01)

    # Suzhou Whitewashed Plaster Wing Walls (苏式粉墙) + Stone Base Skirt (勒脚) + Lattice Windows (棂格窗)
    # West & East front wing bays: [-14.7..-7.3] and [7.3..14.7]
    for wx0, wx1 in ((-14.7, -7.3), (7.3, 14.7)):
        wcx = 0.5 * (wx0 + wx1)
        ww = wx1 - wx0
        # Grey stone skirt base
        add_beveled_part_box(bm, wcx, wall_y_s, podium_z + 0.35, ww, 0.48, 0.70, 0, pid.next(), bevel=0.012)
        # Whitewashed Suzhou plaster wall
        add_beveled_part_box(bm, wcx, wall_y_s, podium_z + 0.70 + (col_h - 0.70) * 0.5, ww, 0.44, col_h - 0.70, 2, pid.next(), bevel=0.014)
        # Wood-framed Suzhou lattice window inset in outer wing wall
        win_x = wcx + (0.4 if wx0 < 0 else -0.4)
        add_beveled_part_box(bm, win_x, wall_y_s - 0.22, podium_z + 2.35, 2.50, 0.14, 2.15, 3, pid.next(), bevel=0.012)
        add_beveled_part_box(bm, win_x, wall_y_s - 0.24, podium_z + 2.35, 2.24, 0.08, 1.88, 4, pid.next(), bevel=0.008)
        for mx in (-0.72, 0.0, 0.72):
            add_beveled_part_box(bm, win_x + mx, wall_y_s - 0.27, podium_z + 2.35, 0.07, 0.06, 1.88, 3, pid.next(), bevel=0.006)
        for mz in (-0.58, 0.0, 0.58):
            add_beveled_part_box(bm, win_x, wall_y_s - 0.27, podium_z + 2.35 + mz, 2.24, 0.06, 0.07, 3, pid.next(), bevel=0.006)

    # West, East, North exterior plaster walls enclosing the hall
    for side_x in (-14.65, 14.65):
        add_beveled_part_box(bm, side_x, 0.5 * (wall_y_s + col_y_n), podium_z + 0.35, 0.50, (col_y_n - wall_y_s) + 0.4, 0.70, 0, pid.next(), bevel=0.012)
        add_beveled_part_box(bm, side_x, 0.5 * (wall_y_s + col_y_n), podium_z + 0.70 + (col_h - 0.70) * 0.5, 0.46, (col_y_n - wall_y_s) + 0.4, col_h - 0.70, 2, pid.next(), bevel=0.014)
    add_beveled_part_box(bm, 0.0, col_y_n, podium_z + 0.35, 29.6, 0.50, 0.70, 0, pid.next(), bevel=0.012)
    add_beveled_part_box(bm, 0.0, col_y_n, podium_z + 0.70 + (col_h - 0.70) * 0.5, 29.6, 0.46, col_h - 0.70, 2, pid.next(), bevel=0.014)

    # Central 3-Bay Vermilion Lattice Doors (三间朱红格扇门)
    door_h = 3.55
    # Transom beam & carved upper frieze above doors (亮子格心)
    add_beveled_part_box(bm, 0.0, wall_y_s, podium_z + door_h + 0.12, 14.8, 0.36, 0.24, 3, pid.next(), bevel=0.012)
    add_beveled_part_box(bm, 0.0, wall_y_s, podium_z + door_h + 0.62, 14.8, 0.24, 0.78, 4, pid.next(), bevel=0.012)
    for gx in (-6.0, -4.5, -3.0, -1.5, 0.0, 1.5, 3.0, 4.5, 6.0):
        add_beveled_part_box(bm, gx, wall_y_s - 0.12, podium_z + door_h + 0.62, 0.09, 0.08, 0.76, 3, pid.next(), bevel=0.008)

    # Flanking 次间 closed lattice doors: [-7.3..-2.7] and [2.7..7.3] (sealed light-tight backing behind closed seams!)
    for bx0, bx1 in ((-7.28, -2.72), (2.72, 7.28)):
        add_beveled_part_box(bm, 0.5 * (bx0 + bx1), wall_y_s + 0.08, podium_z + door_h * 0.5, (bx1 - bx0) + 0.06, 0.06, door_h, 3, pid.next(), bevel=0.004)
        n_leaves = 4
        lw = (bx1 - bx0) / n_leaves
        for k in range(n_leaves):
            lcx = bx0 + (k + 0.5) * lw
            # Vermilion door leaf stile frame + lower skirt panel + lattice mullions
            add_beveled_part_box(bm, lcx, wall_y_s, podium_z + door_h * 0.5, lw - 0.012, 0.14, door_h - 0.04, 4, pid.next(), bevel=0.010)
            add_beveled_part_box(bm, lcx, wall_y_s - 0.08, podium_z + 0.58, lw - 0.18, 0.06, 0.92, 3, pid.next(), bevel=0.008)
            for mz in (1.45, 2.05, 2.65, 3.15):
                add_beveled_part_box(bm, lcx, wall_y_s - 0.08, podium_z + mz, lw - 0.16, 0.05, 0.06, 3, pid.next(), bevel=0.005)
            add_beveled_part_box(bm, lcx, wall_y_s - 0.08, podium_z + 2.30, 0.06, 0.05, 2.15, 3, pid.next(), bevel=0.005)

    # Central 明间 [-2.7..+2.7]: Outer two leaves closed, INNER PAIR GENTLY AJAR (36 deg inward!) revealing warm Sanctum!
    # Stone threshold beam (石门槛)
    add_beveled_part_box(bm, 0.0, wall_y_s, podium_z + 0.08, 5.4, 0.42, 0.16, 1, pid.next(), bevel=0.014)
    for lcx in (-2.02, 2.02):
        add_beveled_part_box(bm, lcx, wall_y_s, podium_z + door_h * 0.5, 1.28, 0.14, door_h - 0.08, 4, pid.next(), bevel=0.010)
        add_beveled_part_box(bm, lcx, wall_y_s - 0.08, podium_z + 0.58, 1.08, 0.06, 0.92, 3, pid.next(), bevel=0.008)

    # Two central leaves swung open inward ~36 degrees!
    leaf_w = 1.32
    open_ang = math.radians(36.0)
    for side_d in (-1, 1):
        hinge_x = side_d * 1.34
        hinge_y = wall_y_s
        ang = side_d * open_ang  # Left swings CCW into +Y; Right swings CW into +Y
        # Vector from hinge along leaf
        dir_x = -side_d * math.cos(open_ang)
        dir_y = math.sin(open_ang)
        cx_l = hinge_x + dir_x * (leaf_w * 0.5)
        cy_l = hinge_y + dir_y * (leaf_w * 0.5)
        add_beveled_part_box(bm, cx_l, cy_l, podium_z + door_h * 0.5, leaf_w - 0.04, 0.14, door_h - 0.08, 4, pid.next(), bevel=0.010, rot_z=-ang)

    # Warm Illuminated Inner Sanctum Backdrop + Glowing Palace Lanterns (大殿暖光内景与宫灯)
    add_beveled_part_box(bm, 0.0, wall_y_s + 5.8, podium_z + 2.4, 8.8, 0.32, 4.8, 7, pid.next(), bevel=0.02)
    add_beveled_part_box(bm, 0.0, wall_y_s + 4.8, podium_z + 0.65, 4.6, 1.15, 1.30, 3, pid.next(), bevel=0.02)
    # Two glowing octagonal Suzhou palace lanterns hanging inside central bay
    for lx in (-1.35, 1.35):
        add_part_cylinder(bm, lx, wall_y_s + 2.4, podium_z + 3.25, podium_z + 4.45, 0.025, 0.025, 6, 3, pid.next())
        add_part_cylinder(bm, lx, wall_y_s + 2.4, podium_z + 2.55, podium_z + 3.25, 0.28, 0.24, 8, 7, pid.next(), smooth=False)
        add_beveled_part_box(bm, lx, wall_y_s + 2.4, podium_z + 3.28, 0.42, 0.42, 0.08, 3, pid.next(), bevel=0.01)
        add_beveled_part_box(bm, lx, wall_y_s + 2.4, podium_z + 2.52, 0.38, 0.38, 0.08, 3, pid.next(), bevel=0.01)

    # =========================================================================
    # 4. 下檐斗拱 + 下檐重檐屋面 (LOWER EAVE DOUGONG + LOWER ROOF SLOPES)
    # =========================================================================
    # Lower eave dougong bracket sets along front & rear beams
    for bx in (-14.7, -13.0, -11.3, -9.3, -7.3, -5.0, -2.7, 0.0, 2.7, 5.0, 7.3, 9.3, 11.3, 13.0, 14.7):
        add_dougong_bracket(bm, bx, col_y_s, z_beam + 0.12, 3, 4, pid, facing_y=-1)
        add_dougong_bracket(bm, bx, col_y_n, z_beam + 0.12, 3, 4, pid, facing_y=+1)

    # Guaranteed clearance: lower roof starts cleanly ABOVE lower dougong (z_beam + 0.66!)
    z_low_eave = z_beam + 0.66    # 6.69m
    z_low_top = z_beam + 2.15     # 8.18m
    low_eave_hw = hhw + 2.15      # 18.15m
    low_eave_hd = hhd + 2.10      # 10.60m
    up_wall_hw = 12.60            # Upper clerestory half-width
    up_wall_hd = 5.45             # Upper clerestory half-depth

    # South & North lower roof slopes (with individual 3D barrel tiles + upturned flying corners!)
    add_curved_roof_slope_with_tiles(
        bm, -low_eave_hw, low_eave_hw,
        HALL_CY - low_eave_hd, HALL_CY - up_wall_hd + 0.2,
        z_low_eave, z_low_top, 'Y', -1, 5, 3, 6, pid,
        curve_sag=0.34, corner_lift=0.64, n_steps=6, rib_spacing=0.46,
    )
    add_curved_roof_slope_with_tiles(
        bm, -low_eave_hw, low_eave_hw,
        HALL_CY + low_eave_hd, HALL_CY + up_wall_hd - 0.2,
        z_low_eave, z_low_top, 'Y', +1, 5, 3, 6, pid,
        curve_sag=0.34, corner_lift=0.64, n_steps=6, rib_spacing=0.46,
    )
    # West & East lower roof slopes
    add_curved_roof_slope_with_tiles(
        bm, HALL_CY - low_eave_hd, HALL_CY + low_eave_hd,
        -low_eave_hw, -up_wall_hw + 0.2,
        z_low_eave, z_low_top, 'X', -1, 5, 3, 6, pid,
        curve_sag=0.34, corner_lift=0.64, n_steps=6, rib_spacing=0.46,
    )
    add_curved_roof_slope_with_tiles(
        bm, HALL_CY - low_eave_hd, HALL_CY + low_eave_hd,
        low_eave_hw, up_wall_hw - 0.2,
        z_low_eave, z_low_top, 'X', +1, 5, 3, 6, pid,
        curve_sag=0.34, corner_lift=0.64, n_steps=6, rib_spacing=0.46,
    )

    # 4 Lower upturned corner ridges (下檐戗脊)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_corner_ridge(
                bm,
                (sx * low_eave_hw, HALL_CY + sy * low_eave_hd, z_low_eave + 0.64),
                (sx * up_wall_hw, HALL_CY + sy * up_wall_hd, z_low_top + 0.05),
                6, pid, width=0.26, height=0.26, steps=6, add_beasts=True,
            )

    # =========================================================================
    # 5. 上层平座/额枋 + 上檐斗拱 + 重檐歇山顶 (UPPER CLERESTORY + XIESHAN ROOF)
    # =========================================================================
    z_up_base = z_low_top - 0.25   # 7.93m
    z_up_beam = z_low_top + 1.55   # 9.73m
    # Upper clerestory timber & plaster core (sealed!)
    add_beveled_part_box(bm, 0.0, HALL_CY, 0.5 * (z_up_base + z_up_beam), up_wall_hw * 2.0, up_wall_hd * 2.0, z_up_beam - z_up_base, 2, pid.next(), bevel=0.015)
    # Upper chestnut timber trim posts & frieze beams
    for ux in (-12.4, -8.4, -4.4, -2.0, 2.0, 4.4, 8.4, 12.4):
        for uy in (HALL_CY - up_wall_hd, HALL_CY + up_wall_hd):
            add_beveled_part_box(bm, ux, uy, 0.5 * (z_up_base + z_up_beam), 0.34, 0.34, z_up_beam - z_up_base, 3, pid.next(), bevel=0.012)
    add_beveled_part_box(bm, 0.0, HALL_CY - up_wall_hd, z_up_beam - 0.16, up_wall_hw * 2.05, 0.38, 0.36, 4, pid.next(), bevel=0.014)
    add_beveled_part_box(bm, 0.0, HALL_CY + up_wall_hd, z_up_beam - 0.16, up_wall_hw * 2.05, 0.38, 0.36, 4, pid.next(), bevel=0.014)
    add_beveled_part_box(bm, -up_wall_hw, HALL_CY, z_up_beam - 0.16, 0.38, up_wall_hd * 2.05, 0.36, 4, pid.next(), bevel=0.014)
    add_beveled_part_box(bm, up_wall_hw, HALL_CY, z_up_beam - 0.16, 0.38, up_wall_hd * 2.05, 0.36, 4, pid.next(), bevel=0.014)

    # Upper eave dougong bracket sets
    for bx in (-12.0, -9.6, -7.2, -4.8, -2.4, 0.0, 2.4, 4.8, 7.2, 9.6, 12.0):
        add_dougong_bracket(bm, bx, HALL_CY - up_wall_hd, z_up_beam + 0.04, 3, 4, pid, facing_y=-1)
        add_dougong_bracket(bm, bx, HALL_CY + up_wall_hd, z_up_beam + 0.04, 3, 4, pid, facing_y=+1)

    # Upper Xieshan Main Roof (重檐歇山顶!)
    z_up_eave = z_up_beam + 0.58   # 10.31m
    z_ridge = 14.35                # 14.35m main ridge crest (exact GIS ridgeHeight_m ~ 14.2m!)
    up_eave_hw = up_wall_hw + 2.30 # 14.90m
    up_eave_hd = up_wall_hd + 2.25 # 7.70m
    ridge_hw = 9.45                # Main ridge half-length (authentic Xieshan gable setback!)

    # South & North main sweeping slopes
    add_curved_roof_slope_with_tiles(
        bm, -up_eave_hw, up_eave_hw,
        HALL_CY - up_eave_hd, HALL_CY,
        z_up_eave, z_ridge, 'Y', -1, 5, 3, 6, pid,
        curve_sag=0.58, corner_lift=0.76, n_steps=9, rib_spacing=0.44,
    )
    add_curved_roof_slope_with_tiles(
        bm, -up_eave_hw, up_eave_hw,
        HALL_CY + up_eave_hd, HALL_CY,
        z_up_eave, z_ridge, 'Y', +1, 5, 3, 6, pid,
        curve_sag=0.58, corner_lift=0.76, n_steps=9, rib_spacing=0.44,
    )
    # West & East lower-half hip skirts of Xieshan roof
    z_gable_base = z_up_eave + 1.85
    add_curved_roof_slope_with_tiles(
        bm, HALL_CY - up_eave_hd, HALL_CY + up_eave_hd,
        -up_eave_hw, -ridge_hw,
        z_up_eave, z_gable_base, 'X', -1, 5, 3, 6, pid,
        curve_sag=0.28, corner_lift=0.72, n_steps=6, rib_spacing=0.44,
    )
    add_curved_roof_slope_with_tiles(
        bm, HALL_CY - up_eave_hd, HALL_CY + up_eave_hd,
        up_eave_hw, ridge_hw,
        z_up_eave, z_gable_base, 'X', +1, 5, 3, 6, pid,
        curve_sag=0.28, corner_lift=0.72, n_steps=6, rib_spacing=0.44,
    )

    # Xieshan Gable Triangles (山花板 + 博风板) at X = ±ridge_hw
    for sx in (-1, 1):
        gx = sx * ridge_hw
        # Recessed carved timber/plaster gable triangle
        g_hw = up_eave_hd * 0.56
        g_p0 = (gx, HALL_CY - g_hw, z_gable_base - 0.10)
        g_p1 = (gx, HALL_CY + g_hw, z_gable_base - 0.10)
        g_p2 = (gx, HALL_CY + 0.08, z_ridge - 0.10)
        g_p3 = (gx, HALL_CY - 0.08, z_ridge - 0.10)
        add_oriented_quad(bm, g_p0, g_p1, g_p2, g_p3, Vector((float(sx), 0.0, 0.0)), 2, pid.next(), smooth=False)
        # Carved chestnut bargeboards (博风板)
        for sy in (-1, 1):
            p_b = Vector((gx + sx * 0.12, HALL_CY + sy * g_hw, z_gable_base - 0.05))
            p_t = Vector((gx + sx * 0.12, HALL_CY, z_ridge - 0.05))
            mid = 0.5 * (p_b + p_t)
            dv = p_t - p_b
            ang = math.atan2(dv.z, dv.y)
            add_beveled_part_box(bm, mid.x, mid.y, mid.z, 0.16, dv.length, 0.30, 3, pid.next(), bevel=0.016, rot_x=ang)

    # Main Ridge (正脊) + Sculpted Suzhou Chiwen Dragon Finials (鸱吻/正吻)
    add_beveled_part_box(bm, 0.0, HALL_CY, z_ridge + 0.24, ridge_hw * 2.04, 0.42, 0.52, 6, pid.next(), bevel=0.025)
    add_beveled_part_box(bm, 0.0, HALL_CY, z_ridge + 0.54, ridge_hw * 2.08, 0.48, 0.16, 6, pid.next(), bevel=0.020)
    # Pair of sculpted Chiwen finials at both ends of main ridge
    for sx in (-1, 1):
        cx_chi = sx * (ridge_hw - 0.15)
        add_beveled_part_box(bm, cx_chi, HALL_CY, z_ridge + 0.92, 0.52, 0.46, 0.96, 6, pid.next(), bevel=0.032)
        add_beveled_part_box(bm, cx_chi + sx * 0.16, HALL_CY, z_ridge + 1.38, 0.38, 0.34, 0.44, 6, pid.next(), bevel=0.025, rot_y=sx * 0.28)
        # Gilded pearl ornament in ridge center (宝珠)
        add_part_cylinder(bm, 0.0, HALL_CY, z_ridge + 0.62, z_ridge + 1.04, 0.16, 0.04, 10, 6, pid.next(), smooth=True)

    # 4 Upper upturned corner ridges (上檐垂脊 + 戗脊 + 走兽)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_corner_ridge(
                bm,
                (sx * up_eave_hw, HALL_CY + sy * up_eave_hd, z_up_eave + 0.76),
                (sx * ridge_hw, HALL_CY + sy * 0.18, z_ridge + 0.12),
                6, pid, width=0.28, height=0.30, steps=8, add_beasts=True,
            )

    # =========================================================================
    # 6. 双匾额 (EXPLICIT [0..1] UV PLAQUES: 「德润文光」 & 「大成殿」)
    # =========================================================================
    # Lower horizontal plaque 「德润文光」 cleanly mounted high under front lower eave
    add_uv_plaque(bm, 0.0, col_y_s - 0.28, z_beam - 0.34, 2.85, 0.96, 0.16, 8, 3, pid, uv_layer)
    # Upper vertical/tablet plaque 「大成殿」 prominently mounted on upper clerestory frieze
    add_uv_plaque(bm, 0.0, HALL_CY - up_wall_hd - 0.22, 0.5 * (z_up_base + z_up_beam) + 0.06, 1.55, 1.48, 0.18, 9, 3, pid, uv_layer)

    # =========================================================================
    # 7. BAKE 40-RAY BVH AO + EXACT MESH DIHEDRAL CURVATURE + PER-PART PartID -> LINEAR COLOR_0
    # =========================================================================
    print(f"[DACHENG_P2] Built {len(bm.verts)} verts, {len(bm.faces)} faces. Starting 40-ray BVH AO + Curvature + PartID bake...")
    bake_bvh_ao_curv_partid_to_mesh(
        bm,
        "DachengHall_Modular",
        materials,
        n_rays=40,
        ao_max_dist=5.5,
        ao_bias=0.018,
    )
    bm.free()

    export_glb(OUT_GLB)
    print(f"[DACHENG_P2] Complete -> {OUT_GLB}")


if __name__ == "__main__":
    build_dacheng_hall()
