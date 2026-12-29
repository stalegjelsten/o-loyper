import type { Løperlister } from '../lib/loperliste'
import { TriangleExclamationPoint } from 'lucide-react'
import { memo,useState,type ReactNode } from 'react'
import {
type Fargejustering,
type Fargeoppsett
} from '../lib/fargejustering'
import type { Kartinfo } from '../lib/kartinfo'
import type { Kartkropp } from '../lib/kartkropp'
import { målestokkTekst,type Paatrykk } from '../lib/kartnorm'
import type { Kartoppsett } from '../lib/kartoppsett'
import { mineOppsett,standardoppsett } from '../lib/kartoppsettBibliotek'
import type { Klubbfargekobling } from '../lib/klubbfarger'
import { klubbprofil } from '../lib/klubbprofil'
import { lesJson,lesStreng,skrivJson,skrivStreng } from '../lib/lagring'
import {
type Kartform
} from '../lib/trykk/dreining'
import {
delNøkkel,
type Utskriftsutgaver
} from '../lib/trykk/utgaver'
import { type Forhåndsvisning,type Utskriftsmotor } from '../lib/trykk/utskriftMotor'
import {
type Profilpaatrykk,
type Utskriftsprofiler
} from '../lib/trykk/utskriftsprofil'
import {
type Samlevalg,
type Utskriftsoppsett,
type Utskriftsvalg
} from '../lib/trykk/utskriftsvalg'
import type { EventData,Georef,Punkt,Rasterplassering,Utskrift } from '../lib/types'
import './Utskriftsmodus.css'


