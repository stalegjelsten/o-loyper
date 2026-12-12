import { describe, expect, it } from 'vitest'
import {
  KARTFILAS_FARGER,
  cssFarge,
  endrer,
  fargefil,
  justertCmyk,
  ledigNavn,
  lesFargefil,
  lesFargejustering,
  medJustertOppsett,
  medUlagret,
  navnFraFil,
  rensJustering,
  sammeFargejustering,
  valgtFargeoppsett,
  type Fargeoppsett,
  type Kartfarge,
} from './fargejustering'

const GRØNN: Kartfarge = { nummer: 7, navn: 'Grønn 60 %', cmyk: [46, 0, 55, 0], orden: 4 }

describe('fargejustering', () => {
  it('skalerer alle platene med styrken', () => {
    expect(justertCmyk(GRØNN.cmyk, { styrke: 0.5 })).toEqual([23, 0, 27.5, 0])
    expect(justertCmyk(GRØNN.cmyk, { cmyk: [0, 0, 0, 100], styrke: 0.3 })).toEqual([0, 0, 0, 30])
    expect(justertCmyk(GRØNN.cmyk, undefined)).toEqual([46, 0, 55, 0])
  })

  it('holder verdiene innenfor 0–100 og styrken innenfor 0–1', () => {
    expect(justertCmyk([0, 0, 0, 0], { cmyk: [120, -5, 50, 0], styrke: 2 })).toEqual([100, 0, 50, 0])
  })

  it('vet når en endring ikke gjør noe', () => {
    expect(endrer(GRØNN.cmyk, { styrke: 1 })).toBe(false)
    expect(endrer(GRØNN.cmyk, { cmyk: [46, 0, 55, 0] })).toBe(false)
    expect(endrer(GRØNN.cmyk, { styrke: 0.9 })).toBe(true)
    expect(endrer(GRØNN.cmyk, { cmyk: [46, 0, 54, 0] })).toBe(true)
  })

  it('rydder bort endringer som ikke gjør noe, og beholder farger kartet ikke har', () => {
    expect(rensJustering({ '7': { styrke: 1, cmyk: [46, 0, 55, 0] } }, [GRØNN])).toBeUndefined()
    expect(rensJustering({ '7': { styrke: 1, cmyk: [40, 0, 55, 0] }, '99': { styrke: 0.5 } }, [GRØNN])).toEqual({
      '7': { cmyk: [40, 0, 55, 0] },
      '99': { styrke: 0.5 },
    })
  })

  it('viser CMYK som en skjermfarge', () => {
    expect(cssFarge([0, 0, 0, 100])).toBe('rgb(0, 0, 0)')
    expect(cssFarge([100, 0, 0, 0])).toBe('rgb(0, 255, 255)')
  })
})

