/**
 * Klype-O: en ekstrapost for den som kommer til en post mens det ennå henger
 * klesklyper der.
 *
 * På noen av postene i løypa henger det klyper. Er det en igjen når løperen
 * kommer, tar hen den med seg og løper innom en ekstrapost før løypa går
 * videre til neste post. Er det tomt, går hen rett videre. Den som kommer i
 * mål med flest klyper, vinner, og den som er først av dem som har like mange.
 *
 * Ekstraposten er en vanlig post i arrangementet, så den settes ut og
 * kontrolleres som de andre, men den står ikke i `Course.controlIds`: lengden,
 * numrene og alt som går over postene i rekkefølge, er løypa uten klyper.
 * Koblingen står i `Course.klyper`. Strekkene ut til ekstraposten og videre er
 * stiplede, og ekstraposten har ikke nummer, som i øvelsen «Klypeløp» i
 * Aktivitetsbanken. Er posten en post løypa er innom flere ganger, går
 * det et strekk videre til hver av de neste.
 */
// Endelsene står med vilje: `gjestelenke.ts` importerer denne fila rett i Node.
import { legNøkkel, strekklengdeMm } from './legs.ts'
import type { Control, Course, EventData, Klypepost, Leg, Punkt, Ringklipp } from './types.ts'

/**
 * Stiplingen i strekkene til ekstraposten, i millimeter i normen. Kortere enn i
 * merket løype (2,0 og 0,5), så de ikke leses som en merket rute.
 */
export const KLYPESTREK_MM = 1.2
export const KLYPEMELLOMROM_MM = 0.8

/** Så mange klyper kan henge på en post. */
export const MAKS_KLYPER = 999

export interface Strekkpar {
  fromId: string
  toId: string
}

/** Klypepostene i løypa. En poengløype har ingen rekkefølge, og dermed ingen. */
export function klyperI(løype: Course | null | undefined): Klypepost[] {
  return løype && løype.art !== 'poeng' ? (løype.klyper ?? []) : []
}

/** Strekkene etter hverandre i en rekke poster. */
export function parIRekken(ider: readonly string[]): Strekkpar[] {
  return ider.slice(1).map((toId, i) => ({ fromId: ider[i]!, toId }))
}

/**
 * Strekkene klypene legger til dem som vises (`par`): fra posten til
 * ekstraposten, og videre dit løypa går fra posten. En klype på en post uten
 * noe strekk videre i visningen (siste post i en kartdel), er ikke med.
 */
export function klypestrekk(klyper: readonly Klypepost[], par: readonly Strekkpar[]): Strekkpar[] {
  const ut: Strekkpar[] = []
  const sett = new Set<string>()
  const legg = (fromId: string, toId: string) => {
    const n = legNøkkel(fromId, toId)
    if (fromId === toId || sett.has(n)) return
    sett.add(n)
    ut.push({ fromId, toId })
  }
  for (const k of klyper) {
    const videre = par.filter((p) => p.fromId === k.post)
    if (videre.length === 0) continue
    legg(k.post, k.ekstra)
    for (const p of videre) legg(k.ekstra, p.toId)
  }
  return ut
}

/** Ekstrapostene for det av løypa som vises: postene `ider`, i rekkefølge. */
export function ekstraposterI(løype: Course | null | undefined, ider: readonly string[]): string[] {
  const fra = new Set(ider.slice(0, -1))
  return [...new Set(klyperI(løype).flatMap((k) => (fra.has(k.post) ? [k.ekstra] : [])))]
}

/** Det klypene legger til på kartet, utenom løypa selv. */
export interface Klypevisning {
  poster: Control[]
  par: Strekkpar[]
  /** Teksten ved ringen på hver ekstrapost: koden når løypa viser koder, ellers ingenting. */
  etiketter: Map<string, string>
}

/**
 * Ekstrapostene og strekkene for det av løypa som vises, eller `null` når det
 * ikke er noen klyper der.
 */
export function klypevisning(
  løype: Course | null | undefined,
  poster: ReadonlyMap<string, Control> | readonly Control[],
  par: readonly Strekkpar[],
  /** Koden ved ringen uansett, for den som setter ut postene. */
  visKode = false,
): Klypevisning | null {
  const klyper = klyperI(løype)
  if (klyper.length === 0) return null
  const perId = Array.isArray(poster)
    ? new Map((poster as readonly Control[]).map((c) => [c.id, c]))
    : (poster as ReadonlyMap<string, Control>)
  const strekk = klypestrekk(klyper, par)
  const med = new Set(strekk.map((p) => p.toId))
  const ekstra = new Map<string, Control>()
  for (const k of klyper) {
    const c = perId.get(k.ekstra)
    if (!c || !med.has(k.ekstra) || !strekk.some((p) => p.fromId === k.post && p.toId === k.ekstra)) continue
    ekstra.set(c.id, c)
  }
  if (ekstra.size === 0) return null
  const kode = visKode || (løype?.nummereringsstil ?? 'sekvens') !== 'sekvens'
  const etiketter = new Map([...ekstra.values()].map((c) => [c.id, kode ? (c.code ?? '') : '']))
  return {
    poster: [...ekstra.values()],
    par: strekk.filter((p) => perId.has(p.fromId) && perId.has(p.toId)),
    etiketter,
  }
}

