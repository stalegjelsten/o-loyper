/**
 * Opplysninger om bakgrunnskartet
 * --------------------------------
 * Et orienteringskart har en kolofon: hva kartet heter, når det ble tegnet og
 * sist revidert, ekvidistansen og hvem som eier det. Ingenting av dette står
 * på en måte appen kan lese ut av OCAD-fila, så brukeren skriver det inn, og
 * det trykkes på arket gjennom plassholdere i kartoppsettet.
 *
 * Alt er fritekst. Et revisjonsår kan like gjerne være «2019/2023», og
 * ekvidistansen «2,5» — appen har ingen grunn til å nekte noe av det.
 *
 * Et kart er ofte laget i flere omganger, av flere folk: konstruert av én,
 * synfart av to, rentegnet av en tredje og revidert år senere. Det står som
 * en liste med linjer (`arbeid`), som på større løp trykkes på arket når
 * `arbeidPåArket` er på — se `kartarbeidTekst`.
 */
export interface Kartinfo {
  /** Kartets navn: «Grimevann». */
  navn?: string
  /** Året kartet ble utgitt. */
  utgitt?: string
  /** Året (eller årene) kartet sist ble revidert. */
  revidert?: string
  /** Ekvidistansen i meter, med eller uten «m». */
  ekvidistanse?: string
  /** Klubben eller den som eier kartet. */
  karteier?: string
  /** Hvem som har laget kartet, og når: én linje per omgang. */
  arbeid?: Kartarbeid[]
  /** Linjene i `arbeid` trykkes i kolofonen (`$(MapBlock)`) på arket. */
  arbeidPåArket?: boolean
  /**
   * Kartet er godkjent av kretsen. Først da kan godkjenningsmerket legges ut
   * på arket (`lib/godkjenningsmerke.ts`), og det faller bort om det tas av.
   */
  godkjent?: boolean
  /** Hvem som har godkjent kartet: «Heimby o-krets». */
  godkjentAv?: string
  /** Året (eller datoen) kartet ble godkjent, slik det står på merket: «2020», «04/11». */
  godkjentÅr?: string
}

/** Slagene arbeid på et kart, i den rekkefølgen de trykkes. */
export const KARTARBEID = ['konstruksjon', 'synfaring', 'rentegning', 'revisjon'] as const
export type Kartarbeidstype = (typeof KARTARBEID)[number]

export const KARTARBEID_NAVN: Record<Kartarbeidstype, string> = {
  konstruksjon: 'Konstruksjon',
  synfaring: 'Synfaring',
  rentegning: 'Rentegning',
  revisjon: 'Revisjon',
}

/** Én omgang med arbeid på kartet: «Synfaring, Ola Nordmann, 2019». */
export interface Kartarbeid {
  type: Kartarbeidstype
  /** Den eller de som gjorde det: «Ola Nordmann», «Ola og Kari Nordmann». */
  person?: string
  /** Året, eller årene: «2019», «2019–2020». */
  år?: string
}

const FELT = ['navn', 'utgitt', 'revidert', 'ekvidistanse', 'karteier', 'godkjentAv', 'godkjentÅr'] as const

function erKartarbeidstype(x: unknown): x is Kartarbeidstype {
  return typeof x === 'string' && (KARTARBEID as readonly string[]).includes(x)
}

/** Trimmer linjene og tar bort dem uten person og år. */
function rensArbeid(arbeid: Kartarbeid[] | undefined): Kartarbeid[] {
  const ut: Kartarbeid[] = []
  for (const a of arbeid ?? []) {
    if (!a || !erKartarbeidstype(a.type)) continue
    const person = typeof a.person === 'string' ? a.person.trim() : ''
    const år = typeof a.år === 'string' ? a.år.trim() : ''
    if (!person && !år) continue
    ut.push({ type: a.type, ...(person ? { person } : {}), ...(år ? { år } : {}) })
  }
  return ut
}

