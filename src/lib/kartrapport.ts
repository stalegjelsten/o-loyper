/**
 * Rapporter til karttegneren som lagres på serveren, så de kan åpnes,
 * rettes og fylles på senere.
 *
 * PDF-en, GPX-en og GeoJSON-en fra «Sammenlign kart» (Forskjellsrapport) og
 * «Endringer til karttegneren» lages av en liste `Endringspost`er der og da.
 * En lagret rapport tar vare på selve postene — objektene før og etter, og
 * kommentaren — med kartene hver post kom fra, så filene kan lages på nytt
 * når som helst, og nye forskjeller kan legges til fra en senere
 * sammenligning. Rapportene hører til arrangementet og deles med laget
 * (`/api/events/:kode/kartrapporter`, `server/src/kartrapporter.ts`).
 *
 * Postene står i millimeterne til før-kartet sitt, som i rapportene ellers.
 *
 * Modulen er ren og importeres av serveren.
 */
import type { Endringsdel, Endringspost, Endringsslag } from './kartendringsrapport'
import type { Kartobjekt } from './kartobjekt'

/**
 * Et av kartene en post kom fra: en kartversjon i arrangementet (`revId`), et
 * kart i kartarkivet (`arkivId`), eller en fil fra disken som aldri ble lastet
 * opp (`fil`). Det siste er det vanlige for originalen fra OCAD: den ligger
 * ikke på serveren, så appen ber om fila igjen når PDF-en lages på nytt, og
 * kjenner den igjen på navnet og størrelsen.
 */
export interface Rapportkart {
  revId?: string
  arkivId?: string
  fil?: { navn: string; størrelse: number }
  /** «v3 · Kart 2026.ocd» */
  navn: string
}

/** Det samme kartet, uansett hva det heter i lista. */
export function kartId(k: Rapportkart): string {
  if (k.revId) return `rev:${k.revId}`
  if (k.arkivId) return `arkiv:${k.arkivId}`
  if (k.fil) return `fil:${k.fil.navn}:${k.fil.størrelse}`
  return `navn:${k.navn}`
}

/** Om rapporten har poster fra en sammenligning med akkurat disse to kartene. */
export function harKartene(rapport: Kartrapport, før: Rapportkart, etter: Rapportkart): boolean {
  const f = kartId(før)
  const e = kartId(etter)
  return rapport.poster.some((p) => kartId(p.førKart) === f && kartId(p.etterKart) === e)
}

/**
 * Kartene i rapporten som ikke er en kartversjon: originalene fra kartarkivet
 * eller disken, som en ny sammenligning trenger.
 */
export function originaler(rapport: Kartrapport): Rapportkart[] {
  const ut = new Map<string, Rapportkart>()
  for (const p of rapport.poster) {
    for (const k of [p.førKart, p.etterKart]) if (!k.revId) ut.set(kartId(k), k)
  }
  return [...ut.values()]
}

/** En post i en lagret rapport. */
export interface Rapportoppføring {
  /** Unik i rapporten: hvor posten kom fra og hvilke objekter den gjelder. */
  nøkkel: string
  slag: Endringsslag
  før?: Kartobjekt
  etter?: Kartobjekt
  etterIEgetKart?: Kartobjekt
  deler?: Endringsdel[]
  /** Kartversjonen endringen ble gjort i, for endringer gjort i appen. */
  versjon?: number
  kommentar?: string
  førKart: Rapportkart
  etterKart: Rapportkart
  /**
   * Fra før-kartets til etter-kartets hundredels millimeter, når de har ulikt
   * papir (`affinHøyreTilVenstre` snudd). Etter-ruta i PDF-en tegnes da rundt
   * det samme stedet i etter-kartet.
   */
  etterAffin?: [number, number, number, number, number, number]
  /** Når posten ble lagt i rapporten (ISO). */
  lagtTil: string
}

