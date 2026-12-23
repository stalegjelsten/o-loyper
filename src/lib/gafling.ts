// Endelsene står med vilje: `iofXml.ts` importerer denne fila rett i Node.
import { førsteNummer } from './etikett.ts'
import { legNøkkel, legOppslag, strekklengdeMm } from './legs.ts'
import type {
  Control,
  Course,
  EventData,
  KartbyttePåPost,
  Løypeledd,
  StafettOppsett,
} from './types.ts'

/**
 * Gafling, sommerfugl (sløyfer) og stafett — med samme grafmodell som Purple
 * Pen (`<course-control variation="fork|loop" variation-end="...">` og
 * `<variation course-control="..."/>`).
 *
 * Alle løyper uten gafling har verken `ledd` eller `førsteLedd` og bruker bare
 * `controlIds`. Så snart en gafling eller sløyfe legges inn, lever grafen i
 * `course.ledd`, mens `course.controlIds` holdes synkronisert med den første
 * varianten for bakoverkompatibilitet.
 */

export interface Variant {
  /** Variantkoden, f.eks. «A», «B», «AB», «BA», «AC». */
  kode: string
  /** Eksakt rekkefølge av `Løypeledd.id` denne varianten besøker. */
  leddIder: string[]
  /** Post-id-ene denne varianten løper, i rekkefølge. */
  controlIds: string[]
  /** Nøyaktig løypelengde for denne varianten i meter. */
  lengdeM: number
  /** Eventuelle kartbytter i denne varianten, med indekser i `controlIds`. */
  kartbytter: KartbyttePåPost[]
}

export interface StafettLag {
  lagNr: number
  etapper: { etappe: number; variantKode: string; lengdeM: number }[]
}

/** Flere varianter enn dette brukes aldri, heller ikke uten tak på løypa. */
export const MAKS_VARIANTER = 512
/** Så mange veier gjennom løypa letes det fram før utvalget gjøres. */
const MAKS_UTFORSKET = 4096

/** Sant når løypa har minst én gafling eller sommerfugl. */
export function harGafling(løype: Course | null | undefined): boolean {
  return Boolean(løype?.førsteLedd && løype.ledd?.some((l) => l.gafling))
}

/** Et ledd i løypestrukturen: en post, eller en gafling med greinene sine. */
export type Strukturledd =
  | { slag: 'post'; leddId: string; postId: string }
  | {
      slag: 'gafling'
      type: 'gafling' | 'sløyfe'
      /** Leddet gaflingen går fra (posten står som `post` rett foran). */
      fraLedd: string
      /** Leddet greinene møtes på (for en sløyfe det samme som `fraLedd`). */
      sluttLedd: string
      greiner: { hode: string; bokstav: string; innhold: Strukturledd[] }[]
    }

/**
 * Løypa slik løypeleggeren tenker på den: postene i rekkefølge, og en
 * gafling eller sommerfugl som én blokk med greinene sine, hver med postene i
 * seg (og gaflinger inni dem). Postlista tegner den, så alternativene står
 * side om side og ikke spredt over variantene.
 */
export function løypestruktur(løype: Course): Strukturledd[] {
  if (!løype.førsteLedd || !løype.ledd?.length) {
    return løype.controlIds.map((postId, i) => ({ slag: 'post', leddId: String(i + 1), postId }))
  }
  const perId = new Map(løype.ledd.map((l) => [l.id, l]))
  const bokstaver = greinBokstaver(løype)
  let vakt = 0
  const gå = (fra: string | undefined, stopp: string | undefined): Strukturledd[] => {
    const ut: Strukturledd[] = []
    let p = fra
    while (p && p !== stopp && vakt++ < 5000) {
      const node = perId.get(p)
      if (!node) break
      ut.push({ slag: 'post', leddId: node.id, postId: node.postId })
      const g = node.gafling
      if (g && g.greiner[0] === node.id) {
        const hoder = g.type === 'sløyfe' ? g.greiner.slice(1) : g.greiner
        ut.push({
          slag: 'gafling',
          type: g.type,
          fraLedd: node.id,
          sluttLedd: g.sluttLedd,
          greiner: hoder.map((hode) => ({
            hode,
            bokstav: bokstaver.get(hode) ?? '?',
            innhold: gå(perId.get(hode)?.neste, g.sluttLedd),
          })),
        })
        p = g.type === 'sløyfe' ? node.neste : g.sluttLedd
      } else {
        p = node.neste
      }
    }
    return ut
  }
  return gå(løype.førsteLedd, undefined)
}

/**
 * Fargene greinene i en gafling har, i rekkefølge: i treet i postlista
 * (`.gaffelgrein.grein-N` i styles.css) og på kartet med alle gaflingene.
 * Stammen er lilla, så ingen av dem er det. Den femte greina får den første
 * igjen. `cmyk` er slik tegneren og løypefila skriver en farge.
 */
export const GREINFARGER: { navn: string; cmyk: string; hex: string }[] = [
  { navn: 'rød', cmyk: '0,1,1,0', hex: '#c62828' },
  // Mørk nok til å synes over vann.
  { navn: 'blå', cmyk: '1,0.85,0,0.2', hex: '#1f3a93' },
  { navn: 'oransje', cmyk: '0,0.5,1,0', hex: '#b4530a' },
  { navn: 'grønn', cmyk: '0.76,0,0.91,0', hex: '#1b7f47' },
]

/**
 * Hvilken grein postene og strekkene i en gaflet løype hører til, som plass
 * i `GREINFARGER`. Strekket fra posten gaflingen går fra og strekket inn til
 * der greinene møtes, hører til greina. Det alle løper, og en post eller et
 * strekk som står i flere greiner, er ikke med: det er stammens.
 */
export function greinfarger(løype: Course): { poster: Map<string, number>; strekk: Map<string, number> } {
  const poster = new Map<string, number | null>()
  const strekk = new Map<string, number | null>()
  const sett = (kart: Map<string, number | null>, nøkkel: string, farge: number | null) => {
    kart.set(nøkkel, kart.has(nøkkel) && kart.get(nøkkel) !== farge ? null : farge)
  }
  /** Går gjennom leddene fra posten `fra`; returnerer den siste posten. */
  const gå = (ledd: Strukturledd[], farge: number | null, fra: string | undefined, møte: string | undefined) => {
    let forrige = fra
    // Etter en gafling er strekket inn til neste post greinenes, ikke dette nivåets.
    let fraGafling = false
    ledd.forEach((l, i) => {
      if (l.slag === 'post') {
        if (forrige && !fraGafling && forrige !== l.postId) sett(strekk, legNøkkel(forrige, l.postId), farge)
        sett(poster, l.postId, farge)
        forrige = l.postId
        fraGafling = false
        return
      }
      const neste = ledd.slice(i + 1).find((x) => x.slag === 'post')
      const slutt = l.type === 'sløyfe' ? forrige : neste?.slag === 'post' ? neste.postId : møte
      l.greiner.forEach((g, gi) => {
        const f = gi % GREINFARGER.length
        const sist = gå(g.innhold, f, forrige, slutt)
        if (sist && slutt && sist !== slutt) sett(strekk, legNøkkel(sist, slutt), f)
      })
      fraGafling = l.type !== 'sløyfe'
    })
    return forrige
  }
  gå(løypestruktur(løype), null, undefined, undefined)
  const med = (kart: Map<string, number | null>) =>
    new Map([...kart].filter((e): e is [string, number] => e[1] !== null))
  return { poster: med(poster), strekk: med(strekk) }
}

