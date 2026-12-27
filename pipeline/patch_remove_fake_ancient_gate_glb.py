r"""
Surgical Binary glTF 2.0 Patcher for `campus_buildings.glb`:
Reads strictly from `d:\平江实验学校\scratch\campus_buildings.orig.glb` (fallback to legacy scratch backup)
and outputs deterministically to `public/assets/models/campus_buildings.glb`.

Strips:
  1. All 4 hallucinated Ming-Qing structures at South Gate (`west/east pavilion`, `石牌坊`, `旧坡顶照壁`);
  2. All legacy cookie-cutter white-box buildings with surface-pasted fake windows & colliding roof-splitting
     fake village Matou firewalls (`平江书院`, `东区3F楼`, `中北撞墙楼`, `北翼楼`, `东北综合楼`, `北侧中轴楼`,
     `西北楼`, `压跑道西附属房`, `旧长元学斋三散盒`);
  3. The old warped 66m `covered_corridor` strip & low-poly 180-tri postbox cylinder.
Preserves:
  - All 4 BVH-baked carved Jinshan granite `长元县学古碑` pedestals, tablet shafts & cloud-dragon crowns
    (`X ≈ ±13.5m, Z ≈ -16.0m / -19.0m`), while our contemporary-Suzhou procedural builders mount the
    as-built 380m² Covered Corridor, refined Ginkgo Time Postbox, Pingjiang Academy, East 3F Target
    Teaching Building (1:1 aligned with `east2fInterior.ts`), and East/North Teaching Complexes!
"""
import json
import os
import shutil
import struct
import numpy as np

ROOT = r"d:\平江实验学校"
GLB_PATH = os.path.join(ROOT, "public", "assets", "models", "campus_buildings.glb")
LOCAL_ORIG = os.path.join(ROOT, "scratch", "campus_buildings.orig.glb")
LEGACY_ORIG = r"C:\Users\K\.gemini\antigravity\brain\1f4cf3b9-30c1-48f2-8dd2-7f2addceca8a\scratch\campus_buildings.orig.glb"

if not os.path.exists(LOCAL_ORIG):
    os.makedirs(os.path.dirname(LOCAL_ORIG), exist_ok=True)
    src_backup = LEGACY_ORIG if os.path.exists(LEGACY_ORIG) else GLB_PATH
    shutil.copy2(src_backup, LOCAL_ORIG)
    print(f"[BACKUP] Staged campus_buildings.orig.glb -> {LOCAL_ORIG}")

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
    if with_minmax:
        acc["min"] = [float(x) for x in arr.min(axis=0)]
        acc["max"] = [float(x) for x in arr.max(axis=0)]
    acc_idx = len(new_accessors)
    new_accessors.append(acc)
    return acc_idx


# Preserve strictly the 4 BVH-baked carved Jinshan granite `长元县学古碑` steles:
# GIS positions: [13.5, -16.0], [13.5, -19.0], [-13.5, -16.0], [-13.5, -19.0]
STELE_CENTERS = [
    (13.5, -16.0),
    (13.5, -19.0),
    (-13.5, -16.0),
    (-13.5, -19.0),
]

kept_total = 0
removed_total = 0
kept_prims = []

for pi, prim in enumerate(gltf["meshes"][0]["primitives"]):
    pos = read_accessor(prim["attributes"]["POSITION"]).astype(np.float32)
    nrm = read_accessor(prim["attributes"]["NORMAL"]).astype(np.float32)
    col = read_accessor(prim["attributes"]["COLOR_0"]).astype(np.float32)
    ind = read_accessor(prim["indices"]).reshape(-1, 3)

    tc = pos[ind].mean(axis=1)
    is_stele = np.zeros(len(tc), dtype=bool)
    for sx, sz in STELE_CENTERS:
        is_stele |= (np.abs(tc[:, 0] - sx) < 1.15) & (np.abs(tc[:, 2] - sz) < 0.85) & (tc[:, 1] < 3.45)

    keep = is_stele
    kept_total += int(keep.sum())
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

print(f"[PATCH_CAMPUS_BLDGS] Preserved {kept_total} BVH-baked stele tris, stripped {removed_total} legacy box/corridor tris -> {GLB_PATH} ({total_out_len/1024:.1f} KB)")
