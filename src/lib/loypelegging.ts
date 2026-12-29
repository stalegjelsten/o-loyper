import { visesUtenLøype } from './kutting'
import { courseLength } from './ppen'
import { medSperringer } from './sperring'
import { filId, postId } from './postid'
import {
  filtrerteLedige,
  normalKode,
  type Postregister,
  type Registerfilter,
} from './postregister'
import { legNøkkel, medFulgteKlipp, projiser, punktLangs } from './legs'
import { strekkmål } from './strekkmal'
import { medAvvist, medLovligeVeier, medValg, medVeivalgIder, avrundetStigning, utenLovligVei, veivalgtekst } from './veivalg'
export { punktLangs }
import { KIND_LABEL } from './control'
import { klypestrekk, klyperI, MAKS_KLYPER, medNyeIder, parIRekken, ryddKlyper } from './klypeo'
import { medAndreIder } from './tsjekkiskOppsett'
import { midtlinje } from './korridor'
import { ALLE_POSTER, flyttHvittFelt, flyttILaget, kartfaste, objekterIVisningen } from './layoutverktoy'
import {
  allePostIderILøype,
  alleVarianter,
  finnVariant,
  harGafling,
  byttUtPostIGraf,
  fjernFraVariantGraf,
  fjernGaflingFraLøype,
  leggTilGreinIGafling,
  opprettDiamant,
  dragsteder,
  settByttePåLedd,
  settDragsteder,
  sommerfuglAvSløyfer,
  opprettGafling,
  settInnIGraf,
  settInnIVariantGraf,
  settInnVedPunkt,
  fjernLedd,
  fjernPlassFraGraf,
  variantMedPost,
  flyttLedd,
  gaflFraLedd,
  type Innsettingspunkt,
  slettPostFraGraf,
} from './gafling'
import { erNormensStørrelser } from './kartnorm'
import type {
  Beskrivelsesmodus,
  Control,
  ControlKind,
  Course,
  DescriptionEntry,
  EventData,
  Dragrad,
  KartbyttePåPost,
  Kartobjekt,
  Kartsymbol,
  Leg,
  Løypeart,
  Lengdemåling,
  Løypetype,
  Merking,
  Nummereringsstil,
  Poengkolonne,
  Punkt,
  Ringklipp,
  StafettOppsett,
  Strekklipp,
  Tekstlinje,
  Utskrift,
  Avvistvei,
  Veialternativ,
} from './types'

/**
 * Løypelegging i appen: postene settes i kartet, og løypene bygges av dem.
 *
 * Arbeidsmåten er Purple Pens. Postene er arrangementets, ikke løypas: en post
 * settes én gang og brukes av så mange løyper som vil ha den. «Alle poster» er
 * stedet de settes og flyttes, og hver løype er en rekkefølge gjennom dem — fra
 * start til mål. En post som flyttes, flytter seg i alle løypene samtidig,
 * fordi det er samme post.
 *
 * Alt her er rene funksjoner på et utkast. Utkastet er ikke en versjon: det
 * blir det først når det skrives inn i løypefila, se `skrivLøyperPpen` i
 * lib/ppen.ts. Fram til da kan det angres, forkastes og tas opp igjen uten at
 * laget ser noe til det.
 */
export interface Løypeutkast {
  event: EventData
  /**
   * Høyeste post-id som er brukt, i filas egen nummerrekke.
   *
   * Teller bare oppover, også når en post slettes. Feltarbeidet henger på
   * post-id-en: fikk en ny post id-en til en som nettopp ble slettet, ville
   * avkryssingene til den gamle dukket opp på den nye.
   */
  sistePost: number
  /** Høyeste løype-id som er brukt, av samme grunn. */
  sisteLøype: number
  /**
   * Høyeste id blant spesialobjektene — layout og påtrykk deler nummerrekke i
   * fila. Mangler i utkast lagret før layout kunne lages her.
   */
  sisteObjekt?: number
}

/** Første postkode når ikke noe annet er bestemt — som i Purple Pen. */
export const FØRSTE_KODE = 31

/** Målangivelsen en ny målpost får: ingen merking fra siste post, som i Purple Pen. */
const MÅL_BESKRIVELSE: DescriptionEntry[] = [{ box: 'all', ref: '16.3' }]

/** Raden et obligatorisk kryssingspunkt har i postbeskrivelsen. */
const KRYSSING_BESKRIVELSE: DescriptionEntry[] = [{ box: 'all', ref: '15.3' }]

const høyeste = (ider: string[]): number =>
  Math.max(0, ...ider.map((id) => Number(id)).filter(Number.isFinite))

/** Et utkast som starter der løypa står nå. */
export function startUtkast(event: EventData): Løypeutkast {
  return {
    event,
    sistePost: høyeste(event.controls.map((c) => filId(c.id))),
    sisteLøype: høyeste(event.courses.map((c) => c.id)),
    sisteObjekt: høyesteObjekt(event),
  }
}

function høyesteObjekt(event: EventData): number {
  return høyeste([
    ...(event.objekter ?? []).map((o) => o.id),
    ...(event.symboler ?? []).map((s) => s.id ?? ''),
  ])
}

/** Utkastet med nytt innhold, og løypelengdene regnet om når poster, løyper eller strekk endres. */
function med(utkast: Løypeutkast, nytt: EventData): Løypeutkast {
  const før = utkast.event
  const event = utenLøseKlyper(før, nytt)
  const påvirkerLengde =
    event.controls !== før.controls ||
    event.courses !== før.courses ||
    event.legs !== før.legs ||
    event.veivalg !== før.veivalg ||
    event.mapScale !== før.mapScale
  const ny = { ...utkast, event: påvirkerLengde ? medLengder(event) : event }
  if (event.symboler === før.symboler || !event.symboler) return ny
  // Beltet bak en sperring følger grensa: regnes på nytt, lages eller tas bort.
  let nr = Math.max(ny.sisteObjekt ?? 0, høyesteObjekt(ny.event))
  const symboler = medSperringer(event.symboler, () => String(++nr))
  if (!symboler) return ny
  return { ...ny, event: { ...ny.event, symboler }, sisteObjekt: nr }
}

/** Løypene uten klyper på poster som er tatt ut eller slettet, se `ryddKlyper`. */
function utenLøseKlyper(før: EventData, event: EventData): EventData {
  if (event.courses === før.courses && event.controls === før.controls) return event
  if (!event.courses.some((l) => l.klyper)) return event
  const finnes = new Set(event.controls.map((c) => c.id))
  let endret = false
  const courses = event.courses.map((l) => {
    const ny = ryddKlyper(l, new Set([...l.controlIds, ...(l.ledd ?? []).map((n) => n.postId)]), finnes)
    if (ny !== l) endret = true
    return ny
  })
  return endret ? { ...event, courses } : event
}

/** Løypene med lengden målt på nytt, slik hver av dem er satt til å måles. */
export function medLengder(event: EventData): EventData {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  let endret = false
  const courses = event.courses.map((løype) => {
    const lengthM =
      løype.art === 'poeng'
        ? 0
        : courseLength(løype.controlIds, perId, event.mapScale, strekkmål(event, løype))
    if (lengthM === løype.lengthM) return løype
    endret = true
    return { ...løype, lengthM }
  })
  return endret ? { ...event, courses } : event
}

/**
 * Neste ledige postkode.
 *
 * Med postregisteret fra arrangørsystemet er det den laveste koden klubben har en
 * ledig enhet til — da finnes posten som settes, i kassa. Uten registeret, eller
 * når det er brukt opp, telles det oppover fra 31.
 */
export function nesteKode(
  event: EventData,
  register?: Postregister | null,
  filter?: Registerfilter | null,
): string {
  const brukte = new Set(
    event.controls.map((c) => normalKode(c.code)).filter(Boolean),
  )
  if (register) {
    const filtrert = filtrerteLedige(register, brukte, filter).find((k) =>
      /^\d+$/.test(k),
    )
    if (filtrert) return filtrert
    // Hvis valgt pakke/type er brukt opp, fall tilbake på resten av registeret før fri telling.
    if (filter && (filter.pakkeId || filter.type || filter.bareSatAv)) {
      const ledig = filtrerteLedige(register, brukte).find((k) => /^\d+$/.test(k))
      if (ledig) return ledig
    }
  }
  let n = FØRSTE_KODE
  while (brukte.has(String(n))) n++
  return String(n)
}

/** Setter en ny post i kartet. Gir utkastet og id-en posten fikk. */
export function leggTilPost(
  utkast: Løypeutkast,
  kind: ControlKind,
  p: Punkt,
  register?: Postregister | null,
  filter?: Registerfilter | null,
): { utkast: Løypeutkast; id: string } {
  const nr = utkast.sistePost + 1
  const id = postId('ppen', String(nr))
  const control: Control = {
    id,
    kind,
    x: p.x,
    y: p.y,
    descriptions:
      kind === 'finish'
        ? MÅL_BESKRIVELSE
        : kind === 'crossing-point'
          ? KRYSSING_BESKRIVELSE
          : [],
  }
  if (kind === 'crossing-point') control.orientation = 0
  if (kind === 'normal') control.code = nesteKode(utkast.event, register, filter)
  return {
    utkast: {
      ...med(utkast, {
        ...utkast.event,
        controls: [...utkast.event.controls, control],
      }),
      sistePost: nr,
    },
    id,
  }
}

function endrePost(
  utkast: Løypeutkast,
  id: string,
  endring: (c: Control) => Control,
): Løypeutkast {
  return med(utkast, {
    ...utkast.event,
    controls: utkast.event.controls.map((c) => (c.id === id ? endring(c) : c)),
  })
}

export function flyttPost(utkast: Løypeutkast, id: string, p: Punkt): Løypeutkast {
  return endrePost(utkast, id, (c) => ({ ...c, x: p.x, y: p.y }))
}

/**
 * Dreier et kryssingspunkt: grader mot klokka fra kartets øst, langs gjerdet
 * eller grensa som krysses.
 */
export function settRetning(utkast: Løypeutkast, id: string, grader: number): Løypeutkast {
  const v = ((grader % 360) + 360) % 360
  return endrePost(utkast, id, (c) => (c.orientation === v ? c : { ...c, orientation: v }))
}

/**
 * Retningen et kryssingspunkt får når det settes inn i en løype: på tvers av
 * veien løperen kommer, så åpningen i symbolet peker langs løypa.
 */
export function retningILøypa(event: EventData, løypeId: string, id: string): number | null {
  const løype = event.courses.find((l) => l.id === løypeId)
  const plass = løype?.controlIds.indexOf(id) ?? -1
  if (!løype || plass < 0) return null
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const fra = perId.get(løype.controlIds[plass - 1] ?? '') ?? perId.get(id)
  const til = perId.get(løype.controlIds[plass + 1] ?? '') ?? perId.get(id)
  if (!fra || !til || (fra.x === til.x && fra.y === til.y)) return null
  const langs = (Math.atan2(til.y - fra.y, til.x - fra.x) * 180) / Math.PI
  return (((langs - 90) % 180) + 180) % 180
}

export function settKode(utkast: Løypeutkast, id: string, kode: string): Løypeutkast {
  const ren = kode.trim()
  return endrePost(utkast, id, (c) => ({ ...c, code: ren || undefined }))
}

export function settBeskrivelse(
  utkast: Løypeutkast,
  id: string,
  rad: DescriptionEntry[],
): Løypeutkast {
  return endrePost(utkast, id, (c) => ({ ...c, descriptions: rad }))
}

/**
 * Sletter en post — fra kartet og fra alle løypene den sto i.
 *
 * Strekk med knekk til eller fra posten går med: en knekk hører til veien
 * mellom to bestemte poster, og uten den ene er det ingen vei igjen.
 */
export function slettPost(utkast: Løypeutkast, id: string): Løypeutkast {
  const event = utkast.event
  return med(utkast, {
    ...event,
    controls: event.controls.filter((c) => c.id !== id),
    courses: event.courses.map((l) => {
      if (l.ledd?.some((n) => n.postId === id)) return slettPostFraGraf(l, id)
      if (!l.controlIds.includes(id)) return l
      const nyIder: string[] = []
      const nyKartbytter: KartbyttePåPost[] = []
      const perPlass = new Map((l.kartbytter ?? []).map((k) => [k.plass, k]))
      l.controlIds.forEach((cid, i) => {
        if (cid === id) return
        if (nyIder.length > 0 && nyIder.at(-1) === cid) return
        const bytte = perPlass.get(i)
        if (bytte) nyKartbytter.push({ ...bytte, plass: nyIder.length })
        nyIder.push(cid)
      })
      const { kartbytter: _g, poeng: gPoeng, ...resten } = l
      const nyPoeng = gPoeng ? { ...gPoeng } : undefined
      if (nyPoeng) delete nyPoeng[id]
      const gyldige = nyKartbytter.filter((k) => k.plass > 0 && k.plass < nyIder.length - 1)
      return {
        ...resten,
        controlIds: nyIder,
        ...(gyldige.length > 0 ? { kartbytter: gyldige } : {}),
        ...(nyPoeng && Object.keys(nyPoeng).length > 0 ? { poeng: nyPoeng } : {}),
      }
    }),
    ...(event.legs
      ? { legs: event.legs.filter((s) => s.fromId !== id && s.toId !== id) }
      : {}),
    ...(event.veivalg
      ? { veivalg: event.veivalg.filter((s) => s.fromId !== id && s.toId !== id) }
      : {}),
  })
}

/** Alle poster som ikke inngår i noen løype. */
export function ubruktePoster(event: EventData): Control[] {
  const brukt = bruk(event)
  return event.controls.filter((c) => !brukt.has(c.id))
}

/**
 * Sletter alle poster som ikke står i noen løype — Purple Pens «Remove Unused
 * Controls». Strekk som peker til dem ryddes med.
 */
export function slettUbruktePoster(utkast: Løypeutkast): Løypeutkast {
  const fjernes = new Set(ubruktePoster(utkast.event).map((c) => c.id))
  if (fjernes.size === 0) return utkast
  const event = utkast.event
  return med(utkast, {
    ...event,
    controls: event.controls.filter((c) => !fjernes.has(c.id)),
    ...(event.legs
      ? { legs: event.legs.filter((s) => !fjernes.has(s.fromId) && !fjernes.has(s.toId)) }
      : {}),
    ...(event.veivalg
      ? { veivalg: event.veivalg.filter((s) => !fjernes.has(s.fromId) && !fjernes.has(s.toId)) }
      : {}),
  })
}

/**
 * Omnummererer alle vanlige poster fra `startKode` og oppover — Purple Pens
 * «Change Control Codes».
 *
 * Med `rekkefølge: 'løyper'` (standard) nummereres postene i den rekkefølgen
 * de først dukker opp gjennom løypene, med ubrukte poster til slutt. Med
 * `'koder'` beholdes dagens koderekkefølge. Slås `brukRegister` på, hentes
 * kodene fra klubbens ledige postenheter fra `startKode` og oppover.
 */
