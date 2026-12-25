import assert from 'node:assert/strict'
import test from 'node:test'
import { createExportStore } from '../server/extraStores.mjs'
import { createRedisRecords } from '../server/redis.mjs'

function fakeRedis() {
  const keys = new Map()
  return {
    async get(key) {
      return keys.get(key) ?? null
    },
    async set(key, raw, _px, _ttl, nx) {
      if (nx === 'NX' && keys.has(key)) return null
      keys.set(key, raw)
      return 'OK'
    },
    async eval(_script, _count, key, version, raw) {
      if (keys.get(key) !== version) return 0
      keys.set(key, raw)
      return 1
    },
  }
}

function createStore(mode = 'blob') {
  return createExportStore({
    records: createRedisRecords(fakeRedis(), 'cham:export:'),
    storage: {
      mode,
      async createUploadSlot(id, filename, contentType) {
        return { uploadUrl: '', publicUrl: `/api/uploads/${id}/${filename}`, contentType }
      },
    },
  })
}

test('a published QR export can be opened when records are kept in Redis', async () => {
  const store = createStore()
  const { id, uploadUrls } = await store.createExport()
  assert.equal(await store.getExport(id), null)

  await store.publishExport(id, { imageUrl: uploadUrls.image.publicUrl })
  const opened = await store.getExport(id)
  assert.equal(opened?.status, 'ready')
  assert.equal(opened.imageUrl, uploadUrls.image.publicUrl)
})
