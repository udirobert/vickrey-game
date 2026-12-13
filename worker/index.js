// Vickrey Perfect Seal — worker entry.
// Serves static assets for everything except /api/clerk-voice, which generates
// the clerk's personalized lines live through ElevenLabs. The key never leaves
// the worker; the client carries no credentials.
//
// Abuse posture: the client cannot supply text. It supplies a beat name and a
// signed name; the line is constructed here from fixed templates, so the only
// audio this endpoint can ever produce is variations of two greetings. Edge
// caching means repeat names cost nothing after first generation.

import clerkVoice from '../audio-pipeline/clerk-voice.json';

const EL_TTS = 'https://api.elevenlabs.io/v1/text-to-speech';
const MODEL = 'eleven_v4';
const NAME_MAX = 24;

function sanitizeName(raw) {
  if (typeof raw !== 'string') return null;
  // letters, numbers, spaces and the punctuation a stairwell name might carry
  const cleaned = raw
    .replace(/[^\p{L}\p{N} '\-_.,]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX);
  return cleaned.length >= 2 ? cleaned : null;
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function clerkVoiceResponse(request, env, ctx) {
  const url = new URL(request.url);
  const beat = url.searchParams.get('beat') || '';
  const template = clerkVoice.beats[beat];
  if (!template) return json(400, { error: 'unknown beat' });
  const name = sanitizeName(url.searchParams.get('name') || '');
  if (!name) return json(400, { error: 'name required' });
  if (!env.ELEVENLABS_API_KEY) return json(503, { error: 'voice unavailable' });

  // edge-cache key: the canonical URL for this exact beat+name. Cache API
  // needs a URL-shaped key; normalized so casing/spacing dedupe.
  const cacheKey = new URL(url.origin + '/api/clerk-voice');
  cacheKey.searchParams.set('beat', beat);
  cacheKey.searchParams.set('name', name.toLowerCase());
  const cache = caches.default;
  const cached = await cache.match(cacheKey.toString());
  if (cached) return cached;

  const text = template.replace('{name}', name);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  let upstream;
  try {
    upstream = await fetch(`${EL_TTS}/${clerkVoice.voice_id}?output_format=mp3_44100_128`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        text,
        model_id: MODEL,
        voice_settings: { stability: 0.55, similarity_boost: 0.75, style: 0.45, use_speaker_boost: true },
      }),
    });
  } catch {
    clearTimeout(timeout);
    return json(502, { error: 'voice upstream unreachable' });
  }
  clearTimeout(timeout);

  if (!upstream.ok) {
    // credits exhausted, voice revoked, model unavailable — the client's
    // prebaked fallback covers all of these; nothing here is fatal
    return json(502, { error: 'voice upstream declined' });
  }
  const audio = await upstream.arrayBuffer();
  if (audio.byteLength < 1000) return json(502, { error: 'voice upstream empty' });

  const res = new Response(audio, {
    status: 200,
    headers: {
      'content-type': 'audio/mpeg',
      // personalized but pseudonymous; a year in edge cache is fine — the
      // same name always renders the same line
      'cache-control': 'public, max-age=31536000, immutable',
      'x-clerk-live': '1',
    },
  });
  ctx.waitUntil(cache.put(cacheKey.toString(), res.clone()));
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/clerk-voice') {
      if (request.method !== 'GET') return json(405, { error: 'method not allowed' });
      return clerkVoiceResponse(request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
