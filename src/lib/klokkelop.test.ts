import { describe, expect, it } from 'vitest'
import {
  byggLøpsløype,
  flyttedePoster,
  iRekkefølge,
  iSammeKlasse,
  klasseI,
  lesLøpsløype,
  lesLøpsmelding,
  lesLøpsendring,
  lesNyttløp,
  type Løpsløype,
  type Løpsresultat,
  medFlyttedePoster,
  plassering,
  resultatgrupper,
  resultatstatus,
  sammenlign,
  strekktider,
  tiderIRekkefølge,
  tidTekst,
  UTE_MAKS_MS,
} from './klokkelop'
import type { Control } from './types'

const r = (id: string, tider: (number | null)[], ferdig = true): Løpsresultat => ({
  id,
  navn: id,
  løype: 'A',
  løypenavn: 'A',
  start: 1,
  tider,
  manuelle: [],
  ferdig,
  oppdatert: Date.now(),
})

describe('sammenlign', () => {
  it('rangerer de fullførte etter tid, så de som mangler, så de som er ute', () => {
    const tabell = sammenlign([
      r('ute', [50, null, null], false),
      r('mangler', [60, null, 500]),
      r('treg', [100, 250, 400]),
      r('rask', [90, 260, 380]),
    ])
    expect(tabell.map((s) => s.resultat.id)).toEqual(['rask', 'treg', 'mangler', 'ute'])
    expect(tabell.map((s) => s.plass)).toEqual([1, 2, null, null])
    expect(tabell[1].bak).toBe(20)
    expect(resultatstatus(tabell[2].resultat)).toBe('mangler')
  })

  it('regner strekktider og beste strekk, uten strekk over en post som mangler', () => {
    const [rask, treg, mangler] = sammenlign([
      r('rask', [90, 260, 380]),
      r('treg', [100, 250, 400]),
      r('mangler', [60, null, 500]),
    ])
    expect(rask.strekk.map((s) => s.tid)).toEqual([90, 170, 120])
    expect(treg.strekk.map((s) => s.tid)).toEqual([100, 150, 150])
    // Beste første strekk er 60 (den som mangler en post senere).
    expect(rask.strekk[0]).toEqual({ tid: 90, plass: 2, bak: 30, hjelp: false })
    expect(treg.strekk[1]).toEqual({ tid: 150, plass: 1, bak: 0, hjelp: false })
    expect(mangler.strekk.map((s) => s.tid)).toEqual([60, null, null])
  })

  it('merker strekk løpt med hjelp, og lar dem ikke telle for de andre', () => {
    const tabell = sammenlign([
      { ...r('hjulpet', [60, 200]), hjelp: [0] },
      r('alene', [90, 220]),
    ])
    const hjulpet = tabell.find((s) => s.resultat.id === 'hjulpet')!
    const alene = tabell.find((s) => s.resultat.id === 'alene')!
    expect(hjulpet.strekk[0]).toEqual({ tid: 60, plass: null, bak: -30, hjelp: true })
    expect(alene.strekk[0]).toMatchObject({ plass: 1, bak: 0, hjelp: false })
    // Sluttida og plassen i løypa står som før.
    expect(hjulpet.plass).toBe(1)
  })

  it('gir ingen plass når postene er tatt i en annen rekkefølge', () => {
    // Fri rekkefølge på klokka: 1, 3, 2, 4 og mål.
    const fri = r('fri', [50, 200, 120, 260, 300])
    const vanlig = r('vanlig', [100, 200, 300, 400, 500])
    expect(iRekkefølge(fri)).toBe(false)
    expect(resultatstatus(fri)).toBe('mangler')
    // Brikketidene er alt godkjent i Eventor.
    expect(resultatstatus({ ...fri, kilde: 'eventor' })).toBe('ok')
    const tabell = sammenlign([fri, vanlig])
    expect(tabell.map((s) => [s.resultat.id, s.plass])).toEqual([['vanlig', 1], ['fri', null]])
    // Bare strekkene som ble løpt rett fra den ene posten til den neste.
    expect(tabell[1].strekk.map((s) => s.tid)).toEqual([50, null, null, null, 40])
    expect(tabell[0].strekk[1]).toEqual({ tid: 100, plass: 1, bak: 0, hjelp: false })
    // Tiden siden forrige stempling, i den rekkefølgen postene ble tatt.
    expect(strekktider(fri)).toEqual([50, 80, 70, 60, 40])
    expect(tiderIRekkefølge(fri)).toEqual([50, null, null, 260, 300])
  })

  it('gir plassen klokka viser', () => {
    const liste = [r('a', [10, 20]), r('b', [12, 30])]
    expect(plassering(liste, 'b')).toEqual({ plass: 2, av: 2, bak: 10 })
    expect(plassering([r('c', [1, 2], false)], 'c')).toBeNull()
  })
})

