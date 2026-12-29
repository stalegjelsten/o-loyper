/**
 * Mål fra kartnormen for løypepåtrykk (ISOM og ISSprOM fra IOF).
 *
 * Alle mål er i millimeter slik normen oppgir dem, og normen oppgir dem ved sin
 * egen målestokk: 1:15 000 for ISOM, 1:4 000 for sprintnormen ISSprOM. Det er den detaljen som gjør at et påtrykk ser riktig ut: skal
 * kartet skrives ut i en større målestokk, forstørres symbolene med samme
 * faktor som kartet, slik at postringen fortsatt dekker de samme 75 metrene
 * med terreng (24 meter i sprint). En ring som følger kartfilas målestokk i stedet, blir for liten
 * på et 1:10 000-kart — og gir løperen inntrykk av at posten er mer nøyaktig
 * plassert enn den er.
 */

/**
 * Kartnormen påtrykket følger.
 *
 * `isom` er ISOM 2017-2, for skog- og terrengkart. `issprom` er ISSprOM 2019-2,
 * for sprintkart. De to oppgir målene ved hver sin målestokk — 1:15 000 og
 * 1:4 000 — og sprintnormen har større ringer, start og mål.
 */
export type Kartnorm = 'isom' | 'issprom'

/** Målene til én kartnorm, i millimeter ved normens egen målestokk. */
export interface Normmål {
  norm: Kartnorm
  /** Målestokken normen oppgir alle mål ved. */
  målestokk: number
  /** Postring (703), diameter. */
  postring: number
  /** Start (701), sida i den likesidede trekanten. */
  start: number
  /** Mål (706), de to sirklenes diameter. */
  målIndre: number
  målYtre: number
  /** Grense for forbudt område (708), strekbredde. */
  grense: number
  /** Strekbredden i ringer, strekk, start og mål. */
  strek: number
  /** Sifrenes høyde i postnummeret (704). */
  nummer: number
  /**
   * Hvor mye postsymbolene er skalert fra normen — start, mål, kartutdeling og
   * kryssingspunkt. 1 med normens størrelser, se `Symbolstørrelser`.
   */
  symbolskala: number
  /** Postnummeret (704) skal stå i øvre lilla, over kartets streker. */
  nummerØverst: boolean
  /** Normens navn, slik det står i dokumentet. */
  navn: string
}

/** ISOM 2017-2, med rettelsene til og med 2022. */
export const ISOM: Normmål = {
  norm: 'isom',
  målestokk: 15000,
  postring: 5.0,
  start: 6.0,
  målIndre: 4.0,
  målYtre: 6.0,
  grense: 0.7,
  strek: 0.35,
  nummer: 4.0,
  symbolskala: 1,
  nummerØverst: true,
  navn: 'ISOM 2017-2',
}

/** ISSprOM 2019-2, med rettelsene til og med 2022. */
export const ISSPROM: Normmål = {
  norm: 'issprom',
  målestokk: 4000,
  postring: 6.0,
  start: 7.0,
  målIndre: 5.0,
  målYtre: 7.0,
  grense: 1.0,
  strek: 0.35,
  nummer: 4.0,
  symbolskala: 1,
  nummerØverst: true,
  navn: 'ISSprOM 2019-2',
}

/**
 * Normen et kart følger, når ingen fil sier det.
 *
 * Sprintkart tegnes i 1:4 000 (eller 1:3 000), skogkart i 1:15 000 eller
 * 1:10 000. En kartfil i 1:5 000 eller større er derfor et sprintkart.
 */
export function normForMålestokk(kartmålestokk: number): Kartnorm {
  return kartmålestokk > 0 && kartmålestokk <= 5000 ? 'issprom' : 'isom'
}

/**
 * Normen løypefila oppgir, når den kan stemme med kartet — ellers `undefined`,
 * så kartets målestokk avgjør (`normForMålestokk`).
 *
 * En fil som sier ISOM om et kart i 1:5 000 eller større, tas ikke på ordet.
 * Purple Pen har ikke den gamle sprintnormen ISSOM 2007, så et sprintkart
 * etter den står gjerne som «2000» eller «2017», og tomme filer appen selv
 * har laget, sto som «2017» før kartet var lest. ISOM-målene gjelder ved
 * 1:15 000, og på et sprintkart i 1:4 000 ble ringen og starttrekanten
 * forstørret nesten fire ganger.
 */