describe('deling og fil', () => {
  const GUL: Kartfarge = { nummer: 9, navn: 'Gul 100 %', cmyk: [0, 27, 79, 0], orden: 5 }

  it('leser en fargejustering, klemmer tallene og avviser feil form', () => {
    expect(lesFargejustering(null)).toBeNull()
    expect(lesFargejustering({})).toBeNull()
    expect(lesFargejustering({ '7': { styrke: 1.5, cmyk: [120, 0, 50, -1] } })).toEqual({
      '7': { styrke: 1, cmyk: [100, 0, 50, 0] },
    })
    expect(() => lesFargejustering('grønn')).toThrow()
    expect(() => lesFargejustering({ '7': { styrke: '0.5' } })).toThrow()
    expect(() => lesFargejustering({ '7': { cmyk: [1, 2, 3] } })).toThrow()
    expect(() => lesFargejustering({ grønn: { styrke: 0.5 } })).toThrow()
  })

  it('ser to justeringer som like når de sier det samme', () => {
    expect(sammeFargejustering(undefined, null)).toBe(true)
    expect(sammeFargejustering({ '7': { styrke: 0.5 } }, { '7': { styrke: 0.5 } })).toBe(true)
    expect(sammeFargejustering({ '7': { styrke: 0.5 } }, { '7': { styrke: 0.6 } })).toBe(false)
    expect(sammeFargejustering({ '7': { cmyk: [1, 2, 3, 4] } }, { '7': { cmyk: [1, 2, 3, 5] } })).toBe(false)
    expect(sammeFargejustering({ '7': { styrke: 0.5 } }, {})).toBe(false)
  })

  it('skriver og leser fila, og sier fra om farger som ikke stemmer med kartet', () => {
    const justering = { '7': { styrke: 0.6 }, '9': { cmyk: [0, 20, 60, 0] as [number, number, number, number] } }
    const tekst = fargefil(justering, [GRØNN, GUL])
    expect(JSON.parse(tekst).farger['7'].navn).toBe('Grønn 60 %')

    const samme = lesFargefil(tekst, [GRØNN, GUL])
    expect(samme.justering).toEqual(justering)
    expect(samme.avvik).toEqual([])

    const annet = lesFargefil(tekst, [{ ...GRØNN, navn: 'Grønn 50 %' }])
    expect(annet.avvik).toEqual(['Grønn 60 %', 'Gul 100 %'])
  })

  it('avviser filer som ikke er et fargeoppsett', () => {
    expect(() => lesFargefil('ikke json', [GRØNN])).toThrow('JSON')
    expect(() => lesFargefil('{"farger":{}}', [GRØNN])).toThrow('fargeoppsett')
    expect(() => lesFargefil('{"type":"o-loyper-kartfarger","farger":{}}', [GRØNN])).toThrow('ingen farger')
    const gammel = lesFargefil('{"type":"o-loyper-kartfarger","farger":{"7":{"styrke":0.5}}}', [GRØNN])
    expect(gammel.justering).toEqual({ '7': { styrke: 0.5 } })
  })
})

describe('fargeoppsett', () => {
  const A = { '5': { styrke: 0.6 } }
  const B = { '3': { styrke: 0.5 } }
  let n = 0
  const lagId = () => `id${++n}`

  it('finner oppsettet som gjelder, egne før importerte', () => {
    const oppsett: Fargeoppsett[] = [
      { id: 'i', navn: 'Fil', kilde: 'import', justering: A },
      { id: 'e', navn: 'Eget', kilde: 'egen', justering: A },
    ]
    expect(valgtFargeoppsett(undefined, oppsett)).toBe(KARTFILAS_FARGER)
    expect(valgtFargeoppsett({ '5': { styrke: 0.6 } }, oppsett)).toBe('e')
    expect(valgtFargeoppsett(B, oppsett)).toBeNull()
  })

  it('lar importerte stå urørt når fargene justeres videre fra dem', () => {
    const imp: Fargeoppsett = { id: 'i', navn: 'Fil', kilde: 'import', justering: A }
    const etter = medJustertOppsett([imp], A, { ...A, ...B }, lagId)
    expect(etter[0]).toBe(imp)
    expect(etter[1]).toMatchObject({ navn: 'Egendefinert', kilde: 'egen', justering: { ...A, ...B } })
    // Neste justering endrer det egne, ikke et nytt.
    const igjen = medJustertOppsett(etter, { ...A, ...B }, B, lagId)
    expect(igjen).toHaveLength(2)
    expect(igjen[1]!.justering).toEqual(B)
    // Uten justering endres ingen oppsett.
    expect(medJustertOppsett(igjen, B, undefined, lagId)).toEqual(igjen)
  })

  it('tar vare på farger som ikke står i noe oppsett', () => {
    expect(medUlagret([], undefined, lagId)).toEqual([])
    const ut = medUlagret([], A, lagId)
    expect(ut).toEqual([expect.objectContaining({ navn: 'Egendefinert', justering: A })])
    expect(medUlagret(ut, A, lagId)).toHaveLength(1)
    expect(ledigNavn(ut)).toBe('Egendefinert 2')
  })

  it('henter navnet fra fila', () => {
    expect(navnFraFil('HOK – Trykkeri – kartfarger.json')).toBe('HOK – Trykkeri')
    expect(navnFraFil('.json')).toBe('Importert')
    const tekst = fargefil(A, [GRØNN], 'Trykkeri')
    expect(lesFargefil(tekst, [GRØNN]).navn).toBe('Trykkeri')
  })
})
