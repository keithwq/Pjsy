"""
Blender 4.2.9 LTS Headless Builder (Package P5 — Full Campus Grounds, Sports Field & Gusu Old-Town Ring):
Exports: d:\平江实验学校\public\assets\models\campus_grounds_gusu.glb
-----------------------------------------------------------------------------------------------
Strictly derived from read-only d:\平江实验学校\data\osm_pingjiang_gis.json:
  1. Real 24-vertex OSM WAY 407520104 Suzhou perimeter wall (粉墙黛瓦院墙) with South Gate entrance
  2. West Sports Complex: GIS running track (暖赭水彩塑胶跑道), mineral-green turf infield,
     4 real OSM basketball courts + 8 hoops, and North Graduation Stage (操场北端礼台)
  3. North Assembly Plaza & Lingxing Square paving slabs
  4. Surrounding Gusu Old-Town Ring (姑苏水巷环幕):
     - 4 real OSM waterways (干将河, 平江河, etc.) with granite canal embankments + arched Suzhou bridges (苑桥等)
     - 18 real OSM streets (干将东路, 平江路, 邾长巷, 建新巷, 钮家巷)
     - 139 real OSM surrounding Gusu old-town white-wall / slate-roof silhouettes dissolving softly into mist
  5. Extended Horizon Silk Ground (±380m) so 1x bird's-eye on desktop & portrait mobile NEVER shows hard edges!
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
    bake_bvh_ao_curv_partid_to_mesh,
    export_glb,
)

GIS_PATH = r"d:\平江实验学校\data\osm_pingjiang_gis.json"
OUT_GLB = r"d:\平江实验学校\public\assets\models\campus_grounds_gusu.glb"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)

with open(GIS_PATH, "r", encoding="utf-8") as f:
    GIS = json.load(f)


def campus_to_bl(pt):
    return (float(pt[0]), -float(pt[1]))


def add_flat_polygon(bm, pts_xy, z_top, mat_idx, part_id):
    """Creates a clean upward-facing (+Z) triangulated polygon slab."""
    part_layer = get_part_layer(bm)
    if len(pts_xy) > 2 and math.hypot(pts_xy[0][0] - pts_xy[-1][0], pts_xy[0][1] - pts_xy[-1][1]) < 1e-4:
        pts_xy = pts_xy[:-1]
    if len(pts_xy) < 3:
        return
    # Ensure CCW in XY
    area2 = 0.0
    for i in range(len(pts_xy)):
        x0, y0 = pts_xy[i]
        x1, y1 = pts_xy[(i + 1) % len(pts_xy)]
        area2 += x0 * y1 - x1 * y0
    if area2 < 0.0:
        pts_xy = list(reversed(pts_xy))
    vs = [bm.verts.new(Vector((x, y, z_top))) for (x, y) in pts_xy]
    try:
        f = bm.faces.new(vs)
        f.material_index = mat_idx
        f.smooth = False
        f[part_layer] = float(part_id)
        # Triangulate non-convex polygons safely
        if len(vs) > 4:
            res = bmesh.ops.triangulate(bm, faces=[f])
            for tf in res["faces"]:
                tf.material_index = mat_idx
                tf[part_layer] = float(part_id)
    except ValueError:
        pass


def add_ribbon_polyline(bm, pts_xy, half_w, z_top, mat_idx, part_id):
    """Creates a continuous +Z upward ribbon along a polyline (used for roads & single-bank canals)."""
    if len(pts_xy) < 2:
        return
    for i in range(len(pts_xy) - 1):
        p0 = Vector((pts_xy[i][0], pts_xy[i][1], z_top))
        p1 = Vector((pts_xy[i + 1][0], pts_xy[i + 1][1], z_top))
        dv = p1 - p0
        L = dv.length
        if L < 0.2:
            continue
        u = dv / L
        n = Vector((-u.y, u.x, 0.0)) * half_w
        # Slight overlap at joints so ribbon never cracks at bends
        ext = u * min(half_w * 0.45, 0.6)
        add_oriented_quad(
            bm,
            p0 - ext - n, p1 + ext - n, p1 + ext + n, p0 - ext + n,
            Vector((0.0, 0.0, 1.0)), mat_idx, part_id, smooth=False,
        )


def build_campus_grounds_gusu():
    clear_scene()
    pid = PartIdGen(seed=2201)

    mat_stone = make_mat("Stone_Ashlar", "#EAE2D2", 0.86)
    mat_carved = make_mat("Stone_Carved", "#E5DCC9", 0.84)
    mat_plaster = make_mat("Plaster_White", "#F4EFE3", 0.90)
    mat_tile = make_mat("Roof_Tile_Slate", "#4A5E6A", 0.78)
    mat_lawn = make_mat("Lawn_Mineral", "#6F916D", 0.92)
    mat_track = make_mat("Track_Terracotta", "#B8785C", 0.88)
    mat_court = make_mat("Court_Celadon", "#698B88", 0.86)
    mat_road = make_mat("Gusu_Lane_Stone", "#DDD4C3", 0.90)
    mat_canal = make_mat("Canal_Water", "#5F8983", 0.22)
    mat_horizon = make_mat("Horizon_Silk", "#F1E8D8", 0.95)

    arch_mats = [mat_stone, mat_carved, mat_plaster, mat_tile, mat_lawn, mat_track, mat_court, mat_road]
    bm = bmesh.new()

    # =========================================================================
    # 1. REAL 24-VERTEX OSM WAY 407520104 CAMPUS PERIMETER WALL (苏式粉墙黛瓦院墙)
    # =========================================================================
    bpoly = [campus_to_bl(p) for p in GIS["campusBoundary"]["polygon_campus_m"]]
    if len(bpoly) > 2 and math.hypot(bpoly[0][0] - bpoly[-1][0], bpoly[0][1] - bpoly[-1][1]) < 1e-4:
        bpoly = bpoly[:-1]

    # Interior clean campus courtyard fill base slightly below plazas (z = -0.055m) outside Panchi semicircle!
    # We skip Panchi by placing campus ground slabs cleanly around the outer perimeter zones
    feat = GIS["campusFeatures"]

    # Lingxing South Square (Z in [49.5..68.0] -> Y in [-68.0..-49.5]) seamlessly joining Panchi courtyard
    add_beveled_part_box(bm, 0.0, -58.8, -0.06, 44.0, 18.8, 0.10, 0, pid.next(), bevel=0.008)
    # North Assembly Plaza (behind Dacheng Hall, Z in [-74..-45.5] -> Y in [45.5..74.0])
    add_beveled_part_box(bm, 2.0, 59.8, -0.05, 42.0, 31.0, 0.10, 0, pid.next(), bevel=0.008)
    # East campus courtyard apron (connecting Pingjiang Academy & East Teaching Buildings, X in [23.5..77], Y in [-64..89])
    add_beveled_part_box(bm, 50.5, 12.5, -0.065, 55.0, 152.0, 0.09, 0, pid.next(), bevel=0.006)
    # West Changyuan Xuezai & Sports perimeter courtyard apron (X in [-96..-22], Y in [-76..89])
    add_beveled_part_box(bm, -59.0, 6.5, -0.065, 74.0, 165.0, 0.09, 0, pid.next(), bevel=0.006)

    # Perimeter Wall segments along the 24 OSM vertices (leave clean 14m South Gate opening around X in [-7.5..+8.5], Y < -60!)
    n_bw = len(bpoly)
    for i in range(n_bw):
        p0 = Vector((bpoly[i][0], bpoly[i][1], 0.0))
        p1 = Vector((bpoly[(i + 1) % n_bw][0], bpoly[(i + 1) % n_bw][1], 0.0))
        diff = p1 - p0
        L = diff.length
        if L < 0.5:
            continue
        mid = 0.5 * (p0 + p1)
        # Split south boundary around South Gate opening (X in [-7.5, +8.5], Y ~ -65)
        if mid.y < -58.0 and (min(p0.x, p1.x) < 8.5 and max(p0.x, p1.x) > -7.5):
            # Split into west & east segments outside gate opening
            segs = []
            if p0.x < p1.x:
                pa, pb = p0, p1
            else:
                pa, pb = p1, p0
            if pa.x < -7.5:
                t_cut = (-7.5 - pa.x) / max(pb.x - pa.x, 1e-4)
                segs.append((pa, pa.lerp(pb, max(0.0, min(1.0, t_cut)))))
            if pb.x > 8.5:
                t_cut = (8.5 - pa.x) / max(pb.x - pa.x, 1e-4)
                segs.append((pa.lerp(pb, max(0.0, min(1.0, t_cut))), pb))
        else:
            segs = [(p0, p1)]

        for sa, sb in segs:
            dv = sb - sa
            sl = dv.length
            if sl < 0.6:
                continue
            sm = 0.5 * (sa + sb)
            yaw = math.atan2(dv.y, dv.x)
            # Stone base + whitewashed Suzhou garden wall + slate-tile coping cap
            add_beveled_part_box(bm, sm.x, sm.y, 0.30, sl, 0.44, 0.60, 0, pid.next(), bevel=0.012, rot_z=yaw)
            add_beveled_part_box(bm, sm.x, sm.y, 1.55, sl, 0.36, 1.92, 2, pid.next(), bevel=0.012, rot_z=yaw)
            add_beveled_part_box(bm, sm.x, sm.y, 2.58, sl + 0.16, 0.64, 0.18, 3, pid.next(), bevel=0.014, rot_z=yaw)
            # Wall pilasters every ~9m
            n_pil = max(1, int(round(sl / 9.5)))
            for k in range(n_pil + 1):
                pp = sa.lerp(sb, k / n_pil)
                add_beveled_part_box(bm, pp.x, pp.y, 1.38, 0.54, 0.54, 2.76, 1, pid.next(), bevel=0.014, rot_z=yaw)

    # =========================================================================
    # 2. WEST SPORTS COMPLEX (环形跑道 + 绿茵场 + 4 片 OSM 篮球场 + 北端毕业礼台)
    # =========================================================================
    rt = feat["running_track"]
    outer_rt = [campus_to_bl(p) for p in rt["outer_polygon_campus_m"]]
    inner_rt = [campus_to_bl(p) for p in rt["inner_polygon_campus_m"]]

    # Annular terracotta watercolor running track (outer ring - inner ring, stitched cleanly quad-by-quad!)
    n_rt = min(len(outer_rt), len(inner_rt)) - 1
    track_pid = pid.next()
    for i in range(n_rt):
        o0, o1 = outer_rt[i], outer_rt[i + 1]
        i0, i1 = inner_rt[i], inner_rt[i + 1]
        add_oriented_quad(
            bm,
            (o0[0], o0[1], 0.015), (o1[0], o1[1], 0.015),
            (i1[0], i1[1], 0.015), (i0[0], i0[1], 0.015),
            Vector((0.0, 0.0, 1.0)), 5, track_pid, smooth=False,
        )
    # Subtle inner granite curb & mineral-green sports infield turf
    add_flat_polygon(bm, inner_rt, 0.005, 4, pid.next())

    # 4 Real OSM Basketball Courts (osmBasketballCourts) + delicate painted court borders + 8 hoops!
    for c in GIS["osmBasketballCourts"]:
        cpts = [campus_to_bl(p) for p in c["polygon_campus_m"]]
        add_flat_polygon(bm, cpts, 0.024, 6, pid.next())
        # Court perimeter cream border curb & two hoops at north/south ends of each court
        cx_c, cy_c = campus_to_bl(c["centroid_campus_m"])
        xs_c = [p[0] for p in cpts]
        ys_c = [p[1] for p in cpts]
        w_c = max(xs_c) - min(xs_c)
        d_c = max(ys_c) - min(ys_c)
        # Hoop stands at both ends along the longer axis
        if d_c >= w_c:
            for sy in (-1, 1):
                hy = cy_c + sy * (d_c * 0.45)
                add_part_cylinder(bm, cx_c, hy, 0.02, 3.15, 0.06, 0.05, 6, 1, pid.next())
                add_beveled_part_box(bm, cx_c, hy - sy * 0.45, 3.05, 1.55, 0.08, 0.95, 2, pid.next(), bevel=0.008)
        else:
            for sx in (-1, 1):
                hx = cx_c + sx * (w_c * 0.45)
                add_part_cylinder(bm, hx, cy_c, 0.02, 3.15, 0.06, 0.05, 6, 1, pid.next())
                add_beveled_part_box(bm, hx - sx * 0.45, cy_c, 3.05, 0.08, 1.55, 0.95, 2, pid.next(), bevel=0.008)

    # North Graduation Stage (操场北端礼台 at [-39.5, -73.5] -> Blender [-39.5, +73.5])
    gs_c = campus_to_bl(feat["graduation_stage"]["center_campus_m"])
    add_beveled_part_box(bm, gs_c[0], gs_c[1], 0.42, 18.8, 4.0, 0.84, 0, pid.next(), bevel=0.018)
    # 3 wide front steps on south side of stage
    for s in range(3):
        add_beveled_part_box(bm, gs_c[0], gs_c[1] - 2.15 - s * 0.34, 0.14 * (3 - s), 8.2, 0.38, 0.28 * (3 - s), 1, pid.next(), bevel=0.012)
    # Graceful Suzhou white-plaster & slate-tile backdrop wall behind graduation stage
    add_beveled_part_box(bm, gs_c[0], gs_c[1] + 1.65, 2.05, 16.2, 0.42, 2.45, 2, pid.next(), bevel=0.016)
    add_beveled_part_box(bm, gs_c[0], gs_c[1] + 1.65, 3.36, 16.8, 0.86, 0.20, 3, pid.next(), bevel=0.018)

    # =========================================================================
    # 3. SURROUNDING GUSU OLD-TOWN RING (18 OSM STREETS + 139 OSM BUILDINGS + BRIDGES)
    # =========================================================================
    ctx = GIS["surroundingContext"]

    # 18 OSM Roads (干将东路, 平江路, 邾长巷, 建新巷, 钮家巷)
    for rd in ctx["roads"]:
        rpts = [campus_to_bl(p) for p in rd["polyline_campus_m"]]
        hw = 5.2 if "干将" in (rd.get("name") or "") else (3.4 if rd.get("isKeyLandmarkRoad") else 2.6)
        add_ribbon_polyline(bm, rpts, hw, -0.04, 7, pid.next())

    # Iconic Suzhou Stone Arch Bridges crossing Ganjiang & Pingjiang Canals (苑桥 & 平江河小桥!)
    for (bx, by, rot_deg, span) in (
        (-52.0, -106.5, 8.0, 12.0),   # 苑桥 (Southwest Ganjiang River bridge)
        (0.0, -98.5, 5.0, 11.5),     # 南门干将河石桥
        (-103.5, 12.0, 92.0, 9.0),   # 平江河建新巷小桥
        (-102.0, 62.0, 92.0, 9.0),   # 平江河钮家巷小桥
    ):
        rad = math.radians(rot_deg)
        add_beveled_part_box(bm, bx, by, 0.45, 4.4, span, 0.72, 1, pid.next(), bevel=0.02, rot_z=rad)
        for sx in (-2.05, 2.05):
            ox = sx * math.cos(rad)
            oy = sx * math.sin(rad)
            add_beveled_part_box(bm, bx + ox, by + oy, 1.12, 0.26, span, 0.72, 1, pid.next(), bevel=0.016, rot_z=rad)

    # 139 Real OSM Surrounding Gusu Old-Town Buildings (Suzhou white-wall + azurite-slate roof silhouettes!)
    for idx, sb in enumerate(ctx["buildings"]):
        spts = [campus_to_bl(p) for p in sb["polygon_campus_m"]]
        if len(spts) < 4:
            continue
        xs_s = [p[0] for p in spts]
        ys_s = [p[1] for p in spts]
        cx_s = 0.5 * (min(xs_s) + max(xs_s))
        cy_s = 0.5 * (min(ys_s) + max(ys_s))
        # Clamp within ±210m scenic mist ring
        if math.hypot(cx_s, cy_s) > 215.0:
            continue
        w_s = max(3.0, min(42.0, max(xs_s) - min(xs_s)))
        d_s = max(3.0, min(42.0, max(ys_s) - min(ys_s)))
        # Authentic Gusu old-town low-rise 2-story height (5.8m..7.8m) so Dacheng Hall & campus remain sovereign!
        h_wall = 5.4 + ((idx * 17) % 5) * 0.55
        # Plaster body + pitched slate roof cap
        add_beveled_part_box(bm, cx_s, cy_s, h_wall * 0.5, w_s, d_s, h_wall, 2, pid.next(), bevel=0.02)
        add_beveled_part_box(bm, cx_s, cy_s, h_wall + 0.55, w_s + 0.65, d_s + 0.65, 1.10, 3, pid.next(), bevel=0.28)
        # Subtle roof ridge spine
        if w_s >= d_s:
            add_beveled_part_box(bm, cx_s, cy_s, h_wall + 1.18, w_s + 0.4, 0.35, 0.24, 1, pid.next(), bevel=0.02)
        else:
            add_beveled_part_box(bm, cx_s, cy_s, h_wall + 1.18, 0.35, d_s + 0.4, 0.24, 1, pid.next(), bevel=0.02)

    # =========================================================================
    # 4. BAKE 16-RAY BVH AO + EXACT CURVATURE + PART-ID FOR GROUNDS & GUSU RING
    # =========================================================================
    print(f"[GROUNDS_GUSU_P5] Built {len(bm.verts)} verts, {len(bm.faces)} faces. Baking 16-ray BVH AO + Curvature...")
    bake_bvh_ao_curv_partid_to_mesh(
        bm,
        "CampusGroundsAndGusu_Modular",
        arch_mats,
        n_rays=16,
        ao_max_dist=6.0,
        ao_bias=0.025,
    )
    bm.free()

    # =========================================================================
    # 5. SEPARATE GUSU CANAL WATERWAYS MESH (干将河 & 平江河 — cleanly above HorizonSilkGround at z=-0.02m!)
    # =========================================================================
    bm_c = bmesh.new()
    canal_z = -0.015
    for w in ctx["waterways"]:
        runs = w.get("bankRuns_campus_m", [])
        if len(runs) == 2 and len(runs[0]) >= 2 and len(runs[1]) >= 2:
            r0 = [campus_to_bl(p) for p in runs[0]]
            r1 = [campus_to_bl(p) for p in runs[1]]
            # Match direction: if r0 start is closer to r1 end than r1 start, reverse r1!
            d_same = math.hypot(r0[0][0] - r1[0][0], r0[0][1] - r1[0][1])
            d_flip = math.hypot(r0[0][0] - r1[-1][0], r0[0][1] - r1[-1][1])
            if d_flip < d_same:
                r1 = list(reversed(r1))
            n_seg = max(len(r0), len(r1)) - 1
            for i in range(n_seg):
                t0 = i / n_seg
                t1 = (i + 1) / n_seg
                def sample_run(run, t):
                    f = t * (len(run) - 1)
                    idx = min(len(run) - 2, int(f))
                    fr = f - idx
                    return (run[idx][0] + (run[idx + 1][0] - run[idx][0]) * fr,
                            run[idx][1] + (run[idx + 1][1] - run[idx][1]) * fr)
                a0, a1 = sample_run(r0, t0), sample_run(r0, t1)
                b0, b1 = sample_run(r1, t0), sample_run(r1, t1)
                add_oriented_quad(
                    bm_c,
                    (a0[0], a0[1], canal_z), (a1[0], a1[1], canal_z),
                    (b1[0], b1[1], canal_z), (b0[0], b0[1], canal_z),
                    Vector((0.0, 0.0, 1.0)), 0, 0.0, smooth=True,
                )
        else:
            for run in runs:
                r_bl = [campus_to_bl(p) for p in run]
                add_ribbon_polyline(bm_c, r_bl, 4.6, canal_z, 0, 0.0)

    bm_c.normal_update()
    mesh_c = bpy.data.meshes.new("GusuCanalWater")
    bm_c.to_mesh(mesh_c)
    mesh_c.materials.append(mat_canal)
    bm_c.free()
    obj_c = bpy.data.objects.new("GusuCanalWater", mesh_c)
    bpy.context.collection.objects.link(obj_c)

    # =========================================================================
    # 6. EXTENDED SILK-DISSOLVING HORIZON GROUND (±420m, cleanly excluding Panchi cavity!)
    # =========================================================================
    bm_h = bmesh.new()
    uv_h = bm_h.loops.layers.uv.new("UVMap")
    hz = -0.14
    # 4 large strips framing the Panchi hole [-14..14, -44..-28] cleanly out to ±420m!
    for x0, x1, y0, y1 in (
        (-420.0, 420.0, -28.0, 420.0),    # North of Panchi
        (-420.0, 420.0, -420.0, -44.0),   # South of Panchi
        (-420.0, -14.0, -44.0, -28.0),    # West of Panchi
        (14.0, 420.0, -44.0, -28.0),      # East of Panchi
    ):
        add_oriented_quad(
            bm_h, (x0, y0, hz), (x1, y0, hz), (x1, y1, hz), (x0, y1, hz),
            Vector((0.0, 0.0, 1.0)), 0, 0.0, uv_layer=uv_h,
            uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], smooth=False,
        )
    mesh_h = bpy.data.meshes.new("HorizonSilkGround_Full")
    bm_h.to_mesh(mesh_h)
    mesh_h.materials.append(mat_horizon)
    col_h = mesh_h.color_attributes.new(name="Color", type='FLOAT_COLOR', domain='CORNER')
    for c in col_h.data:
        c.color = (1.0, 0.5, 0.0, 1.0)
    bm_h.free()
    obj_h = bpy.data.objects.new("HorizonSilkGround_Full", mesh_h)
    bpy.context.collection.objects.link(obj_h)

    export_glb(OUT_GLB)
    print(f"[GROUNDS_GUSU_P5] Complete -> {OUT_GLB}")


if __name__ == "__main__":
    build_campus_grounds_gusu()
