import { type ReactNode, Suspense, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, Eye, Map as MapIcon, Plus } from 'lucide-react'
import {
  byttFilIKartarkiv,
  endreKartIArkiv,
  endreKartmottakere,
  hentFraKartarkiv,
  hentKartarkiv,
  hentEiendommer,
  hentKlubbfarger,
  leggIKartarkiv,
  type ServerConfig,
  slettFraKartarkiv,
} from '../lib/server'
import {
  type Arkivnorm,
  KARTSLAG,
  type Kartslag,
  kartslag,
  KARTSYNLIGHETER,
  manglerMåMed,
  normnavn,
  slagfarge,
  type Kartarkivliste,
  type Kartsynlighet,
  type Arkivkart,
  type Mottakertreff,
  type Omriss,
  omrissMidt,
  søketekst,
  egetKlubbnavn,
} from '../lib/kartarkiv'
import { useKlubbprofil } from '../lib/klubbprofil'
import { finnOmriss, type Omrissvar } from '../lib/kartarkivOmriss'
import { målestokkTekst } from '../lib/kartnorm'
import { kartinfoLinje } from '../lib/kartinfo'
import { useFilslipp } from '../lib/filslipp'
import { settKlubbensFarger } from '../lib/klubbensFarger'
import { omapFormat } from '../lib/omapLes'
import { KartfilBilde } from './KartfilBilde'
import { lazyNamed } from './lazyNamed'
import { Portal } from './Ark'
import { bildeDpi, georefererKartfil, type Kartfilbilde } from '../lib/kartarkivGeoref'
import { lesKoordinatsystem } from '../lib/ocadKoordinatsystem'
import { OVERLEGG_MAKS_SIDE } from '../lib/overlegg'
import type { Rasterpunkt } from '../lib/types'
import { BareLes } from './BareLes'
import { Kartmottakere, mottakernøkkel } from './Kartmottakere'
import { KartarkivKart } from './KartarkivKart'
import { Kartslagfilter } from './Kartslagfilter'
import { AndreKlubberBryter, medAndreKlubber, useAndreKlubber } from './AndreKlubber'
import {
  lagringsform,
  likeOpplysninger,
  type Opplysninger,
  opplysningerFor,
  Opplysningsskjema,
  skjemafelt,
} from './KartarkivSkjema'
import { Grunneierbolk, useSmåGrense } from './Grunneiere'
import {
  type Eiendom,
  eiendomsfarge,
  erSmåPrivat,
  flettGrunneiere,
  type Grunneier,
  ikkeFunnet,
  type OffentligOmråde,
} from '../lib/grunneiere'

const GeorefDialog = lazyNamed(() => import('./GeorefDialog'), 'GeorefDialog')

export interface KartarkivDialogProps {
  config: ServerConfig
  onClose: () => void
  /** Starter et nytt løp med kartet. Bare fra startsida. */
  onBruk?: (id: string) => void
}

/** Om fila er en OCAD- eller OpenOrienteering Mapper-fil, sett på de første bytene. */
async function erKartfil(fil: File): Promise<boolean> {
  const start = new Uint8Array(await fil.slice(0, 4096).arrayBuffer())
  const erOcad = start.byteLength >= 2 && start[0] === 0xad && start[1] === 0x0c
  return erOcad || omapFormat(start) === 'xml'
}

/**
 * Det kartfila gir: omrisset, målestokken og normen den trolig følger. Et
 * kart som ikke er georeferert, har ikke noe omriss (`null`).
 */
type Fralest = Omit<Extract<Omrissvar, { omriss: Omriss }>, 'omriss'> & { omriss: Omriss | null }

/**
 * Leser kartfila og finner omrisset i terrenget, eller kaster med grunnen til
 * at kartet ikke kan tas inn. Et kart uten georeferering tas inn uten omriss,
 * og georefereres siden i kartarkivet (`georeferer`).
 */
async function lesKartfil(fil: File): Promise<Fralest> {
  if (!(await erKartfil(fil))) {
    throw new Error(
      `«${fil.name}» er hverken en OCAD-fil (.ocd) eller en OpenOrienteering Mapper-fil (.omap/.xmap).`,
    )
  }
  const svar = await finnOmriss(await fil.arrayBuffer())
  if ('feil' in svar) {
    if (svar.ugeoreferert) return { omriss: null, ...svar.ugeoreferert }
    throw new Error(svar.feil)
  }
  return svar
}

/**
 * Om kartet i arkivet kan være en OCAD-fil, som appen kan skrive
 * georefereringen inn i. Filnavnet i arkivet kan være skrevet om uten
 * etternavn, så bare en Mapper-fil holdes utenfor her; `georeferer` ser på
 * fila selv.
 */
function erOcadfil(k: Pick<Arkivkart, 'filnavn'>): boolean {
  return !/\.(omap|xmap)$/i.test(k.filnavn)
}

/**
 * Kartfila tegnet på hvitt papir som PNG, med utstrekningen i kartets
 * millimeter, til å peke ut punkter i `GeorefDialog`.
 */
