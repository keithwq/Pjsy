"""Blender 4.2 offline PBR and HDR conversion. Never infer sources from public or .cache.
The ginkgo generator alone produces ginkgo_frond.webp.
"""
import argparse
import json
import os
import sys
from pathlib import Path

import bpy
import numpy as np

TARGET_SIZE = 512
SOURCE = Path(__file__).resolve().parent / "assets" / "gift"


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


def process_pbr_slots(src, dst, slot):
    dst.mkdir(parents=True, exist_ok=True)
    diff = load_scaled_rgba(src / "diff.jpg", True)
    diff[..., :3] = grade_slot_diffuse(diff[..., :3], slot)
    save_webp(dst / "diff.webp", diff, quality=80)
    normal = load_scaled_rgba(src / "nor_gl.jpg", False)
    save_webp(dst / "nor_gl.webp", normal, is_color=False, quality=84)
    orm = np.ones_like(normal)
    orm[..., 0] = load_scaled_rgba(src / "ao.jpg", False)[..., 0]
    orm[..., 1] = load_scaled_rgba(src / "rough.jpg", False)[..., 0]
    orm[..., 2] = .04
    save_webp(dst / "orm.webp", orm, is_color=False, quality=78)


def process_hdri(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    img = bpy.data.images.load(str(src), check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    img.scale(512, 256)
    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'HDR'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'Raw'
    scene.view_settings.look = 'None'
    img.save_render(str(dst), scene=scene)
    bpy.data.images.remove(img)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--tex-root", type=Path, default=Path("public/textures"))
    parser.add_argument("--only", nargs="+", help="Source groups, e.g. pbr/bark hdri/dusk_1k.hdr")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    dest = args.tex_root.resolve()
    sources = json.loads((SOURCE / "sources.json").read_text(encoding="utf-8"))
    groups = {"/".join(row["path"].split("/")[:2]) for row in sources}
    selection = set(args.only or groups)
    if not selection or not selection <= groups:
        parser.error(f"Unknown or empty texture selection: {selection - groups}")
    if SOURCE == dest or SOURCE in dest.parents:
        parser.error("Texture destination overlaps the source directory")

    for key in sorted(selection):
        kind, name = key.split("/")
        if not name or name in (".", "..") or Path(name).name != name:
            parser.error(f"Invalid name {name}")
        if kind == "pbr":
            process_pbr_slots(SOURCE / key, dest / key, name)
        elif kind == "hdri":
            process_hdri(SOURCE / key, dest / key)
        else:
            parser.error(f"Invalid group {key}")
        print(f"[TEXTURE OK] {key}")


if __name__ == "__main__":
    main()
