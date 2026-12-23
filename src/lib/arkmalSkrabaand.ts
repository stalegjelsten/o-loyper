/**
 * Arkmalene med skråbånd: en smal stripe i klubbfargen langs hele overkanten
 * viser hva som er opp. Under den står et hvitt felt med merket og
 * arrangementet, skrå bånd i klubbens farger, og et farget felt til høyre med
 * kartnavnet, året og målestokken. Nederst er en smal hvit fot med hvem som
 * har gitt ut og laget kartet, avsluttet med de samme båndene. Rundt kartet går
 * ei ramme i de to fargene. Løypenavnet er ikke med: det står i postbeskrivelsen.
 *
 * Fargene, merket og kortnavnet kommer fra klubbprofilen; uten den er båndene
 * svarte og grå. Teksten er satt i Noto Sans, som følger med appen. Alt er
 * millimeter på arket. På A3 er toppen og foten 1,4 ganger større, mens
 * postbeskrivelsen beholder 6 mm rader, som normen sier.
 */
import { OPPSETTFORMAT, OPPSETTVERSJON, type Anker, type Kartoppsett, type Oppsettobjekt, type Oppsettpunkt } from './kartoppsett'
import type { Klubbprofil, Profilbilde } from './klubbprofilformat'
import { hexTilFarge } from './layoutverktoy'
import { båndfarger, klubbnordpil } from './nordpil'
import { NOTO } from './trykk/skrifter'

/** Båndene heller 24° fra loddrett, mot høyre øverst. */
const HELLING = Math.tan((24 * Math.PI) / 180)
const HVIT = '0,0,0,0'
/** Bredden på postbeskrivelsen: åtte ruter på 6 mm. */
const BESKRIVELSE = 48

const rund = (v: number) => Math.round(v * 100) / 100

interface Stil {
  kortnavn: string | null
  klubb: string | null
  /** Det store feltet til høyre i toppen, og båndet ved siden av. */
  felt: string
  bånd: string
  merke: Profilbilde | null
  pil: Profilbilde
}

function stil(p: Klubbprofil | null): Stil {
  const { felt, bånd } = båndfarger(p)
  return {
    kortnavn: p?.kortnavn ?? null,
    klubb: p?.navn ?? null,
    felt: hexTilFarge(felt),
    bånd: hexTilFarge(bånd),
    merke: p?.merke ?? null,
    pil: klubbnordpil(p),
  }
}

/** Målene i toppen og foten, i millimeter. */
interface Mål {
  /** Hvit marg rundt arket. */
  marg: number
  topp: number
  /** Bredden på ramma rundt kartet. */
  ramme: number
  /** Stripen langs hele overkanten, som viser hva som er opp på kartet. */
  stripe: number
  /** Bredden på det fargede feltet, nederst. */
  felt: number
  bånd: number
  /** De hvite linjene mellom båndene. */
  glipe: number
  fot: number
  fotbredde: number
  /** Høyden på merket, som kan henge ned over kartet. */
  merke: number
  tittel: number
  under: number
}

const punkt = (x: number, y: number, anker: Anker): Oppsettpunkt => ({ x: rund(x), y: rund(y), anker })

/** Et skrått bånd fra `y` til `y + høyde`; `x` og `bredde` er nederst på båndet. */
function bånd(farge: string, anker: Anker, x: number, bredde: number, y: number, høyde: number): Oppsettobjekt {
  const d = høyde * HELLING
  return {
    art: 'flate',
    farge,
    anker,
    punkter: [
      { x: rund(x + d), y: rund(y) },
      { x: rund(x + bredde + d), y: rund(y) },
      { x: rund(x + bredde), y: rund(y + høyde) },
      { x: rund(x), y: rund(y + høyde) },
    ],
  }
}

function bilde(b: Profilbilde, x: number, y: number, høyde: number, anker: Anker): Oppsettobjekt {
  return {
    art: 'bilde',
    ...(anker === 'øverst-venstre' ? {} : { anker }),
    punkter: [{ x: rund(x), y: rund(y) }, { x: rund(x + høyde / b.forhold), y: rund(y + høyde) }],
    tekst: b.navn,
    bilde: { format: b.format, data: b.data },
  }
}

const tekst = (
  innhold: string,
  punkter: Oppsettpunkt[],
  høyde: number,
  valg: { fet?: boolean; farge?: string; juster?: 'midt' | 'slutt'; vindu?: number } = {},
): Oppsettobjekt => ({
  art: 'tekst',
  punkter,
  tekst: innhold,
  skrift: { navn: NOTO, fet: valg.fet ?? false, høyde: rund(høyde) },
  farge: valg.farge ?? 'black',
  krymp: true,
  ...(valg.juster ? { juster: valg.juster } : {}),
  ...(valg.vindu ? { vindu: valg.vindu } : {}),
})

