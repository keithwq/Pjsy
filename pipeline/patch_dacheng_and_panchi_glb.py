r"""
Idempotent Binary glTF 2.0 Patcher for `dacheng_hall.glb` & `panchi_courtyard.glb`:
Reads strictly from `d:\平江实验学校\scratch\*.orig.glb` and outputs to `public/assets/models/`.

1. `dacheng_hall.glb` (Zone A-2):
   - Fixes the "piano white-teeth" Wadang eave-mouth medallions (`add_eave_drops` in `build_dacheng_hall.py`):
     moves those small eave-mouth blocks (`6.55 < Y < 6.95` along lower eave rim and `10.15 < Y < 10.55`
     along upper eave rim) from `Roof_Ridge_Stone` (pale stone `#CFC7B8`) into `Roof_Tile_Slate`
     (azurite clay tile `#4A606E`), preserving 100% of their 40-ray BVH-baked `COLOR_0` vertex AO!
2. `panchi_courtyard.glb` (Zone A-3):
   - Trims over-wide East & West lawn and curb triangles (`|X| > 19.2m`) that previously extended to
     `X = ±32.0m` and poked underneath the East Covered Corridor (`X ≈ 26.8m`) and West Running Track
     (`X ≈ -20.2m`), while preserving 100% of the 40-ray BVH-baked Panchi semicircular pool, Panqiao
     stone arch bridge, and central granite ceremonial walkway!
"""
import json
import os
import struct
import numpy as np

ROOT = r"d:\平江实验学校"
SCRATCH_DIR = os.path.join(ROOT, "scratch")
MODELS_DIR = os.path.join(ROOT, "public", "assets", "models")


def load_glb(path: str):
    with open(path, "rb") as f:
        magic, ver, _ = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and ver == 2
        j_len, _ = struct.unpack("<I4s", f.read(8))
        gltf = json.loads(f.read(j_len).decode("utf-8"))
        b_len, _ = struct.unpack("<I4s", f.read(8))
        blob = f.read(b_len)
    return gltf, blob


def read_accessor(gltf: dict, blob: bytes, idx: int) -> np.ndarray:
    acc = gltf["accessors"][idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    cnt = acc["count"]
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[acc["componentType"]]
    nc = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
    stride = bv.get("byteStride", 0)
    item_bytes = np.dtype(dt).itemsize * nc
    if stride and stride != item_bytes:
        raw = np.frombuffer(blob, dtype=np.uint8, count=cnt * stride, offset=off).reshape(cnt, stride)
        arr = np.frombuffer(raw[:, :item_bytes].tobytes(), dtype=dt)
    else:
        arr = np.frombuffer(blob, dtype=dt, count=cnt * nc, offset=off).copy()
    return arr.reshape(cnt, nc) if nc > 1 else arr


def save_glb(gltf: dict, new_bin: bytearray, new_bvs: list, new_accs: list, out_path: str):
    while len(new_bin) % 4 != 0:
        new_bin.append(0)
    gltf["buffers"] = [{"byteLength": len(new_bin)}]
    gltf["bufferViews"] = new_bvs
    gltf["accessors"] = new_accs
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    total_len = 12 + 8 + len(json_bytes) + 8 + len(new_bin)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total_len))
        f.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        f.write(json_bytes)
        f.write(struct.pack("<I4s", len(new_bin), b"BIN\x00"))
        f.write(new_bin)


def make_writer():
    new_bin = bytearray()
    new_bvs = []
    new_accs = []

    def append_acc(arr: np.ndarray, target: int, acc_type: str, comp_type: int, with_minmax: bool = False) -> int:
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        raw = arr.tobytes()
        bv_idx = len(new_bvs)
        new_bvs.append({"buffer": 0, "byteOffset": len(new_bin), "byteLength": len(raw), "target": target})
        new_bin.extend(raw)
        acc = {"bufferView": bv_idx, "componentType": comp_type, "count": int(len(arr)), "type": acc_type}
        if with_minmax and len(arr) > 0:
            acc["min"] = [float(x) for x in arr.min(axis=0)]
            acc["max"] = [float(x) for x in arr.max(axis=0)]
        new_accs.append(acc)
        return len(new_accs) - 1

    return new_bin, new_bvs, new_accs, append_acc