/**
 * Den siste posten i greina som begynner i `hode` — leddet neste post i greina
 * kommer etter. Hodet selv når greina er tom.
 */
export function sisteLeddIGrein(løype: Course, hode: string, sluttLedd: string): string {
  const perId = new Map((løype.ledd ?? []).map((l) => [l.id, l]))
  let siste = hode
  let p = perId.get(hode)?.neste
  for (let n = 0; p && p !== sluttLedd && n < 5000; n++) {
    siste = p
    p = perId.get(p)?.neste
  }
  return siste
}

/**
 * Hvor neste post skal inn i en gaflet løype. Plassen er et ledd i grafen,
 * ikke et nummer i en variant: en post står flere ganger i en sommerfugl og
 * en diamant, og en variant sier ikke hvilken grein som menes.
 *
 * - `etter`: rett etter leddet. Etter hodet i en grein er først i greina.
 * - `etterGafling`: etter gaflingen som går fra leddet, felles for greinene —
 *   den nye posten blir da den greinene møtes på.
 */
export type Innsettingspunkt =
  | { slag: 'etter'; ledd: string }
  | { slag: 'etterGafling'; ledd: string }

export function sammePunkt(a: Innsettingspunkt | null, b: Innsettingspunkt | null): boolean {
  return Boolean(a && b && a.slag === b.slag && a.ledd === b.ledd)
}

type Greinnavn = { bokstav: string; type: 'gafling' | 'sløyfe' }

/**
 * Greina hvert ledd hører til: `etter` er greina en post som settes inn etter
 * leddet, havner i (hodet i en grein gir greina), `som` er greina leddet selv
 * står i. Ledd som er felles for alle variantene, er ikke med.
 */
function greinPerLedd(løype: Course): { etter: Map<string, Greinnavn>; som: Map<string, Greinnavn> } {
  const etter = new Map<string, Greinnavn>()
  const som = new Map<string, Greinnavn>()
  const gå = (ledd: Strukturledd[], grein: Greinnavn | null) => {
    for (const l of ledd) {
      if (l.slag === 'post') {
        if (grein) {
          etter.set(l.leddId, grein)
          som.set(l.leddId, grein)
        }
        continue
      }
      for (const g of l.greiner) {
        const navn = { bokstav: g.bokstav, type: l.type }
        gå(g.innhold, navn)
        etter.set(g.hode, navn)
      }
    }
  }
  gå(løypestruktur(løype), null)
  return { etter, som }
}

/** Om punktet finnes i løypa slik den er nå. */
export function punktFinnes(løype: Course, punkt: Innsettingspunkt): boolean {
  const ledd = løype.ledd?.find((l) => l.id === punkt.ledd)
  if (!ledd) return false
  return punkt.slag === 'etter' || (ledd.gafling?.type === 'gafling' && ledd.gafling.greiner[0] === ledd.id)
}

/**
 * Det som er å si om et innsettingspunkt: postene strekket inn til den nye
 * posten kommer fra (flere etter en gafling, én per grein), posten den går
 * videre til, og greina den havner i (`null` når den blir felles for alle
 * variantene).
 */
export function innsettingssted(
  løype: Course,
  punkt: Innsettingspunkt,
): { fra: string[]; til?: string; grein: Greinnavn | null } | null {
  if (!punktFinnes(løype, punkt)) return null
  const perId = new Map((løype.ledd ?? []).map((l) => [l.id, l]))
  const ledd = perId.get(punkt.ledd)!
  const greiner = greinPerLedd(løype)
  if (punkt.slag === 'etterGafling') {
    const g = ledd.gafling!
    const fra = [...new Set(g.greiner.map((h) => perId.get(sisteLeddIGrein(løype, h, g.sluttLedd))?.postId))]
    const til = perId.get(g.sluttLedd)?.postId
    return {
      fra: fra.filter((id): id is string => Boolean(id)),
      ...(til ? { til } : {}),
      grein: greiner.som.get(ledd.id) ?? null,
    }
  }
  const til = ledd.neste ? perId.get(ledd.neste)?.postId : undefined
  return {
    fra: [ledd.postId],
    ...(til && til !== ledd.postId ? { til } : {}),
    grein: greiner.etter.get(ledd.id) ?? null,
  }
}

/**
 * Der en post havner når ingenting er pekt ut: sist i løypa, foran målet, og
 * felles for alle variantene — aldri stille inn i en grein. Ender løypa med en
 * gafling som møtes på målet, er det etter gaflingen.
 */
export function standardpunkt(event: EventData, løype: Course): Innsettingspunkt | null {
  const slag = new Map(event.controls.map((c) => [c.id, c.kind]))
  const topp = løypestruktur(løype)
  for (let i = topp.length - 1; i >= 0; i--) {
    const l = topp[i]!
    if (l.slag === 'post') {
      if (slag.get(l.postId) === 'finish') continue
      return { slag: 'etter', ledd: l.leddId }
    }
    return l.type === 'gafling' ? { slag: 'etterGafling', ledd: l.fraLedd } : { slag: 'etter', ledd: l.fraLedd }
  }
  return null
}

/**
 * Punktet etter en post som er valgt i kartet. Posten kan stå flere steder:
 * i varianten som vises, er det den siste plassen der, ellers den første i
 * løypa slik lista viser den. Etter målet settes ingenting inn.
 */
