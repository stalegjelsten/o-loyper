import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bildemål, lesProfilmappe, PROFILFIL } from './klubbprofil.ts'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
// SOI, en APP0 på 16 byte, og SOF0 med høyde 371 og bredde 160.
const JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...Array(14).fill(0),
  0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x73, 0x00, 0xa0, 0x03, ...Array(9).fill(0),
])

let mappe: string | null = null
afterEach(() => {
  if (mappe) rmSync(mappe, { recursive: true, force: true })
  mappe = null
})

describe('klubbprofilen på serveren', () => {
  it('leser størrelsen på bildene', () => {
    expect(bildemål(PNG, 'png')).toEqual({ bredde: 1, høyde: 1 })
    expect(bildemål(JPEG, 'jpeg')).toEqual({ bredde: 160, høyde: 371 })
    expect(bildemål(Buffer.from('<svg viewBox="0 0 760 852"></svg>'), 'svg')).toEqual({ bredde: 760, høyde: 852 })
    expect(bildemål(Buffer.from('<svg width="50mm" height="20"></svg>'), 'svg')).toEqual({ bredde: 50, høyde: 20 })
    expect(bildemål(Buffer.from('ikke et bilde'), 'svg')).toBeNull()
  })

  it('leser mappa, og sier fra om det som mangler', () => {
    mappe = mkdtempSync(join(tmpdir(), 'klubbprofil-'))
    expect(lesProfilmappe(mappe)).toEqual({ profil: null, feil: [] })
    writeFileSync(join(mappe, 'merke.svg'), '<svg viewBox="0 0 100 200"></svg>')
    writeFileSync(join(mappe, 'pil.jpg'), JPEG)
    writeFileSync(join(mappe, 'cup.png'), PNG)
    writeFileSync(
      join(mappe, PROFILFIL),
      JSON.stringify({
        kortnavn: 'HOK',
        navn: 'Heimby OK',
        farger: ['#c52845'],
        merke: 'merke.svg',
        nordpil: '../pil.jpg',
        logoer: [{ navn: 'Heimby-cupen', fil: 'cup.png' }, 'borte.png', 'tekst.txt'],
        godkjenningsmerker: [{ navn: 'Heimby o-krets', fil: 'merke.svg', farge: '1,0,0,0' }, { navn: 'Punktbilde', fil: 'cup.png' }],
      }),
    )
    const { profil, feil } = lesProfilmappe(mappe)
    expect(profil).toMatchObject({
      kortnavn: 'HOK',
      navn: 'Heimby OK',
      farger: ['#c52845'],
      merke: { navn: 'merke.svg', format: 'svg', forhold: 2 },
      // Bare filer i mappa: «../» faller bort.
      nordpil: { navn: 'pil.jpg', format: 'jpeg', forhold: 371 / 160 },
      logoer: [{ navn: 'Heimby-cupen', format: 'png', forhold: 1 }],
      godkjenningsmerker: [{ navn: 'Heimby o-krets', format: 'svg', forhold: 2, farge: '1,0,0,0' }],
    })
    expect(profil!.godkjenningsmerker).toHaveLength(1)
    expect(feil).toHaveLength(3)
  })

  it('sier fra om en fil som ikke kan leses', () => {
    mappe = mkdtempSync(join(tmpdir(), 'klubbprofil-'))
    writeFileSync(join(mappe, PROFILFIL), '{ ikke json')
    expect(lesProfilmappe(mappe).feil[0]).toMatch(/kan ikke leses/)
    writeFileSync(join(mappe, PROFILFIL), '{}')
    expect(lesProfilmappe(mappe)).toEqual({ profil: null, feil: ['klubbprofil.json mangler «kortnavn»'] })
  })
})