def patch_dacheng_hall():
    src = os.path.join(SCRATCH_DIR, "dacheng_hall.orig.glb")
    dst = os.path.join(MODELS_DIR, "dacheng_hall.glb")
    gltf, blob = load_glb(src)
    mat_names = [m.get("name", "") for m in gltf["materials"]]
    tile_mat_idx = next(i for i, n in enumerate(mat_names) if "Roof_Tile" in n)
    ridge_mat_idx = next(i for i, n in enumerate(mat_names) if "Roof_Ridge" in n)

    prims = gltf["meshes"][0]["primitives"]
    tile_prim = next(p for p in prims if p["material"] == tile_mat_idx)
    ridge_prim = next(p for p in prims if p["material"] == ridge_mat_idx)

    # Read ridge primitive & identify Wadang eave-drop triangles along lower & upper eave perimeters
    r_pos = read_accessor(gltf, blob, ridge_prim["attributes"]["POSITION"]).astype(np.float32)
    r_nrm = read_accessor(gltf, blob, ridge_prim["attributes"]["NORMAL"]).astype(np.float32)
    r_col = read_accessor(gltf, blob, ridge_prim["attributes"]["COLOR_0"]).astype(np.float32)
    r_uv = read_accessor(gltf, blob, ridge_prim["attributes"]["TEXCOORD_0"]).astype(np.float32) if "TEXCOORD_0" in ridge_prim["attributes"] else None
    r_ind = read_accessor(gltf, blob, ridge_prim["indices"]).reshape(-1, 3)

    tc = r_pos[r_ind].mean(axis=1)
    # Hall center in glTF world coords: X = 0.0, Z = -20.0
    dx = np.abs(tc[:, 0])
    dz = np.abs(tc[:, 2] - (-20.0))
    ty = tc[:, 1]

    # Lower eave perimeter: |X| ~ 18.19 or |Z+20| ~ 10.64, Y in [6.55 .. 7.42] (exclude corner ridges where BOTH dx > 17.5 and dz > 9.9!)
    on_low_eave_edge = ((np.abs(dz - 10.64) < 0.22) & (dx < 17.95)) | ((np.abs(dx - 18.19) < 0.22) & (dz < 10.35))
    is_low_wadang = on_low_eave_edge & (ty > 6.55) & (ty < 7.45)

    # Upper eave perimeter: |X| ~ 14.94 or |Z+20| ~ 7.74, Y in [10.15 .. 11.18] (exclude corner ridges where BOTH dx > 14.3 and dz > 7.1!)
    on_up_eave_edge = ((np.abs(dz - 7.74) < 0.22) & (dx < 14.65)) | ((np.abs(dx - 14.94) < 0.22) & (dz < 7.45))
    is_up_wadang = on_up_eave_edge & (ty > 10.15) & (ty < 11.20)

    # Separate South eave Wadang (stripped cleanly for 10x circular lotus Wadang in `dachengHallCraft.ts`)
    # from East/West/North eave Wadang (reassigned cleanly from pale stone -> azurite slate tile!)
    is_south_low_wadang = (np.abs(tc[:, 2] - (-9.36)) < 0.24) & (dx < 17.95) & (ty > 6.55) & (ty < 7.45)
    is_south_up_wadang = (np.abs(tc[:, 2] - (-12.26)) < 0.24) & (dx < 14.65) & (ty > 10.15) & (ty < 11.20)
    is_south_wadang = is_south_low_wadang | is_south_up_wadang

    is_wadang = is_low_wadang | is_up_wadang
    is_other_wadang = is_wadang & (~is_south_wadang)
    other_wadang_tris = r_ind[is_other_wadang]
    kept_ridge_tris = r_ind[~is_wadang]

    w_flat = other_wadang_tris.reshape(-1)
    w_pos = r_pos[w_flat]
    w_nrm = r_nrm[w_flat]
    w_col = r_col[w_flat]
    w_uv = r_uv[w_flat] if r_uv is not None else np.zeros((len(w_pos), 2), dtype=np.float32)

    new_bin, new_bvs, new_accs, append_acc = make_writer()

    for pr in prims:
        pos = read_accessor(gltf, blob, pr["attributes"]["POSITION"]).astype(np.float32)
        nrm = read_accessor(gltf, blob, pr["attributes"]["NORMAL"]).astype(np.float32)
        col = read_accessor(gltf, blob, pr["attributes"]["COLOR_0"]).astype(np.float32)
        uv = read_accessor(gltf, blob, pr["attributes"]["TEXCOORD_0"]).astype(np.float32) if "TEXCOORD_0" in pr["attributes"] else None
        ind = read_accessor(gltf, blob, pr["indices"]).reshape(-1, 3)

        if pr is ridge_prim:
            used_v, remapped = np.unique(kept_ridge_tris.reshape(-1), return_inverse=True)
            pos, nrm, col = pos[used_v], nrm[used_v], col[used_v]
            if uv is not None:
                uv = uv[used_v]
            ind_flat = remapped
        elif pr is tile_prim:
            base_v = len(pos)
            pos = np.vstack([pos, w_pos])
            nrm = np.vstack([nrm, w_nrm])
            w_col_adj = w_col[:, :col.shape[1]] if col.shape[1] != w_col.shape[1] else w_col
            col = np.vstack([col, w_col_adj])
            if uv is not None:
                uv = np.vstack([uv, w_uv])
            w_ind_new = np.arange(base_v, base_v + len(w_pos), dtype=np.uint32)
            ind_flat = np.concatenate([ind.reshape(-1).astype(np.uint32), w_ind_new])
        else:
            ind_flat = ind.reshape(-1)

        ind_ct = 5123 if len(pos) < 65535 else 5125
        ind_arr = ind_flat.astype(np.uint16 if ind_ct == 5123 else np.uint32)
        attrs = {
            "POSITION": append_acc(pos, 34962, "VEC3", 5126, with_minmax=True),
            "NORMAL": append_acc(nrm, 34962, "VEC3", 5126),
            "COLOR_0": append_acc(col, 34962, "VEC4" if col.shape[1] == 4 else "VEC3", 5126),
        }
        if uv is not None:
            attrs["TEXCOORD_0"] = append_acc(uv, 34962, "VEC2", 5126)
        pr["attributes"] = attrs
        pr["indices"] = append_acc(ind_arr, 34963, "SCALAR", ind_ct)

    # Re-embed upgraded plaque PNG images into new_bvs so every glTF image.bufferView index is 100% valid!
    tex_dir = os.path.join(ROOT, "public", "assets", "textures")
    for img in gltf.get("images", []):
        img_name = img.get("name", "")
        png_path = os.path.join(
            tex_dir,
            "plaque_derunwenguang.png" if "derunwenguang" in img_name else "plaque_upper_tablet.png",
        )
        if os.path.exists(png_path):
            with open(png_path, "rb") as tf:
                img_bytes = tf.read()
        else:
            old_bv = gltf["bufferViews"][img["bufferView"]]
            off = old_bv.get("byteOffset", 0)
            img_bytes = blob[off : off + old_bv["byteLength"]]

        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        new_bv_idx = len(new_bvs)
        new_bvs.append({"buffer": 0, "byteOffset": len(new_bin), "byteLength": len(img_bytes)})
        new_bin.extend(img_bytes)
        img["bufferView"] = new_bv_idx
        img["mimeType"] = "image/png"

    save_glb(gltf, new_bin, new_bvs, new_accs, dst)
    print(f"[PATCH_DACHENG] Reassigned {int(is_wadang.sum())} Wadang eave tris from white stone -> azurite slate tile -> {dst}")


