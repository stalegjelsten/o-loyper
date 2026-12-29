/**
 * Modulene i et arrangement: de delene av appen brukeren har sagt at hen
 * trenger. De velges med + på startsida når et nytt løp lages
 * (`Modulvalg`), lagres på arrangementet (`StoredEvent.moduler`) og kan
 * endres under Oppsett (`ModulerDialog`).
 *
 * - `kart`: kartredigereren, sammenligning og endringer til karttegneren.
 *   Uten den viser Kart bare oversikten (kalibrering, kartopplysninger,
 *   arbeidsområde …), som alle trenger.
 * - `poster`: området Poster (utsetting og kontroll, laget, klokka).
 * - `løyper`: området Løyper (løypeleggingen).
 * - `spesialkart`: treningskartene i Utskrift (`lib/treningskart.ts`).
 *
 * Utskrift og Eksport står alltid. Et arrangement uten modulene (alle som er
 * laget før valget fantes, og alle som er hentet fra laget) har alt, slik
 * appen alltid har vært. Uten Poster og Løyper er det et kart uten løp
 * (`StoredEvent.kartprosjekt`).
 */
export type Modul = 'kart' | 'poster' | 'løyper' | 'spesialkart'

export const ALLE_MODULER: readonly Modul[] = ['kart', 'poster', 'løyper', 'spesialkart']

/**
 * Modulene som står valgt når et nytt løp lages. Spesialkart er til
 * teknikktrening og ikke noe de fleste løp trenger, så den legger man til selv.
 */
export const STANDARDMODULER: readonly Modul[] = ALLE_MODULER.filter((m) => m !== 'spesialkart')

export interface Modulinfo {
  id: Modul
  navn: string
  /** Hvem den passer for, i én setning. */
  passer: string
  /** Det den gir, i korte punkter. */
  kan: string[]
}

export const MODULER: readonly Modulinfo[] = [
  {
    id: 'kart',
    navn: 'Kartendringer',
    passer:
      'For deg som vil gjøre enkle endringer i kartet selv, eller melde dem inn til karttegneren.',
    kan: [
      'Rett småfeil rett i OCAD-kartet',
      'Send endringene til karttegneren som PDF med før og etter, og GPX',
      'Sammenlign to kartversjoner og se hva som er endret',
    ],
  },
  {
    id: 'poster',
    navn: 'Postutsetting og løypekontroll',
    passer: 'Passer for alle slags løp, også når løypene er lagt i Purple Pen eller OCAD.',
    kan: [
      'Hold oversikt over om hver post er sjekket, merket, satt ut eller hentet inn',
      'Samarbeid med postutsetterne og se hvor de er',
      'Endre postbeskrivelse, kode eller postplassering',
      'Bruk appen på mobiltelefonen eller Garmin-klokka',
    ],
  },
  {
    id: 'løyper',
    navn: 'Løypelegging',
    passer: 'Først og fremst for treningsløp og nærløp.',
    kan: [
      'Legg postene og løypene i appen, med knekk, kutting og klipp i ringer',
      'Postbeskrivelser, forbudte områder, drikkeposter og andre påtrykk',
      'Klasser i hver løype, holdt opp mot klasseplanen når det finnes en',
      'Kvalitetskontroll, og versjoner du kan gå tilbake til',
    ],
  },
  {
    id: 'spesialkart',
    navn: 'Spesialkart',
    passer: 'Treningskart til teknikktrening, på toppen av løypene.',
    kan: [
      'Kurvekart, og kart uten stier eller nordlinjer',
      'Golf, smultring, blinde strekk, korridor, mikro-O og linje-O',
      'Karthusk, og kart uten nord, runde eller speilvendte',
      'Forenklingskart med skrapepensel, og kartet i en form',
    ],
  },
]

/** Modulene som gjelder for arrangementet. */
export function moduleneTil(stored: { moduler?: Modul[] }): ReadonlySet<Modul> {
  return new Set(stored.moduler ?? ALLE_MODULER)
}

/** Om et utvalg moduler er et kart uten løp: uten Poster og uten Løyper. */
export function erBareKart(moduler: Iterable<Modul>): boolean {
  const m = new Set(moduler)
  return !m.has('poster') && !m.has('løyper')
}

/** Modulene i fast rekkefølge, uten dubletter. */
export function ordnet(moduler: Iterable<Modul>): Modul[] {
  const m = new Set(moduler)
  return ALLE_MODULER.filter((id) => m.has(id))
}

/**
 * Modulene fra serveren eller appen, eller en feil som sier hva som var
 * galt. `null` er at ingen har valgt: da gjelder alle. Brukes av serveren
 * (`PUT /api/events/:kode`), så fila har ingenting med seg fra resten av
 * appen.
 */
export function lesModuler(verdi: unknown): Modul[] | null {
  if (verdi === null) return null
  if (!Array.isArray(verdi)) throw new Error('Modulene må være en liste.')
  const ukjent = verdi.find((m) => !ALLE_MODULER.includes(m as Modul))
  if (ukjent !== undefined) throw new Error(`Ukjent modul: ${String(ukjent)}.`)
  // En tom liste ville skjult alt; den er det samme som ikke å ha valgt.
  return verdi.length === 0 ? null : ordnet(verdi as Modul[])
}

/** Om to utvalg er de samme modulene. Uten valg er alle. */
export function sammeModuler(
  a: readonly Modul[] | null | undefined,
  b: readonly Modul[] | null | undefined,
): boolean {
  return ordnet(a ?? ALLE_MODULER).join() === ordnet(b ?? ALLE_MODULER).join()
}
