import { describe, expect, it } from 'vitest'
import { dupliserObjekter, endreSymbol, leggTilSymbol, slettSymbol, startUtkast, symbolVed } from './loypelegging'
import { kvalitetskontroll } from './rapporter'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { medSperringer, sperrebelte } from './sperring'
import type { Kartsymbol } from './types'

const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="4000">Kart.ocd</map>
    <all-controls print-scale="4000" description-kind="symbols" />
  </event>
  <control id="10" kind="start"><location x="0" y="0" /></control>
  <control id="11" kind="normal"><code>31</code><location x="0" y="40" /></control>
  <control id="14" kind="finish"><location x="40" y="40" /></control>
  <course id="1" kind="normal" order="1">
    <name>A</name>
    <labels label-kind="sequence" />
    <first course-control="20" />
    <options print-scale="4000" description-kind="symbols" />
  </course>
  <course-control id="20" control="10"><next course-control="21" /></course-control>
  <course-control id="21" control="11"><next course-control="22" /></course-control>
  <course-control id="22" control="14" />
</course-scribe-event>
`
const event = parsePpen(FIL)

/** En sperring tvers over strekket fra start til 31, tegnet mot øst. */
const nySperring = () =>
  leggTilSymbol(startUtkast(event), {
    art: 'forbudt-grense',
    punkter: [
      { x: -10, y: 20 },
      { x: 10, y: 20 },
    ],
    sperrebelte: 3,
  })

const belteI = (symboler: Kartsymbol[] | undefined) =>
  (symboler ?? []).filter((s) => s.sperring !== undefined)

describe('sperrebelte', () => {
  it('legger beltet på høyre side i retningen linja er tegnet (y er nord)', () => {
    // Mot øst er høyre side sør.
    expect(sperrebelte([{ x: 0, y: 0 }, { x: 10, y: 0 }], 2)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: -2 },
      { x: 0, y: -2 },
    ])
    // Mot nord er høyre side øst.
    const nord = sperrebelte([{ x: 0, y: 0 }, { x: 0, y: 10 }], 2)
    expect(nord.slice(2).every((p) => p.x === 2)).toBe(true)
  })

  it('holder bredden i et hjørne, og kutter et krapt hjørne', () => {
    const vinkel = sperrebelte(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ],
      1,
    )
    // Venstresving: hjørnet på høyre side stikker ut til (11, -1).
    expect(vinkel[4]!.x).toBeCloseTo(11)
    expect(vinkel[4]!.y).toBeCloseTo(-1)
    const krapp = sperrebelte(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 0, y: 0.5 },
      ],
      1,
    )
    // Fire punkter tilbake: hjørnet er kuttet i to i stedet for en lang spiss.
    expect(krapp).toHaveLength(3 + 4)
    expect(Math.max(...krapp.map((p) => p.x))).toBeLessThan(12)
  })

  it('gir ingenting uten en linje', () => {
    expect(sperrebelte([{ x: 1, y: 1 }, { x: 1, y: 1 }], 2)).toEqual([])
  })
})

describe('medSperringer', () => {
  it('står urørt uten sperringer', () => {
    expect(medSperringer([{ id: '1', art: 'forbudt-grense', punkter: [] }], () => 'x')).toBeNull()
  })
})

describe('sperring i utkastet', () => {
  it('får et skravert belte når grensa legges inn', () => {
    const { utkast, id } = nySperring()
    const belter = belteI(utkast.event.symboler)
    expect(belter).toHaveLength(1)
    expect(belter[0]!.art).toBe('forbudt-område')
    expect(belter[0]!.sperring).toBe(id)
    expect(belter[0]!.id).not.toBe(id)
    // Beltet ligger under grensa.
    const ider = utkast.event.symboler!.map((s) => s.id)
    expect(ider.indexOf(belter[0]!.id)).toBeLessThan(ider.indexOf(id))
    expect(utkast.sisteObjekt).toBe(Number(belter[0]!.id))
  })

  it('følger grensa når den endres, og snur med linja', () => {
    const { utkast, id } = nySperring()
    const flyttet = endreSymbol(utkast, id, {
      punkter: [
        { x: 10, y: 20 },
        { x: -10, y: 20 },
      ],
    })
    const belte = belteI(flyttet.event.symboler)[0]!
    // Mot vest er høyre side nord.
    expect(Math.max(...belte.punkter.map((p) => p.y))).toBeCloseTo(23)
    const iLøype = endreSymbol(flyttet, id, { løyper: ['1'] })
    expect(belteI(iLøype.event.symboler)[0]!.løyper).toEqual(['1'])
  })

  it('forsvinner med grensa, og med «Bare grense»', () => {
    const { utkast, id } = nySperring()
    expect(belteI(slettSymbol(utkast, id).event.symboler)).toHaveLength(0)
    const bare = endreSymbol(utkast, id, (s) => {
      const ny = { ...s }
      delete ny.sperrebelte
      return ny
    })
    expect(belteI(bare.event.symboler)).toHaveLength(0)
    expect(bare.event.symboler!.find((s) => s.id === id)!.art).toBe('forbudt-grense')
  })

  it('gir en kopi sitt eget belte', () => {
    const { utkast, id } = nySperring()
    const belte = belteI(utkast.event.symboler)[0]!
    const kopi = dupliserObjekter(utkast, [id, belte.id!], 5, 5)
    const belter = belteI(kopi.utkast.event.symboler)
    expect(belter).toHaveLength(2)
    expect(new Set(belter.map((b) => b.sperring)).size).toBe(2)
  })

  it('velger grensa når man trykker i beltet', () => {
    const { utkast, id } = nySperring()
    expect(symbolVed(utkast.event.symboler!, { x: 0, y: 18.5 }, 0.5)?.id).toBe(id)
  })

  it('melder strekket over sperringa i kvalitetskontrollen', () => {
    const { utkast } = nySperring()
    const funn = kvalitetskontroll(utkast.event)
    expect(funn.some((f) => f.kategori === 'forbudt-område')).toBe(true)
  })

  it('står i .ppen som grense og forbudt område, og henger sammen etter lesing', () => {
    const { utkast, id } = nySperring()
    const { text, event: lest } = skrivLøyperPpen(FIL, utkast.event)
    expect(text).toContain('layout-barrier-width="3"')
    expect(text).toContain(`layout-barrier-of="${id}"`)
    const grense = lest.symboler!.find((s) => s.id === id)!
    expect(grense.sperrebelte).toBe(3)
    const belte = belteI(lest.symboler)[0]!
    expect(belte.art).toBe('forbudt-område')
    // Endres grensa etter lesing, følger beltet med.
    const etter = endreSymbol(startUtkast(lest), id, {
      punkter: [
        { x: -10, y: 30 },
        { x: 10, y: 30 },
      ],
    })
    expect(Math.min(...belteI(etter.event.symboler)[0]!.punkter.map((p) => p.y))).toBeCloseTo(27)
  })
})
