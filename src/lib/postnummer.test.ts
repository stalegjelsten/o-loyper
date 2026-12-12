import { describe, expect, it } from 'vitest'
import {
  KODEANDEL,
  NUMMERVINKLER,
  nummerAvstand,
  nummerBoks,
  nummerLuft,
  plasserNumre,
  segmentklaring,
  velgNummerplass,
  yttersving,
  type Ring,
  type Strekkstykke,
} from './postnummer'

/** Postringen i normens mål: 5 mm i diameter, tallet i 4 mm skrift. */
const R = 2.5
const SKRIFT = 4
const EIER: Ring = { id: 'egen', x: 0, y: 0, r: R }
const LUFT = nummerLuft(SKRIFT)

/** Der nummeret havner med en gitt retning, til å plassere naboer oppå. */
function nummerpunkt(vinkel: number, kode = '7') {
  const rad = (vinkel * Math.PI) / 180
  const avstand = nummerAvstand(R, nummerBoks(kode, SKRIFT), vinkel, LUFT)
  return {
    x: EIER.x + avstand * Math.cos(rad),
    y: EIER.y + avstand * Math.sin(rad),
  }
}

/** En nabopost midt under nummeret, når det står i denne retningen. */
function naboUnderNummeret(id: string, vinkel: number): Ring {
  return { id, ...nummerpunkt(vinkel), r: R }
}

describe('velgNummerplass', () => {
  it('setter nummeret nordøst når ingenting er i veien', () => {
    const plass = velgNummerplass(EIER, nummerBoks('7', SKRIFT), LUFT, [])
    expect(plass.vinkel).toBe(45)
    expect(plass.dekker).toEqual([])
  })

  it('lar nummeret stå i ro for en nabo langt unna', () => {
    const langtUnna: Ring = { id: 'fjern', x: 60, y: 60, r: R }
    const plass = velgNummerplass(EIER, nummerBoks('7', SKRIFT), LUFT, [
      langtUnna,
    ])
    expect(plass.vinkel).toBe(45)
    expect(plass.dekker).toEqual([])
  })

  it('flytter nummeret bort fra en ring som ligger der det ville stått', () => {
    const plass = velgNummerplass(EIER, nummerBoks('7', SKRIFT), LUFT, [
      naboUnderNummeret('nabo', 45),
    ])
    expect(plass.vinkel).not.toBe(45)
    expect(plass.dekker).toEqual([])
  })

  it('går videre til neste retning i lista, ikke til en tilfeldig', () => {
    // Nordøst og nordvest er tatt, sørøst er ledig — og det er den tredje
    // retningen i lista.
    const plass = velgNummerplass(EIER, nummerBoks('7', SKRIFT), LUFT, [
      naboUnderNummeret('nordøst', 45),
      naboUnderNummeret('nordvest', 135),
    ])
    expect(plass.vinkel).toBe(-45)
    expect(plass.dekker).toEqual([])
  })

  it('melder hvilke poster nummeret dekker når alle retninger er tatt', () => {
    const ringer = NUMMERVINKLER.map((v) => naboUnderNummeret(`v${v}`, v))
    const plass = velgNummerplass(
      EIER,
      nummerBoks('7', SKRIFT),
      LUFT,
      ringer,
    )
    expect(plass.dekker.length).toBeGreaterThan(0)
    // Retningen som velges skal være en av de kjente, slik at nummeret fortsatt
    // står tett inntil sin egen ring.
    expect(NUMMERVINKLER).toContain(plass.vinkel)
  })

  it('velger retningen som dekker minst når ingen er helt fri', () => {
    // Små ringer her, én i hvert nummerpunkt: da er hver av dem bare i veien
    // for sin egen retning, og testen måler valget mellom retningene framfor
    // hvordan tette naboer overlapper hverandre.
    const små = NUMMERVINKLER.filter((v) => v !== 180).map((v) => ({
      id: `v${v}`,
      ...nummerpunkt(v),
      r: 0.4,
    }))
    // Vest er den siste retningen som forsøkes, men den eneste der ringen så
    // vidt er utenfor teksten framfor midt under den.
    const vest = nummerpunkt(180)
    const plass = velgNummerplass(EIER, nummerBoks('7', SKRIFT), LUFT, [
      ...små,
      { id: 'nesten', x: vest.x, y: vest.y + 1.75, r: 0.4 },
    ])
    expect(plass.vinkel).toBe(180)
    expect(plass.dekker).toEqual(['nesten'])
  })

  it('regner en lang kode som bred, ikke som en stor sirkel', () => {
    // En nabo rett øst for nummeret: en tresifret kode i nordøst rekker ut til
    // den, mens en ensifret ikke gjør det.
    const nordøst = nummerpunkt(45)
    const østenfor: Ring = { id: 'øst', x: nordøst.x + 4.2, y: nordøst.y, r: R }

    expect(
      velgNummerplass(EIER, nummerBoks('7', SKRIFT), LUFT, [østenfor])
        .vinkel,
    ).toBe(45)
    expect(
      velgNummerplass(EIER, nummerBoks('137', SKRIFT), LUFT, [østenfor])
        .vinkel,
    ).not.toBe(45)
  })
})