/** Trimmer feltene og tar bort de tomme. Er ingenting igjen, blir det `null`. */
export function rensKartinfo(info: Kartinfo | null | undefined): Kartinfo | null {
  if (!info) return null
  const ut: Kartinfo = {}
  for (const felt of FELT) {
    const verdi = typeof info[felt] === 'string' ? info[felt]!.trim() : ''
    if (verdi) ut[felt] = verdi
  }
  const arbeid = rensArbeid(info.arbeid)
  if (arbeid.length > 0) {
    ut.arbeid = arbeid
    if (info.arbeidPåArket) ut.arbeidPåArket = true
  }
  if (info.godkjent) ut.godkjent = true
  return Object.keys(ut).length > 0 ? ut : null
}

/**
 * Arbeidet på kartet, ett slag per linje, i fast rekkefølge:
 *
 *     Konstruksjon: Per Hansen (2015)
 *     Synfaring: Ola Nordmann (2019, 2023), Kari Hansen (2023)
 *     Rentegning: Ola Nordmann
 *
 * Samme person flere ganger under samme slag får årene samlet.
 */
export function kartarbeidLinjer(info: Kartinfo | null | undefined): string[] {
  const arbeid = rensArbeid(info?.arbeid)
  const linjer: string[] = []
  for (const type of KARTARBEID) {
    const folk: { person: string; år: string[] }[] = []
    for (const a of arbeid) {
      if (a.type !== type) continue
      const person = a.person ?? ''
      const finnes = folk.find((f) => f.person === person)
      if (finnes) {
        if (a.år && !finnes.år.includes(a.år)) finnes.år.push(a.år)
      } else folk.push({ person, år: a.år ? [a.år] : [] })
    }
    if (folk.length === 0) continue
    const deler = folk.map((f) => {
      const år = f.år.join(', ')
      if (!f.person) return år
      return år ? `${f.person} (${år})` : f.person
    })
    linjer.push(`${KARTARBEID_NAVN[type]}: ${deler.join(', ')}`)
  }
  return linjer
}

/** `kartarbeidLinjer` som én tekst, med linjeskift mellom slagene. */
export function kartarbeidTekst(info: Kartinfo | null | undefined): string {
  return kartarbeidLinjer(info).join('\n')
}

/** «5» blir «5 m», og «2.5» blir «2,5 m». Står enheten der alt, blir den stående. */
export function ekvidistanseTekst(verdi: string | undefined): string {
  const v = (verdi ?? '').trim()
  if (!v) return ''
  if (/^\d+([.,]\d+)?$/.test(v)) return `${v.replace('.', ',')} m`
  return v
}

/** «Utgitt 2019, revidert 2024», eller den delen som finnes. */
export function årTekst(info: Kartinfo | null | undefined): string {
  const utgitt = info?.utgitt?.trim()
  const revidert = info?.revidert?.trim()
  if (utgitt && revidert) return `Utgitt ${utgitt}, revidert ${revidert}`
  if (utgitt) return `Utgitt ${utgitt}`
  if (revidert) return `Revidert ${revidert}`
  return ''
}

/**
 * Hele kolofonen på én linje:
 * «Grimevann · Utgitt 2019, revidert 2024 · Ekvidistanse 5 m · Karteier: Heimby OK».
 * Det som ikke er fylt inn, faller bort sammen med skilletegnet sitt.
 */
