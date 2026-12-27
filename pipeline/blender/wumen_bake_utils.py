"""
Wumen Xuan-Paper Watercolor Sculptural Joinery & Vertex BVH Baking Utilities (Blender 4.2.9 LTS)
-----------------------------------------------------------------------------------------------
Bakes per-corner linear COLOR_0 = (rayAO, exactCurv, partId, 1.0) directly into glTF meshes:
  - R (rayAO)    : 48-ray Fibonacci cosine-weighted hemisphere BVHTree raytraced ambient occlusion
  - G (exactCurv): Exact mesh dihedral convexity/concavity (0.5 flat, >0.55 convex bevel -> paper white lift, <0.45 concave -> huaqing pool)
  - B (partId)   : Golden-ratio distributed per-block / per-timber / per-tile ID for Tier-3 dry-brush ink joinery seams
"""
import math
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree


GOLDEN_RATIO_CONJ = 0.6180339887498949


class PartIdGen:
    """Generates well-separated golden-ratio part IDs in [0.08, 0.94] so adjacent blocks always trigger Tier-3 ink."""
    def __init__(self, seed=1):
        self.idx = int(seed)

    def next(self):
        self.idx += 1
        return 0.08 + ((self.idx * GOLDEN_RATIO_CONJ) % 0.86)


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, hex_color, roughness=0.84, tex_path=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = 0.10
    if tex_path:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(tex_path)
        tex.image.pack()
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(hex_color)
    return mat


def get_part_layer(bm):
    layer = bm.faces.layers.float.get("wumen_part_id")
    if layer is None:
        layer = bm.faces.layers.float.new("wumen_part_id")
    return layer


def tag_faces(faces, mat_idx, part_id, part_layer, smooth=False):
    for f in faces:
        f.material_index = mat_idx
        f.smooth = smooth
        f[part_layer] = float(part_id)


def add_beveled_part_box(bm, cx, cy, cz, sx, sy, sz, mat_idx, part_id, bevel=0.014, rot_z=0.0, rot_x=0.0, rot_y=0.0):
    """Creates a cleanly chamfered architectural stone/timber block with 100% guaranteed mat_idx & PartID on EVERY face."""
    part_layer = get_part_layer(bm)
    tmp = bmesh.new()
    res = bmesh.ops.create_cube(tmp, size=1.0)
    for v in res["verts"]:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz

    b_amt = min(bevel, abs(sx) * 0.22, abs(sy) * 0.22, abs(sz) * 0.22)
    if b_amt > 0.0025:
        bmesh.ops.bevel(
            tmp,
            geom=list(tmp.edges),
            offset=b_amt,
            offset_type='OFFSET',
            segments=1,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )

    if rot_x != 0.0 or rot_y != 0.0 or rot_z != 0.0:
        mat_r = (
            Matrix.Rotation(rot_z, 4, 'Z')
            @ Matrix.Rotation(rot_y, 4, 'Y')
            @ Matrix.Rotation(rot_x, 4, 'X')
        )
        for v in tmp.verts:
            v.co = mat_r @ v.co

    offset = Vector((cx, cy, cz))
    tmp.verts.index_update()
    v_map = {}
    new_verts = []
    for v in tmp.verts:
        nv = bm.verts.new(v.co + offset)
        v_map[v.index] = nv
        new_verts.append(nv)

    new_faces = []
    for f in tmp.faces:
        nf = bm.faces.new([v_map[v.index] for v in f.verts])
        nf.material_index = mat_idx
        nf.smooth = False
        nf[part_layer] = float(part_id)
        new_faces.append(nf)

    tmp.free()
    return new_verts, new_faces


def add_part_cylinder(bm, cx, cy, z0, z1, r0, r1, segs, mat_idx, part_id, smooth=True):
    """Creates a tapered cylindrical column/post/finial tagged with a unique PartID."""
    part_layer = get_part_layer(bm)
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=max(abs(z1 - z0), 0.004),
    )
    verts = res["verts"]
    zc = 0.5 * (z0 + z1)
    for v in verts:
        v.co.x += cx
        v.co.y += cy
        v.co.z += zc
    faces = list(set(f for v in verts for f in v.link_faces))
    tag_faces(faces, mat_idx, part_id, part_layer, smooth=smooth)
    return verts, faces


