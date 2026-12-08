"""
Offline 512px Texture Downscaler & Color Calibrator (Headless Blender 4.2 + NumPy)
- Preserves raw 1K source copies in .cache/pbr_raw/ for idempotent re-runs
- Downscales all public/textures/pbr/<slot>/*.jpg to 512x512 JPEG (quality 80)
- Performs offline pixel-level color grading directly onto diff.jpg so glTF/Three.js
  never depends on unsupported Blender Hue/Saturation nodes:
    * roof_tile/diff.jpg -> Authentic Suzhou cool blue-grey Daiwa (青黑黛瓦, zero red terracotta)
    * slate/diff.jpg     -> Calm Jinshan granite / Suzhou bluestone
    * plaster/diff.jpg   -> Warm Suzhou lime plaster white
    * paving/diff.jpg    -> Cool-neutral Suzhou courtyard bluestone
"""

import argparse
import os
import shutil
import sys
import bpy
import numpy as np


TARGET_SIZE = 512


def desaturate_and_grade(rgb, sat=1.0, mult=(1.0, 1.0, 1.0), lift=(0.0, 0.0, 0.0), gamma=1.0):
    """Apply sRGB-space saturation, gamma, gain, and lift cleanly."""
    arr = np.clip(rgb, 0.0, 1.0)
    if abs(gamma - 1.0) > 1e-4:
        arr = np.power(np.maximum(arr, 1e-5), gamma)
    if sat < 0.999:
        lum = (0.2126 * arr[..., 0] + 0.7152 * arr[..., 1] + 0.0722 * arr[..., 2])[..., None]
        arr = lum * (1.0 - sat) + arr * sat
    arr = arr * np.array(mult, dtype=np.float32) + np.array(lift, dtype=np.float32)
    return np.clip(arr, 0.0, 1.0)


def process_one_image(src_path, dst_path, slot, map_kind):
    img = bpy.data.images.load(os.path.abspath(src_path), check_existing=False)
    is_color = (map_kind == "diff")
    img.colorspace_settings.name = 'sRGB' if is_color else 'Non-Color'

    w, h = img.size[0], img.size[1]
    if w != TARGET_SIZE or h != TARGET_SIZE:
        img.scale(TARGET_SIZE, TARGET_SIZE)

    if is_color and slot in ("roof_tile", "slate", "plaster", "paving", "stone", "bark", "grass"):
        px = np.empty(TARGET_SIZE * TARGET_SIZE * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        rgba = px.reshape((TARGET_SIZE, TARGET_SIZE, 4))
        rgb = rgba[..., :3]

        if slot == "roof_tile":
            # Authentic Suzhou cool dark blue-grey Daiwa (苏式青黑黛瓦)
            # Completely eliminates terracotta red hue from source clay tiles
            rgb = desaturate_and_grade(
                rgb,
                sat=0.06,
                gamma=1.18,
                mult=(0.44, 0.47, 0.53),
                lift=(0.03, 0.035, 0.045),
            )
        elif slot == "slate":
            # Calm Jinshan granite / Suzhou bluestone step texture
            rgb = desaturate_and_grade(
                rgb,
                sat=0.22,
                gamma=0.96,
                mult=(0.94, 0.93, 0.90),
                lift=(0.04, 0.04, 0.035),
            )
        elif slot == "plaster":
            # Clean Suzhou white-warm lime wall
            rgb = desaturate_and_grade(
                rgb,
                sat=0.35,
                gamma=0.92,
                mult=(0.96, 0.94, 0.90),
                lift=(0.05, 0.045, 0.035),
            )
        elif slot == "paving":
            # Suzhou courtyard bluestone paving
            rgb = desaturate_and_grade(
                rgb,
                sat=0.28,
                gamma=0.98,
                mult=(0.88, 0.91, 0.94),
                lift=(0.03, 0.035, 0.04),
            )
        elif slot == "stone":
            rgb = desaturate_and_grade(
                rgb,
                sat=0.25,
                gamma=0.98,
                mult=(0.92, 0.91, 0.88),
                lift=(0.03, 0.03, 0.025),
            )
        elif slot == "bark":
            rgb = desaturate_and_grade(
                rgb,
                sat=0.55,
                gamma=1.02,
                mult=(0.86, 0.78, 0.68),
                lift=(0.02, 0.015, 0.01),
            )
        elif slot == "grass":
            rgb = desaturate_and_grade(
                rgb,
                sat=0.78,
                gamma=1.0,
                mult=(0.88, 0.96, 0.78),
            )

        rgba[..., :3] = rgb
        img.pixels.foreach_set(rgba.reshape(-1))

    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.quality = 80 if map_kind != "nor_gl" else 84
    if not is_color:
        # Preserve raw linear data for normal/rough/ao maps without view transform distortion
        scene.view_settings.view_transform = 'Raw'
        scene.view_settings.look = 'None'
    else:
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'

    img.save_render(os.path.abspath(dst_path), scene=scene)
    bpy.data.images.remove(img)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--pbr-dir", required=True)
    parser.add_argument("--raw-cache", required=True)
    args = parser.parse_args(argv)

    pbr_dir = os.path.abspath(args.pbr_dir)
    raw_cache = os.path.abspath(args.raw_cache)
    os.makedirs(raw_cache, exist_ok=True)

    total_bytes = 0
    count = 0

    for slot in sorted(os.listdir(pbr_dir)):
        slot_dir = os.path.join(pbr_dir, slot)
        if not os.path.isdir(slot_dir):
            continue
        raw_slot_dir = os.path.join(raw_cache, slot)
        os.makedirs(raw_slot_dir, exist_ok=True)

        for fname in ("diff.jpg", "nor_gl.jpg", "rough.jpg", "ao.jpg"):
            dst_path = os.path.join(slot_dir, fname)
            if not os.path.exists(dst_path):
                continue
            raw_path = os.path.join(raw_slot_dir, fname)
            if not os.path.exists(raw_path):
                shutil.copy2(dst_path, raw_path)

            map_kind = os.path.splitext(fname)[0]
            process_one_image(raw_path, dst_path, slot, map_kind)
            total_bytes += os.path.getsize(dst_path)
            count += 1

    print(f"[TEXTURE PROCESS OK] {count} maps -> 512px graded JPEG, total {(total_bytes / 1024 / 1024):.2f} MB")


if __name__ == "__main__":
    main()