export function filnorm(kartnorm: Kartnorm | undefined, kartmålestokk: number): Kartnorm | undefined {
  if (kartnorm === 'isom' && normForMålestokk(kartmålestokk) === 'issprom') return undefined
  return kartnorm
}

/**
 * Egne størrelser på påtrykket, som forhold til normens — 1 er normens mål.
 *
 * Slik gjør Purple Pen det: «Bruk IOF-standardstørrelser» kan slås av, og så
 * skrives postringens ytre diameter, strekbredden og nummerhøyden inn i
 * millimeter. Fila lagrer dem som forhold (`control-circle-size-ratio`,
 * `line-width-ratio` og `number-size-ratio`), og det gjør appen også, så de
 * følger normen og målestokken på samme måte som normens egne mål.
 */
export interface Symbolstørrelser {
  /** Postringens ytre diameter, og resten av postsymbolene med den. */
  ring: number
  /** Strekbredden. */
  strek: number
  /** Nummerhøyden. */
  nummer: number
}

/** Normens egne størrelser. */
export const NORMENS_STØRRELSER: Symbolstørrelser = { ring: 1, strek: 1, nummer: 1 }

/** Om størrelsene er normens egne. */
export function erNormensStørrelser(s: Symbolstørrelser | undefined): boolean {
  return !s || (s.ring === 1 && s.strek === 1 && s.nummer === 1)
}

/** Målene for normen påtrykket følger, med egne størrelser regnet inn. */
export function normmål(
  p: Pick<Paatrykk, 'kartmålestokk' | 'norm' | 'størrelser'> | Kartnorm,
): Normmål {
  const navn = typeof p === 'string' ? p : (p.norm ?? normForMålestokk(p.kartmålestokk))
  const norm = navn === 'issprom' ? ISSPROM : ISOM
  const s = typeof p === 'string' ? undefined : p.størrelser
  if (erNormensStørrelser(s)) return norm
  const { ring, strek, nummer } = s!
  const bredde = norm.strek * strek
  return {
    ...norm,
    // Forholdet gjelder ringens ytre diameter, som i Purple Pen; normen oppgir
    // diameteren midt i streken.
    postring: (norm.postring + norm.strek) * ring - bredde,
    start: norm.start * ring,
    målIndre: norm.målIndre * ring,
    målYtre: norm.målYtre * ring,
    grense: norm.grense * strek,
    strek: bredde,
    nummer: norm.nummer * nummer,
    symbolskala: ring,
  }
}

/** Postringens ytre diameter, ytterkant til ytterkant, slik Purple Pen oppgir den. */
export function postringYtreMm(norm: Normmål): number {
  return norm.postring + norm.strek
}

/**
 * Merket del av strekket tegnes stiplet: 2,0 mm strek og 0,5 mm mellomrom, i
 * samme tykkelse som forbindelseslinja ellers. Mønsteret er det som skiller et
 * merket strekk fra et fritt veivalg, så forholdet mellom strek og mellomrom
 * må holdes uansett hvor langt inn man har zoomet.
 */
export const MERKET_STREK_MM = 2.0
export const MERKET_MELLOMROM_MM = 0.5

/**
 * Luft mellom forbindelseslinja og ringen, fra ytterkanten av ringens strek.
 *
 * Normen sier at det bør være luft der (705), så detaljene rett ved posten
 * synes, men oppgir ikke hvor mye.
 */
export const LUFT_VED_RING_MM = 0.3

/**
 * Kuttet på hver side der et strekk krysser et strekk løypa har gått før.
 *
 * Normen sier ingenting om krysninger. Purple Pen kutter det seneste strekket
 * automatisk, 1,75 mm på hver side ved rett vinkel (halvparten av standardens
 * «automatic leg gap size» på 3,5 mm), og løypeleggerne kjenner det bildet.
 */
export const KRYSSKUTT_MM = 1.75

/**
 * Hvordan symbolene skal måles opp.
 *
 * `forstørret` følger normen: målene forstørres fra normens målestokk opp til
 * utskriftsmålestokken, og symbolet dekker like mye terreng uansett målestokk.
 * Dette er det OCAD og Purple Pen gjør når de er satt opp etter normen.
 *
 * `utskrift` holder normmålet fast på papiret i stedet. Noen løypeleggere gjør
 * det bevisst — en ring på 5 mm på en 1:7 500-utskrift dekker bare 37,5 meter,
 * og skjuler mindre av terrenget rundt posten.
 *
 * `kart` følger kartfila: normmålet gjelder i kartets egen målestokk, og
 * forstørres bare så mye som kartet selv forstørres på utskriften. Et kart i
 * 1:5 000 får ringer i normens størrelse, ikke i størrelsen målestokken ville
 * gitt. Purple Pen kaller det «relativt til kartet».
 */
