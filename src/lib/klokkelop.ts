/**
 * Klokkeløp: å løpe en løype med Garmin-klokka, som stempler postene selv.
 *
 * Verten lager løpet i appen («Løp med klokka» i Oppsett og Spor) og
 * krysser av løypene. Appen regner ut hvor postene står (georefereringen
 * finnes bare der, se lib/klokke.ts), og serveren tar vare på løpet som et
 * øyeblikksbilde: en ny løypeversjon endrer ikke et løp som er i gang før
 * verten ber om det (`medFlyttedePoster`).
 *
 * Løpet får en kode på seks sifre som mange kan bruke, så lenge løpet er
 * åpent. Løperen taster den på klokka — uten innlogging, uten noe å åpne på
 * telefonen — velger løype på klokka og løper. Klokka stempler posten når
 * GPS-en er innenfor radiusen, i rekkefølgen løypa har, og sender tidene til
 * serveren underveis, så verten ser resultatlista i dialogen.
 *
 * Modulen er ren, og importeres av serveren.
 */
import { kortKode, posisjon, spesialnumre } from './control.ts'
import type { Control, ControlStatus, Course } from './types.ts'
import type { Bibliotekinfo } from './bibliotek.ts'
import { vaskLøper } from './loperliste.ts'

/** `s` start, `p` post, `m` mål. */
export type Løpspostart = 's' | 'p' | 'm'

/**
 * Én post slik klokka får den: kode, breddegrad, lengdegrad og art. En liste
 * framfor et objekt, som `Klokkepost`: Monkey C holder hvert oppslag som en
 * hashtabell, og en klokke har lite minne.
 */
export type Løpspost = [kode: string, lat: number, lon: number, art: Løpspostart]

export interface Løpsløype {
  id: string
  navn: string
  /** Løypelengde i meter, rette strekk. */
  lengde: number
  /** I rekkefølge, med start først og mål sist når løypa har dem. */
  poster: Løpspost[]
  /**
   * Klassene som går løypa, fra løypefila (`Course.klasser`). Med flere
   * spør klokka hvilken løperen løper, og resultatene fordeles på dem.
   */
  klasser?: string[]
  /**
   * Reglene når løypa er en poengløype (score-O, `Course.art === 'poeng'`):
   * postene tas i hvilken som helst rekkefølge, og resultatet er poengene
   * innenfor makstida. Uten feltet er det en vanlig løype i rekkefølge.
   */
  poeng?: Poengregler
  /**
   * Når løypa er én av variantene i en gaflet løype. Hver gafling er en egen
   * løype i løpet, så klokka viser dem i lista og stempler postene i den som
   * velges; `id` og `navn` er variantens egne. Resultatene samles i den
   * løypa de er varianter av (`grunnløype`, `resultatgrupper`).
   */
  gafling?: Gafling
  /**
   * Plassene i `stemplingsposter` der et nytt drag begynner i en intervalløype
   * (`KartbyttePåPost.drag`): draget inn slutter ved posten, og det neste
   * begynner når løperen går fra den (`Løpsresultat.avgang`).
   */
  drag?: number[]
}

/** Løypa en variant hører til, navnet på den, og variantkoden («AB»). */
export interface Gafling {
  løype: string
  navn: string
  kode: string
}

/** En post som er flyttet, eller har fått en annen kode, siden løpet ble laget. */
export interface Flyttet {
  kode: string
  /** Koden den hadde, når den er en annen. */
  het?: string
  meter: number
}

/** Kortere enn dette (meter) er avrunding, ikke en flytting. */
const FLYTTET_MIN_M = 2

/**
 * Postene som er endret fra løypa i løpet til den samme løypa slik den er nå.
 * `null` når løypa har andre poster enn før: da er det ikke lenger det samme
 * å løpe, og resultatene passer ikke til den.
 */
export function flyttedePoster(iLøpet: Løpsløype, nå: Løpsløype): Flyttet[] | null {
  if (iLøpet.poster.length !== nå.poster.length) return null
  if (iLøpet.poster.some((p, i) => p[3] !== nå.poster[i][3])) return null
  return iLøpet.poster.flatMap(([het, lat, lon], i): Flyttet[] => {
    const [kode, nyLat, nyLon] = nå.poster[i]
    const nord = (nyLat - lat) * 111_195
    const øst = (nyLon - lon) * 111_195 * Math.cos((lat * Math.PI) / 180)
    const meter = Math.round(Math.hypot(nord, øst))
    if (meter < FLYTTET_MIN_M && het === kode) return []
    return [{ kode, ...(het !== kode ? { het } : {}), meter }]
  })
}

/**
 * Løypene i løpet med postene der de står i `nye`. Løypene, rekkefølgen og
 * hvor mange poster de har, er som før: klokkene og resultatene viser til dem
 * på plassen. En løype som ikke er i `nye`, eller har andre poster der, står
 * urørt. `null` når ingen er endret.
 */
export function medFlyttedePoster(iLøpet: readonly Løpsløype[], nye: readonly Løpsløype[]): Løpsløype[] | null {
  let endret = false
  const ut = iLøpet.map((l) => {
    const ny = nye.find((x) => x.id === l.id)
    if (!ny || !flyttedePoster(l, ny)?.length) return l
    endret = true
    return { ...l, poster: ny.poster, lengde: ny.lengde || l.lengde }
  })
  return endret ? ut : null
}

/** Id-en til en variant som løype i løpet. Kan stå i en adresse (`erLøypebildeId`). */
export const gaflingId = (løype: string, kode: string) => `${løype}_${kode}`

/** Løypa i løypefila: løypa selv, eller den løypa er en variant av. */
export const grunnløype = (l: Pick<Løpsløype, 'id' | 'gafling'>): string => l.gafling?.løype ?? l.id

/** Løypene i løpet slik de står i løypefila: variantene av en gaflet løype er én. */
export function grunnløyper(løyper: readonly Løpsløype[]): { id: string; navn: string; varianter: Løpsløype[] }[] {
  const ut = new Map<string, { id: string; navn: string; varianter: Løpsløype[] }>()
  for (const l of løyper) {
    const id = grunnløype(l)
    const g = ut.get(id)
    if (g) g.varianter.push(l)
    else ut.set(id, { id, navn: l.gafling?.navn ?? l.navn, varianter: [l] })
  }
  return [...ut.values()]
}

/** Det et resultat sier om løypa det er løpt i. */
export function løypefelt(l: Løpsløype): Pick<Løpsresultat, 'løype' | 'løypenavn' | 'gafling'> {
  return {
    løype: l.id,
    løypenavn: l.navn,
    ...(l.gafling ? { gafling: { løype: l.gafling.løype, kode: l.gafling.kode } } : {}),
  }
}

/** Løypa i løypefila et resultat hører til. */
const grunnløypeTil = (r: Pick<Løpsresultat, 'løype' | 'gafling'>): string => r.gafling?.løype ?? r.løype

/**
 * Poengorientering (score-O): løperen har en makstid og tar så mange poster
 * hen rekker, i den rekkefølgen hen vil. Hver post gir poengene sine én gang,
 * og den som kommer for sent i mål, får trukket poeng for hvert påbegynte
 * minutt. Kommer løperen mer enn `grense` minutter for sent, teller ikke
 * resultatet. Flest poeng vinner; ved likt vinner den raskeste.
 */
export interface Poengregler {
  /** Poengene for hver post i `stemplingsposter` (målet har 0). */
  verdier: number[]
  /** Makstida i sekunder. */
  makstid: number
  /** Poeng trukket per påbegynt minutt over makstida. */
  trekk: number
  /** Minutter over makstida før resultatet ikke teller. `null`: ingen grense. */
  grense: number | null
}

export const MAKSTID_STANDARD_MIN = 45
export const GRENSE_STANDARD_MIN = 30

/** Poengene et resultat i en poengløype gir. */
export interface Poengsum {
  /** Poengene for postene som er tatt. */
  poeng: number
  /** Poengene som er trukket for å komme for sent. */
  trekk: number
  /** Poeng minus trekk, aldri under null. */
  sum: number
  /** Antall poster som er tatt (uten målet). */
  antall: number
  /** Tiden i mål, eller ved siste post uten mål. `null` uten. */
  tid: number | null
  /** Sekunder over makstida. */
  over: number
  /** Mer enn `grense` minutter over: resultatet teller ikke. */
  forSent: boolean
}

/** Sann når løypa i løpet er en poengløype. */
export function erPoengløp(løype: Pick<Løpsløype, 'poeng'> | null | undefined): løype is { poeng: Poengregler } {
  return Boolean(løype?.poeng)
}

/** Om løypa har mål sist blant postene som stemples. */
function harMål(løype: Pick<Løpsløype, 'poster'>): boolean {
  return løype.poster.at(-1)?.[3] === 'm'
}

/**
 * Poengene for et resultat: postene som er tatt, trekket for tiden over
 * makstida (per påbegynte minutt), og summen.
 */
