/**
 * Ferdige kartoppsett (arkmaler), og de brukeren har lagret selv.
 *
 * De ferdige er laget for å passe på alle ark: alt er forankret i hjørnet
 * eller kanten det står ved, så det samme oppsettet fungerer på A4 og A3,
 * stående og liggende. Malene med ramme og tittelfelt bygges av
 * klubbprofilen (`lib/klubbprofil.ts`): kortnavnet foran navnet, fargene i
 * ramma, merket og nordpila. Uten profil er ramma svart, og tittelfeltet
 * står uten bilder.
 */
import {
  OPPSETTFORMAT,
  OPPSETTVERSJON,
  lesKartoppsett,
  type Kartoppsett,
  type Oppsettobjekt,
} from './kartoppsett'
import type { Klubbprofil, Profilbilde } from './klubbprofil'
import { skråbåndmaler } from './arkmalSkrabaand'
import { hexTilFarge } from './layoutverktoy'

/** Det malene trenger fra profilen, med det som gjelder uten. */
interface Profilgrunnlag {
  /** «HOK», eller `null` uten profil. */
  kortnavn: string | null
  klubb: string | null
  /** Fargen i vinkelen øverst til høyre, og i den nederst til venstre. */
  første: string
  andre: string
  merke: Profilbilde | null
  nordpil: Profilbilde | null
}

function grunnlag(p: Klubbprofil | null): Profilgrunnlag {
  const [a, b] = p?.farger ?? []
  return {
    kortnavn: p?.kortnavn ?? null,
    klubb: p?.navn ?? null,
    første: a ? hexTilFarge(a) : 'black',
    andre: b ? hexTilFarge(b) : a ? hexTilFarge(a) : 'black',
    merke: p?.merke ?? null,
    nordpil: p?.nordpil ?? null,
  }
}

const tiendel = (v: number) => Math.round(v * 10) / 10

/** Et bilde fra profilen på arket, `bredde` mm bredt fra `x, y`. */
function profilbilde(b: Profilbilde, x: number, y: number, bredde: number, anker?: 'øverst-høyre'): Oppsettobjekt {
  return {
    art: 'bilde',
    ...(anker ? { anker } : {}),
    punkter: [{ x, y }, { x: x + bredde, y: y + tiendel(bredde * b.forhold) }],
    tekst: b.navn,
    bilde: { format: b.format, data: b.data },
  }
}

/**
 * Ramma: en vinkel rundt øvre høyre hjørne i den første fargen og en rundt
 * nedre venstre i den andre, med `luft` mm åpent der de møtes i de to andre
 * hjørnene.
 */
function profilramme(g: Profilgrunnlag, marg: number, luft: number, bredde: number): Oppsettobjekt[] {
  return [
    {
      art: 'linje',
      farge: g.første,
      linje: { slag: 'single', bredde },
      punkter: [
        { x: marg + luft, y: marg, anker: 'øverst-venstre' },
        { x: -marg, y: marg, anker: 'øverst-høyre' },
        { x: -marg, y: -marg - luft, anker: 'nederst-høyre' },
      ],
    },
    {
      art: 'linje',
      farge: g.andre,
      linje: { slag: 'single', bredde },
      punkter: [
        { x: marg, y: marg + luft, anker: 'øverst-venstre' },
        { x: marg, y: -marg, anker: 'nederst-venstre' },
        { x: -marg - luft, y: -marg, anker: 'nederst-høyre' },
      ],
    },
  ]
}

const oppsett = (navn: string, beskrivelse: string, objekter: Oppsettobjekt[]): Kartoppsett => ({
  format: OPPSETTFORMAT,
  versjon: OPPSETTVERSJON,
  navn,
  beskrivelse,
  objekter,
})

/** Løypenavn med lengde og målestokk, øverst til venstre. */
const tittel = (anker: 'øverst-venstre' | 'øverst-høyre' = 'øverst-venstre'): Oppsettobjekt[] => {
  const x0 = anker === 'øverst-venstre' ? 6 : -76
  return [
    {
      art: 'tekst',
      anker,
      punkter: [{ x: x0, y: 6 }, { x: x0 + 70, y: 14 }],
      tekst: '$(CourseName)',
      skrift: { høyde: 5, fet: true },
    },
    {
      art: 'tekst',
      anker,
      punkter: [{ x: x0, y: 15 }, { x: x0 + 70, y: 21 }],
      tekst: '$(CourseLength) km · $(PrintScale)',
      skrift: { høyde: 3 },
    },
  ]
}

