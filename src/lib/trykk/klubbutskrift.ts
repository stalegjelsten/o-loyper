/**
 * Klubbens utskriftsinnstillinger (`Klubbprofil.utskrift`) tatt i bruk på et
 * arrangement.
 *
 * Normen sier at et skogskart i 1:10 000 eller 1:7 500 er en ren
 * forstørrelse av 1:15 000-kartet: ringene, høydekurvene og stupene blir
 * like mye større som resten. Mange klubber vil ha det annerledes — ringene
 * i samme millimeter som i 1:15 000, og kurver og stup forstørret mindre
 * enn resten — og legger det i profilen. Oppsettveiviseren tilbyr dem for en
 * trening eller et nærløp (steget «Løpet», lib/lopstype.ts), ved
 * siden av normen.
 *
 * Et valg blir vanlige utskriftsinnstillinger på arrangementet
 * (`Utskriftsinnstilling` i `utgaver.ts`, med id-en `klubbinnstillingId`),
 * tatt i bruk for alle løypene, og kartpåtrykket det har, skrives på
 * arrangementet. Norges forslag til ISOM 2030 avhenger av symbolene i
 * kartet, og regnes av dem når valget tas i bruk (`isom2030Norge`).
 */
import type { Klubbutskrift, Strekgruppe } from '../klubbprofilformat'
import { løypefargenavn } from '../loypefarge'
import type { Lilla } from './loypeTegner'
import { isom2030Norge, rensSymboljustering, symbolskala, type Kartsymbol } from './symboljustering'
import { STANDARDGRUPPER, STREKGRUPPER } from './strektynning'
import { ISOM2030_NORGE } from './symboljustering'
import { målestokkTekst, normmål, postringYtreMm } from '../kartnorm'
import { ledigInnstillingsnavn, trykkFra, type Utskriftsinnstilling, type Utskriftsutgaver } from './utgaver'
import type { Profilpaatrykk } from './utskriftsprofil'
import type { Trykkvalg } from './utskriftsvalg'

/** Id-en innstillingene fra klubbprofilen får på arrangementet. */
export function klubbinnstillingId(navn: string): string {
  const slug = navn
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^a-z0-9æøå]+/g, '-')
    .replace(/^-|-$/g, '')
  return `klubb-${slug || 'utskrift'}`
}

/** Kartpåtrykket klubbens innstillinger gir. */
export function klubbpaatrykk(k: Klubbutskrift): Profilpaatrykk {
  return {
    felles: {
      modus: k.modus,
      ...(k.størrelser ? { størrelser: k.størrelser } : {}),
      ...(k.strekluft !== undefined ? { strekluft: k.strekluft } : {}),
      ...(k.nummeromriss !== undefined ? { nummeromriss: k.nummeromriss } : {}),
    },
  }
}

/**
 * Trykket klubbens innstillinger gir. `symboler` er symbolene i kartet
 * (tom for et bildekart); `lilla` gjelder når innstillingene ikke sier noe.
 */
export function klubbtrykk(k: Klubbutskrift, symboler: readonly Kartsymbol[], lilla: Lilla): Trykkvalg {
  const justering = k.isom2030Norge ? rensSymboljustering(isom2030Norge(symboler, symbolskala(symboler))) : undefined
  return {
    lilla: k.lilla ?? lilla,
    ...(k.løypefarge ? { løypefarge: k.løypefarge } : {}),
    strek: k.strek,
    grupper: [...k.grupper],
    ...(k.perGruppe ? { perGruppe: { ...k.perGruppe } } : {}),
    ...(justering ? { symboler: justering } : {}),
  }
}

/**
 * Utgavene og innstillingene med klubbens innstillinger lagt inn (eller
 * oppdatert, når de alt er der) og tatt i bruk for alle løypene.
 */
