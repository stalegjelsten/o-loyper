/**
 * Strekktidene klokka viser etter et klokkeløp, regnet av serveren når
 * telefonen er i nærheten (`GET /api/klokke/lop/strekk/:n`).
 *
 * Klokka stempler i det den kommer innenfor radiusen, ofte 20 m før posten.
 * Har serveren sporet fra klokka, flyttes hver post dit sporet var nærmest
 * den (`medNærmestePasseringer`), så strekktidene blir tiden fra midt i en
 * ring til midt i den neste. En post stemplet for hånd står: der sa løperen
 * selv når hen var der. Det gjør også en post serveren har funnet i sporet
 * (`Løpsresultat.fraSpor`), som alt er regnet slik. Starten og målet flyttes ikke, så sluttiden og
 * plassen er de samme som i resultatlista.
 *
 * Med tidene følger hvor langt bak den beste løperen var på hvert strekk, og
 * plassen der, blant dem i samme klasse (`sammenlign`, der de andre også
 * har fått tidene sine regnet av sporet). Har løperen brikketider fra
 * Eventor (`brikkekobling`), er det dem klokka får. Modulen er ren, og
 * importeres av serveren.
 */
import {
  brikkekobling,
  iSammeKlasse,
  plassering,
  sammenlign,
  stemplingsposter,
  utenPauser,
  type Løpsløype,
  type Løpsresultat,
} from './klokkelop.ts'
import { medNærmestePasseringer } from './stempling.ts'
import type { Sporpunkt } from './sporfil.ts'

/** Det klokka får: alt per post etter starten, i rekkefølgen løypa har. */
export interface Klokkestrekk {
  /** Tiden fra start til hver post, i sekunder; `null` mangler. */
  t: (number | null)[]
  /** Sekunder bak den beste på strekket inn til posten; `null` uten tid. */
  b: (number | null)[]
  /** Plassen på strekket; `null` uten tid, eller løpt med hjelp. */
  p: (number | null)[]
  /** 1 når tidene er flyttet etter sporet, 2 når de er brikketider. */
  s: 0 | 1 | 2
  /** Plassen i klassen, hvor mange som har fullført, og tiden bak den beste. */
  pl?: number
  av?: number
  bak?: number
  /** I en poengløype: poengsummen og hvor mange poeng bak vinneren. */
  pp?: number
  pb?: number
}

/**
 * Resultatet med tidene flyttet dit sporet var nærmest postene. Resultater
 * fra en fil (allerede regnet slik) og brikketider står som de er.
 */
export function medTiderFraSporet(
  r: Løpsresultat,
  løype: Pick<Løpsløype, 'id' | 'navn' | 'poster'>,
  punkter: readonly Sporpunkt[] | null,
  radius: number,
): Løpsresultat {
  if (r.kilde || !punkter || punkter.length < 2) return r
  const start = r.start * 1000
  const koder = stemplingsposter(løype).map((p) => p[0])
  if (koder.length !== r.tider.length) return r
  const før = {
    løype: løype.id,
    løypenavn: løype.navn,
    koder,
    tider: [start, ...r.tider.map((t) => (t === null ? null : start + t * 1000))],
  }
  const etter = medNærmestePasseringer(før, løype, punkter, radius, new Set([...r.manuelle, ...(r.fraSpor ?? [])]))
  if (etter === før) return r
  return {
    ...r,
    tider: etter.tider.slice(1).map((t) => (t === null ? null : Math.round((t - start) / 1000))),
  }
}

/**
 * Strekktidene til løperen bak resultatet `id`, blant `resultater` i løpet.
 * `sporFor` gir sporet fra klokka til et resultat, eller `null`. `null` når
 * resultatet ikke finnes.
 */
export function klokkestrekk(
  resultater: readonly Løpsresultat[],
  id: string,
  løype: Pick<Løpsløype, 'id' | 'navn' | 'poster' | 'poeng'>,
  radius: number,
  sporFor: (r: Løpsresultat) => readonly Sporpunkt[] | null,
  /** Gaflingene, når løypa er gaflet: de andre i klassen kan ha løpt en annen. */
  varianter: readonly Løpsløype[] = [],
): Klokkestrekk | null {
  const eget = resultater.find((r) => r.id === id)
  if (!eget) return null
  const klassen = iSammeKlasse(resultater, eget)
  // Klokkene som har en rad med brikketider, står ikke i tillegg til den.
  const kobling = brikkekobling(klassen)
  // Brikketidene for en annen gafling enn den på klokka passer ikke til postene der.
  const koblet = kobling.get(eget.id) ?? null
  const brikke = koblet?.løype === eget.løype ? koblet : null
  const flyttet = new Map<string, Løpsresultat>()
  const liste = klassen
    .filter((r) => !kobling.has(r.id) || (r.id === eget.id && !brikke))
    .map((r) => {
      const egen = varianter.find((l) => l.id === r.løype) ?? løype
      // Uten pausene mellom dragene i en intervalløype.
      const ny = utenPauser(medTiderFraSporet(r, egen, sporFor(r), radius))
      flyttet.set(r.id, ny)
      return ny
    })
  const megId = brikke?.id ?? eget.id
  const tabell = sammenlign(liste, løype, varianter)
  const meg = tabell.find((s) => s.resultat.id === megId)
  if (!meg) return null
  const egen = brikke ?? flyttet.get(eget.id) ?? eget
  const plass = plassering(liste, megId, løype)
  return {
    t: egen.tider,
    b: meg.strekk.map((s) => s.bak),
    p: meg.strekk.map((s) => s.plass),
    s: brikke ? 2 : egen !== eget ? 1 : 0,
    ...(plass ? { pl: plass.plass, av: plass.av, bak: plass.bak } : {}),
    ...(plass?.poeng !== undefined ? { pp: plass.poeng, pb: plass.poengbak ?? 0 } : {}),
  }
}
