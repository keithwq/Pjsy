import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { fact } from '../content/facts.js';
import { sampleGroundFast } from '../world/campusRegistry.js';
import { getContactShadowTexture } from '../materials/pbrMaterials.js';

// One controller owns the camera from entry until a handoff to navigation.
// Scene transitions can finish out of order, including after a new visit.
export const stops = {
  welcome: { place: 'mod_panchi', facts: ['pinning', 'badge'], back: null },
  bridge: { place: 'mod_panchi', facts: ['move', 'works', 'hall'], back: 'welcome' },
  waiting: { place: 'mod_panchi', back: 'memory' },
  window: {
    place: 'mod_classroom_inside', back: 'choose', label: '教室窗边',
    eye: [63.30, 5.58, -39.66], look: [56.60, 3.86, -33.10],
    farewell: '那本书后来读完了。毕业这天，我又看了一眼窗边，想起每天等我一起翻页的人。',
    stay: '留在窗边',
    line: '下课了。我把书摊在窗边，等同桌回来，接着读昨天那一页。',
  },
  tree: {
    place: 'mod_courtyard', back: 'choose', label: '银杏树下',
    eye: [-13.2, 1.40, 9.4], look: [-16.15, 4.1, 5.6],
    farewell: '毕业了。翻开书，那片最小的叶子还在。抬头看看，树上又长出了好多片。',
    stay: '留在树下',
    line: '我们比赛找最小的银杏叶。你找到的那片，刚好能夹进我的书里。',
  },
};

const meetingStages = ['waiting', 'meeting', 'together'];
const meetingDuration = 5.4;

export function computeGazeAngles(selfPos, selfYaw, selfEyeH, targetPos, weight, nod = 0) {
  const dx = targetPos[0] - selfPos[0];
  const dy = targetPos[1] - (selfPos[1] + selfEyeH);
  const dz = targetPos[2] - selfPos[2];
  const hDist = Math.max(0.2, Math.hypot(dx, dz));
  const relYaw = Math.atan2(Math.sin(Math.atan2(dx, dz) - selfYaw), Math.cos(Math.atan2(dx, dz) - selfYaw));
  return {
    yawRad: THREE.MathUtils.clamp(relYaw, -0.48, 0.48) * weight,
    pitchRad: THREE.MathUtils.clamp(-Math.atan2(dy, hDist), -0.22, 0.20) * weight + nod,
  };
}

export function memoryPage({ stage, choice, solo, paused, highEye }) {
  if (stage === 'waiting') {
    const memory = fact('pinning').source
      ? '我上六年级了。入学礼上，我给新同学佩了章。走到桥边，新同学放慢了脚步。'
      : '新同学站在桥边，脚步慢了下来。我往旁边让了半步。';
    return ['桥边等候 · 艺术创作', '现在，轮到我等你了',
      solo ? '同伴暂时没加载出来。想象自己在泮桥边为新同学留出半步。' : memory,
      [['greet', '等一等新同学'], ['eye', highEye ? '蹲下看' : '站高看'], ['memory', '回到刚才']]];
  }
  if (stage === 'meeting') {
    return ['迎新 · 艺术创作', '“这边，跟我走！”', '等新同学走到身边，再一起上桥。',
      [['pause', paused ? '继续走' : '暂停'], ['skip', '直接同行']]];
  }
  if (stage === 'together') {
    return ['迎新 · 艺术创作', '这次，我们并肩走', '“等你呢，一起走吧！”这句话，现在换我来说。',
      [['farewell', '毕业那天，再回头'], ['memory', '回到刚才']]];
  }
  if (stage === 'farewell') {
    const stop = stops[choice];
    return ['毕业那天 · 艺术创作', '再看一眼' + stop.label, stop.farewell,
      [['stay', stop.stay], ['change', '换个地方'], ['restart', '再走一次']]];
  }
  if (stage === 'choose') {
    return ['今天 · 艺术创作', '我想再停一会儿', '如果只挑一个地方带朋友去，你会选哪儿？',
      [['window', stops.window.label], ['tree', stops.tree.label], ['back', '回桥顶']]];
  }
  if (stage === 'memory') {
    const stop = stops[choice];
    return ['课间 · 艺术创作', stop.label, stop.line, [['wait', '去桥边迎新'], ['change', '换个地方'], ['back', '回桥顶']]];
  }
}