export function punktEtterPost(
  event: EventData,
  løype: Course,
  postId: string,
  variant?: Variant | null,
): Innsettingspunkt | null {
  if (event.controls.find((c) => c.id === postId)?.kind === 'finish') return null
  if (variant) {
    const i = variant.controlIds.lastIndexOf(postId)
    if (i >= 0) return { slag: 'etter', ledd: variant.leddIder[i]! }
  }
  const finn = (ledd: Strukturledd[]): string | null => {
    for (const l of ledd) {
      if (l.slag === 'post') {
        if (l.postId === postId) return l.leddId
        continue
      }
      for (const g of l.greiner) {
        const funnet = finn(g.innhold)
        if (funnet) return funnet
      }
    }
    return null
  }
  const ledd = finn(løypestruktur(løype))
  return ledd ? { slag: 'etter', ledd } : null
}

/** Alle unike post-id-er i løypa, inkludert greinene i gaflingene og ekstrapostene i klype-O. */
export function allePostIderILøype(løype: Course): string[] {
  if (!løype.ledd?.length && !løype.klyper?.length) return løype.controlIds
  return [
    ...new Set([
      ...løype.controlIds,
      ...(løype.ledd ?? []).map((l) => l.postId),
      ...(løype.klyper ?? []).map((k) => k.ekstra),
    ]),
  ]
}

/** Løypelengde i meter for en gitt sekvens av post-id-er (uavhengig av DOM). */
function lengdeFor(
  controlIds: string[],
  byId: Map<string, Control>,
  mapScale: number,
  legs: ReturnType<typeof legOppslag>,
): number {
  let mm = 0
  for (let i = 1; i < controlIds.length; i++) {
    const a = byId.get(controlIds[i - 1]!)
    const b = byId.get(controlIds[i]!)
    if (!a || !b) continue
    mm += strekklengdeMm(a, b, legs.get(legNøkkel(a.id, b.id)))
  }
  return Math.round((mm * mapScale) / 1000)
}

/**
 * Tildeler bokstaver (`A`, `B`, `C`, …) til hvert greinledd i en løype med
 * gafling eller sløyfe, i samme rekkefølge som Purple Pens `GetVariantCodeMapping`.
 * Utgangsleddet i en sløyfe (`greiner[0]`) får ingen bokstav.
 */
export function greinBokstaver(løype: Course): Map<string, string> {
  const ut = new Map<string, string>()
  if (!løype.førsteLedd || !løype.ledd?.length) return ut
  const perId = new Map(løype.ledd.map((l) => [l.id, l]))
  let nesteKode = 65 // 'A'
  const nesteBokstav = (): string => {
    const c = String.fromCharCode(nesteKode)
    nesteKode = nesteKode === 90 ? 97 : nesteKode + 1 // Z -> a
    return c
  }

  const besøkt = new Set<string>()
  const gå = (startId: string, sluttId: string | undefined, hoppFørsteSplit: boolean) => {
    let peker: string | undefined = startId
    let første = true
    while (peker && peker !== sluttId) {
      const node = perId.get(peker)
      if (!node) break
      if (node.gafling && !(første && hoppFørsteSplit)) {
        const { type, sluttLedd, greiner } = node.gafling
        for (let i = 0; i < greiner.length; i++) {
          const gId = greiner[i]!
          if (type === 'sløyfe' && i === 0) continue
          if (!ut.has(gId)) ut.set(gId, nesteBokstav())
        }
        // Gå inn i greinene i rekkefølge for eventuelle nøstede gaflinger.
        for (const gId of greiner) {
          if (gId !== peker && !besøkt.has(gId)) {
            besøkt.add(gId)
            gå(gId, sluttLedd, true)
          }
        }
        if (type === 'gafling') {
          if (!besøkt.has(peker)) {
            besøkt.add(peker)
            gå(peker, sluttLedd, true)
          }
          peker = sluttLedd
          første = false
          continue
        }
      }
      if (besøkt.has(peker)) break
      besøkt.add(peker)
      peker = node.neste
      første = false
    }
  }
  gå(løype.førsteLedd, undefined, false)
  return ut
}

type Råvariant = { valg: string[]; leddIder: string[] }

/** Alle veiene gjennom en gaflet løype (høyst `MAKS_UTFORSKET`), i den rekkefølgen de finnes. */
function råvarianter(løype: Course): Råvariant[] {
  if (!harGafling(løype) || !løype.førsteLedd || !løype.ledd?.length) return []
  const perLedd = new Map(løype.ledd.map((l) => [l.id, l]))
  const rå: Råvariant[] = []

  const utforsk = (
    nodeId: string | undefined,
    valg: string[],
    leddIder: string[],
    besøkteGreiner: Set<string>,
    dybde: number,
  ) => {
    if (rå.length >= MAKS_UTFORSKET || dybde > 200) return
    let peker = nodeId
    while (peker) {
      if (dybde++ > 200) return
      const node = perLedd.get(peker)
      if (!node) break
      if (node.gafling) {
        const { type, greiner } = node.gafling
        // For en sløyfe kan man bare forlate knutepunktet (`greiner[0]`) når
        // alle sløyfene (`greiner[1..]`) er løpt.
        const alleSløyferTatt =
          type !== 'sløyfe' || greiner.slice(1).every((g) => besøkteGreiner.has(g))
        const startI = type === 'sløyfe' && !alleSløyferTatt ? 1 : 0
        for (let i = startI; i < greiner.length; i++) {
          const gId = greiner[i]!
          if (besøkteGreiner.has(gId)) continue
          const gNode = perLedd.get(gId)
          if (!gNode) continue
          const nesteBesøkt = new Set(besøkteGreiner)
          nesteBesøkt.add(gId)
          utforsk(gNode.neste, [...valg, gId], [...leddIder, gId], nesteBesøkt, dybde + 1)
        }
        return
      }
      leddIder = [...leddIder, peker]
      peker = node.neste
    }
    rå.push({ valg, leddIder })
  }

  utforsk(løype.førsteLedd, [], [], new Set(), 0)
  return rå
}

/**
 * Velger `maks` av variantene. Med et lite tak tas de én og én, hver gang den
 * som bruker greinene som er minst brukt til nå — så alle greinene kommer med,
 * og like ofte, så langt taket rekker. Med et stort tak tas hver n-te, som er
 * billig og sprer seg over alle gaflingene.
 */
function utvalg(rå: Råvariant[], maks: number): Råvariant[] {
  if (rå.length <= maks) return rå
  if (maks > 64) {
    const steg = rå.length / maks
    return Array.from({ length: maks }, (_, i) => rå[Math.floor(i * steg)]!)
  }
  const brukt = new Map<string, number>()
  const igjen = [...rå]
  const ut: Råvariant[] = []
  while (ut.length < maks && igjen.length > 0) {
    let best = 0
    let bestSum = Infinity
    for (let i = 0; i < igjen.length; i++) {
      let sum = 0
      for (const g of igjen[i]!.valg) sum += brukt.get(g) ?? 0
      if (sum < bestSum) {
        bestSum = sum
        best = i
      }
    }
    const [valgt] = igjen.splice(best, 1)
    for (const g of valgt!.valg) brukt.set(g, (brukt.get(g) ?? 0) + 1)
    ut.push(valgt!)
  }
  return ut
}

