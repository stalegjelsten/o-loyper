import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import { alleVarianter, alleVarianterVisning, dragsteder, dragVedGaflingene, harGafling, opprettGafling, variantLøype } from './gafling'
import type { Paatrykk } from './kartnorm'
import { erstattTekstmakroer } from './layoutverktoy'
import { dragILøypa, dragoversikt, dragtekst } from './drag'
import { delErMed, delNavn, delvisning, dragnavn, parIVisningen, harKartvending, løypedeler } from './loypedeler'
import {
  dragHver,
  fjernGafling,
  lagGafling,
  lagSommerfuglAvSløyfer,
  leggTilPost,
  nyLøype,
  settDrag,
  settInnILøype,
  settInnVedInnsettingspunkt,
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
function trekanter(event: EventData, id: string, del?: number | number[]): number {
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
    expect(dragsteder(u.event, l).map((s) => s.leddId)).toEqual(['2', '3', '4', '5', '6', '7'])
    expect(dragHver(u.event, l, 2)).toEqual(['3', '5'])
    expect(dragHver(u.event, l, 3)).toEqual(['4'])
    expect(dragHver(u.event, l, 1)).toEqual(['2', '3', '4', '5', '6'])
  })

  it('står hel på ett kart, og deles i drag bare for den som ber om ett', () => {
    const start = løp()
    const u = settDrag(start.u, start.id, ['3', '5'], 'kartbytte')
    const l = u.event.courses[0]!
    expect(l.kartbytter).toEqual([
      { plass: 2, drag: 'kartbytte' },
      { plass: 4, drag: 'kartbytte' },
    ])
    expect(harKartvending(l)).toBe(false)

    const hel = delvisning(u.event, l, null)
    expect(hel.poster).toHaveLength(8)
    expect([...hel.dragstarter]).toEqual([
      [l.controlIds[2], [l.controlIds[3]]],
      [l.controlIds[4], [l.controlIds[5]]],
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
    const u = settDrag(start.u, start.id, ['3', '5'], 'tekst')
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
    let u = settDrag(start.u, start.id, ['3', '5', '6'], 'ingen')
    u = settKartbyttePåPost(u, start.id, 4, { aktiv: true })
    const l = u.event.courses[0]!
    const deler = løypedeler(u.event, l)
    expect(deler.map((d) => [d.fraIndeks, d.tilIndeks, d.drag])).toEqual([
      [0, 4, false],
      [4, 7, false],
    ])
    expect([...delvisning(u.event, l, 1).dragstarter]).toEqual([[l.controlIds[5], [l.controlIds[6]]]])
    // Å ta bort dragene rører ikke kartbyttet.
    expect(settDrag(u, start.id, [], 'ingen').event.courses[0]!.kartbytter).toEqual([{ plass: 4 }])
  })

  it('tegner trekant i ringen der et drag begynner', () => {
    const start = løp()
    const uten = trekanter(start.u.event, start.id)
    const med = settDrag(start.u, start.id, ['3', '5'], 'ingen')
    expect(uten).toBeGreaterThan(0)
    expect(trekanter(med.event, start.id)).toBe(uten + 2)
  })

  it('viser draget i postbeskrivelsen slik det er valgt', () => {
    const start = løp()
    const høyde = (rad: 'kartbytte' | 'tekst' | 'ingen') => {
      const u = settDrag(start.u, start.id, ['3', '5'], rad)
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
      const u = settDrag(start.u, start.id, ['3', '5'], rad)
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
    const u = settDrag(start.u, start.id, ['3'], 'tekst')
    const l = u.event.courses[0]!
    const gaflet = opprettGafling(u.event, l, 5, 'gafling')
    expect(gaflet.kartbytter).toEqual([{ plass: 2, drag: 'tekst' }])
    expect(gaflet.ledd!.filter((x) => x.drag).map((x) => x.postId)).toEqual([l.controlIds[2]])
  })

  /** Løypa gaflet fra post 2 til post 3, med en ekstra post i grein B. */
  function gaflet() {
    const start = løp()
    let u = lagGafling(start.u, start.id, 2, 'gafling', 2)
    const l = () => u.event.courses[0]!
    const hodeB = l().ledd!.find((x) => x.gafling)!.gafling!.greiner[1]!
    const ny = leggTilPost(u, 'normal', { x: 50, y: 30 })
    u = settInnVedInnsettingspunkt(ny.utkast, start.id, { slag: 'etter', ledd: hodeB }, ny.id).utkast
    return { u, id: start.id, iGreina: ny.id }
  }

  it('gjelder i alle variantene når løypa er gaflet', () => {
    const start = gaflet()
    const før = start.u.event.courses[0]!
    const steder = dragVedGaflingene(start.u.event, før)
    expect(steder).toHaveLength(2)
    const u = settDrag(start.u, start.id, steder, 'tekst')
    const l = u.event.courses[0]!
    expect(harGafling(l)).toBe(true)
    // Posten gaflingen går fra, har ett ledd i hver grein.
    expect(l.ledd!.filter((x) => x.drag)).toHaveLength(3)
    const varianter = alleVarianter(u.event, l)
    expect(varianter.map((v) => v.kartbytter.map((k) => v.controlIds[k.plass]))).toEqual([
      [l.controlIds[2], l.controlIds[3]],
      [l.controlIds[2], l.controlIds[3]],
    ])
    const b = variantLøype(u.event, l, 'B')
    expect(løypedeler(u.event, b).map((d) => [d.fraIndeks, d.tilIndeks, d.drag])).toEqual([
      [0, 2, true],
      [2, 4, true],
      [4, 8, true],
    ])
    expect(delvisning(u.event, b, null).dragstarter.get(l.controlIds[2]!)).toEqual([start.iGreina])
    // Greinene gjør bare det midterste draget ulikt langt.
    const spenn = dragoversikt(u.event, l)
    expect(spenn.map((d) => d.poster)).toEqual([
      { min: 2, maks: 2 },
      { min: 1, maks: 2 },
      { min: 3, maks: 3 },
    ])
    expect(spenn[1]!.lengdeM.min).toBe(200)
    expect(spenn[1]!.lengdeM.maks).toBeGreaterThan(200)
    // Uten dragene er løypa som før.
    expect(settDrag(u, start.id, [], 'tekst').event.courses[0]).toEqual(før)
  })

  it('kan slutte og begynne på en post inne i en grein', () => {
    const start = gaflet()
    const sted = dragsteder(start.u.event, start.u.event.courses[0]!).find((s) => s.postId === start.iGreina)!
    expect(sted.grein).toEqual({ bokstav: 'B', type: 'gafling' })
    const u = settDrag(start.u, start.id, [sted.leddId], 'kartbytte')
    const l = u.event.courses[0]!
    expect(l.kartbytter).toBeUndefined()
    expect(alleVarianter(u.event, l).map((v) => v.kartbytter)).toEqual([[], [{ plass: 3, drag: 'kartbytte' }]])
  })

  it('tegner trekantene i hver variant og i oversikten over alle', () => {
    const start = gaflet()
    const med = settDrag(start.u, start.id, dragVedGaflingene(start.u.event, start.u.event.courses[0]!), 'tekst')
    const uten = trekanter(start.u.event, start.id)
    expect(trekanter(med.event, start.id)).toBe(uten + 2)
    const l = med.event.courses[0]!
    expect([...alleVarianterVisning(med.event, l).dragstarter]).toEqual([
      [l.controlIds[2], [l.controlIds[3]]],
      [l.controlIds[3], [l.controlIds[4]]],
    ])
    const rader = (e: EventData) => beskrivelsesark(e, e.courses[0]!).rader
    expect(rader(med.event)).toBe(rader(start.u.event) + 2)
    expect(beskrivelsesark(med.event, l).svg).toContain('Nytt drag')
    expect(beskrivelsesark(med.event, l, 1, { variant: 'B' }).svg).toContain('Drag 2 · ')
  })

  it('settes for én post i den varianten som vises, og følger med nye greiner', () => {
    const start = gaflet()
    // Post 4 har ikke samme plass i de to variantene.
    const post4 = start.u.event.courses[0]!.controlIds[4]!
    const b = variantLøype(start.u.event, start.u.event.courses[0]!, 'B')
    const plass = b.controlIds.indexOf(post4)
    let u = settKartbyttePåPost(start.u, start.id, plass, { aktiv: true, drag: 'tekst' }, 'B')
    const dragposter = () =>
      alleVarianter(u.event, u.event.courses[0]!).map((v) => v.kartbytter.map((k) => v.controlIds[k.plass]))
    expect(dragposter()).toEqual([[post4], [post4]])
    // En gafling fra en start- og stopp-post beholder den i begge greinene.
    u = lagGafling(u, start.id, plass, 'gafling', 3, 'B')
    expect(dragposter().every((d) => d.length === 1 && d[0] === post4)).toBe(true)
    u = settKartbyttePåPost(u, start.id, plass, { aktiv: false }, 'BC')
    expect(dragposter().every((d) => d.length === 0)).toBe(true)
    // Et ekte kartbytte gjelder også i alle greinene.
    u = settKartbyttePåPost(u, start.id, plass, { aktiv: true }, 'BC')
    expect(dragposter().every((d) => d.length === 1 && d[0] === post4)).toBe(true)
  })

  it('gir et drag for hver sløyfe i en sommerfugl', () => {
    const start = løp()
    const midt = start.u.event.courses[0]!.controlIds[2]!
    let u = settDrag(start.u, start.id, ['3'], 'ingen')
    u = lagGafling(u, start.id, 2, 'sløyfe', 2)
    const hoder = u.event.courses[0]!.ledd!.find((x) => x.gafling)!.gafling!.greiner.slice(1)
    hoder.forEach((ledd, i) => {
      const ny = leggTilPost(u, 'normal', { x: 40, y: i === 0 ? 30 : -30 })
      u = settInnVedInnsettingspunkt(ny.utkast, start.id, { slag: 'etter', ledd }, ny.id).utkast
    })
    for (const v of alleVarianter(u.event, u.event.courses[0]!)) {
      expect(v.kartbytter.map((k) => v.controlIds[k.plass])).toEqual([midt, midt, midt])
    }
    // Uten sommerfuglen står draget på posten.
    const g = u.event.courses[0]!.ledd!.find((x) => x.gafling)!.gafling!.greiner[0]!
    expect(fjernGafling(u, start.id, g).event.courses[0]!.kartbytter).toEqual([{ plass: 2, drag: 'ingen' }])
  })

  it('beholder dragene når sløyfene rundt en post blir en sommerfugl', () => {
    const start = løp()
    const midt = start.u.event.courses[0]!.controlIds[2]!
    let u = settInnILøype(start.u, start.id, midt, 4)
    u = settInnILøype(u, start.id, midt, 6)
    const steder = dragsteder(u.event, u.event.courses[0]!).filter((s) => s.postId === midt)
    expect(steder).toHaveLength(3)
    u = lagSommerfuglAvSløyfer(settDrag(u, start.id, steder.map((s) => s.leddId), 'tekst'), start.id, midt)
    const varianter = alleVarianter(u.event, u.event.courses[0]!)
    expect(varianter).toHaveLength(2)
    for (const v of varianter) expect(v.kartbytter).toHaveLength(3)
  })

  it('står i .ppen-fila for hver grein, og leses tilbake', () => {
    const start = gaflet()
    const u = settDrag(start.u, start.id, dragVedGaflingene(start.u.event, start.u.event.courses[0]!), 'tekst')
    const { text } = skrivLøyperPpen(TOM, u.event)
    expect(text).not.toContain('map-exchange')
    expect(text.match(/layout-interval="text"/g)).toHaveLength(3)
    const lest = parsePpen(text)
    const lestLøype = lest.courses[0]!
    const kode = (e: EventData) => alleVarianter(e, e.courses[0]!).map((v) => v.kartbytter)
    expect(kode(lest)).toEqual(kode(u.event))
    // Et drag til i fila som alt har dem.
    const flere = settKartbyttePåPost(startUtkast(lest), lestLøype.id, 1, { aktiv: true, drag: 'tekst' }, 'A')
    expect(skrivLøyperPpen(text, flere.event).text.match(/layout-interval="text"/g)).toHaveLength(4)
  })

  it('viser noen av dragene, uten strek over dem som ikke er med', () => {
    const start = løp()
    const u = settDrag(start.u, start.id, ['3', '5'], 'tekst')
    const l = u.event.courses[0]!
    const koder = (del: number[]) => {
      const v = delvisning(u.event, l, del)
      return {
        plasser: v.plasser,
        par: parIVisningen(v.poster, v.hopp).map(([a, b]) => [l.controlIds.indexOf(a.id), l.controlIds.indexOf(b.id)]),
        numre: [...v.sekvens.values()].flat(),
        start: v.kartbytteStartId,
        dragstarter: [...v.dragstarter.keys()],
      }
    }
    // Drag 1 og 2 henger sammen, med trekant bare der drag 2 begynner.
    expect(koder([0, 1])).toEqual({
      plasser: [0, 1, 2, 3, 4],
      par: [[0, 1], [1, 2], [2, 3], [3, 4]],
      numre: [1, 2, 3, 4],
      start: null,
      dragstarter: [l.controlIds[2]],
    })
    // Drag 3 begynner på post 4, som i utskriften av ett drag: trekant, uten nummer.
    expect(koder([2])).toMatchObject({ plasser: [4, 5, 6, 7], numre: [5, 6], start: l.controlIds[4] })
    // Uten drag 2 går det ingen strek mellom post 2 og 4.
    expect(koder([0, 2])).toEqual({
      plasser: [0, 1, 2, 4, 5, 6, 7],
      par: [[0, 1], [1, 2], [4, 5], [5, 6], [6, 7]],
      numre: [1, 2, 5, 6],
      start: null,
      dragstarter: [l.controlIds[4]],
    })
    // Alle dragene, eller drag som ikke finnes, er hele løypa.
    expect(delvisning(u.event, l, [0, 1, 2]).plasser).toHaveLength(8)
    expect(delvisning(u.event, l, [9]).dragvalg).toBeNull()

    // Start + drag 2 i det første, drag 3 alene i det andre.
    expect(trekanter(u.event, start.id, [0, 1])).toBe(2)
    expect(trekanter(u.event, start.id, [0, 2])).toBe(2)

    expect(dragnavn([1, 0])).toBe('Drag 1–2')
    expect(dragnavn([0, 2, 3])).toBe('Drag 1, 3–4')
    expect(delErMed([1], [0, 1])).toBe(true)
    expect(delErMed([1], [0, 2])).toBe(false)
  })

  it('har bare dragene på arket i postbeskrivelsen og plassholderne', () => {
    const start = løp()
    const u = settDrag(start.u, start.id, ['3', '5'], 'tekst')
    const l = u.event.courses[0]!
    const ark = (del: number[]) => beskrivelsesark(u.event, l, 1, { del, modus: 'tekst' }).svg
    expect(ark([0, 1])).toContain('Drag (1–2/3)')
    expect(ark([0, 1])).toContain('0,8 km')
    expect(ark([0, 1])).toContain('Drag 2 · 0,4 km')
    // Draget som ikke er med på arket, står ikke i raden under den siste posten.
    expect(ark([0, 1])).not.toContain('Drag 3 · ')
    expect(ark([1, 2])).toContain('Start på drag 2')
    expect(ark([0, 2])).toContain('Start på drag 3')
    expect(
      erstattTekstmakroer('$(CoursePart) $(CourseLength)', {
        event: u.event,
        løype: l,
        utskriftsmålestokk: 10000,
        del: [0, 1],
        antallDeler: 3,
      }),
    ).toBe('Drag 1–2 av 3 0,8')
  })
})

describe('lagring når flere løyper er i samme fil', () => {
  /** Som `løp`, med en løype til foran, så de laveste id-ene i fila er tatt. */
  function toLøyper(): { u: Løypeutkast; fil: string; id: string } {
    const { u: første, id: førsteId } = løp()
    const poster = første.event.courses.find((l) => l.id === førsteId)!.controlIds
    const l = nyLøype(første, 'Løype 2')
    let u = l.utkast
    for (const p of poster) u = settInnILøype(u, l.id, p)
    const { text } = skrivLøyperPpen(TOM, u.event)
    return { u, fil: text, id: parsePpen(text).courses.find((c) => c.name === 'Løype 2')!.id }
  }
  const variantene = (event: EventData, id: string) => {
    const løype = event.courses.find((l) => l.id === id)!
    const perId = new Map(løype.ledd!.map((l) => [l.id, l]))
    return alleVarianter(event, løype).map((v) =>
      v.leddIder.map((l) => `${perId.get(l)!.postId}${perId.get(l)!.drag ?? ''}`).join('-'),
    )
  }

  it('gir hvert ledd sin egen id når løype nr. 2 gafles før den er lagret', () => {
    const start = toLøyper()
    const id = start.id
    let u = lagGafling(start.u, id, 2, 'gafling', 3)
    const løype = u.event.courses.find((l) => l.id === id)!
    u = settDrag(u, id, dragVedGaflingene(u.event, løype), 'kartbytte')
    const { text } = skrivLøyperPpen(TOM, u.event)
    const ider = [...text.matchAll(/<course-control id="(\d+)"/g)].map((m) => m[1])
    expect(new Set(ider).size).toBe(ider.length)
    expect(variantene(parsePpen(text), id)).toEqual(variantene(u.event, id))
  })

  it('beholder drag og flyttede numre når gaflingen tas bort igjen', () => {
    const { fil, id } = toLøyper()
    let u = startUtkast(parsePpen(fil))
    const post = u.event.courses.find((l) => l.id === id)!.controlIds[4]!
    u = {
      ...u,
      event: {
        ...u.event,
        courses: u.event.courses.map((l) => (l.id === id ? { ...l, nummerplass: { [post]: { x: 3, y: 4 } } } : l)),
      },
    }
    u = settDrag(u, id, dragHver(u.event, u.event.courses.find((l) => l.id === id)!, 2), 'tekst')
    const gaflet = skrivLøyperPpen(fil, lagGafling(u, id, 3, 'gafling').event).text
    const lest = startUtkast(parsePpen(gaflet))
    const løype = lest.event.courses.find((l) => l.id === id)!
    const uten = fjernGafling(lest, id, løype.ledd!.find((l) => l.gafling)!.id)
    const etter = parsePpen(skrivLøyperPpen(gaflet, uten.event).text).courses.find((l) => l.id === id)!
    expect(harGafling(etter)).toBe(false)
    expect(etter.kartbytter).toEqual(løype.kartbytter)
    expect(etter.kartbytter?.length).toBeGreaterThan(0)
    expect(etter.nummerplass).toEqual({ [post]: { x: 3, y: 4 } })
  })
})