describe('nummerboksen', () => {
  it('vokser med koden og følger skriftstørrelsen', () => {
    const en = nummerBoks('7', SKRIFT)
    const tre = nummerBoks('137', SKRIFT)
    expect(tre.bredde).toBeCloseTo(en.bredde * 3)
    expect(tre.høyde).toBe(en.høyde)
    expect(nummerBoks('7', SKRIFT * 2).høyde).toBeCloseTo(en.høyde * 2)
  })

  it('gir en tom kode plass som ett tegn, framfor bredde null', () => {
    expect(nummerBoks('', SKRIFT).bredde).toBeCloseTo(
      nummerBoks('7', SKRIFT).bredde,
    )
  })

  it('holder like mye luft til ringen i alle retninger og for alle koder', () => {
    // Avstanden fra ringens senter til nærmeste punkt i nummerets boks skal
    // være ringen pluss lufta — rett til siden, rett over og på skrå.
    for (const kode of ['7', '15', '137']) {
      const boks = nummerBoks(kode, SKRIFT)
      for (const vinkel of [0, 45, 90, 135, 180, -45, -90]) {
        const d = nummerAvstand(R, boks, vinkel, LUFT)
        const rad = (vinkel * Math.PI) / 180
        const nærmest = Math.hypot(
          Math.max(Math.abs(d * Math.cos(rad)) - boks.bredde / 2, 0),
          Math.max(Math.abs(d * Math.sin(rad)) - boks.høyde / 2, 0),
        )
        expect(nærmest).toBeCloseTo(R + LUFT, 3)
      }
    }
  })

  it('setter et bredt nummer lenger ut til siden enn over ringen', () => {
    const boks = nummerBoks('15', SKRIFT)
    expect(nummerAvstand(R, boks, 0, LUFT)).toBeGreaterThan(nummerAvstand(R, boks, 90, LUFT))
  })
})

describe('yttersvingen', () => {
  const eier = { id: 'a', x: 0, y: 0, r: 2.5 }
  const boks = nummerBoks('12', 4)

  it('legger nummeret motsatt av strekkene inn og ut', () => {
    // Inn fra vest, ut mot sør: svingen går inn mot sørvest, nummeret nordøst.
    const naboer = [{ x: -20, y: 0 }, { x: 0, y: -20 }]
    expect(yttersving(eier, naboer)).toBeCloseTo(45)
    expect(velgNummerplass(eier, boks, 0.5, [], naboer).vinkel).toBeCloseTo(45)
    // Inn fra øst, ut mot nord: nummeret sørvest.
    expect(velgNummerplass(eier, boks, 0.5, [], [{ x: 20, y: 0 }, { x: 0, y: 20 }]).vinkel).toBeCloseTo(-135)
  })

  it('står på tvers når løypa går rett gjennom posten', () => {
    expect(yttersving(eier, [{ x: -20, y: 0 }, { x: 20, y: 0 }])).toBeCloseTo(90)
  })

  it('går til neste retning når yttersvingen er opptatt', () => {
    const nabo = { id: 'b', x: 3.5, y: 3.5, r: 2.5 }
    const v = velgNummerplass(eier, boks, 0.5, [nabo], [{ x: -20, y: 0 }, { x: 0, y: -20 }]).vinkel
    expect(v).not.toBeCloseTo(45)
  })
})