export function createGiftRoute(host) {
  let generation = 0;
  let stage = null;
  let paused = false;
  let progress = 0;
  let lift = 0;
  let timer;
  let solo = false;
  let choice = null;
  let meeting = 0;
  let guardUntil = 0;
  let highEye = false;
  let visitedPast = false;
  let pendingLoad = false;
  let targetCompareEra = null;

  function state() {
    const stop = stage === 'memory' || stage === 'farewell' ? stops[choice] : stops[stage] || stops.bridge;
    const era = host.era();
    const place = era === 'ancient' ? 'anc_panchi' : stop.place;
    return { stage, paused, progress, lift, solo, visitedPast, meeting, highEye, choice, place, era };
  }

  function show(next) {
    const entering = next !== stage;
    stage = next;
    host.render(state());
    if (entering && next === 'farewell' && !document.hidden) {
      host.soundscape.playBell('story_farewell');
    }
  }

  function invalidate() {
    clearTimeout(timer);
    pendingLoad = false;
    targetCompareEra = null;
    generation++;
    host.cancelPending();
  }

  function stop() {
    if (!stage) return;
    invalidate();
    stage = null;
    choice = null;
    host.release();
    host.render(state());
  }

  async function prepare() {
    if (stage === 'loading' && pendingLoad) return;
    invalidate();
    pendingLoad = true;
    const ticket = generation;
    paused = false;
    progress = 0;
    solo = false;
    meeting = 0;
    highEye = false;
    guardUntil = 0;
    visitedPast = false;
    choice = null;
    show('loading');
    const fail = () => {
      if (ticket !== generation) return;
      invalidate();
      show('unavailable');
    };
    timer = setTimeout(fail, 12000);
    try {
      if (!await host.prepare() || ticket !== generation) return fail();
      clearTimeout(timer);
      pendingLoad = false;
      show('welcome');
    } catch {
      fail();
    }
  }

  async function compare(era) {
    if (stage === 'switching' && targetCompareEra === era) return;
    invalidate();
    targetCompareEra = era;
    const ticket = generation;
    show('switching');
    const fallback = () => {
      if (ticket !== generation) return;
      invalidate();
      show('pair');
    };
    timer = setTimeout(fallback, 9000);
    let result;
    try { result = await host.switchEra(era); }
    catch { return fallback(); }
    if (ticket !== generation) return;
    clearTimeout(timer);
    targetCompareEra = null;
    if (result !== era) return fallback();
    if (era === 'ancient') visitedPast = true;
    show(era === 'ancient' ? 'past' : 'bridge');
  }

  function act(action) {
    if (!stage) return;
    if (action === 'exit') return host.exit();
    if (stage === 'loading') return;
    if (stage === 'together' && performance.now() < guardUntil) return;
    if (stage === 'unavailable' && action === 'retry') return prepare();
    if (stage === 'unavailable' && action === 'solo' && host.era() === 'modern') {
      solo = true;
      return show('welcome');
    }
    if (['bridge', 'switching', 'past', 'pair'].includes(stage)) {
      if (stage === 'switching' && action === 'retry') return;
      if (action === 'today') return compare('modern');
      if (action === 'past') return compare('ancient');
      if (action === 'retry') return compare(host.era() === 'modern' ? 'ancient' : 'modern');
    }
    if ((stage === 'bridge' || stage === 'welcome') && action === 'choose') {
      progress = 1;
      return show('choose');
    }
    if (stage === 'choose' && (action === 'tree' || action === 'window')) {
      choice = action;
      return show('memory');
    }
    if (stage === 'together' && action === 'farewell') return show('farewell');
    if (stage === 'farewell') {
      if (!['restart', 'change', 'stay'].includes(action)) return;
      host.soundscape.cancelBell();
      if (action === 'restart') return prepare();
      if (action === 'change') return show('choose');
      if (action === 'stay') {
        const selected = stops[choice];
        stop();
        return host.stay(selected);
      }
    }
    if (stage === 'memory' && action === 'wait') {
      meeting = 0;
      return show('waiting');
    }
    if (stage === 'waiting' && action === 'eye') {
      highEye = !highEye;
      return show(stage);
    }
    if (stage === 'waiting' && action === 'greet') {
      if (!host.reduced() && !solo) return show('meeting');
      meeting = meetingDuration;
      guardUntil = performance.now() + 380;
      return show('together');
    }
    // A second tap can land on a newly rendered control at the same position.
    if (stage === 'meeting' && meeting < .36 && (action === 'skip' || action === 'pause')) return;
    if (stage === 'meeting' && action === 'skip') {
      meeting = meetingDuration;
      guardUntil = performance.now() + 380;
      paused = false;
      return show('together');
    }
    if (stage === 'meeting' && action === 'pause') {
      paused = !paused;
      return show(stage);
    }
    if (meetingStages.includes(stage) && action === 'memory') {
      paused = false;
      return show('memory');
    }
    if (stage === 'memory' && action === 'change') return show('choose');
    if ((stage === 'choose' || stage === 'memory') && action === 'back') return show('bridge');
    if (stage === 'bridge' && action === 'back') {
      progress = 0;
      return show('welcome');
    }
    if (!['welcome', 'walking', 'looking'].includes(stage)) return;
    if (action === 'skip' || (action === 'follow' && host.reduced())) {
      paused = false;
      progress = 1;
      return show('bridge');
    }
    if (action === 'follow' && stage === 'welcome') return show('walking');
    if (action === 'pause' && (stage === 'walking' || stage === 'looking')) {
      paused = !paused;
      show(stage);
    }
  }

  return {
    active: () => stage !== null,
    state, act, stop,
    start() {
      stop();
      host.take();
      return prepare();
    },
    update(dt) {
      if (stage === 'meeting' && !paused) {
        meeting = host.reduced() ? meetingDuration : Math.min(meetingDuration, meeting + dt);
        if (meeting === meetingDuration) show('together');
      } else if (stage === 'walking' && !paused) {
        progress = host.reduced() ? 1 : Math.min(1, progress + dt / 6.8);
        if (progress === 1) {
          lift = 0;
          show(host.reduced() || solo ? 'bridge' : 'looking');
        }
      } else if (stage === 'looking' && !paused) {
        lift = host.reduced() ? 1 : Math.min(1, lift + dt / .9);
        if (lift === 1) show('bridge');
      }
      host.frame(state(), paused ? 0 : dt);
    },
  };
}