/** Kartet: alt utenfor er hvitt, med toppen og den skrå foten skåret ut av hullet. */
function kartfelt(m: Mål): Oppsettobjekt {
  return {
    art: 'whiteout',
    dekkUtenfor: true,
    punkter: [
      punkt(m.marg, m.marg + m.topp, 'øverst-venstre'),
      punkt(-m.marg, m.marg + m.topp, 'øverst-høyre'),
      punkt(-m.marg, -m.marg, 'nederst-høyre'),
      punkt(m.marg + m.fotbredde, -m.marg, 'nederst-venstre'),
      punkt(m.marg + m.fotbredde + m.fot * HELLING, -m.marg - m.ramme - m.fot, 'nederst-venstre'),
      punkt(m.marg, -m.marg - m.ramme - m.fot, 'nederst-venstre'),
    ],
  }
}

/**
 * Ramma rundt kartet, i de to klubbfargene som i de andre malene: den første
 * fargen går videre fra feltet i toppen og ned høyre side, og den andre fra
 * merket ned venstre side og langs bunnen. De møtes ikke helt i hjørnet.
 * Overkanten er stripen.
 */
function ramme(s: Stil, m: Mål): Oppsettobjekt[] {
  const midt = m.marg + m.ramme / 2
  const luft = m.ramme * 2.5
  const linje = { slag: 'single' as const, bredde: m.ramme }
  return [
    {
      art: 'linje',
      farge: s.felt,
      linje,
      punkter: [punkt(-midt, m.marg + m.topp - m.ramme, 'øverst-høyre'), punkt(-midt, -m.marg - m.ramme - luft, 'nederst-høyre')],
    },
    {
      art: 'linje',
      farge: s.bånd,
      linje,
      punkter: [
        punkt(midt, s.merke ? m.marg + Math.max(m.topp, m.merke) + luft / 2 : m.marg + m.topp, 'øverst-venstre'),
        punkt(midt, -midt, 'nederst-venstre'),
        punkt(-m.marg, -midt, 'nederst-høyre'),
      ],
    },
  ]
}

/** Alle punktene følger den venstre kanten av feltet når bredden endres. */
const følger = (o: Oppsettobjekt): Oppsettobjekt => ({ ...o, toppfelt: o.punkter.map((_, i) => i) })

/**
 * Toppen: merket og arrangementet, nordpila, båndene og feltet med kartnavnet,
 * utgivelsesåret, målestokken og ekvidistansen. Bredden på feltet kan endres
 * på arket (`lib/toppfelt.ts`).
 */
function topp(s: Stil, m: Mål): Oppsettobjekt[] {
  const d = m.topp * HELLING
  // Det som står i toppen, står under stripen, med en hvit linje imellom.
  const y = m.marg + m.stripe
  const høyde = m.topp - m.stripe
  const kant = -(m.marg + m.felt)
  const pilH = høyde * 0.86
  const pilB = pilH / s.pil.forhold
  const båndX = kant - m.glipe - m.bånd
  const tynn = m.bånd * 0.22
  const tynnX = båndX - m.glipe - tynn
  const pilX = tynnX - m.topp * 0.14 - pilB
  const tekstX = s.merke ? m.marg + m.merke / s.merke.forhold + m.topp * 0.2 : m.marg + 1
  const tekstSlutt = pilX - m.topp * 0.15
  const linje = (øverst: number, nederst: number) => [
    punkt(tekstX, y + høyde * øverst, 'øverst-venstre'),
    punkt(tekstSlutt, y + høyde * nederst, 'øverst-høyre'),
  ]
  // Teksten i feltet begynner der skråkanten er på den høyden.
  const iFeltet = (inn: number, øverst: number, nederst: number) => [
    punkt(kant + d * inn, y + høyde * øverst, 'øverst-høyre'),
    punkt(-m.marg - m.topp * 0.16, y + høyde * nederst, 'øverst-høyre'),
  ]
  return [
    {
      art: 'flate',
      farge: s.felt,
      punkter: [
        punkt(m.marg, m.marg, 'øverst-venstre'),
        punkt(-m.marg, m.marg, 'øverst-høyre'),
        punkt(-m.marg, y, 'øverst-høyre'),
        punkt(m.marg, y, 'øverst-venstre'),
      ],
    },
    // Feltet går helt ut til kanten: loddrett til høyre, skrått til venstre.
    {
      art: 'flate',
      farge: s.felt,
      anker: 'øverst-høyre',
      punkter: [
        { x: rund(kant + d), y: m.marg },
        { x: -m.marg, y: m.marg },
        { x: -m.marg, y: rund(m.marg + m.topp) },
        { x: rund(kant), y: rund(m.marg + m.topp) },
      ],
      toppfelt: [0, 3],
    },
    følger(bånd(s.bånd, 'øverst-høyre', båndX, m.bånd, y + m.glipe, høyde - m.glipe)),
    følger(bånd(s.felt, 'øverst-høyre', tynnX, tynn, y + m.glipe, høyde - m.glipe)),
    ...(s.merke ? [bilde(s.merke, m.marg, m.marg, m.merke, 'øverst-venstre')] : []),
    følger(bilde(s.pil, pilX, y + (høyde - pilH) * 0.7, pilH, 'øverst-høyre')),
    { ...tekst('$(EventTitle)', linje(0.08, 0.6), m.tittel, { fet: true }), toppfelt: [1] },
    { ...tekst('$(EventDate)', linje(0.6, 0.94), m.under), toppfelt: [1] },
    {
      ...tekst('$(MapName)', iFeltet(0.85, 0.1, 0.58), m.tittel, { fet: true, farge: HVIT, juster: 'slutt' }),
      toppfelt: [0],
    },
    {
      ...tekst('$(MapPublished) · $(MapScale)', iFeltet(0.45, 0.6, 0.92), m.under, { fet: true, farge: HVIT, juster: 'slutt' }),
      toppfelt: [0],
    },
  ]
}