export function kartinfoLinje(info: Kartinfo | null | undefined): string {
  const ekv = ekvidistanseTekst(info?.ekvidistanse)
  const eier = info?.karteier?.trim()
  return [
    info?.navn?.trim(),
    årTekst(info),
    ekv ? `Ekvidistanse ${ekv}` : '',
    eier ? `Karteier: ${eier}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Året og eieren i én setning, slik det står på et kart: «Utgitt 2018 av
 * Heimby OK», med «, revidert 2024» etter når kartet er revidert. Uten
 * utgivelsesår blir det «Revidert 2024 · Karteier: …», eller bare eieren.
 */
export function utgittAvTekst(info: Kartinfo | null | undefined): string {
  const utgitt = info?.utgitt?.trim()
  const revidert = info?.revidert?.trim()
  const eier = info?.karteier?.trim()
  if (utgitt) {
    return `Utgitt ${utgitt}${eier ? ` av ${eier}` : ''}${revidert ? `, revidert ${revidert}` : ''}`
  }
  return [revidert ? `Revidert ${revidert}` : '', eier ? `Karteier: ${eier}` : ''].filter(Boolean).join(' · ')
}

/**
 * Kolofonen over flere linjer, med målestokken arket trykkes i:
 *
 *     Grimevann
 *     Målestokk 1:10 000 · Ekvidistanse 5 m
 *     Utgitt 2019 av Heimby OK, revidert 2024
 *
 * Linjer det ikke er noe å si på, faller bort, så det aldri blir hull i feltet.
 */
export function kartinfoBlokk(info: Kartinfo | null | undefined, målestokk?: string): string {
  const ekv = ekvidistanseTekst(info?.ekvidistanse)
  return [
    info?.navn?.trim(),
    [målestokk ? `Målestokk ${målestokk}` : '', ekv ? `Ekvidistanse ${ekv}` : ''].filter(Boolean).join(' · '),
    utgittAvTekst(info),
    ...(info?.arbeidPåArket ? kartarbeidLinjer(info) : []),
  ]
    .filter(Boolean)
    .join('\n')
}

/** «1:10 000 · Ekv. 5 m», kort nok til et felt i toppen av arket. */
export function kartmålLinje(info: Kartinfo | null | undefined, målestokk: string): string {
  const ekv = ekvidistanseTekst(info?.ekvidistanse)
  return ekv ? `${målestokk} · Ekv. ${ekv}` : målestokk
}

/**
 * Kolofonen til en smal stripe nederst på arket: hvem som har gitt ut kartet og
 * når på én linje, og hvem som har laget det på en til når det er valgt for
 * arket. Kartnavnet er ikke med: det står i toppen (`$(MapName)`). Målestokken når det ikke er noe annet å si.
 */
export function kartinfoFot(info: Kartinfo | null | undefined, målestokk: string): string {
  return (
    [
      utgittAvTekst(info),
      info?.arbeidPåArket ? kartarbeidLinjer(info).join(' · ') : '',
    ]
      .filter(Boolean)
      .join('\n') || `Målestokk ${målestokk}`
  )
}

/**
 * «Godkjent av Heimby o-krets 2020», eller den delen som finnes. Tom når kartet
 * ikke er merket som godkjent — det er det godkjenningsmerket ser etter.
 */
export function godkjenningTekst(info: Kartinfo | null | undefined): string {
  if (!info?.godkjent) return ''
  const av = info.godkjentAv?.trim()
  const år = info.godkjentÅr?.trim()
  return ['Godkjent', av ? `av ${av}` : '', år].filter(Boolean).join(' ')
}

/** Verdiene plassholderne for kartet får, se `erstattTekstmakroer`. */
export function kartinfoMakroer(info: Kartinfo | null | undefined): Record<string, string> {
  return {
    MapName: info?.navn?.trim() ?? '',
    MapPublished: info?.utgitt?.trim() ?? '',
    MapRevised: info?.revidert?.trim() ?? '',
    MapContourInterval: ekvidistanseTekst(info?.ekvidistanse),
    MapOwner: info?.karteier?.trim() ?? '',
    MapInfo: kartinfoLinje(info),
    MapCredits: kartarbeidTekst(info),
    MapApproved: godkjenningTekst(info),
    MapApprovedYear: info?.godkjent ? (info.godkjentÅr?.trim() ?? '') : '',
  }
}

/** Ingen av feltene trenger mer; lengre er tull eller noe som ikke hører hjemme her. */
const MAKS_LENGDE = 200
/** Flere omganger enn dette har ingen kart. */
const MAKS_ARBEID = 50

/**
 * Leser kartopplysninger som har kommet over nettet eller fra lageret.
 *
 * Kaster når formen er gal — et felt som ikke er tekst, eller absurd langt —
 * framfor å ta vare på det som ser riktig ut: serveren skal svare 400, ikke
 * lagre halve beskjeden. Tomt blir `null`, se `rensKartinfo`.
 */
export function lesKartinfo(verdi: unknown): Kartinfo | null {
  if (verdi === null || verdi === undefined) return null
  if (typeof verdi !== 'object' || Array.isArray(verdi)) {
    throw new Error('Kartopplysningene må være et objekt.')
  }
  const v = verdi as Record<string, unknown>
  const ut: Kartinfo = {}
  for (const felt of FELT) {
    const x = v[felt]
    if (x === undefined || x === null) continue
    if (typeof x !== 'string') throw new Error(`Kartopplysningen «${felt}» må være tekst.`)
    if (x.length > MAKS_LENGDE) throw new Error(`Kartopplysningen «${felt}» er for lang.`)
    ut[felt] = x
  }
  if (v.arbeid !== undefined && v.arbeid !== null) {
    if (!Array.isArray(v.arbeid)) throw new Error('Arbeidet på kartet må være en liste.')
    if (v.arbeid.length > MAKS_ARBEID) throw new Error('Det er for mange linjer med arbeid på kartet.')
    ut.arbeid = v.arbeid.map((a: unknown) => {
      if (!a || typeof a !== 'object' || Array.isArray(a)) {
        throw new Error('En linje med arbeid på kartet må være et objekt.')
      }
      const l = a as Record<string, unknown>
      if (!erKartarbeidstype(l.type)) throw new Error('Ukjent slag arbeid på kartet.')
      const linje: Kartarbeid = { type: l.type }
      for (const felt of ['person', 'år'] as const) {
        const x = l[felt]
        if (x === undefined || x === null) continue
        if (typeof x !== 'string') throw new Error(`«${felt}» i arbeidet på kartet må være tekst.`)
        if (x.length > MAKS_LENGDE) throw new Error(`«${felt}» i arbeidet på kartet er for lang.`)
        linje[felt] = x
      }
      return linje
    })
  }
  if (v.godkjent !== undefined && v.godkjent !== null) {
    if (typeof v.godkjent !== 'boolean') throw new Error('«godkjent» må være sann eller usann.')
    ut.godkjent = v.godkjent
  }
  if (v.arbeidPåArket !== undefined && v.arbeidPåArket !== null) {
    if (typeof v.arbeidPåArket !== 'boolean') throw new Error('«arbeidPåArket» må være sann eller usann.')
    ut.arbeidPåArket = v.arbeidPåArket
  }
  return rensKartinfo(ut)
}

/** Om to sett med kartopplysninger sier det samme, når tomme felt ikke regnes. */
export function sammeKartinfo(a: Kartinfo | null | undefined, b: Kartinfo | null | undefined): boolean {
  const x = rensKartinfo(a)
  const y = rensKartinfo(b)
  return (
    FELT.every((f) => (x?.[f] ?? '') === (y?.[f] ?? '')) &&
    JSON.stringify(x?.arbeid ?? []) === JSON.stringify(y?.arbeid ?? []) &&
    !!x?.arbeidPåArket === !!y?.arbeidPåArket &&
    !!x?.godkjent === !!y?.godkjent
  )
}

/**
 * Kartopplysningene uten det som hører til løpet og ikke til kartet: om
 * arbeidet trykkes på arket (`arbeidPåArket`). Kartarkivet tar vare på dem
 * slik, og hvert løp som lages av kartet, velger selv.
 */
export function utenArkvalg(info: Kartinfo | null | undefined): Kartinfo | null {
  if (!info) return null
  const { arbeidPåArket: _arket, ...resten } = info
  return resten
}
