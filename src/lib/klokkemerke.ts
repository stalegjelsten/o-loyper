/**
 * Et punkt markert på klokka, gjort om til en kommentar i kartet.
 *
 * Den som går i skogen med klokka ser at stien ikke finnes lenger, eller at
 * myra er tørr, og vil ha det notert uten å skrive noe. Et langt trykk på
 * klokka og ett valg i en kort liste er nok: klokka sender kategorien og hvor
 * den sto, og serveren lager en vanlig kommentar av det, som laget ser i
 * kartet ved neste synk.
 *
 * Det vanskelige er hvor kommentaren skal stå. Kommentarene ligger i
 * kartmillimeter (se `annotations.ts`), klokka har bare GPS, og serveren har
 * ingen georeferering — den finnes bare på telefonene, se `klokke.ts`. Men
 * serveren har klokkeoppsettet: hver post både i kartmillimeter (i løypa) og i
 * grader (regnet ut av telefonen). Av de parene tilpasses en Helmert-transform
 * (flytting, dreining og skala) fra meter på bakken til kartmillimeter. Over
 * de få kilometerne et løp dekker, er det like godt som georefereringen den er
 * regnet ut av.
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */
import type { Annotation, Point } from './annotations.ts'

/** Det klokka kan merke av. Nøkkelen er det klokka sender. */
export const MERKEKATEGORIER = {
  kart: 'Kartfeil',
  sti: 'Sti/vei stemmer ikke',
  veg: 'Vegetasjon stemmer ikke',
  fare: 'Fare',
  annet: 'Merket',
} as const

export type Merkekategori = keyof typeof MERKEKATEGORIER

/**
 * Det klokka merker som gjelder selve kartet: en sti eller vegetasjon som ikke
 * stemmer, eller en annen kartfeil. Kommentaren får da `kategori: 'kart'` og
 * følger med i «Endringer til karttegneren». En fare eller et løst merke
 * gjelder løypa og laget, ikke kartet.
 */
const KARTFEIL: ReadonlySet<Merkekategori> = new Set(['kart', 'sti', 'veg'])

/** Om en markering fra klokka gjelder kartet, se `KARTFEIL`. */
export function erKartfeil(m: Merkekategori): boolean {
  return KARTFEIL.has(m)
}

/** Én markering fra klokka. */
export interface Klokkemerke {
  /** Kategorien, se `MERKEKATEGORIER`. */
  m: Merkekategori
  /** Når, i sekunder siden 1970. */
  t: number
  /** Der klokka sto: breddegrad, lengdegrad og nøyaktighet i meter. */
  g: [number, number, number]
  /**
   * Et strekk: resten av punktene etter `g`, flatt — bredde, lengde, bredde,
   * lengde … — til der det sluttet. Mangler på et vanlig punkt.
   */
  l?: number[]
}

/** Så mange punkter et strekk kan ha; klokka tynner selv ut før det. */
const MAKS_STREKKPUNKTER = 200

/**
 * Markeringene i en kø fra klokka.
 *
 * De ligger i samme kø som avkryssingene, så de venter på dekning på samme
 * måte og kvitteres i samme rekkefølge. Det som ikke er en markering — en
 * avkryssing har `id` — hoppes over her, og markeringene hoppes over av
 * `lesKlokkemeldinger`.
 */
export function lesKlokkemerker(rå: unknown): Klokkemerke[] {
  if (!Array.isArray(rå)) return []
  const lest: Klokkemerke[] = []
  for (const m of rå as unknown[]) {
    if (!m || typeof m !== 'object') continue
    const { m: kategori, t, g, l } = m as Record<string, unknown>
    if (typeof kategori !== 'string' || !(kategori in MERKEKATEGORIER)) continue
    if (typeof t !== 'number' || !Number.isFinite(t) || t <= 0) continue
    if (
      !Array.isArray(g) ||
      g.length !== 3 ||
      !g.every((v) => typeof v === 'number' && Number.isFinite(v)) ||
      Math.abs(g[0]) > 90 ||
      Math.abs(g[1]) > 180
    ) {
      continue
    }
    const merke: Klokkemerke = { m: kategori as Merkekategori, t, g: g as [number, number, number] }
    const strekk = lesStrekk(l)
    if (strekk) merke.l = strekk
    lest.push(merke)
  }
  return lest
}

/**
 * Punktene i et strekk, eller `undefined` når de ikke henger sammen. Et
 * ødelagt strekk blir da et punkt der det startet, framfor at markeringen
 * går tapt.
 */
