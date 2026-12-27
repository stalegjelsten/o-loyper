import { strekkmål } from './strekkmal'
import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import { alleVarianterVisning } from './gafling'
import { silArrangement, silPpen } from './gjestelenke'
import {
  klypearbeid,
  klypeomveiM,
  klyperFraAttributt,
  klyperTilAttributt,
  klypevisning,
  parIRekken,
} from './klypeo'
import { normForMålestokk } from './kartnorm'
import {
  byttUtPost,
  erEndret,
  fjernFraLøype,
  kanHaKlyper,
  lagGafling,
  leggTilKnekk,
  settAntallKlyper,
  settInnILøype,
  settKlypepost,
  settNummerplass,
  slettPost,
  startUtkast,
} from './loypelegging'
import { parsePpen, skrivLøyperPpen, usedControls } from './ppen'
import { tegnLøype } from './trykk/loypeTegner'
import { FLYTT, KURVE, LUKK, type Bane } from './trykk/bane'
import { Tegneliste, type Farge } from './trykk/tegneliste'
import type { Control, Course } from './types'

/**
 * Start (0,0) → 31 (10,0) → 32 (10,10) → 33 (0,10) → mål (0,20), i 1:10 000,
 * og 40 (20,5) utenfor løypa.
 */
const FIL = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Testløp</title>
    <map kind="OCAD" scale="10000">Kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
  <control id="10" kind="start"><location x="0" y="0" /></control>
  <control id="11" kind="normal"><code>31</code><location x="10" y="0" /></control>
  <control id="12" kind="normal"><code>32</code><location x="10" y="10" /></control>
  <control id="13" kind="normal"><code>33</code><location x="0" y="10" /></control>
  <control id="14" kind="finish"><location x="0" y="20" /></control>
  <control id="15" kind="normal"><code>40</code><location x="20" y="5" /></control>
  <course id="1" kind="normal" order="1">
    <name>A</name>
    <labels label-kind="sequence" />
    <first course-control="20" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course id="2" kind="normal" order="2">
    <name>B</name>
    <labels label-kind="sequence" />
    <first course-control="30" />
    <options print-scale="10000" description-kind="symbols" />
  </course>
  <course-control id="20" control="10"><next course-control="21" /></course-control>
  <course-control id="21" control="11"><next course-control="22" /></course-control>
  <course-control id="22" control="12"><next course-control="23" /></course-control>
  <course-control id="23" control="13"><next course-control="24" /></course-control>
  <course-control id="24" control="14" />
  <course-control id="30" control="10"><next course-control="31" /></course-control>
  <course-control id="31" control="12"><next course-control="32" /></course-control>
  <course-control id="32" control="14" />