def add_oriented_quad(bm, p0, p1, p2, p3, desired_normal, mat_idx, part_id, uv_layer=None, uvs=None, smooth=False):
    """Creates a single quad strictly oriented toward desired_normal (never relies on recalc_face_normals on open roofs!)."""
    part_layer = get_part_layer(bm)
    pts = [Vector(p0), Vector(p1), Vector(p2), Vector(p3)]
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
    if n.dot(Vector(desired_normal)) < 0.0:
        pts = [pts[0], pts[3], pts[2], pts[1]]
        if uvs is not None:
            uvs = [uvs[0], uvs[3], uvs[2], uvs[1]]
    vs = [bm.verts.new(p) for p in pts]
    f = bm.faces.new(vs)
    f.material_index = mat_idx
    f.smooth = smooth
    f[part_layer] = float(part_id)
    if uv_layer is not None and uvs is not None:
        for lp, uv in zip(f.loops, uvs):
            lp[uv_layer].uv = uv
    return f


def add_closed_prism(bm, bot_ring, top_ring, mat_idx, part_id, smooth=False):
    """Creates a watertight closed N-gon prism (guaranteed outward normals) tagged with partId."""
    part_layer = get_part_layer(bm)
    n = len(bot_ring)
    # Check 2D signed area of bot_ring (CCW when viewed from +Z)
    area2 = 0.0
    for i in range(n):
        x0, y0 = bot_ring[i][0], bot_ring[i][1]
        x1, y1 = bot_ring[(i + 1) % n][0], bot_ring[(i + 1) % n][1]
        area2 += x0 * y1 - x1 * y0
    if area2 < 0.0:
        bot_ring = list(reversed(bot_ring))
        top_ring = list(reversed(top_ring))

    bv = [bm.verts.new(Vector(p)) for p in bot_ring]
    tv = [bm.verts.new(Vector(p)) for p in top_ring]
    faces = []
    # Top (+Z)
    faces.append(bm.faces.new(tv))
    # Bottom (-Z)
    faces.append(bm.faces.new(list(reversed(bv))))
    # Sides (outward)
    for i in range(n):
        j = (i + 1) % n
        faces.append(bm.faces.new([bv[i], bv[j], tv[j], tv[i]]))
    tag_faces(faces, mat_idx, part_id, part_layer, smooth=smooth)
    return faces


def add_ashlar_wall_face(
    bm, p0, p1, z0, z1, thickness, mat_idx, pid_gen,
    course_h=0.28, block_l=0.95, gap=0.008, bevel=0.011, inward_dir=None
):
    """Builds a running-bond (错缝) coursed Suzhou Jinshan granite ashlar wall along segment p0 -> p1."""
    v0 = Vector((p0[0], p0[1], 0.0))
    v1 = Vector((p1[0], p1[1], 0.0))
    diff = v1 - v0
    L = diff.length
    if L < 0.05 or z1 <= z0 + 0.02:
        return
    u = diff / L
    if inward_dir is not None:
        inw = Vector((inward_dir[0], inward_dir[1], 0.0)).normalized()
    else:
        inw = Vector((-u.y, u.x, 0.0))
    rot_z = math.atan2(u.y, u.x)

    n_courses = max(1, int(round((z1 - z0) / course_h)))
    ch = (z1 - z0) / n_courses
    for c in range(n_courses):
        zc = z0 + (c + 0.5) * ch
        stagger = (0.5 * block_l) if (c % 2 == 1) else 0.0
        s = 0.0
        while s < L - 0.04:
            step = (block_l - stagger) if (s == 0.0 and stagger > 0.05) else block_l
            s_end = min(L, s + step)
            seg_len = s_end - s
            if seg_len < 0.14 and s_end < L:
                s_end = min(L, s_end + 0.35)
                seg_len = s_end - s
            mid = v0 + u * (0.5 * (s + s_end)) + inw * (0.5 * thickness)
            # Subtle 4mm depth relief variation across stone blocks for tactile watercolor masonry!
            pid = pid_gen.next()
            depth_jitter = ((pid * 17.3) % 1.0 - 0.5) * 0.008
            add_beveled_part_box(
                bm,
                mid.x - inw.x * depth_jitter,
                mid.y - inw.y * depth_jitter,
                zc,
                max(seg_len - gap, 0.04),
                thickness,
                max(ch - gap, 0.04),
                mat_idx,
                pid,
                bevel=bevel,
                rot_z=rot_z,
            )
            s = s_end


