import type { Kartobjekt, Kartutkast, Utkastkonflikt } from './kartobjekt'
import {
  MAKS_ENDRINGER,
  nøkkelAv,
  objektpost,
  type Utkastendring,
  type Utkastsvar,
  type Utkastverdi,
} from './kartutkastdeling'

/**
 * Synken av det felles kartutkastet, som rene funksjoner.
 *
 * Kartredigereren arbeider på et vanlig `Kartutkast` og vet ikke at det er delt:
 * hvert grep gir et nytt utkast, og her regnes det ut hvilke poster som ble
 * andre (`endredePoster`). De legges i køen (`Synktilstand.kø`) til serveren har
 * tatt imot dem. Uten dekning blir de bare liggende.
 *
 * Det enheten viser, er alltid det den har hentet, med køen lagt oppå. Kommer
 * det en endring utenfra på en post som ligger i køen, er det en konflikt: den
 * andres utgave settes inn, og brukerens egen legges ved siden av, som en
 * konflikt i utkastet (`Kartutkast.konflikter`). Den er også en post, så hele
 * laget ser den, og hvem som helst kan avgjøre den.
 */

export interface Synktilstand {
  /** Løpenummeret utkastet er hentet til. */
  seq: number
  /** Postene serveren kjenner: nummeret, og hvem som endret dem sist. */
  rader: Record<string, { seq: number; av?: string; min?: true }>
  /** Det som er gjort her og ikke er tatt imot av serveren ennå. */
  kø: Record<string, { sett: number; svak?: true }>
}

export interface Synkutkast {
  utkast: Kartutkast
  synk: Synktilstand
}

export const USYNKET: Synktilstand = { seq: 0, rader: {}, kø: {} }

function sammeObjekt(a: Kartobjekt, b: Kartobjekt): boolean {
  if (a === b) return true
  if (
    a.nøkkel !== b.nøkkel ||
    a.sym !== b.sym ||
    a.type !== b.type ||
    a.ang !== b.ang ||
    a.punkter.length !== b.punkter.length
  ) {
    return false
  }
  return a.punkter.every((p, i) => {
    const q = b.punkter[i]!
    return p === q || (p.x === q.x && p.y === q.y && p.xf === q.xf && p.yf === q.yf)
  })
}

/** Om to verdier av samme post er like. */
export function sammeVerdi(a: Utkastverdi | null, b: Utkastverdi | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if ('objekt' in a) return 'objekt' in b && sammeObjekt(a.objekt, b.objekt)
  if ('retting' in a) {
    return (
      'retting' in b &&
      a.retting.kommentar === b.retting.kommentar &&
      a.retting.nøkler.length === b.retting.nøkler.length &&
      a.retting.nøkler.every((n, i) => n === b.retting.nøkler[i])
    )
  }
  // En konflikt endres ikke; den er der, eller den er avgjort.
  if ('konflikt' in a) return 'konflikt' in b
  if ('slettet' in a) return 'slettet' in b
  return 'overført' in b
}

/** Utkastet som poster. */
export function poster(u: Kartutkast): Map<string, Utkastverdi> {
  const ut = new Map<string, Utkastverdi>()
  for (const o of Object.values(u.endret)) ut.set(objektpost(o.nøkkel), { objekt: o })
  for (const n of u.slettet) ut.set(objektpost(n), { slettet: true })
  for (const o of u.nye) ut.set(objektpost(o.nøkkel), { objekt: o })
  for (const { id, ...retting } of u.rettinger ?? []) ut.set(`r:${id}`, { retting })
  for (const { id, ...konflikt } of u.konflikter ?? []) ut.set(`k:${id}`, { konflikt })
  for (const rev of u.overførtFra ?? []) ut.set(`f:${rev}`, { overført: true })
  return ut
}

/** Hva posten er i utkastet, eller `null`. */
export function verdiI(u: Kartutkast, id: string): Utkastverdi | null {
  const nøkkel = nøkkelAv(id)
  if (nøkkel !== null) {
    if (nøkkel < 0) {
      const o = u.nye.find((x) => x.nøkkel === nøkkel)
      return o ? { objekt: o } : null
    }
    if (u.slettet.includes(nøkkel)) return { slettet: true }
    const o = u.endret[nøkkel]
    return o ? { objekt: o } : null
  }
  const navn = id.slice(2)
  if (id[0] === 'r') {
    const r = u.rettinger?.find((x) => x.id === navn)
    if (!r) return null
    const { id: _, ...retting } = r
    return { retting }
  }
  if (id[0] === 'k') {
    const k = u.konflikter?.find((x) => x.id === navn)
    if (!k) return null
    const { id: _, ...konflikt } = k
    return { konflikt }
  }
  return u.overførtFra?.includes(navn) ? { overført: true } : null
}