export function omnummererPoster(
  utkast: Løypeutkast,
  valg: {
    startKode: number
    rekkefølge?: 'løyper' | 'koder'
    register?: Postregister | null
    brukRegister?: boolean
    registerFilter?: Registerfilter | null
  },
): Løypeutkast {
  const startKode = Math.max(1, Math.floor(valg.startKode))
  const vanlige = utkast.event.controls.filter((c) => c.kind === 'normal')
  if (vanlige.length === 0) return utkast

  const kodeSort = (a: Control, b: Control) => {
    const na = Number(normalKode(a.code))
    const nb = Number(normalKode(b.code))
    const fa = Number.isFinite(na) && na > 0
    const fb = Number.isFinite(nb) && nb > 0
    if (fa && fb && na !== nb) return na - nb
    if (fa !== fb) return fa ? -1 : 1
    return (a.code ?? '').localeCompare(b.code ?? '', 'nb', { numeric: true }) || a.id.localeCompare(b.id)
  }

  let ordnet: Control[]
  if (valg.rekkefølge === 'koder') {
    ordnet = [...vanlige].sort(kodeSort)
  } else {
    const plass = new Map<string, number>()
    let nr = 0
    for (const l of utkast.event.courses) {
      for (const id of l.controlIds) {
        if (!plass.has(id)) plass.set(id, nr++)
      }
    }
    ordnet = [...vanlige].sort((a, b) => {
      const pa = plass.get(a.id)
      const pb = plass.get(b.id)
      if (pa !== undefined && pb !== undefined) return pa - pb
      if (pa !== undefined) return -1
      if (pb !== undefined) return 1
      return kodeSort(a, b)
    })
  }

  const ledigeFraRegister =
    valg.brukRegister && valg.register
      ? filtrerteLedige(valg.register, [], valg.registerFilter)
          .filter((k) => /^\d+$/.test(k) && Number(k) >= startKode)
          .sort((a, b) => Number(a) - Number(b))
      : []

  const nyKode = new Map<string, string>()
  const brukt = new Set<string>()
  let neste = startKode
  for (const post of ordnet) {
    let kode = ledigeFraRegister.shift()
    if (!kode) {
      while (brukt.has(String(neste))) neste++
      kode = String(neste++)
    }
    brukt.add(kode)
    nyKode.set(post.id, kode)
  }

  let endret = false
  const controls = utkast.event.controls.map((c) => {
    const kode = nyKode.get(c.id)
    if (!kode || kode === c.code) return c
    endret = true
    return { ...c, code: kode }
  })
  if (!endret) return utkast
  return med(utkast, { ...utkast.event, controls })
}

/**
 * Bytter ut én post med en annen i alle løyper den står i.
 *
 * Nyttig når en postplass må vrakes og erstattes med en post som alt finnes.
 * Med `slettGammel` fjernes den gamle posten fra kartet i samme grep.
 */
export function byttUtPost(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  slettGammel = false,
): Løypeutkast {
  if (fraId === tilId) return utkast
  const event = utkast.event
  if (
    !event.controls.some((c) => c.id === fraId) ||
    !event.controls.some((c) => c.id === tilId)
  ) {
    return utkast
  }
  const courses = event.courses.map((l) => {
    const harILedd = l.ledd?.some((n) => n.postId === fraId)
    const harKlype = l.klyper?.some((k) => k.post === fraId || k.ekstra === fraId)
    if (!l.controlIds.includes(fraId) && !harILedd && !harKlype) return l
    const grunn = harILedd ? byttUtPostIGraf(l, fraId, tilId) : l
    const bytt = (id: string) => (id === fraId ? tilId : id)
    const medGraf: Course = {
      ...grunn,
      ...(harKlype ? { klyper: medNyeIder(grunn.klyper, bytt) } : {}),
      // Et vekslingspunkt i en tsjekkisk stafett er det også etter byttet.
      ...(grunn.tsjekkisk ? { tsjekkisk: medAndreIder(grunn.tsjekkisk, bytt) } : {}),
    }
    const controlIds = utenNaboDuplikater(medGraf.controlIds.map((id) => (id === fraId ? tilId : id)))
    const nummerplass = medGraf.nummerplass ? { ...medGraf.nummerplass } : undefined
    if (nummerplass && fraId in nummerplass) {
      if (!(tilId in nummerplass)) nummerplass[tilId] = nummerplass[fraId]!
      delete nummerplass[fraId]
    }
    const ringklipp = medGraf.ringklipp ? { ...medGraf.ringklipp } : undefined
    if (ringklipp && fraId in ringklipp) {
      if (!(tilId in ringklipp)) ringklipp[tilId] = ringklipp[fraId]!
      delete ringklipp[fraId]
    }
    const { nummerplass: _g, ringklipp: _r, ...resten } = medGraf
    return {
      ...resten,
      controlIds,
      ...(nummerplass && Object.keys(nummerplass).length > 0 ? { nummerplass } : {}),
      ...(ringklipp && Object.keys(ringklipp).length > 0 ? { ringklipp } : {}),
    }
  })

  let legs = event.legs
  if (legs) {
    const sett = new Set(
      legs
        .filter((s) => s.fromId !== fraId && s.toId !== fraId)
        .map((s) => `${s.courseId ?? ''}|${legNøkkel(s.fromId, s.toId)}`),
    )
    const neste: Leg[] = []
    for (const s of legs) {
      if (s.fromId !== fraId && s.toId !== fraId) {
        neste.push(s)
        continue
      }
      const nyFra = s.fromId === fraId ? tilId : s.fromId
      const nyTil = s.toId === fraId ? tilId : s.toId
      const nøkkel = `${s.courseId ?? ''}|${legNøkkel(nyFra, nyTil)}`
      if (nyFra === nyTil || sett.has(nøkkel)) continue
      sett.add(nøkkel)
      neste.push({ ...s, fromId: nyFra, toId: nyTil })
    }
    legs = neste
  }

  let neste = med(utkast, {
    ...event,
    courses,
    ...(legs ? { legs } : {}),
    ...(event.veivalg
      ? { veivalg: medVeivalgIder(event.veivalg, (id) => (id === fraId ? tilId : id)) }
      : {}),
  })
  if (slettGammel) neste = slettPost(neste, fraId)
  return neste
}

/** Samme post to ganger på rad er ikke et strekk. */
function utenNaboDuplikater(ider: string[]): string[] {
  return ider.filter((id, i) => i === 0 || id !== ider[i - 1])
}

/** Den eneste posten av et slag, om det finnes nøyaktig én. */
function eneste(event: EventData, kind: ControlKind): Control | undefined {
  const funnet = event.controls.filter((c) => c.kind === kind)
  return funnet.length === 1 ? funnet[0] : undefined
}

/**
 * Lager en ny, tom løype.
 *
 * Har arrangementet nøyaktig én start og ett mål, får løypa dem med en gang —
 * slik Purple Pen gjør. Da er det bare postene imellom som gjenstår.
 */
export function nyLøype(
  utkast: Løypeutkast,
  navn: string,
  /** Hvordan lengden på den nye løypa måles, se `lengdeForNyLøype`. */
  lengdemåling?: Lengdemåling,
): { utkast: Løypeutkast; id: string } {
  const nr = utkast.sisteLøype + 1
  const start = eneste(utkast.event, 'start')
  const mål = eneste(utkast.event, 'finish')
  const løype: Course = {
    id: String(nr),
    name: navn.trim() || `Løype ${nr}`,
    controlIds: [start?.id, mål?.id].filter((id): id is string => Boolean(id)),
    lengthM: 0,
    ...(lengdemåling ? { lengdemåling } : {}),
  }
  return {
    utkast: {
      ...med(utkast, {
        ...utkast.event,
        courses: [...utkast.event.courses, løype],
      }),
      sisteLøype: nr,
    },
    id: løype.id,
  }
}

function endreLøypa(
  utkast: Løypeutkast,
  id: string,
  endring: (l: Course) => Course,
): Løypeutkast {
  const courses = utkast.event.courses.map((l) => (l.id === id ? endring(l) : l))
  // Et grep som ikke endret noe, er ikke et steg å angre.
  if (courses.every((l, i) => l === utkast.event.courses[i])) return utkast
  return med(utkast, { ...utkast.event, courses })
}

/**
 * Utskriftsoppsettet for en løype, eller for alle postene når `løypeId` er
 * `null`. `undefined` tar det bort, så utskriften igjen følger løypa.
 *
 * Hver løype har sitt eget, slik Purple Pen har det: en kort løype og en lang
 * løype i samme skog trenger sjelden det samme utsnittet.
 */
export function settUtskrift(
  utkast: Løypeutkast,
  løypeId: string | null,
  utskrift: Utskrift | undefined,
  del?: number | null,
): Løypeutkast {
  const ren = utskrift && (utskrift.område || utskrift.ark || utskrift.målestokk) ? utskrift : undefined
  if (løypeId === null) {
    const { utskrift: _gammel, ...resten } = utkast.event
    return med(utkast, ren ? { ...resten, utskrift: ren } : resten)
  }
  if (del !== undefined && del !== null && del >= 0) {
    return settDelUtskrift(utkast, løypeId, del, ren)
  }
  return endreLøypa(utkast, løypeId, (l) => {
    const { utskrift: _gammel, ...resten } = l
    return ren ? { ...resten, utskrift: ren } : resten
  })
}

/**
 * Setter eller fjerner utskriftsoppsettet for én del av en flerdelt løype
 * (`<print-area part="N">`).
 */
export function settDelUtskrift(
  utkast: Løypeutkast,
  løypeId: string,
  del: number,
  utskrift: Utskrift | undefined,
): Løypeutkast {
  const ren = utskrift && (utskrift.område || utskrift.ark || utskrift.målestokk) ? utskrift : undefined
  return endreLøypa(utkast, løypeId, (l) => {
    const neste = { ...(l.delUtskrift ?? {}) }
    if (ren) neste[del] = ren
    else delete neste[del]
    const { delUtskrift: _g, ...resten } = l
    return Object.keys(neste).length > 0 ? { ...resten, delUtskrift: neste } : resten
  })
}

/**
 * Setter innstillinger for én del av en flerdelt løype (`<part-options>`),
 * som om målposten skal vises på kartet i en tidligere del.
 */
export function settDelValg(
  utkast: Løypeutkast,
  løypeId: string,
  del: number,
  valg: { visMål?: boolean },
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => {
    const neste = { ...(l.delValg ?? {}) }
    if (valg.visMål) neste[del] = { visMål: true }
    else delete neste[del]
    const { delValg: _g, ...resten } = l
    return Object.keys(neste).length > 0 ? { ...resten, delValg: neste } : resten
  })
}

/**
 * Slår kartbytte (eller kartvending) av eller på ved en vanlig post i løypa
 * (`<course-control map-exchange="true" map-flip="true">`). I en gaflet løype
 * er `plass` plassen i varianten `variantKode`, ellers i den første.
 */
export function settKartbyttePåPost(
  utkast: Løypeutkast,
  løypeId: string,
  plass: number,
  valg: { aktiv: boolean; vending?: boolean; drag?: Dragrad; etterSløyfe?: number },
  variantKode?: string | null,
): Løypeutkast {
  const perId = new Map(utkast.event.controls.map((c) => [c.id, c]))
  return endreLøypa(utkast, løypeId, (l) => {
    if (harGafling(l)) {
      // Byttene i en gaflet løype står på leddene i grafen, ikke på plassen i en variant.
      const v = variantKode ? finnVariant(utkast.event, l, variantKode) : alleVarianter(utkast.event, l)[0]
      const leddId = v && plass > 0 && plass < v.leddIder.length - 1 ? v.leddIder[plass] : undefined
      if (!leddId || perId.get(v!.controlIds[plass] ?? '')?.kind !== 'normal') return l
      return settByttePåLedd(
        l,
        leddId,
        valg.aktiv ? (valg.drag ? { drag: valg.drag } : { vending: valg.vending, etterSløyfe: valg.etterSløyfe }) : null,
      )
    }
    if (plass <= 0 || plass >= l.controlIds.length - 1) return l
    const post = perId.get(l.controlIds[plass] ?? '')
    if (!post || post.kind !== 'normal') return l
    const uten = (l.kartbytter ?? []).filter((k) => k.plass !== plass)
    const neste = valg.aktiv
      ? [
          ...uten,
          { plass, ...(valg.drag ? { drag: valg.drag } : valg.vending ? { vending: true } : {}) },
        ].sort((a, b) => a.plass - b.plass)
      : uten
    const { kartbytter: _g, ...resten } = l
    return neste.length > 0 ? { ...resten, kartbytter: neste } : resten
  })
}

/**
 * Stedene (`Dragsted.leddId`) som gir et nytt drag etter hver `antall`. post,
 * uten et siste drag som bare er veien til mål. For en løype uten gafling; i en
 * gaflet løype er postene ikke like mange i alle greinene, se `dragVedGaflingene`.
 */
export function dragHver(event: EventData, løype: Course, antall: number): string[] {
  const vanlige = new Set(event.controls.filter((c) => c.kind === 'normal').map((c) => c.id))
  const mulige = new Set(dragsteder(event, løype).map((s) => s.leddId))
  const steder = løype.controlIds.flatMap((id, i) => (vanlige.has(id) ? [String(i + 1)] : []))
  const steg = Math.max(1, Math.floor(antall))
  return steder.filter((s, i) => (i + 1) % steg === 0 && i < steder.length - 1 && mulige.has(s))
}

/**
 * Gjør løypa til en intervalløype med start- og stopp-post på `steder` (fra
 * `dragsteder`), i stedet for dem den hadde. Uten steder er den en vanlig
 * løype igjen. Kartbytter og gaflinger røres ikke.
 */
export function settDrag(
  utkast: Løypeutkast,
  løypeId: string,
  steder: readonly string[],
  rad: Dragrad,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => settDragsteder(utkast.event, l, steder, rad))
}

/**
 * Endrer hvor kartutdelingssymbolet skal vises på en `map-issue`-post:
 * ved startpunktet (`start`), midt på strekket (`midt`), eller ved starten (`slutt`).
 */
export function settKartutdelingPlass(
  utkast: Løypeutkast,
  postIdInn: string,
  plass: 'start' | 'midt' | 'slutt',
): Løypeutkast {
  return endrePost(utkast, postIdInn, (c) => {
    if (c.kind !== 'map-issue') return c
    const { kartutdelingPlass: _g, ...resten } = c
    return plass === 'start' ? resten : { ...resten, kartutdelingPlass: plass }
  })
}

/**
 * Setter eller fjerner kartutdeling midt på et strekk (`map-issue-middle`).
 * Punktet kan dras langs strekket; `null` fjerner det.
 */
export function settKartutdelingPåStrekk(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  punkt: Punkt | null,
): Løypeutkast {
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const { kartutdelingPunkt: _g, merkeSkille: _m, ...resten } = l
    if (!punkt) return { ...resten, merking: l.merking, ...(l.merkeSkille ? { merkeSkille: l.merkeSkille } : {}) }
    return { ...resten, merking: 'ingen', kartutdelingPunkt: punkt }
  })
}

/**
 * Slår én del av en flerdelt løype av eller på for et layoutobjekt eller symbol.
 * Når alle deler er valgt, slettes deloppføringen for løypa (vises i alle deler).
 */
export function velgDel(
  deler: Record<string, number[]> | undefined,
  løypeId: string,
  antallDeler: number,
  del: number,
  på: boolean,
): Record<string, number[]> | undefined {
  if (antallDeler <= 1) return deler
  const alle = Array.from({ length: antallDeler }, (_, i) => i)
  const nå = deler?.[løypeId]?.length ? deler[løypeId]! : alle
  const ny = på
    ? [...new Set([...nå, del])].filter((d) => d >= 0 && d < antallDeler).sort((a, b) => a - b)
    : nå.filter((d) => d !== del)
  if (ny.length === 0) return deler
  const neste = { ...(deler ?? {}) }
  if (ny.length === antallDeler) delete neste[løypeId]
  else neste[løypeId] = ny
  return Object.keys(neste).length > 0 ? neste : undefined
}

/**
 * Setter eller fjerner utskriftsmålestokken for én løype, uten å røre utsnitt
 * eller arkstørrelse. `undefined` lar løypa følge arrangementets standard.
 */
export function settLøypeMålestokk(
  utkast: Løypeutkast,
  løypeId: string,
  målestokk: number | undefined,
): Løypeutkast {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  if (!løype) return utkast
  const { målestokk: _g, ...resten } = løype.utskrift ?? {}
  const neste: Utskrift | undefined =
    målestokk && målestokk > 0 ? { ...resten, målestokk } : Object.keys(resten).length > 0 ? resten : undefined
  return settUtskrift(utkast, løypeId, neste)
}

