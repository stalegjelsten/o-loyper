import {
  TOMT_UTKAST,
  medEndret,
  medNytt,
  utenObjekt,
  type Kartobjekt,
  type Kartutkast,
} from './kartobjekt'
import type { MapRevision } from './revisions'

/**
 * Fletting av kartendringer: endringene gjort i appen på én kartversjon, lagt
 * inn på en annen.
 *
 * Når karttegneren sender et nytt kart, mangler det gjerne det som er rettet i
 * appen i mellomtida. Hver kartversjon laget i kartredigereren har med seg
 * endringene sine (`MapRevision.endringer`), med objektene slik de var før og
 * etter. Det er nok til å gjøre dem om igjen på et annet kart.
 *
 * Nøklene kan ikke brukes: de er plassen i objektindeksen i én bestemt fil, og
 * karttegnerens fil har sin egen rekkefølge. Objektene finnes derfor igjen på
 * innholdet — symbol, type, dreining og punkter. Et objekt karttegneren ikke
 * har rørt, står likt i den nye fila. Har det blitt endret der også, er det en
 * konflikt, og endringen kan ikke legges inn av seg selv.
 *
 * Resultatet er et vanlig kartutkast på det nye kartet, som åpnes i
 * kartredigereren. Der kan det sees over før «Lag kartversjon».
 */

/** Én endring fra en tidligere kartversjon. */
export interface Kartendring {
  /** Bygget av innholdet, så samme endring fra to versjoner blir én. */
  id: string
  /** Kartversjonen endringen ble gjort i. */
  revId: string
  revN: number
  art: 'ny' | 'endret' | 'slettet'
  før?: Kartobjekt
  etter?: Kartobjekt
}

export type Flettestatus =
  /** Kan legges inn. */
  | { kind: 'klar' }
  /** Står allerede slik i det nye kartet: karttegneren har gjort det samme. */
  | { kind: 'finnes'; grunn: string }
  /** Kan ikke legges inn av seg selv. */
  | { kind: 'konflikt'; grunn: string }

/**
 * Under denne avstanden, i hundredels millimeter, er to punkter det samme.
 * OCAD lagrer hele hundredeler, så forskjellen er avrunding om noe.
 */
const TOLERANSE = 2

/** Om to objekter er det samme objektet, sett bort fra nøkkelen. */
export function likeObjekter(a: Kartobjekt, b: Kartobjekt): boolean {
  if (a.sym !== b.sym || a.type !== b.type || a.punkter.length !== b.punkter.length) return false
  if (a.ang !== b.ang) return false
  for (let i = 0; i < a.punkter.length; i++) {
    const p = a.punkter[i]!
    const q = b.punkter[i]!
    if (Math.abs(p.x - q.x) > TOLERANSE || Math.abs(p.y - q.y) > TOLERANSE) return false
    // Kontrollpunktene (kurvene) og hullene må stå på samme plass.
    if ((p.xf & 3) !== (q.xf & 3) || (p.yf & 2) !== (q.yf & 2)) return false
  }
  return true
}

const innhold = (o?: Kartobjekt) =>
  o ? JSON.stringify([o.sym, o.type, o.ang, o.punkter.map((p) => [p.x, p.y, p.xf, p.yf])]) : ''

/**
 * Kartversjonene som allerede er med i den som gjelder: den selv, versjonene
 * den bygger på, og dem den har fått endringer overført fra.
 */
export function medIKartet(revisjoner: MapRevision[], gjeldendeId: string): Set<string> {
  const påId = new Map(revisjoner.map((r) => [r.id, r]))
  const med = new Set<string>()
  const kø = [gjeldendeId]
  while (kø.length > 0) {
    const id = kø.pop()!
    if (med.has(id)) continue
    med.add(id)
    const r = påId.get(id)
    if (!r?.endringer) continue
    kø.push(r.endringer.basis, ...(r.endringer.overførtFra ?? []))
  }
  return med
}

/**
 * Om kartversjonen er laget i kartredigereren av `forfader`, i ett eller flere
 * ledd. Fila er da patchet, ikke bygget på nytt, så objektene har de samme
 * nøklene i begge (se ocadKartSkriv.ts).
 */
export function byggerPå(revisjoner: MapRevision[], id: string, forfader: string): boolean {
  const påId = new Map(revisjoner.map((r) => [r.id, r]))
  const sett = new Set<string>()
  let nå: string | undefined = id
  while (nå !== undefined && !sett.has(nå)) {
    if (nå === forfader) return true
    sett.add(nå)
    nå = påId.get(nå)?.endringer?.basis
  }
  return false
}

