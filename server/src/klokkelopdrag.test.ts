// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dragtider, lesLøpsmelding, type Løpsløype } from '../../src/lib/klokkelop.ts'
import type { Sporpunkt } from '../../src/lib/sporfil.ts'
import { klokkeløype, Klokkeløplager } from './klokkelop.ts'
import { Store } from './store.ts'

const N = 0.000009
const post = (kode: string, nord: number, art: 's' | 'p' | 'm'): [string, number, number, typeof art] => [kode, 58 + nord * N, 8, art]

/** To drag: start–31–32, pause ved 32, 33–mål. */
const INTERVALL: Løpsløype = {
  id: '1',
  navn: 'Intervall',
  lengde: 1200,
  poster: [post('S1', 0, 's'), post('31', 300, 'p'), post('32', 600, 'p'), post('33', 900, 'p'), post('M', 1200, 'm')],
  drag: [1],
}

const START = 1_785_340_800

describe('drag i et klokkeløp', () => {
  let mappe: string
  let store: Store
  let lager: Klokkeløplager

  beforeEach(() => {
    mappe = mkdtempSync(join(tmpdir(), 'klokkelopdrag-'))
    store = new Store(mappe)
    store.opprettArrangement({ id: 'ev-1', shareCode: 'ABCD-EFGH', title: 'Løp', eventDate: '2026-07-29' })
    lager = new Klokkeløplager(store.db, { nå: () => 1000 })
  })
  afterEach(() => {
    store.close()
    rmSync(mappe, { recursive: true, force: true })
  })

  const løp = (løype: Løpsløype) =>
    lager.opprett(
      'ev-1',
      { tittel: 'Løp', radius: 20, dager: 1, løyper: [løype], hjelp: true, visningFra: null, opplasting: 'klubb', offentlig: true },
      () => false,
    )

  const melding = (over: Record<string, unknown> = {}) =>
    lesLøpsmelding({ n: 1, l: 0, st: START, t: [80, 160, 420, 500], m: [], h: [], f: true, ...over }, () => 4)!

  /** 4 m/s nordover, med en pause på 180 s ved 32 der GPS-en driver rundt posten. */
  function spor(): Sporpunkt[] {
    const ut: Sporpunkt[] = []
    let t = START - 5
    const legg = (nord: number) => ut.push([58 + nord * N, 8, t++ * 1000])
    for (let i = 0; i < 5; i++) legg(0)
    for (let m = 0; m < 600; m += 4) legg(m)
    for (let i = 0; i < 180; i++) legg(597 + 6 * Math.sin(i / 9))
    for (let m = 600; m <= 1220; m += 4) legg(m)
    return ut
  }

  it('gir klokka postene dragene deles ved, men ikke i en vanlig løype', () => {
    expect(klokkeløype(løp(INTERVALL), 0)).toMatchObject({ n: 'Intervall', r: 20, d: [1] })
    expect(klokkeløype(løp({ ...INTERVALL, drag: undefined }), 0)).not.toHaveProperty('d')
  })

  it('tar imot når løperen gikk ut på neste drag, og regner dragene av det', () => {
    const l = løp(INTERVALL)
    const r = lager.meld(l, 'klokke-1', 'Kari', melding({ a: [[1, 340]] }))!
    expect(r.avgang).toEqual([[1, 340]])
    expect(dragtider(lager.resultat(l.id, r.id)!, INTERVALL)).toEqual([160, 160])
    // Avspillingen får plassen med starten som 0, og tidspunktet i ms.
    expect(lager.passeringer(l.id, r.id)!.drag).toEqual([[2, (START + 340) * 1000]])
  })

  it('overser avganger som ikke kan stemme', () => {
    const l = løp(INTERVALL)
    // En post uten drag, før løperen kom, og rot.
    const r = lager.meld(l, 'klokke-1', 'Kari', melding({ a: [[0, 90], [1, 100], 'x', [9, 200]] }))!
    expect(r.avgang).toBeUndefined()
    expect(lager.passeringer(l.id, r.id)!.drag).toEqual([[2, null]])
  })

  it('leser av sporet når løperen løp fra posten, og ikke når hen var ute av ringen', () => {
    const l = løp(INTERVALL)
    const med = lager.meld(l, 'klokke-1', 'Kari', melding({ a: [[1, 340]] }))!
    // Sto til 330 s; klokka sier 340.
    lager.finnISporet(l.id, med.id, spor)
    expect(lager.resultat(l.id, med.id)!.avgang).toEqual([[1, 330]])
    const uten = lager.meld(l, 'klokke-2', 'Ola', melding())!
    lager.finnISporet(l.id, uten.id, spor)
    expect(lager.resultat(l.id, uten.id)!.avgang).toEqual([[1, 330]])
  })

  it('lar et drag som ble startet for hånd, stå', () => {
    const l = løp(INTERVALL)
    const r = lager.meld(l, 'klokke-1', 'Kari', melding({ a: [[1, 325, 1]] }))!
    lager.finnISporet(l.id, r.id, spor)
    expect(lager.resultat(l.id, r.id)!.avgang).toEqual([[1, 325, 1]])
  })

  it('bruker klokkas avgang når sporet har et hull der løperen gikk', () => {
    const l = løp(INTERVALL)
    const r = lager.meld(l, 'klokke-1', 'Kari', melding({ a: [[1, 340]] }))!
    const hull = () => spor().filter((p) => p[2] < (START + 200) * 1000 || p[2] > (START + 380) * 1000)
    lager.finnISporet(l.id, r.id, hull)
    expect(lager.resultat(l.id, r.id)!.avgang).toEqual([[1, 340]])
  })

  it('leser sporene igjen når serveren starter, én gang', () => {
    const l = løp(INTERVALL)
    const r = lager.meld(l, 'klokke-1', 'Kari', melding({ a: [[1, 340]] }))!
    lager.finnISporet(l.id, r.id, spor)
    expect(lager.ikkeSjekket()).toEqual([])
    // Et resultat som ble lest før måten ble talt.
    store.db.exec('update klokkelop_resultat set lest = null')
    expect(lager.ikkeSjekket()).toEqual([{ løpId: l.id, id: r.id }])
    lager.lesSporetIgjen(l.id, r.id, spor)
    expect(lager.ikkeSjekket()).toEqual([])
  })

  it('flytter postene klokka stemplet i kanten av ringen, dit sporet var nærmest, også uten drag', () => {
    const v = løp({ ...INTERVALL, drag: undefined })
    // Klokka tok 31 og 33 i det den kom innenfor radiusen, 20 m (5 s) før posten.
    const r = lager.meld(v, 'klokke-1', 'Kari', melding({ t: [70, 145, 400, 475], m: [1] }))!
    // Et resultat lest før klokkas tider ble flyttet, leses på nytt ved oppstart.
    store.db.exec(`update klokkelop_resultat set funnet = '{"tider":[]}', lest = 1 where id = '${r.id}'`)
    expect(lager.resultat(v.id, r.id)!.tider).toEqual([70, 145, 400, 475])
    expect(lager.ikkeSjekket()).toEqual([{ løpId: v.id, id: r.id }])
    lager.lesSporetIgjen(v.id, r.id, spor)
    expect(lager.ikkeSjekket()).toEqual([])
    const etter = lager.resultat(v.id, r.id)!
    // 32 er stemplet for hånd, og står. Det gjør målet også, så sluttiden er den samme.
    expect(etter.tider).toEqual([75, 145, 405, 475])
    expect(etter.fraSpor).toBeUndefined()
    // Avspillingen får de samme tidene.
    expect(lager.passeringer(v.id, r.id)!.tider).toEqual([0, 75, 145, 405, 475].map((t) => (START + t) * 1000))
    // Det klokka sendte, er urørt: sender den det igjen, regnes det av det.
    lager.meld(v, 'klokke-1', 'Kari', melding({ t: [70, 145, 400, 475], m: [1] }))
    lager.finnISporet(v.id, r.id, spor)
    expect(lager.resultat(v.id, r.id)!.tider).toEqual([75, 145, 405, 475])
  })
})