/**
 * Endrer utseendet på løypepåtrykket: kartnorm, symbolstørrelsesmodus, egne
 * symbolstørrelser, lilla-blanding og standard utskriftsmålestokk.
 */
export function endreUtseende(
  utkast: Løypeutkast,
  felt: {
    kartnorm?: EventData['kartnorm']
    symbolstørrelse?: EventData['symbolstørrelse']
    symbolforhold?: EventData['symbolforhold']
    blandLilla?: boolean | undefined
    printScale?: number | undefined
  },
): Løypeutkast {
  const ny: EventData = { ...utkast.event }
  if ('kartnorm' in felt) {
    if (felt.kartnorm) ny.kartnorm = felt.kartnorm
    else delete ny.kartnorm
  }
  if ('symbolstørrelse' in felt) {
    if (felt.symbolstørrelse) ny.symbolstørrelse = felt.symbolstørrelse
    else delete ny.symbolstørrelse
  }
  if ('symbolforhold' in felt) {
    if (felt.symbolforhold && !erNormensStørrelser(felt.symbolforhold)) {
      ny.symbolforhold = felt.symbolforhold
    } else {
      delete ny.symbolforhold
    }
  }
  if ('blandLilla' in felt) {
    if (felt.blandLilla !== undefined) ny.blandLilla = felt.blandLilla
    else delete ny.blandLilla
  }
  if ('printScale' in felt) {
    if (felt.printScale && felt.printScale > 0) ny.printScale = felt.printScale
    else delete ny.printScale
  }
  if (!utseendeEndret(utkast.event, ny)) return utkast
  return med(utkast, ny)
}

/**
 * Klassene som går løypa.
 *
 * Purple Pen har ikke et eget felt for dem, så de står i undertittelen, der
 * løypeleggerne skriver dem og arrangørsystemet leser dem (`klasserILøype`). Et
 * klassefelt fra OCAD tas bort, så det ikke går foran det som er skrevet her.
 */
export function settKlasser(utkast: Løypeutkast, id: string, klasser: string[]): Løypeutkast {
  const tekst = [...new Set(klasser.map((k) => k.trim()).filter(Boolean))].join(', ')
  return endreLøypa(utkast, id, (l) => {
    if ((l.undertittel ?? '') === tekst && !l.klasser) return l
    const ny = { ...l }
    delete ny.klasser
    if (tekst) ny.undertittel = tekst
    else delete ny.undertittel
    return ny
  })
}

/** En ny, tom løype med navnet og klassene fra klasseplanen. */
export function nyLøypeFraPlan(
  utkast: Løypeutkast,
  navn: string,
  klasser: string[],
  lengdemåling?: Lengdemåling,
): { utkast: Løypeutkast; id: string } {
  const ny = nyLøype(utkast, ledigLøypenavn(utkast.event, navn.trim()), lengdemåling)
  return { utkast: settKlasser(ny.utkast, ny.id, klasser), id: ny.id }
}

/** Setter hva slags løype det er, og dermed hvilke valg som står framme (lib/loypetype.ts). */
export function settLøypetype(
  utkast: Løypeutkast,
  id: string,
  type: 'vanlig' | Løypetype | 'poeng',
): Løypeutkast {
  const art: Løypeart = type === 'poeng' ? 'poeng' : 'normal'
  const løype = utkast.event.courses.find((l) => l.id === id)
  const u = løype && (løype.art ?? 'normal') !== art ? endreLøype(utkast, id, { art }) : utkast
  return endreLøypa(u, id, (l) => {
    const ny = type === 'vanlig' || type === 'poeng' ? undefined : type
    if (l.løypetype === ny) return l
    const { løypetype: _g, ...resten } = l
    return ny ? { ...resten, løypetype: ny } : resten
  })
}

/** Om valget for kartbytte skal stå ved postene i løypa. */
export function settMedKartbytte(utkast: Løypeutkast, id: string, med: boolean): Løypeutkast {
  return endreLøypa(utkast, id, (l) => {
    if (Boolean(l.medKartbytte) === med) return l
    const { medKartbytte: _g, ...resten } = l
    return med ? { ...resten, medKartbytte: true } : resten
  })
}

/** Navn, klasser, stigning, beskrivelsesmodus, løypeart og nummereringsstil. */
export function endreLøype(
  utkast: Løypeutkast,
  id: string,
  felt: {
    name?: string
    undertittel?: string
    climbM?: number
    /** Stigning regnet av høydemodellen; `climbM` følger den. */
    regnetStigning?: { m: number; grunnlag: string }
    lengdemåling?: Lengdemåling
    beskrivelsesmodus?: Beskrivelsesmodus
    art?: Løypeart
    nummereringsstil?: Nummereringsstil
    førstePostnummer?: number
    poengkolonne?: Poengkolonne | undefined
  },
): Løypeutkast {
  return endreLøypa(utkast, id, (l) => {
    const ny = { ...l }
    if (felt.name !== undefined && felt.name.trim()) ny.name = felt.name.trim()
    if ('undertittel' in felt) ny.undertittel = felt.undertittel?.trim() || undefined
    if ('climbM' in felt) {
      ny.climbM = felt.climbM && felt.climbM > 0 ? felt.climbM : undefined
      // Et tall noen har skrevet, er ikke regnet lenger.
      delete ny.regnetStigning
    }
    if (felt.regnetStigning) {
      ny.regnetStigning = felt.regnetStigning
      ny.climbM = avrundetStigning(felt.regnetStigning.m) || undefined
    }
    if (felt.lengdemåling) ny.lengdemåling = felt.lengdemåling
    if ('beskrivelsesmodus' in felt) {
      if (felt.beskrivelsesmodus && felt.beskrivelsesmodus !== 'symboler') {
        ny.beskrivelsesmodus = felt.beskrivelsesmodus
      } else {
        delete ny.beskrivelsesmodus
      }
    }
    if ('art' in felt) {
      if (felt.art === 'poeng') {
        ny.art = 'poeng'
        ny.lengthM = 0
        // Poengløyper har ikke gafling eller faste strekk; standardetikett er kode.
        delete ny.ledd
        delete ny.førsteLedd
        if (!ny.nummereringsstil) ny.nummereringsstil = 'kode'
      } else {
        delete ny.art
        if (
          ny.nummereringsstil === 'poeng' ||
          ny.nummereringsstil === 'kode-poeng' ||
          ny.nummereringsstil === 'sekvens-poeng'
        ) {
          delete ny.nummereringsstil
        }
      }
    }
    if ('nummereringsstil' in felt) {
      if (felt.nummereringsstil && felt.nummereringsstil !== 'sekvens') {
        ny.nummereringsstil = felt.nummereringsstil
      } else {
        delete ny.nummereringsstil
      }
    }
    if ('førstePostnummer' in felt) {
      const n = Math.floor(felt.førstePostnummer ?? 1)
      if (Number.isInteger(n) && n > 1) ny.førstePostnummer = n
      else delete ny.førstePostnummer
    }
    if ('poengkolonne' in felt) {
      if (felt.poengkolonne) ny.poengkolonne = felt.poengkolonne
      else delete ny.poengkolonne
    }
    return ny
  })
}

/** Setter eller fjerner poengverdien til en post i en poengløype (`points="..."`). */
export function settPostPoeng(
  utkast: Løypeutkast,
  løypeId: string,
  postIdInn: string,
  poeng: number | undefined,
): Løypeutkast {
  const verdi = poeng !== undefined && Number.isFinite(poeng) && poeng > 0 ? Math.round(poeng) : 0
  return endreLøypa(utkast, løypeId, (l) => {
    const neste = { ...(l.poeng ?? {}) }
    if (verdi > 0) neste[postIdInn] = verdi
    else delete neste[postIdInn]
    const { poeng: _g, ...resten } = l
    return Object.keys(neste).length > 0 ? { ...resten, poeng: neste } : resten
  })
}

/**
 * Poengene i en poengløype etter postkodene, slik det ofte gjøres i
 * poengorientering: tierssifferet gir poengene, så 31–39 gir 3 poeng og
 * 41–49 gir 4 (`gange` 10: 30 og 40). Poster uten en kode som tall over 9
 * står som de var.
 */
export function settPoengEtterKode(utkast: Løypeutkast, løypeId: string, gange: 1 | 10): Løypeutkast {
  const påId = new Map(utkast.event.controls.map((c) => [c.id, c]))
  return endreLøypa(utkast, løypeId, (l) => {
    const neste = { ...(l.poeng ?? {}) }
    for (const id of l.controlIds) {
      const c = påId.get(id)
      if (!c || c.kind !== 'normal') continue
      const kode = Number(c.code)
      if (!Number.isInteger(kode) || kode < 10) continue
      neste[id] = Math.floor(kode / 10) * gange
    }
    return { ...l, poeng: neste }
  })
}

/** Legger en egen tekstlinje i postbeskrivelsen for løypa. */
export function leggTilTekstlinje(
  utkast: Løypeutkast,
  løypeId: string,
  linje: Tekstlinje,
): Løypeutkast {
  const tekst = linje.tekst.trim()
  if (!tekst) return utkast
  return endreLøypa(utkast, løypeId, (l) => ({
    ...l,
    tekstlinjer: [
      ...(l.tekstlinjer ?? []),
      {
        plass: linje.plass,
        ...(linje.postId ? { postId: linje.postId } : {}),
        tekst,
      },
    ],
  }))
}

/** Endrer teksten på en tekstlinje i løypas postbeskrivelse. Tom tekst fjerner linja. */
export function endreTekstlinje(
  utkast: Løypeutkast,
  løypeId: string,
  indeks: number,
  tekst: string,
): Løypeutkast {
  const ren = tekst.trim()
  if (!ren) return fjernTekstlinje(utkast, løypeId, indeks)
  return endreLøypa(utkast, løypeId, (l) => {
    const nå = l.tekstlinjer ?? []
    if (indeks < 0 || indeks >= nå.length || nå[indeks]!.tekst === ren) return l
    const tekstlinjer = nå.map((t, i) => (i === indeks ? { ...t, tekst: ren } : t))
    return { ...l, tekstlinjer }
  })
}

/** Tar bort en tekstlinje fra løypas postbeskrivelse. */
export function fjernTekstlinje(
  utkast: Løypeutkast,
  løypeId: string,
  indeks: number,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => {
    const nå = l.tekstlinjer ?? []
    if (indeks < 0 || indeks >= nå.length) return l
    const neste = nå.filter((_, i) => i !== indeks)
    const { tekstlinjer: _g, ...resten } = l
    return neste.length > 0 ? { ...resten, tekstlinjer: neste } : resten
  })
}

/**
 * Slår én løype av eller på for et layoutobjekt eller et symbol. `løyper`
 * uten verdi betyr alle løyper, også de som legges til senere. Den siste
 * løypa kan ikke slås av — et objekt som ikke står i noen løype, ville bare
 * blitt borte. Krysses alle løypene av én for én, blir det en liste over
 * dem; «alle, også nye» settes bare med eget valg.
 */
export function velgLøype(
  løyper: string[] | undefined,
  alleLøyper: string[],
  id: string,
  på: boolean,
): string[] | undefined {
  const nå = løyper && løyper.length > 0 ? løyper : alleLøyper
  const ny = på
    ? alleLøyper.filter((l) => l === id || nå.includes(l))
    : nå.filter((l) => l !== id)
  if (ny.length === 0) return løyper
  return ny
}

/**
 * Løypene med `orden` satt etter plassen de står på, 1 og oppover. Løyper som
 * alt har riktig tall, er de samme objektene som før.
 */
export function nummerert(courses: Course[]): Course[] {
  return courses.map((l, i) => (l.orden === i + 1 ? l : { ...l, orden: i + 1 }))
}

/**
 * Flytter løypa ett steg opp eller ned i løypelista. Rekkefølgen er den
 * løypene står i overalt: i nedtrekket, i utskriften og i Purple Pen.
 */
export function flyttLøype(utkast: Løypeutkast, id: string, steg: -1 | 1): Løypeutkast {
  const courses = [...utkast.event.courses]
  const fra = courses.findIndex((l) => l.id === id)
  const til = fra + steg
  if (fra < 0 || til < 0 || til >= courses.length) return utkast
  ;[courses[fra], courses[til]] = [courses[til]!, courses[fra]!]
  return med(utkast, { ...utkast.event, courses: nummerert(courses) })
}

/**
 * Et navn ingen annen løype har: navnet selv når det er ledig, ellers med et
 * tall bak. Arrangørsystemet og tidtakingen kjenner løypene på navnet, så to
 * løyper med samme navn er to løyper ingen kan skille.
 */
export function ledigLøypenavn(event: EventData, ønsket: string, unntatt?: string): string {
  const tatt = new Set(
    event.courses.filter((l) => l.id !== unntatt).map((l) => l.name.trim().toLowerCase()),
  )
  if (!tatt.has(ønsket.toLowerCase())) return ønsket
  for (let n = 2; ; n++) {
    const forslag = `${ønsket} ${n}`
    if (!tatt.has(forslag.toLowerCase())) return forslag
  }
}

/**
 * En kopi av løypa: de samme postene i samme rekkefølge, med stigning,
 * utsnitt og flyttede postnumre. Påtrykk og layout som sto i originalen, står
 * i kopien også.
 *
 * Klassene følger ikke med. En klasse går én løype, og en kopi med de samme
 * klassene ville vært en feil arrangørsystemet måtte meldt fra om.
 *
 * Kopien er den vanlige måten å lage en ny løype på: B-løypa er A-løypa uten
 * to poster, og nybegynnerløypa deler start, mål og de første postene med
 * alle de andre.
 */
export function dupliserLøype(
  utkast: Løypeutkast,
  id: string,
  navn?: string,
): { utkast: Løypeutkast; id: string } | null {
  const event = utkast.event
  const original = event.courses.find((l) => l.id === id)
  if (!original) return null
  const nr = utkast.sisteLøype + 1
  const nyId = String(nr)
  // Oppsettet av en tsjekkisk stafett hører til grunnløypa, ikke til en kopi.
  const { klasser: _klasser, undertittel: _undertittel, tsjekkisk: _tsjekkisk, ...felles } = original
  const kopi: Course = {
    ...felles,
    id: nyId,
    name: ledigLøypenavn(event, navn?.trim() || `${original.name} kopi`),
    ...(original.løypetype === 'tsjekkisk' ? { løypetype: undefined } : {}),
    controlIds: [...original.controlIds],
    ...(original.nummerplass ? { nummerplass: { ...original.nummerplass } } : {}),
    ...(original.ringklipp
      ? {
          ringklipp: Object.fromEntries(
            Object.entries(original.ringklipp).map(([id, k]) => [id, k.map((b) => ({ ...b }))]),
          ),
        }
      : {}),
    ...(original.poeng ? { poeng: { ...original.poeng } } : {}),
    ...(original.kartbytter ? { kartbytter: original.kartbytter.map((k) => ({ ...k })) } : {}),
    ...(original.delUtskrift ? { delUtskrift: { ...original.delUtskrift } } : {}),
    ...(original.delValg ? { delValg: { ...original.delValg } } : {}),
    ...(original.ledd
      ? {
          ledd: original.ledd.map((l) => ({
            ...l,
            ...(l.gafling ? { gafling: { ...l.gafling, greiner: [...l.gafling.greiner] } } : {}),
          })),
        }
      : {}),
    ...(original.stafett
      ? {
          stafett: {
            ...original.stafett,
            ...(original.stafett.etappeGreiner
              ? { etappeGreiner: { ...original.stafett.etappeGreiner } }
              : {}),
          },
        }
      : {}),
  }
  const medKopien = <T extends { løyper?: string[]; deler?: Record<string, number[]> }>(
    ting: T,
  ): T => {
    if (!ting.løyper?.includes(id)) return ting
    const deler = ting.deler?.[id]
      ? { ...ting.deler, [nyId]: [...ting.deler[id]!] }
      : ting.deler
    return { ...ting, løyper: [...ting.løyper, nyId], ...(deler ? { deler } : {}) }
  }
  // Kopien står rett etter originalen, og løypene bak rykker ett hakk ned.
  const plass = event.courses.indexOf(original) + 1
  return {
    utkast: {
      ...med(utkast, {
        ...event,
        courses: nummerert([
          ...event.courses.slice(0, plass),
          kopi,
          ...event.courses.slice(plass),
        ]),
        ...(event.symboler ? { symboler: event.symboler.map(medKopien) } : {}),
        ...(event.objekter ? { objekter: event.objekter.map(medKopien) } : {}),
      }),
      sisteLøype: nr,
    },
    id: nyId,
  }
}

