import type { Medlem } from './eventor.ts'

/**
 * Medlemslista til klubben, så en eier kan gi tilgang til noen som ennå ikke
 * har vært innom.
 *
 * Lista er stor (hele klubben), og endrer seg sjelden, så den holdes i minnet
 * en time. Svarer ikke kilden, prøves det ikke igjen på fem minutter: en eier
 * som skriver i søkefeltet, skal ikke sende Eventor et kall per tastetrykk.
 *
 * `kilde` er det innloggingen kjenner personen på (`eventor`), så tilgangen
 * som gis her, står klar første gang personen logger inn (se `ventPå` i
 * `brukere.ts`).
 */

export const CACHE_MS = 60 * 60 * 1000
const PAUSE_ETTER_FEIL_MS = 5 * 60 * 1000
/** Flere treff enn dette er et søk som må snevres inn, ikke en liste å bla i. */
export const MAKS_TREFF = 20

export class Medlemsliste {
  readonly kilde: string
  #hent: () => Promise<Medlem[]>
  #nå: () => number
  #cache: { hentet: number; medlemmer: Medlem[] } | null = null
  #feiletSist = -Infinity
  #pågår: Promise<Medlem[]> | null = null

  #cacheMs: number

  /**
   * `cacheMs` er hvor lenge lista huskes. En time for Eventor, som er tregt og
   * ikke skal spørres for hvert tastetrykk; 0 for en kilde som er et oppslag i
   * vår egen base, der en ny bruker skal kunne finnes med en gang.
   */
  constructor(
    kilde: string,
    hent: () => Promise<Medlem[]>,
    nå: () => number = Date.now,
    cacheMs: number = CACHE_MS,
  ) {
    this.kilde = kilde
    this.#hent = hent
    this.#nå = nå
    this.#cacheMs = cacheMs
  }

  /** Hele lista, fra minnet når den er fersk nok. Kaster når kilden ikke svarer. */
  async alle(): Promise<Medlem[]> {
    const nå = this.#nå()
    if (this.#cache && nå - this.#cache.hentet < this.#cacheMs) return this.#cache.medlemmer
    if (nå - this.#feiletSist < PAUSE_ETTER_FEIL_MS) {
      if (this.#cache) return this.#cache.medlemmer
      throw new Error('Fikk ikke hentet medlemslista nylig. Prøv igjen om noen minutter.')
    }
    this.#pågår ??= this.#hent()
      .then((medlemmer) => {
        this.#cache = { hentet: this.#nå(), medlemmer }
        return medlemmer
      })
      .catch((feil: unknown) => {
        this.#feiletSist = this.#nå()
        // En gammel liste er bedre enn ingen.
        if (this.#cache) return this.#cache.medlemmer
        throw feil
      })
      .finally(() => {
        this.#pågår = null
      })
    return this.#pågår
  }

  /** Medlemmene der hvert ord i søket står i navnet, best treff først. */
  async søk(tekst: string): Promise<Medlem[]> {
    const ord = normaliser(tekst).split(/\s+/).filter(Boolean)
    if (ord.length === 0) return []
    const treff = (await this.alle()).filter((medlem) => {
      const navn = normaliser(medlem.navn)
      return ord.every((del) => navn.includes(del))
    })
    // De der et ord begynner navnet eller et ledd i det, før de der det står inni.
    const begynner = (navn: string) =>
      ord.every((del) => navn.split(/\s+/).some((ledd) => ledd.startsWith(del)))
    return treff
      .map((medlem) => ({ medlem, først: begynner(normaliser(medlem.navn)) ? 0 : 1 }))
      .sort(
        (a, b) => a.først - b.først || a.medlem.navn.localeCompare(b.medlem.navn, 'nb'),
      )
      .slice(0, MAKS_TREFF)
      .map(({ medlem }) => medlem)
  }

  /** Medlemmet med denne id-en, eller `null` når hen ikke står i lista. */
  async finn(eksternId: string): Promise<Medlem | null> {
    return (await this.alle()).find((medlem) => medlem.eksternId === eksternId) ?? null
  }
}

function normaliser(tekst: string): string {
  return tekst.toLocaleLowerCase('nb').normalize('NFC').trim()
}