export type PaatrykkModus = 'forstørret' | 'utskrift' | 'kart'

/** Alt appen trenger for å måle opp løypepåtrykket. */
export interface Paatrykk {
  /** Kartfilas egen målestokk, som appens millimeterkoordinater hører til. */
  kartmålestokk: number
  /** Målestokken kartet er tenkt skrevet ut i. */
  utskriftsmålestokk: number
  /**
   * Målestokken størrelsen på symbolene regnes av, når den er en annen enn
   * målestokken kartet tegnes i: i et innfelt kart er ringene like store på
   * arket som i kartet rundt, se `lib/innfelt.ts`.
   */
  symbolmålestokk?: number
  modus: PaatrykkModus
  /** Kartnormen påtrykket følger. Uten den avgjør kartets målestokk, se `normForMålestokk`. */
  norm?: Kartnorm
  /** Egne størrelser på påtrykket. Uten dem gjelder normens. */
  størrelser?: Symbolstørrelser
  /**
   * Luft mellom forbindelseslinja og postringen, i normens millimeter fra
   * ytterkanten av ringens strek. Uten den gjelder `LUFT_VED_RING_MM`.
   */
  strekluft?: number
  /**
   * Hvitt omriss rundt postnumrene, i normens millimeter: hvor langt det
   * hvite når ut fra kanten av sifrene. Uten det (eller 0) har numrene
   * ikke omriss på utskriften, se `nummeromriss`.
   */
  nummeromriss?: number
  /**
   * Egne innstillinger for enkeltløyper, etter løypas id. De går foran det
   * som gjelder alle løyper, se `forLøype`.
   */
  perLøype?: Record<string, PaatrykkLøype>
}

/**
 * Det en enkelt løype kan ha for seg selv i påtrykket.
 *
 * Målestokken er ikke med: den har allerede sitt hjem i løypeskjemaet
 * (`Course.utskrift.målestokk`). Med ulike målestokker er det nettopp
 * strekbredden og ringene man vil kunne justere løype for løype.
 */
export interface PaatrykkLøype {
  modus?: PaatrykkModus
  norm?: Kartnorm
  størrelser?: Symbolstørrelser
  strekluft?: number
  nummeromriss?: number
}

/** Om løypa har noe eget i påtrykket. */
export function harEgetPaatrykk(p: Pick<Paatrykk, 'perLøype'>, løypeId: string | null | undefined): boolean {
  const egen = løypeId ? p.perLøype?.[løypeId] : undefined
  return Boolean(egen && Object.values(egen).some((v) => v !== undefined))
}

/**
 * Påtrykket slik det gjelder for én løype: det felles, med løypas egne
 * innstillinger lagt over. Uten løype, eller uten egne innstillinger,
 * kommer det felles tilbake uendret.
 */
export function forLøype(p: Paatrykk, løypeId: string | null | undefined): Paatrykk {
  const egen = løypeId ? p.perLøype?.[løypeId] : undefined
  if (!egen) return p
  return {
    ...p,
    ...(egen.modus ? { modus: egen.modus } : {}),
    ...(egen.norm ? { norm: egen.norm } : {}),
    ...(egen.størrelser ? { størrelser: egen.størrelser } : {}),
    ...(egen.strekluft !== undefined ? { strekluft: egen.strekluft } : {}),
    ...(egen.nummeromriss !== undefined ? { nummeromriss: egen.nummeromriss } : {}),
  }
}

/**
 * Omrisset et nytt hvitt omriss får, i normens millimeter. Tynt nok til at
 * tallet ikke tar mer av kartet enn det må, tykt nok til å skille sifrene
 * fra svarte og brune streker under dem.
 */
export const NUMMEROMRISS_MM = 0.25

/** Hvor langt det hvite omrisset rundt postnumrene når ut, i normens mm. 0 uten omriss. */
export function nummeromriss(p: Paatrykk): number {
  return p.nummeromriss && p.nummeromriss > 0 ? p.nummeromriss : 0
}