/** Foten: kartopplysningene, og båndene der kartet tar over. */
function fot(s: Stil, m: Mål): Oppsettobjekt[] {
  // Foten står på ramma.
  const y = -m.marg - m.ramme - m.fot
  const x = m.marg + m.fotbredde
  const b = m.fot * 0.42
  return [
    bånd(s.bånd, 'nederst-venstre', x, b, y, m.fot),
    bånd(HVIT, 'nederst-venstre', x + b, m.glipe * 0.7, y, m.fot),
    bånd(s.felt, 'nederst-venstre', x + b + m.glipe * 0.7, b, y, m.fot),
    tekst(
      '$(MapFooter)',
      [punkt(m.marg + m.ramme + 1, y + m.fot * 0.12, 'nederst-venstre'), punkt(x - 1, y + m.fot * 0.98, 'nederst-venstre')],
      m.under * 0.82,
    ),
  ]
}

const mal = (navn: string, beskrivelse: string, objekter: Oppsettobjekt[]): Kartoppsett => ({
  format: OPPSETTFORMAT,
  versjon: OPPSETTVERSJON,
  navn,
  beskrivelse,
  objekter,
})

function arkmal(s: Stil, papir: 'A4' | 'A3', liggende: boolean): Kartoppsett {
  const f = papir === 'A3' ? Math.SQRT2 : 1
  const kort = papir === 'A3' ? 297 : 210
  const lang = papir === 'A3' ? 420 : 297
  const bredde = liggende ? lang : kort
  const m: Mål = {
    marg: 5,
    topp: rund(19.5 * f),
    stripe: rund(2.4 * f),
    ramme: rund(0.8 * f),
    felt: rund(BESKRIVELSE * f + 0.8 * f),
    bånd: rund(9 * f),
    glipe: rund(1.2 * f),
    fot: rund(6.5 * f),
    fotbredde: rund((liggende ? 0.42 : 0.55) * bredde),
    merke: rund(25 * f),
    tittel: rund(5 * f),
    under: rund(2.7 * f),
  }
  const retning = liggende ? 'liggende' : 'stående'
  return {
    ...mal(
      `${s.kortnavn ? `${s.kortnavn} skråbånd` : 'Skråbånd'} ${papir} ${retning}`,
      `${s.klubb ? `${s.klubb}: t` : 'T'}opp med ${s.merke ? 'klubbmerke, ' : ''}arrangement, nordpil, kartnavn og målestokk med skrå bånd${s.kortnavn ? ' i klubbens farger' : ''}, utgiver nederst og postbeskrivelse til høyre, for ${papir} ${retning}.`,
      [
        kartfelt(m),
        ...ramme(s, m),
        ...topp(s, m),
        ...fot(s, m),
        { art: 'beskrivelse', anker: 'øverst-høyre', punkter: [{ x: rund(-m.marg - m.ramme - BESKRIVELSE), y: rund(m.marg + m.topp) }], rute: 6 },
      ],
    ),
    ark: { bredde, høyde: liggende ? kort : lang },
  }
}

