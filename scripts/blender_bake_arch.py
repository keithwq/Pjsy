"""
Headless Blender 4.2 Cycles Architectural Baker & Lightweight Mesh Batcher
- Imports strict watertight Forma-3D staged .glb
- Deduplicates materials & merges static meshes by (protected_bucket, material) to cut Draw Calls by 85-95%
- Enriches Dacheng Hall & Mingluntang with dark-chestnut interior wainscoting & coffered ceilings
- Generates clean metric box UVs (UVMap, channel 0)
- Bakes Cycles + OpenImageDenoise Ambient Occlusion onto UVMap_AO (channel 1) -> glTF Occlusion output
- STRIPS shared Poly Haven PBR texture nodes before GLB export (frontend pbrMaterials.js mounts shared 512px PBR singletons)
- Keeps per-building GLBs ultra-lightweight (~80-350 KB each) for office iGPU browsers
"""

import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector


BAKE_LIST = {
    "dacheng_hall": 768,
    "dacheng_interior": 512,
    "ancient_mingluntang": 512,
    "mingluntang_interior": 512,
    "ancient_dacheng_gate": 512,
    "ancient_lingxing_gate": 512,
    "ancient_cloister": 512,
    "ancient_screen_wall": 512,
    "panchi_bridge": 512,
    "modern_south_gate": 512,
    "modern_academic_wing": 768,
    "modern_wing_interiors": 512,
    "modern_changyuan_pavilion": 512,
    "modern_changyuan_west": 512,
    "modern_east_connector": 384,
    "modern_sports_annex": 384,
    "modern_campus_buildings": 512,
    "modern_campus_interiors": 512,
    "modern_runde_hall": 512,
    "modern_library_hall": 512,
    "ancient_zunjingge": 512,
    "prop_ebike": 256,
}

# Protected node buckets that MUST remain separate subtrees for runtime lookup, cloning, or animation
PROTECTED_BUCKETS = (
    "panchi/curb",  # Keep the bank out of the walkable granite deck in giftRoute.
    "sgate/movable_gate_l",
    "sgate/movable_gate_r",
    "interior_ancient",
    "interior_modern",
    "wing_library",
    "wing_classroom",
    "changyuan_in",
    "sannex_in",
    "campus_in/music_room",
    "runde_in",
    "library_in",
    "bldg/teaching_hall",
    "bldg/teaching_4bay",
    "bldg/jiashu_hall",
    "bldg/north_4f",
    "bldg/stair_down",
    "bldg/stair_up",
    "bldg/gymnasium",
    "bldg/rain_corridor",
    "bldg/pingjiang_arch_wall",
    "anc/zunjingge",
    "anc/archery_pavilion",
    "anc/archery_target",
    "detail/taihu_rock",
    "detail/bamboo_clump",
    "detail/hanging_lantern",
    "props/incense_burner",
    "props/stele",
    "props/palace_lantern",
    "props/scholar_desk",
    "modern/flag_podium",
    "modern/basketball_hoop",
    "modern/campus_lamp",
    "modern/bench",
    "modern/heritage_stele",
    "modern/info_board",
    "modern/soccer_goal",
    "modern/trash_bin",
    "modern/tree_sign",
    "ebike/body",
    "ebike/parts",
    "ginkgo/tree_ring",
    "ginkgo/canopy",
    "ginkgo/trunk",
)