export interface UtskriftsmodusProps {
  tittel: string
  /** Løypene slik de står akkurat nå — også det som ikke er lagret. */
  event: EventData
  /** Løypa som er valgt der utskriften åpnes fra. `null` er alle postene. */
  løypeId: string | null
  /** Variant som er valgt for en gaflet løype (f.eks. «AB»), eller `null`/utelatt. */
  variant?: string | null
  /** Del som er valgt for en flerdelt løype (0 = Del 1), eller `null`/utelatt. */
  del?: number | null
  paatrykk: Paatrykk
  /** Opplysningene om bakgrunnskartet, til plassholdere i oppsettet. */
  kartinfo?: Kartinfo | null
  /** Løpsdatoen (`ÅÅÅÅ-MM-DD`), til plassholderen `$(EventDate)`. */
  løpsdato?: string | null
  /** Henter kartfila. Den ligger i basen, og leses én gang når modusen åpnes. */
  hentKart: () => Promise<ArrayBuffer>
  /** Hvor kartbildet ligger i kartrommet, når kartet er et bilde. */
  raster?: Rasterplassering
  /**
   * Georefereringen. Lagres utskriften som bilde, får hvert ark med ett felt
   * en world-fil ved siden av, se lib/worldfil.ts.
   */
  georef?: Georef | null
  /**
   * Arbeidsområdet (`StoredEvent.kartkropp`), i kart-millimeter: kartet
   * utenfor tegnes ikke, verken i forhåndsvisningen, PDF-en eller bildene.
   */
  kropp?: Kartkropp | null
  /** Lager motoren som tegner. Byttes ut i tester; ellers en worker. */
  lagMotor?: () => Utskriftsmotor
  /**
   * Valgene fra sist utskriften var åpen, per løype — også et ark som er
   * flyttet. Nøkkelen er løypas id, og `''` for alle postene.
   */
  husket?: Record<string, Utskriftsvalg>
  /** Arrangementet, så variantene som er krysset av i en gaflet løype, huskes på enheten. */
  arrangementId?: string | null
  onHusk?: (valg: Record<string, Utskriftsvalg>) => void
  /**
   * Lagrer arkets plassering, målestokk og størrelse i løypefila — eller tar
   * det bort med `undefined` — for én eller flere løyper/deler på én gang.
   */
  onLagreUtsnitt?: (
    utsnitt: {
      løypeId: string | null
      del?: number | null
      utskrift: Utskrift | undefined
      /** Hvor langt layouten må flyttes for å bli stående på arket, i kartets millimeter. */
      /** Midten av arket layouten stod på før arket ble dratt. */
      lagtVed?: Punkt
    }[],
  ) => void
  /**
   * Endringene i kartets farger, fra arrangementet (`StoredEvent.kartfarger`).
   * Settes her, og lagres med `onFargejustering`; `undefined` er kartfilas farger.
   */
  fargejustering?: Fargejustering
  /** Fargeoppsettene å velge mellom (`StoredEvent.kartfargeoppsett`). */
  fargeoppsett?: Fargeoppsett[]
  onFargejustering?: (justering: Fargejustering | undefined, oppsett: Fargeoppsett[]) => void
  /** Klubbens fargeoppsett: serveren og arkivkartet, se `lib/klubbfarger.ts`. */
  klubbfarger?: Klubbfargekobling
  /**
   * Forhåndsvisningen står som en rute ved siden av kartet i Layout, i
   * stedet for å dekke appen. Løypa følger den som er valgt i Layout, et ark
   * som dras, lagres rett i løypefila, og valgene står i `panelMål` (en fane i
   * sidespalta). Esc er redigererens.
   */
  innebygd?: boolean
  /** Der valgene for utskriften tegnes når forhåndsvisningen er innebygd. */
  panelMål?: HTMLElement | null
  /**
   * Der «Lag PDF» tegnes når valgene står i `panelMål` i en spalte som ruller
   * samlet: en linje som står fast nederst i spalta. Uten den står linja
   * nederst i panelet.
   */
  knappMål?: HTMLElement | null
  /**
   * Der den øvre delen av valgene tegnes — løyper og utgaver, ark, målestokk og
   * plassering — når det som ligger på arket (layouten), skal stå mellom den
   * og trykket. Uten den står alt samlet i `panelMål`.
   */
  toppMål?: HTMLElement | null
  /** Innebygd på telefon: valgene står under forhåndsvisningen, i samme fane. */
  panelUnder?: boolean
  /**
   * Innebygd på bred skjerm: linja over venstre rute, der man bytter mellom
   * layouten og trykket, symbolene, treningskart og kartets farger
   * (`Arbeidsvisning`). Med den står de bolkene i `arbeidsMål` i stedet for i
   * sidespalta, og spalta viser bare hva de står på, med en lenke dit.
   */
  arbeidslinjeMål?: HTMLElement | null
  /** Flaten over kartet i venstre rute, der valgene tegnes når de vises der. */
  arbeidsMål?: HTMLElement | null
  arbeidsvisning?: Arbeidsvisning
  onArbeidsvisning?: (visning: Arbeidsvisning) => void
  /**
   * Utgavene av hver løype og de lagrede utskriftsinnstillingene
   * (`StoredEvent.utskriftsutgaver`, se lib/trykk/utgaver.ts). Uten
   * `onUtgaver` vises de ikke. Det laget endrer, kommer inn her mens
   * utskriften står åpen.
   */
  utgaver?: Utskriftsutgaver
  onUtgaver?: (utgaver: Utskriftsutgaver) => void
  /** Løperne i hver gaflet løype og gaflingen de har, til ett kart til hver. */
  løperlister?: Løperlister
  /** Åpner løperlista til løypa. */
  onLøperliste?: (løypeId: string) => void
  /** De gamle utskriftsoppsettene, som gjøres om til utgaver og innstillinger når `utgaver` mangler. */
  profiler?: Utskriftsprofiler
  /**
   * Kartpåtrykket som gjelder nå — symbolstørrelse, norm, strekbredde — så
   * lagrede innstillinger kan huske det, og `onPåtrykk` for å sette det når
   * innstillinger tas i bruk for alle løypene.
   */
  påtrykk?: Profilpaatrykk
  onPåtrykk?: (påtrykk: Profilpaatrykk) => void
  /** Åpner Kartpåtrykk, der symbolstørrelsen og normen settes. */
  onKartpåtrykk?: () => void
  /**
   * Valgene i Kartpåtrykk. Med dem står påtrykket som en bolk i «Trykk og
   * symboler» i venstre rute, ved siden av trykket og symbolene, og
   * «Kartpåtrykk …» åpner ikke dialogen (`onKartpåtrykk`) der.
   */
  kartpåtrykk?: ReactNode
  /**
   * Om valgene for treningskart står framme (`lib/treningskart.ts`). Uten
   * `onTreningskart` vises de alltid; det som er i bruk, vises uansett.
   */
  treningskart?: boolean
  onTreningskart?: (på: boolean) => void
  /** Spesialkart er valgt bort som modul: bolken vises bare når noe alt er i bruk. */
  skjulTreningskart?: boolean
  /** Velger verktøyet «Korridor» i redigereren ved siden av. */
  onKorridor?: () => void
  /** Velger skrapepenselen i kartet, til forenklingskart. */
  onPensel?: () => void
  /** Velger verktøyet «Innfelt kart» i redigereren ved siden av. */
  onInnfelt?: () => void
  /** Knapper for å plassere arket i kartet, fra redigereren ved siden av. */
  plassering?: ReactNode
  /**
   * Innebygd: en løype (variant, del) som velges her, velges i Layout også,
   * så forhåndsvisningen og redigereren alltid viser den samme.
   */
  onVelgLøype?: (løypeId: string | null, variant: string | null, del: number | null) => void
  /**
   * Innebygd: formen på kartet for løypa som er åpen (dreid, speilvendt,
   * rundt), så arket kan tegnes slik i kartet ved siden av.
   */
  onKartform?: (form: Kartform | undefined) => void
  /**
   * Innebygd og lagt sammen: bare en smal stripe med en pil står igjen, og
   * forhåndsvisningen tegnes ikke. Valgene står i `panelMål` som før.
   */
  sammen?: boolean
  /** Folder ut en sammenlagt forhåndsvisning. Innebygd legger `onLukk` den sammen. */
  onVis?: () => void
  onLukk: () => void
}

