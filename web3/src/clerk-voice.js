// Runtime clerk voice — the layered-fallback design:
//
//   layer 1: personalized line generated live by the worker (clerk says your name)
//   layer 2: prebaked generic line, same voice, same words minus the name
//   layer 3: text only — the game as it always was
//
// Credits running out, the worker being down, upstream declining — all of
// these land on layer 2 silently. Layer 2 is bundled with the game and costs
// nothing, so the feature can never die.
//
// Caching: browser Cache API per (beat, name); the same request also hits the
// worker's edge cache, so repeat greetings cost no credits anywhere.

import { playVoice, playVoiceData } from './audio.js';

const CACHE_NAME = 'vickrey-clerk-voice-v1';
const FETCH_TIMEOUT_MS = 11000;

function clerkUrl(beat, name) {
  const params = new URLSearchParams({ beat, name });
  return `/api/clerk-voice?${params.toString()}`;
}

async function cacheStore() {
  try {
    if (!('caches' in window)) return null;
    return await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

// warm both caches without playing — fired at boot for returning players so
// the greeting is instant by the time the room is entered
export function prefetchClerkLine(beat, name) {
  if (!name) return;
  const url = clerkUrl(beat, name);
  (async () => {
    try {
      const store = await cacheStore();
      if (store && await store.match(url)) return;
      const res = await fetch(url);
      if (res.ok && store) await store.put(url, res.clone());
    } catch { /* warming is best-effort */ }
  })();
}

// speak a clerk beat, personalized if the live service is up, generic if not.
// never throws, never blocks gameplay — fire and forget.
export async function speakClerk(beat, name) {
  const fallback = () => playVoice(`clerk-${beat}-generic`);
  if (!name) { fallback(); return; }
  const url = clerkUrl(beat, name);
  try {
    const store = await cacheStore();
    let res = store ? await store.match(url) : null;
    if (!res) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        res = await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }
      if (res.ok && store) store.put(url, res.clone()).catch(() => {});
    }
    if (!res || !res.ok) { fallback(); return; }
    const data = await res.arrayBuffer();
    if (data.byteLength < 1000) { fallback(); return; }
    playVoiceData(`clerk-${beat}-live`, data);
  } catch {
    fallback();
  }
}