function lesStrekk(l: unknown): number[] | undefined {
  if (!Array.isArray(l) || l.length < 2 || l.length % 2 !== 0) return undefined
  if (l.length > MAKS_STREKKPUNKTER * 2) return undefined
  for (let i = 0; i < l.length; i += 2) {
    const [bredde, lengde] = [l[i], l[i + 1]]
    if (typeof bredde !== 'number' || typeof lengde !== 'number') return undefined
    if (!Number.isFinite(bredde) || !Number.isFinite(lengde)) return undefined
    if (Math.abs(bredde) > 90 || Math.abs(lengde) > 180) return undefined
  }
  return l as number[]
}

/** Et punkt kjent både i kartet og på bakken. */
export interface Passpunkt {
  x: number
  y: number
  lat: number
  lon: number
}

const METER_PER_GRAD = 111_195

/**
 * Veien fra GPS til kartmillimeter, tilpasset passpunktene.
 *
 * Minst to punkter som ikke ligger oppå hverandre trengs for dreining og
 * skala; ellers `null`. Lengdegradene regnes om til meter med cosinus til
 * midtbredden, som er nøyaktig nok innenfor et løpsområde.
 */
export function gpsTilMm(punkter: Passpunkt[]): ((lat: number, lon: number) => Point) | null {
  const n = punkter.length
  if (n < 2) return null

  const lat0 = punkter.reduce((s, p) => s + p.lat, 0) / n
  const lon0 = punkter.reduce((s, p) => s + p.lon, 0) / n
  const cos0 = Math.cos((lat0 * Math.PI) / 180)
  const tilMeter = (lat: number, lon: number): [number, number] => [
    (lon - lon0) * METER_PER_GRAD * cos0,
    (lat - lat0) * METER_PER_GRAD,
  ]

  // Minste kvadrater for x = a·e − b·n + tx, y = b·e + a·n + ty, med begge
  // settene sentrert om sitt tyngdepunkt. Kartets y peker nordover, så det er
  // ingen speiling — se `mmToWgs84` i geo.ts.
  const bakke = punkter.map((p) => tilMeter(p.lat, p.lon))
  const me = bakke.reduce((s, v) => s + v[0], 0) / n
  const mn = bakke.reduce((s, v) => s + v[1], 0) / n
  const mx = punkter.reduce((s, p) => s + p.x, 0) / n
  const my = punkter.reduce((s, p) => s + p.y, 0) / n

  let tellerA = 0
  let tellerB = 0
  let nevner = 0
  for (let i = 0; i < n; i++) {
    const de = bakke[i][0] - me
    const dn = bakke[i][1] - mn
    const dx = punkter[i].x - mx
    const dy = punkter[i].y - my
    tellerA += de * dx + dn * dy
    tellerB += de * dy - dn * dx
    nevner += de * de + dn * dn
  }
  if (nevner < 1) return null // Alle punktene på samme sted.

  const a = tellerA / nevner
  const b = tellerB / nevner
  return (lat, lon) => {
    const [e, nord] = tilMeter(lat, lon)
    const de = e - me
    const dn = nord - mn
    return { x: mx + a * de - b * dn, y: my + b * de + a * dn }
  }
}

/**
 * Kommentaren en markering blir til.
 *
 * Id-en er laget av hvem, når og hvor, så samme markering sendt to ganger —
 * køen sendes om igjen til klokka får svar — blir samme kommentar, ikke to.
 * Et tidspunkt fram i tid settes til nå, av samme grunn som i
 * `statusFraKlokke`.
 */
export function kommentarFraKlokke(
  merke: Klokkemerke,
  navn: string,
  eventId: string,
  tilMm: (lat: number, lon: number) => Point,
  revisionId?: string,
  nå: number = Date.now(),
): Annotation {
  const [lat, lon, nøyaktighet] = merke.g
  const at = new Date(Math.min(merke.t * 1000, nå)).toISOString()
  const mm = (bredde: number, lengde: number): Point => {
    const p = tilMm(bredde, lengde)
    return { x: rund(p.x), y: rund(p.y) }
  }
  const id = `klokke-${idDel(navn)}-${merke.t}-${Math.round(lat * 1e5)}-${Math.round(lon * 1e5)}`
  const punkter = [mm(lat, lon)]
  for (let i = 0; merke.l && i + 1 < merke.l.length; i += 2) {
    punkter.push(mm(merke.l[i], merke.l[i + 1]))
  }
  return {
    id,
    eventId,
    geometry:
      punkter.length >= 2 ? { kind: 'strekk', punkter } : { kind: 'lapp', at: punkter[0] },
    text: `${MERKEKATEGORIER[merke.m]} (markert på klokka, ±${Math.round(nøyaktighet)} m)`,
    type: 'kommentar',
    ...(erKartfeil(merke.m) ? { kategori: 'kart' as const } : {}),
    ...(revisionId ? { revisionId } : {}),
    by: navn,
    at,
    status: 'åpen',
    replies: [],
  }
}

