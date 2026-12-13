import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const api = require('./api.js');

test('clone request is multipart to /v1/voices/add with xi-api-key and a files field', () => {
  const file = new File([new Uint8Array([1, 2, 3, 4])], 'take.wav', { type: 'audio/wav' });
  const req = api.cloneVoiceRequest({ apiKey: 'sk_test_key_123456', name: 'Ada', file });
  assert.equal(req.url, 'https://api.elevenlabs.io/v1/voices/add');
  assert.equal(req.init.method, 'POST');
  assert.equal(req.init.headers['xi-api-key'], 'sk_test_key_123456');
  assert.equal(req.init.headers['Content-Type'], undefined);
  assert.equal(req.init.body.get('name'), 'Ada');
  const uploaded = req.init.body.get('files');
  assert.equal(uploaded.name, 'take.wav');
  assert.equal(typeof uploaded.arrayBuffer, 'function');
});

test('speech request posts text and model_id without language_code', () => {
  const req = api.speechRequest({
    apiKey: 'sk_test_key_123456',
    voiceId: 'c38kUX8pkfYO2kHyqfFy',
    text: 'नमस्ते',
    modelId: 'eleven_multilingual_v2'
  });
  assert.equal(req.url, 'https://api.elevenlabs.io/v1/text-to-speech/c38kUX8pkfYO2kHyqfFy');
  assert.equal(req.init.method, 'POST');
  assert.equal(req.init.headers['xi-api-key'], 'sk_test_key_123456');
  assert.equal(req.init.headers['Content-Type'], 'application/json');
  assert.equal(req.init.headers.Accept, 'audio/mpeg');
  const body = JSON.parse(req.init.body);
  assert.deepEqual(body, { text: 'नमस्ते', model_id: 'eleven_multilingual_v2' });
  assert.equal('language_code' in body, false);
});

test('speech request encodes the voice id', () => {
  const req = api.speechRequest({ apiKey: 'sk_test_key_123456', voiceId: 'abc/def', text: 'Hi', modelId: 'eleven_v4' });
  assert.equal(req.url, 'https://api.elevenlabs.io/v1/text-to-speech/abc%2Fdef');
});

test('delete request hits DELETE /v1/voices/{id}', () => {
  const req = api.deleteVoiceRequest({ apiKey: 'sk_test_key_123456', voiceId: 'c38kUX8pkfYO2kHyqfFy' });
  assert.equal(req.url, 'https://api.elevenlabs.io/v1/voices/c38kUX8pkfYO2kHyqfFy');
  assert.equal(req.init.method, 'DELETE');
  assert.equal(req.init.headers['xi-api-key'], 'sk_test_key_123456');
  assert.equal(req.init.body, undefined);
});

test('the key is refused for any host that is not the ElevenLabs API', () => {
  assert.throws(() => api.assertEleven('https://example.com/v1/voices/add'), /api\.elevenlabs\.io/);
  assert.doesNotThrow(() => api.assertEleven('https://api.elevenlabs.io/v1/user'));
});

test('invalid key, quota, and too-short audio map to distinct errors', () => {
  const invalid = api.explainError(401, {
    detail: { type: 'authentication_error', code: 'invalid_api_key', message: 'The provided API key is invalid.', status: 'invalid_api_key', request_id: 'req_1' }
  });
  assert.equal(invalid.kind, 'invalid_key');
  assert.match(invalid.message, /API key was rejected/);
  assert.match(invalid.message, /req_1/);

  const legacyQuota = api.explainError(401, { detail: { status: 'quota_exceeded', message: 'Quota exceeded' } });
  assert.equal(legacyQuota.kind, 'quota');

  const credits = api.explainError(402, {
    detail: { type: 'payment_required', code: 'insufficient_credits', message: 'Not enough credits' }
  });
  assert.equal(credits.kind, 'quota');
  assert.match(credits.message, /quota/);

  const short = api.explainError(400, { detail: { code: 'audio_too_short', message: 'Audio is too short' } });
  assert.equal(short.kind, 'too_short');
  assert.match(short.message, /10 seconds/);

  const fastapi = api.explainError(422, { detail: [{ loc: ['body', 'files'], msg: 'audio too short', type: 'value_error' }] });
  assert.equal(fastapi.kind, 'too_short');
});

test('sample guidance blocks under 10s and marks 15–20s as the guide', () => {
  assert.equal(api.sampleGuidance(9.9, 1000).canClone, false);
  assert.equal(api.sampleGuidance(9.9, 1000).level, 'short');
  assert.match(api.sampleGuidance(9.9, 1000).message, /Under 10 seconds/);

  const edge = api.sampleGuidance(10, 1000);
  assert.equal(edge.canClone, true);
  assert.equal(edge.level, 'ready');

  const ideal = api.sampleGuidance(17.2, 1000);
  assert.equal(ideal.level, 'ideal');
  assert.match(ideal.message, /15–20/);

  assert.equal(api.sampleGuidance(20, 1000).level, 'ideal');
  assert.equal(api.sampleGuidance(20.1, 1000).level, 'long');
  assert.equal(api.sampleGuidance(240, 1000).canClone, true);
  assert.match(api.sampleGuidance(240, 1000).message, /three minutes/i);

  const huge = api.sampleGuidance(30, api.MAX_BYTES + 1);
  assert.equal(huge.canClone, false);
  assert.match(huge.message, /25 MB/);
});

test('duration formatting and voice id checks', () => {
  assert.equal(api.formatDuration(9.4), '0:09.4');
  assert.equal(api.formatDuration(16.2), '0:16.2');
  assert.equal(api.formatDuration(75), '1:15');
  assert.equal(api.validVoiceId('c38kUX8pkfYO2kHyqfFy'), true);
  assert.equal(api.validVoiceId('../etc/passwd'), false);
  assert.equal(api.validVoiceId('short'), false);
});

test('default model is multilingual v2 and includes Hindi in the note', () => {
  assert.equal(api.MODELS[0].id, 'eleven_multilingual_v2');
  assert.match(api.MODELS[0].note, /Hindi/);
  assert.equal(api.modelById('missing').id, 'eleven_multilingual_v2');
  assert.equal(api.extFromType('audio/mpeg'), 'mp3');
  assert.equal(api.extFromType('audio/wav'), 'wav');
});

test('quota note reads remaining characters and a disabled clone plan', () => {
  assert.equal(
    api.quotaNote({ subscription: { character_count: 100, character_limit: 10000, can_use_instant_voice_cloning: true } }),
    'Key accepted. 9,900 characters left in this quota.'
  );
  assert.match(api.quotaNote({ subscription: { can_use_instant_voice_cloning: false } }), /Instant Voice Clone is off/);
  assert.equal(api.quotaNote({}), 'Key accepted.');
});