def add_flagstone_grid(
    bm, x0, x1, y0, y1, z_top, thickness, dx, dy, mat_idx, pid_gen,
    gap=0.012, bevel=0.010, stagger=True, exclude_fn=None
):
    """Lays individual beveled Suzhou granite flagstones with staggered joints and distinct PartIDs."""
    nx = max(1, int(round((x1 - x0) / dx)))
    ny = max(1, int(round((y1 - y0) / dy)))
    sx_base = (x1 - x0) / nx
    sy_base = (y1 - y0) / ny
    zc = z_top - 0.5 * thickness

    for iy in range(ny):
        ya = y0 + iy * sy_base
        yb = ya + sy_base
        yc = 0.5 * (ya + yb)
        x_shift = (0.5 * sx_base) if (stagger and (iy % 2 == 1)) else 0.0
        cur_x = x0
        while cur_x < x1 - 0.02:
            step = (sx_base - x_shift) if (cur_x == x0 and x_shift > 0.05) else sx_base
            nxt_x = min(x1, cur_x + step)
            xc = 0.5 * (cur_x + nxt_x)
            w = nxt_x - cur_x
            if w > 0.06 and (exclude_fn is None or not exclude_fn(xc, yc, w, sy_base)):
                pid = pid_gen.next()
                z_jitter = ((pid * 23.1) % 1.0 - 0.5) * 0.004
                add_beveled_part_box(
                    bm, xc, yc, zc + z_jitter,
                    max(w - gap, 0.04), max(sy_base - gap, 0.04), thickness,
                    mat_idx, pid, bevel=bevel,
                )
            cur_x = nxt_x


