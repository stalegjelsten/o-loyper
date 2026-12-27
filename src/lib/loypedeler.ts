/**
 * Flerdelte løyper: kartbytte, kartvending og deling i Del 1, Del 2, …
 *
 * En løype deles på to måter i Purple Pen:
 * 1. Kartbytte på en vanlig post (`<course-control map-exchange="true">`, med
 *    valgfri `map-flip="true"` for kartvending på tosidig ark). Posten avslutter
 *    Del 1 som vanlig post og starter Del 2 som «trekant i ring».
 * 2. Eget kartbyttepunkt (`<control kind="map-exchange">`), som avslutter Del 1
 *    og er starttrekant for Del 2.
 *
 * En intervalløype har i stedet start- og stopp-poster (`KartbyttePåPost.drag`):
 * draget slutter og det neste begynner på samme post, på det samme kartet.
 * Hele løypa tegnes da samlet, med trekant i ringen der et drag begynner
 * (`Delvisning.dragstarter`), og dragene er deler bare for den som ber om ett
 * av dem — som når hvert drag skal ha sin egen rute på arket.
 *
 * Alt her er rene funksjoner som både skjermkartet, postbeskrivelsen,
 * løypeleggeren og PDF-utskriften deler.
 */
import { førsteNummer } from './etikett'
import { alleVarianter } from './gafling'
import { courseLength } from './ppen'
import { strekkmål } from './strekkmal'
import { legNøkkel, legOppslag, punktLangs, banelengde, strekkbiter } from './legs'
import type { Strekkstykke } from './postnummer'
import type { Control, Course, Delvalg, EventData, Leg, Punkt, Utskrift } from './types'

export interface Løypedel {
  /** 0-indeksert delnummer (0 = Del 1, 1 = Del 2, …). */
  del: number
  /** Totalt antall deler i løypa. */
  antall: number
  /** Første indeks i `course.controlIds` som hører til denne delen. */
  fraIndeks: number
  /** Siste indeks i `course.controlIds` (inklusiv) som hører til denne delen. */
  tilIndeks: number
  /** Post-id-ene i denne delen, i rekkefølge. */
  controlIds: string[]
  /** Nummeret på den første vanlige posten som stemples i denne delen. */
  førstePostnummer: number
  /**
   * Sant når første post i delen er en vanlig post som brukes som
   * kartbytte-start (tegnes som trekant i ring på denne delen).
   */
  starterPåKartbyttePost: boolean
  /** Satt når delen slutter ved et kartbytte (dvs. alle deler unntatt den siste). */
  slutterMedKartbytte?: {
    påVanligPost: boolean
    vending: boolean
  }
  /** Delen er et drag i en intervalløype: løypa deles bare når dragene vises hver for seg. */
  drag: boolean
  /** Lengden på bare denne delen i meter. */
  lengdeM: number
  /** Om målposten i løypa likevel skal tegnes på kartet i denne delen. */
  visMål: boolean
}

export interface Delvisning {
  /** Postene som tegnes med strekk mellom seg i denne visningen. */
  poster: Control[]
  /** Plassen hver av `poster` har i `course.controlIds`. */
  plasser: number[]
  /** Nummeret løperen er kommet til ved hver av `poster`, regnet over hele løypa. */
  numre: number[]
  /**
   * Plassene i `poster` der et drag som ikke er med, er hoppet over: det går
   * ikke noe strekk inn til posten (`parIVisningen`).
   */
  hopp: ReadonlySet<number>
  /**
   * Målpost som skal vises på kartet uten strekk (når `part-options show-finish`
   * er slått på for en tidligere del av løypa).
   */
  ekstraMål?: Control
  /** Postnummer per post-id i denne visningen (fortsetter sømløst fra forrige del). */
  sekvens: Map<string, number[]>
  /**
   * Post-id som skal tegnes som kartbytte-start (trekant i ring) på denne
   * delen, eller `null`.
   */
  kartbytteStartId: string | null
  /**
   * Postene der et nytt drag begynner på det samme kartet, med posten hvert av
   * dragene går mot: trekant i ringen i den retningen. En post som er start- og
   * stopp-post flere ganger, har flere.
   */
  dragstarter: ReadonlyMap<string, string[]>
  /** Delen som vises, eller `null` når hele løypa vises samlet. */
  delInfo: Løypedel | null
  /** Dragene som vises, når det er noen av dem og ikke hele løypa. */
  dragvalg: Løypedel[] | null
  /** Totalt antall deler i løypa. */
  antallDeler: number
}