describe('plasserNumre', () => {
  const post = (id: string, x: number, y: number, label: string) => ({ id, x, y, r: R, label })

  it('holder to numre fra hverandre når postene står tett', () => {
    // To poster side om side: begge ville ha nummeret oppe til høyre, og det
    // ene ville da stått rett inntil det andre.
    const poster = [post('a', 0, 0, '5'), post('b', 8, -1, '1')]
    const plasser = plasserNumre(poster, SKRIFT, LUFT)
    const a = plasser.get('a')!
    const b = plasser.get('b')!
    const boks = nummerBoks('5', SKRIFT)
    const ax = 0 + a.midt.x
    const ay = 0 + a.midt.y
    const bx = 8 + b.midt.x
    const by = -1 + b.midt.y
    const gx = Math.abs(ax - bx) - boks.bredde
    const gy = Math.abs(ay - by) - boks.høyde
    // Minst ett siffers bredde mellom dem, i en av retningene.
    expect(Math.max(gx, gy)).toBeGreaterThanOrEqual(boks.høyde * (0.58 / 0.716) - 1e-6)
  })

  it('setter hver kode klart nærmere sin egen ring enn noen annen når alle postene vises', () => {
    // En tett klynge fra et ekte kart over alle poster (mm), der kodene før
    // kunne stå like nær naboringen som sin egen.
    const punkter = [
      [44.7, -15.1], [55.9, -21.7], [56.8, -30.5], [62.8, -33.8], [68.0, -39.1],
      [54.6, -47.1], [64.2, -46.3], [50.0, -58.2], [63.4, -59.9], [80.5, -57.0],
      [73.3, -67.4], [80.9, -72.1],
    ]
    const skrift = SKRIFT * KODEANDEL
    const poster = punkter.map(([x, y], i) => ({
      ...post(`p${i}`, x!, y!, String(30 + i * 7)),
      skala: KODEANDEL,
    }))
    const plasser = plasserNumre(poster, SKRIFT, LUFT)
    const klaring = (q: { x: number; y: number }, mx: number, my: number, label: string) => {
      const b = nummerBoks(label, skrift)
      return (
        Math.hypot(
          Math.max(Math.abs(q.x - mx) - b.bredde / 2, 0),
          Math.max(Math.abs(q.y - my) - b.høyde / 2, 0),
        ) - R
      )
    }
    for (const p of poster) {
      const m = plasser.get(p.id)!.midt
      const egen = klaring(p, p.x + m.x, p.y + m.y, p.label)
      for (const q of poster) {
        if (q === p) continue
        expect(klaring(q, p.x + m.x, p.y + m.y, p.label)).toBeGreaterThan(egen * 2)
      }
    }
  })

  it('lar et nummer løypeleggeren har flyttet stå, og holder de andre unna det', () => {
    const fast = { x: 5, y: 5 }
    const plasser = plasserNumre([post('a', 0, 0, '1'), post('b', 9, 0, '2')], SKRIFT, LUFT, { a: fast })
    expect(plasser.get('a')!.midt).toEqual(fast)
    const b = plasser.get('b')!
    expect(Math.hypot(9 + b.midt.x - 5, b.midt.y - 5)).toBeGreaterThan(3)
  })

  it('gir start og mål uten nummer ingen plass, men holder numrene unna dem', () => {
    const plasser = plasserNumre([post('s', 0, 0, ''), post('a', 6, 0, '1')], SKRIFT, LUFT)
    expect(plasser.has('s')).toBe(false)
    expect(plasser.get('a')!.dekker).toEqual([])
  })

  it('koordinerer tette poster så en inneklemt post ikke presses ut på et strekk', () => {
    // Post b ligger inneklemt mellom strekk i nord, sør og øst (bare vest er
    // helt fri); post a ligger vest for b og har yttersving rett øst (inn i
    // plassen til b), men har god plass på andre sider og bør vike for b.
    const skrift = 4 / 0.716
    const luft = nummerLuft(skrift) + 0.175
    const boks = nummerBoks('2', skrift)
    const poster = [
      { id: 'a', x: 0, y: 0, r: R, label: '1', naboer: [{ x: -20, y: 12 }, { x: -20, y: -12 }] },
      { id: 'b', x: 13, y: 0, r: R, label: '2', naboer: [{ x: 35, y: 12 }, { x: 35, y: -12 }] },
    ]
    const strekk: Strekkstykke[] = [
      { fra: { x: -20, y: 12 }, til: { x: -2.57, y: 1.54 }, fraId: 's', tilId: 'a' },
      { fra: { x: -2.57, y: -1.54 }, til: { x: -20, y: -12 }, fraId: 'a', tilId: 'c' },
      { fra: { x: 15.6, y: 1.4 }, til: { x: 35, y: 12 }, fraId: 'b', tilId: 'd' },
      { fra: { x: 15.6, y: -1.4 }, til: { x: 35, y: -12 }, fraId: 'e', tilId: 'b' },
      // To strekk fra resten av løypa klemmer post b både i nord og sør.
      { fra: { x: 6, y: 7.5 }, til: { x: 25, y: 7.5 }, fraId: 'x1', tilId: 'x2' },
      { fra: { x: 6, y: -7.5 }, til: { x: 25, y: -7.5 }, fraId: 'y1', tilId: 'y2' },
    ]
    const plasser = plasserNumre(poster, skrift, luft, {}, strekk)
    const pa = plasser.get('a')!
    const pb = plasser.get('b')!

    const bx = 13 + pb.midt.x
    const by = pb.midt.y
    // Post b må få den eneste frie plassen sin (vest) med god luft til strekkene.
    expect(bx).toBeLessThan(13)
    for (const s of strekk.slice(4)) {
      expect(segmentklaring(bx, by, boks, s.fra, s.til)).toBeGreaterThan(2)
    }
    // Og post a skal ha veket slik at de to numrene holder minst ett siffers bredde.
    const gx = Math.abs(pa.midt.x - bx) - boks.bredde
    const gy = Math.abs(pa.midt.y - by) - boks.høyde
    expect(Math.max(gx, gy)).toBeGreaterThanOrEqual(boks.høyde * (0.58 / 0.716) - 1e-6)
  })

  it('samler alle strekkretninger for en post som besøkes to ganger (sommerfugl)', () => {
    const skrift = 4 / 0.716
    const luft = nummerLuft(skrift) + 0.175
    const boks = nummerBoks('2/5', skrift)
    const strekk: Strekkstykke[] = [
      { fra: { x: 3, y: 0 }, til: { x: 25, y: 0 }, fraId: 'a', tilId: 'b' },
      { fra: { x: 1.03, y: 2.82 }, til: { x: 8, y: 22 }, fraId: 's', tilId: 'a' },
      { fra: { x: -2.82, y: 1.03 }, til: { x: -22, y: 8 }, fraId: 'a', tilId: 'c' },
      { fra: { x: -1.03, y: -2.82 }, til: { x: -8, y: -22 }, fraId: 'd', tilId: 'a' },
    ]
    const poster = [
      { id: 'a', x: 0, y: 0, r: R, label: '2/5', naboer: [{ x: 8, y: 22 }, { x: 25, y: 0 }] },
      { id: 'a', x: 0, y: 0, r: R, label: '2/5', naboer: [{ x: -8, y: -22 }, { x: -22, y: 8 }] },
    ]
    const plass = plasserNumre(poster, skrift, luft, {}, strekk).get('a')!
    // Bredeste åpne sektor er sørøst (mellom -110° og 0°); ingen av de fire
    // strekkene skal være i nærheten av tallet.
    expect(plass.midt.x).toBeGreaterThan(0)
    expect(plass.midt.y).toBeLessThan(0)
    for (const s of strekk) {
      expect(segmentklaring(plass.midt.x, plass.midt.y, boks, s.fra, s.til)).toBeGreaterThan(2)
    }
  })
})