export const mm = (v: number) => Math.round(v)

/**
 * Hvorfor løypa ikke får plass, og hva som hjelper. Løypa er postene,
 * knekkene og symbolene; layouten er lagt på arket og regnes for seg.
 */
export function plassmelding(oppsett: Utskriftsoppsett, målestokk: number, samle: boolean): string {
  const ark = samle ? 'ruta' : 'arket'
  if (!oppsett.løypaPasser && oppsett.rundt) {
    return 'Løypa går utenfor sirkelen. Dra kartet til løypa er innenfor, gjør sirkelen større eller velg en mindre målestokk.'
  }
  if (!oppsett.løypaPasser && oppsett.løype) {
    const { løype, plass } = oppsett
    const kanFlyttes = løype.bredde <= plass.bredde && løype.høyde <= plass.høyde
    if (kanFlyttes) {
      return oppsett.ramme
        ? 'Løypa går utenfor ramma på arket. Dra kartet til løypa er innenfor — ramma følger arket.'
        : `Løypa går utenfor ${ark} der det står nå. Dra kartet til løypa er innenfor.`
    }
    return `Løypa er ${mm(løype.bredde)} × ${mm(løype.høyde)} mm i ${målestokkTekst(målestokk)}, og det er plass til ${mm(plass.bredde)} × ${mm(plass.høyde)} mm ${oppsett.ramme ? 'innenfor ramma' : `på ${ark}`}. Velg ${samle ? 'færre løyper per ark' : 'et større ark'} eller en mindre målestokk.`
  }
  if (samle) {
    return 'Layouten er for stor for ruta. Bruk en arkmal for små ark (felt) i løypa, under Arkmal.'
  }
  return `Layouten går utenfor ${ark}. Den er lagt for et annet ark, eller arket er flyttet fra den. Legg arkmalen på igjen under Arkmal.`
}

/** Strekforstørrelsene som tilbys, i tillegg til den rene forstørrelsen. */
// 1,1 og 1 gir et synlig valg også når forstørrelsen er liten, som fra
// 1:10 000 til 1:7 500 (133 %), der 125 % bare er 6 % tynnere. Under 100 %
// blir strekene tynnere enn kartet er tegnet, for kart med kraftige streker.