/**
 * Deler en løype opp i Del 1, Del 2, … etter kartbytter (både på vanlige
 * poster og på egne `map-exchange`-poster). En løype uten kartbytte har én del.
 *
 * En intervalløype uten kartbytte deles i dragene (`drag`). Har den også
 * kartbytter, er det de som deler den, og dragene står i delene.
 */
export function løypedeler(event: EventData, løype: Course): Løypedel[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const ider = løype.controlIds
  const mål = strekkmål(event, løype)

  if (ider.length === 0) {
    return [
      {
        del: 0,
        antall: 1,
        fraIndeks: 0,
        tilIndeks: -1,
        controlIds: [],
        førstePostnummer: førsteNummer(løype),
        starterPåKartbyttePost: false,
        drag: false,
        lengdeM: 0,
        visMål: Boolean(løype.delValg?.[0]?.visMål),
      },
    ]
  }

  const påPost = new Map((løype.kartbytter ?? []).map((k) => [k.plass, k]))
  const alle: { indeks: number; påVanligPost: boolean; vending: boolean; drag: boolean }[] = []

  for (let i = 1; i < ider.length - 1; i++) {
    const post = perId.get(ider[i]!)
    if (!post) continue
    if (post.kind === 'map-exchange') {
      alle.push({ indeks: i, påVanligPost: false, vending: false, drag: false })
    } else if (post.kind === 'normal' && påPost.has(i)) {
      alle.push({
        indeks: i,
        påVanligPost: true,
        vending: Boolean(påPost.get(i)?.vending),
        drag: Boolean(påPost.get(i)?.drag),
      })
    }
  }
  const bytter = alle.filter((s) => !s.drag)
  const skiller = bytter.length > 0 ? bytter : alle
  const drag = bytter.length === 0 && alle.length > 0

  const antall = skiller.length + 1
  const ut: Løypedel[] = []
  let start = 0
  let starterPåKartbyttePost = false
  let løpendeNr = førsteNummer(løype)

  for (let d = 0; d < antall; d++) {
    const skille = skiller[d]
    const slutt = skille ? skille.indeks : ider.length - 1
    const delIder = ider.slice(start, slutt + 1)
    const førstePostnummer = løpendeNr

    // Tell vanlige poster som stemples i denne delen (hopp over startposten i
    // del 2+ dersom den er en vanlig post som allerede ble talt i forrige del).
    for (let k = starterPåKartbyttePost ? 1 : 0; k < delIder.length; k++) {
      if (perId.get(delIder[k]!)?.kind === 'normal') løpendeNr++
    }

    ut.push({
      del: d,
      antall,
      fraIndeks: start,
      tilIndeks: slutt,
      controlIds: delIder,
      førstePostnummer,
      starterPåKartbyttePost,
      drag,
      ...(skille
        ? { slutterMedKartbytte: { påVanligPost: skille.påVanligPost, vending: skille.vending } }
        : {}),
      lengdeM: courseLength(delIder, perId, event.mapScale, mål),
      visMål: Boolean(løype.delValg?.[d]?.visMål),
    })

    if (skille) {
      start = skille.indeks
      starterPåKartbyttePost = skille.påVanligPost
    }
  }

  return ut
}

/** Sant når løypa har minst én kartvending (`map-flip="true"`). */
export function harKartvending(løype: Course | null): boolean {
  return Boolean(løype?.kartbytter?.some((k) => k.vending))
}

