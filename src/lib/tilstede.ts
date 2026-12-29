/**
 * Hvem andre som er inne i arrangementet, og hva de holder på med.
 *
 * Hver enhet som har et delt arrangement åpent, sender et livstegn til
 * serveren (`LIVSTEGN_MS`): navnet, området den står i, og om den har noe som
 * ikke er kommet fram til de andre — et utkast i kartredigereren eller
 * løypeleggeren som ikke er lagret som versjon, eller endringer i køen som
 * ikke er sendt. Svaret er de andre enhetene. Spørsmålet det svarer på, er
 * «kan jeg lage en ny løypeversjon nå, eller sitter Kari midt i den samme?».
 *
 * Som posisjonene (se `posisjon.ts`) holdes det bare i minnet på serveren:
 * det er ferskvare, og en omstart glemmer det uten at noe går tapt — enhetene
 * sender på nytt innen et halvt minutt. Den som lukker appen eller går ut av
 * arrangementet, forsvinner etter `INNE_MS`; den som går fra noe som ikke er
 * lagret eller sendt, blir stående med det (som «ikke inne») i `HUSK_MS`,
 * siden utkastet ligger igjen på enheten og fortsatt kan komme i veien.
 *
 * Fila deles med serveren (`lesTilstede`, `Tilstedelager`), og importerer
 * derfor ingenting fra resten av appen.
 */

/** Områdene i appen, slik de heter i koden (`Område` i App). */
export const TILSTEDEOMRÅDER = ['felt', 'kart', 'løyper', 'layout', 'eksport', 'spor', 'oppsett'] as const
export type Tilstedeområde = (typeof TILSTEDEOMRÅDER)[number]

/** Navnet brukeren ser på hvert område. */
export const OMRÅDENAVN: Record<Tilstedeområde, string> = {
  felt: 'Poster',
  kart: 'Kart',
  løyper: 'Løyper',
  layout: 'Utskrift',
  eksport: 'Eksport',
  spor: 'Spor',
  oppsett: 'Oppsett',
}

/**
 * Posten en enhet har valgt i Poster eller Løyper, med løypeversjonen den står
 * i. Løypeutkastet er enhetens eget: en post som er ny der, finnes ikke hos de
 * andre, og sendes ikke.
 */
export interface ValgtPost {
  id: string
  rev: string
}

/** Det en enhet sender om seg selv. */
export interface Tilstedemelding {
  navn: string
  /** Området den står i. Utelatt når arrangementet ikke er åpent der lenger. */
  område?: Tilstedeområde
  /** Om appen er åpen og framme med arrangementet. */
  inne: boolean
  /**
   * Hvor lenge siden det siste grepet i et utkast, i millisekunder, og i
   * hvilket. Avstanden framfor et tidspunkt, så enhetenes klokker ikke trenger
   * å være enige; serveren gjør den om til sin egen tid.
   */
  endret?: { i: 'kart' | 'løyper'; forMs: number }
  /** Antall endringer i kartredigereren som ikke er kommet fram til de andre. */
  ulagretKart: number
  /** Om det ligger et løypeutkast (Løyper eller Utskrift) som ikke er en versjon. */
  ulagretLøyper: boolean
  /** Endringer i køen (statuser, kommentarer, oppgaver) som ikke er sendt. */
  usendt: number
  /** Posten den holder på med. */
  post?: ValgtPost
}

/** Det serveren gir ut om en annen enhet. */
export interface DeltTilstede {
  /** Tilfeldig id for enheten, se `nyEnhetId` i posisjon.ts. */
  enhet: string
  navn: string
  område?: Tilstedeområde
  /** Om enheten har sendt livstegn den siste tiden og er framme med arrangementet. */
  inne: boolean
  /** Hvilket utkast den har gjort et grep i de siste `REDIGERER_MS`. */
  redigerer?: 'kart' | 'løyper'
  ulagretKart: number
  ulagretLøyper: boolean
  usendt: number
  /** Posten den holder på med, når den er inne. */
  post?: ValgtPost
  /** Når serveren sist hørte fra enheten, ISO. */
  tid: string
}

/** Hvor ofte appen sender, så lenge arrangementet er åpent og framme. */
export const LIVSTEGN_MS = 20_000

/** Når flere er i Løyper samtidig, så hånda på posten følger med. */
const LIVSTEGN_LØYPER_MS = 5_000
/** Ute i Poster, der batteriet skal vare. */
const LIVSTEGN_FELT_MS = 10_000