/** Taket som gjelder for løypa: det som er satt, og aldri over `MAKS_VARIANTER`. */
function varianttak(løype: Course): number {
  const satt = løype.maksVarianter
  return satt && satt >= 1 ? Math.min(MAKS_VARIANTER, Math.floor(satt)) : MAKS_VARIANTER
}

/**
 * Hvor mange varianter løypa kan gi (talt opp til noen tusen), og hvor mange
 * som brukes med taket som er satt.
 */
export function variantantall(løype: Course): { mulige: number; brukt: number; flere: boolean } {
  const mulige = råvarianter(løype).length
  return { mulige, brukt: Math.min(mulige, varianttak(løype)), flere: mulige >= MAKS_UTFORSKET }
}

/**
 * Variantene av en løype med gafling eller sommerfugl, sortert på
 * variantkoden (`A`, `B`, `AB`, `BA`, `AC`, …): alle, eller et utvalg når
 * løypa har et tak (`Course.maksVarianter`) eller gir flere enn
 * `MAKS_VARIANTER`. Utskriften, stafettfordelingen og eksporten bruker
 * disse. For løyper uten gafling returneres en tom liste.
 */
export function alleVarianter(event: EventData, løype: Course): Variant[] {
  if (!harGafling(løype) || !løype.førsteLedd || !løype.ledd?.length) return []

  const perLedd = new Map(løype.ledd.map((l) => [l.id, l]))
  const perPost = new Map(event.controls.map((c) => [c.id, c]))
  const legs = legOppslag(event.legs ?? [], løype.id)
  const bokstaver = greinBokstaver(løype)
  const rå = utvalg(råvarianter(løype), varianttak(løype))

  const ut: Variant[] = rå.map(({ valg, leddIder }) => {
    const kode = valg.map((id) => bokstaver.get(id) ?? '').join('')
    const controlIds: string[] = []
    const kartbytter: KartbyttePåPost[] = []
    for (const id of leddIder) {
      const n = perLedd.get(id)
      if (!n) continue
      const plass = controlIds.length
      controlIds.push(n.postId)
      if (n.kartbytte) {
        kartbytter.push({ plass, ...byttefelt(n) })
      }
    }
    return {
      kode,
      leddIder,
      controlIds,
      lengdeM: lengdeFor(controlIds, perPost, event.mapScale, legs),
      kartbytter,
    }
  })

  return ut.sort((a, b) => a.kode.localeCompare(b.kode, 'en'))
}

/**
 * Bygger en vanlig lineær `Course` for én valgt variant av en gaflet løype,
 * så kart, postbeskrivelse, utskrift og delvisning kan bruke den rett ut.
 */
export function variantLøype(
  event: EventData,
  løype: Course,
  variantKode: string | null | undefined,
  valg?: { påKart?: boolean },
): Course {
  if (!variantKode || !harGafling(løype)) return løype
  const funnet = alleVarianter(event, løype).find((v) => v.kode === variantKode)
  if (!funnet) return løype
  const skjul = Boolean(valg?.påKart && løype.skjulVarianterPåKart)
  return {
    ...løype,
    name: skjul ? løype.name : `${løype.name} ${funnet.kode}`,
    controlIds: funnet.controlIds,
    lengthM: funnet.lengdeM,
    ...(funnet.kartbytter.length > 0 ? { kartbytter: funnet.kartbytter } : { kartbytter: undefined }),
  }
}

/**
 * Alle unike strekk og poster i «Alle varianter»-visningen av en gaflet løype,
 * pluss postnumrene slik de vises samlet på kartet (f.eks. «3/6» når en
 * sommerfuglpost besøkes på ulike nummer i ulike varianter).
 */
export function alleVarianterVisning(
  event: EventData,
  løype: Course,
): {
  poster: Control[]
  strekkPar: { fromId: string; toId: string }[]
  sekvens: Map<string, number[]>
  lengdeSpenn: { minM: number; maksM: number }
} {
  const perPost = new Map(event.controls.map((c) => [c.id, c]))
  const varianter = alleVarianter(event, løype)
  const posterMap = new Map<string, Control>()
  const strekkSett = new Set<string>()
  const strekkPar: { fromId: string; toId: string }[] = []
  const sekvensSett = new Map<string, Set<number>>()

  // Gå gjennom alle ledd direkte slik at også tomme/nye greiner uten egne poster
  // viser strekkene sine.
  if (løype.ledd?.length) {
    const perLedd = new Map(løype.ledd.map((l) => [l.id, l]))
    for (const l of løype.ledd) {
      const p = perPost.get(l.postId)
      if (p && !posterMap.has(p.id)) posterMap.set(p.id, p)
      if (l.neste) {
        const neste = perLedd.get(l.neste)
        if (neste && l.postId !== neste.postId) {
          const n = legNøkkel(l.postId, neste.postId)
          if (!strekkSett.has(n)) {
            strekkSett.add(n)
            strekkPar.push({ fromId: l.postId, toId: neste.postId })
          }
        }
      }
    }
  }

  const startNr = førsteNummer(løype)
  for (const v of varianter) {
    let nr = startNr - 1
    for (let i = 0; i < v.controlIds.length; i++) {
      const id = v.controlIds[i]!
      const p = perPost.get(id)
      if (!p) continue
      if (!posterMap.has(id)) posterMap.set(id, p)
      if (p.kind === 'normal') {
        nr++
        let s = sekvensSett.get(id)
        if (!s) {
          s = new Set()
          sekvensSett.set(id, s)
        }
        s.add(nr)
      }
      if (i > 0) {
        const prev = v.controlIds[i - 1]!
        const n = legNøkkel(prev, id)
        if (prev !== id && !strekkSett.has(n)) {
          strekkSett.add(n)
          strekkPar.push({ fromId: prev, toId: id })
        }
      }
    }
  }

  const sekvens = new Map<string, number[]>()
  for (const [id, set] of sekvensSett) {
    sekvens.set(id, [...set].sort((a, b) => a - b))
  }
  const lengder = varianter.map((v) => v.lengdeM)
  return {
    poster: [...posterMap.values()],
    strekkPar,
    sekvens,
    lengdeSpenn: {
      minM: lengder.length > 0 ? Math.min(...lengder) : løype.lengthM,
      maksM: lengder.length > 0 ? Math.max(...lengder) : løype.lengthM,
    },
  }
}

