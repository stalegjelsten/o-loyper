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

const MAKS_VARIANTER = 512

/** Sant når løypa har minst én gafling eller sommerfugl. */
export function harGafling(løype: Course | null | undefined): boolean {
  return Boolean(løype?.førsteLedd && løype.ledd?.some((l) => l.gafling))
}

/** Alle unike post-id-er i løypa, inkludert poster på alle gaflingsgreiner. */
export function allePostIderILøype(løype: Course): string[] {
  if (!løype.ledd?.length) return løype.controlIds
  return [...new Set([...løype.controlIds, ...løype.ledd.map((l) => l.postId)])]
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

/**
 * Regner ut alle gyldige varianter av en løype med gafling eller sommerfugl,
 * sortert på variantkoden (`A`, `B`, `AB`, `BA`, `AC`, …).
 * For løyper uten gafling returneres en tom liste.
 */
export function alleVarianter(event: EventData, løype: Course): Variant[] {
  if (!harGafling(løype) || !løype.førsteLedd || !løype.ledd?.length) return []

  const perLedd = new Map(løype.ledd.map((l) => [l.id, l]))
  const perPost = new Map(event.controls.map((c) => [c.id, c]))
  const legs = legOppslag(event.legs ?? [], løype.id)
  const bokstaver = greinBokstaver(løype)

  const rå: { valg: string[]; leddIder: string[] }[] = []

  const utforsk = (
    nodeId: string | undefined,
    valg: string[],
    leddIder: string[],
    besøkteGreiner: Set<string>,
    dybde: number,
  ) => {
    if (rå.length >= MAKS_VARIANTER || dybde > 200) return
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
          utforsk(
            gNode.neste,
            [...valg, gId],
            [...leddIder, gId],
            nesteBesøkt,
            dybde + 1,
          )
        }
        return
      }
      leddIder = [...leddIder, peker]
      peker = node.neste
    }
    rå.push({ valg, leddIder })
  }

  utforsk(løype.førsteLedd, [], [], new Set(), 0)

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
        kartbytter.push({ plass, ...(n.vending ? { vending: true } : {}) })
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
      ...(bytte ? { kartbytte: true, ...(bytte.vending ? { vending: true } : {}) } : {}),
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
      kartbytter.push({ plass, ...(node.vending ? { vending: true } : {}) })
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
  const antall = Math.max(2, Math.min(4, Math.floor(antallGreiner)))
  const { førsteLedd, ledd } = tilGraf(løype)
  if (!førsteLedd || ledd.length === 0) return løype

  let målLeddId: string | undefined
  if (harGafling(løype) && variantKode) {
    const v = alleVarianter(event, løype).find((x) => x.kode === variantKode)
    målLeddId = v?.leddIder[plass]
  } else {
    // Lineær eller hovedkjede
    const perId = new Map(ledd.map((l) => [l.id, l]))
    let p: string | undefined = førsteLedd
    for (let i = 0; i < plass && p; i++) p = perId.get(p)?.neste
    målLeddId = p
  }
  if (!målLeddId) return løype

  const node = ledd.find((l) => l.id === målLeddId)
  if (!node || node.gafling || !node.neste) return løype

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
