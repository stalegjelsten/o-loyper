/**
 * De gamle utskriftsoppsettene, og arket slik et oppsett husket det.
 *
 * Oppsettene er avløst av utgaver og utskriftsinnstillinger
 * (`utgaver.ts`): et oppsett eide arkene til alle løypene, så de gled fra
 * hverandre, og bare ett kunne skrives ut om gangen. Typene står igjen for å
 * lese det som er lagret (`fraProfiler`), og `profilark`/`valgFraProfil`
 * brukes fortsatt til å gi en ny utgave arket løypa har.
 *
 * Slik var de tenkt: valgene for utskriften under et navn, så samme
 * løype kan skrives ut på flere måter — i 1:10 000 med vanlige streker til
 * noen, og i 1:7 500 med tynnere streker til andre — uten å stille alt inn på
 * nytt hver gang.
 *
 * Et oppsett er et øyeblikksbilde av det som ellers bare huskes i
 * nettleseren (`utskriftsminne`) og i løypefila: arket, målestokken og
 * plasseringen for hver løype, trykket (lilla og strektykkelsen) og hvor
 * mange løyper som deler ark. Arket står for seg selv i oppsettet, også når
 * det er lagret i løypefila: fila har bare plass til ett ark per løype, så
 * når et oppsett velges, skrives arket derfra inn i fila igjen.
 *
 * Kartpåtrykket — symbolstørrelse, norm, strekbredde og luft ved ringen —
 * er med, for alle løypene og for hver løype som har sitt eget. Standard
 * utskriftsmålestokk er det ikke: layout uten merket målestokk regnes som
 * lagt ut i den, og hver løype har alt sin målestokk i oppsettet. Kartets
 * farger er heller ikke med; de har sine egne oppsett.
 */
import type { Paatrykk, PaatrykkLøype } from '../kartnorm'
import { utskriftForDel } from '../loypedeler'
import type { EventData, Punkt, Utskrift } from '../types'
import type { Lilla } from './loypeTegner'
import { rensKartfilter, type Kartfilter } from './kartfilter'
import { rensMaske, type Teknikkmaske } from './teknikkmaske'
import { rensKartform, type Kartform } from './dreining'
import type { Pergruppe, Strekgruppe } from './strektynning'
import {
  arkmidt,
  layoutFlyttFor,
  omPåtrykket,
  papirvalg,
  plassertUtskrift,
  utskriftsoppsett,
  type Papirvalg,
  type Samlevalg,
  type Trykkvalg,
  type Utskriftsvalg,
} from './utskriftsvalg'

/** Arket for én løype (variant, del) i et oppsett. */
export interface Profilark {
  målestokk: number
  papir: Papirvalg
  /** Størrelsen i millimeter når arket er det som står i løypefila (`papir: 'fil'`). */
  ark?: { bredde: number; høyde: number }
  /** Midten av arket i kartet, når det er plassert. */
  midt?: Punkt
  lagtVed?: Punkt
  layoutFlytt?: Punkt
  /** Trykket løypa har for seg selv. */
  trykk?: Trykkvalg
}

/** Kartpåtrykket i et oppsett: det som gjelder alle løypene, og det løyper har for seg selv. */
export interface Profilpaatrykk {
  felles: PaatrykkLøype
  perLøype?: Record<string, PaatrykkLøype>
}

/** Det et oppsett husker. */
export interface Profilinnhold {
  /** Per løype, med samme nøkkel som utskriftsvalgene (`id`, `id@var`, `id#del`, `''`). */
  løyper: Record<string, Profilark>
  lilla: Lilla
  strek: number | null
  grupper: Strekgruppe[]
  /** Egen strekforstørrelse for enkelte grupper. Mangler i eldre oppsett. */
  perGruppe?: Pergruppe
  /** Kartfilteret for alle løypene, se kartfilter.ts. Mangler når kartet er som det er. */
  filter?: Kartfilter
  /** Maskeringen for alle løypene (golf, smultring, blinde strekk), se teknikkmaske.ts. */
  maske?: Teknikkmaske
  /** Rotert og rundt kart for alle løypene, se dreining.ts. */
  form?: Kartform
  samle: Samlevalg | null
  /** Mangler i oppsett lagret før påtrykket kom med; da røres det ikke. */
  paatrykk?: Profilpaatrykk
}

export interface Utskriftsprofil extends Profilinnhold {
  id: string
  navn: string
}

/** Oppsettene på arrangementet, og hvilket som er i bruk. */
export interface Utskriftsprofiler {
  liste: Utskriftsprofil[]
  /** Id-en til oppsettet som følger det som endres. Uten det er ingenting valgt. */
  aktiv?: string
}