/**
 * Kartversjonene med endringer gjort i appen som ikke er med i kartet som
 * gjelder — de som kan flettes inn. Eldste først.
 */
export function kilderForFletting(revisjoner: MapRevision[], gjeldendeId: string): MapRevision[] {
  const med = medIKartet(revisjoner, gjeldendeId)
  return revisjoner
    .filter((r) => r.endringer && !med.has(r.id))
    .filter((r) => antallI(r) > 0)
    .sort((a, b) => a.n - b.n)
}

const antallI = (r: MapRevision) =>
  (r.endringer?.nye.length ?? 0) + (r.endringer?.endret.length ?? 0) + (r.endringer?.slettet.length ?? 0)

/**
 * Endringene i kartversjonene, i rekkefølgen de ble gjort. Samme endring i to
 * versjoner — fordi den alt er flettet én gang — tas med bare første gang.
 */
export function endringerFra(kilder: MapRevision[]): Kartendring[] {
  const sett = new Set<string>()
  const ut: Kartendring[] = []
  const legg = (r: MapRevision, art: Kartendring['art'], før?: Kartobjekt, etter?: Kartobjekt) => {
    const id = `${art}:${innhold(før)}>${innhold(etter)}`
    if (sett.has(id)) return
    sett.add(id)
    ut.push({ id, revId: r.id, revN: r.n, art, før, etter })
  }
  for (const r of [...kilder].sort((a, b) => a.n - b.n)) {
    const e = r.endringer
    if (!e) continue
    // Slettinger og endringer først: et nytt objekt kan ha tatt plassen til et
    // som ble slettet, og skal ikke forveksles med det.
    for (const o of e.slettet) legg(r, 'slettet', o)
    for (const { før, etter } of e.endret) legg(r, 'endret', før, etter)
    for (const o of e.nye) legg(r, 'ny', undefined, o)
  }
  return ut
}

export interface Fletting {
  status: Map<string, Flettestatus>
  /** Utkastet på det nye kartet, med de valgte endringene som kunne legges inn. */
  utkast: Kartutkast
  /** Hvor mange av de valgte som ble lagt inn. */
  lagtInn: number
}

/**
 * Legger de valgte endringene inn på kartet, én etter én.
 *
 * Statusen til hver endring regnes mot kartet slik det er med de valgte
 * endringene før den lagt inn. En endring som bygger på en tidligere — et
 * objekt som ble tegnet i én versjon og flyttet i den neste — finner da
 * objektet sitt, så lenge den tidligere er valgt.
 */
export function flett(
  endringer: Kartendring[],
  /** Objektene i det nye kartet. */
  objekter: Kartobjekt[],
  /** Symbolene det nye kartet har. */
  symboler: Set<number>,
  valgt: Set<string>,
  /** Utkastet som alt finnes på det nye kartet, om noe. */
  start: Kartutkast = TOMT_UTKAST,
): Fletting {
  let utkast = start
  const status = new Map<string, Flettestatus>()
  let lagtInn = 0

  /** Objektene slik kartet er nå, på symbol for raskere oppslag. */
  const påSymbol = new Map<number, Kartobjekt[]>()
  for (const o of objekter) {
    const liste = påSymbol.get(o.sym)
    if (liste) liste.push(o)
    else påSymbol.set(o.sym, [o])
  }
  const finn = (mønster: Kartobjekt): Kartobjekt | undefined => {
    const slettet = new Set(utkast.slettet)
    for (const o of påSymbol.get(mønster.sym) ?? []) {
      if (slettet.has(o.nøkkel)) continue
      const nå = utkast.endret[o.nøkkel] ?? o
      if (likeObjekter(nå, mønster)) return nå
    }
    for (const o of Object.values(utkast.endret)) {
      if (o.sym === mønster.sym && likeObjekter(o, mønster)) return o
    }
    return utkast.nye.find((o) => likeObjekter(o, mønster))
  }
  const manglerSymbol = (o: Kartobjekt) =>
    symboler.has(o.sym)
      ? null
      : `Symbolet ${Math.floor(o.sym / 1000)}.${o.sym % 1000} finnes ikke i det nye kartet.`

  for (const e of endringer) {
    const skal = valgt.has(e.id)
    if (e.art === 'ny') {
      const etter = e.etter!
      const mangler = manglerSymbol(etter)
      if (mangler) {
        status.set(e.id, { kind: 'konflikt', grunn: mangler })
      } else if (finn(etter)) {
        status.set(e.id, { kind: 'finnes', grunn: 'Står allerede i det nye kartet.' })
      } else {
        status.set(e.id, { kind: 'klar' })
        if (skal) {
          const { nøkkel: _, ...uten } = etter
          utkast = medNytt(utkast, uten).utkast
          lagtInn++
        }
      }
    } else if (e.art === 'endret') {
      const før = e.før!
      const etter = e.etter!
      const mangler = manglerSymbol(etter)
      const der = finn(før)
      if (finn(etter) && !der) {
        status.set(e.id, { kind: 'finnes', grunn: 'Er allerede endret slik i det nye kartet.' })
      } else if (mangler) {
        status.set(e.id, { kind: 'konflikt', grunn: mangler })
      } else if (!der) {
        status.set(e.id, {
          kind: 'konflikt',
          grunn:
            'Fant ikke objektet slik det var før. Karttegneren kan ha endret eller slettet det' +
            ', eller endringen bygger på en annen som ikke er valgt.',
        })
      } else {
        status.set(e.id, { kind: 'klar' })
        if (skal) {
          utkast = medEndret(utkast, { ...etter, nøkkel: der.nøkkel })
          lagtInn++
        }
      }
    } else {
      const der = finn(e.før!)
      if (!der) {
        status.set(e.id, {
          kind: 'finnes',
          grunn: 'Finnes ikke i det nye kartet: slettet allerede, eller endret av karttegneren.',
        })
      } else {
        status.set(e.id, { kind: 'klar' })
        if (skal) {
          utkast = utenObjekt(utkast, der.nøkkel)
          lagtInn++
        }
      }
    }
  }

  return { status, utkast, lagtInn }
}