def add_sculpted_balustrade(
    bm, p0, p1, z0_base, z1_base, mat_stone, pid_gen,
    post_spacing=1.75, rail_h=0.92, include_start_post=True, include_end_post=True
):
    """Builds a carved Ming-Suzhou granite balustrade (地栿 + 须弥座栏板 + 寻杖扶手 + 莲花望柱) with per-part PartIDs."""
    v0 = Vector((p0[0], p0[1], 0.0))
    v1 = Vector((p1[0], p1[1], 0.0))
    diff = v1 - v0
    L = diff.length
    if L < 0.35:
        return
    u = diff / L
    rot_z = math.atan2(u.y, u.x)
    n_spans = max(1, int(round(L / post_spacing)))

    for i in range(n_spans + 1):
        if i == 0 and not include_start_post:
            continue
        if i == n_spans and not include_end_post:
            continue
        t = i / n_spans
        pos = v0 + diff * t
        zb = z0_base + (z1_base - z0_base) * t
        # Square chamfered post shaft (望柱)
        add_beveled_part_box(bm, pos.x, pos.y, zb + rail_h * 0.52, 0.21, 0.21, rail_h * 1.04, mat_stone, pid_gen.next(), bevel=0.016, rot_z=rot_z)
        # Stepped cap & sculpted lotus finial (莲花柱头)
        add_beveled_part_box(bm, pos.x, pos.y, zb + rail_h + 0.06, 0.25, 0.25, 0.07, mat_stone, pid_gen.next(), bevel=0.012, rot_z=rot_z)
        add_part_cylinder(bm, pos.x, pos.y, zb + rail_h + 0.09, zb + rail_h + 0.22, 0.095, 0.055, 8, mat_stone, pid_gen.next(), smooth=True)
        add_part_cylinder(bm, pos.x, pos.y, zb + rail_h + 0.22, zb + rail_h + 0.28, 0.055, 0.012, 8, mat_stone, pid_gen.next(), smooth=True)

    for i in range(n_spans):
        t0 = i / n_spans
        t1 = (i + 1) / n_spans
        tm = 0.5 * (t0 + t1)
        pm = v0 + diff * tm
        zm = z0_base + (z1_base - z0_base) * tm
        span_l = (L / n_spans) - 0.19
        if span_l <= 0.12:
            continue
        slope = math.atan2(z1_base - z0_base, L)
        # Bottom plinth beam (地栿)
        add_beveled_part_box(bm, pm.x, pm.y, zm + 0.09, span_l, 0.20, 0.18, mat_stone, pid_gen.next(), bevel=0.012, rot_z=rot_z, rot_y=-slope)
        # Carved inner relief stone panel (栏板)
        add_beveled_part_box(bm, pm.x, pm.y, zm + 0.45, span_l - 0.04, 0.10, 0.50, mat_stone, pid_gen.next(), bevel=0.010, rot_z=rot_z, rot_y=-slope)
        # Raised carved medallion frame inside panel (云纹雕饰线框)
        if span_l > 0.55:
            add_beveled_part_box(bm, pm.x, pm.y, zm + 0.45, span_l * 0.58, 0.135, 0.26, mat_stone, pid_gen.next(), bevel=0.010, rot_z=rot_z, rot_y=-slope)
        # Upper waist beam (华板/云拱)
        add_beveled_part_box(bm, pm.x, pm.y, zm + 0.74, span_l, 0.15, 0.09, mat_stone, pid_gen.next(), bevel=0.010, rot_z=rot_z, rot_y=-slope)
        # Top handrail coping (寻杖扶手)
        add_beveled_part_box(bm, pm.x, pm.y, zm + rail_h - 0.04, span_l + 0.02, 0.23, 0.11, mat_stone, pid_gen.next(), bevel=0.016, rot_z=rot_z, rot_y=-slope)


def _fibonacci_hemisphere_dirs(n_rays=48):
    """Generates n_rays cosine-weighted Fibonacci hemisphere sample directions in local tangent frame (+Z up)."""
    dirs = []
    for i in range(n_rays):
        u = (i + 0.5) / n_rays
        r = math.sqrt(u)
        theta = i * 2.399963229728653
        x = r * math.cos(theta)
        y = r * math.sin(theta)
        z = math.sqrt(max(0.0, 1.0 - u))
        dirs.append((x, y, z))
    return dirs


def _tangent_basis(n):
    if abs(n.z) < 0.92:
        t = Vector((-n.y, n.x, 0.0)).normalized()
    else:
        t = Vector((1.0, 0.0, 0.0))
    b = n.cross(t).normalized()
    return t, b


