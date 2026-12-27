import { describe, expect, it } from 'vitest'
import type { Klokkeløp, Løpsløype, Løpspost } from '../klokkelop'
import { FLYTT, KURVE, LINJE } from './bane'
import { oppslagPdf, oppslagsløyper, oppslagssider } from './oppslagPdf'

const poster = (n: number): Løpspost[] => [
  ['S', 58, 8, 's'],
  ...Array.from({ length: n }, (_, i): Løpspost => [String(31 + i), 58, 8, 'p']),
  ['M', 58, 8, 'm'],
]
const løype = (id: string, navn: string, lengde: number, n: number, mer: Partial<Løpsløype> = {}): Løpsløype => ({
  id, navn, lengde, poster: poster(n), ...mer,
})
const gafling = (kode: string, lengde: number) =>
  løype(`3_${kode}`, `Stafett ${kode}`, lengde, 12, { gafling: { løype: '3', navn: 'Stafett', kode } })
const nå = new Date('2026-12-28T12:00').getTime()
const løp = (endring: Partial<Klokkeløp> = {}): Klokkeløp => ({
  id: 'l1',
  kode: '481205',
  tittel: 'Heimby nattløp',
  radius: 20,
  løyper: [løype('A', 'Lang', 6240, 18)],
  opprettet: 0,
  utløper: nå + 86_400_000,
  hjelp: true,
  ...endring,
})
const valg = { adresse: 'https://loyper.heimby.no', nå }

/** Ytterkantene av alt som er tegnet på sida, i millimeter. */
function kanter(side: ReturnType<typeof oppslagssider>[number]) {
  const x: number[] = []
  const y: number[] = []
  for (const biter of side.liste.lag.values()) {
    for (const b of biter) {
      if (b.t !== 'fyll') throw new Error(`Uventet ${b.t} på arket`)
      for (let i = 0; i < b.bane.length; ) {
        const op = b.bane[i++]
        const antall = op === KURVE ? 3 : op === FLYTT || op === LINJE ? 1 : 0
        for (let n = 0; n < antall; n++) {
          x.push(b.bane[i++]!)
          y.push(b.bane[i++]!)
        }
      }
    }
  }
  return { minX: Math.min(...x), maxX: Math.max(...x), minY: Math.min(...y), maxY: Math.max(...y) }
}

describe('oppslagsløyper', () => {
  it('samler gaflingene, og sier det løperen trenger for å velge', () => {
    const verdier = Array.from({ length: 25 }, () => 5)
    expect(
      oppslagsløyper({
        løyper: [
          løype('A', 'Lang', 6240, 18, { klasser: ['H21', 'D21'] }),
          gafling('A', 4080),
          gafling('B', 4310),
          løype('P', 'Poeng', 5000, 24, { poeng: { makstid: 2700, trekk: 5, grense: null, verdier } }),
          løype('K', 'Kort', 0, 1),
        ],
      }),
    ).toEqual([
      { navn: 'Lang (H21, D21)', om: '6,2 km · 18 poster' },
      { navn: 'Stafett', om: '4,1–4,3 km · 12 poster · 2 gaflinger' },
      { navn: 'Poeng', om: 'poengløype, makstid 45 min · 24 poster' },
      { navn: 'Kort', om: '1 post' },
    ])
  })
})

describe('oppslagssider', () => {
  const tildeling = [
    { navn: 'Kari Nordmann', løype: '3_A' },
    { navn: 'Đuro Ánde', løype: '3_B' },
  ]
  const gaflet = (antall = 2) =>
    løp({
      løyper: [gafling('A', 4080), gafling('B', 4310)],
      tildeling: [...tildeling, ...Array.from({ length: antall - 2 }, (_, i) => ({ navn: `Løper ${i}`, løype: '3_A' }))],
    })

  it('er ett ark, og gaflingene er bare med når verten ber om det', () => {
    expect(oppslagssider(løp(), valg)).toHaveLength(1)
    expect(oppslagssider(løp(), { ...valg, gaflinger: true })).toHaveLength(1)
    expect(oppslagssider(gaflet(), valg)).toHaveLength(1)
    expect(oppslagssider(gaflet(), { ...valg, gaflinger: true })).toHaveLength(2)
    expect(oppslagssider(gaflet(150), { ...valg, gaflinger: true }).length).toBeGreaterThan(3)
  })

  it('holder seg innenfor margen, også med et langt navn, en lang adresse og mange løyper', () => {
    const tilfeller = [
      oppslagssider(løp(), valg),
      oppslagssider(løp({ tittel: 'W'.repeat(80) }), { adresse: `https://${'loyper-'.repeat(12)}heimby.no`, nå }),
      oppslagssider(
        løp({
          tittel: 'Klubbmesterskap med stafett, poengløp og grilling etterpå ved klubbhytta',
          løyper: Array.from({ length: 60 }, (_, i) =>
            løype(`N${i}`, `Nybegynnerløype med et langt navn ${i}`, 1000 + i, 6, { klasser: ['D13-16', 'H13-16', 'N-åpen'] }),
          ),
        }),
        valg,
      ),
      oppslagssider(gaflet(150), { ...valg, gaflinger: true }),
    ]
    for (const side of tilfeller.flat()) {
      const k = kanter(side)
      expect(k.minX).toBeGreaterThan(14.5)
      expect(k.maxX).toBeLessThan(195.5)
      expect(k.minY).toBeGreaterThan(12)
      expect(k.maxY).toBeLessThan(283)
    }
  })

  it('har streken i klubbens farge, og svart uten', () => {
    const strek = (farge?: string) => oppslagssider(løp(), { ...valg, farge })[0]!.farger.find((f) => f.navn === 'Strek')
    expect(strek('#ff0000')).toMatchObject({ cmyk: [0, 1, 1, 0], skjermfarge: true })
    expect(strek()?.cmyk).toEqual([0, 0, 0, 1])
  })

  it('blir en PDF', async () => {
    const pdf = await oppslagPdf(gaflet(), { ...valg, gaflinger: true })
    const tekst = new TextDecoder('latin1').decode(pdf)
    expect(tekst.startsWith('%PDF-')).toBe(true)
    expect(tekst).toContain('/Count 2')
  })
})