</course-scribe-event>
`

const event = parsePpen(FIL)
const id = (kode: string) => event.controls.find((c) => c.code === kode)!.id
const løypa = (u: { event: { courses: Course[] } }) => u.event.courses[0]!
const L = event.courses[0]!.id
const medKlype = () => settKlypepost(startUtkast(event), L, id('31'), id('40'))
const perId = (controls: Control[]) => new Map(controls.map((c) => [c.id, c]))

describe('settKlypepost', () => {
  it('gir posten en ekstrapost uten å røre løypa, lengden eller numrene', () => {
    const u = medKlype()
    expect(løypa(u).klyper).toEqual([{ post: id('31'), ekstra: id('40') }])
    expect(løypa(u).controlIds).toEqual(event.courses[0]!.controlIds)
    expect(løypa(u).lengthM).toBe(event.courses[0]!.lengthM)
    expect(erEndret(event, u.event)).toBe(true)
  })

  it('tar ikke imot start, mål, siste post eller en ekstrapost som står i løypa', () => {
    const u = startUtkast(event)
    expect(kanHaKlyper(event, event.courses[0]!, event.courses[0]!.controlIds[0]!)).toBe(false)
    expect(kanHaKlyper(event, event.courses[0]!, id('33'))).toBe(true)
    expect(settKlypepost(u, L, id('31'), id('33'))).toBe(u)
    expect(settKlypepost(u, L, id('40'), id('31'))).toBe(u)
  })

  it('forsvinner når posten tas ut, slettes, eller ekstraposten settes inn i løypa', () => {
    const u = medKlype()
    expect(løypa(fjernFraLøype(u, L, 1)).klyper).toBeUndefined()
    expect(løypa(slettPost(u, id('40'))).klyper).toBeUndefined()
    expect(løypa(settInnILøype(u, L, id('40'))).klyper).toBeUndefined()
    expect(løypa(settKlypepost(u, L, id('31'), null)).klyper).toBeUndefined()
  })

  it('følger med når en av postene byttes ut', () => {
    const u = byttUtPost(medKlype(), id('40'), id('33'))
    // 33 står alt i løypa, så da er det ingen ekstrapost lenger.
    expect(løypa(u).klyper).toBeUndefined()
  })

  it('tar vare på et antall, og tar det bort igjen', () => {
    const u = settAntallKlyper(medKlype(), L, id('31'), 6)
    expect(løypa(u).klyper![0]!.antall).toBe(6)
    expect(løypa(settAntallKlyper(u, L, id('31'), undefined)).klyper![0]).not.toHaveProperty('antall')
  })
})

describe('klypevisning', () => {
  it('legger strekk ut til ekstraposten og videre til neste post', () => {
    const u = medKlype()
    const l = løypa(u)
    const v = klypevisning(l, u.event.controls, parIRekken(l.controlIds))!
    expect(v.par).toEqual([
      { fromId: id('31'), toId: id('40') },
      { fromId: id('40'), toId: id('32') },
    ])
    // Uten nummer, men med koden når løypa viser koder eller posten skal settes ut.
    const etikett = (stil: Course['nummereringsstil'], visKode?: boolean) =>
      klypevisning({ ...l, nummereringsstil: stil }, u.event.controls, parIRekken(l.controlIds), visKode)!
        .etiketter.get(id('40'))
    expect(etikett('sekvens')).toBe('')
    expect(etikett('kode')).toBe('40')
    expect(etikett('sekvens', true)).toBe('40')
  })

  it('viser ingenting når posten er den siste i det som vises, eller i en poengløype', () => {
    const l = løypa(medKlype())
    expect(klypevisning(l, event.controls, parIRekken(l.controlIds.slice(0, 2)))).toBeNull()
    expect(klypevisning({ ...l, art: 'poeng' }, event.controls, parIRekken(l.controlIds))).toBeNull()
  })

  it('går videre til hver grein når posten er en gafling', () => {
    const u = lagGafling(medKlype(), L, 1, 'gafling', 2)
    const l = løypa(u)
    expect(l.klyper).toHaveLength(1)
    const alle = alleVarianterVisning(u.event, l)
    const v = klypevisning(l, u.event.controls, alle.strekkPar)!
    expect(v.par[0]).toEqual({ fromId: id('31'), toId: id('40') })
    expect(v.par.length).toBeGreaterThanOrEqual(2)
  })

  it('regner omveien', () => {
    const u = medKlype()
    // 31–40 og 40–32 er √125 mm hver, 31–32 er 10 mm, og 1 mm er 10 m.
    expect(klypeomveiM(løypa(u).klyper![0]!, id('32'), perId(u.event.controls), strekkmål(u.event, undefined), 10000)).toBe(
      Math.round((2 * Math.sqrt(125) - 10) * 10),
    )
  })

  it('sier hva som skal henges ut på posten', () => {
    const u = settAntallKlyper(medKlype(), L, id('31'), 6)
    expect(klypearbeid(u.event, id('31'))).toEqual(['Heng ut 6 klyper (A, ekstrapost 40)'])
    expect(klypearbeid(u.event, id('40'))).toEqual(['Ekstrapost for klypene på post 31 (A)'])
    expect(klypearbeid(u.event, id('32'))).toEqual([])
  })
})

describe('løypefila', () => {
  it('leser attributtet den skriver', () => {
    const linjer = [
      { post: '11', ekstra: '15', antall: 6, nummer: { x: 1.5, y: -2 }, ringklipp: [{ fra: 10, til: 40 }] },
      { post: '12', ekstra: '16' },
    ]
    expect(klyperFraAttributt(klyperTilAttributt(linjer))).toEqual(linjer)
    expect(klyperFraAttributt('tull;11;,15;11,11')).toEqual([])
    expect(klyperFraAttributt(null)).toEqual([])
  })

  it('kommer ut igjen slik det ble lagt inn, med knekk og flyttet nummer', () => {
    let u = settAntallKlyper(medKlype(), L, id('31'), 6)
    u = settNummerplass(u, L, id('40'), { x: 3, y: 1 })
    u = leggTilKnekk(u, id('31'), id('40'), { x: 16, y: 0 })
    const { text: xml } = skrivLøyperPpen(FIL, u.event)
    const lest = parsePpen(xml)
    expect(xml).toContain('layout-clothespins="11,15,6,3,1"')
    expect(lest.courses[0]!.klyper).toEqual(løypa(u).klyper)
    expect(lest.courses[0]!.nummerplass?.[id('40')]).toEqual({ x: 3, y: 1 })
    expect(lest.courses[0]!.controlIds).toEqual(event.courses[0]!.controlIds)
    expect(lest.legs?.find((l) => l.toId === id('40'))?.bends).toHaveLength(1)
    expect(lest.courses[1]!.klyper).toBeUndefined()
    // Ekstraposten er i bruk, så den settes ut som de andre.
    expect(usedControls(lest).map((c) => c.code)).toContain('40')

    const uten = skrivLøyperPpen(xml, settKlypepost(startUtkast(lest), L, id('31'), null).event).text
    expect(uten).not.toContain('layout-clothespins')
  })

  it('følger med til en gjest som har løypa, og ikke til andre', () => {
    const { text: xml } = skrivLøyperPpen(FIL, medKlype().event)
    const koder = (nr: string) =>
      parsePpen(silPpen(xml, new Set([nr]))).controls.map((c) => c.code)
    expect(koder('1')).toContain('40')
    expect(koder('2')).not.toContain('40')
    const hel = parsePpen(xml)
    expect(silArrangement(hel, new Set(['1'])).controls.map((c) => c.code)).toContain('40')
    expect(silArrangement(hel, new Set(['2'])).controls.map((c) => c.code)).not.toContain('40')
  })
})

describe('på arket', () => {
  it('tegner stiplede strekk og en ring uten nummer', () => {
    const delbaner = (bane: Bane): number => {
      let n = 0
      for (let i = 0; i < bane.length; ) {
        const op = bane[i]!
        if (op === FLYTT) n++
        i += op === KURVE ? 7 : op === LUKK ? 1 : 3
      }
      return n
    }
    const tegn = (ev: typeof event) => {
      const liste = new Tegneliste()
      const farger: Farge[] = [{ nummer: 0, navn: 'Svart', cmyk: [0, 0, 0, 1], orden: 0 }]
      tegnLøype(liste, farger, {
        event: ev,
        løype: ev.courses[0]!,
        paatrykk: {
          norm: normForMålestokk(10000),
          symbolstørrelser: 'norm',
          kartmålestokk: 10000,
          utskriftsmålestokk: 10000,
        } as never,
      })
      const alt = [...liste.lag.values()].flat()
      return {
        farger,
        // Hver strek i stiplingen begynner med et nytt FLYTT.
        biter: alt.reduce((n, e) => n + (e.t === 'strek' ? delbaner(e.bane) : 0), 0),
        numre: alt.flatMap((e) => (e.t === 'tekst' ? e.linjer : [])),
      }
    }
    // Langt nok unna til at det er plass til streker mellom ringene.
    const langtUnna = (ev: typeof event) => ({
      ...ev,
      controls: ev.controls.map((c) => (c.code === '40' ? { ...c, x: 60 } : c)),
    })
    const med = tegn(langtUnna(medKlype().event))
    const uten = tegn(event)
    expect(med.numre).toEqual(uten.numre)
    expect(med.farger).toHaveLength(uten.farger.length)
    // Ringen og to hele strekk ville gitt tre biter til.
    expect(med.biter).toBeGreaterThan(uten.biter + 12)
  })

  it('gir ekstraposten sin egen rad under posten i postbeskrivelsen', () => {
    const u = medKlype()
    const med = beskrivelsesark(u.event, løypa(u))
    const uten = beskrivelsesark(event, event.courses[0]!)
    expect(med.svg).toContain('>40<')
    expect(med.rader).toBe(uten.rader + 1)
  })
})
