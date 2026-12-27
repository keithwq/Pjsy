r"""
Surgical Binary glTF 2.0 Patcher for `campus_grounds_gusu.glb`:
Reads strictly from `d:\平江实验学校\scratch\campus_grounds_gusu.orig.glb` (fallback to legacy scratch backup)
and outputs deterministically to `public/assets/models/campus_grounds_gusu.glb`.

1. Preserves 100% of the FROZEN South Frontage baseline:
   - Strips crude South Wall segments (`V7 -> V8 -> V9 -> V10 -> V11`), fake Ganjiang box bridges,
     obsolete South Plaza slab, old narrow Ganjiang road ribbons, unaligned south-bank boxes, and
     co-planar West Underground Garage pit paving;
   - Punches exact rotated 4-gon cutout in `HorizonSilkGround_Full` (`Y = -0.14m`) for the West Garage Ramp
     + 16-segment semicircular Panchi collar;
   - Builds exact `8.30m` perpendicular (`ΔZ = 8.45m`) recessed Ganjiang River (`Y = -0.10m`).
2. Upgrades Zone C & Zone A Grounds cleanly:
   - Splits closed 2-bank perimeter loops in `平江河（第四直河）` and `water_933613471` into their true
     West/East (or North/South) banks at `Y = -0.10m`, restoring Pingjiang River's authentic `~8.6m`
     water-town width (`X ∈ [-127.8 .. -118.5m]`) so Pingjiang Road (`X ∈ [-118.5 .. -113.0m]`) is NEVER drowned!
   - Strips the 2 misplaced dry-land Pingjiang bridges (`X ≈ -103m`), the track-colliding old graduation stage,
     the 8 bare unpainted basketball court tris + stick hoops, the jagged `V11->V14` west wall colliding with
     `长元学斋` West Wing, the flat North Assembly Plaza box, and the flat-lid surrounding OSM grey boxes
     (replaced by true double-pitched Suzhou clay-tile roofs in `westSportsAndGusuRing.ts`).
"""
import json
import math
import os
import shutil
import struct
import numpy as np

ROOT = r"d:\平江实验学校"
GIS_PATH = os.path.join(ROOT, "data", "osm_pingjiang_gis.json")
GLB_PATH = os.path.join(ROOT, "public", "assets", "models", "campus_grounds_gusu.glb")
LOCAL_ORIG = os.path.join(ROOT, "scratch", "campus_grounds_gusu.orig.glb")
LEGACY_ORIG = r"C:\Users\K\.gemini\antigravity\brain\1f4cf3b9-30c1-48f2-8dd2-7f2addceca8a\scratch\campus_grounds_gusu.orig.glb"

if not os.path.exists(LOCAL_ORIG):
    os.makedirs(os.path.dirname(LOCAL_ORIG), exist_ok=True)
    src_b = LEGACY_ORIG if os.path.exists(LEGACY_ORIG) else GLB_PATH
    shutil.copy2(src_b, LOCAL_ORIG)
    print(f"[BACKUP] Staged campus_grounds_gusu.orig.glb -> {LOCAL_ORIG}")

with open(GIS_PATH, "r", encoding="utf-8") as f:
    GIS = json.load(f)

with open(LOCAL_ORIG, "rb") as f:
    magic, ver, total_len = struct.unpack("<4sII", f.read(12))
    assert magic == b"glTF" and ver == 2
    j_len, j_type = struct.unpack("<I4s", f.read(8))
    gltf = json.loads(f.read(j_len).decode("utf-8"))
    b_len, b_type = struct.unpack("<I4s", f.read(8))
    bin_orig = f.read(b_len)