// --- Redigering av gaflingsgraf ---------------------------------------------

function nesteLeddId(ledd: Løypeledd[]): string {
  const maks = Math.max(0, ...ledd.map((l) => Number(l.id)).filter(Number.isFinite))
  return String(maks + 1)
}

/** Det som sier hva slags kartbytte det er: en vending, eller et nytt drag på samme kart. */
const byttefelt = (b: Pick<KartbyttePåPost, 'vending' | 'drag'>): Pick<KartbyttePåPost, 'vending' | 'drag'> => ({
  ...(b.vending ? { vending: true } : {}),
  ...(b.drag ? { drag: b.drag } : {}),
})

/** Gjør en lineær løype om til en graf av `Løypeledd`. */
function tilGraf(løype: Course): { førsteLedd: string; ledd: Løypeledd[] } {
  if (løype.førsteLedd && løype.ledd?.length) {
    return {
      førsteLedd: løype.førsteLedd,
      ledd: løype.ledd.map((l) => ({
        ...l,
        ...(l.gafling ? { gafling: { ...l.gafling, greiner: [...l.gafling.greiner] } } : {}),
      })),
    }
  }
  const byttePerPlass = new Map((løype.kartbytter ?? []).map((k) => [k.plass, k]))
  const ledd: Løypeledd[] = løype.controlIds.map((postId, i) => {
    const bytte = byttePerPlass.get(i)
    return {
      id: String(i + 1),
      postId,
      ...(i < løype.controlIds.length - 1 ? { neste: String(i + 2) } : {}),
      ...(bytte ? { kartbytte: true, ...byttefelt(bytte) } : {}),
    }
  })
  return { førsteLedd: ledd[0]?.id ?? '', ledd }
}

/**
 * Rydder bort utilgjengelige ledd, kollapser tilbake til lineær `controlIds`
 * når ingen gaflinger står igjen, og holder `controlIds` + `kartbytter` i synk.
 */
function normaliserGraf(løype: Course, førsteLedd: string, alleLedd: Løypeledd[]): Course {
  const perId = new Map(alleLedd.map((l) => [l.id, l]))
  // Behold bare ledd som faktisk kan nås fra `førsteLedd`.
  const nådd = new Map<string, Løypeledd>()
  const kø = førsteLedd ? [førsteLedd] : []
  while (kø.length > 0) {
    const id = kø.shift()!
    if (nådd.has(id)) continue
    const node = perId.get(id)
    if (!node) continue
    nådd.set(id, node)
    if (node.neste) kø.push(node.neste)
    if (node.gafling) {
      kø.push(node.gafling.sluttLedd, ...node.gafling.greiner)
    }
  }
  const ledd = [...nådd.values()]
  const fortsattGafling = ledd.some((l) => l.gafling)

  // Bygg lineær hovedsekvens (første vei gjennom grafen).
  const controlIds: string[] = []
  const kartbytter: KartbyttePåPost[] = []
  const sett = new Set<string>()
  let peker: string | undefined = førsteLedd
  while (peker && !sett.has(peker)) {
    sett.add(peker)
    const node = nådd.get(peker)
    if (!node) break
    const plass = controlIds.length
    controlIds.push(node.postId)
    if (node.kartbytte) {
      kartbytter.push({ plass, ...byttefelt(node) })
    }
    peker = node.neste
  }

  const {
    førsteLedd: _f,
    ledd: _l,
    kartbytter: _k,
    ...resten
  } = løype
  return {
    ...resten,
    controlIds,
    ...(kartbytter.length > 0 ? { kartbytter } : {}),
    ...(fortsattGafling && førsteLedd ? { førsteLedd, ledd } : {}),
  }
}

/**
 * Oppretter en gafling (`gafling`, 2–4 greiner) eller en sommerfugl/sløyfe
 * (`sløyfe`, 2–4 sløyfer) ved posten på `plass` (i gjeldende variant eller i
 * den lineære løypa).
 */
export function opprettGafling(
  event: EventData,
  løype: Course,
  plass: number,
  type: 'gafling' | 'sløyfe',
  antallGreiner = 2,
  variantKode?: string | null,
): Course {
  const { førsteLedd, ledd } = tilGraf(løype)
  if (!førsteLedd || ledd.length === 0) return løype
  const node = leddPåPlass(event, løype, førsteLedd, ledd, plass, variantKode)
  return node ? gaflFraLedd(løype, node.id, type, antallGreiner) : løype
}

/** Som `opprettGafling`, fra et ledd i grafen (i en lineær løype er leddet plassen, fra 1). */
export function gaflFraLedd(
  løype: Course,
  leddId: string,
  type: 'gafling' | 'sløyfe',
  antallGreiner = 2,
): Course {
  const antall = Math.max(2, Math.min(4, Math.floor(antallGreiner)))
  const { førsteLedd, ledd } = tilGraf(løype)
  const node = ledd.find((l) => l.id === leddId)
  if (!førsteLedd || !node || node.gafling || !node.neste) return løype

  const sluttLedd = type === 'sløyfe' ? node.id : node.neste
  const nyeAntall = type === 'sløyfe' ? antall : antall - 1
  const greiner = [node.id]
  const nyeNoder: Løypeledd[] = []
  for (let i = 0; i < nyeAntall; i++) {
    const id = nesteLeddId([...ledd, ...nyeNoder])
    greiner.push(id)
    nyeNoder.push({
      id,
      postId: node.postId,
      neste: sluttLedd,
      gafling: { type, sluttLedd, greiner },
    })
  }
  node.gafling = { type, sluttLedd, greiner }
  return normaliserGraf(løype, førsteLedd, [...ledd, ...nyeNoder])
}

/** Sløyfene en post som står flere ganger på rad i løypa, kan bli en sommerfugl av. */
export interface Sløyfeforslag {
  /** Leddet der posten står første gang: sommerfuglen går fra det. */
  leddId: string
  /** Postene i hver sløyfe, uten posten selv, i rekkefølgen løypa har dem nå. */
  sløyfer: string[][]
}

/**
 * Finner sløyfer rundt `postId` i løypa: posten står tre ganger eller mer
 * etter hverandre i løypa (31–37–52–31–53–54–31), med minst én post mellom
 * hver gang, og uten gafling imellom. Det er en sommerfugl lagt ut som én
 * variant, og `sommerfuglAvSløyfer` gjør den om til en ekte. Bare det som står
 * i stammen (utenfor greinene), regnes med, og et kartbytte på posten
 * stopper rekka.
 */
