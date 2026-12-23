import type { Kartinfo } from './kartinfo'
import type { Grunneier } from './grunneiere'

/**
 * Kartarkivet: bakgrunnskart verten har lagt ut på tjenesten, så et nytt løp
 * kan starte med et av dem framfor en fil fra disken.
 *
 * Felles for appen og serveren (`server/src/kartarkiv.ts`). Hvert kart har en
 * synlighet: `admin` er bare for administratorene på tjenesten — slik er et
 * nytt kart til verten sier noe annet — og `alle` er for alle som er logget
 * inn (ikke gjester). `privat` er bare for den ene administratoren som satte
 * det (`privatFor`): et kart hen vil ha for seg selv, som de andre
 * administratorene verken ser eller kan endre. Arkivet styres av en
 * administrator, som brukerne.
 *
 * Kartene i arkivet skal være georeferert: omrisset (`omriss`) regnes av
 * georefereringen i fila når kartet legges inn (`lib/kartarkivOmriss.ts`), og
 * tegnes i oversiktskartet. Et kart uten georeferering, eller med et omriss
 * som ikke kan stemme (`omrissTvil`), tas ikke inn, og et kart uten omriss
 * kan ikke deles med andre før fila er byttet med en som er georeferert.
 */

export type Kartsynlighet = 'privat' | 'admin' | 'alle'

export const KARTSYNLIGHETER: { verdi: Kartsynlighet; navn: string }[] = [
  { verdi: 'privat', navn: 'Bare meg' },
  { verdi: 'admin', navn: 'Bare administratorer' },
  { verdi: 'alle', navn: 'Alle med tilgang til kartarkivet' },
]

/** En som har fått et kart i kartarkivet. */
export interface Kartmottaker {
  brukerId: string
  navn: string
}

/** Et treff når man søker etter noen å gi et kart: en bruker, eller et medlem som ikke har logget inn. */
export type Mottakertreff = { navn: string } & (
  | { brukerId: string; eksternId?: undefined }
  | { eksternId: string; brukerId?: undefined }
)

export interface Arkivkart {
  id: string
  /** Navnet i lista, som «Kolsås 2024». */
  navn: string
  /** Filnavnet kartet får i løpet, med etternavnet (.ocd, .omap, .png …). */
  filnavn: string
  beskrivelse: string
  /** Bytes. */
  størrelse: number
  synlig: Kartsynlighet
  /**
   * Bruker-id-en til den ene som ser kartet når det er `privat`, ellers `null`.
   * Den som setter kartet til privat, blir den.
   */
  privatFor: string | null
  /**
   * Navnet til den kartet er privat for. Serveren fyller det inn bare for en
   * superadministrator i superadmin-modus, som ser andres private kart.
   */
  privatForNavn?: string
  /**
   * Bruker-id-ene til dem som har fått akkurat dette kartet, uansett `synlig`
   * og uten at de trenger kartarkivet. Bare på serveren: appen får
   * `mottakere`, `deltMedMeg` og `bareSe` i stedet.
   */
  deltMed?: string[]
  /** De som har fått kartet, med navn. Bare til den som styrer det (`kanStyreKart`). */
  mottakere?: Kartmottaker[]
  /** Kartet er gitt til den som spør. */
  deltMedMeg?: true
  /**
   * En administrator som har fått et annet privat kart, ser og bruker det, men
   * kan ikke endre det.
   */
  bareSe?: true
  /** Millisekunder. */
  lagtTil: number
  /** Navnet til den som la det ut. */
  lagtTilAv: string | null
  /** Kartopplysningene, som følger med inn i løpet som lages av kartet. */
  kartinfo: Kartinfo | null
  /** Hjørnene til kartet i terrenget, `[lon, lat]`, eller `null` når det ikke er kjent. */
  omriss: Omriss | null
  /**
   * Id-en til det større kartet i arkivet dette er et utsnitt av, eller `null`.
   * Fila er en egen fil; dette sier bare hvor den hører hjemme.
   */
  utsnittAv: string | null
  /**
   * Kartet eies av en annen klubb enn vår (karteieren). Slike kart står bare
   * framme bak «Andre klubbers kart» (`components/AndreKlubber.tsx`).
   */
  annenEier: boolean
  /**
   * Klubben har en bruksavtale med eieren som lar oss bruke kartet, kanskje
   * under visse vilkår (de står i `merknader`). Gjelder bare når `annenEier`.
   */
  bruksavtale: boolean
  /** Fritekst om kartet: avtalen, kontaktperson, hva som er nytt … */
  merknader: string
  /** Normen kartet er tegnet etter, lest av fila eller valgt, eller `null` når den ikke er kjent. */
  norm: Arkivnorm | null
  /** Hvilken norm, når `norm` er `annet`: «Skolekart», «ISOM 1990» … */
  normAnnet: string
  /** Målestokken kartet er tegnet i, fra fila (4000 for 1:4 000), eller `null`. */
  målestokk: number | null
  /**
   * Eiendommene kartet dekker, og hvem som eier dem (`lib/grunneiere.ts`).
   * Tom når de ikke er hentet.
   */
  grunneiere: Grunneier[]
  /**
   * Klubbens fargeoppsett som er anbefalt for kartet (id-er, se
   * `lib/klubbfarger.ts`). Står på oppsettene på serveren, og settes på
   * kartet når lista gis ut.
   */
  fargeoppsett?: string[]
}

