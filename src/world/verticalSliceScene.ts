import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GIS_TRUTH } from '@/data/gisTruth';
import { ARCH_SURFACE, createWumenArchMaterial } from '@/rendering/wumenWatercolorMaterials';
import { createWumenCanalWaterMaterial, createWumenPanchiWaterMaterial } from '@/rendering/wumenWaterMaterial';
import { buildWumenFoliageSystem } from '@/world/wumenFoliageSystem';
import { buildEast2FInterior, type East2FInteriorHandle } from '@/world/east2fInterior';
import { buildSouthGateAndGanjiangPromenade } from '@/world/southGateAndGanjiangWall';
import { buildCentralAxisAndCorridor, type CentralAxisHandle } from '@/world/centralAxisAndCorridor';
import { buildDachengHall10xCraft } from '@/world/dachengHallCraft';
import { buildEastAndNorthCampusBuildings, type EastNorthBuildingsHandle } from '@/world/eastNorthCampusBuildings';
import { buildWestSportsAndGusuRing } from '@/world/westSportsAndGusuRing';

export interface VerticalSliceStats {
  readonly packageTag: string;
  readonly meshCount: number;
  readonly triangleCount: number;
  readonly hasVertexBakedColor0: boolean;
  readonly ginkgoSprigCount: number;
  readonly cypressTuftCount: number;
  readonly fallenLeafCount: number;
  readonly driftingLeafCount: number;
  readonly humanCount: number;
}

export interface VerticalSliceHandle {
  readonly stats: VerticalSliceStats;
  readonly interior2F: East2FInteriorHandle;
  readonly centralAxis: CentralAxisHandle;
  readonly eastNorthBldgs: EastNorthBuildingsHandle;
  readonly campusRoot: THREE.Group;
  readonly update: (elapsedTime: number) => void;
}

interface MaterialCache {
  stoneAshlar: THREE.ShaderMaterial;
  stoneCarved: THREE.ShaderMaterial;
  plasterWhite: THREE.ShaderMaterial;
  timberChestnut: THREE.ShaderMaterial;
  timberVermilion: THREE.ShaderMaterial;
  roofTileSlate: THREE.ShaderMaterial;
  roofRidgeStone: THREE.ShaderMaterial;
  sanctumGlow: THREE.ShaderMaterial;
  lawnMineral: THREE.ShaderMaterial;
  trackTerracotta: THREE.ShaderMaterial;
  courtCeladon: THREE.ShaderMaterial;
  gusuLaneStone: THREE.ShaderMaterial;
  windowGlassInk: THREE.ShaderMaterial;
  postboxEmerald: THREE.ShaderMaterial;
  canalWater: THREE.ShaderMaterial;
  horizonSilk: THREE.ShaderMaterial;
  panchiWater: THREE.ShaderMaterial;
}

