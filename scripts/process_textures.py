"""
Offline Texture Optimizer, ORM Channel Packer, WebP Converter & HDRI Downscaler
(Headless Blender 4.2 + NumPy)
- Preserves raw source backups in .cache/pbr_raw/, .cache/custom_raw/, .cache/hdri_raw/
- Converts all 9 PBR slots into 512px WebP:
    * diff.webp   (sRGB color-graded for authentic Suzhou Daiwa / granite / plaster)
    * nor_gl.webp (linear tangent-space normal map)
    * orm.webp    (packed linear R=AmbientOcclusion, G=Roughness, B=Metalness -> cuts 18 HTTP requests & 50% VRAM!)
- Converts runtime custom PNGs (ginkgo_frond + face portraits) into crisp RGBA WebP and prunes build-only scratch PNGs from public/
- Downscales 1K HDRIs (3.93 MB) to 512x256 Radiance HDR (~0.98 MB) for PMREM IBL reflections
"""

import argparse
import os
import shutil
import sys
import bpy
import numpy as np


TARGET_SIZE = 512
RUNTIME_CUSTOM_STEMS = {
    "ginkgo_frond",
    "face_modern_teacher_m",
    "face_modern_teacher_f",
    "face_modern_girl",
    "face_modern_parent_m",
    "face_modern_parent_f",
}


def desaturate_and_grade(rgb, sat=1.0, mult=(1.0, 1.0, 1.0), lift=(0.0, 0.0, 0.0), gamma=1.0):
    arr = np.clip(rgb, 0.0, 1.0)
    if abs(gamma - 1.0) > 1e-4:
        arr = np.power(np.maximum(arr, 1e-5), gamma)
    if sat < 0.999:
        lum = (0.2126 * arr[..., 0] + 0.7152 * arr[..., 1] + 0.0722 * arr[..., 2])[..., None]
        arr = lum * (1.0 - sat) + arr * sat
    arr = arr * np.array(mult, dtype=np.float32) + np.array(lift, dtype=np.float32)
    return np.clip(arr, 0.0, 1.0)


