import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { medAppnavn, STANDARD_APPNAVN } from './appnavn.ts'

const index = readFileSync(join(process.cwd(), 'index.html'), 'utf8')

describe('navnet på appen hos verten', () => {
  it('står i index.html slik serveren venter det', () => {
    expect(index).toContain(`<title>${STANDARD_APPNAVN}</title>`)
    expect(index).toContain(`<meta name="apple-mobile-web-app-title" content="${STANDARD_APPNAVN}" />`)
  })

  it('byttes i tittelen og på hjemskjermen, trygt for HTML', () => {
    const ny = medAppnavn(index, '/app/index.html', 'Heimby-løyper <&>')
    expect(ny).toContain('<title>Heimby-løyper &lt;&amp;&gt;</title>')
    expect(ny).toContain('content="Heimby-løyper &lt;&amp;&gt;"')
    expect(ny).not.toContain(STANDARD_APPNAVN)
  })

  it('byttes i manifestet', () => {
    const manifest = JSON.stringify({ name: STANDARD_APPNAVN, short_name: STANDARD_APPNAVN, start_url: '/' })
    expect(JSON.parse(medAppnavn(manifest, 'manifest.webmanifest', 'Heimby-løyper'))).toEqual({
      name: 'Heimby-løyper',
      short_name: 'Heimby-løyper',
      start_url: '/',
    })
  })

  it('lar fila være med standardnavnet', () => {
    expect(medAppnavn(index, 'index.html', STANDARD_APPNAVN)).toBe(index)
  })
})