# Canonical scalar PBR specs exported into GLB (frontend attaches shared 512px PBR maps by material name)
MAT_SPECS = {
    "suzhou_white_plaster": dict(slot="plaster", color=(0.94, 0.92, 0.88), rough=0.88, metallic=0.0, normal=0.42),
    "dark_roof_tile": dict(slot="roof_tile", color=(0.24, 0.27, 0.31), rough=0.72, metallic=0.02, normal=0.90),
    "ridge_tile": dict(slot="roof_tile", color=(0.30, 0.33, 0.37), rough=0.68, metallic=0.02, normal=0.82),
    "vermilion_wood": dict(slot="dark_wood", color=(0.50, 0.14, 0.10), rough=0.44, metallic=0.02, normal=0.42),
    "carved_lacquer_red": dict(slot="dark_wood", color=(0.56, 0.15, 0.11), rough=0.40, metallic=0.02, normal=0.40),
    "aged_timber": dict(slot="dark_wood", color=(0.36, 0.19, 0.11), rough=0.52, metallic=0.02, normal=0.48),
    "lattice_wood": dict(slot="dark_wood", color=(0.34, 0.17, 0.10), rough=0.54, metallic=0.02, normal=0.45),
    "timber_louver": dict(slot="oak_wood", color=(0.76, 0.58, 0.38), rough=0.48, metallic=0.02, normal=0.40),
    "oak_floor": dict(slot="oak_wood", color=(0.74, 0.56, 0.36), rough=0.46, metallic=0.02, normal=0.38),
    "granite_stone": dict(slot="slate", color=(0.74, 0.73, 0.70), rough=0.82, metallic=0.0, normal=0.55),
    "carved_marble": dict(slot="slate", color=(0.86, 0.85, 0.81), rough=0.64, metallic=0.0, normal=0.35),
    "bluestone_paving": dict(slot="paving", color=(0.58, 0.62, 0.65), rough=0.80, metallic=0.0, normal=0.65),
    "golden_brick": dict(slot="slate", color=(0.30, 0.32, 0.34), rough=0.34, metallic=0.04, normal=0.30),
    "terrazzo_floor": dict(slot="slate", color=(0.84, 0.83, 0.79), rough=0.50, metallic=0.02, normal=0.25),
    "gold_ornament": dict(slot=None, color=(0.84, 0.67, 0.25), rough=0.30, metallic=0.82, normal=0.0),
    "aged_bronze": dict(slot=None, color=(0.38, 0.30, 0.19), rough=0.38, metallic=0.84, normal=0.0),
    "brushed_steel": dict(slot=None, color=(0.74, 0.76, 0.79), rough=0.30, metallic=0.84, normal=0.0),
    "dark_metal": dict(slot=None, color=(0.20, 0.22, 0.26), rough=0.36, metallic=0.78, normal=0.0),
    "bamboo_green": dict(slot=None, color=(0.25, 0.44, 0.20), rough=0.60, metallic=0.0, normal=0.0),
    "bamboo_leaf": dict(slot=None, color=(0.24, 0.42, 0.19), rough=0.68, metallic=0.0, normal=0.0),
    "ebike_body": dict(slot=None, color=(0.94, 0.93, 0.90), rough=0.32, metallic=0.18, normal=0.0),
    "ebike_tire": dict(slot=None, color=(0.12, 0.12, 0.13), rough=0.84, metallic=0.0, normal=0.0),
    "ebike_seat": dict(slot=None, color=(0.22, 0.17, 0.14), rough=0.72, metallic=0.0, normal=0.0),
    "ebike_helmet": dict(slot=None, color=(0.90, 0.72, 0.18), rough=0.30, metallic=0.10, normal=0.0),
    "exhibit_white": dict(slot=None, color=(0.95, 0.95, 0.96), rough=0.34, metallic=0.04, normal=0.0),
    "exhibit_grey_wall": dict(slot=None, color=(0.76, 0.78, 0.80), rough=0.68, metallic=0.0, normal=0.0),
    "exhibit_pebble": dict(slot=None, color=(0.88, 0.87, 0.84), rough=0.88, metallic=0.0, normal=0.0),
    "exhibit_basswood": dict(slot=None, color=(0.84, 0.68, 0.44), rough=0.52, metallic=0.0, normal=0.0),
    "exhibit_dark_frame": dict(slot=None, color=(0.15, 0.17, 0.20), rough=0.36, metallic=0.55, normal=0.0),
}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_img(path, colorspace='sRGB'):
    img = bpy.data.images.load(os.path.abspath(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def get_or_create_gltf_output_group():
    ng = bpy.data.node_groups.get("glTF Material Output")
    if ng is not None:
        return ng
    ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    ng.interface.new_socket(name="Occlusion", in_out='INPUT', socket_type='NodeSocketFloat')
    ng.nodes.new("NodeGroupInput")
    return ng


def strip_suffix(name):
    if not name:
        return ""
    parts = name.split(".")
    if len(parts) > 1 and parts[-1].isdigit():
        return ".".join(parts[:-1])
    return name


def get_ancestor_chain(obj):
    names = []
    cur = obj
    while cur is not None:
        names.append(strip_suffix(cur.name))
        cur = cur.parent
    names.reverse()
    return "/".join(names)


def detect_bucket(obj, model_name):
    chain = get_ancestor_chain(obj)
    for bucket in PROTECTED_BUCKETS:
        if bucket in chain:
            return bucket
        # Also match tail token when Forma nests parent/child separately
        if "/" in bucket:
            head, tail = bucket.split("/", 1)
            if head in chain and tail in chain:
                return bucket
    return model_name


def configure_scalar_material(mat, orig_color=None, orig_emissive=None, orig_alpha=1.0):
    base_name = strip_suffix(mat.name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if base_name in ("reflective_glass", "exhibit_coral_glass"):
        col = orig_color[:3] if orig_color else (0.28, 0.38, 0.46)
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.18 if base_name == "exhibit_coral_glass" else 0.06
        bsdf.inputs["Metallic"].default_value = 0.08 if base_name == "exhibit_coral_glass" else 0.14
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = orig_alpha
        if orig_alpha < 0.85 and hasattr(mat, "blend_method"):
            mat.blend_method = 'BLEND'
        return

    if base_name in ("window_shoji", "classroom_interior", "lantern_silk", "exhibit_led_glow", "exhibit_canal_blue", "exhibit_red_quote"):
        col = orig_color[:3] if orig_color else (1.0, 0.88, 0.65)
        emi = orig_emissive[:3] if orig_emissive else col
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.26 if base_name in ("exhibit_canal_blue", "exhibit_led_glow") else 0.48
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emi, 1.0)
            strength_map = {
                "window_shoji": 0.45,
                "exhibit_led_glow": 1.45,
                "exhibit_canal_blue": 0.55,
                "exhibit_red_quote": 0.45,
            }
            bsdf.inputs["Emission Strength"].default_value = strength_map.get(base_name, 0.85)
        return

    spec = MAT_SPECS.get(base_name)
    if spec:
        bsdf.inputs["Base Color"].default_value = (*spec["color"], 1.0)
        bsdf.inputs["Roughness"].default_value = spec["rough"]
        bsdf.inputs["Metallic"].default_value = spec["metallic"]
    else:
        col = orig_color[:3] if orig_color else (0.65, 0.65, 0.65)
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.72
        bsdf.inputs["Metallic"].default_value = 0.0


def canonicalize_materials():
    """Deduplicates material.001 clones into canonical scalar PBR materials."""
    canonical = {}
    orig_props = {}

    for mat in list(bpy.data.materials):
        if not mat or mat.name.startswith("Dots"):
            continue
        base_name = strip_suffix(mat.name)
        if base_name not in orig_props:
            orig_color = None
            orig_emissive = None
            orig_alpha = 1.0
            if mat.use_nodes:
                bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                if bsdf:
                    orig_color = tuple(bsdf.inputs["Base Color"].default_value)
                    orig_alpha = bsdf.inputs["Alpha"].default_value if "Alpha" in bsdf.inputs else 1.0
                    if "Emission Strength" in bsdf.inputs and bsdf.inputs["Emission Strength"].default_value > 0.05:
                        orig_emissive = tuple(bsdf.inputs["Emission Color"].default_value)
            orig_props[base_name] = (orig_color, orig_emissive, orig_alpha)

        if base_name not in canonical:
            mat.name = base_name
            canonical[base_name] = mat

    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH' or not obj.data:
            continue
        for idx, mat in enumerate(obj.data.materials):
            if not mat:
                continue
            bname = strip_suffix(mat.name)
            if bname in canonical:
                obj.data.materials[idx] = canonical[bname]

    for bname, mat in canonical.items():
        oc, oe, oa = orig_props.get(bname, (None, None, 1.0))
        configure_scalar_material(mat, orig_color=oc, orig_emissive=oe, orig_alpha=oa)

    return canonical


def set_box_uvs(obj, scale=0.42, *, column=False, side_roof=False):
    mesh = obj.data
    if not mesh or not hasattr(mesh, "polygons"):
        return
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    if column:
        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        if column and az < 0.5:
            # Wood grain runs along U. Unwrap one turn without a stretched seam.
            centre = face.calc_center_median()
            turn = math.atan2(centre.y - cy, centre.x - cx) / math.tau
            for loop in face.loops:
                co = loop.vert.co
                v = math.atan2(co.y - cy, co.x - cx) / math.tau
                loop[uv_layer].uv = (co.z * scale, v + round(turn - v))
            continue
        for loop in face.loops:
            co = loop.vert.co
            if side_roof and az >= ax and az >= ay:
                # Tile channels run along V, down the east/west slopes.
                loop[uv_layer].uv = (co.y * scale, -co.x * scale)
            elif az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ax >= ay and ax >= az:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)
    bm.to_mesh(mesh)
    bm.free()


def add_box_part(name, center, size, mat):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * size[0] + center[0]
        v.co.y = v.co.y * size[1] + center[1]
        v.co.z = v.co.z * size[2] + center[2]
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.012, segments=1, affect='EDGES')
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def enrich_architecture(model_name, canonical_mats):
    mat_timber = canonical_mats.get("aged_timber")
    if mat_timber is None:
        mat_timber = bpy.data.materials.new("aged_timber")
        configure_scalar_material(mat_timber)
        canonical_mats["aged_timber"] = mat_timber
    mat_vermilion = canonical_mats.get("vermilion_wood", mat_timber)
    mat_gold = canonical_mats.get("gold_ornament")

    if model_name == "dacheng_hall":
        add_box_part("dacheng/in_panel_n", (0.0, 12.35, 3.80), (28.9, 0.10, 3.72), mat_timber)
        add_box_part("dacheng/in_panel_w", (-14.48, 5.9, 3.80), (0.10, 13.0, 3.72), mat_timber)
        add_box_part("dacheng/in_panel_e", (14.48, 5.9, 3.80), (0.10, 13.0, 3.72), mat_timber)
        for px in (-12.0, -8.2, -4.2, 4.2, 8.2, 12.0):
            add_box_part(f"dacheng/pilaster_{px}", (px, 12.26, 3.55), (0.24, 0.16, 4.45), mat_vermilion)
        # Keep the central double-eave clerestory nave OPEN so the authentic Suzhou stepped timber trusses
        # (扁作七架梁/五架梁/三架梁/瓜柱/脊桁) and upper high windows remain completely visible from inside!
        if mat_gold:
            add_box_part("dacheng/in_frieze_n", (0.0, 12.22, 5.62), (28.8, 0.14, 0.14), mat_gold)

    elif model_name == "ancient_mingluntang":
        add_box_part("minglun/in_panel_n", (0.0, 4.26, 2.75), (20.1, 0.10, 4.05), mat_timber)
        add_box_part("minglun/in_panel_w", (-10.08, 0.4, 2.75), (0.10, 7.8, 4.05), mat_timber)
        add_box_part("minglun/in_panel_e", (10.08, 0.4, 2.75), (0.10, 7.8, 4.05), mat_timber)
        add_box_part("minglun/in_ceiling", (0.0, 0.4, 4.82), (20.1, 7.7, 0.14), mat_timber)


