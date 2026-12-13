/**
 * Browser check for Voyci. Stubs api.elevenlabs.io and asserts the request
 * shapes the page actually sends. Run from the repo root:
 *   python3 -m http.server 8765
 *   node voice-clone/tools/ui-test.mjs
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.VOYCI_BASE || 'http://127.0.0.1:8765';
const SHOTS = process.env.VOYCI_SHOTS || '/tmp/voyci-shots';
mkdirSync(SHOTS, { recursive: true });

function silentWav(seconds, sampleRate = 22050) {
  const n = Math.floor(seconds * sampleRate);
  const buffer = Buffer.alloc(44 + n * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + n * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(n * 2, 40);
  return buffer;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS'
};

const calls = [];
let cloneCount = 0;

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--autoplay-policy=no-user-gesture-required'
  ]
});

const pageErrors = [];
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.grantPermissions(['microphone']);
const page = await context.newPage();
page.on('pageerror', err => pageErrors.push(String(err)));
page.on('console', msg => {
  if (msg.type() !== 'error') return;
  const text = msg.text();
  if (/Failed to load resource/.test(text)) return;
  pageErrors.push(text);
});
page.on('request', req => {
  const key = req.headers()['xi-api-key'];
  if (key && !req.url().startsWith('https://api.elevenlabs.io/')) {
    pageErrors.push('API key sent to ' + req.url());
  }
  if (req.url().includes('sk_test_key') || req.url().includes('sk_invalid')) {
    pageErrors.push('API key leaked into a URL: ' + req.url());
  }
});

let quotaNext = false;
await page.route('https://api.elevenlabs.io/**', async route => {
  const req = route.request();
  if (req.method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  const body = req.postDataBuffer();
  calls.push({ method: req.method(), url: req.url(), headers: req.headers(), body });
  const url = new URL(req.url());
  if (url.pathname === '/v1/user' && req.method() === 'GET') {
    if (req.headers()['xi-api-key'] === 'sk_invalid_key_000') {
      await route.fulfill({
        status: 401, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ detail: { type: 'authentication_error', code: 'invalid_api_key', message: 'The provided API key is invalid.', status: 'invalid_api_key', request_id: 'req_bad' } })
      });
      return;
    }
    await route.fulfill({
      status: 200, headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ subscription: { character_count: 100, character_limit: 10000, can_use_instant_voice_cloning: true } })
    });
    return;
  }
  if (url.pathname === '/v1/voices/add' && req.method() === 'POST') {
    cloneCount += 1;
    if (cloneCount === 1) {
      await new Promise(r => setTimeout(r, 450));
      await route.fulfill({
        status: 400, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ detail: { code: 'audio_too_short', message: 'Audio too short', request_id: 'req_short' } })
      });
      return;
    }
    await route.fulfill({
      status: 200, headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ voice_id: 'c38kUX8pkfYO2kHyqfFy', requires_verification: false })
    });
    return;
  }
  if (req.method() === 'POST' && url.pathname.startsWith('/v1/text-to-speech/')) {
    if (quotaNext) {
      await route.fulfill({
        status: 402, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ detail: { type: 'payment_required', code: 'insufficient_credits', message: 'Not enough credits' } })
      });
      return;
    }
    await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/wav' }, body: silentWav(0.3) });
    return;
  }
  if (req.method() === 'DELETE' && url.pathname.startsWith('/v1/voices/')) {
    await route.fulfill({
      status: 200, headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'ok' })
    });
    return;
  }
  await route.fulfill({
    status: 500, headers: { ...cors, 'content-type': 'application/json' },
    body: JSON.stringify({ detail: { message: 'unexpected ' + url.pathname } })
  });
});

function fileOf(name, seconds) {
  return { name, mimeType: 'audio/wav', buffer: silentWav(seconds) };
}

try {
  await page.goto(BASE + '/voice-clone/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.title(), 'Voyci — clone a voice, hear it speak');
  assert.match(await page.locator('#keyNote').innerText(), /Stored only on this device/);
  assert.equal(await page.locator('#keyNote a').getAttribute('href'), 'https://elevenlabs.io/app/developers/api-keys');
  assert.match(await page.locator('.warn-note').innerText(), /impersonate/i);
  assert.equal(await page.locator('#consent').isChecked(), false);
  assert.equal(await page.locator('#cloneBtn').isDisabled(), true);
  assert.equal(await page.locator('#modelSelect').inputValue(), 'eleven_multilingual_v2');
  assert.match(await page.locator('#speakText').getAttribute('placeholder'), /नमस्ते/);
  assert.match(await page.locator('#modelNote').innerText(), /Hindi/);

  await page.fill('#apiKey', 'short');
  await page.click('#saveKey');
  assert.match(await page.locator('#keyError').innerText(), /full API key/i);
  assert.equal(await page.evaluate(() => localStorage.getItem('voyci:apiKey')), null);

  await page.fill('#apiKey', 'sk_invalid_key_000');
  await page.click('#saveKey');
  await page.waitForSelector('#keyError:not([hidden])');
  assert.match(await page.locator('#keyError').innerText(), /API key was rejected/);
  assert.equal(await page.evaluate(() => localStorage.getItem('voyci:apiKey')), null);

  await page.fill('#apiKey', 'sk_test_key_123456');
  await page.click('#saveKey');
  await page.waitForFunction(() => (document.querySelector('#keyStatus').textContent || '').includes('9,900'));
  assert.match(await page.locator('#keyStatus').innerText(), /Key accepted/);
  assert.match(await page.locator('#keyNote').innerText(), /Stored only on this device/);
  assert.equal(await page.evaluate(() => localStorage.getItem('voyci:apiKey')), 'sk_test_key_123456');
  assert.equal(await page.locator('#apiKey').inputValue(), '');

  await page.click('#forgetKey');
  assert.equal(await page.evaluate(() => localStorage.getItem('voyci:apiKey')), null);
  assert.match(await page.locator('#keyStatus').innerText(), /removed from this device/i);

  await page.fill('#apiKey', 'sk_test_key_123456');
  await page.click('#saveKey');
  await page.waitForFunction(() => (document.querySelector('#keyStatus').textContent || '').includes('Key accepted'));

  await page.locator('#fileInput').setInputFiles(fileOf('short-take.wav', 8));
  await page.waitForFunction(() => (document.querySelector('#sampleGuide').textContent || '').includes('Under 10 seconds'));
  assert.match(await page.locator('#duration').innerText(), /0:08/);
  await page.check('#consent');
  assert.equal(await page.locator('#cloneBtn').isDisabled(), true);

  await page.locator('#fileInput').setInputFiles(fileOf('clear-take.wav', 16));
  await page.waitForFunction(() => (document.querySelector('#sampleGuide').dataset.level) === 'ideal');
  assert.match(await page.locator('#duration').innerText(), /0:16/);
  assert.match(await page.locator('#sampleGuide').innerText(), /15–20/);
  await page.uncheck('#consent');
  assert.equal(await page.locator('#cloneBtn').isDisabled(), true);
  assert.match(await page.locator('#cloneHint').innerText(), /permission/i);
  await page.check('#consent');
  assert.equal(await page.locator('#cloneBtn').isDisabled(), false);

  await page.click('#cloneBtn');
  await page.waitForFunction(() => document.querySelector('#cloneBtn').textContent.includes('Cloning'));
  await page.waitForSelector('#cloneError:not([hidden])');
  assert.match(await page.locator('#cloneError').innerText(), /too short|10 seconds/i);
  assert.equal(await page.locator('#voiceList .voice').count(), 0);

  await page.click('#cloneBtn');
  await page.waitForSelector('#voiceList .voice');
  assert.match(await page.locator('#voiceList').innerText(), /My voice/);
  assert.match(await page.locator('#voiceList').innerText(), /c38kUX8pkfYO2kHyqfFy/);
  assert.equal(await page.locator('#consent').isChecked(), true);
  assert.equal(await page.locator('#voiceSelect').inputValue(), 'c38kUX8pkfYO2kHyqfFy');

  const add = calls.filter(c => c.url.includes('/v1/voices/add'));
  assert.equal(add.length, 2);
  for (const call of add) {
    assert.equal(call.method, 'POST');
    assert.equal(call.headers['xi-api-key'], 'sk_test_key_123456');
    const type = call.headers['content-type'] || '';
    assert.match(type, /multipart\/form-data/);
    const raw = call.body.toString('latin1');
    assert.match(raw, /name="name"/);
    assert.match(raw, /My voice/);
    assert.match(raw, /name="files"/);
    assert.match(raw, /filename="clear-take\.wav"/);
  }

  const line = 'नमस्ते, यह मेरी आवाज़ है।';
  await page.fill('#speakText', line);
  await page.click('#speakBtn');
  await page.waitForSelector('#result:not([hidden])');
  await page.waitForFunction(() => {
    const audio = document.querySelector('#resultAudio');
    return audio && Number.isFinite(audio.duration) && audio.duration > 0;
  });
  assert.match(await page.locator('#speakStatus').innerText(), /Ready to play/);
  const src = await page.locator('#resultAudio').getAttribute('src');
  assert.match(src, /^blob:/);
  assert.match(await page.locator('#downloadBtn').getAttribute('download'), /^voyci-my-voice-.*\.wav$/);

  const speech = calls.filter(c => c.url.includes('/v1/text-to-speech/'));
  assert.equal(speech.length, 1);
  assert.equal(speech[0].method, 'POST');
  assert.match(speech[0].url, /\/v1\/text-to-speech\/c38kUX8pkfYO2kHyqfFy$/);
  assert.equal(speech[0].headers['xi-api-key'], 'sk_test_key_123456');
  assert.match(speech[0].headers['content-type'], /application\/json/);
  assert.match(speech[0].headers.accept, /audio\/mpeg/);
  const spoken = JSON.parse(speech[0].body.toString('utf8'));
  assert.deepEqual(spoken, { text: line, model_id: 'eleven_multilingual_v2' });

  await page.evaluate(() => {
    const toast = document.querySelector('.toast');
    if (toast) toast.style.display = 'none';
    const style = document.createElement('style');
    style.textContent = '.topbar{position:static !important}';
    document.head.appendChild(style);
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: SHOTS + '/voyci_identity_desktop.png', fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const overflow = await page.evaluate(() => {
    window.scrollTo(0, 0);
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
  assert.ok(overflow <= 1, 'mobile overflow ' + overflow);
  await page.screenshot({ path: SHOTS + '/voyci_identity_phone.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });

  quotaNext = true;
  await page.selectOption('#modelSelect', 'eleven_flash_v2_5');
  await page.click('#speakBtn');
  await page.waitForSelector('#speakError:not([hidden])');
  assert.match(await page.locator('#speakError').innerText(), /quota/i);
  const flash = calls.filter(c => c.url.includes('/v1/text-to-speech/')).at(-1);
  assert.equal(JSON.parse(flash.body.toString('utf8')).model_id, 'eleven_flash_v2_5');

  await page.locator('#voiceList .ghost-btn', { hasText: 'Delete' }).click();
  assert.match(await page.locator('#voiceList').innerText(), /ElevenLabs account/);
  await page.locator('#voiceList .pill-btn', { hasText: 'Delete' }).click();
  await page.waitForFunction(() => document.querySelector('#voiceList').textContent.includes('No voices saved'));
  const deleted = calls.filter(c => c.method === 'DELETE');
  assert.equal(deleted.length, 1);
  assert.match(deleted[0].url, /\/v1\/voices\/c38kUX8pkfYO2kHyqfFy$/);
  assert.equal(deleted[0].headers['xi-api-key'], 'sk_test_key_123456');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('voyci:voices')).length), 0);

  await page.click('#recordBtn');
  await page.waitForFunction(() => document.querySelector('#recordBtn').textContent === 'Stop');
  await page.waitForTimeout(1200);
  await page.click('#recordBtn');
  await page.waitForFunction(() => document.querySelector('#recordBtn').textContent === 'Record', { timeout: 15000 });
  await page.waitForFunction(() => (document.querySelector('#sampleGuide').textContent || '').includes('Under 10 seconds'));
  const recorded = await page.locator('#duration').innerText();
  assert.match(recorded, /^0:0/, 'expected a short microphone take, got ' + recorded);
  assert.match(await page.locator('#sampleGuide').innerText(), /Under 10 seconds/);

  const deskOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(deskOverflow <= 1, 'desktop overflow ' + deskOverflow);

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  assert.equal(await page.title(), 'Design Inspiration Library');
  assert.equal(await page.locator('h1.display').innerText().then(t => t.includes('Inspiration')), true);
  const home = await page.content();
  assert.equal(home.includes('Voyci'), false);

  const userCalls = calls.filter(c => c.url.includes('/v1/user'));
  assert.ok(userCalls.length >= 1);
  assert.ok(userCalls.every(c => c.method === 'GET' && c.headers['xi-api-key']));

  if (pageErrors.length) {
    console.error(pageErrors.join('\n'));
    throw new Error('Unexpected page errors: ' + pageErrors.length);
  }
  console.log('UI flow ok. shots in ' + SHOTS);
} finally {
  await browser.close();
}
