import * as THREE from 'three';
import { SCROLL_CONFIG, type NarrationSegmentConfig } from '@/config/scroll.config';
import { type SeasonPresetId } from '@/rendering/seasonLighting';

export interface TourKeyframe {
  readonly timeFrac: number; // 0..1 within its segment
  readonly target: THREE.Vector3;
  readonly yaw: number;
  readonly pitch: number;
  readonly zScale: number;
  readonly season: SeasonPresetId;
  readonly classroomDoor?: number;
  readonly officeDoor?: number;
}

export interface TourEvalSample {
  readonly target: THREE.Vector3;
  readonly yaw: number;
  readonly pitch: number;
  readonly zScale: number;
  readonly season: SeasonPresetId;
  readonly classroomDoor: number;
  readonly officeDoor: number;
  readonly segment: NarrationSegmentConfig;
  readonly actIndex: number;
  readonly progress: number; // 0..1
  readonly finished: boolean;
}

interface TourTimelineEntry {
  readonly segment: NarrationSegmentConfig;
  readonly startSec: number;
  readonly durationSec: number;
  readonly keyframes: readonly TourKeyframe[];
}

/**
 * SPEC §6.2 & §8.1: 5-Act Automatic Guided Tour Director (~3m30s total)
 * - Smoothly glides from 1x Gusu bird's-eye -> Lingxing Gate -> Panchi Bridge -> Dacheng Hall
 *   -> Golden Ginkgos -> Covered Corridor -> East 3F 2F Office -> 2F Classroom -> 10,000x Book Red Ink
 *   -> Out Window -> Changyuan Xuezai & Sports Field -> 1x Full Campus Closing Credits!
 * - Zero waiting for clicks; supports instant pause on user touch & smooth 【续播巡礼】 resume!
 */
export class GuidedTourDirector {
  private readonly entries: TourTimelineEntry[] = [];
  private totalDurationSec = 0;
  private elapsedSec = 0;
  private playing = false;
  private lastSegmentId: string | null = null;

  public onSegmentStart?: (seg: NarrationSegmentConfig) => void;
  public onTourFinished?: () => void;

