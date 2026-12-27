import rawGis from '@data/osm_pingjiang_gis.json';

export interface GisTreeEntry {
  readonly id: string;
  readonly name?: string;
  readonly zone?: string;
  readonly pos_campus_m: readonly [number, number];
  readonly canopyRadius_m: number;
  readonly height_m: number;
}

export interface GisBuildingEntry {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly stories?: number;
  readonly elevation_m?: number;
  readonly eaveHeight_m?: number;
  readonly ridgeHeight_m?: number;
  readonly width_m?: number;
  readonly depth_m?: number;
  readonly centroid_campus_m: readonly [number, number];
  readonly polygon_campus_m: ReadonlyArray<readonly [number, number]>;
}

export interface GisTruthDocument {
  readonly schemaVersion: string;
  readonly coordinateSystem: {
    readonly originDescription: string;
    readonly originWgs84: { readonly lat: number; readonly lon: number };
    readonly campusAxisRotationDeg: number;
  };
  readonly campusBoundary: {
    readonly osmWayId: number;
    readonly name: string;
    readonly address: string;
    readonly area_m2: number;
    readonly polygon_campus_m: ReadonlyArray<readonly [number, number]>;
  };
  readonly campusBuildings: readonly GisBuildingEntry[];
  readonly campusFeatures: {
    readonly panchi_pool: {
      readonly center_campus_m: readonly [number, number];
      readonly radius_m: number;
    };
    readonly panqiao_bridge: {
      readonly center_campus_m: readonly [number, number];
    };
  };
  readonly trees: {
    readonly ginkgos: readonly GisTreeEntry[];
    readonly cypresses: readonly GisTreeEntry[];
  };
}

export const GIS_TRUTH = rawGis as unknown as GisTruthDocument;

export function getGisBuilding(id: string): GisBuildingEntry {
  const found = GIS_TRUTH.campusBuildings.find((b) => b.id === id);
  if (!found) {
    throw new Error(`[GIS] Required building '${id}' missing from data/osm_pingjiang_gis.json`);
  }
  return found;
}