export function medKlubbutskrift(
  alle: Utskriftsutgaver,
  k: Klubbutskrift,
  symboler: readonly Kartsymbol[],
  lilla: Lilla,
): Utskriftsutgaver {
  const id = klubbinnstillingId(k.navn)
  const trykk = trykkFra(klubbtrykk(k, symboler, alle.trykk?.lilla ?? lilla))
  const andre = alle.innstillinger.filter((i) => i.id !== id)
  const innstilling: Utskriftsinnstilling = {
    ...trykk,
    id,
    navn: ledigInnstillingsnavn(k.navn, andre),
    paatrykk: klubbpaatrykk(k),
  }
  const før = alle.innstillinger.findIndex((i) => i.id === id)
  const innstillinger =
    før < 0 ? [...alle.innstillinger, innstilling] : alle.innstillinger.map((i) => (i.id === id ? innstilling : i))
  return { ...alle, innstillinger, aktiv: id, trykk }
}

/** Kartpåtrykket etter normen: ringene forstørres med kartet. */
export const NORMPAATRYKK: Profilpaatrykk = { felles: { modus: 'forstørret' } }

/**
 * Utgavene og innstillingene med trykket etter normen for alle løypene: ren
 * forstørrelse og kartfilas symboler. Lagrede innstillinger blir stående.
 */
export function medNormen(alle: Utskriftsutgaver, lilla: Lilla): Utskriftsutgaver {
  const { aktiv: _, ...uten } = alle
  return { ...uten, trykk: { lilla: alle.trykk?.lilla ?? lilla, strek: null, grupper: [...STANDARDGRUPPER] } }
}

/**
 * Hvilket av valgene som står nå: navnet på klubbens innstillinger som er i
 * bruk, `'norm'` når trykket er normens, eller `null` når det er noe annet.
 */
export function valgtUtskrift(alle: Utskriftsutgaver | undefined, liste: readonly Klubbutskrift[]): string | 'norm' | null {
  const aktiv = alle?.aktiv
  const klubbens = aktiv ? liste.find((k) => klubbinnstillingId(k.navn) === aktiv) : undefined
  if (klubbens) return klubbens.navn
  if (aktiv) return null
  const t = alle?.trykk
  if (!t) return 'norm'
  return t.strek === null && !t.symboler && !t.perGruppe && !t.løypefarge ? 'norm' : null
}

const tall = (v: number) => v.toLocaleString('nb-NO', { maximumFractionDigits: 2 })

/**
 * Det klubbens innstillinger gjør med utskriften, punkt for punkt, regnet av
 * innstillingene selv og ikke av beskrivelsen i profilen — så veiviseren
 * alltid sier hva som faktisk skjer. `kartmålestokk` er kartfilas, som
 * eksemplene regnes fra.
 */