export function poengFor(
  r: Pick<Løpsresultat, 'tider' | 'godkjent'>,
  løype: Pick<Løpsløype, 'poster' | 'poeng'>,
): Poengsum {
  const regler = løype.poeng ?? { verdier: [], makstid: 0, trekk: 0, grense: null }
  const poster = stemplingsposter(løype)
  let poeng = 0
  let antall = 0
  let sist: number | null = null
  r.tider.forEach((t, i) => {
    if (t === null && !r.godkjent?.includes(i)) return
    if (t !== null && (sist === null || t > sist)) sist = t
    if (poster[i]?.[3] === 'm') return
    antall++
    poeng += regler.verdier[i] ?? 0
  })
  const målIndeks = poster.length - 1
  const tid = harMål(løype) ? (r.tider[målIndeks] ?? null) : sist
  const over = tid !== null && regler.makstid > 0 ? Math.max(0, tid - regler.makstid) : 0
  const trekk = Math.ceil(over / 60) * regler.trekk
  const forSent = regler.grense !== null && over > regler.grense * 60
  return { poeng, trekk, sum: Math.max(0, poeng - trekk), antall, tid, over, forSent }
}

/** «45 min», eller «1 t 30 min». */
export function minuttTekst(sekunder: number): string {
  const min = Math.round(sekunder / 60)
  const t = Math.floor(min / 60)
  return t > 0 ? `${t} t${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`
}

/**
 * Hvem som kan laste opp spor på resultatsida:
 * - `klubb`: de som er logget inn i appen, altså klubbens egne (standard).
 * - `eventor`: også alle med en bruker i Eventor, fra hvilken som helst
 *   klubb. Gjelder bare når serveren har Eventor; ellers som `klubb`.
 * - `alle`: hvem som helst med koden, uten innlogging.
 * Den som slipper til, kan laste opp for andre løpere også.
 */
export type Opplasting = 'klubb' | 'eventor' | 'alle'

export const OPPLASTINGER: { verdi: Opplasting; navn: string }[] = [
  { verdi: 'klubb', navn: 'Innloggede i klubben' },
  { verdi: 'eventor', navn: 'Alle med Eventor-bruker' },
  { verdi: 'alle', navn: 'Alle med koden' },
]

export function lesOpplasting(rå: unknown): Opplasting | undefined {
  return rå === 'klubb' || rå === 'eventor' || rå === 'alle' ? rå : undefined
}

export interface Klokkeløp {
  id: string
  /** Koden på seks sifre som tastes på klokka. */
  kode: string
  tittel: string
  /** Så nær posten (meter) klokka må være for å stemple. */
  radius: number
  løyper: Løpsløype[]
  /** Millisekunder siden 1970. */
  opprettet: number
  /** Etter dette slipper koden ingen flere inn. Resultater tas fortsatt imot. */
  utløper: number
  /**
   * Om løperen kan få hjelp på klokka: «Vis vei» (pil og avstand) og kartet.
   * Strekkene der hjelpen ble brukt, merkes med † i resultatene.
   */
  hjelp: boolean
  /**
   * Fra når (ms) kartet og sporene kan ses av alle med koden, gjennom «Se
   * sporene» på resultatsida. `null` eller borte: når koden utløper
   * (`visesFra`). Før det ser de bare resultatlista, så kartet ikke slipper
   * ut mens noen ennå ikke har løpt.
   */
  visningFra?: number | null
  /** Hvem som kan laste opp spor. Mangler i løp fra før valget: `klubb`. */
  opplasting?: Opplasting
  /**
   * Om resultatene og sporene er åpne for alle (standard). `false`: bare for
   * dem som er logget inn — løpet står ikke i arkivet for andre, resultatsida
   * ber om innlogging, og «Se sporene» slipper bare innloggede til.
   */
  offentlig?: boolean
  /**
   * Løpet i Eventor, satt av verten: brikketidene hentes derfra. Uten hentes
   * de fra løpet i arrangørsystemet som er koblet til arrangementet.
   */
  eventorId?: string | null
  /** Sist brikketidene ble hentet, og hvordan det gikk. */
  brikketider?: Brikkehenting | null
  /**
   * Løpet ligger i treningsbiblioteket (`lib/bibliotek.ts`): koden utløper
   * ikke, og klubben ser det på startsida. `null` eller borte: ikke der.
   */
  bibliotek?: Bibliotekinfo | null
  /** Hvilken gafling hver løper skal ha, satt av verten på forhånd. */
  tildeling?: Tildelt[]
}

/**
 * En løper med en gafling tildelt på forhånd. Klokka som kobler seg til med
 * navnet (`navnenøkkel`), får den øverst i lista over løyper.
 */
export interface Tildelt {
  navn: string
  /** `Løpsløype.id` til gaflingen. */
  løype: string
  /** Fra løperlista (`lib/loperliste.ts`): bare så verten finner løperen igjen. */
  startnr?: string
  lag?: string
  etappe?: number
}

/** Hvor brikketidene kom fra: Arrangørsystemet (som har koblingen til Eventor), eller Eventor direkte. */
export type Brikkekilde = 'arrangør' | 'eventor'

export interface Brikkehenting {
  /** Ms siden 1970. */
  hentet: number
  kilde: Brikkekilde
  /** Løpet i Eventor tidene er fra. */
  eventorId: string
  /** Løperne som ble ført, og de som ikke passet i noen løype i løpet. */
  antall: number
  utenLøype: number
}

/**
 * Når løperen gikk fra en post: plassen i `tider`, og sekunder fra start. 1
 * til slutt: løperen startet draget selv, med LAP og START.
 */
export type Avgang = [plass: number, sekunder: number, forHånd?: 1]

export interface Løpsresultat {
  /** Løperen: ett forsøk med koden. */
  id: string
  navn: string
  /**
   * Klubben løperen løper for: fra innstillingene til klokkeappen, eller
   * fra resultatlista i Eventor. Valgfri.
   */
  klubb?: string
  /**
   * Person-id-en i Eventor: fra innstillingene til klokkeappen, eller fra
   * resultatlista. Knytter et spor til brikketidene uten å gjette på navnet
   * (`brikkekobling`).
   */
  eventorPerson?: string
  /** Løypa (id) og navnet den hadde. */
  løype: string
  løypenavn: string
  /** Når løypa er en gafling: løypa den er en variant av, og variantkoden. */
  gafling?: Omit<Gafling, 'navn'>
  /**
   * Gaflingen løperen valgte på klokka, når sporet viser at hen løp en annen
   * (`medFunnet`). `gafling` er da den hen løp.
   */
  valgtGafling?: string
  /**
   * Klassen løperen løp, en av `Løpsløype.klasser`. Mangler når løypa har
   * én klasse eller ingen, og i resultater fra før klassene fantes.
   */
  klasse?: string
  /** Når løpet ble startet på klokka, i sekunder siden 1970. */
  start: number
  /**
   * Tiden fra start til hver post etter starten (mål med), i sekunder.
   * `null` er ikke stemplet (ennå).
   */
  tider: (number | null)[]
  /** Indekser i `tider` som er stemplet for hånd, uten at GPS-en var der. */
  manuelle: number[]
  /**
   * Indekser i `tider` der strekket inn til posten ble løpt med hjelp på
   * klokka (pil eller kart). Mangler i resultater fra før hjelpen fantes.
   */
  hjelp?: number[]
  /**
   * Indekser i `tider` som er funnet igjen i sporet. Fra klokka: posten ble
   * ikke stemplet, men sporet viser at løperen var der (`medFunnet`). Fra en
   * fil: sporet gikk like utenfor radiusen (`Stempling.utenfor`).
   */
  fraSpor?: number[]
  /**
   * I en intervalløype: når løperen gikk fra posten et nytt drag begynner ved
   * (`Løpsløype.drag`): `[plassen i tider, sekunder fra start]`. Regnet av
   * sporet (`lib/dragpause.ts`), eller målt av klokka når sporet mangler eller
   * løperen startet draget for hånd. Mangler for et drag det ikke er kjent
   * for. `tider` har pausene med; `utenPauser` tar dem ut.
   */
  avgang?: Avgang[]
  /** Mål er nådd, eller løperen har gitt seg. */
  ferdig: boolean
  /** Millisekunder siden 1970, da serveren sist fikk noe. */
  oppdatert: number
  /**
   * `fil`: tidene er regnet av et spor løperen lastet opp (virtuelle
   * stemplinger, `lib/stempling.ts`), ikke stemplet av klokka.
   * `eventor`: brikketidene fra resultatlista i Eventor (`hentBrikketider`
   * på serveren). Start er starttiden der, og tidene er fra brikka.
   */
  kilde?: 'fil' | 'eventor'
  /**
   * Bare i det `medBrikketider` gir: løperen med brikketider har også et
   * spor i løpet, fra klokka eller en fil, som er slått sammen med raden.
   */
  spor?: boolean
  /**
   * Hvem som lastet opp sporet, når det var en innlogget bruker som gjorde
   * det for en annen løper. Med det felles passordet vet serveren ikke hvem.
   */
  lastetOppAv?: string
  /**
   * Navnet er gitt i appen (avspillingen, `giNavn` på serveren): det klokka
   * sender etterpå, skriver ikke over det.
   */
  navnSatt?: boolean
  /**
   * Verten har ført tidene fra en fil i denne løypa: regnes de om, skal de ikke
   * havne i en annen gafling av den (`Klokkeløplager.regnOm`).
   */
  løypeSatt?: boolean
  /** Verten har rettet løypa, klassen eller postene (`lib/resultatretting.ts`). */
  rettelse?: boolean
  /** Løypa løperen valgte på klokka, når verten har ført resultatet i en annen. */
  valgtLøype?: string
  /** Indekser i `tider` verten har satt eller tatt bort. */
  rettet?: number[]
  /** Indekser i `tider` uten tid, som verten har godkjent likevel: posten er tatt. */
  godkjent?: number[]
}