const ramme = (marg: number, bredde = 0.5): Oppsettobjekt => ({
  art: 'ramme',
  punkter: [
    { x: marg, y: marg, anker: 'øverst-venstre' },
    { x: -marg, y: -marg, anker: 'nederst-høyre' },
  ],
  farge: 'black',
  linje: { slag: 'single', bredde },
})

/** Hvit marg rundt kartet: dekker alt utenfor et område med `marg` mm luft. */
const hvitMarg = (marg: number): Oppsettobjekt => ({
  art: 'whiteout',
  dekkUtenfor: true,
  punkter: [
    { x: marg, y: marg, anker: 'øverst-venstre' },
    { x: -marg, y: marg, anker: 'øverst-høyre' },
    { x: -marg, y: -marg, anker: 'nederst-høyre' },
    { x: marg, y: -marg, anker: 'nederst-venstre' },
  ],
})

/**
 * Tittelfeltmalen: hvit marg og ramme i klubbens farger, og et hvitt
 * tittelfelt øverst til venstre med klubbmerket, arrangementet og
 * løpsdatoen, kartopplysningene (kartnavn, målestokk, ekvidistanse, år og karteier) og
 * nordpila. Postbeskrivelsen står øverst til høyre, og nederst på arket står
 * ingenting. Løypenavn og lengde står i postbeskrivelsen og gjentas ikke.
 *
 * Alt er millimeter på arket og forankret i hjørnene, så det står likt i
 * 1:4 000 og 1:15 000. På A3 er tittelfeltet med merket, teksten og nordpila
 * 1,4 ganger større — samme forhold som mellom arkene — mens
 * postbeskrivelsen beholder 6 mm rader, som normen sier.
 */
function tittelfeltmal(g: Profilgrunnlag, papir: 'A4' | 'A3', liggende: boolean): Kartoppsett {
  const f = papir === 'A3' ? Math.SQRT2 : 1
  const kort = papir === 'A3' ? 297 : 210
  const lang = papir === 'A3' ? 420 : 297
  const m = (v: number) => Math.round(v * f * 10) / 10
  const logoB = m(20)
  const pilB = m(7)
  const pilH = g.nordpil ? tiendel(pilB * g.nordpil.forhold) : 0
  // Tittelfeltet: fra hjørnet av ramma, med 3 mm luft til innholdet.
  const feltB = m(116)
  const feltH = m(30)
  const pilX = 6 + feltB - 3 - pilB
  const pilY = Math.round((6 + (feltH - pilH) / 2) * 10) / 10
  const tekstX = g.merke ? 12 + logoB : 9
  const tekstSlutt = g.nordpil ? pilX - 2 : 6 + feltB - 3
  return {
    ...oppsett(
      `${g.kortnavn ? g.kortnavn : 'Ramme og tittelfelt'} ${papir} ${liggende ? 'liggende' : 'stående'}`,
      `${g.klubb ? `${g.klubb}: r` : 'R'}amme og tittelfelt med ${g.merke ? 'klubbmerke, ' : ''}arrangement, kartopplysninger${g.nordpil ? ' og nordpil' : ''}, og postbeskrivelse, for ${papir} ${liggende ? 'liggende' : 'stående'}.`,
      [
        hvitMarg(6),
        {
          art: 'whiteout',
          punkter: [{ x: 6, y: 6 }, { x: 6 + feltB, y: 6 }, { x: 6 + feltB, y: 6 + feltH }, { x: 6, y: 6 + feltH }],
        },
        ...profilramme(g, 6, m(8), m(1)),
        ...(g.merke ? [profilbilde(g.merke, 9, 9, logoB)] : []),
        // Løypenavn og lengde står i postbeskrivelsen, og trykkes ikke to ganger.
        {
          art: 'tekst',
          punkter: [{ x: tekstX, y: 9 }, { x: tekstSlutt, y: 9 + m(5.5) }],
          tekst: '$(EventTitle)',
          farge: 'black',
          skrift: { høyde: m(4), fet: true },
        },
        {
          // Løpsdatoen fra arrangementet, rett under tittelen.
          art: 'tekst',
          punkter: [{ x: tekstX, y: 9 + m(5.5) }, { x: tekstSlutt, y: 9 + m(9) }],
          tekst: '$(EventDate)',
          farge: 'black',
          skrift: { høyde: m(2.8) },
        },
        {
          // Kartnavn, målestokk og ekvidistanse, og «Utgitt 2018 av Heimby OK» — opplysningene
          // fra Kart → Kartopplysninger. Linjer uten innhold faller bort.
          art: 'tekst',
          punkter: [{ x: tekstX, y: 9 + m(9.5) }, { x: tekstSlutt, y: 3 + feltH }],
          tekst: '$(MapBlock)',
          farge: 'black',
          skrift: { høyde: m(2.6) },
        },
        ...(g.nordpil ? [profilbilde(g.nordpil, pilX, pilY, pilB)] : []),
        { art: 'beskrivelse', anker: 'øverst-høyre', punkter: [{ x: -57, y: 9 }], rute: 6 },
      ],
    ),
    ark: liggende ? { bredde: lang, høyde: kort } : { bredde: kort, høyde: lang },
  }
}

