import { describe, expect, it } from 'vitest'
import {
  endringsposterIRapport,
  flyttPost,
  grunnkart,
  harKartene,
  leggTilPoster,
  lesKartrapport,
  medKommentar,
  nyKartrapport,
  oppføringerFra,
  originaler,
  utenPost,
} from './kartrapport'
import type { Endringspost } from './kartendringsrapport'

const objekt = (nøkkel: number) => ({
  nøkkel,
  sym: 506000,
  type: 2,
  ang: 0,
  punkter: [{ x: 100, y: 200, xf: 0, yf: 0 }],
})
const poster: Endringspost[] = [
  { nr: 1, slag: 'slettet', før: objekt(1), kommentar: ' Gjengrodd ' },
  { nr: 2, slag: 'ny', etter: objekt(2) },
]
const iBruk = { revId: 'v3', navn: 'v3 · Kart.ocd' }
const original = { navn: 'Original.ocd', fil: { navn: 'Original.ocd', størrelse: 9000 } }

describe('lagrede rapporter til karttegneren', () => {
  it('tar vare på postene med kartene de kom fra, og nummererer dem på nytt', () => {
    const r = leggTilPoster(
      nyKartrapport('Rapport'),
      oppføringerFra(poster, ['a', 'b'], { før: iBruk, etter: original }),
    )
    expect(r.poster.map((p) => p.nøkkel)).toEqual(['rev:v3|fil:Original.ocd:9000|a', 'rev:v3|fil:Original.ocd:9000|b'])
    expect(r.poster[0]!.kommentar).toBe('Gjengrodd')
    expect(endringsposterIRapport(r).map((p) => [p.nr, p.slag])).toEqual([
      [1, 'slettet'],
      [2, 'ny'],
    ])
    expect(harKartene(r, iBruk, original)).toBe(true)
    expect(harKartene(r, original, iBruk)).toBe(false)
    expect(originaler(r)).toEqual([original])
    expect(grunnkart(r)).toEqual(iBruk)
  })

  it('bytter ut en post som legges til på nytt, men beholder kommentaren', () => {
    const først = leggTilPoster(
      nyKartrapport('Rapport'),
      oppføringerFra(poster, ['a', 'b'], { før: iBruk, etter: original }),
    )
    const igjen = leggTilPoster(
      først,
      oppføringerFra([{ nr: 1, slag: 'slettet', før: objekt(1) }], ['a'], { før: iBruk, etter: original }),
    )
    expect(igjen.poster).toHaveLength(2)
    expect(igjen.poster[0]!.kommentar).toBe('Gjengrodd')
  })

  it('retter, flytter og tar ut poster', () => {
    let r = leggTilPoster(nyKartrapport('R'), oppføringerFra(poster, ['a', 'b'], { før: iBruk, etter: original }))
    const [a, b] = r.poster.map((p) => p.nøkkel) as [string, string]
    r = medKommentar(r, b, 'Ny sti')
    r = flyttPost(r, b, -1)
    expect(r.poster.map((p) => p.kommentar)).toEqual(['Ny sti', 'Gjengrodd'])
    r = medKommentar(r, a, '')
    expect(r.poster[1]!.kommentar).toBeUndefined()
    expect(utenPost(r, a).poster).toHaveLength(1)
  })

  it('vasker det som kommer til serveren', () => {
    const r = leggTilPoster(nyKartrapport('R'), oppføringerFra(poster, ['a', 'b'], { før: iBruk, etter: original }))
    expect(lesKartrapport(JSON.parse(JSON.stringify(r)))).toEqual(r)
    expect(() => lesKartrapport({ ...r, poster: [...r.poster, r.poster[0]] })).toThrow('samme nøkkel')
    expect(() =>
      lesKartrapport({ ...r, poster: [{ ...r.poster[0], før: { ...objekt(1), punkter: [{ x: 'a' }] } }] }),
    ).toThrow()
  })
})
