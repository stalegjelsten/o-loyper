import { describe, expect, it } from 'vitest'
import { løypeIder, silArrangement, silPpen } from './gjestelenke'
import { parsePpen } from './ppen'

/** To løyper som deler start, mål og post 31, med påtrykk i hver og i begge. */
const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="10000">Kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <!-- en merknad med <course id="2"> i seg -->
  <control id="10" kind="start"><location x="100" y="200" /></control>
  <control id="11" kind="normal"><code>31</code><location x="200" y="200" /></control>
  <control id="12" kind="normal"><code>32</code><location x="200" y="300" /></control>
  <control id="14" kind="normal"><code>44</code><location x="400" y="300" /></control>
  <control id="15" kind="normal"><code>45</code><location x="500" y="300" /></control>
  <control id="13" kind="finish"><location x="100" y="300" /></control>
  <course id="1" kind="normal" order="1">
    <name>Kort</name>
    <first course-control="20" />
  </course>
  <course id="2" kind="normal" order="2">
    <name>Lang</name>
    <first course-control="30" />
  </course>
  <course-control id="20" control="10"><next course-control="21" /></course-control>
  <course-control id="21" control="11"><next course-control="22" /></course-control>
  <course-control id="22" control="12"><next course-control="23" /></course-control>
  <course-control id="23" control="13" />
  <course-control id="30" control="10"><next course-control="31" /></course-control>
  <course-control id="31" control="11"><next course-control="32" /></course-control>
  <course-control id="32" control="14"><next course-control="33" /></course-control>
  <course-control id="33" control="15"><next course-control="34" /></course-control>
  <course-control id="34" control="13" />
  <leg id="1" start-control="11" end-control="12"><bends><location x="230" y="250" /></bends></leg>
  <leg id="2" start-control="14" end-control="15"><bends><location x="450" y="280" /></bends></leg>
  <special-object id="1" kind="first-aid">
    <location x="150" y="250" />
    <courses><course course="1" /></courses>
  </special-object>
  <special-object id="2" kind="water">
    <location x="450" y="250" />
    <courses><course course="2" /></courses>
  </special-object>
  <special-object id="3" kind="out-of-bounds">
    <location x="0" y="0" /><location x="10" y="0" /><location x="10" y="10" />
    <courses>
      <course course="1" />
      <course course="2" />
    </courses>
  </special-object>
  <special-object id="4" kind="forbidden">
    <location x="20" y="20" />
  </special-object>
</course-scribe-event>
`

describe('silPpen', () => {
  it('tar med bare løypa, postene og påtrykket i den', () => {
    const silt = silPpen(FIL, new Set(['1']))
    const lest = parsePpen(silt)

    expect(lest.courses.map((c) => c.name)).toEqual(['Kort'])
    expect(lest.controls.map((c) => c.code ?? c.kind).sort()).toEqual(
      ['31', '32', 'finish', 'start'].sort(),
    )
    expect(silt).not.toContain('<code>44</code>')
    expect(silt).not.toContain('<code>45</code>')
    expect(silt).not.toContain('Lang')
    expect(silt).not.toContain('kind="water"')
    expect(silt).not.toContain('<course course="2"')
    expect(silt).toContain('kind="out-of-bounds"')
    // Uten løypeliste: i alle løyper.
    expect(silt).toContain('kind="forbidden"')
    expect(lest.legs?.map((l) => [l.fromId, l.toId])).toEqual([['pp:11', 'pp:12']])
  })

  it('gir det samme som å sile løypene som alt er lest', () => {
    const hel = parsePpen(FIL)
    const fraFila = parsePpen(silPpen(FIL, new Set(['2'])))
    const fraLista = silArrangement(hel, new Set(['2']))

    expect(fraFila.courses).toEqual(fraLista.courses)
    expect(fraFila.controls).toEqual(fraLista.controls)
    expect(fraFila.legs).toEqual(fraLista.legs)
    expect(fraFila.symboler).toEqual(fraLista.symboler)
  })

  it('lar fila stå urørt når alle løypene er med', () => {
    expect(silPpen(FIL, new Set(['1', '2']))).toBe(FIL)
  })

  it('følger greinene i en gafling', () => {
    const fil = `<course-scribe-event>
  <event id="1"><title>T</title><map kind="OCAD" scale="10000">k.ocd</map></event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="normal"><code>31</code><location x="1" y="0" /></control>
  <control id="3" kind="normal"><code>32</code><location x="2" y="0" /></control>
  <control id="4" kind="finish"><location x="3" y="0" /></control>
  <course id="1" kind="normal"><name>A</name><first course-control="1" /></course>
  <course-control id="1" control="1" variation="fork" variation-end="4">
    <variation variation-id="1" course-control="2" />
    <variation variation-id="2" course-control="3" />
  </course-control>
  <course-control id="2" control="2"><next course-control="4" /></course-control>
  <course-control id="3" control="3"><next course-control="4" /></course-control>
  <course-control id="4" control="4" />
</course-scribe-event>`
    expect(silPpen(fil, new Set(['1']))).toBe(fil)
    expect(silPpen(fil, new Set())).not.toContain('<control')
  })
})

describe('løypeIder', () => {
  const løyper = [
    { id: '1', name: 'Kort' },
    { id: '2', name: 'Lang' },
  ]

  it('finner løypa på id-en, og ellers på navnet', () => {
    expect(løypeIder(løyper, [{ id: '1', navn: 'Annet' }])).toEqual(new Set(['1']))
    expect(løypeIder(løyper, [{ id: '9', navn: 'lang ' }])).toEqual(new Set(['2']))
    expect(løypeIder(løyper, [{ id: '9', navn: 'Borte' }])).toEqual(new Set())
  })
})