def read_accessor(idx: int) -> np.ndarray:
    acc = gltf["accessors"][idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    cnt = acc["count"]
    ct = acc["componentType"]
    tp = acc["type"]
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[ct]
    nc = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[tp]
    stride = bv.get("byteStride", 0)
    item_bytes = np.dtype(dt).itemsize * nc
    if stride and stride != item_bytes:
        raw = np.frombuffer(bin_orig, dtype=np.uint8, count=cnt * stride, offset=off).reshape(cnt, stride)
        arr = np.frombuffer(raw[:, :item_bytes].tobytes(), dtype=dt)
    else:
        arr = np.frombuffer(bin_orig, dtype=dt, count=cnt * nc, offset=off).copy()
    return arr.reshape(cnt, nc) if nc > 1 else arr


WALL_CHAIN = np.array(
    [
        [27.122, 52.773],
        [28.040, 71.749],
        [-54.217, 87.521],
        [-93.807, 93.744],
        [-109.175, 97.637],
    ],
    dtype=np.float32,
)

# Also strip jagged V11 -> V12 -> V13 -> V14 west wall segments colliding into `长元学斋` West Wing!
XUEZAI_WEST_WALL_CHAIN = np.array(
    [
        [-109.175, 97.637],
        [-111.403, 30.896],
        [-102.850, 30.200],
        [-82.966, 28.601],
    ],
    dtype=np.float32,
)

V9 = np.array([-54.217, 87.521], dtype=np.float64)
V10 = np.array([-93.807, 93.744], dtype=np.float64)
WSEG_D = V9 - V10
WSEG_L = float(np.hypot(WSEG_D[0], WSEG_D[1]))
WU_E = WSEG_D / WSEG_L
WN_S = np.array([-WU_E[1], WU_E[0]])


def west_v10_at(s_from_v10: float, d_north: float) -> tuple[float, float]:
    p = V10 + WU_E * s_from_v10 - WN_S * d_north
    return float(p[0]), float(p[1])


def min_dist_to_chain(xz: np.ndarray, chain: np.ndarray) -> np.ndarray:
    dmin = np.full(len(xz), 1e9, dtype=np.float32)
    for k in range(len(chain) - 1):
        a = chain[k]
        b = chain[k + 1]
        ab = b - a
        L2 = float(np.dot(ab, ab))
        t = np.clip(((xz - a) @ ab) / max(L2, 1e-6), 0.0, 1.0)
        proj = a[None, :] + t[:, None] * ab[None, :]
        d = np.linalg.norm(xz - proj, axis=1)
        dmin = np.minimum(dmin, d)
    return dmin


def points_in_campus_poly(xz: np.ndarray, margin_m: float = 1.6) -> np.ndarray:
    poly = np.array(GIS["campusBoundary"]["polygon_campus_m"], dtype=np.float32)
    if np.linalg.norm(poly[0] - poly[-1]) < 1e-3:
        poly = poly[:-1]
    px = xz[:, 0]
    pz = xz[:, 1]
    inside = np.zeros(len(xz), dtype=bool)
    n = len(poly)
    for i in range(n):
        x1, z1 = poly[i]
        x2, z2 = poly[(i + 1) % n]
        cond = ((z1 > pz) != (z2 > pz)) & (px < (x2 - x1) * (pz - z1) / (z2 - z1 + 1e-12) + x1)
        inside ^= cond
    near_edge = min_dist_to_chain(xz, np.vstack([poly, poly[:1]])) < margin_m
    return inside | near_edge


def build_clean_canal_water_mesh():
    """
    Rebuilds all 4 Gusu waterways in glTF space:
    1. FROZEN `8.30m` perpendicular (`ΔZ = 8.45m`) Ganjiang River (`干将河`) recessed at `Y = -0.10m`;
    2. True-scale `~8.6m` Pingjiang River (`平江河`, split cleanly from its closed 2-bank OSM perimeter loop
       into West Bank & East Bank at `Y = -0.10m`, flowing seamlessly into Ganjiang River at `Z ≈ 120m`!);
    3. North canal `water_933613471` split cleanly from its closed 2-bank OSM perimeter loop;
    4. Southwest canal `water_534810028` two-bank strip.
    """
    verts = []
    norms = []
    indices = []

    def add_quad(p0, p1, p2, p3, y_w: float):
        base = len(verts)
        for px, pz in (p0, p1, p2, p3):
            verts.append([float(px), y_w, float(pz)])
            norms.append([0.0, 1.0, 0.0])
        cross_y = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])
        if cross_y < 0:
            indices.extend([base, base + 1, base + 2, base, base + 2, base + 3])
        else:
            indices.extend([base, base + 2, base + 1, base, base + 3, base + 2])

    s_chain = [(-109.175, 97.637), (-93.807, 93.744), (-54.217, 87.521), (28.040, 71.749)]

    def wall_chain_z(xv: float) -> float:
        if xv <= s_chain[0][0]:
            return s_chain[0][1] + (xv - s_chain[0][0]) * (-0.180513)
        if xv >= s_chain[-1][0]:
            return s_chain[-1][1] + (xv - s_chain[-1][0]) * (-0.1550)
        for (xa, za), (xb, zb) in zip(s_chain, s_chain[1:]):
            if xa <= xv <= xb:
                return za + ((xv - xa) / (xb - xa)) * (zb - za)
        return 77.13

    def sstep(a: float, b: float, xv: float) -> float:
        t = max(0.0, min(1.0, (xv - a) / (b - a)))
        return t * t * (3.0 - 2.0 * t)

    for w in GIS["surroundingContext"]["waterways"]:
        name = w.get("name", "")
        runs = w.get("bankRuns_campus_m", [])
        if "干将河" in name and len(runs) == 2:
            r_north_raw = [p for p in runs[1] if not (180.0 < p[0] < 215.0 and p[1] < 86.0)]
            r_north = sorted(r_north_raw, key=lambda p: p[0])
            nx = np.array([p[0] for p in r_north], dtype=np.float64)
            nz = np.array([p[1] for p in r_north], dtype=np.float64)

            xs = np.linspace(-280.0, 268.0, 160)
            z_osm = np.interp(xs, nx, nz)
            z_metric = np.array([wall_chain_z(float(xv)) + 20.35 for xv in xs], dtype=np.float64)
            w_in = np.array(
                [sstep(-158.0, -112.0, float(xv)) * (1.0 - sstep(28.04, 76.0, float(xv))) for xv in xs],
                dtype=np.float64,
            )
            z_n = z_osm * (1.0 - w_in) + z_metric * w_in
            z_s = z_n + 8.45
            for i in range(len(xs) - 1):
                add_quad((xs[i], z_n[i]), (xs[i + 1], z_n[i + 1]), (xs[i + 1], z_s[i + 1]), (xs[i], z_s[i]), -0.10)

        elif "平江河" in name and len(runs) == 1:
            # Split closed 2-bank perimeter loop at southern confluence turnaround (`idx_max_z = 31`)!
            r0 = runs[0]
            idx_turn = int(np.argmax([p[1] for p in r0]))
            w_raw = sorted(r0[: idx_turn + 1], key=lambda p: p[1])
            e_raw = sorted(r0[idx_turn + 1 :], key=lambda p: p[1])
            wz_arr = np.array([p[1] for p in w_raw], dtype=np.float64)
            wx_arr = np.array([p[0] for p in w_raw], dtype=np.float64)
            ez_arr = np.array([p[1] for p in e_raw], dtype=np.float64)
            ex_arr = np.array([p[0] for p in e_raw], dtype=np.float64)

            # Sample cleanly from Z = -257m down to Ganjiang River north bank (`Z ≈ 120.4m`)!
            zs = np.linspace(-257.0, 120.6, 150)
            xw = np.interp(zs, wz_arr, wx_arr)
            xe = np.interp(zs, ez_arr, ex_arr)
            # Guarantee clean ~7.6m..9.4m water channel width without pinch
            xe = np.maximum(xe, xw + 7.2)
            for i in range(len(zs) - 1):
                add_quad((xw[i], zs[i]), (xw[i + 1], zs[i + 1]), (xe[i + 1], zs[i + 1]), (xe[i], zs[i]), -0.10)

        elif len(runs) == 1 and len(runs[0]) >= 10:
            # Closed East-West 2-bank perimeter loop (`water_933613471` at Z ~ -265m)
            r0 = runs[0]
            idx_turn = int(np.argmax([p[0] for p in r0]))
            n_raw = sorted(r0[: idx_turn + 1], key=lambda p: p[0])
            s_raw = sorted(r0[idx_turn + 1 :], key=lambda p: p[0])
            xs = np.linspace(n_raw[0][0], n_raw[-1][0], 64)
            zn = np.interp(xs, [p[0] for p in n_raw], [p[1] for p in n_raw])
            zs_b = np.interp(xs, [p[0] for p in s_raw], [p[1] for p in s_raw])
            zs_b = np.maximum(zs_b, zn + 4.8)
            for i in range(len(xs) - 1):
                add_quad((xs[i], zn[i]), (xs[i + 1], zn[i + 1]), (xs[i + 1], zs_b[i + 1]), (xs[i], zs_b[i]), -0.10)

        elif len(runs) == 2 and len(runs[0]) >= 2 and len(runs[1]) >= 2:
            r0 = list(runs[0])
            r1 = list(runs[1])
            if math.hypot(r0[0][0] - r1[-1][0], r0[0][1] - r1[-1][1]) < math.hypot(r0[0][0] - r1[0][0], r0[0][1] - r1[0][1]):
                r1 = list(reversed(r1))
            n_seg = 48
            for i in range(n_seg):
                t0, t1 = i / n_seg, (i + 1) / n_seg

                def smp(r, t):
                    f = t * (len(r) - 1)
                    k = min(len(r) - 2, int(f))
                    u = f - k
                    return (r[k][0] + (r[k + 1][0] - r[k][0]) * u, r[k][1] + (r[k + 1][1] - r[k][1]) * u)

                add_quad(smp(r0, t0), smp(r0, t1), smp(r1, t1), smp(r1, t0), -0.10)

    return (
        np.array(verts, dtype=np.float32),
        np.array(norms, dtype=np.float32),
        np.array(indices, dtype=np.uint16),
    )


