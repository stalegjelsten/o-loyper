import { describe, expect, it } from 'vitest'
import {
  diffCourses,
  extensionOf,
  fieldImpact,
  fileNameSafe,
  revisionFileName,
  summarize,
  type CourseRevision,
  type MapRevision,
} from './revisions'
import type { Control, ControlStatus, Course, EventData } from './types'

const post = (
  id: string,
  x: number,
  y: number,
  descriptions: Control['descriptions'] = [],
): Control => ({ id, kind: 'normal', code: id, x, y, descriptions })

const løype = (id: string, controlIds: string[], lengthM = 3000): Course => ({
  id,
  name: id,
  controlIds,
  lengthM,
})

/** Målestokk 1:10 000 gjennomgående: 1 mm på kartet er 10 m i terrenget. */
const ev = (controls: Control[], courses: Course[] = []): EventData => ({
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls,
  courses,
})

describe('flyttede poster', () => {
  it('regner flytteavstanden om til meter etter målestokken', () => {
    // 3 mm på 1:10 000 er 30 m.
    const diff = diffCourses(ev([post('31', 0, 0)]), ev([post('31', 3, 0)]))

    expect(diff.controls).toHaveLength(1)
    expect(diff.controls[0].kind).toBe('flyttet')
    expect(diff.controls[0].movedM).toBeCloseTo(30)
  })

  it('ser bort fra avrunding i fila', () => {
    // OCAD lagrer hundredels millimeter. Et par enheter fram eller tilbake
    // sier ingenting om terrenget, og skal ikke se ut som en flytting.
    const diff = diffCourses(ev([post('31', 0, 0)]), ev([post('31', 0.05, 0)]))
    expect(diff.controls).toHaveLength(0)
  })

  it('teller ikke en post som uendret bare fordi koden er lik', () => {
    const diff = diffCourses(ev([post('31', 0, 0)]), ev([post('31', 0, 0)]))
    expect(diff.controls).toHaveLength(0)
    expect(summarize(diff)).toBe('Ingen endringer i postene')
  })
})

describe('nye og fjernede poster', () => {
  it('finner poster som er kommet til og falt bort', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0), post('32', 100, 100)]),
      ev([post('31', 0, 0), post('33', 500, 500)]),
    )

    const arter = Object.fromEntries(diff.controls.map((c) => [c.label, c.kind]))
    expect(arter).toEqual({ '32': 'fjernet', '33': 'ny' })
  })

  it('kjenner igjen en post som bare har fått ny kode', () => {
    // I OCAD er post-id-en postkoden. Uten paring på avstand ville en
    // omnummerering sett ut som at én post forsvant og en annen kom til.
    const diff = diffCourses(ev([post('31', 100, 100)]), ev([post('45', 100, 100)]))

    expect(diff.controls).toHaveLength(1)
    expect(diff.controls[0].kind).toBe('omnummerert')
    expect(diff.controls[0].label).toBe('31 → 45')
  })

  it('parer ikke poster som står for langt fra hverandre', () => {
    // 10 mm er 100 m på 1:10 000 — to forskjellige poster, ikke én omdøpt.
    const diff = diffCourses(ev([post('31', 0, 0)]), ev([post('45', 10, 0)]))

    expect(diff.controls.map((c) => c.kind).sort()).toEqual(['fjernet', 'ny'])
  })

  it('parer nærmeste par først når flere er kandidater', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0), post('32', 0.2, 0)]),
      ev([post('41', 0.21, 0), post('42', 0.01, 0)]),
    )

    const par = diff.controls.map((c) => c.label).sort()
    expect(par).toEqual(['31 → 42', '32 → 41'])
  })
})

