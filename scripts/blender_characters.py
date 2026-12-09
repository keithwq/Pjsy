"""
Headless Blender 4.2 High-Fineness Stylized 9-Class Campus Character Assembler & CC0 Animation Pipeline
("Two Point Campus / Designer Collectible" Fine Craft Edition — 1024px HD WebP Atlas + Catmull-Clark Subsurf)

Generates 9 lightweight, 1-Draw-Call, Cycles-AO-baked SkinnedMesh GLBs (< 500 KB each after Meshopt):
  Modern (2026 Suzhou Pingjiang Experimental School — ALL roles wear trousers per user spec!):
    1. char_modern_student_m.glb  (Grade-5 Boy: layered short hair + sideburns, tracksuit jacket + zipper + ribbed cuffs,
                                   side-striped athletic trousers, red scarf, school crest, detailed backpack)
    2. char_modern_student_f.glb  (Grade-5 Girl: smooth bangs + high ponytail, tracksuit jacket + zipper + ribbed cuffs,
                                   side-striped athletic trousers, red scarf, school crest, berry backpack)
    3. char_modern_teacher_m.glb  (Male Teacher: smooth side-part hair, thin glasses, 3D turn-down shirt collar, knotted tie,
                                   tailored blazer lapels + buttons + breast pocket + shirt cuffs, ID card, dress trousers, tablet)
    4. char_modern_teacher_f.glb  (Female Teacher: smooth low-bun bob, thin glasses, 3D blouse collar + pearl brooch,
                                   tailored blazer lapels + buttons + shirt cuffs, ID card, dress trousers, tablet)
    5. char_modern_parent_m.glb   (Male Parent: layered casual hair, 3D folded jacket collar + zipper + welt pockets + cuffs,
                                   knit sweater, casual trousers, buckled leather messenger bag)
    6. char_modern_parent_f.glb   (Female Parent: smooth chestnut shoulder hair, 3D trench-coat collar + double-breasted buttons
                                   + pockets, cream knit top, slim trousers, hardware-detailed cognac tote bag)
    7. char_modern_guard.glb      (Campus Security Guard: subdivided peaked cap + high-res shield emblem, collared duty shirt +
                                   epaulets + shoulder radio mic + flush contoured hi-vis reflective vest, utility belt, duty trousers)
  Ancient (Ming Jiajing 1541 Changzhou County School):
    8. char_ming_teacher.glb      (Ming Jiaoyu: subdivided stepped Wushamao + rim + gold hairpin + curved wings, tapered 3-tuft beard,
                                   cloud-damask teal Yuanlingpao + smooth wide Pipa sleeves + white inner cuffs, HD embroidered
                                   Crane Buzi, carved jade-plaque hoop belt, seamless white-soled Zao boots, folding fan)
    9. char_ming_student.glb      (Ming Shengyuan: subdivided Sifang Pingdingjin + Wangjin brow band, cloud-damask celadon Lanshan
                                   with 3D right-over-left Y-collar + black Zao borders + Lan pleat band + knotted scholar sash,
                                   seamless cloth scholar shoes, HD thread-bound Four Books classic volume)
"""

import argparse
import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ASSET_DIR = os.path.join(SCRIPT_DIR, "assets", "stylized_cc0")
SOPHIA_GLB = os.path.join(ASSET_DIR, "sophia_base.glb")
ANIM_DIR = os.path.join(ASSET_DIR, "animations")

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

ROLE_CONFIGS = {
    "modern_student_m": {
        "height": 1.48,
        "head_ratio": 0.95,
        "gender": "m",
        "era": "modern",
        "hair_mode": "boy_short",
        "hair_col": (0.10, 0.09, 0.10),
        "primary_col": (0.13, 0.23, 0.43),   # Pingjiang navy tracksuit jacket
        "pants_col": (0.13, 0.19, 0.32),     # Pingjiang navy athletic trousers
        "shirt_col": (0.95, 0.96, 0.98),     # Crisp white collar/stripes
        "accent_col": (0.86, 0.12, 0.14),    # Young Pioneer Red Scarf
        "trim_col": (0.20, 0.56, 0.78),      # Lake-blue sporty trim
        "shoe_col": (0.94, 0.95, 0.97),
        "sole_col": (0.19, 0.25, 0.36),
        "bag_col": (0.17, 0.39, 0.63),
        "weave_style": "twill",
        "trouser_inflate": 0.017,
        "keep_sneaker_pulltab": True,
        "prop": "backpack",
    },
    "modern_student_f": {
        "height": 1.45,
        "head_ratio": 0.96,
        "gender": "f",
        "era": "modern",
        "hair_mode": "girl_ponytail",
        "hair_col": (0.12, 0.09, 0.09),
        "primary_col": (0.14, 0.25, 0.46),   # Pingjiang navy tracksuit jacket
        "pants_col": (0.14, 0.20, 0.34),     # Pingjiang navy athletic trousers (trousers!)
        "shirt_col": (0.96, 0.96, 0.98),
        "accent_col": (0.88, 0.12, 0.15),    # Young Pioneer Red Scarf
        "trim_col": (0.22, 0.58, 0.80),
        "shoe_col": (0.95, 0.95, 0.97),
        "sole_col": (0.78, 0.34, 0.44),
        "bag_col": (0.74, 0.28, 0.42),
        "weave_style": "twill",
        "trouser_inflate": 0.015,
        "keep_sneaker_pulltab": True,
        "prop": "backpack",
    },
    "modern_teacher_m": {
        "height": 1.75,
        "head_ratio": 0.83,
        "gender": "m",
        "era": "modern",
        "hair_mode": "male_parted",
        "hair_col": (0.11, 0.10, 0.11),
        "primary_col": (0.16, 0.24, 0.34),   # Tailored navy-slate wool blazer
        "pants_col": (0.17, 0.19, 0.23),     # Charcoal tailored dress trousers
        "shirt_col": (0.96, 0.97, 0.99),     # Crisp white dress shirt & cuffs
        "accent_col": (0.56, 0.15, 0.19),    # Burgundy silk necktie
        "trim_col": (0.22, 0.46, 0.68),      # Lanyard ribbon
        "shoe_col": (0.15, 0.12, 0.11),      # Polished dark espresso oxfords
        "sole_col": (0.09, 0.08, 0.08),
        "bag_col": (0.19, 0.21, 0.25),
        "weave_style": "herringbone",
        "trouser_inflate": 0.019,
        "keep_sneaker_pulltab": False,
        "glasses": True,
        "prop": "tablet",
    },
    "modern_teacher_f": {
        "height": 1.64,
        "head_ratio": 0.85,
        "gender": "f",
        "era": "modern",
        "hair_mode": "female_bun",
        "hair_col": (0.14, 0.10, 0.10),
        "primary_col": (0.42, 0.25, 0.30),   # Tailored rose-plum blazer
        "pants_col": (0.18, 0.19, 0.23),     # Charcoal tailored dress trousers (trousers!)
        "shirt_col": (0.97, 0.95, 0.93),     # Soft ivory silk blouse & cuffs
        "accent_col": (0.76, 0.56, 0.44),
        "trim_col": (0.25, 0.49, 0.68),
        "shoe_col": (0.17, 0.13, 0.13),      # Sleek dark loafers
        "sole_col": (0.10, 0.09, 0.09),
        "bag_col": (0.21, 0.23, 0.27),
        "weave_style": "herringbone",
        "trouser_inflate": 0.016,
        "keep_sneaker_pulltab": False,
        "glasses": True,
        "prop": "tablet",
    },
    "modern_parent_m": {
        "height": 1.74,
        "head_ratio": 0.83,
        "gender": "m",
        "era": "modern",
        "hair_mode": "male_casual",
        "hair_col": (0.14, 0.11, 0.09),
        "primary_col": (0.24, 0.33, 0.43),   # Casual collared jacket
        "pants_col": (0.23, 0.24, 0.27),     # Dark slate casual trousers
        "shirt_col": (0.87, 0.86, 0.83),     # Warm knit sweater
        "accent_col": (0.36, 0.25, 0.16),
        "trim_col": (0.20, 0.26, 0.33),
        "shoe_col": (0.24, 0.26, 0.30),
        "sole_col": (0.91, 0.91, 0.89),
        "bag_col": (0.42, 0.27, 0.17),       # Leather messenger satchel
        "weave_style": "twill",
        "trouser_inflate": 0.019,
        "keep_sneaker_pulltab": False,
        "prop": "crossbody_bag",
    },
    "modern_parent_f": {
        "height": 1.63,
        "head_ratio": 0.85,
        "gender": "f",
        "era": "modern",
        "hair_mode": "female_shoulder",
        "hair_col": (0.23, 0.14, 0.10),      # Warm chestnut shoulder hair
        "primary_col": (0.63, 0.51, 0.39),   # Tailored camel casual coat
        "pants_col": (0.17, 0.20, 0.26),     # Slim dark navy trousers (trousers!)
        "shirt_col": (0.96, 0.94, 0.90),     # Cream knit top
        "accent_col": (0.42, 0.31, 0.22),    # Tortoiseshell coat buttons
        "trim_col": (0.52, 0.41, 0.31),
        "shoe_col": (0.23, 0.17, 0.14),
        "sole_col": (0.13, 0.11, 0.10),
        "bag_col": (0.52, 0.32, 0.20),       # Cognac structured tote bag
        "weave_style": "herringbone",
        "trouser_inflate": 0.015,
        "keep_sneaker_pulltab": False,
        "prop": "tote_bag",
    },
    "modern_guard": {
        "height": 1.76,
        "head_ratio": 0.83,
        "gender": "m",
        "era": "modern",
        "hair_mode": "guard_cap",
        "hair_col": (0.09, 0.09, 0.10),
        "primary_col": (0.11, 0.16, 0.26),   # Dark navy security uniform
        "pants_col": (0.10, 0.13, 0.20),     # Dark navy duty trousers
        "shirt_col": (0.25, 0.37, 0.53),     # Security shirt collar
        "accent_col": (0.84, 0.91, 0.15),    # Hi-vis fluorescent vest
        "trim_col": (0.88, 0.73, 0.24),      # Gold badge & cord
        "shoe_col": (0.09, 0.09, 0.10),      # Black tactical duty boots
        "sole_col": (0.06, 0.06, 0.07),
        "bag_col": (0.12, 0.13, 0.15),
        "weave_style": "twill",
        "trouser_inflate": 0.020,
        "keep_sneaker_pulltab": False,
        "prop": "guard_vest",
    },
    "ming_teacher": {
        "height": 1.75,
        "head_ratio": 0.83,
        "gender": "m",
        "era": "ancient",
        "hair_mode": "ming_wushamao",
        "hair_col": (0.09, 0.08, 0.09),
        "primary_col": (0.13, 0.30, 0.36),   # Ming Jiaoyu teal silk-damask Yuanlingpao
        "pants_col": (0.15, 0.17, 0.20),
        "shirt_col": (0.96, 0.95, 0.91),     # Crisp white inner Huling & Zhongyi cuffs
        "accent_col": (0.58, 0.16, 0.15),    # Crimson leather Gedai belt
        "trim_col": (0.84, 0.79, 0.60),      # Carved mutton-fat jade belt plaques
        "shoe_col": (0.10, 0.10, 0.11),      # Seamless black Zao official boots
        "sole_col": (0.94, 0.93, 0.90),      # Authentic Ming white boot soles
        "bag_col": (0.76, 0.66, 0.48),       # Bamboo & Xuan-paper folding fan
        "weave_style": "ming_damask",
        "trouser_inflate": 0.015,
        "keep_sneaker_pulltab": False,
        "beard": True,
        "prop": "folding_fan",
    },
    "ming_student": {
        "height": 1.68,
        "head_ratio": 0.87,
        "gender": "m",
        "era": "ancient",
        "hair_mode": "ming_pingdingjin",
        "hair_col": (0.10, 0.09, 0.10),
        "primary_col": (0.56, 0.69, 0.66),   # Ming Shengyuan celadon silk Lanshan
        "pants_col": (0.19, 0.21, 0.24),
        "shirt_col": (0.96, 0.95, 0.91),     # White inner Zhongyi collar & cuffs
        "accent_col": (0.11, 0.12, 0.14),    # Black Zao borders & woven scholar sash
        "trim_col": (0.17, 0.29, 0.45),      # Indigo Four Books cover
        "shoe_col": (0.12, 0.12, 0.13),      # Seamless black cloth scholar shoes
        "sole_col": (0.92, 0.91, 0.88),      # White cloth shoe soles
        "bag_col": (0.94, 0.91, 0.84),       # Book paper edges
        "weave_style": "ming_damask",
        "trouser_inflate": 0.015,
        "keep_sneaker_pulltab": False,
        "prop": "classic_book",
    },
}


# ---------------------------------------------------------------------------
# 1024x1024 High-Definition Single-Material Atlas Builder (1 Draw Call!)
# ---------------------------------------------------------------------------
SWATCH_UVS = {
    "hair":       (0.010, 0.900, 0.052, 0.985),
    "skin":       (0.072, 0.900, 0.115, 0.985),
    "shirt":      (0.135, 0.900, 0.178, 0.985),
    "accent":     (0.198, 0.900, 0.240, 0.985),
    "trim":       (0.010, 0.765, 0.052, 0.855),
    "shoe":       (0.072, 0.765, 0.115, 0.855),
    "sole":       (0.135, 0.765, 0.178, 0.855),
    "bag":        (0.198, 0.765, 0.240, 0.855),
    "dark_metal": (0.260, 0.915, 0.302, 0.985),
    "silver_ref": (0.260, 0.765, 0.302, 0.840),
    "gold":       (0.322, 0.915, 0.365, 0.985),
    "screen":     (0.322, 0.765, 0.365, 0.840),
    # High-res 112x112 cultural decal tiles at 1024x1024!
    "decal_top":  (0.382, 0.882, 0.492, 0.992),
    "decal_bot":  (0.382, 0.758, 0.492, 0.868),
    # Dynamic actorSystem.js tiles (top-right 256x256 cells of 1024x1024):
    "primary":    (0.520, 0.770, 0.730, 0.980),
    "pants":      (0.770, 0.770, 0.980, 0.980),
}


def _fill_uv_rect(arr, uv_box, col_rgb, weave_style="flat", weave_amp=0.0, grad=0.0):
    h, w, _ = arr.shape
    u0, v0, u1, v1 = uv_box
    x0 = max(0, int(u0 * w) - 5)
    x1 = min(w, int(math.ceil(u1 * w)) + 5)
    y0 = max(0, int(v0 * h) - 5)
    y1 = min(h, int(math.ceil(v1 * h)) + 5)
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    base = np.array(col_rgb, dtype=np.float32)[None, None, :]
    mod = np.ones((y1 - y0, x1 - x0, 1), dtype=np.float32)

    if weave_amp > 0.0:
        if weave_style == "herringbone":
            # Crisp fine wool suit herringbone twill
            zig = np.abs(((xx % 16) - 8.0)) * 0.75
            pat = np.sin((yy + zig) * 1.05) * 0.65 + np.sin((xx - yy) * 0.55) * 0.35
        elif weave_style == "ming_damask":
            # Authentic subtle Ming silk cloud-and-lozenge damask (暗纹云锦/绫罗)
            loz = np.cos((xx + yy) * 0.28) * np.cos((xx - yy) * 0.28)
            scroll = np.sin(xx * 0.16 + np.sin(yy * 0.14) * 1.8) * np.cos(yy * 0.16)
            pat = loz * 0.55 + scroll * 0.45
        elif weave_style == "hair_strands":
            pat = np.sin(xx * 0.95) * 0.65 + np.sin(xx * 2.1 + yy * 0.12) * 0.35
        else:
            # Fine sporty / casual cotton twill
            pat = np.sin((xx + yy) * 0.95) * 0.6 + np.sin((xx - yy) * 0.48) * 0.4
        mod += (pat[..., None] * weave_amp).astype(np.float32)

    if grad > 0.0:
        gy = (yy - y0) / max(1.0, float(y1 - y0 - 1))
        mod *= (1.0 - grad * 0.5 + grad * gy)[..., None].astype(np.float32)

    arr[y0:y1, x0:x1, :3] = np.clip(base * mod, 0.0, 1.0)
    arr[y0:y1, x0:x1, 3] = 1.0


