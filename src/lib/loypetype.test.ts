import { describe, expect, it } from 'vitest'
import { hvorforIkkeVanlig, LØYPETYPER, løypetypeFor, løypevalgFor } from './loypetype'
import {
  erEndret,
  lagGafling,
  leggTilPost,
  nyLøype,
  settInnILøype,
  settKartbyttePåPost,
  settLøypetype,
  settMedKartbytte,
  startUtkast,
} from './loypelegging'
import { hvorforIkkeOcad9 } from './ocadSkrivbar'
import { parsePpen, skrivLøyperPpen } from './ppen'
import type { EventData } from './types'

function utkast() {
  const l = nyLøype(
    startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData),
    'Lang',
  )
  let u = l.utkast
  for (let i = 0; i <= 4; i++) {
    const r = leggTilPost(u, i === 0 ? 'start' : i === 4 ? 'finish' : 'normal', { x: i * 10, y: 0 })
    u = settInnILøype(r.utkast, l.id, r.id)
  }
  return { u, id: l.id }
}

const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1"><title>T</title><map kind="OCAD" scale="10000">Kart.ocd</map></event>
  <control id="1" kind="start"><location x="0" y="0" /></control>
  <control id="2" kind="finish"><location x="0" y="20" /></control>
  <course id="1" kind="normal" order="1">
    <name>A</name>
    <labels label-kind="sequence" />
    <first course-control="1" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="1" control="1"><next course-control="2" /></course-control>
  <course-control id="2" control="2" />
</course-scribe-event>`

describe('løypetypen', () => {
  it('følger med i .ppen-fila', () => {
    const u = settMedKartbytte(settLøypetype(startUtkast(parsePpen(FIL)), '1', 'klype'), '1', true)
    const { text } = skrivLøyperPpen(FIL, u.event)
    const lest = parsePpen(text)
    expect(lest.courses[0]).toMatchObject({ løypetype: 'klype', medKartbytte: true })
    const uten = settMedKartbytte(settLøypetype(startUtkast(lest), '1', 'vanlig'), '1', false)
    expect(skrivLøyperPpen(text, uten.event).text).not.toMatch(/layout-course-type|layout-map-exchanges/)
  })

  it('en vanlig løype viser ingen av valgene', () => {
    const { u } = utkast()
    const l = u.event.courses[0]!
    expect(løypetypeFor(l)).toBe('vanlig')
    expect(Object.values(løypevalgFor(l)).some(Boolean)).toBe(false)
  })

  it('typen og kartbyttet slår på hvert sitt valg, og kan tas bort igjen', () => {
    const { u, id } = utkast()
    const gaflet = settMedKartbytte(settLøypetype(u, id, 'gaflet'), id, true)
    expect(løypevalgFor(gaflet.event.courses[0]!)).toEqual({
      gafling: true,
      drag: false,
      klyper: false,
      tsjekkisk: false,
      kartbytte: true,
    })
    expect(erEndret(u.event, gaflet.event)).toBe(true)
    const tilbake = settMedKartbytte(settLøypetype(gaflet, id, 'vanlig'), id, false)
    expect(tilbake.event.courses[0]).toEqual(u.event.courses[0])
    const poeng = settLøypetype(gaflet, id, 'poeng').event.courses[0]!
    expect(poeng.art).toBe('poeng')
    expect(løypetypeFor(settLøypetype(settLøypetype(u, id, 'poeng'), id, 'klype').event.courses[0]!)).toBe('klype')
  })

  it('det løypa alt har, står framme uten at typen er valgt', () => {
    const { u, id } = utkast()
    const gaflet = lagGafling(u, id, 1, 'gafling', 2).event.courses[0]!
    expect(løypetypeFor(gaflet)).toBe('gaflet')
    expect(løypevalgFor(gaflet).gafling).toBe(true)
    expect(hvorforIkkeVanlig(gaflet)).toBe('gaflinger')
    const drag = settKartbyttePåPost(u, id, 2, { aktiv: true, vending: false, drag: 'tekst' }).event.courses[0]!
    expect(løypetypeFor(drag)).toBe('intervaller')
    expect(løypevalgFor(drag).kartbytte).toBe(false)
  })

  it('teksten viser til postlista når en post skal velges', () => {
    // Med «Sett post» tar et trykk i kartet posten med en gang til, og panelet
    // med valgene kommer ikke. En rad i lista velger alltid posten.
    const velgerPost = LØYPETYPER.filter((t) => t.hjelp?.toLowerCase().includes('trykk'))
    expect(velgerPost.map((t) => t.verdi)).toEqual(['gaflet', 'intervaller', 'klype'])
    for (const t of velgerPost) expect(t.hjelp).toContain('postlista')
  })

  it('stanser ikke skrivingen av en OCAD-løypefil', () => {
    const { u, id } = utkast()
    const ny = settMedKartbytte(settLøypetype(u, id, 'gaflet'), id, true)
    expect(hvorforIkkeOcad9(u.event, ny.event)).toBe(hvorforIkkeOcad9(u.event, u.event))
  })
})
