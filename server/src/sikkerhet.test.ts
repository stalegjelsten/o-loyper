import { describe, expect, it } from 'vitest'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { cacheControlFor, erÅpenStatiskFil, settSikkerhetshoder } from './sikkerhet.ts'

describe('cacheControlFor', () => {
  const rot = '/app/dist'

  it('gir immutable bare til hashede filer under assets/', () => {
    expect(cacheControlFor(join(rot, 'assets/index-Ab12Cd34.js'), rot)).toBe(
      'public, max-age=31536000, immutable',
    )
    expect(cacheControlFor(join(rot, 'assets/style-9f8e7d6c.css'), rot)).toBe(
      'public, max-age=31536000, immutable',
    )
  })

  it('gir no-cache til index.html, service worker, manifest og ikoner', () => {
    for (const fil of [
      'index.html',
      'sw.js',
      'registerSW.js',
      'manifest.webmanifest',
      'favicon.png',
      'icon-192.png',
      'icon.svg',
    ]) {
      expect(cacheControlFor(join(rot, fil), rot), fil).toBe('no-cache')
    }
  })
})

describe('erÅpenStatiskFil', () => {
  it('slipper gjennom favicon og apple-touch-icon, men ikke appfiler', () => {
    expect(erÅpenStatiskFil('/favicon.png')).toBe(true)
    expect(erÅpenStatiskFil('/apple-touch-icon.png')).toBe(true)
    expect(erÅpenStatiskFil('/index.html')).toBe(false)
    expect(erÅpenStatiskFil('/sw.js')).toBe(false)
    expect(erÅpenStatiskFil('/assets/app.js')).toBe(false)
  })
})

describe('settSikkerhetshoder', () => {
  it('setter standard sikkerhetshoder og lar writeHead overstyre referrer-policy', async () => {
    const server = createServer((req, res) => {
      settSikkerhetshoder(res)
      if (req.url === '/streng') {
        res.writeHead(200, { 'referrer-policy': 'no-referrer' })
      } else {
        res.writeHead(200, { 'content-type': 'text/plain' })
      }
      res.end('ok')
    })
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
    try {
      const { port } = server.address() as { port: number }
      const vanlig = await fetch(`http://127.0.0.1:${port}/`)
      expect(vanlig.headers.get('x-content-type-options')).toBe('nosniff')
      expect(vanlig.headers.get('x-frame-options')).toBe('SAMEORIGIN')
      expect(vanlig.headers.get('referrer-policy')).toBe('same-origin')

      const streng = await fetch(`http://127.0.0.1:${port}/streng`)
      expect(streng.headers.get('x-content-type-options')).toBe('nosniff')
      expect(streng.headers.get('x-frame-options')).toBe('SAMEORIGIN')
      expect(streng.headers.get('referrer-policy')).toBe('no-referrer')
    } finally {
      server.close()
    }
  })
})