export function klubbutskriftDetaljer(k: Klubbutskrift, kartmålestokk: number): string[] {
  const ut: string[] = []
  const norm = normmål({ kartmålestokk, størrelser: k.størrelser })
  const ring = postringYtreMm(norm)
  const mindre = [10000, 7500].filter((m) => m < kartmålestokk)
  if (k.modus === 'utskrift') {
    const eksempel = mindre[0]
      ? ` Etter normen ville ringen vært ${tall(ring * (norm.målestokk / mindre[0]))} mm i ${målestokkTekst(mindre[0])}.`
      : ''
    ut.push(
      `Løypetrykket forstørres ikke: postringen er ${tall(ring)} mm, strekene ${tall(norm.strek)} mm og postnumrene ${tall(norm.nummer)} mm høye på papiret i alle målestokker, som ${norm.navn} sier for ${målestokkTekst(norm.målestokk)}.${eksempel}`,
    )
  } else if (k.modus === 'kart') {
    ut.push('Løypetrykket forstørres bare så mye som kartet forstørres fra kartfilas målestokk.')
  } else {
    ut.push('Løypetrykket forstørres med kartet, som normen sier.')
  }
  if (k.størrelser && k.modus !== 'utskrift') {
    ut.push(`Egne størrelser: ringer ×${tall(k.størrelser.ring)}, streker ×${tall(k.størrelser.strek)}, nummer ×${tall(k.størrelser.nummer)} av normens.`)
  }
  const grupper = STREKGRUPPER.filter((g) => k.grupper.includes(g.gruppe))
  if (grupper.length > 0 && (k.strek !== null || k.perGruppe)) {
    for (const g of grupper) {
      const høyst = k.perGruppe?.[g.gruppe] ?? k.strek
      if (høyst === null) continue
      const eksempler = mindre
        .map((m) => ({ m, f: kartmålestokk / m }))
        .filter(({ f }) => f > høyst)
        .map(({ m, f }) => `${tall(høyst)} i stedet for ${tall(f)} i ${målestokkTekst(m)}`)
      ut.push(
        `${g.navn}: strekene blir høyst ${tall(høyst)} ganger så tykke som i kartfila${eksempler.length > 0 ? ` (${eksempler.join(', ')})` : ''}. Resten av kartet forstørres fullt.`,
      )
    }
  }
  if (k.isom2030Norge) {
    ut.push(
      `Norges forslag til ISOM 2030: taggene (fallstrekene) på stup og skrenter kortes til ${tall(ISOM2030_NORGE.tagg)} mm, grunnlinja på skrent med tagger blir ${tall(ISOM2030_NORGE.skrentMedTagger)} mm, og høydekurver og myr trykkes med overtrykk, så de ikke dekker det under. Målene gjelder ved 1:15 000.`,
    )
  }
  if (k.lilla === 'blandet') {
    ut.push('Løypetrykket blandes med kartet under (multiply): stier og detaljer synes gjennom ringer og streker, men lilla skifter farge over vann og andre farger.')
  } else if (k.lilla === 'over') {
    ut.push('Løypetrykket legges øverst og dekker kartet under.')
  }
  if (k.løypefarge) ut.push(`Fargen på løypetrykket: ${løypefargenavn(k.løypefarge)}.`)
  if (k.strekluft !== undefined) ut.push(`Luft mellom streken og ringen: ${tall(k.strekluft)} mm.`)
  if (k.nummeromriss) ut.push(`Hvitt omriss rundt postnumrene: ${tall(k.nummeromriss)} mm.`)
  ut.push('Kartfila endres ikke. Alt gjelder bare utskriften, og kan endres under «Trykk» i Utskrift.')
  return ut
}

/** Hvor tykke strekene i gruppa blir høyst, i forhold til kartfila. `null` er ren forstørrelse. */
export function gruppestrek(k: Klubbutskrift, gruppe: Strekgruppe): number | null {
  return k.grupper.includes(gruppe) ? (k.perGruppe?.[gruppe] ?? k.strek) : null
}

/**
 * Innstillingene med ny strektykkelse for én gruppe. Den felles verdien er
 * den minste, så tynningen gjelder i alle målestokker: utskriften tynner
 * ingenting når den felles verdien er like stor som forstørrelsen.
 */
export function medGruppestrek(k: Klubbutskrift, gruppe: Strekgruppe, verdi: number | null): Klubbutskrift {
  const { perGruppe: _, ...uten } = k
  const verdier = STREKGRUPPER.map(({ gruppe: g }) => ({ g, v: g === gruppe ? verdi : gruppestrek(k, g) })).filter(
    (x): x is { g: Strekgruppe; v: number } => x.v !== null,
  )
  if (verdier.length === 0) return { ...uten, strek: null, grupper: [...STANDARDGRUPPER] }
  const strek = Math.min(...verdier.map((x) => x.v))
  const egne = verdier.filter((x) => x.v !== strek)
  return {
    ...uten,
    strek,
    grupper: verdier.map((x) => x.g),
    ...(egne.length > 0 ? { perGruppe: Object.fromEntries(egne.map((x) => [x.g, x.v])) } : {}),
  }
}

/**
 * Forslaget nye innstillinger i klubbprofilen starter med, til trening og
 * nærløp: ringene forstørret fra 1:15 000 som i normen, løypetrykket blandet
 * med kartet, og høydekurvene høyst 125 % av det de er tegnet.
 */
export function foreslåttKlubbutskrift(navn: string, standard: boolean): Klubbutskrift {
  return {
    navn,
    beskrivelse: null,
    standard,
    modus: 'forstørret',
    lilla: 'blandet',
    strek: 1.25,
    grupper: ['terreng'],
    isom2030Norge: false,
  }
}