describe('tidTekst', () => {
  it('skriver minutter og sekunder, og timer når det trengs', () => {
    expect(tidTekst(65)).toBe('1:05')
    expect(tidTekst(3723)).toBe('1:02:03')
  })
})

describe('opplesing', () => {
  it('leser et nytt løp, og klemmer radius og dager', () => {
    const løp = lesNyttløp({
      tittel: '  Trening ',
      radius: 500,
      dager: 0,
      løyper: [{ id: 'A', navn: 'A', poster: [['31', 59.123456789, 10.5, 'p']] }],
    })
    expect(løp?.tittel).toBe('Trening')
    expect(løp?.radius).toBe(50)
    expect(løp?.dager).toBe(1)
    expect(løp?.løyper[0].poster[0]).toEqual(['31', 59.12346, 10.5, 'p'])
  })

  it('avviser en løype uten noe å stemple', () => {
    expect(lesNyttløp({ tittel: 'x', løyper: [{ id: 'A', poster: [['S1', 1, 1, 's']] }] })).toBeNull()
  })

  it('leser en endring av løpet, og avviser hele når et felt er ugyldig', () => {
    const nå = 1_800_000_000_000
    const dag = 24 * 3600 * 1000
    expect(lesLøpsendring({ tittel: ' Natt ', radius: 500, utløper: nå - dag, hjelp: false, kode: '1' }, nå)).toEqual({
      tittel: 'Natt',
      radius: 50,
      utløper: nå - dag,
      hjelp: false,
    })
    expect(lesLøpsendring({ offentlig: true }, nå)).toEqual({})
    expect(lesLøpsendring({ utløper: nå + 60 * dag }, nå)).toEqual({ utløper: nå + 60 * dag })
    for (const feil of [{ tittel: '  ' }, { radius: '20' }, { utløper: null }, { utløper: nå + 61 * dag }, { hjelp: 1 }]) {
      expect(lesLøpsendring({ tittel: 'Natt', ...feil }, nå)).toBeNull()
    }
  })

  it('leser det klokka melder, med -1 som ikke stemplet', () => {
    const m = lesLøpsmelding({ n: 2, l: 0, st: 100, t: [5, -1], m: [1, 9], f: 1 }, () => 2)
    expect(m).toEqual({ n: 2, l: 0, st: 100, t: [5, null], m: [1], h: [], f: true })
    expect(lesLøpsmelding({ l: 0, st: 100, t: [5, 9], m: [], h: [1, 1, 4], f: 0 }, () => 2)?.h).toEqual([1])
    expect(lesLøpsmelding({ l: 3, st: 100, t: [], m: [], f: true }, () => null)).toBeNull()
  })

  it('tar med klubben og person-id-en i Eventor fra innstillingene, og dropper en id som ikke er tall', () => {
    const grunn = { l: 0, st: 100, t: [5], m: [], f: 1 }
    expect(lesLøpsmelding({ ...grunn, klubb: ' Heimby OK ', eid: '4711' }, () => 1)).toMatchObject({
      klubb: 'Heimby OK',
      eid: '4711',
    })
    const uten = lesLøpsmelding({ ...grunn, klubb: '  ', eid: 'ola' }, () => 1)
    expect(uten).not.toHaveProperty('klubb')
    expect(uten).not.toHaveProperty('eid')
  })
})

describe('byggLøpsløype', () => {
  const c = (id: string, kind: Control['kind'], code?: string): Control =>
    ({ id, kind, code, x: 0, y: 0, descriptions: [] }) as unknown as Control

  it('tar med start, poster og mål i rekkefølge, og hopper over kryssingspunkter', () => {
    const løype = byggLøpsløype(
      { id: 'A', name: 'Lang', controlIds: ['s', 'a', 'x', 'b', 'f'], lengthM: 4321.4 },
      [c('s', 'start'), c('a', 'normal', '31'), c('x', 'crossing-point'), c('b', 'normal', '32'), c('f', 'finish')],
      new Map(),
      () => ({ lat: 60, lon: 10 }),
    )
    expect(løype?.poster.map((p) => [p[0], p[3]])).toEqual([
      ['S1', 's'],
      ['31', 'p'],
      ['32', 'p'],
      ['F1', 'm'],
    ])
    expect(løype?.lengde).toBe(4321)
  })
})

