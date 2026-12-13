/**
 * Løypenivåene i norsk orientering — N1, N2, C, B og A — slik
 * løypeleggeren trenger dem: hvem løypa er for, hva som kjennetegner den, og
 * hva man bør passe på. Vist i `Nivaguide` («Løypenivåer» i Løyper).
 *
 * Teksten er en kort sammenfatning med egne ord av Norges
 * Orienteringsforbunds «Riktige løyper for barn, ungdom og nybegynnere i alle
 * aldre» (2022). Det fulle materiellet — nivåstigen, eksempler og øvelser —
 * står hos forbundet (`NOF_ARRANGØR_URL`), og guiden lenker dit.
 */

export const NOF_ARRANGØR_URL = 'https://www.orientering.no/page/arrangor'

export type Nivå = 'N1' | 'N2' | 'C' | 'B' | 'A'

export interface Nivåbeskrivelse {
  id: Nivå
  /** Fargen nivået har i terminlister og innbydelser. */
  farge: 'grønn' | 'blå' | 'rød' | 'svart'
  /** Hvem det er for, kort. */
  for: string
  /** Klassene som vanligvis løper nivået. */
  klasser: string
  /** Hva som kjennetegner en god løype på nivået. */
  kjennetegn: string[]
  /** Det løperne skal kunne. */
  løperenKan: string[]
  /** Tips til løypeleggeren. */
  tips: string[]
  /** Det som er annerledes i sprint. */
  sprint?: string[]
}

export const NIVÅER: Nivåbeskrivelse[] = [
  {
    id: 'N1',
    farge: 'grønn',
    for: 'Nybegynner, veldig lett',
    klasser: 'N1-åpen (alle aldre)',
    kjennetegn: [
      'Hele løypa følger sammenhengende, tydelige ledelinjer: vei, sti, bekk, gjerde. Lett å komme fram.',
      'Postene står på eller rett ved ledelinja, og i skiftet av ledelinje der skiftet ikke er tydelig i terrenget.',
      'Merk strekket der ledelinja ikke er tydelig og sammenhengende.',
    ],
    løperenKan: [
      'Ferdes i terrenget og forstå hva et kart er',
      'De vanligste karttegnene',
      'Holde kartet riktig vei etter det man ser rundt seg',
      'Tommelgrepet, og å følge ledelinjer',
    ],
    tips: [
      'N1-åpen skal ha sin egen N1-løype.',
      'Mange små barn løper med en voksen: ha ekstra kart på start til følget.',
    ],
  },
  {
    id: 'N2',
    farge: 'grønn',
    for: 'Nybegynner, lett',
    klasser: 'D/H 9-10, N2-åpen 9-16 og 17-',
    kjennetegn: [
      'Ledelinjene er fortsatt sammenhengende og tydelige.',
      'Noen poster kan stå 5–15 m fra ledelinja, men skal synes fra den.',
      'Ledelinja kan skiftes ved posten eller én til tre ganger mellom postene.',
      'Noen strekk kan ha en kutt på 100–150 m mellom ledelinjer for den som er trygg — men aldri som eneste vei.',
    ],
    løperenKan: [
      'Alt på N1',
      'Holde kartet riktig vei med nordpila i kompasset',
      'Ta korte avstikkere fra ledelinjene',
    ],
    tips: [
      'Alle strekk og alle poster i en N-løype skal være på N-nivå.',
    ],
  },
  {
    id: 'C',
    farge: 'blå',
    for: 'Avansert begynner, nokså lett',
    klasser: 'D/H 11-12, C-åpen 10-16 og 17-',
    kjennetegn: [
      'Løypa følger mest mulig ledelinjer: vei, sti, bekk, gjerde, tydelige myrkanter, jordekanter, steingjerder, hogstfelt.',
      'Ledelinjene trenger ikke henge sammen, men løperen skal fanges opp av en tydelig linje innen 200–300 m.',
      'Noen enkle vegvalgstrekk, med to–tre muligheter langs sammenhengende ledelinjer. Vegvalgene handler om lengde og om sti er bedre enn skog — ikke om grønne felt.',
      'Poster kan stå 100–150 m fra ledelinja, med en bred oppfanger foran, et sikkert siste holdepunkt (angrepspunkt) og en tydelig oppfanger bak (stor sti, jorde).',
      'Postdetaljen er tydelig. Toppen av en tydelig kolle går an.',
    ],
    løperenKan: [
      'Alt på N-nivå',
      'Enkle vegvalg, og å kutte mellom ledelinjer',
      'Ta ut og følge kompassretning over korte strekk',
      'Grov retning inntil 200–300 m mellom ledelinjer',
      'Høydekurver i grove trekk: kolle, opp og ned',
      'Holdepunkter, angrepspunkt og enkel avstandsbedømming',
    ],
    tips: [
      'Bare C-strekk krever mye konsentrasjon: ta med noen strekk og poster på N-nivå, men aldri noe vanskeligere enn C.',
    ],
    sprint: [
      'Minst ett opplagt vegvalg langs tydelige ledelinjer på hvert strekk.',
      'Løperne bør kjenne de vanligste sprinttegnene og postbeskrivelsen.',
    ],
  },
  {
    id: 'B',
    farge: 'rød',
    for: 'Den kompetente løperen, middels vanskelig',
    klasser: 'D/H 13-14, B-åpen 10-16 og 17-',
    kjennetegn: [
      'Fra ledelinjer til kurveorientering: korte finorienteringsstrekk (inntil 200 m) og grovorienteringsstrekk (inntil 500 m).',
      'Et sikkert siste holdepunkt med god inngang, og en sikker oppfanger 100–250 m bak posten (bekk, myrkant, sti, jorde, dype daler, høye koller).',
      'Vegvalgstrekk med to–tre muligheter, der ikke alle følger ledelinjer. Sikkerhet og løpbarhet teller i vegvalget.',
      'Posten står på en tydelig detalj.',
    ],
    løperenKan: [
      'Alt på N- og C-nivå',
      'Alle karttegn og hele postbeskrivelsen',
      'Løpbarhet, høydekurver og å orientere langs tydelige høyder',
      'Kompass og retningsløping på korte og lengre strekk',
      'Kort finorientering mot kurvedetaljer med sikker oppfanger',
      'Forenkle kartbildet, og grovorientere i et enkelt kurvebilde',
    ],
    tips: [
      'Ha også noen strekk og poster på C-nivå, men aldri noe vanskeligere enn B.',
      'Lettere løyper i de første vårløpene: mange 13-åringer løper B for første gang.',
      'Varier strekkene. Langdistanse bør ha minst ett langstrekk (under 600 m).',
    ],
    sprint: [
      'Løperne skal kunne bedømme lengde og trasé for inntil tre naturlige vegvalg.',
      'Løperne bør kunne alle sprinttegnene og postbeskrivelsen.',
    ],
  },
  {
    id: 'A',
    farge: 'svart',
    for: 'Erfaren løper',
    klasser: 'D/H 15- og eldre, A-åpen',
    kjennetegn: [
      'Kan være krevende orientering, uten tydelige detaljer på strekket eller nær posten.',
    ],
    løperenKan: ['Alle orienteringsteknikkene'],
    tips: [],
  },
]

