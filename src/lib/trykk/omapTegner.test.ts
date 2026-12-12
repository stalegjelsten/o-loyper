import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lesOmapFil } from '../omapLes'
import { omapBane, omapKartfarger, omapPolylinjer, tegnOmap } from './omapTegner'
import { FLYTT, KURVE, LINJE, LUKK } from './bane'
import { lesKart, løyperPdf } from './loypePdf'
import { skrivPdf } from './pdfSkriver'

const koder = (tekst: string) => new TextEncoder().encode(tekst).buffer as ArrayBuffer

describe('omapBane og omapPolylinjer', () => {
  it('håndterer kubiske Bézier-kurver der flagg=1 står på startankeret', () => {
    const bane = omapBane([
      { x: 0, y: 0, flagg: 1 },
      { x: 1, y: 2, flagg: 0 },
      { x: 2, y: 2, flagg: 0 },
      { x: 3, y: 0, flagg: 0 },
    ])
    expect(bane).toEqual([FLYTT, 0, 0, KURVE, 1, 2, 2, 2, 3, 0])
  })

  it('deler flater med hull på OMAP_HULL (flagg 16 på siste punkt i ringen)', () => {
    const bane = omapBane(
      [
        { x: 0, y: 0, flagg: 0 },
        { x: 10, y: 0, flagg: 0 },
        { x: 10, y: 10, flagg: 0 },
        { x: 0, y: 10, flagg: 18 }, // 16 (hull) | 2 (lukk)
        { x: 2, y: 2, flagg: 0 },
        { x: 8, y: 2, flagg: 0 },
        { x: 8, y: 8, flagg: 2 },
      ],
      true,
    )
    const ops: number[] = []
    for (let i = 0; i < bane.length; ) {
      const op = bane[i++]!
      ops.push(op)
      i += op === KURVE ? 6 : op === LUKK ? 0 : 2
    }
    expect(ops.filter((v) => v === FLYTT)).toHaveLength(2)
    expect(ops.filter((v) => v === LUKK)).toHaveLength(2)

    const ringer = omapPolylinjer(
      [
        { x: 0, y: 0, flagg: 0 },
        { x: 10, y: 0, flagg: 0 },
        { x: 10, y: 10, flagg: 0 },
        { x: 0, y: 10, flagg: 18 },
        { x: 2, y: 2, flagg: 0 },
        { x: 8, y: 2, flagg: 0 },
        { x: 8, y: 8, flagg: 2 },
      ],
      true,
    )
    expect(ringer).toHaveLength(2)
  })

  it('deler åpne linjer ved OMAP_GAP (flagg 4)', () => {
    const bane = omapBane([
      { x: 0, y: 0, flagg: 0 },
      { x: 5, y: 0, flagg: 4 },
      { x: 10, y: 0, flagg: 0 },
      { x: 15, y: 0, flagg: 0 },
    ])
    expect(bane).toEqual([FLYTT, 0, 0, LINJE, 5, 0, FLYTT, 10, 0, LINJE, 15, 0])
  })
})