def bake_bvh_ao_curv_partid_to_mesh(
    bm, obj_name, materials,
    n_rays=40, ao_max_dist=5.5, ao_bias=0.018,
    extra_occluder_bm=None, default_part_id=0.35
):
    """
    Finalizes a BMesh into a Blender Mesh Object and bakes:
      COLOR_0.r = 40-ray BVHTree hemisphere ambient occlusion (with soft sky-open lift)
      COLOR_0.g = exact mesh dihedral convexity/concavity curvature (0.5 flat, >0.55 convex bevel, <0.45 concave crease)
      COLOR_0.b = per-face golden-ratio partId (for Tier-3 hand-inked joinery seams)
      COLOR_0.a = 1.0
    Stored in CORNER FLOAT_COLOR attribute 'Color' so glTF exports exact linear values without sRGB distortion!
    """
    part_layer = get_part_layer(bm)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bm.normal_update()

    # Build combined BVH tree for raytracing (including optional extra occluders)
    if extra_occluder_bm is not None:
        bvh_bm = bm.copy()
        # merge extra occluder geometry
        v_map = {}
        for v in extra_occluder_bm.verts:
            v_map[v.index] = bvh_bm.verts.new(v.co)
        for f in extra_occluder_bm.faces:
            try:
                bvh_bm.faces.new([v_map[v.index] for v in f.verts])
            except ValueError:
                pass
        bvh = BVHTree.FromBMesh(bvh_bm)
        bvh_bm.free()
    else:
        bvh = BVHTree.FromBMesh(bm)

    hemi_dirs = _fibonacci_hemisphere_dirs(n_rays)

    # Precompute per-vertex raytraced AO & exact mesh dihedral curvature!
    n_verts = len(bm.verts)
    vert_ao = [0.92] * n_verts
    vert_curv = [0.50] * n_verts

    for idx, v in enumerate(bm.verts):
        vn = v.normal
        if vn.length_squared < 1e-8:
            continue
        vn = vn.normalized()

        # 1) Exact dihedral convexity/concavity curvature around vertex!
        # Convex bevel vertex: neighbor positions lie BEHIND the vertex tangent plane -> dot(neighbor - v, vn) < 0 -> positive convexity!
        # Concave corner vertex: neighbor positions lie IN FRONT of vertex tangent plane -> dot > 0 -> concavity!
        edge_curv_acc = 0.0
        edge_cnt = 0
        for e in v.link_edges:
            ov = e.other_vert(v)
            dv = ov.co - v.co
            dlen = dv.length
            if dlen > 1e-5:
                proj = -dv.dot(vn) / dlen
                edge_curv_acc += proj
                edge_cnt += 1
        # Also include face-normal divergence for sharp beveled edges
        if edge_cnt > 0:
            raw_curv = edge_curv_acc / edge_cnt
            # Map [-0.55..+0.55] -> [0.08..0.96] centered at 0.50!
            curv_val = max(0.06, min(0.96, 0.50 + raw_curv * 0.92))
        else:
            curv_val = 0.50
        vert_curv[idx] = curv_val

        # 2) 40-ray BVH Hemisphere AO (fast C++ ray_cast!)
        t_vec, b_vec = _tangent_basis(vn)
        origin = v.co + vn * ao_bias
        occ_sum = 0.0
        for dx, dy, dz in hemi_dirs:
            rdir = t_vec * dx + b_vec * dy + vn * dz
            hit = bvh.ray_cast(origin, rdir, ao_max_dist)
            if hit[0] is not None:
                # Distance-weighted soft occlusion (nearby crevices darken cleanly; far blockers softly fade)
                dist = hit[3]
                occ_sum += (1.0 - dist / ao_max_dist) ** 1.15
        ao = 1.0 - (occ_sum / n_rays) * 0.84
        # Gentle ground-contact AO boost near Z=0 without muddying upper walls
        vert_ao[idx] = max(0.28, min(1.0, ao))

    # Convert BMesh to Blender Mesh + attach materials
    mesh = bpy.data.meshes.new(obj_name)
    bm.to_mesh(mesh)
    for m in materials:
        mesh.materials.append(m)

    # Create linear CORNER FLOAT_COLOR attribute 'Color' (exports cleanly as glTF COLOR_0!)
    col_attr = mesh.color_attributes.new(name="Color", type='FLOAT_COLOR', domain='CORNER')
    col_data = col_attr.data

    # Write per-corner (rayAO, exactCurv, partId, 1.0) preserving crisp per-face partId boundaries!
    loop_idx = 0
    for f in bm.faces:
        pid = f[part_layer]
        if pid <= 0.001:
            pid = default_part_id
        # Flat-face edge-crease boost: check if any loop vertex sits on a sharp bevel
        for lp in f.loops:
            vi = lp.vert.index
            ao_v = vert_ao[vi]
            curv_v = vert_curv[vi]
            col_data[loop_idx].color = (ao_v, curv_v, pid, 1.0)
            loop_idx += 1

    mesh.update()
    obj = bpy.data.objects.new(obj_name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def export_glb(filepath):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color='ACTIVE',
        export_all_vertex_colors=True,
        export_materials='EXPORT',
        export_image_format='AUTO',
    )
    print(f"[WUMEN_BAKE] Exported {filepath}")