def _refine_hd_face_and_collar(sub_px, role, cfg):
    """
    Operates at full 1024x768 resolution on Sophia's painted face & collar:
      1. Shifts sci-fi cyan iris smoothly to warm, soulful Chinese amber-espresso (preserving white catchlights!).
      2. Cleanly removes cyan eyebrow & paints a smooth, sub-pixel anti-aliased gender-specific eyebrow!
      3. On male characters, smoothly blends away the 3 vertical anime-girl eyelash spikes while keeping crisp eyelid!
    """
    # Exact forehead skin median at 1024x768: x=[150..200], y=[210..248]
    skin_rgb = np.median(sub_px[210:248, 150:200, :3].reshape(-1, 3), axis=0).astype(np.float32)

    # --- 1. Soulful Warm Amber-Espresso Iris (x=[185..230], y=[144..166]) ---
    iris_patch = sub_px[144:167, 185:230, :3]
    cyan_amt = np.clip((iris_patch[..., 2] - iris_patch[..., 0]) / 0.28, 0.0, 1.0)[..., None]
    lum = (0.2126 * iris_patch[..., 0] + 0.7152 * iris_patch[..., 1] + 0.0722 * iris_patch[..., 2])[..., None]
    iy, _ix = np.mgrid[0:23, 0:45]
    # Vertical honey-amber rim glow toward bottom of iris (iy=0 is bottom, iy=22 is top under upper lid)
    rim_t = np.clip(1.0 - iy / 20.0, 0.0, 1.0)[..., None]
    warm_top = np.array([0.22, 0.13, 0.10], dtype=np.float32)
    warm_bot = np.array([0.62, 0.38, 0.23], dtype=np.float32)
    warm_iris = (warm_top * (1.0 - rim_t) + warm_bot * rim_t) * np.clip(lum * 1.45, 0.18, 1.25)
    sub_px[144:167, 185:230, :3] = np.clip(iris_patch * (1.0 - cyan_amt) + warm_iris * cyan_amt, 0.0, 1.0)

    # --- 2. Erase Original Cyan Eyebrow Cleanly (x=[183..235], y=[171..191]) ---
    brow_erase = sub_px[171:191, 183:235, :3]
    eb_cyan = np.clip((brow_erase[..., 2] - brow_erase[..., 0]) / 0.10, 0.0, 1.0)[..., None]
    sub_px[171:191, 183:235, :3] = brow_erase * (1.0 - eb_cyan) + skin_rgb[None, None, :] * eb_cyan

    # --- 3. Male vs Female Eyelashes, Blush & Smooth Anti-Aliased Eyebrow ---
    brow_col = np.array([
        min(0.24, cfg["hair_col"][0] * 1.08 + 0.03),
        min(0.20, cfg["hair_col"][1] * 1.08 + 0.025),
        min(0.20, cfg["hair_col"][2] * 1.08 + 0.025),
    ], dtype=np.float32)

    if cfg["gender"] == "m":
        # Spotlessly wipe ALL upper eyelash spikes & dark/grey speckles above upper lid (y_768=[166..190], x=[185..235]),
        # strictly protecting the black UV background outside the face island (where R+G+B < 0.08)!
        lash_top = sub_px[166:190, 185:235, :3]
        ly, _lx = np.mgrid[0:24, 0:50]
        in_face_island = (lash_top.sum(axis=-1) > 0.10)[..., None]
        feather_y = np.clip((ly + 0.7) / 1.8, 0.0, 1.0)[..., None] * in_face_island
        sub_px[166:190, 185:235, :3] = lash_top * (1.0 - feather_y) + skin_rgb[None, None, :] * feather_y

        wing = sub_px[154:168, 223:235, :3]
        _wy, wx = np.mgrid[0:14, 0:12]
        in_wing_island = (wing.sum(axis=-1) > 0.10)[..., None]
        feather_x = np.clip((wx + 0.6) / 2.0, 0.0, 1.0)[..., None] * in_wing_island
        sub_px[154:168, 223:235, :3] = wing * (1.0 - feather_x) + skin_rgb[None, None, :] * feather_x

        # Soften pink cheek blush & pink lip tint for natural male complexion
        cheek = sub_px[100:142, 182:234, :3]
        sub_px[100:142, 182:234, :3] = cheek * 0.42 + skin_rgb[None, None, :] * 0.58
        lips = sub_px[104:124, 152:182, :3]
        sub_px[104:124, 152:182, :3] = lips * 0.55 + skin_rgb[None, None, :] * 0.45

        # Paint crisp, sub-pixel anti-aliased Male Eyebrow in [170:188, 185:231]
        by, bx = np.mgrid[170:188, 185:231]
        t = (bx - 189.0) / 36.0  # 0 at inner brow (x=189), 1 at outer brow (x=225)
        cy = 176.2 + 2.4 * t - 2.6 * np.maximum(0.0, t - 0.55) ** 2 * 3.2
        half_th = np.where(t < 0.7, 2.35 + 0.35 * t, 2.60 * (1.0 - (t - 0.7) / 0.42))
        half_th = np.clip(half_th, 0.0, 3.0)
        in_x = np.clip((bx - 187.5) / 2.2, 0.0, 1.0) * np.clip((227.5 - bx) / 2.8, 0.0, 1.0)
        dist = np.abs(by - cy)
        alpha = np.clip((half_th - dist + 0.65) / 1.3, 0.0, 1.0) * in_x * 0.92
        patch = sub_px[170:188, 185:231, :3]
        sub_px[170:188, 185:231, :3] = patch * (1.0 - alpha[..., None]) + brow_col[None, None, :] * alpha[..., None]
    else:
        # Paint graceful, sub-pixel anti-aliased Female Arched Eyebrow in [171:189, 186:230]
        by, bx = np.mgrid[171:189, 186:230]
        t = (bx - 189.5) / 34.5
        cy = 178.0 + 2.8 * np.sin(np.clip(t, 0.0, 1.0) * math.pi * 0.85)
        half_th = 1.85 * (1.0 - 0.52 * np.clip(t, 0.0, 1.0) ** 1.4)
        in_x = np.clip((bx - 188.0) / 2.0, 0.0, 1.0) * np.clip((226.0 - bx) / 2.8, 0.0, 1.0)
        dist = np.abs(by - cy)
        alpha = np.clip((half_th - dist + 0.65) / 1.3, 0.0, 1.0) * in_x * 0.88
        patch = sub_px[171:189, 186:230, :3]
        sub_px[171:189, 186:230, :3] = patch * (1.0 - alpha[..., None]) + brow_col[None, None, :] * alpha[..., None]

    # --- 4. Recolor Sailor/Tracksuit Collar Stripes at Full 1024x768 (x=[576..704], y=[484..572]) ---
    col_patch = sub_px[484:572, 576:704, :3]
    pink_mask = (col_patch[..., 0] - col_patch[..., 2] > 0.18) & (col_patch[..., 0] > 0.52)
    col_patch[pink_mask] = np.array(cfg["primary_col"], dtype=np.float32)
    cyan_col_mask = (col_patch[..., 2] - col_patch[..., 0] > 0.16)
    col_patch[cyan_col_mask] = np.array(cfg["trim_col"], dtype=np.float32)

    return tuple(float(c) for c in skin_rgb)


