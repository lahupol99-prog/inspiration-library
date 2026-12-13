/* Voyci → ElevenLabs HTTP API (browser).
   Checked against the docs and a live preflight on 13 Dec 2026:
   api.elevenlabs.io answers OPTIONS with Allow-Origin *, Allow-Headers *,
   and POST, DELETE, GET — so these calls work from a static page.
   POST /v1/voices/add          multipart: name, files     header xi-api-key
   DELETE /v1/voices/{voice_id}
   POST /v1/text-to-speech/{voice_id}   JSON: text, model_id
   GET /v1/user                 key check only
   The multipart body must not set Content-Type; the browser adds the boundary.
   language_code is omitted: it is unsupported on eleven_multilingual_v2,
   which detects Hindi and the other languages from the text. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.VoyciAPI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const BASE = 'https://api.elevenlabs.io/v1';
  const ORIGIN = 'https://api.elevenlabs.io';
  const MIN_SECONDS = 10;
  const GUIDE_MIN = 15;
  const GUIDE_MAX = 20;
  const LONG_SECONDS = 180;
  const WARN_BYTES = 10 * 1024 * 1024;
  const MAX_BYTES = 25 * 1024 * 1024;

  /* Character limits from https://elevenlabs.io/docs/overview/models (Dec 2026). */
  const MODELS = [
    {
      id: 'eleven_multilingual_v2',
      label: 'Multilingual v2',
      note: 'Default. 29 languages, including Hindi. Steadiest on a cloned voice.',
      limit: 10000
    },
    {
      id: 'eleven_v4',
      label: 'Eleven v4',
      note: 'Highest quality. 90+ languages, including Hindi.',
      limit: 100000
    },
    {
      id: 'eleven_flash_v2_5',
      label: 'Flash v2.5',
      note: 'Faster and cheaper. 32 languages, including Hindi.',
      limit: 40000
    },
    {
      id: 'eleven_v3',
      label: 'Eleven v3',
      note: 'More expressive. 70+ languages. Shorter texts only.',
      limit: 5000
    }
  ];

  function modelById(id) {
    return MODELS.find(m => m.id === id) || MODELS[0];
  }

  function assertEleven(url) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'api.elevenlabs.io') {
      const err = new Error('Refusing to send the API key anywhere but api.elevenlabs.io.');
      err.kind = 'blocked';
      throw err;
    }
  }

  function cloneVoiceRequest({ apiKey, name, file, description }) {
    const body = new FormData();
    body.append('name', name);
    body.append('files', file, file.name || 'sample.wav');
    if (description) body.append('description', description);
    return {
      url: BASE + '/voices/add',
      init: {
        method: 'POST',
        headers: { 'xi-api-key': apiKey },
        body
      }
    };
  }

  function speechRequest({ apiKey, voiceId, text, modelId }) {
    return {
      url: BASE + '/text-to-speech/' + encodeURIComponent(voiceId),
      init: {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg'
        },
        body: JSON.stringify({
          text,
          model_id: modelId || MODELS[0].id
        })
      }
    };
  }

  function deleteVoiceRequest({ apiKey, voiceId }) {
    return {
      url: BASE + '/voices/' + encodeURIComponent(voiceId),
      init: {
        method: 'DELETE',
        headers: { 'xi-api-key': apiKey }
      }
    };
  }

  function userRequest({ apiKey }) {
    return {
      url: BASE + '/user',
      init: {
        method: 'GET',
        headers: { 'xi-api-key': apiKey }
      }
    };
  }

  async function send(req, timeoutMs) {
    assertEleven(req.url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 180000);
    try {
      return await fetch(req.url, { ...req.init, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function readJson(res) {
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); }
    catch { return { detail: { message: text.slice(0, 400) } }; }
  }

  function extract(payload) {
    const detail = payload && payload.detail;
    if (typeof detail === 'string') return { code: '', status: '', type: '', message: detail, requestId: '' };
    if (Array.isArray(detail)) {
      const message = detail.map(d => (d && (d.msg || d.message)) || '').filter(Boolean).join(' ');
      const first = detail[0] || {};
      return { code: '', status: '', type: first.type || '', message, requestId: '' };
    }
    if (detail && typeof detail === 'object') {
      return {
        code: String(detail.code || ''),
        status: String(detail.status || ''),
        type: String(detail.type || ''),
        message: String(detail.message || ''),
        requestId: String(detail.request_id || '')
      };
    }
    if (payload && typeof payload === 'object' && payload.message) {
      return { code: '', status: '', type: '', message: String(payload.message), requestId: '' };
    }
    return { code: '', status: '', type: '', message: '', requestId: '' };
  }

  function withRef(message, requestId) {
    return requestId ? message + ' Ref ' + requestId + '.' : message;
  }

  function explainError(status, payload) {
    const info = extract(payload);
    const code = (info.code || info.status || '').toLowerCase();
    const blob = (code + ' ' + info.type + ' ' + info.message).toLowerCase();
    let kind = 'other';
    let message = info.message || ('ElevenLabs returned an error (' + (status || 'network') + ').');

    if (code === 'invalid_api_key' || code === 'missing_api_key' || code === 'invalid_authorization_header') {
      kind = 'invalid_key';
      message = 'That API key was rejected. Copy a valid key from ElevenLabs and paste it again.';
    } else if (status === 402 || code === 'quota_exceeded' || code === 'insufficient_credits' || info.type === 'payment_required') {
      kind = 'quota';
      message = 'Your ElevenLabs quota doesn’t cover this request. Check the credits on the account and try again.';
    } else if (status === 401 || code === 'unauthorized') {
      kind = 'invalid_key';
      message = 'That API key was rejected. Copy a valid key from ElevenLabs and paste it again.';
    } else if (code === 'audio_too_short' || /too short|audio is shorter|minimum (?:required )?duration|at least \d+ seconds/.test(blob)) {
      kind = 'too_short';
      message = 'ElevenLabs says this audio is too short. Instant Voice Clone needs at least 10 seconds total.';
    } else if (status === 429 || code === 'rate_limit_exceeded' || code === 'concurrent_limit_exceeded' || code === 'system_busy') {
      kind = 'rate_limit';
      message = 'ElevenLabs is rate-limiting this key. Wait a moment and try again.';
    } else if (code === 'voice_not_found' || (status === 404 && /voice/.test(blob))) {
      kind = 'voice_missing';
      message = 'That voice is no longer on this ElevenLabs account.';
    } else if (code === 'text_too_long' || code === 'text_too_short' || code === 'empty_text') {
      kind = 'text';
      message = info.message || 'That text doesn’t fit this model.';
    } else if (code === 'invalid_audio' || code === 'invalid_file_type' || code === 'invalid_audio_format' || code === 'audio_too_long') {
      kind = 'audio';
      message = info.message || 'ElevenLabs couldn’t use that audio. Try a clear mp3, wav, or m4a.';
    } else if (code === 'feature_not_available' || code === 'subscription_required') {
      kind = 'plan';
      message = 'Instant Voice Clone isn’t available on this API key’s plan.';
    } else if (code === 'insufficient_permissions' || code === 'missing_permissions' || status === 403) {
      kind = 'forbidden';
      message = 'This API key isn’t allowed to do that. Check the key’s permissions in ElevenLabs.';
    } else if (code === 'voice_already_exists') {
      kind = 'conflict';
      message = 'A voice with that name already exists on the account. Choose another name.';
    }

    return { kind, message: withRef(message, info.requestId), requestId: info.requestId, status: status || 0 };
  }

  function networkError(err) {
    if (err && err.kind === 'blocked') return { kind: 'blocked', message: err.message, requestId: '', status: 0 };
    if (err && err.name === 'AbortError') return { kind: 'timeout', message: 'That request was stopped because it took too long. Try again.', requestId: '', status: 0 };
    return { kind: 'network', message: 'Couldn’t reach ElevenLabs from this browser. Check your connection and try again.', requestId: '', status: 0 };
  }

  function sampleGuidance(seconds, bytes) {
    const size = Number(bytes) || 0;
    if (size > MAX_BYTES) {
      return {
        level: 'short',
        canClone: false,
        message: 'This file is over 25 MB, which is too large to send from the browser. Export a shorter mp3 and try again.'
      };
    }
    if (!Number.isFinite(seconds) || seconds < 0) {
      return {
        level: 'empty',
        canClone: false,
        message: 'Couldn’t read the length of that file. Use a standard mp3, wav, or m4a.'
      };
    }
    const sizeNote = size > WARN_BYTES
      ? ' This file is large; a shorter mp3 uploads more reliably than a long WAV.'
      : '';
    if (seconds < MIN_SECONDS) {
      return {
        level: 'short',
        canClone: false,
        message: 'Under 10 seconds. ElevenLabs Instant Voice Clone needs at least 10 seconds total, so cloning stays off until the sample is long enough.'
      };
    }
    if (seconds < GUIDE_MIN) {
      return {
        level: 'ready',
        canClone: true,
        message: 'Long enough to clone. A few more seconds, toward 15–20, usually sounds closer.' + sizeNote
      };
    }
    if (seconds <= GUIDE_MAX) {
      return {
        level: 'ideal',
        canClone: true,
        message: '15–20 seconds of audio. A clean length for a quick clone.' + sizeNote
      };
    }
    if (seconds <= LONG_SECONDS) {
      return {
        level: 'long',
        canClone: true,
        message: 'Longer than the 15–20 second guide. Clarity and a single speaker matter more than hitting that window. Past about three minutes, extra audio rarely helps.' + sizeNote
      };
    }
    return {
      level: 'long',
      canClone: true,
      message: 'Over three minutes. ElevenLabs notes that length past this can make an instant clone less stable. A shorter, cleaner take is the better sample.' + sizeNote
    };
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '—';
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    if (m === 0) return '0:' + s.toFixed(1).padStart(4, '0');
    return m + ':' + String(Math.floor(s)).padStart(2, '0');
  }

  function extFromType(type) {
    const t = String(type || '').toLowerCase();
    if (t.includes('wav')) return 'wav';
    if (t.includes('ogg')) return 'ogg';
    if (t.includes('mp4') || t.includes('m4a') || t.includes('aac')) return 'm4a';
    return 'mp3';
  }

  function validVoiceId(id) {
    return typeof id === 'string' && /^[A-Za-z0-9_-]{10,80}$/.test(id);
  }

  function quotaNote(user) {
    const sub = user && user.subscription;
    if (!sub || typeof sub !== 'object') return 'Key accepted.';
    if (sub.can_use_instant_voice_cloning === false) {
      return 'Key accepted. This plan reports that Instant Voice Clone is off — a clone request may be rejected.';
    }
    const used = sub.character_count;
    const limit = sub.character_limit;
    if (typeof used === 'number' && typeof limit === 'number' && limit > 0 && limit < 1e9) {
      const left = Math.max(0, Math.round(limit - used));
      return 'Key accepted. ' + left.toLocaleString('en-US') + ' characters left in this quota.';
    }
    return 'Key accepted.';
  }

  async function readAudio(res) {
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || type.includes('json') || type.startsWith('text/')) {
      return { error: explainError(res.status, await readJson(res)) };
    }
    const blob = await res.blob();
    if (!blob.size) return { error: explainError(res.status, { detail: { message: 'ElevenLabs returned empty audio.' } }) };
    const typed = blob.type ? blob : new Blob([blob], { type: type || 'audio/mpeg' });
    return { blob: typed, type: typed.type || type || 'audio/mpeg' };
  }

  return {
    BASE, ORIGIN, MODELS, MIN_SECONDS, GUIDE_MIN, GUIDE_MAX, LONG_SECONDS, WARN_BYTES, MAX_BYTES,
    modelById, cloneVoiceRequest, speechRequest, deleteVoiceRequest, userRequest,
    send, readJson, readAudio, explainError, networkError, sampleGuidance, formatDuration,
    extFromType, validVoiceId, quotaNote, assertEleven
  };
});