/** Det som gjelder alle nivåene. */
export const FELLES_TIPS: string[] = [
  'Begynn i god tid, så det blir rom for befaring og justering. To løypeleggere, og minst én som har lagt løyper for nybegynnere, er best.',
  'Befar traseen: kart og terreng må stemme, særlig stiene.',
  'Gi løypa en lett start: et kort første strekk på et lettere nivå.',
  'Plasser postene så de synes, også i øyehøyde for de minste, og la skjermen vise hvor løperen skal videre.',
  'Ha poster du kan legge til eller ta bort, så nivået kan justeres.',
  'Legg ekstra lette løyper i vårløpene: da er det mange med lite erfaring.',
  'Start nær arenaen, og legg gjerne ut løypene på forhånd, så løperne kan se om nivået passer.',
]

/** Det som gjelder sprint på N-nivå. */
export const SPRINT_N: string[] = [
  'De samme prinsippene som i skogen: sammenhengende, tydelige ledelinjer og ett opplagt vegvalg fra post til post.',
  'Korte strekk og mange poster, eller merking. På åpne plasser kan postene stå så man ser fra post til post.',
  'Poster på vanlige ting: hjørnet av et hus, enden av et gjerde, et stort tre, et lekeapparat.',
  'Ingen poster ved forbudt område og ingen kunstige sperringer. Ta ekstra hensyn der barn skal over trafikkert vei.',
]

/** Om å legge løyper for parautøvere. */
export const PARA: string[] = [
  'Rullestol: flat løype på store stier eller vei. Gående med bevegelsesutfordringer og svaksynte: unngå skrenter, steinrøyser, hogstfelt og bratte stigninger, og tilby større målestokk.',
  'Utviklingshemmede: en enkel løype med mange poster, gjerne merkebånd mellom postene og bilder eller små oppgaver underveis.',
  'Hørselshemmede: løypa trenger ingen tilpasning, men skiltingen og startklokka må synes.',
]

const ETTER_ID = new Map(NIVÅER.map((n) => [n.id, n]))

export function nivå(id: Nivå): Nivåbeskrivelse {
  return ETTER_ID.get(id)!
}

/**
 * Nivået et navn peker på: «N1», «C-åpen», «D 11-12», «H13-14», «B» …
 *
 * Det første som kjennes igjen, gjelder. Brukes med nivået fra klasseplanen,
 * løypenavnet og klassene, i den rekkefølgen, så guiden åpner på nivået
 * løypa er lagt for. Ukjent gir `null`.
 */
export function nivåFra(tekster: (string | null | undefined)[]): Nivå | null {
  for (const t of tekster) {
    const n = nivåI(t ?? '')
    if (n) return n
  }
  return null
}

function nivåI(tekst: string): Nivå | null {
  const t = tekst.trim().toUpperCase()
  if (!t) return null
  // Selve nivået, alene eller foran «-åpen», «-løype» og liknende.
  const egen = /^(N1|N2|N|C|B|A)(?:$|[\s\-–/]|ÅPEN|LØYPE)/.exec(t)
  if (egen) return egen[1] === 'N' ? 'N1' : (egen[1] as Nivå)
  // En aldersklasse: D/H 9-10, H11-12, D 13-14, H15-16 …
  const alder = /^(?:D|H|DH|D\/H|K|M|G|J)\s*(\d{1,2})(?:\s*[-–]\s*\d{1,2})?(?:$|[\s\-–]|[A-Z])/.exec(t)
  if (alder) {
    const år = Number(alder[1])
    if (år <= 10) return 'N2'
    if (år <= 12) return 'C'
    if (år <= 14) return 'B'
    return 'A'
  }
  return null
}