export type Resultatstatus = 'ok' | 'mangler' | 'underveis'

/**
 * Så lenge (ms) en løper som ikke er i mål, regnes som ute etter at klokka sist
 * ga lyd fra seg. Deretter er batteriet tomt, eller løperen glemte å avslutte.
 */
export const UTE_MAKS_MS = 4 * 3600 * 1000

export const RADIUS_STANDARD = 20
export const RADIUS_MIN = 8
export const RADIUS_MAKS = 50
export const DAGER_STANDARD = 7
export const DAGER_MAKS = 60
export const MAKS_LØPSTITTEL = 80

/**
 * Om resultatene og sporene i løpet er åpne for alle. Et nytt løp er privat
 * (`lesNyttløp`); løp fra før valget fantes, er offentlige, slik de var.
 */
export function erOffentlig(løp: Pick<Klokkeløp, 'offentlig'>): boolean {
  return løp.offentlig !== false
}

/** Når kartet og sporene kan ses av alle med koden. */
export function visesFra(løp: Pick<Klokkeløp, 'visningFra' | 'utløper' | 'bibliotek'>): number {
  // I biblioteket utløper ikke koden; kartet er der å skrive ut, så sporene
  // er det også, fra løpet ble lagt ut.
  return løp.visningFra ?? (løp.bibliotek ? løp.bibliotek.lagtUt : løp.utløper)
}

/** Flere poster enn en løype har, og flere løyper enn et løp. Bare tak. */
const MAKS_POSTER = 120
const MAKS_LØYPER = 120

const rund5 = (grader: number) => Math.round(grader * 1e5) / 1e5

/** Postene etter starten: de klokka stempler, og som `tider` følger. */
export function stemplingsposter(løype: Pick<Løpsløype, 'poster'>): Løpspost[] {
  return løype.poster.filter((p) => p[3] !== 's')
}

/**
 * Hvor løperen står. I en poengløype (`løype` med `poeng`) mangler ingen
 * poster: resultatet er godkjent når målet er stemplet (eller løypa ikke
 * har mål) og løperen ikke kom mer enn `grense` minutter for sent. I en
 * vanlig løype må postene også være tatt i rekkefølgen løypa har
 * (`iRekkefølge`): «Fri rekkefølge» på klokka gir ingen plass. En løper det
 * ikke er hørt noe fra på `UTE_MAKS_MS`, er ikke lenger underveis.
 */
export function resultatstatus(
  r: Løpsresultat,
  løype?: Pick<Løpsløype, 'poster' | 'poeng'> | null,
  nå = Date.now(),
): Resultatstatus {
  if (!r.ferdig) return nå - r.oppdatert > UTE_MAKS_MS ? 'mangler' : 'underveis'
  if (løype && erPoengløp(løype)) {
    const p = poengFor(r, løype)
    return p.tid === null || p.forSent ? 'mangler' : 'ok'
  }
  // En post godkjent uten tid er tatt, men uten tid i mål er det ingen sluttid.
  const siste = r.tider.length - 1
  const tatt = r.tider.every((t, i) => t !== null || (i < siste && r.godkjent?.includes(i)))
  return tatt && iRekkefølge(r) ? 'ok' : 'mangler'
}

/**
 * Om postene ble tatt i rekkefølgen løypa har. Løperen kan slå på «Fri
 * rekkefølge» på klokka midt i løpet, og tidene er da ikke stigende.
 * Brikketidene fra Eventor er alt godkjent der.
 */
export function iRekkefølge(r: Pick<Løpsresultat, 'tider' | 'kilde'>): boolean {
  if (r.kilde === 'eventor') return true
  let sist = 0
  for (const t of r.tider) {
    if (t === null) continue
    if (t < sist) return false
    sist = t
  }
  return true
}

/**
 * Tidene ved hver post, med `null` der posten ble tatt utenom rekkefølgen
 * (en post før den i løypa ble tatt etter, eller en etter ble tatt før): der
 * kan ikke tiden sammenlignes med de andres.
 */
export function tiderIRekkefølge(r: Pick<Løpsresultat, 'tider' | 'kilde'>): (number | null)[] {
  if (iRekkefølge(r)) return r.tider
  return r.tider.map((t, i) =>
    t !== null && r.tider.every((u, j) => u === null || (j < i ? u <= t : u >= t)) ? t : null,
  )
}

/**
 * Tiden på hvert strekk i løypa: fra posten før til posten, `null` når en av
 * dem mangler, eller når løperen ikke gikk rett fra den ene til den andre.
 *
 * `drag` er postene der et nytt drag begynner: er det ikke kjent når løperen
 * gikk fra en av dem (`avgang`), ville strekket hatt pausen med, og har ingen tid.
 */
export function strekkILøypa(
  r: Pick<Løpsresultat, 'tider' | 'kilde' | 'avgang'>,
  drag: readonly number[] = [],
): (number | null)[] {
  const fri = !iRekkefølge(r)
  return r.tider.map((t, i) => {
    if (drag.includes(i - 1) && !r.avgang?.some(([p]) => p === i - 1)) return null
    const fra = i === 0 ? 0 : r.tider[i - 1]
    if (t === null || fra === null || (fri && t < fra)) return null
    if (fri && r.tider.some((u, j) => j !== i && j !== i - 1 && u !== null && u > fra && u < t)) return null
    return t - fra
  })
}

/**
 * Resultatet uten pausene mellom dragene i en intervalløype: tidene etter en
 * pause er flyttet fram så mye som den varte, så sluttiden er dragene lagt
 * sammen. Uten kjente avganger er det det samme som før.
 */
export function utenPauser(r: Løpsresultat): Løpsresultat {
  if (!r.avgang?.length) return r
  const pauser = r.avgang.flatMap(([p, gikk]) => {
    const kom = r.tider[p]
    return kom === null || kom === undefined ? [] : [{ p, varte: Math.max(0, gikk - kom) }]
  })
  const før = (i: number) => pauser.reduce((sum, x) => (x.p < i ? sum + x.varte : sum), 0)
  return {
    ...r,
    tider: r.tider.map((t, i) => (t === null ? null : t - før(i))),
    // Løperen går i det hen kommer: brukt igjen gir funksjonen det samme.
    avgang: pauser.map(({ p }): Avgang => [p, r.tider[p]! - før(p)]),
  }
}

/** Dragene slik avspillingen får dem (`Passeringer.drag`): der de deles, og når løperen gikk. `startMs` er starten. */
export function dragpasseringer(
  drag: readonly number[] | undefined,
  avgang: readonly Avgang[] | undefined,
  startMs: number,
): { drag?: [plass: number, gikk: number | null][] } {
  if (!drag?.length) return {}
  return {
    drag: drag.map((plass): [number, number | null] => {
      const gikk = avgang?.find(([p]) => p === plass)?.[1]
      // Plassen 0 i `Passeringer.tider` er starten.
      return [plass + 1, gikk === undefined ? null : startMs + gikk * 1000]
    }),
  }
}

/** Tiden i mål, eller ved siste post når løypa ikke har mål. `null` uten. */
export function sluttid(r: Løpsresultat, løype?: Pick<Løpsløype, 'poster' | 'poeng'> | null): number | null {
  if (!r.ferdig || r.tider.length === 0) return null
  if (løype && erPoengløp(løype)) return poengFor(r, løype).tid
  return r.tider[r.tider.length - 1]
}