def merge_meshes_by_bucket_and_material(model_name, canonical_mats):
    """
    Merges all meshes sharing (bucket, material) into single world-baked meshes parented under
    clean bucket Empty nodes. Cuts Draw Calls by 85-95% while keeping protected nodes intact!
    """
    scene = bpy.context.scene

    # First make all mesh data single-user so world transform baking doesn't mutate shared data
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.make_single_user(type='SELECTED_OBJECTS', object=True, obdata=True)

    # Collect world-space meshes grouped by (bucket, mat_name)
    groups = {}
    old_objs = list(scene.objects)
    mesh_count_before = 0

    for obj in old_objs:
        if obj.type != 'MESH' or not obj.data or len(obj.data.polygons) == 0:
            continue
        mesh_count_before += 1
        bucket = detect_bucket(obj, model_name)
        mat = obj.data.materials[0] if len(obj.data.materials) > 0 and obj.data.materials[0] else None
        mat_name = strip_suffix(mat.name) if mat else "default"

        # Bake world matrix directly into vertices; flip winding ONLY if mirrored (det < 0)
        mw = obj.matrix_world.copy()
        is_mirrored = mw.determinant() < 0
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(mw)
        if is_mirrored:
            obj.data.flip_normals()

        key = (bucket, mat_name)
        groups.setdefault(key, []).append(obj)

    # Remove all old Empties
    for obj in old_objs:
        if obj.type != 'MESH':
            bpy.data.objects.remove(obj, do_unlink=True)

    # Create clean bucket Empty containers (avoid '/' which Three.js GLTFLoader strips from node names!)
    bucket_empties = {}
    for bucket, _ in groups.keys():
        if bucket not in bucket_empties:
            safe_bucket = bucket.replace("/", "__")
            emp = bpy.data.objects.new(safe_bucket, None)
            scene.collection.objects.link(emp)
            bucket_empties[bucket] = emp

    # Merge each (bucket, mat_name) group preserving Forma's strict outward-oriented normals!
    merged_objs = []
    for (bucket, mat_name), objs in sorted(groups.items()):
        # Use part names while they still exist. Keep the same draw groups,
        # AO channel and shared textures for every other building.
        hall_uv = model_name == "dacheng_hall" and mat_name in ("vermilion_wood", "dark_roof_tile")
        bm = bmesh.new()
        for src in objs:
            if hall_uv:
                part = strip_suffix(src.name)
                set_box_uvs(src, 0.26 if mat_name == "dark_roof_tile" else 0.42,
                            column=part.startswith("col_"),
                            side_roof=part in ("hip_w", "hip_e", "lower_roof_w", "lower_roof_e"))
            bm.from_mesh(src.data)
            bpy.data.objects.remove(src, do_unlink=True)

        # Do NOT call bmesh.ops.recalc_face_normals on multi-island architectural meshes (can invert boxes!)
        safe_bucket = bucket.replace("/", "__")
        clean_name = f"{safe_bucket}__{mat_name}"
        new_mesh = bpy.data.meshes.new(clean_name)
        bm.to_mesh(new_mesh)
        bm.free()

        mat = canonical_mats.get(mat_name)
        if mat is not None:
            new_mesh.materials.append(mat)

        new_obj = bpy.data.objects.new(clean_name, new_mesh)
        new_obj.parent = bucket_empties[bucket]
        scene.collection.objects.link(new_obj)

        uv_scale = 0.60 if mat_name in ("dark_roof_tile", "ridge_tile") else 0.42
        if bucket == "dacheng_hall" and mat_name == "granite_stone":
            uv_scale = 0.18  # Larger courses on the terrace and steps.
        if bucket == "panchi_bridge":
            # The paving atlas has about 17 courses. Keep the large deck stones
            # and smaller vertical courses aligned across adjacent mesh islands.
            uv_scale = {"granite_stone": 0.12, "panchi_ashlar": 0.17,
                        "panchi_limestone": 0.65}.get(mat_name, uv_scale)
        if not hall_uv:
            set_box_uvs(new_obj, scale=uv_scale)
        merged_objs.append(new_obj)

    # Clean up unused mesh data blocks
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)

    return mesh_count_before, len(merged_objs), merged_objs