/** Sletter en løype. Postene blir stående; de er arrangementets. */
export function slettLøype(utkast: Løypeutkast, id: string): Løypeutkast {
  const event = utkast.event
  const utenLøype = <T extends { løyper?: string[]; deler?: Record<string, number[]> }>(
    ting: T,
  ): T => {
    if (!ting.løyper?.includes(id)) return ting
    const løyper = ting.løyper.filter((l) => l !== id)
    if (!ting.deler || !(id in ting.deler)) return { ...ting, løyper }
    const { [id]: _g, ...restDeler } = ting.deler
    const { deler: _gd, ...rest } = ting
    return {
      ...(rest as T),
      løyper,
      ...(Object.keys(restDeler).length > 0 ? { deler: restDeler } : {}),
    }
  }
  return med(utkast, {
    ...event,
    courses: event.courses.filter((l) => l.id !== id),
    ...(event.symboler
      ? {
          // Påtrykk som bare sto i denne løypa, går med den.
          symboler: event.symboler
            .map(utenLøype)
            .filter((s) => !s.løyper || s.løyper.length > 0),
        }
      : {}),
    ...(event.objekter
      ? {
          objekter: event.objekter
            .map(utenLøype)
            .filter((o) => !o.løyper || o.løyper.length > 0),
        }
      : {}),
  })
}

/**
 * Setter en post inn i en løype.
 *
 * Start og mål har faste plasser: starten står først og målet sist, og en ny
 * erstatter den som sto der. Vanlige poster settes på `plass`, men aldri foran
 * starten eller bak målet. En post settes ikke inn ved siden av seg selv. I en
 * gaflet løype er det grafen som endres (`settInnIGraf`), så posten kommer med i
 * variantene.
 */
export function settInnILøype(
  utkast: Løypeutkast,
  løypeId: string,
  postIdInn: string,
  plass?: number,
): Løypeutkast {
  const perId = new Map(utkast.event.controls.map((c) => [c.id, c]))
  const post = perId.get(postIdInn)
  if (!post) return utkast

  return endreLøypa(utkast, løypeId, (l) => {
    if (harGafling(l)) return settInnIGraf(utkast.event, l, postIdInn, plass)
    const ider = [...l.controlIds]
    const førstErKartutdeling = perId.get(ider[0] ?? '')?.kind === 'map-issue'
    const startIndeks = førstErKartutdeling ? 1 : 0
    const harStart = perId.get(ider[startIndeks] ?? '')?.kind === 'start'
    const sistErMål = perId.get(ider.at(-1) ?? '')?.kind === 'finish'
    let sattInnVed = -1

    if (post.kind === 'map-issue') {
      if (førstErKartutdeling) ider[0] = post.id
      else {
        ider.unshift(post.id)
        sattInnVed = 0
      }
    } else if (post.kind === 'start') {
      if (harStart) ider[startIndeks] = post.id
      else {
        ider.splice(startIndeks, 0, post.id)
        sattInnVed = startIndeks
      }
    } else if (post.kind === 'finish') {
      if (sistErMål) ider[ider.length - 1] = post.id
      else ider.push(post.id)
    } else {
      const min = startIndeks + (harStart ? 1 : 0)
      const maks = ider.length - (sistErMål ? 1 : 0)
      const i = Math.min(maks, Math.max(min, plass ?? maks))
      if (ider[i - 1] === post.id || ider[i] === post.id) return l
      ider.splice(i, 0, post.id)
      sattInnVed = i
    }

    const ryddet = utenNaboDuplikater(ider)
    const kartbytter =
      sattInnVed >= 0 && l.kartbytter?.length
        ? l.kartbytter.map((k) => (k.plass >= sattInnVed ? { ...k, plass: k.plass + 1 } : k))
        : l.kartbytter
    return { ...l, controlIds: ryddet, ...(kartbytter?.length ? { kartbytter } : {}) }
  })
}

/**
 * Flytter postnummeret til en post i løypa: `plass` er avstanden fra postens
 * senter til midten av nummeret, i kartets millimeter. `null` gir nummeret
 * tilbake til plassen det finner selv.
 */
export function settNummerplass(
  utkast: Løypeutkast,
  løypeId: string,
  postId: string,
  plass: Punkt | null,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => {
    const nummerplass = { ...l.nummerplass }
    if (plass) nummerplass[postId] = plass
    else delete nummerplass[postId]
    const { nummerplass: _gammel, ...uten } = l
    return Object.keys(nummerplass).length > 0 ? { ...uten, nummerplass } : uten
  })
}

/** Strekkene en løype har, som `legNøkkel`, i alle variantene når den er gaflet. */
function strekkILøype(event: EventData, l: Course): Set<string> {
  const rekker = harGafling(l) ? alleVarianter(event, l).map((v) => v.controlIds) : [l.controlIds]
  const ut = new Set<string>()
  for (const ider of rekker) {
    for (let i = 1; i < ider.length; i++) ut.add(legNøkkel(ider[i - 1]!, ider[i]!))
  }
  for (const s of klypestrekk(klyperI(l), rekker.flatMap(parIRekken))) ut.add(legNøkkel(s.fromId, s.toId))
  return ut
}

/**
 * Rydder etter at en post er tatt ut av en løype. Strekkene inn til og ut fra
 * posten finnes ikke lenger i løypa, så knekk, bue, merking og klipp på dem
 * (`event.legs`) tas bort: strekket som hører til løypa, og et felles strekk
 * (uten `courseId`, som Purple Pen) når ingen annen løype har det. Er posten
 * ikke lenger med i løypa i det hele tatt, tas også det løypa hadde på
 * posten: klipp i ringen, flyttet nummer, poeng og tekstlinjer. Postens egne
 * ringklipp (`Control.ringklipp`) gjelder alle løyper og blir stående.
 */
function ryddEtterUttak(
  før: Løypeutkast,
  etter: Løypeutkast,
  løypeId: string,
  postId: string,
): Løypeutkast {
  if (etter === før) return etter
  const gammel = før.event.courses.find((l) => l.id === løypeId)
  const ny = etter.event.courses.find((l) => l.id === løypeId)
  if (!gammel || !ny) return etter

  let courses = etter.event.courses
  if (!allePostIderILøype(ny).includes(postId)) {
    const { nummerplass, ringklipp, poeng, tekstlinjer, ...resten } = ny
    const uten = <T,>(r: Record<string, T> | undefined) => {
      if (!r || !(postId in r)) return r
      const kopi = { ...r }
      delete kopi[postId]
      return Object.keys(kopi).length > 0 ? kopi : undefined
    }
    const nyNummer = uten(nummerplass)
    const nyKlipp = uten(ringklipp)
    const nyPoeng = uten(poeng)
    const nyTekst = tekstlinjer?.filter((t) => t.postId !== postId)
    const ryddet: Course = {
      ...resten,
      ...(nyNummer ? { nummerplass: nyNummer } : {}),
      ...(nyKlipp ? { ringklipp: nyKlipp } : {}),
      ...(nyPoeng ? { poeng: nyPoeng } : {}),
      ...(nyTekst?.length ? { tekstlinjer: nyTekst } : {}),
    }
    courses = courses.map((l) => (l === ny ? ryddet : l))
  }

  let legs = etter.event.legs
  if (legs?.length) {
    const borte = strekkILøype(før.event, gammel)
    for (const n of strekkILøype(etter.event, ny)) borte.delete(n)
    if (borte.size > 0) {
      const iAndre = new Set<string>()
      for (const l of courses) {
        if (l.id === løypeId) continue
        for (const n of strekkILøype(etter.event, l)) if (borte.has(n)) iAndre.add(n)
      }
      const filtrert = legs.filter((s) => {
        const n = legNøkkel(s.fromId, s.toId)
        if (!borte.has(n)) return true
        if (s.courseId) return s.courseId !== løypeId
        return iAndre.has(n)
      })
      if (filtrert.length !== legs.length) legs = filtrert
    }
  }

  if (courses === etter.event.courses && legs === etter.event.legs) return etter
  return med(etter, { ...etter.event, courses, ...(legs ? { legs } : {}) })
}

/**
 * Tar posten på en bestemt plass ut av løypa. Posten selv blir stående, men
 * det løypa hadde på strekkene og ringen til posten, ryddes (`ryddEtterUttak`).
 */
export function fjernFraLøype(
  utkast: Løypeutkast,
  løypeId: string,
  plass: number,
): Løypeutkast {
  const postId = utkast.event.courses.find((l) => l.id === løypeId)?.controlIds[plass]
  const etter = fjernFraLøypeRå(utkast, løypeId, plass)
  return postId ? ryddEtterUttak(utkast, etter, løypeId, postId) : etter
}

function fjernFraLøypeRå(
  utkast: Løypeutkast,
  løypeId: string,
  plass: number,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => {
    if (harGafling(l)) return fjernPlassFraGraf(l, plass)
    const nyIder: string[] = []
    const nyKartbytter: KartbyttePåPost[] = []
    const perPlass = new Map((l.kartbytter ?? []).map((k) => [k.plass, k]))
    l.controlIds.forEach((cid, i) => {
      if (i === plass) return
      if (nyIder.length > 0 && nyIder.at(-1) === cid) return
      const bytte = perPlass.get(i)
      if (bytte) nyKartbytter.push({ ...bytte, plass: nyIder.length })
      nyIder.push(cid)
    })
    const { kartbytter: _g, ...resten } = l
    const gyldige = nyKartbytter.filter((k) => k.plass > 0 && k.plass < nyIder.length - 1)
    return {
      ...resten,
      controlIds: nyIder,
      ...(gyldige.length > 0 ? { kartbytter: gyldige } : {}),
    }
  })
}

/** Bytter plass på en post og naboen, ett steg fram eller tilbake i løypa. */
export function flyttILøype(
  utkast: Løypeutkast,
  løypeId: string,
  plass: number,
  steg: -1 | 1,
): Løypeutkast {
  const perId = new Map(utkast.event.controls.map((c) => [c.id, c]))
  return endreLøypa(utkast, løypeId, (l) => {
    const til = plass + steg
    const a = perId.get(l.controlIds[plass] ?? '')
    const b = perId.get(l.controlIds[til] ?? '')
    // Start, kartutdeling og mål står der de står.
    const flyttbar = (k?: ControlKind) =>
      k === 'normal' || k === 'crossing-point' || k === 'map-exchange'
    if (!a || !b || !flyttbar(a.kind) || !flyttbar(b.kind)) return l
    const ider = [...l.controlIds]
    ider[plass] = b.id
    ider[til] = a.id
    const ryddet = utenNaboDuplikater(ider)
    // Byttet ville lagt en post inntil seg selv: da blir det ikke gjort.
    if (ryddet.length !== ider.length) return l
    const kartbytter = l.kartbytter?.map((k) =>
      k.plass === plass ? { ...k, plass: til } : k.plass === til ? { ...k, plass } : k,
    ).sort((x, y) => x.plass - y.plass)
    return { ...l, controlIds: ider, ...(kartbytter?.length ? { kartbytter } : {}) }
  })
}

/**
 * Flytter en post fra indeks `fra` til indeks `til` i løypa som ett samlet grep
 * (brukes ved dra-og-slipp i postlista). Start, kartutdeling og mål flyttes ikke.
 */
export function flyttTilPlass(
  utkast: Løypeutkast,
  løypeId: string,
  fra: number,
  til: number,
): Løypeutkast {
  if (fra === til) return utkast
  const steg: -1 | 1 = til > fra ? 1 : -1
  let gjeldende = utkast
  for (let i = fra; i !== til; i += steg) {
    const neste = flyttILøype(gjeldende, løypeId, i, steg)
    if (neste === gjeldende) break
    gjeldende = neste
  }
  return gjeldende
}

/**
 * Hvor i løypa en ny post hører hjemme — som i Purple Pen.
 *
 * Er en post i løypa valgt, kommer den nye rett etter den: løypa fortsetter
 * derfra. Ellers kommer den sist, foran målet om løypa har mål
 * (`settInnILøype` holder målet sist). Hvor på kartet det trykkes, spiller
 * ingen rolle for rekkefølgen.
 */
export function innsettingsplass(løype: Course, etterPlass?: number): number {
  if (etterPlass !== undefined && etterPlass >= 0) return etterPlass + 1
  return løype.controlIds.length
}

/** Posten som står nærmest punktet, om den er innenfor `radiusMm`. */
export function postVed(
  controls: Control[],
  p: Punkt,
  radiusMm: number,
): Control | undefined {
  let best: Control | undefined
  let kortest = radiusMm
  for (const c of controls) {
    const d = Math.hypot(c.x - p.x, c.y - p.y)
    if (d <= kortest) {
      kortest = d
      best = c
    }
  }
  return best
}

// --- Klype-O ----------------------------------------------------------------

/** Om posten kan ha klyper: en vanlig post løypa går videre fra. */
export function kanHaKlyper(event: EventData, løype: Course | null, postId: string): boolean {
  if (!løype || løype.art === 'poeng') return false
  if (event.controls.find((c) => c.id === postId)?.kind !== 'normal') return false
  const plass = løype.controlIds.indexOf(postId)
  if (plass >= 0 && plass < løype.controlIds.length - 1) return true
  return Boolean(løype.ledd?.some((l) => l.postId === postId && l.neste))
}

/**
 * Setter ekstraposten den som tar en klype på posten, må innom, eller tar den
 * bort med `null`. Ekstraposten må være en vanlig post som ikke står i løypa.
 * Når den tas bort, ryddes strekkene løypa hadde til den, og posten blir
 * stående i kartet.
 */
export function settKlypepost(
  utkast: Løypeutkast,
  løypeId: string,
  postId: string,
  ekstraId: string | null,
): Løypeutkast {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  if (!løype) return utkast
  const gammel = løype.klyper?.find((k) => k.post === postId)
  if ((gammel?.ekstra ?? null) === ekstraId) return utkast
  if (ekstraId) {
    if (!kanHaKlyper(utkast.event, løype, postId)) return utkast
    if (utkast.event.controls.find((c) => c.id === ekstraId)?.kind !== 'normal') return utkast
    if (løype.controlIds.includes(ekstraId) || løype.ledd?.some((l) => l.postId === ekstraId)) return utkast
  }
  const etter = endreLøypa(utkast, løypeId, (l) => {
    const { klyper: _g, ...resten } = l
    const andre = (l.klyper ?? []).filter((k) => k.post !== postId)
    const klyper = ekstraId ? [...andre, { ...gammel, post: postId, ekstra: ekstraId }] : andre
    return klyper.length > 0 ? { ...resten, klyper } : resten
  })
  return gammel ? ryddEtterUttak(utkast, etter, løypeId, gammel.ekstra) : etter
}