/**
 * Feltmalen, når flere løyper deler ett ark: smal hvit marg og
 * ramme i klubbens farger, postbeskrivelsen øverst til høyre og arrangement og målestokk på
 * en linje nederst. Tittelfeltet med merket er for bredt for et A6-felt
 * (105 mm). Løypenavnet står i postbeskrivelsen.
 *
 * Postbeskrivelsen har 6 mm rader, som normen sier: åtte ruter er 48 mm, og
 * får plass også i et A6-felt.
 */
const feltmal = (g: Profilgrunnlag): Kartoppsett =>
  oppsett(
    `${g.kortnavn ? `${g.kortnavn} felt` : 'Ramme for felt'} (flere løyper per ark)`,
    `${g.klubb ? `${g.klubb} f` : 'F'}or A5- og A6-felt: smal ramme${g.kortnavn ? ' i klubbens farger' : ''}, postbeskrivelse øverst til høyre og arrangement og målestokk nederst.`,
    [
      hvitMarg(4),
      ...profilramme(g, 4, 6, 0.7),
      { art: 'beskrivelse', anker: 'øverst-høyre', punkter: [{ x: -55, y: 7 }], rute: 6 },
      {
        art: 'tekst',
        anker: 'nederst-venstre',
        punkter: [{ x: 7, y: -11 }, { x: 80, y: -7 }],
        tekst: '$(EventTitle) · $(EventDate) · $(PrintScale)',
        farge: 'black',
        skrift: { høyde: 2.5 },
        hvitBunn: true,
      },
    ],
  )

/**
 * Kartbyttemalen, for to kart på ett ark — eller to løyper som
 * skal ha felles ramme og opplysninger. Ramma i klubbens farger, merket,
 * arrangementet, kartopplysningene og nordpila står én gang, i en stripe
 * øverst, uten løypenavn. Under står to kartvinduer side om side med et skille mellom, og
 * hvert har løypenavn og del og sin egen postbeskrivelse.
 *
 * Alt er forankret i hjørnene og midten av arket, så det samme oppsettet
 * passer på A4 og A3 liggende.
 */