  constructor(bookWorldCenter: THREE.Vector3) {
    const segs = SCROLL_CONFIG.narrationSegments.filter((s) => s.act >= 1);

    const keyframeMap: Record<string, readonly TourKeyframe[]> = {
      // Act 1 · 入泮 (Golden Autumn): 1x Gusu full campus -> Ganjiang East Rd South Gate -> Lingxing & Panchi Bridge
      '01_rupan': [
        { timeFrac: 0.0, target: new THREE.Vector3(-4, 4, -4), yaw: -0.22, pitch: 35, zScale: 1.0, season: 'autumn_ginkgo' },
        { timeFrac: 0.34, target: new THREE.Vector3(0.5, 2.6, 71.0), yaw: 0.14, pitch: 16, zScale: 9.5, season: 'autumn_ginkgo' },
        { timeFrac: 0.68, target: new THREE.Vector3(0, 1.8, 36.0), yaw: 0.25, pitch: 15, zScale: 20, season: 'autumn_ginkgo' },
        { timeFrac: 1.0, target: new THREE.Vector3(0, 4.2, -6.0), yaw: 0.16, pitch: 12, zScale: 14, season: 'autumn_ginkgo' },
      ],
      // Act 2 · 树人 (Golden Autumn): Dacheng Hall 「德润文光」 -> 18 Ginkgos -> Steles & Time Postbox
      '02_shuren': [
        { timeFrac: 0.0, target: new THREE.Vector3(0, 4.2, -6.0), yaw: 0.16, pitch: 12, zScale: 14, season: 'autumn_ginkgo' },
        { timeFrac: 0.35, target: new THREE.Vector3(0, 5.65, -13.0), yaw: 0.08, pitch: 10, zScale: 34, season: 'autumn_ginkgo' },
        { timeFrac: 0.70, target: new THREE.Vector3(18.5, 4.5, 16.0), yaw: -0.65, pitch: 15, zScale: 24, season: 'autumn_ginkgo' },
        { timeFrac: 1.0, target: new THREE.Vector3(24.0, 3.8, 8.0), yaw: -0.45, pitch: 14, zScale: 22, season: 'autumn_ginkgo' },
      ],
      // Act 3a · 师恩 (Golden Autumn): Covered Corridor -> East 3F Building -> 2F Office warm glow -> 2F Classroom door opens!
      '03_shien_a': [
        { timeFrac: 0.0, target: new THREE.Vector3(24.0, 3.8, 8.0), yaw: -0.45, pitch: 14, zScale: 22, season: 'autumn_ginkgo', officeDoor: 0.35, classroomDoor: 0.20 },
        { timeFrac: 0.38, target: new THREE.Vector3(33.2, 4.9, -2.5), yaw: 0.28, pitch: 16, zScale: 78, season: 'autumn_ginkgo', officeDoor: 0.78, classroomDoor: 0.30 },
        { timeFrac: 0.72, target: new THREE.Vector3(39.3, 5.1, -8.5), yaw: 0.85, pitch: 14, zScale: 92, season: 'autumn_ginkgo', officeDoor: 0.55, classroomDoor: 0.90 },
        { timeFrac: 1.0, target: new THREE.Vector3(41.8, 5.0, -12.1), yaw: 1.12, pitch: 12, zScale: 120, season: 'autumn_ginkgo', officeDoor: 0.30, classroomDoor: 0.92 },
      ],
      // Act 3b · 师恩微距: Smooth dive from classroom desk -> 1,000x open book -> 9,200x vermilion red-ink annotation!
      '04_shien_b': [
        { timeFrac: 0.0, target: new THREE.Vector3(41.8, 5.0, -12.1), yaw: 1.12, pitch: 12, zScale: 120, season: 'autumn_ginkgo', classroomDoor: 0.92 },
        { timeFrac: 0.35, target: bookWorldCenter.clone(), yaw: 1.24, pitch: 38, zScale: 950, season: 'autumn_ginkgo', classroomDoor: 0.85 },
        { timeFrac: 0.68, target: bookWorldCenter.clone(), yaw: 1.18, pitch: 52, zScale: 8600, season: 'autumn_ginkgo', classroomDoor: 0.85 },
        { timeFrac: 1.0, target: bookWorldCenter.clone(), yaw: 1.02, pitch: 48, zScale: 6200, season: 'autumn_ginkgo', classroomDoor: 0.85 },
      ],
      // Act 4 · 远航 (Golden Autumn): Glide out window -> Changyuan Xuezai -> Sports Field -> 1x Full Campus Finale!
      '05_yuanhang': [
        { timeFrac: 0.0, target: bookWorldCenter.clone(), yaw: 1.02, pitch: 48, zScale: 6200, season: 'autumn_ginkgo', classroomDoor: 0.85 },
        { timeFrac: 0.26, target: new THREE.Vector3(16.0, 6.0, 4.0), yaw: 0.45, pitch: 20, zScale: 24, season: 'autumn_ginkgo', classroomDoor: 0.35 },
        { timeFrac: 0.58, target: new THREE.Vector3(-42.0, 4.0, -14.0), yaw: 0.25, pitch: 24, zScale: 8, season: 'autumn_ginkgo', classroomDoor: 0.20 },
        { timeFrac: 1.0, target: new THREE.Vector3(-4, 4.0, -4), yaw: -0.22, pitch: 35, zScale: 1.0, season: 'autumn_ginkgo', classroomDoor: 0.20 },
      ],
    };

    let acc = 0;
    for (const seg of segs) {
      const kfs = keyframeMap[seg.id] ?? keyframeMap['01_rupan'];
      this.entries.push({
        segment: seg,
        startSec: acc,
        durationSec: seg.fallbackDurationSec,
        keyframes: kfs,
      });
      acc += seg.fallbackDurationSec;
    }
    this.totalDurationSec = acc;
  }

