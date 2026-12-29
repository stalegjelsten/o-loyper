import { likeObjekter } from './kartfletting'
import { kartforskjell } from './kartforskjell'
import { objektpost } from './kartutkastdeling'
import {
  FLATEOBJEKT,
  TOMT_UTKAST,
  boksRundt,
  medEndret,
  medNytt,
  utenObjekt,
  type Kartobjekt,
  type Kartretting,
  type Kartutkast,
  type Utkastkonflikt,
} from './kartobjekt'

/**
 * Flytter et kartutkast fra kartversjonen det ble laget på, til en ny.
 *
 * Utkastet er forskjellen fra én bestemt kartfil: et endret objekt står på
 * plassen det har i objektindeksen der. Lager en annen i laget en kartversjon,
 * eller kommer det et nytt kart fra karttegneren, bygger utkastet på en fil som
 * ikke er i bruk lenger. Her finnes hvert objekt igjen i den nye fila, og
 * endringen legges på det der.
 *
 * Er objektet også endret i den nye fila, er det ingen av de to som er riktig
 * av seg selv. Endringen blir da en konflikt i utkastet (`Kartutkast.konflikter`),
 * med begge utgavene, og brukeren velger i kartredigereren (`medKonfliktvalg`).
 * Ingenting faller bort uten at det sies fra.
 *
 * Er den nye versjonen laget i appen av den gamle (`sammeRekke`, se `byggerPå`),
 * har objektene de samme nøklene i begge, og det er nøklene som gjelder. Ellers
 * finnes de igjen på innholdet, og det endrede på likheten, som i «Sammenlign
 * kart» (`kartforskjell`).
 */

export interface Flytting {
  utkast: Kartutkast
  /** Endringene som er lagt inn på den nye versjonen. */
  medfulgt: number
  /** Endringene som alt sto i den nye versjonen, og derfor ikke trengs. */
  finnes: number
  /**
   * Hvor postene i utkastet kom fra (`objektpost` og `k:` i
   * kartutkastdeling.ts): den nye posten → den gamle. Synken av det felles
   * utkastet trenger å vite hva som var brukerens eget.
   */
  fra: [ny: string, gammel: string][]
}

/** Hvor objektet er i den nye fila. */
type Funn =
  /** Urørt: det kan endres. */
  | { kind: 'likt'; objekt: Kartobjekt }
  /** Der, men endret av noen andre. */
  | { kind: 'endret'; objekt: Kartobjekt }
  | { kind: 'borte' }

/** Så langt fra hverandre kan et objekt på samme plass i to filer stå, i hundredels mm. */
const NÆR = 500

function erNær(a: Kartobjekt, b: Kartobjekt): boolean {
  if (a.type !== b.type || a.punkter.length === 0 || b.punkter.length === 0) return false
  const p = boksRundt(a.punkter)
  const q = boksRundt(b.punkter)
  return (
    p.minX - NÆR <= q.maxX &&
    q.minX - NÆR <= p.maxX &&
    p.minY - NÆR <= q.maxY &&
    q.minY - NÆR <= p.maxY
  )
}

