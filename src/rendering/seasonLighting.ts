import * as THREE from 'three';
import { WUMEN_GLOBALS } from '@/rendering/watercolorGlobals';

export type SeasonPresetId = 'spring_morning' | 'autumn_ginkgo' | 'dusk_gratitude' | 'summer_voyage';

export interface SeasonPreset {
  readonly id: SeasonPresetId;
  readonly label: string;
  readonly sunDir: THREE.Vector3;
  readonly sunColor: THREE.Color;
  readonly skyTint: THREE.Color;
  readonly shadowTint: THREE.Color;
  readonly paperColor: THREE.Color;
  readonly duskGlow: number;
}

export const SEASON_PRESETS: Record<SeasonPresetId, SeasonPreset> = {
  spring_morning: {
    id: 'spring_morning',
    label: '春晨 · 入泮',
    sunDir: new THREE.Vector3(0.62, 0.52, 0.58).normalize(),
    sunColor: new THREE.Color().setStyle('#FFF8E6', THREE.SRGBColorSpace),
    skyTint: new THREE.Color().setStyle('#D2E4ED', THREE.SRGBColorSpace),
    shadowTint: new THREE.Color().setStyle('#647B92', THREE.SRGBColorSpace),
    paperColor: new THREE.Color().setStyle('#F4EDE0', THREE.SRGBColorSpace),
    duskGlow: 0.12,
  },
  autumn_ginkgo: {
    id: 'autumn_ginkgo',
    label: '金秋 · 银杏',
    sunDir: new THREE.Vector3(0.56, 0.62, 0.54).normalize(),
    sunColor: new THREE.Color().setStyle('#FFF2D4', THREE.SRGBColorSpace),
    skyTint: new THREE.Color().setStyle('#DCE7EE', THREE.SRGBColorSpace),
    shadowTint: new THREE.Color().setStyle('#6A7B8E', THREE.SRGBColorSpace),
    paperColor: new THREE.Color().setStyle('#F3EAD8', THREE.SRGBColorSpace),
    duskGlow: 0.25,
  },
  dusk_gratitude: {
    id: 'dusk_gratitude',
    label: '暮色 · 师恩',
    sunDir: new THREE.Vector3(0.76, 0.34, 0.55).normalize(),
    sunColor: new THREE.Color().setStyle('#FFD89A', THREE.SRGBColorSpace),
    skyTint: new THREE.Color().setStyle('#EAD8CE', THREE.SRGBColorSpace),
    shadowTint: new THREE.Color().setStyle('#5E6682', THREE.SRGBColorSpace),
    paperColor: new THREE.Color().setStyle('#F1E5D0', THREE.SRGBColorSpace),
    duskGlow: 0.90,
  },
  summer_voyage: {
    id: 'summer_voyage',
    label: '盛夏 · 远航',
    sunDir: new THREE.Vector3(0.45, 0.76, 0.46).normalize(),
    sunColor: new THREE.Color().setStyle('#FFFAF0', THREE.SRGBColorSpace),
    skyTint: new THREE.Color().setStyle('#C8E1EE', THREE.SRGBColorSpace),
    shadowTint: new THREE.Color().setStyle('#5E7A8D', THREE.SRGBColorSpace),
    paperColor: new THREE.Color().setStyle('#F5EFE2', THREE.SRGBColorSpace),
    duskGlow: 0.08,
  },
};

export class SeasonLightingController {
  private targetPreset: SeasonPreset = SEASON_PRESETS.autumn_ginkgo;

  public get currentId(): SeasonPresetId {
    return this.targetPreset.id;
  }

  public setSeason(id: SeasonPresetId, immediate = false): void {
    this.targetPreset = SEASON_PRESETS[id];
    if (immediate) {
      WUMEN_GLOBALS.uSunDir.value.copy(this.targetPreset.sunDir);
      WUMEN_GLOBALS.uSunColor.value.copy(this.targetPreset.sunColor);
      WUMEN_GLOBALS.uSkyTint.value.copy(this.targetPreset.skyTint);
      WUMEN_GLOBALS.uShadowTint.value.copy(this.targetPreset.shadowTint);
      WUMEN_GLOBALS.uPaperColor.value.copy(this.targetPreset.paperColor);
      WUMEN_GLOBALS.uDuskGlow.value = this.targetPreset.duskGlow;
    }
  }

  public update(dt: number): void {
    const t = 1.0 - Math.exp(-Math.min(dt, 0.05) * 2.2);
    WUMEN_GLOBALS.uSunDir.value.lerp(this.targetPreset.sunDir, t).normalize();
    WUMEN_GLOBALS.uSunColor.value.lerp(this.targetPreset.sunColor, t);
    WUMEN_GLOBALS.uSkyTint.value.lerp(this.targetPreset.skyTint, t);
    WUMEN_GLOBALS.uShadowTint.value.lerp(this.targetPreset.shadowTint, t);
    WUMEN_GLOBALS.uPaperColor.value.lerp(this.targetPreset.paperColor, t);
    WUMEN_GLOBALS.uDuskGlow.value = THREE.MathUtils.lerp(
      WUMEN_GLOBALS.uDuskGlow.value,
      this.targetPreset.duskGlow,
      t,
    );
  }
}