/** Om noe som er satt til bestemte deler av løypa (`deler`), er med når `del` vises. */
export function delErMed(deler: readonly number[] | undefined, del: Delvalg | null | undefined): boolean {
  if (!deler || deler.length === 0 || del === undefined || del === null) return true
  return typeof del === 'number' ? deler.includes(del) : del.some((d) => deler.includes(d))
}

/**
 * Dragene som er valgt når `del` er en liste, i rekkefølge, eller `null` når
 * hele løypa vises: løypa har ikke drag, ingen av dem finnes, eller alle er med.
 */
export function valgteDrag(
  event: EventData,
  løype: Course,
  del: Delvalg | null | undefined,
): Løypedel[] | null {
  if (del === undefined || del === null || typeof del === 'number') return null
  const deler = løypedeler(event, løype)
  if (!deler[0]?.drag) return null
  const med = deler.filter((d) => del.includes(d.del))
  return med.length > 0 && med.length < deler.length ? med : null
}

/** «Drag 1–2», eller «Drag 1, 3» når de ikke følger hverandre. `drag` er fra 0. */
export function dragnavn(drag: readonly number[]): string {
  const sortert = [...new Set(drag)].sort((a, b) => a - b)
  const biter: [number, number][] = []
  for (const d of sortert) {
    const siste = biter.at(-1)
    if (siste && d === siste[1] + 1) siste[1] = d
    else biter.push([d, d])
  }
  return `Drag ${biter.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}–${b + 1}`)).join(', ')}`
}

/**
 * Bygger alt som trengs for å vise eller tegne en løype (eller én bestemt del
 * av den, eller noen av dragene i en intervalløype): postlista, postnumrene,
 * eventuell kartbytte-start og ekstra mål.
 */
export function delvisning(
  event: EventData,
  løype: Course,
  del: Delvalg | null | undefined,
): Delvisning {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const deler = løypedeler(event, løype)
  const dragvalg = valgteDrag(event, løype, del)
  const gyldigDel = typeof del === 'number' && del >= 0 && del < deler.length ? deler[del]! : null

  const ider = løype.controlIds
  // Bitene av løypa som vises. Drag som følger hverandre, henger sammen.
  const biter: { fra: number; til: number; påPost: boolean }[] = []
  for (const d of dragvalg ?? (gyldigDel ? [gyldigDel] : [])) {
    const forrige = biter.at(-1)
    if (forrige && forrige.til === d.fraIndeks) forrige.til = d.tilIndeks
    else biter.push({ fra: d.fraIndeks, til: d.tilIndeks, påPost: d.starterPåKartbyttePost })
  }
  if (biter.length === 0) biter.push({ fra: 0, til: ider.length - 1, påPost: false })

  // Nummeret hver plass har i hele løypa.
  let løpende = førsteNummer(løype) - 1
  const numre = ider.map((id) => (perId.get(id)?.kind === 'normal' ? ++løpende : løpende))

  const poster: Control[] = []
  const plasser: number[] = []
  const hopp = new Set<number>()
  const sekvens = new Map<string, number[]>()
  const dragstarter = new Map<string, string[]>()
  const dragplasser = new Set((løype.kartbytter ?? []).filter((k) => k.drag).map((k) => k.plass))
  let kartbytteStartId: string | null = null
  biter.forEach((bit, b) => {
    for (let i = bit.fra; i <= bit.til; i++) {
      const post = perId.get(ider[i]!)
      if (!post) continue
      const først = i === bit.fra
      // Posten biten begynner på, hører til draget før: den har trekant, men ikke nummer.
      const startpost = først && bit.påPost
      if (først && b > 0) hopp.add(poster.length)
      if (startpost && b === 0) kartbytteStartId = post.id
      // Den første posten i en del har trekanten fra før, og fra den siste går ingen videre.
      if (i < bit.til && ((!først && dragplasser.has(i)) || (startpost && b > 0))) {
        dragstarter.set(post.id, [...(dragstarter.get(post.id) ?? []), ider[i + 1]!])
      }
      if (post.kind === 'normal' && !startpost) {
        sekvens.set(post.id, [...(sekvens.get(post.id) ?? []), numre[i]!])
      }
      poster.push(post)
      plasser.push(i)
    }
  })

  // Vis målposten uten strekk dersom delvalg ber om det og målet ikke allerede er i delen.
  let ekstraMål: Control | undefined
  if (gyldigDel?.visMål && !poster.some((c) => c.kind === 'finish')) {
    const målId = [...løype.controlIds].reverse().find((id) => perId.get(id)?.kind === 'finish')
    if (målId) ekstraMål = perId.get(målId)
  }

  return {
    poster,
    plasser,
    numre: plasser.map((i) => numre[i]!),
    hopp,
    ...(ekstraMål ? { ekstraMål } : {}),
    sekvens,
    kartbytteStartId,
    dragstarter,
    delInfo: gyldigDel,
    dragvalg,
    antallDeler: deler.length,
  }
}

/** Postene to og to der løypa går mellom dem: ikke over et drag som ikke er med. */
export function parIVisningen(
  poster: readonly Control[],
  hopp?: ReadonlySet<number>,
): (readonly [Control, Control])[] {
  return poster.slice(1).flatMap((til, i) => (hopp?.has(i + 1) ? [] : [[poster[i]!, til] as const]))
}

/**
 * Utskriftsoppsettet for en løype eller en bestemt del av den.
 * Har delen sitt eget `<print-area part="N">`, brukes utsnittet og arket derfra,
 * mens målestokken arves fra løypa om delen ikke har satt en egen.
 */
export function utskriftForDel(
  event: EventData,
  løypeId: string | null,
  del?: Delvalg | null,
): Utskrift | undefined {
  if (løypeId === null) return event.utskrift
  const løype = event.courses.find((c) => c.id === løypeId)
  if (!løype) return undefined
  if (typeof del === 'number' && løype.delUtskrift?.[del]) {
    const d = løype.delUtskrift[del]!
    return {
      ...d,
      ...(d.målestokk ?? løype.utskrift?.målestokk
        ? { målestokk: d.målestokk ?? løype.utskrift?.målestokk }
        : {}),
    }
  }
  return løype.utskrift
}

/**
 * Merkinga som gjelder på et strekk når kartet tegnes: strekk fra en
 * `map-issue`-post til `start` er alltid merket løype i terrenget (stiplet
 * linje), slik Purple Pen tegner det.
 */
export function effektivtStrekk(fra: Control, til: Control, leg?: Leg): Leg | undefined {
  if (fra.kind === 'map-issue' && (!leg || leg.merking === 'ingen')) {
    return {
      fromId: fra.id,
      toId: til.id,
      bends: leg?.bends ?? [],
      ...(leg?.klipp ? { klipp: leg.klipp } : {}),
      ...(leg?.kartutdelingPunkt ? { kartutdelingPunkt: leg.kartutdelingPunkt } : {}),
      merking: 'hele',
    }
  }
  return leg
}

/**
 * Posisjon og vinkel (grader mot klokka fra øst) for kartutdelingssymboler
 * midt på strekk (`<flagging kind="map-issue-middle">`) langs en postrekke.
 */
export function kartutdelingerPåStrekk(
  poster: Control[],
  legs: Map<string, Leg>,
  posisjon: (c: Control) => Punkt = (c) => ({ x: c.x, y: c.y }),
): { fromId: string; toId: string; punkt: Punkt; vinkel: number }[] {
  const ut: { fromId: string; toId: string; punkt: Punkt; vinkel: number }[] = []
  for (let i = 1; i < poster.length; i++) {
    const fra = poster[i - 1]!
    const til = poster[i]!
    const leg = legs.get(legNøkkel(fra.id, til.id))
    const p = leg?.kartutdelingPunkt
    if (!p) continue
    // Vinkelen langs strekket i dette punktet, pluss 90° så streken krysser løypa.
    const linje = [posisjon(fra), ...(leg?.bends ?? []), posisjon(til)]
    const vinkel = vinkelPåLinje(linje, p)
    ut.push({ fromId: fra.id, toId: til.id, punkt: p, vinkel })
  }
  return ut
}

/** Retningen vinkelrett på linja i det leddet som ligger nærmest `p`, i grader. */
export function vinkelPåLinje(linje: Punkt[], p: Punkt): number {
  let bestDist = Infinity
  let bestVinkel = 0
  for (let i = 1; i < linje.length; i++) {
    const a = linje[i - 1]!
    const b = linje[i]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l2 = dx * dx + dy * dy
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
    const proj = { x: a.x + t * dx, y: a.y + t * dy }
    const d = Math.hypot(p.x - proj.x, p.y - proj.y)
    if (d < bestDist) {
      bestDist = d
      bestVinkel = (Math.atan2(dy, dx) * 180) / Math.PI + 90
    }
  }
  return ((bestVinkel % 360) + 360) % 360
}

/** Retningen ut fra en `map-issue`- eller `start`/`map-exchange`-post, i grader. */
export function retningUtFraPost(
  poster: Control[],
  indeks: number,
  legs: Map<string, Leg>,
  posisjon: (c: Control) => Punkt = (c) => ({ x: c.x, y: c.y }),
): number | null {
  const post = poster[indeks]
  const neste = poster[indeks + 1]
  return post && neste ? retningMot(post, neste, legs, posisjon) : null
}

/** Retningen strekket fra `post` til `neste` går ut i, i grader. */
function retningMot(
  post: Control,
  neste: Control,
  legs: Map<string, Leg>,
  posisjon: (c: Control) => Punkt = (c) => ({ x: c.x, y: c.y }),
): number | null {
  const p = posisjon(post)
  const leg = legs.get(legNøkkel(post.id, neste.id))
  const mot = leg?.bends[0] ?? posisjon(neste)
  if (mot.x === p.x && mot.y === p.y) return null
  return (((Math.atan2(mot.y - p.y, mot.x - p.x) * 180) / Math.PI) % 360 + 360) % 360
}

/**
 * Retningene ut fra en start, én for hver gang løypa går ut fra den. Er den i
 * bruk to ganger, som ved vekslingspunktene i en tsjekkisk stafett, tegnes én
 * trekant for hver vei. Retninger som er nesten like, regnes som én.
 */
export function starttrekanter(
  poster: Control[],
  postId: string,
  legs: Map<string, Leg>,
  posisjon?: (c: Control) => Punkt,
): number[] {
  return trekantretninger(
    poster,
    postId,
    poster.flatMap((c, i) => (c.id === postId && poster[i + 1] ? [poster[i + 1]!.id] : [])),
    legs,
    posisjon,
  )
}

/** Retningene fra posten mot hver av postene `mot`; de som gir samme trekant, regnes som én. */
export function trekantretninger(
  poster: Control[],
  postId: string,
  mot: readonly string[],
  legs: Map<string, Leg>,
  posisjon?: (c: Control) => Punkt,
): number[] {
  if (mot.length === 0) return []
  const post = poster.find((c) => c.id === postId)
  const ut: number[] = []
  mot.forEach((id) => {
    const neste = poster.find((c) => c.id === id)
    const v = post && neste ? retningMot(post, neste, legs, posisjon) : null
    // Trekanten ser lik ut for hver tredel av en omdreining.
    if (v !== null && !ut.some((u) => Math.abs((((v - u) % 120) + 180) % 120 - 60) < 5)) ut.push(v)
  })
  return ut
}

/**
 * Midtpunktet langs et strekk — foreslått plass når man legger til
 * kartutdeling midt på strekket.
 */
export function midtpunktPåStrekk(
  event: EventData,
  fromId: string,
  toId: string,
  courseId?: string,
): Punkt | null {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const fra = perId.get(fromId)
  const til = perId.get(toId)
  if (!fra || !til) return null
  const leg = legOppslag(event.legs ?? [], courseId).get(legNøkkel(fromId, toId))
  const punkter = [fra, ...(leg?.bends ?? []), til]
  return punktLangs(punkter, banelengde(punkter) / 2)
}

/** Delnavn for visning: «Lang – Del 1» (eller «– Drag 1»), eller bare løypenavnet uten deler. */
export function delNavn(løypeNavn: string, del: number, antall: number, drag = false): string {
  return antall > 1 ? `${løypeNavn} – ${drag ? 'Drag' : 'Del'} ${del + 1}` : løypeNavn
}

/** Et drag i en intervalløype. */
export interface Drag {
  /** Første og siste plass i `course.controlIds`. */
  fra: number
  til: number
  lengdeM: number
  /** Antall vanlige poster løperen tar i draget, med den det slutter på. */
  poster: number
}

/**
 * Dragene i en løype, delt der det er en start- og stopp-post, og ved
 * kartbytter. En løype uten start- og stopp-poster har ingen.
 */
export function dragILøypa(event: EventData, løype: Course): Drag[] {
  const plasser = (løype.kartbytter ?? []).filter((k) => k.drag).map((k) => k.plass)
  if (plasser.length === 0) return []
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const ider = løype.controlIds
  const mål = strekkmål(event, løype)
  const andre = (løype.kartbytter ?? []).filter((k) => !k.drag).map((k) => k.plass)
  const egne = ider.flatMap((id, i) => (perId.get(id)?.kind === 'map-exchange' ? [i] : []))
  const kanter = [...new Set([0, ...plasser, ...andre, ...egne, ider.length - 1])]
    .filter((p) => p >= 0 && p < ider.length)
    .sort((a, b) => a - b)
  return kanter.slice(1).map((til, i) => {
    const fra = kanter[i]!
    return {
      fra,
      til,
      lengdeM: courseLength(ider.slice(fra, til + 1), perId, event.mapScale, mål),
      poster: ider.slice(fra + 1, til + 1).filter((id) => perId.get(id)?.kind === 'normal').length,
    }
  })
}

/** Et drag i alle variantene av en løype: postene det går mellom, og fra det minste til det største. */
export interface Dragspenn {
  /** Post-id-ene draget begynner og slutter på; flere når variantene er ulike. */
  fra: string[]
  til: string[]
  poster: { min: number; maks: number }
  lengdeM: { min: number; maks: number }
}

/**
 * Dragene i løypa, slått sammen over variantene når den er gaflet: drag 1 i
 * alle, så drag 2. Med `variantKode` bare dragene i den varianten.
 */
export function dragoversikt(event: EventData, løype: Course, variantKode?: string | null): Dragspenn[] {
  const varianter = alleVarianter(event, løype).filter((v) => !variantKode || v.kode === variantKode)
  const løyper: Course[] =
    varianter.length > 0
      ? varianter.map((v) => ({ ...løype, controlIds: v.controlIds, kartbytter: v.kartbytter }))
      : [løype]
  const ut: Dragspenn[] = []
  for (const l of løyper) {
    dragILøypa(event, l).forEach((d, i) => {
      const fra = l.controlIds[d.fra]!
      const til = l.controlIds[d.til]!
      const s = ut[i]
      if (!s) {
        ut[i] = {
          fra: [fra],
          til: [til],
          poster: { min: d.poster, maks: d.poster },
          lengdeM: { min: d.lengdeM, maks: d.lengdeM },
        }
        return
      }
      if (!s.fra.includes(fra)) s.fra.push(fra)
      if (!s.til.includes(til)) s.til.push(til)
      s.poster = { min: Math.min(s.poster.min, d.poster), maks: Math.max(s.poster.maks, d.poster) }
      s.lengdeM = { min: Math.min(s.lengdeM.min, d.lengdeM), maks: Math.max(s.lengdeM.maks, d.lengdeM) }
    })
  }
  return ut
}

/** «2», eller «2–3» når variantene er ulike. */
const spenntekst = (min: string, maks: string) => (min === maks ? min : `${min}–${maks}`)

/** Lengden på et drag til skjermen: «0,45 km», eller «1,12–1,30 km» når variantene er ulike. */
export function draglengde(d: Dragspenn): string {
  const km = (m: number) => (m / 1000).toFixed(2).replace('.', ',')
  return `${spenntekst(km(d.lengdeM.min), km(d.lengdeM.maks))} km`
}

/** Antall poster i et drag: «3», eller «2–3». */
export const dragposter = (d: Dragspenn): string => spenntekst(String(d.poster.min), String(d.poster.maks))

/** Raden under en start- og stopp-post når den står med tekst: «Drag 2 · 1,2 km». */
export function dragtekst(drag: readonly Drag[], plass: number): string {
  const i = drag.findIndex((d) => d.fra === plass)
  if (i < 0) return 'Nytt drag'
  return `Drag ${i + 1} · ${(drag[i]!.lengdeM / 1000).toFixed(1).replace('.', ',')} km`
}

export interface LøypeStrekkGeometri {
  /**
   * Retningspunkter langs strekkene inn og ut av hver post (første/siste
   * knekkpunkt når strekket har knekk, samlet over alle passeringer av posten).
   */
  naboer: Map<string, Punkt[]>
  /** Alle tegnede strekkstykker i løypa, slik nummerplasseringen ser dem. */
  strekk: Strekkstykke[]
}

/**
 * Bygger strekkgeometrien for en hel løype (eller én del av den) til
 * postnummerplasseringen: alle tegnede linjestykker med knekk og klipp, pluss
 * retningene ut fra hver post.
 *
 * Kartet, løypeleggeren og PDF-tegneren bruker samme funksjon, så alle tre
 * alltid plasserer numrene på nøyaktig samme sted.
 */
export function løypeStrekkGeometri(
  poster: Control[],
  legs: Map<string, Leg>,
  strekkutt: (kind: Control['kind']) => number,
  posisjon: (c: Control) => Punkt = (c) => ({ x: c.x, y: c.y }),
  /** Valgfrie eksplisitte strekkpar (brukes i «Alle varianter» for gaflinger). */
  strekkPar?: { fromId: string; toId: string }[],
): LøypeStrekkGeometri {
  const naboer = new Map<string, Punkt[]>()
  const leggTilNabo = (id: string, p: Punkt) => {
    const liste = naboer.get(id)
    if (liste) liste.push(p)
    else naboer.set(id, [p])
  }

  const perId = strekkPar ? new Map(poster.map((c) => [c.id, c])) : null
  const par: readonly (readonly [Control, Control])[] = strekkPar
    ? strekkPar
        .map(({ fromId, toId }) => [perId!.get(fromId), perId!.get(toId)] as const)
        .filter((p): p is readonly [Control, Control] => Boolean(p[0] && p[1]))
    : poster.slice(1).map((til, i) => [poster[i]!, til] as const)

  const strekk: Strekkstykke[] = []
  for (const [fra, til] of par) {
    const pFra = posisjon(fra)
    const pTil = posisjon(til)
    const leg = effektivtStrekk(fra, til, legs.get(legNøkkel(fra.id, til.id)))
    const bends = leg?.bends ?? []

    leggTilNabo(fra.id, bends[0] ?? pTil)
    leggTilNabo(til.id, bends[bends.length - 1] ?? pFra)

    const fraRadius = strekkutt(fra.kind)
    const tilRadius = strekkutt(til.kind)
    const biter = strekkbiter(pFra, pTil, fraRadius, tilRadius, leg)
    for (const bit of biter) {
      for (let j = 1; j < bit.punkter.length; j++) {
        const a = bit.punkter[j - 1]!
        const b = bit.punkter[j]!
        // Uten knekk hører hele strekket til begge endepostene. Med knekk er
        // bare stykkene som faktisk møter en ring egne for den posten — et
        // knekk som svinger tilbake mot posten behandles som et annet strekk.
        const vedFra =
          bends.length === 0 || Math.hypot(a.x - pFra.x, a.y - pFra.y) <= fraRadius + 1e-3
        const vedTil =
          bends.length === 0 || Math.hypot(b.x - pTil.x, b.y - pTil.y) <= tilRadius + 1e-3
        strekk.push({
          fra: a,
          til: b,
          ...(vedFra ? { fraId: fra.id } : {}),
          ...(vedTil ? { tilId: til.id } : {}),
        })
      }
    }
  }

  return { naboer, strekk }
}
