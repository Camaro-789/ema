import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ApiRequestCache } from './apiCache.ts'

describe('ApiRequestCache — TTL y deduplicación en vuelo', () => {
  it('reutiliza la respuesta en caché dentro del TTL y recarga al expirar', async () => {
    let now = 1_000
    let calls = 0
    const cache = new ApiRequestCache(5_000, () => now)

    const a = await cache.getOrLoad('flags', async () => {
      calls += 1
      return { v: calls }
    })
    assert.deepEqual(a, { v: 1 })

    now = 4_000
    const b = await cache.getOrLoad('flags', async () => {
      calls += 1
      return { v: calls }
    })
    assert.deepEqual(b, { v: 1 })
    assert.equal(calls, 1)

    now = 6_001
    const c = await cache.getOrLoad('flags', async () => {
      calls += 1
      return { v: calls }
    })
    assert.deepEqual(c, { v: 2 })
    assert.equal(calls, 2)
  })

  it('deduplica peticiones concurrentes en vuelo', async () => {
    let calls = 0
    let resolver!: (val: string) => void
    const cache = new ApiRequestCache(5_000)

    const loader = () => {
      calls += 1
      return new Promise<string>((resolve) => {
        resolver = resolve
      })
    }

    const p1 = cache.getOrLoad('projects', loader)
    const p2 = cache.getOrLoad('projects', loader)
    assert.equal(calls, 1)

    resolver('ok')
    const [r1, r2] = await Promise.all([p1, p2])
    assert.equal(r1, 'ok')
    assert.equal(r2, 'ok')
  })

  it('invalida por prefijo y no cachea promesas rechazadas', async () => {
    let calls = 0
    const cache = new ApiRequestCache(10_000)

    await assert.rejects(
      () => cache.getOrLoad('tipos:1:poste', async () => {
        calls += 1
        throw new Error('fallo de red')
      }),
      /fallo de red/
    )
    assert.equal(calls, 1)

    const val = await cache.getOrLoad('tipos:1:poste', async () => {
      calls += 1
      return ['poste-a']
    })
    assert.deepEqual(val, ['poste-a'])
    assert.equal(calls, 2)

    await cache.getOrLoad('tipos:1:cable', async () => ['cable-a'])
    await cache.getOrLoad('colores:1', async () => ['rojo'])

    cache.invalidatePrefix('tipos:')
    const reloaded = await cache.getOrLoad('tipos:1:poste', async () => {
      calls += 1
      return ['poste-b']
    })
    assert.deepEqual(reloaded, ['poste-b'])
    assert.equal(calls, 3)

    // Otras claves permanecen en caché
    let colorCalls = 0
    const colores = await cache.getOrLoad('colores:1', async () => {
      colorCalls += 1
      return ['azul']
    })
    assert.deepEqual(colores, ['rojo'])
    assert.equal(colorCalls, 0)
  })
})