/** Hvor mange ruter arket kan deles i når flere løyper deler det. */
export const RUTEANTALL: Samlevalg['antall'][] = [2, 3, 4, 6, 8]

export const SAMLENØKKEL = 'loypelegging.samleark'

/** Valget fra sist, så den som alltid skriver ut to per ark slipper å velge på nytt. */
export function lesSamlevalg(): Samlevalg | null {
  const v = lesJson<Partial<Samlevalg>>(SAMLENØKKEL)
  if (!v || (v.ark !== 'a4' && v.ark !== 'a3') || !RUTEANTALL.some((a) => a === v.antall)) return null
  return {
    ark: v.ark!,
    antall: v.antall!,
    felt: v.felt === 'liggende' ? 'liggende' : 'stående',
    ...(typeof v.oppsett === 'string' ? { oppsett: v.oppsett } : {}),
  }
}

export function lagreSamlevalg(valg: Samlevalg | null): void {
  skrivJson(SAMLENØKKEL, valg)
}

/** Hva som flyttes når kartet dras: bare kartet og løypa, eller alt på arket. */
export type Dramodus = 'kart' | 'alt'

/**
 * Hva venstre rute i Utskrift viser på bred skjerm: layouten i kartet, eller
 * valgene som bare gjelder trykket, med god plass, mens forhåndsvisningen
 * står ved siden av.
 */
export type Arbeidsvisning = 'layout' | 'trykk' | 'treningskart' | 'farger'
export const DRANØKKEL = 'loypelegging.utskrift.dra'

export function lesDramodus(): Dramodus {
  return lesStreng(DRANØKKEL) === 'alt' ? 'alt' : 'kart'
}

export function lagreDramodus(modus: Dramodus): void {
  skrivStreng(DRANØKKEL, modus)
}

/** Lukker bildene i en forhåndsvisning, så GPU-minnet frigjøres. */
export function lukkBilder(v: Forhåndsvisning): void {
  v.bilde.close?.()
  v.lag?.kart.close?.()
  v.lag?.layout.close?.()
}

/** Kartoppsettene med kartvinduer: ark med flere kart og felles layout. */
export function arkoppsettene(): Kartoppsett[] {
  return [...standardoppsett(klubbprofil()), ...mineOppsett()].filter((o) => o.vinduer?.length)
}

/** Kartet rundt arket i forhåndsvisningen, som andel av arkets lengste side. */
/** Bredden på et klipp i nordlinjene, i millimeter på arket. */
export const KLIPP_MM_PÅ_ARKET = 1.5

export const OMGIVELSER = 0.18
/**
 * Hvor mye av det som synes rundt arket, i andeler av den lengste sida. Mindre
 * enn det som tegnes: arket får plassen, og kartet utenfor er klart når det dras
 * inn under ramma.
 */
export const SYNLIG_RUNDT = 0.04

/** Forhåndsvisningen tegnes på nytt så lenge etter siste endring, i ms. */
export const VENT_MS = 200


/**
 * Nøkkelen valgene lagres under: `''` (alle poster), `id`, `id@var`, `id#del`,
 * `id@var#del`. En utgave av løypa har id-en sin bak (`utgavenøkkel`).
 */
export const nøkkel = (id: string | null, del?: number | null, variant?: string | null) => {
  if (id === null) return ''
  const medVar = variant ? `${id}@${variant}` : id
  return del !== undefined && del !== null ? `${medVar}#${del}` : medVar
}
export const parseNøkkel = (
  nøkkel: string,
): { løypeId: string | null; variant: string | null; del: number | null; utgave: string | null } => {
  const { basis: n, utgave } = delNøkkel(nøkkel)
  if (n === '') return { løypeId: null, variant: null, del: null, utgave }
  const hash = n.indexOf('#')
  const utenDel = hash < 0 ? n : n.slice(0, hash)
  const delTall = hash < 0 ? NaN : Number(n.slice(hash + 1))
  const del = Number.isInteger(delTall) && delTall >= 0 ? delTall : null
  const at = utenDel.indexOf('@')
  if (at < 0) return { løypeId: utenDel, variant: null, del, utgave }
  return { løypeId: utenDel.slice(0, at), variant: utenDel.slice(at + 1) || null, del, utgave }
}


