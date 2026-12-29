import { TOMT_UTKAST, harInnhold, type Kartutkast } from './kartobjekt'
import {
  MAKS_VALGT,
  nøkkelAv,
  objektpost,
  type Her,
  type Tegner,
  type Utkastspørsmål,
  type Utkastsvar,
} from './kartutkastdeling'
import {
  USYNKET,
  antallIKø,
  endredePoster,
  iKø,
  medSvar,
  medVerdier,
  poster,
  sammeVerdi,
  tilSending,
  verdiI,
  type Grep,
  type Synktilstand,
} from './kartutkastsynk'

/**
 * Kartutkastet som er åpent: det som er tegnet på én kartversjon, angringen, og
 * synken med laget.
 *
 * Står utenfor React, så det lever videre når kartredigereren lukkes (som på en
 * telefon når man går til et annet område), og det som venter i køen, blir sendt.
 * Redigereren leser `bilde` og gjør grep med `gjør`. Er arrangementet ikke delt,
 * er det det samme utkastet, bare uten noen å sende til.
 *
 * **Angring gjelder bare egne grep.** Et steg er postene grepet endret, med
 * verdien før og etter, ikke hele utkastet: det laget har tegnet imens, står. Er
 * en post endret av noen andre siden, blir den stående som den er, og brukeren
 * får vite det.
 */

/** Hvordan det står til med delingen. */
export type Deling =
  /** Arrangementet er ikke delt, eller brukeren har ikke rett til å tegne. */
  | 'av'
  | 'delt'
  /** Ikke kontakt med serveren. Endringene ligger i køen. */
  | 'frakoblet'
  /** Noen skriver utkastet inn i en kartversjon akkurat nå. */
  | 'lukket'
  /** Laget bruker en annen kartversjon enn denne. Utkastet er bare her. */
  | 'eldre'

export interface Koblingsbilde {
  utkast: Kartutkast
  kanAngre: boolean
  kanGjøreOm: boolean
  deling: Deling
  /** Endringer som ikke er sendt. */
  usendt: number
  /** Hvem som holder utkastet lukket. */
  lukketAv?: string
  /** De andre som har kartredigereren framme nå, og hva de har valgt. */
  andre: Tegner[]
}

const INGEN_ANDRE: Tegner[] = []

export interface Utkastsender {
  synk: (spm: Pick<Utkastspørsmål, 'fra' | 'endringer' | 'her'>) => Promise<Utkastsvar>
  lukk: (seq: number) => Promise<boolean>
  åpne: () => Promise<void>
}

/** Det som ble hoppet over i en angring, fordi andre har endret det siden. */
export interface Angresvar {
  hoppet: number
  av: string[]
}

const MAKS_STEG = 200
/** Så lenge etter et grep sendes det, så et drag i en glider blir én sending. */
const SEND_ETTER_MS = 400
const LAGRE_ETTER_MS = 150

export class Kartutkastkobling {
  readonly eventId: string
  readonly rev: string
  bilde: Koblingsbilde

  #synk: Synktilstand
  #før: Grep[] = []
  #etter: Grep[] = []
  /** Hva det siste steget var en del av, så små endringer som hører sammen, blir ett. */
  #fortsetter: string | null = null
  #lytter = new Set<() => void>()
  #lagre: (utkast: Kartutkast | null, synk: Synktilstand) => void
  #onGrep: (() => void) | undefined
  #ventLagre: ReturnType<typeof setTimeout> | null = null
  #ventSend: ReturnType<typeof setTimeout> | null = null
  #sender: Utkastsender | null = null
  #pågår: Promise<void> | null = null
  /** Hvor brukeren holder på, når kartredigereren er framme. */
  #her: Her | null = null
  /** Kalles når noe brukeren har gjort, ble en konflikt med det en annen gjorde. */
  onKonflikt: (() => void) | null = null
  /** Kalles når laget har gått over til en annen kartversjon. */
  onUtdatert: (() => void) | null = null

