import { describe, expect, it } from 'vitest'
import {
  ISOM,
  ISSPROM,
  VANLIGE_MALESTOKKER,
  filnorm,
  forstørrelse,
  kartMm,
  meterITerreng,
  meterPerPiksel,
  mmPåUtskrift,
  mmTilMeter,
  mmTilPiksler,
  målestokkTekst,
  normMmSomLinjebredde,
  normMmTilPiksler,
  normForMålestokk,
  normmål,
  type Paatrykk,
} from './kartnorm'

const påtrykk = (over: Partial<Paatrykk> = {}): Paatrykk => ({
  kartmålestokk: 10000,
  utskriftsmålestokk: 10000,
  modus: 'forstørret',
  ...over,
})

describe('målene fra kartnormen', () => {
  it('holder postringen på 5,0 mm med 0,35 mm strek', () => {
    expect(ISOM.postring).toBe(5.0)
    expect(ISOM.strek).toBe(0.35)
  })

  it('holder startrekanten på 6,0 mm side', () => {
    expect(ISOM.start).toBe(6.0)
  })

  it('holder målsirklene på 4,0 og 6,0 mm', () => {
    expect(ISOM.målIndre).toBe(4.0)
    expect(ISOM.målYtre).toBe(6.0)
    expect(ISOM.målYtre).toBeGreaterThan(ISOM.målIndre)
  })

  it('oppgir målene ved 1:15 000, slik normen gjør', () => {
    expect(ISOM.målestokk).toBe(15000)
  })
})

describe('egne størrelser', () => {
  it('regner ringforholdet av ytre diameter, slik Purple Pen gjør', () => {
    const n = normmål(påtrykk({ størrelser: { ring: 6.42 / 5.35, strek: 1, nummer: 1 } }))
    expect(n.postring + n.strek).toBeCloseTo(6.42)
    expect(n.start).toBeCloseTo(6 * 1.2)
    expect(n.målYtre).toBeCloseTo(6 * 1.2)
    expect(n.symbolskala).toBeCloseTo(1.2)
  })

  it('gjør strekene og numrene tykkere og større', () => {
    const n = normmål(påtrykk({ størrelser: { ring: 1, strek: 2, nummer: 0.725 } }))
    expect(n.strek).toBeCloseTo(0.7)
    expect(n.grense).toBeCloseTo(1.4)
    expect(n.nummer).toBeCloseTo(2.9)
    // Ytre diameter holdes når bare streken endres.
    expect(n.postring + n.strek).toBeCloseTo(5.35)
  })

  it('gir normens egne mål når forholdene er 1', () => {
    expect(normmål(påtrykk({ størrelser: { ring: 1, strek: 1, nummer: 1 } }))).toBe(ISOM)
  })
})

describe('sprintnormen', () => {
  it('har større ringer, start og mål, oppgitt ved 1:4 000', () => {
    expect(ISSPROM).toMatchObject({ målestokk: 4000, postring: 6, start: 7, målIndre: 5, målYtre: 7, grense: 1 })
    expect(ISOM).toMatchObject({ målestokk: 15000, postring: 5, start: 6, målIndre: 4, målYtre: 6, grense: 0.7 })
  })

  it('gjelder kartfiler i 1:5 000 og større når ingen fil sier noe annet', () => {
    expect(normForMålestokk(4000)).toBe('issprom')
    expect(normForMålestokk(5000)).toBe('issprom')
    expect(normForMålestokk(10000)).toBe('isom')
    expect(normmål(påtrykk({ kartmålestokk: 4000 })).norm).toBe('issprom')
    expect(normmål(påtrykk({ kartmålestokk: 4000, norm: 'isom' })).norm).toBe('isom')
  })

  it('forstørrer fra 1:4 000, så en sprintring ikke blåses opp', () => {
    const sprint = påtrykk({ kartmålestokk: 4000, utskriftsmålestokk: 4000 })
    expect(forstørrelse(sprint)).toBe(1)
    expect(mmPåUtskrift(ISSPROM.postring, sprint)).toBe(6)
    // 133 % ved 1:3 000, slik normen sier.
    expect(forstørrelse({ ...sprint, utskriftsmålestokk: 3000 })).toBeCloseTo(4 / 3)
    // Ringen dekker 24 m i terrenget.
    expect(meterITerreng(ISSPROM.postring, sprint)).toBe(24)
  })
})