describe('postbeskrivelser', () => {
  it('viser hvilken kolonne som er endret, med norske ord', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0, [{ box: 'D', ref: '1.1' }])]),
      ev([post('31', 0, 0, [{ box: 'D', ref: '5.2' }])]),
    )

    expect(diff.controls[0].kind).toBe('beskrivelse')
    expect(diff.controls[0].descriptions).toEqual([
      { box: 'D', from: 'platå', to: 'sti' },
    ])
  })

  it('tar med kolonner som er kommet til eller blitt tomme', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0, [])]),
      ev([post('31', 0, 0, [{ box: 'D', ref: '1.1' }])]),
    )

    expect(diff.controls[0].descriptions).toEqual([
      { box: 'D', from: undefined, to: 'platå' },
    ])
  })

  it('lar flyttingen veie tyngst når begge deler er endret', () => {
    // En flyttet post krever at noen går ut i skogen; en endret beskrivelse
    // gjør ikke det. Da er det flyttingen som skal stå i lista.
    const diff = diffCourses(
      ev([post('31', 0, 0, [{ box: 'D', ref: '1.1' }])]),
      ev([post('31', 5, 0, [{ box: 'D', ref: '5.2' }])]),
    )

    expect(diff.controls[0].kind).toBe('flyttet')
    expect(diff.controls[0].descriptions).toHaveLength(1)
  })
})

describe('løyper', () => {
  it('finner ny rekkefølge i en løype', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0), post('32', 1, 0)], [løype('H21', ['31', '32'])]),
      ev([post('31', 0, 0), post('32', 1, 0)], [løype('H21', ['32', '31'])]),
    )

    expect(diff.courses).toHaveLength(1)
    expect(diff.courses[0].kind).toBe('endret')
    expect(diff.courses[0].summary).toContain('ny rekkefølge')
  })

  it('sier ifra om løyper som er kommet til eller falt bort', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0)], [løype('H21', ['31'])]),
      ev([post('31', 0, 0)], [løype('D21', ['31'])]),
    )

    expect(diff.courses.map((c) => `${c.name}:${c.kind}`).sort()).toEqual([
      'D21:ny',
      'H21:fjernet',
    ])
  })

  it('lar en uendret løype være i fred', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0)], [løype('H21', ['31'])]),
      ev([post('31', 0, 0)], [løype('H21', ['31'])]),
    )
    expect(diff.courses).toHaveLength(0)
  })
})

describe('målestokk', () => {
  it('varsler når målestokken er endret', () => {
    // Samme millimeter betyr da et annet sted i terrenget, og alle avstandene
    // i diffen er regnet på feil grunnlag.
    const diff = diffCourses(
      { ...ev([post('31', 0, 0)]), mapScale: 10000 },
      { ...ev([post('31', 0, 0)]), mapScale: 7500 },
    )

    expect(diff.scaleChange).toEqual({ from: 10000, to: 7500 })
  })
})

describe('følger for dem som alt har vært ute', () => {
  const statuser = (poster: Record<string, ControlStatus['state']>) =>
    new Map(
      Object.entries(poster).map(([id, state]) => [
        id,
        { controlId: id, state } as ControlStatus,
      ]),
    )

  it('plukker ut poster som er satt ut, men flyttet siden', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0), post('32', 100, 0)]),
      ev([post('31', 5, 0), post('32', 105, 0)]),
    )

    const rammet = fieldImpact(diff, statuser({ '31': 'utsatt' }))
    expect(rammet.map((e) => e.label)).toEqual(['31'])
  })

  it('tar med fjernede poster, men ikke endret beskrivelse', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0, [{ box: 'D', ref: '1.1' }]), post('32', 500, 0)]),
      ev([post('31', 0, 0, [{ box: 'D', ref: '5.2' }])]),
    )

    const rammet = fieldImpact(
      diff,
      statuser({ '31': 'kontrollert', '32': 'utsatt' }),
    )
    expect(rammet.map((e) => e.label)).toEqual(['32'])
  })

  it('bryr seg ikke om poster ingen har vært ute til ennå', () => {
    const diff = diffCourses(ev([post('31', 0, 0)]), ev([post('31', 5, 0)]))
    expect(fieldImpact(diff, statuser({ '31': 'planlagt' }))).toHaveLength(0)
  })
})

