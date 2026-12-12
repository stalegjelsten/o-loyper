import { describe, expect, it } from 'vitest'
import {
  FORHÅNDSVALG,
  filtergruppe,
  filternøkkel,
  forhåndsvalgFor,
  iGråtoner,
  rensKartfilter,
  skalTegneSymbol,
  skjulerNordlinjer,
  type Kartfilter,
} from './kartfilter'

const valg = (id: string): Kartfilter => FORHÅNDSVALG.find((f) => f.id === id)!.filter

describe('filtergruppe', () => {
  it('følger hundretallet i ISOM', () => {
    expect(filtergruppe('101.0')).toBe('terreng')
    expect(filtergruppe('203')).toBe('stein')
    expect(filtergruppe('304.1')).toBe('vann')
    expect(filtergruppe('410.0')).toBe('vegetasjon')
    expect(filtergruppe('522.0')).toBe('menneskeskapt')
  })

  it('skiller stier og veier fra resten av det menneskeskapte', () => {
    expect(filtergruppe('501.0')).toBe('stier')
    expect(filtergruppe('505.1')).toBe('stier')
    expect(filtergruppe('509')).toBe('stier')
    expect(filtergruppe('510.0')).toBe('menneskeskapt')
  })

  it('kjenner nordlinjer på nummeret og på navnet', () => {
    expect(filtergruppe('601.0')).toBe('nordlinjer')
    expect(filtergruppe('601.2', 'Nordlinjer, rastret')).toBe('nordlinjer')
    expect(filtergruppe('999', 'Magnetisk nordlinje')).toBe('nordlinjer')
  })

  it('lar andre tekniske symboler og det uten nummer stå utenfor', () => {
    expect(filtergruppe('602.0')).toBeNull()
    expect(filtergruppe('701.0')).toBeNull()
    expect(filtergruppe('', 'Ramme')).toBeNull()
  })
})

describe('skalTegneSymbol', () => {
  it('tegner alt uten filter', () => {
    expect(skalTegneSymbol('505.0', 'Sti', undefined)).toBe(true)
    expect(skalTegneSymbol('505.0', 'Sti', { skjul: [] })).toBe(true)
  })

  it('gir et kurvekart med nordlinjer', () => {
    const f = valg('kurvekart')
    expect(skalTegneSymbol('101.0', 'Høydekurve', f)).toBe(true)
    expect(skalTegneSymbol('601.0', 'Nordlinje', f)).toBe(true)
    for (const kode of ['201.0', '301.0', '401.0', '505.0', '521.0']) {
      expect(skalTegneSymbol(kode, '', f)).toBe(false)
    }
    // Det som ikke hører til noen gruppe, står.
    expect(skalTegneSymbol('602.0', 'Passmerke', f)).toBe(true)
  })

  it('beholder vann og myr i «Kurver, vann og myr»', () => {
    const f = valg('kurver-vann')
    expect(skalTegneSymbol('308.0', 'Myr', f)).toBe(true)
    expect(skalTegneSymbol('406.0', 'Tett skog', f)).toBe(false)
  })

  it('tar bare bort stiene i «Uten stier og veier»', () => {
    const f = valg('uten-stier')
    expect(skalTegneSymbol('506.0', 'Liten sti', f)).toBe(false)
    expect(skalTegneSymbol('522.0', 'Gjerde', f)).toBe(true)
    expect(skalTegneSymbol('101.0', 'Høydekurve', f)).toBe(true)
  })

  it('tar bort nordlinjene, også når kartet nummererer dem annerledes', () => {
    const f = valg('uten-nordlinjer')
    expect(skjulerNordlinjer(f)).toBe(true)
    expect(skalTegneSymbol('601.0', '', f)).toBe(false)
    expect(skalTegneSymbol('850', 'Nordlinjer blå', f)).toBe(false)
    expect(skjulerNordlinjer(valg('kurvekart'))).toBe(false)
  })
})

describe('rensKartfilter', () => {
  it('er undefined når filteret ikke gjør noe', () => {
    expect(rensKartfilter(undefined)).toBeUndefined()
    expect(rensKartfilter({ skjul: [] })).toBeUndefined()
    expect(rensKartfilter({ skjul: ['tull'], gråtoner: 'ja' })).toBeUndefined()
  })

  it('holder gruppene i fast rekkefølge, uten ukjente', () => {
    expect(rensKartfilter({ skjul: ['stier', 'x', 'terreng'] })).toEqual({ skjul: ['terreng', 'stier'] })
    expect(rensKartfilter({ skjul: [], gråtoner: true })).toEqual({ skjul: [], gråtoner: true })
  })
})

describe('forhåndsvalgFor', () => {
  it('kjenner igjen de ferdige kartene uansett rekkefølge', () => {
    expect(forhåndsvalgFor(undefined)).toBe('normalt')
    expect(forhåndsvalgFor({ skjul: ['stier'] })).toBe('uten-stier')
    expect(forhåndsvalgFor({ skjul: [...valg('kurvekart').skjul].reverse() })).toBe('kurvekart')
    expect(forhåndsvalgFor({ skjul: [], gråtoner: true })).toBe('gråtoner')
  })

  it('er null for et eget utvalg', () => {
    expect(forhåndsvalgFor({ skjul: ['stier', 'vegetasjon'] })).toBeNull()
    expect(forhåndsvalgFor({ skjul: ['stier'], gråtoner: true })).toBeNull()
  })
})

describe('filternøkkel', () => {
  it('skiller på gruppene, men ikke på gråtonene, som ikke endrer tegningen', () => {
    expect(filternøkkel(undefined)).toBe('')
    expect(filternøkkel({ skjul: [], gråtoner: true })).toBe('')
    expect(filternøkkel({ skjul: ['stier', 'terreng'] })).toBe(filternøkkel({ skjul: ['terreng', 'stier'] }))
    expect(filternøkkel({ skjul: ['stier'] })).not.toBe(filternøkkel({ skjul: ['vann'] }))
  })
})

describe('iGråtoner', () => {
  const farge = (cmyk: [number, number, number, number]) => ({ nummer: 1, navn: 'f', cmyk, orden: 0 })

  it('lar svart og hvitt stå, og bruker bare svart', () => {
    expect(iGråtoner([farge([0, 0, 0, 1])])[0]!.cmyk).toEqual([0, 0, 0, 1])
    expect(iGråtoner([farge([0, 0, 0, 0])])[0]!.cmyk).toEqual([0, 0, 0, 0])
    const [c, m, y] = iGråtoner([farge([0, 0.56, 1, 0.18])])[0]!.cmyk
    expect([c, m, y]).toEqual([0, 0, 0])
  })

  it('gir gråtonen etter lysheten: gult lyst, brunt mørkere, svart mørkest', () => {
    const grå = (cmyk: [number, number, number, number]) => iGråtoner([farge(cmyk)])[0]!.cmyk[3]
    const gul = grå([0, 0, 1, 0])
    const brun = grå([0, 0.56, 1, 0.18])
    expect(gul).toBeCloseTo(0.072, 3)
    expect(gul).toBeLessThan(brun)
    expect(brun).toBeLessThan(grå([0, 0, 0, 1]))
  })

  it('beholder nummer, rekkefølge og overtrykk', () => {
    const inn = { nummer: 7, navn: 'Svart', cmyk: [0, 0, 0, 1] as [number, number, number, number], orden: 3, blandes: true }
    expect(iGråtoner([inn])[0]).toMatchObject({ nummer: 7, orden: 3, blandes: true })
  })
})