def load_scaled_rgba(src_path, is_color, width=TARGET_SIZE, height=TARGET_SIZE):
    img = bpy.data.images.load(os.path.abspath(src_path), check_existing=False)
    img.colorspace_settings.name = 'sRGB' if is_color else 'Non-Color'
    if img.size[0] != width or img.size[1] != height:
        img.scale(width, height)
    px = np.empty(width * height * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape((height, width, 4))


def save_webp(dst_path, rgba, is_color=True, has_alpha=False, quality=80):
    h, w, _ = rgba.shape
    img = bpy.data.images.new("tmp_out", width=w, height=h, alpha=has_alpha)
    img.colorspace_settings.name = 'sRGB' if is_color else 'Non-Color'
    img.pixels.foreach_set(rgba.reshape(-1))

    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA' if has_alpha else 'RGB'
    scene.render.image_settings.quality = quality
    scene.view_settings.view_transform = 'Standard' if is_color else 'Raw'
    scene.view_settings.look = 'None'

    img.save_render(os.path.abspath(dst_path), scene=scene)
    bpy.data.images.remove(img)


def grade_slot_diffuse(rgb, slot):
    if slot == "roof_tile":
        return desaturate_and_grade(rgb, sat=0.06, gamma=1.18, mult=(0.44, 0.47, 0.53), lift=(0.03, 0.035, 0.045))
    if slot == "slate":
        return desaturate_and_grade(rgb, sat=0.22, gamma=0.96, mult=(0.94, 0.93, 0.90), lift=(0.04, 0.04, 0.035))
    if slot == "plaster":
        return desaturate_and_grade(rgb, sat=0.35, gamma=0.92, mult=(0.96, 0.94, 0.90), lift=(0.05, 0.045, 0.035))
    if slot == "paving":
        return desaturate_and_grade(rgb, sat=0.28, gamma=0.98, mult=(0.88, 0.91, 0.94), lift=(0.03, 0.035, 0.04))
    if slot == "stone":
        return desaturate_and_grade(rgb, sat=0.25, gamma=0.98, mult=(0.92, 0.91, 0.88), lift=(0.03, 0.03, 0.025))
    if slot == "bark":
        return desaturate_and_grade(rgb, sat=0.55, gamma=1.02, mult=(0.86, 0.78, 0.68), lift=(0.02, 0.015, 0.01))
    if slot == "grass":
        return desaturate_and_grade(rgb, sat=0.78, gamma=1.0, mult=(0.88, 0.96, 0.78))
    return rgb


def process_pbr_slots(pbr_dir, raw_cache):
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
            live_jpg = os.path.join(slot_dir, fname)
            raw_jpg = os.path.join(raw_slot_dir, fname)
            if os.path.exists(live_jpg) and not os.path.exists(raw_jpg):
                shutil.copy2(live_jpg, raw_jpg)

        diff_raw = os.path.join(raw_slot_dir, "diff.jpg")
        nor_raw = os.path.join(raw_slot_dir, "nor_gl.jpg")
        rough_raw = os.path.join(raw_slot_dir, "rough.jpg")
        ao_raw = os.path.join(raw_slot_dir, "ao.jpg")

        if os.path.exists(diff_raw):
            rgba = load_scaled_rgba(diff_raw, is_color=True)
            rgba[..., :3] = grade_slot_diffuse(rgba[..., :3], slot)
            out_p = os.path.join(slot_dir, "diff.webp")
            save_webp(out_p, rgba, is_color=True, has_alpha=False, quality=80)
            total_bytes += os.path.getsize(out_p)
            count += 1

        if os.path.exists(nor_raw):
            rgba_n = load_scaled_rgba(nor_raw, is_color=False)
            out_n = os.path.join(slot_dir, "nor_gl.webp")
            save_webp(out_n, rgba_n, is_color=False, has_alpha=False, quality=84)
            total_bytes += os.path.getsize(out_n)
            count += 1

        if os.path.exists(rough_raw) or os.path.exists(ao_raw):
            ao_ch = load_scaled_rgba(ao_raw, is_color=False)[..., 0] if os.path.exists(ao_raw) else np.ones((TARGET_SIZE, TARGET_SIZE), dtype=np.float32)
            rg_ch = load_scaled_rgba(rough_raw, is_color=False)[..., 0] if os.path.exists(rough_raw) else np.full((TARGET_SIZE, TARGET_SIZE), 0.85, dtype=np.float32)
            orm = np.ones((TARGET_SIZE, TARGET_SIZE, 4), dtype=np.float32)
            orm[..., 0] = ao_ch
            orm[..., 1] = rg_ch
            orm[..., 2] = 0.04
            out_orm = os.path.join(slot_dir, "orm.webp")
            save_webp(out_orm, orm, is_color=False, has_alpha=False, quality=78)
            total_bytes += os.path.getsize(out_orm)
            count += 1

        # Remove legacy uncompressed .jpg files from public/textures/pbr/<slot>
        for fname in ("diff.jpg", "nor_gl.jpg", "rough.jpg", "ao.jpg"):
            live_jpg = os.path.join(slot_dir, fname)
            if os.path.exists(live_jpg):
                os.remove(live_jpg)

    return count, total_bytes


def process_custom_textures(custom_dir, custom_cache):
    os.makedirs(custom_cache, exist_ok=True)
    total_bytes = 0
    count = 0

    for fname in sorted(os.listdir(custom_dir)):
        if not fname.endswith(".png"):
            continue
        src = os.path.join(custom_dir, fname)
        cached = os.path.join(custom_cache, fname)
        if not os.path.exists(cached):
            shutil.copy2(src, cached)

    for fname in sorted(os.listdir(custom_cache)):
        if not fname.endswith(".png"):
            continue
        stem = os.path.splitext(fname)[0]
        cached = os.path.join(custom_cache, fname)
        live_png = os.path.join(custom_dir, fname)

        if stem in RUNTIME_CUSTOM_STEMS:
            img = bpy.data.images.load(os.path.abspath(cached), check_existing=False)
            w, h = img.size[0], img.size[1]
            bpy.data.images.remove(img)
            rgba = load_scaled_rgba(cached, is_color=True, width=w, height=h)
            is_frond = (stem == "ginkgo_frond")
            out_webp = os.path.join(custom_dir, f"{stem}.webp")
            save_webp(out_webp, rgba, is_color=True, has_alpha=is_frond, quality=84 if is_frond else 82)
            total_bytes += os.path.getsize(out_webp)
            count += 1

        if os.path.exists(live_png):
            os.remove(live_png)

    return count, total_bytes


def process_hdri_textures(hdri_dir, hdri_cache):
    os.makedirs(hdri_cache, exist_ok=True)
    total_bytes = 0
    count = 0

    for fname in sorted(os.listdir(hdri_dir)):
        if not fname.endswith(".hdr"):
            continue
        live_hdr = os.path.join(hdri_dir, fname)
        raw_hdr = os.path.join(hdri_cache, fname)
        if not os.path.exists(raw_hdr):
            shutil.copy2(live_hdr, raw_hdr)

        img = bpy.data.images.load(os.path.abspath(raw_hdr), check_existing=False)
        img.colorspace_settings.name = 'Non-Color'
        if img.size[0] > 512 or img.size[1] > 256:
            img.scale(512, 256)

        scene = bpy.context.scene
        scene.render.image_settings.file_format = 'HDR'
        scene.render.image_settings.color_mode = 'RGB'
        scene.view_settings.view_transform = 'Raw'
        scene.view_settings.look = 'None'
        img.save_render(os.path.abspath(live_hdr), scene=scene)
        bpy.data.images.remove(img)

        total_bytes += os.path.getsize(live_hdr)
        count += 1

    return count, total_bytes


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--tex-root", default="public/textures")
    parser.add_argument("--cache-root", default=".cache")
    args = parser.parse_args(argv)

    tex_root = os.path.abspath(args.tex_root)
    cache_root = os.path.abspath(args.cache_root)

    p_cnt, p_bytes = process_pbr_slots(os.path.join(tex_root, "pbr"), os.path.join(cache_root, "pbr_raw"))
    c_cnt, c_bytes = process_custom_textures(os.path.join(tex_root, "custom"), os.path.join(cache_root, "custom_raw"))
    h_cnt, h_bytes = process_hdri_textures(os.path.join(tex_root, "hdri"), os.path.join(cache_root, "hdri_raw"))

    tot_mb = (p_bytes + c_bytes + h_bytes) / (1024 * 1024)
    print(
        f"[TEXTURE OPTIMIZE OK] PBR={p_cnt} WebP ({p_bytes/1024:.0f} KB) | "
        f"Custom={c_cnt} WebP ({c_bytes/1024:.0f} KB) | "
        f"HDRI={h_cnt} 512x256 ({h_bytes/1024:.0f} KB) | Total={tot_mb:.2f} MB"
    )


if __name__ == "__main__":
    main()