// The walking camera follows a smooth ramp, but the soles need the actual
// stair treads. Cut a longitudinal profile through the rendered stone once.
function bridgeProfile(scene, x) {
  const stone = scene.getObjectByName('panchi_bridge__granite_stone');
  if (!stone?.geometry) return null;
  stone.updateWorldMatrix(true, false);
  const { index, attributes: { position } } = stone.geometry;
  const point = i => new THREE.Vector3()
    .fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(stone.matrixWorld);
  const segments = [];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const vertices = [point(i), point(i + 1), point(i + 2)];
    const cut = [];
    for (let k = 0; k < 3; k++) {
      const a = vertices[k], b = vertices[(k + 1) % 3];
      if ((a.x < x) !== (b.x < x)) cut.push(a.clone().lerp(b, (x - a.x) / (b.x - a.x)));
    }
    if (cut.length !== 2) continue;
    const [a, b] = cut.sort((a, b) => a.z - b.z);
    if (b.z - a.z > .0001) segments.push({ a, b, slope: (b.y - a.y) / (b.z - a.z) });
  }
  return z => {
    let y = -Infinity;
    for (const s of segments) {
      if (z >= s.a.z && z <= s.b.z) y = Math.max(y, s.a.y + s.slope * (z - s.a.z));
    }
    return Number.isFinite(y) ? y : sampleGroundFast(x, z).y;
  };
}

