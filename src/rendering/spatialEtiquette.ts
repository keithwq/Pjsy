import * as THREE from 'three';
import { getLodLevel } from '@/camera/wumenScaleCamera';
import { type East2FInteriorHandle } from '@/world/east2fInterior';
import {
  type DynamicGinkgoLeafMicroEngine,
  type DynamicSteleMicroEngine,
} from '@/rendering/dynamicVectorMicroEngine';

export interface SpatialEtiquetteUniforms {
  uCamWorldPos: { value: THREE.Vector3 };
  uCamLookTarget: { value: THREE.Vector3 };
  uFoliagePartStrength: { value: number };
}

export const SPATIAL_ETIQUETTE_UNIFORMS: SpatialEtiquetteUniforms = {
  uCamWorldPos: { value: new THREE.Vector3() },
  uCamLookTarget: { value: new THREE.Vector3() },
  uFoliagePartStrength: { value: 0.0 },
};

export interface ExtraMacroHandles {
  readonly steleMicroEngine?: DynamicSteleMicroEngine;
  readonly steleWorldCenter?: THREE.Vector3;
  readonly ginkgoLeafMicroEngine?: DynamicGinkgoLeafMicroEngine;
  readonly ginkgoLeafWorldCenter?: THREE.Vector3;
  readonly setUpperStoryCapVisible?: (visible: boolean) => void;
}

/**
 * SPEC §5.1 (5-Level LOD) & §5.3 (Four-Category Spatial Etiquette & Cohesive Cutaway):
 *  - ZERO Fragment-Shader `discard` on thin-shell architectural/railing/door/window/furniture meshes!
 *  - Category 1 (HUMAN): never faded/ghosted; 0.55m soft tangent repulsion enforced in WumenScaleCamera.
 *  - Category 2 (FOLIAGE): vertex-shader radial wind-parting cone around camera sightline when d < 45m.
 *  - Category 3 (FURNITURE_DOOR_WINDOW): 100% intact desks, chairs, lamps, classroom front & back doors,
 *    and North/South bright window frames & glass panes at all indoor/outdoor angles.
 *  - Category 4 (COHESIVE_ENVELOPE): Assembly-level whole-unit visibility + horizontal `#EFE6D4` silk-paper
 *    section cap at `Y = 7.18m` when focusing inside East 3F `2F` at `d < 20m`; 100% closed exterior when `d >= 20m`.
 */
export class WumenLodAndEtiquetteManager {
  private readonly interior2F: East2FInteriorHandle;
  private readonly extra: ExtraMacroHandles;
  private lastLod: 0 | 1 | 2 | 3 | 4 = 1;

  constructor(interior2F: East2FInteriorHandle, extra: ExtraMacroHandles = {}) {
    this.interior2F = interior2F;
    this.extra = extra;
  }

  public get currentLod(): 0 | 1 | 2 | 3 | 4 {
    return this.lastLod;
  }