export interface Kartrapport {
  id: string
  navn: string
  opprettet: string
  /** Sist lagret (ISO). Serveren avviser en lagring som bygger på en eldre. */
  endret: string
  /** Navnet til den som lagret sist. */
  endretAv?: string
  poster: Rapportoppføring[]
}

export const MAKS_POSTER = 2000
const MAKS_NAVN = 200
const MAKS_KOMMENTAR = 5000
const MAKS_PUNKTER = 20000

export function nyKartrapport(navn: string, nå = new Date()): Kartrapport {
  const tid = nå.toISOString()
  return { id: crypto.randomUUID(), navn: navn.trim() || 'Rapport til karttegneren', opprettet: tid, endret: tid, poster: [] }
}

/**
 * Legger postene til i rapporten. En post som alt står der (samme nøkkel),
 * byttes ut på plassen sin, men beholder kommentaren når den nye ikke har noen.
 */
export function leggTilPoster(rapport: Kartrapport, nye: Rapportoppføring[]): Kartrapport {
  const poster = [...rapport.poster]
  for (const ny of nye) {
    const i = poster.findIndex((p) => p.nøkkel === ny.nøkkel)
    if (i < 0) {
      poster.push(ny)
      continue
    }
    const gammel = poster[i]!
    poster[i] = {
      ...ny,
      lagtTil: gammel.lagtTil,
      ...(ny.kommentar?.trim() ? {} : gammel.kommentar ? { kommentar: gammel.kommentar } : {}),
    }
  }
  return { ...rapport, poster }
}

/** Kommentaren på én post. Tom tekst tar den bort. */
export function medKommentar(rapport: Kartrapport, nøkkel: string, tekst: string): Kartrapport {
  return {
    ...rapport,
    poster: rapport.poster.map((p) => {
      if (p.nøkkel !== nøkkel) return p
      const { kommentar: _bort, ...rest } = p
      return tekst ? { ...rest, kommentar: tekst } : rest
    }),
  }
}

export function utenPost(rapport: Kartrapport, nøkkel: string): Kartrapport {
  return { ...rapport, poster: rapport.poster.filter((p) => p.nøkkel !== nøkkel) }
}

/** Flytter posten ett steg opp (-1) eller ned (1) i rapporten. */
export function flyttPost(rapport: Kartrapport, nøkkel: string, retning: -1 | 1): Kartrapport {
  const i = rapport.poster.findIndex((p) => p.nøkkel === nøkkel)
  const j = i + retning
  if (i < 0 || j < 0 || j >= rapport.poster.length) return rapport
  const poster = [...rapport.poster]
  ;[poster[i], poster[j]] = [poster[j]!, poster[i]!]
  return { ...rapport, poster }
}

/** Postene som `Endringspost`er, nummerert i den rekkefølgen de står. */
export function endringsposterIRapport(rapport: Kartrapport): Endringspost[] {
  return rapport.poster.map((p, i) => tilEndringspost(p, i + 1))
}

export function tilEndringspost(p: Rapportoppføring, nr: number): Endringspost {
  return {
    nr,
    slag: p.slag,
    ...(p.før ? { før: p.før } : {}),
    ...(p.etter ? { etter: p.etter } : {}),
    ...(p.etterIEgetKart ? { etterIEgetKart: p.etterIEgetKart } : {}),
    ...(p.deler ? { deler: p.deler } : {}),
    ...(p.versjon !== undefined ? { versjon: p.versjon } : {}),
    ...(p.kommentar?.trim() ? { kommentar: p.kommentar.trim() } : {}),
  }
}

/**
 * Postene fra en rapport som er laget der og da, som oppføringer i en lagret
 * rapport. `nøkler` er det som skiller postene innenfor de to kartene.
 */
