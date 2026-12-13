// Dimensional lots: Meshy-generated GLB objects in the inspection ritual.
// The catalogue engraving is the plate; the object is what you examine.
// Everything here is progressive enhancement — the flat engraving is the
// poster, the fallback, and the failure state. No 3D, no WebGL, slow network:
// the card still reads exactly as it did before.

const MODEL_PATHS = {
  astrolabe: '/models/astrolabe.glb',
  fan: '/models/fan.glb',
  reliquary: '/models/reliquary.glb',
  clock: '/models/clock.glb',
};

export function lotKeyFor(meta) {
  const title = String(meta?.title || '').toLowerCase();
  if (title.includes('astrolabe')) return 'astrolabe';
  if (title.includes('fan')) return 'fan';
  if (title.includes('reliquary')) return 'reliquary';
  if (title.includes('clock')) return 'clock';
  return null;
}

export function hasLotModel(meta) {
  const key = lotKeyFor(meta);
  return key ? key in MODEL_PATHS : false;
}

let viewerModulePromise = null;
function loadModelViewer() {
  if (!viewerModulePromise) {
    viewerModulePromise = import('@google/model-viewer').then(() => {
      const ctor = window.customElements.get('model-viewer');
      if (ctor) {
        // decoder is vendored — no CDN dependency, works offline-first.
        // must be set before any element is created, hence inside the import resolution.
        try { ctor.dracoDecoderLocation = '/vendor/draco/'; } catch (_) { /* older builds */ }
      }
    }).catch((err) => {
      viewerModulePromise = null;
      throw err;
    });
  }
  return viewerModulePromise;
}

// Probe once whether a model file actually exists, so a missing glb never
// surfaces as a broken viewer — the engraving simply stays.
const availability = new Map();
async function modelAvailable(key) {
  if (!availability.has(key)) {
    availability.set(key, fetch(MODEL_PATHS[key], { method: 'HEAD' })
      .then((res) => res.ok)
      .catch(() => false));
  }
  return availability.get(key);
}

// Hydrate any inspect-card 3d containers rendered into the DOM.
// Safe to call after every render: containers already upgraded are skipped
// by virtue of being replaced wholesale; fresh ones get exactly one viewer.
export async function hydrateLot3d() {
  const containers = document.querySelectorAll('[data-lot3d-key]:not([data-lot3d-done])');
  if (!containers.length) return;
  for (const container of containers) {
    container.dataset.lot3dDone = 'pending';
    const key = container.dataset.lot3dKey;
    if (!MODEL_PATHS[key]) continue;
    if (!(await modelAvailable(key))) {
      container.dataset.lot3dDone = 'unavailable';
      continue;
    }
    try {
      await loadModelViewer();
    } catch (_) {
      container.dataset.lot3dDone = 'failed';
      continue;
    }
    if (!container.isConnected) continue;
    const mv = document.createElement('model-viewer');
    mv.src = MODEL_PATHS[key];
    mv.setAttribute('camera-controls', '');
    mv.setAttribute('auto-rotate', '');
    mv.setAttribute('rotation-per-second', '14deg');
    mv.setAttribute('interaction-prompt', 'none');
    mv.setAttribute('camera-orbit', '-24deg 74deg auto');
    mv.setAttribute('min-camera-orbit', 'auto auto 40%');
    mv.setAttribute('max-camera-orbit', 'auto auto 160%');
    mv.setAttribute('exposure', '1.12');
    mv.setAttribute('shadow-intensity', '0');
    mv.setAttribute('alt', 'The lot, dimensional — drag to examine');
    mv.className = 'lot3d-viewer';
    mv.addEventListener('load', () => {
      container.classList.add('is-live');
    }, { once: true });
    mv.addEventListener('error', () => {
      container.classList.remove('is-live');
      mv.remove();
    }, { once: true });
    container.appendChild(mv);
    container.dataset.lot3dDone = 'yes';
  }
}