/** Tusendels millimeter holder; uten avrunding blir to like ark ulike på siste siffer. */
const rund = (v: number) => Math.round(v * 1000) / 1000
const punkt = (p: Punkt): Punkt => ({ x: rund(p.x), y: rund(p.y) })

/**
 * Arket slik det står nå for løypa valgene gjelder. Et felt på et felles ark
 * er ikke med: det følger av «Løyper per ark», og løypa har sitt eget ark ved
 * siden av.
 */
export function profilark(event: EventData, valg: Utskriftsvalg, paatrykk: Paatrykk): Profilark {
  const v: Utskriftsvalg = { ...valg, felt: undefined }
  const ut: Profilark = { målestokk: v.målestokk, papir: v.papir }
  if (v.trykk) ut.trykk = { ...v.trykk, grupper: [...v.trykk.grupper] }
  const harUtsnitt = Boolean(utskriftForDel(event, v.løypeId, v.del)?.område)
  // Et ark som står i løypefila — eller midt over utsnittet der — tas med
  // som det står, så oppsettet ikke endrer seg når fila gjør det.
  if (v.papir === 'fil' || (v.papir !== 'utsnitt' && !v.midt && harUtsnitt)) {
    try {
      const o = utskriftsoppsett(event, v, paatrykk)
      if (v.papir === 'fil') ut.ark = { bredde: rund(o.papir.bredde), høyde: rund(o.papir.høyde) }
      ut.midt = punkt(arkmidt(o))
      const flytt = layoutFlyttFor(event, v)
      if (flytt) ut.layoutFlytt = punkt(flytt)
    } catch {
      // Ingenting å skrive ut: da er det bare målestokken og arket å huske.
    }
    return ut
  }
  if (v.midt) {
    ut.midt = punkt(v.midt)
    if (v.lagtVed) ut.lagtVed = punkt(v.lagtVed)
  }
  if (v.layoutFlytt) ut.layoutFlytt = punkt(v.layoutFlytt)
  return ut
}

/** Arket i A4 eller A3 som er likest `ark`. */
function vanligArk(ark: { bredde: number; høyde: number }): Papirvalg {
  const stort = Math.max(ark.bredde, ark.høyde) > 360
  const retning = ark.bredde >= ark.høyde ? 'liggende' : 'stående'
  return `${stort ? 'a3' : 'a4'}-${retning}`
}

/**
 * Valgene et ark fra et oppsett gir for løypa — og, når arket hører hjemme i
 * løypefila og kan lagres der (`iFila`), utsnittet som skal skrives dit.
 */
export function valgFraProfil(
  event: EventData,
  ref: { løypeId: string | null; variant?: string | null; del?: number | null },
  ark: Profilark,
  lilla: Lilla,
  paatrykk: Paatrykk,
  iFila: boolean,
): { valg: Utskriftsvalg; utskrift?: Utskrift } {
  const grunn: Utskriftsvalg = {
    løypeId: ref.løypeId,
    ...(ref.variant ? { variant: ref.variant } : {}),
    ...(ref.del !== undefined && ref.del !== null ? { del: ref.del } : {}),
    målestokk: ark.målestokk,
    papir: ark.papir,
    lilla: ark.trykk?.lilla ?? lilla,
    ...(ark.trykk ? { trykk: { ...ark.trykk, grupper: [...ark.trykk.grupper] } } : {}),
  }
  if (ark.papir === 'fil') {
    if (!ark.ark || !ark.midt) {
      // Arket fra fila uten mål: det fila har nå, ellers et vanlig ark.
      const finnes = papirvalg(event, ref.løypeId, ref.del).includes('fil')
      return { valg: finnes ? grunn : { ...grunn, papir: 'a4-liggende' } }
    }
    if (iFila) {
      return {
        valg: grunn,
        utskrift: {
          ...plassertUtskrift(ark.midt, ark.ark, ark.målestokk, paatrykk),
          ...(ark.layoutFlytt ? { layoutFlytt: { ...ark.layoutFlytt } } : {}),
        },
      }
    }
    return {
      valg: {
        ...grunn,
        papir: vanligArk(ark.ark),
        midt: { ...ark.midt },
        ...(ark.layoutFlytt ? { layoutFlytt: { ...ark.layoutFlytt } } : {}),
      },
    }
  }
  // Et ark uten plassering står midt over løypa. Har fila fått et utsnitt
  // siden — fra et annet oppsett — ville arket ellers stått midt over det.
  if (!ark.midt && ark.papir !== 'utsnitt' && utskriftForDel(event, ref.løypeId, ref.del)?.område) {
    const b = omPåtrykket(event, ref.løypeId, ref.del, ref.variant)
    if (b) return { valg: { ...grunn, midt: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 } } }
  }
  return {
    valg: {
      ...grunn,
      ...(ark.midt ? { midt: { ...ark.midt } } : {}),
      ...(ark.midt && ark.lagtVed ? { lagtVed: { ...ark.lagtVed } } : {}),
      ...(ark.layoutFlytt ? { layoutFlytt: { ...ark.layoutFlytt } } : {}),
    },
  }
}