/** Letingen i den nye fila etter objekter fra den gamle. */
function leter(gammelt: Kartobjekt[], nytt: Kartobjekt[], sammeRekke: boolean) {
  const påNøkkel = new Map(nytt.map((o) => [o.nøkkel, o]))
  /** Objektene i den nye fila som alt er kjent igjen, så to like steiner ikke blir samme stein. */
  const brukt = new Set<number>()
  let påSymbol: Map<number, Kartobjekt[]> | null = null
  let endret: Map<number, Kartobjekt> | null = null

  const medInnhold = (o: Kartobjekt): Kartobjekt | undefined => {
    if (!påSymbol) {
      påSymbol = new Map()
      for (const n of nytt) {
        const liste = påSymbol.get(n.sym)
        if (liste) liste.push(n)
        else påSymbol.set(n.sym, [n])
      }
    }
    return påSymbol.get(o.sym)?.find((n) => !brukt.has(n.nøkkel) && likeObjekter(n, o))
  }

  const finn = (o: Kartobjekt): Funn => {
    const sammePlass = påNøkkel.get(o.nøkkel)
    if (sammePlass && !brukt.has(o.nøkkel) && likeObjekter(sammePlass, o)) {
      return { kind: 'likt', objekt: sammePlass }
    }
    if (sammeRekke) {
      return sammePlass ? { kind: 'endret', objekt: sammePlass } : { kind: 'borte' }
    }
    const likt = medInnhold(o)
    if (likt) return { kind: 'likt', objekt: likt }
    // Hele sammenligningen regnes bare når noe ikke er funnet igjen.
    endret ??= new Map(
      kartforskjell(gammelt, nytt).flatMap((f) =>
        f.art === 'endret' && f.før && f.etter ? [[f.før.nøkkel, f.etter] as const] : [],
      ),
    )
    const motpart = endret.get(o.nøkkel)
    if (motpart) return { kind: 'endret', objekt: motpart }
    // Det sammenligningen regner som uendret (en annen mønstervinkel i en
    // flate), står likevel ikke likt.
    if (sammePlass && sammePlass.sym === o.sym && erNær(o, sammePlass)) {
      return { kind: 'endret', objekt: sammePlass }
    }
    return { kind: 'borte' }
  }

  return {
    finn: (o: Kartobjekt): Funn => {
      const funn = finn(o)
      if (funn.kind !== 'borte') brukt.add(funn.objekt.nøkkel)
      return funn
    },
    /** Om noe helt likt alt står i den nye fila. */
    står: (o: Kartobjekt) => medInnhold(o) !== undefined,
  }
}

