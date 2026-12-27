import { describe, expect, it } from 'vitest'
import { lesResultatliste } from '../../server/src/brikketider'
import { regnearktid, resultattabell, resultatXml } from './klokkelopeksport'
import type { Klokkeløp, Løpsløype, Løpspost, Løpsresultat } from './klokkelop'

const poster = (...koder: string[]): Løpspost[] => [
  ['S1', 58, 8, 's'],
  ...koder.map((k, i): Løpspost => [k, 58 + (i + 1) / 1000, 8 + Number(k) / 1e5, 'p']),
  ['F1', 58, 8, 'm'],
]
const løype = (id: string, navn: string, koder: string[], mer: Partial<Løpsløype> = {}): Løpsløype => ({
  id, navn, lengde: 2400, poster: poster(...koder), ...mer,
})
const START = new Date(2026, 11, 27, 18, 0, 0).getTime() / 1000
let nr = 0
const resultat = (navn: string, l: Løpsløype, tider: (number | null)[], mer: Partial<Løpsresultat> = {}): Løpsresultat => ({
  id: `r${nr++}`,
  navn,
  løype: l.id,
  løypenavn: l.navn,
  ...(l.gafling ? { gafling: { løype: l.gafling.løype, kode: l.gafling.kode } } : {}),
  start: START,
  tider,
  manuelle: [],
  ferdig: true,
  oppdatert: Date.now(),
  ...mer,
})
const løp = (løyper: Løpsløype[], resultater: Løpsresultat[], mer: Partial<Klokkeløp> = {}) => ({
  tittel: 'Heimby & omegn',
  løyper,
  resultater,
  ...mer,
})
/** Tabellen som objekter, uten de tomme feltene. */
const rader = (tabell: string[][]) =>
  tabell.slice(1).map((rad) => Object.fromEntries(rad.flatMap((v, i) => (v ? [[tabell[0][i], v]] : []))))

const LANG = løype('A', 'Lang', ['31', '32'])

describe('regnearktid', () => {
  it('har alltid timene med, så regnearket ikke leser minuttene som timer', () => {
    expect([0, 65, 2712, 3723, null].map(regnearktid)).toEqual(['0:00:00', '0:01:05', '0:45:12', '1:02:03', ''])
  })
})