describe('forstørrelse', () => {
  it('lar målene stå når kartet skrives ut i normens egen målestokk', () => {
    expect(forstørrelse(påtrykk({ utskriftsmålestokk: 15000 }))).toBe(1)
  })

  it('forstørrer når kartet skrives ut i større målestokk', () => {
    // 1:7 500 er dobbelt så stort som 1:15 000.
    expect(forstørrelse(påtrykk({ utskriftsmålestokk: 7500 }))).toBe(2)
    expect(forstørrelse(påtrykk({ utskriftsmålestokk: 10000 }))).toBe(1.5)
  })

  it('følger kartets egen målestokk når normmålet gjelder der', () => {
    // Et sprintkart i 1:5 000 skrevet ut i 1:4 000: ringen forstørres som kartet.
    expect(
      forstørrelse(påtrykk({ kartmålestokk: 5000, utskriftsmålestokk: 4000, modus: 'kart' })),
    ).toBe(1.25)
    expect(
      forstørrelse(påtrykk({ kartmålestokk: 5000, utskriftsmålestokk: 5000, modus: 'kart' })),
    ).toBe(1)
  })

  it('lar målet stå fast på papiret i utskriftsmodus', () => {
    expect(
      forstørrelse(påtrykk({ utskriftsmålestokk: 7500, modus: 'utskrift' })),
    ).toBe(1)
  })
})

describe('mmPåUtskrift', () => {
  it('gjør postringen større på et mer detaljert kart', () => {
    // Normens 5 mm blir 10 mm på papiret ved 1:7 500.
    expect(mmPåUtskrift(ISOM.postring, påtrykk({ utskriftsmålestokk: 7500 }))).toBe(10)
  })

  it('holder normmålet på papiret i utskriftsmodus', () => {
    expect(
      mmPåUtskrift(ISOM.postring, påtrykk({ utskriftsmålestokk: 7500, modus: 'utskrift' })),
    ).toBe(5)
  })
})

describe('meterITerreng', () => {
  it('lar postringen dekke de samme 75 metrene uansett målestokk', () => {
    // Dette er hele poenget med forstørrelsen: ringen sier like mye om
    // nøyaktigheten på et 1:7 500-kart som på et 1:15 000-kart.
    for (const skala of VANLIGE_MALESTOKKER) {
      expect(
        meterITerreng(ISOM.postring, påtrykk({ utskriftsmålestokk: skala })),
        `1:${skala}`,
      ).toBeCloseTo(75, 9)
    }
  })

  it('krymper ringen i utskriftsmodus, slik løypeleggeren har bedt om', () => {
    // 5 mm på en 1:7 500-utskrift dekker bare 37,5 m og skjuler mindre.
    expect(
      meterITerreng(ISOM.postring, påtrykk({ utskriftsmålestokk: 7500, modus: 'utskrift' })),
    ).toBe(37.5)
  })
})

describe('kartMm', () => {
  it('regner normmålet om til kartfilas eget millimeterrom', () => {
    // 75 m i terrenget er 7,5 mm på et 1:10 000-kart.
    expect(
      kartMm(ISOM.postring, påtrykk({ kartmålestokk: 10000, utskriftsmålestokk: 10000 })),
    ).toBeCloseTo(7.5, 9)
  })

  it('følger kartfilas målestokk, ikke utskriftens', () => {
    // Samme terrengavstand, men uttrykt i et annet millimeterrom.
    const a = kartMm(ISOM.postring, påtrykk({ kartmålestokk: 10000 }))
    const b = kartMm(ISOM.postring, påtrykk({ kartmålestokk: 15000 }))
    expect(a / b).toBeCloseTo(1.5, 9)
  })
})

describe('mmTilMeter', () => {
  it('følger målestokken', () => {
    expect(mmTilMeter(1, 10000)).toBe(10)
    expect(mmTilMeter(5, 15000)).toBe(75)
  })

  it('gir null for null', () => {
    expect(mmTilMeter(0, 10000)).toBe(0)
  })
})

describe('meterPerPiksel', () => {
  it('halveres for hvert zoomnivå', () => {
    expect(meterPerPiksel(11) / meterPerPiksel(12)).toBeCloseTo(2, 9)
    expect(meterPerPiksel(15) / meterPerPiksel(20)).toBeCloseTo(32, 6)
  })

  it('regner med MapLibres 512 piksler brede verden, ikke 256', () => {
    // Blandes de to konvensjonene, blir alt appen måler opp fra kartet
    // dobbelt så lite som det skal være.
    const ekvatorPerPikselVedEkvator = meterPerPiksel(0) / Math.cos((58.15 * Math.PI) / 180)
    expect(ekvatorPerPikselVedEkvator).toBeCloseTo(40075016.686 / 512, 3)
  })

  it('krymper med breddegraden kartet tegnes ved', () => {
    // Ved 58° nord er omkretsen rundt 53 % av ekvators.
    expect(meterPerPiksel(0)).toBeLessThan(40075016.686 / 512)
  })
})