describe('tegnOmap', () => {
  it('tegner kombinerte symboler, flere flatemønstre, linjekanter, punktsymboler, tekst og arbeidsområde', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<map xmlns="http://openorienteering.org/apps/mapper/xml/v2" version="9">
<georeferencing scale="10000"><projected_crs id="Local"/></georeferencing>
<colors count="3">
  <color priority="0" name="Black" c="0" m="0" y="0" k="1" opacity="1"><spotcolors knockout="true"><namedcolor>BLACK</namedcolor></spotcolors></color>
  <color priority="1" name="Blue" c="0.87" m="0.18" y="0" k="0" opacity="1"><spotcolors><namedcolor>BLUE</namedcolor></spotcolors></color>
  <color priority="2" name="Brown" c="0" m="0.56" y="1" k="0.18" opacity="1"/>
</colors>
<symbols count="5">
  <symbol type="1" id="1" code="204" name="Boulder">
    <point_symbol rotatable="true" inner_radius="300" inner_color="0" outer_width="100" outer_color="1" elements="0"/>
  </symbol>
  <symbol type="2" id="2" code="501" name="Road">
    <line_symbol color="2" line_width="600" join_style="1" cap_style="0">
      <borders><border color="0" width="120" shift="60" dashed="false"/></borders>
    </line_symbol>
  </symbol>
  <symbol type="4" id="3" code="304" name="Water">
    <area_symbol inner_color="1" patterns="2">
      <pattern type="1" angle="0" line_spacing="1000" line_offset="0" offset_along_line="0" color="0" line_width="100"/>
      <pattern type="2" angle="0" line_spacing="2000" line_offset="0" offset_along_line="0" point_distance="2000">
        <symbol type="1" code="" name="Dot"><point_symbol inner_radius="100" inner_color="0" outer_width="0" outer_color="-1" elements="0"/></symbol>
      </pattern>
    </area_symbol>
  </symbol>
  <symbol type="16" id="4" code="304.1" name="Lake with bank">
    <combined_symbol parts="2">
      <part symbol="3"/>
      <part private="true">
        <symbol type="2" code="304.2" name="Bank"><line_symbol color="0" line_width="180" join_style="1" cap_style="0"/></symbol>
      </part>
    </combined_symbol>
  </symbol>
  <symbol type="8" id="5" code="603" name="Height">
    <text_symbol rotatable="true"><font family="Arial" size="1800" bold="true"/><text color="0" line_spacing="1"/></text_symbol>
  </symbol>
</symbols>
<parts count="1"><part name="default"><objects count="4">
  <object type="0" symbol="1"><coords count="1">5000 -5000;</coords></object>
  <object type="1" symbol="2"><coords count="2">0 0;20000 0;</coords></object>
  <object type="1" symbol="4"><coords count="4">0 0;10000 0;10000 -10000;0 -10000 18;</coords></object>
  <object type="4" symbol="5" h_align="1" v_align="2"><coords count="1">15000 -15000;</coords><text>245</text></object>
</objects></part></parts>
</map>`
    const kart = lesOmapFil(koder(xml))
    expect(omapKartfarger(kart).map((f) => f.navn)).toEqual(['Black', 'Blue', 'Brown'])

    const tegning = tegnOmap(kart)
    expect(tegning.advarsler).toEqual([])
    expect(tegning.farger.find((f) => f.navn === 'Blue')?.blandes).toBe(true)
    expect(tegning.farger.find((f) => f.navn === 'Black')?.blandes).toBeUndefined()
    // Alle tre fargelagene skal ha primitiver: svart (kant/skravur/prikker/tekst/stein), blå (fyll/ytre sirkel), brun (vei)
    expect(tegning.liste.lag.get(0)?.length).toBeGreaterThan(0)
    expect(tegning.liste.lag.get(1)?.length).toBeGreaterThan(0)
    expect(tegning.liste.lag.get(2)?.length).toBeGreaterThan(0)

    // Beskjæring (kartkropp) skal klippe utstrekningen
    const klippet = tegnOmap(kart, undefined, { kropp: { minX: 2, minY: 2, maxX: 8, maxY: 8 } })
    expect(klippet.utstrekning).toEqual({ minX: 2, minY: 2, maxX: 8, maxY: 8 })

    // Ende-til-ende løype-PDF gjennom `lesKart` + `løyperPdf`
    const kilde = await lesKart(koder(xml))
    expect(kilde.t).toBe('omap')
    const pdfRes = await løyperPdf(
      kilde,
      [
        {
          event: {
            title: 'Testløp',
            mapFile: 'test.omap',
            mapScale: 10000,
            controls: [
              { id: 'pp:1', kind: 'start', x: 2, y: 2, descriptions: [] },
              { id: 'pp:2', kind: 'normal', code: '31', x: 8, y: 8, descriptions: [] },
              { id: 'pp:3', kind: 'finish', x: 12, y: 5, descriptions: [] },
            ],
            courses: [
              { id: '1', name: 'A-lang', controlIds: ['pp:1', 'pp:2', 'pp:3'], lengthM: 200 },
            ],
          },
          løypeId: '1',
          paatrykk: { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'utskrift', norm: 'isom' },
        },
      ],
      'Testløp',
    )
    expect(pdfRes.advarsler.flat()).toEqual([])
    expect(pdfRes.pdf.length).toBeGreaterThan(1000)
  })

  const EKTE_OMAP = process.env.KART_OMAP ?? ''
  it.skipIf(!EKTE_OMAP || !existsSync(EKTE_OMAP))('tegner komplett eksempelkart til PDF uten advarsler', async () => {
    const kart = lesOmapFil(readFileSync(EKTE_OMAP))
    const tegning = tegnOmap(kart)
    expect(tegning.advarsler).toEqual([])
    expect(Number.isFinite(tegning.utstrekning.minX)).toBe(true)
    const u = tegning.utstrekning
    const bredde = u.maxX - u.minX + 10
    const høyde = u.maxY - u.minY + 10
    const pdf = await skrivPdf(tegning.liste, tegning.farger, {
      bredde,
      høyde,
      utsnitt: u,
      x: 5,
      y: 5,
      forstørrelse: 1,
      tittel: 'complete map',
    })
    expect(pdf.length).toBeGreaterThan(1000)
    if (process.env.OMAP_DEBUG_PDF) writeFileSync(process.env.OMAP_DEBUG_PDF, pdf)
  })
})
