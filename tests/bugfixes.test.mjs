import assert from 'node:assert/strict'
import test from 'node:test'
import { createRateLimiter } from '../server/rateLimit.mjs'
import { detectImageMime } from '../server/storage.mjs'
import { classifyCameraError } from '../src/features/camera/useCamera.ts'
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