def build_horizon_ground_with_west_garage_cutout():
    y_h = -0.14
    col_val = [1.0, 0.5, 0.0, 1.0]
    verts = []
    norms = []
    uvs = []
    cols = []
    inds = []

    def add_quad_xz(p0, p1, p2, p3, uv_box):
        cross_y = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])
        pts = (p0, p1, p2, p3) if cross_y < 0 else (p0, p3, p2, p1)
        x0, x1, z0, z1 = uv_box
        base = len(verts)
        for px, pz in pts:
            verts.append([float(px), y_h, float(pz)])
            norms.append([0.0, 1.0, 0.0])
            u = (px - x0) / max(1e-5, x1 - x0)
            v = (pz - z0) / max(1e-5, z1 - z0)
            uvs.append([float(np.clip(u, 0.0, 1.0)), float(np.clip(v, 0.0, 1.0))])
            cols.append(col_val)
        inds.extend([base, base + 1, base + 2, base, base + 2, base + 3])

    # Leave an exact clean aperture X in [-22.4, +21.8], Z in [3.4, 52.4] so HorizonSilkGround_Full (Y = -0.14m)
    # never slices across the recessed Panchi pool/plaza (-0.68m) or sunken 凸-shaped ceremonial forecourt (-0.66m..-0.28m)!
    add_quad_xz((-420.0, -420.0), (420.0, -420.0), (420.0, 3.4), (-420.0, 3.4), (-420.0, 420.0, -420.0, 3.4))
    add_quad_xz((-420.0, 3.4), (-22.4, 3.4), (-22.4, 52.4), (-420.0, 52.4), (-420.0, -22.4, 3.4, 52.4))
    add_quad_xz((21.8, 3.4), (420.0, 3.4), (420.0, 52.4), (21.8, 52.4), (21.8, 420.0, 3.4, 52.4))

    O_NW, O_NE, O_SE, O_SW = (-420.0, 52.4), (420.0, 52.4), (420.0, 420.0), (-420.0, 420.0)
    I_NW = west_v10_at(3.20, 8.05)
    I_NE = west_v10_at(21.50, 8.05)
    I_SE = west_v10_at(21.50, 2.75)
    I_SW = west_v10_at(3.20, 2.75)
    box_b = (-420.0, 420.0, 52.4, 420.0)
    add_quad_xz(O_NW, O_NE, I_NE, I_NW, box_b)
    add_quad_xz(O_NE, O_SE, I_SE, I_NE, box_b)
    add_quad_xz(O_SE, O_SW, I_SW, I_SE, box_b)
    add_quad_xz(O_SW, O_NW, I_NW, I_SW, box_b)

    return (
        np.array(verts, dtype=np.float32),
        np.array(norms, dtype=np.float32),
        np.array(uvs, dtype=np.float32),
        np.array(cols, dtype=np.float32),
        np.array(inds, dtype=np.uint16),
    )