/** Lufta mellom strek og ring som gjelder for påtrykket. */
export function strekluft(p: Paatrykk): number {
  return p.strekluft ?? LUFT_VED_RING_MM
}

/** Faktoren normmålene forstørres med. */
export function forstørrelse(p: Paatrykk): number {
  if (p.modus === 'utskrift') return 1
  const målestokk = p.symbolmålestokk ?? p.utskriftsmålestokk
  if (p.modus === 'kart') return p.kartmålestokk / målestokk
  return normmål(p).målestokk / målestokk
}

/** Normmålet slik det kommer ut på papiret, i millimeter. */
export function mmPåUtskrift(normMm: number, p: Paatrykk): number {
  return normMm * forstørrelse(p)
}

/** Hvor mange meter terreng normmålet dekker. */
export function meterITerreng(normMm: number, p: Paatrykk): number {
  return mmTilMeter(mmPåUtskrift(normMm, p), p.utskriftsmålestokk)
}

/**
 * Normmålet uttrykt i kartfilas millimeter — rommet postene ligger i.
 *
 * Brukes til geometri som regnes i kartkoordinater, som å kutte strekkene der
 * de møter postringen.
 */
export function kartMm(normMm: number, p: Paatrykk): number {
  return (meterITerreng(normMm, p) * 1000) / p.kartmålestokk
}

/**
 * Meter per piksel ved et gitt zoomnivå.
 *
 * MapLibre regner verden som 512 piksler bred ved zoom 0, ikke 256 som den
 * eldre flisekonvensjonen. Blandes de to, blir alt som måles opp fra kartet
 * dobbelt så lite som det skal være — og det er nettopp postringene som er
 * lette å bomme på, siden de er de eneste symbolene appen tegner selv.
 *
 * Kartet tegnes rundt en fast breddegrad, så vi kan regne dette uten å slå
 * opp posisjonen for hver ramme.
 */
const EKVATOR_M = 40075016.686
const MAPLIBRE_FLISEBREDDE = 512
const EKVATOR_M_PER_PIKSEL = EKVATOR_M / MAPLIBRE_FLISEBREDDE
const SYNTH_LAT0 = 58.15

export function meterPerPiksel(zoom: number): number {
  return (
    (EKVATOR_M_PER_PIKSEL * Math.cos((SYNTH_LAT0 * Math.PI) / 180)) /
    2 ** zoom
  )
}

/** Millimeter på kartet -> meter i terrenget. */
export function mmTilMeter(mm: number, mapScale: number): number {
  return (mm * mapScale) / 1000
}

/** Millimeter på kartet -> piksler på skjermen ved gitt zoom. */
export function mmTilPiksler(
  mm: number,
  mapScale: number,
  zoom: number,
): number {
  return mmTilMeter(mm, mapScale) / meterPerPiksel(zoom)
}

/** Normmål -> piksler på skjermen ved gitt zoom. */
export function normMmTilPiksler(
  normMm: number,
  p: Paatrykk,
  zoom: number,
): number {
  return meterITerreng(normMm, p) / meterPerPiksel(zoom)
}

/**
 * MapLibre-uttrykk for en linjebredde som følger kartet.
 *
 * Bredden dobles for hvert zoomnivå, slik at streken holder samme tykkelse i
 * forhold til terrenget — det er sånn påtrykket oppfører seg på papir.
 */
export function normMmSomLinjebredde(
  normMm: number,
  p: Paatrykk,
): ['interpolate', ['exponential', number], ['zoom'], number, number, number, number] {
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    10,
    normMmTilPiksler(normMm, p, 10),
    22,
    normMmTilPiksler(normMm, p, 22),
  ]
}

/** Målestokkene løypeleggere flest skriver ut i. */
export const VANLIGE_MALESTOKKER = [15000, 10000, 7500, 5000, 4000, 3000]

/**
 * «1:7 500», med hardt mellomrom slik at tallet ikke brytes over to linjer.
 *
 * Tusenskilletegnet settes for hånd framfor gjennom `toLocaleString`: hvilket
 * mellomrom nb-NO gir varierer mellom nettlesere og Node-versjoner, og et
 * smalt hardt mellomrom er vanskelig å få øye på når det først smyger seg inn.
 */
export function målestokkTekst(scale: number): string {
  const tall = String(Math.round(scale)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `1:${tall}`
}