describe('segmentklaring', () => {
  const boks = { bredde: 4, høyde: 4 }

  it('regner nøyaktig avstand utenfor boksen og til endepunkter', () => {
    // Horisontal linje 3 mm over toppkanten av boksen (y = 2 -> y = 5).
    expect(segmentklaring(0, 0, boks, { x: -10, y: 5 }, { x: 10, y: 5 })).toBeCloseTo(3)
    // Linjestykke som slutter på (5, 0), 3 mm øst for høyre kant (x = 2).
    expect(segmentklaring(0, 0, boks, { x: 5, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(3)
  })

  it('gir negativ dybde når linjestykket krysser boksen, dypere gjennom midten enn et hjørne', () => {
    const midt = segmentklaring(0, 0, boks, { x: -10, y: 0 }, { x: 10, y: 0 })
    const hjørne = segmentklaring(0, 0, boks, { x: 0.5, y: 2.5 }, { x: 2.5, y: 0.5 })
    expect(midt).toBeCloseTo(-2)
    expect(hjørne).toBeCloseTo(-0.5)
    expect(midt).toBeLessThan(hjørne)
  })
})

describe('forbindelsesstreker i løypa', () => {
  const skrift = 4 / 0.716
  const luft = nummerLuft(skrift) + 0.175
  const eier: Ring = { id: 'c2', x: 0, y: 0, r: R }
  const b1 = nummerBoks('2', skrift)
  const b2 = nummerBoks('12', skrift)

  const posFor = (plass: { vinkel: number; avstand: number }) => {
    const rad = (plass.vinkel * Math.PI) / 180
    return { x: eier.x + plass.avstand * Math.cos(rad), y: eier.y + plass.avstand * Math.sin(rad) }
  }

  it('flytter nummeret bort fra yttersvingen (inn i svingen) når et annet strekk skjærer over yttersvingen', () => {
    const naboer = [{ x: -25, y: 0 }, { x: 0, y: -25 }]
    const strekk: Strekkstykke[] = [
      { fra: { x: -25, y: 0 }, til: { x: -2.975, y: 0 }, fraId: 'c1', tilId: 'c2' },
      { fra: { x: 0, y: -2.975 }, til: { x: 0, y: -25 }, fraId: 'c2', tilId: 'c3' },
      // Annet strekk tvers over nordøst-siden der yttersvingen peker.
      { fra: { x: -10, y: 18 }, til: { x: 18, y: -10 }, fraId: 'c5', tilId: 'c6' },
    ]
    const plass = velgNummerplass(eier, b1, luft, [], naboer, [], strekk)
    const p = posFor(plass)
    // Skal ikke tvinges inn i yttersvingen (45°) — legger seg trygt i innersvingen (-135°).
    expect(plass.vinkel).toBeCloseTo(-135)
    expect(segmentklaring(p.x, p.y, b1, strekk[2]!.fra, strekk[2]!.til)).toBeGreaterThan(5)
    expect(segmentklaring(p.x, p.y, b1, strekk[0]!.fra, strekk[0]!.til)).toBeGreaterThan(2.5)
    expect(segmentklaring(p.x, p.y, b1, strekk[1]!.fra, strekk[1]!.til)).toBeGreaterThan(2.5)
  })

  it('holder god luft til et annet strekk selv når det ikke overlapper yttersvingen direkte', () => {
    const naboer = [{ x: -25, y: 0 }, { x: 0, y: -25 }]
    // Strekk x + y = 12 ligger ~1,4 mm utenfor boksen ved 45° — ikke overlapp, men altfor nærme.
    const annet: Strekkstykke = { fra: { x: -10, y: 22 }, til: { x: 22, y: -10 }, fraId: 'c5', tilId: 'c6' }
    const strekk: Strekkstykke[] = [
      { fra: { x: -25, y: 0 }, til: { x: -2.975, y: 0 }, fraId: 'c1', tilId: 'c2' },
      { fra: { x: 0, y: -2.975 }, til: { x: 0, y: -25 }, fraId: 'c2', tilId: 'c3' },
      annet,
    ]
    const plass = velgNummerplass(eier, b1, luft, [], naboer, [], strekk)
    const p = posFor(plass)
    expect(plass.vinkel).not.toBeCloseTo(45)
    expect(segmentklaring(p.x, p.y, b1, annet.fra, annet.til)).toBeGreaterThan(2.5)
  })

  it('bytter side på et rett strekk når et annet strekk ligger på nordsiden, uten å legge seg oppå eget strekk', () => {
    const naboer = [{ x: -25, y: 0 }, { x: 25, y: 0 }]
    const annet: Strekkstykke = { fra: { x: -25, y: 9.5 }, til: { x: 25, y: 9.5 }, fraId: 'c5', tilId: 'c6' }
    const strekk: Strekkstykke[] = [
      { fra: { x: -25, y: 0 }, til: { x: -2.975, y: 0 }, fraId: 'c1', tilId: 'c2' },
      { fra: { x: 2.975, y: 0 }, til: { x: 25, y: 0 }, fraId: 'c2', tilId: 'c3' },
      annet,
    ]
    const plass = velgNummerplass(eier, b1, luft, [], naboer, [], strekk)
    expect(plass.vinkel).toBeCloseTo(-90)
  })

  it('legger nummeret på innsiden av en svak sving når et annet strekk går rett på utsiden', () => {
    const naboer = [{ x: -25, y: -4.4 }, { x: 25, y: -4.4 }]
    const annet: Strekkstykke = { fra: { x: -25, y: 10 }, til: { x: 25, y: 10 }, fraId: 'c5', tilId: 'c6' }
    const strekk: Strekkstykke[] = [
      { fra: { x: -25, y: -4.4 }, til: { x: -2.93, y: -0.52 }, fraId: 'c1', tilId: 'c2' },
      { fra: { x: 2.93, y: -0.52 }, til: { x: 25, y: -4.4 }, fraId: 'c2', tilId: 'c3' },
      annet,
    ]
    const plass = velgNummerplass(eier, b1, luft, [], naboer, [], strekk)
    expect(plass.vinkel).toBeCloseTo(-90)
  })

  it('velger åpen side ved skarp hårnålssving når yttersvingen er stengt av et annet strekk', () => {
    const naboer = [{ x: -12, y: -21 }, { x: 12, y: -21 }]
    const annet: Strekkstykke = { fra: { x: -25, y: 9.5 }, til: { x: 25, y: 9.5 }, fraId: 'c5', tilId: 'c6' }
    const strekk: Strekkstykke[] = [
      { fra: { x: -12, y: -21 }, til: { x: -1.48, y: -2.58 }, fraId: 'c1', tilId: 'c2' },
      { fra: { x: 1.48, y: -2.58 }, til: { x: 12, y: -21 }, fraId: 'c2', tilId: 'c3' },
      annet,
    ]
    const plass = velgNummerplass(eier, b2, luft, [], naboer, [], strekk)
    const p = posFor(plass)
    // Verken i yttersvingen (90°, mot det andre strekket) eller klemt inn i 60°-spissen (-90°).
    expect(Math.abs(plass.vinkel - 90)).toBeGreaterThan(45)
    expect(Math.abs(plass.vinkel + 90)).toBeGreaterThan(45)
    for (const s of strekk) {
      expect(segmentklaring(p.x, p.y, b2, s.fra, s.til)).toBeGreaterThan(2.5)
    }
  })

  it('gir samme vinkel når alle mål skaleres likt (uavhengig av målestokk)', () => {
    const naboer = [{ x: -25, y: 0 }, { x: 0, y: -25 }]
    const strekk: Strekkstykke[] = [
      { fra: { x: -25, y: 0 }, til: { x: -2.975, y: 0 }, fraId: 'c1', tilId: 'c2' },
      { fra: { x: 0, y: -2.975 }, til: { x: 0, y: -25 }, fraId: 'c2', tilId: 'c3' },
      { fra: { x: -10, y: 22 }, til: { x: 22, y: -10 }, fraId: 'c5', tilId: 'c6' },
    ]
    const f = 1.5
    const skalert = velgNummerplass(
      { ...eier, r: eier.r * f },
      { bredde: b1.bredde * f, høyde: b1.høyde * f },
      luft * f,
      [],
      naboer.map((n) => ({ x: n.x * f, y: n.y * f })),
      [],
      strekk.map((s) => ({
        ...s,
        fra: { x: s.fra.x * f, y: s.fra.y * f },
        til: { x: s.til.x * f, y: s.til.y * f },
      })),
    )
    const vanlig = velgNummerplass(eier, b1, luft, [], naboer, [], strekk)
    expect(skalert.vinkel).toBeCloseTo(vanlig.vinkel)
  })
})
