"""
Headless Blender 4.2 High-Craft 9-Class Stylized-Anatomical Rigged Character Generator
Generates 9 lightweight, Cycles-AO-baked, 19-bone A-Pose SkinnedMesh GLBs (< 450 KB each after Meshopt):
  Modern (2026 Suzhou Pingjiang Experimental School):
    1. char_modern_student_m.glb  (Grade-5 Boy: layered short hair, Pingjiang uniform, knotted red scarf, strapped backpack, sneakers)
    2. char_modern_student_f.glb  (Grade-5 Girl: bangs + high ponytail, uniform + pleated skirt + socks, knotted red scarf, backpack)
    3. char_modern_teacher_m.glb  (Male Teacher: side-part hair, open-rim glasses, tailored blazer + tie + lanyard, smart tablet)
    4. char_modern_teacher_f.glb  (Female Teacher: low chignon bun + bangs, open-rim glasses, fitted blazer + knee skirt + lanyard, tablet)
    5. char_modern_parent_m.glb   (Male Parent: natural short hair, casual collared jacket + knit sweater, crossbody bag)
    6. char_modern_parent_f.glb   (Female Parent: shoulder-length layered hair, belted trench coat + lapels, shoulder tote bag)
    7. char_modern_guard.glb      (School Security Guard: peaked security cap + shield, duty jacket + hi-vis reflective vest, boots)
  Ancient (Ming Jiajing 1541 Changzhou County School):
    8. char_ming_teacher.glb      (Ming Jiaoyu: authentic stepped Wushamao + wings, 3-tuft beard, Yuanlingpao + embroidered crane Buzi,
                                   wide Pipa sleeves with recessed cuffs, jade-plaque belt, white-soled Zao boots, folding fan)
    9. char_ming_student.glb      (Ming Shengyuan: folded Sifang Pingdingjin + Wangjin, authentic right-over-left y-lapel Lanshan with
                                   black trim + waist pleat seam + tasseled black sash, cloth scholar shoes, thread-bound Classics book)

Architecture & iGPU Performance Contract:
  - Single-primitive SkinnedMesh & single 512x512 textured atlas per actor -> 1 Draw Call per character!
  - True Cycles + OIDN baked UVMap_AO (channel 1 -> glTF Occlusion) for crisp cloth/collar/facial depth!
  - True anatomical coordinates: Front = -Y (exports +Z), Up = +Z (exports +Y), Left = +X, Right = -X!
  - Clean 32-deg A-Pose rest posture + region-tagged anatomical skinning -> zero armpit collapse or hip notches!
  - 12 biomechanical NLA AnimationClips: Idle, Walk, Jog, Sit, Lecture, Bow, Wave, RaiseHand, SitRaiseHand, Calisthenics, Talk, UmbrellaWalk.
"""

import argparse
import math
import os
import sys
import tempfile
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector


ALL_ROLES = (
    "modern_student_m",
    "modern_student_f",
    "modern_teacher_m",
    "modern_teacher_f",
    "modern_parent_m",
    "modern_parent_f",
    "modern_guard",
    "ming_teacher",
    "ming_student",
)


# ---------------------------------------------------------------------------
# Role Configuration Catalog
# ---------------------------------------------------------------------------
ROLE_CONFIGS = {
    "modern_student_m": {
        "height": 1.48,
        "body_type": "child_m",
        "gender": "m",
        "era": "modern",
        "head_scale": 1.04,
        "shoulder_w": 0.168,
        "waist_w": 0.128,
        "hip_w": 0.136,
        "chest_d": 0.095,
        "torso_hem_z": 0.505,
        "skirt_style": None,
        "wide_sleeve": False,
        "hairstyle": "boy_short",
        "face_style": "student_m",
        "skin_col": (0.93, 0.77, 0.65),
        "robe_col": (0.12, 0.20, 0.38),      # Pingjiang navy uniform jacket
        "pants_col": (0.14, 0.19, 0.30),     # Navy athletic trousers
        "trim_col": (0.17, 0.49, 0.68),      # Lake-blue sporty stripes/cuffs
        "shirt_col": (0.95, 0.94, 0.91),     # Crisp white collar/inner
        "scarf_col": (0.84, 0.14, 0.14),     # Young Pioneer Red Scarf
        "hair_col": (0.06, 0.05, 0.055),
        "shoe_col": (0.92, 0.92, 0.90),
        "sole_col": (0.20, 0.24, 0.32),
        "bag_col": (0.18, 0.35, 0.54),
        "emblem_kind": "school_crest",
    },
    "modern_student_f": {
        "height": 1.45,
        "body_type": "child_f",
        "gender": "f",
        "era": "modern",
        "head_scale": 1.04,
        "shoulder_w": 0.156,
        "waist_w": 0.120,
        "hip_w": 0.134,
        "chest_d": 0.090,
        "torso_hem_z": 0.520,
        "skirt_style": "pleated_school",
        "wide_sleeve": False,
        "hairstyle": "girl_ponytail",
        "face_style": "student_f",
        "skin_col": (0.95, 0.80, 0.69),
        "robe_col": (0.13, 0.22, 0.40),
        "pants_col": (0.11, 0.17, 0.31),     # Pleated navy skirt
        "trim_col": (0.19, 0.53, 0.72),      # Lake-blue collar/cuff accent
        "shirt_col": (0.96, 0.95, 0.93),     # Crisp white collar + crew socks
        "scarf_col": (0.86, 0.14, 0.15),     # Red Scarf + ponytail scrunchie
        "hair_col": (0.065, 0.052, 0.055),
        "shoe_col": (0.94, 0.93, 0.92),
        "sole_col": (0.76, 0.78, 0.82),
        "bag_col": (0.68, 0.29, 0.35),       # Berry-rose ergonomic backpack
        "emblem_kind": "school_crest",
    },
    "modern_teacher_m": {
        "height": 1.75,
        "body_type": "adult_m",
        "gender": "m",
        "era": "modern",
        "head_scale": 0.96,
        "shoulder_w": 0.212,
        "waist_w": 0.155,
        "hip_w": 0.168,
        "chest_d": 0.118,
        "torso_hem_z": 0.470,
        "skirt_style": None,
        "wide_sleeve": False,
        "hairstyle": "man_sidepart",
        "face_style": "teacher_m",
        "skin_col": (0.90, 0.74, 0.62),
        "robe_col": (0.18, 0.24, 0.33),      # Tailored slate-navy blazer
        "pants_col": (0.15, 0.17, 0.21),     # Charcoal dress trousers
        "trim_col": (0.19, 0.50, 0.66),      # Teacher lanyard blue
        "shirt_col": (0.95, 0.95, 0.93),
        "scarf_col": (0.48, 0.16, 0.18),     # Burgundy silk tie
        "hair_col": (0.06, 0.055, 0.06),
        "shoe_col": (0.13, 0.10, 0.09),      # Polished dark leather oxford
        "sole_col": (0.08, 0.07, 0.07),
        "bag_col": (0.16, 0.18, 0.22),       # Tablet frame
        "emblem_kind": "neutral",
    },
    "modern_teacher_f": {
        "height": 1.64,
        "body_type": "adult_f",
        "gender": "f",
        "era": "modern",
        "head_scale": 0.96,
        "shoulder_w": 0.178,
        "waist_w": 0.128,
        "hip_w": 0.164,
        "chest_d": 0.110,
        "torso_hem_z": 0.495,
        "skirt_style": "knee_pencil",
        "wide_sleeve": False,
        "hairstyle": "woman_chignon",
        "face_style": "teacher_f",
        "skin_col": (0.94, 0.79, 0.68),
        "robe_col": (0.42, 0.27, 0.30),      # Elegant muted rose-plum blazer
        "pants_col": (0.17, 0.18, 0.22),     # Tailored charcoal knee skirt
        "trim_col": (0.20, 0.52, 0.68),      # Lanyard
        "shirt_col": (0.96, 0.94, 0.90),     # Ivory silk blouse
        "scarf_col": (0.76, 0.60, 0.46),     # Soft blouse collar accent
        "hair_col": (0.075, 0.055, 0.05),
        "shoe_col": (0.18, 0.14, 0.13),      # Commuter loafers
        "sole_col": (0.10, 0.09, 0.09),
        "bag_col": (0.17, 0.19, 0.23),
        "emblem_kind": "neutral",
    },
    "modern_parent_m": {
        "height": 1.74,
        "body_type": "adult_m",
        "gender": "m",
        "era": "modern",
        "head_scale": 0.96,
        "shoulder_w": 0.214,
        "waist_w": 0.162,
        "hip_w": 0.172,
        "chest_d": 0.122,
        "torso_hem_z": 0.465,
        "skirt_style": None,
        "wide_sleeve": False,
        "hairstyle": "man_casual",
        "face_style": "parent_m",
        "skin_col": (0.89, 0.72, 0.59),
        "robe_col": (0.26, 0.34, 0.42),      # Smart casual commuter jacket
        "pants_col": (0.19, 0.21, 0.25),
        "trim_col": (0.22, 0.28, 0.34),
        "shirt_col": (0.85, 0.83, 0.78),     # Warm oatmeal knit sweater
        "scarf_col": (0.38, 0.28, 0.22),
        "hair_col": (0.065, 0.06, 0.06),
        "shoe_col": (0.22, 0.20, 0.19),
        "sole_col": (0.84, 0.82, 0.78),
        "bag_col": (0.28, 0.22, 0.18),       # Brown leather messenger bag
        "emblem_kind": "neutral",
    },
    "modern_parent_f": {
        "height": 1.63,
        "body_type": "adult_f",
        "gender": "f",
        "era": "modern",
        "head_scale": 0.96,
        "shoulder_w": 0.176,
        "waist_w": 0.130,
        "hip_w": 0.168,
        "chest_d": 0.110,
        "torso_hem_z": 0.565,                # Ends cleanly inside belted trench waist -> seamless flared coat skirt!
        "skirt_style": "coat_flare",
        "wide_sleeve": False,
        "hairstyle": "woman_shoulder",
        "face_style": "parent_f",
        "skin_col": (0.94, 0.79, 0.68),
        "robe_col": (0.66, 0.56, 0.44),      # Classic camel trench coat
        "pants_col": (0.16, 0.17, 0.20),     # Slim ankle trousers
        "trim_col": (0.54, 0.44, 0.34),      # Trench belt/lapel accent
        "shirt_col": (0.94, 0.91, 0.85),     # Cream turtleneck knit
        "scarf_col": (0.72, 0.40, 0.36),     # Soft terracotta scarf accent
        "hair_col": (0.09, 0.065, 0.055),
        "shoe_col": (0.22, 0.16, 0.13),      # Ankle loafers
        "sole_col": (0.10, 0.09, 0.09),
        "bag_col": (0.36, 0.24, 0.19),       # Structured tote bag
        "emblem_kind": "neutral",
    },
    "modern_guard": {
        "height": 1.76,
        "body_type": "adult_m",
        "gender": "m",
        "era": "modern",
        "head_scale": 0.95,
        "shoulder_w": 0.222,
        "waist_w": 0.165,
        "hip_w": 0.174,
        "chest_d": 0.124,
        "torso_hem_z": 0.475,
        "skirt_style": None,
        "wide_sleeve": False,
        "hairstyle": "guard_cap",
        "face_style": "guard",
        "skin_col": (0.87, 0.69, 0.56),
        "robe_col": (0.10, 0.16, 0.28),      # Crisp deep-navy security uniform
        "pants_col": (0.09, 0.13, 0.22),     # Duty trousers
        "trim_col": (0.68, 0.86, 0.16),      # Hi-vis fluorescent safety vest
        "shirt_col": (0.82, 0.88, 0.94),     # Light blue uniform shirt collar
        "scarf_col": (0.78, 0.82, 0.86),     # Silver reflective tape bands
        "hair_col": (0.06, 0.055, 0.055),
        "shoe_col": (0.08, 0.08, 0.09),      # Polished black duty boots
        "sole_col": (0.05, 0.05, 0.06),
        "bag_col": (0.08, 0.13, 0.23),       # Peaked security cap fabric
        "emblem_kind": "guard_badge",
    },
    "ming_teacher": {
        "height": 1.75,
        "body_type": "adult_m",
        "gender": "m",
        "era": "ancient",
        "head_scale": 0.96,
        "shoulder_w": 0.214,
        "waist_w": 0.166,
        "hip_w": 0.180,
        "chest_d": 0.122,
        "torso_hem_z": 0.565,
        "skirt_style": "ming_robe",
        "wide_sleeve": True,
        "hairstyle": "ming_wushamao",
        "face_style": "ming_teacher",
        "skin_col": (0.89, 0.73, 0.60),
        "robe_col": (0.13, 0.33, 0.37),      # Ming teal-azure Yuanlingpao official robe
        "pants_col": (0.11, 0.27, 0.31),     # Matching robe under-skirt
        "trim_col": (0.08, 0.17, 0.21),      # Deep cyan-slate sleeve/hem accent
        "shirt_col": (0.95, 0.93, 0.88),     # White inner Zhongdan collar & cuff edge
        "scarf_col": (0.74, 0.24, 0.18),     # Vermilion silk cord accent
        "hair_col": (0.08, 0.075, 0.08),     # Black gauze cap / dark hair
        "shoe_col": (0.08, 0.08, 0.095),     # Black satin Zao boots
        "sole_col": (0.91, 0.89, 0.85),      # Thick white layered cloth boot sole
        "bag_col": (0.07, 0.07, 0.085),      # Wushamao black gauze
        "emblem_kind": "ming_buzi",
    },
    "ming_student": {
        "height": 1.68,
        "body_type": "youth_m",
        "gender": "m",
        "era": "ancient",
        "head_scale": 0.98,
        "shoulder_w": 0.194,
        "waist_w": 0.148,
        "hip_w": 0.164,
        "chest_d": 0.110,
        "torso_hem_z": 0.565,
        "skirt_style": "ming_lanshan",
        "wide_sleeve": True,
        "hairstyle": "ming_fangjin",
        "face_style": "ming_student",
        "skin_col": (0.92, 0.77, 0.65),
        "robe_col": (0.58, 0.72, 0.68),      # Celadon-jade Ming Shengyuan Lanshan
        "pants_col": (0.53, 0.67, 0.63),     # Matching celadon lower skirt
        "trim_col": (0.08, 0.09, 0.11),      # Authentic Zao-black collar/cuff/hem borders
        "shirt_col": (0.95, 0.94, 0.89),     # White Zhongdan collar & white scholar socks
        "scarf_col": (0.10, 0.11, 0.14),     # Black silk Taodai waist sash
        "hair_col": (0.055, 0.05, 0.055),
        "shoe_col": (0.10, 0.10, 0.12),      # Scholar cloth shoes
        "sole_col": (0.90, 0.88, 0.84),      # White stitched cloth sole
        "bag_col": (0.14, 0.22, 0.42),       # Indigo thread-bound Four Books cover
        "emblem_kind": "neutral",
    },
}


# ---------------------------------------------------------------------------
# Atlas 4x4 Tile Layout (512x512, 128x128 tiles; TL 2x2 = 256x256 Face)
# Blender bottom-up (col in 0..3, row_bl in 0..3)
# ---------------------------------------------------------------------------
ATLAS_TILES = {
    "face":         (0.0,   0.5,   0.5,   1.0),    # TL 256x256 (Canvas x:0..256,   y:0..256)
    "primary":      (0.5,   0.75,  0.75,  1.0),    # (2,3)      (Canvas x:256..384, y:0..128) -> Tintable Garment!
    "pants":        (0.75,  0.75,  1.0,   1.0),    # (3,3)      (Canvas x:384..512, y:0..128) -> Tintable Pants/Skirt!
    "hair":         (0.5,   0.5,   0.75,  0.75),   # (2,2)      (Canvas x:256..384, y:128..256)
    "emblem":       (0.75,  0.5,   1.0,   0.75),   # (3,2)      (Canvas x:384..512, y:128..256)
    "skin":         (0.0,   0.25,  0.25,  0.5),    # (0,1)      (Canvas x:0..128,   y:256..384)
    "shirt":        (0.25,  0.25,  0.5,   0.5),    # (1,1)      (Canvas x:128..256, y:256..384)
    "trim":         (0.5,   0.25,  0.75,  0.5),    # (2,1)      (Canvas x:256..384, y:256..384)
    "scarf":        (0.75,  0.25,  1.0,   0.5),    # (3,1)      (Canvas x:384..512, y:256..384)
    "shoe_upper":   (0.0,   0.0,   0.25,  0.25),   # (0,0)      (Canvas x:0..128,   y:384..512)
    "shoe_sole":    (0.25,  0.0,   0.5,   0.25),   # (1,0)      (Canvas x:128..256, y:384..512)
    "bag":          (0.5,   0.0,   0.75,  0.25),   # (2,0)      (Canvas x:256..384, y:384..512)
    # 4 sub-tiles inside (3,0) (64x64 each, Canvas x:384..512, y:384..512):
    "metal_dark":   (0.75,  0.0,   0.875, 0.125),  # Glasses rim, tablet screen, belt buckle
    "gold":         (0.875, 0.0,   1.0,   0.125),  # Gold ornaments, hairpin, cap cord, fan
    "paper":        (0.75,  0.125, 0.875, 0.25),   # Book pages, ID badge, white title slip
    "dark_shadow":  (0.875, 0.125, 1.0,   0.25),   # Recessed sleeve hollow, beard/hair shadow
}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def save_rgba_png(path, width, height, rgba_floats):
    img = bpy.data.images.new(os.path.basename(path), width=width, height=height, alpha=True)
    img.colorspace_settings.name = 'sRGB'
    img.pixels.foreach_set(np.asarray(rgba_floats, dtype=np.float32))
    img.filepath_raw = os.path.abspath(path)
    img.file_format = 'PNG'
    try:
        img.save()
    except RuntimeError:
        img.filepath_raw = os.path.join(tempfile.gettempdir(), os.path.basename(path))
        img.save()
    return img


def get_or_create_gltf_output_group():
    ng = bpy.data.node_groups.get("glTF Material Output")
    if ng is not None:
        return ng
    ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    ng.interface.new_socket(name="Occlusion", in_out='INPUT', socket_type='NodeSocketFloat')
    ng.nodes.new("NodeGroupInput")
    return ng