/** Hvor mange klyper som skal henges på posten. */
export function settAntallKlyper(
  utkast: Løypeutkast,
  løypeId: string,
  postId: string,
  antall: number | undefined,
): Løypeutkast {
  const n = antall && antall >= 1 ? Math.min(MAKS_KLYPER, Math.floor(antall)) : undefined
  return endreLøypa(utkast, løypeId, (l) => {
    if (!l.klyper?.some((k) => k.post === postId && k.antall !== n)) return l
    return {
      ...l,
      klyper: l.klyper.map((k) =>
        k.post === postId ? { post: k.post, ekstra: k.ekstra, ...(n ? { antall: n } : {}) } : k,
      ),
    }
  })
}

/** Hvor mange løyper hver post står i (inkludert gaflingsgreiner). */
export function bruk(event: EventData): Map<string, number> {
  const ut = new Map<string, number>()
  for (const l of event.courses) {
    for (const id of new Set(allePostIderILøype(l))) ut.set(id, (ut.get(id) ?? 0) + 1)
  }
  return ut
}

// --- Gafling, sommerfugl og stafett -----------------------------------------

/** Lager en gafling (`gafling`) eller sommerfugl/sløyfe (`sløyfe`) ved posten på `plass`. */
export function lagGafling(
  utkast: Løypeutkast,
  løypeId: string,
  plass: number,
  type: 'gafling' | 'sløyfe',
  antallGreiner = 2,
  variantKode?: string | null,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) =>
    opprettGafling(utkast.event, l, plass, type, antallGreiner, variantKode),
  )
}

/** Gjør sløyfene rundt en post som står flere ganger på rad, om til en sommerfugl (`sommerfuglAvSløyfer`). */
export function lagSommerfuglAvSløyfer(
  utkast: Løypeutkast,
  løypeId: string,
  postId: string,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => sommerfuglAvSløyfer(l, postId))
}

/**
 * Lager en diamant fra posten på `plass` til neste post, med postene `x` og
 * `y` (`opprettDiamant`): to varianter med de samme strekkene.
 */
export function lagDiamant(
  utkast: Løypeutkast,
  løypeId: string,
  plass: number,
  x: string,
  y: string,
  variantKode?: string | null,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => opprettDiamant(utkast.event, l, plass, x, y, variantKode))
}

/** Legger en ekstra grein eller sløyfe til en eksisterende gafling. */
export function leggTilGrein(
  utkast: Løypeutkast,
  løypeId: string,
  splitLeddId: string,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => leggTilGreinIGafling(l, splitLeddId))
}

/** Fjerner en gafling eller sommerfugl fra løypa (beholder hovedgreina). */
export function fjernGafling(
  utkast: Løypeutkast,
  løypeId: string,
  splitLeddId: string,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => fjernGaflingFraLøype(l, splitLeddId))
}

/** Gafler fra et ledd i en løype som alt er gaflet (`gaflFraLedd`). */
export function lagGaflingFraLedd(
  utkast: Løypeutkast,
  løypeId: string,
  leddId: string,
  type: 'gafling' | 'sløyfe',
  antallGreiner = 2,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => gaflFraLedd(l, leddId, type, antallGreiner))
}

/**
 * Setter en post inn på innsettingspunktet i en gaflet løype. `leddId` er
 * leddet den fikk, eller `null` når ingenting ble satt inn.
 */
export function settInnVedInnsettingspunkt(
  utkast: Løypeutkast,
  løypeId: string,
  punkt: Innsettingspunkt,
  postIdInn: string,
): { utkast: Løypeutkast; leddId: string | null } {
  let leddId: string | null = null
  const neste = endreLøypa(utkast, løypeId, (l) => {
    const satt = settInnVedPunkt(l, punkt, postIdInn)
    if (!satt) return l
    leddId = satt.leddId
    return satt.løype
  })
  return { utkast: neste, leddId }
}

/** Flytter en post i en gaflet løype til et annet sted, også inn i og ut av greinene (`flyttLedd`). */
export function flyttLeddTil(
  utkast: Løypeutkast,
  løypeId: string,
  leddId: string,
  til: Innsettingspunkt,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => flyttLedd(utkast.event, l, leddId, til))
}

/** Tar ett ledd ut av en gaflet løype, og rydder etter posten som i `fjernFraLøype`. */
export function taUtLedd(utkast: Løypeutkast, løypeId: string, leddId: string): Løypeutkast {
  const postId = utkast.event.courses.find((l) => l.id === løypeId)?.ledd?.find((l) => l.id === leddId)?.postId
  const etter = endreLøypa(utkast, løypeId, (l) => fjernLedd(l, leddId))
  return postId ? ryddEtterUttak(utkast, etter, løypeId, postId) : etter
}

/**
 * Tar posten ut av løypa, der den står sist. I en gaflet løype gjelder det
 * varianten som er valgt, eller den første som løper posten (`variantMedPost`).
 * Har taket på varianter valgt bort greina den står i, tas den ut av grafen.
 * `null` når posten ikke er i løypa.
 */
export function taUtAvLøypa(
  utkast: Løypeutkast,
  løypeId: string,
  postId: string,
  valgtVariant?: string | null,
): Løypeutkast | null {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  if (!løype) return null
  const kode = variantMedPost(utkast.event, løype, postId, valgtVariant)
  if (kode) {
    const plass = finnVariant(utkast.event, løype, kode)!.controlIds.lastIndexOf(postId)
    return fjernFraVariant(utkast, løypeId, kode, plass)
  }
  const ledd = løype.ledd?.find((l) => l.postId === postId)
  if (ledd) return taUtLedd(utkast, løypeId, ledd.id)
  const plass = løype.controlIds.lastIndexOf(postId)
  return plass >= 0 ? fjernFraLøype(utkast, løypeId, plass) : null
}

/** Setter inn en post på en valgt variant av en gaflet løype. */
export function settInnIVariant(
  utkast: Løypeutkast,
  løypeId: string,
  variantKode: string,
  postIdInn: string,
  etterIndeks: number,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) =>
    settInnIVariantGraf(utkast.event, l, variantKode, postIdInn, etterIndeks),
  )
}

/**
 * Plassene der en post som alt står i løypa, kan tas med en gang til:
 * `etter` er indeksen i rekkefølgen posten settes inn etter. `variantKode`
 * velger varianten i en gaflet løype, og er `null` ellers.
 *
 * To like etter hverandre er ikke et strekk, så plassene ved siden av posten
 * selv er ikke med. Ingenting settes inn foran starten eller etter målet.
 */
export function gjentaplasser(
  event: EventData,
  løype: Course,
  variantKode: string | null,
  postId: string,
): { etter: number; tekst: string }[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const rekke = variantKode
    ? (finnVariant(event, løype, variantKode)?.controlIds ?? [])
    : løype.controlIds
  const ut: { etter: number; tekst: string }[] = []
  let nr = 0
  rekke.forEach((id, i) => {
    const c = perId.get(id)
    if (c?.kind === 'normal') nr++
    if (!c || c.kind === 'finish' || c.kind === 'map-issue') return
    if (perId.get(rekke[i + 1] ?? '')?.kind === 'start') return
    if (id === postId || rekke[i + 1] === postId) return
    ut.push({
      etter: i,
      tekst: c.kind === 'normal' ? `${nr} · post ${c.code ?? '?'}` : KIND_LABEL[c.kind].toLowerCase(),
    })
  })
  return ut
}

/** Tar posten med en gang til, etter plassen `etter` fra `gjentaplasser`. */
export function taMedIgjen(
  utkast: Løypeutkast,
  løypeId: string,
  variantKode: string | null,
  postId: string,
  etter: number,
): Løypeutkast {
  return variantKode
    ? settInnIVariant(utkast, løypeId, variantKode, postId, etter)
    : settInnILøype(utkast, løypeId, postId, etter + 1)
}

/** Tar en post ut av en valgt variant i en gaflet løype. */
export function fjernFraVariant(
  utkast: Løypeutkast,
  løypeId: string,
  variantKode: string,
  indeks: number,
): Løypeutkast {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  const postId = løype
    ? finnVariant(utkast.event, løype, variantKode)?.controlIds[indeks]
    : undefined
  const etter = endreLøypa(utkast, løypeId, (l) =>
    fjernFraVariantGraf(utkast.event, l, variantKode, indeks),
  )
  return postId ? ryddEtterUttak(utkast, etter, løypeId, postId) : etter
}

/** Lagrer eller fjerner stafettinnstillinger (`<relay>` og `<relay-branch>`) for løypa. */
export function settStafett(
  utkast: Løypeutkast,
  løypeId: string,
  stafett: StafettOppsett | undefined,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => {
    const { stafett: _g, ...resten } = l
    if (!stafett || (stafett.lag <= 0 && stafett.etapper <= 1)) return resten
    return { ...resten, stafett }
  })
}

/** Slår av/på om variantkoden skal skjules på trykt kart (`hide-variations-on-map`). */
export function settSkjulVarianterPåKart(
  utkast: Løypeutkast,
  løypeId: string,
  skjul: boolean,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => {
    const { skjulVarianterPåKart: _g, ...resten } = l
    return skjul ? { ...resten, skjulVarianterPåKart: true } : resten
  })
}

/** Setter eller fjerner taket på antall varianter av en gaflet løype (`Course.maksVarianter`). */
export function settMaksVarianter(
  utkast: Løypeutkast,
  løypeId: string,
  maks: number | undefined,
): Løypeutkast {
  return endreLøypa(utkast, løypeId, (l) => {
    const ny = maks && maks >= 1 ? Math.floor(maks) : undefined
    if ((l.maksVarianter ?? undefined) === ny) return l
    const { maksVarianter: _g, ...resten } = l
    return ny ? { ...resten, maksVarianter: ny } : resten
  })
}

/**
 * Det løypeleggeren bør se over før utkastet blir en versjon.
 *
 * Ingenting her stanser lagringen. Et halvferdig oppsett er en helt vanlig ting
 * å ville ta vare på, og Purple Pen åpner det uten å klage — men en løype uten
 * mål er sjelden meningen, og to poster med samme kode er det aldri.
 */
export function merknader(event: EventData): string[] {
  const ut: string[] = []
  const perId = new Map(event.controls.map((c) => [c.id, c]))

  const perKode = new Map<string, number>()
  for (const c of event.controls) {
    if (c.kind !== 'normal') continue
    const kode = normalKode(c.code)
    if (!kode) ut.push('En post mangler kode.')
    else perKode.set(kode, (perKode.get(kode) ?? 0) + 1)
  }
  for (const [kode, antall] of perKode) {
    if (antall > 1) ut.push(`Koden ${kode} står på ${antall} poster.`)
  }

  for (const l of event.courses) {
    const poster = l.controlIds.map((id) => perId.get(id))
    if (poster.length === 0) {
      ut.push(`${l.name} har ingen poster.`)
      continue
    }
    if (
      poster[0]?.kind !== 'start' &&
      !(poster[0]?.kind === 'map-issue' && poster[1]?.kind === 'start')
    ) {
      ut.push(`${l.name} mangler start.`)
    }
    if (poster.at(-1)?.kind !== 'finish') ut.push(`${l.name} mangler mål.`)
  }

  const perNavn = new Map<string, number>()
  for (const l of event.courses) {
    const navn = l.name.trim().toLowerCase()
    perNavn.set(navn, (perNavn.get(navn) ?? 0) + 1)
  }
  for (const l of event.courses) {
    const antall = perNavn.get(l.name.trim().toLowerCase()) ?? 0
    if (antall > 1) {
      ut.push(`${antall} løyper heter ${l.name}.`)
      perNavn.delete(l.name.trim().toLowerCase())
    }
  }

  const brukt = bruk(event)
  const ubrukte = event.controls.filter(
    (c) => c.kind === 'normal' && !brukt.has(c.id),
  )
  if (event.courses.length > 0 && ubrukte.length > 0) {
    ut.push(
      ubrukte.length === 1
        ? `Post ${ubrukte[0]!.code ?? '?'} står ikke i noen løype.`
        : `${ubrukte.length} poster står ikke i noen løype: ${ubrukte
            .map((c) => c.code ?? '?')
            .join(', ')}.`,
    )
  }
  return ut
}

/**
 * Hva utkastet endrer, i én setning — forslaget til forklaring på versjonen.
 */
export function oppsummer(før: EventData, etter: EventData): string {
  const førPost = new Map(før.controls.map((c) => [c.id, c]))
  const etterPost = new Map(etter.controls.map((c) => [c.id, c]))
  const førLøype = new Map(før.courses.map((l) => [l.id, l]))
  const etterLøype = new Map(etter.courses.map((l) => [l.id, l]))

  const nyePoster = etter.controls.filter((c) => !førPost.has(c.id)).length
  const slettedePoster = før.controls.filter((c) => !etterPost.has(c.id)).length
  const flyttede = etter.controls.filter((c) => {
    const g = førPost.get(c.id)
    return g && (g.x !== c.x || g.y !== c.y)
  }).length
  const nyeLøyper = etter.courses.filter((l) => !førLøype.has(l.id)).length
  const slettedeLøyper = før.courses.filter((l) => !etterLøype.has(l.id)).length
  const endredeLøyper = etter.courses.filter((l) => {
    const g = førLøype.get(l.id)
    return (
      g &&
      (g.controlIds.join() !== l.controlIds.join() ||
        nummerplasser(g) !== nummerplasser(l) ||
        løypeklipp(g) !== løypeklipp(l) ||
        g.name !== l.name ||
        (g.undertittel ?? '') !== (l.undertittel ?? '') ||
        (g.climbM ?? 0) !== (l.climbM ?? 0) ||
        g.lengdemåling !== l.lengdemåling ||
        (g.beskrivelsesmodus ?? 'symboler') !== (l.beskrivelsesmodus ?? 'symboler') ||
        JSON.stringify(g.tekstlinjer ?? []) !== JSON.stringify(l.tekstlinjer ?? []) ||
        JSON.stringify(g.kartbytter ?? []) !== JSON.stringify(l.kartbytter ?? []) ||
        JSON.stringify(g.delValg ?? {}) !== JSON.stringify(l.delValg ?? {}) ||
        JSON.stringify(g.ledd ?? []) !== JSON.stringify(l.ledd ?? []) ||
        JSON.stringify(g.klyper ?? []) !== JSON.stringify(l.klyper ?? []) ||
        JSON.stringify(g.stafett ?? null) !== JSON.stringify(l.stafett ?? null))
    )
  }).length

  const tell = (n: number, en: string, flere: string) =>
    n === 0 ? null : `${n} ${n === 1 ? en : flere}`
  const deler = [
    tell(nyePoster, 'ny post', 'nye poster'),
    tell(flyttede, 'post flyttet', 'poster flyttet'),
    tell(slettedePoster, 'post slettet', 'poster slettet'),
    tell(nyeLøyper, 'ny løype', 'nye løyper'),
    tell(endredeLøyper, 'løype endret', 'løyper endret'),
    tell(slettedeLøyper, 'løype slettet', 'løyper slettet'),
    løypeordenEndret(før, etter) ? 'rekkefølgen på løypene endret' : null,
    layoutEndret(før, etter) ? 'knekk, klipp og layout endret' : null,
    utskriftEndret(før, etter) ? 'utsnitt til utskrift endret' : null,
    utseendeEndret(før, etter) ? 'utseende på påtrykket endret' : null,
    veivalgtekst(før) !== veivalgtekst(etter) ? 'veivalg endret' : null,
  ].filter(Boolean)
  return deler.length > 0 ? `Løypelegging i appen: ${deler.join(', ')}` : 'Løypelegging i appen'
}

/**
 * Postnumrene som er flyttet for hånd i løypa, som en streng til å sammenlikne
 * på. Sortert, så rekkefølgen de ble flyttet i ikke teller som en endring.
 */