describe('rekkefølge og oppsummering', () => {
  it('setter det som haster øverst', () => {
    const diff = diffCourses(
      ev([
        post('31', 0, 0, [{ box: 'D', ref: '1.1' }]),
        post('32', 100, 0),
        post('33', 200, 0),
      ]),
      ev([
        post('31', 0, 0, [{ box: 'D', ref: '5.2' }]),
        post('33', 250, 0),
        post('34', 900, 0),
      ]),
    )

    expect(diff.controls.map((c) => c.kind)).toEqual([
      'flyttet',
      'ny',
      'fjernet',
      'beskrivelse',
    ])
  })

  it('setter den lengste flyttingen først', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0), post('32', 100, 0)]),
      ev([post('31', 2, 0), post('32', 110, 0)]),
    )

    expect(diff.controls.map((c) => c.label)).toEqual(['32', '31'])
  })

  it('oppsummerer diffen på én linje', () => {
    const diff = diffCourses(
      ev([post('31', 0, 0), post('32', 100, 0)]),
      ev([post('31', 5, 0), post('33', 900, 0)]),
    )

    expect(summarize(diff)).toBe('1 flyttet · 1 ny · 1 fjernet')
  })

  it('kaller en omnummerert post det den er, ikke en endret beskrivelse', () => {
    // Samme sted, ny kode: beskrivelsen er urørt, og det er koden den som
    // programmerer enhetene må få med seg.
    const diff = diffCourses(
      ev([post('31', 0, 0), post('32', 100, 0)]),
      ev([post('41', 0, 0), post('32', 100, 0)]),
    )
    expect(diff.controls.map((c) => c.kind)).toEqual(['omnummerert'])
    expect(summarize(diff)).toBe('1 omnummerert')
  })
})

describe('filnavn ved nedlasting', () => {
  const løype = (n: number, fileName = 'noe.ppen'): CourseRevision => ({
    id: `c${n}`,
    eventId: 'ev1',
    kind: 'løype',
    n,
    fileName,
    at: '2026-07-01T10:00:00.000Z',
    event: ev([]),
  })

  const kart = (n: number): MapRevision => ({
    id: `m${n}`,
    eventId: 'ev1',
    kind: 'kart',
    n,
    fileName: 'Vestheiene_2009.ocd',
    at: '2026-07-01T10:00:00.000Z',
    byteLength: 100,
  })

  const navn = { title: 'Sommercup 4', eventDate: '2026-07-29' }

  it('setter dato, løp, filtype og versjon i den rekkefølgen', () => {
    // Datoen først gjør at filene sorterer seg kronologisk i nedlastingsmappa.
    expect(revisionFileName(løype(1), navn, '.ppen')).toBe(
      '2026-07-29 Sommercup 4 løyper v01.ppen',
    )
    expect(revisionFileName(kart(1), navn, '.ocd')).toBe(
      '2026-07-29 Sommercup 4 bakgrunnskart v01.ocd',
    )
  })

  it('nullpadder versjonsnummeret, så v09 og v10 sorterer riktig', () => {
    expect(revisionFileName(løype(9), navn, '.ocd')).toContain('v09.ocd')
    expect(revisionFileName(løype(10), navn, '.ocd')).toContain('v10.ocd')
  })

  it('lar tresifrede versjoner stå urørt', () => {
    expect(revisionFileName(løype(123), navn, '.ocd')).toContain('v123.ocd')
  })

  it('fjerner tegn som ikke kan stå i et filnavn', () => {
    const stygt = { title: 'Sommercup #4: del/2', eventDate: '2026-07-29' }
    expect(revisionFileName(løype(1), stygt, '.ppen')).toBe(
      '2026-07-29 Sommercup 4 del2 løyper v01.ppen',
    )
  })

  it('strammer opp doble mellomrom', () => {
    expect(fileNameSafe('  HOK   Sommercup  ')).toBe('HOK Sommercup')
  })
})

describe('filendelse', () => {
  it('tar endelsen fra filnavnet, i små bokstaver', () => {
    expect(extensionOf('Sommercup.PPEN')).toBe('.ppen')
    expect(extensionOf('kart.ocd')).toBe('.ocd')
  })

  it('tar bare det siste punktumet', () => {
    expect(extensionOf('Sommercup #4 v1.2.ppen')).toBe('.ppen')
  })

  it('gir tom streng når endelsen mangler', () => {
    // Migrerte revisjoner heter «Opprinnelig løypefil» og har ingen endelse.
    expect(extensionOf('Opprinnelig løypefil')).toBe('')
  })

  it('regner et punktum først i navnet som skjult fil, ikke endelse', () => {
    expect(extensionOf('.gitignore')).toBe('')
  })
})