const kartbyttemal = (g: Profilgrunnlag): Kartoppsett => {
  const stripe = 34
  const vinduTopp = stripe + 1
  const pilB = 7
  const pilH = g.nordpil ? tiendel(pilB * g.nordpil.forhold) : 0
  const tekstX = g.merke ? 33 : 9
  const svart = { slag: 'single' as const, bredde: 0.35 }
  return {
    ...oppsett(
      `${g.kortnavn ? `${g.kortnavn} kartbytte` : 'Kartbytte'} (to kart på ett ark)`,
      `${g.klubb ? `${g.klubb}: f` : 'F'}elles ramme, ${g.merke ? 'merke, ' : ''}kartopplysninger${g.nordpil ? ' og nordpil' : ''} øverst, og to kartvinduer side om side med hver sin postbeskrivelse. Velges i utskriften under «Løyper per ark».`,
      [
        ...profilramme(g, 6, 8, 1),
        {
          art: 'linje',
          farge: 'black',
          linje: svart,
          punkter: [
            { x: 6, y: stripe, anker: 'øverst-venstre' },
            { x: -6, y: stripe, anker: 'øverst-høyre' },
          ],
        },
        {
          art: 'linje',
          farge: 'black',
          linje: svart,
          punkter: [
            { x: 0, y: stripe, anker: 'øverst' },
            { x: 0, y: -6, anker: 'nederst' },
          ],
        },
        ...(g.merke ? [profilbilde(g.merke, 9, 8, 20)] : []),
        {
          art: 'tekst',
          punkter: [{ x: tekstX, y: 9 }, { x: 140, y: 14.5 }],
          tekst: '$(EventTitle)',
          farge: 'black',
          skrift: { høyde: 4, fet: true },
        },
        {
          art: 'tekst',
          punkter: [{ x: tekstX, y: 14.5 }, { x: 140, y: 18 }],
          tekst: '$(EventDate)',
          farge: 'black',
          skrift: { høyde: 2.8 },
        },
        {
          art: 'tekst',
          punkter: [{ x: tekstX, y: 18.5 }, { x: 140, y: 32 }],
          tekst: '$(MapBlock)',
          farge: 'black',
          skrift: { høyde: 2.6 },
        },
        // Ingen løypenavn i stripa: arket har to løyper eller deler, og
        // hvert vindu har sitt eget.
        ...(g.nordpil ? [profilbilde(g.nordpil, -9 - pilB, (stripe + 6 - pilH) / 2, pilB, 'øverst-høyre')] : []),
        // Første kart: løypenavn og del øverst til venstre, postbeskrivelsen
        // inntil skillet.
        {
          art: 'tekst',
          vindu: 1,
          punkter: [{ x: 9.5, y: vinduTopp + 2 }, { x: 80, y: vinduTopp + 8 }],
          tekst: '$(CourseName) · $(CoursePart)',
          skrift: { høyde: 3.5, fet: true },
          hvitBunn: true,
        },
        { art: 'beskrivelse', vindu: 1, anker: 'øverst', punkter: [{ x: -1.5 - 3 - 48, y: vinduTopp + 2 }], rute: 6 },
        // Andre kart: det samme, med postbeskrivelsen øverst til høyre.
        {
          art: 'tekst',
          vindu: 2,
          anker: 'øverst',
          punkter: [{ x: 4.5, y: vinduTopp + 2 }, { x: 75, y: vinduTopp + 8 }],
          tekst: '$(CourseName) · $(CoursePart)',
          skrift: { høyde: 3.5, fet: true },
          hvitBunn: true,
        },
        { art: 'beskrivelse', vindu: 2, anker: 'øverst-høyre', punkter: [{ x: -6.5 - 3 - 48, y: vinduTopp + 2 }], rute: 6 },
      ],
    ),
    vinduer: [
      { punkter: [{ x: 6.5, y: vinduTopp, anker: 'øverst-venstre' }, { x: -1.5, y: -6.5, anker: 'nederst' }] },
      { punkter: [{ x: 1.5, y: vinduTopp, anker: 'øverst' }, { x: -6.5, y: -6.5, anker: 'nederst-høyre' }] },
    ],
  }
}

/**
 * De ferdige arkmalene, med dem som bygges av klubbprofilen først. Uten
 * profil: svart ramme og tittelfelt uten bilder.
 */
export function standardoppsett(profil: Klubbprofil | null): Kartoppsett[] {
  const g = grunnlag(profil)
  return [
    ...skråbåndmaler(profil),
    tittelfeltmal(g, 'A4', false),
    tittelfeltmal(g, 'A4', true),
    tittelfeltmal(g, 'A3', false),
    tittelfeltmal(g, 'A3', true),
    feltmal(g),
    kartbyttemal(g),
    ...FASTE,
  ]
}