function nummerplasser(løype: Course): string {
  return JSON.stringify(
    Object.entries(løype.nummerplass ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  )
}

/** Ringklippene som bare gjelder løypa, som en streng til å sammenlikne på. */
function løypeklipp(løype: Course): string {
  return JSON.stringify(
    Object.entries(løype.ringklipp ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  )
}

function objektLikt(a: Kartobjekt, b: Kartobjekt): boolean {
  if (a === b) return true
  if (a.bilde || b.bilde) {
    if (!a.bilde || !b.bilde) return false
    if (a.bilde.format !== b.bilde.format || a.bilde.data !== b.bilde.data) return false
    return (
      JSON.stringify({ ...a, bilde: undefined }) ===
      JSON.stringify({ ...b, bilde: undefined })
    )
  }
  return JSON.stringify(a) === JSON.stringify(b)
}

function objekterLikt(a: Kartobjekt[] | undefined, b: Kartobjekt[] | undefined): boolean {
  if (a === b) return true
  const la = a ?? []
  const lb = b ?? []
  if (la.length !== lb.length) return false
  for (let i = 0; i < la.length; i++) {
    if (!objektLikt(la[i]!, lb[i]!)) return false
  }
  return true
}

/**
 * Løypene med navnet på arrangementet som tittel. Navnet settes i appen
 * («Navn og dato»), og det er det postbeskrivelsen og `$(EventTitle)` skal
 * vise, ikke tittelen løypefila hadde da den kom inn. Den skrives inn i fila
 * neste gang en versjon lagres. Et tomt navn lar tittelen stå.
 */
export function medArrangementsnavn(event: EventData, navn: string | undefined): EventData {
  const tittel = navn?.trim()
  return !tittel || tittel === event.title ? event : { ...event, title: tittel }
}

/** Om utkastet sier noe annet enn løypa det startet fra. Tittelen teller ikke. */
export function erEndret(før: EventData, etter: EventData): boolean {
  if (før === etter) return false
  if (før.mapScale !== etter.mapScale) return true
  if (utseendeEndret(før, etter)) return true
  if (før.controls !== etter.controls) {
    const post = (e: EventData) =>
      JSON.stringify(
        e.controls.map((c) => [
          c.id,
          c.kind,
          c.code ?? '',
          c.x,
          c.y,
          c.descriptions,
          c.kartutdelingPlass ?? 'start',
          c.ringklipp ?? null,
          c.orientation ?? null,
        ]),
      )
    if (post(før) !== post(etter)) return true
  }
  if (før.courses !== etter.courses) {
    const løype = (e: EventData) =>
      JSON.stringify(
        e.courses.map((l) => [
          l.id,
          l.name,
          l.controlIds,
          l.undertittel ?? '',
          l.climbM ?? 0,
          l.regnetStigning ?? null,
          l.lengdemåling ?? '',
          l.beskrivelsesmodus ?? 'symboler',
          l.tekstlinjer ?? [],
          l.kartbytter ?? [],
          l.delValg ?? {},
          l.førsteLedd ?? null,
          l.ledd ?? [],
          l.stafett ?? null,
          Boolean(l.skjulVarianterPåKart),
          l.maksVarianter ?? 0,
          l.art ?? 'normal',
          l.løypetype ?? '',
          Boolean(l.medKartbytte),
          l.nummereringsstil ?? 'sekvens',
          l.førstePostnummer ?? 1,
          l.poengkolonne ?? '',
          l.poeng ?? {},
          l.klyper ?? [],
          l.tsjekkisk ?? null,
          nummerplasser(l),
          løypeklipp(l),
        ]),
      )
    if (løype(før) !== løype(etter)) return true
  }
  if (før.legs !== etter.legs) {
    const strekk = (e: EventData) =>
      JSON.stringify(
        (e.legs ?? []).map((l) => [
          l.fromId,
          l.toId,
          l.bends,
          l.klipp ?? [],
          l.merking,
          l.merkeSkille ?? null,
          l.kartutdelingPunkt ?? null,
        ]),
      )
    if (strekk(før) !== strekk(etter)) return true
  }
  if (før.veivalg !== etter.veivalg && veivalgtekst(før) !== veivalgtekst(etter)) return true
  if (!objekterLikt(før.objekter, etter.objekter)) return true
  if (
    før.symboler !== etter.symboler &&
    JSON.stringify(før.symboler ?? []) !== JSON.stringify(etter.symboler ?? [])
  ) {
    return true
  }
  return utskriftEndret(før, etter)
}

function utseendeEndret(før: EventData, etter: EventData): boolean {
  const u = (e: EventData) =>
    JSON.stringify([
      e.kartnorm ?? null,
      e.symbolstørrelse ?? null,
      e.symbolforhold ?? null,
      e.blandLilla ?? null,
      e.printScale ?? null,
      e.beskrivelsesmodus ?? 'symboler',
    ])
  return u(før) !== u(etter)
}

/** Om løypene som fantes fra før, står i en annen rekkefølge seg imellom. */
function løypeordenEndret(før: EventData, etter: EventData): boolean {
  const felles = (a: EventData, b: EventData) => {
    const iB = new Set(b.courses.map((l) => l.id))
    return a.courses.filter((l) => iB.has(l.id)).map((l) => l.id).join()
  }
  return felles(før, etter) !== felles(etter, før)
}

function utskriftEndret(før: EventData, etter: EventData): boolean {
  const utskrift = (e: EventData) =>
    JSON.stringify([
      e.utskrift ?? null,
      // Bare oppsettene som finnes, og uavhengig av rekkefølgen løypene står
      // i: en ny eller flyttet løype er ikke et endret utsnitt.
      e.courses
        .filter((l) => l.utskrift || l.delUtskrift)
        .map((l) => [l.id, l.utskrift ?? null, l.delUtskrift ?? null] as const)
        .sort(([a], [b]) => a.localeCompare(b)),
    ])
  return utskrift(før) !== utskrift(etter)
}

function layoutEndret(før: EventData, etter: EventData): boolean {
  if (
    før.controls !== etter.controls &&
    JSON.stringify(før.controls.filter((c) => c.ringklipp).map((c) => [c.id, c.ringklipp])) !==
      JSON.stringify(etter.controls.filter((c) => c.ringklipp).map((c) => [c.id, c.ringklipp]))
  ) {
    return true
  }
  if (før.courses !== etter.courses) {
    // Bare løyper som finnes begge steder: en ny løype er ikke endret layout.
    const gamle = new Map(før.courses.map((l) => [l.id, løypeklipp(l)]))
    if (etter.courses.some((l) => gamle.has(l.id) && gamle.get(l.id) !== løypeklipp(l))) {
      return true
    }
  }
  if (
    før.legs !== etter.legs &&
    JSON.stringify((før.legs ?? []).map((l) => [l.fromId, l.toId, l.bends, l.klipp ?? []])) !==
      JSON.stringify((etter.legs ?? []).map((l) => [l.fromId, l.toId, l.bends, l.klipp ?? []]))
  ) {
    return true
  }
  if (!objekterLikt(før.objekter, etter.objekter)) return true
  if (
    før.symboler !== etter.symboler &&
    JSON.stringify(før.symboler ?? []) !== JSON.stringify(etter.symboler ?? [])
  ) {
    return true
  }
  return false
}

// --- Strekk: knekk og klipp ------------------------------------------------

/** Linja et strekk følger, fra sentrum av den ene posten til den andre. */
export function strekkbane(event: EventData, fraId: string, tilId: string): Punkt[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const fra = perId.get(fraId)
  const til = perId.get(tilId)
  if (!fra || !til) return []
  const leg = (event.legs ?? []).find(
    (l) => !l.courseId && l.fromId === fraId && l.toId === tilId,
  )
  return [{ x: fra.x, y: fra.y }, ...(leg?.bends ?? []), { x: til.x, y: til.y }]
}

/**
 * Strekket i løypa som går nærmest punktet, og hvor på det.
 *
 * `løype.controlIds` er bare den første varianten av en gaflet løype. Den som
 * viser en annen variant, eller alle, gir strekkene som vises (`par`) — ellers
 * finnes ikke strekkene i de andre greinene — og banen de tegnes med, når den
 * ikke er den som er lagret (`bane`, som buene i oversikten over gaflingene).
 */
export function nærmesteStrekk(
  event: EventData,
  løype: Course,
  p: Punkt,
  vist?: { par?: readonly (readonly [string, string])[]; bane?: (fraId: string, tilId: string) => Punkt[] },
): { fraId: string; tilId: string; avstand: number; langs: number; ledd: number; punkt: Punkt } | null {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const legPerPar = new Map<string, Leg>()
  for (const l of event.legs ?? []) {
    if (!l.courseId) legPerPar.set(legNøkkel(l.fromId, l.toId), l)
  }
  let best: ReturnType<typeof nærmesteStrekk> = null
  const sett = new Set<string>()
  const par = vist?.par ?? løype.controlIds.slice(1).map((til, i) => [løype.controlIds[i]!, til] as const)
  for (const [fraId, tilId] of par) {
    const n = legNøkkel(fraId, tilId)
    if (sett.has(n)) continue
    sett.add(n)
    const fra = perId.get(fraId)
    const til = perId.get(tilId)
    if (!fra || !til) continue
    const leg = legPerPar.get(n)
    const bane = vist?.bane?.(fraId, tilId) ?? [{ x: fra.x, y: fra.y }, ...(leg?.bends ?? []), { x: til.x, y: til.y }]
    if (bane.length < 2) continue
    const treff = projiser(bane, p)
    if (!best || treff.avstand < best.avstand) best = { fraId, tilId, ...treff }
  }
  return best
}

/**
 * Endrer strekket mellom to poster. Et strekk som ender uten knekk, klipp og
 * merking, tas bort igjen: da er det den rette linja, og den trenger ikke stå.
 */
function endreStrekk(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  endring: (leg: Leg) => Leg,
): Løypeutkast {
  const legs = utkast.event.legs ?? []
  const i = legs.findIndex(
    (l) => !l.courseId && l.fromId === fraId && l.toId === tilId,
  )
  const gammel: Leg = legs[i] ?? { fromId: fraId, toId: tilId, bends: [], merking: 'ingen' }
  const ny = endring(gammel)
  const tom =
    ny.bends.length === 0 &&
    !ny.klipp?.length &&
    ny.merking === 'ingen' &&
    !ny.kartutdelingPunkt
  const neste = [...legs]
  if (i >= 0) {
    if (tom) neste.splice(i, 1)
    else neste[i] = ny
  } else if (!tom) neste.push(ny)
  return med(utkast, { ...utkast.event, legs: neste })
}

// --- Veivalg (lib/veivalg.ts) -----------------------------------------------

/** Setter veivalgene på et strekk. Med `null` blir de borte, så appen foreslår nye. */
export function settValg(
  utkast: Løypeutkast,
  løypeId: string,
  fraId: string,
  tilId: string,
  valg: readonly Veialternativ[] | null,
): Løypeutkast {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  if (!løype) return utkast
  const event = medValg(utkast.event, løype, fraId, tilId, valg)
  return event === utkast.event ? utkast : med(utkast, event)
}

/** Setter forslagene som er avvist på et strekk. En tom liste tar dem alle tilbake. */
export function settAvvist(
  utkast: Løypeutkast,
  løypeId: string,
  fraId: string,
  tilId: string,
  avvist: readonly Avvistvei[],
): Løypeutkast {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  if (!løype) return utkast
  const event = medAvvist(utkast.event, løype, fraId, tilId, avvist)
  return event === utkast.event ? utkast : med(utkast, event)
}

/** Legger inn lovlige veier som er regnet for løypa, og måler løypene på nytt. */
export function settLovligeVeier(
  utkast: Løypeutkast,
  løypeId: string,
  veier: Parameters<typeof medLovligeVeier>[2],
): Løypeutkast {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  if (!løype || veier.length === 0) return utkast
  return med(utkast, medLovligeVeier(utkast.event, løype, veier))
}

/** Tar bort den lovlige veien på et strekk, så den blir regnet av kartet igjen. */
export function fjernLovligVei(utkast: Løypeutkast, løypeId: string, fraId: string, tilId: string): Løypeutkast {
  const løype = utkast.event.courses.find((l) => l.id === løypeId)
  if (!løype) return utkast
  const event = utenLovligVei(utkast.event, løype, fraId, tilId)
  return event === utkast.event ? utkast : med(utkast, event)
}

/** Legger en knekk på strekket, på riktig plass blant dem som alt er der. */
export function leggTilKnekk(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  p: Punkt,
): Løypeutkast {
  const bane = strekkbane(utkast.event, fraId, tilId)
  if (bane.length < 2) return utkast
  const { ledd } = projiser(bane, p)
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const bends = [...l.bends]
    bends.splice(ledd - 1, 0, p)
    return { ...l, bends }
  })
}

/**
 * Legger strekket i en bue rundt en post det ellers ville gått rett gjennom.
 *
 * Buen er vanlige knekkpunkter langs en sirkel med `radius` rundt posten, slik
 * at den tegnes likt på skjermen, i PDF-en og i løypefila. Den går på den
 * siden av posten linja alt ligger nærmest, og tar den korteste veien rundt.
 * Går strekket ikke gjennom sirkelen, er det ingenting å gjøre.
 */
export function bueRundtPost(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  sentrum: Punkt,
  radius: number,
): Løypeutkast {
  const bane = strekkbane(utkast.event, fraId, tilId)
  if (bane.length < 2 || radius <= 0) return utkast

  // Leddet som går nærmest posten.
  let beste: { ledd: number; avstand: number } | null = null
  for (let i = 1; i < bane.length; i++) {
    const { avstand } = projiser([bane[i - 1]!, bane[i]!], sentrum)
    if (!beste || avstand < beste.avstand) beste = { ledd: i, avstand }
  }
  if (!beste || beste.avstand >= radius) return utkast
  const a = bane[beste.ledd - 1]!
  const b = bane[beste.ledd]!

  // Der linja går inn i og ut av sirkelen.
  const dx = b.x - a.x
  const dy = b.y - a.y
  const A = dx * dx + dy * dy
  const fx = a.x - sentrum.x
  const fy = a.y - sentrum.y
  const B = 2 * (fx * dx + fy * dy)
  const C = fx * fx + fy * fy - radius * radius
  const disk = B * B - 4 * A * C
  if (A === 0 || disk <= 0) return utkast
  const t0 = (-B - Math.sqrt(disk)) / (2 * A)
  const t1 = (-B + Math.sqrt(disk)) / (2 * A)
  // Står en av endene inne i sirkelen, er det ikke en post strekket passerer.
  if (t0 <= 0 || t1 >= 1) return utkast

  const v0 = Math.atan2(fy + t0 * dy, fx + t0 * dx)
  const v1 = Math.atan2(fy + t1 * dy, fx + t1 * dx)
  // Den korte veien rundt ligger på samme side som linja. Går linja rett
  // gjennom midten, velges venstre side sett i løperetningen.
  let sveip = Math.atan2(Math.sin(v1 - v0), Math.cos(v1 - v0))
  if (Math.abs(Math.abs(sveip) - Math.PI) < 1e-9) {
    const venstre = Math.atan2(dx, -dy)
    const midt = v0 + Math.PI / 2
    sveip = Math.cos(midt - venstre) >= 0 ? Math.PI : -Math.PI
  }

  // Punkter med høyst 20° imellom. Kordene mellom dem skal ikke skjære inn i
  // sirkelen, så de midterste legges litt utenfor.
  const n = Math.max(2, Math.ceil(Math.abs(sveip) / ((20 * Math.PI) / 180)))
  const steg = sveip / n
  const ytre = radius / Math.cos(steg / 2)
  const bue: Punkt[] = []
  for (let k = 0; k <= n; k++) {
    const v = v0 + k * steg
    const r = k === 0 || k === n ? radius : ytre
    bue.push({ x: sentrum.x + r * Math.cos(v), y: sentrum.y + r * Math.sin(v) })
  }

  return endreStrekk(utkast, fraId, tilId, (l) => {
    const bends = [...l.bends]
    bends.splice(beste!.ledd - 1, 0, ...bue)
    return medFulgteKlipp({ ...l, bends }, l, bane[0]!, bane[bane.length - 1]!)
  })
}

