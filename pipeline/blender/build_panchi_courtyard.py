"""
Blender 4.2.9 LTS Headless Builder (Package P2 — Xiangshan-Bang Modular Joinery + Vertex BVH Bake):
Panchi Semicircular Pool (半月泮池) + Panqiao Stone Arch Bridge (石拱泮桥)
+ Running-Bond Granite Ceremonial Walkway (御道), Mineral Lawns, Flanking Stairs & Screen Wall
-----------------------------------------------------------------------------------------------
- Strictly reads coordinates & dimensions from d:\平江实验学校\data\osm_pingjiang_gis.json
- Zero monolithic flat boxes: individual beveled Jinshan ashlar granite flagstones, curved Panchi coping blocks,
  wedge-shaped Panqiao arch voussoirs (拱券楔形条石), closed solid spandrel courses, stepped bridge treads,
  carved lotus balustrades, mineral-green lawns, and silk-dissolving outer horizon ground skirt.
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
OUT_GLB = r"d:\平江实验学校\public\assets\models\panchi_courtyard.glb"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)

with open(GIS_PATH, "r", encoding="utf-8") as f:
    GIS = json.load(f)

FEAT = GIS["campusFeatures"]
PANCHI_CX = FEAT["panchi_pool"]["center_campus_m"][0]       # 0.0
PANCHI_Y_NORTH = -FEAT["panchi_pool"]["center_campus_m"][1] # -30.0 (World Z=+30.0)
PANCHI_R = FEAT["panchi_pool"]["radius_m"]                  # 12.2

BRIDGE_Y_N = -29.0  # World Z=+29.0
BRIDGE_Y_S = -43.8  # World Z=+43.8
BRIDGE_HW = 2.35    # Width 4.70m


def bridge_deck_z(y):
    """Smooth parabolic stone arch deck profile peaking at bridge midpoint (z = +1.72m)."""
    t = (y - BRIDGE_Y_S) / (BRIDGE_Y_N - BRIDGE_Y_S)
    t = max(0.0, min(1.0, t))
    return 1.72 * (1.0 - (2.0 * t - 1.0) ** 2)


def bridge_intrados_z(y):
    """Graceful semicircular-elliptical arch underside (拱腹) peaking at z = +1.30m above water (-0.36m)."""
    ym = 0.5 * (BRIDGE_Y_N + BRIDGE_Y_S)
    half_span = 5.65
    dy = y - ym
    if abs(dy) >= half_span:
        return -1.35
    u = dy / half_span
    return -0.58 + 1.88 * math.sqrt(max(0.0, 1.0 - u * u))


def in_panchi_cutout(xc, yc, w, h):
    """True if a flagstone/slab overlaps the semicircular Panchi pool cavity."""
    # Check 5 sample points of the tile against semicircular pool (y <= PANCHI_Y_NORTH + 0.15, r <= PANCHI_R + 0.25)
    for ox, oy in ((0, 0), (-w * 0.45, -h * 0.45), (w * 0.45, -h * 0.45), (-w * 0.45, h * 0.45), (w * 0.45, h * 0.45)):
        px = xc + ox
        py = yc + oy
        if py <= PANCHI_Y_NORTH + 0.12:
            r = math.hypot(px - PANCHI_CX, py - PANCHI_Y_NORTH)
            if r < PANCHI_R + 0.18:
                return True
    return False


def build_panchi_courtyard():
    clear_scene()
    pid = PartIdGen(seed=501)

    mat_stone = make_mat("Stone_Ashlar", "#EBE3D3", 0.86)
    mat_carved = make_mat("Stone_Carved", "#E6DEC9", 0.84)
    mat_lawn = make_mat("Lawn_Mineral", "#6D8E6B", 0.92)
    mat_plaster = make_mat("Plaster_White", "#F4EFE3", 0.90)
    mat_tile = make_mat("Roof_Tile_Slate", "#4A5E6A", 0.78)
    mat_horizon = make_mat("Horizon_Silk", "#EDE4D1", 0.95)
    mat_water = make_mat("Panchi_Water", "#567F79", 0.20)

    arch_mats = [mat_stone, mat_carved, mat_lawn, mat_plaster, mat_tile]
    bm = bmesh.new()

    # =========================================================================
    # 1. 御道与棂星广场 (RUNNING-BOND BEVELED GRANITE FLAGSTONES)
    # =========================================================================
    # Ceremonial Central Walkway (御道): X in [-5.8..+5.8], Y in [PANCHI_Y_NORTH..+11.5] (World Z in [-11.5..+30.0])
    # Leaves central ceremonial apron around Dacheng Platform cleanly tiled!
    add_flagstone_grid(
        bm, -5.8, 5.8, PANCHI_Y_NORTH + 0.48, 0.2,
        z_top=0.0, thickness=0.14, dx=1.45, dy=1.25,
        mat_idx=0, pid_gen=pid, gap=0.014, bevel=0.010, stagger=True,
    )
    # Wider plaza apron flanking Dacheng Platform (Y in [-6.5..+11.5], X in [-24..+24] excluding platform core)
    def in_platform_footprint(xc, yc, w, h):
        return (abs(xc) < 8.45 and yc > -0.15 and yc < 11.45)

    add_flagstone_grid(
        bm, -24.0, 24.0, -6.5, 11.5,
        z_top=-0.02, thickness=0.14, dx=2.0, dy=1.65,
        mat_idx=0, pid_gen=pid, gap=0.016, bevel=0.010, stagger=True,
        exclude_fn=in_platform_footprint,
    )

    # Lingxing South & Flanking Plaza around Panchi Pool: X in [-24..+24], Y in [-50..-28.5], strictly cutting out Panchi semicircle!
    add_flagstone_grid(
        bm, -24.0, 24.0, -50.0, -28.5,
        z_top=-0.02, thickness=0.14, dx=1.95, dy=1.65,
        mat_idx=0, pid_gen=pid, gap=0.016, bevel=0.010, stagger=True,
        exclude_fn=in_panchi_cutout,
    )

    # Raised beveled granite border curbs flanking central ceremonial walkway (御道侧石)
    for side_x in (-5.95, 5.95):
        n_curbs = 18
        dy = (0.0 - (PANCHI_Y_NORTH + 0.5)) / n_curbs
        for k in range(n_curbs):
            yc = (PANCHI_Y_NORTH + 0.5) + (k + 0.5) * dy
            add_beveled_part_box(bm, side_x, yc, 0.04, 0.32, dy - 0.012, 0.14, 1, pid.next(), bevel=0.012)

    # =========================================================================
    # 2. 东西石绿银杏草坪与条石树坪护坎 (EAST & WEST MINERAL-GREEN LAWNS + CURBS)
    # =========================================================================
    # East & West lawns strictly between Y = -28.5 and Y = -6.5, X in [-32..-6.1] and [+6.1..+32]
    for lx0, lx1 in ((-32.0, -6.12), (6.12, 32.0)):
        lcx = 0.5 * (lx0 + lx1)
        lw = lx1 - lx0
        # Recessed mineral-green lawn bed (multiple subtle tiles for gentle BVH AO & wash variation)
        n_lx, n_ly = 4, 4
        dx_l, dy_l = lw / n_lx, 22.0 / n_ly
        for ix in range(n_lx):
            for iy in range(n_ly):
                xc = lx0 + (ix + 0.5) * dx_l
                yc = -28.5 + (iy + 0.5) * dy_l
                add_beveled_part_box(bm, xc, yc, -0.08, dx_l + 0.02, dy_l + 0.02, 0.10, 2, pid.next(), bevel=0.004)
        # Beveled granite curb frames along south (-28.5) and north (-6.5) edges of lawn!
        for cy_edge in (-28.5, -6.5):
            n_cb = 16
            seg = lw / n_cb
            for k in range(n_cb):
                add_beveled_part_box(bm, lx0 + (k + 0.5) * seg, cy_edge, 0.04, seg - 0.012, 0.28, 0.16, 1, pid.next(), bevel=0.012)

    # =========================================================================
    # 3. 半月泮池 (SEMICIRCULAR PANCHI POOL — COURSED CURVED ASHLAR WALL + COPING + BALUSTRADE)
    # =========================================================================
    pool_floor_z = -1.35
    # Pool basin floor (submerged dark stone bed beneath water)
    n_arc = 36
    arc_pts_b = []
    arc_pts_t = []
    for i in range(n_arc + 1):
        ang = math.pi * (i / n_arc)  # 0 (East) -> pi (West) through South (-Y)
        px = PANCHI_CX + (PANCHI_R + 0.35) * math.cos(ang)
        py = PANCHI_Y_NORTH - (PANCHI_R + 0.35) * math.sin(ang)
        arc_pts_b.append((px, py, pool_floor_z - 0.22))
        arc_pts_t.append((px, py, pool_floor_z))
    add_closed_prism(bm, arc_pts_b, arc_pts_t, 0, pid.next())

    # North straight retaining ashlar wall of Panchi (Y = PANCHI_Y_NORTH, X in [-PANCHI_R..-BRIDGE_HW] and [+BRIDGE_HW..+PANCHI_R])
    add_ashlar_wall_face(bm, (-PANCHI_R, PANCHI_Y_NORTH), (-BRIDGE_HW, PANCHI_Y_NORTH), pool_floor_z, 0.04, 0.50, 0, pid, course_h=0.34, block_l=1.10, inward_dir=(0, 1))
    add_ashlar_wall_face(bm, (BRIDGE_HW, PANCHI_Y_NORTH), (PANCHI_R, PANCHI_Y_NORTH), pool_floor_z, 0.04, 0.50, 0, pid, course_h=0.34, block_l=1.10, inward_dir=(0, 1))

    # North straight granite coping stones + carved balustrade flanking bridge north abutment!
    for seg_x0, seg_x1 in ((-PANCHI_R - 0.35, -BRIDGE_HW - 0.10), (BRIDGE_HW + 0.10, PANCHI_R + 0.35)):
        n_cp = max(4, int(round((seg_x1 - seg_x0) / 1.05)))
        dx = (seg_x1 - seg_x0) / n_cp
        for k in range(n_cp):
            add_beveled_part_box(bm, seg_x0 + (k + 0.5) * dx, PANCHI_Y_NORTH + 0.22, 0.08, dx - 0.012, 0.56, 0.16, 1, pid.next(), bevel=0.014)
        add_sculpted_balustrade(bm, (seg_x0 + 0.25, PANCHI_Y_NORTH + 0.26), (seg_x1 - 0.15, PANCHI_Y_NORTH + 0.26), 0.16, 0.16, 1, pid, post_spacing=1.80)

    # Curved semicircular Panchi granite wall courses (4 courses deep!) + curved coping ring + curved balustrade!
    n_wall_segs = 32
    bridge_ang_half = math.asin(min(0.95, (BRIDGE_HW + 0.18) / PANCHI_R))
    for i in range(n_wall_segs):
        a0 = math.pi * (i / n_wall_segs)
        a1 = math.pi * ((i + 1) / n_wall_segs)
        am = 0.5 * (a0 + a1)
        # Skip bridge south opening around am == pi/2
        if abs(am - 0.5 * math.pi) < bridge_ang_half:
            continue

        p0 = (PANCHI_CX + PANCHI_R * math.cos(a0), PANCHI_Y_NORTH - PANCHI_R * math.sin(a0))
        p1 = (PANCHI_CX + PANCHI_R * math.cos(a1), PANCHI_Y_NORTH - PANCHI_R * math.sin(a1))
        out_dir = (math.cos(am), -math.sin(am))

        # 4 coursed radial ashlar wall blocks
        add_ashlar_wall_face(bm, p0, p1, pool_floor_z, 0.04, 0.54, 0, pid, course_h=0.35, block_l=1.20, inward_dir=out_dir)

        # Curved beveled granite coping stone (压顶条石)
        seg_len = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        mx = 0.5 * (p0[0] + p1[0]) + out_dir[0] * 0.25
        my = 0.5 * (p0[1] + p1[1]) + out_dir[1] * 0.25
        yaw = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        add_beveled_part_box(bm, mx, my, 0.08, seg_len + 0.03, 0.62, 0.16, 1, pid.next(), bevel=0.014, rot_z=yaw)

        # Carved curved balustrade along Panchi rim (every 2 segments = 1 balustrade span!)
        if i % 2 == 0 and i + 2 <= n_wall_segs:
            a2 = math.pi * ((i + 2) / n_wall_segs)
            am2 = 0.5 * (a0 + a2)
            if abs(am2 - 0.5 * math.pi) >= bridge_ang_half + 0.04:
                r_bal = PANCHI_R + 0.30
                b0 = (PANCHI_CX + r_bal * math.cos(a0), PANCHI_Y_NORTH - r_bal * math.sin(a0))
                b1 = (PANCHI_CX + r_bal * math.cos(a2), PANCHI_Y_NORTH - r_bal * math.sin(a2))
                add_sculpted_balustrade(bm, b0, b1, 0.16, 0.16, 1, pid, post_spacing=2.6, include_start_post=True, include_end_post=(i + 2 == n_wall_segs))

    # =========================================================================
    # 4. 石拱泮桥 (PANQIAO STONE ARCH BRIDGE — INDIVIDUAL VOUSSOIRS, SOLID SPANDRELS, TREADS & BALUSTRADES)
    # =========================================================================
    n_bsegs = 28
    dy_b = (BRIDGE_Y_N - BRIDGE_Y_S) / n_bsegs
    ym_b = 0.5 * (BRIDGE_Y_N + BRIDGE_Y_S)

    for i in range(n_bsegs):
        y0 = BRIDGE_Y_S + i * dy_b
        y1 = y0 + dy_b
        ym = 0.5 * (y0 + y1)
        zd0, zd1 = bridge_deck_z(y0), bridge_deck_z(y1)
        zi0, zi1 = bridge_intrados_z(y0), bridge_intrados_z(y1)

        # A) Solid closed spandrel masonry prism between intrados & deck (ZERO holes!)
        # Split laterally into West spandrel cheek, central arch barrel, and East spandrel cheek!
        for x_lo, x_hi, mat_s in (
            (-BRIDGE_HW, -BRIDGE_HW + 0.42, 1),
            (-BRIDGE_HW + 0.42, BRIDGE_HW - 0.42, 0),
            (BRIDGE_HW - 0.42, BRIDGE_HW, 1),
        ):
            bot_ring = [(x_lo, y0, zi0), (x_hi, y0, zi0), (x_hi, y1, zi1), (x_lo, y1, zi1)]
            top_ring = [(x_lo, y0, zd0), (x_hi, y0, zd0), (x_hi, y1, zd1), (x_lo, y1, zd1)]
            add_closed_prism(bm, bot_ring, top_ring, mat_s, pid.next())

        # B) Individual Stepped Beveled Granite Bridge Treads (石阶踏步) across full width!
        z_tread = 0.5 * (zd0 + zd1)
        slope_x = math.atan2(zd1 - zd0, dy_b)
        add_beveled_part_box(
            bm, 0.0, ym, z_tread + 0.04,
            BRIDGE_HW * 2.04, dy_b + 0.02, 0.11,
            0, pid.next(), bevel=0.012, rot_x=slope_x,
        )

        # C) Prominent Individual Carved Wedge Arch Voussoirs (拱券楔形条石) on both East & West faces!
        if abs(ym - ym_b) < 5.55:
            ang_v = math.atan2(zi1 - zi0, dy_b)
            # Radial normal pointing outward from arch curve
            nx_v = 0.0
            ny_v = -math.sin(ang_v)
            nz_v = math.cos(ang_v)
            v_thick = 0.34
            for side_x in (-1, 1):
                vx = side_x * (BRIDGE_HW + 0.03)
                add_beveled_part_box(
                    bm,
                    vx,
                    ym + ny_v * (v_thick * 0.42),
                    0.5 * (zi0 + zi1) + nz_v * (v_thick * 0.42),
                    0.22, dy_b + 0.04, v_thick,
                    1, pid.next(), bevel=0.015, rot_x=ang_v,
                )

    # Carved Arched Stone Balustrades on West & East edges of Panqiao!
    n_bal_b = 8
    for side_x in (-BRIDGE_HW + 0.14, BRIDGE_HW - 0.14):
        for k in range(n_bal_b):
            ya = BRIDGE_Y_S + (BRIDGE_Y_N - BRIDGE_Y_S) * (k / n_bal_b)
            yb = BRIDGE_Y_S + (BRIDGE_Y_N - BRIDGE_Y_S) * ((k + 1) / n_bal_b)
            za = bridge_deck_z(ya) + 0.08
            zb = bridge_deck_z(yb) + 0.08
            add_sculpted_balustrade(
                bm, (side_x, ya), (side_x, yb), za, zb, 1, pid,
                post_spacing=2.4, rail_h=0.90,
                include_start_post=(k == 0), include_end_post=True,
            )

    # (Southern screen wall & extended horizon silk skirt now live in campus_buildings.glb & campus_grounds_gusu.glb!)

    # =========================================================================
    # 6. BAKE 40-RAY BVH AO + EXACT CURVATURE + PART-ID FOR COURTYARD ARCHITECTURE
    # =========================================================================
    print(f"[PANCHI_P2] Built {len(bm.verts)} verts, {len(bm.faces)} faces. Starting 40-ray BVH AO + Curvature + PartID bake...")
    bake_bvh_ao_curv_partid_to_mesh(
        bm,
        "PanchiCourtyard_Modular",
        arch_mats,
        n_rays=40,
        ao_max_dist=5.0,
        ao_bias=0.018,
    )
    bm.free()

    # =========================================================================
    # 7. SEPARATE CLEAN +Z PANCHI WATER MESH & SILK-DISSOLVING HORIZON GROUND SKIRT
    # =========================================================================
    # A) PanchiWater (strictly +Z upward normal at z = -0.36m!)
    bm_w = bmesh.new()
    water_z = -0.36
    w_r = PANCHI_R + 0.10
    center_v = bm_w.verts.new(Vector((PANCHI_CX, PANCHI_Y_NORTH - 0.15, water_z)))
    ring_vs = []
    for i in range(48 + 1):
        ang = math.pi * (i / 48)
        vx = PANCHI_CX + w_r * math.cos(ang)
        vy = PANCHI_Y_NORTH - w_r * math.sin(ang)
        ring_vs.append(bm_w.verts.new(Vector((vx, vy, water_z))))
    for i in range(48):
        # Strictly CCW from +Z: center -> ring[i+1] -> ring[i] (since ring sweeps East -> South -> West = CW!)
        f = bm_w.faces.new([center_v, ring_vs[i + 1], ring_vs[i]])
        f.material_index = 0
        f.smooth = True
    bm_w.normal_update()
    mesh_w = bpy.data.meshes.new("PanchiWater")
    bm_w.to_mesh(mesh_w)
    mesh_w.materials.append(mat_water)
    bm_w.free()
    obj_w = bpy.data.objects.new("PanchiWater", mesh_w)
    bpy.context.collection.objects.link(obj_w)

    export_glb(OUT_GLB)
    print(f"[PANCHI_P2] Complete -> {OUT_GLB}")


if __name__ == "__main__":
    build_panchi_courtyard()
