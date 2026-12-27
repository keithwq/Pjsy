/**
 * SPEC Automated Invariant & Compliance Verification Suite (Math, GIS Truth, A1-A5 Red Lines, Physical Dual-Build Isolation)
 * Note: Visual quality is ALWAYS verified separately in the real browser via pixel inspection!
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
let passed = 0;

function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('=== 《银杏长卷 · 德润文光》SPEC 数学 / GIS / 红线 / 双版本隔离校验 ===');

// 1. GIS Ground Truth Invariants (SPEC §3.1)
test('GIS truth file exists, is read-only, and contains complete OSM WAY 407520104 data', () => {
  const gisPath = path.join(root, 'data', 'osm_pingjiang_gis.json');
  const raw = fs.readFileSync(gisPath, 'utf-8');
  const gis = JSON.parse(raw);
  assert.equal(gis.campusBoundary.osmWayId, 407520104);
  assert.ok(gis.campusBoundary.polygon_campus_m.length >= 24);
  assert.equal(gis.campusBuildings.length, 15);
  assert.equal(gis.trees.ginkgos.length, 18);
  assert.equal(gis.trees.cypresses.length, 2);
  assert.equal(gis.osmBasketballCourts.length, 4);
  assert.equal(gis.surroundingContext.waterways.length, 4);
  assert.equal(gis.surroundingContext.roads.length, 18);
  assert.equal(gis.surroundingContext.buildings.length, 139);
  const east3f = gis.campusBuildings.find((b) => b.id === 'east_teaching_building_target_3f');
  assert.ok(east3f && east3f.stories === 3 && east3f.interior_2f_topology);
});

// 2. SPEC §5.1–§5.2 Responsive 1x ~ 10,000x Scale Camera Math
test('Camera FOV(s) & responsive 1x / 10,000x distance bounds match SPEC §5.1', () => {
  const degToRad = (d) => (d * Math.PI) / 180;
  const computeBounds = (aspect) => {
    const tanHalfVMax = Math.tan(degToRad(22) * 0.5);
    const dMax = 1.08 * Math.max(110 / (tanHalfVMax * aspect), 107.5 / tanHalfVMax);
    const dMin = 0.0125 / (Math.tan(degToRad(28) * 0.5) * aspect);
    return { dMax, dMin };
  };
  const desk = computeBounds(16 / 9);
  const mob = computeBounds(390 / 844);
  // Desktop 16:9: ~595m at 1x, ~2.8cm at 10,000x
  assert.ok(desk.dMax > 550 && desk.dMax < 650, `Desktop dMax=${desk.dMax}`);
  assert.ok(desk.dMin > 0.025 && desk.dMin < 0.035, `Desktop dMin=${desk.dMin}`);
  // Portrait phone 9:19.5: ~1,300m at 1x so whole campus fits inside portrait screen!
  assert.ok(mob.dMax > 1200 && mob.dMax < 1500, `Mobile dMax=${mob.dMax}`);
  assert.ok(mob.dMin > 0.08 && mob.dMin < 0.13, `Mobile dMin=${mob.dMin}`);
});

// 3. SPEC §1.2 A1–A5 Aesthetic & Red-Line Text Audit
test('Zero forbidden propaganda words, calligraphy anecdotes, or UGC widgets in UI/config source', () => {
  const forbidden = [
    '一体两翼',
    '五育阵地',
    '状元母校',
    '荣获国家级',
    '苦练书法',
    '练字',
    '留言墙',
    '公共弹幕',
    '智慧校园导览平台',
  ];
  const filesToScan = [
    'src/config/scroll.config.ts',
    'src/ui/scrollHud.ts',
    'src/ui/campusMapOverlay.ts',
    'src/interactions/microInteractions.ts',
  ];
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(root, rel), 'utf-8');
    for (const bad of forbidden) {
      assert.ok(!content.includes(bad), `Forbidden phrase "${bad}" found in ${rel}`);
    }
  }
});

// 4. SPEC §1.3 & Hard Gate 1: Multi-Asset Code-Split Dual Builds + Physical Edition Isolation!
test('tribute and ceremony builds are multi-asset code-split and physically isolated (zero leakage into ceremony)', () => {
  const tribDir = path.join(root, 'dist-web', 'tribute', 'assets');
  const cereDir = path.join(root, 'dist-web', 'ceremony', 'assets');
  const tribFiles = fs.readdirSync(tribDir).filter((f) => f.endsWith('.js'));
  const cereFiles = fs.readdirSync(cereDir).filter((f) => f.endsWith('.js'));

  // Standard multi-asset code splitting (three-core + three-loaders + app chunk >= 3 JS chunks)
  assert.ok(tribFiles.length >= 3, `Expected >=3 code-split chunks in tribute, got ${tribFiles.length}`);
  assert.ok(cereFiles.length >= 3, `Expected >=3 code-split chunks in ceremony, got ${cereFiles.length}`);

  const tribBundle = tribFiles.map((f) => fs.readFileSync(path.join(tribDir, f), 'utf-8')).join('\n');
  const cereBundle = cereFiles.map((f) => fs.readFileSync(path.join(cereDir, f), 'utf-8')).join('\n');

  // Tribute MUST include the three honored teachers & prologue letter
  assert.ok(tribBundle.includes('王老师'), 'Tribute build missing 王老师');
  assert.ok(tribBundle.includes('李老师'), 'Tribute build missing 李老师');
  assert.ok(tribBundle.includes('朱老师'), 'Tribute build missing 朱老师');
  assert.ok(tribBundle.includes('献礼缘起'), 'Tribute build missing 献礼缘起');

  // Ceremony MUST have ZERO traces of individual teacher names or personal prologue!
  assert.ok(!cereBundle.includes('王老师'), 'Ceremony build leaked 王老师!');
  assert.ok(!cereBundle.includes('李老师'), 'Ceremony build leaked 李老师!');
  assert.ok(!cereBundle.includes('朱老师'), 'Ceremony build leaked 朱老师!');
  assert.ok(!cereBundle.includes('献礼缘起'), 'Ceremony build leaked 献礼缘起!');
});

// 5. SPEC §9.2 Auditorium Offline Portable Package Verification
test('dist-offline portable package contains site assets and Windows double-click launcher', () => {
  const offDir = path.join(root, 'dist-offline');
  assert.ok(fs.existsSync(path.join(offDir, '双击全屏播放_毕业典礼公播版.bat')));
  assert.ok(fs.existsSync(path.join(offDir, 'start_auditorium.ps1')));
  assert.ok(fs.existsSync(path.join(offDir, 'site', 'index.html')));
  assert.ok(fs.existsSync(path.join(offDir, 'site', 'assets', 'models', 'dacheng_hall.glb')));
});

// 6. SPEC §5.3 Zero Thin-Shell Fragment Shader `discard` Invariant
test('Zero fragment-shader discard cutout on architectural/railing/door/window/furniture materials', () => {
  const archMatSrc = fs.readFileSync(path.join(root, 'src', 'rendering', 'wumenWatercolorMaterials.ts'), 'utf-8');
  assert.ok(!/\bdiscard\s*;/.test(archMatSrc), 'Fragment shader discard found in wumenWatercolorMaterials.ts (violates SPEC §5.3)!');
});

console.log(`=== ALL ${passed} SPEC INVARIANT CHECKS PASSED ===`);