export function sløyferRundtPost(løype: Course, postId: string): Sløyfeforslag | null {
  const { førsteLedd, ledd } = tilGraf(løype)
  if (!førsteLedd) return null
  const perId = new Map(ledd.map((l) => [l.id, l]))
  // Stammen i biter uten gafling: en gafling bryter en sløyfe.
  const biter: Løypeledd[][] = [[]]
  const sett = new Set<string>()
  let p: string | undefined = førsteLedd
  while (p && !sett.has(p)) {
    sett.add(p)
    const node = perId.get(p)
    if (!node) break
    if (node.gafling) {
      biter.push([])
      p = node.gafling.type === 'sløyfe' ? node.neste : node.gafling.sluttLedd
      continue
    }
    biter.at(-1)!.push(node)
    p = node.neste
  }
  for (const bit of biter) {
    const steder = bit.flatMap((l, i) => (l.postId === postId ? [i] : []))
    for (let s = 0; s < steder.length - 1; s++) {
      const sløyfer: string[][] = []
      for (let t = s; t < steder.length - 1; t++) {
        const mellom = bit.slice(steder[t]! + 1, steder[t + 1]!)
        // Et kartbytte på posten hører til den ene gangen, og har ingen plass i en sommerfugl.
        if (mellom.length === 0 || bit[steder[t + 1]!]!.kartbytte) break
        sløyfer.push(mellom.map((l) => l.postId))
      }
      if (sløyfer.length >= 2) return { leddId: bit[steder[s]!]!.id, sløyfer }
    }
  }
  return null
}

/**
 * Gjør sløyfene `sløyferRundtPost` finner, om til en sommerfugl med én sløyfe
 * for hver: postene blir stående som de er, og variantene får dem i alle
 * rekkefølger (AB og BA med to sløyfer).
 */
export function sommerfuglAvSløyfer(løype: Course, postId: string): Course {
  const forslag = sløyferRundtPost(løype, postId)
  if (!forslag) return løype
  const { førsteLedd, ledd } = tilGraf(løype)
  const perId = new Map(ledd.map((l) => [l.id, l]))
  const node = perId.get(forslag.leddId)
  if (!node) return løype
  const alle = [...ledd]
  const greiner = [node.id]
  let p = node.neste
  for (const sløyfe of forslag.sløyfer) {
    const første = p
    let siste: Løypeledd | undefined
    for (let i = 0; i < sløyfe.length; i++) {
      siste = perId.get(p!)
      p = siste?.neste
    }
    // `p` er nå posten igjen, ved slutten av sløyfa.
    const igjen = perId.get(p!)
    if (!siste || !igjen || !første) return løype
    siste.neste = node.id
    const hode = nesteLeddId(alle)
    alle.push({ id: hode, postId: node.postId, neste: første })
    greiner.push(hode)
    p = igjen.neste
  }
  if (p) node.neste = p
  else delete node.neste
  const gafling = { type: 'sløyfe' as const, sluttLedd: node.id, greiner }
  for (const id of greiner) {
    const l = alle.find((x) => x.id === id)
    if (l) l.gafling = { ...gafling, greiner: [...greiner] }
  }
  return normaliserGraf(løype, førsteLedd, alle)
}

/**
 * Leddet på `plass` i varianten som er valgt, eller i hovedkjeden (og den
 * lineære løypa). `ledd` er kopien fra `tilGraf`, så leddet kan endres.
 */
function leddPåPlass(
  event: EventData,
  løype: Course,
  førsteLedd: string,
  ledd: Løypeledd[],
  plass: number,
  variantKode?: string | null,
): Løypeledd | undefined {
  let målLeddId: string | undefined
  if (harGafling(løype) && variantKode) {
    const v = alleVarianter(event, løype).find((x) => x.kode === variantKode)
    målLeddId = v?.leddIder[plass]
  } else {
    const perId = new Map(ledd.map((l) => [l.id, l]))
    let p: string | undefined = førsteLedd
    for (let i = 0; i < plass && p; i++) p = perId.get(p)?.neste
    målLeddId = p
  }
  return målLeddId ? ledd.find((l) => l.id === målLeddId) : undefined
}

/**
 * Om en diamant kan gå fra posten på `plass`: den og neste post må være
 * vanlige poster, og posten kan ikke alt være starten på en gafling.
 */
export function kanLageDiamant(
  event: EventData,
  løype: Course,
  plass: number,
  variantKode?: string | null,
): boolean {
  const { førsteLedd, ledd } = tilGraf(løype)
  const node = førsteLedd ? leddPåPlass(event, løype, førsteLedd, ledd, plass, variantKode) : undefined
  if (!node || node.gafling || !node.neste) return false
  const slutt = ledd.find((l) => l.id === node.neste)
  const slag = (id: string | undefined) => event.controls.find((c) => c.id === id)?.kind
  return slag(node.postId) === 'normal' && slag(slutt?.postId) === 'normal'
}

/**
 * Diamant fra posten på `plass` (a) til neste post (b), med postene `x` og
 * `y`: løperne tar strekkene a–b, b–x–a og a–y–b, i to rekkefølger —
 * a–b–x–a–y–b og a–y–b–x–a–b. Begge har de samme strekkene, så de er like
 * lange. Purple Pen har ingen egen form for det, så det blir en vanlig
 * gafling med to greiner som møtes på b, der a og b står en gang til inne i
 * greinene.
 */
export function opprettDiamant(
  event: EventData,
  løype: Course,
  plass: number,
  x: string,
  y: string,
  variantKode?: string | null,
): Course {
  if (!kanLageDiamant(event, løype, plass, variantKode)) return løype
  const { førsteLedd, ledd } = tilGraf(løype)
  const node = leddPåPlass(event, løype, førsteLedd, ledd, plass, variantKode)
  const slutt = ledd.find((l) => l.id === node?.neste)
  if (!node || !slutt) return løype
  const a = node.postId
  const b = slutt.postId
  if (x === y || [x, y].some((p) => p === a || p === b)) return løype
  if (![x, y].every((p) => event.controls.some((c) => c.id === p && c.kind === 'normal'))) return løype

  const alle = [...ledd]
  const grein = (poster: string[]): string => {
    let neste = slutt.id
    for (const postId of [...poster].reverse()) {
      const id = nesteLeddId(alle)
      alle.push({ id, postId, neste })
      neste = id
    }
    return neste
  }
  const andre: Løypeledd = { id: nesteLeddId(alle), postId: a }
  alle.push(andre)
  node.neste = grein([b, x, a, y])
  andre.neste = grein([y, b, x, a])
  const greiner = [node.id, andre.id]
  node.gafling = { type: 'gafling', sluttLedd: slutt.id, greiner }
  andre.gafling = { type: 'gafling', sluttLedd: slutt.id, greiner }
  return normaliserGraf(løype, førsteLedd, alle)
}