// Share geometry and textures with the roster, never its pose or AI state.
function makePupil({ rig }, deck) {
  const root = new THREE.Group();
  const model = clone(rig.model);
  root.add(model);
  let lod0 = null;
  let lod1 = null;
  model.traverse(node => {
    if (!node.isSkinnedMesh) return;
    if (node.name.includes('LOD1')) lod1 = node;
    else if (!lod0) lod0 = node;
  });
  if (lod0 && lod1) {
    lod1.bind(lod0.skeleton, lod0.bindMatrix);
    lod1.visible = false;
    lod0.visible = true;
  }
  model.updateMatrixWorld(true);
  const headBone = model.getObjectByName('Head') || model.getObjectByName('head');
  const headLocalUp = new THREE.Vector3(0, 1, 0);
  const headLocalRight = new THREE.Vector3(1, 0, 0);
  if (headBone) {
    const rootQuat = model.getWorldQuaternion(new THREE.Quaternion());
    const headRestInv = headBone.getWorldQuaternion(new THREE.Quaternion()).premultiply(rootQuat.invert()).invert();
    headLocalUp.applyQuaternion(headRestInv).normalize();
    headLocalRight.applyQuaternion(headRestInv).normalize();
  }
  const mixer = new THREE.AnimationMixer(model);
  const body = model.getObjectByName('CharacterBody');
  const footVertices = [];
  const sole = new THREE.Vector3();
  if (body?.isSkinnedMesh) {
    const joints = body.geometry.attributes.skinIndex;
    for (let i = 0; i < joints.count; i++) {
      const bone = body.skeleton.bones[joints.getX(i)];
      if (/^(foot|ball)_[lr]$/.test(bone?.name)) footVertices.push(i);
    }
  }
  const up = new THREE.Vector3(0, 1, 0);
  const inverseTurn = new THREE.Quaternion();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(.76, .76),
    new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: .5, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .012;
  root.add(shadow);
  let current;
  let baseHeadQuat = null;
  return {
    root,
    pose(x, z, yaw, action, dt, still, stride = 1, gaze = null) {
      root.visible = true;
      const ground = sampleGroundFast(x, z).y;
      root.position.set(x, ground, z);
      root.rotation.y = yaw;
      const slope = (sampleGroundFast(x, z + .05).y - sampleGroundFast(x, z - .05).y) * 10;
      shadow.rotation.set(-Math.PI / 2 - Math.atan(slope), 0, 0);
      shadow.quaternion.premultiply(inverseTurn.setFromAxisAngle(up, -yaw));
      const next = mixer.clipAction(rig.actions[action].getClip());
      next.timeScale = action === 'Walk' ? 1.3 * stride : 1;
      if (next !== current) {
        next.reset().setEffectiveWeight(1).play();
        if (action === 'Wave') {
          next.setLoop(THREE.LoopOnce, 1);
          next.clampWhenFinished = true;
        }
        if (current) {
          if (still || !dt) current.stop();
          else current.crossFadeTo(next, .18, false);
        }
        current = next;
        if (still && action === 'Wave') next.time = .55;
      }
      if (headBone && baseHeadQuat) headBone.quaternion.copy(baseHeadQuat);
      mixer.update(still ? 0 : dt);
      if (headBone) {
        if (!baseHeadQuat) baseHeadQuat = headBone.quaternion.clone();
        else baseHeadQuat.copy(headBone.quaternion);
      }
      if (footVertices.length) {
        const onBridge = deck && z < 26.7;
        root.updateMatrixWorld(true);
        let lift = -Infinity;
        for (const i of footVertices) {
          body.getVertexPosition(i, sole).applyMatrix4(body.matrixWorld);
          const surface = onBridge ? deck(sole.z) : apronHeight(sole.x, sole.z, ground);
          lift = Math.max(lift, surface - sole.y);
        }
        root.position.y += lift + .003;
        const surface = onBridge ? deck(z) : apronHeight(x, z, ground);
        shadow.position.y = (surface - root.position.y + .012) / root.scale.y;
      } else {
        shadow.position.y = .012;
      }
      if (headBone && gaze && (gaze.weight > .005 || Math.abs(gaze.nod || 0) > .005)) {
        const selfEyeH = 1.30 * root.scale.y;
        const { yawRad, pitchRad } = computeGazeAngles(
          [root.position.x, root.position.y, root.position.z],
          yaw,
          selfEyeH,
          gaze.target,
          gaze.weight,
          gaze.nod || 0
        );
        if (Math.abs(yawRad) > .002) headBone.rotateOnAxis(headLocalUp, yawRad);
        if (Math.abs(pitchRad) > .002) headBone.rotateOnAxis(headLocalRight, pitchRad);
      }
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      model.traverse(node => node.skeleton?.dispose());
      shadow.geometry.dispose();
      shadow.material.dispose();
      root.removeFromParent();
    },
  };
}

