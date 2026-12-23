import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import { harFlereStarter } from './flereStarter'
import { byggKartindeks } from './kartgjenkjenning'
import { starttrekanter } from './loypedeler'
import { legNøkkel, legOppslag } from './legs'
import {
  dupliserLøype,
  erEndret,
  flyttPost,
  leggTilKnekk,
  leggTilPost,
  nyLøype,
  settInnILøype,
  slettPost,
  startUtkast,
  type Løypeutkast,
} from './loypelegging'
import { purplePenIder } from './ocadKonvertering'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { langsStien, avstandTilSti } from './stifolging'
import {
  erUtdatert,
  etapper,
  feilIOppsettet,
  fjernTsjekkisk,
  foreslåUtenKort,
  foreslåVeksling,
  grunnløypeFor,
  hvorforIkkeGrunnløype,
  lagTsjekkisk,
  tsjekkiskeLengder,
  vekslingHver,
} from './tsjekkisk'
import { oppsettFraAttributt, oppsettTilAttributt } from './tsjekkiskOppsett'
import type { Course } from './types'

const TOM = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1"><title>T</title><map kind="OCAD" scale="10000">Kart.ocd</map>
  <all-controls print-scale="10000" description-kind="symbols" /></event>
</course-scribe-event>`

/**
 * Seks sløyfer med tre poster hver langs en sti på y = 0. Vekslingspunktene
 * ligger på x = 0, 20 … 120, og sløyfene annenhver over og under stien.
 */
function grunnløype(antall = 6): { u: Løypeutkast; id: string; kode: (id: string) => string } {
  let u = startUtkast(parsePpen(TOM))
  const legg = (kind: 'start' | 'normal' | 'finish', x: number, y: number) => {
    const r = leggTilPost(u, kind, { x, y })
    u = r.utkast
    return r.id
  }
  const ider = [legg('start', 0, 0)]
  for (let i = 0; i < antall; i++) {
    const s = i % 2 === 0 ? 1 : -1
    ider.push(legg('normal', i * 20 + 2, 8 * s), legg('normal', i * 20 + 10, 20 * s), legg('normal', i * 20 + 18, 8 * s))
    ider.push(i === antall - 1 ? legg('finish', antall * 20, 0) : legg('normal', (i + 1) * 20, 0))
  }
  const l = nyLøype(u, 'Grunnløype')
  u = l.utkast
  for (const id of ider) u = settInnILøype(u, l.id, id)
  return { u, id: l.id, kode: (x) => u.event.controls.find((c) => c.id === x)?.code ?? '' }
}

const løype = (u: Løypeutkast, id: string | undefined): Course => u.event.courses.find((l) => l.id === id)!
const standard = (u: Løypeutkast, id: string) => {
  const veksling = vekslingHver(løype(u, id), 3)
  return { veksling, utenKort: foreslåUtenKort(u.event, løype(u, id), veksling), tilbake: true, kort: true }
}
const laget = (antall = 6) => {
  const g = grunnløype(antall)
  const valg = standard(g.u, g.id)
  return { ...g, valg, etter: lagTsjekkisk(g.u, g.id, valg) }
}
/** Et kart med én bølgete sti, to biter med et lite glipp imellom, og en sidesti som krysser. */
const stikart = () =>
  byggKartindeks(
    [
      { sym: 505000, objType: 2, ringer: [[{ x: -5, y: 0 }, { x: 10, y: 5 }, { x: 40, y: 0 }]] },
      { sym: 505000, objType: 2, ringer: [[{ x: 40.6, y: 0 }, { x: 70, y: -5 }, { x: 125, y: 0 }]] },
      { sym: 505000, objType: 2, ringer: [[{ x: 60, y: -30 }, { x: 60, y: 30 }]] },
    ],
    [{ symNum: 505000, type: 2, description: 'Footpath' }],
  )!

describe('etappene', () => {
  it('er annenhver fram, og den andres på vei tilbake', () => {
    const nr = (løper: 0 | 1, n = 6) => etapper(n, true, løper).map((e) => e.sløyfe + 1)
    expect(nr(0)).toEqual([1, 3, 5, 6, 4, 2])
    expect(nr(1)).toEqual([2, 4, 6, 5, 3, 1])
    expect(nr(0, 5)).toEqual([1, 3, 5, 4, 2])
    expect(nr(1, 5)).toEqual([2, 4, 5, 3, 1])
    expect(etapper(4, false, 1).map((e) => e.sløyfe + 1)).toEqual([2, 4])
  })
})

describe('lagTsjekkisk', () => {
  it('lager fire løyper der hver løper tar hver sløyfe én gang', () => {
    const { etter, id, kode } = laget()
    const o = løype(etter, id).tsjekkisk!
    expect(etter.event.courses.map((l) => l.name)).toEqual(['Grunnløype', 'Lang 1', 'Lang 2', 'Kort 1', 'Kort 2'])
    const koder = (slag: keyof typeof o.løyper) =>
      løype(etter, o.løyper[slag]).controlIds.map(kode).filter(Boolean)
    expect(koder('lang1').slice(0, 6)).toEqual(['31', '32', '33', '39', '40', '41'])
    expect([...koder('lang1')].sort()).toEqual([...koder('lang2')].sort())
    expect(koder('lang1')).toHaveLength(18)
    expect(koder('kort1')).toHaveLength(12)
    expect(koder('kort1')).not.toContain('32')
    // Vekslingspunktene er start og mål, ikke poster, i løypene løperne får.
    expect(koder('lang1')).not.toContain('34')
  })

  it('går fra starten ved ett punkt til målet ved det neste, for alle antall', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      const { etter, id } = laget(n)
      const slag = new Map(etter.event.controls.map((c) => [c.id, c]))
      for (const l of Object.values(løype(etter, id).tsjekkisk!.løyper)) {
        const ider = løype(etter, l).controlIds
        expect(slag.get(ider[0]!)!.kind).toBe('start')
        expect(slag.get(ider.at(-1)!)!.kind).toBe('finish')
        ider.slice(1).forEach((b, i) => {
          const [fra, til] = [slag.get(ider[i]!)!, slag.get(b)!]
          expect(fra.kind === 'finish').toBe(til.kind === 'start')
          // Transporten går alltid til nabopunktet.
          if (fra.kind === 'finish') expect(Math.abs(fra.x - til.x)).toBe(20)
        })
      }
    }
  })

  it('merker transporten, også i postbeskrivelsen', () => {
    const { etter, id } = laget()
    const l = løype(etter, løype(etter, id).tsjekkisk!.løyper.lang1)
    const legs = legOppslag(etter.event.legs ?? [])
    const slag = new Map(etter.event.controls.map((c) => [c.id, c.kind]))
    l.controlIds.slice(1).forEach((b, i) => {
      const a = l.controlIds[i]!
      if (slag.get(a) === 'finish') expect(legs.get(legNøkkel(a, b))?.merking).toBe('hele')
    })
    expect(JSON.stringify(beskrivelsesark(etter.event, l)).match(/200 m/g)?.length).toBeGreaterThanOrEqual(5)
  })

  it('gir en start som brukes begge veier, to trekanter', () => {
    const { etter, id } = laget()
    const o = løype(etter, id).tsjekkisk!
    const perId = new Map(etter.event.controls.map((c) => [c.id, c]))
    const poster = løype(etter, o.løyper.lang1).controlIds.map((x) => perId.get(x)!)
    const legs = legOppslag(etter.event.legs ?? [])
    expect(starttrekanter(poster, o.punkter[0]!.start, legs)).toHaveLength(1)
    expect(starttrekanter(poster, o.punkter[2]!.start, legs)).toHaveLength(2)
    expect(harFlereStarter({ controlIds: poster.map((c) => c.id) }, etter.event.controls)).toBe(true)
    expect(harFlereStarter(løype(etter, id), etter.event.controls)).toBe(false)
  })

  it('snur knekkene i grunnløypa på vei tilbake', () => {
    const g = grunnløype()
    const l = løype(g.u, g.id)
    const [a, b] = [l.controlIds[1]!, l.controlIds[2]!]
    let u = leggTilKnekk(g.u, a, b, { x: 3, y: 12 })
    u = leggTilKnekk(u, a, b, { x: 6, y: 17 })
    const etter = lagTsjekkisk(u, g.id, standard(u, g.id))
    const legs = legOppslag(etter.event.legs ?? [])
    expect(legs.get(legNøkkel(b, a))!.bends).toEqual([...legs.get(legNøkkel(a, b))!.bends].reverse())
  })

  it('oppdaterer de samme løypene når grunnløypa endres', () => {
    const { etter, id, valg } = laget()
    const o = løype(etter, id).tsjekkisk!
    expect(erUtdatert(etter, id)).toBe(false)
    const flyttet = flyttPost(etter, valg.veksling[0]!, { x: 21, y: 1 })
    expect(erUtdatert(flyttet, id)).toBe(true)
    const igjen = lagTsjekkisk(flyttet, id, valg)
    expect(løype(igjen, id).tsjekkisk).toEqual(o)
    expect(igjen.event.controls.find((c) => c.id === o.punkter[1]!.start)).toMatchObject({ x: 21, y: 1 })
    expect(igjen.event.controls).toHaveLength(etter.event.controls.length)
    // En ny post i en sløyfe kommer med i de lange løypene.
    const ny = leggTilPost(etter, 'normal', { x: 6, y: 25 })
    const medNy = settInnILøype(ny.utkast, id, ny.id, 2)
    expect(erUtdatert(medNy, id)).toBe(true)
    expect(løype(lagTsjekkisk(medNy, id, valg), o.løyper.lang2).controlIds).toContain(ny.id)
  })

  it('lar knekk på transporten stå, til stien legges på nytt', () => {
    const { etter, id, valg } = laget()
    const o = løype(etter, id).tsjekkisk!
    const [a, b] = [o.punkter[1]!.mål, o.punkter[2]!.start]
    const rettet = leggTilKnekk(etter, a, b, { x: 30, y: 4 })
    const knekk = (u: Løypeutkast) => legOppslag(u.event.legs ?? []).get(legNøkkel(a, b))!.bends.length
    expect(knekk(lagTsjekkisk(rettet, id, valg))).toBe(1)
    expect(knekk(lagTsjekkisk(rettet, id, valg, { nySti: true }))).toBe(0)
  })

  it('tar bort de korte løypene, og alt sammen, uten å røre grunnløypa', () => {
    const { u, etter, id, valg } = laget()
    const uten = lagTsjekkisk(etter, id, { ...valg, kort: false })
    expect(uten.event.courses.map((l) => l.name)).toEqual(['Grunnløype', 'Lang 1', 'Lang 2'])
    const bare = lagTsjekkisk(etter, id, { ...valg, tilbake: false })
    expect(bare.event.controls.length).toBeLessThan(etter.event.controls.length)
    const borte = fjernTsjekkisk(etter, id)
    expect(borte.event.controls).toEqual(u.event.controls)
    expect(borte.event.courses.map((l) => l.controlIds)).toEqual(u.event.courses.map((l) => l.controlIds))
    expect(løype(borte, id).tsjekkisk).toBeUndefined()
  })

  it('lager på nytt det som er slettet for hånd', () => {
    const { etter, id, valg } = laget()
    const o = løype(etter, id).tsjekkisk!
    const uten = slettPost(etter, o.punkter[3]!.start)
    const igjen = lagTsjekkisk(uten, id, valg)
    expect(igjen.event.controls).toHaveLength(etter.event.controls.length)
    expect(igjen.sistePost).toBeGreaterThan(etter.sistePost)
  })

  it('sier fra om valg som ikke går', () => {
    const { u, id, valg } = laget()
    const l = løype(u, id)
    expect(feilIOppsettet(l, { ...valg, veksling: [] })).toContain('minst ett')
    expect(feilIOppsettet(l, { ...valg, veksling: l.controlIds.slice(1, 3) })).toContain('Sløyfe 1')
    expect(feilIOppsettet(l, { ...valg, utenKort: l.controlIds.slice(1, 4) })).toContain('korte')
    expect(hvorforIkkeGrunnløype(u.event, { ...l, art: 'poeng' })).toBeTruthy()
    expect(hvorforIkkeGrunnløype(u.event, { ...l, controlIds: l.controlIds.slice(1) })).toContain('start')
    expect(lagTsjekkisk(u, id, { ...valg, veksling: [] })).toBe(u)
  })

  it('regner lengdene', () => {
    const { etter, id } = laget()
    const r = tsjekkiskeLengder(etter.event, løype(etter, id))!
    expect(r.sløyfer.every((s) => Math.round(s.sti) === 200)).toBe(true)
    for (const { løype: l, lengde } of r.løyper) {
      expect(lengde.orientering + lengde.transport).toBeCloseTo(l.lengthM, 0)
      expect(Math.round(lengde.transport)).toBe(1000)
      // Løper 1 jogger tilbake til start til slutt, løper 2 ut til den første.
      expect(Math.round(lengde.utenom)).toBe(200)
    }
    expect(r.sløyfer[0]!.kort).toBeLessThan(r.sløyfer[0]!.lang)
  })
})

describe('løypefila', () => {
  it('leser attributtet den skriver', () => {
    const o = {
      veksling: ['4', '8'],
      utenKort: ['2'],
      tilbake: false,
      kort: true,
      punkter: [{ post: '1', start: '1', mål: '20' }],
      løyper: { lang1: '2', kort2: '5' },
    }
    expect(oppsettFraAttributt(oppsettTilAttributt(o))).toEqual(o)
    expect(oppsettFraAttributt('tull')).toBeUndefined()
    expect(oppsettFraAttributt(null)).toBeUndefined()
  })

  it('beholder løypene og oppsettet, så de kan oppdateres etterpå', () => {
    const { etter, id, valg } = laget()
    const { text } = skrivLøyperPpen(TOM, etter.event)
    const lest = parsePpen(text)
    expect(lest.courses.map((l) => l.controlIds)).toEqual(etter.event.courses.map((l) => l.controlIds))
    expect(lest.courses[0]!.tsjekkisk).toEqual(løype(etter, id).tsjekkisk)
    const strekk = (e: typeof lest) =>
      new Map((e.legs ?? []).map((l) => [legNøkkel(l.fromId, l.toId), [l.merking, l.bends]]))
    expect(strekk(lest)).toEqual(strekk(etter.event))
    const igjen = lagTsjekkisk(startUtkast(lest), id, valg)
    expect(igjen.event.courses.map((l) => l.id)).toEqual(etter.event.courses.map((l) => l.id))
    const uten = skrivLøyperPpen(text, fjernTsjekkisk(startUtkast(lest), id).event).text
    expect(uten).not.toContain('layout-czech-relay')
  })

  it('følger med til nye id-er, og ikke til en kopi', () => {
    const { etter, id } = laget()
    const { event, nyId } = purplePenIder(etter.event)
    const o = løype(etter, id).tsjekkisk!
    expect(event.courses[0]!.tsjekkisk!.veksling).toEqual(o.veksling.map((x) => nyId.get(x)))
    expect(grunnløypeFor(event, event.courses[1]!.id)?.name).toBe('Grunnløype')
    const kopi = dupliserLøype(etter, id)!
    expect(løype(kopi.utkast, kopi.id).tsjekkisk).toBeUndefined()
  })
})

describe('stien', () => {
  it('følges gjennom et glipp, og ikke der det ikke er noen', () => {
    const indeks = stikart()
    const vei = langsStien(indeks, { x: 0, y: 1.6 }, { x: 80, y: -4 })!
    expect(vei.some((p) => Math.hypot(p.x - 10, p.y - 5) < 0.2)).toBe(true)
    expect(vei.some((p) => Math.hypot(p.x - 70, p.y + 5) < 0.2)).toBe(true)
    expect(langsStien(indeks, { x: 0, y: 1.6 }, { x: 80, y: 40 })).toBeNull()
    expect(avstandTilSti(indeks, { x: 60, y: 20 })).toBeCloseTo(0, 3)
    expect(avstandTilSti(indeks, { x: 90, y: 20 })).toBeNull()
  })

  it('svinger inn på en sti som krysser', () => {
    const vei = langsStien(stikart(), { x: 50, y: -1.6 }, { x: 60, y: 25 })!
    expect(vei.some((p) => Math.abs(p.x - 60) < 0.05 && Math.abs(p.y + 3.3) < 0.1)).toBe(true)
  })

  it('gir transporten samme vei begge veier, og foreslår vekslingspunktene på den', () => {
    const { u, id, valg } = laget()
    const indeks = byggKartindeks(
      [{ sym: 505000, objType: 2, ringer: [[{ x: -5, y: 0 }, { x: 60, y: 0 }, { x: 70, y: -5 }, { x: 80, y: 0 }, { x: 125, y: 0 }]] }],
      [{ symNum: 505000, type: 2, description: 'Footpath' }],
    )
    const etter = lagTsjekkisk(u, id, valg, { indeks })
    expect(erEndret(u.event, etter.event)).toBe(true)
    const o = løype(etter, id).tsjekkisk!
    const legs = legOppslag(etter.event.legs ?? [])
    // Løper 1 går 3 → 4 fram, og løper 2 går 4 → 3 tilbake.
    const frem = legs.get(legNøkkel(o.punkter[3]!.mål, o.punkter[4]!.start))!.bends
    const hjem = legs.get(legNøkkel(o.punkter[4]!.mål, o.punkter[3]!.start))!.bends
    expect(frem.length).toBeGreaterThan(0)
    expect(hjem).toEqual([...frem].reverse())
    const rett = byggKartindeks(
      [{ sym: 505000, objType: 2, ringer: [[{ x: -5, y: 0 }, { x: 125, y: 0 }]] }],
      [{ symNum: 505000, type: 2, description: 'Footpath' }],
    )
    expect(foreslåVeksling(u.event, løype(u, id), rett)).toEqual(valg.veksling)
  })
})