/**
 * Tar bort en bue rundt posten: knekkpunktene på strekket som ligger nær
 * sirkelen med `radius` rundt den.
 */
export function fjernBueRundtPost(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  sentrum: Punkt,
  radius: number,
): Løypeutkast {
  const nær = (p: Punkt) => Math.hypot(p.x - sentrum.x, p.y - sentrum.y) <= radius * 1.25
  const leg = (utkast.event.legs ?? []).find(
    (l) => !l.courseId && l.fromId === fraId && l.toId === tilId,
  )
  if (!leg?.bends.some(nær)) return utkast
  const bane = strekkbane(utkast.event, fraId, tilId)
  return endreStrekk(utkast, fraId, tilId, (l) =>
    medFulgteKlipp({ ...l, bends: l.bends.filter((p) => !nær(p)) }, l, bane[0]!, bane[bane.length - 1]!),
  )
}

/**
 * Gjør strekket rett igjen: alle knekkpunktene tas bort, også en bue rundt en
 * post. Klippene blir stående der de var på kartet.
 */
export function rettUtStrekk(utkast: Løypeutkast, fraId: string, tilId: string): Løypeutkast {
  const bane = strekkbane(utkast.event, fraId, tilId)
  if (bane.length <= 2) return utkast
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const ny: Leg = medFulgteKlipp({ ...l, bends: [] }, l, bane[0]!, bane[bane.length - 1]!)
    // Uten knekken der merkinga delte seg, er hele strekket merket.
    if (l.merkeSkille && (l.merking === 'første-del' || l.merking === 'siste-del')) {
      ny.merking = 'hele'
      delete ny.merkeSkille
    }
    return ny
  })
}

export function flyttKnekk(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  nr: number,
  p: Punkt,
): Løypeutkast {
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const ny = { ...l, bends: l.bends.map((b, i) => (i === nr ? p : b)) }
    // Der merkinga begynner eller slutter, er en knekk; de flyttes sammen.
    if (erSkille(l, l.bends[nr])) ny.merkeSkille = p
    return ny
  })
}

export function fjernKnekk(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  nr: number,
): Løypeutkast {
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const ny = { ...l, bends: l.bends.filter((_, i) => i !== nr) }
    // Uten knekken der merkinga delte seg, er hele strekket merket.
    if (erSkille(l, l.bends[nr])) {
      ny.merking = 'hele'
      delete ny.merkeSkille
    }
    return ny
  })
}

const erSkille = (l: Leg, p: Punkt | undefined): boolean =>
  Boolean(
    p &&
      l.merkeSkille &&
      (l.merking === 'første-del' || l.merking === 'siste-del') &&
      Math.hypot(l.merkeSkille.x - p.x, l.merkeSkille.y - p.y) < 0.01,
  )

// --- Merket løype -------------------------------------------------------------

/** Målsymbolet som svarer til merkinga på strekket inn til mål. */
const MÅLSYMBOL: Record<Merking, string | null> = {
  hele: '16.1',
  'siste-del': '16.2',
  ingen: '16.3',
  // Merket et stykke ut fra siste post, men ikke inn til mål: målet er umerket.
  'første-del': '16.3',
}

function medMålsymbol(c: Control, ref: string): Control {
  if (c.kind !== 'finish') return c
  const nå = c.descriptions.find((d) => d.box === 'all')?.ref
  if (nå === ref) return c
  return {
    ...c,
    descriptions: [...c.descriptions.filter((d) => d.box !== 'all'), { box: 'all', ref }],
  }
}

/**
 * Merker strekket mellom to poster: hele, eller et stykke fra den ene enden.
 *
 * Er bare en del merket, deler `skille` strekket. Punktet blir også en knekk,
 * slik Purple Pen krever — der merkinga begynner, svinger løypa uansett sjelden
 * rett videre. Et skille som sto der fra før, flyttes.
 *
 * Går strekket inn til mål, følger målsymbolet i postbeskrivelsen med: merket
 * hele veien (16.1), fra innløpet (16.2) eller ikke merket (16.3).
 */
export function settMerking(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  merking: Merking,
  skille?: Punkt,
): Løypeutkast {
  const delvis = merking === 'første-del' || merking === 'siste-del'
  if (delvis && !skille) return utkast
  const bane = strekkbane(utkast.event, fraId, tilId)
  if (bane.length < 2) return utkast

  let neste = endreStrekk(utkast, fraId, tilId, (l) => {
    // Knekken det gamle skillet sto i, var bare der for merkingas skyld.
    const bends = l.bends.filter((b) => !erSkille(l, b))
    const ny: Leg = { ...l, bends, merking }
    delete ny.merkeSkille
    if (delvis) {
      const { fra, til } = { fra: bane[0]!, til: bane.at(-1)! }
      const treff = projiser([fra, ...bends, til], skille!)
      ny.bends = [...bends]
      ny.bends.splice(treff.ledd - 1, 0, treff.punkt)
      ny.merkeSkille = treff.punkt
    }
    return ny
  })

  const symbol = MÅLSYMBOL[merking]
  if (symbol && neste.event.controls.some((c) => c.id === tilId && c.kind === 'finish')) {
    neste = endrePost(neste, tilId, (c) => medMålsymbol(c, symbol))
  }
  return neste
}

/**
 * Setter merkinga til mål fra målets side: merket hele veien fra siste post,
 * fra innløpet, eller ikke merket. Gjelder alle løypene som går i mål her.
 *
 * «Hele veien» og «ingen» settes også på strekkene inn til målet, så kartet og
 * postbeskrivelsen sier det samme. «Fra innløpet» endrer bare symbolet: hvor
 * merkinga begynner, må pekes ut på hvert strekk.
 */
export function settMålmerking(
  utkast: Løypeutkast,
  målId: string,
  ref: '16.1' | '16.2' | '16.3',
): Løypeutkast {
  let neste = utkast
  if (ref !== '16.2') {
    const siste = new Set<string>()
    for (const l of utkast.event.courses) {
      l.controlIds.forEach((id, i) => {
        if (id === målId && i > 0) siste.add(l.controlIds[i - 1]!)
      })
    }
    for (const fraId of siste) {
      neste = settMerking(neste, fraId, målId, ref === '16.1' ? 'hele' : 'ingen')
    }
  }
  return endrePost(neste, målId, (c) => medMålsymbol(c, ref))
}

/**
 * Klipper strekket rundt et punkt — eller tar klippet bort, om det alt er
 * klipt der. Ett verktøy og ett trykk begge veier, som saksa i Purple Pen.
 */
export function vekslStrekklipp(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  langs: number,
  lengde: number,
): Løypeutkast {
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const klipp = l.klipp ?? []
    const treff = klipp.findIndex((k) => langs >= k.fra && langs <= k.fra + k.lengde)
    const neste =
      treff >= 0
        ? klipp.filter((_, i) => i !== treff)
        : [...klipp, { fra: Math.max(0, langs - lengde / 2), lengde }].sort(
            (a, b) => a.fra - b.fra,
          )
    const ny = { ...l }
    if (neste.length > 0) ny.klipp = neste
    else delete ny.klipp
    return ny
  })
}

/**
 * Endrer klippene i en postring: postens egne, som gjelder alle løyper, eller
 * — med `løypeId` — de som bare gjelder den løypa (`Course.ringklipp`).
 */
function endreRingklipp(
  utkast: Løypeutkast,
  postIdValgt: string,
  løypeId: string | null,
  f: (klipp: Ringklipp[]) => Ringklipp[],
): Løypeutkast {
  if (løypeId === null) {
    return endrePost(utkast, postIdValgt, (c) => {
      const neste = f(c.ringklipp ?? [])
      const ny = { ...c }
      if (neste.length > 0) ny.ringklipp = neste
      else delete ny.ringklipp
      return ny
    })
  }
  return endreLøypa(utkast, løypeId, (l) => {
    const neste = f(l.ringklipp?.[postIdValgt] ?? [])
    const ringklipp = { ...l.ringklipp }
    if (neste.length > 0) ringklipp[postIdValgt] = neste
    else delete ringklipp[postIdValgt]
    const { ringklipp: _gammel, ...uten } = l
    return Object.keys(ringklipp).length > 0 ? { ...uten, ringklipp } : uten
  })
}

/**
 * Klipper postringen rundt en retning, eller tar bort klippet som er der.
 * Med `løypeId` gjelder klippet bare den løypa.
 */
export function vekslRingklipp(
  utkast: Løypeutkast,
  postIdValgt: string,
  vinkel: number,
  bredde = 40,
  løypeId: string | null = null,
): Løypeutkast {
  const v = ((vinkel % 360) + 360) % 360
  return endreRingklipp(utkast, postIdValgt, løypeId, (klipp) => {
    const inni = (k: { fra: number; til: number }) =>
      [v, v + 360, v - 360].some((a) => a >= k.fra && a <= k.til)
    return klipp.some(inni)
      ? klipp.filter((k) => !inni(k))
      : [...klipp, { fra: v - bredde / 2, til: v + bredde / 2 }]
  })
}

/**
 * Klipper strekket mellom to steder langs det — det som er dratt over, som med
 * saksa i Purple Pen. Klipp det nye griper inn i, slås sammen med det.
 */
export function leggTilStrekklipp(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  a: number,
  b: number,
): Løypeutkast {
  let fra = Math.max(0, Math.min(a, b))
  let til = Math.max(a, b)
  if (til - fra <= 0) return utkast
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const beholdes: Strekklipp[] = []
    for (const k of l.klipp ?? []) {
      if (k.fra + k.lengde < fra || k.fra > til) beholdes.push(k)
      else {
        fra = Math.min(fra, k.fra)
        til = Math.max(til, k.fra + k.lengde)
      }
    }
    const klipp = [...beholdes, { fra, lengde: til - fra }].sort((x, y) => x.fra - y.fra)
    return { ...l, klipp }
  })
}

/**
 * Klipper postringen fra en retning til en annen, i grader mot klokka slik
 * `vekslRingklipp` regner dem. `sveip` er hvor langt og hvilken vei draget gikk
 * rundt ringen; det avgjør hvilken av de to buene mellom endene som klippes.
 * Klipp det nye griper inn i, slås sammen med det.
 */
export function leggTilRingklipp(
  utkast: Løypeutkast,
  postIdValgt: string,
  fraVinkel: number,
  sveip: number,
  løypeId: string | null = null,
): Løypeutkast {
  if (Math.abs(sveip) < 0.5) return utkast
  const bredde = Math.min(360, Math.abs(sveip))
  const start = sveip > 0 ? fraVinkel : fraVinkel + sveip
  let fra = ((start % 360) + 360) % 360
  let til = fra + bredde
  return endreRingklipp(utkast, postIdValgt, løypeId, (klipp) => {
    // Hvert klipp prøves også én runde fram og tilbake, så overlapp over 0° fanges.
    let rest = [...klipp]
    let endret = true
    while (endret) {
      endret = false
      rest = rest.filter((k) => {
        for (const skift of [0, 360, -360]) {
          const kf = k.fra + skift
          const kt = k.til + skift
          if (kt >= fra && kf <= til) {
            fra = Math.min(fra, kf)
            til = Math.max(til, kt)
            endret = true
            return false
          }
        }
        return true
      })
    }
    if (til - fra >= 360) til = fra + 360
    const norm = ((fra % 360) + 360) % 360
    return [...rest, { fra: norm, til: norm + (til - fra) }]
  })
}

/** Det minste et klipp kan bli når en ende dras mot den andre. */
const MINSTE_RINGKLIPP = 2
const MINSTE_STREKKLIPP = 0.1

/**
 * Flytter den ene enden av et klipp i postringen — ankeret i enden av buen
 * som står igjen, som i Purple Pen. Enden følger draget den korteste veien
 * rundt fra der den sto, og kan ikke gå forbi den andre enden.
 */
export function flyttRingklippEnde(
  utkast: Løypeutkast,
  postIdValgt: string,
  nr: number,
  ende: 'fra' | 'til',
  vinkel: number,
  løypeId: string | null = null,
): Løypeutkast {
  return endreRingklipp(utkast, postIdValgt, løypeId, (alle) => {
    const klipp = alle[nr]
    if (!klipp) return alle
    const gammel = klipp[ende]
    const ny = gammel + ((((vinkel - gammel) % 360) + 540) % 360) - 180
    const k =
      ende === 'fra'
        ? { fra: Math.max(klipp.til - 360, Math.min(ny, klipp.til - MINSTE_RINGKLIPP)), til: klipp.til }
        : { fra: klipp.fra, til: Math.min(klipp.fra + 360, Math.max(ny, klipp.fra + MINSTE_RINGKLIPP)) }
    // Lagres med starten innenfor én runde, slik resten av appen venter.
    const skift = Math.floor(k.fra / 360) * 360
    const ringklipp = [...alle]
    ringklipp[nr] = { fra: k.fra - skift, til: k.til - skift }
    return ringklipp
  })
}

/**
 * Flytter den ene enden av et klipp i et strekk, til et sted `langs` strekket.
 * Enden kan ikke gå forbi den andre enden.
 */
export function flyttStrekklippEnde(
  utkast: Løypeutkast,
  fraId: string,
  tilId: string,
  nr: number,
  ende: 'fra' | 'til',
  langs: number,
): Løypeutkast {
  return endreStrekk(utkast, fraId, tilId, (l) => {
    const k = l.klipp?.[nr]
    if (!k) return l
    const slutt = k.fra + k.lengde
    const ny =
      ende === 'fra'
        ? (() => {
            const fra = Math.max(0, Math.min(langs, slutt - MINSTE_STREKKLIPP))
            return { fra, lengde: slutt - fra }
          })()
        : { fra: k.fra, lengde: Math.max(MINSTE_STREKKLIPP, langs - k.fra) }
    const klipp = [...l.klipp!]
    klipp[nr] = ny
    return { ...l, klipp }
  })
}

// --- Layout: whiteout, tekst, bilder, linjer, rammer, postbeskrivelse -------

/** Legger et layoutobjekt på kartet. Gir utkastet og id-en objektet fikk. */
export function leggTilObjekt(
  utkast: Løypeutkast,
  objekt: Omit<Kartobjekt, 'id'>,
): { utkast: Løypeutkast; id: string } {
  const nr = (utkast.sisteObjekt ?? høyesteObjekt(utkast.event)) + 1
  const id = String(nr)
  return {
    utkast: {
      ...med(utkast, {
        ...utkast.event,
        objekter: [...(utkast.event.objekter ?? []), { ...objekt, id }],
      }),
      sisteObjekt: nr,
    },
    id,
  }
}

export function endreObjekt(
  utkast: Løypeutkast,
  id: string,
  endring: Partial<Kartobjekt> | ((o: Kartobjekt) => Kartobjekt),
): Løypeutkast {
  return med(utkast, {
    ...utkast.event,
    objekter: (utkast.event.objekter ?? []).map((o) =>
      o.id !== id ? o : typeof endring === 'function' ? endring(o) : { ...o, ...endring },
    ),
  })
}

/** Bytter ut objektene med samme id som i `nye`, i ett grep. */
export function byttObjekter(utkast: Løypeutkast, nye: readonly Kartobjekt[]): Løypeutkast {
  const perId = new Map(nye.map((o) => [o.id, o]))
  return med(utkast, {
    ...utkast.event,
    objekter: (utkast.event.objekter ?? []).map((o) => perId.get(o.id) ?? o),
  })
}

export function slettObjekt(utkast: Løypeutkast, id: string): Løypeutkast {
  return med(utkast, {
    ...utkast.event,
    objekter: (utkast.event.objekter ?? []).filter((o) => o.id !== id),
  })
}