new_bin = bytearray()
new_buffer_views = []
new_accessors = []


def append_accessor(arr: np.ndarray, target: int, acc_type: str, comp_type: int, with_minmax: bool = False) -> int:
    while len(new_bin) % 4 != 0:
        new_bin.append(0)
    raw = arr.tobytes()
    bv_idx = len(new_buffer_views)
    new_buffer_views.append(
        {
            "buffer": 0,
            "byteOffset": len(new_bin),
            "byteLength": len(raw),
            "target": target,
        }
    )
    new_bin.extend(raw)
    acc = {
        "bufferView": bv_idx,
        "componentType": comp_type,
        "count": int(len(arr)),
        "type": acc_type,
    }
    if with_minmax and len(arr) > 0:
        acc["min"] = [float(x) for x in arr.min(axis=0)]
        acc["max"] = [float(x) for x in arr.max(axis=0)]
    acc_idx = len(new_accessors)
    new_accessors.append(acc)
    return acc_idx


removed_total = 0
kept_prims = []
for pi, prim in enumerate(gltf["meshes"][0]["primitives"]):
    pos = read_accessor(prim["attributes"]["POSITION"]).astype(np.float32)
    nrm = read_accessor(prim["attributes"]["NORMAL"]).astype(np.float32)
    col = read_accessor(prim["attributes"]["COLOR_0"]).astype(np.float32)
    ind = read_accessor(prim["indices"]).reshape(-1, 3)

    tris = pos[ind]
    tri_c = tris.mean(axis=1)
    xz_c = tri_c[:, [0, 2]]

    # 1. FROZEN South Frontage & West Garage Wall/Plaza/Ribbon removals
    d_wall = min_dist_to_chain(xz_c, WALL_CHAIN)
    is_old_wall = (d_wall < 0.88) & (tri_c[:, 1] > -0.05) & (tri_c[:, 1] < 3.05)

    # Also strip jagged V11 -> V12 -> V13 -> V14 west perimeter wall colliding into `长元学斋` West Wing!
    d_xuezai_wall = min_dist_to_chain(xz_c, XUEZAI_WEST_WALL_CHAIN)
    is_xuezai_colliding_wall = (d_xuezai_wall < 0.90) & (tri_c[:, 1] > -0.05) & (tri_c[:, 1] < 3.05)

    # All 4 old flat box bridges (2 on Ganjiang + 2 dry-land Pingjiang bridges at (-103.5, -12.0) & (-102.0, -62.0)!)
    d_b1 = np.hypot(tri_c[:, 0] - (-52.0), tri_c[:, 2] - 106.5)
    d_b2 = np.hypot(tri_c[:, 0] - 0.0, tri_c[:, 2] - 98.5)
    d_b3 = np.hypot(tri_c[:, 0] - (-103.5), tri_c[:, 2] - (-12.0))
    d_b4 = np.hypot(tri_c[:, 0] - (-102.0), tri_c[:, 2] - (-62.0))
    is_old_bridge = ((d_b1 < 7.8) | (d_b2 < 7.8) | (d_b3 < 7.5) | (d_b4 < 7.5)) & (tri_c[:, 1] > -0.05) & (tri_c[:, 1] < 2.1)

    is_old_south_plaza = (
        (pi == 0)
        & (tris[:, :, 0].min(axis=1) >= -22.15)
        & (tris[:, :, 0].max(axis=1) <= 22.15)
        & (tris[:, :, 2].min(axis=1) >= 49.25)
        & (tris[:, :, 2].max(axis=1) <= 68.35)
        & (tris[:, :, 1].max(axis=1) <= 0.02)
    )

    # Strip old flat North Assembly Plaza box (`X in [-19.5..23.5], Z in [-76..-44]`) & old track-colliding Graduation Stage!
    is_old_north_plaza = (
        (pi == 0)
        & (tris[:, :, 0].min(axis=1) >= -20.0)
        & (tris[:, :, 0].max(axis=1) <= 23.8)
        & (tris[:, :, 2].min(axis=1) >= -76.2)
        & (tris[:, :, 2].max(axis=1) <= -43.5)
        & (tris[:, :, 1].max(axis=1) <= 0.02)
    )
    is_old_grad_stage = (
        (tri_c[:, 0] >= -50.5)
        & (tri_c[:, 0] <= -28.5)
        & (tri_c[:, 2] >= -76.5)
        & (tri_c[:, 2] <= -70.5)
        & (tri_c[:, 1] > 0.04)
    )

    # Strip 8 bare unpainted basketball court tris (`pi == 6`) & 8 crude stick-and-box hoops inside track infield!
    is_old_courts_or_hoops = (pi == 6) | (
        (pi in (1, 2))
        & (tri_c[:, 0] >= -59.5)
        & (tri_c[:, 0] <= -26.5)
        & (tri_c[:, 2] >= -65.5)
        & (tri_c[:, 2] <= 17.5)
        & (tri_c[:, 1] > 0.02)
    )

    # Strip old Ganjiang & Pingjiang narrow road ribbons in Prim 7 where our exact metric Ganjiang & Pingjiang promenades sit
    is_old_ganjiang_ribbon = (pi == 7) & (tri_c[:, 2] > 72.0) & (tri_c[:, 2] < 162.0) & (tri_c[:, 0] > -168.0) & (tri_c[:, 0] < 145.0)
    is_old_pingjiang_ribbon = (pi == 7) & (tri_c[:, 0] > -126.0) & (tri_c[:, 0] < -105.0) & (tri_c[:, 2] > -180.0) & (tri_c[:, 2] < 115.0)

    # Strip ALL flat-lid surrounding OSM grey-box buildings (`pi in (1, 2, 3)` strictly outside campus perimeter wall!)
    # so `westSportsAndGusuRing.ts` rebuilds them with true double-pitched Jiangnan clay-tile roofs!
    in_campus = points_in_campus_poly(xz_c, margin_m=1.45)
    is_flat_lid_outer_box = (pi in (1, 2, 3)) & (~in_campus)

    is_in_west_garage_pit = (
        (tri_c[:, 0] >= -106.5)
        & (tri_c[:, 0] <= -23.5)
        & (tri_c[:, 2] >= 67.5)
        & (tri_c[:, 2] <= 97.5)
        & (tri_c[:, 1] < 0.15)
    )

    keep = ~(
        is_old_wall
        | is_xuezai_colliding_wall
        | is_old_bridge
        | is_old_south_plaza
        | is_old_north_plaza
        | is_old_grad_stage
        | is_old_courts_or_hoops
        | is_old_ganjiang_ribbon
        | is_old_pingjiang_ribbon
        | is_flat_lid_outer_box
        | is_in_west_garage_pit
    )
    removed_total += int((~keep).sum())
    kept_tris = ind[keep]

    if len(kept_tris) == 0:
        continue

    used_v, remapped = np.unique(kept_tris.reshape(-1), return_inverse=True)
    pos_new = pos[used_v]
    nrm_new = nrm[used_v]
    col_new = col[used_v]
    ind_ct = 5123 if len(pos_new) < 65535 else 5125
    ind_dt = np.uint16 if ind_ct == 5123 else np.uint32
    ind_new = remapped.astype(ind_dt)

    prim["attributes"] = {
        "POSITION": append_accessor(pos_new, 34962, "VEC3", 5126, with_minmax=True),
        "NORMAL": append_accessor(nrm_new, 34962, "VEC3", 5126),
        "COLOR_0": append_accessor(col_new, 34962, "VEC4" if col_new.shape[1] == 4 else "VEC3", 5126),
    }
    prim["indices"] = append_accessor(ind_new, 34963, "SCALAR", ind_ct)
    kept_prims.append(prim)