/**
 * Det den som setter ut posten, må vite om klypene: hvor mange som skal henges
 * ut for hver løype, og om den er en ekstrapost. Uansett hvilken løype som vises.
 */
export function klypearbeid(event: EventData | undefined, postId: string): string[] {
  const kode = (id: string) => event?.controls.find((c) => c.id === id)?.code ?? '?'
  return (event?.courses ?? []).flatMap((løype) =>
    klyperI(løype).flatMap((k) => {
      if (k.post === postId) {
        const hvor = `${løype.name}, ekstrapost ${kode(k.ekstra)}`
        return [
          k.antall
            ? `Heng ut ${k.antall} ${k.antall === 1 ? 'klype' : 'klyper'} (${hvor})`
            : `Heng ut klyper (${hvor})`,
        ]
      }
      return k.ekstra === postId ? [`Ekstrapost for klypene på post ${kode(k.post)} (${løype.name})`] : []
    }),
  )
}

/** Hvor mange meter en klype koster: omveien om ekstraposten mot å gå rett videre. */
export function klypeomveiM(
  k: Klypepost,
  nesteId: string,
  poster: ReadonlyMap<string, Control>,
  legs: ReadonlyMap<string, Leg>,
  målestokk: number,
): number | null {
  const a = poster.get(k.post)
  const x = poster.get(k.ekstra)
  const b = poster.get(nesteId)
  if (!a || !x || !b) return null
  const mm = (fra: Control, til: Control) => strekklengdeMm(fra, til, legs.get(legNøkkel(fra.id, til.id)))
  return Math.round(((mm(a, x) + mm(x, b) - mm(a, b)) * målestokk) / 1000)
}

/**
 * Løypa uten klyper som ikke lenger henger sammen: posten er tatt ut av
 * løypa, en av postene er slettet, eller ekstraposten er blitt en vanlig post
 * i løypa. En post har høyst én ekstrapost.
 */
export function ryddKlyper(løype: Course, iLøypa: ReadonlySet<string>, finnes: ReadonlySet<string>): Course {
  if (!løype.klyper) return løype
  const sett = new Set<string>()
  const klyper = løype.klyper.filter(
    (k) =>
      iLøypa.has(k.post) &&
      !iLøypa.has(k.ekstra) &&
      finnes.has(k.ekstra) &&
      !sett.has(k.post) &&
      Boolean(sett.add(k.post)),
  )
  if (klyper.length === løype.klyper.length && klyper.length > 0) return løype
  const { klyper: _k, ...resten } = løype
  return klyper.length > 0 ? { ...resten, klyper } : resten
}

/** Klypene med andre post-id-er, når postene får nye. */
export function medNyeIder(
  klyper: readonly Klypepost[] | undefined,
  ny: (id: string) => string,
): Klypepost[] | undefined {
  return klyper?.map((k) => ({ ...k, post: ny(k.post), ekstra: ny(k.ekstra) }))
}

// --- Løypefila ---------------------------------------------------------------
//
// Purple Pen har ikke noe slikt, så klypene står i et eget attributt på
// `<course>`, `layout-clothespins`: «post,ekstrapost,antall,x,y,klipp» for
// hver, med semikolon imellom. Posten og ekstraposten er `<control id>`.
// Ekstraposten har ikke noe ledd i løypa, så plassen til nummeret og klippene
// i ringen, som ellers står i leddet, står her.

export interface Klypelinje {
  post: string
  ekstra: string
  antall?: number
  nummer?: Punkt
  ringklipp?: Ringklipp[]
}

const tall = (n: number) => String(Number(n.toFixed(4)))

export function klyperTilAttributt(linjer: readonly Klypelinje[]): string {
  return linjer
    .map((l) =>
      [
        l.post,
        l.ekstra,
        l.antall ?? '',
        l.nummer ? tall(l.nummer.x) : '',
        l.nummer ? tall(l.nummer.y) : '',
        (l.ringklipp ?? []).map((k) => `${tall(k.fra)}:${tall(k.til)}`).join('/'),
      ]
        .join(',')
        .replace(/,+$/, ''),
    )
    .join(';')
}

export function klyperFraAttributt(tekst: string | null | undefined): Klypelinje[] {
  const ut: Klypelinje[] = []
  for (const del of (tekst ?? '').split(';')) {
    const [post, ekstra, antall, x, y, klipp] = del.split(',').map((d) => d.trim())
    if (!post || !ekstra || post === ekstra) continue
    const n = Number(antall)
    const ringklipp = (klipp ?? '').split('/').flatMap((b) => {
      const [fra, til] = b.split(':')
      const k = { fra: Number(fra), til: Number(til) }
      return fra && til && Number.isFinite(k.fra) && Number.isFinite(k.til) ? [k] : []
    })
    ut.push({
      post,
      ekstra,
      ...(Number.isInteger(n) && n > 0 ? { antall: Math.min(n, MAKS_KLYPER) } : {}),
      ...(x && y && Number.isFinite(Number(x)) && Number.isFinite(Number(y))
        ? { nummer: { x: Number(x), y: Number(y) } }
        : {}),
      ...(ringklipp.length > 0 ? { ringklipp } : {}),
    })
  }
  return ut
}