export function oppføringerFra(
  poster: Endringspost[],
  nøkler: string[],
  kart: { før: Rapportkart; etter: Rapportkart; etterAffin?: Rapportoppføring['etterAffin'] },
  nå = new Date(),
): Rapportoppføring[] {
  const kilde = `${kartId(kart.før)}|${kartId(kart.etter)}`
  return poster.map((p, i) => {
    const { nr: _nr, kommentar, ...rest } = p
    return {
      ...rest,
      nøkkel: `${kilde}|${nøkler[i] ?? String(p.nr)}`,
      ...(kommentar?.trim() ? { kommentar: kommentar.trim() } : {}),
      førKart: kart.før,
      etterKart: kart.etter,
      ...(kart.etterAffin ? { etterAffin: kart.etterAffin } : {}),
      lagtTil: nå.toISOString(),
    }
  })
}

/** Kartet de fleste postene står i millimeterne til: oversikten tegnes på det. */
export function grunnkart(rapport: Kartrapport): Rapportkart | undefined {
  const tell = new Map<string, { kart: Rapportkart; n: number }>()
  for (const p of rapport.poster) {
    const k = kartId(p.førKart)
    const t = tell.get(k) ?? { kart: p.førKart, n: 0 }
    t.n++
    tell.set(k, t)
  }
  return [...tell.values()].sort((a, b) => b.n - a.n)[0]?.kart
}

// --- Vasking av det som kommer til serveren --------------------------------

const SLAG: readonly Endringsslag[] = ['ny', 'endret', 'slettet', 'retting']