/** Legger én ekstra grein eller sløyfe til en eksisterende gafling. */
export function leggTilGreinIGafling(løype: Course, splitLeddId: string): Course {
  if (!løype.førsteLedd || !løype.ledd?.length) return løype
  const { førsteLedd, ledd } = tilGraf(løype)
  const mål = ledd.find((l) => l.id === splitLeddId)
  if (!mål?.gafling) return løype
  const { type, sluttLedd, greiner } = mål.gafling
  const nyId = nesteLeddId(ledd)
  const nyeGreiner = [...greiner, nyId]
  for (const gId of greiner) {
    const g = ledd.find((l) => l.id === gId)
    if (g?.gafling) g.gafling = { ...g.gafling, greiner: nyeGreiner }
  }
  ledd.push({
    id: nyId,
    postId: mål.postId,
    neste: sluttLedd,
    gafling: { type, sluttLedd, greiner: nyeGreiner },
  })
  return normaliserGraf(løype, førsteLedd, ledd)
}

/** Fjerner en gafling eller sommerfugl (beholder hovedgreina/utgangen). */
export function fjernGaflingFraLøype(løype: Course, splitLeddId: string): Course {
  if (!løype.førsteLedd || !løype.ledd?.length) return løype
  const { førsteLedd, ledd } = tilGraf(løype)
  const mål = ledd.find((l) => l.id === splitLeddId)
  if (!mål?.gafling) return løype

  const greiner = mål.gafling.greiner
  const hovedId = greiner[0]!
  const hoved = ledd.find((l) => l.id === hovedId)
  if (!hoved) return løype
  delete hoved.gafling

  // Pek alle foreldre som pekte til en av de andre greinene, til hovedleddet.
  const fjernes = new Set(greiner.slice(1))
  let nyFørste = fjernes.has(førsteLedd) ? hovedId : førsteLedd
  for (const l of ledd) {
    if (l.neste && fjernes.has(l.neste)) l.neste = hovedId
    if (l.gafling) {
      if (fjernes.has(l.gafling.sluttLedd)) l.gafling.sluttLedd = hovedId
      l.gafling.greiner = l.gafling.greiner.map((g) => (fjernes.has(g) ? hovedId : g))
    }
  }
  return normaliserGraf(
    løype,
    nyFørste,
    ledd.filter((l) => !fjernes.has(l.id)),
  )
}

/**
 * Setter inn en post i en bestemt variant av en gaflet løype, rett etter
 * `etterIndeks` i den variantens `leddIder`.
 */
export function settInnIVariantGraf(
  event: EventData,
  løype: Course,
  variantKode: string,
  postId: string,
  etterIndeks: number,
): Course {
  if (!løype.førsteLedd || !løype.ledd?.length) return løype
  const variant = alleVarianter(event, løype).find((v) => v.kode === variantKode)
  if (!variant || variant.leddIder.length === 0) return løype

  const i = Math.max(0, Math.min(variant.leddIder.length - 1, etterIndeks))
  const etterLeddId = variant.leddIder[i]!
  const { førsteLedd, ledd } = tilGraf(løype)
  const etter = ledd.find((l) => l.id === etterLeddId)
  if (!etter) return løype
  // Ikke legg inn samme post rett inntil seg selv.
  const nesteNode = etter.neste ? ledd.find((l) => l.id === etter.neste) : undefined
  if (etter.postId === postId || nesteNode?.postId === postId) return løype

  const nyId = nesteLeddId(ledd)
  const ny: Løypeledd = {
    id: nyId,
    postId,
    ...(etter.neste ? { neste: etter.neste } : {}),
  }
  etter.neste = nyId
  ledd.push(ny)
  return normaliserGraf(løype, førsteLedd, ledd)
}

/**
 * Setter en post inn på et innsettingspunkt, og gir leddet den fikk — neste
 * post kommer etter det. `null` når punktet ikke finnes, eller posten alt
 * står rett foran eller etter.
 */
export function settInnVedPunkt(
  løype: Course,
  punkt: Innsettingspunkt,
  postId: string,
): { løype: Course; leddId: string } | null {
  if (!punktFinnes(løype, punkt)) return null
  const { førsteLedd, ledd } = tilGraf(løype)
  const perId = new Map(ledd.map((l) => [l.id, l]))
  const mål = perId.get(punkt.ledd)!
  const nyId = nesteLeddId(ledd)

  if (punkt.slag === 'etter') {
    const neste = mål.neste ? perId.get(mål.neste) : undefined
    if (mål.postId === postId || neste?.postId === postId) return null
    ledd.push({ id: nyId, postId, ...(mål.neste ? { neste: mål.neste } : {}) })
    mål.neste = nyId
    return { løype: normaliserGraf(løype, førsteLedd, ledd), leddId: nyId }
  }

  // Etter gaflingen: alt i greinene som gikk til møteposten, går nå til den
  // nye posten, som blir den greinene møtes på.
  const møte = mål.gafling!.sluttLedd
  if (perId.get(møte)?.postId === postId) return null
  const iGreinene = new Set<string>()
  const kø = [...mål.gafling!.greiner]
  while (kø.length > 0) {
    const id = kø.pop()!
    if (id === møte || iGreinene.has(id)) continue
    const l = perId.get(id)
    if (!l) continue
    iGreinene.add(id)
    if (l.neste) kø.push(l.neste)
    if (l.gafling) kø.push(l.gafling.sluttLedd, ...l.gafling.greiner)
  }
  for (const id of iGreinene) {
    const l = perId.get(id)!
    if (l.neste === møte) {
      if (l.postId === postId) return null
      l.neste = nyId
    }
    if (l.gafling?.type === 'gafling' && l.gafling.sluttLedd === møte) l.gafling.sluttLedd = nyId
  }
  ledd.push({ id: nyId, postId, neste: møte })
  return { løype: normaliserGraf(løype, førsteLedd, ledd), leddId: nyId }
}

/**
 * Tar ett ledd ut av en gaflet løype: posten på den plassen, ikke de andre
 * stedene den står.
 */
export function fjernLedd(løype: Course, leddId: string): Course {
  if (!løype.førsteLedd || !løype.ledd?.length) return løype
  const { førsteLedd, ledd } = tilGraf(løype)
  return fjernLeddFraGraf(løype, førsteLedd, ledd, leddId)
}

/**
 * Fjerner posten på `indeks` fra en bestemt variant av en gaflet løype.
 * Hvis posten er starten på en grein, fjernes den greina (og gaflingen oppløses
 * dersom bare én grein står igjen).
 */