describe('mmTilPiksler', () => {
  it('vokser med zoomnivået', () => {
    const nær = mmTilPiksler(5, 10000, 18)
    const fjern = mmTilPiksler(5, 10000, 14)
    expect(nær / fjern).toBeCloseTo(16, 6)
  })

  it('gir færre piksler på et mer detaljert kart', () => {
    // Samme millimeter dekker færre meter på 1:7 500 enn på 1:15 000.
    expect(mmTilPiksler(5, 7500, 16)).toBeLessThan(mmTilPiksler(5, 15000, 16))
  })
})

describe('normMmTilPiksler', () => {
  it('gir postringen samme pikselstørrelse uansett utskriftsmålestokk', () => {
    // Ringen dekker like mye terreng, så den skal dekke like mange piksler.
    const a = normMmTilPiksler(ISOM.postring, påtrykk({ utskriftsmålestokk: 15000 }), 16)
    const b = normMmTilPiksler(ISOM.postring, påtrykk({ utskriftsmålestokk: 5000 }), 16)
    expect(a).toBeCloseTo(b, 9)
  })

  it('gir en mindre ring i utskriftsmodus', () => {
    const norm = normMmTilPiksler(ISOM.postring, påtrykk({ utskriftsmålestokk: 7500 }), 16)
    const fast = normMmTilPiksler(
      ISOM.postring,
      påtrykk({ utskriftsmålestokk: 7500, modus: 'utskrift' }),
      16,
    )
    expect(fast).toBeCloseTo(norm / 2, 6)
  })
})

describe('normMmSomLinjebredde', () => {
  it('gir et MapLibre-uttrykk som dobler bredden per zoomnivå', () => {
    const uttrykk = normMmSomLinjebredde(ISOM.strek, påtrykk())
    expect(uttrykk[0]).toBe('interpolate')
    expect(uttrykk[1]).toEqual(['exponential', 2])
    expect(uttrykk[2]).toEqual(['zoom'])
  })

  it('festes i de samme zoomnivåene som pikselregningen', () => {
    const p = påtrykk()
    const [, , , z1, b1, z2, b2] = normMmSomLinjebredde(ISOM.strek, p)
    expect(z1).toBe(10)
    expect(z2).toBe(22)
    expect(b1).toBeCloseTo(normMmTilPiksler(ISOM.strek, p, 10), 9)
    expect(b2).toBeCloseTo(normMmTilPiksler(ISOM.strek, p, 22), 9)
    // Streken skal bli tykkere når man zoomer inn, ikke tynnere.
    expect(b2).toBeGreaterThan(b1)
  })
})

describe('målestokkTekst', () => {
  // Tusenskillet er hardt mellomrom (U+00A0). Skrevet med escape her, siden
  // det ellers ikke er til å skille fra et vanlig mellomrom i koden.
  const NBSP = '\u00a0'

  it('skriver målestokken slik løypeleggere leser den', () => {
    expect(målestokkTekst(10000)).toBe(`1:10${NBSP}000`)
    expect(målestokkTekst(7500)).toBe(`1:7${NBSP}500`)
    expect(målestokkTekst(4000)).toBe(`1:4${NBSP}000`)
  })

  it('bruker hardt mellomrom, så tallet ikke brytes over to linjer', () => {
    expect(målestokkTekst(15000)).toContain(NBSP)
    expect(målestokkTekst(15000)).not.toContain(' ')
  })

  it('runder av brøkdeler', () => {
    expect(målestokkTekst(9999.6)).toBe(`1:10${NBSP}000`)
  })

  it('lar små tall stå uten skille', () => {
    expect(målestokkTekst(500)).toBe('1:500')
  })
})

describe('filnorm', () => {
  it('tar ikke ISOM på ordet for et sprintkart', () => {
    // Et ISSOM 2007-kart i Purple Pen står som «2000», som leses som ISOM.
    expect(filnorm('isom', 5000)).toBeUndefined()
    expect(filnorm('isom', 4000)).toBeUndefined()
    expect(normmål({ kartmålestokk: 4000, norm: filnorm('isom', 4000) }).norm).toBe('issprom')
  })

  it('beholder det fila sier ellers', () => {
    expect(filnorm('isom', 10000)).toBe('isom')
    expect(filnorm('issprom', 4000)).toBe('issprom')
    expect(filnorm('issprom', 10000)).toBe('issprom')
    expect(filnorm(undefined, 4000)).toBeUndefined()
  })
})