function createArchitecturePalette(): MaterialCache {
  return {
    stoneAshlar: createWumenArchMaterial({
      color: '#EAE2D2',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.78,
      washScale: 0.085,
      washStrength: 0.14,
      wetEdgeStrength: 0.24,
      paperBleed: 0.26,
      microNormalStrength: 0.24,
    }),
    stoneCarved: createWumenArchMaterial({
      color: '#E5DCC9',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.82,
      washScale: 0.11,
      washStrength: 0.14,
      wetEdgeStrength: 0.26,
      paperBleed: 0.25,
      microNormalStrength: 0.26,
    }),
    plasterWhite: createWumenArchMaterial({
      color: '#F3EEE2',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.72,
      washScale: 0.09,
      washStrength: 0.13,
      wetEdgeStrength: 0.20,
      paperBleed: 0.28,
      microNormalStrength: 0.14,
    }),
    timberChestnut: createWumenArchMaterial({
      color: '#824B3A',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.78,
      washScale: 0.16,
      washStrength: 0.15,
      wetEdgeStrength: 0.24,
      paperBleed: 0.16,
      microNormalStrength: 0.22,
    }),
    timberVermilion: createWumenArchMaterial({
      color: '#A43D2C',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.76,
      washScale: 0.15,
      washStrength: 0.14,
      wetEdgeStrength: 0.22,
      paperBleed: 0.15,
      microNormalStrength: 0.18,
    }),
    roofTileSlate: createWumenArchMaterial({
      color: '#4A606E',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.74,
      washScale: 0.08,
      washStrength: 0.16,
      wetEdgeStrength: 0.24,
      paperBleed: 0.20,
      microNormalStrength: 0.22,
    }),
    roofRidgeStone: createWumenArchMaterial({
      color: '#D7CFC0',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.84,
      washScale: 0.12,
      washStrength: 0.12,
      wetEdgeStrength: 0.22,
      paperBleed: 0.26,
      microNormalStrength: 0.18,
    }),
    sanctumGlow: createWumenArchMaterial({
      color: '#E8A84E',
      surfaceType: ARCH_SURFACE.SANCTUM_INTERIOR,
      inkAffinity: 0.20,
      washScale: 0.16,
      washStrength: 0.12,
      wetEdgeStrength: 0.10,
      paperBleed: 0.04,
      microNormalStrength: 0.12,
    }),
    lawnMineral: createWumenArchMaterial({
      color: '#6F916D',
      surfaceType: ARCH_SURFACE.LAWN_MINERAL,
      inkAffinity: 0.24,
      washScale: 0.075,
      washStrength: 0.18,
      wetEdgeStrength: 0.16,
      paperBleed: 0.22,
      microNormalStrength: 0.16,
    }),
    trackTerracotta: createWumenArchMaterial({
      color: '#BA7A5E',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.36,
      washScale: 0.06,
      washStrength: 0.12,
      wetEdgeStrength: 0.14,
      paperBleed: 0.20,
      microNormalStrength: 0.10,
    }),
    courtCeladon: createWumenArchMaterial({
      color: '#6E918C',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.40,
      washScale: 0.07,
      washStrength: 0.13,
      wetEdgeStrength: 0.14,
      paperBleed: 0.18,
      microNormalStrength: 0.10,
    }),
    gusuLaneStone: createWumenArchMaterial({
      color: '#E0D6C5',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.34,
      washScale: 0.045,
      washStrength: 0.11,
      wetEdgeStrength: 0.12,
      paperBleed: 0.28,
      microNormalStrength: 0.12,
    }),
    windowGlassInk: createWumenArchMaterial({
      color: '#5A707C',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.56,
      washScale: 0.18,
      washStrength: 0.10,
      wetEdgeStrength: 0.16,
      paperBleed: 0.18,
      microNormalStrength: 0.08,
    }),
    postboxEmerald: createWumenArchMaterial({
      color: '#3D6E55',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.72,
      washScale: 0.24,
      washStrength: 0.14,
      wetEdgeStrength: 0.22,
      paperBleed: 0.14,
      microNormalStrength: 0.12,
    }),
    canalWater: createWumenCanalWaterMaterial(),
    horizonSilk: createWumenArchMaterial({
      color: '#F1E8D8',
      surfaceType: ARCH_SURFACE.HORIZON_SILK_GROUND,
      inkAffinity: 0.0,
      washScale: 0.032,
      washStrength: 0.09,
      wetEdgeStrength: 0.02,
      paperBleed: 0.45,
      microNormalStrength: 0.0,
    }),
    panchiWater: createWumenPanchiWaterMaterial(
      GIS_TRUTH.campusFeatures.panchi_pool.center_campus_m,
      GIS_TRUTH.campusFeatures.panchi_pool.radius_m,
    ),
  };
}

function mapGlbMaterial(
  srcMat: THREE.Material,
  palette: MaterialCache,
  texLoader: THREE.TextureLoader,
): THREE.Material {
  const name = srcMat.name || '';
  if (name.includes('Panchi_Water')) return palette.panchiWater;
  if (name.includes('Canal_Water')) return palette.canalWater;
  if (name.includes('Horizon_Silk')) return palette.horizonSilk;
  if (name.includes('Track_Terracotta')) return palette.trackTerracotta;
  if (name.includes('Court_Celadon')) return palette.courtCeladon;
  if (name.includes('Gusu_Lane')) return palette.gusuLaneStone;
  if (name.includes('Window_Glass')) return palette.windowGlassInk;
  if (name.includes('Postbox_Emerald')) return palette.postboxEmerald;
  if (name.includes('Lawn_Mineral')) return palette.lawnMineral;
  if (name.includes('Plaster_White')) return palette.plasterWhite;
  if (name.includes('Timber_Vermilion')) return palette.timberVermilion;
  if (name.includes('Timber_Chestnut')) return palette.timberChestnut;
  if (name.includes('Roof_Tile')) return palette.roofTileSlate;
  if (name.includes('Roof_Ridge')) return palette.roofRidgeStone;
  if (name.includes('Sanctum_Glow')) return palette.sanctumGlow;
  if (name.includes('Stone_Carved')) return palette.stoneCarved;
  if (name.includes('Plaque_Derunwenguang') || name.includes('Plaque_Upper')) {
    const mapTex = texLoader.load(
      name.includes('Derunwenguang')
        ? './assets/textures/plaque_derunwenguang.png'
        : './assets/textures/plaque_upper_tablet.png',
    );
    // glTF mesh UVs follow glTF top-left convention (flipY = false)
    mapTex.flipY = false;
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = 8;
    return createWumenArchMaterial({
      color: '#FFFFFF',
      map: mapTex,
      surfaceType: ARCH_SURFACE.PLAQUE_GOLD_LACQUER,
      inkAffinity: 0.46,
      washScale: 0.24,
      washStrength: 0.04,
      wetEdgeStrength: 0.08,
      paperBleed: 0.02,
      microNormalStrength: 0.14,
      vertexColors: true,
    });
  }
  return palette.stoneAshlar;
}