/**
 * Én løype, variant, del eller utgave i lista over det som skal skrives ut.
 * En gaflet løype gir hundrevis av rader, så en rad tegnes bare på nytt når
 * noe i den er endret: alt den får, er tekst og ja/nei, og funksjonene er faste.
 */
export const Løyperad = memo(function Løyperad({
  n,
  navn,
  utgavenavn,
  innrykk,
  tekst,
  passer,
  valgt,
  aktiv,
  låst,
  onVeksle,
  onVelg,
}: {
  n: string
  navn: string
  /** Navnet på utgaven, når raden er en utgave: den står under løypa og trenger bare det. */
  utgavenavn?: string
  innrykk: boolean
  tekst: string
  passer: boolean
  valgt: boolean
  aktiv: boolean
  låst: boolean
  onVeksle: (n: string, på: boolean) => void
  onVelg: (n: string) => void
}) {
  return (
    <li className={innrykk ? 'utgave' : undefined} aria-current={aktiv ? 'true' : undefined}>
      <input
        type="checkbox"
        checked={valgt}
        disabled={låst}
        onChange={(e) => onVeksle(n, e.target.checked)}
        aria-label={`Ta med ${navn}`}
      />
      <button className="utskrift-løype" onClick={() => onVelg(n)} title={`Vis og endre ${navn}`}>
        <span className="navn" title={utgavenavn !== undefined ? navn : undefined}>
          {utgavenavn ?? navn}
        </span>
        <small className={passer ? undefined : 'advarseltekst'}>
          {passer ? null : (
            <>
              <TriangleExclamationPoint className="i-tekst" aria-label="Advarsel:" />{' '}
            </>
          )}
          {tekst}
        </small>
      </button>
    </li>
  )
})

/** Grensene for en målestokk skrevet inn for hånd. */
export const MINSTE_NEVNER = 500
export const STØRSTE_NEVNER = 100000

/**
 * Feltet for en målestokk som ikke står i lista, f.eks. 1:6 500 for å få
 * løypa akkurat inn på arket. Verdien tas i bruk så snart den er gyldig.
 */
export function EgenMålestokk({
  verdi,
  disabled,
  onEndre,
}: {
  verdi: number
  disabled: boolean
  onEndre: (målestokk: number) => void
}) {
  const [tekst, setTekst] = useState(String(verdi))
  // Følger med når målestokken settes et annet sted, som av forslaget under.
  const [sist, setSist] = useState(verdi)
  if (verdi !== sist) {
    setSist(verdi)
    setTekst(String(verdi))
  }
  const tall = Number(tekst.replace(/\s/g, ''))
  const gyldig = Number.isInteger(tall) && tall >= MINSTE_NEVNER && tall <= STØRSTE_NEVNER
  return (
    <div className="felt">
      <label htmlFor="utskrift-egen-målestokk">Egen målestokk, 1:</label>
      <input
        id="utskrift-egen-målestokk"
        type="text"
        inputMode="numeric"
        value={tekst}
        disabled={disabled}
        aria-invalid={!gyldig}
        onChange={(e) => {
          setTekst(e.target.value)
          const n = Number(e.target.value.replace(/\s/g, ''))
          if (Number.isInteger(n) && n >= MINSTE_NEVNER && n <= STØRSTE_NEVNER && n !== verdi) {
            setSist(n)
            onEndre(n)
          }
        }}
      />
      {!gyldig && (
        <p className="advarsel" role="status">
          Skriv et helt tall mellom {MINSTE_NEVNER} og {STØRSTE_NEVNER}.
        </p>
      )}
    </div>
  )
}

export function rect(p: { left: number; top: number; width: number; height: number }) {
  return { x: p.left, y: p.top, width: p.width, height: p.height }
}