/**
 * Karteieren til et kart en annen klubb eier (`annenEier`), til å skrive
 * under navnet i oversiktskartet, velgeren og kortene på startsida; «Annen
 * klubb» når eieren ikke er fylt inn, og `null` for klubbens egne kart.
 */
export function annenKlubb(k: Pick<Arkivkart, 'annenEier' | 'kartinfo'>): string | null {
  if (!k.annenEier) return null
  return k.kartinfo?.karteier?.trim() || 'Annen klubb'
}

/** Navnet på klubben selv, fra klubbprofilen: det fulle navnet, ellers kortnavnet. */
export function egetKlubbnavn(
  profil: { navn: string | null; kortnavn: string } | null | undefined,
): string | null {
  return profil?.navn?.trim() || profil?.kortnavn?.trim() || null
}

/** Et klubbnavn til å sammenligne: små bokstaver, «orienteringsklubb» som «ok» og så videre. */
function klubbnøkkel(navn: string): string {
  return navn
    .toLocaleLowerCase('nb')
    .replace(/[.,]/g, ' ')
    .replace(/\borienteringsklubb\b/g, 'ok')
    .replace(/\borienteringslag\b/g, 'ol')
    .replace(/\bidrettslag\b/g, 'il')
    .replace(/\bidrettsklubb\b/g, 'ik')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Om karteieren er klubben selv (det fulle navnet eller kortnavnet i
 * klubbprofilen), eller `null` når det ikke kan sies: uten karteier eller
 * uten profil. Skjemaet i kartarkivet krysser av for «annen klubb» av det.
 */
export function erEgenKlubb(
  karteier: string | null | undefined,
  profil: { navn: string | null; kortnavn: string } | null | undefined,
): boolean | null {
  const eier = karteier ? klubbnøkkel(karteier) : ''
  if (!eier || !profil) return null
  const egne = [profil.navn, profil.kortnavn].filter((n): n is string => !!n?.trim()).map(klubbnøkkel)
  if (egne.length === 0) return null
  return egne.includes(eier)
}

/**
 * Hva slags kart det er, til fargen i oversiktskartet og filteret. Normene
 * hører til hvert sitt slag (`ARKIVNORMER`); et kart uten norm regnes ut av
 * målestokken (`kartslag`).
 */
export type Kartslag = 'skog' | 'sprint' | 'annet'

/**
 * Fargene skal synes på Kartverkets topografiske kart, som er grønt nesten
 * overalt i Norge: derfor ikke grønt for skog.
 */
export const KARTSLAG: { verdi: Kartslag; navn: string; farge: string }[] = [
  { verdi: 'skog', navn: 'Skog', farge: '#e65100' },
  { verdi: 'sprint', navn: 'Sprint', farge: '#1565c0' },
  { verdi: 'annet', navn: 'Annet', farge: '#6a1b9a' },
]

export function slagfarge(slag: Kartslag): string {
  return KARTSLAG.find((s) => s.verdi === slag)?.farge ?? '#6a1b9a'
}

/**
 * Kartnormen et kart i arkivet er tegnet etter. De to første av hvert slag er
 * IOF-normene som gjelder og den forrige; `annet` er alt som ikke følger noen
 * av dem, og hvilken står i `Arkivkart.normAnnet`.
 */
export type Arkivnorm =
  | 'isom2017'
  | 'isom2000'
  | 'issprom2019'
  | 'issom2007'
  | 'ismtbom'
  | 'isskiom'
  | 'annet'

export const ARKIVNORMER: { verdi: Arkivnorm; navn: string; slag: Kartslag }[] = [
  { verdi: 'isom2017', navn: 'ISOM 2017-2', slag: 'skog' },
  { verdi: 'isom2000', navn: 'ISOM 2000', slag: 'skog' },
  { verdi: 'issprom2019', navn: 'ISSprOM 2019-2', slag: 'sprint' },
  { verdi: 'issom2007', navn: 'ISSOM 2007', slag: 'sprint' },
  { verdi: 'ismtbom', navn: 'ISMTBOM (sykkelorientering)', slag: 'annet' },
  { verdi: 'isskiom', navn: 'ISSkiOM (skiorientering)', slag: 'annet' },
  { verdi: 'annet', navn: 'Annen norm, eller ingen', slag: 'annet' },
]

/** Lengste tekst for en annen norm. */
export const MAKS_NORMANNET = 80

export function lesArkivnorm(verdi: unknown): Arkivnorm | null {
  return ARKIVNORMER.some((n) => n.verdi === verdi) ? (verdi as Arkivnorm) : null
}

/** Målestokken fra fila, om den er et rimelig tall for et o-kart. */
export function lesMålestokk(verdi: unknown): number | null {
  const tall = typeof verdi === 'string' ? Number(verdi) : verdi
  return typeof tall === 'number' && Number.isFinite(tall) && tall >= 500 && tall <= 100_000
    ? Math.round(tall)
    : null
}

/**
 * Normen kartfila trolig er tegnet etter, av målestokken og symbolnumrene:
 * sprintkart tegnes i 1:5 000 eller større, skogkart i 1:7 500 til 1:20 000,
 * og et kart med symbolnumrene fra ISOM 2000 (`erIsom2000`) er tegnet etter
 * den gamle normen (ISSOM 2007 bygger på samme nummerering). Andre
 * målestokker gir ikke noe forslag.
 */
export function normFraFil(målestokk: number | null, gamleNumre: boolean): Arkivnorm | null {
  if (!målestokk) return null
  if (målestokk <= 5000) return gamleNumre ? 'issom2007' : 'issprom2019'
  if (målestokk >= 7500 && målestokk <= 20000) return gamleNumre ? 'isom2000' : 'isom2017'
  return null
}

/**
 * Slaget til et kart: av normen, ellers av målestokken (som `normFraFil`),
 * ellers `annet`.
 */
export function kartslag(k: Pick<Arkivkart, 'norm' | 'målestokk'>): Kartslag {
  if (k.norm) return ARKIVNORMER.find((n) => n.verdi === k.norm)?.slag ?? 'annet'
  const forslag = normFraFil(k.målestokk, false)
  return forslag ? kartslag({ norm: forslag, målestokk: null }) : 'annet'
}

/** Normen som tekst: «ISSprOM 2019-2», det som står for `annet`, eller tomt. */
export function normnavn(k: Pick<Arkivkart, 'norm' | 'normAnnet'>): string {
  if (!k.norm) return ''
  if (k.norm === 'annet') return k.normAnnet.trim() || 'Annen norm'
  return ARKIVNORMER.find((n) => n.verdi === k.norm)?.navn ?? ''
}

/** Lengste merknad som tas vare på. */
export const MAKS_MERKNADER = 4000

/**
 * Om `utsnittAv` kan settes til `forelder` for kartet `id`: kartet finnes, er
 * ikke kartet selv, og er ikke selv et utsnitt (i flere ledd) av `id`.
 */
export function kanVæreUtsnittAv(
  id: string | null,
  forelder: string,
  kart: readonly Pick<Arkivkart, 'id' | 'utsnittAv'>[],
): boolean {
  if (forelder === id) return false
  const etter = new Map(kart.map((k) => [k.id, k.utsnittAv]))
  if (!etter.has(forelder)) return false
  let neste: string | null | undefined = forelder
  for (let steg = 0; neste && steg < kart.length + 1; steg++) {
    if (neste === id) return false
    neste = etter.get(neste)
  }
  return true
}

/** En ring av punkter `[lon, lat]` i WGS84, uten at det første gjentas til slutt. */
export type Omriss = [number, number][]

/**
 * Flest punkter et omriss kan ha. Et omriss regnet av høydekurvene
 * (`omrissFraKurver` i `lib/kartarkivOmriss.ts`) forenkles til det.
 */
export const MAKS_OMRISSPUNKTER = 160

/** Største avstand over kartet det er troverdig at et o-kart har. */
export const MAKS_KARTSTØRRELSE_M = 60_000

export interface Kartarkivliste {
  kart: Arkivkart[]
  /** Om den som spør, kan legge til, endre og slette kart. */
  kanStyre: boolean
}

export function lesKartsynlighet(verdi: unknown): Kartsynlighet | null {
  return verdi === 'privat' || verdi === 'admin' || verdi === 'alle' ? verdi : null
}

/** Den som ser på kartarkivet: rollen, retten til kartarkivet og hvem hen er. */
export interface Kartseer {
  administrator: boolean
  /** Om hen har fått kartarkivet (`Bruker.kartarkiv`, eller felles passord). */
  tilgang: boolean
  /** Bruker-id-en, eller `null` uten bruker (felles passord, tjenesten). */
  brukerId: string | null
  /** Superadmin-modus i økta (`Hvem.superadmin`): ser også de private, til å rydde. */
  superadmin?: boolean
}

/**
 * Om kartet vises for den som ser. Et privat kart bare for den det er privat
 * for — ikke for de andre administratorene — og i superadmin-modus, så en
 * superadministrator kan rydde bort det som er blitt liggende. Et kart for
 * administratorene, og et uten omriss, bare for dem; resten for alle som har
 * fått kartarkivet. Den som har fått akkurat dette kartet (`deltMed`), ser det
 * uansett, så lenge det er georeferert.
 */
export function kanSeKart(
  kart: Pick<Arkivkart, 'synlig' | 'privatFor' | 'omriss' | 'deltMed'>,
  seer: Kartseer,
): boolean {
  if (seer.brukerId !== null && kart.omriss !== null && kart.deltMed?.includes(seer.brukerId)) {
    return true
  }
  if (kart.synlig === 'privat') {
    return !!seer.superadmin || (seer.brukerId !== null && kart.privatFor === seer.brukerId)
  }
  if (seer.administrator) return true
  return seer.tilgang && kart.synlig === 'alle' && kart.omriss !== null
}

/**
 * Om den som ser, kan endre kartet, ta det ut og gi det til andre: en
 * administrator, og for et privat kart bare den det er privat for (eller i
 * superadmin-modus). Å ha fått kartet er bare å se og bruke det.
 */
export function kanStyreKart(
  kart: Pick<Arkivkart, 'synlig' | 'privatFor'>,
  seer: Kartseer,
): boolean {
  if (!seer.administrator) return false
  return kart.synlig !== 'privat' || !!seer.superadmin || kart.privatFor === seer.brukerId
}

/**
 * Filnavnet slik det lagres: uten mapper og tegn som ikke hører hjemme i et
 * filnavn, og aldri tomt.
 */
export function ryddFilnavn(navn: string): string {
  const bare = navn.split(/[\\/]/).pop() ?? ''
  const ren = bare
    .replace(/[\u0000-\u001f<>:"|?*]/g, '')
    .trim()
    .slice(0, 120)
  return ren && ren !== '.' && ren !== '..' ? ren : 'kart.ocd'
}

/** Leser et omriss fra serveren eller appen, eller `null` når det ikke holder. */
export function lesOmriss(verdi: unknown): Omriss | null {
  if (!Array.isArray(verdi) || verdi.length < 3 || verdi.length > MAKS_OMRISSPUNKTER) return null
  const ut: Omriss = []
  for (const p of verdi) {
    if (!Array.isArray(p) || p.length !== 2) return null
    const [lon, lat] = p
    if (typeof lon !== 'number' || typeof lat !== 'number') return null
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
    if (Math.abs(lon) > 180 || Math.abs(lat) > 85) return null
    ut.push([lon, lat])
  }
  return ut
}

/**
 * Hvorfor omrisset ikke kan stemme, eller `null` når det ser rimelig ut: et
 * kart som spenner over mer enn `MAKS_KARTSTØRRELSE_M`, eller er mindre enn
 * 20 meter, er feil georeferert (feil sone, feil målestokk eller ingen
 * georeferering i det hele tatt).
 */
export function omrissTvil(omriss: Omriss): string | null {
  let størst = 0
  for (const a of omriss) {
    for (const b of omriss) {
      størst = Math.max(størst, haversineM(a[1], a[0], b[1], b[0]))
    }
  }
  if (størst > MAKS_KARTSTØRRELSE_M) {
    return `Kartet blir ${Math.round(størst / 1000)} km over i terrenget. Sjekk koordinatsystemet og georefereringen i OCAD.`
  }
  if (størst < 20) return 'Kartet blir nesten uten utstrekning i terrenget. Sjekk georefereringen i OCAD.'
  return null
}

/** Flaten omrisset dekker, omtrent i kvadratgrader (lengdegradene krympet etter breddegraden). */
export function omrissAreal(omriss: Omriss): number {
  if (omriss.length < 3) return 0
  const k = Math.cos((omrissMidt(omriss)[1] * Math.PI) / 180)
  let sum = 0
  for (let i = 0; i < omriss.length; i++) {
    const [x1, y1] = omriss[i]
    const [x2, y2] = omriss[(i + 1) % omriss.length]
    sum += x1 * k * y2 - x2 * k * y1
  }
  return Math.abs(sum) / 2
}

/**
 * Kartet et trykk i oversiktskartet skal velge, der flere omriss ligger
 * oppå hverandre. `under` er kartene under trykket, det øverste (det minste)
 * først. Er det valgte blant dem, går trykket til kartet under det, og fra
 * det nederste tilbake til det øverste; ellers velges det øverste.
 */
export function nesteUnderTrykk(under: string[], valgt: string | null): string | null {
  if (under.length === 0) return null
  const i = valgt ? under.indexOf(valgt) : -1
  return under[(i + 1) % under.length]
}

/** Midten av omrisset, til å zoome og merke kartet i oversikten. */
export function omrissMidt(omriss: Omriss): [number, number] {
  const lon = omriss.reduce((sum, p) => sum + p[0], 0) / omriss.length
  const lat = omriss.reduce((sum, p) => sum + p[1], 0) / omriss.length
  return [lon, lat]
}

/**
 * Filnavnet med etternavnet fra det gamle når det nye mangler et: en kartfil
 * som heter «Kolsås» uten «.ocd», blir vanskelig å åpne i OCAD etterpå.
 */
export function medEtternavn(nytt: string, gammelt: string): string {
  const renset = ryddFilnavn(nytt)
  if (/\.[A-Za-z0-9]{2,5}$/.test(renset)) return renset
  const ending = /\.[A-Za-z0-9]{2,5}$/.exec(gammelt)?.[0] ?? ''
  return renset + ending
}

/** Avstanden i meter langs jorda. Egen her, så serveren slipper proj4 fra `geo.ts`. */
function haversineM(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = 6_371_000
  const rad = Math.PI / 180
  const dLat = (bLat - aLat) * rad
  const dLon = (bLon - aLon) * rad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Teksten søket leter i: navnene, beskrivelsen og kartopplysningene. */
export function søketekst(k: Arkivkart): string {
  const i = k.kartinfo ?? {}
  return [
    k.navn,
    k.filnavn,
    k.beskrivelse,
    k.merknader,
    i.navn,
    i.karteier,
    i.utgitt,
    i.revidert,
    k.lagtTilAv,
    normnavn(k),
    ...k.grunneiere.map((g) => `${g.eier} ${g.bruksnavn}`),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

/** Et felt i opplysningene om et kart i arkivet, til «Må med» og «Bør med». */
export interface Arkivfelt {
  navn: string
  fylt: boolean
}

/**
 * Hva som er fylt inn om et kart i arkivet. Kartene brukes i mange løp, så
 * opplysningene skal være så fullstendige som mulig:
 *
 * - `må`: det et nytt kart ikke legges inn uten — navn og filnavn i
 *   arkivet, normen, karteieren, ekvidistansen og året det ble utgitt.
 * - `bør`: det som skal med når det er kjent — kartnavnet slik det står på
 *   kartet, når det sist ble revidert, og hvem som har laget det.
 *
 * Kart lagt inn før kravet kan mangle noe av det; lista merker dem.
 */
export function arkivfelt(k: Pick<Arkivkart, 'navn' | 'filnavn' | 'norm' | 'kartinfo'>): {
  må: Arkivfelt[]
  bør: Arkivfelt[]
} {
  const i = k.kartinfo ?? {}
  const har = (v: string | undefined) => Boolean(v?.trim())
  return {
    må: [
      { navn: 'Navn i arkivet', fylt: har(k.navn) },
      { navn: 'Filnavn', fylt: har(k.filnavn) },
      { navn: 'Kartnorm', fylt: k.norm !== null },
      { navn: 'Karteier', fylt: har(i.karteier) },
      { navn: 'Ekvidistanse', fylt: har(i.ekvidistanse) },
      { navn: 'Utgitt år', fylt: har(i.utgitt) },
    ],
    bør: [
      { navn: 'Kartnavn', fylt: har(i.navn) },
      { navn: 'Revidert år', fylt: har(i.revidert) },
      {
        navn: 'Hvem har laget kartet',
        fylt: (i.arbeid ?? []).some((a) => har(a.person)),
      },
    ],
  }
}

/** Navnene på det som må med, men mangler. */
export function manglerMåMed(
  k: Pick<Arkivkart, 'navn' | 'filnavn' | 'norm' | 'kartinfo'>,
): string[] {
  return arkivfelt(k)
    .må.filter((f) => !f.fylt)
    .map((f) => f.navn)
}