/**
 * Flytter arket løypa (eller delen) skrives ut på: lagrer det nye utsnittet.
 * Layouten står fast på papiret — kartet og løypa glir under den. Objekter
 * som ikke vet hvilket ark de er lagt ut på, merkes med `fraMidt`, midten av
 * arket de stod på; da følger de arket herfra (`Kartobjekt.arkmidt`).
 * Koordinatene deres endres ikke, så andre løyper som har dem på et ark med
 * samme midte, ser dem der de var. Løypas egne hvite felt i terrenget ligger
 * på kartet og merkes ikke (`kartfaste`).
 */
export function flyttArket(
  utkast: Løypeutkast,
  løypeId: string | null,
  del: number | null | undefined,
  utskrift: Utskrift,
  fraMidt: Punkt,
): Løypeutkast {
  const u = settUtskrift(utkast, løypeId, utskrift, del)
  const vises = objekterIVisningen(u.event.objekter, løypeId, del)
  const påKartet = kartfaste(vises, løypeId)
  const merkes = new Set(vises.filter((o) => !o.arkmidt && !påKartet.has(o.id)).map((o) => o.id))
  if (merkes.size === 0) return u
  return med(u, {
    ...u.event,
    objekter: (u.event.objekter ?? []).map((o) => (merkes.has(o.id) ? { ...o, arkmidt: { ...fraMidt } } : o)),
  })
}

/**
 * Flytter flere layoutobjekter og påtrykksymboler like langt, som ett grep.
 * Et hvitt felt flyttes som når det dras alene: i et nøkkelhull flyttes bare
 * hullet. Id-er som ikke finnes, hoppes over.
 */
export function flyttObjekter(
  utkast: Løypeutkast,
  ider: readonly string[],
  dx: number,
  dy: number,
): Løypeutkast {
  if (ider.length === 0 || (dx === 0 && dy === 0)) return utkast
  const valgt = new Set(ider)
  const flytt = (ring: Punkt[]) => ring.map((q) => ({ x: q.x + dx, y: q.y + dy }))
  const { objekter, symboler } = utkast.event
  return med(utkast, {
    ...utkast.event,
    ...(objekter
      ? {
          objekter: objekter.map((o) =>
            !valgt.has(o.id)
              ? o
              : {
                  ...o,
                  punkter: o.art === 'whiteout' ? flyttHvittFelt(o.punkter, dx, dy) : flytt(o.punkter),
                },
          ),
        }
      : {}),
    ...(symboler
      ? {
          symboler: symboler.map((s) =>
            !s.id || !valgt.has(s.id)
              ? s
              : { ...s, punkter: flytt(s.punkter), ...(s.hull ? { hull: s.hull.map(flytt) } : {}) },
          ),
        }
      : {}),
  })
}

/**
 * Flytter et layoutobjekt ett hakk fram eller bak i laget det tegnes i, blant
 * objektene på arket som vises (`synlige`). Fargen bestemmer hvilket lag som
 * ligger over hvilket (`tegnelag`); rekkefølgen i lista bestemmer resten.
 */
export function flyttObjektILaget(
  utkast: Løypeutkast,
  synlige: readonly string[],
  id: string,
  retning: 'fram' | 'bak',
): Løypeutkast {
  const ny = flyttILaget(utkast.event.objekter ?? [], new Set(synlige), id, retning)
  return ny ? med(utkast, { ...utkast.event, objekter: ny }) : utkast
}

/** Tar bort flere layoutobjekter og påtrykksymboler på én gang. */
export function slettObjekter(utkast: Løypeutkast, ider: readonly string[]): Løypeutkast {
  if (ider.length === 0) return utkast
  const valgt = new Set(ider)
  const { objekter, symboler } = utkast.event
  return med(utkast, {
    ...utkast.event,
    ...(objekter ? { objekter: objekter.filter((o) => !valgt.has(o.id)) } : {}),
    ...(symboler ? { symboler: symboler.filter((s) => !s.id || !valgt.has(s.id)) } : {}),
  })
}

/**
 * Dupliserer ett eller flere layoutobjekter og/eller påtrykksymboler, forskjøvet
 * med `(dx, dy)` i kartmillimeter. Gir det nye utkastet og id-ene til kopiene.
 */
export function dupliserObjekter(
  utkast: Løypeutkast,
  ider: readonly string[],
  dx: number,
  dy: number,
): { utkast: Løypeutkast; ider: string[] } {
  if (ider.length === 0) return { utkast, ider: [] }
  const valgt = new Set(ider)
  const flytt = (ring: Punkt[]) => ring.map((q) => ({ x: q.x + dx, y: q.y + dy }))
  let u = utkast
  const nyeIder: string[] = []
  for (const o of utkast.event.objekter ?? []) {
    if (!valgt.has(o.id)) continue
    const { id: _gammel, ...rest } = o
    const lagt = leggTilObjekt(u, {
      ...rest,
      punkter: o.art === 'whiteout' ? flyttHvittFelt(o.punkter, dx, dy) : flytt(o.punkter),
    })
    u = lagt.utkast
    nyeIder.push(lagt.id)
  }
  for (const s of utkast.event.symboler ?? []) {
    if (!s.id || !valgt.has(s.id)) continue
    const { id: _gammel, ...rest } = s
    const lagt = leggTilSymbol(u, {
      ...rest,
      punkter: flytt(s.punkter),
      ...(s.hull ? { hull: s.hull.map(flytt) } : {}),
    })
    u = lagt.utkast
    nyeIder.push(lagt.id)
  }
  return { utkast: u, ider: nyeIder }
}

/**
 * Limer inn kopierte layoutobjekter og/eller påtrykksymboler sentrert rundt
 * `mål` (eller forskjøvet med `(4, -4)` mm hvis `mål` er null). Når `løypeId`
 * er satt og et kopiert objekt gjaldt bestemte løyper, legges kopien på den
 * aktive løypa i stedet for kildeløypa.
 */
export function limInnObjekter(
  utkast: Løypeutkast,
  objekter: readonly Kartobjekt[],
  symboler: readonly Kartsymbol[],
  mål: Punkt | null,
  løypeId: string | null,
): { utkast: Løypeutkast; ider: string[] } {
  if (objekter.length === 0 && symboler.length === 0) return { utkast, ider: [] }
  const allePunkter: Punkt[] = [
    ...objekter.flatMap((o) => o.punkter),
    ...symboler.flatMap((s) => s.punkter),
  ]
  if (allePunkter.length === 0) return { utkast, ider: [] }
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const p of allePunkter) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  const dx = mål ? mål.x - (minX + maxX) / 2 : 4
  const dy = mål ? mål.y - (minY + maxY) / 2 : -4
  const flytt = (ring: Punkt[]) => ring.map((q) => ({ x: q.x + dx, y: q.y + dy }))
  let u = utkast
  const nyeIder: string[] = []
  for (const o of objekter) {
    const { id: _gammel, ...rest } = o
    const løyper = o.løyper && løypeId ? [løypeId] : o.løyper
    const lagt = leggTilObjekt(u, {
      ...rest,
      ...(løyper ? { løyper } : {}),
      punkter: o.art === 'whiteout' ? flyttHvittFelt(o.punkter, dx, dy) : flytt(o.punkter),
    })
    u = lagt.utkast
    nyeIder.push(lagt.id)
  }
  for (const s of symboler) {
    const { id: _gammel, ...rest } = s
    const løyper = s.løyper && løypeId ? [løypeId] : s.løyper
    const lagt = leggTilSymbol(u, {
      ...rest,
      ...(løyper ? { løyper } : {}),
      punkter: flytt(s.punkter),
      ...(s.hull ? { hull: s.hull.map(flytt) } : {}),
    })
    u = lagt.utkast
    nyeIder.push(lagt.id)
  }
  return { utkast: u, ider: nyeIder }
}

/**
 * Låser retningen fra `fra` til `til` til nærmeste 45°-steg (0°, 45°, 90°, …),
 * med samme avstand. Brukes når Shift holdes nede under tegning av linjer og
 * flater.
 */
export function låsRetning(fra: Punkt, til: Punkt): Punkt {
  const dx = til.x - fra.x
  const dy = til.y - fra.y
  const lengde = Math.hypot(dx, dy)
  if (lengde === 0) return til
  const vinkel = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
  return {
    x: fra.x + Math.cos(vinkel) * lengde,
    y: fra.y + Math.sin(vinkel) * lengde,
  }
}

/**
 * Låser et rektangel eller en ellipse fra `fra` til `til` til 1:1-forhold
 * (kvadrat eller sirkel) i samme kvadrant. Brukes når Shift holdes nede.
 */
export function låsKvadrat(fra: Punkt, til: Punkt): Punkt {
  const dx = til.x - fra.x
  const dy = til.y - fra.y
  const side = Math.max(Math.abs(dx), Math.abs(dy))
  return {
    x: fra.x + (dx < 0 ? -side : side),
    y: fra.y + (dy < 0 ? -side : side),
  }
}

/**
 * Legger et helt kartoppsett på kartet, i én løype eller i alle. Med
 * `erstatt` tas layouten som står akkurat der bort først: i en løype det som
 * bare hører til den løypa, i «alle» det som står i alle løyper.
 */
export function brukOppsett(
  utkast: Løypeutkast,
  objekter: Omit<Kartobjekt, 'id' | 'løyper'>[],
  løypeId: string | null,
  erstatt = false,
): Løypeutkast {
  let beholdt = utkast.event.objekter ?? []
  if (erstatt) {
    // I en løype det som bare står der; i «alle» det som står overalt eller
    // bare i «Alle poster».
    const borte = (o: Kartobjekt) =>
      løypeId
        ? o.løyper?.length === 1 && o.løyper[0] === løypeId
        : !o.løyper || o.løyper.length === 0 || (o.løyper.length === 1 && o.løyper[0] === ALLE_POSTER)
    // En korridor følger terrenget, ikke arket, og hører ikke til arkmalen.
    beholdt = beholdt.filter((o) => o.art === 'korridor' || o.art === 'filterområde' || !borte(o))
  }
  let nr = utkast.sisteObjekt ?? høyesteObjekt(utkast.event)
  const nye: Kartobjekt[] = objekter.map((o) => ({
    ...o,
    ...(løypeId ? { løyper: [løypeId] } : {}),
    id: String(++nr),
  }))
  return {
    ...med(utkast, { ...utkast.event, objekter: [...beholdt, ...nye] }),
    ...(objekter.length > 0 ? { sisteObjekt: nr } : {}),
  }
}

/** Objektene som vises i en løype (og ev. én del av den) — eller alle, når ingen løype er valgt. */
export function objekterFor(
  event: EventData,
  løypeId: string | null,
  del?: number | null,
): Kartobjekt[] {
  return objekterIVisningen(event.objekter, løypeId, del)
}

/**
 * Flata eller linja under et trykk, for objektene som tegnes i kartlaget og
 * ikke har noen egen trykkflate. Det øverste vinner — det som ble tegnet sist.
 */
export function objektVed(
  objekter: Kartobjekt[],
  p: Punkt,
  toleranse: number,
): Kartobjekt | undefined {
  for (const o of [...objekter].reverse()) {
    if ((o.art === 'whiteout' || o.art === 'flate') && iFlate(o.punkter, p)) return o
    // Et område med eget kartinnhold gripes i kanten, så kartet inni fortsatt kan brukes.
    if (o.art === 'filterområde' && o.punkter.length >= 3 && projiser([...o.punkter, o.punkter[0]!], p).avstand <= toleranse) return o
    if ((o.art === 'linje' || o.art === 'linjetekst') && projiser(o.punkter, p).avstand <= toleranse) return o
    // Korridoren gripes i midtlinja, så det som ligger i den, fortsatt kan velges.
    if (o.art === 'korridor' && o.punkter.length >= 2 && projiser(midtlinje(o), p).avstand <= toleranse) return o
    if (o.art === 'ramme' || o.art === 'ellipse') {
      const [a, b] = o.punkter
      if (!a || !b) continue
      const hjørner = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a]
      if (projiser(hjørner, p).avstand <= toleranse) return o
    }
  }
  return undefined
}

// --- Påtrykk: forbudte, farlige og stengte områder ---------------------------

/**
 * Legger et påtrykksymbol på kartet. Det deler nummerrekke med layoutobjektene,
 * slik spesialobjektene gjør i Purple Pen-fila.
 */
export function leggTilSymbol(
  utkast: Løypeutkast,
  symbol: Omit<Kartsymbol, 'id'>,
): { utkast: Løypeutkast; id: string } {
  const nr = (utkast.sisteObjekt ?? høyesteObjekt(utkast.event)) + 1
  const id = String(nr)
  const ny = med(utkast, {
    ...utkast.event,
    symboler: [...(utkast.event.symboler ?? []), { ...symbol, id }],
  })
  // En sperring får beltet sitt i `med`, med en id etter denne.
  return { utkast: { ...ny, sisteObjekt: Math.max(nr, ny.sisteObjekt ?? 0) }, id }
}

export function endreSymbol(
  utkast: Løypeutkast,
  id: string,
  endring: Partial<Kartsymbol> | ((s: Kartsymbol) => Kartsymbol),
): Løypeutkast {
  return med(utkast, {
    ...utkast.event,
    symboler: (utkast.event.symboler ?? []).map((s) =>
      s.id !== id ? s : typeof endring === 'function' ? endring(s) : { ...s, ...endring },
    ),
  })
}

export function slettSymbol(utkast: Løypeutkast, id: string): Løypeutkast {
  return med(utkast, {
    ...utkast.event,
    symboler: (utkast.event.symboler ?? []).filter((s) => s.id !== id),
  })
}

/** Påtrykket som vises i en løype (og ev. én del av den) — eller alt, når ingen løype er valgt. */
export function symbolerFor(
  event: EventData,
  løypeId: string | null,
  del?: number | null,
): Kartsymbol[] {
  return (event.symboler ?? []).filter((s) => {
    if (!løypeId) return visesUtenLøype(s)
    if (s.løyper && !s.løyper.includes(løypeId)) return false
    if (del !== undefined && del !== null && s.deler?.[løypeId]?.length) {
      return s.deler[løypeId]!.includes(del)
    }
    return true
  })
}

/** Arter som er flater, og tegnes skravert. */
export const OMRÅDEARTER = ['forbudt-område', 'farlig-område', 'stengt-område'] as const
export type Områdeart = (typeof OMRÅDEARTER)[number]
export const erOmråde = (s: Kartsymbol): boolean =>
  (OMRÅDEARTER as readonly string[]).includes(s.art)

/**
 * Påtrykket under et trykk: innenfor en flate, eller nær en linje eller et
 * punkt. Det øverste vinner. Symboler uten id kan ikke skrives tilbake, og
 * velges derfor ikke.
 */
export function symbolVed(
  symboler: Kartsymbol[],
  p: Punkt,
  toleranse: number,
): Kartsymbol | undefined {
  for (const s of [...symboler].reverse()) {
    if (!s.id) continue
    if (erOmråde(s)) {
      if (iFlate(s.punkter, p) && !(s.hull ?? []).some((h) => iFlate(h, p))) {
        // Beltet bak en sperring følger grensa; et trykk i det velger grensa.
        if (s.sperring !== undefined) {
          const grense = symboler.find((g) => g.id === s.sperring)
          if (grense) return grense
          continue
        }
        return s
      }
    } else if (s.punkter.length === 1) {
      const [q] = s.punkter
      if (Math.hypot(q!.x - p.x, q!.y - p.y) <= toleranse * 2) return s
    } else if (projiser(s.punkter, p).avstand <= toleranse) return s
  }
  return undefined
}

function iFlate(ring: Punkt[], p: Punkt): boolean {
  let inne = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inne = !inne
    }
  }
  return inne
}
