import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveIceServers, sanitizeIceServers } from '../server/index.mjs'
import { createRateLimiter } from '../server/rateLimit.mjs'
import { detectImageMime } from '../server/storage.mjs'
import { classifyCameraError } from '../src/features/camera/useCamera.ts'
import { createIceConfigLoader, hasTurnServer, parseDefaultIceServers } from '../src/features/live-webrtc/iceConfig.ts'
import { desktopStripWidthCss, getLayout } from '../src/lib/layouts.ts'
import { clearDraftPhotos, loadDraftPhotos, saveDraftPhotos } from '../src/lib/draftPhotos.ts'
import { isIosInAppWebView } from '../src/lib/photoDownload.ts'
import { isHeicFile } from '../src/lib/uploadImage.ts'

test('classifyCameraError reports specific causes and insecure context', () => {
  assert.equal(classifyCameraError({ name: 'NotAllowedError' }, false).code, 'insecure')
  assert.equal(classifyCameraError({ name: 'NotAllowedError' }, true).code, 'permission-denied')
  assert.equal(classifyCameraError({ name: 'PermissionDeniedError' }, true).code, 'permission-denied')
  assert.equal(classifyCameraError({ name: 'NotFoundError' }, true).code, 'not-found')
  assert.equal(classifyCameraError({ name: 'NotReadableError' }, true).code, 'in-use')
  assert.equal(classifyCameraError({ name: 'OverconstrainedError' }, true).code, 'overconstrained')
  assert.equal(classifyCameraError(new Error('weird'), true).code, 'unknown')
})

test('isIosInAppWebView detects iOS social WebViews and excludes Safari and desktop', () => {
  const zaloIos =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo'
  const fbIos =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 [FBAN/FBIOS;FBAV/455.0.0.0]'
  const igIos =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 321.0'
  const genericIosWebView =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
  const safariIos =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
  const chromeDesktop =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  assert.equal(isIosInAppWebView(zaloIos), true)
  assert.equal(isIosInAppWebView(fbIos), true)
  assert.equal(isIosInAppWebView(igIos), true)
  assert.equal(isIosInAppWebView(genericIosWebView), true)
  assert.equal(isIosInAppWebView(safariIos), false)
  assert.equal(isIosInAppWebView(chromeDesktop), false)
})

test('isHeicFile detects HEIC and HEIF extensions and MIME types', () => {
  assert.equal(isHeicFile({ name: 'IMG_1234.HEIC', type: '' }), true)
  assert.equal(isHeicFile({ name: 'photo.heif', type: '' }), true)
  assert.equal(isHeicFile({ name: 'photo', type: 'image/heic' }), true)
  assert.equal(isHeicFile({ name: 'photo.jpg', type: 'image/jpeg' }), false)
})

test('detectImageMime validates JPEG, PNG, and WebP magic bytes and rejects spoofed content', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
  const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary')
  const html = Buffer.from('<!doctype html><script>alert(1)</script>', 'utf8')

  assert.equal(detectImageMime(jpeg), 'image/jpeg')
  assert.equal(detectImageMime(png), 'image/png')
  assert.equal(detectImageMime(webp), 'image/webp')
  assert.equal(detectImageMime(html), null)
  assert.equal(detectImageMime(Buffer.alloc(0)), null)
})

test('createRateLimiter enforces sliding window limit and resets after expiration', () => {
  const limiter = createRateLimiter({ windowMs: 1000, max: 2 })
  assert.equal(limiter.check('1.2.3.4', 100).ok, true)
  assert.equal(limiter.check('1.2.3.4', 200).ok, true)
  const blocked = limiter.check('1.2.3.4', 300)
  assert.equal(blocked.ok, false)
  assert.ok(blocked.retryAfterSec >= 1)
  assert.equal(limiter.check('5.6.7.8', 300).ok, true)
  assert.equal(limiter.check('1.2.3.4', 1101).ok, true)
})

test('draftPhotos helpers resolve cleanly when IndexedDB is unavailable', async () => {
  assert.deepEqual(await loadDraftPhotos(), [])
  await saveDraftPhotos(['data:image/jpeg;base64,abc'])
  await clearDraftPhotos()
  assert.deepEqual(await loadDraftPhotos(), [])
})

test('sanitizeIceServers strips port 53 URLs, preserves valid TURN auth, and deduplicates STUN', () => {
  const input = [
    { urls: 'stun:stun.cloudflare.com:3478' },
    {
      urls: [
        'stun:stun.cloudflare.com:3478',
        'stun:stun.cloudflare.com:53',
      ],
    },
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:53?transport=udp',
        'turn:turn.cloudflare.com:3478?transport=tcp',
        'turn:turn.cloudflare.com:80?transport=tcp',
        'turns:turn.cloudflare.com:5349?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp',
      ],
      username: 'u1',
      credential: 'c1',
    },
    { urls: ['stun:blocked.example.com:53', 'turns:blocked.example.com:53?transport=tcp'] },
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.l.google.com:19302' },
    null,
  ]

  const result = sanitizeIceServers(input)
  assert.equal(result.length, 3)
  assert.deepEqual(result[0], { urls: 'stun:stun.cloudflare.com:3478' })
  assert.deepEqual(result[1], {
    urls: [
      'turn:turn.cloudflare.com:3478?transport=udp',
      'turn:turn.cloudflare.com:3478?transport=tcp',
      'turn:turn.cloudflare.com:80?transport=tcp',
      'turns:turn.cloudflare.com:5349?transport=tcp',
      'turns:turn.cloudflare.com:443?transport=tcp',
    ],
    username: 'u1',
    credential: 'c1',
  })
  assert.deepEqual(result[2], { urls: 'stun:stun.l.google.com:19302' })
})