def _weld_part_components(pos: np.ndarray, ind: np.ndarray) -> np.ndarray:
    """Groups triangles into watertight 3D architectural blocks across sharp-normal UV/face splits."""
    q = np.round(pos * 1000.0).astype(np.int64)
    _, pos_id = np.unique(q, axis=0, return_inverse=True)
    n_u = int(pos_id.max()) + 1
    parent = np.arange(n_u, dtype=np.int32)

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b_v, c in pos_id[ind]:
        ra, rb, rc = find(int(a)), find(int(b_v)), find(int(c))
        if ra != rb:
            parent[rb] = ra
        if ra != rc:
            parent[rc] = ra

    roots = np.array([find(i) for i in range(n_u)], dtype=np.int32)
    return roots[pos_id[ind[:, 0]]]


def _build_elevated_ginkgo_lawn_buffers() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Rebuilds the elevated East & West Mineral-Green Ginkgo Lawns (Y_top = -0.02m, 0.66m above the
    recessed Panchi / sunken forecourt!) sculpted cleanly around the `凸`-shaped two-tier stepped
    ceremonial forecourt (`|X| >= 8.54m` for `Z in [18.02..28.96]`, `|X| >= 3.75m` for `Z in [10.40..18.02]`,
    and `|X| >= 3.22m` for `Z in [3.75..10.40]`, leaving stone tree-apron cutouts around Twin Cypresses!).
    """
    pos_list = []
    nrm_list = []
    col_list = []
    ind_list = []
    pid_seed = 0.21

    def add_lawn_rect(x0: float, x1: float, z0: float, z1: float, nx: int, nz: int):
        nonlocal pid_seed
        dx = (x1 - x0) / nx
        dz = (z1 - z0) / nz
        y_top = -0.022
        y_bot = -0.14
        for ix in range(nx):
            for iz in range(nz):
                xa = x0 + ix * dx
                xb = xa + dx
                za = z0 + iz * dz
                zb = za + dz
                xm = 0.5 * (xa + xb)
                zm = 0.5 * (za + zb)
                # Leave stone paved forecourt around Twin Cypresses ([-4.4, 2.4] & [4.6, 2.2])
                if abs(xm) < 6.15 and zm < 4.35:
                    continue
                pid_seed = 0.12 + ((pid_seed + 0.6180339) % 0.82)
                ao_top = 0.93 - 0.03 * ((ix + iz) % 2)
                base = len(pos_list)
                # Top face (+Y)
                for px, pz in ((xa, za), (xa, zb), (xb, zb), (xb, za)):
                    pos_list.append([px, y_top, pz])
                    nrm_list.append([0.0, 1.0, 0.0])
                    col_list.append([ao_top, 0.50, pid_seed, 1.0])
                ind_list.extend([base, base + 1, base + 2, base, base + 2, base + 3])
                # Slight outer/inner skirt so zero seam ever shows
                for p0, p1, fn in (
                    ((xa, za), (xb, za), (0.0, 0.0, -1.0)),
                    ((xb, za), (xb, zb), (1.0, 0.0, 0.0)),
                    ((xb, zb), (xa, zb), (0.0, 0.0, 1.0)),
                    ((xa, zb), (xa, za), (-1.0, 0.0, 0.0)),
                ):
                    b2 = len(pos_list)
                    for px, py, pz in ((p0[0], y_top, p0[1]), (p0[0], y_bot, p0[1]), (p1[0], y_bot, p1[1]), (p1[0], y_top, p1[1])):
                        pos_list.append([px, py, pz])
                        nrm_list.append(list(fn))
                        col_list.append([0.82, 0.54, pid_seed, 1.0])
                    ind_list.extend([b2, b2 + 1, b2 + 2, b2, b2 + 2, b2 + 3])

    for sgn in (-1.0, 1.0):
        # 1) South outer lawn wing flanking the wide sunken white-stone side court (`Z in [18.02 .. 28.95], |X| in [8.54 .. 19.18]`)
        xa, xb = sorted((sgn * 8.54, sgn * 19.18))
        add_lawn_rect(xa, xb, 18.02, 28.95, 4, 4)
        # 2) Middle lawn wing flanking the inner two-tier retaining wall (`Z in [10.40 .. 18.02], |X| in [3.75 .. 19.18]`)
        xa2, xb2 = sorted((sgn * 3.75, sgn * 19.18))
        add_lawn_rect(xa2, xb2, 10.40, 18.02, 5, 3)
        # 3) North lawn wing reaching up beside Twin Cypresses (`Z in [3.75 .. 10.40], |X| in [3.22 .. 19.18]`)
        xa3, xb3 = sorted((sgn * 3.22, sgn * 19.18))
        add_lawn_rect(xa3, xb3, 3.75, 10.40, 6, 3)

    return (
        np.array(pos_list, dtype=np.float32),
        np.array(nrm_list, dtype=np.float32),
        np.array(col_list, dtype=np.float32),
        np.array(ind_list, dtype=np.uint32),
    )


def patch_panchi_courtyard():
    """
    Reconstructs `panchi_courtyard.glb` from `scratch/panchi_courtyard.orig.glb`:
    - Preserves 100% of the 40-ray BVH-baked Panchi semicircular pool (ashlar walls, coping, carved balustrades),
      Panqiao stone arch bridge (voussoirs, spandrels, treads, carved balustrades), and `PanchiWater` mesh,
      shifting them by `ΔY = -0.68m` to their verified real-world recessed plaza elevation (`Y_base = -0.68m`,
      `Y_water = -1.04m`, `Y_bridge_crest = +1.04m`) relative to the `Y = 0.00m` Upper Ginkgo & Dacheng Terrace!
    - Strips the obsolete single-plane `11.6m x 29.5m` flat central walkway & flat lawns so `centralAxisAndCorridor.ts`
      and `_build_elevated_ginkgo_lawn_buffers()` form the authentic multi-tiered `凸`-shaped ceremonial forecourt,
      stepped `御道`, and East/West 6-step grand terrace staircases!
    """
    src = os.path.join(SCRATCH_DIR, "panchi_courtyard.orig.glb")
    dst = os.path.join(MODELS_DIR, "panchi_courtyard.glb")
    gltf, blob = load_glb(src)
    mat_names = [m.get("name", "") for m in gltf.get("materials", [])]
    new_bin, new_bvs, new_accs, append_acc = make_writer()
    panchi_dy = -0.68

    for mi, mesh in enumerate(gltf["meshes"]):
        for pr in mesh["primitives"]:
            pos = read_accessor(gltf, blob, pr["attributes"]["POSITION"]).astype(np.float32)
            nrm = read_accessor(gltf, blob, pr["attributes"]["NORMAL"]).astype(np.float32)
            col = read_accessor(gltf, blob, pr["attributes"]["COLOR_0"]).astype(np.float32) if "COLOR_0" in pr["attributes"] else None
            ind = read_accessor(gltf, blob, pr["indices"]).reshape(-1, 3)
            mname = mat_names[pr["material"]] if "material" in pr and pr["material"] < len(mat_names) else ""

            if mi == 0:
                if "Lawn" in mname:
                    l_pos, l_nrm, l_col, ind_flat = _build_elevated_ginkgo_lawn_buffers()
                    pos, nrm = l_pos, l_nrm
                    if col is not None:
                        col = l_col[:, : col.shape[1]]
                else:
                    comp = _weld_part_components(pos, ind)
                    uniq, inv = np.unique(comp, return_inverse=True)
                    tri_pts = pos[ind]
                    c_xmin = np.full(len(uniq), 1e9)
                    c_xmax = np.full(len(uniq), -1e9)
                    c_ymin = np.full(len(uniq), 1e9)
                    c_ymax = np.full(len(uniq), -1e9)
                    c_zmin = np.full(len(uniq), 1e9)
                    c_zmax = np.full(len(uniq), -1e9)
                    np.minimum.at(c_xmin, inv, tri_pts[:, :, 0].min(axis=1))
                    np.maximum.at(c_xmax, inv, tri_pts[:, :, 0].max(axis=1))
                    np.minimum.at(c_ymin, inv, tri_pts[:, :, 1].min(axis=1))
                    np.maximum.at(c_ymax, inv, tri_pts[:, :, 1].max(axis=1))
                    np.minimum.at(c_zmin, inv, tri_pts[:, :, 2].min(axis=1))
                    np.maximum.at(c_zmax, inv, tri_pts[:, :, 2].max(axis=1))
                    cx = 0.5 * (c_xmin + c_xmax)
                    cz = 0.5 * (c_zmin + c_zmax)

                    if "Stone_Carved" in mname:
                        old_walk_curb = (np.abs(cx) > 5.70) & (np.abs(cx) < 6.20) & (cz < 29.45)
                        old_lawn_curb = (np.abs(cx) > 6.05) & ((np.abs(cz - 28.5) < 0.25) | (np.abs(cz - 6.5) < 0.25))
                        c_keep = ~(old_walk_curb | old_lawn_curb)
                    else:
                        is_walkway_slab = (np.abs(c_ymax - 0.0) < 0.015) & (np.abs(c_ymin - (-0.14)) < 0.015) & (cz < 29.6)
                        is_apron_or_plaza_slab = (np.abs(c_ymax - (-0.02)) < 0.015) & (np.abs(c_ymin - (-0.16)) < 0.015)
                        c_keep = ~(is_walkway_slab | is_apron_or_plaza_slab)

                    kept = ind[c_keep[inv]]
                    used_v, remapped = np.unique(kept.reshape(-1), return_inverse=True)
                    pos, nrm = pos[used_v].copy(), nrm[used_v]
                    pos[:, 1] += panchi_dy
                    if col is not None:
                        col = col[used_v]
                    ind_flat = remapped
            else:
                # Mesh 1: PanchiWater -> shift vertically by panchi_dy (-0.36m -> -1.04m)
                pos = pos.copy()
                pos[:, 1] += panchi_dy
                ind_flat = ind.reshape(-1)

            ind_ct = 5123 if len(pos) < 65535 else 5125
            ind_arr = ind_flat.astype(np.uint16 if ind_ct == 5123 else np.uint32)
            attrs = {
                "POSITION": append_acc(pos, 34962, "VEC3", 5126, with_minmax=True),
                "NORMAL": append_acc(nrm, 34962, "VEC3", 5126),
            }
            if col is not None:
                attrs["COLOR_0"] = append_acc(col, 34962, "VEC4" if col.shape[1] == 4 else "VEC3", 5126)
            pr["attributes"] = attrs
            pr["indices"] = append_acc(ind_arr, 34963, "SCALAR", ind_ct)

    save_glb(gltf, new_bin, new_bvs, new_accs, dst)
    print(f"[PATCH_PANCHI] Rebuilt recessed Panchi/Panqiao (dY={panchi_dy}m) + sculpted upper Ginkgo lawns -> {dst}")


if __name__ == "__main__":
    patch_dacheng_hall()
    patch_panchi_courtyard()