/** Utkastet med postene satt til verdiene; `null` tar en post bort. */
export function medVerdier(
  u: Kartutkast,
  endringer: Iterable<readonly [string, Utkastverdi | null]>,
): Kartutkast {
  const liste = [...endringer]
  if (liste.length === 0) return u
  const endret = { ...u.endret }
  const slettet = new Set(u.slettet)
  const nye = new Map(u.nye.map((o) => [o.nøkkel, o]))
  const rettinger = new Map((u.rettinger ?? []).map((r) => [r.id, r]))
  const konflikter = new Map((u.konflikter ?? []).map((k) => [k.id, k]))
  const overført = new Set(u.overførtFra ?? [])
  for (const [id, verdi] of liste) {
    const nøkkel = nøkkelAv(id)
    const navn = id.slice(2)
    if (nøkkel !== null && nøkkel < 0) {
      if (verdi && 'objekt' in verdi) nye.set(nøkkel, verdi.objekt)
      else nye.delete(nøkkel)
    } else if (nøkkel !== null) {
      delete endret[nøkkel]
      slettet.delete(nøkkel)
      if (verdi && 'objekt' in verdi) endret[nøkkel] = verdi.objekt
      else if (verdi) slettet.add(nøkkel)
    } else if (id[0] === 'r') {
      if (verdi && 'retting' in verdi) rettinger.set(navn, { id: navn, ...verdi.retting })
      else rettinger.delete(navn)
    } else if (id[0] === 'k') {
      if (verdi && 'konflikt' in verdi) konflikter.set(navn, { id: navn, ...verdi.konflikt })
      else konflikter.delete(navn)
    } else if (verdi) overført.add(navn)
    else overført.delete(navn)
  }
  return {
    nye: [...nye.values()],
    endret,
    slettet: [...slettet],
    ...(overført.size > 0 ? { overførtFra: [...overført] } : {}),
    ...(rettinger.size > 0 ? { rettinger: [...rettinger.values()] } : {}),
    ...(konflikter.size > 0 ? { konflikter: [...konflikter.values()] } : {}),
  }
}

/** Et grep: postene det endret, med verdien før og etter. */
export type Grep = Map<string, { før: Utkastverdi | null; etter: Utkastverdi | null }>

/** Postene som er ulike i de to utkastene. */
export function endredePoster(før: Kartutkast, etter: Kartutkast): Grep {
  const ut: Grep = new Map()
  if (før === etter) return ut
  const a = poster(før)
  const b = poster(etter)
  for (const [id, verdi] of b) {
    const gammel = a.get(id) ?? null
    if (!sammeVerdi(gammel, verdi)) ut.set(id, { før: gammel, etter: verdi })
  }
  for (const [id, verdi] of a) if (!b.has(id)) ut.set(id, { før: verdi, etter: null })
  return ut
}

/** Legger postene i køen, etter et grep. */
export function iKø(synk: Synktilstand, ider: Iterable<string>): Synktilstand {
  const kø = { ...synk.kø }
  for (const id of ider) {
    // Et grep på noe som bare var flyttet hit, er brukerens eget.
    kø[id] = { sett: kø[id]?.sett ?? synk.rader[id]?.seq ?? 0 }
  }
  return { ...synk, kø }
}

/**
 * Køen etter at et utkast er flyttet hit fra en eldre kartversjon (`flyttUtkast`).
 *
 * Det som alt var felles der, flytter alle enhetene hver for seg. Det sendes
 * svakt: den første som kommer, gjelder, og de andre får det hen la inn. Det som
 * ikke var sendt, er brukerens eget, og sendes som et vanlig grep.
 */
export function medFlyttede(
  synk: Synktilstand,
  /** Utkastet som lå her før flyttingen. */
  før: Kartutkast,
  flytting: { utkast: Kartutkast; fra: [ny: string, gammel: string][] },
  gammel: Synktilstand | undefined,
): Synktilstand {
  const kø = { ...synk.kø }
  for (const [ny, fra] of flytting.fra) {
    // Det som alt sto her, er ikke flyttet hit.
    if (sammeVerdi(verdiI(flytting.utkast, ny), verdiI(før, ny))) continue
    const venter = gammel?.kø[fra]
    const svak = venter ? venter.svak : gammel?.rader[fra] !== undefined
    kø[ny] = { sett: synk.rader[ny]?.seq ?? 0, ...(svak ? { svak: true as const } : {}) }
  }
  return { ...synk, kø }
}

export const antallIKø = (s: Synktilstand) => Object.keys(s.kø).length

/** Punktene i en sending, så den holder seg under et par megabyte. */
const MAKS_PUNKTER = 50_000