def _paint_hd_cultural_decals(atlas, role, cfg):
    """Paints crisp 112x112 cultural emblems, Buzi rank badges, Classics book & ID cards in 1024x1024 atlas."""
    # decal_top in 1024x1024: x=[391..504], y=[903..1016] (113x113 px!)
    # decal_bot in 1024x1024: x=[391..504], y=[776..889]  (113x113 px!)
    if role == "ming_teacher":
        x0, x1, y0, y1 = 392, 504, 904, 1016
        atlas[y0:y1, x0:x1, :3] = (0.11, 0.24, 0.33)
        yy, xx = np.mgrid[y0:y1, x0:x1]
        cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5

        # Bottom Haishui Jiangya (海水江崖) auspicious rolling waves
        wave_h = y0 + 20 + 5.0 * np.sin((xx - x0) * 0.18)
        in_wave = yy < wave_h
        stripe = ((xx - x0 + yy - y0) // 5) % 3
        wave_cols = np.where(stripe[..., None] == 0, (0.20, 0.48, 0.56),
                    np.where(stripe[..., None] == 1, (0.78, 0.68, 0.42), (0.88, 0.90, 0.88)))
        atlas[y0:y1, x0:x1, :3][in_wave] = wave_cols[in_wave]

        # Crimson auspicious sun disc in upper-left sky
        sun_d2 = (xx - (x0 + 24))**2 + (yy - (y1 - 24))**2
        atlas[y0:y1, x0:x1, :3][sun_d2 <= 10.5**2] = (0.84, 0.22, 0.17)

        # Golden Xiangyun (祥云) cloud scrolls
        for clx, cly in [(x1 - 26, y1 - 24), (x0 + 24, cy - 6), (x1 - 24, cy - 14)]:
            cd = ((xx - clx)**2 / 110.0 + (yy - cly)**2 / 24.0) <= 1.0
            atlas[y0:y1, x0:x1, :3][cd] = (0.84, 0.72, 0.38)

        # Detailed Flying White Crane (一品/文官仙鹤补子)
        body = ((xx - cx)**2 / 145.0 + (yy - (cy + 2))**2 / 58.0) <= 1.0
        wing_l = ((xx - (cx - 19))**2 / 260.0 + (yy - (cy + 10) - (xx - cx) * 0.25)**2 / 46.0) <= 1.0
        wing_r = ((xx - (cx + 19))**2 / 260.0 + (yy - (cy + 10) + (xx - cx) * 0.25)**2 / 46.0) <= 1.0
        neck = (np.abs(xx - (cx - 10) + (yy - cy) * 0.22) <= 3.6) & (yy >= cy + 2) & (yy <= cy + 28)
        head_c = ((xx - (cx - 16))**2 + (yy - (cy + 30))**2) <= 5.2**2
        crown_red = ((xx - (cx - 16))**2 + (yy - (cy + 33))**2) <= 2.8**2
        beak = (np.abs(yy - (cy + 30)) <= 1.6) & (xx >= cx - 26) & (xx <= cx - 18)
        feather_tex = 0.92 + 0.08 * np.sin(xx * 1.4 + yy * 0.6)[..., None]
        crane_mask = body | wing_l | wing_r | neck | head_c
        atlas[y0:y1, x0:x1, :3][crane_mask] = np.clip(np.array([0.96, 0.95, 0.92]) * feather_tex, 0.0, 1.0)[crane_mask]
        # Black tail feathers & red crown & golden beak
        tail_blk = ((xx - (cx + 14))**2 + (yy - (cy - 6))**2) <= 6.0**2
        atlas[y0:y1, x0:x1, :3][tail_blk] = (0.12, 0.12, 0.14)
        atlas[y0:y1, x0:x1, :3][crown_red] = (0.85, 0.16, 0.15)
        atlas[y0:y1, x0:x1, :3][beak] = (0.86, 0.72, 0.34)

        # Double Gold Brocade Frame
        for pad, col in [(0, (0.86, 0.72, 0.34)), (4, (0.16, 0.30, 0.38)), (6, (0.82, 0.68, 0.32))]:
            w_b = 3 if pad == 0 else 2
            atlas[y0+pad:y0+pad+w_b, x0+pad:x1-pad, :3] = col
            atlas[y1-pad-w_b:y1-pad, x0+pad:x1-pad, :3] = col
            atlas[y0+pad:y1-pad, x0+pad:x0+pad+w_b, :3] = col
            atlas[y0+pad:y1-pad, x1-pad-w_b:x1-pad, :3] = col

    elif role == "ming_student":
        # High-Res Indigo Thread-Bound Four Books (《四书集注》)
        x0, x1, y0, y1 = 392, 504, 776, 888
        atlas[y0:y1, x0:x1, :3] = (0.15, 0.27, 0.43)
        # Ivory vertical paper title slip with thin red frame & 4 calligraphy ink glyphs
        atlas[y0+18:y1-14, x0+16:x0+38, :3] = (0.76, 0.28, 0.24)
        atlas[y0+20:y1-16, x0+18:x0+36, :3] = (0.96, 0.94, 0.88)
        for gy in (y1 - 28, y1 - 44, y1 - 60, y1 - 76):
            atlas[gy-4:gy+4, x0+22:x0+32, :3] = (0.15, 0.14, 0.14)
            atlas[gy-1:gy+1, x0+20:x0+34, :3] = (0.15, 0.14, 0.14)
        # Traditional 4-eye white silk thread spine binding (四眼线装)
        atlas[y0:y1, x1-13:x1-10, :3] = (0.91, 0.90, 0.86)
        for sy in (y0 + 18, y0 + 42, y0 + 68, y0 + 92):
            atlas[sy:sy+3, x1-13:x1, :3] = (0.92, 0.91, 0.88)

    elif role in ("modern_student_m", "modern_student_f"):
        # High-Res Pingjiang Experimental School Crest Emblem
        x0, x1, y0, y1 = 392, 504, 904, 1016
        yy, xx = np.mgrid[y0:y1, x0:x1]
        cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
        r = np.sqrt((xx - cx)**2 + (yy - cy)**2)
        atlas[y0:y1, x0:x1, :3][r <= 50] = (0.97, 0.98, 0.99)
        atlas[y0:y1, x0:x1, :3][(r <= 50) & (r >= 41)] = (0.14, 0.26, 0.48)
        atlas[y0:y1, x0:x1, :3][(r < 41) & (r >= 36)] = (0.20, 0.56, 0.78)
        atlas[y0:y1, x0:x1, :3][r <= 27] = (0.15, 0.30, 0.54)
        # Golden ginkgo fan leaf in center + Suzhou water ripples below
        fan = (r <= 17) & (yy >= cy - 2) & (np.abs(xx - cx) <= (yy - (cy - 5)) * 0.95)
        atlas[y0:y1, x0:x1, :3][fan] = (0.90, 0.76, 0.26)
        wave = (r <= 23) & (yy < cy - 5) & ((np.sin((xx - cx) * 0.45 + yy) > 0.15))
        atlas[y0:y1, x0:x1, :3][wave] = (0.95, 0.97, 0.99)

    elif role in ("modern_teacher_m", "modern_teacher_f"):
        # High-Res Campus Teacher ID Badge Card in decal_bot
        x0, x1, y0, y1 = 392, 504, 776, 888
        atlas[y0:y1, x0:x1, :3] = (0.96, 0.97, 0.98)
        atlas[y1-24:y1, x0:x1, :3] = (0.18, 0.44, 0.68)  # Blue school header bar
        # Mini portrait circle + 3 text lines
        yy, xx = np.mgrid[y0:y1, x0:x1]
        cx = (x0 + x1) * 0.5
        head_dot = ((xx - cx)**2 + (yy - (y1 - 44))**2) <= 10**2
        shld_dot = ((xx - cx)**2 / 320.0 + (yy - (y1 - 62))**2 / 90.0) <= 1.0
        atlas[y0:y1, x0:x1, :3][head_dot | shld_dot] = (0.26, 0.38, 0.52)
        for ly in (y0 + 28, y0 + 19, y0 + 11):
            atlas[ly:ly+3, x0+20:x1-20, :3] = (0.55, 0.60, 0.66)

    elif role == "modern_guard":
        # High-Res Golden Security Shield Emblem in decal_top
        x0, x1, y0, y1 = 392, 504, 904, 1016
        atlas[y0:y1, x0:x1, :3] = (0.11, 0.16, 0.26)
        yy, xx = np.mgrid[y0:y1, x0:x1]
        cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
        sh = (np.abs(xx - cx) <= 36 - np.maximum(0, (cy - yy) * 0.55)) & (yy >= y0 + 14) & (yy <= y1 - 14)
        sh_in = (np.abs(xx - cx) <= 27 - np.maximum(0, (cy - yy) * 0.50)) & (yy >= y0 + 22) & (yy <= y1 - 22)
        star = ((xx - cx)**2 + (yy - (cy + 4))**2) <= 11**2
        atlas[y0:y1, x0:x1, :3][sh] = (0.90, 0.74, 0.22)
        atlas[y0:y1, x0:x1, :3][sh_in] = (0.14, 0.22, 0.38)
        atlas[y0:y1, x0:x1, :3][star] = (0.86, 0.18, 0.16)


def build_role_atlas_image(role, cfg, base_sophia_img):
    """Creates the crisp 1024x1024 single-material sRGB texture atlas for `role`."""
    tmp = base_sophia_img.copy()
    tmp.scale(1024, 768)
    sub_px = np.empty(1024 * 768 * 4, dtype=np.float32)
    tmp.pixels.foreach_get(sub_px)
    bpy.data.images.remove(tmp)
    sub_px = sub_px.reshape((768, 1024, 4))

    skin_rgb = _refine_hd_face_and_collar(sub_px, role, cfg)

    atlas = np.zeros((1024, 1024, 4), dtype=np.float32)
    atlas[..., 3] = 1.0
    atlas[0:768, 0:1024, :] = sub_px
    atlas[768:1024, 0:1024, :3] = 0.14

    w_style = cfg.get("weave_style", "twill")
    _fill_uv_rect(atlas, SWATCH_UVS["hair"],       cfg["hair_col"],    weave_style="hair_strands", weave_amp=0.045, grad=0.12)
    _fill_uv_rect(atlas, SWATCH_UVS["skin"],       skin_rgb,           weave_style="flat",         weave_amp=0.000, grad=0.04)
    _fill_uv_rect(atlas, SWATCH_UVS["shirt"],      cfg["shirt_col"],   weave_style="twill",        weave_amp=0.018, grad=0.05)
    _fill_uv_rect(atlas, SWATCH_UVS["accent"],     cfg["accent_col"],  weave_style="twill",        weave_amp=0.030, grad=0.08)
    _fill_uv_rect(atlas, SWATCH_UVS["trim"],       cfg["trim_col"],    weave_style="twill",        weave_amp=0.022, grad=0.06)
    _fill_uv_rect(atlas, SWATCH_UVS["shoe"],       cfg["shoe_col"],    weave_style="flat",         weave_amp=0.012, grad=0.10)
    _fill_uv_rect(atlas, SWATCH_UVS["sole"],       cfg["sole_col"],    weave_style="flat",         weave_amp=0.008, grad=0.04)
    _fill_uv_rect(atlas, SWATCH_UVS["bag"],        cfg["bag_col"],     weave_style="twill",        weave_amp=0.028, grad=0.10)
    _fill_uv_rect(atlas, SWATCH_UVS["dark_metal"], (0.12, 0.13, 0.15), weave_style="flat",         weave_amp=0.000, grad=0.08)
    _fill_uv_rect(atlas, SWATCH_UVS["silver_ref"], (0.89, 0.91, 0.94), weave_style="twill",        weave_amp=0.020, grad=0.06)
    _fill_uv_rect(atlas, SWATCH_UVS["gold"],       (0.90, 0.75, 0.25), weave_style="flat",         weave_amp=0.010, grad=0.10)
    _fill_uv_rect(atlas, SWATCH_UVS["screen"],     (0.15, 0.29, 0.44), weave_style="flat",         weave_amp=0.000, grad=0.16)

    # Dynamic actorSystem.js 256x256 weave cells: (512, 0, 256, 256) & (768, 0, 256, 256)
    p_amp = 0.058 if w_style == "ming_damask" else 0.045
    _fill_uv_rect(atlas, (0.504, 0.754, 0.746, 0.996), cfg["primary_col"], weave_style=w_style, weave_amp=p_amp, grad=0.10)
    _fill_uv_rect(atlas, (0.754, 0.754, 0.996, 0.996), cfg["pants_col"],   weave_style="herringbone" if w_style == "herringbone" else "twill", weave_amp=0.040, grad=0.10)

    _fill_uv_rect(atlas, SWATCH_UVS["decal_top"], cfg["primary_col"], weave_style="flat", weave_amp=0.0, grad=0.04)
    _fill_uv_rect(atlas, SWATCH_UVS["decal_bot"], cfg["trim_col"],    weave_style="flat", weave_amp=0.0, grad=0.04)
    _paint_hd_cultural_decals(atlas, role, cfg)

    img = bpy.data.images.new(f"Atlas_{role}", width=1024, height=1024, alpha=False)
    img.colorspace_settings.name = 'sRGB'
    img.pixels.foreach_set(atlas.reshape(-1))
    img.pack()
    return img


# ---------------------------------------------------------------------------
# UV & Smooth Subdivision Helpers
# ---------------------------------------------------------------------------
def scale_existing_uvs_to_sophia_band(obj):
    uv_layer = obj.data.uv_layers.active or obj.data.uv_layers.new(name="UVMap")
    uv_layer.name = "UVMap"
    for loop_uv in uv_layer.data:
        u = min(0.998, max(0.002, loop_uv.uv.x))
        v = min(0.998, max(0.002, loop_uv.uv.y)) * 0.75
        loop_uv.uv = (u, v)


def box_map_obj_to_swatch(obj, swatch_key):
    u0, v0, u1, v1 = SWATCH_UVS[swatch_key]
    pad_u = (u1 - u0) * 0.08
    pad_v = (v1 - v0) * 0.08
    su0, sv0, su1, sv1 = u0 + pad_u, v0 + pad_v, u1 - pad_u, v1 - pad_v

    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    uv_layer = obj.data.uv_layers[0]
    uv_layer.name = "UVMap"

    vs = [v.co for v in obj.data.vertices]
    if not vs:
        return
    min_x, max_x = min(v.x for v in vs), max(v.x for v in vs)
    min_y, max_y = min(v.y for v in vs), max(v.y for v in vs)
    min_z, max_z = min(v.z for v in vs), max(v.z for v in vs)
    dx = max(1e-4, max_x - min_x)
    dy = max(1e-4, max_y - min_y)
    dz = max(1e-4, max_z - min_z)

    use_yz = (dx < dy * 0.45 and dx < dz * 0.45)
    use_xy = (dz < dx * 0.35 and dz < dy * 0.35)

    for poly in obj.data.polygons:
        for li in poly.loop_indices:
            vi = obj.data.loops[li].vertex_index
            co = obj.data.vertices[vi].co
            if use_yz:
                s = (co.y - min_y) / dy
                t = (co.z - min_z) / dz
            elif use_xy:
                s = (co.x - min_x) / dx
                t = (co.y - min_y) / dy
            else:
                s = (co.x - min_x) / dx
                t = (co.z - min_z) / dz
            uv_layer.data[li].uv = (su0 + s * (su1 - su0), sv0 + t * (sv1 - sv0))


def apply_subsurf_smooth(obj, levels=1):
    """Applies Catmull-Clark Subdivision to turn angular low-poly hair, hats, collars & sleeves silky-smooth."""
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    sub = obj.modifiers.new(name="FineSubsurf", type='SUBSURF')
    sub.levels = levels
    sub.render_levels = levels
    sub.uv_smooth = 'PRESERVE_BOUNDARIES'
    bpy.ops.object.modifier_apply(modifier=sub.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.update()
    return obj


# ---------------------------------------------------------------------------
# High-Craft Stylized Geometry Builders
# ---------------------------------------------------------------------------
def _new_bmesh_obj(name, bm, swatch_key, rigid_bone=None, subsurf=0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if subsurf > 0:
        apply_subsurf_smooth(ob, levels=subsurf)
    box_map_obj_to_swatch(ob, swatch_key)
    if rigid_bone:
        vg = ob.vertex_groups.get(rigid_bone) or ob.vertex_groups.new(name=rigid_bone)
        vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
    return ob


def make_box_part(name, center, size, swatch_key, bevel=0.010, segs=2, rot_euler=(0.0, 0.0, 0.0), rigid_bone=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segs, affect='EDGES')
    rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(center)) @ rot_m, verts=list(bm.verts))
    return _new_bmesh_obj(name, bm, swatch_key, rigid_bone=rigid_bone)


def make_disc_button(name, center, radius, thickness, swatch_key, rot_euler=(math.pi * 0.5, 0.0, 0.0), rigid_bone=None):
    """Builds a delicate beveled 3D garment button / brooch."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=14, radius1=radius, radius2=radius * 0.92, depth=thickness)
    rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(center)) @ rot_m, verts=list(bm.verts))
    return _new_bmesh_obj(name, bm, swatch_key, rigid_bone=rigid_bone)


def make_lofted_tube(name, rings, swatch_key, cap_ends=False, rigid_bone=None, subsurf=0):
    bm = bmesh.new()
    bm_rings = [[bm.verts.new(Vector(pt)) for pt in ring] for ring in rings]
    n_pts = len(rings[0])
    for r_idx in range(len(bm_rings) - 1):
        r0, r1 = bm_rings[r_idx], bm_rings[r_idx + 1]
        for i in range(n_pts):
            j = (i + 1) % n_pts
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    if cap_ends and n_pts >= 3:
        bm.faces.new(bm_rings[0][::-1])
        bm.faces.new(bm_rings[-1])
    return _new_bmesh_obj(name, bm, swatch_key, rigid_bone=rigid_bone, subsurf=subsurf)


def make_strip_ribbon(name, path_pts, half_widths, normal_offset, swatch_key, thickness=0.008, rigid_bone=None, subsurf=0):
    bm = bmesh.new()
    front_pairs, back_pairs = [], []
    n_vec = Vector(normal_offset).normalized()
    for idx, pt in enumerate(path_pts):
        p = Vector(pt)
        if idx == 0:
            tan = (Vector(path_pts[1]) - p).normalized()
        elif idx == len(path_pts) - 1:
            tan = (p - Vector(path_pts[idx - 1])).normalized()
        else:
            tan = (Vector(path_pts[idx + 1]) - Vector(path_pts[idx - 1])).normalized()
        side = tan.cross(n_vec)
        side = Vector((1.0, 0.0, 0.0)) if side.length < 1e-4 else side.normalized()
        hw = half_widths[idx] if isinstance(half_widths, (list, tuple)) else half_widths
        front_pairs.append((bm.verts.new(p - side * hw + n_vec * thickness), bm.verts.new(p + side * hw + n_vec * thickness)))
        back_pairs.append((bm.verts.new(p - side * hw), bm.verts.new(p + side * hw)))

    for i in range(len(path_pts) - 1):
        fl0, fr0 = front_pairs[i]
        fl1, fr1 = front_pairs[i + 1]
        bl0, br0 = back_pairs[i]
        bl1, br1 = back_pairs[i + 1]
        bm.faces.new((fl0, fr0, fr1, fl1))
        bm.faces.new((br0, bl0, bl1, br1))
        bm.faces.new((bl0, fl0, fl1, bl1))
        bm.faces.new((fr0, br0, br1, fr1))
    bm.faces.new((back_pairs[0][0], back_pairs[0][1], front_pairs[0][1], front_pairs[0][0]))
    bm.faces.new((front_pairs[-1][0], front_pairs[-1][1], back_pairs[-1][1], back_pairs[-1][0]))
    return _new_bmesh_obj(name, bm, swatch_key, rigid_bone=rigid_bone, subsurf=subsurf)


def build_3d_turn_down_collar(swatch_key="shirt", open_angle=0.44, flare=0.022):
    """Builds a true 3D wrap-around turn-down dress shirt / jacket collar encircling the neck base (z=1.385..1.452)."""
    n = 18
    # Open at front center (-Y -> ang=0), wrapping around left (+X), back (+Y -> ang=pi), right (-X)
    angs = np.linspace(open_angle, 2.0 * math.pi - open_angle, n)
    # Inner neck stand -> top fold ridge -> outer turned-down collar points!
    r_stand_bot, r_fold_top, r_outer_tip = [], [], []
    for i, a in enumerate(angs):
        # Front collar tips dip lower & flare slightly wider at the two ends; back sits cleanly outside back torso!
        end_proximity = max(0.0, 1.0 - min(i, n - 1 - i) / 3.5)
        back_factor = max(0.0, -math.cos(a))
        sx, cy = math.sin(a), -math.cos(a)
        r_stand_bot.append((sx * 0.078, cy * (0.086 + 0.012 * back_factor), 1.396))
        r_fold_top.append((sx * 0.084, cy * (0.092 + 0.016 * back_factor), 1.446 - 0.008 * end_proximity))
        r_outer_tip.append((
            sx * (0.102 + flare * end_proximity),
            cy * (0.110 + 0.022 * back_factor + flare * 1.2 * end_proximity),
            1.394 + 0.012 * back_factor - 0.032 * end_proximity,
        ))

    bm = bmesh.new()
    bm_rows = [[bm.verts.new(Vector(p)) for p in row] for row in (r_stand_bot, r_fold_top, r_outer_tip)]
    for r_i in range(2):
        for c_i in range(n - 1):
            bm.faces.new((bm_rows[r_i][c_i], bm_rows[r_i][c_i + 1], bm_rows[r_i + 1][c_i + 1], bm_rows[r_i + 1][c_i]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.007)
    return _new_bmesh_obj(f"Collar3D_{swatch_key}", bm, swatch_key, subsurf=1)


def build_tailored_adult_sleeves(sleeve_swatch="primary", cuff_swatch=None):
    """
    Builds continuous, seamless Catmull-Clark-smoothed full-length tailored blazer/coat sleeves
    from shoulder (|x|=0.115) to wrist (|x|=0.610), plus optional crisp dress-shirt cuffs (|x|=0.606..0.628)!
    Completely eliminates mid-bicep T-shirt sleeve ledges!
    """
    parts = []
    for sign in (-1.0, 1.0):
        s_rings = []
        # (x_pos, ry, rz, z_center) following Sophia's T-pose arm centerline (z ~ 1.335, y ~ 0.005)
        for x_pos, ry, rz, zc in [
            (0.104, 0.104, 0.102, 1.348),
            (0.198, 0.088, 0.090, 1.340),
            (0.355, 0.075, 0.076, 1.334),
            (0.495, 0.066, 0.068, 1.330),
            (0.608, 0.058, 0.060, 1.326),
        ]:
            rg = [
                (sign * x_pos, 0.006 + math.cos(2.0 * math.pi * i / 14) * ry, zc + math.sin(2.0 * math.pi * i / 14) * rz)
                for i in range(14)
            ]
            s_rings.append(rg[::-1] if sign < 0 else rg)
        parts.append(make_lofted_tube(f"TailoredSleeve_{sign}", s_rings, sleeve_swatch, cap_ends=False, subsurf=1))

        if cuff_swatch:
            c_rings = []
            for x_pos, ry, rz in [(0.602, 0.053, 0.055), (0.627, 0.051, 0.053)]:
                rg = [
                    (sign * x_pos, 0.006 + math.cos(2.0 * math.pi * i / 14) * ry, 1.326 + math.sin(2.0 * math.pi * i / 14) * rz)
                    for i in range(14)
                ]
                c_rings.append(rg[::-1] if sign < 0 else rg)
            parts.append(make_lofted_tube(f"ShirtCuff_{sign}", c_rings, cuff_swatch, cap_ends=False))
    return parts


def build_stylized_glasses():
    parts = []
    for sign in (-1.0, 1.0):
        bm = bmesh.new()
        n = 22
        r_out_x, r_out_z = 0.051, 0.039
        r_in_x, r_in_z = 0.044, 0.032
        cx, cy, cz = sign * 0.092, -0.204, 1.672
        rfo, rfi, rbo, rbi = [], [], [], []
        for i in range(n):
            ang = 2.0 * math.pi * i / n
            ca, sa = math.cos(ang), math.sin(ang)
            rfo.append(bm.verts.new((cx + ca * r_out_x, cy - 0.007, cz + sa * r_out_z)))
            rfi.append(bm.verts.new((cx + ca * r_in_x,  cy - 0.007, cz + sa * r_in_z)))
            rbo.append(bm.verts.new((cx + ca * r_out_x, cy + 0.003, cz + sa * r_out_z)))
            rbi.append(bm.verts.new((cx + ca * r_in_x,  cy + 0.003, cz + sa * r_in_z)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rfi[i], rfo[i], rfo[j], rfi[j]))
            bm.faces.new((rbo[i], rbi[i], rbi[j], rbo[j]))
            bm.faces.new((rfo[i], rbo[i], rbo[j], rfo[j]))
            bm.faces.new((rbi[i], rfi[i], rfi[j], rbi[j]))
        parts.append(_new_bmesh_obj(f"GlassesRim_{sign}", bm, "dark_metal", rigid_bone="head_leaf"))
        parts.append(make_strip_ribbon(
            f"GlassesArm_{sign}",
            [(sign * 0.141, -0.200, 1.678), (sign * 0.195, -0.060, 1.694), (sign * 0.202, 0.048, 1.692)],
            0.0038, (sign * 1.0, 0.0, 0.0), "dark_metal", thickness=0.0045, rigid_bone="head_leaf",
        ))
    parts.append(make_box_part("GlassesBridge", (0.0, -0.206, 1.678), (0.080, 0.008, 0.007), "dark_metal", bevel=0.002, rigid_bone="head_leaf"))
    return parts


def build_security_peaked_cap():
    parts = []
    n = 24
    rings = []
    # Properly contoured to Sophia skull + tucked hair (cy=0.046, rx>=0.206, ry>=0.242), dipping lower in back!
    for z, rx, ry, cy, tilt_z in [
        (1.754, 0.206, 0.242, 0.046,  0.016),
        (1.816, 0.210, 0.246, 0.046,  0.012),
        (1.888, 0.236, 0.268, 0.028, -0.018),
        (1.948, 0.222, 0.252, 0.022, -0.020),
        (1.980, 0.118, 0.136, 0.020, -0.014),
    ]:
        rings.append([
            (math.sin(2.0 * math.pi * i / n) * rx,
             cy - math.cos(2.0 * math.pi * i / n) * ry,
             z + tilt_z * math.cos(2.0 * math.pi * i / n))
            for i in range(n)
        ])
    parts.append(make_lofted_tube("GuardCapCrown", rings, "primary", cap_ends=True, rigid_bone="head_leaf", subsurf=1))

    # Solid vertical navy cap band hugging the lower crown seamlessly (no floating horizontal shelf!)
    band_rings = [
        [(math.sin(2.0 * math.pi * i / n) * 0.209, 0.046 - math.cos(2.0 * math.pi * i / n) * 0.245, z_b + 0.015 * math.cos(2.0 * math.pi * i / n))
         for i in range(n)]
        for z_b in (1.756, 1.798)
    ]
    parts.append(make_lofted_tube("GuardCapBand", band_rings, "dark_metal", cap_ends=False, rigid_bone="head_leaf"))

    visor_path = [
        (math.sin(t * 1.05) * 0.204, 0.046 - math.cos(t * 1.05) * 0.254 - (1.0 - t * t) * 0.076, 1.778 - (1.0 - t * t) * 0.026)
        for t in np.linspace(-1.0, 1.0, 13)
    ]
    parts.append(make_strip_ribbon("GuardCapVisor", visor_path, 0.038, (0.0, -0.2, 1.0), "dark_metal", thickness=0.010, rigid_bone="head_leaf", subsurf=1))

    cord_path = [
        (math.sin(t * 0.95) * 0.212, 0.046 - math.cos(t * 0.95) * 0.248, 1.780 + 0.014 * math.cos(t * 0.95))
        for t in np.linspace(-1.0, 1.0, 11)
    ]
    parts.append(make_strip_ribbon("GuardCapCord", cord_path, 0.0055, (0.0, -1.0, 0.1), "gold", thickness=0.006, rigid_bone="head_leaf"))
    parts.append(make_box_part("GuardCapShield", (0.0, -0.218, 1.874), (0.056, 0.012, 0.064), "decal_top", bevel=0.008, rot_euler=(0.18, 0.0, 0.0), rigid_bone="head_leaf"))
    return parts


def build_ming_wushamao_and_beard():
    parts = []
    n = 24
    rings = []
    # Contoured to real skull + tucked hair (cy=0.046, rx=0.206, ry=0.242), dipping snugly down in back!
    for z_base, r_scale, tilt_z in [
        (1.752, 1.00, 0.016),
        (1.814, 1.02, 0.010),
        (1.888, 1.00, 0.000),
        (1.964, 0.93, 0.000),
        (2.028, 0.72, 0.000),
        (2.060, 0.34, 0.000),
    ]:
        ring = []
        for i in range(n):
            ang = 2.0 * math.pi * i / n
            is_back = max(0.0, -math.cos(ang))
            z = z_base + tilt_z * math.cos(ang) + (0.062 * is_back if z_base > 1.84 else 0.0)
            ring.append((math.sin(ang) * 0.206 * r_scale, 0.046 - math.cos(ang) * 0.242 * r_scale, z))
        rings.append(ring)
    parts.append(make_lofted_tube("MingWushamaoCrown", rings, "dark_metal", cap_ends=True, rigid_bone="head_leaf", subsurf=1))

    # Solid flush vertical brow band (帽缘) + rear gold Zandao hairpin (金簪导)
    rim_rings = [
        [(math.sin(2.0 * math.pi * i / n) * 0.209, 0.046 - math.cos(2.0 * math.pi * i / n) * 0.245, z_b + 0.015 * math.cos(2.0 * math.pi * i / n))
         for i in range(n)]
        for z_b in (1.754, 1.792)
    ]
    parts.append(make_lofted_tube("WushamaoRim", rim_rings, "dark_metal", cap_ends=False, rigid_bone="head_leaf"))
    parts.append(make_box_part("WushamaoHairpin", (0.0, 0.289, 1.858), (0.098, 0.016, 0.014), "gold", bevel=0.005, rigid_bone="head_leaf"))

    # Smooth curved oval Zhanjiao wings (展角)
    for sign in (-1.0, 1.0):
        wing_pts = [
            (sign * 0.184, 0.172, 1.844),
            (sign * 0.270, 0.178, 1.848),
            (sign * 0.358, 0.182, 1.854),
            (sign * 0.416, 0.184, 1.860),
        ]
        parts.append(make_strip_ribbon(
            f"MingWing_{sign}", wing_pts, [0.021, 0.028, 0.030, 0.018],
            (0.0, -1.0, 0.15), "dark_metal", thickness=0.008, rigid_bone="head_leaf", subsurf=1,
        ))

    # Tapered smooth 3-tuft Ming scholar moustache & goatee
    for sign in (-1.0, 1.0):
        parts.append(make_strip_ribbon(
            f"MingMoustache_{sign}",
            [(sign * 0.008, -0.212, 1.586), (sign * 0.046, -0.204, 1.576), (sign * 0.076, -0.184, 1.554)],
            [0.008, 0.007, 0.002], (0.0, -1.0, 0.0), "hair", thickness=0.007, rigid_bone="head_leaf", subsurf=1,
        ))
    parts.append(make_strip_ribbon(
        "MingGoatee",
        [(0.0, -0.198, 1.522), (0.0, -0.204, 1.468), (0.0, -0.195, 1.410)],
        [0.019, 0.014, 0.003], (0.0, -1.0, 0.0), "hair", thickness=0.010, rigid_bone="head_leaf", subsurf=1,
    ))
    return parts


def build_ming_pingdingjin():
    parts = []
    n = 24
    rings = []
    # Authentic Ming Pingdingjin (平定巾 / 四方平定巾): round fitted lower rim over skull+hair (cy=0.046, rx=0.206, ry=0.242)
    # transitioning cleanly into crisp square crown, dipping LOWER in back (+0.016*cos) so zero scalp ever shows!
    for z, rx, ry, sq, tilt_z in [
        (1.752, 0.206, 0.242, 0.00, 0.016),
        (1.814, 0.210, 0.245, 0.28, 0.010),
        (1.908, 0.216, 0.250, 0.54, 0.004),
        (1.994, 0.220, 0.254, 0.64, 0.000),
        (2.012, 0.194, 0.226, 0.64, 0.000),
    ]:
        ring = []
        for i in range(n):
            ang = 2.0 * math.pi * i / n
            sx, cy_c = math.sin(ang), math.cos(ang)
            norm_4 = max(abs(sx), abs(cy_c))
            fx = sx * (1.0 - sq) + (sx / max(0.5, norm_4)) * 0.92 * sq
            fy = cy_c * (1.0 - sq) + (cy_c / max(0.5, norm_4)) * 0.93 * sq
            ring.append((fx * rx, 0.046 - fy * ry, z + tilt_z * cy_c))
        rings.append(ring)
    parts.append(make_lofted_tube("MingPingdingjin", rings, "accent", cap_ends=True, rigid_bone="head_leaf", subsurf=1))

    # Solid flush vertical Wangjin lower headband (网巾箍) + tiny side rings (网巾环) — zero gap!
    band_rings = [
        [(math.sin(2.0 * math.pi * i / n) * 0.209, 0.046 - math.cos(2.0 * math.pi * i / n) * 0.245, z_b + 0.015 * math.cos(2.0 * math.pi * i / n))
         for i in range(n)]
        for z_b in (1.754, 1.792)
    ]
    parts.append(make_lofted_tube("PingdingjinBand", band_rings, "dark_metal", cap_ends=False, rigid_bone="head_leaf"))
    for sign in (-1.0, 1.0):
        parts.append(make_disc_button(f"WangjinRing_{sign}", (sign * 0.209, 0.032, 1.770), 0.011, 0.006, "gold", rot_euler=(0.0, math.pi * 0.5, 0.0), rigid_bone="head_leaf"))
    return parts


def build_role_garment_and_props(role, cfg):
    body_overlays = []
    rigid_props = []

    if role in ("modern_student_m", "modern_student_f"):
        # 1. High-Res Pingjiang School Crest Badge + Front Tracksuit Zipper Seam & Zipper Pull!
        body_overlays.append(make_box_part(
            "SchoolCrest", (0.088, -0.161, 1.246), (0.048, 0.009, 0.048),
            "decal_top", bevel=0.009, rot_euler=(0.08, 0.0, -0.10),
        ))
        body_overlays.append(make_strip_ribbon(
            "TracksuitZipper",
            [(0.0, -0.158, 1.265), (0.0, -0.163, 1.050), (0.0, -0.148, 0.775)],
            0.006, (0.0, -1.0, 0.0), "shirt", thickness=0.005,
        ))
        body_overlays.append(make_box_part("ZipperPull", (0.0, -0.169, 1.215), (0.010, 0.008, 0.022), "silver_ref", bevel=0.002))

        # 2. Sporty Horizontal White & Lake-Blue Chest Stripes + Ribbed Wrist Cuffs!
        for z_off, sw in [(1.175, "shirt"), (1.144, "trim")]:
            body_overlays.append(make_strip_ribbon(
                f"TracksuitStripe_{sw}",
                [(-0.168, -0.146, z_off), (-0.085, -0.161, z_off - 0.008), (0.0, -0.164, z_off - 0.012),
                 (0.085, -0.161, z_off - 0.008), (0.168, -0.146, z_off)],
                0.014, (0.0, -1.0, 0.0), sw, thickness=0.006,
            ))
        for sign in (-1.0, 1.0):
            c_rings = []
            for x_pos, sw in [(0.602, "shirt"), (0.622, "trim")]:
                rg = [
                    (sign * x_pos, 0.002 + math.cos(2.0 * math.pi * i / 12) * 0.048, 1.320 + math.sin(2.0 * math.pi * i / 12) * 0.052)
                    for i in range(12)
                ]
                c_rings.append(rg[::-1] if sign < 0 else rg)
            body_overlays.append(make_lofted_tube(f"StudentRibCuff_{sign}", c_rings, "shirt", cap_ends=False))

        # 3. Classic Chinese School Tracksuit Trouser Outer Side-Stripes (hugging outer leg seam flush!)
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"TrouserSideStripe_{sign}",
                [(sign * 0.224, -0.010, 0.780), (sign * 0.222, -0.014, 0.520), (sign * 0.198, -0.022, 0.240)],
                0.012, (sign * 1.0, 0.0, 0.0), "shirt", thickness=0.005,
            ))

        # 4. Detailed Stylized School Backpack with Top Handle, Flap Seam & Straps
        body_overlays.append(make_box_part(
            "BackpackMain", (0.0, 0.228, 1.135), (0.255, 0.135, 0.315),
            "bag", bevel=0.036, segs=3, rot_euler=(-0.05, 0.0, 0.0),
        ))
        body_overlays.append(make_box_part(
            "BackpackPocket", (0.0, 0.296, 1.055), (0.205, 0.044, 0.145),
            "trim", bevel=0.020, segs=2, rot_euler=(-0.05, 0.0, 0.0),
        ))
        body_overlays.append(make_strip_ribbon(
            "BackpackZipLine",
            [(-0.095, 0.318, 1.105), (0.0, 0.320, 1.108), (0.095, 0.318, 1.105)],
            0.005, (0.0, 1.0, 0.0), "shirt", thickness=0.004,
        ))
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"BackpackStrap_{sign}",
                [
                    (sign * 0.088, 0.165, 1.275),
                    (sign * 0.112, 0.040, 1.438),
                    (sign * 0.118, -0.130, 1.355),
                    (sign * 0.132, -0.158, 1.135),
                    (sign * 0.135, 0.140, 0.995),
                ],
                0.017, (sign * 0.25, -0.65, 0.70), "bag", thickness=0.008,
            ))

    elif role in ("modern_teacher_m", "modern_teacher_f"):
        rigid_props.extend(build_stylized_glasses())
        # 1. Seamless Continuous Tailored Blazer Sleeves + Crisp White Dress-Shirt Cuffs!
        body_overlays.extend(build_tailored_adult_sleeves("primary", cuff_swatch="shirt"))
        # 2. True 3D Wrap-Around Turn-Down Shirt / Blouse Collar!
        body_overlays.append(build_3d_turn_down_collar("shirt", open_angle=0.38 if role == "modern_teacher_m" else 0.52, flare=0.024))
        # 3. Smooth Dress-Shirt / Blouse Placket + Subdivided Curved Blazer Lapels!
        body_overlays.append(make_strip_ribbon(
            "TeacherShirtInsert",
            [(0.0, -0.118, 1.415), (0.0, -0.158, 1.265), (0.0, -0.162, 1.055)],
            [0.076, 0.056, 0.014], (0.0, -1.0, 0.08), "shirt", thickness=0.007,
        ))
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"BlazerLapel_{sign}",
                [
                    (sign * 0.084, -0.070, 1.428),
                    (sign * 0.100, -0.152, 1.305),
                    (sign * 0.062, -0.164, 1.165),
                    (sign * 0.012, -0.165, 1.025),
                ],
                [0.020, 0.032, 0.026, 0.014], (0.0, -1.0, 0.06), "primary", thickness=0.010, subsurf=1,
            ))
        # 4. Blazer Front Vertical Seam + 2 Tailored Buttons + Breast/Side Welt Pockets!
        body_overlays.append(make_strip_ribbon(
            "BlazerSeam", [(0.0, -0.165, 1.020), (0.0, -0.155, 0.785)], 0.005, (0.0, -1.0, 0.0), "dark_metal", thickness=0.004,
        ))
        btn_sw = "dark_metal" if role == "modern_teacher_m" else "gold"
        for bz in (0.985, 0.905):
            body_overlays.append(make_disc_button(f"BlazerBtn_{bz}", (0.0, -0.167, bz), 0.011, 0.006, btn_sw))
        # Breast welt pocket (left chest x=+0.095) + two lower pocket flaps
        body_overlays.append(make_box_part("BreastWelt", (0.098, -0.158, 1.215), (0.062, 0.008, 0.014), "primary", bevel=0.003, rot_euler=(0.05, 0.0, -0.08)))
        body_overlays.append(make_box_part("PocketSquare", (0.098, -0.159, 1.226), (0.038, 0.006, 0.014), "shirt", bevel=0.002, rot_euler=(0.05, 0.0, -0.08)))
        for sign in (-1.0, 1.0):
            body_overlays.append(make_box_part(f"SidePocketFlap_{sign}", (sign * 0.132, -0.142, 0.885), (0.075, 0.010, 0.024), "primary", bevel=0.004, rot_euler=(0.0, 0.0, -sign * 0.32)))

        # 5. Sculpted Tie Knot + Silk Tie (Male Teacher) or Pearl Brooch (Female Teacher) + HD ID Card!
        if role == "modern_teacher_m":
            body_overlays.append(make_box_part("TieKnot", (0.0, -0.146, 1.384), (0.026, 0.018, 0.026), "accent", bevel=0.006))
            body_overlays.append(make_strip_ribbon(
                "TeacherTie",
                [(0.0, -0.148, 1.370), (0.0, -0.164, 1.245), (0.0, -0.168, 1.095), (0.0, -0.167, 1.045)],
                [0.014, 0.020, 0.023, 0.003], (0.0, -1.0, 0.05), "accent", thickness=0.009,
            ))
        else:
            body_overlays.append(make_disc_button("BlouseBrooch", (0.0, -0.163, 1.325), 0.015, 0.008, "gold"))

        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"Lanyard_{sign}",
                [(sign * 0.082, -0.075, 1.418), (sign * 0.038, -0.166, 1.240), (0.0, -0.172, 1.132)],
                0.005, (0.0, -1.0, 0.06), "trim", thickness=0.005,
            ))
        body_overlays.append(make_box_part(
            "TeacherIdBadge", (0.0, -0.176, 1.096), (0.048, 0.007, 0.066), "decal_bot", bevel=0.004,
        ))
        # 6. Smart Teaching Tablet held cleanly in left hand
        rigid_props.append(make_box_part(
            "TeacherTabletFrame", (0.755, -0.055, 1.265), (0.015, 0.165, 0.225),
            "bag", bevel=0.006, rot_euler=(0.15, 0.22, 0.0), rigid_bone="hand_l",
        ))
        rigid_props.append(make_box_part(
            "TeacherTabletScreen", (0.746, -0.057, 1.265), (0.005, 0.145, 0.198),
            "screen", bevel=0.002, rot_euler=(0.15, 0.22, 0.0), rigid_bone="hand_l",
        ))

    elif role == "modern_parent_m":
        # 1. Seamless Continuous Casual Jacket Sleeves + Ribbed Cuffs + 3D Jacket Collar!
        body_overlays.extend(build_tailored_adult_sleeves("primary", cuff_swatch="trim"))
        body_overlays.append(build_3d_turn_down_collar("primary", open_angle=0.45, flare=0.020))
        # 2. Inner Knit Crew-Neck + Metallic Zipper Placket + Slanted Side Pockets!
        body_overlays.append(make_strip_ribbon(
            "SweaterFront",
            [(0.0, -0.122, 1.398), (0.0, -0.160, 1.180), (0.0, -0.155, 0.810)],
            [0.064, 0.066, 0.058], (0.0, -1.0, 0.0), "shirt", thickness=0.007,
        ))
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"JacketPlacket_{sign}",
                [(sign * 0.076, -0.105, 1.412), (sign * 0.072, -0.163, 1.150), (sign * 0.068, -0.158, 0.785)],
                0.022, (0.0, -1.0, 0.0), "primary", thickness=0.011, subsurf=1,
            ))
            body_overlays.append(make_strip_ribbon(
                f"JacketZipEdge_{sign}",
                [(sign * 0.052, -0.118, 1.395), (sign * 0.050, -0.166, 1.150), (sign * 0.048, -0.160, 0.788)],
                0.004, (0.0, -1.0, 0.0), "silver_ref", thickness=0.005,
            ))
            body_overlays.append(make_box_part(f"ParentMPocket_{sign}", (sign * 0.135, -0.140, 0.915), (0.016, 0.010, 0.095), "trim", bevel=0.003, rot_euler=(0.18, 0.0, -sign * 0.30)))

        # 3. Buckled Leather Crossbody Messenger Satchel
        body_overlays.append(make_strip_ribbon(
            "MessengerStrap",
            [(-0.115, 0.030, 1.435), (-0.015, -0.168, 1.185), (0.165, -0.125, 0.895),
             (0.185, 0.125, 0.905), (-0.025, 0.165, 1.195), (-0.115, 0.030, 1.435)],
            0.016, (0.0, -1.0, 0.2), "bag", thickness=0.008,
        ))
        body_overlays.append(make_box_part("StrapBuckle", (-0.038, -0.166, 1.235), (0.034, 0.012, 0.026), "gold", bevel=0.003, rot_euler=(0.0, 0.45, 0.0)))
        body_overlays.append(make_box_part("MessengerBag", (0.215, 0.015, 0.845), (0.088, 0.225, 0.185), "bag", bevel=0.024, segs=3, rot_euler=(0.0, 0.0, 0.08)))
        body_overlays.append(make_box_part("MessengerFlap", (0.222, 0.015, 0.888), (0.086, 0.218, 0.095), "accent", bevel=0.018, rot_euler=(0.0, 0.0, 0.08)))
        body_overlays.append(make_box_part("BagClasp", (0.264, 0.015, 0.842), (0.010, 0.024, 0.028), "gold", bevel=0.003))

    elif role == "modern_parent_f":
        # 1. Seamless Continuous Camel Coat Sleeves + Folded Cuffs + Wide 3D Trench Coat Collar!
        body_overlays.extend(build_tailored_adult_sleeves("primary", cuff_swatch="trim"))
        body_overlays.append(build_3d_turn_down_collar("primary", open_angle=0.46, flare=0.030))
        # 2. Cream Knit Top + Smooth Wide Coat Lapels + 4 Double-Breasted Tortoiseshell Buttons + Pockets!
        body_overlays.append(make_strip_ribbon(
            "KnitInnerTop",
            [(0.0, -0.122, 1.395), (0.0, -0.160, 1.180), (0.0, -0.155, 0.810)],
            [0.058, 0.060, 0.052], (0.0, -1.0, 0.0), "shirt", thickness=0.007,
        ))
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"CoatLapel_{sign}",
                [(sign * 0.082, -0.092, 1.420), (sign * 0.098, -0.158, 1.265),
                 (sign * 0.070, -0.164, 1.050), (sign * 0.066, -0.158, 0.785)],
                [0.022, 0.034, 0.026, 0.022], (0.0, -1.0, 0.05), "primary", thickness=0.010, subsurf=1,
            ))
            for bz in (1.065, 0.945):
                body_overlays.append(make_disc_button(f"CoatBtn_{sign}_{bz}", (sign * 0.084, -0.167, bz), 0.012, 0.006, "accent"))
            body_overlays.append(make_box_part(f"CoatPocket_{sign}", (sign * 0.136, -0.138, 0.895), (0.068, 0.010, 0.022), "trim", bevel=0.004, rot_euler=(0.0, 0.0, -sign * 0.34)))

        # 3. Structured Cognac Leather Tote Bag + Gold Strap Hardware Rings
        body_overlays.append(make_box_part(
            "ParentFTote", (0.232, 0.025, 0.935), (0.084, 0.235, 0.205),
            "bag", bevel=0.022, segs=3, rot_euler=(0.0, 0.0, -0.06),
        ))
        for dy in (-0.060, 0.060):
            body_overlays.append(make_disc_button(f"ToteRing_{dy}", (0.222, 0.025 + dy, 1.032), 0.013, 0.006, "gold", rot_euler=(0.0, math.pi * 0.5, 0.0)))
            body_overlays.append(make_strip_ribbon(
                f"ToteHandle_{dy}",
                [(0.214, 0.025 + dy, 1.032), (0.142, 0.020 + dy * 0.6, 1.428), (0.204, 0.025 + dy, 1.032)],
                0.010, (1.0, 0.0, 0.0), "bag", thickness=0.007,
            ))

    elif role == "modern_guard":
        rigid_props.extend(build_security_peaked_cap())
        # 1. Seamless Continuous Dark Navy Duty Sleeves + 3D Shirt Collar + Shoulder Epaulets!
        body_overlays.extend(build_tailored_adult_sleeves("primary", cuff_swatch="dark_metal"))
        body_overlays.append(build_3d_turn_down_collar("shirt", open_angle=0.40, flare=0.020))
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"GuardEpaulet_{sign}",
                [(sign * 0.095, 0.005, 1.436), (sign * 0.175, 0.005, 1.408)],
                0.020, (0.0, 0.0, 1.0), "dark_metal", thickness=0.007,
            ))
            body_overlays.append(make_disc_button(f"EpauletBtn_{sign}", (sign * 0.105, 0.005, 1.442), 0.008, 0.005, "gold", rot_euler=(0.0, 0.0, 0.0)))

        # 2. Smooth Contoured Hi-Vis Safety Vest with FLUSH Stitched Silver Reflective Bands + Zipper + Radio Mic!
        n = 24
        # Build vest with 5 rings so the 2 reflective bands are FLUSH contoured bands (zero sticking-out wires!)
        for z0, z1, r0x, r0y, r1x, r1y, sw in [
            (0.860, 0.925, 0.212, 0.158, 0.208, 0.160, "accent"),
            (0.925, 0.970, 0.209, 0.161, 0.206, 0.162, "silver_ref"),
            (0.970, 1.080, 0.205, 0.161, 0.199, 0.163, "accent"),
            (1.080, 1.125, 0.200, 0.164, 0.197, 0.165, "silver_ref"),
            (1.125, 1.230, 0.196, 0.164, 0.193, 0.164, "accent"),
        ]:
            rg0 = [(math.sin(2.0 * math.pi * i / n) * r0x, -math.cos(2.0 * math.pi * i / n) * r0y, z0) for i in range(n)]
            rg1 = [(math.sin(2.0 * math.pi * i / n) * r1x, -math.cos(2.0 * math.pi * i / n) * r1y, z1) for i in range(n)]
            body_overlays.append(make_lofted_tube(f"GuardVestSeg_{z0:.2f}", [rg0, rg1], sw, cap_ends=False))

        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"GuardVestShoulder_{sign}",
                [(sign * 0.104, -0.148, 1.222), (sign * 0.108, 0.015, 1.436), (sign * 0.104, 0.148, 1.222)],
                0.034, (0.0, 0.0, 1.0), "accent", thickness=0.009, subsurf=1,
            ))
        # Front vest zipper piping + shoulder walkie-talkie radio mic + chest badge
        body_overlays.append(make_strip_ribbon(
            "VestFrontZip", [(0.0, -0.166, 1.230), (0.0, -0.162, 0.860)], 0.008, (0.0, -1.0, 0.0), "dark_metal", thickness=0.005,
        ))
        body_overlays.append(make_box_part("GuardRadioMic", (-0.108, -0.138, 1.315), (0.034, 0.026, 0.056), "dark_metal", bevel=0.006, rot_euler=(0.20, 0.0, 0.12)))
        body_overlays.append(make_box_part("GuardChestShield", (0.086, -0.165, 1.185), (0.038, 0.008, 0.044), "decal_top", bevel=0.004))

        # 3. Duty Belt & Golden Buckle
        b_pts = [
            (math.sin(2.0 * math.pi * i / 22) * 0.216, -math.cos(2.0 * math.pi * i / 22) * 0.156, 0.815)
            for i in range(23)
        ]
        body_overlays.append(make_strip_ribbon("GuardBelt", b_pts, 0.024, (0.0, 0.0, 1.0), "dark_metal", thickness=0.010))
        body_overlays.append(make_box_part("GuardBuckle", (0.0, -0.165, 0.815), (0.048, 0.014, 0.036), "gold", bevel=0.004))

    elif role == "ming_teacher":
        rigid_props.extend(build_ming_wushamao_and_beard())
        # 1. Layered 3D Round White Huling + Teal Yuanlingpao Collar Rim
        c_pts = [
            (math.sin(a) * 0.086, -math.cos(a) * 0.094, 1.418 - 0.016 * math.cos(a))
            for a in np.linspace(-math.pi, math.pi, 21)
        ]
        body_overlays.append(make_strip_ribbon("MingRoundCollar", c_pts, 0.020, (0.0, 0.0, 1.0), "shirt", thickness=0.008, subsurf=1))

        # 2. High-Res Embroidered Civil-Official Crane Buzi (仙鹤补子) on Chest & Back
        body_overlays.append(make_box_part("MingBuziFront", (0.0, -0.164, 1.195), (0.180, 0.009, 0.180), "decal_top", bevel=0.004))
        body_overlays.append(make_box_part("MingBuziBack",  (0.0,  0.156, 1.205), (0.180, 0.009, 0.180), "decal_top", bevel=0.004))

        # 3. Subdivided Wide Flowing Ming Pipa Sleeves (琵琶广袖) + Crisp White Inner Zhongyi Wrist Cuffs!
        for sign in (-1.0, 1.0):
            s_rings = []
            for x_pos, ry, rz_up, rz_dn in [
                (0.106, 0.104, 0.100, 0.104),
                (0.295, 0.116, 0.092, 0.188),
                (0.468, 0.128, 0.088, 0.242),
                (0.592, 0.106, 0.080, 0.178),
                (0.618, 0.074, 0.068, 0.088),
            ]:
                rg = []
                for i in range(16):
                    ang = 2.0 * math.pi * i / 16
                    sa = math.sin(ang)
                    rz = rz_up if sa >= 0 else rz_dn
                    rg.append((sign * x_pos, math.cos(ang) * ry, 1.335 + sa * rz))
                s_rings.append(rg[::-1] if sign < 0 else rg)
            body_overlays.append(make_lofted_tube(f"MingPipaSleeve_{sign}", s_rings, "primary", cap_ends=False, subsurf=1))
            # White inner Zhongyi cuff ring at wrist
            c_rings = []
            for x_pos in (0.608, 0.628):
                rg = [(sign * x_pos, math.cos(2.0 * math.pi * i / 14) * 0.054, 1.326 + math.sin(2.0 * math.pi * i / 14) * 0.056) for i in range(14)]
                c_rings.append(rg[::-1] if sign < 0 else rg)
            body_overlays.append(make_lofted_tube(f"MingInnerCuff_{sign}", c_rings, "shirt", cap_ends=False))

        # 4. Subdivided Ming Official Lower Robe Skirt + Side Bai (摆) Pleat Panels
        n = 26
        robe_rings = [
            [(math.sin(2.0 * math.pi * i / n) * rx, -math.cos(2.0 * math.pi * i / n) * ry, z) for i in range(n)]
            for z, rx, ry in [(0.865, 0.214, 0.156), (0.680, 0.238, 0.176), (0.450, 0.262, 0.194), (0.235, 0.282, 0.208)]
        ]
        body_overlays.append(make_lofted_tube("MingOfficialSkirt", robe_rings, "primary", cap_ends=False, subsurf=1))

        # 5. Crimson Leather Gedai Hoop Belt (革带) + Carved Jade Plaques
        belt_pts = [
            (math.sin(2.0 * math.pi * i / 24) * 0.228, -math.cos(2.0 * math.pi * i / 24) * 0.170, 0.895 - 0.015 * math.cos(2.0 * math.pi * i / 24))
            for i in range(25)
        ]
        body_overlays.append(make_strip_ribbon("MingGedaiBelt", belt_pts, 0.023, (0.0, 0.0, 1.0), "accent", thickness=0.012))
        for ang_deg in (-52, -26, 0, 26, 52, 145, -145, 180):
            ar = math.radians(ang_deg)
            body_overlays.append(make_box_part(
                f"JadePlaque_{ang_deg}",
                (math.sin(ar) * 0.235, -math.cos(ar) * 0.176, 0.895 - 0.015 * math.cos(ar)),
                (0.032, 0.013, 0.035), "trim", bevel=0.005, rot_euler=(0.0, 0.0, -ar),
            ))

        # 6. Detailed Folded Bamboo & Paper Scholar Fan (折扇)
        rigid_props.append(make_box_part(
            "MingFoldingFan", (0.755, -0.095, 1.295), (0.016, 0.235, 0.024),
            "bag", bevel=0.005, rot_euler=(0.25, 0.15, -0.20), rigid_bone="hand_l",
        ))

    elif role == "ming_student":
        rigid_props.extend(build_ming_pingdingjin())
        # 1. Layered 3D Right-over-Left Y-Collar (交领右衽) with White Zhongyi & Crisp Black Zao Border (皂缘)!
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"MingInnerWhiteCollar_{sign}",
                [(sign * 0.074, -0.070, 1.434), (sign * 0.048, -0.150, 1.335), (0.0, -0.162, 1.245)],
                0.016, (0.0, -1.0, 0.1), "shirt", thickness=0.007, subsurf=1,
            ))
        body_overlays.append(make_strip_ribbon(
            "MingZaoCollarUnder",
            [(-0.084, -0.072, 1.430), (-0.042, -0.156, 1.315), (0.015, -0.163, 1.215)],
            0.020, (0.0, -1.0, 0.08), "accent", thickness=0.009, subsurf=1,
        ))
        body_overlays.append(make_strip_ribbon(
            "MingZaoCollarOver",
            [(0.084, -0.072, 1.432), (0.032, -0.160, 1.305), (-0.068, -0.165, 1.165), (-0.158, -0.135, 1.035)],
            0.022, (0.0, -1.0, 0.08), "accent", thickness=0.010, subsurf=1,
        ))

        # 2. Subdivided Wide Ming Lanshan Sleeves + Black Zao Cuff Borders + White Inner Zhongyi Cuffs!
        for sign in (-1.0, 1.0):
            s_rings = []
            for x_pos, ry, rz_up, rz_dn in [
                (0.106, 0.104, 0.098, 0.102),
                (0.305, 0.108, 0.088, 0.168),
                (0.478, 0.118, 0.085, 0.208),
                (0.585, 0.102, 0.078, 0.165),
            ]:
                rg = []
                for i in range(16):
                    ang = 2.0 * math.pi * i / 16
                    sa = math.sin(ang)
                    rz = rz_up if sa >= 0 else rz_dn
                    rg.append((sign * x_pos, math.cos(ang) * ry, 1.335 + sa * rz))
                s_rings.append(rg)
            cuff_rings = [s_rings[-1]]
            rg_end = []
            for i in range(16):
                ang = 2.0 * math.pi * i / 16
                sa = math.sin(ang)
                rz = 0.072 if sa >= 0 else 0.145
                rg_end.append((sign * 0.618, math.cos(ang) * 0.092, 1.335 + sa * rz))
            cuff_rings.append(rg_end)
            if sign < 0:
                s_rings = [rg[::-1] for rg in s_rings]
                cuff_rings = [rg[::-1] for rg in cuff_rings]
            body_overlays.append(make_lofted_tube(f"LanshanSleeve_{sign}", s_rings, "primary", cap_ends=False, subsurf=1))
            body_overlays.append(make_lofted_tube(f"LanshanCuff_{sign}", cuff_rings, "accent", cap_ends=False, subsurf=1))
            # White inner cuff
            ic_rings = []
            for x_pos in (0.610, 0.628):
                rg = [(sign * x_pos, math.cos(2.0 * math.pi * i / 14) * 0.052, 1.326 + math.sin(2.0 * math.pi * i / 14) * 0.054) for i in range(14)]
                ic_rings.append(rg[::-1] if sign < 0 else rg)
            body_overlays.append(make_lofted_tube(f"LanshanInnerCuff_{sign}", ic_rings, "shirt", cap_ends=False))

        # 3. Subdivided Celadon Lanshan Lower Robe + Horizontal Lan (襕) Seam + Black Bottom Zao Border!
        n = 26
        robe_rings = [
            [(math.sin(2.0 * math.pi * i / n) * rx, -math.cos(2.0 * math.pi * i / n) * ry, z) for i in range(n)]
            for z, rx, ry in [(0.865, 0.210, 0.154), (0.660, 0.232, 0.172), (0.420, 0.254, 0.188), (0.285, 0.266, 0.196)]
        ]
        hem_rings = [
            robe_rings[-1],
            [(math.sin(2.0 * math.pi * i / n) * 0.272, -math.cos(2.0 * math.pi * i / n) * 0.200, 0.232) for i in range(n)],
        ]
        body_overlays.append(make_lofted_tube("LanshanSkirt", robe_rings, "primary", cap_ends=False, subsurf=1))
        body_overlays.append(make_lofted_tube("LanshanZaoHem", hem_rings, "accent", cap_ends=False, subsurf=1))

        # Authentic Horizontal Lan (襕) Seam Band around knee height (z=0.45m)
        lan_pts = [
            (math.sin(2.0 * math.pi * i / 24) * 0.253, -math.cos(2.0 * math.pi * i / 24) * 0.188, 0.455)
            for i in range(25)
        ]
        body_overlays.append(make_strip_ribbon("LanshanHorizontalSeam", lan_pts, 0.008, (0.0, 0.0, 1.0), "primary", thickness=0.005))

        # 4. Woven Black Scholar Sash (丝绦) + Center Decorative Knot + Twin Hanging Ribbons
        sash_pts = [
            (math.sin(2.0 * math.pi * i / 24) * 0.216, -math.cos(2.0 * math.pi * i / 24) * 0.160, 0.905)
            for i in range(25)
        ]
        body_overlays.append(make_strip_ribbon("LanshanSash", sash_pts, 0.025, (0.0, 0.0, 1.0), "accent", thickness=0.010))
        body_overlays.append(make_box_part("SashCenterKnot", (0.0, -0.168, 0.905), (0.042, 0.018, 0.036), "accent", bevel=0.008))
        for sign in (-1.0, 1.0):
            body_overlays.append(make_strip_ribbon(
                f"LanshanSashTail_{sign}",
                [(sign * 0.026, -0.168, 0.898), (sign * 0.042, -0.186, 0.680), (sign * 0.048, -0.202, 0.455)],
                [0.016, 0.019, 0.021], (0.0, -1.0, 0.08), "accent", thickness=0.006, subsurf=1,
            ))

        # 5. High-Res Thread-Bound Four Books Classic Volume (《四书集注》) with Visible Page Block & Cover!
        rigid_props.append(make_box_part(
            "MingBookPages", (0.752, -0.062, 1.275), (0.024, 0.150, 0.208),
            "bag", bevel=0.002, rot_euler=(0.14, 0.20, 0.0), rigid_bone="hand_l",
        ))
        rigid_props.append(make_box_part(
            "MingClassicsCover", (0.752, -0.062, 1.275), (0.028, 0.156, 0.216),
            "decal_bot", bevel=0.004, rot_euler=(0.14, 0.20, 0.0), rigid_bone="hand_l",
        ))

    return body_overlays, rigid_props


# ---------------------------------------------------------------------------
# Classify, Subdivide & Refine Native Sophia Parts
# ---------------------------------------------------------------------------
def customize_sophia_base(role, cfg):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOPHIA_GLB)

    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name != "Object_7":
            bpy.data.objects.remove(o, do_unlink=True)

    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.name = "CharacterRig"
    body_obj = bpy.data.objects["Object_7"]
    base_img = next(img for img in bpy.data.images if "sophia" in img.name.lower())

    while len(body_obj.data.uv_layers) > 1:
        body_obj.data.uv_layers.remove(body_obj.data.uv_layers[-1])
    body_obj.data.uv_layers[0].name = "UVMap"

    bpy.ops.object.select_all(action='DESELECT')
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    if body_obj.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for poly in body_obj.data.polygons:
        poly.use_smooth = True
    body_obj.data.update()

    bpy.ops.mesh.separate(type='LOOSE')

    parts = [o for o in bpy.data.objects if o.type == 'MESH']
    kept_parts = []
    weight_donor_parts = []

    is_student = role in ("modern_student_m", "modern_student_f")
    hair_mode = cfg["hair_mode"]

    for p in parts:
        me = p.data
        n_v = len(me.vertices)
        if n_v == 0:
            bpy.data.objects.remove(p, do_unlink=True)
            continue

        vs = [p.matrix_world @ v.co for v in me.vertices]
        xmin, xmax = min(v.x for v in vs), max(v.x for v in vs)
        ymin, ymax = min(v.y for v in vs), max(v.y for v in vs)
        zmin, zmax = min(v.z for v in vs), max(v.z for v in vs)

        vg_totals = {}
        for v in me.vertices:
            for g in v.groups:
                gn = p.vertex_groups[g.group].name
                vg_totals[gn] = vg_totals.get(gn, 0.0) + g.weight
        top_bone = max(vg_totals.items(), key=lambda kv: kv[1])[0] if vg_totals else ""

        keep = True
        uv_mode = "sophia"
        do_subsurf = False

        if top_bone == "head_leaf":
            if n_v > 700:
                # Sculpted 3D Head, Face, Eyes, Ears & Neck!
                uv_mode = "sophia"
            elif 190 <= n_v <= 215 and zmin < 1.55:
                # Smooth Left/Right skull hair cap (Parts 14 & 70) -> subdivided for buttery-smooth silhouette!
                uv_mode = "hair"
                do_subsurf = True
                if hair_mode == "female_shoulder":
                    for v in me.vertices:
                        if v.co.z < 1.66:
                            t = (1.66 - v.co.z) / 0.17
                            v.co.z -= 0.120 * t
                            v.co.x *= (1.0 + 0.08 * t)
                            v.co.y += 0.022 * t
                elif hair_mode in ("boy_short", "male_parted", "male_casual", "guard_cap", "ming_wushamao", "ming_pingdingjin"):
                    is_hat_role = hair_mode in ("guard_cap", "ming_wushamao", "ming_pingdingjin")
                    # Smooth tapered nape (ends cleanly at z≈1.535, covering the full occiput with zero bald lower skull)
                    # and gentle slimming around actual skull center y=0.042 (always staying outside skull radius!)
                    sx_fit = 0.925 if is_hat_role else 0.958
                    sy_fit = 0.910 if is_hat_role else 0.942
                    for v in me.vertices:
                        if v.co.z < 1.62:
                            t_low = (1.62 - v.co.z) / 0.126
                            v.co.z = 1.62 - (1.62 - v.co.z) * 0.675
                            # Gently hug nape inward without ever entering the bare skull
                            v.co.x *= (sx_fit - 0.03 * t_low)
                            v.co.y = 0.042 + (v.co.y - 0.042) * (sy_fit - 0.03 * t_low)
                        else:
                            v.co.x *= sx_fit
                            v.co.y = 0.042 + (v.co.y - 0.042) * sy_fit
                    if is_hat_role:
                        # ONLY taper the upper crown well INSIDE the hat (z > 1.83) so hair seamlessly rises into the hat rim
                        # with ZERO bald scalp band between hat and hair from any angle!
                        for v in me.vertices:
                            if v.co.z > 1.83:
                                t_top = min(1.0, (v.co.z - 1.83) / 0.16)
                                v.co.z = 1.83 + (v.co.z - 1.83) * 0.44
                                shrink = 1.0 - 0.14 * t_top
                                v.co.x *= shrink
                                v.co.y = 0.042 + (v.co.y - 0.042) * shrink
            elif 110 <= n_v <= 122 and ymin < -0.23:
                # Center bangs (Part 16): full bangs on girl, tapered sculpted parted locks on men (no flat horizontal bar!)
                if hair_mode == "girl_ponytail":
                    keep = True
                    uv_mode = "hair"
                    do_subsurf = True
                elif hair_mode in ("boy_short", "male_parted", "male_casual"):
                    keep = True
                    uv_mode = "hair"
                    do_subsurf = True
                    for v in me.vertices:
                        # Arch center slightly higher to create a natural layered V-part fringe instead of a flat bar!
                        part_x = v.co.x - (0.035 if hair_mode == "male_parted" else (-0.035 if hair_mode == "male_casual" else 0.0))
                        arch = 0.026 * math.exp(-(part_x * part_x) / 0.0025)
                        v.co.z = 1.922 + (v.co.z - 1.922) * 0.56 + arch
                        v.co.y = -0.105 + (v.co.y + 0.105) * 0.88
                else:
                    keep = False
            elif 120 <= n_v <= 130 and ymin < -0.20 and zmin > 1.75:
                # Parted front side-bangs (Parts 23 & 76)
                do_subsurf = True
                if hair_mode in ("girl_ponytail", "female_bun", "female_shoulder"):
                    uv_mode = "hair"
                elif hair_mode == "boy_short":
                    uv_mode = "hair"
                    for v in me.vertices:
                        v.co.z = 1.865 + (v.co.z - 1.865) * 0.72
                        v.co.y *= 0.94
                elif hair_mode == "male_parted":
                    uv_mode = "hair"
                    is_left = (xmax > 0.05)
                    for v in me.vertices:
                        v.co.z = (1.865 if is_left else 1.895) + (v.co.z - 1.875) * (0.68 if is_left else 0.45)
                        v.co.y *= 0.93
                elif hair_mode == "male_casual":
                    uv_mode = "hair"
                    is_right = (xmin < -0.05)
                    for v in me.vertices:
                        v.co.z = (1.862 if is_right else 1.892) + (v.co.z - 1.875) * (0.72 if is_right else 0.48)
                        v.co.y *= 0.94
                else:
                    keep = False
            elif 120 <= n_v <= 130 and zmin < 1.62:
                # Cheek side-locks / sideburns (Parts 43 & 95) -> soft locks on women, neat short sideburns in front of ears on men!
                do_subsurf = True
                uv_mode = "hair"
                if hair_mode in ("girl_ponytail", "female_bun"):
                    keep = True
                elif hair_mode == "female_shoulder":
                    keep = True
                    for v in me.vertices:
                        if v.co.z < 1.70:
                            t = (1.70 - v.co.z) / 0.12
                            v.co.z -= 0.100 * t
                            v.co.x *= (1.0 + 0.06 * t)
                elif hair_mode in ("boy_short", "male_parted", "male_casual", "guard_cap"):
                    keep = True
                    # Trim neatly into crisp male sideburns right above mid-ear (z >= 1.675)!
                    for v in me.vertices:
                        if v.co.z < 1.74:
                            v.co.z = 1.74 + (v.co.z - 1.74) * 0.42
                        v.co.x *= 0.96
                else:
                    keep = False
            elif 295 <= n_v <= 320 and xmin > 0.0:
                do_subsurf = True
                if hair_mode == "girl_ponytail":
                    uv_mode = "hair"
                    cx = 0.5 * (xmin + xmax)
                    for v in me.vertices:
                        v.co.x -= cx
                        v.co.y += 0.03
                        v.co.z -= 0.02
                elif hair_mode == "female_bun":
                    uv_mode = "hair"
                    cx, cy, cz = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax), 0.5 * (zmin + zmax)
                    for v in me.vertices:
                        v.co.x = (v.co.x - cx) * 0.52
                        v.co.y = 0.285 + (v.co.y - cy) * 0.42
                        v.co.z = 1.635 + (v.co.z - cz) * 0.45
                else:
                    keep = False
            elif 70 <= n_v <= 80 and xmin > 0.05 and 0.18 < ymin < 0.205 and zmin > 1.80:
                if hair_mode == "girl_ponytail":
                    do_subsurf = True
                    uv_mode = "accent"
                    cx = 0.5 * (xmin + xmax)
                    for v in me.vertices:
                        v.co.x -= cx
                        v.co.y += 0.02
                        v.co.z -= 0.02
                elif hair_mode == "female_bun":
                    do_subsurf = True
                    uv_mode = "accent"
                    cx, cy, cz = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax), 0.5 * (zmin + zmax)
                    for v in me.vertices:
                        v.co.x = (v.co.x - cx) * 0.50
                        v.co.y = 0.258 + (v.co.y - cy) * 0.40
                        v.co.z = 1.635 + (v.co.z - cz) * 0.45
                else:
                    keep = False
            else:
                keep = False

        elif n_v > 340 and 1.20 < zmin < 1.26:
            keep = is_student
            uv_mode = "sophia"
            do_subsurf = is_student

        elif ymax < -0.08 and 1.23 < zmin < 1.36 and 75 <= n_v <= 105:
            # Red Scarf (红领巾) -> smooth subdivided cloth drape!
            keep = is_student
            uv_mode = "accent"
            do_subsurf = is_student

        elif n_v <= 12 and abs(xmax) < 0.12 and abs(xmin) < 0.12 and zmin > 1.30 and zmax < 1.44:
            keep = is_student
            uv_mode = "trim"

        elif 155 <= n_v <= 185 and 1.36 < zmin < 1.40:
            uv_mode = "shirt"
            weight_donor_parts.append(p)

        elif any(top_bone.startswith(pref) for pref in ("hand_", "thumb_", "index_", "middle_", "ring_", "pinky_")):
            uv_mode = "skin"

        elif top_bone in ("upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r"):
            # Always record Sophia's native artist-weighted arm parts as weight donors BEFORE deciding visibility!
            weight_donor_parts.append(p.copy())
            weight_donor_parts[-1].data = p.data.copy()
            bpy.context.scene.collection.objects.link(weight_donor_parts[-1])

            if is_student:
                # Students keep sporty tracksuit layered sleeves!
                uv_mode = "primary"
            else:
                # Modern adults & Ming scholars replace Sophia's layered bell-sleeves with continuous tailored / Pipa sleeves!
                keep = False

        elif n_v > 420 and 0.14 < zmin < 0.20 and 0.84 < zmax < 0.90:
            # Full-length artist-weighted Trousers ("统一都是裤子")!
            uv_mode = "pants"
            inf = cfg.get("trouser_inflate", 0.017)
            for v in me.vertices:
                ankle_boost = 1.36 if v.co.z < 0.45 else 1.0
                n_xy = Vector((v.normal.x, v.normal.y, 0.0))
                if n_xy.length > 1e-4:
                    n_xy.normalize()
                    v.co.x += n_xy.x * inf * ankle_boost
                    v.co.y += n_xy.y * inf * ankle_boost
            weight_donor_parts.append(p)

        elif top_bone in ("foot_l", "foot_r", "ball_l", "ball_r", "ball_leaf_l", "ball_leaf_r"):
            # CRITICAL FIX: ONLY drop the rear sneaker heel pull-loop (100<=n_v<=125, zmax>0.24),
            # KEEP all flush '+' side inserts (n_v=4..45) colored "shoe" so dress shoes & Ming Zao boots have ZERO side holes!
            if not cfg.get("keep_sneaker_pulltab", True) and 100 <= n_v <= 125 and zmax > 0.24:
                keep = False
            else:
                if zmin < 0.01 and n_v > 300:
                    uv_mode = "sole"
                else:
                    uv_mode = "sophia" if (is_student and n_v > 100) else ("trim" if is_student else "shoe")
                if not is_student:
                    ax = 0.188 if xmax > 0.0 else -0.188
                    ay = -0.055
                    for v in me.vertices:
                        v.co.x = ax + (v.co.x - ax) * 0.74
                        v.co.y = ay + (v.co.y - ay) * 0.80
                        v.co.z = max(0.0, v.co.z * 0.78)

        else:
            uv_mode = "primary"
            weight_donor_parts.append(p)

        if not keep:
            bpy.data.objects.remove(p, do_unlink=True)
            continue

        me.update()
        if do_subsurf:
            apply_subsurf_smooth(p, levels=1)
        if uv_mode == "sophia":
            scale_existing_uvs_to_sophia_band(p)
        else:
            box_map_obj_to_swatch(p, uv_mode)
        kept_parts.append(p)

    return arm, kept_parts, weight_donor_parts, base_img


# ---------------------------------------------------------------------------
# Weight Transfer, Proportion Scaling & Single-Mesh Consolidation
# ---------------------------------------------------------------------------
def transfer_weights_and_join(arm, kept_parts, weight_donor_parts, body_overlays, rigid_props, cfg):
    bpy.ops.object.select_all(action='DESELECT')
    donor_copies = []
    for dp in weight_donor_parts:
        cp = dp.copy()
        cp.data = dp.data.copy()
        bpy.context.scene.collection.objects.link(cp)
        donor_copies.append(cp)
    # Clean up any standalone temporary arm donor objects that weren't in kept_parts
    kept_set = set(kept_parts)
    for dp in weight_donor_parts:
        if dp not in kept_set and dp.name in bpy.data.objects:
            bpy.data.objects.remove(dp, do_unlink=True)

    for cp in donor_copies:
        cp.select_set(True)
    bpy.context.view_layer.objects.active = donor_copies[0]
    if len(donor_copies) > 1:
        bpy.ops.object.join()
    donor_obj = bpy.context.view_layer.objects.active
    donor_obj.name = "_WeightDonor"

    for ov in body_overlays:
        for vg in donor_obj.vertex_groups:
            if vg.name not in ov.vertex_groups:
                ov.vertex_groups.new(name=vg.name)
        bpy.ops.object.select_all(action='DESELECT')
        ov.select_set(True)
        bpy.context.view_layer.objects.active = ov
        dt = ov.modifiers.new(name="DT", type='DATA_TRANSFER')
        dt.object = donor_obj
        dt.use_vert_data = True
        dt.data_types_verts = {'VGROUP_WEIGHTS'}
        dt.vert_mapping = 'POLYINTERP_NEAREST'
        bpy.ops.object.datalayout_transfer(modifier=dt.name)
        bpy.ops.object.modifier_apply(modifier=dt.name)

    bpy.data.objects.remove(donor_obj, do_unlink=True)

    all_meshes = kept_parts + body_overlays + rigid_props
    for m in all_meshes:
        for mod in list(m.modifiers):
            if mod.type == 'ARMATURE':
                m.modifiers.remove(mod)

    bpy.ops.object.select_all(action='DESELECT')
    for m in all_meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = kept_parts[0]
    if len(all_meshes) > 1:
        bpy.ops.object.join()
    final_mesh = bpy.context.view_layer.objects.active
    final_mesh.name = "CharacterBody"
    final_mesh.data.name = "CharacterBodyMesh"

    head_ratio = cfg.get("head_ratio", 1.0)
    if abs(head_ratio - 1.0) > 1e-3:
        pivot = Vector((0.0, -0.011, 1.464))
        head_vgs = {vg.index for vg in final_mesh.vertex_groups if vg.name in ("head", "head_leaf")}
        for v in final_mesh.data.vertices:
            hw = sum(g.weight for g in v.groups if g.group in head_vgs)
            if hw > 0.01:
                w = min(1.0, hw)
                v.co = v.co.lerp(pivot + (v.co - pivot) * head_ratio, w)

    ref_h = 1.464 + (1.950 - 1.464) * head_ratio
    scale_s = cfg["height"] / ref_h

    min_z = min(v.co.z for v in final_mesh.data.vertices)
    for v in final_mesh.data.vertices:
        v.co = Vector((v.co.x * scale_s, v.co.y * scale_s, (v.co.z - min_z) * scale_s))

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for eb in arm.data.edit_bones:
        old_roll = eb.roll
        eb.head = Vector((eb.head.x * scale_s, eb.head.y * scale_s, (eb.head.z - min_z) * scale_s))
        eb.tail = Vector((eb.tail.x * scale_s, eb.tail.y * scale_s, (eb.tail.z - min_z) * scale_s))
        eb.roll = old_roll
    bpy.ops.object.mode_set(mode='OBJECT')

    final_mesh.parent = arm
    arm_mod = final_mesh.modifiers.new(name="Armature", type='ARMATURE')
    arm_mod.object = arm

    bpy.ops.object.select_all(action='DESELECT')
    final_mesh.select_set(True)
    bpy.context.view_layer.objects.active = final_mesh
    if final_mesh.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for poly in final_mesh.data.polygons:
        poly.use_smooth = True
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)

    final_mesh.data.validate(verbose=False)
    final_mesh.data.update()
    return final_mesh, scale_s


# ---------------------------------------------------------------------------
# Soft Bright Cycles AO Bake + Single glTF Principled Material
# ---------------------------------------------------------------------------
def bake_soft_cycles_ao_and_material(role, final_mesh, atlas_img):
    me = final_mesh.data
    if "UVMap_AO" in me.uv_layers:
        me.uv_layers.remove(me.uv_layers["UVMap_AO"])
    ao_uv = me.uv_layers.new(name="UVMap_AO")
    me.uv_layers.active = ao_uv

    bpy.ops.object.select_all(action='DESELECT')
    final_mesh.select_set(True)
    bpy.context.view_layer.objects.active = final_mesh
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.014)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers.active_index = 0

    ao_img = bpy.data.images.new(f"Char_{role}_ao", width=256, height=256, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'

    mat = bpy.data.materials.new(name=f"Mat_{role}")
    mat.use_nodes = True
    me.materials.clear()
    me.materials.append(mat)

    nt = mat.node_tree
    nt.nodes.clear()
    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.87
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.11
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])

    uv0_node = nt.nodes.new("ShaderNodeUVMap")
    uv0_node.uv_map = "UVMap"
    tex_col = nt.nodes.new("ShaderNodeTexImage")
    tex_col.image = atlas_img
    nt.links.new(uv0_node.outputs["UV"], tex_col.inputs["Vector"])
    nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

    uv1_node = nt.nodes.new("ShaderNodeUVMap")
    uv1_node.uv_map = "UVMap_AO"
    tex_ao = nt.nodes.new("ShaderNodeTexImage")
    tex_ao.image = ao_img
    nt.links.new(uv1_node.outputs["UV"], tex_ao.inputs["Vector"])

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    world = bpy.data.worlds.new(f"AO_World_{role}")
    world.use_nodes = True
    world.light_settings.distance = 0.50
    scene.world = world

    for n in nt.nodes:
        n.select = False
    tex_ao.select = True
    nt.nodes.active = tex_ao

    bpy.ops.object.select_all(action='DESELECT')
    final_mesh.select_set(True)
    bpy.context.view_layer.objects.active = final_mesh
    bpy.ops.object.bake(type='AO', margin=3)

    px = np.empty(256 * 256 * 4, dtype=np.float32)
    ao_img.pixels.foreach_get(px)
    px = px.reshape((-1, 4))
    lifted = np.clip(0.84 + 0.16 * px[:, 0], 0.84, 1.0)
    px[:, 0] = lifted
    px[:, 1] = lifted
    px[:, 2] = lifted
    px[:, 3] = 1.0
    ao_img.pixels.foreach_set(px.reshape(-1))
    ao_img.pack()

    gltf_grp = bpy.data.node_groups.get("glTF Material Output")
    if gltf_grp is None:
        gltf_grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        gltf_grp.interface.new_socket(name="Occlusion", in_out='INPUT', socket_type='NodeSocketFloat')
    gltf_node = nt.nodes.new("ShaderNodeGroup")
    gltf_node.node_tree = gltf_grp
    nt.links.new(tex_ao.outputs["Color"], gltf_node.inputs["Occlusion"])


# ---------------------------------------------------------------------------
# Real CC0 Animation Importer & Campus Clip Assembler (All 12 Clips!)
# ---------------------------------------------------------------------------
_RAW_ANIM_CACHE = {}
_FINGER_PREFIXES = ("thumb_", "index_", "middle_", "ring_", "pinky_")


def _load_cc0_action_data(glb_filename):
    if glb_filename in _RAW_ANIM_CACHE:
        return _RAW_ANIM_CACHE[glb_filename]

    p = os.path.join(ANIM_DIR, glb_filename)
    before_objs = set(bpy.data.objects)
    before_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=p)
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_acts = [a for a in bpy.data.actions if a not in before_acts]

    serialized = {"frame_end": 30.0, "curves": []}
    if new_acts:
        act = new_acts[0]
        serialized["frame_end"] = float(act.frame_range[1])
        for fc in act.fcurves:
            if not fc.data_path.startswith('pose.bones["'):
                continue
            pts = [(float(kp.co.x), float(kp.co.y)) for kp in fc.keyframe_points]
            serialized["curves"].append((fc.data_path, int(fc.array_index), pts))

    for o in new_objs:
        if o and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)
    for a in new_acts:
        if a and a.name in bpy.data.actions:
            bpy.data.actions.remove(a)

    _RAW_ANIM_CACHE[glb_filename] = serialized
    return serialized


def _build_action_from_data(act_name, data, scale_s, pelvis_z_offset=0.0, bone_filter=None):
    act = bpy.data.actions.new(name=act_name)
    act.use_fake_user = True
    end_f = max(1.0, float(data["frame_end"]))
    for data_path, arr_idx, pts in data["curves"]:
        if not pts or data_path.endswith(".scale"):
            continue
        bname = data_path.split('"')[1]
        if "leaf" in bname:
            continue
        is_loc = data_path.endswith(".location")
        if is_loc and bname != "pelvis":
            continue
        if bone_filter is not None and not bone_filter(bname, data_path):
            continue

        is_finger = any(bname.startswith(fp) for fp in _FINGER_PREFIXES)
        if is_finger and len(pts) > 2:
            mid_val = pts[len(pts) // 2][1]
            use_pts = [(0.0, mid_val), (end_f, mid_val)]
        else:
            use_pts = pts

        fc = act.fcurves.new(data_path=data_path, index=arr_idx)
        fc.keyframe_points.add(len(use_pts))
        for i, (fx, fy) in enumerate(use_pts):
            val = fy * scale_s if is_loc else fy
            if is_loc and bname == "pelvis" and arr_idx == 1 and abs(pelvis_z_offset) > 1e-4:
                val += pelvis_z_offset
            kp = fc.keyframe_points[i]
            kp.co = (fx, val)
            kp.interpolation = 'LINEAR'
        fc.update()
    return act


def attach_12_cc0_animations(role, cfg, arm, scale_s):
    is_female = cfg["gender"] == "f"
    is_formal = role in ("modern_teacher_m", "modern_guard", "ming_teacher", "ming_student")

    idle_file = "idle-a.glb" if role in ("modern_student_m", "modern_student_f") else "idle-subtle.glb"
    walk_file = "walk-female.glb" if is_female else ("walk-formal.glb" if is_formal else "walk-relaxed.glb")
    jog_file = "run-female.glb" if is_female else "jog.glb"

    target_seat_h = 0.425
    sit_dz = target_seat_h - (0.436 * scale_s)

    clip_sources = {
        "Idle":         (idle_file, 0.0),
        "Walk":         (walk_file, 0.0),
        "Jog":          (jog_file, 0.0),
        "Sit":          ("sitting-idle.glb", sit_dz),
        "Lecture":      ("idle-talking.glb", 0.0),
        "Talk":         ("idle-listening.glb" if is_female else "idle-talking.glb", 0.0),
        "Bow":          ("bow.glb", 0.0),
        "Wave":         ("greeting.glb", 0.0),
        "RaiseHand":    ("help-one-arm.glb", 0.0),
        "Calisthenics": ("jumping-jacks.glb", 0.0),
    }

    actions = {}
    for clip_name, (src_glb, p_dz) in clip_sources.items():
        raw = _load_cc0_action_data(src_glb)
        actions[clip_name] = _build_action_from_data(clip_name, raw, scale_s, pelvis_z_offset=p_dz)

    sit_raw = _load_cc0_action_data("sitting-idle.glb")
    raise_raw = _load_cc0_action_data("help-one-arm.glb")
    right_arm_bones = {
        "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
        "thumb_01_r", "thumb_02_r", "thumb_03_r",
        "index_01_r", "index_02_r", "index_03_r",
        "middle_01_r", "middle_02_r", "middle_03_r",
        "ring_01_r", "ring_02_r", "ring_03_r",
        "pinky_01_r", "pinky_02_r", "pinky_03_r",
    }
    act_srh = _build_action_from_data(
        "SitRaiseHand", sit_raw, scale_s, pelvis_z_offset=sit_dz,
        bone_filter=lambda b, _dp: b not in right_arm_bones,
    )
    for data_path, arr_idx, pts in raise_raw["curves"]:
        if not pts or data_path.endswith(".scale") or data_path.endswith(".location"):
            continue
        bname = data_path.split('"')[1]
        if bname not in right_arm_bones or "leaf" in bname:
            continue
        is_finger = any(bname.startswith(fp) for fp in _FINGER_PREFIXES)
        use_pts = [(0.0, pts[len(pts) // 2][1]), (max(1.0, float(raise_raw["frame_end"])), pts[len(pts) // 2][1])] if (is_finger and len(pts) > 2) else pts
        fc = act_srh.fcurves.new(data_path=data_path, index=arr_idx)
        fc.keyframe_points.add(len(use_pts))
        for i, (fx, fy) in enumerate(use_pts):
            kp = fc.keyframe_points[i]
            kp.co = (fx, fy)
            kp.interpolation = 'LINEAR'
        fc.update()
    actions["SitRaiseHand"] = act_srh

    walk_raw = _load_cc0_action_data(walk_file)
    torch_raw = _load_cc0_action_data("idle-torch.glb")
    walk_end = walk_raw["frame_end"]
    act_umb = _build_action_from_data(
        "UmbrellaWalk", walk_raw, scale_s,
        bone_filter=lambda b, _dp: b not in right_arm_bones,
    )
    for data_path, arr_idx, pts in torch_raw["curves"]:
        bname = data_path.split('"')[1]
        if bname not in right_arm_bones or data_path.endswith(".location") or data_path.endswith(".scale") or "leaf" in bname or not pts:
            continue
        hold_val = pts[len(pts) // 2][1]
        fc = act_umb.fcurves.new(data_path=data_path, index=arr_idx)
        fc.keyframe_points.add(2)
        fc.keyframe_points[0].co = (0.0, hold_val)
        fc.keyframe_points[0].interpolation = 'LINEAR'
        fc.keyframe_points[1].co = (walk_end, hold_val)
        fc.keyframe_points[1].interpolation = 'LINEAR'
        fc.update()
    actions["UmbrellaWalk"] = act_umb

    if not arm.animation_data:
        arm.animation_data_create()
    arm.animation_data.action = None
    for tr in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(tr)

    ordered_names = [
        "Idle", "Walk", "Jog", "Sit", "Lecture", "Bow",
        "Wave", "RaiseHand", "SitRaiseHand", "Calisthenics", "Talk", "UmbrellaWalk",
    ]
    for cname in ordered_names:
        act = actions[cname]
        tr = arm.animation_data.nla_tracks.new()
        tr.name = cname
        end_fr = max(1.0, act.frame_range[1])
        strip = tr.strips.new(cname, 0, act)
        strip.name = cname
        strip.action_frame_start = 0.0
        strip.action_frame_end = end_fr


# ---------------------------------------------------------------------------
# Single Character Build Entrypoint
# ---------------------------------------------------------------------------
def build_single_character(role, out_glb_path, _custom_tex_dir=None):
    cfg = ROLE_CONFIGS[role]
    arm, kept_parts, weight_donors, base_img = customize_sophia_base(role, cfg)
    atlas_img = build_role_atlas_image(role, cfg, base_img)
    body_overlays, rigid_props = build_role_garment_and_props(role, cfg)

    final_mesh, scale_s = transfer_weights_and_join(
        arm, kept_parts, weight_donors, body_overlays, rigid_props, cfg
    )

    bake_soft_cycles_ao_and_material(role, final_mesh, atlas_img)
    attach_12_cc0_animations(role, cfg, arm, scale_s)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb_path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_glb_path),
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_all_influences=False,
        export_morph=False,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips_merged_animation_name='Idle',
        export_force_sampling=True,
        export_frame_step=3,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=False,
        export_image_format='AUTO',
    )
    final_tris = sum(len(p.vertices) - 2 for p in final_mesh.data.polygons)
    kb = os.path.getsize(out_glb_path) / 1024.0
    print(f"[BLENDER CHAR OK] char_{role}.glb | tris={final_tris} | raw={kb:.1f} KB | 1024px HD + 12 CC0 Clips")


# ---------------------------------------------------------------------------
# Studio Multi-Angle Cycles Inspection Sheet Renderer
# ---------------------------------------------------------------------------
def _setup_studio_scene(res_x=1920, res_y=840, samples=26):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.view_settings.view_transform = 'Standard'

    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.76, 0.80, 0.85, 1.0)
        bg.inputs[1].default_value = 0.88
    scene.world = world

    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=18.0)
    f_me = bpy.data.meshes.new("Floor")
    bm.to_mesh(f_me)
    bm.free()
    f_ob = bpy.data.objects.new("Floor", f_me)
    f_mat = bpy.data.materials.new("FloorMat")
    f_mat.use_nodes = True
    f_bsdf = next(n for n in f_mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    f_bsdf.inputs["Base Color"].default_value = (0.79, 0.82, 0.86, 1.0)
    f_bsdf.inputs["Roughness"].default_value = 0.88
    f_me.materials.append(f_mat)
    scene.collection.objects.link(f_ob)

    key_d = bpy.data.lights.new("Key", type='SUN')
    key_d.energy = 1.65
    key_d.angle = math.radians(15.0)
    key = bpy.data.objects.new("Key", key_d)
    scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(54.0), math.radians(10.0), math.radians(24.0))

    fill_d = bpy.data.lights.new("Fill", type='SUN')
    fill_d.energy = 0.62
    fill_d.angle = math.radians(28.0)
    fill = bpy.data.objects.new("Fill", fill_d)
    scene.collection.objects.link(fill)
    fill.rotation_euler = (math.radians(65.0), math.radians(-12.0), math.radians(-38.0))
    return scene


def _place_glb_in_studio(glb_path, loc, rot_z=0.0, anim_name="Idle", anim_frame=12):
    before_objs = set(bpy.data.objects)
    before_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(glb_path))
    added = [o for o in bpy.data.objects if o not in before_objs]
    new_acts = [a for a in bpy.data.actions if a not in before_acts]

    roots = [o for o in added if o.parent is None]
    arm = next((o for o in added if o.type == 'ARMATURE'), None)
    for r in roots:
        r.location = Vector(loc)
        r.rotation_mode = 'XYZ'
        r.rotation_euler = (0.0, 0.0, rot_z)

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

    if arm:
        if not arm.animation_data:
            arm.animation_data_create()
        for tr in arm.animation_data.nla_tracks:
            tr.mute = True
        low = anim_name.lower()
        chosen = next((a for a in new_acts if a.name.split('.')[0].lower() == low), None)
        if chosen is None:
            chosen = next((a for a in new_acts if low in a.name.lower()), None)
        if chosen is not None:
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


def _aim_camera(scene, loc, target, lens=50.0):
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

    scene = _setup_studio_scene(res_x=1920, res_y=840, samples=26)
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

    scene = _setup_studio_scene(res_x=1600, res_y=880, samples=28)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_teacher.glb"), (-1.45, 0.0, 0.0), rot_z=0.18, anim_name="Idle", anim_frame=10)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_teacher.glb"), (-0.48, 0.20, 0.0), rot_z=2.62, anim_name="Idle", anim_frame=10)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_student.glb"), ( 0.48, 0.0, 0.0), rot_z=-0.18, anim_name="Idle", anim_frame=10)
    _place_glb_in_studio(os.path.join(out_dir, "char_ming_student.glb"), ( 1.45, 0.20, 0.0), rot_z=-2.62, anim_name="Idle", anim_frame=10)
    _aim_camera(scene, (0.0, -5.6, 1.18), (0.0, 0.0, 0.96), lens=46.0)
    scene.render.filepath = os.path.abspath(os.path.join(preview_dir, "ming_characters.png"))
    bpy.ops.render.render(write_still=True)

    scene = _setup_studio_scene(res_x=1920, res_y=1040, samples=30)
    row1 = ["modern_student_m", "modern_student_f", "modern_teacher_m", "modern_teacher_f", "modern_guard"]
    row2 = ["modern_parent_m", "modern_parent_f", "ming_teacher", "ming_student"]
    for idx, r in enumerate(row1):
        h = ROLE_CONFIGS[r]["height"]
        x = (idx - 2.0) * 0.72
        _place_glb_in_studio(os.path.join(out_dir, f"char_{r}.glb"), (x, 0.45, 1.92 - h), rot_z=0.12, anim_name="Idle", anim_frame=10)
    for idx, r in enumerate(row2):
        h = ROLE_CONFIGS[r]["height"]
        x = (idx - 1.5) * 0.82
        _place_glb_in_studio(os.path.join(out_dir, f"char_{r}.glb"), (x, -0.35, 1.04 - h), rot_z=-0.12, anim_name="Idle", anim_frame=10)
    _aim_camera(scene, (0.0, -4.45, 1.38), (0.0, 0.0, 1.30), lens=50.0)
    scene.render.filepath = os.path.abspath(os.path.join(preview_dir, "characters_closeup.png"))
    bpy.ops.render.render(write_still=True)

    scene = _setup_studio_scene(res_x=1920, res_y=840, samples=26)
    pose_specs = [
        ("modern_student_m", "Walk",         10, -2.40, 0.55),
        ("modern_student_f", "Sit",          16, -1.45, 0.65),
        ("modern_parent_f",  "Wave",         36, -0.48, 0.16),
        ("ming_student",     "Bow",          36,  0.48, 0.42),
        ("modern_student_m", "Calisthenics",  8,  1.45, 0.16),
        ("modern_teacher_f", "RaiseHand",    30,  2.40, 0.18),
    ]
    for role, clip, fr, x, rz in pose_specs:
        _place_glb_in_studio(os.path.join(out_dir, f"char_{role}.glb"), (x, 0.0, 0.0), rot_z=rz, anim_name=clip, anim_frame=fr)
    _aim_camera(scene, (0.0, -7.0, 1.12), (0.0, 0.0, 0.90), lens=44.0)
    scene.render.filepath = os.path.abspath(os.path.join(preview_dir, "characters_poses.png"))
    bpy.ops.render.render(write_still=True)
    print(f"[BLENDER PREVIEW OK] Rendered 4 HD studio inspection sheets into {preview_dir}")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--custom-tex", required=False, default="")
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