/** Hvor ofte det sendes nå: oftere når noen andre ser de samme postene. */
export function livstegnMs(område: string, andre: DeltTilstede[]): number {
  if (område !== 'løyper' && område !== 'felt') return LIVSTEGN_MS
  if (!andre.some((t) => t.inne && (t.område === 'løyper' || t.område === 'felt'))) return LIVSTEGN_MS
  return område === 'løyper' ? LIVSTEGN_LØYPER_MS : LIVSTEGN_FELT_MS
}

/** Uten livstegn så lenge er enheten ikke inne lenger. */
export const INNE_MS = 75_000

/** Et grep i et utkast så nylig er «redigerer nå». */
export const REDIGERER_MS = 2 * 60_000

/** Hvor lenge en enhet som gikk fra noe ulagret eller usendt, blir stående. */
export const HUSK_MS = 12 * 60 * 60_000

/** Om enheten har noe som ikke er kommet fram til de andre. */
export function harUtestående(t: Pick<DeltTilstede, 'ulagretKart' | 'ulagretLøyper' | 'usendt'>): boolean {
  return t.ulagretKart > 0 || t.ulagretLøyper || t.usendt > 0
}

function heltall(v: unknown, maks: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), maks) : 0
}

/** Vasker en melding som kommer utenfra, eller sier nei med `null`. */
export function lesTilstede(rå: unknown): Tilstedemelding | null {
  if (!rå || typeof rå !== 'object') return null
  const v = rå as Record<string, unknown>
  if (typeof v.navn !== 'string') return null
  const navn = v.navn.trim().slice(0, 60)
  const område = TILSTEDEOMRÅDER.find((o) => o === v.område)
  const e = v.endret as Record<string, unknown> | undefined
  const endret =
    e && typeof e === 'object' && (e.i === 'kart' || e.i === 'løyper') &&
    typeof e.forMs === 'number' && Number.isFinite(e.forMs) && e.forMs >= 0
      ? { i: e.i as 'kart' | 'løyper', forMs: Math.round(e.forMs) }
      : undefined
  const p = v.post as Record<string, unknown> | undefined
  const kort = (t: unknown): t is string => typeof t === 'string' && t.length > 0 && t.length <= 100
  const post = p && typeof p === 'object' && kort(p.id) && kort(p.rev) ? { id: p.id, rev: p.rev } : undefined
  return {
    navn: navn || 'Uten navn',
    ...(område ? { område } : {}),
    inne: v.inne === true,
    ...(endret ? { endret } : {}),
    ulagretKart: heltall(v.ulagretKart, 1_000_000),
    ulagretLøyper: v.ulagretLøyper === true,
    usendt: heltall(v.usendt, 1_000_000),
    ...(post ? { post } : {}),
  }
}

interface Oppføring {
  melding: Tilstedemelding
  /** Serverens tid for livstegnet. */
  tid: number
  /** Serverens tid for det siste grepet i et utkast. */
  sistEndret?: { i: 'kart' | 'løyper'; tid: number }
}

/** Serverens lager, bare i minnet. Se toppen av fila. */
export class Tilstedelager {
  private readonly arrangementer = new Map<string, Map<string, Oppføring>>()

  sett(eventId: string, enhet: string, melding: Tilstedemelding, nå: number): void {
    let enheter = this.arrangementer.get(eventId)
    if (!enheter) {
      enheter = new Map()
      this.arrangementer.set(eventId, enheter)
    }
    const forrige = enheter.get(enhet)
    const sistEndret = melding.endret
      ? { i: melding.endret.i, tid: nå - melding.endret.forMs }
      : forrige?.sistEndret
    // Uten noe å vente på er den som går, borte med en gang.
    if (!melding.inne && !harUtestående(melding)) {
      enheter.delete(enhet)
      return
    }
    enheter.set(enhet, { melding, tid: nå, ...(sistEndret ? { sistEndret } : {}) })
  }

  fjern(eventId: string, enhet: string): void {
    this.arrangementer.get(eventId)?.delete(enhet)
  }