/** Det neste som skal sendes. Er det mye, kommer resten i neste sending. */
export function tilSending({ utkast, synk }: Synkutkast): Utkastendring[] {
  const alle = poster(utkast)
  const ut: Utkastendring[] = []
  let punkter = 0
  for (const [id, { sett, svak }] of Object.entries(synk.kø)) {
    if (ut.length === MAKS_ENDRINGER || punkter > MAKS_PUNKTER) break
    const verdi = alle.get(id) ?? null
    if (verdi && 'objekt' in verdi) punkter += verdi.objekt.punkter.length
    ut.push({ id, sett, ...(svak ? { svak } : {}), verdi })
  }
  return ut
}

export interface Mottatt extends Synkutkast {
  /** Postene andre har endret, og som nå er annerledes her. */
  endret: string[]
  /** Konfliktene som oppsto. */
  konflikter: Utkastkonflikt[]
}

/** Tar inn svaret på `sendt`. */
export function medSvar(nå: Synkutkast, sendt: Utkastendring[], svar: Utkastsvar): Mottatt {
  const sendtVerdi = new Map(sendt.map((e) => [e.id, e.verdi]))
  const alle = poster(nå.utkast)
  const rader = { ...nå.synk.rader }
  const kø = { ...nå.synk.kø }
  const inn = new Map<string, Utkastverdi | null>()
  const konflikter: Utkastkonflikt[] = []

  for (const { id, seq } of svar.tatt) {
    rader[id] = { seq, min: true }
    if (!kø[id]) continue
    // Er posten endret igjen mens endringen var underveis, står den i køen til
    // neste gang, men bygger nå på det serveren nettopp tok imot.
    if (sammeVerdi(alle.get(id) ?? null, sendtVerdi.get(id) ?? null)) delete kø[id]
    else kø[id] = { sett: seq }
  }

  for (const rad of svar.rader) {
    const { id, seq, verdi: deres } = rad
    rader[id] = { seq, ...(rad.av ? { av: rad.av } : {}), ...(rad.min ? { min: true as const } : {}) }
    const venter = kø[id]
    const min = alle.get(id) ?? null
    if (!venter) {
      if (!sammeVerdi(min, deres)) inn.set(id, deres)
      continue
    }
    if (sammeVerdi(min, deres)) {
      delete kø[id]
      continue
    }
    if (venter.svak) {
      delete kø[id]
      inn.set(id, deres)
      continue
    }
    if (venter.sett === seq) continue
    // Det var brukeren selv som endret den sist — et svar som ikke kom fram, eller
    // en annen av enhetene hens. Da er det det siste som gjelder.
    const k = rad.min ? 'min' : konfliktMellom(id, min, deres, nå.utkast, rad.av)
    if (k === 'min') {
      kø[id] = { sett: seq }
      continue
    }
    delete kø[id]
    inn.set(id, deres)
    if (k === 'deres') continue
    konflikter.push(k)
    const { id: navn, ...konflikt } = k
    inn.set(`k:${navn}`, { konflikt })
    kø[`k:${navn}`] = { sett: 0 }
  }

  return {
    utkast: medVerdier(nå.utkast, inn),
    synk: { seq: Math.max(nå.synk.seq, svar.seq), rader, kø },
    endret: [...inn.keys()],
    konflikter,
  }
}

/** Hva som skal skje når to har endret den samme posten. */
function konfliktMellom(
  id: string,
  min: Utkastverdi | null,
  deres: Utkastverdi | null,
  utkast: Kartutkast,
  av: string | undefined,
): 'min' | 'deres' | Utkastkonflikt {
  const nøkkel = nøkkelAv(id)
  // Kommentarer og merker: det siste gjelder. En konflikt er avgjort når én har
  // avgjort den.
  if (nøkkel === null) return id[0] === 'k' ? 'deres' : 'min'
  const mitt = min && 'objekt' in min ? min.objekt : undefined
  const hens = deres && 'objekt' in deres ? deres.objekt : undefined
  const hensSlettet = nøkkel < 0 ? deres === null : deres !== null && 'slettet' in deres
  const mittSlettet = nøkkel < 0 ? min === null : min !== null && 'slettet' in min
  const retting = utkast.rettinger?.find((r) => r.nøkler.includes(nøkkel))?.id
  const felles = {
    // To kan få hver sin konflikt på det samme objektet.
    id: `${nøkkel}-${Math.random().toString(36).slice(2, 12)}`,
    nøkkel,
    ...(av ? { av } : {}),
    ...(retting ? { retting } : {}),
  }
  if (mitt && hens) return { ...felles, art: 'endret', grunn: 'endret', min: mitt, deres: hens }
  if (mitt && hensSlettet) return { ...felles, art: 'endret', grunn: 'slettet', min: mitt }
  if (mittSlettet && hens) return { ...felles, art: 'slettet', grunn: 'endret', deres: hens }
  // Den ene har satt objektet tilbake slik det var i fila: da er det bare én
  // endring igjen, og den gjelder.
  return min ? 'min' : 'deres'
}