# ---------------------------------------------------------------------------
# Procedural Texture & High-Craft Face Portrait Painting (2x Supersampled)
# ---------------------------------------------------------------------------
def _smoothstep(edge0, edge1, x):
    diff = edge1 - edge0
    safe_diff = np.where(np.abs(diff) < 1e-6, 1e-6, diff)
    t = np.clip((x - edge0) / safe_diff, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def generate_face_portrait_array(face_style, skin_col):
    """
    Renders a 512x512 stylized semi-realistic East Asian portrait and 2x-box-downsamples
    to razor-sharp anti-aliased 256x256 RGBA (Blender bottom-up convention: v=0 bottom, v=1 top).
    Designed explicitly to avoid uncanny valley:
      - Soft upper-eyelid shadow across top of sclera & iris
      - Warm almond eye contour, double-eyelid crease, multi-tone iris + warm lower glow
      - Subtle warm ambient contour shading around nose sides, brow ridge, cheeks, chin
      - Expressive gentle smile with natural cupid's bow
    """
    S = 512
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    u = (xx + 0.5) / S
    v = (yy + 0.5) / S

    is_child = face_style in ("student_m", "student_f")
    is_female = face_style in ("student_f", "teacher_f", "parent_f")
    is_elder = face_style == "ming_teacher"
    is_guard = face_style == "guard"
    is_ming_s = face_style == "ming_student"

    skin_base = np.array(skin_col, dtype=np.float32) * np.array([1.01, 0.96, 0.92], dtype=np.float32)
    skin_hi = np.clip(skin_base * np.array([1.05, 1.03, 1.01], dtype=np.float32), 0.0, 1.0)
    skin_lo = np.clip(skin_base * np.array([0.86, 0.79, 0.74], dtype=np.float32), 0.0, 1.0)
    warm_shadow = np.clip(skin_base * np.array([0.74, 0.60, 0.54], dtype=np.float32), 0.0, 1.0)

    # 1. Soft facial ambient light wrap (bright forehead/cheeks/nose center, warmer shaded edges & jaw)
    rad = np.sqrt(((u - 0.5) * 1.15) ** 2 + ((v - 0.48) * 1.04) ** 2)
    grad_t = _smoothstep(0.08, 0.64, rad)[..., None]
    rgb = skin_hi * (1.0 - grad_t) + skin_lo * grad_t

    # Forehead & temple subtle warm gradient
    fore_sh = _smoothstep(0.74, 0.96, v)[..., None] * 0.16
    rgb = rgb * (1.0 - fore_sh) + warm_shadow * fore_sh

    # Subtle under-chin & jawline warm shadow
    chin_sh = _smoothstep(0.20, 0.04, v)[..., None] * 0.24
    rgb = rgb * (1.0 - chin_sh) + warm_shadow * chin_sh

    # 2. Natural subsurface cheek blush & nose-tip warmth
    blush_strength = 0.31 if is_child else (0.24 if is_female else 0.13)
    blush_col = np.array([0.94, 0.52, 0.47], dtype=np.float32) if (is_child or is_female) else np.array([0.85, 0.50, 0.43], dtype=np.float32)
    for cx in (0.31, 0.69):
        d = ((u - cx) / 0.115) ** 2 + ((v - 0.390) / 0.068) ** 2
        w = np.exp(-d * 1.45)[..., None] * blush_strength
        rgb = rgb * (1.0 - w) + blush_col * w
    # Tiny warm touch on nose tip
    d_nt = ((u - 0.5) / 0.036) ** 2 + ((v - 0.368) / 0.024) ** 2
    nt_w = np.exp(-d_nt * 1.6)[..., None] * (blush_strength * 0.42)
    rgb = rgb * (1.0 - nt_w) + blush_col * nt_w

    # 3. Sculpted orbital socket & nose bridge shading (matches sculpted mesh planes!)
    eye_v0 = 0.486
    eye_dx = 0.144
    for side in (-1, 1):
        ex = 0.5 + side * eye_dx
        d_orb = ((u - ex) / 0.095) ** 2 + ((v - (eye_v0 + 0.056)) / 0.038) ** 2
        orb_w = np.exp(-d_orb * 1.7)[..., None] * (0.16 if is_elder else 0.10)
        rgb = rgb * (1.0 - orb_w) + warm_shadow * orb_w
        d_ll = ((u - ex) / 0.072) ** 2 + ((v - (eye_v0 - 0.048)) / 0.015) ** 2
        ll_w = np.exp(-d_ll * 1.8)[..., None] * (0.11 if is_child or is_female else 0.07)
        rgb = rgb * (1.0 - ll_w) + warm_shadow * ll_w

    # Nose side soft shading & delicate bridge highlight + subtle nostrils
    for side in (-1, 1):
        d_nside = ((u - (0.5 + side * 0.032)) / 0.022) ** 2 + ((v - 0.425) / 0.075) ** 2
        w_ns = np.exp(-d_nside * 1.6)[..., None] * 0.12
        rgb = rgb * (1.0 - w_ns) + warm_shadow * w_ns
    d_nbridge = ((u - 0.5) / 0.016) ** 2 + ((v - 0.425) / 0.058) ** 2
    nb_w = np.exp(-d_nbridge * 1.8)[..., None] * 0.075
    rgb = np.clip(rgb + nb_w * np.array([1.0, 0.96, 0.92], dtype=np.float32), 0.0, 1.0)
    d_nbase = ((u - 0.5) / 0.038) ** 2 + ((v - 0.348) / 0.014) ** 2
    nbase_w = np.exp(-d_nbase * 2.0)[..., None] * 0.18
    rgb = rgb * (1.0 - nbase_w) + warm_shadow * nbase_w
    for side in (-1, 1):
        d_nos = ((u - (0.5 + side * 0.022)) / 0.010) ** 2 + ((v - 0.354) / 0.007) ** 2
        nos_w = np.exp(-d_nos * 2.2)[..., None] * 0.24
        rgb = rgb * (1.0 - nos_w) + np.array([0.46, 0.29, 0.23], dtype=np.float32) * nos_w

    # 4. Expressive Semi-Realistic Stylized Almond Eyes (centered at v=0.486, u=0.5 +- 0.144)
    eye_w = 0.086 if is_child else (0.082 if is_female else 0.078)
    eye_h_top = 0.048 if is_child else (0.044 if is_female else 0.036)
    eye_h_bot = 0.028 if is_child else (0.024 if is_female else 0.020)

    for side in (-1, 1):
        ex = 0.5 + side * eye_dx
        rx = (u - ex) * side  # positive toward outer temple
        xn = np.clip(rx / eye_w, -1.3, 1.3)

        # Asymmetric almond upper & lower lid curves (gently lifted outer corner)
        outer_lift = 0.007 * xn
        upper_lid = eye_v0 + outer_lift + eye_h_top * np.sqrt(np.clip(1.0 - (xn ** 2), 0.0, 1.0)) * (1.0 + 0.12 * xn)
        lower_lid = eye_v0 + outer_lift - eye_h_bot * np.sqrt(np.clip(1.0 - (xn ** 2), 0.0, 1.0)) * (1.0 - 0.10 * xn)

        in_x = _smoothstep(1.02, 0.88, np.abs(xn))
        in_top = _smoothstep(upper_lid + 0.004, upper_lid - 0.004, v)
        in_bot = _smoothstep(lower_lid - 0.004, lower_lid + 0.004, v)
        eye_mask = in_x * in_top * in_bot

        # Warm natural sclera with subtle pink inner corner
        sclera = np.empty((S, S, 3), dtype=np.float32)
        sclera[:] = np.array([0.94, 0.92, 0.90], dtype=np.float32)
        car_w = np.exp(-(((rx + eye_w * 0.85) / 0.020) ** 2 + ((v - eye_v0) / 0.018) ** 2) * 1.8)[..., None] * 0.35
        sclera = sclera * (1.0 - car_w) + np.array([0.86, 0.60, 0.56], dtype=np.float32) * car_w

        # Multi-layered warm East Asian chestnut-espresso iris
        iris_r = 0.040 if is_child else (0.037 if is_female else 0.033)
        iris_cy = eye_v0 + 0.004
        iris_d = np.sqrt(((u - ex) * 1.03) ** 2 + ((v - iris_cy) * 0.97) ** 2)
        iris_mask = _smoothstep(iris_r * 1.04, iris_r * 0.86, iris_d)

        limbal = _smoothstep(iris_r * 0.66, iris_r * 0.98, iris_d)[..., None]
        iris_col = np.empty((S, S, 3), dtype=np.float32)
        iris_col[:] = np.array([0.25, 0.145, 0.10], dtype=np.float32)
        low_glow = np.exp(-(((u - ex) / (iris_r * 0.72)) ** 2 + ((v - (iris_cy - iris_r * 0.42)) / (iris_r * 0.42)) ** 2) * 1.5)[..., None]
        iris_col = iris_col + low_glow * np.array([0.24, 0.14, 0.07], dtype=np.float32)
        iris_col = iris_col * (1.0 - limbal * 0.60) + np.array([0.075, 0.05, 0.045], dtype=np.float32) * (limbal * 0.60)

        # Pupil
        pup_mask = _smoothstep(iris_r * 0.48, iris_r * 0.34, iris_d)[..., None]
        iris_col = iris_col * (1.0 - pup_mask) + np.array([0.045, 0.035, 0.03], dtype=np.float32) * pup_mask

        eye_rgb = sclera * (1.0 - iris_mask[..., None]) + iris_col * iris_mask[..., None]

        # Soft upper-eyelid cast shadow across upper 34% of eye (friendly, natural, zero stare!)
        lid_dist = np.clip((upper_lid - v) / np.maximum(0.010, (upper_lid - lower_lid)), 0.0, 1.0)
        top_sh = _smoothstep(0.38, 0.0, lid_dist)[..., None] * 0.36
        eye_rgb = eye_rgb * (1.0 - top_sh) + np.array([0.20, 0.15, 0.17], dtype=np.float32) * top_sh

        # Dual lively catchlights
        c1 = np.exp(-(((u - (ex - 0.012)) / 0.0095) ** 2 + ((v - (iris_cy + 0.012)) / 0.0090) ** 2) * 2.1)[..., None]
        c2 = np.exp(-(((u - (ex + 0.009)) / 0.0055) ** 2 + ((v - (iris_cy - 0.010)) / 0.0052) ** 2) * 2.4)[..., None]
        eye_rgb = np.clip(eye_rgb + c1 * 0.78 + c2 * 0.30, 0.0, 1.0)

        rgb = rgb * (1.0 - eye_mask[..., None]) + eye_rgb * eye_mask[..., None]

        # Tapered dark upper lash line (clear & readable from gameplay distance!)
        lash_thick = (0.0078 if is_female else 0.0066) * (0.75 + 0.48 * _smoothstep(-0.7, 0.7, xn))
        lash_x = _smoothstep(1.12, 0.86, np.abs(xn - 0.04))
        lash_y = np.exp(-((v - (upper_lid + 0.0018)) / lash_thick) ** 2 * 1.7)
        lash_a = (lash_x * lash_y * 0.90)[..., None]
        rgb = rgb * (1.0 - lash_a) + np.array([0.08, 0.055, 0.05], dtype=np.float32) * lash_a

        # Subtle lower-lash outer shadow
        low_x = _smoothstep(0.95, 0.15, np.abs(xn - 0.35))
        low_y = np.exp(-((v - (lower_lid - 0.0020)) / 0.0048) ** 2 * 1.8)
        low_a = (low_x * low_y * (0.30 if is_female else 0.20))[..., None]
        rgb = rgb * (1.0 - low_a) + np.array([0.24, 0.16, 0.14], dtype=np.float32) * low_a

        # Delicate double-eyelid crease line above upper lid
        crease_v = upper_lid + (0.016 if is_female or is_child else 0.013)
        cr_x = _smoothstep(0.95, 0.65, np.abs(xn - 0.05))
        cr_y = np.exp(-((v - crease_v) / 0.0032) ** 2 * 2.0)
        cr_a = (cr_x * cr_y * 0.35)[..., None]
        rgb = rgb * (1.0 - cr_a) + warm_shadow * cr_a

    # 5. Natural Feathered Arched Eyebrows
    brow_col = (
        np.array([0.25, 0.22, 0.21], dtype=np.float32) if is_elder
        else np.array([0.12, 0.095, 0.085], dtype=np.float32)
    )
    brow_thick_base = 0.0105 if is_female else (0.0145 if is_guard else 0.0125)
    brow_v0 = 0.588 if is_child else (0.584 if is_female else 0.576)
    for side in (-1, 1):
        bx_c = 0.5 + side * 0.148
        rx = (u - bx_c) * side
        arch = 0.015 * np.sin(np.clip((rx + 0.080) / 0.16, 0.0, 1.0) * math.pi)
        if is_ming_s:
            arch += 0.011 * np.clip(rx / 0.08, -0.5, 1.0)
        brow_v = brow_v0 + arch - 0.016 * np.maximum(0.0, rx - 0.045) / 0.055
        taper = 1.0 - 0.45 * _smoothstep(0.020, 0.095, rx)
        b_th = brow_thick_base * taper
        bx_m = _smoothstep(0.098, 0.066, rx) * _smoothstep(-0.092, -0.058, rx)
        by_m = np.exp(-((v - brow_v) / b_th) ** 2 * 1.7)
        stroke_mod = 0.86 + 0.14 * np.sin((u * 180.0 + v * 65.0) * side)
        ba = (bx_m * by_m * stroke_mod * (0.76 if is_female else 0.84))[..., None]
        rgb = rgb * (1.0 - ba) + brow_col * ba

    # 6. Natural Warm Smiling Lips (with cupid's bow & soft under-lip shadow)
    mouth_v0 = 0.258
    mouth_w = 0.080 if is_child else (0.078 if is_female else 0.086)
    mx = (u - 0.5) / mouth_w
    smile_curve = 0.016 * (mx ** 2) * _smoothstep(1.3, 0.2, np.abs(mx))

    cupid = 0.0045 * np.cos(np.clip(mx * math.pi * 1.4, -math.pi, math.pi)) * _smoothstep(0.7, 0.0, np.abs(mx))
    u_lip_top = mouth_v0 + smile_curve + (0.016 if is_female else 0.0135) * np.sqrt(np.clip(1.0 - mx ** 2, 0.0, 1.0)) - cupid
    l_lip_bot = mouth_v0 + smile_curve - (0.020 if is_female else 0.017) * np.sqrt(np.clip(1.0 - (mx * 0.96) ** 2, 0.0, 1.0))
    lip_mid = mouth_v0 + smile_curve * 1.15

    lip_x = _smoothstep(1.04, 0.84, np.abs(mx))
    upper_lip_m = lip_x * _smoothstep(u_lip_top + 0.004, u_lip_top - 0.004, v) * _smoothstep(lip_mid - 0.003, lip_mid + 0.003, v)
    lower_lip_m = lip_x * _smoothstep(lip_mid + 0.003, lip_mid - 0.003, v) * _smoothstep(l_lip_bot - 0.004, l_lip_bot + 0.004, v)

    if is_female:
        up_col = np.array([0.80, 0.37, 0.37], dtype=np.float32)
        lo_col = np.array([0.87, 0.45, 0.44], dtype=np.float32)
        lip_alpha = 0.76
    elif is_child:
        up_col = np.array([0.82, 0.44, 0.41], dtype=np.float32)
        lo_col = np.array([0.88, 0.52, 0.48], dtype=np.float32)
        lip_alpha = 0.66
    else:
        up_col = np.array([0.70, 0.40, 0.36], dtype=np.float32)
        lo_col = np.array([0.76, 0.46, 0.42], dtype=np.float32)
        lip_alpha = 0.56

    rgb = rgb * (1.0 - upper_lip_m[..., None] * lip_alpha) + up_col * (upper_lip_m[..., None] * lip_alpha)
    rgb = rgb * (1.0 - lower_lip_m[..., None] * lip_alpha) + lo_col * (lower_lip_m[..., None] * lip_alpha)

    part_line = lip_x * np.exp(-((v - lip_mid) / 0.0032) ** 2 * 2.0) * 0.56
    rgb = rgb * (1.0 - part_line[..., None]) + np.array([0.40, 0.19, 0.17], dtype=np.float32) * part_line[..., None]
    ll_hi = np.exp(-(((u - 0.5) / 0.032) ** 2 + ((v - (mouth_v0 - 0.009)) / 0.0065) ** 2) * 1.8)[..., None] * (0.16 if is_female else 0.08)
    rgb = np.clip(rgb + ll_hi * np.array([1.0, 0.90, 0.88], dtype=np.float32), 0.0, 1.0)
    ul_sh = np.exp(-(((u - 0.5) / 0.048) ** 2 + ((v - (mouth_v0 - 0.030)) / 0.009) ** 2) * 1.8)[..., None] * 0.15
    rgb = rgb * (1.0 - ul_sh) + warm_shadow * ul_sh

    if is_elder:
        for side in (-1, 1):
            fx = (u - (0.5 + side * 0.088)) * side
            fv = (v - 0.315)
            d_nl = ((fx - fv * 0.32) / 0.009) ** 2 + (fv / 0.056) ** 2
            nl_w = np.exp(-d_nl * 2.0)[..., None] * 0.12
            rgb = rgb * (1.0 - nl_w) + warm_shadow * nl_w

    # 2x supersampled box downsample -> crisp 256x256 RGBA!
    rgb_256 = rgb.reshape(256, 2, 256, 2, 3).mean(axis=(1, 3))
    rgba_256 = np.concatenate([np.clip(rgb_256, 0.0, 1.0), np.ones((256, 256, 1), dtype=np.float32)], axis=-1)
    return rgba_256


def _make_fabric_tile(base_rgb, size=128, kind="twill", seed=7):
    """Generates a seamless 128x128 procedural material swatch (twill, silk, hair, leather, knit)."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    u = xx / size
    v = yy / size
    base = np.array(base_rgb, dtype=np.float32)
    tile = np.ones((size, size, 3), dtype=np.float32) * base

    if kind == "twill":
        # Subtle woven diagonal twill + gentle vertical drape shading
        diag = np.sin((xx + yy) * (2.0 * math.pi / 4.0)) * 0.026
        warp = np.sin(xx * (2.0 * math.pi / 3.0)) * 0.014
        weft = np.sin(yy * (2.0 * math.pi / 3.0)) * 0.012
        drape = (v - 0.5) * 0.05  # subtle top-to-bottom fabric shading
        mod = 1.0 + diag + warp + weft + drape
        tile = np.clip(tile * mod[..., None], 0.0, 1.0)
    elif kind == "silk":
        # Smooth Ming silk/cotton-linen with fine horizontal slub & subtle sheen
        slub = np.sin(yy * (2.0 * math.pi / 2.5)) * 0.018 + np.sin(xx * (2.0 * math.pi / 6.0)) * 0.010
        sheen = np.exp(-((v - 0.65) / 0.35) ** 2) * 0.045
        tile = np.clip(tile * (1.0 + slub + sheen)[..., None], 0.0, 1.0)
    elif kind == "hair":
        # Directional vertical brushed hair strands + soft anisotropic specular band!
        s1 = np.sin(xx * 0.95 + np.sin(yy * 0.06) * 1.4) * 0.14
        s2 = np.sin(xx * 2.15 + 1.3) * 0.09
        s3 = np.sin(xx * 4.30 + 0.7) * 0.05
        strand = 1.0 + s1 + s2 + s3
        # Warm soft highlight band around v=0.62 (hair sheen halo)
        halo = np.exp(-((v - 0.62) / 0.18) ** 2) * (0.55 + 0.45 * np.clip(s1 * 2.5 + 0.5, 0.0, 1.0))
        hi_col = np.clip(base * 2.1 + np.array([0.10, 0.08, 0.07], dtype=np.float32), 0.0, 0.42)
        tile = np.clip(tile * strand[..., None] + hi_col * (halo * 0.55)[..., None], 0.0, 1.0)
    elif kind == "skin":
        # Subtle warm organic skin tone gradient (no flat plastic)
        warm_v = 0.97 + 0.04 * np.sin(v * math.pi)
        fine = np.sin(xx * 1.3) * np.sin(yy * 1.3) * 0.008
        tile = np.clip(tile * (warm_v + fine)[..., None], 0.0, 1.0)
    elif kind == "leather":
        # Fine pebbled leather / oxford canvas grain
        g1 = np.sin(xx * 1.7 + np.sin(yy * 0.9)) * np.cos(yy * 1.6) * 0.032
        tile = np.clip(tile * (1.0 + g1 + (v - 0.5) * 0.04)[..., None], 0.0, 1.0)
    elif kind == "hivis":
        # High-visibility safety vest mesh texture
        mesh = (np.sin(xx * 1.57) * np.sin(yy * 1.57)) * 0.045
        tile = np.clip(tile * (1.0 + mesh)[..., None], 0.0, 1.0)
    else:
        tile = np.clip(tile, 0.0, 1.0)

    return np.concatenate([tile, np.ones((size, size, 1), dtype=np.float32)], axis=-1)


def _make_emblem_tile(emblem_kind, cfg, size=128):
    """Generates a crisp 128x128 role emblem tile (Ming Buzi rank badge, Pingjiang crest, or Guard shield)."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    u = (xx + 0.5) / size
    v = (yy + 0.5) / size

    if emblem_kind == "ming_buzi":
        # Authentic Ming civil official rank badge (Buzi): dark azure-teal brocade,
        # double gold key-fret border, seawater cliff waves below, auspicious clouds, golden crane/egret!
        rgb = np.ones((size, size, 3), dtype=np.float32) * np.array([0.07, 0.17, 0.23], dtype=np.float32)
        gold = np.array([0.90, 0.74, 0.30], dtype=np.float32)
        gold_hi = np.array([0.97, 0.86, 0.48], dtype=np.float32)
        turquoise = np.array([0.24, 0.58, 0.66], dtype=np.float32)
        crimson = np.array([0.74, 0.22, 0.18], dtype=np.float32)

        # Seawater cliff waves (Haishui Jiangya) at bottom
        wave_y = 0.23 + 0.032 * np.sin(u * 6.0 * math.pi)
        rgb[v < wave_y] = turquoise * 0.85
        wave2 = (v < wave_y) & (v > wave_y - 0.045)
        rgb[wave2] = np.array([0.84, 0.90, 0.88], dtype=np.float32)
        # Central mountain peak rising from waves
        peak = (v < 0.29 - np.abs(u - 0.5) * 0.72) & (v > 0.08)
        rgb[peak] = np.array([0.22, 0.45, 0.36], dtype=np.float32)

        # Red sun disc in upper corner
        sun = ((u - 0.76) ** 2 + (v - 0.78) ** 2) < (0.068 ** 2)
        rgb[sun] = crimson

        # Auspicious clouds (Xiangyun)
        for cx, cy, rx, ry in ((0.26, 0.76, 0.11, 0.045), (0.72, 0.42, 0.10, 0.04), (0.24, 0.44, 0.09, 0.038)):
            cl = (((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2) < 1.0
            rgb[cl] = gold * 0.88

        # Embroidered golden crane (body, outstretched wings, slender neck & crest)
        body = (((u - 0.50) / 0.16) ** 2 + ((v - 0.52) / 0.095) ** 2) < 1.0
        wing_l = (((u - 0.34) / 0.16) ** 2 + ((v - 0.60) / 0.065) ** 2) < 1.0
        wing_r = (((u - 0.66) / 0.15) ** 2 + ((v - 0.58) / 0.062) ** 2) < 1.0
        neck = (np.abs(u - 0.48 - (v - 0.58) * 0.35) < 0.032) & (v >= 0.56) & (v <= 0.74)
        head = (((u - 0.54) / 0.055) ** 2 + ((v - 0.74) / 0.042) ** 2) < 1.0
        tail = (((u - 0.35) / 0.08) ** 2 + ((v - 0.44) / 0.045) ** 2) < 1.0
        bird = body | wing_l | wing_r | neck | head | tail
        rgb[bird] = gold_hi
        # Subtle silk embroidery texture
        rgb = np.clip(rgb * (0.95 + 0.05 * np.sin((xx + yy) * 1.4))[..., None], 0.0, 1.0)

        # Double gold embroidered border
        outer_b = (u < 0.065) | (u > 0.935) | (v < 0.065) | (v > 0.935)
        inner_b = ((np.abs(u - 0.105) < 0.016) | (np.abs(u - 0.895) < 0.016) |
                   (np.abs(v - 0.105) < 0.016) | (np.abs(v - 0.895) < 0.016)) & (~outer_b)
        rgb[outer_b] = gold
        rgb[inner_b] = gold_hi
        return np.concatenate([rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    if emblem_kind == "school_crest":
        # Pingjiang Experimental School circular navy-gold-white heritage crest
        rgb = _make_fabric_tile(cfg["robe_col"], size=size, kind="twill")[..., :3]
        r = np.sqrt((u - 0.5) ** 2 + (v - 0.5) ** 2)
        ring_out = (r < 0.44) & (r > 0.36)
        disc_in = r <= 0.36
        rgb[ring_out] = np.array([0.88, 0.74, 0.32], dtype=np.float32)
        rgb[disc_in] = np.array([0.94, 0.95, 0.96], dtype=np.float32)
        # Stylised pavilion roof + ginkgo leaf motif inside crest
        roof = (v > 0.46) & (v < 0.64 - np.abs(u - 0.5) * 0.75) & (r < 0.30)
        base = (v > 0.34) & (v < 0.46) & (np.abs(u - 0.5) < 0.18)
        rgb[roof] = np.array([0.14, 0.36, 0.58], dtype=np.float32)
        rgb[base] = np.array([0.82, 0.60, 0.18], dtype=np.float32)
        return np.concatenate([rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    if emblem_kind == "guard_badge":
        # Silver-and-navy shield emblem for campus security cap & chest
        rgb = _make_fabric_tile(cfg["bag_col"], size=size, kind="twill")[..., :3]
        shield = (np.abs(u - 0.5) < (0.34 * np.clip((v - 0.12) / 0.45, 0.0, 1.0))) & (v > 0.14) & (v < 0.84)
        inner = (np.abs(u - 0.5) < (0.26 * np.clip((v - 0.18) / 0.42, 0.0, 1.0))) & (v > 0.20) & (v < 0.78)
        star = ((u - 0.5) ** 2 + (v - 0.55) ** 2) < (0.11 ** 2)
        rgb[shield] = np.array([0.82, 0.85, 0.89], dtype=np.float32)
        rgb[inner] = np.array([0.14, 0.28, 0.54], dtype=np.float32)
        rgb[star] = np.array([0.92, 0.78, 0.34], dtype=np.float32)
        return np.concatenate([rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    return _make_fabric_tile(cfg["robe_col"], size=size, kind="twill")


def generate_character_atlas(path, role, cfg):
    """Builds the unified 512x512 RGBA procedural fabric + high-craft face atlas."""
    W, H = 512, 512
    atlas = np.ones((H, W, 4), dtype=np.float32)

    # Top-Left 256x256: Face portrait (Blender y: 256..512, x: 0..256)
    face_rgba = generate_face_portrait_array(cfg["face_style"], cfg["skin_col"])
    atlas[256:512, 0:256, :] = face_rgba

    garment_kind = "silk" if cfg["era"] == "ancient" else "twill"
    trim_kind = "hivis" if role == "modern_guard" else garment_kind

    def put_tile(col, row_bl, rgba):
        x0, x1 = col * 128, (col + 1) * 128
        y0, y1 = row_bl * 128, (row_bl + 1) * 128
        atlas[y0:y1, x0:x1, :] = rgba

    put_tile(2, 3, _make_fabric_tile(cfg["robe_col"], 128, garment_kind))
    put_tile(3, 3, _make_fabric_tile(cfg["pants_col"], 128, garment_kind))
    put_tile(2, 2, _make_fabric_tile(cfg["hair_col"], 128, "hair"))
    put_tile(3, 2, _make_emblem_tile(cfg["emblem_kind"], cfg, 128))
    put_tile(0, 1, _make_fabric_tile(cfg["skin_col"], 128, "skin"))
    put_tile(1, 1, _make_fabric_tile(cfg["shirt_col"], 128, "silk"))
    put_tile(2, 1, _make_fabric_tile(cfg["trim_col"], 128, trim_kind))
    put_tile(3, 1, _make_fabric_tile(cfg["scarf_col"], 128, "silk"))
    put_tile(0, 0, _make_fabric_tile(cfg["shoe_col"], 128, "leather"))
    put_tile(1, 0, _make_fabric_tile(cfg["sole_col"], 128, "leather"))
    put_tile(2, 0, _make_fabric_tile(cfg["bag_col"], 128, "leather"))

    # 4 sub-tiles (64x64 each) in (3,0): x in [384,512], y_bl in [0,128]
    atlas[0:64,   384:448, :] = _make_fabric_tile((0.15, 0.16, 0.19), 64, "leather")   # metal_dark
    atlas[0:64,   448:512, :] = _make_fabric_tile((0.86, 0.70, 0.30), 64, "silk")      # gold
    atlas[64:128, 384:448, :] = _make_fabric_tile((0.94, 0.91, 0.84), 64, "silk")      # paper
    shadow_col = (0.34, 0.32, 0.31) if role == "ming_teacher" else (0.04, 0.04, 0.05)
    atlas[64:128, 448:512, :] = _make_fabric_tile(shadow_col, 64, "hair")              # dark_shadow / beard

    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    return save_rgba_png(path, W, H, atlas.reshape(-1))


# ---------------------------------------------------------------------------
# BMesh Anatomical Sculpting Helpers
# ---------------------------------------------------------------------------
def tile_uv(tile_name, u, v, pad=0.04):
    """Maps local (u,v) in [0,1] cleanly inside the atlas tile with mipmap-safe gutter padding."""
    u0, v0, u1, v1 = ATLAS_TILES[tile_name]
    du = (u1 - u0) * pad
    dv = (v1 - v0) * pad
    uc = u0 + du + max(0.0, min(1.0, u)) * (u1 - u0 - 2.0 * du)
    vc = v0 + dv + max(0.0, min(1.0, v)) * (v1 - v0 - 2.0 * dv)
    return (uc, vc)


class CharacterBuilder:
    """
    Accumulates anatomically sculpted bmesh sub-parts with per-part UV tile mapping
    and semantic skinning region tags (TORSO, HEAD_RIGID, ARM_L, ARM_R, LEG_L, LEG_R, SKIRT, RIGID:<bone>).
    """

    def __init__(self, cfg):
        self.cfg = cfg
        self.H = cfg["height"]
        self.s = self.H / 1.72
        self.parts = []  # list of (bm, region_tag)

    def new_part(self, region_tag):
        bm = bmesh.new()
        bm.loops.layers.uv.new("UVMap")
        self.parts.append((bm, region_tag))
        return bm

    def _assign_uvs(self, bm, faces, tile_name, mode="grid", uv_fn=None):
        uv_layer = bm.loops.layers.uv["UVMap"]
        for f in faces:
            f.smooth = True
            for l in f.loops:
                if uv_fn is not None:
                    u, v = uv_fn(l.vert.co)
                else:
                    co = l.vert.co
                    u = (co.x * 2.2 + 0.5) % 1.0
                    v = (co.z * 1.8) % 1.0
                l[uv_layer].uv = tile_uv(tile_name, u, v)

    def add_loft(self, bm, ring_pts_list, tile_per_ring, cap_start=False, cap_end=False,
                 cap_start_tile=None, cap_end_tile=None, flip=False):
        """
        Builds a smooth quad-strip loft through a list of vertex rings (equal vertex count per ring)
        with clean continuous seam-free UV mapping along (ring_angle, ring_height).
        """
        uv_layer = bm.loops.layers.uv["UVMap"]
        n_rings = len(ring_pts_list)
        n_seg = len(ring_pts_list[0])
        bm_rings = []
        for pts in ring_pts_list:
            bm_rings.append([bm.verts.new(p) for p in pts])

        for r in range(n_rings - 1):
            r0 = bm_rings[r]
            r1 = bm_rings[r + 1]
            tname = tile_per_ring[r]
            v0 = r / max(1, n_rings - 1)
            v1 = (r + 1) / max(1, n_rings - 1)
            for i in range(n_seg):
                i2 = (i + 1) % n_seg
                quad = (r0[i], r1[i], r1[i2], r0[i2]) if flip else (r0[i], r0[i2], r1[i2], r1[i])
                f = bm.faces.new(quad)
                f.smooth = True
                u0 = i / n_seg
                u1 = (i + 1) / n_seg
                uvs = [(u0, v0), (u0, v1), (u1, v1), (u1, v0)] if flip else [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                for lp, (uu, vv) in zip(f.loops, uvs):
                    lp[uv_layer].uv = tile_uv(tname, uu, vv)

        if cap_start:
            verts_c = list(reversed(bm_rings[0])) if not flip else list(bm_rings[0])
            f = bm.faces.new(verts_c)
            f.smooth = True
            t = cap_start_tile or tile_per_ring[0]
            for lp in f.loops:
                lp[uv_layer].uv = tile_uv(t, 0.5, 0.5)
        if cap_end:
            verts_c = list(bm_rings[-1]) if not flip else list(reversed(bm_rings[-1]))
            f = bm.faces.new(verts_c)
            f.smooth = True
            t = cap_end_tile or tile_per_ring[-1]
            for lp in f.loops:
                lp[uv_layer].uv = tile_uv(t, 0.5, 0.5)
        return bm_rings

    def add_box(self, bm, center, size, rot_euler=(0, 0, 0), bevel_amt=0.0, tile_name="primary", uv_planar_y=False):
        mat = Matrix.Translation(center) @ Euler(rot_euler).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
        verts = res["verts"]
        edges = list({e for v in verts for e in v.link_edges})
        if bevel_amt > 0.0:
            res_b = bmesh.ops.bevel(bm, geom=edges, offset=bevel_amt, segments=2, affect='EDGES', clamp_overlap=True)
            verts = [v for v in (set(verts) | set(res_b["verts"])) if v.is_valid]
        faces = list({f for v in verts if v.is_valid for f in v.link_faces})
        uv_layer = bm.loops.layers.uv["UVMap"]
        c_vec = Vector(center)
        sx, sy, sz = max(1e-4, size[0]), max(1e-4, size[1]), max(1e-4, size[2])
        for f in faces:
            f.smooth = True
            for lp in f.loops:
                rel = lp.vert.co - c_vec
                if uv_planar_y:
                    u = rel.x / sx + 0.5
                    v = rel.z / sz + 0.5
                    lp[uv_layer].uv = tile_uv(tile_name, u, v, pad=0.015)
                else:
                    u = (rel.x / sx + 0.5) * 0.7 + 0.15
                    v = (rel.z / sz + 0.5) * 0.7 + 0.15
                    lp[uv_layer].uv = tile_uv(tile_name, u, v)
        return faces

    def add_ribbon_lock(self, bm, ctrl_pts, widths, thicknesses, tile_name="hair", taper_tip=True, ref_center=None, radial_xy=False):
        """
        Sweeps a sculpted 3D ribbon/lock (6-point lenticular cross-section) along ctrl_pts.
        When ref_center is provided (e.g. skull center hc or chest axis), out_n ALWAYS aligns
        radially outward from the underlying body surface so ribbons hug organically and NEVER twist edge-on!
        """
        n_pts = len(ctrl_pts)
        rings = []
        for idx in range(n_pts):
            p = Vector(ctrl_pts[idx])
            if idx == 0:
                tang = (Vector(ctrl_pts[1]) - p).normalized()
            elif idx == n_pts - 1:
                tang = (p - Vector(ctrl_pts[idx - 1])).normalized()
            else:
                tang = (Vector(ctrl_pts[idx + 1]) - Vector(ctrl_pts[idx - 1])).normalized()

            if ref_center is not None:
                rc = Vector((ref_center.x, ref_center.y, p.z)) if radial_xy else Vector(ref_center)
                out_raw = p - rc
                if out_raw.length < 1e-4:
                    out_raw = Vector((0.0, -1.0, 0.0))
                out_n = (out_raw - tang * out_raw.dot(tang))
                if out_n.length < 1e-4:
                    out_n = Vector((0.0, -1.0, 0.0))
                out_n = out_n.normalized()
                side = tang.cross(out_n).normalized()
                out_n = side.cross(tang).normalized()
            else:
                up_ref = Vector((0.0, -1.0, 0.25)).normalized()
                if abs(tang.dot(up_ref)) > 0.92:
                    up_ref = Vector((1.0, 0.0, 0.0))
                side = tang.cross(up_ref).normalized()
                out_n = side.cross(tang).normalized()

            w = widths[idx] * (0.20 if (taper_tip and idx == n_pts - 1) else 1.0)
            th = thicknesses[idx] * (0.24 if (taper_tip and idx == n_pts - 1) else 1.0)
            ring = [
                p + side * w,
                p + side * (w * 0.52) + out_n * (th * 0.85),
                p - side * (w * 0.52) + out_n * (th * 0.85),
                p - side * w,
                p - side * (w * 0.52) - out_n * (th * 0.65),
                p + side * (w * 0.52) - out_n * (th * 0.65),
            ]
            rings.append(ring)

        tiles = [tile_name] * (n_pts - 1)
        self.add_loft(bm, rings, tiles, cap_start=True, cap_end=True)

    # -----------------------------------------------------------------------
    # 1. Anatomical Torso + Neck + Skirt / Coat Hem
    # -----------------------------------------------------------------------
    def build_torso(self):
        cfg = self.cfg
        H = self.H
        s = self.s
        bm = self.new_part("TORSO")

        sw = cfg["shoulder_w"] * s
        ww = cfg["waist_w"] * s
        hw = cfg["hip_w"] * s
        cd = cfg["chest_d"] * s
        is_f = cfg["gender"] == "f"
        is_child = cfg["body_type"].startswith("child")
        hem_z = cfg["torso_hem_z"] * H
        skirt_style = cfg["skirt_style"]

        bust = (0.015 * s) if (is_f and not is_child) else (0.005 * s if not is_child else 0.001 * s)
        hip_back = (0.014 * s) if (is_f and not is_child) else (0.008 * s)

        # Clean concentric outer clearance: jacket hem hangs cleanly outside pelvis/trousers/skirt top!
        hem_rx = hw * (1.08 if skirt_style is None else (1.07 if skirt_style in ("pleated_school", "knee_pencil") else 1.00))
        hem_ry = cd * (1.03 if skirt_style is None else (1.02 if skirt_style in ("pleated_school", "knee_pencil") else 0.94))

        sections = [
            # Hem return tucked cleanly inside jacket thickness (zero dark triangles poking through!)
            (hem_z + 0.008 * s, hem_rx * 0.92, hem_ry * 0.90, hem_ry * 0.90, 0.002 * s, 0.0, 0.002 * s, "primary"),
            (hem_z,             hem_rx * 1.00, hem_ry * 0.99, hem_ry * 1.03 + hip_back * 0.4, 0.002 * s, 0.0, 0.003 * s, "primary"),
            (hem_z + 0.036 * H, hw * 1.04,     cd * 0.97,     cd * 1.03 + hip_back * 0.6, 0.002 * s, 0.0, 0.004 * s, "primary"),
            # Waist taper (graceful lumbar inward curve on back)
            (0.600 * H,         ww * 1.03,     cd * 0.87,     cd * 0.85, 0.003 * s, 0.0, 0.006 * s, "primary"),
            (0.642 * H,         ww * 1.01,     cd * 0.89,     cd * 0.86, 0.002 * s, 0.0, 0.006 * s, "primary"),
            # Ribcage & mid-chest
            (0.692 * H,         (ww + sw) * 0.51, cd * 0.97,  cd * 0.95, -0.002 * s, bust * 0.55, 0.005 * s, "primary"),
            (0.736 * H,         sw * 0.94,     cd * 1.02,     cd * 0.98, -0.004 * s, bust * 1.00, 0.005 * s, "primary"),
            # Smoothly rounded anatomical deltoid / clavicle / trapezius shoulder slope (NO coat-hanger corner!)
            (0.768 * H,         sw * 0.97,     cd * 0.96,     cd * 0.96, -0.002 * s, bust * 0.35, 0.004 * s, "primary"),
            (0.790 * H,         sw * 0.91,     cd * 0.86,     cd * 0.88,  0.001 * s, 0.0, 0.003 * s, "primary"),
            (0.808 * H,         sw * 0.76,     cd * 0.74,     cd * 0.78,  0.004 * s, 0.0, 0.002 * s, "primary"),
            (0.822 * H,         sw * 0.54,     cd * 0.62,     cd * 0.66,  0.006 * s, 0.0, 0.001 * s, "primary"),
            (0.834 * H,         0.066 * s,     0.062 * s,     0.064 * s,  0.006 * s, 0.0, 0.0, "shirt" if cfg["era"] == "modern" and not is_child else "primary"),
            # Sculpted anatomical neck (warm skin emerging cleanly out of sculpted collar!)
            (0.844 * H,         0.052 * s,     0.050 * s,     0.052 * s,  0.005 * s, 0.0, 0.0, "skin"),
            (0.875 * H,         0.047 * s,     0.046 * s,     0.048 * s,  0.004 * s, 0.0, 0.0, "skin"),
            (0.902 * H,         0.046 * s,     0.046 * s,     0.048 * s,  0.004 * s, 0.0, 0.0, "skin"),
        ]

        n_ring = 24
        ring_pts = []
        tiles = []
        for idx, (z, rx, ry_f, ry_b, y_off, ch_b, sp_in, tname) in enumerate(sections):
            pts = []
            for i in range(n_ring):
                a = 2.0 * math.pi * i / n_ring
                ca = math.cos(a)
                sa = math.sin(a)
                sx = math.copysign(abs(ca) ** 0.92, ca) * rx
                ry = ry_f if sa < 0 else ry_b
                sy = math.copysign(abs(sa) ** 0.92, sa) * ry

                if sa < 0 and ch_b > 0:
                    dual = math.exp(-((abs(ca) - 0.42) / 0.32) ** 2) * (-sa)
                    sy -= ch_b * dual
                if sa > 0.65 and sp_in > 0:
                    sy -= sp_in * math.exp(-((ca / 0.22) ** 2)) * sa
                if idx in (1, 2) and cfg["era"] == "ancient":
                    sy += 0.003 * s * math.cos(6.0 * a)

                pts.append(Vector((sx, y_off + sy, z)))
            ring_pts.append(pts)
            if idx < len(sections) - 1:
                tiles.append(sections[idx + 1][7] if idx >= 11 else tname)

        self.add_loft(bm, ring_pts, tiles, cap_start=True, cap_end=True,
                      cap_start_tile="primary", cap_end_tile="skin")

        if skirt_style is not None:
            self._build_lower_skirt(skirt_style)

    def _build_lower_skirt(self, style):
        cfg = self.cfg
        H = self.H
        s = self.s
        bm = self.new_part("SKIRT")
        ww = cfg["waist_w"] * s
        hw = cfg["hip_w"] * s
        cd = cfg["chest_d"] * s

        if style == "pleated_school":
            # Crisp 16-pleat navy Pingjiang girls' school skirt tucked cleanly INSIDE jacket hem at top!
            n_ring = 32
            ring_pts = []
            specs = [
                (0.550 * H, ww * 0.92, cd * 0.84, 0.002 * s, 0.0),
                (0.515 * H, hw * 0.96, cd * 0.90, 0.003 * s, 0.003 * s),
                (0.475 * H, hw * 1.12, cd * 1.06, 0.004 * s, 0.008 * s),
                (0.410 * H, hw * 1.28, cd * 1.18, 0.005 * s, 0.012 * s),
                (0.348 * H, hw * 1.40, cd * 1.29, 0.005 * s, 0.014 * s),
                (0.355 * H, hw * 1.30, cd * 1.20, 0.005 * s, 0.004 * s),
            ]
            for z, rx, ry, y_off, pleat_amp in specs:
                pts = []
                for i in range(n_ring):
                    a = 2.0 * math.pi * i / n_ring
                    pl = pleat_amp if (i % 2 == 0) else -pleat_amp * 0.55
                    pts.append(Vector(((rx + pl) * math.cos(a), y_off + (ry + pl) * math.sin(a), z)))
                ring_pts.append(pts)
            self.add_loft(bm, ring_pts, ["pants"] * (len(specs) - 1), cap_start=True, cap_end=True, cap_end_tile="dark_shadow")

        elif style == "knee_pencil":
            # Tailored knee-length skirt cleanly tucked INSIDE female blazer hem at 0.54*H -> smooth flare at 0.48*H!
            n_ring = 24
            specs = [
                (0.540 * H, ww * 0.94, cd * 0.84),
                (0.488 * H, hw * 1.00, cd * 0.95),
                (0.440 * H, hw * 1.05, cd * 1.02),
                (0.375 * H, hw * 1.04, cd * 1.00),
                (0.305 * H, hw * 0.99, cd * 0.95),
                (0.312 * H, hw * 0.91, cd * 0.87),
            ]
            ring_pts = []
            for z, rx, ry in specs:
                pts = []
                for i in range(n_ring):
                    a = 2.0 * math.pi * i / n_ring
                    ca, sa = math.cos(a), math.sin(a)
                    sx = math.copysign(abs(ca) ** 0.94, ca) * rx
                    sy = math.copysign(abs(sa) ** 0.94, sa) * ry + (0.006 * s if sa > 0 else 0.0)
                    pts.append(Vector((sx, sy, z)))
                ring_pts.append(pts)
            self.add_loft(bm, ring_pts, ["pants"] * (len(specs) - 1), cap_start=True, cap_end=True, cap_end_tile="dark_shadow")

        elif style == "coat_flare":
            n_ring = 24
            specs = [
                (0.585 * H, ww * 1.06, cd * 0.94, 0.001 * s),
                (0.490 * H, hw * 1.14, cd * 1.08, 0.004 * s),
                (0.410 * H, hw * 1.25, cd * 1.17, 0.007 * s),
                (0.348 * H, hw * 1.33, cd * 1.23, 0.009 * s),
                (0.355 * H, hw * 1.23, cd * 1.13, 0.004 * s),
            ]
            ring_pts = []
            for z, rx, ry, wave in specs:
                pts = []
                for i in range(n_ring):
                    a = 2.0 * math.pi * i / n_ring
                    dr = wave * math.cos(5.0 * a)
                    pts.append(Vector(((rx + dr) * math.cos(a), (ry + dr) * math.sin(a), z)))
                ring_pts.append(pts)
            self.add_loft(bm, ring_pts, ["primary"] * (len(specs) - 1), cap_start=True, cap_end=True, cap_end_tile="dark_shadow")

        elif style in ("ming_robe", "ming_lanshan"):
            is_lan = (style == "ming_lanshan")
            n_ring = 28
            specs = [
                (0.585 * H, ww * 1.06, cd * 0.96, 0.002 * s, "primary"),
                (0.495 * H, hw * 1.12, cd * 1.08, 0.005 * s, "primary"),
                (0.430 * H, hw * (1.19 if is_lan else 1.16), cd * 1.15, 0.007 * s, "primary"),
                (0.320 * H, hw * 1.26, cd * 1.21, 0.009 * s, "primary"),
                (0.195 * H, hw * 1.33, cd * 1.26, 0.011 * s, "trim"),
                (0.140 * H, hw * 1.36, cd * 1.28, 0.011 * s, "trim"),
                (0.148 * H, hw * 1.26, cd * 1.19, 0.005 * s, "dark_shadow"),
            ]
            ring_pts = []
            tiles = []
            for idx, (z, rx, ry, wave, tname) in enumerate(specs):
                pts = []
                for i in range(n_ring):
                    a = 2.0 * math.pi * i / n_ring
                    fold = wave * math.cos(8.0 * a)
                    pts.append(Vector(((rx + fold) * math.cos(a), (ry + fold) * math.sin(a), z)))
                ring_pts.append(pts)
                if idx < len(specs) - 1:
                    tiles.append(specs[idx + 1][4] if idx >= 4 else tname)
            self.add_loft(bm, ring_pts, tiles, cap_start=True, cap_end=True, cap_end_tile="dark_shadow")

            if is_lan:
                lan_rings = []
                for dz, dr in ((-0.008 * s, 0.004 * s), (0.0, 0.010 * s), (0.008 * s, 0.004 * s)):
                    pts = []
                    for i in range(n_ring):
                        a = 2.0 * math.pi * i / n_ring
                        pts.append(Vector(((hw * 1.17 + dr) * math.cos(a), (cd * 1.14 + dr) * math.sin(a), 0.435 * H + dz)))
                    lan_rings.append(pts)
                self.add_loft(bm, lan_rings, ["primary", "primary"], cap_start=False, cap_end=False)

    # -----------------------------------------------------------------------
    # 2. A-Pose Anatomical Arms + Ming Wide Pipa Sleeves + Sculpted 5-Finger Hands
    # -----------------------------------------------------------------------
    def get_arm_chain_points(self, side_sign):
        """
        Returns exact A-Pose anatomical joint coordinates (32-deg outward abduction, slight elbow bend).
        True anatomical convention: side_sign = +1 for LEFT (.L, +X), -1 for RIGHT (.R, -X).
        """
        cfg = self.cfg
        H = self.H
        s = self.s
        sw = cfg["shoulder_w"] * s
        # Shoulder joint smoothly nestled inside rounded deltoid slope (no sharp boxy corners!)
        sh_in = Vector((side_sign * sw * 0.34, 0.002 * s, 0.786 * H))
        sh_pt = Vector((side_sign * sw * 0.90, 0.004 * s, 0.774 * H))
        arm_len_u = 0.168 * H
        arm_len_f = 0.150 * H
        hand_len = 0.092 * H
        ang_abd = math.radians(32.0)  # Clean 32-deg A-Pose!

        el_pt = sh_pt + Vector((
            side_sign * arm_len_u * math.sin(ang_abd),
            0.008 * s,
            -arm_len_u * math.cos(ang_abd),
        ))
        # Natural 7-deg slight forward forearm bend
        wr_pt = el_pt + Vector((
            side_sign * arm_len_f * math.sin(ang_abd * 0.92),
            -0.026 * s,
            -arm_len_f * math.cos(ang_abd * 0.92),
        ))
        hd_tip = wr_pt + Vector((
            side_sign * hand_len * math.sin(ang_abd * 0.85),
            -0.018 * s,
            -hand_len * math.cos(ang_abd * 0.85),
        ))
        return sh_in, sh_pt, el_pt, wr_pt, hd_tip

    def build_arms_and_hands(self):
        cfg = self.cfg
        s = self.s
        wide = cfg["wide_sleeve"]
        is_f = cfg["gender"] == "f"
        is_child = cfg["body_type"].startswith("child")
        arm_scale = 0.84 if is_child else (0.86 if is_f else 1.0)

        for side_str, sg in (("L", 1), ("R", -1)):
            bm = self.new_part(f"ARM_{side_str}")
            sh_in, sh_pt, el_pt, wr_pt, hd_tip = self.get_arm_chain_points(sg)

            # Build sleeve + arm loft from inner deltoid -> wrist
            if wide:
                # Authentic Ming Pipa / Wide draped sleeve with gravity catenary droop + recessed hollow cuff!
                stations = [
                    (sh_pt.lerp(sh_in, 0.35), 0.058 * s, 0.060 * s, 0.0,        "primary"),
                    (sh_pt,                   0.056 * s, 0.058 * s, 0.008 * s,  "primary"),
                    (sh_pt.lerp(el_pt, 0.45), 0.058 * s, 0.068 * s, 0.036 * s,  "primary"),
                    (el_pt,                   0.062 * s, 0.088 * s, 0.072 * s,  "primary"),
                    (el_pt.lerp(wr_pt, 0.55), 0.064 * s, 0.104 * s, 0.095 * s,  "primary"),
                    (el_pt.lerp(wr_pt, 0.90), 0.058 * s, 0.092 * s, 0.072 * s,  "trim"),
                    (wr_pt,                   0.054 * s, 0.084 * s, 0.058 * s,  "trim"),
                    # Recessed hollow dark inner sleeve opening!
                    (wr_pt.lerp(el_pt, 0.18), 0.044 * s, 0.066 * s, 0.042 * s,  "dark_shadow"),
                ]
                n_arm = 16
                ring_pts = []
                tiles = []
                for idx, (pt, r_fb, r_vert, droop, tname) in enumerate(stations):
                    p_prev = stations[max(0, idx - 1)][0]
                    p_next = stations[min(len(stations) - 1, idx + 1)][0]
                    t_dir = (p_next - p_prev)
                    if idx == len(stations) - 1:
                        t_dir = (wr_pt - el_pt)
                    t_dir = t_dir.normalized()
                    ax_fb = Vector((0, -1, 0))
                    ax_fb = (ax_fb - t_dir * ax_fb.dot(t_dir)).normalized()
                    ax_dn = t_dir.cross(ax_fb).normalized()
                    if ax_dn.z > 0:
                        ax_dn = -ax_dn
                    pts = []
                    for j in range(n_arm):
                        a = 2.0 * math.pi * j / n_arm
                        # Asymmetric teardrop droop: underside (sin>0 -> along ax_dn) hangs lower!
                        sa = math.sin(a)
                        ca = math.cos(a)
                        rad_d = r_vert + (droop if sa > 0 else 0.0)
                        off = ax_fb * (ca * r_fb) + ax_dn * (sa * rad_d + droop * 0.35)
                        pts.append(pt + off)
                    ring_pts.append(pts)
                    if idx < len(stations) - 1:
                        tiles.append(tname)
                self.add_loft(bm, ring_pts, tiles, cap_start=True, cap_end=True,
                              cap_start_tile="primary", cap_end_tile="dark_shadow")

                # White inner Zhongdan cuff & wrist emerging cleanly from inside the wide sleeve!
                inner_st = [
                    (wr_pt.lerp(el_pt, 0.24), 0.032 * s, 0.030 * s, "shirt"),
                    (wr_pt.lerp(el_pt, 0.04), 0.030 * s, 0.027 * s, "shirt"),
                    (wr_pt,                   0.024 * s, 0.020 * s, "skin"),
                ]
                self._loft_arm_tube(bm, inner_st, n_seg=12, flip=(sg < 0))
            else:
                # Tailored modern sleeve with deltoid curve, bicep/forearm taper, cuff & oval wrist!
                cuff_tile = "trim" if self.cfg["era"] == "modern" and self.cfg["body_type"].startswith("child") else "primary"
                stations = [
                    (sh_pt.lerp(sh_in, 0.38), 0.054 * s * arm_scale, 0.056 * s * arm_scale, "primary"),
                    (sh_pt,                   0.052 * s * arm_scale, 0.054 * s * arm_scale, "primary"),
                    (sh_pt.lerp(el_pt, 0.45), 0.045 * s * arm_scale, 0.047 * s * arm_scale, "primary"),
                    (el_pt,                   0.040 * s * arm_scale, 0.042 * s * arm_scale, "primary"),
                    (el_pt.lerp(wr_pt, 0.42), 0.041 * s * arm_scale, 0.040 * s * arm_scale, "primary"),
                    (el_pt.lerp(wr_pt, 0.85), 0.035 * s * arm_scale, 0.032 * s * arm_scale, cuff_tile),
                    (wr_pt.lerp(el_pt, 0.04), 0.034 * s * arm_scale, 0.030 * s * arm_scale, cuff_tile),
                    (wr_pt.lerp(el_pt, 0.03), 0.025 * s * arm_scale, 0.020 * s * arm_scale, "skin"),
                    (wr_pt,                   0.024 * s * arm_scale, 0.019 * s * arm_scale, "skin"),
                ]
                self._loft_arm_tube(bm, stations, n_seg=14, flip=(sg < 0))

            # Build sculpted 5-finger anatomical hand!
            self._build_sculpted_hand(bm, wr_pt, (hd_tip - wr_pt).normalized(), sg, arm_scale)

    def _loft_arm_tube(self, bm, stations, n_seg=14, flip=False):
        ring_pts = []
        tiles = []
        for idx, (pt, rx, ry, tname) in enumerate(stations):
            p0 = stations[max(0, idx - 1)][0]
            p1 = stations[min(len(stations) - 1, idx + 1)][0]
            t_dir = (p1 - p0).normalized()
            ax_fb = Vector((0, -1, 0))
            ax_fb = (ax_fb - t_dir * ax_fb.dot(t_dir)).normalized()
            ax_out = t_dir.cross(ax_fb).normalized()
            pts = []
            for j in range(n_seg):
                a = 2.0 * math.pi * j / n_seg
                pts.append(pt + ax_fb * (math.cos(a) * rx) + ax_out * (math.sin(a) * ry))
            ring_pts.append(pts)
            if idx < len(stations) - 1:
                tiles.append(tname)
        self.add_loft(bm, ring_pts, tiles, cap_start=True, cap_end=True,
                      cap_start_tile=stations[0][3], cap_end_tile=stations[-1][3], flip=flip)

    def _build_sculpted_hand(self, bm, wrist_pt, down_dir, side_sign, arm_scale):
        """
        Sculpts a clean anatomical hand: cupped trapezoidal palm + 2-segment angled thumb
        + 4 distinct naturally curled, graduated fingers (NO carrot mittens!).
        """
        s = self.s * (0.90 if arm_scale < 0.9 else 1.0)
        # Hand orthonormal basis:
        #   fwd = forward (-Y projected perpendicular to down_dir -> thumb side!)
        #   inward = palm-facing direction (toward body center -side_sign*X)
        fwd = Vector((0.0, -1.0, 0.0))
        fwd = (fwd - down_dir * fwd.dot(down_dir)).normalized()
        inward = down_dir.cross(fwd).normalized()
        if inward.x * side_sign > 0:
            inward = -inward  # ensure inward points toward torso!

        # 1. Anatomical cupped trapezoidal palm (wrist -> knuckles)
        palm_len = 0.072 * s
        palm_rings = []
        palm_specs = [
            (0.00, 0.024 * s, 0.017 * s, 0.0),
            (0.30, 0.032 * s, 0.017 * s, 0.002 * s),
            (0.72, 0.036 * s, 0.015 * s, 0.005 * s),
            (1.00, 0.034 * s, 0.012 * s, 0.007 * s),
        ]
        n_p = 10
        for t, hw_fb, th_in, cup in palm_specs:
            ctr = wrist_pt + down_dir * (t * palm_len) + inward * cup
            pts = []
            for j in range(n_p):
                a = 2.0 * math.pi * j / n_p
                ca, sa = math.cos(a), math.sin(a)
                # Slightly flattened palmar surface
                off = fwd * (math.copysign(abs(ca) ** 0.85, ca) * hw_fb) + inward * (sa * th_in)
                pts.append(ctr + off)
            palm_rings.append(pts)
        self.add_loft(bm, palm_rings, ["skin"] * (len(palm_specs) - 1), cap_start=True, cap_end=True, flip=(side_sign < 0))

        # 2. Separate sculpted 2-segment Thumb (angled forward & gently inward)
        thumb_base = wrist_pt + down_dir * (0.028 * s) + fwd * (0.025 * s) + inward * (0.008 * s)
        th_dir1 = (down_dir * 0.68 + fwd * 0.62 + inward * 0.38).normalized()
        th_dir2 = (down_dir * 0.80 + fwd * 0.30 + inward * 0.52).normalized()
        th_mid = thumb_base + th_dir1 * (0.028 * s)
        th_tip = th_mid + th_dir2 * (0.024 * s)
        self._build_finger_tube(bm, [thumb_base, th_mid, th_tip], [0.0095 * s, 0.0080 * s, 0.0055 * s], side_sign)

        # 3. Four graduated, subtly curled fingers (Index, Middle, Ring, Pinky)
        finger_specs = [
            # (fwd_offset, length, base_r, curl_rad)
            ( 0.024 * s, 0.062 * s, 0.0076 * s, 0.24),   # Index
            ( 0.008 * s, 0.068 * s, 0.0078 * s, 0.28),   # Middle
            (-0.008 * s, 0.063 * s, 0.0074 * s, 0.32),   # Ring
            (-0.023 * s, 0.050 * s, 0.0064 * s, 0.36),   # Pinky
        ]
        for f_off, flen, frad, curl in finger_specs:
            k_pt = wrist_pt + down_dir * (palm_len * 0.96) + fwd * f_off + inward * (0.007 * s)
            d1 = (down_dir * math.cos(curl * 0.5) + inward * math.sin(curl * 0.5)).normalized()
            d2 = (down_dir * math.cos(curl * 1.15) + inward * math.sin(curl * 1.15)).normalized()
            p1 = k_pt + d1 * (flen * 0.52)
            p2 = p1 + d2 * (flen * 0.48)
            self._build_finger_tube(bm, [k_pt, p1, p2], [frad, frad * 0.86, frad * 0.58], side_sign)

    def _build_finger_tube(self, bm, pts_ctrl, radii, side_sign):
        n_f = 6
        rings = []
        for idx, (pt, rad) in enumerate(zip(pts_ctrl, radii)):
            p0 = pts_ctrl[max(0, idx - 1)]
            p1 = pts_ctrl[min(len(pts_ctrl) - 1, idx + 1)]
            td = (p1 - p0).normalized()
            ax1 = Vector((0, -1, 0))
            if abs(td.dot(ax1)) > 0.92:
                ax1 = Vector((1, 0, 0))
            ax1 = (ax1 - td * ax1.dot(td)).normalized()
            ax2 = td.cross(ax1).normalized()
            ring = [pt + ax1 * (math.cos(2 * math.pi * k / n_f) * rad) + ax2 * (math.sin(2 * math.pi * k / n_f) * rad)
                    for k in range(n_f)]
            rings.append(ring)
        self.add_loft(bm, rings, ["skin"] * (len(pts_ctrl) - 1), cap_start=True, cap_end=True, flip=(side_sign < 0))

    # -----------------------------------------------------------------------
    # 3. Pelvis Bridge + Anatomical Legs (Thigh/Knee/Calf/Ankle) + Sculpted Shoes
    # -----------------------------------------------------------------------
    def build_legs_and_shoes(self):
        cfg = self.cfg
        H = self.H
        s = self.s
        hw = cfg["hip_w"] * s
        cd = cfg["chest_d"] * s
        skirt = cfg["skirt_style"]
        is_f = cfg["gender"] == "f"
        is_child = cfg["body_type"].startswith("child")
        bare_calf = skirt in ("pleated_school", "knee_pencil")
        has_socks = skirt == "pleated_school"
        ming_boot = cfg["era"] == "ancient"

        # Seamless anatomical pelvis core (strictly INSIDE trousers/skirt -> ZERO poke-through triangles!)
        bm_pel = self.new_part("TORSO")
        pel_tile = "dark_shadow" if bare_calf else "pants"
        n_pel = 20
        pel_specs = [
            (0.440 * H, hw * 0.68, cd * 0.64),
            (0.482 * H, hw * 0.84, cd * 0.80),
            (0.530 * H, hw * 0.80, cd * 0.76),
        ]
        pel_rings = []
        for z, rx, ry in pel_specs:
            pts = [Vector((rx * math.cos(2 * math.pi * k / n_pel), ry * math.sin(2 * math.pi * k / n_pel), z))
                   for k in range(n_pel)]
            pel_rings.append(pts)
        self.add_loft(bm_pel, pel_rings, [pel_tile] * (len(pel_specs) - 1), cap_start=True, cap_end=True)

        # Left (+X) & Right (-X) legs with realistic thigh -> knee -> gastrocnemius calf -> slim ankle
        hip_x = hw * 0.47
        ank_x = hw * 0.51
        leg_scale = 0.86 if is_f else (0.85 if is_child else 0.96)

        for side_str, sg in (("L", 1), ("R", -1)):
            bm = self.new_part(f"LEG_{side_str}")
            lx_top = sg * hip_x
            lx_bot = sg * ank_x

            # Stations: (z_ratio, rx, ry, y_off, tile)
            if bare_calf:
                leg_st = [
                    (0.485, 0.070 * s * leg_scale, 0.074 * s * leg_scale,  0.002 * s, "dark_shadow"),
                    (0.415, 0.068 * s * leg_scale, 0.072 * s * leg_scale, -0.002 * s, "skin"),
                    (0.340, 0.056 * s * leg_scale, 0.060 * s * leg_scale, -0.004 * s, "skin"),
                    (0.270, 0.049 * s * leg_scale, 0.052 * s * leg_scale, -0.003 * s, "skin"),  # Knee
                    (0.215, 0.052 * s * leg_scale, 0.057 * s * leg_scale,  0.006 * s, "skin"),  # Calf fullness!
                    (0.155, 0.044 * s * leg_scale, 0.048 * s * leg_scale,  0.005 * s, "shirt" if has_socks else "skin"),
                    (0.088, 0.034 * s * leg_scale, 0.037 * s * leg_scale,  0.002 * s, "shirt" if has_socks else "skin"),
                    (0.045, 0.033 * s * leg_scale, 0.036 * s * leg_scale,  0.000 * s, "shirt" if has_socks else "skin"),
                ]
            else:
                lower_tile = "shirt" if (cfg["era"] == "ancient" and self.cfg["hairstyle"] == "ming_fangjin") else "pants"
                leg_st = [
                    (0.488, 0.076 * s * leg_scale, 0.080 * s * leg_scale,  0.002 * s, "pants"),
                    (0.415, 0.074 * s * leg_scale, 0.078 * s * leg_scale, -0.002 * s, "pants"),
                    (0.335, 0.066 * s * leg_scale, 0.070 * s * leg_scale, -0.003 * s, "pants"),
                    (0.270, 0.060 * s * leg_scale, 0.063 * s * leg_scale, -0.002 * s, "pants"),
                    (0.195, 0.059 * s * leg_scale, 0.063 * s * leg_scale,  0.004 * s, "pants"),
                    (0.115, 0.052 * s * leg_scale, 0.055 * s * leg_scale,  0.002 * s, lower_tile),
                    (0.055, 0.046 * s * leg_scale, 0.049 * s * leg_scale,  0.000 * s, lower_tile),
                    (0.042, 0.040 * s * leg_scale, 0.042 * s * leg_scale,  0.000 * s, lower_tile),
                ]

            n_leg = 14
            ring_pts = []
            tiles = []
            for idx, (zr, rx, ry, y_off, tname) in enumerate(leg_st):
                u_z = idx / (len(leg_st) - 1)
                cx = lx_top * (1.0 - u_z) + lx_bot * u_z
                pts = []
                for k in range(n_leg):
                    a = 2.0 * math.pi * k / n_leg
                    pts.append(Vector((cx + rx * math.cos(a), y_off + ry * math.sin(a), zr * H)))
                ring_pts.append(pts)
                if idx < len(leg_st) - 1:
                    tiles.append(tname)
            self.add_loft(bm, ring_pts, tiles, cap_start=True, cap_end=True,
                          cap_start_tile=leg_st[0][4], cap_end_tile=leg_st[-1][4], flip=True)

            # Build sculpted ergonomic shoe / sneaker / loafer / Ming Zao boot!
            self._build_sculpted_shoe(bm, lx_bot, ming_boot, is_child, is_f)

    def _build_sculpted_shoe(self, bm, cx, ming_boot, is_child, is_f):
        """Sculpts a contoured ergonomic shoe with distinct sole, rounded toebox, instep vamp, and heel collar."""
        s = self.s
        fw = (0.044 if is_f else (0.045 if is_child else 0.050)) * s
        fl_back = 0.052 * s
        fl_front = (0.145 if is_child else (0.155 if is_f else 0.172)) * s
        sole_h = (0.026 if ming_boot else 0.017) * s
        collar_h = (0.072 if ming_boot else 0.062) * s

        # Build shoe as vertical contour rings from z=0.000 (flat sole) -> ankle collar
        n_sh = 16
        shoe_layers = [
            (0.000,    1.00, 1.00, 1.00, "shoe_sole"),
            (sole_h,   1.02, 1.01, 1.00, "shoe_sole"),
            (sole_h + 0.004 * s, 0.96, 0.97, 0.96, "shoe_upper"),
            (sole_h + 0.022 * s, 0.90, 0.94, 0.86, "shoe_upper"),
            (collar_h * 0.78,    0.80, 0.88, 0.56, "shoe_upper"),
            (collar_h,           0.76, 0.86, 0.38, "shoe_upper"),
            (collar_h - 0.006 * s, 0.66, 0.76, 0.30, "dark_shadow"),
        ]
        ring_pts = []
        tiles = []
        for idx, (z, wx_s, yb_s, yf_s, tname) in enumerate(shoe_layers):
            pts = []
            for k in range(n_sh):
                a = 2.0 * math.pi * k / n_sh
                ca = math.cos(a)
                sa = math.sin(a)  # -1 = toe front (-Y), +1 = heel back (+Y)
                # Slightly wider forefoot, narrower rounded heel, rounded toebox
                if sa < 0:
                    y = sa * fl_front * yf_s
                    x = math.copysign(abs(ca) ** 0.88, ca) * fw * wx_s * (0.94 + 0.10 * (1.0 + sa))
                else:
                    y = sa * fl_back * yb_s
                    x = ca * fw * wx_s * 0.86
                pts.append(Vector((cx + x, y, z)))
            ring_pts.append(pts)
            if idx < len(shoe_layers) - 1:
                tiles.append(tname)
        self.add_loft(bm, ring_pts, tiles, cap_start=True, cap_end=True,
                      cap_start_tile="shoe_sole", cap_end_tile="dark_shadow")

    # -----------------------------------------------------------------------
    # 4. Anatomically Sculpted Head, Ears, Eyes/Nose/Lips Relief & Multi-Layer Hair
    # -----------------------------------------------------------------------
    def get_head_center(self):
        return Vector((0.0, 0.002 * self.s, self.H * 0.926))

    def build_head_and_hair(self):
        cfg = self.cfg
        H = self.H
        s = self.s * cfg["head_scale"]
        hc = self.get_head_center()
        is_f = cfg["gender"] == "f"
        is_child = cfg["body_type"].startswith("child")

        bm = self.new_part("HEAD_RIGID")
        uv_layer = bm.loops.layers.uv["UVMap"]

        # Create high-resolution sculpted cranial & facial mesh (u=32, v=22)
        R = 0.098 * s
        bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=22, radius=R)

        for v in bm.verts:
            x, y, z = v.co.x, v.co.y, v.co.z
            nx = x / R
            ny = y / R   # -1 = front face, +1 = occiput back
            nz = z / R   # +1 = crown, -1 = chin

            # 1. Cranial shape: narrower at temples, fuller occiput in back, refined oval face
            x *= 0.89 if is_f else (0.93 if is_child else 0.91)
            z *= 1.12 if not is_child else 1.07
            if ny > 0.1:
                y *= 1.06  # Fuller cranium occiput

            # 2. Refined East Asian tapered jawline & gentle V-chin below cheekbones
            if nz < -0.15:
                jaw_t = min(1.0, (-nz - 0.15) / 0.85)
                taper = (0.28 if is_f else (0.22 if is_child else 0.20)) * (jaw_t ** 1.35)
                x *= (1.0 - taper)
                if ny < 0.1:
                    # Slight forward chin contour
                    y -= 0.004 * s * math.exp(-((nx / 0.30) ** 2 + ((nz + 0.78) / 0.22) ** 2))

            # 3. Sculpted Facial Planes on Front Hemisphere (ny < 0)
            if ny < 0.05:
                front_w = max(0.0, min(1.0, (-ny + 0.05) / 0.65))
                # Gentle forehead & brow ridge shelf (aligned to brow_v0=0.585 -> nz~+0.19)
                brow_ridge = math.exp(-((nx / 0.58) ** 2 + ((nz - 0.19) / 0.14) ** 2))
                y -= 0.0045 * s * brow_ridge * front_w

                # Subtle recessed orbital eye sockets (aligned to eye_v0=0.486 -> nz~0.02)
                for ex_n in (-0.34, 0.34):
                    orb = math.exp(-(((nx - ex_n) / 0.22) ** 2 + ((nz - 0.02) / 0.15) ** 2))
                    y += 0.0050 * s * orb * front_w

                # Soft cheekbones (zygomatic arch below outer eyes)
                for cx_n in (-0.48, 0.48):
                    cheek = math.exp(-(((nx - cx_n) / 0.24) ** 2 + ((nz + 0.18) / 0.20) ** 2))
                    y -= (0.0045 if is_child or is_f else 0.0034) * s * cheek * front_w

                # True 3D sculpted nose (bridge from glabella -> gently projecting tip -> subtle alar wings)
                nose_bridge = math.exp(-((nx / 0.12) ** 2 + ((nz + 0.05) / 0.20) ** 2))
                nose_tip = math.exp(-((nx / 0.14) ** 2 + ((nz + 0.22) / 0.11) ** 2))
                nose_wings = math.exp(-(((abs(nx) - 0.13) / 0.08) ** 2 + ((nz + 0.25) / 0.08) ** 2))
                nose_proj = (0.0072 * nose_bridge + 0.0120 * nose_tip + 0.0038 * nose_wings) * (0.85 if is_child else 1.0)
                y -= nose_proj * s * front_w

                # Gentle muzzle & 3D upper/lower lip cushions + chin dimple (mouth at nz~-0.46)
                lip_up = math.exp(-((nx / 0.22) ** 2 + ((nz + 0.44) / 0.068) ** 2))
                lip_lo = math.exp(-((nx / 0.20) ** 2 + ((nz + 0.52) / 0.068) ** 2))
                mento = math.exp(-((nx / 0.16) ** 2 + ((nz + 0.62) / 0.06) ** 2))
                y -= (0.0042 * lip_up + 0.0046 * lip_lo - 0.0030 * mento) * s * front_w

            v.co = hc + Vector((x, y, z))

        # Calibrated frontal UV projection matching generate_face_portrait_array() exact feature coords:
        #   eyes at u = 0.5 +- 0.144, v = 0.486 (orbital center nz=+0.02)
        #   nose tip at u = 0.5, v = 0.368 (nz=-0.22)
        #   mouth at u = 0.5, v = 0.256 (nz=-0.46)
        z_scale = R * (1.12 if not is_child else 1.07)
        for f in bm.faces:
            f.smooth = True
            c_rel = f.calc_center_median() - hc
            is_front = c_rel.y < 0.010 * s
            for lp in f.loops:
                rel = lp.vert.co - hc
                if is_front and rel.y < 0.025 * s:
                    theta = math.atan2(rel.x, max(0.006 * s, -rel.y))
                    fu = 0.5 + theta / (math.pi * 0.78)
                    fv = 0.476 + (rel.z / z_scale) * 0.480
                    lp[uv_layer].uv = tile_uv("face", fu, fv, pad=0.015)
                else:
                    lp[uv_layer].uv = tile_uv("skin", 0.5, 0.5)

        # Sculpted contoured ears (helix + recessed inner concha, angled back 18 deg)
        for sg in (-1, 1):
            ear_c = hc + Vector((sg * 0.084 * s, 0.008 * s, -0.006 * s))
            res = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=0.019 * s)
            ear_rot = Euler((0.0, 0.0, sg * -0.32)).to_matrix()
            for v in res["verts"]:
                p = Vector((v.co.x * 0.36, v.co.y * 0.72, v.co.z * 1.32))
                # Carve subtle front concha hollow
                if p.y < 0 and abs(p.z) < 0.012 * s:
                    p.x -= sg * 0.003 * s
                v.co = ear_c + (ear_rot @ p)
            ear_faces = list({f for v in res["verts"] for f in v.link_faces})
            self._assign_uvs(bm, ear_faces, "skin")

        # Build role-specific multi-layer hairstyle & headwear!
        self._build_hair_and_headwear(bm, hc, s)

    def _build_hair_and_headwear(self, bm, hc, s):
        style = self.cfg["hairstyle"]
        uv_layer = bm.loops.layers.uv["UVMap"]

        def add_hair_cap(z_lift=0.016, y_back=0.014, r_mul=1.06, front_cut_z=0.052, front_cut_y=-0.044, tile="hair"):
            bm_tmp = bmesh.new()
            bmesh.ops.create_uvsphere(bm_tmp, u_segments=24, v_segments=16, radius=0.100 * s * r_mul)
            for v in bm_tmp.verts:
                v.co.x *= 0.93
                v.co.z *= 1.07
                v.co += hc + Vector((0.0, y_back * s, z_lift * s))
            del_f = [f for f in bm_tmp.faces
                     if f.calc_center_median().y < front_cut_y * s and f.calc_center_median().z < hc.z + front_cut_z * s]
            bmesh.ops.delete(bm_tmp, geom=del_f, context='FACES')
            # Solidify slightly for real hair-line thickness
            bmesh.ops.solidify(bm_tmp, geom=bm_tmp.faces[:], thickness=0.005 * s)
            # Copy into main head bm with hair-flow UVs
            vmap = {}
            for v in bm_tmp.verts:
                vmap[v] = bm.verts.new(v.co)
            for f in bm_tmp.faces:
                try:
                    nf = bm.faces.new([vmap[v] for v in f.verts])
                    nf.smooth = True
                    for lp in nf.loops:
                        rel = lp.vert.co - hc
                        ang = (math.atan2(rel.x, rel.y) / (2 * math.pi) + 0.5) % 1.0
                        vz = max(0.0, min(1.0, (rel.z / (0.14 * s)) + 0.45))
                        lp[uv_layer].uv = tile_uv(tile, ang, vz)
                except ValueError:
                    pass
            bm_tmp.free()

        def skull_pt(az_deg, elev_deg, r_extra=0.006):
            """Returns a point hugging the sculpted head surface smoothly at (azimuth, elevation)."""
            az = math.radians(az_deg)   # 0 = front (-Y), +90 = left (+X), -90 = right (-X), 180 = back (+Y)
            el = math.radians(elev_deg)
            rx = (0.094 + r_extra) * s
            ry = (0.102 + r_extra) * s
            rz = (0.110 + r_extra) * s
            x = rx * math.cos(el) * math.sin(az)
            y = -ry * math.cos(el) * math.cos(az) + 0.006 * s
            z = rz * math.sin(el) + 0.006 * s
            return hc + Vector((x, y, z))

        if style == "boy_short":
            add_hair_cap(z_lift=0.014, y_back=0.012, r_mul=1.06, front_cut_z=0.048, front_cut_y=-0.040)
            # Soft layered feathered boy bangs with natural asymmetric length rhythm
            for idx, (az0, el_end) in enumerate(((-48, 26), (-32, 22), (-16, 18), (0, 23), (16, 17), (32, 21), (48, 27))):
                sway = 7 if idx >= 3 else -6
                pts = [
                    skull_pt(az0 * 0.72, 68, 0.003),
                    skull_pt(az0 * 0.90, 50, 0.006),
                    skull_pt(az0 + sway * 0.5, 34, 0.007),
                    skull_pt(az0 + sway, el_end, 0.004),
                ]
                self.add_ribbon_lock(bm, pts, [0.017 * s, 0.019 * s, 0.014 * s, 0.005 * s],
                                     [0.007 * s, 0.008 * s, 0.006 * s, 0.003 * s], "hair", ref_center=hc)
            for sg in (-1, 1):
                pts = [skull_pt(sg * 72, 36, 0.005), skull_pt(sg * 76, 12, 0.005), skull_pt(sg * 74, -10, 0.003)]
                self.add_ribbon_lock(bm, pts, [0.016 * s, 0.013 * s, 0.005 * s],
                                     [0.006 * s, 0.005 * s, 0.003 * s], "hair", ref_center=hc)

        elif style == "girl_ponytail":
            add_hair_cap(z_lift=0.015, y_back=0.014, r_mul=1.07, front_cut_z=0.046, front_cut_y=-0.038)
            # Soft curved neat girl bangs hugging forehead smoothly
            for az0 in (-48, -34, -20, -6, 6, 20, 34, 48):
                pts = [
                    skull_pt(az0 * 0.72, 68, 0.003),
                    skull_pt(az0 * 0.90, 48, 0.006),
                    skull_pt(az0 * 0.98, 32, 0.007),
                    skull_pt(az0, 20, 0.005),
                ]
                self.add_ribbon_lock(bm, pts, [0.017 * s, 0.018 * s, 0.016 * s, 0.009 * s],
                                     [0.006 * s, 0.007 * s, 0.006 * s, 0.003 * s], "hair", ref_center=hc)
            # Graceful inward-curving cheek-framing side strands (Binfa 鬓发)
            for sg in (-1, 1):
                pts = [
                    skull_pt(sg * 68, 36, 0.006),
                    skull_pt(sg * 70, 6, 0.007),
                    hc + Vector((sg * 0.082 * s, -0.026 * s, -0.056 * s)),
                    hc + Vector((sg * 0.068 * s, -0.022 * s, -0.105 * s)),
                ]
                self.add_ribbon_lock(bm, pts, [0.017 * s, 0.015 * s, 0.012 * s, 0.005 * s],
                                     [0.007 * s, 0.006 * s, 0.005 * s, 0.003 * s], "hair", ref_center=hc, radial_xy=True)
            # Red hair scrunchie + multi-strand curved high ponytail
            sc_c = hc + Vector((0.0, 0.108 * s, 0.048 * s))
            res_sc = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.026 * s)
            for v in res_sc["verts"]:
                v.co = sc_c + Vector((v.co.x * 1.10, v.co.y * 0.72, v.co.z * 1.05))
            self._assign_uvs(bm, list({f for v in res_sc["verts"] for f in v.link_faces}), "scarf")
            for p_off, x_spread, len_m in ((-0.020, -0.032, 0.94), (0.0, 0.0, 1.06), (0.020, 0.032, 0.94),
                                           (-0.010, -0.016, 1.00), (0.010, 0.016, 1.00)):
                pts = [
                    sc_c + Vector((p_off * 0.5 * s, 0.005 * s, 0.005 * s)),
                    sc_c + Vector((x_spread * 0.8 * s, 0.052 * s, 0.020 * s)),
                    sc_c + Vector((x_spread * 1.10 * s, 0.086 * s, -0.045 * s * len_m)),
                    sc_c + Vector((x_spread * 0.95 * s, 0.092 * s, -0.135 * s * len_m)),
                    sc_c + Vector((x_spread * 0.55 * s, 0.070 * s, -0.210 * s * len_m)),
                ]
                self.add_ribbon_lock(bm, pts, [0.022 * s, 0.030 * s, 0.032 * s, 0.022 * s, 0.008 * s],
                                     [0.013 * s, 0.016 * s, 0.016 * s, 0.011 * s, 0.005 * s], "hair", ref_center=hc, radial_xy=True)

        elif style in ("man_sidepart", "man_casual"):
            add_hair_cap(z_lift=0.014, y_back=0.012, r_mul=1.06, front_cut_z=0.052, front_cut_y=-0.040)
            # Clean rounded gentleman's side-part hair hugging skull (NO vertical brush block!)
            sweep = 14 if style == "man_sidepart" else -10
            for idx, az0 in enumerate((-46, -28, -10, 8, 26, 44)):
                el_end = (30 if (style == "man_sidepart" and az0 > -15) else 26)
                r_vol = 0.009 if (style == "man_sidepart" and az0 > -15) else 0.006
                pts = [
                    skull_pt(az0 * 0.72, 72, 0.003),
                    skull_pt(az0 * 0.92 + sweep * 0.35, 52, r_vol),
                    skull_pt(az0 + sweep * 0.80, 36, r_vol * 0.85),
                    skull_pt(az0 + sweep, el_end, 0.004),
                ]
                self.add_ribbon_lock(bm, pts, [0.019 * s, 0.021 * s, 0.017 * s, 0.008 * s],
                                     [0.007 * s, 0.008 * s, 0.006 * s, 0.003 * s], "hair", ref_center=hc)
            for sg in (-1, 1):
                pts = [skull_pt(sg * 72, 36, 0.005), skull_pt(sg * 76, 12, 0.004), skull_pt(sg * 74, -8, 0.003)]
                self.add_ribbon_lock(bm, pts, [0.016 * s, 0.012 * s, 0.005 * s],
                                     [0.006 * s, 0.005 * s, 0.003 * s], "hair", ref_center=hc)

        elif style == "woman_chignon":
            add_hair_cap(z_lift=0.015, y_back=0.015, r_mul=1.07, front_cut_z=0.046, front_cut_y=-0.038)
            # Graceful smooth diagonal side-swept bangs hugging forehead
            for az0 in (-48, -30, -12, 8, 28, 46):
                sw = 18 if az0 > -18 else -12
                pts = [
                    skull_pt(az0 * 0.72, 68, 0.003),
                    skull_pt(az0 * 0.90 + sw * 0.35, 48, 0.006),
                    skull_pt(az0 + sw * 0.75, 30, 0.006),
                    skull_pt(az0 + sw, 20, 0.004),
                ]
                self.add_ribbon_lock(bm, pts, [0.018 * s, 0.019 * s, 0.015 * s, 0.007 * s],
                                     [0.006 * s, 0.007 * s, 0.005 * s, 0.003 * s], "hair", ref_center=hc)
            # Delicate inward-curving cheek wisps
            for sg in (-1, 1):
                pts = [
                    skull_pt(sg * 68, 34, 0.005),
                    skull_pt(sg * 70, 4, 0.006),
                    hc + Vector((sg * 0.074 * s, -0.022 * s, -0.068 * s)),
                ]
                self.add_ribbon_lock(bm, pts, [0.015 * s, 0.012 * s, 0.005 * s],
                                     [0.006 * s, 0.005 * s, 0.003 * s], "hair", ref_center=hc, radial_xy=True)
            # Sculpted low twisted chignon bun + gold decorative hairpin
            bun_c = hc + Vector((0.0, 0.110 * s, -0.022 * s))
            res_bun = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=12, radius=0.056 * s)
            for v in res_bun["verts"]:
                v.co = bun_c + Vector((v.co.x * 1.15, v.co.y * 0.85, v.co.z * 0.92))
            self._assign_uvs(bm, list({f for v in res_bun["verts"] for f in v.link_faces}), "hair")
            self.add_box(bm, bun_c + Vector((0.0, 0.018 * s, 0.022 * s)), (0.115 * s, 0.006 * s, 0.006 * s),
                         rot_euler=(0.0, 0.24, 0.0), bevel_amt=0.0015 * s, tile_name="gold")

        elif style == "woman_shoulder":
            add_hair_cap(z_lift=0.016, y_back=0.015, r_mul=1.08, front_cut_z=0.044, front_cut_y=-0.036)
            # Soft silky side-parted forehead bangs hugging forehead smoothly
            for az0 in (-48, -30, -12, 8, 28, 48):
                sw = 15 if az0 > -14 else -14
                pts = [
                    skull_pt(az0 * 0.72, 68, 0.003),
                    skull_pt(az0 * 0.90 + sw * 0.35, 48, 0.006),
                    skull_pt(az0 + sw * 0.75, 30, 0.006),
                    skull_pt(az0 + sw, 19, 0.004),
                ]
                self.add_ribbon_lock(bm, pts, [0.019 * s, 0.020 * s, 0.015 * s, 0.007 * s],
                                     [0.006 * s, 0.007 * s, 0.005 * s, 0.003 * s], "hair", ref_center=hc)
            # Silky inward-curving shoulder-length lob framing jaw & resting softly above collarbone!
            for idx in range(13):
                az_deg = 66.0 + idx * (228.0 / 12.0)  # wraps smoothly from left cheek -> back -> right cheek
                az = math.radians(az_deg)
                sx_dir = math.sin(az)
                sy_dir = -math.cos(az)  # -1=front, +1=back
                is_front_side = sy_dir < 0.15
                len_d = (0.155 if is_front_side else 0.195) * s
                # Gently curves INWARD toward jaw/neck at tips (NO stiff flared tent wings!)
                pts = [
                    skull_pt(az_deg, 46, 0.006),
                    skull_pt(az_deg, 10, 0.009),
                    hc + Vector((sx_dir * 0.098 * s, 0.008 * s + sy_dir * 0.106 * s, -0.075 * s)),
                    hc + Vector((sx_dir * (0.082 if is_front_side else 0.096) * s,
                                 0.010 * s + sy_dir * (0.092 if is_front_side else 0.108) * s, -len_d)),
                ]
                self.add_ribbon_lock(bm, pts, [0.025 * s, 0.028 * s, 0.026 * s, 0.016 * s],
                                     [0.009 * s, 0.010 * s, 0.009 * s, 0.005 * s], "hair", ref_center=hc, radial_xy=True)

        elif style == "guard_cap":
            # Short neat hair visible at temples/nape beneath peaked security cap
            add_hair_cap(z_lift=0.010, y_back=0.014, r_mul=1.04, front_cut_z=0.055, front_cut_y=-0.040)
            # Peaked Security Cap (Dayanmao 大檐帽): dark navy fitted band + flared top crown + glossy curved visor + gold cord + silver emblem!
            cap_rings = []
            cap_specs = [
                (0.050 * s, 0.098 * s, 0.108 * s, 0.004 * s, "bag"),
                (0.088 * s, 0.100 * s, 0.110 * s, 0.002 * s, "bag"),
                (0.132 * s, 0.126 * s, 0.132 * s, -0.004 * s, "bag"),
                (0.145 * s, 0.118 * s, 0.124 * s, -0.004 * s, "bag"),
            ]
            n_cap = 20
            for dz, rx, ry, dy, _ in cap_specs:
                pts = [hc + Vector((rx * math.cos(2 * math.pi * k / n_cap), dy + ry * math.sin(2 * math.pi * k / n_cap), dz))
                       for k in range(n_cap)]
                cap_rings.append(pts)
            self.add_loft(bm, cap_rings, ["bag"] * (len(cap_specs) - 1), cap_start=True, cap_end=True)

            # Gold braid chin cord across front of band
            cord_pts = []
            for k in range(11):
                a = math.radians(-165.0 + k * 15.0)
                cord_pts.append(hc + Vector((0.102 * s * math.cos(a), 0.002 * s + 0.112 * s * math.sin(a), 0.068 * s)))
            self.add_ribbon_lock(bm, cord_pts, [0.006 * s] * 11, [0.005 * s] * 11, "gold", taper_tip=False)

            # Curved glossy black visor brim protruding cleanly forward (-Y)
            vis_rings = []
            for row, (rf, z_drop, th) in enumerate(((0.095 * s, 0.056 * s, 0.006 * s),
                                                    (0.140 * s, 0.044 * s, 0.005 * s),
                                                    (0.162 * s, 0.036 * s, 0.004 * s))):
                pts = []
                for k in range(11):
                    a = math.radians(-168.0 + k * 15.6)
                    pts.append(hc + Vector((rf * 0.90 * math.cos(a), rf * math.sin(a) - 0.004 * s, z_drop)))
                vis_rings.append(pts)
            # Extrude visor as thin curved plate
            uv_l = bm.loops.layers.uv["UVMap"]
            for r in range(len(vis_rings) - 1):
                for k in range(len(vis_rings[0]) - 1):
                    p00, p01 = vis_rings[r][k], vis_rings[r][k + 1]
                    p10, p11 = vis_rings[r + 1][k], vis_rings[r + 1][k + 1]
                    dzv = Vector((0, 0, -0.006 * s))
                    top_f = bm.faces.new((bm.verts.new(p00), bm.verts.new(p01), bm.verts.new(p11), bm.verts.new(p10)))
                    bot_f = bm.faces.new((bm.verts.new(p00 + dzv), bm.verts.new(p10 + dzv), bm.verts.new(p11 + dzv), bm.verts.new(p01 + dzv)))
                    for ff in (top_f, bot_f):
                        ff.smooth = True
                        for lp in ff.loops:
                            lp[uv_l].uv = tile_uv("metal_dark", 0.5, 0.5)
            # Silver shield emblem centered on cap front
            self.add_box(bm, hc + Vector((0.0, -0.118 * s, 0.106 * s)), (0.034 * s, 0.010 * s, 0.038 * s),
                         rot_euler=(-0.18, 0.0, 0.0), bevel_amt=0.002 * s, tile_name="emblem", uv_planar_y=True)

        elif style == "ming_wushamao":
            # Black silk Wangjin hairline band + neat sideburns
            add_hair_cap(z_lift=0.012, y_back=0.014, r_mul=1.04, front_cut_z=0.056, front_cut_y=-0.044)
            # Authentic Ming Wushamao (Black Gauze Official Cap):
            # Front lower rounded dome + stepped higher rear crown + twin slender horizontal rounded-paddle wings!
            n_h = 20
            front_rings = []
            for dz, rx, ry, dy in ((0.048 * s, 0.097 * s, 0.105 * s, 0.006 * s),
                                   (0.092 * s, 0.095 * s, 0.103 * s, 0.006 * s),
                                   (0.116 * s, 0.088 * s, 0.096 * s, 0.008 * s),
                                   (0.125 * s, 0.072 * s, 0.080 * s, 0.010 * s)):
                front_rings.append([hc + Vector((rx * math.cos(2 * math.pi * k / n_h), dy + ry * math.sin(2 * math.pi * k / n_h), dz)) for k in range(n_h)])
            self.add_loft(bm, front_rings, ["bag"] * 3, cap_start=True, cap_end=True)

            # Stepped rear higher dome (Ming official style!)
            rear_rings = []
            for dz, rx, ry, dy in ((0.085 * s, 0.084 * s, 0.072 * s, 0.038 * s),
                                   (0.145 * s, 0.080 * s, 0.068 * s, 0.042 * s),
                                   (0.168 * s, 0.068 * s, 0.056 * s, 0.044 * s),
                                   (0.175 * s, 0.048 * s, 0.040 * s, 0.044 * s)):
                rear_rings.append([hc + Vector((rx * math.cos(2 * math.pi * k / n_h), dy + ry * math.sin(2 * math.pi * k / n_h), dz)) for k in range(n_h)])
            self.add_loft(bm, rear_rings, ["bag"] * 3, cap_start=True, cap_end=True)

            # Twin elegant Ming horizontal paddle wings (Maochi 帽翅 — thin oval-ended gauze blades!)
            for sg in (-1, 1):
                wing_rings = []
                w_specs = [
                    (0.076 * s, 0.012 * s, 0.005 * s, 0.0),
                    (0.135 * s, 0.022 * s, 0.005 * s, 0.005 * s),
                    (0.220 * s, 0.028 * s, 0.004 * s, 0.008 * s),
                    (0.268 * s, 0.024 * s, 0.003 * s, 0.006 * s),
                    (0.285 * s, 0.010 * s, 0.002 * s, 0.003 * s),
                ]
                for x_out, half_h, half_t, z_lift in w_specs:
                    ctr = hc + Vector((sg * x_out, 0.054 * s + x_out * 0.08, 0.112 * s + z_lift))
                    pts = []
                    for k in range(10):
                        a = 2.0 * math.pi * k / 10
                        pts.append(ctr + Vector((0.0, math.cos(a) * half_t, math.sin(a) * half_h)))
                    wing_rings.append(pts)
                self.add_loft(bm, wing_rings, ["bag"] * 4, cap_start=True, cap_end=True, flip=(sg > 0))

            # Sculpted natural 3-tuft flowing Ming scholar-official beard (Sanliu Xu 三绺须 — NOT a rigid cone!)
            # Upper curved mustache + central flowing goatee + delicate side chin wisps
            for sg in (-1, 1):
                m_pts = [
                    hc + Vector((sg * 0.005 * s, -0.095 * s, -0.036 * s)),
                    hc + Vector((sg * 0.026 * s, -0.090 * s, -0.042 * s)),
                    hc + Vector((sg * 0.044 * s, -0.076 * s, -0.064 * s)),
                    hc + Vector((sg * 0.048 * s, -0.068 * s, -0.096 * s)),
                ]
                self.add_ribbon_lock(bm, m_pts, [0.008 * s, 0.009 * s, 0.007 * s, 0.003 * s],
                                     [0.005 * s, 0.005 * s, 0.004 * s, 0.002 * s], "dark_shadow")
            # Central flowing beard strands (3 overlapping curved wisps)
            for bx_off, blen in ((-0.012, 0.90), (0.0, 1.05), (0.012, 0.90)):
                b_pts = [
                    hc + Vector((bx_off * s, -0.076 * s, -0.082 * s)),
                    hc + Vector((bx_off * 1.15 * s, -0.084 * s, -0.125 * s * blen)),
                    hc + Vector((bx_off * 0.90 * s, -0.092 * s, -0.175 * s * blen)),
                    hc + Vector((bx_off * 0.35 * s, -0.094 * s, -0.220 * s * blen)),
                ]
                self.add_ribbon_lock(bm, b_pts, [0.016 * s, 0.018 * s, 0.013 * s, 0.004 * s],
                                     [0.008 * s, 0.008 * s, 0.006 * s, 0.003 * s], "dark_shadow")

        elif style == "ming_fangjin":
            # Black silk Wangjin hairline + refined scholar sideburns
            add_hair_cap(z_lift=0.014, y_back=0.014, r_mul=1.04, front_cut_z=0.056, front_cut_y=-0.044)
            # Authentic Ming Sifang Pingdingjin (四方平定巾 — tall pleated black-gauze scholar cap with
            # graceful square-folded crown, subtle tapered base band, and crisp corner ridges!)
            n_f = 16
            fj_specs = [
                (0.052 * s, 0.096 * s, 0.104 * s, 0.006 * s, 0.92),  # Fitted Wangjin base
                (0.088 * s, 0.095 * s, 0.102 * s, 0.008 * s, 0.72),  # Transition to folded square gauze
                (0.155 * s, 0.098 * s, 0.105 * s, 0.012 * s, 0.50),  # Crisp soft-square walls
                (0.205 * s, 0.094 * s, 0.100 * s, 0.015 * s, 0.45),  # Slightly tapered top
                (0.214 * s, 0.078 * s, 0.084 * s, 0.015 * s, 0.55),  # Crisp beveled flat crown
            ]
            fj_rings = []
            for dz, rx, ry, dy, sq_exp in fj_specs:
                pts = []
                for k in range(n_f):
                    a = 2.0 * math.pi * k / n_f + math.pi / 4.0
                    ca, sa = math.cos(a), math.sin(a)
                    x = math.copysign(abs(ca) ** sq_exp, ca) * rx
                    y = dy + math.copysign(abs(sa) ** sq_exp, sa) * ry
                    pts.append(hc + Vector((x, y, dz)))
                fj_rings.append(pts)
            self.add_loft(bm, fj_rings, ["trim"] * 4, cap_start=True, cap_end=True)

    # -----------------------------------------------------------------------
    # 5. Tailored Garment Details & Rigid Bone-Pinned Accessories
    # -----------------------------------------------------------------------
    def build_garment_details_and_props(self, role):
        cfg = self.cfg
        H = self.H
        s = self.s
        hc = self.get_head_center()
        sw = cfg["shoulder_w"] * s
        ww = cfg["waist_w"] * s
        hw = cfg["hip_w"] * s
        cd = cfg["chest_d"] * s

        # --- MODERN STUDENTS (Boy & Girl) ---
        if role in ("modern_student_m", "modern_student_f"):
            bm_chest = self.new_part("RIGID:Chest")
            # Raised sporty school-uniform collar with white inner trim
            col_rings = []
            for dz, rx, ry in ((0.816 * H, 0.084 * s, 0.076 * s),
                               (0.840 * H, 0.074 * s, 0.068 * s),
                               (0.846 * H, 0.064 * s, 0.060 * s)):
                pts = [Vector((rx * math.cos(2 * math.pi * k / 16), 0.004 * s + ry * math.sin(2 * math.pi * k / 16), dz))
                       for k in range(16)]
                col_rings.append(pts)
            self.add_loft(bm_chest, col_rings, ["trim", "shirt"], cap_start=False, cap_end=False)

            # Crisp Pingjiang lake-blue & white chest band + front zip placket + left-chest school crest
            band_rings = []
            for dz, dr, t in ((0.728 * H, 0.005 * s, "trim"),
                              (0.750 * H, 0.006 * s, "shirt"),
                              (0.764 * H, 0.006 * s, "trim")):
                pts = []
                for k in range(20):
                    a = 2.0 * math.pi * k / 20
                    ca, sa = math.cos(a), math.sin(a)
                    rx_b = sw * 0.96 + dr
                    ry_b = cd * 1.03 + dr
                    pts.append(Vector((math.copysign(abs(ca) ** 0.92, ca) * rx_b,
                                       -0.003 * s + math.copysign(abs(sa) ** 0.92, sa) * ry_b, dz)))
                band_rings.append(pts)
            self.add_loft(bm_chest, band_rings, ["trim", "shirt"], cap_start=False, cap_end=False)

            # Left-chest (+X) Pingjiang School Crest badge
            self.add_box(bm_chest, (0.072 * s, -cd * 1.04 - 0.006 * s, 0.720 * H),
                         (0.044 * s, 0.006 * s, 0.044 * s), rot_euler=(0.06, 0.0, -0.22),
                         bevel_amt=0.0015 * s, tile_name="emblem", uv_planar_y=True)

            # AUTHENTIC KNOTTED RED SCARF (Honglingjin 红领巾):
            # 1) Collar wrap band going cleanly around neck
            wrap_pts = []
            for k in range(17):
                a = math.radians(-85.0 + k * 21.8)
                wrap_pts.append(Vector((0.086 * s * math.sin(a), 0.004 * s + 0.080 * s * math.cos(a), 0.818 * H - 0.012 * s * max(0.0, -math.cos(a)))))
            self.add_ribbon_lock(bm_chest, wrap_pts, [0.013 * s] * 17, [0.007 * s] * 17, "scarf", taper_tip=False)
            # 2) Sculpted trapezoidal center knot right at sternum notch
            self.add_box(bm_chest, (0.0, -cd * 0.90 - 0.018 * s, 0.788 * H),
                         (0.028 * s, 0.018 * s, 0.026 * s), rot_euler=(0.14, 0.0, 0.0),
                         bevel_amt=0.004 * s, tile_name="scarf")
            # 3) Twin asymmetric draped triangular fabric tails lying smoothly on upper chest
            for tail_x, tail_len, z_off, w_m in ((-0.013, 0.165, 0.0, 1.0), (0.015, 0.145, -0.004, 0.88)):
                t_pts = [
                    Vector((tail_x * 0.4 * s, -cd * 0.92 - 0.018 * s, 0.780 * H)),
                    Vector((tail_x * 1.1 * s, -cd * 1.04 - 0.016 * s, 0.780 * H - tail_len * 0.45 * s)),
                    Vector((tail_x * 1.5 * s, -cd * 1.05 - 0.012 * s, 0.780 * H - tail_len * 0.82 * s)),
                    Vector((tail_x * 1.3 * s, -cd * 1.00 - 0.010 * s, 0.780 * H - tail_len * s)),
                ]
                self.add_ribbon_lock(bm_chest, t_pts,
                                     [0.014 * s * w_m, 0.024 * s * w_m, 0.016 * s * w_m, 0.004 * s],
                                     [0.006 * s, 0.005 * s, 0.004 * s, 0.002 * s], "scarf")

            # ERGONOMIC STUDENT BACKPACK (sleek upper-back position to clear classroom chair backrests!)
            bp_y = cd * 1.02 + 0.048 * s
            bp_z = 0.695 * H
            self.add_box(bm_chest, (0.0, bp_y, bp_z), (0.215 * s, 0.092 * s, 0.255 * s),
                         bevel_amt=0.022 * s, tile_name="bag")
            # Zippered front/outer pocket on backpack
            self.add_box(bm_chest, (0.0, bp_y + 0.044 * s, bp_z - 0.038 * s), (0.165 * s, 0.028 * s, 0.125 * s),
                         bevel_amt=0.010 * s, tile_name="trim")
            # Top carry loop
            self.add_box(bm_chest, (0.0, bp_y - 0.010 * s, bp_z + 0.135 * s), (0.056 * s, 0.016 * s, 0.026 * s),
                         bevel_amt=0.004 * s, tile_name="metal_dark")
            # TWO SLEEK FLAT 3D SHOULDER STRAPS hugging the outer shoulder seam cleanly clear of chest stripes & crest!
            chest_axis = Vector((0.0, 0.01 * s, 0.72 * H))
            for sg in (-1, 1):
                sx_s = sg * sw * 0.86
                strap_pts = [
                    Vector((sx_s * 0.62, bp_y - 0.024 * s, bp_z + 0.092 * s)),
                    Vector((sx_s * 0.84, 0.045 * s,        0.802 * H)),
                    Vector((sx_s * 0.94, -0.010 * s,       0.786 * H)),
                    Vector((sx_s * 1.00, -cd * 0.66,       0.736 * H)),
                    Vector((sx_s * 0.96, -cd * 0.35,       0.684 * H)),
                    Vector((sx_s * 0.80, 0.042 * s,        bp_z - 0.086 * s)),
                ]
                self.add_ribbon_lock(bm_chest, strap_pts, [0.015 * s] * 6, [0.004 * s] * 6, "bag", taper_tip=False, ref_center=chest_axis, radial_xy=True)

        # --- MODERN TEACHERS (Male & Female) ---
        elif role in ("modern_teacher_m", "modern_teacher_f"):
            # 1. OPEN-FRAME THIN METAL EYEGLASSES (calibrated directly to centered eyes!)
            bm_head = self.new_part("RIGID:Head")
            hs = s * cfg["head_scale"]
            eye_z = hc.z + 0.001 * hs
            eye_y = hc.y - 0.098 * hs
            for sg in (-1, 1):
                ex = sg * 0.034 * hs
                rim_pts = []
                n_rim = 14
                for k in range(n_rim + 1):
                    a = 2.0 * math.pi * k / n_rim
                    rx_r = 0.022 * hs
                    rz_r = (0.016 if role == "modern_teacher_f" else 0.014) * hs
                    rim_pts.append(Vector((ex + rx_r * math.cos(a), eye_y - 0.002 * hs * abs(math.cos(a)), eye_z + rz_r * math.sin(a))))
                self.add_ribbon_lock(bm_head, rim_pts, [0.0023 * hs] * len(rim_pts), [0.0023 * hs] * len(rim_pts), "metal_dark", taper_tip=False)
                t_pts = [
                    Vector((ex + sg * 0.022 * hs, eye_y, eye_z + 0.003 * hs)),
                    Vector((sg * 0.082 * hs, eye_y + 0.045 * hs, eye_z + 0.004 * hs)),
                    Vector((sg * 0.088 * hs, hc.y + 0.012 * hs, eye_z + 0.002 * hs)),
                    Vector((sg * 0.085 * hs, hc.y + 0.024 * hs, eye_z - 0.016 * hs)),
                ]
                self.add_ribbon_lock(bm_head, t_pts, [0.0021 * hs] * 4, [0.0021 * hs] * 4, "metal_dark", taper_tip=False)
            self.add_box(bm_head, (0.0, eye_y - 0.002 * hs, eye_z + 0.003 * hs), (0.024 * hs, 0.003 * hs, 0.003 * hs), tile_name="metal_dark")

            # 2. Tailored Folded Shirt Collar + True Tapered V-Neck Shirt + Continuous Sculpted Blazer Lapels + Lanyard!
            bm_chest = self.new_part("RIGID:Chest")
            chest_axis = Vector((0.0, 0.02 * s, 0.74 * H))
            # Folded white shirt collar hugging neck cleanly (seamless with V-shirt below!)
            sc_rings = []
            for dz, rx, ry in ((0.816 * H, 0.074 * s, 0.068 * s),
                               (0.838 * H, 0.064 * s, 0.060 * s),
                               (0.849 * H, 0.055 * s, 0.053 * s)):
                sc_rings.append([Vector((rx * math.cos(2 * math.pi * k / 16), 0.005 * s + ry * math.sin(2 * math.pi * k / 16), dz)) for k in range(16)])
            self.add_loft(bm_chest, sc_rings, ["shirt", "shirt"], cap_start=False, cap_end=False)
            # True tapered V-neck inner shirt insert seamlessly meeting collar at 0.838*H
            v_rings = []
            for z_r, hw_v, y_v in ((0.838 * H, 0.062 * s, -0.060 * s),
                                   (0.795 * H, 0.054 * s, -cd * 0.88 - 0.003 * s),
                                   (0.740 * H, 0.036 * s, -cd * 1.03 - 0.004 * s),
                                   (0.678 * H, 0.006 * s, -cd * 0.99 - 0.003 * s)):
                v_rings.append([
                    Vector((-hw_v, y_v + 0.008 * s, z_r)),
                    Vector((-hw_v * 0.5, y_v - 0.002 * s, z_r)),
                    Vector((0.0, y_v - 0.005 * s, z_r)),
                    Vector((hw_v * 0.5, y_v - 0.002 * s, z_r)),
                    Vector((hw_v, y_v + 0.008 * s, z_r)),
                    Vector((0.0, y_v + 0.015 * s, z_r)),
                ])
            self.add_loft(bm_chest, v_rings, ["shirt", "shirt", "shirt"], cap_start=True, cap_end=True)

            # Continuous tailored blazer collar wrapping around back of neck & sweeping into flat notched lapels!
            col_back = [Vector((0.080 * s * math.cos(math.radians(a)), 0.006 * s + 0.074 * s * math.sin(math.radians(a)), 0.828 * H))
                        for a in range(10, 175, 16)]
            self.add_ribbon_lock(bm_chest, col_back, [0.016 * s] * len(col_back), [0.006 * s] * len(col_back), "primary", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            for sg in (-1, 1):
                lap_pts = [
                    Vector((sg * 0.078 * s, 0.010 * s, 0.828 * H)),
                    Vector((sg * 0.072 * s, -0.048 * s, 0.812 * H)),
                    Vector((sg * 0.062 * s, -cd * 0.92 - 0.006 * s, 0.774 * H)),
                    Vector((sg * 0.042 * s, -cd * 1.03 - 0.007 * s, 0.722 * H)),
                    Vector((sg * 0.012 * s, -cd * 1.00 - 0.005 * s, 0.668 * H)),
                ]
                self.add_ribbon_lock(bm_chest, lap_pts, [0.015 * s, 0.018 * s, 0.022 * s, 0.019 * s, 0.010 * s],
                                     [0.005 * s, 0.006 * s, 0.006 * s, 0.005 * s, 0.003 * s], "primary", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            # Male silk tie cleanly knotted at collar notch
            if role == "modern_teacher_m":
                tie_pts = [
                    Vector((0.0, -0.066 * s, 0.822 * H)),
                    Vector((0.0, -cd * 0.92 - 0.008 * s, 0.785 * H)),
                    Vector((0.0, -cd * 1.04 - 0.009 * s, 0.732 * H)),
                    Vector((0.0, -cd * 1.00 - 0.007 * s, 0.678 * H)),
                ]
                self.add_ribbon_lock(bm_chest, tie_pts, [0.011 * s, 0.014 * s, 0.017 * s, 0.012 * s],
                                     [0.005 * s, 0.004 * s, 0.004 * s, 0.003 * s], "scarf", ref_center=chest_axis, radial_xy=True)
            # Subtle lake-blue teacher lanyard & ID badge
            for sg in (-1, 1):
                lan_pts = [
                    Vector((sg * 0.056 * s, -0.024 * s, 0.820 * H)),
                    Vector((sg * 0.032 * s, -cd * 1.03 - 0.010 * s, 0.742 * H)),
                    Vector((sg * 0.006 * s, -cd * 1.01 - 0.011 * s, 0.668 * H)),
                ]
                self.add_ribbon_lock(bm_chest, lan_pts, [0.005 * s] * 3, [0.0025 * s] * 3, "trim", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            self.add_box(bm_chest, (0.0, -cd * 1.00 - 0.012 * s, 0.642 * H),
                         (0.048 * s, 0.005 * s, 0.066 * s), bevel_amt=0.0018 * s, tile_name="paper")

            # 3. Sleek Smart Tablet seated tightly against cupped palm of Hand.R (-X)!
            bm_tab = self.new_part("RIGID:Hand.R")
            _, _, _, wr_r, hd_r = self.get_arm_chain_points(-1)
            palm_r = wr_r.lerp(hd_r, 0.45)
            tab_c = palm_r + Vector((0.022 * s, -0.046 * s, 0.015 * s))
            self.add_box(bm_tab, tab_c, (0.013 * s, 0.150 * s, 0.205 * s),
                         rot_euler=(0.14, 0.52, 0.08), bevel_amt=0.003 * s, tile_name="metal_dark")
            self.add_box(bm_tab, tab_c + Vector((-0.005 * s, 0.0, 0.0)), (0.004 * s, 0.138 * s, 0.190 * s),
                         rot_euler=(0.14, 0.52, 0.08), bevel_amt=0.001 * s, tile_name="bag")

        # --- MODERN PARENTS (Male & Female) ---
        elif role in ("modern_parent_m", "modern_parent_f"):
            bm_chest = self.new_part("RIGID:Chest")
            chest_axis = Vector((0.0, 0.02 * s, 0.74 * H))
            # Cozy knit turtleneck/crewneck inner collar + seamless tapered inner V-chest
            kn_rings = []
            for dz, rx, ry in ((0.816 * H, 0.074 * s, 0.068 * s),
                               (0.840 * H, 0.062 * s, 0.059 * s),
                               (0.852 * H, 0.055 * s, 0.053 * s)):
                kn_rings.append([Vector((rx * math.cos(2 * math.pi * k / 16), 0.005 * s + ry * math.sin(2 * math.pi * k / 16), dz)) for k in range(16)])
            self.add_loft(bm_chest, kn_rings, ["shirt", "shirt"], cap_start=False, cap_end=False)
            v_rings = []
            for z_r, hw_v, y_v in ((0.838 * H, 0.062 * s, -0.060 * s),
                                   (0.792 * H, 0.052 * s, -cd * 0.88 - 0.003 * s),
                                   (0.740 * H, 0.034 * s, -cd * 1.03 - 0.004 * s),
                                   (0.684 * H, 0.006 * s, -cd * 0.99 - 0.003 * s)):
                v_rings.append([
                    Vector((-hw_v, y_v + 0.008 * s, z_r)),
                    Vector((-hw_v * 0.5, y_v - 0.002 * s, z_r)),
                    Vector((0.0, y_v - 0.005 * s, z_r)),
                    Vector((hw_v * 0.5, y_v - 0.002 * s, z_r)),
                    Vector((hw_v, y_v + 0.008 * s, z_r)),
                    Vector((0.0, y_v + 0.015 * s, z_r)),
                ])
            self.add_loft(bm_chest, v_rings, ["shirt", "shirt", "shirt"], cap_start=True, cap_end=True)

            # Continuous folded jacket/trench collar + flat hugged lapels!
            col_back = [Vector((0.082 * s * math.cos(math.radians(a)), 0.006 * s + 0.076 * s * math.sin(math.radians(a)), 0.826 * H))
                        for a in range(10, 175, 16)]
            self.add_ribbon_lock(bm_chest, col_back, [0.017 * s] * len(col_back), [0.006 * s] * len(col_back), "trim", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            for sg in (-1, 1):
                lap_pts = [
                    Vector((sg * 0.078 * s, 0.010 * s, 0.826 * H)),
                    Vector((sg * 0.074 * s, -0.048 * s, 0.810 * H)),
                    Vector((sg * 0.064 * s, -cd * 0.92 - 0.006 * s, 0.770 * H)),
                    Vector((sg * 0.044 * s, -cd * 1.03 - 0.007 * s, 0.715 * H)),
                    Vector((sg * 0.014 * s, -cd * 0.99 - 0.005 * s, 0.662 * H)),
                ]
                w_lap = 0.025 * s if role == "modern_parent_f" else 0.019 * s
                self.add_ribbon_lock(bm_chest, lap_pts, [w_lap * 0.70, w_lap * 0.85, w_lap, w_lap * 0.85, w_lap * 0.45],
                                     [0.005 * s, 0.006 * s, 0.006 * s, 0.005 * s, 0.003 * s], "trim", taper_tip=False, ref_center=chest_axis, radial_xy=True)

            if role == "modern_parent_f":
                # Belted trench-coat waist sash + metal buckle + shoulder tote bag on LEFT (+X) hip!
                bm_sp = self.new_part("RIGID:Spine")
                belt_rings = []
                for dz in (-0.018 * s, 0.0, 0.018 * s):
                    pts = [Vector(((ww * 1.06 + 0.006 * s) * math.cos(2 * math.pi * k / 20),
                                   (cd * 0.92 + 0.006 * s) * math.sin(2 * math.pi * k / 20), 0.610 * H + dz))
                           for k in range(20)]
                    belt_rings.append(pts)
                self.add_loft(bm_sp, belt_rings, ["trim", "trim"], cap_start=False, cap_end=False)
                self.add_box(bm_sp, (0.0, -cd * 0.92 - 0.010 * s, 0.610 * H), (0.036 * s, 0.012 * s, 0.034 * s),
                             bevel_amt=0.003 * s, tile_name="gold")
                # Structured shoulder tote bag on left (+X) side
                bag_c = Vector((hw * 1.24, 0.025 * s, 0.525 * H))
                self.add_box(bm_sp, bag_c, (0.088 * s, 0.220 * s, 0.235 * s), bevel_amt=0.016 * s, tile_name="bag")
                # Tote shoulder straps curving up over left shoulder
                for dy_s in (-0.048 * s, 0.048 * s):
                    st_pts = [
                        bag_c + Vector((0.0, dy_s, 0.110 * s)),
                        Vector((sw * 0.98, dy_s * 0.65, 0.695 * H)),
                        Vector((sw * 0.72, dy_s * 0.25, 0.808 * H)),
                    ]
                    self.add_ribbon_lock(bm_chest, st_pts, [0.010 * s] * 3, [0.004 * s] * 3, "bag", taper_tip=False)
            else:
                # Male commuter crossbody messenger bag + diagonal strap!
                bm_sp = self.new_part("RIGID:Spine")
                bag_c = Vector((hw * 1.22, 0.045 * s, 0.515 * H))
                self.add_box(bm_sp, bag_c, (0.082 * s, 0.235 * s, 0.215 * s), bevel_amt=0.014 * s, tile_name="bag")
                self.add_box(bm_sp, bag_c + Vector((0.040 * s, 0.0, 0.025 * s)), (0.012 * s, 0.215 * s, 0.115 * s),
                             bevel_amt=0.006 * s, tile_name="trim")
                # Diagonal strap from right shoulder (-X) across chest to left hip bag (+X)
                cr_pts = [
                    Vector((-sw * 0.68, -0.010 * s, 0.808 * H)),
                    Vector((-0.025 * s, -cd * 1.03 - 0.010 * s, 0.715 * H)),
                    Vector((sw * 0.72,  -cd * 0.78 - 0.008 * s, 0.615 * H)),
                    bag_c + Vector((0.0, -0.065 * s, 0.095 * s)),
                ]
                self.add_ribbon_lock(bm_chest, cr_pts, [0.016 * s] * 4, [0.005 * s] * 4, "bag", taper_tip=False)

        # --- MODERN CAMPUS SECURITY GUARD ---
        elif role == "modern_guard":
            bm_chest = self.new_part("RIGID:Chest")
            # Crisp light-blue uniform shirt collar + tapered V-neck + navy tie + shoulder epaulets!
            chest_axis = Vector((0.0, 0.02 * s, 0.74 * H))
            sc_rings = []
            for dz, rx, ry in ((0.822 * H, 0.074 * s, 0.068 * s),
                               (0.844 * H, 0.064 * s, 0.060 * s),
                               (0.852 * H, 0.056 * s, 0.054 * s)):
                sc_rings.append([Vector((rx * math.cos(2 * math.pi * k / 16), 0.005 * s + ry * math.sin(2 * math.pi * k / 16), dz)) for k in range(16)])
            self.add_loft(bm_chest, sc_rings, ["shirt", "shirt"], cap_start=False, cap_end=False)
            v_rings = []
            for z_r, hw_v, y_v in ((0.824 * H, 0.064 * s, -0.066 * s),
                                   (0.788 * H, 0.050 * s, -cd * 0.90 - 0.004 * s),
                                   (0.742 * H, 0.012 * s, -cd * 1.03 - 0.004 * s)):
                v_rings.append([
                    Vector((-hw_v, y_v + 0.008 * s, z_r)),
                    Vector((0.0, y_v - 0.005 * s, z_r)),
                    Vector((hw_v, y_v + 0.008 * s, z_r)),
                    Vector((0.0, y_v + 0.015 * s, z_r)),
                ])
            self.add_loft(bm_chest, v_rings, ["shirt", "shirt"], cap_start=True, cap_end=True)
            tie_pts = [
                Vector((0.0, -0.068 * s, 0.822 * H)),
                Vector((0.0, -cd * 0.96 - 0.008 * s, 0.778 * H)),
                Vector((0.0, -cd * 1.04 - 0.008 * s, 0.736 * H)),
            ]
            self.add_ribbon_lock(bm_chest, tie_pts, [0.012 * s, 0.015 * s, 0.014 * s],
                                 [0.005 * s, 0.004 * s, 0.003 * s], "primary", ref_center=chest_axis, radial_xy=True)
            for sg in (-1, 1):
                self.add_box(bm_chest, (sg * sw * 0.68, 0.004 * s, 0.808 * H),
                             (0.072 * s, 0.036 * s, 0.010 * s), rot_euler=(0.0, sg * 0.22, 0.0),
                             bevel_amt=0.003 * s, tile_name="gold")

            # High-visibility fluorescent safety vest ("护学岗" vest!) below chest V-neck (0.555*H -> 0.705*H)
            # + clean vertical shoulder straps & horizontal silver reflective bands -> ZERO V-neck clipping!
            vest_rings = []
            for dz, rx, ry in ((0.555 * H, ww * 1.07, cd * 0.96),
                               (0.585 * H, ww * 1.08, cd * 0.97),
                               (0.612 * H, ww * 1.08, cd * 0.97),
                               (0.648 * H, (ww + sw) * 0.52, cd * 1.02),
                               (0.675 * H, (ww + sw) * 0.53, cd * 1.04),
                               (0.712 * H, sw * 0.94, cd * 1.05)):
                pts = []
                for k in range(20):
                    a = 2.0 * math.pi * k / 20
                    ca, sa = math.cos(a), math.sin(a)
                    pts.append(Vector((math.copysign(abs(ca) ** 0.92, ca) * rx,
                                       -0.002 * s + math.copysign(abs(sa) ** 0.92, sa) * ry, dz)))
                vest_rings.append(pts)
            self.add_loft(bm_chest, vest_rings, ["scarf", "trim", "scarf", "trim", "trim"], cap_start=False, cap_end=False)

            # High-visibility fluorescent shoulder vest straps + crisp silver reflective shoulder stripes
            for sg in (-1, 1):
                sh_vest = [
                    Vector((sg * sw * 0.62,  cd * 0.96 + 0.006 * s, 0.708 * H)),
                    Vector((sg * sw * 0.58,  cd * 0.72 + 0.006 * s, 0.798 * H)),
                    Vector((sg * sw * 0.56, -cd * 0.70 - 0.006 * s, 0.796 * H)),
                    Vector((sg * sw * 0.58, -cd * 1.04 - 0.006 * s, 0.708 * H)),
                ]
                self.add_ribbon_lock(bm_chest, sh_vest, [0.040 * s] * 4, [0.006 * s] * 4, "trim", taper_tip=False, ref_center=chest_axis, radial_xy=True)
                sh_ref = [
                    Vector((sg * sw * 0.62,  cd * 0.97 + 0.009 * s, 0.708 * H)),
                    Vector((sg * sw * 0.58,  cd * 0.73 + 0.009 * s, 0.800 * H)),
                    Vector((sg * sw * 0.56, -cd * 0.71 - 0.009 * s, 0.798 * H)),
                    Vector((sg * sw * 0.58, -cd * 1.05 - 0.009 * s, 0.708 * H)),
                ]
                self.add_ribbon_lock(bm_chest, sh_ref, [0.016 * s] * 4, [0.004 * s] * 4, "scarf", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            self.add_box(bm_chest, (0.075 * s, -cd * 1.06 - 0.008 * s, 0.730 * H),
                         (0.042 * s, 0.008 * s, 0.046 * s), bevel_amt=0.002 * s, tile_name="emblem", uv_planar_y=True)

            # Black duty utility belt + silver buckle
            bm_sp = self.new_part("RIGID:Spine")
            b_rings = []
            for dz in (-0.022 * s, 0.0, 0.022 * s):
                pts = [Vector(((ww * 1.08 + 0.008 * s) * math.cos(2 * math.pi * k / 20),
                               (cd * 0.96 + 0.008 * s) * math.sin(2 * math.pi * k / 20), 0.552 * H + dz))
                       for k in range(20)]
                b_rings.append(pts)
            self.add_loft(bm_sp, b_rings, ["metal_dark", "metal_dark"], cap_start=False, cap_end=False)
            self.add_box(bm_sp, (0.0, -cd * 0.96 - 0.012 * s, 0.552 * H), (0.048 * s, 0.014 * s, 0.042 * s),
                         bevel_amt=0.003 * s, tile_name="scarf")

        # --- MING JIAOYU (1541 County Education Officer) ---
        elif role == "ming_teacher":
            bm_chest = self.new_part("RIGID:Chest")
            # Authentic Ming Yuanlingpao (Round-Collar Official Robe):
            # Raised rounded outer collar + white inner Zhongdan collar edge peeking neatly above!
            for dz_off, rx_c, ry_c, tname in ((0.0, 0.088 * s, 0.080 * s, "primary"),
                                              (0.014 * s, 0.074 * s, 0.068 * s, "shirt")):
                c_pts = []
                for k in range(17):
                    a = 2.0 * math.pi * k / 16
                    # Slight lower scoop in front (-Y) for authentic Ming round collar!
                    scoop = -0.022 * s * max(0.0, -math.sin(a))
                    c_pts.append(Vector((rx_c * math.cos(a), 0.004 * s + ry_c * math.sin(a), 0.822 * H + dz_off + scoop)))
                self.add_ribbon_lock(bm_chest, c_pts, [0.014 * s] * 17, [0.008 * s] * 17, tname, taper_tip=False)
            # Right-side (-X) brass clasp button on round-collar fastening!
            self.add_box(bm_chest, (-0.085 * s, -cd * 0.80 - 0.008 * s, 0.785 * H),
                         (0.014 * s, 0.010 * s, 0.014 * s), bevel_amt=0.003 * s, tile_name="gold")

            # Embroidered Mandarin Civil Official Rank Badge (Buzi 补子) on BOTH Chest & Back!
            self.add_box(bm_chest, (0.0, -cd * 1.03 - 0.006 * s, 0.715 * H),
                         (0.168 * s, 0.010 * s, 0.168 * s), rot_euler=(0.04, 0.0, 0.0),
                         bevel_amt=0.002 * s, tile_name="emblem", uv_planar_y=True)
            self.add_box(bm_chest, (0.0,  cd * 0.99 + 0.006 * s, 0.715 * H),
                         (0.162 * s, 0.010 * s, 0.162 * s), rot_euler=(-0.03, 0.0, 0.0),
                         bevel_amt=0.002 * s, tile_name="emblem", uv_planar_y=True)

            # Authentic Ming Rigid Jade-Plaque Official Hoop Belt (Gedai / Yudai 革带)
            bm_sp = self.new_part("RIGID:Spine")
            gd_rings = []
            for dz in (-0.022 * s, 0.0, 0.022 * s):
                pts = [Vector(((ww * 1.12) * math.cos(2 * math.pi * k / 22),
                               (cd * 1.00) * math.sin(2 * math.pi * k / 22), 0.592 * H + dz))
                       for k in range(22)]
                gd_rings.append(pts)
            self.add_loft(bm_sp, gd_rings, ["trim", "trim"], cap_start=False, cap_end=False)
            # Gold-mounted jade rectangular plaques studded around the official hoop belt!
            for k in range(8):
                a = 2.0 * math.pi * k / 8.0 + math.pi / 8.0
                px = (ww * 1.14) * math.cos(a)
                py = (cd * 1.02) * math.sin(a)
                yaw_p = math.atan2(px, -py)
                self.add_box(bm_sp, (px, py, 0.592 * H), (0.044 * s, 0.010 * s, 0.034 * s),
                             rot_euler=(0.0, 0.0, yaw_p), bevel_amt=0.0025 * s, tile_name="gold")

            # Folded Bamboo-and-Gold Folding Fan (Zheshan 折扇) cleanly held in RIGHT hand (-X = Hand.R)!
            bm_fan = self.new_part("RIGID:Hand.R")
            _, _, _, wr_r, hd_r = self.get_arm_chain_points(-1)
            palm_r = wr_r.lerp(hd_r, 0.58)
            self.add_box(bm_fan, palm_r + Vector((0.008 * s, -0.095 * s, -0.010 * s)),
                         (0.018 * s, 0.225 * s, 0.024 * s), rot_euler=(0.14, 0.32, 0.08),
                         bevel_amt=0.004 * s, tile_name="gold")

        # --- MING SHENGYUAN (1541 County Scholar) ---
        elif role == "ming_student":
            bm_chest = self.new_part("RIGID:Chest")
            chest_axis = Vector((0.0, 0.02 * s, 0.74 * H))
            # Continuous Ming back-of-neck black Zao-trim collar + white inner Zhongdan band
            back_trim = [Vector((0.082 * s * math.cos(math.radians(a)), 0.006 * s + 0.076 * s * math.sin(math.radians(a)), 0.826 * H))
                         for a in range(-10, 195, 16)]
            self.add_ribbon_lock(bm_chest, back_trim, [0.018 * s] * len(back_trim), [0.006 * s] * len(back_trim), "trim", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            # AUTHENTIC MING JIAOLING YOUREN (交领右衽 — Left collar crosses OVER Right collar forming 'y' from front!)
            under_pts = [
                Vector((-0.076 * s, 0.006 * s, 0.826 * H)),
                Vector((-0.068 * s, -0.048 * s, 0.810 * H)),
                Vector((-0.044 * s, -cd * 0.94 - 0.006 * s, 0.768 * H)),
                Vector(( 0.006 * s, -cd * 1.02 - 0.006 * s, 0.715 * H)),
            ]
            self.add_ribbon_lock(bm_chest, under_pts, [0.018 * s, 0.020 * s, 0.022 * s, 0.018 * s],
                                 [0.005 * s, 0.006 * s, 0.006 * s, 0.005 * s], "trim", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            over_pts = [
                Vector(( 0.076 * s, 0.006 * s, 0.826 * H)),
                Vector(( 0.068 * s, -0.048 * s, 0.810 * H)),
                Vector(( 0.040 * s, -cd * 0.95 - 0.011 * s, 0.768 * H)),
                Vector((-0.014 * s, -cd * 1.04 - 0.012 * s, 0.710 * H)),
                Vector((-0.088 * s, -cd * 0.92 - 0.010 * s, 0.650 * H)),
                Vector((-0.118 * s, -cd * 0.62 - 0.006 * s, 0.600 * H)),
            ]
            self.add_ribbon_lock(bm_chest, over_pts, [0.019 * s, 0.022 * s, 0.024 * s, 0.024 * s, 0.022 * s, 0.016 * s],
                                 [0.006 * s, 0.007 * s, 0.007 * s, 0.007 * s, 0.006 * s, 0.005 * s], "trim", taper_tip=False, ref_center=chest_axis, radial_xy=True)
            # Crisp white inner Zhongdan V-collar peeking neatly inside the black lapels
            for sg in (-1, 1):
                wh_pts = [
                    Vector((sg * 0.060 * s, -0.010 * s, 0.834 * H)),
                    Vector((sg * 0.032 * s, -cd * 0.92 - 0.005 * s, 0.782 * H)),
                    Vector((0.0,            -cd * 0.99 - 0.005 * s, 0.736 * H)),
                ]
                self.add_ribbon_lock(bm_chest, wh_pts, [0.011 * s, 0.012 * s, 0.009 * s],
                                     [0.004 * s, 0.004 * s, 0.003 * s], "shirt", taper_tip=False, ref_center=chest_axis, radial_xy=True)

            # Black silk Taodai (绦带) waist sash with front knot & twin hanging tasseled ribbons!
            bm_sp = self.new_part("RIGID:Spine")
            sash_rings = []
            for dz in (-0.018 * s, 0.0, 0.018 * s):
                pts = [Vector(((ww * 1.08) * math.cos(2 * math.pi * k / 22),
                               (cd * 0.98) * math.sin(2 * math.pi * k / 22), 0.592 * H + dz))
                       for k in range(22)]
                sash_rings.append(pts)
            self.add_loft(bm_sp, sash_rings, ["scarf", "scarf"], cap_start=False, cap_end=False)
            # Sash knot + twin hanging tails
            self.add_box(bm_sp, (0.0, -cd * 0.98 - 0.012 * s, 0.592 * H), (0.042 * s, 0.020 * s, 0.032 * s),
                         bevel_amt=0.006 * s, tile_name="scarf")
            for sx_t, tlen in ((-0.020, 0.255), (0.022, 0.285)):
                st_pts = [
                    Vector((sx_t * 0.6 * s, -cd * 1.00 - 0.014 * s, 0.585 * H)),
                    Vector((sx_t * 1.3 * s, -cd * 1.12 - 0.014 * s, 0.585 * H - tlen * 0.45 * s)),
                    Vector((sx_t * 1.6 * s, -cd * 1.18 - 0.012 * s, 0.585 * H - tlen * s)),
                ]
                self.add_ribbon_lock(bm_sp, st_pts, [0.015 * s, 0.018 * s, 0.014 * s],
                                     [0.005 * s, 0.005 * s, 0.004 * s], "scarf", taper_tip=False)

            # Indigo Thread-Bound Classic Book ("四书集注") cradled cleanly in LEFT hand (+X = Hand.L)!
            bm_bk = self.new_part("RIGID:Hand.L")
            _, _, _, wr_l, hd_l = self.get_arm_chain_points(1)
            palm_l = wr_l.lerp(hd_l, 0.55)
            bk_c = palm_l + Vector((-0.016 * s, -0.056 * s, 0.005 * s))
            self.add_box(bm_bk, bk_c, (0.024 * s, 0.145 * s, 0.205 * s),
                         rot_euler=(0.12, -0.44, -0.10), bevel_amt=0.0025 * s, tile_name="bag")
            # Cream paper page edges + white title slip (Qiantiao 签条)
            self.add_box(bm_bk, bk_c + Vector((0.0, -0.006 * s, 0.0)), (0.017 * s, 0.148 * s, 0.198 * s),
                         rot_euler=(0.12, -0.44, -0.10), bevel_amt=0.001 * s, tile_name="paper")
            self.add_box(bm_bk, bk_c + Vector((0.012 * s, -0.032 * s, 0.035 * s)), (0.004 * s, 0.032 * s, 0.110 * s),
                         rot_euler=(0.12, -0.44, -0.10), bevel_amt=0.0008 * s, tile_name="paper")

    # -----------------------------------------------------------------------
    # Finalize Joined Mesh + Clean Normals + Region Vertex Groups
    # -----------------------------------------------------------------------
    def build_joined_object(self, role, atlas_mat):
        self.build_torso()
        self.build_arms_and_hands()
        self.build_legs_and_shoes()
        self.build_head_and_hair()
        self.build_garment_details_and_props(role)

        # Merge all bmesh parts into one single mesh while tracking exact vertex ranges per region!
        part_objs = []
        for idx, (bm, tag) in enumerate(self.parts):
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            m = bpy.data.meshes.new(f"part_{idx}_{tag}")
            bm.to_mesh(m)
            bm.free()
            o = bpy.data.objects.new(f"part_{idx}_{tag}", m)
            o.data.materials.append(atlas_mat)
            bpy.context.scene.collection.objects.link(o)
            vg = o.vertex_groups.new(name=f"__TAG__{tag}")
            vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
            part_objs.append(o)

        bpy.ops.object.select_all(action='DESELECT')
        for o in part_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = part_objs[0]
        bpy.ops.object.join()

        body_obj = part_objs[0]
        body_obj.name = "BodyMesh"
        body_obj.data.name = "CharacterBody"

        # Clean single-material slot
        body_obj.data.materials.clear()
        body_obj.data.materials.append(atlas_mat)
        return body_obj


# ---------------------------------------------------------------------------
# Cycles + OIDN Human-Scale Ambient Occlusion Baker (UVMap_AO -> glTF Occlusion)
# ---------------------------------------------------------------------------
def bake_character_cycles_ao(body_obj, role, tex_size=512):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass

    if scene.world is None:
        scene.world = bpy.data.worlds.new("CharAOWorld")
    # Human-scale AO ray distance (0.40 m): crisp shadows under chin, collar, scarf, straps, sleeves!
    scene.world.light_settings.distance = 0.40

    mesh = body_obj.data
    if "UVMap_AO" not in mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap_AO")
    mesh.uv_layers.active = mesh.uv_layers["UVMap_AO"]
    mesh.uv_layers["UVMap"].active_render = True

    bpy.ops.object.select_all(action='DESELECT')
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.016, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')

    ao_img = bpy.data.images.new(f"char_{role}_ao", width=tex_size, height=tex_size, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'
    ao_img.pack()

    mat = body_obj.data.materials[0]
    nt = mat.node_tree
    uv_node = nt.nodes.new("ShaderNodeUVMap")
    uv_node.uv_map = "UVMap_AO"
    ao_tex = nt.nodes.new("ShaderNodeTexImage")
    ao_tex.image = ao_img
    ao_tex.name = "__AO_BAKE_TARGET__"
    nt.links.new(uv_node.outputs["UV"], ao_tex.inputs["Vector"])

    gltf_grp = get_or_create_gltf_output_group()
    gltf_out = nt.nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = gltf_grp
    nt.links.new(ao_tex.outputs["Color"], gltf_out.inputs["Occlusion"])
    nt.nodes.active = ao_tex

    scene.cycles.bake_type = 'AO'
    scene.render.bake.margin = 4
    scene.render.bake.use_clear = True
    bpy.ops.object.bake(type='AO')

    # Post-bake soft lift: keep rich ambient depth while preventing dark smudges on skin/hair
    px = np.empty(tex_size * tex_size * 4, dtype=np.float32)
    ao_img.pixels.foreach_get(px)
    arr = px.reshape((tex_size, tex_size, 4))
    luma = np.clip(arr[..., 0], 0.0, 1.0)
    lifted = np.clip(0.42 + 0.58 * np.power(luma, 0.82), 0.42, 1.0)
    arr[..., 0] = lifted
    arr[..., 1] = lifted
    arr[..., 2] = lifted
    arr[..., 3] = 1.0
    ao_img.pixels.foreach_set(arr.reshape(-1))
    ao_img.pack()

    # Restore primary UVMap as active
    mesh.uv_layers.active = mesh.uv_layers["UVMap"]
    return ao_img


# ---------------------------------------------------------------------------
# A-Pose 19-Bone Armature (Explicit Deterministic Bone Rolls!)
# ---------------------------------------------------------------------------
def create_apose_armature(builder):
    cfg = builder.cfg
    H = builder.H
    s = builder.s
    hw = cfg["hip_w"] * s
    hc = builder.get_head_center()

    arm_data = bpy.data.armatures.new("CharacterRig")
    arm_obj = bpy.data.objects.new("CharacterRig", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones
    FRONT_Z = Vector((0.0, -1.0, 0.0))
    UP_Z = Vector((0.0, 0.0, 1.0))

    def add_bone(name, head, tail, parent=None, connected=False, roll_axis=FRONT_Z):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.align_roll(roll_axis)
        if parent:
            b.parent = parent
            b.use_connect = connected
        return b

    # Spine chain (local +Y = UP, +Z = FRONT -Y, +X = LEFT +X -> +rx = lean forward, +ry = turn left!)
    hips = add_bone("Hips",  (0, 0, 0.500 * H), (0, 0, 0.585 * H))
    spine = add_bone("Spine", (0, 0, 0.585 * H), (0, 0, 0.695 * H), hips, True)
    chest = add_bone("Chest", (0, 0, 0.695 * H), (0, 0.004 * s, 0.830 * H), spine, True)
    neck = add_bone("Neck",  (0, 0.004 * s, 0.830 * H), (0, 0.004 * s, 0.885 * H), chest, True)
    add_bone("Head", (0, 0.004 * s, 0.885 * H), (0, 0.002 * s, hc.z + 0.105 * s), neck, True)

    # Arms (A-Pose 32-deg! True anatomical sides: .L on +X, .R on -X!)
    for side_str, sg in (("L", 1), ("R", -1)):
        sh_in, sh_pt, el_pt, wr_pt, hd_tip = builder.get_arm_chain_points(sg)
        sh = add_bone(f"Shoulder.{side_str}", sh_in, sh_pt, chest, False, FRONT_Z)
        ua = add_bone(f"UpperArm.{side_str}", sh_pt, el_pt, sh, True, FRONT_Z)
        fa = add_bone(f"Forearm.{side_str}", el_pt, wr_pt, ua, True, FRONT_Z)
        add_bone(f"Hand.{side_str}", wr_pt, hd_tip, fa, True, FRONT_Z)

        # Legs (local +Y = DOWN, +Z = FRONT -Y -> +rx = forward leg swing, -rx = backward knee bend!)
        hx = sg * hw * 0.50
        ax = sg * hw * 0.53
        th = add_bone(f"Thigh.{side_str}", (hx, 0, 0.495 * H), (hx * 0.5 + ax * 0.5, -0.003 * s, 0.270 * H), hips, False, FRONT_Z)
        sn = add_bone(f"Shin.{side_str}",  (hx * 0.5 + ax * 0.5, -0.003 * s, 0.270 * H), (ax, 0.0, 0.048 * H), th, True, FRONT_Z)
        add_bone(f"Foot.{side_str}", (ax, 0.0, 0.048 * H), (ax, -0.115 * s, 0.015 * s), sn, True, UP_Z)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


# ---------------------------------------------------------------------------
# Region-Aware Anatomical Skinning (Zero Torso-Arm Bleed or Skirt Stretching!)
# ---------------------------------------------------------------------------
def assign_anatomical_weights(mesh_obj, arm_obj, builder):
    H = builder.H
    s = builder.s
    bones = arm_obj.data.bones
    vgroups = {b.name: mesh_obj.vertex_groups.new(name=b.name) for b in bones}

    tag_groups = [vg for vg in mesh_obj.vertex_groups if vg.name.startswith("__TAG__")]
    idx_to_tag = {vg.index: vg.name[len("__TAG__"):] for vg in tag_groups}

    vert_tag = {}
    for v in mesh_obj.data.vertices:
        for g in v.groups:
            if g.group in idx_to_tag and g.weight > 0.5:
                vert_tag[v.index] = idx_to_tag[g.group]
                break

    def seg_dist(p, a, b):
        ab = b - a
        l2 = ab.length_squared
        if l2 < 1e-8:
            return (p - a).length
        t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
        return (p - (a + ab * t)).length

    bone_data = {}
    for b in bones:
        falloff = 0.068 * s
        if b.name in ("Hips", "Spine", "Chest"):
            falloff = 0.115 * s
        elif b.name in ("Shoulder.L", "Shoulder.R"):
            falloff = 0.082 * s
        elif b.name in ("Neck", "Head"):
            falloff = 0.065 * s
        elif b.name.startswith("Hand."):
            falloff = 0.055 * s
        bone_data[b.name] = (b.head_local.copy(), b.tail_local.copy(), falloff)

    ALLOWED_BY_REGION = {
        "TORSO": ("Hips", "Spine", "Chest", "Neck", "Shoulder.L", "Shoulder.R"),
        "ARM_L": ("Chest", "Shoulder.L", "UpperArm.L", "Forearm.L", "Hand.L"),
        "ARM_R": ("Chest", "Shoulder.R", "UpperArm.R", "Forearm.R", "Hand.R"),
        "LEG_L": ("Hips", "Thigh.L", "Shin.L", "Foot.L"),
        "LEG_R": ("Hips", "Thigh.R", "Shin.R", "Foot.R"),
    }

    for v in mesh_obj.data.vertices:
        tag = vert_tag.get(v.index, "TORSO")
        p = v.co

        if tag.startswith("RIGID:"):
            target = tag.split(":", 1)[1]
            vgroups[target if target in vgroups else "Hips"].add([v.index], 1.0, 'REPLACE')
            continue

        if tag == "HEAD_RIGID":
            # 100% Head so first-person head-hide works cleanly with zero lingering neck artifacts!
            vgroups["Head"].add([v.index], 1.0, 'REPLACE')
            continue

        if tag == "SKIRT":
            # Smooth ergonomic skirt/robe drape: Hips at waist -> gentle Thigh.L / Thigh.R follow below!
            # Keeps sitting & walking robes smooth without tearing across the center!
            z_norm = max(0.0, min(1.0, (0.55 * H - p.z) / (0.38 * H)))  # 0 at waist, 1 at hem
            w_hips = max(0.22, 1.0 - z_norm * 0.78)
            rem = 1.0 - w_hips
            # Smooth L/R blend across centerline (L=+X, R=-X)
            side_t = max(0.0, min(1.0, 0.5 + p.x / (0.24 * s)))
            w_l = rem * side_t
            w_r = rem * (1.0 - side_t)
            # Lower Ming robe hem also follows Shin very slightly (15%) for graceful long strides
            if p.z < 0.27 * H:
                sh_f = max(0.0, min(0.25, (0.27 * H - p.z) / (0.20 * H) * 0.25))
                vgroups["Hips"].add([v.index], w_hips, 'REPLACE')
                if w_l > 0.01:
                    vgroups["Thigh.L"].add([v.index], w_l * (1.0 - sh_f), 'REPLACE')
                    vgroups["Shin.L"].add([v.index], w_l * sh_f, 'REPLACE')
                if w_r > 0.01:
                    vgroups["Thigh.R"].add([v.index], w_r * (1.0 - sh_f), 'REPLACE')
                    vgroups["Shin.R"].add([v.index], w_r * sh_f, 'REPLACE')
            else:
                vgroups["Hips"].add([v.index], w_hips, 'REPLACE')
                if w_l > 0.01:
                    vgroups["Thigh.L"].add([v.index], w_l, 'REPLACE')
                if w_r > 0.01:
                    vgroups["Thigh.R"].add([v.index], w_r, 'REPLACE')
            continue

        allowed = ALLOWED_BY_REGION.get(tag, ("Hips", "Spine", "Chest"))
        weights = {}
        for bname in allowed:
            if tag == "TORSO" and bname.startswith("Shoulder."):
                # Only influence outer upper deltoid corner of torso
                if p.z < 0.73 * H or abs(p.x) < builder.cfg["shoulder_w"] * s * 0.55:
                    continue
                if bname.endswith(".L") and p.x < 0:
                    continue
                if bname.endswith(".R") and p.x > 0:
                    continue
            if tag == "TORSO" and bname == "Neck" and p.z < 0.80 * H:
                continue

            a, b, rad = bone_data[bname]
            d = seg_dist(p, a, b)
            w = math.exp(-((d / rad) ** 2) * 1.85)
            if w > 0.008:
                weights[bname] = w

        if not weights:
            fallback = "Hips"
            if tag == "ARM_L":
                fallback = "Forearm.L"
            elif tag == "ARM_R":
                fallback = "Forearm.R"
            elif tag == "LEG_L":
                fallback = "Thigh.L"
            elif tag == "LEG_R":
                fallback = "Thigh.R"
            weights[fallback] = 1.0

        top = sorted(weights.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(w for _, w in top)
        for bname, w in top:
            vgroups[bname].add([v.index], w / tot, 'REPLACE')

    for vg in tag_groups:
        mesh_obj.vertex_groups.remove(vg)

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm_obj


# ---------------------------------------------------------------------------
# 12 Biomechanical Animations (Mathematically Verified for A-Pose Bone Axes!)
#
# Verified local bone axes (align_roll(0,-1,0)):
#   Spine/Chest/Neck/Head (+Y=UP, +Z=FRONT):
#     +rx = lean/nod FORWARD, +ry = turn LEFT, +rz = lean RIGHT
#     Hips.location: (x=LEFT, y=UP, z=FORWARD)
#   Thigh/Shin (+Y=DOWN, +Z=FRONT):
#     +rx = swing FORWARD (hip flexion), -rx = swing BACKWARD (knee flexion!)
#   Foot (+Y=FORWARD, +Z=UP):
#     +rx = toes UP (dorsiflex), -rx = toes DOWN (plantarflex)
#   UpperArm/Forearm/Hand (+Y=DOWN-OUT 32deg A-pose, +Z=FRONT):
#     +rx = swing FORWARD/UP (shoulder/elbow flexion!)
#     Right arm (-X): +rz = ADDUCT down to side, -rz = ABDUCT outward!
#     Left  arm (+X): -rz = ADDUCT down to side, +rz = ABDUCT outward!
# ---------------------------------------------------------------------------
def bake_animations(arm_obj, builder, role):
    H = builder.H
    s = builder.s
    wide = builder.cfg["wide_sleeve"]
    is_f = builder.cfg["gender"] == "f"

    # Natural resting arm adduction from 32-deg A-Pose (slightly wider clearance for Ming wide sleeves!)
    adduct = 0.24 if wide else (0.42 if is_f else 0.44)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='POSE')
    pb = arm_obj.pose.bones

    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    def clear_pose():
        for b in pb:
            b.rotation_mode = 'XYZ'
            b.rotation_euler = (0.0, 0.0, 0.0)
            b.location = (0.0, 0.0, 0.0)

    def key_all(frame):
        for b in pb:
            b.keyframe_insert(data_path="rotation_euler", frame=frame)
            if b.name == "Hips":
                b.keyframe_insert(data_path="location", frame=frame)

    def make_clip(name, total_frames, eval_fn, step=3):
        act = bpy.data.actions.new(name)
        arm_obj.animation_data.action = act
        for f in range(1, total_frames + 1, step):
            u = (f - 1) / (total_frames - 1)
            clear_pose()
            eval_fn(u)
            key_all(f)
        if (total_frames - 1) % step != 0:
            clear_pose()
            eval_fn(1.0)
            key_all(total_frames)
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, act)
        strip.name = name
        arm_obj.animation_data.action = None

    # Rest A-Pose arm abduction is 32 deg; slight outward clearance for wide Ming sleeves!
    rest_abd = math.radians(32.0)
    base_clear = 0.18 if wide else 0.06
    AX_FRONT = Vector((0.0, -1.0, 0.0))
    AX_RIGHT = Vector((-1.0, 0.0, 0.0))

    def set_arm(side, rx_u, ry_u, rz_abduct_from_down, rx_f, ry_f=0.0, rz_f=0.0, rx_h=0.0):
        """
        Exact world-decoupled shoulder kinematics (zero A-Pose cross-axis drift!):
          rx_u > 0              : swing arm straight FORWARD / UP in sagittal plane
          rz_abduct_from_down=0 : arm hangs naturally beside torso (with Ming wide-sleeve clearance)
          rz_abduct_from_down>0 : abduct arm OUTWARD away from torso (e.g. 1.52 = horizontal T-pose)
          ry_u                  : inward/outward axial twist along humerus (+ = outward, - = inward toward chest)
          rx_f > 0              : bend elbow FORWARD / UP
        """
        sg = 1 if side == "L" else -1
        pb_u = pb[f"UpperArm.{side}"]
        M = pb_u.bone.matrix_local.to_3x3()

        R_to_down = Matrix.Rotation(-sg * rest_abd, 3, AX_FRONT)
        R_abd = Matrix.Rotation(sg * (rz_abduct_from_down + base_clear), 3, AX_FRONT)
        R_pitch = Matrix.Rotation(rx_u, 3, AX_RIGHT)
        R_world = R_pitch @ R_abd @ R_to_down
        R_local = (M.inverted() @ R_world @ M) @ Euler((0.0, sg * ry_u, 0.0), 'XYZ').to_matrix()

        pb_u.rotation_euler = R_local.to_euler('XYZ')
        pb[f"Forearm.{side}"].rotation_euler = (rx_f, sg * ry_f, sg * rz_f)
        pb[f"Hand.{side}"].rotation_euler = (rx_h, 0.0, 0.0)

    def anim_idle(u):
        p = u * 2.0 * math.pi
        pb["Hips"].location = (math.sin(p) * 0.007 * s, math.sin(p * 2.0) * 0.003 * s, 0.0)
        pb["Hips"].rotation_euler = (0.01, 0.0, math.sin(p) * 0.015)
        pb["Spine"].rotation_euler = (0.015 + math.sin(p * 2.0) * 0.014, math.sin(p) * 0.014, -math.sin(p) * 0.012)
        pb["Chest"].rotation_euler = (math.sin(p * 2.0) * 0.016, math.sin(p) * 0.018, 0.0)
        pb["Neck"].rotation_euler = (-0.01, math.sin(p * 0.5) * 0.035, 0.0)
        pb["Head"].rotation_euler = (math.sin(p * 2.0) * 0.018, math.sin(p) * 0.075, math.sin(p * 0.5) * 0.016)
        pb["Shoulder.L"].rotation_euler = (0.0, 0.0, -0.02 - math.sin(p * 2.0) * 0.014)
        pb["Shoulder.R"].rotation_euler = (0.0, 0.0,  0.02 + math.sin(p * 2.0) * 0.014)
        # Relaxed gentle elbow curve; teachers hold tablet subtly poised, Ming student cradles book!
        if role in ("modern_teacher_m", "modern_teacher_f"):
            set_arm("L", math.sin(p) * 0.03, 0.03, 0.02, 0.22 + math.sin(p) * 0.02)
            set_arm("R", 0.28 + math.sin(p) * 0.02, -0.06, 0.05, 0.55 - math.sin(p) * 0.02)
        elif role == "ming_student":
            set_arm("L", 0.24 + math.sin(p) * 0.02, -0.06, 0.04, 0.58)
            set_arm("R", -math.sin(p) * 0.03, 0.03, 0.05, 0.24)
        else:
            set_arm("L",  math.sin(p) * 0.03, 0.03, 0.03, 0.18 + math.sin(p) * 0.02)
            set_arm("R", -math.sin(p) * 0.03, 0.03, 0.03, 0.18 - math.sin(p) * 0.02)

    def anim_walk(u):
        p = u * 2.0 * math.pi
        sL = math.sin(p)
        sR = math.sin(p + math.pi)
        cL = math.cos(p)
        cR = math.cos(p + math.pi)
        bob = abs(cL) * 0.026 * s
        lat = cL * 0.013 * s
        pb["Hips"].location = (lat, bob, 0.0)
        pb["Hips"].rotation_euler = (0.03, -sL * 0.065, cL * 0.038)
        pb["Spine"].rotation_euler = (0.02, sL * 0.035, -cL * 0.022)
        pb["Chest"].rotation_euler = (0.035, sL * 0.080, -cL * 0.018)
        pb["Neck"].rotation_euler = (-0.015, -sL * 0.028, 0.0)
        pb["Head"].rotation_euler = (-0.015 + math.sin(p * 2.0) * 0.012, -sL * 0.030, cL * 0.014)
        pb["Shoulder.L"].rotation_euler = (0.0, sL * 0.05, -0.02)
        pb["Shoulder.R"].rotation_euler = (0.0, sR * 0.05,  0.02)

        # True anatomical gait: Thigh +rx swings FORWARD; Shin -rx bends knee BACKWARD!
        stride = 0.36 if wide else 0.44
        thL = sL * stride + (0.05 if sL > 0 else 0.0)
        thR = sR * stride + (0.05 if sR > 0 else 0.0)
        pb["Thigh.L"].rotation_euler = (thL, 0.0, 0.0)
        pb["Thigh.R"].rotation_euler = (thR, 0.0, 0.0)
        # Knee bends backward (-rx) most strongly during swing phase (when cL > 0 or leg pushing off)
        knL = -max(0.05, cL * 0.62 + max(0.0, -sL) * 0.16)
        knR = -max(0.05, cR * 0.62 + max(0.0, -sR) * 0.16)
        pb["Shin.L"].rotation_euler = (knL, 0.0, 0.0)
        pb["Shin.R"].rotation_euler = (knR, 0.0, 0.0)
        pb["Foot.L"].rotation_euler = (sL * 0.20 - max(0.0, -cL) * 0.10, 0.0, 0.0)
        pb["Foot.R"].rotation_euler = (sR * 0.20 - max(0.0, -cR) * 0.10, 0.0, 0.0)

        # Counter-phase natural arm swing with forearm pendulum lag
        arm_amp = 0.26 if wide else 0.38
        lagL = math.sin(p - 0.35)
        lagR = math.sin(p + math.pi - 0.35)
        set_arm("L", -sL * arm_amp, 0.03, 0.03, 0.24 + max(0.0, -lagL) * 0.26)
        set_arm("R", -sR * arm_amp, 0.03, 0.03, 0.24 + max(0.0, -lagR) * 0.26)

    def anim_jog(u):
        p = u * 2.0 * math.pi
        sL = math.sin(p)
        sR = math.sin(p + math.pi)
        cL = math.cos(p)
        cR = math.cos(p + math.pi)
        pb["Hips"].location = (cL * 0.015 * s, abs(cL) * 0.052 * s, 0.0)
        pb["Hips"].rotation_euler = (0.07, -sL * 0.08, cL * 0.045)
        pb["Chest"].rotation_euler = (0.14, sL * 0.11, -cL * 0.025)
        pb["Head"].rotation_euler = (-0.09, -sL * 0.035, 0.0)
        pb["Thigh.L"].rotation_euler = (sL * 0.64 + 0.08, 0.0, 0.0)
        pb["Thigh.R"].rotation_euler = (sR * 0.64 + 0.08, 0.0, 0.0)
        pb["Shin.L"].rotation_euler = (-max(0.12, cL * 1.05 + 0.15), 0.0, 0.0)
        pb["Shin.R"].rotation_euler = (-max(0.12, cR * 1.05 + 0.15), 0.0, 0.0)
        pb["Foot.L"].rotation_euler = (sL * 0.24, 0.0, 0.0)
        pb["Foot.R"].rotation_euler = (sR * 0.24, 0.0, 0.0)
        set_arm("L", -sL * 0.56 + 0.10, 0.04, 0.04, 1.05 + math.sin(p - 0.35) * 0.18)
        set_arm("R", -sR * 0.56 + 0.10, 0.04, 0.04, 1.05 + math.sin(p + math.pi - 0.35) * 0.18)

    def anim_sit(u):
        p = u * 2.0 * math.pi
        # Lower hips cleanly onto chair seat & lean slightly forward so student backpack clears backrest!
        pb["Hips"].location = (0.0, -0.34 * s, -0.07 * s)
        pb["Spine"].rotation_euler = (0.08 + math.sin(p) * 0.018, 0.0, 0.0)
        pb["Chest"].rotation_euler = (0.04 + math.sin(p * 2.0) * 0.014, math.sin(p) * 0.025, 0.0)
        pb["Head"].rotation_euler = (0.08 + math.sin(p * 2.0) * 0.035, math.sin(p) * 0.08, 0.0)
        # Thighs forward (+1.48 rad), knees bent straight down (-1.48 rad)
        pb["Thigh.L"].rotation_euler = (1.48, 0.0, 0.03)
        pb["Thigh.R"].rotation_euler = (1.48, 0.0, -0.03)
        pb["Shin.L"].rotation_euler = (-1.48, 0.0, 0.0)
        pb["Shin.R"].rotation_euler = (-1.48, 0.0, 0.0)
        pb["Foot.L"].rotation_euler = (0.04, 0.0, 0.0)
        pb["Foot.R"].rotation_euler = (0.04, 0.0, 0.0)
        # Hands resting naturally on desk / lap with subtle note-taking movement
        set_arm("L", 0.44, -0.08, 0.06, 0.62 + math.sin(p) * 0.04)
        set_arm("R", 0.46 + math.sin(p * 2.0) * 0.04, -0.08, 0.06, 0.65 + math.sin(p * 3.0) * 0.06)

    def anim_lecture(u):
        p = u * 2.0 * math.pi
        pb["Spine"].rotation_euler = (0.02, math.sin(p) * 0.04, 0.0)
        pb["Chest"].rotation_euler = (0.025, math.sin(p) * 0.08, 0.0)
        pb["Head"].rotation_euler = (0.02, math.sin(p) * 0.22, 0.0)
        set_arm("R", 0.44 + math.sin(p * 2.0) * 0.16, -0.08, 0.14, 0.64 + math.sin(p * 2.0 - 0.3) * 0.18)
        set_arm("L", 0.22 + math.cos(p) * 0.06, -0.05, 0.05, 0.40)

    def anim_bow(u):
        # Authentic classical Chinese Gongshou / Zuoyi (拱手作揖) bow — hands meet politely at chest center!
        p = u * 2.0 * math.pi
        b = max(0.0, math.sin(p)) * 0.30
        pb["Spine"].rotation_euler = (b * 0.65, 0.0, 0.0)
        pb["Chest"].rotation_euler = (b * 0.45, 0.0, 0.0)
        pb["Head"].rotation_euler = (b * 0.35, 0.0, 0.0)
        set_arm("L", 0.78 + b * 0.35, 0.56, -0.04, 0.92)
        set_arm("R", 0.78 + b * 0.35, 0.56, -0.04, 0.92)

    def anim_wave(u):
        p = u * 2.0 * math.pi
        pb["Spine"].rotation_euler = (0.02, -0.04, 0.02)
        pb["Head"].rotation_euler = (-0.03, math.sin(p) * 0.08, -0.03)
        # Right arm lifted warmly OUTWARD & UP (zero face occlusion!), forearm waving cheerily side-to-side!
        set_arm("R", 2.38, -0.15, 0.42 + math.sin(p * 2.0) * 0.10, 0.36, rz_f=math.sin(p * 2.0 - 0.3) * 0.34)
        set_arm("L", 0.08, 0.04, 0.02, 0.22)

    def anim_raise_hand(u):
        p = u * 2.0 * math.pi
        pb["Spine"].rotation_euler = (0.03, 0.0, 0.0)
        pb["Head"].rotation_euler = (-0.04, math.sin(p * 0.5) * 0.05, 0.0)
        # Right arm raised straight overhead beside right ear!
        set_arm("R", 2.86 + math.sin(p) * 0.04, 0.0, 0.12, 0.10)
        set_arm("L", 0.16, 0.04, 0.02, 0.28)

    def anim_sit_raise_hand(u):
        p = u * 2.0 * math.pi
        pb["Hips"].location = (0.0, -0.34 * s, -0.07 * s)
        pb["Spine"].rotation_euler = (0.06 + math.sin(p) * 0.018, 0.0, 0.0)
        pb["Chest"].rotation_euler = (0.03, 0.0, 0.0)
        pb["Head"].rotation_euler = (-0.02, math.sin(p * 0.5) * 0.05, 0.0)
        pb["Thigh.L"].rotation_euler = (1.48, 0.0, 0.03)
        pb["Thigh.R"].rotation_euler = (1.48, 0.0, -0.03)
        pb["Shin.L"].rotation_euler = (-1.48, 0.0, 0.0)
        pb["Shin.R"].rotation_euler = (-1.48, 0.0, 0.0)
        set_arm("L", 0.44, -0.12, 0.04, 0.62)
        set_arm("R", 2.82 + math.sin(p) * 0.04, 0.0, 0.14, 0.12)

    def anim_calisthenics(u):
        # 4 rhythmic 8-beat campus broadcast-exercise phases!
        ph = u * 4.0
        if ph < 1.0:
            # Phase 1: Lateral T-raise + rhythmic knee bounce
            k = math.sin(ph * math.pi)
            pb["Hips"].location = (0.0, -0.032 * k * s, 0.0)
            pb["Thigh.L"].rotation_euler = (0.16 * k, 0.0, 0.0)
            pb["Thigh.R"].rotation_euler = (0.16 * k, 0.0, 0.0)
            pb["Shin.L"].rotation_euler = (-0.32 * k, 0.0, 0.0)
            pb["Shin.R"].rotation_euler = (-0.32 * k, 0.0, 0.0)
            set_arm("L", 0.10 * k, 0.0, 0.04 + 1.48 * k, 0.12)
            set_arm("R", 0.10 * k, 0.0, 0.04 + 1.48 * k, 0.12)
        elif ph < 2.0:
            # Phase 2: Overhead upward stretch
            k = math.sin((ph - 1.0) * math.pi)
            pb["Hips"].location = (0.0, 0.022 * k * s, 0.0)
            pb["Spine"].rotation_euler = (-0.06 * k, 0.0, 0.0)
            pb["Head"].rotation_euler = (-0.14 * k, 0.0, 0.0)
            set_arm("L", 2.65 * k, 0.0, 0.04 + 0.25 * k, 0.10)
            set_arm("R", 2.65 * k, 0.0, 0.04 + 0.25 * k, 0.10)
        elif ph < 3.0:
            # Phase 3: Chest expansion swing
            k = math.sin((ph - 2.0) * math.pi)
            pb["Chest"].rotation_euler = (-0.06 * k, 0.0, 0.0)
            set_arm("L", 1.15, 0.0, 0.15 + 1.15 * k, 1.30 * (1.0 - 0.85 * k))
            set_arm("R", 1.15, 0.0, 0.15 + 1.15 * k, 1.30 * (1.0 - 0.85 * k))
        else:
            # Phase 4: Torso twist & alternating diagonal stretch
            tw = math.sin((ph - 3.0) * 2.0 * math.pi)
            pb["Spine"].rotation_euler = (0.03, tw * 0.26, 0.0)
            pb["Chest"].rotation_euler = (0.02, tw * 0.24, 0.0)
            pb["Head"].rotation_euler = (0.0, -tw * 0.16, 0.0)
            set_arm("L", 1.35 * max(0.0, tw) + 0.22, 0.0, 0.06 + 0.65 * abs(tw), 0.24)
            set_arm("R", 1.35 * max(0.0, -tw) + 0.22, 0.0, 0.06 + 0.65 * abs(tw), 0.24)

    def anim_talk(u):
        p = u * 2.0 * math.pi
        pb["Spine"].rotation_euler = (0.025, math.sin(p) * 0.05, 0.0)
        pb["Chest"].rotation_euler = (0.02, math.sin(p) * 0.07, 0.0)
        pb["Head"].rotation_euler = (math.sin(p * 2.0) * 0.06, math.sin(p) * 0.11, 0.0)
        set_arm("R", 0.48 + math.sin(p * 2.0) * 0.15, -0.10, 0.12, 0.72 + math.sin(p * 2.0 - 0.35) * 0.20)
        set_arm("L", 0.34 + math.cos(p) * 0.11, -0.08, 0.08, 0.58 + math.cos(p) * 0.15)

    def anim_umbrella_walk(u):
        anim_walk(u)
        p = u * 2.0 * math.pi
        # Anatomical RIGHT arm (-X = .R, matching actorSystem.js umbrella anchor!) holds umbrella aloft!
        pb["Shoulder.R"].rotation_euler = (0.0, 0.0, 0.05)
        set_arm("R", 0.85 + math.sin(p) * 0.03, -0.06, 0.10, 1.08, rx_h=-0.16)

    make_clip("Idle", 36, anim_idle, step=3)
    make_clip("Walk", 24, anim_walk, step=2)
    make_clip("Jog", 16, anim_jog, step=2)
    make_clip("Sit", 36, anim_sit, step=3)
    make_clip("Lecture", 42, anim_lecture, step=3)
    make_clip("Bow", 42, anim_bow, step=3)
    make_clip("Wave", 36, anim_wave, step=3)
    make_clip("RaiseHand", 36, anim_raise_hand, step=3)
    make_clip("SitRaiseHand", 36, anim_sit_raise_hand, step=3)
    make_clip("Calisthenics", 48, anim_calisthenics, step=2)
    make_clip("Talk", 36, anim_talk, step=3)
    make_clip("UmbrellaWalk", 24, anim_umbrella_walk, step=2)

    clear_pose()
    bpy.ops.object.mode_set(mode='OBJECT')


# ---------------------------------------------------------------------------
# Single Character Build + Cycles AO + GLB Export
# ---------------------------------------------------------------------------
def make_character_material(role, atlas_img):
    mat = bpy.data.materials.new(f"char_{role}_atlas")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Metallic"].default_value = 0.02
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.32
    uv_node = nt.nodes.new("ShaderNodeUVMap")
    uv_node.uv_map = "UVMap"
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = atlas_img
    nt.links.new(uv_node.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def build_single_character(role, out_glb, custom_tex_dir):
    clear_scene()
    cfg = ROLE_CONFIGS[role]

    atlas_png = os.path.join(custom_tex_dir, f"atlas_{role}.png")
    atlas_img = generate_character_atlas(atlas_png, role, cfg)
    atlas_mat = make_character_material(role, atlas_img)

    builder = CharacterBuilder(cfg)
    body_obj = builder.build_joined_object(role, atlas_mat)

    # Bake true Cycles + OIDN human-scale Ambient Occlusion onto UVMap_AO -> glTF Occlusion!
    bake_character_cycles_ao(body_obj, role, tex_size=512)

    # Build A-Pose 19-bone armature, assign region-aware weights, and bake all 12 animations!
    arm_obj = create_apose_armature(builder)
    assign_anatomical_weights(body_obj, arm_obj, builder)
    bake_animations(arm_obj, builder, role)

    tri_cnt = sum(max(0, len(p.vertices) - 2) for p in body_obj.data.polygons)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_glb),
        export_format='GLB',
        use_selection=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_skins=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_yup=True,
        export_image_format='JPEG',
        export_jpeg_quality=88,
    )
    kb = os.path.getsize(out_glb) / 1024.0
    print(f"[BLENDER CHAR OK] {role}: {kb:.1f} KB, {tri_cnt} tris -> {out_glb}")


# ---------------------------------------------------------------------------
# High-Craft Studio Cycles Preview Renderer (Lineups, Closeups & Posed Actions!)
# ---------------------------------------------------------------------------
def _setup_studio_scene(res_x=1600, res_y=900, samples=32):
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Base Contrast'
    except Exception:
        scene.view_settings.look = 'None'

    # Clean neutral soft studio cyclorama backdrop
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.76, 0.78, 0.81, 1.0)
    bg.inputs["Strength"].default_value = 0.82

    # Subtle matte studio floor plane
    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    fmat = bpy.data.materials.new("StudioFloor")
    fmat.use_nodes = True
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.72, 0.74, 0.77, 1.0)
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.90
    fl.data.materials.append(fmat)

    # 3-Point soft studio lighting (Key front-left, Fill front-right, Rim back)
    def add_area(name, loc, target, energy, size, color):
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        direction = Vector(target) - lo.location
        lo.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    add_area("KeyLight",  (-3.5, -5.2, 4.2), (0, 0, 1.0), 420.0, 3.2, (1.0, 0.97, 0.92))
    add_area("FillLight", ( 4.2, -4.5, 2.8), (0, 0, 1.0), 190.0, 4.0, (0.90, 0.95, 1.0))
    add_area("RimLight",  ( 0.0,  4.8, 3.6), (0, 0, 1.2), 240.0, 3.5, (0.98, 0.95, 0.90))
    return scene


def _place_glb_in_studio(glb_path, loc, rot_z=0.0, anim_name="Idle", anim_frame=10):
    before_objs = set(bpy.context.scene.objects)
    before_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(glb_path))
    added = [o for o in bpy.context.scene.objects if o not in before_objs]
    new_acts = [a for a in bpy.data.actions if a not in before_acts]
    roots = [o for o in added if o.parent is None]
    arm = next((o for o in added if o.type == 'ARMATURE'), None)
    for r in roots:
        r.rotation_mode = 'XYZ'
        r.location = Vector(loc)
        r.rotation_euler = (0.0, 0.0, rot_z)

    # Multiply baked AO onto Base Color in Cycles preview shader so studio renders show true AO!
    for o in added:
        if o.type == 'MESH' and o.data:
            for mat in o.data.materials:
                if not mat or not mat.use_nodes:
                    continue
                nt = mat.node_tree
                bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                gltf_out = next((n for n in nt.nodes if n.type == 'GROUP' and n.node_tree and "glTF" in n.node_tree.name), None)
                if bsdf and gltf_out and bsdf.inputs["Base Color"].is_linked and gltf_out.inputs["Occlusion"].is_linked:
                    col_sock = bsdf.inputs["Base Color"].links[0].from_socket
                    ao_sock = gltf_out.inputs["Occlusion"].links[0].from_socket
                    mix = nt.nodes.new("ShaderNodeMix")
                    mix.data_type = 'RGBA'
                    mix.blend_type = 'MULTIPLY'
                    mix.inputs["Factor"].default_value = 0.72
                    nt.links.new(col_sock, mix.inputs[6])
                    nt.links.new(ao_sock, mix.inputs[7])
                    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])

    if arm and arm.animation_data:
        # Mute all NLA tracks and directly assign the matched imported Action so exact pose evaluates!
        for tr in arm.animation_data.nla_tracks:
            tr.mute = True
        low = anim_name.lower()
        chosen = next((a for a in new_acts if a.name.split('.')[0].lower() == low), None)
        if chosen is None:
            chosen = next((a for a in new_acts if low in a.name.lower()), None)
        if chosen is not None:
            # Shift keyframes so every character evaluates its exact requested anim_frame at global frame 12!
            shift = 12 - anim_frame
            if shift != 0:
                for fc in chosen.fcurves:
                    for kp in fc.keyframe_points:
                        kp.co.x += shift
                        kp.handle_left.x += shift
                        kp.handle_right.x += shift
            arm.animation_data.action = chosen
        bpy.context.scene.frame_set(12)
        bpy.context.view_layer.update()
    return roots, arm


def _aim_camera(scene, loc, target, lens=60.0):
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = lens
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = Vector(loc)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    return cam


def render_studio_previews(out_dir, preview_dir):
    os.makedirs(preview_dir, exist_ok=True)

    # 1. Modern 7-Class Full Lineup (ALL 7 classes cleanly framed in Idle pose!)
    scene = _setup_studio_scene(res_x=1920, res_y=840, samples=28)
    modern_roles = [
        "modern_student_m", "modern_student_f",
        "modern_teacher_m", "modern_teacher_f",
        "modern_parent_m", "modern_parent_f",
        "modern_guard",
    ]
    xs = [-2.55, -1.72, -0.86, 0.0, 0.86, 1.72, 2.58]
    for role, x in zip(modern_roles, xs):
        _place_glb_in_studio(os.path.join(out_dir, f"char_{role}.glb"), (x, 0.0, 0.0), rot_z=0.14, anim_name="Idle", anim_frame=10)
    _aim_camera(scene, (0.0, -7.2, 1.15), (0.0, 0.0, 0.90), lens=44.0)
    scene.render.filepath = os.path.abspath(os.path.join(preview_dir, "modern_characters.png"))
    bpy.ops.render.render(write_still=True)

    # 2. Ming 1541 Jiaoyu & Shengyuan (Front + True 3/4 Back-Side Showcase!)
    scene = _setup_studio_scene(res_x=1600, res_y=880, samples=32)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_teacher.glb"), (-1.45, 0.0, 0.0), rot_z=0.18, anim_name="Idle", anim_frame=10)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_teacher.glb"), (-0.48, 0.20, 0.0), rot_z=2.62, anim_name="Idle", anim_frame=10)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_student.glb"), ( 0.48, 0.0, 0.0), rot_z=-0.18, anim_name="Idle", anim_frame=10)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_student.glb"), ( 1.45, 0.20, 0.0), rot_z=-2.62, anim_name="Idle", anim_frame=10)
    _aim_camera(scene, (0.0, -5.6, 1.18), (0.0, 0.0, 0.96), lens=46.0)
    scene.render.filepath = os.path.abspath(os.path.join(preview_dir, "ming_characters.png"))
    bpy.ops.render.render(write_still=True)

    # 3. High-Res Close-Up Bust Gallery (ALL 9 roles cleanly visible in 2 neat rows, zero overlap!)
    scene = _setup_studio_scene(res_x=1920, res_y=1020, samples=32)
    row1 = ["modern_student_m", "modern_student_f", "modern_teacher_m", "modern_teacher_f", "modern_guard"]
    row2 = ["modern_parent_m", "modern_parent_f", "ming_teacher", "ming_student"]
    for idx, r in enumerate(row1):
        h = ROLE_CONFIGS[r]["height"]
        x = (idx - 2.0) * 0.72
        _place_glb_in_studio(os.path.join(out_dir, f"char_{r}.glb"), (x, 0.45, 1.92 - h), rot_z=0.10, anim_name="Idle", anim_frame=10)
    for idx, r in enumerate(row2):
        h = ROLE_CONFIGS[r]["height"]
        x = (idx - 1.5) * 0.82
        _place_glb_in_studio(os.path.join(out_dir, f"char_{r}.glb"), (x, -0.35, 1.02 - h), rot_z=-0.10, anim_name="Idle", anim_frame=10)
    _aim_camera(scene, (0.0, -4.6, 1.38), (0.0, 0.0, 1.32), lens=50.0)
    scene.render.filepath = os.path.abspath(os.path.join(preview_dir, "characters_closeup.png"))
    bpy.ops.render.render(write_still=True)

    # 4. Biomechanical Pose Verification Strip (ALL 6 distinct animated actions!)
    scene = _setup_studio_scene(res_x=1920, res_y=840, samples=26)
    pose_specs = [
        ("modern_student_m", "Walk",         7,  -2.40, 0.55),
        ("modern_student_f", "Sit",          12, -1.45, 0.65),
        ("modern_parent_f",  "Wave",         12, -0.48, 0.16),
        ("ming_student",     "Bow",          12,  0.48, 0.42),
        ("modern_student_m", "Calisthenics", 7,   1.45, 0.16),
        ("modern_teacher_f", "RaiseHand",    12,  2.40, 0.18),
    ]
    for role, clip, fr, x, rz in pose_specs:
        _place_glb_in_studio(os.path.join(out_dir, f"char_{role}.glb"), (x, 0.0, 0.0), rot_z=rz, anim_name=clip, anim_frame=fr)
    _aim_camera(scene, (0.0, -7.0, 1.12), (0.0, 0.0, 0.90), lens=44.0)
    scene.render.filepath = os.path.abspath(os.path.join(preview_dir, "characters_poses.png"))
    bpy.ops.render.render(write_still=True)
    print(f"[BLENDER PREVIEW OK] Rendered 4 studio inspection sheets into {preview_dir}")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--custom-tex", required=True)
    parser.add_argument("--previews", default=None)
    parser.add_argument("--roles", nargs="*", default=None)
    args = parser.parse_args(argv)

    target_roles = args.roles if args.roles else list(ALL_ROLES)
    for role in target_roles:
        if role not in ROLE_CONFIGS:
            print(f"[WARN] Unknown role '{role}', skipping.")
            continue
        out_p = os.path.join(args.out_dir, f"char_{role}.glb")
        build_single_character(role, out_p, args.custom_tex)

    if args.previews:
        render_studio_previews(args.out_dir, args.previews)


if __name__ == "__main__":
    main()