def bake_cycles_ao(model_name, tex_size=512):
    """Bake Cycles + OIDN Ambient Occlusion onto UVMap_AO (channel 1) -> glTF Occlusion."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    if scene.world is None:
        scene.world = bpy.data.worlds.new("AOWorld")
    scene.world.light_settings.distance = 2.4

    bake_objs = []
    for o in scene.objects:
        if o.type != 'MESH' or not o.data or len(o.data.polygons) == 0:
            continue
        mat_names = {strip_suffix(m.name) for m in o.data.materials if m}
        if "reflective_glass" in mat_names:
            continue
        if "UVMap_AO" not in o.data.uv_layers:
            o.data.uv_layers.new(name="UVMap_AO")
        o.data.uv_layers.active = o.data.uv_layers["UVMap_AO"]
        if "UVMap" in o.data.uv_layers:
            o.data.uv_layers["UVMap"].active_render = True
        bake_objs.append(o)

    if not bake_objs:
        return None

    bpy.ops.object.select_all(action='DESELECT')
    for o in bake_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bake_objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.015, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')

    ao_img = bpy.data.images.new(f"{model_name}_ao", width=tex_size, height=tex_size, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'
    ao_img.pack()

    gltf_grp = get_or_create_gltf_output_group()
    wired_mats = set()

    for o in bake_objs:
        for mat in o.data.materials:
            if not mat or not mat.use_nodes or mat.name in wired_mats:
                continue
            wired_mats.add(mat.name)
            nt = mat.node_tree

            uv_node = nt.nodes.new("ShaderNodeUVMap")
            uv_node.uv_map = "UVMap_AO"

            ao_tex = nt.nodes.new("ShaderNodeTexImage")
            ao_tex.image = ao_img
            ao_tex.name = "__AO_BAKE_TARGET__"
            nt.links.new(uv_node.outputs["UV"], ao_tex.inputs["Vector"])

            gltf_out = nt.nodes.new("ShaderNodeGroup")
            gltf_out.node_tree = gltf_grp
            nt.links.new(ao_tex.outputs["Color"], gltf_out.inputs["Occlusion"])

            nt.nodes.active = ao_tex

    scene.cycles.bake_type = 'AO'
    scene.render.bake.margin = 4
    scene.render.bake.use_clear = True
    bpy.ops.object.bake(type='AO')

    ao_img.pack()

    for o in bake_objs:
        if "UVMap" in o.data.uv_layers:
            o.data.uv_layers.active = o.data.uv_layers["UVMap"]

    return ao_img


def attach_preview_pbr(pbr_dir):
    """Temporarily binds graded 512px PBR textures for Cycles preview PNG ONLY (never exported to GLB)."""
    for mat in bpy.data.materials:
        if not mat or not mat.use_nodes:
            continue
        spec = MAT_SPECS.get(strip_suffix(mat.name))
        if not spec or not spec.get("slot"):
            continue
        slot_dir = os.path.join(pbr_dir, spec["slot"])
        diff_p = os.path.join(slot_dir, "diff.webp")
        if not os.path.exists(diff_p):
            diff_p = os.path.join(slot_dir, "diff.jpg")
        nor_p = os.path.join(slot_dir, "nor_gl.webp")
        if not os.path.exists(nor_p):
            nor_p = os.path.join(slot_dir, "nor_gl.jpg")
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        if os.path.exists(diff_p):
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = load_img(diff_p, 'sRGB')
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs["Factor"].default_value = 1.0
            # Roof tile is already offline graded to dark cool Daiwa; keep preview brightness faithful
            t = (0.95, 0.96, 1.0) if spec["slot"] == "roof_tile" else spec["color"]
            mix.inputs[7].default_value = (*t, 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs[6])
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
        if os.path.exists(nor_p) and spec["normal"] > 0:
            tex_n = nt.nodes.new("ShaderNodeTexImage")
            tex_n.image = load_img(nor_p, 'Non-Color')
            nor = nt.nodes.new("ShaderNodeNormalMap")
            nor.inputs["Strength"].default_value = spec["normal"]
            nt.links.new(tex_n.outputs["Color"], nor.inputs["Color"])
            nt.links.new(nor.outputs["Normal"], bsdf.inputs["Normal"])


def render_preview(preview_png, pbr_dir):
    attach_preview_pbr(pbr_dir)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    world = scene.world or bpy.data.worlds.new("PrevW")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.70, 0.80, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    sun = bpy.data.lights.new("PrevSun", type='SUN')
    sun.energy = 3.5
    sun.angle = math.radians(5)
    so = bpy.data.objects.new("PrevSun", sun)
    so.rotation_euler = (math.radians(46), math.radians(18), math.radians(-38))
    scene.collection.objects.link(so)

    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for o in scene.objects:
        if o.type == 'MESH':
            for corner in o.bound_box:
                wc = o.matrix_world @ Vector(corner)
                mins.x, mins.y, mins.z = min(mins.x, wc.x), min(mins.y, wc.y), min(mins.z, wc.z)
                maxs.x, maxs.y, maxs.z = max(maxs.x, wc.x), max(maxs.y, wc.y), max(maxs.z, wc.z)
    center = (mins + maxs) * 0.5
    diag = (maxs - mins).length

    cam_d = bpy.data.cameras.new("PrevCam")
    cam_o = bpy.data.objects.new("PrevCam", cam_d)
    cam_o.location = center + Vector((diag * 0.62, -diag * 0.86, diag * 0.44))
    cam_o.rotation_euler = (center - cam_o.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o
    scene.render.resolution_x = 768
    scene.render.resolution_y = 576
    scene.render.image_settings.file_format = 'PNG'
    os.makedirs(os.path.dirname(os.path.abspath(preview_png)), exist_ok=True)
    scene.render.filepath = os.path.abspath(preview_png)
    bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--textures", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--preview", default=None)
    args = parser.parse_args(argv)

    clear_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.input))

    canonical_mats = canonicalize_materials()
    enrich_architecture(args.name, canonical_mats)
    before_cnt, after_cnt, _ = merge_meshes_by_bucket_and_material(args.name, canonical_mats)

    if args.name in BAKE_LIST:
        bake_cycles_ao(args.name, tex_size=BAKE_LIST[args.name])

    # Export ultra-lightweight GLB (scalar PBR + unique Cycles AO only; ZERO shared PBR textures packed!)
    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(args.output),
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_yup=True,
        export_image_format='JPEG',
        export_jpeg_quality=82,
    )

    if args.preview:
        render_preview(args.preview, args.textures)

    size_kb = os.path.getsize(args.output) / 1024.0
    print(f"[BLENDER ARCH OK] {args.name}: {before_cnt}->{after_cnt} meshes, {size_kb:.1f} KB -> {args.output}")


if __name__ == "__main__":
    main()