/** Om utsnittet alt står slik i løypefila, så det ikke trengs et nytt angresteg. */
export function sammeUtskrift(a: Utskrift | undefined, b: Utskrift | undefined): boolean {
  if (!a || !b) return a === b
  const nær = (x?: number, y?: number) => (x === undefined || y === undefined ? x === y : Math.abs(x - y) < 1e-3)
  return (
    nær(a.målestokk, b.målestokk) &&
    nær(a.område?.minX, b.område?.minX) &&
    nær(a.område?.minY, b.område?.minY) &&
    nær(a.område?.maxX, b.område?.maxX) &&
    nær(a.område?.maxY, b.område?.maxY) &&
    nær(a.ark?.bredde, b.ark?.bredde) &&
    nær(a.ark?.høyde, b.ark?.høyde) &&
    nær(a.layoutFlytt?.x ?? 0, b.layoutFlytt?.x ?? 0) &&
    nær(a.layoutFlytt?.y ?? 0, b.layoutFlytt?.y ?? 0)
  )
}

/** Nøklene sortert, så rekkefølgen de ble satt i, ikke teller. */
function ordnet(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordnet)
  if (!v || typeof v !== 'object') return v
  const o = v as Record<string, unknown>
  return Object.fromEntries(
    Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => [k, ordnet(o[k])]),
  )
}

/** Løyper uten noe eget teller ikke. */
function utenTomme(p: Profilpaatrykk | undefined): Profilpaatrykk | undefined {
  if (!p) return undefined
  const egne = Object.entries(p.perLøype ?? {}).filter(([, v]) => v && Object.values(v).some((x) => x !== undefined))
  return { felles: p.felles, ...(egne.length > 0 ? { perLøype: Object.fromEntries(egne) } : {}) }
}

/** Om to kartpåtrykk er like. */
export function sammePåtrykk(a: Profilpaatrykk | undefined, b: Profilpaatrykk | undefined): boolean {
  return JSON.stringify(ordnet(utenTomme(a) ?? null)) === JSON.stringify(ordnet(utenTomme(b) ?? null))
}

/** Om to oppsett husker det samme. */
export function sammeInnhold(a: Profilinnhold, b: Profilinnhold): boolean {
  const kjerne = (p: Profilinnhold) =>
    JSON.stringify(ordnet({ løyper: p.løyper, lilla: p.lilla, strek: p.strek, grupper: [...p.grupper].sort(), perGruppe: p.perGruppe ?? null, filter: rensKartfilter(p.filter) ?? null, maske: rensMaske(p.maske) ?? null, form: rensKartform(p.form) ?? null, samle: p.samle }))
  return kjerne(a) === kjerne(b) && sammePåtrykk(a.paatrykk, b.paatrykk)
}

/** Et navn som ikke er i bruk: «1:7 500», «1:7 500 (2)» … */
export function ledigNavn(ønsket: string, liste: Utskriftsprofil[], unntatt?: string): string {
  const grunn = ønsket.trim() || 'Oppsett'
  const brukt = new Set(liste.filter((p) => p.id !== unntatt).map((p) => p.navn))
  if (!brukt.has(grunn)) return grunn
  for (let i = 2; ; i++) {
    const navn = `${grunn} (${i})`
    if (!brukt.has(navn)) return navn
  }
}

/** Et nytt oppsett med innholdet, lagt til i lista og tatt i bruk. */
export function medNyProfil(alle: Utskriftsprofiler, navn: string, innhold: Profilinnhold): Utskriftsprofiler {
  const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return {
    liste: [...alle.liste, { ...innhold, id, navn: ledigNavn(navn, alle.liste) }],
    aktiv: id,
  }
}

/** Oppsettet som er i bruk, om noe. */
export function aktivProfil(alle: Utskriftsprofiler): Utskriftsprofil | null {
  return alle.liste.find((p) => p.id === alle.aktiv) ?? null
}