  constructor(valg: {
    eventId: string
    rev: string
    utkast?: Kartutkast | null
    synk?: Synktilstand | null
    lagre: (utkast: Kartutkast | null, synk: Synktilstand) => void
    /** Kalles for hvert grep brukeren gjør. */
    onGrep?: () => void
  }) {
    this.eventId = valg.eventId
    this.rev = valg.rev
    this.#synk = valg.synk ?? USYNKET
    this.#lagre = valg.lagre
    this.#onGrep = valg.onGrep
    this.bilde = {
      utkast: valg.utkast ?? TOMT_UTKAST,
      kanAngre: false,
      kanGjøreOm: false,
      deling: 'av',
      usendt: antallIKø(this.#synk),
      andre: INGEN_ANDRE,
    }
  }

  get utkast(): Kartutkast {
    return this.bilde.utkast
  }
  get synktilstand(): Synktilstand {
    return this.#synk
  }

  abonner = (f: () => void): (() => void) => {
    this.#lytter.add(f)
    return () => this.#lytter.delete(f)
  }
  hentBilde = (): Koblingsbilde => this.bilde

  #sett(endring: Partial<Koblingsbilde>): void {
    const neste: Koblingsbilde = {
      ...this.bilde,
      ...endring,
      kanAngre: this.#før.length > 0,
      kanGjøreOm: this.#etter.length > 0,
      usendt: this.#sender ? antallIKø(this.#synk) : 0,
    }
    const gammel = this.bilde as unknown as Record<string, unknown>
    if ((Object.keys(neste) as (keyof Koblingsbilde)[]).every((k) => gammel[k] === neste[k])) return
    this.bilde = neste
    for (const f of this.#lytter) f()
  }

  #skriv(vent = false): void {
    if (this.#ventLagre !== null) clearTimeout(this.#ventLagre)
    this.#ventLagre = null
    if (vent) {
      this.#ventLagre = setTimeout(() => this.#skriv(), LAGRE_ETTER_MS)
      return
    }
    const { utkast } = this.bilde
    // Et tomt utkast er ikke noe utkast, med mindre serveren må få vite at noe er
    // tatt bort.
    const venter = antallIKø(this.#synk) > 0 && (this.#sender !== null || this.#synk.seq > 0)
    this.#lagre(harInnhold(utkast) || venter ? utkast : null, this.#synk)
  }

  /** Lagrer det som venter på å bli lagret, med en gang. */
  lagreNå(): void {
    if (this.#ventLagre !== null) this.#skriv()
  }

  // --- Grepene ---

  /**
   * Et grep. `fortsetter` er navnet på noe som pågår, som en dreining som dras
   * fram og tilbake: grep med samme navn etter hverandre er ett steg å angre.
   *
   * `fra` er utkastet grepet bygger på: det som sto på skjermen da brukeren
   * gjorde det. Er det kommet noe fra laget siden, er det bare det grepet endret
   * som legges på — ellers ville det sett ut som om brukeren tok bort det nye.
   */
  gjør(neste: Kartutkast, fortsetter?: string, fra: Kartutkast = this.utkast): void {
    const grep = endredePoster(fra, neste)
    if (fra !== this.utkast) {
      for (const [id, { før }] of grep) {
        // En annen endret nettopp den samme posten, uten at brukeren rakk å se
        // det. Uten nummeret serveren har, blir det en konflikt der.
        if (!this.#synk.kø[id] && !sammeVerdi(verdiI(this.utkast, id), før)) {
          this.#synk = { ...this.#synk, kø: { ...this.#synk.kø, [id]: { sett: 0 } } }
        }
      }
      neste = medVerdier(this.utkast, [...grep].map(([id, { etter }]) => [id, etter] as const))
    }
    const forrige = this.#før[this.#før.length - 1]
    if (fortsetter !== undefined && this.#fortsetter === fortsetter && forrige) {
      for (const [id, { før, etter }] of grep) {
        const alt = forrige.get(id)
        forrige.set(id, { før: alt ? alt.før : før, etter })
      }
    } else if (grep.size > 0) {
      this.#før = [...this.#før, grep].slice(-MAKS_STEG)
    }
    this.#fortsetter = fortsetter ?? null
    if (grep.size === 0) return
    this.#etter = []
    this.#ta(neste, grep.keys(), fortsetter !== undefined)
  }

  /** Neste grep er et nytt steg, også med samme navn. */
  nyttSteg(): void {
    this.#fortsetter = null
  }

  angre(): Angresvar {
    return this.#gå(this.#før, 'før', (steg) => (this.#etter = [steg, ...this.#etter]))
  }
  gjørOm(): Angresvar {
    const [steg, ...resten] = this.#etter
    this.#etter = resten
    return this.#gå(steg ? [steg] : [], 'etter', (s) => (this.#før = [...this.#før, s]))
  }

  #gå(fra: Grep[], mål: 'før' | 'etter', flytt: (steg: Grep) => void): Angresvar {
    this.#fortsetter = null
    const steg = fra[fra.length - 1]
    if (!steg) return { hoppet: 0, av: [] }
    if (mål === 'før') this.#før = this.#før.slice(0, -1)
    const motsatt = mål === 'før' ? 'etter' : 'før'
    const gjelder: Grep = new Map()
    const av = new Set<string>()
    for (const [id, par] of steg) {
      if (sammeVerdi(verdiI(this.utkast, id), par[motsatt])) gjelder.set(id, par)
      else av.add(this.#synk.rader[id]?.av ?? '')
    }
    const hoppet = steg.size - gjelder.size
    if (gjelder.size > 0) {
      flytt(gjelder)
      this.#ta(medVerdier(this.utkast, [...gjelder].map(([id, par]) => [id, par[mål]] as const)), gjelder.keys())
    } else {
      this.#sett({})
    }
    return { hoppet, av: [...av].filter(Boolean) }
  }

  #ta(utkast: Kartutkast, ider: Iterable<string>, vent = false): void {
    // Køen føres også uten noen å sende til: tilgangen kan være på vei, og en
    // endring utenfor køen ville sett ut som noe serveren alt hadde.
    this.#synk = iKø(this.#synk, ider)
    this.#sett({ utkast })
    this.#skriv(vent)
    this.#sendSnart()
    this.#onGrep?.()
  }

  /** Forkaster det brukeren selv har gjort. Det andre har tegnet, står. */
  forkast(): void {
    const mine = [...endredePoster(TOMT_UTKAST, this.utkast).keys()].filter((id) => this.erMinPost(id))
    this.#før = []
    this.#etter = []
    this.#ta(medVerdier(this.utkast, mine.map((id) => [id, null] as const)), mine)
  }

  // --- Hvem som har gjort hva ---

  erMinPost(id: string): boolean {
    if (!this.#sender) return true
    const venter = this.#synk.kø[id]
    if (venter && !venter.svak) return true
    const rad = this.#synk.rader[id]
    return rad ? rad.min === true : !venter
  }
  erMitt(nøkkel: number): boolean {
    return this.erMinPost(objektpost(nøkkel))
  }
  /** Hvem andre som endret objektet eller konflikten sist, eller `null` når det var brukeren. */
  avPost(id: string): string | null {
    return this.erMinPost(id) ? null : (this.#synk.rader[id]?.av ?? 'en annen')
  }

  /** Objektene andre har endret i utkastet, og hvem. */
  andres(): { nøkkel: number; av: string }[] {
    const ut: { nøkkel: number; av: string }[] = []
    if (!this.#sender) return ut
    for (const id of poster(this.utkast).keys()) {
      const nøkkel = nøkkelAv(id)
      const av = nøkkel === null ? null : this.avPost(id)
      if (av !== null) ut.push({ nøkkel: nøkkel!, av })
    }
    return ut
  }

  /**
   * Hvor brukeren holder på, til de andre. `null` når kartredigereren ikke er
   * framme. Et nytt valg sendes med en gang når noen er der til å se det; ellers
   * følger det med neste gang det hentes.
   */
  settHer(her: Her | null): void {
    const neste = her && { ...her, valgt: her.valgt.slice(0, MAKS_VALGT) }
    if (JSON.stringify(neste) === JSON.stringify(this.#her)) return
    this.#her = neste
    if (this.bilde.andre.length > 0) this.#sendSnart()
  }

  // --- Synken ---

  /** Hvem utkastet sendes til; `null` når det ikke er delt. */
  settSender(sender: Utkastsender | null): void {
    if (sender === this.#sender) return
    const første = this.#sender === null && sender !== null
    this.#sender = sender
    if (første) {
      // Det som er tegnet før utkastet ble felles, er ennå ikke sendt.
      const ukjent = [...endredePoster(TOMT_UTKAST, this.utkast).keys()].filter(
        (id) => !this.#synk.kø[id] && !this.#synk.rader[id],
      )
      if (ukjent.length > 0) {
        this.#synk = iKø(this.#synk, ukjent)
        this.#skriv()
      }
    }
    this.#sett({ deling: sender ? (this.bilde.deling === 'av' ? 'delt' : this.bilde.deling) : 'av' })
    if (sender) void this.synk()
  }

  #sendSnart(): void {
    if (!this.#sender) return
    if (this.#ventSend !== null) clearTimeout(this.#ventSend)
    this.#ventSend = setTimeout(() => {
      this.#ventSend = null
      void this.synk()
    }, SEND_ETTER_MS)
  }

  /** Henter det nye, om ingen synk alt er i gang. Til den jevne hentingen. */
  hent(): void {
    if (this.#sender && !this.#pågår) void this.synk()
  }

  /** Sender køen og henter det nye. Er en synk i gang, venter den på den og tar en til. */
  async synk(): Promise<void> {
    while (this.#pågår) await this.#pågår
    this.#pågår = this.#synkNå().finally(() => {
      this.#pågår = null
    })
    return this.#pågår
  }

  async #synkNå(): Promise<void> {
    // Er det mye i køen, går det i flere omganger. Taket er for en server som
    // aldri blir fornøyd.
    for (let omgang = 0; omgang < 50; omgang++) {
      const sender = this.#sender
      if (!sender) return
      const endringer = tilSending({ utkast: this.utkast, synk: this.#synk })
      let svar: Utkastsvar
      try {
        svar = await sender.synk({
          fra: this.#synk.seq,
          endringer,
          ...(this.#her ? { her: this.#her } : {}),
        })
      } catch {
        // Uten dekning, eller en kartversjon serveren ikke har fått ennå. Køen
        // står, og prøves igjen.
        this.#sett({ deling: 'frakoblet', andre: INGEN_ANDRE })
        return
      }
      if (sender !== this.#sender) return
      // Utkastet kan være endret mens svaret var underveis; `medSvar` tar det nå.
      const nå = medSvar({ utkast: this.utkast, synk: this.#synk }, endringer, svar)
      const varEldre = this.bilde.deling === 'eldre'
      this.#synk = nå.synk
      const andre = svar.andre ?? INGEN_ANDRE
      this.#sett({
        // Uendret er det den samme lista, så ingenting tegnes på nytt.
        andre: JSON.stringify(andre) === JSON.stringify(this.bilde.andre) ? this.bilde.andre : andre,
        utkast: nå.endret.length > 0 ? nå.utkast : this.utkast,
        deling: svar.utdatert ? 'eldre' : svar.lukket ? 'lukket' : 'delt',
        lukketAv: svar.lukket && !svar.lukket.min ? (svar.lukket.av ?? 'En annen') : undefined,
      })
      if (nå.endret.length > 0 || svar.tatt.length > 0 || svar.rader.length > 0) this.#skriv()
      if (nå.konflikter.length > 0) this.onKonflikt?.()
      if (svar.utdatert && !varEldre) this.onUtdatert?.()
      if (svar.utdatert || svar.lukket || antallIKø(this.#synk) === 0) return
    }
  }

  /**
   * Gjør utkastet klart til å skrives inn i en kartversjon: alt er sendt og
   * hentet, og ingen kan endre det før versjonen er laget. Gir utkastet som
   * skal skrives, eller hvorfor det ikke går. Uten kontakt med serveren skrives
   * det som ligger her; det de andre har, følger med dem til den nye versjonen.
   */
  async lukk(): Promise<{ utkast: Kartutkast } | { feil: string }> {
    for (let forsøk = 0; forsøk < 5; forsøk++) {
      const sender = this.#sender
      if (!sender) return { utkast: this.utkast }
      await this.synk()
      const { deling, lukketAv } = this.bilde
      if (deling === 'frakoblet' || deling === 'eldre') return { utkast: this.utkast }
      if (deling === 'lukket' && lukketAv) {
        return { feil: `${lukketAv} lager en kartversjon av utkastet nå. Den kommer om litt.` }
      }
      // Avgjorde synken noe for brukeren? Da må hen se det først.
      if (this.utkast.konflikter?.length) {
        return { feil: 'En annen har endret det samme som deg. Velg hva som gjelder først.' }
      }
      const { utkast } = this
      try {
        if (antallIKø(this.#synk) === 0 && (await sender.lukk(this.#synk.seq))) return { utkast }
      } catch {
        return { utkast }
      }
    }
    return { feil: 'De andre endrer kartet akkurat nå. Prøv igjen om litt.' }
  }

  /** Åpner utkastet igjen når kartversjonen ikke ble noe av. */
  async åpne(): Promise<void> {
    await this.#sender?.åpne().catch(() => {})
    void this.synk()
  }

  /** Slutter å sende, og lagrer det som venter på å bli lagret. */
  stopp(): void {
    if (this.#ventSend !== null) clearTimeout(this.#ventSend)
    this.lagreNå()
    this.#sender = null
    this.onKonflikt = null
    this.onUtdatert = null
    this.#lytter.clear()
  }
}