  public update(camera: THREE.PerspectiveCamera, target: THREE.Vector3, zScale: number, focusDist: number): void {
    const lod = getLodLevel(zScale);
    this.lastLod = lod;

    // 1. Category 2 (FOLIAGE): Vertex-level wind-parting cone uniform update
    SPATIAL_ETIQUETTE_UNIFORMS.uCamWorldPos.value.copy(camera.position);
    SPATIAL_ETIQUETTE_UNIFORMS.uCamLookTarget.value.copy(target);
    SPATIAL_ETIQUETTE_UNIFORMS.uFoliagePartStrength.value =
      focusDist < 45.0 ? THREE.MathUtils.clamp((45.0 - focusDist) / 25.0, 0.0, 1.0) : 0.0;

    // 2. LOD 0 vs LOD 1..4 indoor furniture/humans/micro-props activation (2F architectural envelope stays 100% seamless!)
    const nearEastBuilding = target.x > 12.0 && target.z > -32.0 && target.z < 16.0;
    const showIndoorProps = lod >= 2 || (lod >= 1 && nearEastBuilding);
    this.interior2F.setDetailVisible(showIndoorProps);

    // 3. Category 4 (COHESIVE_ENVELOPE): Assembly-Level Visibility & Clean Horizontal Section (`#EFE6D4` at `Y = 7.18m`)
    const inEast2FZone =
      target.x >= 26.5 &&
      target.x <= 49.5 &&
      target.z >= -17.8 &&
      target.z <= 2.8 &&
      target.y >= 3.2 &&
      target.y <= 7.6;
    const cutawayActive = inEast2FZone && focusDist < 20.0;

    const camPos = camera.position;
    // Upper-Story Cap Assembly (`3F` floor slab + `3F` walls/veranda + roof, `Y >= 7.18m`) + `#EFE6D4` section cap
    const hideUpperCap = cutawayActive && (camPos.y > 6.75 || focusDist < 16.0);
    this.extra.setUpperStoryCapVisible?.(!hideUpperCap);
    this.interior2F.setSectionCap2FVisible(hideUpperCap);

    if (!cutawayActive) {
      this.interior2F.setEnvelopeState({
        southVerandaGuard: true,
        classroomSouthInfill: true,
        classroomNorthInfill: true,
        classroomEastWall: true,
        classroomWestWall: true,
        officeSouthWall: true,
        officeEastWall: true,
        officeWestWall: true,
        stairwellOuterWall: true,
      });
    } else {
      const focusInOffice = target.x < 38.0 && target.z > -6.1;
      const focusInClassroomOrCorridor = target.x >= 36.0 && target.z <= -5.8;
      const focusInClassroom = target.x >= 37.8 && target.x <= 47.2 && target.z <= -8.8;
      const focusInStairwell = target.x < 37.8 && target.z <= -6.0;

      this.interior2F.setEnvelopeState({
        // Whole veranda unit (columns + 0.85m white half-wall + 0.30m dual-bar metal rail) moves together!
        southVerandaGuard: !(focusInClassroomOrCorridor && target.z < -6.2 && camPos.z > -6.20),
        // Classroom wall infill hides ONLY when camera peeks from outside that wall's half-space; doors & bright window frames stay 100% intact!
        classroomSouthInfill: !(focusInClassroom && target.z < -9.15 && camPos.z > -8.90),
        classroomNorthInfill: !(focusInClassroom && target.z > -16.05 && camPos.z < -16.15),
        classroomEastWall: !(focusInClassroom && target.x < 46.85 && camPos.x > 46.92),
        classroomWestWall: !(focusInClassroom && target.x > 38.15 && camPos.x < 38.05),
        // 2F SW Office & Stairwell outer blocking wall assemblies
        officeSouthWall: !(focusInOffice && camPos.z > 1.0),
        officeEastWall: !(focusInOffice && camPos.x > 37.35),
        officeWestWall: !(focusInOffice && camPos.x < 28.55),
        stairwellOuterWall: !(focusInStairwell && (camPos.z < -16.4 || camPos.x < 28.4)),
      });
    }

    // 4. LOD 4 Dynamic Viewport Vector UV Tile updates for ALL THREE Macro Anchors!
    const distToBook = target.distanceTo(this.interior2F.bookWorldCenter);
    if (distToBook < 3.5) {
      const bookOrigin = this.interior2F.bookDeskOrigin;
      const uDynamic = 0.5 - (target.z - bookOrigin.z) / 0.36;
      const vDynamic = 0.5 - (target.x - bookOrigin.x) / 0.25;
      this.interior2F.bookMicroEngine.updateForZoom(
        zScale,
        THREE.MathUtils.clamp(uDynamic, 0.06, 0.94),
        THREE.MathUtils.clamp(vDynamic, 0.08, 0.92),
      );
    } else if (lod < 3) {
      this.interior2F.bookMicroEngine.updateForZoom(10, 0.5, 0.5);
    }

    if (this.extra.steleMicroEngine && this.extra.steleWorldCenter) {
      const distStele = target.distanceTo(this.extra.steleWorldCenter);
      if (distStele < 4.5) {
        const uS = 0.5 + (target.x - this.extra.steleWorldCenter.x) / 0.84;
        const vS = 0.5 + (target.y - this.extra.steleWorldCenter.y) / 1.98;
        this.extra.steleMicroEngine.updateForZoom(
          zScale,
          THREE.MathUtils.clamp(uS, 0.08, 0.92),
          THREE.MathUtils.clamp(vS, 0.08, 0.92),
        );
      } else if (lod < 2) {
        this.extra.steleMicroEngine.updateForZoom(12, 0.5, 0.50);
      }
    }

    if (this.extra.ginkgoLeafMicroEngine && this.extra.ginkgoLeafWorldCenter) {
      const distLeaf = target.distanceTo(this.extra.ginkgoLeafWorldCenter);
      if (distLeaf < 4.5) {
        this.extra.ginkgoLeafMicroEngine.updateForZoom(zScale, 0.58, 0.68);
      } else if (lod < 2) {
        this.extra.ginkgoLeafMicroEngine.updateForZoom(12, 0.5, 0.55);
      }
    }
  }
}
