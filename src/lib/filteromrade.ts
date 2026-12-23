/**
 * Filterområder: ulike deler av kartet som ulike spesialkart.
 *
 * Kartinnholdet under «Treningskart» (kartfilter.ts) gjelder hele kartet. Et
 * filterområde er et omriss tegnet i kartet i Utskrift, med sitt eget utvalg
 * av symbolgrupper: kurvekart i én del, uten stier i en annen, og vanlig kart
 * (eller det felles kartinnholdet) ellers. Det er et layoutobjekt
 * (`Kartobjekt.art === 'filterområde'`) som ligger på kartet, som en
 * korridor, og står i løypene det er lagt i.
 *
 * Tegningen rører ikke kartfila: kartet tegnes én gang for hvert filter, og
 * hver tegning klippes til sitt område (`medFilterområder`). Der områder
 * overlapper, gjelder det som ligger sist i lista (øverst). Gråtoner er et
 * filter på fargene, ikke på symbolene, og gjelder derfor hele kartet.
 */
import type { Kartobjekt, Punkt } from './types'
import { FLYTT, LINJE, LUKK, type Bane } from './trykk/bane'
import { FILTERGRUPPER, FORHÅNDSVALG, type Filtergruppe, type Kartfilter } from './trykk/kartfilter'
import type { Primitiv, Tegneliste } from './trykk/tegneliste'

/** Et område klart til tegning: omrisset i kartets millimeter og hva som skjules inni. */
export interface Filterområde {
  omriss: Punkt[]
  skjul: Filtergruppe[]
}

const ALLE = FILTERGRUPPER.map((g) => g.gruppe)

/** Gruppene ryddet: bare kjente, i fast rekkefølge. */
export function rensSkjul(v: unknown): Filtergruppe[] {
  const valgt = new Set(Array.isArray(v) ? v : [])
  return ALLE.filter((g) => valgt.has(g))
}

/**
 * Filterområdene blant layoutobjektene som står i løypa (allerede silt med
 * `objekterIVisningen`), i rekkefølgen de tegnes: det siste ligger øverst.
 */
export function filterområderI(objekter: readonly Kartobjekt[] | undefined): Filterområde[] {
  return (objekter ?? [])
    .filter((o) => o.art === 'filterområde' && o.punkter.length >= 3)
    .map((o) => ({ omriss: o.punkter, skjul: rensSkjul(o.filter?.skjul) }))
}

/**
 * Filteret et område tegnes med: områdets egne grupper. Det felles
 * kartinnholdet gjelder ikke inni — området sier selv hva som er med — men
 * gråtonene følger hele kartet.
 */
export function filterIOmrådet(område: Filterområde, felles: Kartfilter | undefined): Kartfilter {
  return { skjul: område.skjul, ...(felles?.gråtoner ? { gråtoner: true } : {}) }
}

function ring(punkter: readonly Punkt[]): Bane {
  const bane: Bane = []
  punkter.forEach((p, i) => bane.push(i === 0 ? FLYTT : LINJE, p.x, p.y))
  bane.push(LUKK)
  return bane
}

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/** Et rektangel godt utenfor alt som tegnes, til «alt utenfor området». */
function ytre(boks: Boks, områder: readonly Filterområde[]): Bane {
  let { minX, minY, maxX, maxY } = boks
  for (const o of områder) {
    for (const p of o.omriss) {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
  }
  const luft = Math.max(maxX - minX, maxY - minY, 100)
  return [
    FLYTT, minX - luft, minY - luft,
    LINJE, maxX + luft, minY - luft,
    LINJE, maxX + luft, maxY + luft,
    LINJE, minX - luft, maxY + luft,
    LUKK,
  ]
}

/**
 * Setter kartet sammen av tegningene: `grunn` utenfor alle områdene, og
 * tegningen til hvert område inne i omrisset — utenom de områdene som ligger
 * over det. Klippene er partall-ulik overalt, så «utenfor» er det ytre
 * rektangelet med omrisset i; hvert område er da et eget klipp inni det
 * forrige, og overlapp mellom områdene går greit. Lista `grunn` endres, og
 * fargelagene i områdene som ikke finnes i grunnkartet, kommer med.
 */
export function medFilterområder(
  grunn: Tegneliste,
  områder: readonly { område: Filterområde; liste: Tegneliste }[],
  boks: Boks,
): void {
  if (områder.length === 0) return
  const ramme = ytre(boks, områder.map((o) => o.område))
  const utenfor = (omriss: readonly Punkt[]): Bane => [...ramme, ...ring(omriss)]
  /** Innholdet klippet bort fra alle områdene fra og med plass `fra`. */
  const utenforFra = (fra: number, innhold: Primitiv[]): Primitiv[] => {
    let ut = innhold
    for (let i = områder.length - 1; i >= fra; i--) {
      ut = [{ t: 'klipp', klipp: utenfor(områder[i]!.område.omriss), innhold: ut }]
    }
    return ut
  }

  const farger = new Set<number>(grunn.lag.keys())
  for (const { liste } of områder) for (const f of liste.lag.keys()) farger.add(f)
  for (const farge of farger) {
    const ut: Primitiv[] = []
    const egne = grunn.lag.get(farge) ?? []
    if (egne.length > 0) ut.push(...utenforFra(0, egne))
    områder.forEach(({ område, liste }, i) => {
      const lag = liste.lag.get(farge) ?? []
      if (lag.length === 0) return
      ut.push({ t: 'klipp', klipp: ring(område.omriss), innhold: utenforFra(i + 1, lag) })
    })
    if (ut.length > 0) grunn.lag.set(farge, ut)
    else grunn.lag.delete(farge)
  }
}

/**
 * De ferdige kartene et område kan ha: de samme som for hele kartet, uten
 * gråtoner, som gjelder hele kartet. «Normalt kart» gir det vanlige kartet
 * inni, når resten av kartet er forenklet.
 */
export const OMRÅDEVALG = FORHÅNDSVALG.filter((f) => !f.filter.gråtoner).map((f) => ({
  id: f.id,
  navn: f.navn,
  hjelp: f.hjelp,
  skjul: f.filter.skjul,
}))

/** Id-en til det ferdige kartet gruppene svarer til, eller `null` for et eget utvalg. */
export function områdevalgFor(skjul: readonly Filtergruppe[]): string | null {
  const nøkkel = rensSkjul(skjul).join(',')
  return OMRÅDEVALG.find((f) => rensSkjul(f.skjul).join(',') === nøkkel)?.id ?? null
}

/** Det et nytt område får: kurvekart, den vanligste øvelsen. */
export const STANDARD_OMRÅDEVALG: Filtergruppe[] = OMRÅDEVALG.find((f) => f.id === 'kurvekart')!.skjul

/** Kort navn på kartinnholdet i et område, til lister og kartet. */
export function områdenavn(skjul: readonly Filtergruppe[]): string {
  const id = områdevalgFor(skjul)
  return OMRÅDEVALG.find((f) => f.id === id)?.navn ?? 'Eget utvalg'
}