/** «45:12», eller «1:02:03» over en time. */
export function tidTekst(sekunder: number): string {
  const s = Math.max(0, Math.round(sekunder))
  const t = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return t > 0 ? `${t}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/**
 * Strekktidene: tiden til hver post fra den løperen stemplet før den (eller
 * start), i rekkefølgen postene ble tatt.
 */
export function strekktider(r: Løpsresultat): (number | null)[] {
  const ut: (number | null)[] = r.tider.map(() => null)
  let forrige = 0
  for (const i of besøksrekkefølge(r)) {
    const t = r.tider[i] as number
    ut[i] = t - forrige
    forrige = t
  }
  return ut
}

/**
 * Resultatene for én løype: fullført etter tid, så de som mangler poster
 * (flest stemplet først), og til slutt de som er ute. I en poengløype er
 * de fullførte ordnet etter poengsummen, og ved lik sum etter tiden.
 */
export function resultatliste(
  resultater: Løpsresultat[],
  løype?: Pick<Løpsløype, 'poster' | 'poeng'> | null,
): Løpsresultat[] {
  const rang = { ok: 0, mangler: 1, underveis: 2 } as const
  const stemplet = (r: Løpsresultat) => r.tider.filter((t) => t !== null).length
  const poeng = løype && erPoengløp(løype) ? løype : null
  return [...resultater].sort((a, b) => {
    const sa = resultatstatus(a, løype)
    const sb = resultatstatus(b, løype)
    if (sa !== sb) return rang[sa] - rang[sb]
    if (poeng && sa !== 'underveis') {
      const pa = poengFor(a, poeng)
      const pb = poengFor(b, poeng)
      if (pa.sum !== pb.sum) return pb.sum - pa.sum
      return (pa.tid ?? Infinity) - (pb.tid ?? Infinity)
    }
    if (sa === 'ok') return (sluttid(a) ?? 0) - (sluttid(b) ?? 0)
    if (sa === 'mangler') return stemplet(b) - stemplet(a)
    return b.start - a.start
  })
}

// --- Sammenligning -----------------------------------------------------------

/** Én løper i strekktabellen for en løype. */
export interface Sammenlignet {
  resultat: Løpsresultat
  status: Resultatstatus
  /** Plassen blant de fullførte, eller `null`. */
  plass: number | null
  /** Tiden i mål, eller `null`. */
  tid: number | null
  /** Bak vinneren, i sekunder, for de fullførte. */
  bak: number | null
  /**
   * Strekktidene, med plassen på hvert strekk og tiden bak beste. Et strekk
   * løpt med hjelp (`hjelp`) teller ikke når de andre får plass og beste
   * tid, og får selv ingen plass.
   */
  strekk: { tid: number | null; plass: number | null; bak: number | null; hjelp: boolean }[]
  /**
   * I en poengløype: poengene, og hvor mange poeng bak vinneren. Strekkene
   * er da tiden ved hver post (strekk mellom ulike poster kan ikke
   * sammenlignes), uten plass og uten beste.
   */
  poeng?: Poengsum & { bak: number | null }
}

/**
 * Strekktabellen for én løype: løperne i resultatrekkefølge, og for hvert
 * strekk tiden, plassen og hvor langt bak den beste strekktiden. Et strekk
 * etter en post som mangler, har ingen tid: det ville vært to strekk i ett.
 * Det samme gjelder strekk løperen ikke tok i rekkefølge (`strekkILøypa`).
 *
 * Er løypa gaflet, er `varianter` gaflingene. Et strekk sammenlignes da med dem
 * som løp mellom de samme to postene, uansett gafling og hvor i løypa det kom.
 * I en intervalløype er tidene uten pausene (`utenPauser`), også i resultatene
 * i svaret.
 */
export function sammenlign(
  resultater: Løpsresultat[],
  løype?: Pick<Løpsløype, 'poster' | 'poeng'> | null,
  varianter?: readonly Løpsløype[],
): Sammenlignet[] {
  if (løype && erPoengløp(løype)) return sammenlignPoeng(resultater, løype)
  const liste = resultatliste(resultater.map(utenPauser))
  const drag = new Map(varianter?.map((l) => [l.id, l.drag]))
  const strekkAv = liste.map((r) => strekkILøypa(r, drag.get(r.løype)))
  const nøkler = strekknøkler(liste, varianter)
  const sortert = new Map<string, number[]>()
  strekkAv.forEach((strekk, n) =>
    strekk.forEach((t, i) => {
      if (t === null || medHjelp(liste[n], i)) return
      const k = nøkler[n][i]
      const tider = sortert.get(k)
      if (tider) tider.push(t)
      else sortert.set(k, [t])
    }),
  )
  for (const tider of sortert.values()) tider.sort((a, b) => a - b)
  const vinner = liste.find((r) => resultatstatus(r) === 'ok')
  const vinnertid = vinner ? sluttid(vinner) : null
  let plass = 0
  return liste.map((r, n) => {
    const status = resultatstatus(r)
    const tid = status === 'ok' ? sluttid(r) : null
    if (status === 'ok') plass++
    return {
      resultat: r,
      status,
      plass: status === 'ok' ? plass : null,
      tid,
      bak: tid !== null && vinnertid !== null ? tid - vinnertid : null,
      strekk: strekkAv[n].map((t, i) => {
        const hjelp = medHjelp(r, i)
        const tider = sortert.get(nøkler[n][i]) ?? []
        return {
          tid: t,
          plass: t === null || hjelp ? null : tider.indexOf(t) + 1,
          bak: t === null || tider.length === 0 ? null : t - tider[0],
          hjelp,
        }
      }),
    }
  })
}

/**
 * Hva hvert strekk til hvert resultat sammenlignes på: plassen i løypa, eller,
 * når løypa er gaflet, de to postene det går mellom.
 */
export function strekknøkler(resultater: readonly Løpsresultat[], varianter?: readonly Løpsløype[]): string[][] {
  if (!varianter || varianter.length <= 1) return resultater.map((r) => r.tider.map((_, i) => String(i)))
  const perLøype = new Map(
    varianter.map((l) => {
      const ut: string[] = []
      let fra = ''
      for (const [, lat, lon, art] of l.poster) {
        const her = `${lat},${lon}`
        if (art !== 's') ut.push(`${fra}>${her}`)
        fra = her
      }
      return [l.id, ut]
    }),
  )
  return resultater.map((r) => r.tider.map((_, i) => perLøype.get(r.løype)?.[i] ?? `${r.løype}|${i}`))
}

/** Dragene i en intervalløype for én løper. */
export interface Dragresultat {
  resultat: Løpsresultat
  /** Tiden på hvert drag, uten pausene imellom. `null` når start eller slutt mangler. */
  drag: { tid: number | null; plass: number | null; bak: number | null }[]
  /** Dragene lagt sammen, når alle er kjent, og plassen på summen. */
  sum: number | null
  plass: number | null
}

/**
 * Tiden på hvert drag: fra løperen gikk ut av start- og stopp-posten
 * (`avgang`, eller starten) til hen var ved den neste, og til slutt ved målet.
 */
export function dragtider(r: Pick<Løpsresultat, 'tider' | 'avgang'>, løype: Pick<Løpsløype, 'drag'>): (number | null)[] {
  const drag = løype.drag ?? []
  return [...drag, r.tider.length - 1].map((til, i) => {
    const fra = i === 0 ? 0 : (r.avgang?.find(([p]) => p === drag[i - 1])?.[1] ?? null)
    const t = r.tider[til] ?? null
    return fra !== null && t !== null && t > fra ? t - fra : null
  })
}

/**
 * Dragene for alle i en klasse, den med lavest sum først, eller `null` når
 * løypa ikke har drag. Drag n sammenlignes på tvers av gaflingene: de er laget
 * for å være like lange. Løpere uten noen tid på et drag er ikke med.
 */
export function dragliste(
  resultater: readonly Løpsresultat[],
  varianter: readonly Løpsløype[],
): Dragresultat[] | null {
  if (!varianter.some((l) => l.drag?.length)) return null
  const rader = resultater.flatMap((r) => {
    const løype = varianter.find((l) => l.id === r.løype)
    const tider = løype ? dragtider(r, løype) : []
    return tider.some((t) => t !== null) ? [{ r, tider }] : []
  })
  const antall = Math.max(0, ...rader.map((x) => x.tider.length))
  const sorter = (tall: (number | null)[]) => tall.filter((t): t is number => t !== null).sort((a, b) => a - b)
  const per = Array.from({ length: antall }, (_, i) => sorter(rader.map((x) => x.tider[i] ?? null)))
  const summer = rader.map((x) =>
    x.tider.length === antall && x.tider.every((t) => t !== null) ? x.tider.reduce<number>((a, t) => a + t!, 0) : null,
  )
  const alle = sorter(summer)
  return rader
    .map((x, n): Dragresultat => {
      const sum = summer[n]
      return {
        resultat: x.r,
        drag: per.map((tider, i) => {
          const tid = x.tider[i] ?? null
          return tid === null
            ? { tid, plass: null, bak: null }
            : { tid, plass: tider.indexOf(tid) + 1, bak: tid - tider[0] }
        }),
        sum,
        plass: sum === null ? null : alle.indexOf(sum) + 1,
      }
    })
    .sort((a, b) => (a.sum ?? Infinity) - (b.sum ?? Infinity) || a.resultat.navn.localeCompare(b.resultat.navn, 'nb'))
}

/** `sammenlign` for en poengløype: etter poengsummen, med tiden ved hver post. */
function sammenlignPoeng(
  resultater: Løpsresultat[],
  løype: Pick<Løpsløype, 'poster'> & { poeng: Poengregler },
): Sammenlignet[] {
  const liste = resultatliste(resultater, løype)
  const vinner = liste.find((r) => resultatstatus(r, løype) === 'ok')
  const vinnersum = vinner ? poengFor(vinner, løype).sum : null
  const vinnertid = vinner ? poengFor(vinner, løype).tid : null
  let plass = 0
  return liste.map((r) => {
    const status = resultatstatus(r, løype)
    const p = poengFor(r, løype)
    if (status === 'ok') plass++
    const ok = status === 'ok'
    return {
      resultat: r,
      status,
      plass: ok ? plass : null,
      tid: ok ? p.tid : null,
      // Tiden bak teller bare mellom dem med like mange poeng.
      bak: ok && p.tid !== null && vinnertid !== null && p.sum === vinnersum ? p.tid - vinnertid : null,
      strekk: r.tider.map((t, i) => ({ tid: t, plass: null, bak: null, hjelp: medHjelp(r, i) })),
      poeng: { ...p, bak: ok && vinnersum !== null ? vinnersum - p.sum : null },
    }
  })
}

/**
 * Postene i en poengløype i rekkefølgen løperen tok dem: indeksene i
 * `tider`, etter tiden. Målet står sist, når det er stemplet.
 */
export function besøksrekkefølge(r: Pick<Løpsresultat, 'tider'>): number[] {
  return r.tider
    .map((t, i) => ({ t, i }))
    .filter((x): x is { t: number; i: number } => x.t !== null)
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map((x) => x.i)
}

/** Det serveren har funnet i sporet til et resultat fra klokka (`lesSporet` i `stempling.ts`). */
export interface Sporfunn {
  /** Postene klokka ikke stemplet: `[indeks i tider, sekunder fra start]`. */
  tider: [indeks: number, sekunder: number][]
  /**
   * Gaflingen løperen løp, når det var en annen enn den som ble valgt på
   * klokka. `tider` er da alle postene i den.
   */
  løype?: { id: string; navn: string; gafling: Gafling; antall: number }
  /** Postene et drag slutter ved, som klokka stemplet for sent: tiden løperen kom, som i `tider`. */
  framme?: [indeks: number, sekunder: number][]
  /**
   * Postene klokka stemplet i det den kom innenfor radiusen, med tiden sporet
   * var nærmest dem, som i `tider`. De merkes ikke: klokka tok posten.
   */
  nærmest?: [indeks: number, sekunder: number][]
  avgang?: Avgang[]
}

/**
 * Resultatet fra klokka med det som er funnet i sporet lagt til, merket i
 * `fraSpor`. Klokka ventet hele tiden på den første posten som manglet, så
 * hjelp løperen brukte mens den ventet, står på den. Hvilket av strekkene fram
 * til neste stempling det egentlig gjaldt, vet ingen, og de merkes alle.
 */
export function medFunnet(r: Løpsresultat, funn: Sporfunn): Løpsresultat {
  // Hele sporet sier bedre enn klokka når løperen gikk: den vet ikke underveis om
  // hen blir stående igjen. Det løperen startet for hånd, og det sporet ikke
  // har, er klokkas.
  const målt = funn.løype ? [] : (r.avgang ?? [])
  const sporets = (funn.avgang ?? []).filter(([p]) => !målt.some(([q, , forHånd]) => q === p && forHånd))
  const alle = [...sporets, ...målt.filter(([p]) => !sporets.some(([q]) => q === p))]
  const avgang = alle.length > 0 || funn.avgang ? { avgang: alle.sort((a, b) => a[0] - b[0]) } : {}
  if (funn.løype) {
    // Plassene er i den andre gaflingen: det klokka målte, gjelder ikke der.
    const { avgang: _a, ...uten } = r
    r = uten
    const { id, navn, gafling, antall } = funn.løype
    const tider: (number | null)[] = Array.from({ length: antall }, () => null)
    for (const [i, t] of funn.tider) if (i >= 0 && i < antall) tider[i] = t
    return {
      ...r,
      løype: id,
      løypenavn: navn,
      gafling: { løype: gafling.løype, kode: gafling.kode },
      ...(r.gafling ? { valgtGafling: r.gafling.kode } : {}),
      tider,
      fraSpor: tider.flatMap((t, i) => (t === null ? [] : [i])),
      manuelle: [],
      ...(r.hjelp ? { hjelp: r.hjelp.length > 0 ? tider.map((_, i) => i) : [] } : {}),
      ...avgang,
    }
  }
  const nye = funn.tider.filter(([i]) => i >= 0 && i < r.tider.length && r.tider[i] === null)
  const framme = (funn.framme ?? []).filter(([i, t]) => (r.tider[i] ?? -1) > t)
  const nærmest = (funn.nærmest ?? []).filter(([i]) => (r.tider[i] ?? null) !== null)
  const tider = [...r.tider]
  for (const [i, t] of [...nye, ...framme, ...nærmest]) tider[i] = t
  if (nye.length === 0 && framme.length === 0) return { ...r, tider, ...avgang }
  const hjelp = new Set(r.hjelp ?? [])
  for (const i of r.hjelp ?? []) {
    for (let j = i; j < r.tider.length - 1 && r.tider[j] === null; j++) hjelp.add(j + 1)
  }
  return {
    ...r,
    tider,
    fraSpor: [...nye, ...framme].map(([i]) => i).sort((a, b) => a - b),
    ...(r.hjelp ? { hjelp: [...hjelp].sort((a, b) => a - b) } : {}),
    ...avgang,
  }
}

/** Merket ved tiden på en post som ikke er stemplet av klokka eller brikka, og hvorfor. `null` ellers. */
export function postmerke(
  r: Pick<Løpsresultat, 'fraSpor' | 'kilde' | 'manuelle' | 'rettet' | 'godkjent'>,
  i: number,
): { tegn: string; tekst: string } | null {
  if (r.godkjent?.includes(i)) return { tegn: '✓', tekst: 'Godkjent av arrangøren, uten tid' }
  if (r.rettet?.includes(i)) return { tegn: '‡', tekst: 'Rettet av arrangøren' }
  if (r.manuelle.includes(i)) return { tegn: '*', tekst: 'Stemplet for hånd' }
  const spor = funnetTekst(r, i)
  return spor ? { tegn: '≈', tekst: spor } : null
}

/** Hvorfor posten har merket ≈ i resultatene, eller `null` når den er stemplet på vanlig måte. */
export function funnetTekst(r: Pick<Løpsresultat, 'fraSpor' | 'kilde'>, i: number): string | null {
  if (!r.fraSpor?.includes(i)) return null
  return r.kilde === 'fil'
    ? 'Funnet i sporet, like utenfor radiusen'
    : 'Funnet i sporet: klokka stemplet ikke posten, eller først en stund etter at løperen kom'
}

/** Om strekket inn til post `i` ble løpt med hjelp på klokka. */
export function medHjelp(r: Pick<Løpsresultat, 'hjelp'>, i: number): boolean {
  return r.hjelp?.includes(i) ?? false
}

/**
 * Hvor løperen står i løypa, slik klokka viser det etter målgang: plassen
 * blant de fullførte, hvor mange det er, og tiden bak den beste. `null` før
 * løperen har fullført.
 */
export function plassering(
  resultater: Løpsresultat[],
  id: string,
  løype?: Pick<Løpsløype, 'poster' | 'poeng'> | null,
): { plass: number; av: number; bak: number; poeng?: number; poengbak?: number } | null {
  // Er brikketidene hentet, står løperen med dem, som i resultatlista, og ikke
  // i tillegg med tidene fra klokka.
  const megId = brikkekobling(resultater).get(id)?.id ?? id
  const tabell = sammenlign(medBrikketider(resultater), løype)
  const meg = tabell.find((s) => s.resultat.id === megId)
  if (!meg || meg.plass === null) return null
  const av = tabell.filter((s) => s.plass !== null).length
  if (meg.poeng) {
    return { plass: meg.plass, av, bak: meg.bak ?? 0, poeng: meg.poeng.sum, poengbak: meg.poeng.bak ?? 0 }
  }
  if (meg.bak === null) return null
  return { plass: meg.plass, av, bak: meg.bak }
}

// --- Brikketider fra Eventor ---------------------------------------------------

/**
 * Arrangements-id-en i Eventor fra det verten limer inn: lenka til løpet
 * (`…/Events/Show/19876`, `…?eventId=19876`) eller tallet alene. `null`
 * for noe annet.
 */
export function lesEventorId(tekst: unknown): string | null {
  if (typeof tekst !== 'string') return null
  const t = tekst.trim()
  if (/^\d{1,9}$/.test(t)) return t
  return /eventor\.[^/]+\/.*?(?:Events\/Show\/|[?&]eventId=)(\d{1,9})/i.exec(t)?.[1] ?? null
}

/** Person-id-en i Eventor: bare sifre, som tekst eller tall. `null` ellers. */
export function lesEventorPerson(verdi: unknown): string | null {
  const t = typeof verdi === 'number' && Number.isInteger(verdi) && verdi > 0 ? String(verdi) : verdi
  if (typeof t !== 'string') return null
  const rent = t.trim()
  return /^\d{1,12}$/.test(rent) && !/^0+$/.test(rent) ? rent.replace(/^0+/, '') : null
}

/** Navnet slik to kilder kan sammenlignes: små bokstaver, ett mellomrom. */
export function navnenøkkel(navn: string): string {
  return navn.normalize('NFC').toLocaleLowerCase('nb').replace(/[\s.,-]+/g, ' ').trim()
}

/**
 * Om en klokke eller fil med navnet `navn` kan være løperen `iEventor`: uten
 * navn («Løper», som serveren kaller den), eller når det korteste av navnene er
 * en del av det andre. «Kari», «Kari N» og «nordmann, kari» kan være Kari
 * Nordmann, men ikke «Per Nordmann». Norske bokstaver kan være skrevet uten.
 */
function kanHeteDet(navn: string, iEventor: string): boolean {
  const ord = (n: string) =>
    navnenøkkel(n)
      .replace(/ø/g, 'o')
      .replace(/æ/g, 'ae')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .split(' ')
      .filter(Boolean)
  const a = ord(navn)
  if (a.length === 0 || (a.length === 1 && a[0] === 'loper')) return true
  const b = ord(iEventor)
  const [kort, lang] = a.length <= b.length ? [a, [...b]] : [b, [...a]]
  return kort.every((o) => {
    const i = lang.findIndex((l) => l.startsWith(o) || o.startsWith(l))
    if (i < 0) return false
    lang.splice(i, 1)
    return true
  })
}

/** Hvor langt (s) klokka og brikka kan være fra hverandre ved en post, i midten. */
export const BRIKKE_SLINGRING_S = 45

/**
 * Hvor godt et resultat fra klokka eller en fil passer med brikketidene til
 * en løper: midtverdien av avstanden (s) mellom tidspunktene ved starten og
 * postene begge har. `null` når de har for få tidspunkter felles til å si noe.
 */
export function brikkeavstand(r: Løpsresultat, brikke: Løpsresultat): number | null {
  if (r.løype !== brikke.løype || r.start <= 0 || brikke.start <= 0) return null
  const avvik = [Math.abs(r.start - brikke.start)]
  r.tider.forEach((t, i) => {
    const b = brikke.tider[i]
    if (t !== null && b !== null && b !== undefined) avvik.push(Math.abs(r.start + t - (brikke.start + b)))
  })
  // Starten og minst to poster, eller halvparten av dem klokka stemplet.
  const stemplet = r.tider.filter((t) => t !== null).length
  if (avvik.length < Math.max(3, Math.ceil(stemplet / 2) + 1)) return null
  avvik.sort((a, b) => a - b)
  return avvik[Math.floor(avvik.length / 2)]
}

/**
 * Hvilken løper i brikketidene hvert resultat fra klokka eller en fil hører
 * til: id-en til resultatet → raden fra Eventor. Først på person-id-en i
 * Eventor, når løperen har skrevet den i klokkeappen; så på navnet, i samme
 * løype (med klubben når flere har samme navn, og ikke i det hele tatt når
 * det fortsatt er flere); så på tidene (`brikkeavstand`), for klokker som
 * bare heter «Løper», eller har en del av navnet: den som var ved de samme
 * postene til samme tid, er samme løper. I en fellesstart løper mange tett, så
 * en med et annet navn er aldri samme løper (`kanHeteDet`), og hver rad fra
 * Eventor får høyst én klokke og én fil, den som passer best. Er vi i tvil,
 * står begge: en rad for mye er lettere å oppdage enn en løper som er borte.
 */
export function brikkekobling(resultater: readonly Løpsresultat[]): Map<string, Løpsresultat> {
  const brikke = resultater.filter((r) => r.kilde === 'eventor')
  const kobling = new Map<string, Løpsresultat>()
  if (brikke.length === 0) return kobling
  const andre = resultater.filter((r) => r.kilde !== 'eventor')
  const påPerson = new Map<string, Løpsresultat[]>()
  const påNavn = new Map<string, Løpsresultat[]>()
  const legg = (kart: Map<string, Løpsresultat[]>, nøkkel: string, b: Løpsresultat) =>
    kart.set(nøkkel, [...(kart.get(nøkkel) ?? []), b])
  for (const b of brikke) {
    if (b.eventorPerson) legg(påPerson, b.eventorPerson, b)
    legg(påNavn, `${grunnløypeTil(b)}|${navnenøkkel(b.navn)}`, b)
  }
  const igjen: Løpsresultat[] = []
  for (const r of andre) {
    // Samme person i Eventor, i samme løype.
    const person = r.eventorPerson ? (påPerson.get(r.eventorPerson) ?? []) : []
    const somPerson = person.find((b) => grunnløypeTil(b) === grunnløypeTil(r))
    if (somPerson) {
      kobling.set(r.id, somPerson)
      continue
    }
    let navnelike = påNavn.get(`${grunnløypeTil(r)}|${navnenøkkel(r.navn)}`) ?? []
    // En annen person i Eventor enn den løperen har oppgitt, er ikke hen.
    if (r.eventorPerson) navnelike = navnelike.filter((b) => !b.eventorPerson || b.eventorPerson === r.eventorPerson)
    if (navnelike.length > 1 && r.klubb) {
      const klubb = navnenøkkel(r.klubb)
      navnelike = navnelike.filter((b) => b.klubb && navnenøkkel(b.klubb) === klubb)
    }
    if (navnelike.length === 1) kobling.set(r.id, navnelike[0])
    else igjen.push(r)
  }
  const par: { r: Løpsresultat; b: Løpsresultat; avstand: number }[] = []
  for (const r of igjen) {
    for (const b of brikke) {
      if (!kanHeteDet(r.navn, b.navn)) continue
      if (r.eventorPerson && b.eventorPerson && r.eventorPerson !== b.eventorPerson) continue
      const avstand = brikkeavstand(r, b)
      if (avstand !== null && avstand <= BRIKKE_SLINGRING_S) par.push({ r, b, avstand })
    }
  }
  par.sort((x, y) => x.avstand - y.avstand)
  // Løperen kan ha både klokkeappen og en fil fra en annen klokke, men ikke to
  // av samme slag. De som alt er koblet på navnet, teller med.
  const plass = (r: Løpsresultat, b: Løpsresultat) => `${b.id}|${r.kilde ?? 'klokke'}`
  const brukt = new Set(andre.flatMap((r) => (kobling.has(r.id) ? [plass(r, kobling.get(r.id)!)] : [])))
  for (const { r, b } of par) {
    if (kobling.has(r.id) || brukt.has(plass(r, b))) continue
    kobling.set(r.id, b)
    brukt.add(plass(r, b))
  }
  return kobling
}

/**
 * Resultatene slik de vises: der en løper både har brikketider fra Eventor
 * og et resultat fra klokka eller en fil (`brikkekobling`), står bare raden
 * med brikketidene, merket med at sporet finnes (`spor`). Brikka er den
 * offisielle tiden; sporet er det samme løpet.
 */
export function medBrikketider(resultater: readonly Løpsresultat[]): Løpsresultat[] {
  const kobling = brikkekobling(resultater)
  if (kobling.size === 0) return [...resultater]
  const medSpor = new Set([...kobling.values()].map((b) => b.id))
  return resultater
    .filter((r) => !kobling.has(r.id))
    .map((r) => (medSpor.has(r.id) ? { ...r, spor: true } : r))
}

/**
 * Brikketidene til løperen bak et resultat fra klokka eller en fil
 * (`brikkekobling`), eller `null`.
 */
export function brikkeradFor(resultater: readonly Løpsresultat[], r: Løpsresultat): Løpsresultat | null {
  if (r.kilde === 'eventor') return r
  return brikkekobling(resultater).get(r.id) ?? null
}

// --- Det verten sender -------------------------------------------------------

/**
 * Løypa slik den lagres i løpet: postene i rekkefølge, der de står nå (en
 * ring som er dratt på plass i felt, gjelder), med koden som henger der.
 * Andre slag poster enn start, vanlige og mål (kryssingspunkter, kartbytte)
 * stemples ikke, og er ikke med. `null` når løypa ikke har noe å stemple.
 */
export function byggLøpsløype(
  course: Pick<Course, 'id' | 'name' | 'controlIds' | 'lengthM' | 'klasser' | 'art' | 'poeng' | 'kartbytter'>,
  controls: Control[],
  statuser: Map<string, ControlStatus>,
  tilWgs84: (x: number, y: number) => { lat: number; lon: number },
  /** Makstida, trekket og grensen i en poengløype; ellers standardverdiene. */
  regler?: Partial<Omit<Poengregler, 'verdier'>>,
): Løpsløype | null {
  const påId = new Map(controls.map((c) => [c.id, c]))
  const numre = spesialnumre(controls)
  const poster: Løpspost[] = []
  const erPoeng = course.art === 'poeng'
  const verdier: number[] = []
  const sett = new Set<string>()
  // Plassene i løypa der et nytt drag begynner, og de samme i `stemplingsposter`.
  const dragplasser = new Set((course.kartbytter ?? []).filter((k) => k.drag).map((k) => k.plass))
  const drag: number[] = []
  for (const [plass, id] of course.controlIds.entries()) {
    const c = påId.get(id)
    if (!c || (c.kind !== 'start' && c.kind !== 'normal' && c.kind !== 'finish')) continue
    // I en poengløype gir hver post poeng én gang, og står én gang.
    if (erPoeng && sett.has(id)) continue
    sett.add(id)
    if (c.kind !== 'start') verdier.push(erPoeng && c.kind === 'normal' ? poengverdi(course.poeng?.[id]) : 0)
    const s = statuser.get(id)
    const p = posisjon(c, s)
    const { lat, lon } = tilWgs84(p.x, p.y)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
    const art: Løpspostart = c.kind === 'start' ? 's' : c.kind === 'finish' ? 'm' : 'p'
    poster.push([kortKode(c, s, numre.get(id)), rund5(lat), rund5(lon), art])
    if (dragplasser.has(plass) && art === 'p') drag.push(poster.filter((p) => p[3] !== 's').length - 1)
  }
  if (!poster.some((p) => p[3] !== 's')) return null
  const klasser = lesKlasser(course.klasser)
  return {
    id: course.id,
    navn: course.name,
    lengde: Math.round(course.lengthM || 0),
    poster,
    ...(klasser.length > 0 ? { klasser } : {}),
    ...(erPoeng ? { poeng: poengregler(verdier, regler) } : {}),
    ...(drag.length > 0 && !erPoeng ? { drag } : {}),
  }
}

/** `byggLøpsløype` gir løypa slik den er; dette gjør den til gaflingen `kode` av `løype`. */
export function somGafling(l: Løpsløype, løype: Pick<Course, 'id' | 'name'>, kode: string): Løpsløype {
  return {
    ...l,
    id: gaflingId(løype.id, kode),
    navn: `${løype.name} ${kode}`,
    gafling: { løype: løype.id, navn: løype.name, kode },
  }
}

function poengverdi(p: unknown): number {
  return typeof p === 'number' && Number.isFinite(p) && p > 0 ? Math.min(MAKS_POENG, Math.round(p)) : 0
}

const MAKS_POENG = 1000
const MAKS_MAKSTID_S = 24 * 3600

/**
 * Reglene for en poengløype: verdiene til postene, og makstida, trekket og
 * grensen som er gitt, ellers standard. Trekket er som standard den minste
 * postverdien per minutt (1 når postene ikke har poeng).
 */
export function poengregler(verdier: number[], regler?: Partial<Omit<Poengregler, 'verdier'>>): Poengregler {
  const positive = verdier.filter((v) => v > 0)
  const trekkStandard = positive.length > 0 ? Math.min(...positive) : 1
  const makstid = regler?.makstid
  const trekk = regler?.trekk
  const grense = regler?.grense
  return {
    verdier: verdier.map(poengverdi),
    makstid:
      typeof makstid === 'number' && Number.isFinite(makstid) && makstid > 0
        ? Math.min(MAKS_MAKSTID_S, Math.round(makstid))
        : MAKSTID_STANDARD_MIN * 60,
    trekk:
      typeof trekk === 'number' && Number.isFinite(trekk) && trekk >= 0
        ? Math.min(MAKS_POENG, Math.round(trekk))
        : trekkStandard,
    grense:
      grense === null
        ? null
        : typeof grense === 'number' && Number.isFinite(grense) && grense >= 0
          ? Math.min(24 * 60, Math.round(grense))
          : GRENSE_STANDARD_MIN,
  }
}

/** Reglene for en poengløype fra en kropp, med `antall` poster å stemple; `null` ellers. */
export function lesPoengregler(rå: unknown, antall: number): Poengregler | null {
  if (!rå || typeof rå !== 'object') return null
  const { verdier, makstid, trekk, grense } = rå as Record<string, unknown>
  if (!Array.isArray(verdier) || verdier.length !== antall) return null
  if (typeof makstid !== 'number' || !(makstid > 0)) return null
  return poengregler(
    (verdier as unknown[]).map((v) => poengverdi(v)),
    {
      makstid,
      ...(typeof trekk === 'number' ? { trekk } : {}),
      grense: grense === null ? null : typeof grense === 'number' ? grense : undefined,
    },
  )
}

const MAKS_KLASSER = 40
const MAKS_KLASSENAVN = 30

/** Klassenavnene i en løype: tekster, uten tomme og like, og ikke for mange. */
export function lesKlasser(rå: unknown): string[] {
  if (!Array.isArray(rå)) return []
  const ut: string[] = []
  for (const k of rå as unknown[]) {
    if (typeof k !== 'string') continue
    const navn = k.trim().slice(0, MAKS_KLASSENAVN)
    if (navn && !ut.includes(navn)) ut.push(navn)
    if (ut.length >= MAKS_KLASSER) break
  }
  return ut
}

/**
 * Klassen et resultat føres i: den oppgitte, når løypa har den, og ellers
 * den ene klassen løypa har. `undefined`: ukjent, eller ingen klasser.
 */
export function klasseI(løype: Pick<Løpsløype, 'klasser'>, oppgitt: unknown): string | undefined {
  const klasser = løype.klasser ?? []
  if (typeof oppgitt === 'string' && klasser.includes(oppgitt.trim())) return oppgitt.trim()
  return klasser.length === 1 ? klasser[0] : undefined
}

/** Én gruppe i resultatlista: en klasse i en løype, eller hele løypa. */
export interface Resultatgruppe {
  løype: Løpsløype
  /** Plassen løypa har i løpet (og på klokka). */
  indeks: number
  klasse: string | null
  /** Overskriften: klassen, eller løypa når den ikke har flere klasser. */
  navn: string
  resultater: Løpsresultat[]
  /** Gaflingene, når løypa er gaflet (`løype` er den første); ellers bare løypa selv. */
  varianter: Løpsløype[]
}

/**
 * Resultatene fordelt på klasser: én gruppe per klasse i hver løype som har
 * flere (gaflingene av en løype er samme løype), med plassene innen klassen. En løype med én klasse eller ingen er
 * én gruppe. Resultater uten klasse i en løype med flere (fra før klassene,
 * eller med en klasse løypa ikke har lenger) samles til slutt for seg.
 */
export function resultatgrupper(
  løyper: readonly Løpsløype[],
  resultater: readonly Løpsresultat[],
): Resultatgruppe[] {
  const ut: Resultatgruppe[] = []
  for (const { id, navn: løypenavn, varianter } of grunnløyper(løyper)) {
    const løype = varianter[0]
    const felles = { løype, indeks: løyper.indexOf(løype), varianter }
    const egne = resultater.filter((r) => grunnløypeTil(r) === id)
    const klasser = løype.klasser ?? []
    if (klasser.length <= 1) {
      const klasse = klasser[0] ?? null
      ut.push({ ...felles, klasse, navn: klasse ?? løypenavn, resultater: egne })
      continue
    }
    for (const klasse of klasser) {
      ut.push({ ...felles, klasse, navn: klasse, resultater: egne.filter((r) => r.klasse === klasse) })
    }
    const uten = egne.filter((r) => !r.klasse || !klasser.includes(r.klasse))
    if (uten.length > 0) ut.push({ ...felles, klasse: null, navn: `${løypenavn}, uten klasse`, resultater: uten })
  }
  return ut
}

/** Resultatene i samme klasse som `r` (eller i løypa, uten klasser), til plassen. */
export function iSammeKlasse(resultater: readonly Løpsresultat[], r: Løpsresultat): Løpsresultat[] {
  return resultater.filter((x) => grunnløypeTil(x) === grunnløypeTil(r) && (x.klasse ?? null) === (r.klasse ?? null))
}

export interface Nyttløp {
  tittel: string
  radius: number
  dager: number
  løyper: Løpsløype[]
  hjelp: boolean
  visningFra: number | null
  opplasting: Opplasting
  offentlig: boolean
}

/** Et tidspunkt (ms) for `visningFra` fra en kropp: et tall, eller `null`. */
export function lesVisningFra(rå: unknown): number | null | undefined {
  if (rå === null) return null
  if (typeof rå === 'number' && Number.isFinite(rå) && rå > 0) return Math.round(rå)
  return undefined
}

/** Et nytt løp fra en kropp, eller `null`. */
export function lesNyttløp(rå: unknown): Nyttløp | null {
  if (!rå || typeof rå !== 'object') return null
  const { tittel, radius, dager, løyper, hjelp, visningFra, opplasting, offentlig } = rå as Record<string, unknown>
  if (typeof tittel !== 'string' || !tittel.trim()) return null
  if (!Array.isArray(løyper) || løyper.length === 0 || løyper.length > MAKS_LØYPER) return null
  const lest: Løpsløype[] = []
  for (const l of løyper as unknown[]) {
    const løype = lesLøpsløype(l)
    if (!løype) return null
    lest.push(løype)
  }
  return {
    tittel: tittel.trim().slice(0, MAKS_LØPSTITTEL),
    radius: klem(typeof radius === 'number' ? radius : RADIUS_STANDARD, RADIUS_MIN, RADIUS_MAKS),
    dager: klem(typeof dager === 'number' ? dager : DAGER_STANDARD, 1, DAGER_MAKS),
    løyper: lest,
    hjelp: hjelp !== false,
    visningFra: lesVisningFra(visningFra) ?? null,
    opplasting: lesOpplasting(opplasting) ?? 'klubb',
    // Privat til verten sier noe annet: resultatene og sporene er
    // personopplysninger om løperne, og står da bare for dem som er logget inn.
    offentlig: offentlig === true,
  }
}

/** Det verten kan endre ved et løp som alt er laget. Et felt som ikke er med, er ikke endret. */
export interface Løpsendring {
  tittel?: string
  radius?: number
  /** Når koden går ut (ms). Et tidspunkt som er passert, stenger den. */
  utløper?: number
  hjelp?: boolean
}

export const LØPSENDRINGER = ['tittel', 'radius', 'utløper', 'hjelp'] as const satisfies (keyof Løpsendring)[]

/** Så langt fram koden i et løp kan virke, regnet fra `nå`. */
export const senesteUtløp = (nå: number): number => nå + DAGER_MAKS * 24 * 60 * 60 * 1000

/** Endringen fra en kropp, eller `null` når et av feltene i den er ugyldig. */
export function lesLøpsendring(rå: unknown, nå: number): Løpsendring | null {
  if (!rå || typeof rå !== 'object') return null
  const { tittel, radius, utløper, hjelp } = rå as Record<string, unknown>
  const ut: Løpsendring = {}
  if (tittel !== undefined) {
    if (typeof tittel !== 'string' || !tittel.trim()) return null
    ut.tittel = tittel.trim().slice(0, MAKS_LØPSTITTEL)
  }
  if (radius !== undefined) {
    if (typeof radius !== 'number' || !Number.isFinite(radius)) return null
    ut.radius = klem(radius, RADIUS_MIN, RADIUS_MAKS)
  }
  if (utløper !== undefined) {
    if (typeof utløper !== 'number' || !Number.isFinite(utløper) || utløper <= 0) return null
    if (utløper > senesteUtløp(nå)) return null
    ut.utløper = Math.round(utløper)
  }
  if (hjelp !== undefined) {
    if (typeof hjelp !== 'boolean') return null
    ut.hjelp = hjelp
  }
  return ut
}

export function lesLøpsløype(rå: unknown): Løpsløype | null {
  if (!rå || typeof rå !== 'object') return null
  const { id, navn, lengde, poster } = rå as Record<string, unknown>
  const klasser = lesKlasser((rå as Record<string, unknown>).klasser)
  if (typeof id !== 'string' || !id || id.length > 100) return null
  if (!Array.isArray(poster) || poster.length > MAKS_POSTER) return null
  const lest: Løpspost[] = []
  for (const p of poster as unknown[]) {
    if (!Array.isArray(p) || p.length !== 4) return null
    const [kode, lat, lon, art] = p as unknown[]
    if (typeof kode !== 'string' || kode.length > 20) return null
    if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90) return null
    if (typeof lon !== 'number' || !Number.isFinite(lon) || Math.abs(lon) > 180) return null
    if (art !== 's' && art !== 'p' && art !== 'm') return null
    lest.push([kode, rund5(lat), rund5(lon), art])
  }
  // Uten en post å stemple er det ikke noe å løpe.
  if (!lest.some((p) => p[3] !== 's')) return null
  const rånPoeng = (rå as Record<string, unknown>).poeng
  const poeng = rånPoeng ? lesPoengregler(rånPoeng, lest.filter((p) => p[3] !== 's').length) : null
  if (rånPoeng && !poeng) return null
  const antall = lest.filter((p) => p[3] !== 's').length
  const gafling = lesGafling((rå as Record<string, unknown>).gafling)
  const drag = lesDrag((rå as Record<string, unknown>).drag, antall)
  return {
    id,
    navn: typeof navn === 'string' && navn.trim() ? navn.trim().slice(0, 60) : id,
    lengde: typeof lengde === 'number' && Number.isFinite(lengde) ? Math.max(0, Math.round(lengde)) : 0,
    poster: lest,
    ...(klasser.length > 0 ? { klasser } : {}),
    ...(poeng ? { poeng } : {}),
    ...(gafling ? { gafling } : {}),
    ...(drag.length > 0 ? { drag } : {}),
  }
}

function lesGafling(rå: unknown): Gafling | null {
  if (!rå || typeof rå !== 'object') return null
  const { løype, navn, kode } = rå as Record<string, unknown>
  if (typeof løype !== 'string' || !løype || løype.length > 100) return null
  if (typeof kode !== 'string' || !kode || kode.length > 40) return null
  return { løype, navn: typeof navn === 'string' && navn.trim() ? navn.trim().slice(0, 60) : løype, kode }
}

/** Plassene der et nytt drag begynner: stigende, og aldri ved den siste posten. */
function lesDrag(rå: unknown, antall: number): number[] {
  if (!Array.isArray(rå)) return []
  const tall = (rå as unknown[]).filter(
    (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < antall - 1,
  )
  return [...new Set(tall)].sort((a, b) => a - b)
}

/** Flest løpere med en gafling tildelt på forhånd. */
export const MAKS_TILDELTE = 500

/**
 * Tildelingen fra en kropp, med bare løyper løpet har. `null` når det ikke er
 * en liste. En løper står én gang i hver løype: den siste gjelder.
 */
export function lesTildeling(rå: unknown, løyper: readonly Løpsløype[]): Tildelt[] | null {
  if (!Array.isArray(rå) || rå.length > MAKS_TILDELTE) return null
  const påId = new Map(løyper.map((l) => [l.id, l]))
  const ut = new Map<string, Tildelt>()
  for (const x of rå as unknown[]) {
    if (!x || typeof x !== 'object') return null
    const { navn, løype, startnr, lag, etappe } = x as Record<string, unknown>
    const l = typeof løype === 'string' ? påId.get(løype) : undefined
    if (typeof navn !== 'string' || !navn.trim() || !l) continue
    // Den samme vasken som i løperlista; id-en hører bare til der.
    const vasket = vaskLøper({ id: 'x', navn, startnr, lag, etappe })
    if (!vasket) continue
    const { id: _id, ...rent } = vasket
    ut.set(`${grunnløype(l)}|${navnenøkkel(rent.navn)}`, { ...rent, løype: l.id })
  }
  return [...ut.values()]
}

/**
 * Plassene i `løyper` slik en klokke skal få dem: gaflingene løperen er tildelt
 * først (`mine` er hvor mange), så resten som de står. `null` når løperen ikke
 * er tildelt noe.
 */
export function rekkefølgeFor(
  løp: Pick<Klokkeløp, 'løyper' | 'tildeling'>,
  løper: string,
): { mine: number; liste: number[] } | null {
  const navn = navnenøkkel(løper)
  const mine = new Set((løp.tildeling ?? []).filter((t) => navnenøkkel(t.navn) === navn).map((t) => t.løype))
  const først = løp.løyper.flatMap((l, i) => (mine.has(l.id) ? [i] : []))
  if (først.length === 0) return null
  return { mine: først.length, liste: [...først, ...løp.løyper.flatMap((l, i) => (mine.has(l.id) ? [] : [i]))] }
}

function klem(n: number, min: number, maks: number): number {
  if (!Number.isFinite(n)) return min
  return Math.min(maks, Math.max(min, Math.round(n)))
}

// --- Det klokka sender ---------------------------------------------------------

/**
 * Det klokka melder om løpet sitt: løypa (indeks i løpet), start i sekunder
 * siden 1970, sekunder fra start til hver post (-1 er ikke stemplet),
 * indeksene stemplet for hånd, indeksene der strekket inn ble løpt med hjelp,
 * og om løpet er ferdig. Korte navn: det går over
 * Bluetooth.
 */
export interface Løpsmelding {
  /** Forsøket: en løper som løper på nytt med samme kode, får en ny rad. */
  n: number
  l: number
  /** Klassen løperen valgte på klokka, når løypa har flere. */
  k?: string
  /** Oppdatert løpernavn satt på klokka, når det er angitt. */
  navn?: string
  /** Klubben fra innstillingene til klokkeappen. */
  klubb?: string
  /** Person-id-en i Eventor fra innstillingene til klokkeappen, bare tall. */
  eid?: string
  st: number
  t: (number | null)[]
  m: number[]
  h: number[]
  /** Når løperen gikk fra postene et nytt drag begynner ved, i en intervalløype, og om det var for hånd. */
  a?: Avgang[]
  f: boolean
}

export function lesLøpsmelding(rå: unknown, antallPoster: (løype: number) => number | null): Løpsmelding | null {
  if (!rå || typeof rå !== 'object') return null
  const { n, l, st, t, m, h, a, f, k, navn, klubb, eid } = rå as Record<string, unknown>
  if (typeof l !== 'number' || !Number.isInteger(l)) return null
  const antall = antallPoster(l)
  if (antall === null) return null
  if (typeof st !== 'number' || !Number.isFinite(st) || st <= 0) return null
  if (!Array.isArray(t) || t.length !== antall) return null
  const tider = (t as unknown[]).map((x) =>
    typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : null,
  )
  const indekser = (a: unknown) =>
    Array.isArray(a)
      ? [
          ...new Set(
            (a as unknown[]).filter(
              (x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < antall,
            ),
          ),
        ]
      : []
  const avganger = new Map(
    (Array.isArray(a) ? (a as unknown[]) : []).flatMap((x): [number, Avgang][] => {
      if (!Array.isArray(x)) return []
      const [plass, sek, forHånd] = x as unknown[]
      if (typeof plass !== 'number' || typeof sek !== 'number' || !Number.isFinite(sek)) return []
      const kom = tider[plass]
      if (kom === null || kom === undefined || sek < kom) return []
      return [[plass, forHånd === 1 ? [plass, Math.round(sek), 1] : [plass, Math.round(sek)]]]
    }),
  )
  const forsøk = typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 1000 ? n : 0
  return {
    n: forsøk,
    l,
    ...(typeof k === 'string' && k.trim() ? { k: k.trim().slice(0, MAKS_KLASSENAVN) } : {}),
    ...(typeof navn === 'string' && navn.trim() ? { navn: navn.trim().slice(0, 60) } : {}),
    ...(typeof klubb === 'string' && klubb.trim() ? { klubb: klubb.trim().slice(0, 60) } : {}),
    ...(lesEventorPerson(eid) ? { eid: lesEventorPerson(eid)! } : {}),
    st: Math.round(st),
    t: tider,
    m: indekser(m),
    h: indekser(h),
    ...(avganger.size > 0 ? { a: [...avganger.values()].sort((x, y) => x[0] - y[0]) } : {}),
    f: f === true || f === 1,
  }
}