/** Endringene som kan legges inn, som er det som er valgt fra start. */
export function forhåndsvalg(endringer: Kartendring[], objekter: Kartobjekt[], symboler: Set<number>) {
  const alle = new Set(endringer.map((e) => e.id))
  const { status } = flett(endringer, objekter, symboler, alle)
  return new Set(endringer.filter((e) => status.get(e.id)?.kind === 'klar').map((e) => e.id))
}

/**
 * Objektene og symbolene i en OCAD-fil, slik flettingen trenger dem: bare de
 * som er i bruk, uten tekst, og uten slettede eller skjulte. `alleTyper` tar
 * med tekst og rektangler også, som kan være flyttet eller slettet i et utkast.
 */
export async function lesKartobjekter(
  buffer: ArrayBuffer,
  { alleTyper = false }: { alleTyper?: boolean } = {},
): Promise<{
  objekter: Kartobjekt[]
  symboler: Set<number>
  navn: Map<number, string>
  /** Kartets målestokk, f.eks. 10000. */
  målestokk: number
  /**
   * Punktsymbolene som ikke kan dreies (uten «Rotatable» i OCAD). Vinkelen
   * som står på objektene deres, betyr ingenting.
   */
  faste: Set<number>
}> {
  const { lesOcadFil } = await import('./ocadLes')
  const ocad = (await lesOcadFil(buffer)) as unknown as {
    objects: {
      sym: number
      objType: number
      ang?: number
      coordinates: (number[] & { xFlags: number; yFlags: number })[]
      objIndex: { _index: number; status?: number }
    }[]
    symbols: { symNum: number; type: number; flags?: number; number?: string; description?: string }[]
    getCrs: () => { scale?: number }
  }
  const symboler = new Set<number>()
  const navn = new Map<number, string>()
  const faste = new Set<number>()
  for (const s of ocad.symbols) {
    if (s.type === 1 && ((s.flags ?? 1) & 1) === 0) faste.add(s.symNum)
    if (!alleTyper && (s.type < 1 || s.type > 3)) continue
    symboler.add(s.symNum)
    navn.set(s.symNum, `${s.number ?? `${Math.floor(s.symNum / 1000)}.${s.symNum % 1000}`} ${s.description ?? ''}`.trim())
  }
  const objekter = ocad.objects
    .filter(
      (o) =>
        (o.objIndex.status ?? 1) === 1 &&
        // Et negativt symbolnummer er et grafikkobjekt, som ikke kan redigeres.
        (alleTyper ? o.sym >= 0 : o.objType >= 1 && o.objType <= 3),
    )
    .map((o) => ({
      nøkkel: o.objIndex._index,
      sym: o.sym,
      type: o.objType,
      ang: o.ang ?? 0,
      punkter: o.coordinates.map((c) => ({ x: c[0]!, y: c[1]!, xf: c.xFlags, yf: c.yFlags })),
    }))
  return { objekter, symboler, navn, faste, målestokk: Number(ocad.getCrs().scale) || 10000 }
}