// Match the straight edges of the 40-sided plazaRing in ground.js. Treating
// either rim as a circle can lift the whole pupil by 8 mm one step too early.
const sector = 2 * Math.PI / 40;
const edgeScale = Math.cos(sector / 2);
const innerEdge = 4.4 * edgeScale;
const outerEdge = 5.2 * edgeScale;
function apronHeight(x, z, ground) {
  const dz = z - 35.5;
  const radiusSq = x * x + dz * dz;
  if (radiusSq < innerEdge ** 2 || radiusSq > 5.2 ** 2) return ground;
  if (radiusSq >= 4.4 ** 2 && radiusSq <= outerEdge ** 2) return .028;
  // Only shoes within the narrow rim bands need the exact edge normal.
  const normal = (Math.floor(Math.atan2(dz, x) / sector) + .5) * sector;
  const distance = x * Math.cos(normal) + dz * Math.sin(normal);
  return distance >= innerEdge && distance <= outerEdge ? .028 : ground;
}

// Observe from the bridge, facing the entrance. Both pupils stay on the apron.
function showMeeting(camera, pupils, t, highEye, dt, still) {
  const round = (start, end) => THREE.MathUtils.smoothstep(t, start, end);
  const stepAside = round(.55, 1.15);
  const approach = THREE.MathUtils.clamp((t - .35) / 1.70, 0, 1);
  const advance = Math.max(0, t - 3.45) * 1.06;
  const x = camera.aspect > 1.6 ? -1.5 : 0;
  // Leave room for both sleeves at the nearest stop on tall phones.
  const eyeZ = 25.1 - THREE.MathUtils.clamp(4.3 * (.54 / camera.aspect - 1), 0, 1.7);
  camera.position.set(0, sampleGroundFast(0, eyeZ).y + (highEye ? 1.72 : 1.28), eyeZ);
  camera.lookAt(x, camera.aspect < .8 ? .05 : .44, 31.4 - advance);
  const [older, younger] = pupils;
  if (!older || !younger) return;
  const done = t >= meetingDuration;
  const ox = -.22 - .45 * stepAside;
  const oz = 31.45 - advance;
  const yx = .67;
  const yz = 34.12 - approach * 2.48 - advance;
  const olderYaw = THREE.MathUtils.lerp(.23 + .72 * round(1.55, 2.08), Math.PI, round(3.00, 3.60));
  const youngerYaw = THREE.MathUtils.lerp(Math.PI + .18 + .67 * round(1.80, 2.22), Math.PI, round(3.05, 3.60));
  const gazeW = done || still ? 0 : t === 0 ? .65 : (1 - round(3.05, 3.55));
  const nodWave = (start, dur) => (t > start && t < start + dur) ? Math.sin(Math.PI * (t - start) / dur) : 0;
  const olderNod = still || done ? 0 : .16 * nodWave(2.15, .50);
  const youngerNod = still || done ? 0 : .20 * nodWave(2.60, .50);
  const olderPos = [ox, sampleGroundFast(ox, oz).y + 1.30, oz];
  const youngerPos = [yx, sampleGroundFast(yx, yz).y + 1.09, yz];
  older.pose(ox, oz, olderYaw,
    t === 0 || done ? 'Idle' : t < 1.85 ? 'Wave' : t < 3.45 ? 'Idle' : 'Walk',
    dt, still, 1, { target: youngerPos, weight: gazeW, nod: olderNod });
  younger.pose(yx, yz, youngerYaw,
    t < .35 || done ? 'Idle' : t < 2.05 || t >= 3.45 ? 'Walk' : 'Idle',
    dt, still, 1, { target: olderPos, weight: gazeW, nod: youngerNod });
}