function tall(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function tekst(v: unknown, maks: number, navn: string): string {
  if (typeof v !== 'string') throw new Error(`${navn} må være tekst.`)
  if (v.length > maks) throw new Error(`${navn} er for lang.`)
  return v
}

function valgfriTekst(v: unknown, maks: number, navn: string): string | undefined {
  return v === undefined ? undefined : tekst(v, maks, navn)
}

function tidspunkt(v: unknown, navn: string): string {
  const t = tekst(v, 40, navn)
  if (Number.isNaN(Date.parse(t))) throw new Error(`${navn} er ikke et tidspunkt.`)
  return t
}

function kartobjekt(v: unknown): Kartobjekt {
  const o = v as Partial<Kartobjekt> | null
  if (!o || typeof o !== 'object') throw new Error('Ugyldig kartobjekt.')
  if (!tall(o.nøkkel) || !tall(o.sym) || !tall(o.type) || !tall(o.ang)) {
    throw new Error('Ugyldig kartobjekt.')
  }
  if (!Array.isArray(o.punkter) || o.punkter.length > MAKS_PUNKTER) {
    throw new Error('Ugyldige punkter i et kartobjekt.')
  }
  const punkter = o.punkter.map((q) => {
    if (!q || !tall(q.x) || !tall(q.y) || !tall(q.xf) || !tall(q.yf)) {
      throw new Error('Ugyldig punkt i et kartobjekt.')
    }
    return { x: q.x, y: q.y, xf: q.xf, yf: q.yf }
  })
  return { nøkkel: o.nøkkel, sym: o.sym, type: o.type, ang: o.ang, punkter }
}

function valgfrittObjekt(v: unknown): Kartobjekt | undefined {
  return v === undefined ? undefined : kartobjekt(v)
}

function rapportkart(v: unknown): Rapportkart {
  const k = v as Partial<Rapportkart> | null
  if (!k || typeof k !== 'object') throw new Error('Ugyldig kart i rapporten.')
  const revId = valgfriTekst(k.revId, 100, 'Kartversjonen')
  const arkivId = valgfriTekst(k.arkivId, 100, 'Arkivkartet')
  let fil: Rapportkart['fil']
  if (k.fil !== undefined) {
    if (!k.fil || typeof k.fil !== 'object' || !tall(k.fil.størrelse)) throw new Error('Ugyldig kartfil.')
    fil = { navn: tekst(k.fil.navn, MAKS_NAVN, 'Filnavnet'), størrelse: k.fil.størrelse }
  }
  return {
    ...(revId ? { revId } : {}),
    ...(arkivId ? { arkivId } : {}),
    ...(fil ? { fil } : {}),
    navn: tekst(k.navn, MAKS_NAVN, 'Kartnavnet'),
  }
}

function oppføring(v: unknown): Rapportoppføring {
  const p = v as Partial<Rapportoppføring> | null
  if (!p || typeof p !== 'object') throw new Error('Ugyldig post i rapporten.')
  if (!SLAG.includes(p.slag as Endringsslag)) throw new Error('Ukjent slag endring.')
  const før = valgfrittObjekt(p.før)
  const etter = valgfrittObjekt(p.etter)
  const etterIEgetKart = valgfrittObjekt(p.etterIEgetKart)
  let deler: Endringsdel[] | undefined
  if (p.deler !== undefined) {
    if (!Array.isArray(p.deler) || p.deler.length > 1000) throw new Error('Ugyldige deler.')
    deler = p.deler.map((d) => {
      if (!d || !['ny', 'endret', 'slettet'].includes(d.slag)) throw new Error('Ugyldig del.')
      const df = valgfrittObjekt(d.før)
      const de = valgfrittObjekt(d.etter)
      return { slag: d.slag, ...(df ? { før: df } : {}), ...(de ? { etter: de } : {}) }
    })
  }
  if (!før && !etter && !deler?.length) throw new Error('En post uten objekter.')
  if (p.versjon !== undefined && !tall(p.versjon)) throw new Error('Ugyldig versjon.')
  if (
    p.etterAffin !== undefined &&
    !(Array.isArray(p.etterAffin) && p.etterAffin.length === 6 && p.etterAffin.every(tall))
  ) {
    throw new Error('Ugyldig avbildning.')
  }
  const kommentar = valgfriTekst(p.kommentar, MAKS_KOMMENTAR, 'Kommentaren')
  return {
    nøkkel: tekst(p.nøkkel, 500, 'Nøkkelen'),
    slag: p.slag as Endringsslag,
    ...(før ? { før } : {}),
    ...(etter ? { etter } : {}),
    ...(etterIEgetKart ? { etterIEgetKart } : {}),
    ...(deler ? { deler } : {}),
    ...(p.versjon !== undefined ? { versjon: p.versjon } : {}),
    ...(kommentar ? { kommentar } : {}),
    førKart: rapportkart(p.førKart),
    etterKart: rapportkart(p.etterKart),
    ...(p.etterAffin ? { etterAffin: p.etterAffin } : {}),
    lagtTil: tidspunkt(p.lagtTil, 'Tidspunktet'),
  }
}

/** Vasker en rapport fra en forespørsel. Kaster med en tekst som sier hva som var galt. */
export function lesKartrapport(verdi: unknown): Kartrapport {
  const r = verdi as Partial<Kartrapport> | null
  if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('Ugyldig rapport.')
  const id = tekst(r.id, 100, 'Id-en')
  if (!/^[\w-]+$/.test(id)) throw new Error('Ugyldig id.')
  const navn = tekst(r.navn, MAKS_NAVN, 'Navnet').trim()
  if (!navn) throw new Error('Rapporten må ha et navn.')
  if (!Array.isArray(r.poster) || r.poster.length > MAKS_POSTER) throw new Error('Ugyldige poster.')
  const poster = r.poster.map(oppføring)
  if (new Set(poster.map((p) => p.nøkkel)).size !== poster.length) {
    throw new Error('To poster har samme nøkkel.')
  }
  const endretAv = valgfriTekst(r.endretAv, MAKS_NAVN, 'Navnet')
  return {
    id,
    navn,
    opprettet: tidspunkt(r.opprettet, 'Opprettet'),
    endret: tidspunkt(r.endret, 'Endret'),
    ...(endretAv ? { endretAv } : {}),
    poster,
  }
}
