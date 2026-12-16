import * as THREE from 'three';

/* global __ASSET_VERSION__, __ASSET_VERSIONS__ */
const ASSET_VER = typeof __ASSET_VERSION__ !== 'undefined' ? __ASSET_VERSION__ : '1';
const ASSET_VERSIONS = typeof __ASSET_VERSIONS__ !== 'undefined' ? __ASSET_VERSIONS__ : null;

export function assetUrl(relPath) {
  const clean = relPath.startsWith('/') ? relPath.slice(1) : relPath;
  const ver = (ASSET_VERSIONS && ASSET_VERSIONS[clean]) || ASSET_VER;
  return `${import.meta.env.BASE_URL}${clean}?v=${ver}`;
}

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: '流畅',
    desc: '手机、微信与老旧核显极速省电',
    maxDpr: 1.0,
    targetFps: 42,
    shadowSize: 1024,
    shadowFrustum: 58,
    shadowType: THREE.PCFShadowMap,
    treeCanopyShadow: false,
    useHdri: false,
    usePointLights: false,
    useDetailMaps: false,
    canvasTexScale: 0.5,
    useBloom: false,
    maxActors: 20,
    maxEbikes: 10,
    maxAnisotropy: 2,
    npcFarThrottle: true,
    lod1Distance: 13,
    fallingLeaves: 36,
    disposeInactiveEra: true,
  },
  balanced: {
    id: 'balanced',
    label: '核显均衡',
    desc: '默认推荐：普通办公电脑核显流畅写实',
    maxDpr: 1.0,
    targetFps: 60,
    shadowSize: 1024,
    shadowFrustum: 76,
    shadowType: THREE.PCFShadowMap,
    treeCanopyShadow: true,
    useHdri: false,
    usePointLights: false,
    useDetailMaps: false,
    canvasTexScale: 0.75,
    useBloom: false,
    maxActors: 38,
    maxEbikes: 14,
    maxAnisotropy: 4,
    npcFarThrottle: true,
    lod1Distance: 19,
    fallingLeaves: 80,
    disposeInactiveEra: false,
  },
  high: {
    id: 'high',
    label: '臻享',
    desc: '高分辨率、软阴影与泛光特效（独显）',
    maxDpr: 1.5,
    targetFps: 0,
    shadowSize: 2048,
    shadowFrustum: 104,
    shadowType: THREE.PCFSoftShadowMap,
    treeCanopyShadow: true,
    useHdri: true,
    usePointLights: true,
    useDetailMaps: true,
    canvasTexScale: 1.0,
    useBloom: true,
    maxActors: 58,
    maxEbikes: 24,
    maxAnisotropy: 8,
    npcFarThrottle: false,
    lod1Distance: 30,
    fallingLeaves: 150,
    disposeInactiveEra: false,
  },
};

export function detectHardwareProfile() {
  if (typeof window === 'undefined') {
    return { isMobile: false, isLowMemory: false, antialias: true, powerPreference: 'high-performance' };
  }
  const ua = navigator?.userAgent || '';
  const isTouchMobile =
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    window.innerWidth <= 820 ||
    /Android|iPhone|iPad|iPod|MicroMessenger|Mobile/i.test(ua);
  const devMem = Number(navigator?.deviceMemory || 8);
  const cores = Number(navigator?.hardwareConcurrency || 8);
  const isLowMemory = isTouchMobile || devMem <= 4 || cores <= 4;
  const highDprMobile = isTouchMobile && (window.devicePixelRatio || 1) >= 2.0;

  return {
    isMobile: isTouchMobile,
    isLowMemory,
    antialias: !highDprMobile && devMem > 2,
    powerPreference: isTouchMobile ? 'default' : 'high-performance',
  };
}

export function detectDefaultQuality(renderer) {
  const hw = detectHardwareProfile();
  if (hw.isMobile || (typeof navigator !== 'undefined' && Number(navigator.deviceMemory || 8) <= 4)) {
    return 'low';
  }

  let gpuName = '';
  try {
    const gl = renderer?.getContext?.();
    const dbg = gl?.getExtension?.('WEBGL_debug_renderer_info');
    if (dbg) {
      gpuName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    }
  } catch {
    // Ignore context query errors
  }

  const lower = gpuName.toLowerCase();
  if (/swiftshader|llvmpipe|software|adreno|mali|powervr|uhd graphics 6[0123]0|hd graphics [456]/.test(lower)) {
    return 'low';
  }

  return 'balanced';
}

/**
 * Schedules non-urgent background work (such as idle prefetching) using Prioritized Task Scheduling
 * with graceful zero-dependency fallback on Safari / legacy WebViews.
 */
export function scheduleBackgroundTask(callback, delayMs = 0) {
  const run = () => {
    if (typeof window !== 'undefined' && 'scheduler' in window && typeof window.scheduler?.postTask === 'function') {
      window.scheduler.postTask(callback, { priority: 'background' });
    } else if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => callback(), { timeout: 2500 });
    } else {
      setTimeout(callback, 32);
    }
  };
  if (delayMs > 0) {
    setTimeout(run, delayMs);
  } else {
    run();
  }
}

export function yieldToMain() {
  if (typeof window !== 'undefined' && 'scheduler' in window && typeof window.scheduler?.yield === 'function') {
    return window.scheduler.yield();
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Retries transient network errors (e.g. HTTP/2 stream resets on slow links) with exponential backoff
 * and per-attempt timeout abort protection.
 */
export async function loadWithRetry(task, { retries = 2, baseDelayMs = 300, timeoutMs = 8000 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = timeoutMs > 0 && controller
      ? setTimeout(() => controller.abort(new Error(`Timeout after ${timeoutMs}ms`)), timeoutMs)
      : null;
    try {
      return await task(controller?.signal);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * (attempt + 1)));
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr;
}

/**
 * Runs async work over items with bounded concurrency to avoid saturating low-bandwidth pipes.
 */
export async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}