describe('resultattabell', () => {
  it('har én rad per løper, og bare kolonnene noen har noe i', () => {
    const tabell = resultattabell(
      løp([LANG], [resultat('Ola', LANG, [90, 200, 330]), resultat('Kari', LANG, [75, 160, 300], { klubb: 'Heimby OK' })]),
    )
    expect(tabell[0]).toEqual([
      'Klasse', 'Løype', 'Plass', 'Navn', 'Klubb', 'Status', 'Tid', 'Etter', 'Start', 'Kilde',
      'Post 1', 'Strekk 1', 'Tid 1', 'Post 2', 'Strekk 2', 'Tid 2', 'Post 3', 'Strekk 3', 'Tid 3',
    ])
    expect(tabell[1]).toEqual([
      'Lang', 'Lang', '1', 'Kari', 'Heimby OK', 'Godkjent', '0:05:00', '0:00:00', '2026-12-27 18:00:00', 'Klokke',
      '31', '0:01:15', '0:01:15', '32', '0:01:25', '0:02:40', 'Mål', '0:02:20', '0:05:00',
    ])
    expect(rader(tabell)[1]).toMatchObject({ Plass: '2', Navn: 'Ola', Etter: '0:00:30' })
    expect(tabell.every((rad) => rad.length === tabell[0].length)).toBe(true)
  })

  it('sier hvorfor en løper ikke har plass, og hvordan tidene er kommet til', () => {
    const [a, b, c, d, e] = rader(
      resultattabell(
        løp([LANG], [
          resultat('Godkjent uten tid', LANG, [75, null, 300], { godkjent: [1], manuelle: [0], hjelp: [2] }),
          resultat('Omvendt', LANG, [160, 75, 300]),
          resultat('Bommet', LANG, [75, null, 300]),
          resultat('Ga seg', LANG, [75, null, null]),
          resultat('I skogen', LANG, [75, null, null], { ferdig: false }),
        ]),
      ),
    )
    expect(a).toMatchObject({
      Plass: '1',
      Tid: '0:05:00',
      Merknad: 'Stemplet for hånd (31); Godkjent av arrangøren, uten tid (32); Hjelp på klokka fram til (mål)',
    })
    expect(a['Strekk 2']).toBeUndefined()
    // I den rekkefølgen løperen tok dem.
    expect(b).toMatchObject({ Status: 'Fri rekkefølge', 'Post 1': '32', 'Tid 1': '0:01:15', 'Post 2': '31', 'Strekk 2': '0:01:25' })
    expect(c).toMatchObject({ Status: 'Mangler post', 'Post 2': '32', 'Tid 3': '0:05:00' })
    expect(d.Status).toBe('Ikke i mål')
    expect(e.Status).toBe('Ute')
    for (const uten of [b, c, d, e]) expect([uten.Plass, uten.Tid]).toEqual([undefined, undefined])
  })

  it('samler gaflingene i én klasse, med startnummeret og laget fra lista', () => {
    const g = (kode: string, k: string) => løype(`3_${kode}`, `Stafett ${kode}`, [k, '40'], { gafling: { løype: '3', navn: 'Stafett', kode } })
    const [ga, gb] = [g('A', '31'), g('B', '32')]
    const tabell = rader(
      resultattabell(
        løp([ga, gb], [resultat('Kari Nordmann', gb, [70, 150, 300], { valgtGafling: 'A' }), resultat('Per', ga, [80, 160, 290]), resultat('Per', ga, [80, 160, 320])], {
          tildeling: [
            { navn: 'kari  nordmann', løype: '3_B', startnr: '12', lag: 'Heimby 1' },
            { navn: 'Per', løype: '3_A', startnr: '7' },
            { navn: 'Per', løype: '3_B', startnr: '8' },
          ],
        }),
      ),
    )
    expect(tabell.map((r) => [r.Plass, r.Navn, r.Løype, r.Gafling, r.Startnr, r.Lag])).toEqual([
      // To heter Per: da vet ingen hvem som har hvilket nummer.
      ['1', 'Per', 'Stafett', 'A', undefined, undefined],
      ['2', 'Kari Nordmann', 'Stafett', 'B', '12', 'Heimby 1'],
      ['3', 'Per', 'Stafett', 'A', undefined, undefined],
    ])
    expect(tabell[1].Merknad).toBe('Valgte A på klokka, men sporet viser B')
  })

  it('har poengene i en poengløype, og dragene i en intervalløype uten pausene', () => {
    const P = løype('P', 'Poeng', ['31', '52', '43'], { poeng: { verdier: [3, 5, 4, 0], makstid: 600, trekk: 2, grense: 5 } })
    const I = løype('I', 'Intervall', ['31', '32'], { drag: [0] })
    const [i, p, sen] = rader(
      resultattabell(
        løp([I, P], [
          resultat('Ida', I, [100, 260, 400], { avgang: [[0, 160]] }),
          resultat('Pål', P, [400, 100, null, 650]),
          resultat('Sen', P, [400, 100, null, 1200]),
        ]),
      ),
    )
    expect(i).toMatchObject({ 'Drag 1': '0:01:40', 'Drag 2': '0:04:00', Tid: '0:05:40', 'Tid 2': '0:03:20' })
    expect(p).toMatchObject({ Poengsum: '6', Trekk: '2', Tid: '0:10:50', 'Post 1': '52', 'Post 2': '31', 'Strekk 2': '0:05:00', 'Post 3': 'Mål' })
    expect(p['Post 4']).toBeUndefined()
    expect(sen).toMatchObject({ Status: 'For sent i mål' })
  })

  it('er bare overskriften uten resultater', () => {
    expect(resultattabell(løp([LANG], []))).toHaveLength(1)
  })
})

