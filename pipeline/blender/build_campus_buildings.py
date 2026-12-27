"""
Blender 4.2.9 LTS Headless Builder (Package P5 — Full Campus Architecture derived strictly from GIS Truth):
Exports: d:\平江实验学校\public\assets\models\campus_buildings.glb
-----------------------------------------------------------------------------------------------
Builds ALL 13 remaining GIS campus buildings + historic courtyard landmarks in unified Xiangshan-bang
Suzhou Jiangnan style (granite plinths, whitewashed plaster, stepped Matou gable firewalls, chestnut
multi-pane windows, pitched azurite-slate roofs with eaves & lime ridges):
  1. 平江书院 (east_pingjiang_academy)
  2. 东区三层教学楼 (east_teaching_building_target_3f — L-wing with physical 2F open corridor/window apertures for P6!)
  3. 东区中北/北翼教学楼, 东北综合楼, 北侧中轴教学楼, 西北教学楼, 西北跑道旁附属房
  4. 长元学斋北/西/南三翼 (changyuan_xuezai_north/west/south)
  5. 南校门东西门房 + 棂星门三间石牌坊 (South Gate)
  6. 风雨连廊 (covered_corridor), 「長洲縣學」花岗岩照壁, 长元县学古碑群 (4 steles), 复古绿色银杏时光邮筒
- Bakes 24-ray BVH raytraced AO + exact dihedral curvature + per-part PartID into linear COLOR_0!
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
    bake_bvh_ao_curv_partid_to_mesh,
    export_glb,
)

GIS_PATH = r"d:\平江实验学校\data\osm_pingjiang_gis.json"
OUT_GLB = r"d:\平江实验学校\public\assets\models\campus_buildings.glb"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)

with open(GIS_PATH, "r", encoding="utf-8") as f:
    GIS = json.load(f)


def decompose_axis_aligned_poly_to_rects(poly_campus_m):
    """
    Decomposes an axis-aligned GIS polygon (in campus [x, z] coords) into clean non-overlapping
    rectangles in Blender coordinates (x_min, x_max, y_min, y_max) where Blender Y = -campus_z.
    """
    pts = [(p[0], -p[1]) for p in poly_campus_m[:-1]] if poly_campus_m[0] == poly_campus_m[-1] else [(p[0], -p[1]) for p in poly_campus_m]
    xs = sorted(set(round(p[0], 3) for p in pts))
    ys = sorted(set(round(p[1], 3) for p in pts))

    def point_in_poly(px, py):
        inside = False
        n = len(pts)
        for i in range(n):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % n]
            if ((y1 > py) != (y2 > py)) and (px < (x2 - x1) * (py - y1) / (y2 - y1 + 1e-12) + x1):
                inside = not inside
        return inside

    # Build grid of occupied cells
    nx, ny = len(xs) - 1, len(ys) - 1
    occ = [[False] * ny for _ in range(nx)]
    for i in range(nx):
        for j in range(ny):
            mx = 0.5 * (xs[i] + xs[i + 1])
            my = 0.5 * (ys[j] + ys[j + 1])
            occ[i][j] = point_in_poly(mx, my)

    # Greedily merge horizontal strips first, then vertical strips!
    rects = []
    for j in range(ny):
        i = 0
        while i < nx:
            if not occ[i][j]:
                i += 1
                continue
            i_end = i
            while i_end + 1 < nx and occ[i_end + 1][j]:
                i_end += 1
            # Extend upward across identical horizontal span
            j_end = j
            while j_end + 1 < ny and all(occ[k][j_end + 1] for k in range(i, i_end + 1)):
                j_end += 1
            for jj in range(j, j_end + 1):
                for kk in range(i, i_end + 1):
                    occ[kk][jj] = False
            rects.append((xs[i], xs[i_end + 1], ys[j], ys[j_end + 1]))
            i = i_end + 1
    return rects


def add_pitched_suzhou_roof(bm, x0, x1, y0, y1, z_eave, z_ridge, mat_tile, mat_soffit, mat_ridge, mat_plaster, pid, overhang=0.85, add_matou=True):
    """Builds a crisp Suzhou pitched azurite-slate roof with eaves, ridge coping, and stepped Matou gable walls."""
    w = x1 - x0
    d = y1 - y0
    cx = 0.5 * (x0 + x1)
    cy = 0.5 * (y0 + y1)
    long_x = (w >= d)
    thick = Vector((0.0, 0.0, -0.14))

    if long_x:
        xa, xb = x0 - overhang * 0.65, x1 + overhang * 0.65
        ya, yb = y0 - overhang, y1 + overhang
        # South slope (ya -> cy) & North slope (yb -> cy)
        p_sw, p_se = Vector((xa, ya, z_eave)), Vector((xb, ya, z_eave))
        p_nw, p_ne = Vector((xa, yb, z_eave)), Vector((xb, yb, z_eave))
        p_rw, p_re = Vector((xa, cy, z_ridge)), Vector((xb, cy, z_ridge))
        pid_s, pid_n = pid.next(), pid.next()
        add_oriented_quad(bm, p_sw, p_se, p_re, p_rw, Vector((0.0, -0.45, 0.88)), mat_tile, pid_s, smooth=False)
        add_oriented_quad(bm, p_sw + thick, p_se + thick, p_re + thick, p_rw + thick, Vector((0.0, 0.45, -0.88)), mat_soffit, pid.next(), smooth=False)
        add_oriented_quad(bm, p_nw, p_ne, p_re, p_rw, Vector((0.0, 0.45, 0.88)), mat_tile, pid_n, smooth=False)
        add_oriented_quad(bm, p_nw + thick, p_ne + thick, p_re + thick, p_rw + thick, Vector((0.0, -0.45, -0.88)), mat_soffit, pid.next(), smooth=False)

        # Subtle 3D roof rib accents along roof span (every ~2.4m for classic Wu School linework!)
        n_ribs = max(4, int(round((xb - xa) / 2.2)))
        for k in range(1, n_ribs):
            rx = xa + (xb - xa) * (k / n_ribs)
            for sy, y_e in ((-1, ya), (1, yb)):
                p0 = Vector((rx, y_e, z_eave + 0.05))
                p1 = Vector((rx, cy, z_ridge + 0.04))
                mid = 0.5 * (p0 + p1)
                dv = p1 - p0
                ang = math.atan2(dv.z, dv.y)
                add_beveled_part_box(bm, mid.x, mid.y, mid.z, 0.09, dv.length, 0.09, mat_tile, pid.next(), bevel=0.01, rot_x=ang)

        # Main lime-plaster roof ridge (正脊) + upturned ends
        add_beveled_part_box(bm, cx, cy, z_ridge + 0.18, (xb - xa) + 0.1, 0.34, 0.38, mat_ridge, pid.next(), bevel=0.02)
        # Gable triangles (山墙) + stepped Suzhou Matou firewall caps (马头墙)
        for sx, gx in ((-1, x0), (1, x1)):
            # Gable infill wall
            add_oriented_quad(
                bm,
                Vector((gx, y0, z_eave - 0.15)),
                Vector((gx, y1, z_eave - 0.15)),
                Vector((gx, cy + 0.15, z_ridge)),
                Vector((gx, cy - 0.15, z_ridge)),
                Vector((float(sx), 0.0, 0.0)),
                mat_plaster, pid.next(),
            )
            if add_matou:
                # 3-step Suzhou horse-head firewall profile crowning the gable!
                for step_i, (frac_d, dz_step) in enumerate(((1.0, 0.42), (0.68, 0.95), (0.34, 1.48))):
                    sw_y = d * frac_d
                    hz = z_eave + (z_ridge - z_eave) * (1.0 - frac_d * 0.72) + 0.35
                    add_beveled_part_box(bm, gx + sx * 0.08, cy, hz, 0.34, sw_y, 0.55, mat_plaster, pid.next(), bevel=0.014)
                    add_beveled_part_box(bm, gx + sx * 0.08, cy, hz + 0.32, 0.52, sw_y + 0.24, 0.14, mat_tile, pid.next(), bevel=0.014)
    else:
        xa, xb = x0 - overhang, x1 + overhang
        ya, yb = y0 - overhang * 0.65, y1 + overhang * 0.65
        p_ws, p_wn = Vector((xa, ya, z_eave)), Vector((xa, yb, z_eave))
        p_es, p_en = Vector((xb, ya, z_eave)), Vector((xb, yb, z_eave))
        p_rs, p_rn = Vector((cx, ya, z_ridge)), Vector((cx, yb, z_ridge))
        add_oriented_quad(bm, p_ws, p_wn, p_rn, p_rs, Vector((-0.45, 0.0, 0.88)), mat_tile, pid.next(), smooth=False)
        add_oriented_quad(bm, p_ws + thick, p_wn + thick, p_rn + thick, p_rs + thick, Vector((0.45, 0.0, -0.88)), mat_soffit, pid.next(), smooth=False)
        add_oriented_quad(bm, p_es, p_en, p_rn, p_rs, Vector((0.45, 0.0, 0.88)), mat_tile, pid.next(), smooth=False)
        add_oriented_quad(bm, p_es + thick, p_en + thick, p_rn + thick, p_rs + thick, Vector((-0.45, 0.0, -0.88)), mat_soffit, pid.next(), smooth=False)
        add_beveled_part_box(bm, cx, cy, z_ridge + 0.18, 0.34, (yb - ya) + 0.1, 0.38, mat_ridge, pid.next(), bevel=0.02)
        for sy, gy in ((-1, y0), (1, y1)):
            add_oriented_quad(
                bm,
                Vector((x0, gy, z_eave - 0.15)),
                Vector((x1, gy, z_eave - 0.15)),
                Vector((cx + 0.15, gy, z_ridge)),
                Vector((cx - 0.15, gy, z_ridge)),
                Vector((0.0, float(sy), 0.0)),
                mat_plaster, pid.next(),
            )
            if add_matou:
                for frac_w in (1.0, 0.64, 0.32):
                    sw_x = w * frac_w
                    hz = z_eave + (z_ridge - z_eave) * (1.0 - frac_w * 0.72) + 0.35
                    add_beveled_part_box(bm, cx, gy + sy * 0.08, hz, sw_x, 0.34, 0.55, mat_plaster, pid.next(), bevel=0.014)
                    add_beveled_part_box(bm, cx, gy + sy * 0.08, hz + 0.32, sw_x + 0.24, 0.52, 0.14, mat_tile, pid.next(), bevel=0.014)


def add_suzhou_building_wing(bm, x0, x1, y0, y1, stories, z_eave, z_ridge, mats, pid, skip_2f_zone=None):
    """
    Builds a refined Suzhou Jiangnan educational building wing with:
    - Granite plinth base (勒脚)
    - Whitewashed plaster wall tiers + horizontal wooden stringcourses (腰线)
    - Recessed chestnut-framed Suzhou window bands along long facades
    - Stepped Matou gable firewalls & pitched azurite-slate roof
    If skip_2f_zone is provided (for east_teaching_building_target_3f!), leaves 2F open so P6's
    detailed 2F interior + open corridor + sunlit classroom windows plug in cleanly without Z-fighting!
    """
    mat_stone, mat_plaster, mat_wood, mat_tile, mat_ridge, mat_glass = mats
    cx, cy = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
    w, d = x1 - x0, y1 - y0
    plinth_h = 0.55

    # 1) Granite base plinth
    add_beveled_part_box(bm, cx, cy, plinth_h * 0.5, w + 0.24, d + 0.24, plinth_h, mat_stone, pid.next(), bevel=0.016)

    # 2) Story-by-story plaster body + window mullions
    n_floors = max(1, int(stories))
    fh = (z_eave - plinth_h) / n_floors
    for fl in range(n_floors):
        zb = plinth_h + fl * fh
        zt = zb + fh
        zc = 0.5 * (zb + zt)

        # If this is the Target 3F Teaching Building's 2F (fl == 1), build ONLY structural perimeter corner columns & floor slabs
        # so P6's detailed 2F interior (stairwell, corridor, office, classroom) has crisp real open windows & zero occlusion!
        if skip_2f_zone is not None and fl == 1:
            # 2F floor slab & 3F underside ceiling slab (continuous structural diaphragm)
            add_beveled_part_box(bm, cx, cy, zb + 0.09, w + 0.08, d + 0.08, 0.18, mat_stone, pid.next(), bevel=0.012)
            add_beveled_part_box(bm, cx, cy, zt - 0.09, w + 0.08, d + 0.08, 0.18, mat_stone, pid.next(), bevel=0.012)
            # East end solid wing (east of target classroom, X > 47.4) stays closed plaster+windows!
            if x1 > 48.0 and x0 < 47.4:
                ex0 = 47.2
                ew = x1 - ex0
                ecx = 0.5 * (ex0 + x1)
                add_beveled_part_box(bm, ecx, cy, zc, ew, d, fh - 0.22, mat_plaster, pid.next(), bevel=0.012)
                # Windows on east closed bays
                n_w = max(2, int(round(ew / 3.4)))
                for k in range(n_w):
                    wx = ex0 + (k + 0.5) * (ew / n_w)
                    for sy, wy in ((-1, y0), (1, y1)):
                        add_beveled_part_box(bm, wx, wy + sy * 0.03, zc + 0.12, 1.95, 0.14, fh * 0.52, mat_wood, pid.next(), bevel=0.010)
                        add_beveled_part_box(bm, wx, wy + sy * 0.06, zc + 0.12, 1.72, 0.08, fh * 0.44, mat_glass, pid.next(), bevel=0.006)
            continue

        # Standard closed Suzhou plaster story
        add_beveled_part_box(bm, cx, cy, zc, w, d, fh - 0.04, mat_plaster, pid.next(), bevel=0.014)
        # Subtle horizontal timber/stone stringcourse molding at each floor line
        if fl > 0:
            add_beveled_part_box(bm, cx, cy, zb + 0.04, w + 0.22, d + 0.22, 0.16, mat_stone, pid.next(), bevel=0.012)

        # Suzhou timber-framed window bays along long facades!
        if w >= d:
            n_win = max(2, int(round((w - 2.0) / 3.4)))
            step_x = (w - 1.8) / n_win
            for k in range(n_win):
                wx = x0 + 0.9 + (k + 0.5) * step_x
                win_w = min(2.05, step_x * 0.62)
                for sy, wy in ((-1, y0), (1, y1)):
                    add_beveled_part_box(bm, wx, wy + sy * 0.03, zc + 0.10, win_w, 0.14, fh * 0.54, mat_wood, pid.next(), bevel=0.010)
                    add_beveled_part_box(bm, wx, wy + sy * 0.07, zc + 0.10, win_w - 0.22, 0.08, fh * 0.45, mat_glass, pid.next(), bevel=0.006)
                    # Center mullion bar
                    add_beveled_part_box(bm, wx, wy + sy * 0.10, zc + 0.10, 0.07, 0.06, fh * 0.45, mat_wood, pid.next(), bevel=0.004)
        else:
            n_win = max(2, int(round((d - 2.0) / 3.4)))
            step_y = (d - 1.8) / n_win
            for k in range(n_win):
                wy = y0 + 0.9 + (k + 0.5) * step_y
                win_d = min(2.05, step_y * 0.62)
                for sx, wx in ((-1, x0), (1, x1)):
                    add_beveled_part_box(bm, wx + sx * 0.03, wy, zc + 0.10, 0.14, win_d, fh * 0.54, mat_wood, pid.next(), bevel=0.010)
                    add_beveled_part_box(bm, wx + sx * 0.07, wy, zc + 0.10, 0.08, win_d - 0.22, fh * 0.45, mat_glass, pid.next(), bevel=0.006)

    # 3) Sweeping pitched Suzhou slate roof + Matou gable firewalls
    add_pitched_suzhou_roof(bm, x0, x1, y0, y1, z_eave, z_ridge, mat_tile, mat_wood, mat_ridge, mat_plaster, pid, overhang=0.82, add_matou=True)


def build_campus_buildings():
    clear_scene()
    pid = PartIdGen(seed=1201)

    mat_stone = make_mat("Stone_Ashlar", "#EAE2D2", 0.86)
    mat_carved = make_mat("Stone_Carved", "#E5DCC9", 0.84)
    mat_plaster = make_mat("Plaster_White", "#F4EFE3", 0.90)
    mat_wood = make_mat("Timber_Chestnut", "#7E4838", 0.72)
    mat_vermilion = make_mat("Timber_Vermilion", "#A23B2A", 0.68)
    mat_tile = make_mat("Roof_Tile_Slate", "#4A5E6A", 0.78)
    mat_ridge = make_mat("Roof_Ridge_Stone", "#D6CEC0", 0.82)
    mat_glass = make_mat("Window_Glass_Ink", "#546772", 0.35)
    mat_postbox = make_mat("Postbox_Emerald", "#3B6B52", 0.62)

    materials = [mat_stone, mat_carved, mat_plaster, mat_wood, mat_vermilion, mat_tile, mat_ridge, mat_glass, mat_postbox]
    # Tuple indices for helper
    wing_mats = (0, 2, 3, 5, 6, 7)

    bm = bmesh.new()

    # =========================================================================
    # 1. ALL 13 REMAINING GIS CAMPUS BUILDINGS (100% DERIVED FROM osm_pingjiang_gis.json)
    # =========================================================================
    for b in GIS["campusBuildings"]:
        bid = b["id"]
        if bid in ("dacheng_hall", "dacheng_platform"):
            continue
        stories = b.get("stories", 2)
        z_eave = b.get("eaveHeight_m", stories * 3.5 + 0.5)
        z_ridge = b.get("ridgeHeight_m", z_eave + 2.6)
        rects = decompose_axis_aligned_poly_to_rects(b["polygon_campus_m"])
        is_target_3f = (bid == "east_teaching_building_target_3f")
        for (x0, x1, y0, y1) in rects:
            add_suzhou_building_wing(
                bm, x0, x1, y0, y1, stories, z_eave, z_ridge, wing_mats, pid,
                skip_2f_zone=b.get("interior_2f_topology") if is_target_3f else None,
            )

    # =========================================================================
    # 2. 棂星门三间石牌坊 (LINGXING MEMORIAL ARCHWAY AT SOUTH GATE, Z = +63.5m -> Blender Y = -63.5)
    # =========================================================================
    gy = -63.5
    # 4 carved Jinshan granite pillars + stone drum plinths + 3-bay carved crossbeams + 3 upturned slate-tile pavilion caps!
    pillar_xs = (-5.6, -2.2, 2.2, 5.6)
    for i, px in enumerate(pillar_xs):
        h_p = 6.2 if abs(px) < 3.0 else 5.1
        # Drum boulder guard stones (抱鼓石)
        add_beveled_part_box(bm, px, gy, 0.42, 0.72, 1.15, 0.84, 1, pid.next(), bevel=0.025)
        # Tall square granite shaft
        add_beveled_part_box(bm, px, gy, h_p * 0.5, 0.46, 0.46, h_p, 1, pid.next(), bevel=0.018)
        # Lotus cloud finial on top
        add_part_cylinder(bm, px, gy, h_p, h_p + 0.48, 0.16, 0.05, 8, 1, pid.next(), smooth=True)
    # Carved granite lintel beams & central 「棂星门」 tablet block
    add_beveled_part_box(bm, 0.0, gy, 4.65, 4.4, 0.42, 0.52, 1, pid.next(), bevel=0.016)
    add_beveled_part_box(bm, 0.0, gy, 5.55, 4.4, 0.36, 0.68, 4, pid.next(), bevel=0.016)
    for sx in (-3.9, 3.9):
        add_beveled_part_box(bm, sx, gy, 3.95, 3.4, 0.36, 0.44, 1, pid.next(), bevel=0.014)
    # 3 tiered upturned slate pavilion roofs crowning Lingxing Archway!
    add_pitched_suzhou_roof(bm, -2.7, 2.7, gy - 0.85, gy + 0.85, 6.05, 7.25, 5, 3, 6, 2, pid, overhang=0.45, add_matou=False)
    for sx in (-3.9, 3.9):
        add_pitched_suzhou_roof(bm, sx - 1.95, sx + 1.95, gy - 0.70, gy + 0.70, 4.95, 5.85, 5, 3, 6, 2, pid, overhang=0.35, add_matou=False)

    # =========================================================================
    # 3. 「長洲縣學」花岗岩照壁 (GRANITE SCREEN WALL AT Z = +54.6m -> Blender Y = -54.6)
    # =========================================================================
    sw_c = GIS["campusFeatures"]["changzhou_screen_wall"]["center_campus_m"]
    sw_x, sw_y = sw_c[0], -sw_c[1]
    # Stepped carved granite Xumi base + coursed ashlar screen body + slate tile saddle roof
    add_beveled_part_box(bm, sw_x, sw_y, 0.32, 11.2, 1.35, 0.64, 1, pid.next(), bevel=0.018)
    add_beveled_part_box(bm, sw_x, sw_y, 1.85, 10.6, 0.82, 2.45, 0, pid.next(), bevel=0.018)
    # Carved center stone plaque recess
    add_beveled_part_box(bm, sw_x, sw_y - 0.42, 1.92, 6.2, 0.14, 1.48, 1, pid.next(), bevel=0.016)
    add_pitched_suzhou_roof(bm, sw_x - 5.4, sw_x + 5.4, sw_y - 0.55, sw_y + 0.55, 3.08, 3.92, 5, 3, 6, 2, pid, overhang=0.38, add_matou=False)

    # =========================================================================
    # 4. 风雨连廊 (2021 COVERED TIMBER CORRIDOR — GIS POLYLINE)
    # =========================================================================
    corr_pts = [(p[0], -p[1]) for p in GIS["campusFeatures"]["covered_corridor"]["polyline_campus_m"]]
    corr_w = 2.95
    corr_h = 3.15
    for i in range(len(corr_pts) - 1):
        p0 = Vector((corr_pts[i][0], corr_pts[i][1], 0.0))
        p1 = Vector((corr_pts[i + 1][0], corr_pts[i + 1][1], 0.0))
        diff = p1 - p0
        L = diff.length
        if L < 0.5:
            continue
        u = diff / L
        perp = Vector((-u.y, u.x, 0.0))
        yaw = math.atan2(u.y, u.x)
        mid = 0.5 * (p0 + p1)

        # Stone walkway base slab
        add_beveled_part_box(bm, mid.x, mid.y, 0.08, L + 0.2, corr_w + 0.4, 0.16, 0, pid.next(), bevel=0.014, rot_z=yaw)
        # Paired chestnut columns every ~3.4m + wooden sit-rail benches (美人靠)
        n_bays = max(2, int(round(L / 3.4)))
        for k in range(n_bays + 1):
            t = k / n_bays
            cp = p0 + diff * t
            for side in (-1, 1):
                cpos = cp + perp * (side * (corr_w * 0.45))
                add_beveled_part_box(bm, cpos.x, cpos.y, 0.24, 0.30, 0.30, 0.20, 1, pid.next(), bevel=0.010, rot_z=yaw)
                add_part_cylinder(bm, cpos.x, cpos.y, 0.32, corr_h, 0.11, 0.10, 10, 3, pid.next(), smooth=True)
        # Longitudinal top tie beams & double-pitched slate canopy roof!
        for side in (-1, 1):
            bp = mid + perp * (side * (corr_w * 0.45))
            add_beveled_part_box(bm, bp.x, bp.y, corr_h - 0.12, L + 0.2, 0.18, 0.22, 3, pid.next(), bevel=0.010, rot_z=yaw)
            # Pitched roof slope half
            sp = mid + perp * (side * (corr_w * 0.35))
            add_beveled_part_box(bm, sp.x, sp.y, corr_h + 0.34, L + 0.6, corr_w * 0.72, 0.14, 5, pid.next(), bevel=0.012, rot_z=yaw, rot_x=side * 0.36)
        # Ridge beam
        add_beveled_part_box(bm, mid.x, mid.y, corr_h + 0.72, L + 0.65, 0.22, 0.22, 6, pid.next(), bevel=0.014, rot_z=yaw)

    # =========================================================================
    # 5. 长元县学古碑群 (4 CARVED HISTORIC STELES) & 复古绿色银杏时光邮筒
    # =========================================================================
    for sp in GIS["historicProps"]["changyuan_steles"]["positions_campus_m"]:
        sx, sy = sp[0], -sp[1]
        # Stepped carved Jinshan granite pedestal (龟趺/须弥碑座)
        add_beveled_part_box(bm, sx, sy, 0.22, 1.38, 0.72, 0.44, 1, pid.next(), bevel=0.020)
        add_beveled_part_box(bm, sx, sy, 0.56, 1.12, 0.54, 0.24, 1, pid.next(), bevel=0.016)
        # Tall stele tablet shaft (碑身)
        add_beveled_part_box(bm, sx, sy, 1.72, 0.92, 0.26, 2.10, 0, pid.next(), bevel=0.018)
        # Carved cloud-dragon stele crown (螭首碑额)
        add_beveled_part_box(bm, sx, sy, 2.94, 1.02, 0.34, 0.42, 1, pid.next(), bevel=0.028)

    # 复古绿色银杏时光邮筒 (Vintage Emerald-Green Time Postbox at [16.5, 11.5])
    pb_x, pb_y = GIS["historicProps"]["ginkgo_time_postbox"]["pos_campus_m"][0], -GIS["historicProps"]["ginkgo_time_postbox"]["pos_campus_m"][1]
    add_beveled_part_box(bm, pb_x, pb_y, 0.08, 0.72, 0.72, 0.16, 1, pid.next(), bevel=0.014)
    add_part_cylinder(bm, pb_x, pb_y, 0.16, 1.38, 0.24, 0.22, 16, 8, pid.next(), smooth=True)
    # Domed vintage cap + rain visor collar + letter slot plaque
    add_part_cylinder(bm, pb_x, pb_y, 1.38, 1.48, 0.28, 0.26, 16, 8, pid.next(), smooth=True)
    add_part_cylinder(bm, pb_x, pb_y, 1.48, 1.62, 0.24, 0.06, 16, 8, pid.next(), smooth=True)
    add_beveled_part_box(bm, pb_x - 0.22, pb_y, 1.15, 0.08, 0.26, 0.12, 1, pid.next(), bevel=0.008)

    # =========================================================================
    # 6. BAKE 24-RAY BVH AO + EXACT CURVATURE + PER-PART PartID -> LINEAR COLOR_0
    # =========================================================================
    print(f"[CAMPUS_BLDGS_P5] Built {len(bm.verts)} verts, {len(bm.faces)} faces. Baking 24-ray BVH AO + Curvature...")
    bake_bvh_ao_curv_partid_to_mesh(
        bm,
        "CampusBuildings_Modular",
        materials,
        n_rays=24,
        ao_max_dist=6.5,
        ao_bias=0.022,
    )
    bm.free()

    export_glb(OUT_GLB)
    print(f"[CAMPUS_BLDGS_P5] Complete -> {OUT_GLB}")


if __name__ == "__main__":
    build_campus_buildings()
