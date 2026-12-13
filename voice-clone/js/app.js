/* Voyci studio. The key and voice list never leave this browser except as
   the xi-api-key header and voice id on calls to api.elevenlabs.io. */
(() => {
  'use strict';
  const API = window.VoyciAPI;
  const $ = (sel, root = document) => root.querySelector(sel);
  const KEY = 'voyci:apiKey';
  const VOICES = 'voyci:voices';
  const MODEL = 'voyci:model';
  const LAST = 'voyci:lastVoice';
  const RECORD_MAX = 180;

  const state = {
    apiKey: '',
    sample: null,
    recording: false,
    preparing: false,
    arming: false,
    recorder: null,
    stream: null,
    chunks: [],
    recordStarted: 0,
    recordTimer: 0,
    raf: 0,
    audioCtx: null,
    analyser: null,
    voices: [],
    inflight: null,
    resultUrl: null,
    confirmId: null,
    orbRaf: 0
  };
  const SIGNAL = '#c8f54a';
  const COPPER = '#e7b089';

  let toastTimer = 0;

  function readStore(key) {
    try { return localStorage.getItem(key); }
    catch { return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, value); return true; }
    catch { return false; }
  }
  function dropStore(key) {
    try { localStorage.removeItem(key); }
    catch { /* private mode or a blocked store */ }
  }

  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function setText(id, text) {
    const el = $('#' + id);
    if (el) el.textContent = text || '';
  }
  function setError(id, err) {
    const el = $('#' + id);
    if (!err) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = err.message || 'Something went wrong.';
  }

  function loadVoices() {
    try {
      const raw = JSON.parse(readStore(VOICES) || '[]');
      state.voices = Array.isArray(raw)
        ? raw.filter(v => v && API.validVoiceId(v.voiceId) && typeof v.name === 'string')
        : [];
    } catch { state.voices = []; }
  }
  function saveVoices() {
    if (!writeStore(VOICES, JSON.stringify(state.voices))) {
      setError('voiceError', { message: 'Couldn’t save the voice list on this device.' });
    }
  }

  function nameValue() { return $('#voiceName').value.trim(); }
  function model() { return API.modelById($('#modelSelect').value); }

  function cloneGate() {
    if (state.inflight) return { ok: false, hint: 'Wait for the current request to finish.' };
    if (state.recording || state.preparing) return { ok: false, hint: 'Finish the recording first.' };
    if (!state.apiKey) return { ok: false, hint: 'Add an API key first.' };
    if (!state.sample) return { ok: false, hint: 'Add a sample of at least 10 seconds.' };
    const guide = API.sampleGuidance(state.sample.duration, state.sample.file.size);
    if (!guide.canClone) return { ok: false, hint: guide.message };
    if (!$('#consent').checked) return { ok: false, hint: 'Confirm you are the speaker, or that you have their permission.' };
    if (!nameValue()) return { ok: false, hint: 'Name the voice.' };
    return { ok: true, hint: '' };
  }

  function speakGate() {
    if (state.inflight) return { ok: false, hint: 'Wait for the current request to finish.' };
    if (!state.apiKey) return { ok: false, hint: 'Add an API key first.' };
    if (!state.voices.length || !$('#voiceSelect').value) return { ok: false, hint: 'Clone a voice first, then pick it here.' };
    const text = $('#speakText').value.trim();
    if (!text) return { ok: false, hint: 'Write something to say.' };
    const limit = model().limit;
    if (text.length > limit) return { ok: false, hint: 'This model accepts up to ' + limit.toLocaleString('en-US') + ' characters.' };
    return { ok: true, hint: '' };
  }

  function updateRuler(seconds, showMark) {
    const scale = Math.max(30, showMark ? seconds : 30);
    const band = $('#rulerBand');
    band.style.left = (API.GUIDE_MIN / scale * 100) + '%';
    band.style.width = ((API.GUIDE_MAX - API.GUIDE_MIN) / scale * 100) + '%';
    const mark = $('#rulerMark');
    if (showMark && Number.isFinite(seconds)) {
      mark.hidden = false;
      mark.style.left = 'calc(' + Math.min(100, Math.max(0, seconds / scale * 100)) + '% - 1px)';
    } else mark.hidden = true;
    $('#rulerEnd').textContent = Math.round(scale) + 's';
  }

  function setRecLabel(text) {
    const btn = $('#recordBtn');
    let label = btn.querySelector('.rec-label');
    if (!label) {
      btn.replaceChildren();
      const dot = document.createElement('span');
      dot.className = 'rec-dot';
      dot.setAttribute('aria-hidden', 'true');
      label = document.createElement('span');
      label.className = 'rec-label';
      btn.append(dot, label);
    }
    label.textContent = text;
  }

  function drawWave(peaks, color) {
    const canvas = $('#wave');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 640;
    const h = canvas.clientHeight || 120;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const data = peaks && peaks.length ? peaks : Array.from({ length: 64 }, (_, i) => 0.12 + Math.sin(i * 0.45) * 0.04);
    const gap = 3;
    const bw = Math.max(2, (w - gap * (data.length - 1)) / data.length);
    const energy = data.reduce((sum, value) => sum + value, 0) / data.length;
    if (energy < 0.15) {
      g.strokeStyle = 'rgba(200,245,74,.8)';
      g.lineWidth = 1.75;
      g.beginPath();
      const steps = 96;
      for (let i = 0; i < steps; i++) {
        const x = (i / (steps - 1)) * w;
        const y = h / 2 + Math.sin(i * 0.42) * h * 0.16 + Math.sin(i * 0.11) * h * 0.04;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      return;
    }
    g.fillStyle = color || SIGNAL;
    data.forEach((amp, i) => {
      const bh = Math.max(4, Math.min(1, amp) * (h - 16));
      const x = i * (bw + gap);
      const y = (h - bh) / 2;
      g.fillRect(x, y, Math.max(1.5, bw - 1), bh);
    });
  }

  function drawOrb(level, peaks) {
    const canvas = $('#orbCanvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = canvas.clientWidth || 280;
    if (!size) return;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    const base = size * 0.26;
    const glow = g.createRadialGradient(cx, cy, base * 0.1, cx, cy, base * 1.85);
    glow.addColorStop(0, 'rgba(200,245,74,' + (0.16 + level * 0.45) + ')');
    glow.addColorStop(0.45, 'rgba(231,176,137,' + (0.05 + level * 0.12) + ')');
    glow.addColorStop(1, 'rgba(200,245,74,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(cx, cy, base * 1.9, 0, Math.PI * 2);
    g.fill();
    const count = (peaks && peaks.length) || 72;
    g.beginPath();
    for (let i = 0; i <= count; i++) {
      const amp = peaks ? peaks[i % peaks.length] : 0.3;
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const radius = base * 0.72 + amp * size * 0.16;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.strokeStyle = state.recording ? COPPER : SIGNAL;
    g.lineWidth = 1.6;
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, base * (0.28 + Math.min(level, 1) * 0.16), 0, Math.PI * 2);
    g.fillStyle = COPPER;
    g.fill();
  }

  function startOrb() {
    cancelAnimationFrame(state.orbRaf);
    const loop = (time) => {
      if (state.recording) return;
      const breath = 0.2 + Math.sin(time / 1100) * 0.08;
      const count = 72;
      const peaks = Array.from({ length: count }, (_, i) => 0.34 + Math.sin(i * 0.38 + time / 680) * 0.2);
      drawOrb(breath, peaks);
      state.orbRaf = requestAnimationFrame(loop);
    };
    state.orbRaf = requestAnimationFrame(loop);
  }

  function refresh() {
    const gate = cloneGate();
    const cloneBtn = $('#cloneBtn');
    cloneBtn.disabled = !gate.ok;
    cloneBtn.textContent = state.inflight === 'clone' ? 'Cloning…' : 'Create voice';
    cloneBtn.setAttribute('aria-busy', String(state.inflight === 'clone'));
    $('#cloneHint').textContent = gate.ok ? '' : gate.hint;

    const speak = speakGate();
    const speakBtn = $('#speakBtn');
    speakBtn.disabled = !speak.ok;
    speakBtn.textContent = state.inflight === 'speak' ? 'Speaking…' : 'Speak';
    speakBtn.setAttribute('aria-busy', String(state.inflight === 'speak'));
    $('#speakHint').textContent = speak.ok ? '' : speak.hint;

    const rec = $('#recordBtn');
    setRecLabel(state.recording ? 'Stop' : (state.preparing ? 'Preparing…' : 'Record'));
    rec.setAttribute('aria-pressed', String(state.recording));
    rec.classList.toggle('is-live', state.recording);
    rec.disabled = state.preparing || state.inflight === 'clone' || state.inflight === 'key';
    $('#fileInput').disabled = state.recording || state.preparing || state.inflight === 'clone';
    $('#saveKey').disabled = state.inflight === 'key';
    $('#saveKey').textContent = state.inflight === 'key' ? 'Checking…' : 'Save key';

    const chosen = model();
    const count = $('#speakText').value.length;
    $('#charCount').textContent = count.toLocaleString('en-US') + ' / ' + chosen.limit.toLocaleString('en-US');
    $('#charCount').classList.toggle('over', count > chosen.limit);
    $('#modelNote').textContent = chosen.note;

    const liveSeconds = (state.recording || state.preparing) ? (performance.now() - state.recordStarted) / 1000 : NaN;
    const seconds = (state.recording || state.preparing) ? liveSeconds : (state.sample ? state.sample.duration : NaN);
    const showSample = state.recording || state.preparing || !!state.sample;
    if (showSample && Number.isFinite(seconds)) {
      $('#duration').textContent = API.formatDuration(seconds);
      const guide = API.sampleGuidance(seconds, state.sample && !state.recording ? state.sample.file.size : 0);
      if (!state.preparing) {
        $('#sampleGuide').textContent = guide.message;
        $('#sampleGuide').dataset.level = guide.level;
      }
    } else if (!state.preparing) {
      $('#duration').textContent = '—';
      $('#sampleGuide').textContent = 'Add 15–20 seconds of one clear voice. Under 10 seconds, cloning stays off.';
      $('#sampleGuide').dataset.level = 'empty';
    }
    $('#duration').classList.toggle('is-live', state.recording);
    document.body.classList.toggle('is-recording', state.recording);
    const orb = $('#orb');
    if (orb) orb.classList.toggle('is-live', state.recording);
    const signal = $('#signalRead');
    if (signal) signal.textContent = state.recording ? 'Listening' : (state.preparing ? 'Shaping the take' : 'Signal idle');
    updateRuler(Number.isFinite(seconds) ? seconds : 0, showSample && Number.isFinite(seconds));
    $('#clearSample').hidden = !state.sample || state.recording || state.preparing;

    const player = $('#sampleAudio');
    if (state.recording) {
      try { player.pause(); } catch { /* not playing */ }
      player.hidden = true;
    } else if (state.sample) player.hidden = false;
  }

  function renderVoices() {
    const list = $('#voiceList');
    list.replaceChildren();
    if (!state.voices.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-voices';
      empty.textContent = 'No voices saved on this device yet.';
      list.appendChild(empty);
    } else {
      state.voices.forEach(voice => {
        const row = document.createElement('article');
        row.className = 'voice';
        const meta = document.createElement('div');
        const title = document.createElement('h3');
        title.textContent = voice.name;
        const id = document.createElement('p');
        id.className = 'mono voice-id';
        id.textContent = voice.voiceId;
        meta.append(title, id);
        if (voice.requiresVerification) {
          const badge = document.createElement('p');
          badge.className = 'badge';
          badge.textContent = 'Needs verification before it can speak';
          meta.appendChild(badge);
        }
        const actions = document.createElement('div');
        actions.className = 'voice-actions';
        if (state.confirmId === voice.voiceId) {
          const copy = document.createElement('p');
          copy.className = 'confirm-copy';
          copy.textContent = 'Delete this voice from your ElevenLabs account?';
          const yes = document.createElement('button');
          yes.type = 'button';
          yes.className = 'pill-btn accent';
          yes.textContent = 'Delete';
          yes.addEventListener('click', () => deleteVoice(voice.voiceId));
          const no = document.createElement('button');
          no.type = 'button';
          no.className = 'ghost-btn';
          no.textContent = 'Cancel';
          no.addEventListener('click', () => { state.confirmId = null; renderVoices(); });
          actions.append(copy, yes, no);
        } else {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'ghost-btn';
          const deleting = state.inflight === 'delete:' + voice.voiceId;
          del.textContent = deleting ? 'Deleting…' : 'Delete';
          del.disabled = !!state.inflight;
          del.addEventListener('click', () => { state.confirmId = voice.voiceId; renderVoices(); });
          actions.appendChild(del);
        }
        row.append(meta, actions);
        list.appendChild(row);
      });
    }

    const sel = $('#voiceSelect');
    const current = sel.value || readStore(LAST) || '';
    sel.replaceChildren();
    if (!state.voices.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No saved voices';
      sel.appendChild(opt);
    } else {
      state.voices.forEach(voice => {
        const opt = document.createElement('option');
        opt.value = voice.voiceId;
        opt.textContent = voice.name;
        sel.appendChild(opt);
      });
      if (state.voices.some(v => v.voiceId === current)) sel.value = current;
    }
  }

  function rememberVoice(id) {
    if (id) writeStore(LAST, id);
  }

  function keyStatusSaved() {
    const tail = state.apiKey.slice(-4);
    setText('keyStatus', 'Stored only on this device · ending in ' + tail + '.');
  }

  async function saveKey(raw) {
    const next = String(raw || '').replace(/\s+/g, '');
    if (next.length < 8) {
      setError('keyError', { message: 'Paste the full API key first.' });
      setText('keyStatus', '');
      return;
    }
    state.inflight = 'key';
    refresh();
    setText('keyStatus', 'Checking key…');
    setError('keyError', null);
    let saved = false;
    try {
      const res = await API.send(API.userRequest({ apiKey: next }));
      if (res.status === 401) {
        setError('keyError', API.explainError(401, await API.readJson(res)));
        setText('keyStatus', state.apiKey ? '' : '');
        if (state.apiKey) keyStatusSaved();
        return;
      }
      if (!writeStore(KEY, next)) {
        setError('keyError', { message: 'This browser blocked local storage, so the key can’t be kept.' });
        setText('keyStatus', '');
        return;
      }
      state.apiKey = next;
      saved = true;
      if (res.ok) {
        setText('keyStatus', API.quotaNote(await API.readJson(res)));
        toast('Key stored on this device');
      } else {
        const err = API.explainError(res.status, await API.readJson(res));
        setText('keyStatus', 'Stored only on this device. ' + err.message);
      }
    } catch (err) {
      if (!writeStore(KEY, next)) {
        setError('keyError', { message: 'This browser blocked local storage, so the key can’t be kept.' });
        return;
      }
      state.apiKey = next;
      saved = true;
      setText('keyStatus', 'Stored only on this device. ' + API.networkError(err).message);
    } finally {
      state.inflight = null;
      if (saved) $('#apiKey').value = '';
      refresh();
    }
  }

  function forgetKey() {
    dropStore(KEY);
    state.apiKey = '';
    $('#apiKey').value = '';
    $('#apiKey').type = 'password';
    $('#toggleKey').textContent = 'Show';
    $('#toggleKey').setAttribute('aria-pressed', 'false');
    setError('keyError', null);
    setText('keyStatus', 'Key removed from this device.');
    toast('Key forgotten');
    refresh();
  }

  function normalizeUpload(file) {
    if (!file) return null;
    const name = file.name || '';
    if (/\.(mp3|wav|m4a)$/i.test(name)) return file;
    const type = (file.type || '').toLowerCase();
    let ext = '';
    if (type.includes('mpeg') || type === 'audio/mp3') ext = 'mp3';
    else if (type.includes('wav')) ext = 'wav';
    else if (type.includes('mp4') || type.includes('m4a')) ext = 'm4a';
    if (!ext) return null;
    return new File([file], 'sample.' + ext, { type: file.type || 'application/octet-stream' });
  }

  function durationFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const audio = new Audio();
      audio.preload = 'metadata';
      let settled = false;
      const finish = (value, err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        audio.src = '';
        if (err) reject(err);
        else resolve(value);
      };
      const timer = setTimeout(() => finish(NaN), 8000);
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          finish(audio.duration);
          return;
        }
        const onTime = () => {
          audio.removeEventListener('timeupdate', onTime);
          finish(Number.isFinite(audio.duration) ? audio.duration : NaN);
        };
        audio.addEventListener('timeupdate', onTime);
        try { audio.currentTime = 1e101; }
        catch { finish(NaN); }
      };
      audio.onerror = () => finish(NaN, new Error('unreadable'));
      audio.src = url;
    });
  }

  function peaksFromBuffer(buffer, bars) {
    const channel = buffer.getChannelData(0);
    if (!channel.length) return Array.from({ length: bars }, () => 0.08);
    const out = [];
    const size = Math.max(1, Math.floor(channel.length / bars));
    for (let i = 0; i < bars; i++) {
      let max = 0;
      const start = i * size;
      const end = Math.min(channel.length, start + size);
      for (let j = start; j < end; j += 16) max = Math.max(max, Math.abs(channel[j]));
      out.push(max);
    }
    const peak = Math.max(...out, 0.001);
    return out.map(v => v / peak);
  }

  function encodeWav(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const write = (offset, str) => { for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i)); };
    write(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    write(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function blobToWav(blob) {
    const ctx = new AudioContext();
    let decoded;
    try { decoded = await ctx.decodeAudioData(await blob.arrayBuffer()); }
    finally { try { await ctx.close(); } catch { /* already closed */ } }
    const rate = 22050;
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const pcm = rendered.getChannelData(0);
    const file = new File([encodeWav(pcm, rate)], 'voyci-recording.wav', { type: 'audio/wav' });
    return { file, duration: rendered.duration, peaks: peaksFromBuffer(rendered, 48) };
  }

  function clearSample() {
    if (state.sample && state.sample.url) URL.revokeObjectURL(state.sample.url);
    state.sample = null;
    const player = $('#sampleAudio');
    player.pause();
    player.removeAttribute('src');
    player.hidden = true;
    setError('sampleError', null);
    drawWave(null, SIGNAL);
    refresh();
  }

  function adoptSample(next) {
    if (state.sample && state.sample.url) URL.revokeObjectURL(state.sample.url);
    const url = URL.createObjectURL(next.file);
    state.sample = {
      file: next.file,
      duration: next.duration,
      peaks: next.peaks,
      source: next.source,
      url
    };
    const player = $('#sampleAudio');
    player.src = url;
    player.hidden = false;
    drawWave(next.peaks, SIGNAL);
    setError('sampleError', null);
    refresh();
  }

  async function onFile(file) {
    if (state.recording || state.preparing) return;
    const normalized = normalizeUpload(file);
    if (!normalized) {
      setError('sampleError', { message: 'Use an mp3, wav, or m4a file.' });
      return;
    }
    setError('sampleError', null);
    $('#sampleGuide').textContent = 'Reading audio…';
    $('#sampleGuide').dataset.level = 'empty';
    try {
      let duration = NaN;
      try { duration = await durationFromFile(normalized); }
      catch { duration = NaN; }
      let peaks = null;
      try {
        const ctx = new AudioContext();
        const buf = await ctx.decodeAudioData(await normalized.arrayBuffer());
        try { await ctx.close(); } catch { /* ignore */ }
        if (!Number.isFinite(duration) || duration <= 0) duration = buf.duration;
        peaks = peaksFromBuffer(buf, 48);
      } catch { /* some m4a files play but won’t decode; duration from the element is enough */ }
      adoptSample({ file: normalized, duration, peaks, source: 'upload' });
    } catch {
      setError('sampleError', { message: 'Couldn’t read that file. Try a standard mp3, wav, or m4a.' });
      refresh();
    }
  }

  function micMessage(err) {
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return 'Microphone access was blocked. Allow the mic for this site, or upload a file instead.';
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      return 'No microphone was found. Upload an mp3, wav, or m4a instead.';
    }
    return 'This browser couldn’t start a recording. Upload an mp3, wav, or m4a instead.';
  }

  function levelLoop() {
    if (!state.recording || !state.analyser) return;
    const data = new Uint8Array(state.analyser.fftSize);
    state.analyser.getByteTimeDomainData(data);
    const bars = 48;
    const step = Math.max(1, Math.floor(data.length / bars));
    const peaks = [];
    for (let i = 0; i < bars; i++) {
      let max = 0;
      for (let j = 0; j < step; j++) max = Math.max(max, Math.abs(data[i * step + j] - 128) / 128);
      peaks.push(max);
    }
    drawWave(peaks, COPPER);
    const level = peaks.reduce((sum, value) => sum + value, 0) / peaks.length;
    drawOrb(level, peaks);
    state.raf = requestAnimationFrame(levelLoop);
  }

  async function startRecording() {
    if (state.recording || state.preparing || state.arming || state.inflight === 'clone') return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('sampleError', { message: 'Recording needs a secure page (https) and a browser that supports the microphone. You can still upload a file.' });
      return;
    }
    setError('sampleError', null);
    state.arming = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
      });
    } catch (err) {
      state.arming = false;
      setError('sampleError', { message: micMessage(err) });
      return;
    }
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    const mime = types.find(type => MediaRecorder.isTypeSupported(type)) || '';
    let recorder;
    try { recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); }
    catch {
      state.arming = false;
      stream.getTracks().forEach(track => track.stop());
      setError('sampleError', { message: 'This browser couldn’t start a recording. Upload an mp3, wav, or m4a instead.' });
      return;
    }
    state.arming = false;
    state.chunks = [];
    state.stream = stream;
    state.recorder = recorder;
    recorder.ondataavailable = event => { if (event.data && event.data.size) state.chunks.push(event.data); };
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      state.audioCtx = ctx;
      state.analyser = analyser;
    } catch { state.audioCtx = null; state.analyser = null; }
    cancelAnimationFrame(state.orbRaf);
    state.recording = true;
    state.recordStarted = performance.now();
    recorder.start();
    state.recordTimer = window.setInterval(() => {
      const elapsed = (performance.now() - state.recordStarted) / 1000;
      refresh();
      if (elapsed >= RECORD_MAX) stopRecording();
    }, 200);
    levelLoop();
    refresh();
  }

  async function stopRecording() {
    if (!state.recording) return;
    state.recording = false;
    startOrb();
    state.preparing = true;
    clearInterval(state.recordTimer);
    cancelAnimationFrame(state.raf);
    const recorder = state.recorder;
    const stopped = new Promise(resolve => {
      if (!recorder || recorder.state === 'inactive') resolve();
      else recorder.onstop = () => resolve();
    });
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    await stopped;
    if (state.stream) state.stream.getTracks().forEach(track => track.stop());
    state.stream = null;
    state.analyser = null;
    if (state.audioCtx) { try { await state.audioCtx.close(); } catch { /* ignore */ } state.audioCtx = null; }
    const blob = new Blob(state.chunks, { type: (recorder && recorder.mimeType) || 'audio/webm' });
    state.chunks = [];
    $('#sampleGuide').textContent = 'Preparing the recording…';
    $('#sampleGuide').dataset.level = 'empty';
    refresh();
    if (!blob.size) {
      state.preparing = false;
      setError('sampleError', { message: 'The recording was empty. Try again.' });
      refresh();
      return;
    }
    try {
      const wav = await blobToWav(blob);
      state.preparing = false;
      adoptSample({ file: wav.file, duration: wav.duration, peaks: wav.peaks, source: 'record' });
    } catch {
      state.preparing = false;
      setError('sampleError', { message: 'Couldn’t read that recording. Try again, or upload an mp3, wav, or m4a file.' });
      refresh();
    }
  }

  async function cloneVoice(event) {
    if (event) event.preventDefault();
    const gate = cloneGate();
    if (!gate.ok) { $('#cloneHint').textContent = gate.hint; return; }
    state.inflight = 'clone';
    state.confirmId = null;
    refresh();
    setError('cloneError', null);
    setText('cloneStatus', 'Creating the voice on ElevenLabs…');
    const voiceName = nameValue();
    try {
      const res = await API.send(API.cloneVoiceRequest({
        apiKey: state.apiKey,
        name: voiceName,
        file: state.sample.file
      }));
      if (!res.ok) {
        setError('cloneError', API.explainError(res.status, await API.readJson(res)));
        setText('cloneStatus', '');
        return;
      }
      const data = await API.readJson(res);
      const id = data && (data.voice_id || data.voiceId);
      if (!API.validVoiceId(id)) {
        setError('cloneError', { message: 'ElevenLabs didn’t return a usable voice id, so nothing was saved on this device.' });
        setText('cloneStatus', '');
        return;
      }
      const voice = {
        voiceId: id,
        name: voiceName,
        createdAt: new Date().toISOString(),
        requiresVerification: !!(data.requires_verification || data.requiresVerification)
      };
      state.voices = state.voices.filter(item => item.voiceId !== id);
      state.voices.unshift(voice);
      saveVoices();
      rememberVoice(id);
      let message = 'Saved “' + voiceName + '” on this device.';
      if (voice.requiresVerification || data.library_voice_match || data.libraryVoiceMatch) {
        message += ' ElevenLabs asked for verification before this voice can speak. Finish that in Voice Lab.';
      }
      setText('cloneStatus', message);
      toast('Voice cloned');
      renderVoices();
      $('#voiceSelect').value = id;
    } catch (err) {
      setError('cloneError', API.networkError(err));
      setText('cloneStatus', '');
    } finally {
      state.inflight = null;
      renderVoices();
      refresh();
    }
  }

  function slug(name) {
    const cleaned = String(name || 'voice').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    return cleaned || 'voice';
  }

  async function speak() {
    const gate = speakGate();
    if (!gate.ok) { $('#speakHint').textContent = gate.hint; return; }
    state.inflight = 'speak';
    refresh();
    setError('speakError', null);
    setText('speakStatus', 'Generating speech…');
    const voiceId = $('#voiceSelect').value;
    const text = $('#speakText').value.trim();
    const modelId = $('#modelSelect').value;
    try {
      const res = await API.send(API.speechRequest({
        apiKey: state.apiKey,
        voiceId,
        text,
        modelId
      }));
      const audio = await API.readAudio(res);
      if (audio.error) {
        setError('speakError', audio.error);
        setText('speakStatus', '');
        return;
      }
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
      const url = URL.createObjectURL(audio.blob);
      state.resultUrl = url;
      const player = $('#resultAudio');
      player.src = url;
      const voice = state.voices.find(item => item.voiceId === voiceId);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const link = $('#downloadBtn');
      link.href = url;
      link.download = 'voyci-' + slug(voice ? voice.name : 'voice') + '-' + stamp + '.' + API.extFromType(audio.type);
      $('#result').hidden = false;
      setText('speakStatus', 'Ready to play.');
      try { await player.play(); }
      catch { /* the controls stay usable if autoplay is blocked */ }
    } catch (err) {
      setError('speakError', API.networkError(err));
      setText('speakStatus', '');
    } finally {
      state.inflight = null;
      refresh();
    }
  }

  async function deleteVoice(id) {
    if (!API.validVoiceId(id)) return;
    if (!state.apiKey) {
      setError('voiceError', { message: 'Add your API key first. Delete removes the voice from the ElevenLabs account.' });
      state.confirmId = null;
      renderVoices();
      return;
    }
    state.inflight = 'delete:' + id;
    state.confirmId = null;
    renderVoices();
    refresh();
    setError('voiceError', null);
    try {
      const res = await API.send(API.deleteVoiceRequest({ apiKey: state.apiKey, voiceId: id }));
      if (!res.ok && res.status !== 404) {
        setError('voiceError', API.explainError(res.status, await API.readJson(res)));
        return;
      }
      state.voices = state.voices.filter(voice => voice.voiceId !== id);
      saveVoices();
      if (readStore(LAST) === id) dropStore(LAST);
      toast(res.status === 404 ? 'Voice was already gone. Removed here too.' : 'Voice deleted from ElevenLabs');
      renderVoices();
    } catch (err) {
      setError('voiceError', API.networkError(err));
    } finally {
      state.inflight = null;
      renderVoices();
      refresh();
    }
  }

  function bind() {
    $('#keyForm').addEventListener('submit', event => {
      event.preventDefault();
      saveKey($('#apiKey').value);
    });
    $('#forgetKey').addEventListener('click', forgetKey);
    $('#forgetKeyFoot').addEventListener('click', forgetKey);
    $('#toggleKey').addEventListener('click', () => {
      const input = $('#apiKey');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      $('#toggleKey').textContent = show ? 'Hide' : 'Show';
      $('#toggleKey').setAttribute('aria-pressed', String(show));
    });
    $('#fileInput').addEventListener('change', () => {
      const file = $('#fileInput').files && $('#fileInput').files[0];
      $('#fileInput').value = '';
      if (file) onFile(file);
    });
    $('#recordBtn').addEventListener('click', () => {
      if (state.recording) stopRecording();
      else startRecording();
    });
    $('#clearSample').addEventListener('click', clearSample);
    $('#cloneForm').addEventListener('submit', cloneVoice);
    $('#consent').addEventListener('change', refresh);
    $('#voiceName').addEventListener('input', refresh);
    $('#speakText').addEventListener('input', refresh);
    $('#speakText').addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        speak();
      }
    });
    $('#speakBtn').addEventListener('click', speak);
    $('#modelSelect').addEventListener('change', () => {
      writeStore(MODEL, $('#modelSelect').value);
      refresh();
    });
    $('#voiceSelect').addEventListener('change', () => {
      rememberVoice($('#voiceSelect').value);
      refresh();
    });

    const panel = $('#samplePanel');
    panel.addEventListener('dragover', event => { event.preventDefault(); panel.classList.add('drag'); });
    panel.addEventListener('dragleave', event => {
      if (!panel.contains(event.relatedTarget)) panel.classList.remove('drag');
    });
    panel.addEventListener('drop', event => {
      event.preventDefault();
      panel.classList.remove('drag');
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) onFile(file);
    });

    addEventListener('resize', () => {
      if (!state.recording) drawWave(state.sample && state.sample.peaks, SIGNAL);
    });
    addEventListener('pagehide', () => {
      cancelAnimationFrame(state.orbRaf);
      cancelAnimationFrame(state.raf);
      if (state.stream) state.stream.getTracks().forEach(track => track.stop());
      if (state.sample && state.sample.url) URL.revokeObjectURL(state.sample.url);
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    });
  }

  function init() {
    if (!API) return;
    state.apiKey = readStore(KEY) || '';
    loadVoices();
    const modelSel = $('#modelSelect');
    API.MODELS.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.label;
      modelSel.appendChild(opt);
    });
    const savedModel = readStore(MODEL) || '';
    modelSel.value = API.MODELS.some(item => item.id === savedModel) ? savedModel : API.MODELS[0].id;
    if (state.apiKey) keyStatusSaved();
    renderVoices();
    bind();
    refresh();
    drawWave(null, SIGNAL);
    startOrb();
    addEventListener('load', () => {
      if (!state.recording) drawWave(state.sample && state.sample.peaks, SIGNAL);
    });
  }

  init();
})();