  /** De andre enhetene i arrangementet, de som er inne først. */
  hent(eventId: string, nå: number, unntatt?: string): DeltTilstede[] {
    if (this.arrangementer.size > 100) {
      for (const [ev, enh] of this.arrangementer) {
        if (ev === eventId) continue
        for (const [e, o] of enh) {
          const alder = nå - o.tid
          const inne = o.melding.inne && alder < INNE_MS
          if (!inne && (!harUtestående(o.melding) || alder >= HUSK_MS) && alder >= INNE_MS) {
            enh.delete(e)
          }
        }
        if (enh.size === 0) this.arrangementer.delete(ev)
      }
    }
    const enheter = this.arrangementer.get(eventId)
    if (!enheter) return []
    const ut: DeltTilstede[] = []
    for (const [enhet, o] of enheter) {
      const alder = nå - o.tid
      const inne = o.melding.inne && alder < INNE_MS
      if (!inne && (!harUtestående(o.melding) || alder >= HUSK_MS)) {
        if (alder >= INNE_MS) enheter.delete(enhet)
        continue
      }
      if (enhet === unntatt) continue
      const redigerer =
        inne && o.sistEndret && nå - o.sistEndret.tid < REDIGERER_MS ? o.sistEndret.i : undefined
      ut.push({
        enhet,
        navn: o.melding.navn,
        ...(inne && o.melding.område ? { område: o.melding.område } : {}),
        inne,
        ...(redigerer ? { redigerer } : {}),
        ulagretKart: o.melding.ulagretKart,
        ulagretLøyper: o.melding.ulagretLøyper,
        usendt: o.melding.usendt,
        ...(inne && o.melding.post ? { post: o.melding.post } : {}),
        tid: new Date(o.tid).toISOString(),
      })
    }
    if (enheter.size === 0) this.arrangementer.delete(eventId)
    return ut.sort(
      (a, b) => Number(b.inne) - Number(a.inne) || a.navn.localeCompare(b.navn, 'nb'),
    )
  }
}

/** Det som er å si om en annen enhet, én kort setning per ting. */
export function tilstedelinjer(t: DeltTilstede): string[] {
  const linjer: string[] = []
  if (t.inne) {
    if (t.redigerer === 'kart') linjer.push('Redigerer kartet nå')
    else if (t.redigerer === 'løyper') linjer.push('Endrer løypene nå')
    else if (t.område) linjer.push(`I ${OMRÅDENAVN[t.område]}`)
  } else {
    const kl = new Date(t.tid).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })
    linjer.push(`Ikke inne nå, sist sett kl. ${kl}`)
  }
  if (t.ulagretLøyper) linjer.push('Har ulagrede endringer i løypene')
  if (t.ulagretKart > 0) {
    linjer.push(
      `Har ${t.ulagretKart} ${t.ulagretKart === 1 ? 'kartendring' : 'kartendringer'} som ikke er kommet fram`,
    )
  }
  if (t.usendt > 0) {
    linjer.push(`${t.usendt} ${t.usendt === 1 ? 'endring' : 'endringer'} ikke sendt`)
  }
  return linjer
}

/**
 * De andre som kan komme i veien for det som gjøres i et område: i Kart den som
 * redigerer kartet eller har et ulagret kartutkast, i Løyper og Utskrift den
 * som endrer løypene eller har et ulagret løypeutkast. Lager begge en versjon
 * av det samme, blir den ene stående i den andres.
 */
export function iVeienFor(
  andre: DeltTilstede[],
  område: string,
): DeltTilstede[] {
  if (område === 'kart') return andre.filter((t) => t.redigerer === 'kart' || t.ulagretKart > 0)
  if (område === 'løyper' || område === 'layout') {
    return andre.filter((t) => t.redigerer === 'løyper' || t.ulagretLøyper)
  }
  return []
}

/** Beskjeden over kartet når andre kan komme i veien. Se `iVeienFor`. */
export function iVeienTekst(andre: DeltTilstede[], område: string): string | null {
  const kart = område === 'kart'
  // Den som tegner i kartet nå, vises i kartet selv (lib/hender.ts).
  const hvem = iVeienFor(andre, område).filter((t) => !kart || t.redigerer !== 'kart')
  if (hvem.length === 0) return null
  const navn = navneliste(hvem.map((t) => t.navn))
  // Kartutkastet er felles (lib/kartutkastkobling.ts); et løypeutkast er hele
  // løypefila, og er det ikke.
  if (kart) {
    return `${navn} har kartendringer som ikke er kommet fram ennå. Har dere endret det samme, velger dere hva som gjelder.`
  }
  const råd =
    'Lager dere hver deres løypeversjon, kommer ikke den enes endringer med i den andres — snakk sammen først.'
  return hvem.some((t) => t.redigerer === 'løyper')
    ? `${navn} endrer løypene nå. ${råd}`
    : `${navn} har ulagrede endringer i løypene. ${råd}`
}

function navneliste(navn: string[]): string {
  const unike = [...new Set(navn)]
  if (unike.length === 1) return unike[0]!
  return `${unike.slice(0, -1).join(', ')} og ${unike[unike.length - 1]}`
}