export async function loadVerticalSliceScene(scene: THREE.Scene): Promise<VerticalSliceHandle> {
  const loader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const palette = createArchitecturePalette();

  const [hallGltf, panchiGltf, campusBldgsGltf, campusGroundsGltf, foliage] = await Promise.all([
    loader.loadAsync('./assets/models/dacheng_hall.glb'),
    loader.loadAsync('./assets/models/panchi_courtyard.glb'),
    loader.loadAsync('./assets/models/campus_buildings.glb'),
    loader.loadAsync('./assets/models/campus_grounds_gusu.glb'),
    buildWumenFoliageSystem(scene),
  ]);

  const root = new THREE.Group();
  root.name = 'PingjiangFullCampus';
  root.add(hallGltf.scene);
  root.add(panchiGltf.scene);
  root.add(campusBldgsGltf.scene);
  root.add(campusGroundsGltf.scene);

  let meshCount = 0;
  let triangleCount = 0;
  let hasVertexBakedColor0 = false;

  const countGroupGeometry = (grp: THREE.Object3D) => {
    grp.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      meshCount++;
      const geom = obj.geometry as THREE.BufferGeometry;
      if (geom.index) triangleCount += geom.index.count / 3;
      else if (geom.getAttribute('position')) triangleCount += geom.getAttribute('position').count / 3;
    });
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    meshCount++;
    const geom = obj.geometry as THREE.BufferGeometry;
    if (geom.getAttribute('color')) {
      hasVertexBakedColor0 = true;
    } else {
      const count = geom.getAttribute('position').count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = 0.96;
        arr[i * 3 + 1] = 0.50;
        arr[i * 3 + 2] = 0.0;
      }
      geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }

    if (geom.index) {
      triangleCount += geom.index.count / 3;
    } else {
      triangleCount += geom.getAttribute('position').count / 3;
    }

    const isWater = obj.name.includes('PanchiWater') || obj.name.includes('GusuCanalWater');
    const isHorizon = obj.name.includes('HorizonSilk');
    obj.castShadow = !isWater && !isHorizon;
    obj.receiveShadow = !isHorizon;

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map((m) => mapGlbMaterial(m, palette, texLoader));
    } else if (obj.material) {
      obj.material = mapGlbMaterial(obj.material, palette, texLoader);
    }
  });

  // Frozen South Frontage + 3 Contemporary Gates + Monolithic `长元学斋`
  const southGatePromenade = await buildSouthGateAndGanjiangPromenade(scene);
  countGroupGeometry(southGatePromenade);

  // Zone A: Central Axis Clerestory, Panchi Crescent Hedge, 6-Band North Flag Plaza, ~380m² Covered Corridor, Postbox & 5,000x/10,000x Micro Surfaces
  const centralAxis = buildCentralAxisAndCorridor(scene);
  countGroupGeometry(centralAxis.root);

  // 10x Xiangshan-Bang Dacheng Hall Architectural Craft Layer (Carved Danbi, Lattice Doors & Windows, Rafters, Lotus Wadang, Su-Style Caihua & Sanctum Lanterns)
  const dachengCraft = buildDachengHall10xCraft(scene, texLoader);
  countGroupGeometry(dachengCraft);

  // Zone B: Contemporary-Suzhou Pingjiang Academy, East 3F Target Teaching Building (1:1 aligned & cutaway-enabled) & North/East Teaching Complexes
  const eastNorthBldgs = buildEastAndNorthCampusBuildings(scene);
  countGroupGeometry(eastNorthBldgs.root);

  // Zone C: 6-Lane Marked Track, Two-Tone 2x2 Basketball Courts, True-Bank Pingjiang Canal, 3 Stone Bridges, Pingjiang/Zhuchang Pitched-Roof Ring
  const westGusuRing = buildWestSportsAndGusuRing(scene);
  countGroupGeometry(westGusuRing);

  // East 3F 2F Interior & 10,000x Curved Vector Book
  const interior2F = buildEast2FInterior(scene);
  countGroupGeometry(interior2F.root);

  scene.add(root);

  return {
    stats: {
      packageTag: 'SDD_FULL_CAMPUS_GONGBI_2026',
      meshCount,
      triangleCount: Math.round(triangleCount),
      hasVertexBakedColor0,
      ginkgoSprigCount: foliage.ginkgoSprigCount,
      cypressTuftCount: foliage.cypressTuftCount,
      fallenLeafCount: foliage.fallenLeafCount,
      driftingLeafCount: foliage.driftingLeafCount,
      humanCount: interior2F.humans.length,
    },
    interior2F,
    centralAxis,
    eastNorthBldgs,
    campusRoot: root,
    update: (elapsedTime: number) => {
      foliage.update(elapsedTime);
      interior2F.update(elapsedTime);
    },
  };
}
