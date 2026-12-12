import { describe, expect, it } from 'vitest'
import { parsePpen } from './ppen'
import { layoutPerLøype, ppenMedLayoutPerLøype } from './ppenLayout'
import type { Paatrykk } from './kartnorm'

const løype = (id: string, navn: string, venstre: number, skala: number) => `
  <course id="${id}" kind="normal" order="${id}">
    <name>${navn}</name>
    <labels label-kind="sequence" />
    <first course-control="${id}0" />
    <print-area automatic="false" restrict-to-page-size="true" left="${venstre}" top="297" right="${venstre + 210}" bottom="0" page-width="827" page-height="1169" page-margins="0" page-landscape="false" />
    <options print-scale="${skala}" description-kind="symbols" />
  </course>
  <course-control id="${id}0" control="1" />`

const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="10000" ignore-missing-fonts="false" absolute-path="kart.ocd">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="1" kind="start"><code>S1</code><location x="100" y="150" /></control>
  ${løype('1', 'Lang', 0, 10000)}
  ${løype('2', 'Kort', 20, 10000)}
  ${løype('3', 'Sprint', 0, 5000)}
  <special-object id="10" kind="text" layout-scale="10000" layout-sheet-width="210.058" layout-sheet-height="296.926" layout-sheet-center-x="105" layout-sheet-center-y="148.5">
    <text>$(CourseName) · $(MapBlock)</text>
    <font name="Arial" bold="false" italic="false" height="3" />
    <location x="10" y="290" /><location x="100" y="280" />
  </special-object>
  <special-object id="11" kind="descriptions">
    <location x="10" y="200" /><location x="16" y="200" />
  </special-object>
  <special-object id="12" kind="descriptions">
    <location x="30" y="200" /><location x="36" y="200" />
    <courses><course course="2" /></courses>
  </special-object>
</course-scribe-event>`

const paatrykk: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret' }

describe('layoutPerLøype', () => {
  const event = parsePpen(FIL)
  const lagt = layoutPerLøype(event, { paatrykk, kartinfo: { navn: 'Testkart' } })
  const objekt = (id: string) => lagt.objekter!.find((o) => o.id === id)!

  it('gir layout som står ulikt i løypene, ett objekt per plassering', () => {
    const tekster = lagt.objekter!.filter((o) => o.art === 'tekst')
    const iLang = tekster.find((o) => o.løyper?.includes('1'))!
    const iKort = tekster.find((o) => o.løyper?.includes('2'))!
    expect(iLang.id).not.toBe(iKort.id)
    // Arket i Kort står 20 mm lenger øst, og teksten følger det.
    expect(iKort.punkter[0]!.x - iLang.punkter[0]!.x).toBeCloseTo(20)
    expect(new Set(tekster.flatMap((o) => o.løyper ?? []))).toEqual(new Set(['0', '1', '2', '3']))
  })

  it('skalerer skrifthøyden med målestokken, så teksten blir like stor på arket', () => {
    const tekster = lagt.objekter!.filter((o) => o.art === 'tekst')
    expect(tekster.find((o) => o.løyper?.includes('1'))!.skrift!.høyde).toBe(3)
    expect(tekster.find((o) => o.løyper?.includes('3'))!.skrift!.høyde).toBe(1.5)
  })

  it('fyller ut plassholderne bare appen kjenner, og lar Purple Pens stå', () => {
    const tekst = lagt.objekter!.find((o) => o.art === 'tekst')!.tekst!
    expect(tekst).toContain('$(CourseName)')
    expect(tekst).toContain('Testkart')
    expect(tekst).not.toContain('$(MapBlock)')
  })

  it('tar den felles postbeskrivelsen bort der løypa har sin egen', () => {
    const felles = lagt.objekter!.filter((o) => o.art === 'beskrivelse' && o.id !== '12')
    expect(felles.flatMap((o) => o.løyper ?? []).sort()).toEqual(['0', '1', '3'])
    expect(objekt('12').løyper).toEqual(['2'])
  })

  it('skriver en fil Purple Pen kan lese', () => {
    const ut = parsePpen(ppenMedLayoutPerLøype(FIL, { paatrykk }))
    expect(ut.objekter!.length).toBe(lagt.objekter!.length)
  })
})