export function createStoryScene(scene, camera) {
  const pupils = [];
  const deck = bridgeProfile(scene, -.42);
  return {
    cast(roster) {
      if (pupils.length) return;
      for (const actor of roster.filter(a => a.role === 'student').slice(0, 2)) {
        const pupil = makePupil(actor, pupils.length ? null : deck);
        pupil.root.scale.setScalar(pupils.length === 0 ? 1 : .84);
        pupils.push(pupil);
        scene.add(pupil.root);
      }
    },
    clear() {
      for (const pupil of pupils) pupil.dispose();
      pupils.length = 0;
    },
    positions: () => pupils.filter(p => p.root.visible).map(p => p.root.position.toArray()),
    frame({ stage, progress, lift, solo, era, choice, meeting, highEye }, dt, still) {
      for (const pupil of pupils) pupil.root.visible = false;
      if (meetingStages.includes(stage)) {
        showMeeting(camera, pupils, meeting, highEye, dt, still);
        return;
      }
      if (stage === 'memory' || stage === 'farewell') {
        const stop = stops[choice];
        camera.position.set(...stop.eye);
        camera.lookAt(...stop.look);
        return;
      }
      const z = 30 - progress * 10.5;
      const eye = sampleGroundFast(0, z, era).y + 1.38;
      camera.position.set(0, eye, z);
      camera.lookAt(0, eye + 1.4, z - 32);
      const followHeight = .67;
      if (stage === 'looking') {
        const t = lift * lift * (3 - 2 * lift);
        const low = sampleGroundFast(0, z - 4.6, era).y + followHeight - eye;
        const side = camera.aspect > 1.6 ? .24 : -.18;
        camera.lookAt(side * (1 - t), eye + low * (1 - t) + t * 4.6 * 1.4 / 32, z - 4.6);
      }
      const guide = pupils[0];
      if (!guide) return;
      if (stage === 'looking') {
        guide.pose(-.42, z - 4.6 - lift * 1.4, Math.PI, 'Walk', dt, still);
      } else if (!solo && (stage === 'welcome' || stage === 'walking')) {
        const turn = Math.min(1, progress * 10);
        // Follow the pupil over the crest. A level gaze loses them behind
        // the caption as soon as the far slope falls away.
        // Start above the steps on the continuous span. Slow the guide's
        // gait in proportion to the closing distance as the child catches up.
        const catchUp = Math.min(1, progress / .82);
        const lead = 2.2 * (1 - THREE.MathUtils.smoothstep(catchUp, 0, 1));
        const stride = 1 - 2.2 * 6 * catchUp * (1 - catchUp) / (.82 * 10.5);
        const guideZ = z - 4.6 - lead;
        const guideGround = sampleGroundFast(0, guideZ, era).y;
        const framing = THREE.MathUtils.lerp(.25, followHeight, THREE.MathUtils.smoothstep(progress, 0, .24));
        camera.lookAt(camera.aspect > 1.6 ? .24 : -.18, guideGround + framing, guideZ);
        guide.pose(-.42, guideZ, .09 + turn * (Math.PI - .09),
          stage === 'welcome' ? 'Wave' : 'Walk', dt, still, stride,
          {
            target: [camera.position.x, camera.position.y, camera.position.z],
            weight: still ? 0 : stage === 'welcome' ? .70 : Math.max(0, .70 * (1 - progress / .08)),
          });
      }
    },
  };
}