test('resolveIceServers supports stun-only, cloudflare, metered, and HTTP error fallback', async () => {
  const empty = await resolveIceServers({ env: {} })
  assert.equal(empty.provider, 'stun-only')
  assert.equal(empty.hasTurn, false)
  assert.ok(empty.iceServers.length > 0)

  const cf = await resolveIceServers({
    env: {
      CLOUDFLARE_TURN_KEY_ID: 'key-123',
      CLOUDFLARE_TURN_API_TOKEN: 'tok-456',
    },
    fetchImpl: async (url, init) => {
      assert.match(String(url), /key-123\/credentials\/generate-ice-servers$/)
      assert.equal(init.method, 'POST')
      return {
        ok: true,
        async json() {
          return {
            iceServers: [
              { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
              {
                urls: [
                  'turn:turn.cloudflare.com:3478?transport=udp',
                  'turn:turn.cloudflare.com:53?transport=udp',
                  'turns:turn.cloudflare.com:443?transport=tcp',
                ],
                username: 'cf-user',
                credential: 'cf-pass',
              },
            ],
          }
        },
      }
    },
  })
  assert.equal(cf.provider, 'cloudflare')
  assert.equal(cf.hasTurn, true)
  const cfUrls = cf.iceServers.flatMap((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]))
  assert.ok(cfUrls.includes('turns:turn.cloudflare.com:443?transport=tcp'))
  assert.ok(!cfUrls.some((u) => /:53(?:$|\?)/.test(u)))

  const metered = await resolveIceServers({
    env: {
      METERED_TURN_DOMAIN: 'https://demo.metered.live/',
      METERED_TURN_API_KEY: 'm-key',
    },
    fetchImpl: async (url) => {
      assert.match(String(url), /^https:\/\/demo\.metered\.live\/api\/v1\/turn\/credentials\?apiKey=m-key$/)
      return {
        ok: true,
        async json() {
          return [
            { urls: 'turn:global.relay.metered.ca:80', username: 'm-user', credential: 'm-pass' },
          ]
        },
      }
    },
  })
  assert.equal(metered.provider, 'metered')
  assert.equal(metered.hasTurn, true)

  const originalError = console.error
  console.error = () => {}
  try {
    const failed = await resolveIceServers({
      env: {
        CLOUDFLARE_TURN_KEY_ID: 'key-123',
        CLOUDFLARE_TURN_API_TOKEN: 'bad-tok',
      },
      fetchImpl: async () => ({ ok: false, status: 401 }),
    })
    assert.equal(failed.provider, 'stun-only')
    assert.equal(failed.hasTurn, false)
  } finally {
    console.error = originalError
  }
})

test('createIceConfigLoader deduplicates concurrent calls, retries after failure, and refreshes on force or expiry', async () => {
  let clock = 1000
  let calls = 0
  let mode = 'fail'
  let releasePending = null

  const loader = createIceConfigLoader({
    now: () => clock,
    maxAgeMs: 5000,
    fetchImpl: async () => {
      calls += 1
      if (mode === 'fail') {
        throw new Error('network down')
      }
      if (mode === 'delayed') {
        await new Promise((resolve) => {
          releasePending = resolve
        })
      }
      return {
        ok: true,
        async json() {
          return {
            iceServers: [
              { urls: 'turns:turn.cloudflare.com:443?transport=tcp', username: `u${calls}`, credential: 'p' },
            ],
            hasTurn: true,
          }
        },
      }
    },
  })

  assert.equal(hasTurnServer(parseDefaultIceServers('invalid-json')), false)
  assert.equal(loader.getCurrent().hasTurn, false)

  // First failure keeps fallback and does not cache fromServer=true
  const firstFail = await loader.load()
  assert.equal(firstFail.hasTurn, false)
  assert.equal(firstFail.fromServer, false)
  assert.equal(calls, 1)

  // Concurrent calls share a single in-flight fetch and resolve TURN before returning
  mode = 'delayed'
  const p1 = loader.load()
  const p2 = loader.load()
  assert.equal(calls, 2)
  releasePending()
  const [r1, r2] = await Promise.all([p1, p2])
  assert.equal(r1.hasTurn, true)
  assert.equal(r1.fromServer, true)
  assert.equal(r1.iceServers[0].username, 'u2')
  assert.deepEqual(r1, r2)

  // Cached call within maxAgeMs does not re-fetch
  mode = 'ok'
  clock += 1000
  const cached = await loader.load()
  assert.equal(calls, 2)
  assert.equal(cached.iceServers[0].username, 'u2')

  // Forced refresh re-fetches immediately
  const forced = await loader.load(true)
  assert.equal(calls, 3)
  assert.equal(forced.iceServers[0].username, 'u3')

  // Expired cache re-fetches automatically
  clock += 5000
  const expired = await loader.load()
  assert.equal(calls, 4)
  assert.equal(expired.iceServers[0].username, 'u4')
})

test('desktopStripWidthCss clamps tall 1-column strips and multi-column grids cleanly', () => {
  for (const id of ['1x4', '1x3', '2x1']) {
    const layout = getLayout(id)
    const expected = `min(100%, clamp(330px, calc((100cqh - 16px) * ${layout.width / layout.height}), 390px))`
    assert.equal(desktopStripWidthCss(layout), expected)
  }

  for (const id of ['2x2', '2x3', '1p2', '3x3']) {
    const layout = getLayout(id)
    const expected = `min(100%, clamp(390px, calc((100cqh - 16px) * ${layout.width / layout.height}), 540px))`
    assert.equal(desktopStripWidthCss(layout), expected)
  }
})
