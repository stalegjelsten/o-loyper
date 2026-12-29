import { describe, expect, it } from 'vitest'
import { createServer, type IncomingMessage } from 'node:http'
import { join } from 'node:path'
import {
  APP_CSP,
  cacheControlFor,
  erBygdFil,
  erUtenforOpprinnelse,
  erÅpenStatiskFil,
  medSkriptNonce,
  settSikkerhetshoder,
} from './sikkerhet.ts'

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

describe('erBygdFil', () => {
  it('kjenner filene fra byggingen, så en som mangler får 404 og ikke app-skallet', () => {
    expect(erBygdFil('assets/Loypelegger-Ab12Cd34.js')).toBe(true)
    expect(erBygdFil('/assets/style-9f8e7d6c.css')).toBe(true)
    for (const sti of ['', 'index.html', 'sw.js', 'lop/123456/kart', 'engangsloype/assets/x']) {
      expect(erBygdFil(sti), sti).toBe(false)
    }
  })
})

describe('erÅpenStatiskFil', () => {
  it('slipper gjennom favicon og apple-touch-icon, men ikke appfiler', () => {
    expect(erÅpenStatiskFil('/favicon.png')).toBe(true)
    expect(erÅpenStatiskFil('/apple-touch-icon.png')).toBe(true)
    expect(erÅpenStatiskFil('/skrifter/schibsted-grotesk-1.woff2')).toBe(true)
    expect(erÅpenStatiskFil('/skrifter/../index.html')).toBe(false)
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
      expect(vanlig.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
      expect(vanlig.headers.get('content-security-policy')).toBe(APP_CSP)

      const streng = await fetch(`http://127.0.0.1:${port}/streng`)
      expect(streng.headers.get('x-content-type-options')).toBe('nosniff')
      expect(streng.headers.get('x-frame-options')).toBe('SAMEORIGIN')
      expect(streng.headers.get('referrer-policy')).toBe('no-referrer')
    } finally {
      server.close()
    }
  })
})

describe('medSkriptNonce', () => {
  it('legger engangs-nonce på alle <script>-tagger og i CSP uten unsafe-inline', () => {
    const { html, csp } = medSkriptNonce('<html><script>a()</script><script>b()</script></html>')
    const treff = /script-src 'nonce-([^']+)'/.exec(csp)
    expect(treff?.[1]).toBeTruthy()
    expect(csp).not.toContain("script-src 'unsafe-inline'")
    // Noncen er base64 og kan ha «+» og «/», så den telles som tekst, ikke som mønster.
    expect(html.split(`<script nonce="${treff![1]}">`)).toHaveLength(3)
  })
})

describe('erUtenforOpprinnelse', () => {
  const req = (metode: string, headers: Record<string, string> = {}) =>
    ({ method: metode, headers }) as unknown as IncomingMessage

  it('slipper gjennom trygge metoder, Bearer-kall og kall uten nettleserhoder', () => {
    expect(erUtenforOpprinnelse(req('GET', { 'sec-fetch-site': 'cross-site' }))).toBe(false)
    expect(erUtenforOpprinnelse(req('HEAD', { origin: 'https://ond.example' }))).toBe(false)
    expect(
      erUtenforOpprinnelse(req('POST', { authorization: 'Bearer tok', 'sec-fetch-site': 'cross-site' })),
    ).toBe(false)
    expect(erUtenforOpprinnelse(req('POST', { host: 'loyper.example.no' }))).toBe(false)
  })

  it('avviser cross-site og same-site Sec-Fetch-Site, men godtar same-origin og none', () => {
    expect(erUtenforOpprinnelse(req('POST', { 'sec-fetch-site': 'cross-site' }))).toBe(true)
    expect(erUtenforOpprinnelse(req('PUT', { 'sec-fetch-site': 'same-site' }))).toBe(true)
    expect(erUtenforOpprinnelse(req('DELETE', { 'sec-fetch-site': 'same-origin' }))).toBe(false)
    expect(erUtenforOpprinnelse(req('POST', { 'sec-fetch-site': 'none' }))).toBe(false)
  })

  it('validerer Origin mot serverUrl og Host når Sec-Fetch-Site mangler', () => {
    expect(erUtenforOpprinnelse(req('POST', { origin: 'null', host: 'loyper.example.no' }))).toBe(true)
    expect(
      erUtenforOpprinnelse(req('POST', { origin: 'https://ond.example', host: 'loyper.example.no' })),
    ).toBe(true)
    expect(
      erUtenforOpprinnelse(
        req('POST', { origin: 'https://loyper.example.no', host: '127.0.0.1:8080' }),
        'https://loyper.example.no',
      ),
    ).toBe(false)
    expect(
      erUtenforOpprinnelse(req('POST', { origin: 'https://loyper.example.no', host: 'loyper.example.no' })),
    ).toBe(false)
  })
})