  public get currentTimeSec(): number {
    return this.elapsedSec;
  }

  public get durationSec(): number {
    return this.totalDurationSec;
  }

  public get isPlaying(): boolean {
    return this.playing;
  }

  public start(atSec = 0): void {
    this.elapsedSec = Math.max(0, Math.min(this.totalDurationSec, atSec));
    this.playing = true;
    this.lastSegmentId = null;
  }

  public pause(): number {
    this.playing = false;
    return this.elapsedSec;
  }

  public jumpToAct(actNumber: number): void {
    const found = this.entries.find((e) => e.segment.act === actNumber);
    if (found) {
      this.elapsedSec = found.startSec + 0.01;
      this.lastSegmentId = null;
      this.playing = true;
    }
  }

  public step(dt: number): TourEvalSample {
    if (this.playing) {
      this.elapsedSec = Math.min(this.totalDurationSec, this.elapsedSec + Math.min(dt, 0.05));
    }
    const sample = this.evaluateAt(this.elapsedSec);

    if (this.playing && sample.segment.id !== this.lastSegmentId) {
      this.lastSegmentId = sample.segment.id;
      this.onSegmentStart?.(sample.segment);
    }
    if (this.playing && sample.finished) {
      this.playing = false;
      this.onTourFinished?.();
    }
    return sample;
  }

  public evaluateAt(timeSec: number): TourEvalSample {
    const tClamped = Math.max(0, Math.min(this.totalDurationSec, timeSec));
    let entry = this.entries[this.entries.length - 1];
    for (const e of this.entries) {
      if (tClamped <= e.startSec + e.durationSec) {
        entry = e;
        break;
      }
    }

    const localFrac = Math.max(0, Math.min(1, (tClamped - entry.startSec) / Math.max(entry.durationSec, 0.1)));
    const kfs = entry.keyframes;
    let k0 = kfs[0];
    let k1 = kfs[kfs.length - 1];
    for (let i = 0; i < kfs.length - 1; i++) {
      if (localFrac >= kfs[i].timeFrac && localFrac <= kfs[i + 1].timeFrac) {
        k0 = kfs[i];
        k1 = kfs[i + 1];
        break;
      }
    }

    const segSpan = Math.max(0.0001, k1.timeFrac - k0.timeFrac);
    const rawT = Math.max(0, Math.min(1, (localFrac - k0.timeFrac) / segSpan));
    const t = rawT * rawT * (3 - 2 * rawT);

    const target = new THREE.Vector3().lerpVectors(k0.target, k1.target, t);
    const yaw = THREE.MathUtils.lerp(k0.yaw, k1.yaw, t);
    const pitch = THREE.MathUtils.lerp(k0.pitch, k1.pitch, t);
    // Interpolate smoothly in log10(Z_scale) space so 1x -> 10,000x feels perceptually constant speed!
    const logS = THREE.MathUtils.lerp(Math.log10(k0.zScale), Math.log10(k1.zScale), t);
    const zScale = Math.pow(10, logS);

    return {
      target,
      yaw,
      pitch,
      zScale,
      season: t < 0.5 ? k0.season : k1.season,
      classroomDoor: THREE.MathUtils.lerp(k0.classroomDoor ?? 0.2, k1.classroomDoor ?? 0.2, t),
      officeDoor: THREE.MathUtils.lerp(k0.officeDoor ?? 0.28, k1.officeDoor ?? 0.28, t),
      segment: entry.segment,
      actIndex: entry.segment.act,
      progress: tClamped / Math.max(this.totalDurationSec, 1),
      finished: tClamped >= this.totalDurationSec - 0.02,
    };
  }
}
