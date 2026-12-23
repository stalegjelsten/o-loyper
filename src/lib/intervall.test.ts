import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import { opprettGafling } from './gafling'
import type { Paatrykk } from './kartnorm'
import { erstattTekstmakroer } from './layoutverktoy'
import { delNavn, delvisning, dragILøypa, dragtekst, harKartvending, løypedeler } from './loypedeler'
import {
  dragHver,
  leggTilPost,
  muligeDragplasser,
  nyLøype,
  settDrag,
  settInnILøype,
  settKartbyttePåPost,
  startUtkast,
  type Løypeutkast,
} from './loypelegging'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { FLYTT, KURVE, LINJE, LUKK } from './trykk/bane'
import { tegnLøype } from './trykk/loypeTegner'
import { Tegneliste, type Farge } from './trykk/tegneliste'
import type { EventData } from './types'

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'utskrift' }

const TOM = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Intervall</title>
    <map kind="OCAD" scale="10000">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
</course-scribe-event>`

/** Start, seks poster og mål på rekke, 20 mm (200 m) mellom hver. */
function løp(): { u: Løypeutkast; id: string } {
  let u = startUtkast(parsePpen(TOM))
  const l = nyLøype(u, 'Drag')
  u = l.utkast
  for (let i = 0; i <= 7; i++) {
    const r = leggTilPost(u, i === 0 ? 'start' : i === 7 ? 'finish' : 'normal', { x: i * 20, y: 0 })
    u = settInnILøype(r.utkast, l.id, r.id)
  }
  return { u, id: l.id }
}

/** Antall lukkede baner med tre hjørner i trykket: trekantene. */
function trekanter(event: EventData, id: string, del?: number): number {
  const liste = new Tegneliste()
  const farger: Farge[] = []
  const løype = event.courses.find((l) => l.id === id)!
  tegnLøype(liste, farger, { event, løype, paatrykk: PAATRYKK, ...(del !== undefined ? { del } : {}) })
  return [...liste.lag.values()]
    .flat()
    .flatMap((p) => (p.t === 'strek' ? [p.bane] : []))
    .reduce((n, bane) => n + trekanterI(bane), 0)
}

/** Tegneren kan samle flere figurer i én bane, så den deles ved hvert FLYTT. */
function trekanterI(bane: readonly number[]): number {
  let n = 0
  let linjer = 0
  let i = 0
  while (i < bane.length) {
    const op = bane[i]!
    if (op === FLYTT) linjer = 0
    if (op === LINJE) linjer++
    if (op === LUKK && linjer === 2) n++
    i += op === LUKK ? 1 : op === KURVE ? 7 : 3
    if (op === KURVE) linjer = 99
  }
  return n
}

describe('intervalløype', () => {
  it('foreslår start- og stopp-poster uten et siste drag som bare er veien til mål', () => {
    const { u } = løp()
    const l = u.event.courses[0]!
    expect(muligeDragplasser(u.event, l)).toEqual([1, 2, 3, 4, 5, 6])
    expect(dragHver(u.event, l, 2)).toEqual([2, 4])
    expect(dragHver(u.event, l, 3)).toEqual([3])
    expect(dragHver(u.event, l, 1)).toEqual([1, 2, 3, 4, 5])
  })

  it('står hel på ett kart, og deles i drag bare for den som ber om ett', () => {
    const start = løp()
    const u = settDrag(start.u, start.id, [2, 4], 'kartbytte')
    const l = u.event.courses[0]!
    expect(l.kartbytter).toEqual([
      { plass: 2, drag: 'kartbytte' },
      { plass: 4, drag: 'kartbytte' },
    ])
    expect(harKartvending(l)).toBe(false)

    const hel = delvisning(u.event, l, null)
    expect(hel.poster).toHaveLength(8)
    expect([...hel.dragstarter]).toEqual([
      [l.controlIds[2], [2]],
      [l.controlIds[4], [4]],
    ])
    // Posten beholder nummeret sitt.
    expect(hel.sekvens.get(l.controlIds[2]!)).toEqual([2])

    const deler = løypedeler(u.event, l)
    expect(deler.map((d) => [d.fraIndeks, d.tilIndeks, d.drag])).toEqual([
      [0, 2, true],
      [2, 4, true],
      [4, 7, true],
    ])
    const andre = delvisning(u.event, l, 1)
    expect(andre.kartbytteStartId).toBe(l.controlIds[2])
    expect(andre.dragstarter.size).toBe(0)
    expect(delNavn('Drag', 1, 3, true)).toBe('Drag – Drag 2')
  })

  it('regner lengden og postene i hvert drag', () => {
    const start = løp()
    const u = settDrag(start.u, start.id, [2, 4], 'tekst')
    const drag = dragILøypa(u.event, u.event.courses[0]!)
    expect(drag.map((d) => [d.poster, Math.round(d.lengdeM)])).toEqual([
      [2, 400],
      [2, 400],
      [2, 600],
    ])
    expect(dragtekst(drag, 2)).toBe('Drag 2 · 0,4 km')
    const l = u.event.courses[0]!
    const makro = (del: number | null) =>
      erstattTekstmakroer('$(CoursePart) $(CourseLength)', {
        event: u.event,
        løype: l,
        utskriftsmålestokk: 10000,
        del,
        antallDeler: 3,
      })
    expect(makro(2)).toBe('Drag 3 av 3 0,6')
  })

  it('lar ekte kartbytter dele løypa, med dragene inni delene', () => {
    const start = løp()
    let u = settDrag(start.u, start.id, [2, 4, 5], 'ingen')
    u = settKartbyttePåPost(u, start.id, 4, { aktiv: true })
    const l = u.event.courses[0]!
    const deler = løypedeler(u.event, l)
    expect(deler.map((d) => [d.fraIndeks, d.tilIndeks, d.drag])).toEqual([
      [0, 4, false],
      [4, 7, false],
    ])
    expect([...delvisning(u.event, l, 1).dragstarter]).toEqual([[l.controlIds[5], [1]]])
    // Å ta bort dragene rører ikke kartbyttet.
    expect(settDrag(u, start.id, [], 'ingen').event.courses[0]!.kartbytter).toEqual([{ plass: 4 }])
  })

  it('tegner trekant i ringen der et drag begynner', () => {
    const start = løp()
    const uten = trekanter(start.u.event, start.id)
    const med = settDrag(start.u, start.id, [2, 4], 'ingen')
    expect(uten).toBeGreaterThan(0)
    expect(trekanter(med.event, start.id)).toBe(uten + 2)
  })

  it('viser draget i postbeskrivelsen slik det er valgt', () => {
    const start = løp()
    const høyde = (rad: 'kartbytte' | 'tekst' | 'ingen') => {
      const u = settDrag(start.u, start.id, [2, 4], rad)
      return beskrivelsesark(u.event, u.event.courses[0]!).rader
    }
    const uten = beskrivelsesark(start.u.event, start.u.event.courses[0]!).rader
    expect(høyde('ingen')).toBe(uten)
    expect(høyde('kartbytte')).toBeGreaterThan(uten)
    expect(høyde('tekst')).toBeGreaterThan(uten)
  })

  it('skrives i .ppen uten kartbytte, så Purple Pen har én hel løype, og leses tilbake', () => {
    const start = løp()
    for (const rad of ['kartbytte', 'tekst', 'ingen'] as const) {
      const u = settDrag(start.u, start.id, [2, 4], rad)
      const { text } = skrivLøyperPpen(TOM, u.event)
      expect(text).not.toContain('map-exchange')
      expect(text.match(/layout-interval=/g)).toHaveLength(2)
      expect(parsePpen(text).courses[0]!.kartbytter).toEqual([
        { plass: 2, drag: rad },
        { plass: 4, drag: rad },
      ])
      // Tas dragene bort, er attributtet borte.
      const uten = skrivLøyperPpen(text, settDrag(startUtkast(parsePpen(text)), parsePpen(text).courses[0]!.id, [], rad).event)
      expect(uten.text).not.toContain('layout-interval')
    }
  })

  it('beholder draget når løypa får en gafling', () => {
    const start = løp()
    const u = settDrag(start.u, start.id, [2], 'tekst')
    const l = u.event.courses[0]!
    const gaflet = opprettGafling(u.event, l, 5, 'gafling')
    expect(gaflet.kartbytter).toEqual([{ plass: 2, drag: 'tekst' }])
    expect(gaflet.ledd!.filter((x) => x.drag).map((x) => x.postId)).toEqual([l.controlIds[2]])
  })
})