export function fjernFraVariantGraf(
  event: EventData,
  løype: Course,
  variantKode: string,
  indeks: number,
): Course {
  if (!løype.førsteLedd || !løype.ledd?.length) return løype
  const variant = alleVarianter(event, løype).find((v) => v.kode === variantKode)
  if (!variant || indeks < 0 || indeks >= variant.leddIder.length) return løype

  const fjernId = variant.leddIder[indeks]!
  const { førsteLedd, ledd } = tilGraf(løype)
  return fjernLeddFraGraf(løype, førsteLedd, ledd, fjernId)
}

function fjernLeddFraGraf(
  løype: Course,
  førsteLedd: string,
  ledd: Løypeledd[],
  fjernId: string,
): Course {
  const mål = ledd.find((l) => l.id === fjernId)
  if (!mål) return løype

  // Er leddet selve hovedknutepunktet for en sløyfe, oppløses sløyfa først.
  if (mål.gafling?.type === 'sløyfe' && mål.gafling.greiner[0] === fjernId) {
    return fjernGaflingFraLøype(løype, fjernId)
  }

  let etter = mål.neste
  if (mål.gafling?.type === 'gafling') {
    const annen = mål.gafling.greiner.find((g) => g !== fjernId)
    if (annen) etter = annen
  }

  const nyFørste = førsteLedd === fjernId ? (etter ?? '') : førsteLedd
  for (const l of ledd) {
    if (l.id === fjernId) continue
    if (l.neste === fjernId) {
      if (etter) l.neste = etter
      else delete l.neste
    }
    if (l.gafling) {
      if (l.gafling.sluttLedd === fjernId) {
        if (etter) l.gafling.sluttLedd = etter
        else delete l.gafling
      }
      if (l.gafling && l.gafling.greiner.includes(fjernId)) {
        const igjen = l.gafling.greiner.filter((g) => g !== fjernId)
        if (igjen.length < 2) delete l.gafling
        else l.gafling.greiner = igjen
      }
    }
  }
  return normaliserGraf(
    løype,
    nyFørste,
    ledd.filter((l) => l.id !== fjernId),
  )
}

/** Sletter en post fra en gaflet løype (fjerner alle ledd som peker på den). */
export function slettPostFraGraf(løype: Course, postId: string): Course {
  if (!løype.førsteLedd || !løype.ledd?.length) return løype
  let gjeldende = løype
  for (let sikkerhet = 0; sikkerhet < 100; sikkerhet++) {
    const treff = gjeldende.ledd?.find((l) => l.postId === postId)
    if (!treff || !gjeldende.førsteLedd || !gjeldende.ledd) break
    const { førsteLedd, ledd } = tilGraf(gjeldende)
    const neste = fjernLeddFraGraf(gjeldende, førsteLedd, ledd, treff.id)
    if (neste === gjeldende) break
    gjeldende = neste
  }
  // Hvis løypa mistet sin siste gafling under slettingen (f.eks. sløyfe-knutepunkt),
  // er den nå lineær, og postId må også fjernes fra `controlIds`.
  if (!gjeldende.ledd?.length && gjeldende.controlIds.includes(postId)) {
    return {
      ...gjeldende,
      controlIds: gjeldende.controlIds.filter((c) => c !== postId),
    }
  }
  return gjeldende
}

/** Bytter ut en post med en annen på alle ledd i en gaflet løype. */
export function byttUtPostIGraf(løype: Course, fraId: string, tilId: string): Course {
  if (!løype.ledd?.length) return løype
  return {
    ...løype,
    ledd: løype.ledd.map((l) => (l.postId === fraId ? { ...l, postId: tilId } : l)),
  }
}

/**
 * Fordeler gaflingsvarianter rettferdig på stafettlag og etapper.
 *
 * Respekterer `etappeGreiner` (greinbokstaver låst til en bestemt etappe) og
 * passer på at hvert lag så langt mulig får ulike varianter på etappene sine
 * og at alle varianter brukes like mange ganger totalt.
 */
export function stafettFordeling(
  varianter: Variant[],
  stafett: StafettOppsett,
): StafettLag[] {
  const lagAntall = Math.max(0, Math.floor(stafett.lag))
  const etapper = Math.max(1, Math.floor(stafett.etapper))
  const førsteLag = Math.max(1, Math.floor(stafett.førsteLag || 1))
  if (lagAntall === 0 || varianter.length === 0) return []

  const låste = stafett.etappeGreiner ?? {}
  // Hvilke varianter som er tillatt på hver etappe (1-indeksert).
  const muligePerEtappe = (etappe: number): Variant[] => {
    const krevde = Object.entries(låste)
      .filter(([, e]) => e === etappe)
      .map(([b]) => b)
    const forbudte = Object.entries(låste)
      .filter(([, e]) => e !== etappe)
      .map(([b]) => b)
    const filtrert = varianter.filter(
      (v) =>
        (krevde.length === 0 || krevde.some((b) => v.kode.includes(b))) &&
        !forbudte.some((b) => v.kode.includes(b)),
    )
    return filtrert.length > 0 ? filtrert : varianter
  }

  const perEtappe = Array.from({ length: etapper }, (_, e) => muligePerEtappe(e + 1))
  const brukAntall = new Map<string, number>(varianter.map((v) => [v.kode, 0]))
  const ut: StafettLag[] = []

  for (let t = 0; t < lagAntall; t++) {
    const bruktILaget = new Set<string>()
    const lagEtapper: StafettLag['etapper'] = []
    for (let e = 0; e < etapper; e++) {
      const kandidater = perEtappe[e]!
      const nyeILaget = kandidater.filter((v) => !bruktILaget.has(v.kode))
      const basseng = nyeILaget.length > 0 ? nyeILaget : kandidater
      // Velg varianten som er brukt færrest ganger hittil (rotert med lagnummer for god spredning).
      const sortert = [...basseng].sort(
        (a, b) =>
          (brukAntall.get(a.kode) ?? 0) - (brukAntall.get(b.kode) ?? 0) ||
          ((varianter.indexOf(a) + t) % varianter.length) -
            ((varianter.indexOf(b) + t) % varianter.length),
      )
      const valgt = sortert[0]!
      bruktILaget.add(valgt.kode)
      brukAntall.set(valgt.kode, (brukAntall.get(valgt.kode) ?? 0) + 1)
      lagEtapper.push({ etappe: e + 1, variantKode: valgt.kode, lengdeM: valgt.lengdeM })
    }
    ut.push({ lagNr: førsteLag + t, etapper: lagEtapper })
  }

  return ut
}