async function tegnKartfil(fil: ArrayBuffer): Promise<{ png: ArrayBuffer; bilde: Kartfilbilde }> {
  const { workerMotor } = await import('../lib/trykk/utskriftMotor')
  const motor = workerMotor(async () => fil.slice(0))
  let tegnet: Awaited<ReturnType<typeof motor.overlegg>>
  try {
    tegnet = await motor.overlegg(OVERLEGG_MAKS_SIDE)
  } finally {
    motor.avslutt()
  }
  // Papiret er gjennomsiktig i overlegget; her skal kartet se ut som på papir.
  const bitmap = await createImageBitmap(new Blob([tegnet.png as BlobPart], { type: 'image/png' }))
  const lerret = document.createElement('canvas')
  lerret.width = bitmap.width
  lerret.height = bitmap.height
  const ctx = lerret.getContext('2d')
  if (!ctx) throw new Error('Nettleseren kan ikke tegne kartet.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, lerret.width, lerret.height)
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const blob = await new Promise<Blob | null>((ok) => lerret.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('Klarte ikke å tegne kartet.')
  return {
    png: await blob.arrayBuffer(),
    bilde: { område: tegnet.område, bredde: lerret.width, høyde: lerret.height },
  }
}

/** Et kart som georefereres for hånd: fila, bildet av den og målestokken. */
interface Georefering {
  kart: Arkivkart
  fil: ArrayBuffer
  png: ArrayBuffer
  bilde: Kartfilbilde
  målestokk: number
}

/** Et kart som er lest, men ikke lastet opp ennå. */
interface NyttKartdata {
  fil: File
  /** `null` når kartet ikke er georeferert: det legges da inn bare for administratorene. */
  omriss: Omriss | null
  synlig: Kartsynlighet
  /** De som skal få kartet når det er lagt inn. */
  mottakere: Mottakertreff[]
  målestokk: number | null
  /** Normen fila foreslo, til å vise at den er lest derfra. */
  normFraFil: Arkivnorm | null
  opplysninger: Opplysninger
}

/** Hva venstre rute viser: oversiktskartet, eller kartfila selv (til å lese av kolofonen). */
type Venstre = 'oversikt' | 'kartet'

/**
 * Kartarkivet på tjenesten, for en administrator: legg ut bakgrunnskart, se
 * dem i et oversiktskart, fyll inn alt om dem, velg hvem som ser dem, bytt
 * fila, og ta dem ut igjen. Se `lib/kartarkiv.ts`.
 *
 * Et arbeidsområde over nesten hele skjermen: oversiktskartet (eller kartfila
 * selv) til venstre, og til høyre én ting om gangen — lista over kartene
 * (med søk og filter), kartet som er valgt, eller skjemaet for et nytt kart.
 * Alt som skrives om et kart, står i ett skjema (`Opplysningsskjema`), med
 * det som må og bør med merket; et nytt kart legges ikke inn før det som må
 * med, er fylt inn. En kartfil sluppet hvor som helst i dialogen blir et nytt
 * kart.
 *
 * Omrisset regnes av georefereringen i fila før opplastingen, og et kart med
 * et omriss som ikke kan stemme, avvises med grunnen. Et kart uten
 * georeferering tas inn uten omriss, bare for administratorene, og
 * georefereres i arkivet («Georeferer kartet …», `georeferer`): punkter pekt
 * ut i kartfila og et bakgrunnskart skrives inn i en kopi av OCAD-fila, som
 * byttes inn. Et nytt kart er bare for administratorene til det settes til
 * «Alle innloggede».
 */
export function KartarkivDialog({ config, onClose, onBruk }: KartarkivDialogProps) {
  const [liste, setListe] = useState<Kartarkivliste | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  /** Hva som pågår, til knappene og meldingen: «Leser kartet …», «Laster opp …». */
  const [jobb, setJobb] = useState<string | null>(null)
  const [ny, setNy] = useState<NyttKartdata | null>(null)
  const profil = useKlubbprofil()
  /** Kartet som er valgt i lista eller i oversiktskartet. */
  const [valgt, setValgt] = useState<string | null>(null)
  /** Opplysningene om det valgte kartet, slik de står i skjemaet, til de lagres. */
  const [utkast, setUtkast] = useState<Opplysninger | null>(null)
  const [søk, setSøk] = useState('')
  /** Slaget som vises i lista og oversiktskartet, eller `null` for alle. */
  const [slag, setSlag] = useState<Kartslag | null>(null)
  const [andreKlubber, setAndreKlubber] = useAndreKlubber()
  const [venstre, setVenstre] = useState<Venstre>('oversikt')
  /**
   * På smal skjerm står oversiktskartet og ruta ikke under hverandre, men én
   * om gangen over hele flaten: der er det ikke plass til begge.
   */
  const [flate, setFlate] = useState<'rute' | 'kart'>('rute')
  /**
   * Eiendomsteigene sist hentet fra Kartverket, for kartet `for` (id-en, eller
   * `NY`), tegnet i oversiktskartet så lenge det kartet står framme.
   */
  const [eiendommer, setEiendommer] = useState<{
    for: string
    liste: Eiendom[]
    avkortet: boolean
    områder: OffentligOmråde[]
    områdefeil: string[]
  } | null>(null)
  /** Eiendommen som er trykket på i oversiktskartet eller står i fokus i lista. */
  const [uthevetEiendom, setUthevetEiendom] = useState<string | null>(null)
  const [småGrense, setSmåGrense] = useSmåGrense()
  /** Kartet som georefereres for hånd, mens `GeorefDialog` er åpen. */
  const [georefering, setGeorefering] = useState<Georefering | null>(null)

  useEffect(() => {
    let avbrutt = false
    hentKartarkiv(config)
      .then((svar) => {
        if (!avbrutt) setListe(svar)
      })
      .catch((err: unknown) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      })
    return () => {
      avbrutt = true
    }
  }, [config])

  const jobber = jobb !== null
  const gjør = async (hva: string, arbeid: () => Promise<void>) => {
    setJobb(hva)
    setFeil(null)
    try {
      await arbeid()
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobb(null)
    }
  }

  const kart = useMemo(() => liste?.kart ?? [], [liste])
  const valgtKart = kart.find((k) => k.id === valgt) ?? null
  const endret = !!valgtKart && !!utkast && !likeOpplysninger(utkast, opplysningerFor(valgtKart))

  /** Spør før endringer som ikke er lagret, kastes. */
  const kanForlate = () =>
    !endret || confirm('Opplysningene om kartet er endret, men ikke lagret. Forkaste endringene?')

  const velg = (id: string | null) => {
    if (id === valgt || !kanForlate()) return
    setValgt(id)
    const k = kart.find((x) => x.id === id)
    setUtkast(k ? opplysningerFor(k) : null)
    if (!id) setVenstre('oversikt')
    setFeil(null)
  }

  const lukk = () => {
    if (kanForlate()) onClose()
  }

  const velgNyFil = (fil: File | undefined) => {
    if (!fil || !kanForlate()) return
    setNy(null)
    setValgt(null)
    setUtkast(null)
    void gjør('Leser kartet og finner det i terrenget …', async () => {
      const { omriss, målestokk, norm } = await lesKartfil(fil)
      setNy({
        fil,
        omriss,
        målestokk,
        normFraFil: norm,
        synlig: 'admin',
        mottakere: [],
        opplysninger: {
          navn: fil.name.replace(/\.[^.]*$/, ''),
          filnavn: fil.name,
          beskrivelse: '',
          merknader: '',
          norm,
          normAnnet: '',
          // Det vanlige er at klubben selv eier kartet.
          kartinfo: egetKlubbnavn(profil) ? { karteier: egetKlubbnavn(profil)! } : {},
          utsnittAv: null,
          annenEier: false,
          bruksavtale: false,
          fargeoppsett: [],
          grunneiere: [],
        },
      })
      // Kolofonen står på kartet: der leses det meste av det som skal fylles inn.
      setVenstre('kartet')
    })
  }
  const nyslipp = useFilslipp((filer) => velgNyFil(filer[0]))

  const avbrytNy = () => {
    setNy(null)
    setVenstre('oversikt')
  }

  const leggTil = () =>
    gjør('Laster opp …', async () => {
      if (!ny) return
      const { fargeoppsett, grunneiere, ...o } = lagringsform(ny.opplysninger)
      const lagt = await leggIKartarkiv(config, ny.fil, {
        ...o,
        synlig: ny.synlig,
        omriss: ny.omriss,
        målestokk: ny.målestokk,
      })
      // Grunneierlista er for lang til adressen, og settes for seg.
      if (grunneiere.length > 0) await endreKartIArkiv(config, lagt.id, { grunneiere })
      if (ny.mottakere.length > 0) await endreKartmottakere(config, lagt.id, { gi: ny.mottakere })
      if (eiendommer?.for === NY) setEiendommer({ ...eiendommer, for: lagt.id })
      // De anbefalte fargeoppsettene står på oppsettene, og settes for seg.
      if (fargeoppsett.length > 0) {
        await endreKartIArkiv(config, lagt.id, { fargeoppsett })
        await oppdaterKlubbfarger()
      }
      const svar = await hentKartarkiv(config)
      setListe(svar)
      setNy(null)
      setSøk('')
      setSlag(null)
      setValgt(lagt.id)
      const k = svar.kart.find((x) => x.id === lagt.id)
      setUtkast(k ? opplysningerFor(k) : null)
    })

  /** Klubbens fargeoppsett vet hvilke kart de er anbefalt for: lista hentes på nytt. */
  const oppdaterKlubbfarger = async () => {
    const f = await hentKlubbfarger(config)
    if (f) settKlubbensFarger(f)
  }

  const endre = (k: Arkivkart, felt: Parameters<typeof endreKartIArkiv>[2]) =>
    gjør('Lagrer …', async () => setListe(await endreKartIArkiv(config, k.id, felt)))

  /** Gir kartet til enkelte brukere, eller tar det fra dem. Lagres med en gang. */
  const endreMottakere = (k: Arkivkart, endring: Parameters<typeof endreKartmottakere>[2]) =>
    gjør('Lagrer …', async () => setListe(await endreKartmottakere(config, k.id, endring)))

  const lagreUtkast = (k: Arkivkart) =>
    gjør('Lagrer …', async () => {
      if (!utkast) return
      const svar = await endreKartIArkiv(config, k.id, lagringsform(utkast))
      setListe(svar)
      await oppdaterKlubbfarger()
      // Serveren kan ha rettet filnavnet (etternavnet beholdes).
      const lagret = svar.kart.find((x) => x.id === k.id)
      setUtkast(lagret ? opplysningerFor(lagret) : null)
    })

  const byttFil = (k: Arkivkart, fil: File | undefined) => {
    if (!fil) return
    void gjør('Leser den nye fila …', async () => {
      const { omriss, målestokk, norm } = await lesKartfil(fil)
      setJobb('Laster opp …')
      setListe(await byttFilIKartarkiv(config, k.id, fil, omriss, { målestokk, norm }))
    })
  }
  const byttslipp = useFilslipp((filer) => {
    if (valgtKart) byttFil(valgtKart, filer[0])
  })

  /** Henter kartfila og tegner den, og åpner georefereringen. */
  const georeferer = (k: Arkivkart) =>
    gjør('Henter og tegner kartet …', async () => {
      const fil = await hentFraKartarkiv(config, k.id)
      const start = new Uint8Array(fil, 0, Math.min(2, fil.byteLength))
      if (!(start[0] === 0xad && start[1] === 0x0c)) {
        throw new Error(
          'Kartet er ikke en OCAD-fil. Georeferer det i OpenOrienteering Mapper, og bytt fila.',
        )
      }
      const målestokk = lesKoordinatsystem(fil)?.scale ?? k.målestokk
      if (!målestokk) throw new Error('Fant ingen målestokk i kartfila.')
      const { png, bilde } = await tegnKartfil(fil)
      setGeorefering({ kart: k, fil, png, bilde, målestokk })
    })

  /** Punktene er pekt ut: georefereringen skrives inn i fila, som byttes inn. */
  const georeferert = (g: Georefering, punkter: Rasterpunkt[]) => {
    setGeorefering(null)
    void gjør('Georefererer kartet …', async () => {
      const ny = georefererKartfil(g.fil, g.bilde, punkter, g.målestokk)
      const svar = await finnOmriss(ny)
      if ('feil' in svar) throw new Error(svar.feil)
      setJobb('Laster opp …')
      setListe(
        await byttFilIKartarkiv(config, g.kart.id, new File([ny], g.kart.filnavn), svar.omriss, {
          målestokk: svar.målestokk,
          norm: svar.norm,
        }),
      )
      setVenstre('oversikt')
    })
  }

  /** For et kart lagt inn før omrisset fantes: hent fila og regn det ut. */
  const finnOmrissFor = (k: Arkivkart) =>
    gjør('Henter kartet og finner det i terrenget …', async () => {
      const svar = await finnOmriss(await hentFraKartarkiv(config, k.id))
      if ('feil' in svar) {
        throw new Error(
          svar.ugeoreferert && erOcadfil(k)
            ? `${svar.feil} Georeferer det med «Georeferer kartet …».`
            : `${svar.feil} Bytt så fila med den rettede.`,
        )
      }
      setListe(
        await endreKartIArkiv(config, k.id, {
          omriss: svar.omriss,
          målestokk: svar.målestokk,
          // En norm som er valgt, står; en som mangler, fylles inn fra fila.
          ...(k.norm ? {} : { norm: svar.norm }),
        }),
      )
    })

  /**
   * Leser målestokken og normen av fila på nytt. Målestokken lagres; normen
   * settes i skjemaet, og lagres med resten.
   */
  const lesNormFor = (k: Arkivkart) =>
    gjør('Henter kartet og leser normen …', async () => {
      const lest = await finnOmriss(await hentFraKartarkiv(config, k.id))
      // Målestokken og normen står i fila også når den ikke er georeferert.
      const svar = 'feil' in lest ? lest.ugeoreferert : lest
      if (!svar) throw new Error((lest as { feil: string }).feil)
      setListe(await endreKartIArkiv(config, k.id, { målestokk: svar.målestokk }))
      if (svar.norm) {
        setUtkast((u) => (u ? { ...u, norm: svar.norm } : u))
      } else {
        throw new Error(
          svar.målestokk
            ? `Fila er tegnet i ${målestokkTekst(svar.målestokk)}, som ikke passer med noen av normene. Velg normen selv.`
            : 'Fant ingen målestokk i fila. Velg normen selv.',
        )
      }
    })

  const fjern = (k: Arkivkart) => {
    if (!confirm(`Ta «${k.navn}» ut av kartarkivet? Løp som alt bruker kartet, beholder det.`)) {
      return
    }
    void gjør('Fjerner …', async () => {
      setListe(await slettFraKartarkiv(config, k.id))
      setValgt(null)
      setUtkast(null)
      setVenstre('oversikt')
    })
  }

  /**
   * Henter eiendommene i kartet fra Kartverket, og fletter dem inn i lista i
   * skjemaet: det som er skrevet inn om eierne, står (`flettGrunneiere`).
   * Lagres med resten av skjemaet.
   */
  const hentGrunneiere = (
    forId: string,
    omriss: Omriss,
    gamle: Grunneier[],
    sett: (grunneiere: Grunneier[]) => void,
  ) =>
    gjør('Henter eiendommene fra Kartverket …', async () => {
      const svar = await hentEiendommer(config, omriss)
      setEiendommer({
        for: forId,
        liste: svar.eiendommer,
        avkortet: svar.avkortet,
        områder: svar.områder,
        områdefeil: svar.områdefeil,
      })
      sett(flettGrunneiere(gamle, svar.eiendommer))
      setVenstre('oversikt')
    })

  const eiendommerFor = (forId: string) => (eiendommer?.for === forId ? eiendommer : null)
  const teigerIKartet = useMemo(() => {
    const forId = ny ? NY : valgt
    if (!forId || eiendommer?.for !== forId) return null
    const liste = ny ? ny.opplysninger.grunneiere : (utkast?.grunneiere ?? [])
    return {
      liste: eiendommer.liste,
      farger: new Map(liste.map((g) => [g.nøkkel, eiendomsfarge(g)])),
      små: new Set(liste.filter((g) => erSmåPrivat(g, småGrense)).map((g) => g.nøkkel)),
      uthevet: uthevetEiendom,
      områder: eiendommer.områder,
    }
  }, [eiendommer, ny, valgt, utkast, uthevetEiendom, småGrense])

  /**
   * Kartene som passer søket (og bryteren for andre klubbers kart), før
   * slaget siles ut: filteret teller dem.
   */
  const søkte = useMemo(() => {
    const ord = søk.trim().toLowerCase()
    const vist = medAndreKlubber(kart, andreKlubber)
    return ord ? vist.filter((k) => søketekst(k).includes(ord)) : vist
  }, [kart, søk, andreKlubber])
  const synlige = useMemo(
    () => (slag ? søkte.filter((k) => kartslag(k) === slag) : søkte),
    [søkte, slag],
  )

  /** Kartene i oversiktskartet: de som passer, det valgte, og det nye før det er lastet opp. */
  const kartIKartet = useMemo(() => {
    const med = valgtKart && !synlige.includes(valgtKart) ? [...synlige, valgtKart] : synlige
    if (!ny) return med
    const o = ny.opplysninger
    const nytt: Arkivkart = {
      id: NY,
      navn: o.navn.trim() || 'Nytt kart',
      filnavn: o.filnavn,
      beskrivelse: '',
      størrelse: ny.fil.size,
      synlig: ny.synlig,
      lagtTil: 0,
      privatFor: null,
      lagtTilAv: null,
      kartinfo: null,
      omriss: ny.omriss,
      utsnittAv: null,
      annenEier: false,
      bruksavtale: false,
      merknader: '',
      norm: o.norm,
      normAnnet: o.normAnnet,
      målestokk: ny.målestokk,
      grunneiere: [],
    }
    return [...med, nytt]
  }, [synlige, valgtKart, ny])

  // Escape går ett steg tilbake: fra et kart eller et nytt kart til lista, og
  // fra lista ut.
  useEffect(() => {
    const påTast = (e: KeyboardEvent) => {
      // Georefereringen ligger over, og tar Escape selv.
      if (e.key !== 'Escape' || jobber || georefering) return
      e.stopImmediatePropagation()
      if (ny) avbrytNy()
      else if (valgt) velg(null)
      else lukk()
    }
    window.addEventListener('keydown', påTast, true)
    return () => window.removeEventListener('keydown', påTast, true)
  })

  const filvelger = (tekst: ReactNode, klasse: string) => (
    <label className={klasse}>
      <input
        type="file"
        accept=".ocd,.omap,.xmap"
        disabled={jobber}
        onChange={(e) => {
          velgNyFil(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {tekst}
    </label>
  )

  /** Kartfila som tegnes til venstre: den nye, eller den valgte fra arkivet. */
  const kartfil = ny
    ? {
        nøkkel: `ny:${ny.fil.name}:${ny.fil.size}`,
        hent: () => ny.fil.arrayBuffer(),
        navn: ny.opplysninger.navn,
      }
    : valgtKart
      ? {
          nøkkel: `${valgtKart.id}:${valgtKart.størrelse}`,
          hent: () => hentFraKartarkiv(config, valgtKart.id),
          navn: valgtKart.navn,
        }
      : null
  const visKartfil = kartfil !== null && venstre === 'kartet'

  const manglerNy = ny ? skjemafelt(ny.opplysninger).må.filter((f) => !f.fylt) : []

  return (
    <div className="overlegg">
      <div
        className={`dialog kartarkiv${nyslipp.over ? ' over' : ''}`}
        role="dialog"
        aria-label="Kartarkiv"
        {...nyslipp.props}
      >
        <div className="kartarkiv-topp">
          <h2>
            Kartarkiv
            {liste && <small className="kartarkiv-antall">{kart.length} kart</small>}
          </h2>
          <input
            type="search"
            className="kartarkivvelger-søk"
            placeholder="Søk i navn, karteier …"
            aria-label="Søk i kartarkivet"
            value={søk}
            onChange={(e) => setSøk(e.target.value)}
          />
          <AndreKlubberBryter kart={kart} vis={andreKlubber} onEndre={setAndreKlubber} />
          {filvelger(
            <>
              <Plus aria-hidden /> Legg til kart
            </>,
            'kartarkiv-legg-til',
          )}
          <button type="button" onClick={lukk}>
            Ferdig
          </button>
          <div className="veksler kartarkiv-flatevalg" role="group" aria-label="Vis">
            <button type="button" aria-pressed={flate === 'rute'} onClick={() => setFlate('rute')}>
              {ny || valgtKart ? 'Opplysninger' : 'Liste'}
            </button>
            <button type="button" aria-pressed={flate === 'kart'} onClick={() => setFlate('kart')}>
              Kart
            </button>
          </div>
        </div>

        <div className={`kartarkiv-innhold flate-${flate}`}>
          <div className="kartarkiv-venstre">
            {kartfil && (
              <div className="veksler kartarkiv-venstrevalg" role="group" aria-label="Vis til venstre">
                <button
                  type="button"
                  aria-pressed={venstre === 'oversikt'}
                  onClick={() => setVenstre('oversikt')}
                >
                  Oversiktskart
                </button>
                <button
                  type="button"
                  aria-pressed={venstre === 'kartet'}
                  onClick={() => setVenstre('kartet')}
                >
                  Kartet «{kartfil.navn.trim() || 'nytt kart'}»
                </button>
              </div>
            )}
            <div className="kartarkiv-scene">
              <KartarkivKart
                kart={kartIKartet}
                valgt={ny ? NY : valgt}
                onVelg={(id) => {
                  if (id !== NY && !ny) velg(id)
                }}
                className="kartarkiv-kart"
                eiendommer={teigerIKartet}
                onVelgEiendom={setUthevetEiendom}
              >
                {kart.length > 0 && (
                  <Kartslagfilter kart={søkte} valgt={slag} onVelg={setSlag} />
                )}
              </KartarkivKart>
              {visKartfil && (
                <div className="kartarkiv-kartfil">
                  <KartfilBilde key={kartfil.nøkkel} hent={kartfil.hent} />
                </div>
              )}
            </div>
            {valgtKart && !ny && (
              <button type="button" className="kartarkiv-tilvalgt" onClick={() => setFlate('rute')}>
                <span>{valgtKart.navn}</span>
                <ChevronRight aria-hidden />
              </button>
            )}
          </div>

          <div className="kartarkiv-rute">
            {(jobb || feil) && (
              <div className="kartarkiv-melding">
                {jobb && (
                  <p className="hjelp" role="status">
                    {jobb}
                  </p>
                )}
                {feil && <p className="feil">{feil}</p>}
              </div>
            )}

            {ny ? (
              <div className="kartarkiv-detalj">
                <div className="kartarkiv-detalj-hode">
                  <button type="button" className="lenkeknapp" disabled={jobber} onClick={avbrytNy}>
                    <ChevronLeft className="i-tekst" aria-hidden /> Avbryt
                  </button>
                  <h3>Nytt kart</h3>
                  <p className="hjelp">
                    {ny.fil.name} · {(ny.fil.size / 1e6).toFixed(1)} MB
                    {ny.målestokk ? ` · ${målestokkTekst(ny.målestokk)}` : ''}
                    {ny.omriss
                      ? ' · georeferert, omrisset står uthevet i oversiktskartet'
                      : ' · ikke georeferert'}
                  </p>
                  {!ny.omriss && (
                    <p className="varsel">
                      Kartet er ikke georeferert. Det legges inn bare for administratorene, og
                      kan ikke gis til andre før det er georeferert.{' '}
                      {/\.ocd$/i.test(ny.fil.name)
                        ? 'Når det er lagt inn, georefererer du det med «Georeferer kartet …» under «Fila».'
                        : 'Georeferer det i OpenOrienteering Mapper, og bytt fila under «Fila» når det er lagt inn.'}
                    </p>
                  )}
                </div>
                <div className="kartarkiv-detalj-innhold">
                  <Opplysningsskjema
                    id="arkivkart"
                    verdier={ny.opplysninger}
                    onEndre={(opplysninger) => setNy({ ...ny, opplysninger })}
                    kart={kart}
                    målestokk={ny.målestokk}
                    normFraFil={ny.normFraFil}
                    disabled={jobber}
                    etterEierskap={
                      <Grunneierbolk
                        id="arkivkart"
                        grunneiere={ny.opplysninger.grunneiere}
                        onEndre={(grunneiere) =>
                          setNy({ ...ny, opplysninger: { ...ny.opplysninger, grunneiere } })
                        }
                        disabled={jobber}
                        kanHente={!!ny.omriss}
                        onHent={() => {
                          if (ny.omriss) {
                            void hentGrunneiere(NY, ny.omriss, ny.opplysninger.grunneiere, (grunneiere) =>
                              setNy((n) => (n ? { ...n, opplysninger: { ...n.opplysninger, grunneiere } } : n)),
                            )
                          }
                        }}
                        ikkeFunnet={
                          eiendommerFor(NY)
                            ? ikkeFunnet(ny.opplysninger.grunneiere, eiendommerFor(NY)!.liste)
                            : undefined
                        }
                        avkortet={eiendommerFor(NY)?.avkortet}
                        områder={eiendommerFor(NY)?.områder}
                        områdefeil={eiendommerFor(NY)?.områdefeil}
                        uthevet={uthevetEiendom}
                        onUthev={setUthevetEiendom}
                        grense={småGrense}
                        onGrense={setSmåGrense}
                        filnavn={ny.opplysninger.navn.trim() || 'Kart'}
                      />
                    }
                  />
                  <section className="kartarkiv-bolk">
                    <h4>Hvem ser kartet</h4>
                    <Synlighet
                      verdi={ny.synlig}
                      utenOmriss={!ny.omriss}
                      disabled={jobber}
                      onEndre={(synlig) => setNy({ ...ny, synlig })}
                    />
                    <Kartmottakere
                      config={config}
                      mottakere={ny.mottakere}
                      utenOmriss={!ny.omriss}
                      disabled={jobber}
                      onGi={(m) => setNy({ ...ny, mottakere: [...ny.mottakere, m] })}
                      onTa={(m) =>
                        setNy({
                          ...ny,
                          mottakere: ny.mottakere.filter(
                            (x) => mottakernøkkel(x) !== mottakernøkkel(m),
                          ),
                        })
                      }
                    />
                  </section>
                </div>
                <div className="kartarkiv-fot">
                  {manglerNy.length > 0 && (
                    <p className="hjelp">
                      Fyll inn {manglerNy.map((f) => f.navn.toLowerCase()).join(', ')} før kartet
                      legges inn.
                    </p>
                  )}
                  <div className="knapperad">
                    <button
                      className="primar"
                      disabled={jobber || manglerNy.length > 0}
                      onClick={() => void leggTil()}
                    >
                      Legg i kartarkivet
                    </button>
                    <button disabled={jobber} onClick={avbrytNy}>
                      Avbryt
                    </button>
                  </div>
                </div>
              </div>
            ) : valgtKart && utkast ? (
              <div className="kartarkiv-detalj">
                <div className="kartarkiv-detalj-hode">
                  <button type="button" className="lenkeknapp" onClick={() => velg(null)}>
                    <ChevronLeft className="i-tekst" aria-hidden /> Alle kartene
                  </button>
                  <h3>{valgtKart.navn}</h3>
                  <p className="hjelp">
                    {valgtKart.filnavn} · {(valgtKart.størrelse / 1e6).toFixed(1)} MB
                    {valgtKart.målestokk ? ` · ${målestokkTekst(valgtKart.målestokk)}` : ''} · lagt
                    til {new Date(valgtKart.lagtTil).toLocaleDateString('nb-NO')}
                    {valgtKart.lagtTilAv ? ` av ${valgtKart.lagtTilAv}` : ''}
                  </p>
                  <div className="kartarkiv-handlinger">
                    {onBruk && (
                      <button
                        type="button"
                        className="gronn"
                        disabled={jobber}
                        onClick={() => {
                          if (kanForlate()) onBruk(valgtKart.id)
                        }}
                      >
                        <Plus aria-hidden /> Bruk kartet
                      </button>
                    )}
                    {/* Det samme som vekslingen over kartet til venstre, men der man ser etter det. */}
                    {venstre === 'kartet' ? (
                      <button type="button" onClick={() => setVenstre('oversikt')}>
                        <MapIcon aria-hidden /> Vis oversiktskartet
                      </button>
                    ) : (
                      <button type="button" onClick={() => setVenstre('kartet')}>
                        <Eye aria-hidden /> Forhåndsvis kartet
                      </button>
                    )}
                  </div>
                </div>

                <div className="kartarkiv-detalj-innhold">
                  {!valgtKart.omriss && (
                    <p className="varsel">
                      Kartet har ikke noe omriss i terrenget, og kan ikke gis til andre.{' '}
                      {erOcadfil(valgtKart)
                        ? 'Er det ikke georeferert, georeferer det med «Georeferer kartet …» under «Fila». Lagt inn før omrisset fantes? Prøv «Finn omrisset».'
                        : 'Er det ikke georeferert, retter du det i OpenOrienteering Mapper og bytter fila. Lagt inn før omrisset fantes? Prøv «Finn omrisset» under «Fila».'}
                    </p>
                  )}

                  <section className="kartarkiv-bolk">
                    <h4>Hvem ser kartet</h4>
                    {valgtKart.bareSe ? (
                      <p className="svak">
                        Kartet er privat for {valgtKart.privatForNavn}, som har gitt det til deg. Du
                        kan bruke det, men ikke endre det.
                      </p>
                    ) : (
                      <>
                        {valgtKart.privatForNavn && (
                          <p className="svak">
                            Privat for {valgtKart.privatForNavn}. Du kan endre det fordi
                            superadmin-modus er på.
                          </p>
                        )}
                        <Synlighet
                          verdi={valgtKart.synlig}
                          utenOmriss={!valgtKart.omriss}
                          disabled={jobber}
                          onEndre={(synlig) => void endre(valgtKart, { synlig })}
                        />
                        <Kartmottakere
                          key={valgtKart.id}
                          config={config}
                          mottakere={valgtKart.mottakere ?? []}
                          utenOmriss={!valgtKart.omriss}
                          disabled={jobber}
                          onGi={(m) => void endreMottakere(valgtKart, { gi: [m] })}
                          onTa={(m) =>
                            m.brukerId !== undefined &&
                            void endreMottakere(valgtKart, { ta: [m.brukerId] })
                          }
                        />
                      </>
                    )}
                  </section>

                  <BareLes på={valgtKart.bareSe}>
                  <Opplysningsskjema
                    id="rediger"
                    verdier={utkast}
                    onEndre={setUtkast}
                    kart={kart}
                    forKart={valgtKart.id}
                    målestokk={valgtKart.målestokk}
                    disabled={jobber}
                    etterEierskap={
                      <Grunneierbolk
                        id="rediger"
                        grunneiere={utkast.grunneiere}
                        onEndre={(grunneiere) => setUtkast({ ...utkast, grunneiere })}
                        disabled={jobber}
                        kanHente={!!valgtKart.omriss}
                        onHent={() => {
                          if (valgtKart.omriss) {
                            void hentGrunneiere(valgtKart.id, valgtKart.omriss, utkast.grunneiere, (grunneiere) =>
                              setUtkast((u) => (u ? { ...u, grunneiere } : u)),
                            )
                          }
                        }}
                        ikkeFunnet={
                          eiendommerFor(valgtKart.id)
                            ? ikkeFunnet(utkast.grunneiere, eiendommerFor(valgtKart.id)!.liste)
                            : undefined
                        }
                        avkortet={eiendommerFor(valgtKart.id)?.avkortet}
                        områder={eiendommerFor(valgtKart.id)?.områder}
                        områdefeil={eiendommerFor(valgtKart.id)?.områdefeil}
                        uthevet={uthevetEiendom}
                        onUthev={setUthevetEiendom}
                        grense={småGrense}
                        onGrense={setSmåGrense}
                        filnavn={valgtKart.navn}
                      />
                    }
                    normknapper={
                      <div className="knapperad">
                        <button
                          type="button"
                          className="liten"
                          disabled={jobber}
                          onClick={() => void lesNormFor(valgtKart)}
                        >
                          Les normen fra fila
                        </button>
                      </div>
                    }
                  />
                  </BareLes>

                  {!valgtKart.bareSe && (
                  <section className="kartarkiv-bolk">
                    <h4>Fila</h4>
                    <label
                      className={`filfelt kompakt ${byttslipp.over ? 'over' : ''}`}
                      {...byttslipp.props}
                    >
                      <input
                        type="file"
                        accept=".ocd,.omap,.xmap"
                        disabled={jobber}
                        onChange={(e) => {
                          byttFil(valgtKart, e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                      Bytt fila: trykk eller slipp en ny utgave av kartet her
                    </label>
                    <div className="knapperad">
                      {erOcadfil(valgtKart) && (
                        <button
                          className={valgtKart.omriss ? undefined : 'primar'}
                          disabled={jobber}
                          onClick={() => {
                            if (
                              !valgtKart.omriss ||
                              confirm(
                                'Kartet er alt georeferert. Georeferere det på nytt, med punkter du peker ut selv?',
                              )
                            ) {
                              void georeferer(valgtKart)
                            }
                          }}
                        >
                          <Crosshair aria-hidden />{' '}
                          {valgtKart.omriss ? 'Georeferer på nytt …' : 'Georeferer kartet …'}
                        </button>
                      )}
                      {/* Også for et kart med omriss: et som ble lagt inn før omrisset
                          fulgte høydekurvene, har bare rektangelet rundt fila. */}
                      <button disabled={jobber} onClick={() => void finnOmrissFor(valgtKart)}>
                        {valgtKart.omriss ? 'Finn omrisset på nytt' : 'Finn omrisset'}
                      </button>
                      <button
                        className="fare"
                        disabled={jobber}
                        aria-label={`Ta ${valgtKart.navn} ut av kartarkivet`}
                        onClick={() => fjern(valgtKart)}
                      >
                        Fjern fra arkivet
                      </button>
                    </div>
                  </section>
                  )}
                </div>

                {endret && (
                  <div className="kartarkiv-fot">
                    <div className="knapperad">
                      <button
                        className="primar"
                        disabled={jobber || !utkast.navn.trim() || !utkast.filnavn.trim()}
                        onClick={() => void lagreUtkast(valgtKart)}
                      >
                        Lagre endringene
                      </button>
                      <button
                        disabled={jobber}
                        onClick={() => setUtkast(opplysningerFor(valgtKart))}
                      >
                        Angre
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                {!liste && !feil && <p className="hjelp">Henter …</p>}
                {liste && kart.length === 0 && (
                  <>
                    <p className="hjelp">
                      Arkivet er tomt. Legg ut bakgrunnskart her, så kan de velges når et nytt
                      løp lages. Kartene må være georeferert, så de står riktig i
                      oversiktskartet.
                    </p>
                    {filvelger('Trykk eller slipp kartfila her (.ocd, .omap)', 'filfelt')}
                  </>
                )}
                {liste && kart.length > 0 && (
                  <>
                    {synlige.length === 0 ? (
                      <p className="hjelp">
                        {slag
                          ? `Ingen ${KARTSLAG.find((s) => s.verdi === slag)?.navn.toLowerCase()}kart passer.`
                          : 'Ingen kart passer søket.'}
                      </p>
                    ) : (
                      <ul className="kartarkivliste" aria-label="Kartene">
                        {synlige.map((k) => {
                          const mangler = manglerMåMed(k)
                          return (
                            <li key={k.id}>
                              <button
                                type="button"
                                className="kartarkivrad"
                                onClick={() => velg(k.id)}
                              >
                                <span
                                  className="kartslag-prikk"
                                  style={{ background: slagfarge(kartslag(k)) }}
                                  title={KARTSLAG.find((s) => s.verdi === kartslag(k))?.navn}
                                  aria-hidden
                                />
                                <span className="kartarkivrad-navn">
                                  <strong>{k.navn}</strong>
                                  <small className="svak">
                                    {[
                                      normnavn(k),
                                      k.målestokk ? målestokkTekst(k.målestokk) : '',
                                      kartinfoLinje(k.kartinfo) || k.beskrivelse,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ') || k.filnavn}
                                  </small>
                                </span>
                                <span className="kartarkivrad-merker">
                                  {mangler.length > 0 && (
                                    <span
                                      className="kartarkiv-brikke advarsel"
                                      title={`Mangler: ${mangler.join(', ')}`}
                                    >
                                      Mangler {mangler.length}
                                    </span>
                                  )}
                                  {!k.omriss && (
                                    <span className="kartarkiv-brikke advarsel">
                                      Ikke georeferert
                                    </span>
                                  )}
                                  {k.synlig === 'admin' && (
                                    <span className="kartarkiv-brikke">Bare admin</span>
                                  )}
                                  {k.synlig === 'privat' && (
                                    <span className="kartarkiv-brikke">
                                      {k.privatForNavn ? `Privat for ${k.privatForNavn}` : 'Privat'}
                                    </span>
                                  )}
                                  {!!k.mottakere?.length && (
                                    <span
                                      className="kartarkiv-brikke"
                                      title={`Gitt til ${k.mottakere.map((m) => m.navn).join(', ')}`}
                                    >
                                      Gitt til {k.mottakere.length}
                                    </span>
                                  )}
                                  {k.deltMedMeg && (
                                    <span className="kartarkiv-brikke">Gitt til deg</span>
                                  )}
                                  {k.annenEier && (
                                    <span className="kartarkiv-brikke avtale">
                                      {k.bruksavtale ? 'Bruksavtale' : 'Annen klubb, uten avtale'}
                                    </span>
                                  )}
                                  {k.utsnittAv && (
                                    <span className="kartarkiv-brikke">Utsnitt</span>
                                  )}
                                </span>
                                <ChevronRight className="kartarkivrad-pil" aria-hidden />
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                    {filvelger(
                      'Trykk eller slipp en kartfil her for å legge den til',
                      'filfelt kompakt',
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {georefering && (
        <Portal>
          <Suspense fallback={null}>
            <GeorefDialog
              navn={georefering.kart.navn}
              buffer={georefering.png}
              størrelse={{ bredde: georefering.bilde.bredde, høyde: georefering.bilde.høyde }}
              målestokk={georefering.målestokk}
              // Målestokken står i fila: punktene skal bare dreie og flytte kartet.
              dpi={bildeDpi(georefering.bilde)}
              dpiFra="kartfila"
              omtrent={omtrentFor(georefering.kart, kart)}
              sisteVisning={null}
              egenPosisjon={null}
              onFerdig={(plassering) => georeferert(georefering, plassering.punkter)}
              onClose={() => setGeorefering(null)}
            />
          </Suspense>
        </Portal>
      )}
    </div>
  )
}

/**
 * Der kartet omtrent ligger, til startutsnittet i bakgrunnskartet: kartet det
 * er et utsnitt av, eller midten av de andre kartene i arkivet.
 */
function omtrentFor(k: Arkivkart, alle: Arkivkart[]): { lat: number; lon: number } | null {
  const stort = k.utsnittAv ? alle.find((x) => x.id === k.utsnittAv)?.omriss : null
  const omriss = stort ? [stort] : alle.flatMap((x) => (x.omriss ? [x.omriss] : []))
  if (omriss.length === 0) return null
  const midter = omriss.map(omrissMidt)
  return {
    lon: midter.reduce((sum, [lon]) => sum + lon, 0) / midter.length,
    lat: midter.reduce((sum, [, lat]) => sum + lat, 0) / midter.length,
  }
}

/** Id-en det nye kartet har i oversiktskartet før det er lastet opp. */
const NY = '__ny__'

/** «Hvem ser kartet» som en veksler. Uten omriss kan kartet ikke gis til alle. */
function Synlighet({
  verdi,
  utenOmriss,
  disabled,
  onEndre,
}: {
  verdi: Kartsynlighet
  utenOmriss: boolean
  disabled: boolean
  onEndre: (s: Kartsynlighet) => void
}) {
  return (
    <>
      <div className="veksler" role="group" aria-label="Hvem ser kartet">
        {KARTSYNLIGHETER.map((s) => (
          <button
            key={s.verdi}
            type="button"
            aria-pressed={verdi === s.verdi}
            disabled={disabled || (s.verdi === 'alle' && utenOmriss)}
            onClick={() => verdi !== s.verdi && onEndre(s.verdi)}
          >
            {s.navn}
          </button>
        ))}
      </div>
      {verdi === 'privat' && (
        <p className="svak">
          Bare du ser kartet, og de du gir det til under. De andre administratorene ser det ikke,
          og ingen andre kan endre det.
        </p>
      )}
    </>
  )
}