export function flyttUtkast(
  utkast: Kartutkast,
  valg: {
    /** Objektene i kartfila utkastet ble laget på. */
    gammelt: Kartobjekt[]
    /** Objektene i kartfila det skal over på. */
    nytt: Kartobjekt[]
    /** Symbolene den nye fila har. */
    symboler: Set<number>
    /** Om den nye versjonen er laget i appen av den gamle, se `byggerPå`. */
    sammeRekke: boolean
    /** Utkastet som alt ligger på den nye versjonen, om noe. */
    start?: Kartutkast
    /**
     * Navnet på den gamle versjonen, til id-ene på konfliktene. Alle som har det
     * samme felles utkastet, flytter det hver for seg, og må få de samme id-ene.
     */
    navn?: string
  },
): Flytting {
  const start = valg.start ?? TOMT_UTKAST
  const fraGammelt = new Map(valg.gammelt.map((o) => [o.nøkkel, o]))
  const { finn, står } = leter(valg.gammelt, valg.nytt, valg.sammeRekke)
  const rettingFor = new Map((utkast.rettinger ?? []).flatMap((r) => r.nøkler.map((n) => [n, r.id])))

  let ut = start
  let medfulgt = 0
  let finnes = 0
  const konflikter: Utkastkonflikt[] = []
  /** Hvor objektene havnet. */
  const nyNøkkel = new Map<number, number>()
  const fra: Flytting['fra'] = []

  const konflikt = (
    k: Omit<Utkastkonflikt, 'id' | 'retting'>,
    gammel: number,
    retting?: string,
  ) => {
    const id = `${valg.navn ?? 'flyttet'}/${gammel}`
    const nøkkel = k.nøkkel ?? k.deres?.nøkkel
    fra.push([`k:${id}`, objektpost(gammel)])
    konflikter.push({
      id,
      ...k,
      ...(nøkkel !== undefined ? { nøkkel } : {}),
      ...(retting ? { retting } : {}),
    })
  }
  const mangler = (o: Kartobjekt) => !valg.symboler.has(o.sym)
  /** Det brukeren alt har gjort med objektet i utkastet på den nye versjonen. */
  const alt = (nøkkel: number): 'slettet' | Kartobjekt | undefined =>
    start.slettet.includes(nøkkel) ? 'slettet' : start.endret[nøkkel]

  for (const nøkkel of utkast.slettet) {
    const før = fraGammelt.get(nøkkel)
    const funn: Funn = før ? finn(før) : { kind: 'borte' }
    if (!før || funn.kind === 'borte') {
      finnes++
      continue
    }
    const der = alt(funn.objekt.nøkkel)
    if (der === 'slettet') finnes++
    else if (der) konflikt({ art: 'slettet', grunn: 'egen', før, deres: der }, nøkkel, rettingFor.get(nøkkel))
    else if (funn.kind === 'endret') {
      konflikt({ art: 'slettet', grunn: 'endret', før, deres: funn.objekt }, nøkkel, rettingFor.get(nøkkel))
    } else {
      ut = utenObjekt(ut, funn.objekt.nøkkel)
      nyNøkkel.set(nøkkel, funn.objekt.nøkkel)
      medfulgt++
    }
  }

  for (const min of Object.values(utkast.endret)) {
    const nøkkel = min.nøkkel
    const retting = rettingFor.get(nøkkel)
    const før = fraGammelt.get(nøkkel)
    const funn: Funn = før ? finn(før) : { kind: 'borte' }
    if (funn.kind === 'borte') {
      if (står(min)) finnes++
      else konflikt({ art: 'endret', grunn: 'slettet', ...(før ? { før } : {}), min }, nøkkel, retting)
      continue
    }
    const der = alt(funn.objekt.nøkkel)
    if (likeObjekter(funn.objekt, min) && !der) finnes++
    else if (der && der !== 'slettet' && likeObjekter(der, min)) finnes++
    else if (der) {
      konflikt({ art: 'endret', grunn: 'egen', før, min, ...(der === 'slettet' ? {} : { deres: der }), nøkkel: funn.objekt.nøkkel }, nøkkel, retting)
    } else if (funn.kind === 'endret') {
      konflikt({ art: 'endret', grunn: 'endret', før, min, deres: funn.objekt }, nøkkel, retting)
    } else if (mangler(min)) {
      konflikt({ art: 'endret', grunn: 'symbol', før, min, deres: funn.objekt }, nøkkel, retting)
    } else {
      ut = medEndret(ut, { ...min, nøkkel: funn.objekt.nøkkel })
      nyNøkkel.set(nøkkel, funn.objekt.nøkkel)
      medfulgt++
    }
  }

  for (const min of utkast.nye) {
    const retting = rettingFor.get(min.nøkkel)
    if (står(min) || start.nye.some((o) => likeObjekter(o, min))) {
      finnes++
    } else if (mangler(min)) {
      konflikt({ art: 'ny', grunn: 'symbol', min }, min.nøkkel, retting)
    } else {
      // Et nytt objekt beholder nøkkelen: den er tilfeldig, og den samme hos alle.
      const { nøkkel, ...uten } = min
      ut = medNytt(ut, uten, nøkkel).utkast
      nyNøkkel.set(nøkkel, nøkkel)
      medfulgt++
    }
  }

  // Konfliktene som ikke var avgjort før flyttingen, følger det de sto mot.
  for (const k of utkast.konflikter ?? []) {
    if (k.min && står(k.min)) continue
    const { deres: gammel, id, nøkkel: _nøkkel, ...resten } = k
    const funn: Funn = gammel ? finn(gammel) : { kind: 'borte' }
    if (k.art === 'slettet' && funn.kind === 'borte') continue
    const symbol = k.min && mangler(k.min)
    if (k.art === 'ny' && !symbol) {
      const { nøkkel, ...uten } = k.min!
      ut = medNytt(ut, uten, nøkkel < 0 ? nøkkel : undefined).utkast
      medfulgt++
      continue
    }
    fra.push([`k:${id}`, `k:${id}`])
    konflikter.push({
      id,
      ...resten,
      grunn: symbol ? 'symbol' : funn.kind === 'borte' ? 'slettet' : k.grunn === 'egen' ? 'egen' : 'endret',
      ...(funn.kind === 'borte' ? {} : { deres: funn.objekt, nøkkel: funn.objekt.nøkkel }),
    })
  }

  const venter = new Set(konflikter.map((k) => k.retting))
  const rettinger: Kartretting[] = [
    ...(start.rettinger ?? []),
    ...(utkast.rettinger ?? [])
      .map((r) => ({
        ...r,
        nøkler: r.nøkler.flatMap((n) => {
          const ny = nyNøkkel.get(n)
          return ny === undefined ? [] : [ny]
        }),
      }))
      .filter((r) => r.nøkler.length > 0 || venter.has(r.id)),
  ]
  const overførtFra = [...new Set([...(start.overførtFra ?? []), ...(utkast.overførtFra ?? [])])]
  const alleKonflikter = [...(start.konflikter ?? []), ...konflikter]

  return {
    utkast: {
      nye: ut.nye,
      endret: ut.endret,
      slettet: ut.slettet,
      ...(overførtFra.length > 0 ? { overførtFra } : {}),
      ...(rettinger.length > 0 ? { rettinger } : {}),
      ...(alleKonflikter.length > 0 ? { konflikter: alleKonflikter } : {}),
    },
    medfulgt,
    finnes,
    fra: [
      ...fra,
      ...[...nyNøkkel].map(([gammel, ny]): [string, string] => [objektpost(ny), objektpost(gammel)]),
      ...rettinger.map((r): [string, string] => [`r:${r.id}`, `r:${r.id}`]),
      ...overførtFra.map((rev): [string, string] => [`f:${rev}`, `f:${rev}`]),
    ],
  }
}