describe('klasser', () => {
  const løype = { id: 'A', navn: 'Lang', lengde: 0, poster: [['31', 1, 1, 'p'] as ['31', number, number, 'p']], klasser: ['H21', 'D21'] }

  it('leser klassene i løypa og klassen klokka sender', () => {
    expect(lesLøpsløype({ ...løype, klasser: ['H21', ' H21 ', '', 7, 'D21'] })?.klasser).toEqual(['H21', 'D21'])
    expect(lesLøpsløype({ ...løype, klasser: undefined })).not.toHaveProperty('klasser')
    expect(lesLøpsmelding({ l: 0, k: 'D21', st: 100, t: [5], m: [], f: 1 }, () => 1)?.k).toBe('D21')
  })

  it('godtar bare en klasse løypa har, og den ene når den har én', () => {
    expect(klasseI(løype, 'D21')).toBe('D21')
    expect(klasseI(løype, 'H50')).toBeUndefined()
    expect(klasseI({ klasser: ['H12'] }, undefined)).toBe('H12')
    expect(klasseI({}, 'H21')).toBeUndefined()
  })

  it('fordeler resultatene på klasser, med plassene innen klassen', () => {
    const ola = { ...r('Ola', [10]), klasse: 'H21' }
    const kari = { ...r('Kari', [8]), klasse: 'D21' }
    const per = r('Per', [9])
    const grupper = resultatgrupper([løype], [ola, kari, per])
    expect(grupper.map((g) => [g.navn, g.resultater.map((x) => x.id)])).toEqual([
      ['H21', ['Ola']],
      ['D21', ['Kari']],
      ['Lang, uten klasse', ['Per']],
    ])
    expect(iSammeKlasse([ola, kari, per], ola).map((x) => x.id)).toEqual(['Ola'])
    expect(plassering(iSammeKlasse([ola, kari, per], ola), 'Ola')?.plass).toBe(1)
  })
})

describe('løpere som ikke kommer i mål', () => {
  it('er ute til det ikke er hørt noe fra klokka på fire timer', () => {
    const ute = r('ute', [50, null, null], false)
    expect(resultatstatus(ute)).toBe('underveis')
    expect(resultatstatus(ute, null, ute.oppdatert + UTE_MAKS_MS + 1)).toBe('mangler')
  })
})

describe('plassen på klokka når brikketidene er hentet', () => {
  it('teller hver løper én gang, med brikketiden', () => {
    const klokke = (id: string, navn: string, slutt: number) => ({ ...r(id, [10, slutt]), navn })
    const brikke = (id: string, navn: string, slutt: number) => ({ ...klokke(`eventor-${id}`, navn, slutt), kilde: 'eventor' as const })
    const alle = [brikke('1', 'Kari', 100), klokke('k1', 'Kari', 101), brikke('2', 'Ola', 110), klokke('k2', 'Ola', 111)]
    expect(plassering(alle, 'k2')).toEqual({ plass: 2, av: 2, bak: 10 })
    expect(plassering(alle, 'k1')).toEqual({ plass: 1, av: 2, bak: 0 })
    // En som bare har klokka (og startet en annen gang), står blant dem med brikke.
    expect(plassering([...alle, { ...klokke('k3', 'Per', 105), start: 5000 }], 'k3')).toEqual({ plass: 2, av: 3, bak: 5 })
  })
})

describe('poster flyttet etter at løpet ble laget', () => {
  const løype: Løpsløype = {
    id: 'A',
    navn: 'A',
    lengde: 1000,
    poster: [
      ['S1', 59.9, 10.7, 's'],
      ['31', 59.901, 10.7, 'p'],
      ['32', 59.902, 10.7, 'p'],
      ['F1', 59.9, 10.7, 'm'],
    ],
  }
  const med = (poster: Løpsløype['poster']): Løpsløype => ({ ...løype, poster })
  const flyttet = med([løype.poster[0], ['31', 59.9012, 10.7, 'p'], ['45', 59.902, 10.7, 'p'], løype.poster[3]])

  it('sier hvilke som er flyttet eller har ny kode, og hvor langt', () => {
    expect(flyttedePoster(løype, løype)).toEqual([])
    // En meter er avrunding.
    expect(flyttedePoster(løype, med([løype.poster[0], ['31', 59.90101, 10.7, 'p'], ...løype.poster.slice(2)]))).toEqual([])
    expect(flyttedePoster(løype, flyttet)).toEqual([
      { kode: '31', meter: 22 },
      { kode: '45', het: '32', meter: 0 },
    ])
    expect(flyttedePoster(løype, med(løype.poster.slice(0, 3)))).toBeNull()
  })

  it('tar de nye plassene, men aldri andre løyper eller andre antall poster', () => {
    const b = { ...løype, id: 'B', navn: 'B' }
    const ut = medFlyttedePoster([løype, b], [{ ...flyttet, navn: 'Nytt navn', lengde: 1020 }, { ...b, poster: b.poster.slice(1) }])
    expect(ut).toEqual([{ ...løype, poster: flyttet.poster, lengde: 1020 }, b])
    expect(medFlyttedePoster([løype], [løype])).toBeNull()
  })
})