/** Hundredels millimeter er langt under det GPS-en treffer. */
const rund = (mm: number) => Math.round(mm * 100) / 100

/** En kort, stabil del av navnet, så to på samme sekund og sted ikke kolliderer. */
function idDel(navn: string): string {
  let h = 0
  for (const tegn of navn) h = (Math.imul(h, 31) + tegn.codePointAt(0)!) | 0
  return (h >>> 0).toString(36)
}

// --- Lenka klokka åpner på telefonen ------------------------------------------

/**
 * Stien i fragmentet til lenka som åpner en markering: `#/merke/<arrangement>/<t>`.
 *
 * Klokka kan ikke ta imot fritekst, men den kan be telefonen åpne en nettside
 * (`Communications.openWebPage`). Lenka peker på markeringen med arrangementet
 * og tidspunktet den ble gjort, som er det klokka selv vet; kommentarens id
 * lages på serveren. Den bærer ingen nøkkel, så den åpner bare noe for den som
 * alt har arrangementet på telefonen.
 */
const MERKESTI = '/merke/'

/** Det en merkelenke peker på. */
export interface Merkelenke {
  eventId: string
  /** Når markeringen ble gjort, i sekunder siden 1970. */
  t: number
}

/** Plukker arrangement og tidspunkt ut av en merkelenke, eller av bare fragmentet. */
export function merkeFraLenke(lenke: string): Merkelenke | null {
  const skille = lenke.indexOf('#')
  const fragment = skille >= 0 ? lenke.slice(skille + 1) : lenke
  if (!fragment.startsWith(MERKESTI)) return null
  const deler = fragment.slice(MERKESTI.length).split('/')
  if (deler.length !== 2 || !/^\d{1,12}$/.test(deler[1])) return null
  let eventId: string
  try {
    eventId = decodeURIComponent(deler[0])
  } catch {
    return null
  }
  const t = Number(deler[1])
  if (!eventId || t <= 0) return null
  return { eventId, t }
}

/**
 * Kommentaren en markering fra klokka ble til, funnet på tidspunktet.
 *
 * Id-en er `klokke-<navn>-<t>-<bredde>-<lengde>`, se `kommentarFraKlokke`. To
 * klokker som markerer i samme sekund er så sjeldent at den første får gjelde.
 */
export function finnKlokkemerke<A extends { id: string }>(kommentarer: A[], t: number): A | undefined {
  const mønster = new RegExp(`^klokke-[a-z0-9]+-${t}-`)
  return kommentarer.find((a) => mønster.test(a.id))
}

// --- Markeringene som venter på mer tekst --------------------------------------

/** Så lenge etter markeringen spør appen om du vil skrive mer. */
const VENTER_MS = 12 * 60 * 60 * 1000

/** Teksten serveren gir en markering, se `kommentarFraKlokke`. */
const URØRT_TEKST = / \(markert på klokka, ±\d+ m\)$/

/**
 * Dine egne markeringer fra klokka som ingen har rørt ennå, nyeste først.
 *
 * Klokka tar bare imot en kategori. Den som vil si mer, gjør det på telefonen,
 * og appen minner om det når den åpnes: en markering som er din, fersk, åpen,
 * uten svar og med teksten serveren ga den. `sett` er dem du alt har åpnet
 * eller lukket linja for.
 */
export function ventendeKlokkemerker(
  kommentarer: Annotation[],
  navn: string | undefined,
  sett: ReadonlySet<string>,
  nå: number = Date.now(),
): Annotation[] {
  if (!navn) return []
  return kommentarer
    .filter(
      (a) =>
        a.id.startsWith('klokke-') &&
        a.by === navn &&
        a.status === 'åpen' &&
        a.replies.length === 0 &&
        URØRT_TEKST.test(a.text) &&
        !sett.has(a.id) &&
        nå - Date.parse(a.at) < VENTER_MS,
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

/** Kategorien i en urørt markering: «Kartfeil», uten det i parentesen. */
export function merkeKategori(kommentar: Annotation): string {
  return kommentar.text.replace(URØRT_TEKST, '')
}