/**
 * Om brukerens utgave kan brukes. Ikke når symbolet mangler i kartet, og ikke
 * for en tekst som er borte: utkastet har bare plassen til den, ikke ordene.
 */
export function kanBrukeMin(k: Utkastkonflikt): boolean {
  if (k.grunn === 'symbol') return false
  return k.art === 'slettet' || k.nøkkel !== undefined || (k.min?.type ?? 0) <= FLATEOBJEKT
}

/** Avgjør konflikten: brukerens utgave legges inn, eller den i kartversjonen står. */
export function medKonfliktvalg(u: Kartutkast, id: string, valg: 'min' | 'deres'): Kartutkast {
  const k = u.konflikter?.find((x) => x.id === id)
  if (!k) return u
  const { konflikter, ...resten } = u
  const igjen = konflikter!.filter((x) => x.id !== id)
  let ut: Kartutkast = igjen.length > 0 ? { ...resten, konflikter: igjen } : resten
  if (valg === 'deres' || !kanBrukeMin(k)) return ut

  let nøkkel: number
  if (k.art === 'slettet') {
    if (k.nøkkel === undefined) return ut
    nøkkel = k.nøkkel
    ut = utenObjekt(ut, nøkkel)
  } else if (k.nøkkel !== undefined && (k.nøkkel >= 0 || ut.nye.some((o) => o.nøkkel === k.nøkkel))) {
    nøkkel = k.nøkkel
    ut = medEndret({ ...ut, slettet: ut.slettet.filter((n) => n !== nøkkel) }, { ...k.min!, nøkkel })
  } else {
    const { nøkkel: _, ...uten } = k.min!
    const lagt = medNytt(ut, uten)
    ut = lagt.utkast
    nøkkel = lagt.nøkkel
  }
  if (!k.retting || !ut.rettinger) return ut
  return {
    ...ut,
    rettinger: ut.rettinger.map((r) =>
      r.id === k.retting && !r.nøkler.includes(nøkkel) ? { ...r, nøkler: [...r.nøkler, nøkkel] } : r,
    ),
  }
}