/** Felt når flere løyper deler ark: lavere topp, og ingen fot. */
function feltmal(s: Stil): Kartoppsett {
  const m: Mål = {
    marg: 3, topp: 12, stripe: 1.5, ramme: 0.6, felt: 30, bånd: 4.5, glipe: 0.8, fot: 0, fotbredde: 0, merke: 15.5, tittel: 3.2, under: 2,
  }
  return mal(
    `${s.kortnavn ? `${s.kortnavn} skråbånd` : 'Skråbånd'} felt (flere løyper per ark)`,
    `${s.klubb ? `${s.klubb} f` : 'F'}or A5- og A6-felt: lav topp med skrå bånd, kartnavn og målestokk, og postbeskrivelse til høyre.`,
    [
      {
        art: 'whiteout',
        dekkUtenfor: true,
        punkter: [
          punkt(m.marg, m.marg + m.topp, 'øverst-venstre'),
          punkt(-m.marg, m.marg + m.topp, 'øverst-høyre'),
          punkt(-m.marg, -m.marg, 'nederst-høyre'),
          punkt(m.marg, -m.marg, 'nederst-venstre'),
        ],
      },
      ...ramme(s, m),
      ...topp(s, m),
      { art: 'beskrivelse', anker: 'øverst-høyre', punkter: [{ x: rund(-m.marg - m.ramme - BESKRIVELSE), y: m.marg + m.topp }], rute: 6 },
    ],
  )
}

/**
 * To kart på ett ark, med felles topp og fot og løypenavnet i hvert vindu.
 * Merket holder seg i toppen, siden vinduene tegnes over den, og båndene
 * i foten står helt til høyre.
 */
function kartbyttemal(s: Stil): Kartoppsett {
  const m: Mål = {
    marg: 5, topp: 19.5, stripe: 2.4, ramme: 0.8, felt: 48.8, bånd: 9, glipe: 1.2, fot: 6.5, fotbredde: 277, merke: 18.5, tittel: 5, under: 2.7,
  }
  const y = m.marg + m.topp
  const bunn = rund(-m.marg - m.ramme - m.fot - 1)
  // Navnet på løypa eller delen står i et skrått felt øverst i vinduet.
  const etikett = (vindu: number, anker: Anker, x: number): Oppsettobjekt[] => {
    const h = 7
    const b = 46
    const d = h * HELLING
    return [
      {
        art: 'flate',
        farge: s.bånd,
        vindu,
        anker,
        punkter: [{ x, y }, { x: rund(x + b + d), y }, { x: x + b, y: y + h }, { x, y: y + h }],
      },
      tekst(
        '$(CourseName) · $(CoursePart)',
        [{ x: x + 2, y: y + 1 }, { x: x + b - 1, y: y + h - 1 }].map((p) => ({ ...p, anker })),
        3,
        { fet: true, farge: HVIT, vindu },
      ),
    ]
  }
  return {
    ...mal(
      `${s.kortnavn ? `${s.kortnavn} skråbånd` : 'Skråbånd'} kartbytte (to kart på ett ark)`,
      `${s.klubb ? `${s.klubb}: f` : 'F'}elles topp med skrå bånd og kartopplysninger nederst, og to kartvinduer side om side med hver sin postbeskrivelse. Velges i utskriften under «Løyper per ark».`,
      [
        ...ramme(s, m),
        ...topp(s, m),
        ...fot(s, m),
        ...etikett(1, 'øverst-venstre', m.marg + m.ramme),
        { art: 'beskrivelse', vindu: 1, anker: 'øverst', punkter: [{ x: -1 - BESKRIVELSE, y }], rute: 6 },
        ...etikett(2, 'øverst', 1),
        { art: 'beskrivelse', vindu: 2, anker: 'øverst-høyre', punkter: [{ x: rund(-m.marg - m.ramme - BESKRIVELSE), y }], rute: 6 },
      ],
    ),
    vinduer: [
      { punkter: [punkt(m.marg + m.ramme, y, 'øverst-venstre'), punkt(-1, bunn, 'nederst')] },
      { punkter: [punkt(1, y, 'øverst'), punkt(-m.marg - m.ramme, bunn, 'nederst-høyre')] },
    ],
  }
}

export function skråbåndmaler(profil: Klubbprofil | null): Kartoppsett[] {
  const s = stil(profil)
  return [
    arkmal(s, 'A4', false),
    arkmal(s, 'A4', true),
    arkmal(s, 'A3', false),
    arkmal(s, 'A3', true),
    feltmal(s),
    kartbyttemal(s),
  ]
}
