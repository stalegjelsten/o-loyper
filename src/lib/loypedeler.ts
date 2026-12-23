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
import { courseLength } from './ppen'
import { legNøkkel, legOppslag, punktLangs, banelengde, strekkbiter } from './legs'
import type { Strekkstykke } from './postnummer'
import type { Control, Course, EventData, Leg, Punkt, Utskrift } from './types'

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
   * Postene der et nytt drag begynner på det samme kartet, med plassene i
   * `poster` de gjør det på: trekant i ringen, mot neste post. En post som er
   * start- og stopp-post flere ganger, har flere plasser.
   */
  dragstarter: ReadonlyMap<string, number[]>
  /** Delen som vises, eller `null` når hele løypa vises samlet. */
  delInfo: Løypedel | null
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
  const legs = event.legs ?? []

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
      lengdeM: courseLength(delIder, perId, event.mapScale, legs),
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

/**
 * Bygger alt som trengs for å vise eller tegne en løype (eller én bestemt del
 * av den): postlista, postnumrene, eventuell kartbytte-start og ekstra mål.
 */
export function delvisning(
  event: EventData,
  løype: Course,
  del: number | null | undefined,
): Delvisning {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const deler = løypedeler(event, løype)
  const gyldigDel =
    del !== undefined && del !== null && del >= 0 && del < deler.length ? deler[del]! : null

  const ider = gyldigDel ? gyldigDel.controlIds : løype.controlIds
  const poster: Control[] = []
  const dragstarter = new Map<string, number[]>()
  const dragplasser = new Set((løype.kartbytter ?? []).filter((k) => k.drag).map((k) => k.plass))
  ider.forEach((id, i) => {
    const post = perId.get(id)
    if (!post) return
    // Den første posten i en del har trekanten fra før, og fra den siste går ingen videre.
    if (i > 0 && i < ider.length - 1 && dragplasser.has((gyldigDel?.fraIndeks ?? 0) + i)) {
      dragstarter.set(id, [...(dragstarter.get(id) ?? []), poster.length])
    }
    poster.push(post)
  })

  const sekvens = new Map<string, number[]>()
  let nr = gyldigDel ? gyldigDel.førstePostnummer - 1 : førsteNummer(løype) - 1
  const hoppOverFørste = Boolean(gyldigDel?.starterPåKartbyttePost)

  poster.forEach((post, i) => {
    if (i === 0 && hoppOverFørste) return
    if (post.kind !== 'normal') return
    nr++
    const liste = sekvens.get(post.id)
    if (liste) liste.push(nr)
    else sekvens.set(post.id, [nr])
  })

  const kartbytteStartId =
    gyldigDel?.starterPåKartbyttePost && poster[0] ? poster[0].id : null

  // Vis målposten uten strekk dersom delvalg ber om det og målet ikke allerede er i delen.
  let ekstraMål: Control | undefined
  if (gyldigDel?.visMål && !poster.some((c) => c.kind === 'finish')) {
    const målId = [...løype.controlIds].reverse().find((id) => perId.get(id)?.kind === 'finish')
    if (målId) ekstraMål = perId.get(målId)
  }

  return {
    poster,
    ...(ekstraMål ? { ekstraMål } : {}),
    sekvens,
    kartbytteStartId,
    dragstarter,
    delInfo: gyldigDel,
    antallDeler: deler.length,
  }
}

/**
 * Utskriftsoppsettet for en løype eller en bestemt del av den.
 * Har delen sitt eget `<print-area part="N">`, brukes utsnittet og arket derfra,
 * mens målestokken arves fra løypa om delen ikke har satt en egen.
 */
export function utskriftForDel(
  event: EventData,
  løypeId: string | null,
  del?: number | null,
): Utskrift | undefined {
  if (løypeId === null) return event.utskrift
  const løype = event.courses.find((c) => c.id === løypeId)
  if (!løype) return undefined
  if (del !== undefined && del !== null && løype.delUtskrift?.[del]) {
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
  if (!post || !neste) return null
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
    poster.flatMap((c, i) => (c.id === postId ? [i] : [])),
    legs,
    posisjon,
  )
}

/** Retningene videre fra plassene i `poster`; de som gir samme trekant, regnes som én. */
export function trekantretninger(
  poster: Control[],
  plasser: readonly number[],
  legs: Map<string, Leg>,
  posisjon?: (c: Control) => Punkt,
): number[] {
  const ut: number[] = []
  plasser.forEach((i) => {
    const v = retningUtFraPost(poster, i, legs, posisjon)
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
      lengdeM: courseLength(ider.slice(fra, til + 1), perId, event.mapScale, event.legs ?? []),
      poster: ider.slice(fra + 1, til + 1).filter((id) => perId.get(id)?.kind === 'normal').length,
    }
  })
}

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