describe('resultatXml', () => {
  const nå = new Date(2026, 11, 27, 20, 0, 0)
  /** Elementene i ett resultat, i rekkefølgen de står. */
  const elementene = (x: string, navn: string) => {
    const pr = x.split('<PersonResult>').find((d) => d.includes(`<Given>${navn}</Given>`))!
    const inni = /<Result>([\s\S]*)<\/Result>/.exec(pr)![1]
    return [...inni.matchAll(/^ {8}<(\w+)/gm)].map((m) => m[1])
  }

  it('leses tilbake som den samme lista', () => {
    const KLASSER = løype('K', 'Kort', ['41'], { klasser: ['D21', 'H21'] })
    const x = resultatXml(
      løp([LANG, KLASSER], [
        resultat('Kari Nordmann Hansen', LANG, [75, 160, 300], { klubb: 'Heimby OK', eventorPerson: '4711' }),
        resultat('Ola', LANG, [80, null, 310]),
        resultat('Åse <Lie>', KLASSER, [60, 120], { klasse: 'D21' }),
      ]),
      nå,
    )
    const ut = lesResultatliste(x)
    expect(ut.map((l) => [l.navn, l.klasse, l.klubb, l.personId])).toEqual([
      ['Kari Nordmann Hansen', 'Lang', 'Heimby OK', '4711'],
      ['Ola', 'Lang', null, null],
      ['Åse <Lie>', 'D21', null, null],
    ])
    expect(ut[0].løp).toEqual([
      { dato: expect.any(String), start: START * 1000, tid: 300, status: 'OK', splitter: [{ kode: '31', tid: 75 }, { kode: '32', tid: 160 }] },
    ])
    expect(ut[1].løp[0]).toMatchObject({ status: 'MissingPunch', splitter: [{ kode: '31', tid: 80 }, { kode: '32', tid: null }] })
  })

  it('følger rekkefølgen i skjemaet, med plassen bare for den som er godkjent', () => {
    const g = løype('3_A', 'Stafett A', ['31'], { gafling: { løype: '3', navn: 'Stafett', kode: 'A' } })
    const x = resultatXml(
      løp([g], [resultat('Kari', g, [75, 300]), resultat('Ola', g, [null, 310])], { tildeling: [{ navn: 'Kari', løype: '3_A', startnr: '12' }] }),
      nå,
    )
    expect(elementene(x, 'Kari')).toEqual([
      'BibNumber', 'StartTime', 'FinishTime', 'Time', 'TimeBehind', 'Position', 'Status', 'Course', 'SplitTime',
    ])
    expect(elementene(x, 'Ola')).toEqual(['StartTime', 'FinishTime', 'Status', 'Course', 'SplitTime'])
    expect(x).toContain('<CourseFamily>Stafett</CourseFamily>')
    expect(x).toContain('<Name>Heimby &amp; omegn</Name>')
    expect(x).toContain('status="Complete"')
    expect(x).toMatch(/<StartTime>2026-12-27T18:00:00[+-]\d\d:\d\d<\/StartTime>/)
  })

  it('er et øyeblikksbilde mens noen er ute, og sier ikke at de har bommet', () => {
    const x = resultatXml(løp([LANG], [resultat('Ola', LANG, [80, null, null], { ferdig: false })]), nå)
    expect(x).toContain('status="Snapshot"')
    expect(x).toContain('<Status>Active</Status>')
    expect(x).not.toContain('Missing')
    expect(x).not.toContain('<FinishTime>')
  })

  it('gir en post godkjent uten tid som tatt, uten tiden', () => {
    const x = resultatXml(løp([LANG], [resultat('Ola', LANG, [80, null, 300], { godkjent: [1] })]), nå)
    expect(x.replace(/\s+/g, '')).toContain('<SplitTime><ControlCode>32</ControlCode></SplitTime>')
    expect(x).toContain('<Position>1</Position>')
  })

  it('har poengene i rekkefølgen postene ble tatt, og klokkeslettet i mål med pausene', () => {
    const P = løype('P', 'Poeng', ['31', '52'], { poeng: { verdier: [3, 5, 0], makstid: 600, trekk: 2, grense: 5 } })
    const I = løype('I', 'Intervall', ['31', '32'], { drag: [0] })
    const x = resultatXml(
      løp([P, I], [resultat('Pål', P, [400, 100, 500]), resultat('Ida', I, [100, 260, 400], { avgang: [[0, 160]] })]),
      nå,
    )
    expect(x).toContain('<Score type="Points">8</Score>')
    expect([...x.matchAll(/<ControlCode>(\d+)/g)].map((m) => m[1])).toEqual(['52', '31', '31', '32'])
    expect(x).toMatch(/<FinishTime>2026-12-27T18:06:40[^<]*<\/FinishTime>\s*<Time>340<\/Time>/)
  })

  it('skiller to løyper med den samme klassen', () => {
    const [a, b] = [løype('A', 'Lang', ['31'], { klasser: ['Åpen'] }), løype('B', 'Kort', ['32'], { klasser: ['Åpen'] })]
    const x = resultatXml(løp([a, b], [resultat('Kari', a, [1, 2]), resultat('Ola', b, [1, 2])]), nå)
    expect(lesResultatliste(x).map((l) => l.klasse)).toEqual(['Åpen', 'Åpen (Kort)'])
  })
})