/** Malene som ikke har noe fra profilen. */
const FASTE: Kartoppsett[] = [
  oppsett('Postbeskrivelse øverst til venstre', 'Bare postbeskrivelsen, 6 mm rader, i hjørnet.', [
    { art: 'beskrivelse', punkter: [{ x: 6, y: 6 }], rute: 6 },
  ]),
  oppsett(
    'Tittel og postbeskrivelse',
    'Løypenavn, lengde og målestokk øverst til venstre, postbeskrivelsen øverst til høyre.',
    [
      ...tittel(),
      { art: 'beskrivelse', anker: 'øverst-høyre', punkter: [{ x: -54, y: 6 }], rute: 6 },
    ],
  ),
  oppsett(
    'Klassisk med ramme',
    'Hvit marg og svart ramme rundt kartet, tittel og postbeskrivelse innenfor.',
    [
      hvitMarg(8),
      ramme(8),
      ...tittel().map((o) => ({ ...o, punkter: o.punkter.map((p) => ({ ...p, x: p.x + 6, y: p.y + 6 })) })),
      { art: 'beskrivelse', anker: 'øverst-høyre', punkter: [{ x: -62, y: 12 }], rute: 6 },
    ],
  ),
  oppsett(
    'Sprint',
    'Smal hvit marg, tittel nederst til venstre og postbeskrivelsen i 7 mm rader øverst til venstre.',
    [
      hvitMarg(5),
      ramme(5, 0.35),
      { art: 'beskrivelse', punkter: [{ x: 8, y: 8 }], rute: 7 },
      {
        art: 'tekst',
        anker: 'nederst-venstre',
        punkter: [{ x: 8, y: -18 }, { x: 90, y: -11 }],
        tekst: '$(CourseName) · $(CourseLength) km',
        skrift: { høyde: 4.5, fet: true },
      },
      {
        art: 'tekst',
        anker: 'nederst-venstre',
        punkter: [{ x: 8, y: -11 }, { x: 90, y: -7 }],
        tekst: '$(EventTitle) · $(EventDate) · $(PrintScale)',
        skrift: { høyde: 2.5 },
      },
    ],
  ),
  oppsett(
    'Skolekart / nybegynner',
    'Stor tittel midt øverst og store ruter i postbeskrivelsen.',
    [
      {
        art: 'tekst',
        anker: 'øverst',
        punkter: [{ x: -60, y: 5 }, { x: 60, y: 15 }],
        tekst: '$(CourseName)',
        skrift: { høyde: 7, fet: true },
      },
      {
        art: 'whiteout',
        anker: 'øverst-venstre',
        punkter: [{ x: 4, y: 4 }, { x: 70, y: 4 }, { x: 70, y: 100 }, { x: 4, y: 100 }],
      },
      { art: 'beskrivelse', punkter: [{ x: 6, y: 6 }], rute: 8 },
    ],
  ),
]

// --- Mine oppsett -------------------------------------------------------------

const NØKKEL = 'kartoppsett.mine'

/** Oppsettene brukeren har lagret på denne enheten. */
export function mineOppsett(lager: Pick<Storage, 'getItem'> | undefined = trygtLager()): Kartoppsett[] {
  try {
    const rå = lager?.getItem(NØKKEL)
    if (!rå) return []
    const liste = JSON.parse(rå) as unknown[]
    return liste.flatMap((o) => {
      try {
        return [lesKartoppsett(JSON.stringify(o))]
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

/** Lagrer et oppsett. Har et annet samme navn, erstattes det. */
export function lagreMittOppsett(
  oppsett: Kartoppsett,
  lager: Pick<Storage, 'getItem' | 'setItem'> | undefined = trygtLager(),
): Kartoppsett[] {
  const liste = [...mineOppsett(lager).filter((o) => o.navn !== oppsett.navn), oppsett]
  lager?.setItem(NØKKEL, JSON.stringify(liste))
  return liste
}

export function slettMittOppsett(
  navn: string,
  lager: Pick<Storage, 'getItem' | 'setItem'> | undefined = trygtLager(),
): Kartoppsett[] {
  const liste = mineOppsett(lager).filter((o) => o.navn !== navn)
  lager?.setItem(NØKKEL, JSON.stringify(liste))
  return liste
}

function trygtLager(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}