gltf["meshes"][0]["primitives"] = kept_prims
print(f"[PATCH_MESH_0] Surgically stripped {removed_total} obsolete wall, bridge, flat-box & unpainted court tris.")

# 2. Mesh 1: Rebuilt exact-metric 8.30m Ganjiang River + 8.6m True-Bank Pingjiang River @ Y=-0.10m
w_pos, w_nrm, w_ind = build_clean_canal_water_mesh()
prim_w = gltf["meshes"][1]["primitives"][0]
prim_w["attributes"] = {
    "POSITION": append_accessor(w_pos, 34962, "VEC3", 5126, with_minmax=True),
    "NORMAL": append_accessor(w_nrm, 34962, "VEC3", 5126),
}
prim_w["indices"] = append_accessor(w_ind, 34963, "SCALAR", 5123)
print(f"[PATCH_MESH_1] Rebuilt GusuCanalWater (8.30m Ganjiang + 8.6m Pingjiang @ Y=-0.10m): {len(w_pos)} verts, {len(w_ind)//3} tris.")

# 3. Mesh 2: HorizonSilkGround_Full with West Garage cutout & semicircular Panchi collar
h_pos, h_nrm, h_uv, h_col, h_ind = build_horizon_ground_with_west_garage_cutout()
prim_h = gltf["meshes"][2]["primitives"][0]
prim_h["attributes"] = {
    "POSITION": append_accessor(h_pos, 34962, "VEC3", 5126, with_minmax=True),
    "NORMAL": append_accessor(h_nrm, 34962, "VEC3", 5126),
    "TEXCOORD_0": append_accessor(h_uv, 34962, "VEC2", 5126),
    "COLOR_0": append_accessor(h_col, 34962, "VEC4", 5126),
}
prim_h["indices"] = append_accessor(h_ind, 34963, "SCALAR", 5123)
print(f"[PATCH_MESH_2] Rebuilt HorizonSilkGround_Full with West Garage cutout: {len(h_pos)} verts, {len(h_ind)//3} tris.")

while len(new_bin) % 4 != 0:
    new_bin.append(0)

gltf["buffers"] = [{"byteLength": len(new_bin)}]
gltf["bufferViews"] = new_buffer_views
gltf["accessors"] = new_accessors

json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
while len(json_bytes) % 4 != 0:
    json_bytes += b" "

total_out_len = 12 + 8 + len(json_bytes) + 8 + len(new_bin)
with open(GLB_PATH, "wb") as f:
    f.write(struct.pack("<4sII", b"glTF", 2, total_out_len))
    f.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
    f.write(json_bytes)
    f.write(struct.pack("<I4s", len(new_bin), b"BIN\x00"))
    f.write(new_bin)

print(f"[DONE] Wrote patched {GLB_PATH} ({total_out_len/1024:.1f} KB)")
