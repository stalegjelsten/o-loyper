import { useState, type ReactNode } from 'react'
import { Dialog } from './Dialog'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Compass,
  Crop,
  FileText,
  Lock,
  Map as MapIcon,
  MapPinned,
  Plus,
  Printer,
  Route,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { ArkHank } from './Ark'
import { Postmarkeringvalg } from './Postmarkeringvalg'
import TreningskartEksempler from './TreningskartEksempler'
import { Framdrift } from './ShareDialog'
import type { DelingsFramdrift, MeldFramdrift } from '../lib/deltarrangement'
import type { Kartkropp } from '../lib/kartkropp'
import { kartinfoLinje, rensKartinfo, type Kartinfo } from '../lib/kartinfo'
import { målestokkTekst } from '../lib/kartnorm'
import { crsLabel } from '../lib/ocadGeoref'
import type { Course, Georef, ProjectedGeoref } from '../lib/types'
import type { Modul } from '../lib/moduler'
import type { Klubbutskrift } from '../lib/klubbprofilformat'
import type { Løpstype } from '../lib/lopstype'
import { postmarkeringsnavn, type Postmarkering } from '../lib/postmarkering'
import type { Brikkesystem } from '../lib/postregister'
import { klubbutskriftDetaljer } from '../lib/trykk/klubbutskrift'

export type VeiviserSteg =
  | 'kart'
  | 'lopstype'
  | 'postmarkering'
  | 'georef'
  | 'utsnitt'
  | 'kartinfo'
  | 'loyper'
  | 'synk'

interface StegDef {
  id: VeiviserSteg
  kort: string
  tittel: string
}

const ALLE_STEG: StegDef[] = [
  { id: 'kart', kort: 'Kart', tittel: 'Kart og grunndata' },
  { id: 'lopstype', kort: 'Løpet', tittel: 'Hva slags løp?' },
  { id: 'postmarkering', kort: 'Poster', tittel: 'Hva står ute på postene?' },
  { id: 'georef', kort: 'Georef', tittel: 'Georeferering' },
  { id: 'utsnitt', kort: 'Utsnitt', tittel: 'Velg kartutsnitt' },
  { id: 'kartinfo', kort: 'Kartinfo', tittel: 'Opplysninger om kartet' },
  { id: 'loyper', kort: 'Løyper', tittel: 'Løyper og klasser' },
  { id: 'synk', kort: 'Synk', tittel: 'Synkronisering og oppsummering' },
]

const SIST_KARTEIER_NØKKEL = 'controlcheck:sist-karteier'

function lesSistKarteier(): string {
  try {
    return localStorage.getItem(SIST_KARTEIER_NØKKEL) ?? ''
  } catch {
    return ''
  }
}

function lagreSistKarteier(verdi: string) {
  try {
    const ren = verdi.trim()
    if (ren) localStorage.setItem(SIST_KARTEIER_NØKKEL, ren)
  } catch {
    // Privat modus eller fullt lager — ikke kritisk.
  }
}

function forslagKartnavn(filnavn: string): string {
  return filnavn
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .trim()
}

function formaterMålM(mål: { bredde: number; høyde: number }): string {
  const fmt = (m: number) =>
    m >= 1000
      ? `${(m / 1000).toFixed(1).replace('.', ',')} km`
      : `${Math.round(m)} m`
  return `${fmt(mål.bredde)} × ${fmt(mål.høyde)}`
}

/** Hva klubbens utskriftsinnstillinger gjør, når profilen ikke beskriver dem selv. */
export function klubbutskriftTekst(k: Klubbutskrift): string {
  const deler: string[] = []
  if (k.modus === 'utskrift') deler.push('ringer og nummer i normens millimeter uansett målestokk')
  else if (k.modus === 'kart') deler.push('ringer og nummer som i kartets egen målestokk')
  if (k.strek !== null || k.perGruppe) deler.push('tynnere streker i noen symbolgrupper')
  if (k.lilla === 'blandet') deler.push('løypetrykket blandet med kartet')
  if (k.løypefarge) deler.push('egen farge på løypetrykket')
  if (k.isom2030Norge) deler.push('stup og skrenter etter Norges forslag til ISOM 2030')
  if (deler.length === 0) return 'Som normen.'
  const tekst = deler.join(', ')
  return `${tekst[0]!.toUpperCase()}${tekst.slice(1)}.`
}

export interface OppsettVeiviserProps {
  /** Steget veiviseren åpner på. */
  startSteg: VeiviserSteg
  /** Om veiviseren ble åpnet rett etter opprettelse av et nytt løp. */
  nyttLøp: boolean
  title: string
  eventDate: string
  mapFileName: string
  courseFileName: string
  mapScale: number
  mapFormat: 'ocad' | 'omap' | 'raster'
  /**
   * Tjenesten et bildekart ble hentet fra (`Rasterplassering.kilde`). Et slikt
   * kart har ingen kartopplysninger, et innskannet o-kart har det.
   */
  bildeFra?: string
  kartStørrelseM: { bredde: number; høyde: number } | null
  kartkropp: Kartkropp | null
  kroppStørrelseM: { bredde: number; høyde: number } | null
  georef: Georef | null
  fromMap: ProjectedGeoref | null
  sjekketOverlegg: boolean
  kartinfo: Kartinfo | null | undefined
  courses: Course[]
  controlCount: number
  erOcadLøypefil: boolean
  kanEndreKart: boolean
  kanEndreLøyper: boolean
  innlogget: boolean
  deltPåServer: boolean
  vert: string | null
  lagring?: 'enhet'
  /** Om treningskart er slått på for arrangementet, se `lib/treningskart.ts`. */
  treningskart?: boolean
  onTreningskart?: (på: boolean) => void
  /**
   * Modulene i arrangementet (`lib/moduler.ts`). Uten Løypelegging er
   * kartopplysningene (som trykkes på arket) og løypesteget borte (og
   * kartopplysningene også for et bilde fra en karttjeneste, `bildeFra`), og
   * veiviseren slutter i Poster; uten Postutsetting slutter den i Løyper.
   */
  moduler?: ReadonlySet<Modul>
  /**
   * Utskriftsinnstillingene klubben har lagt i profilen
   * (`Klubbprofil.utskrift`), som en trening eller et nærløp kan bruke.
   */
  klubbutskrift?: readonly Klubbutskrift[]
  /** Utskriften som står nå: navnet på klubbens innstillinger, `'norm'`, eller `null` for noe annet. */
  utskriftValgt?: string | 'norm' | null
  /** Løpstypen trinnene og streng modus svarer til nå (`løpstypeFor` i lib/lopstype.ts). */
  løpstype?: Løpstype
  /**
   * Tar i bruk løpstypen: trinnene, streng modus og utskriften (navnet på
   * klubbens innstillinger, eller normen). Uten den er steget «Løpet» borte.
   */
  onVelgLøpstype?: (type: Løpstype, utskrift: string | 'norm') => Promise<void>
  /** Hva som står ute på postene (lib/postmarkering.ts), eller `null` når ingen har svart. */
  postmarkering?: Postmarkering | null
  /** Brikkesystemet i klubbens postregister, som da er forslaget. */
  registersystem?: Brikkesystem
  /** Tar i bruk postmarkeringen. Uten den er steget «Poster» borte. */
  onVelgPostmarkering?: (postmarkering: Postmarkering) => Promise<void>
  onStegEndret?: (steg: VeiviserSteg) => void
  onEndreArrangement: () => void
  onByttKart: () => void
  onVisOverlegg: () => void
  onStartKalibrering: () => void
  onStartBeskjæring: () => void
  onFjernBeskjæring: () => Promise<void>
  onLagreKartinfo: (kartinfo: Kartinfo | null) => Promise<void>
  onLeggTilLøyper: (løyper: Array<{ name: string; classes: string[] }>) => Promise<void>
  onLagrePåServer: (meld: MeldFramdrift) => Promise<void>
  onBarePåEnheten: () => void
  onÅpneDeling: () => void
  onFerdig: (mål: 'løyper' | 'felt' | 'lukk') => void
  onClose: () => void
}

/**
 * Stegvis oppsettveiviser for et arrangement.
 *
 * Hjelper løypeleggeren gjennom forarbeidet på kart og oppsett — georeferering,
 * arbeidsområde (kartutsnitt), kartopplysninger, løyper/klasser og synk/personvern —
 * før man går i gang i løypeleggeren. Kan også åpnes senere fra Kart-menyen.
 */
export function OppsettVeiviser({
  startSteg,
  nyttLøp,
  title,
  eventDate,
  mapFileName,
  courseFileName,
  mapScale,
  mapFormat,
  bildeFra,
  kartStørrelseM,
  kartkropp,
  kroppStørrelseM,
  georef,
  fromMap,
  sjekketOverlegg,
  kartinfo,
  courses,
  controlCount,
  erOcadLøypefil,
  kanEndreKart,
  kanEndreLøyper,
  innlogget,
  deltPåServer,
  vert,
  lagring,
  treningskart = false,
  onTreningskart,
  moduler,
  klubbutskrift = [],
  utskriftValgt = null,
  løpstype = 'konkurranse',
  onVelgLøpstype,
  postmarkering = null,
  registersystem,
  onVelgPostmarkering,
  onStegEndret,
  onEndreArrangement,
  onByttKart,
  onVisOverlegg,
  onStartKalibrering,
  onStartBeskjæring,
  onFjernBeskjæring,
  onLagreKartinfo,
  onLeggTilLøyper,
  onLagrePåServer,
  onBarePåEnheten,
  onÅpneDeling,
  onFerdig,
  onClose,
}: OppsettVeiviserProps) {
  const medLøyper = moduler?.has('løyper') ?? true
  const medPoster = moduler?.has('poster') ?? true
  // Kartopplysningene (kartnavn, ekvidistanse, karteier) hører til et o-kart,
  // også et innskannet. Et bilde fra MapAnt, OpenStreetMap, Kartverket eller
  // flyfoto har dem ikke.
  const medKartinfo = medLøyper && !(mapFormat === 'raster' && bildeFra)
  // Det som var i orden da veiviseren åpnet, hoppes over: et kart som alt er
  // georeferert, en løypefil som alt har løyper, og et løp som alt er delt på
  // serveren. Det leses én gang, så et steg ikke forsvinner mens man står i det
  // (etter en kalibrering, når løypene lagres, eller når løpet lastes opp).
  const [iOrden] = useState(() => ({
    georef: Boolean(georef),
    løyper: courses.length > 0,
    synk: deltPåServer,
  }))
  const STEG = ALLE_STEG.filter(
    (s) =>
      !(s.id === 'georef' && iOrden.georef) &&
      !(s.id === 'synk' && iOrden.synk) &&
      (s.id !== 'kartinfo' || medKartinfo) &&
      (s.id !== 'loyper' || (medLøyper && !iOrden.løyper)) &&
      (s.id !== 'lopstype' || Boolean(onVelgLøpstype)) &&
      (s.id !== 'postmarkering' || Boolean(onVelgPostmarkering)),
  )
  const [steg, setStegIntern] = useState<VeiviserSteg>(() => {
    // Er steget den skulle åpne på, hoppet over, går den til det neste (eller
    // det siste, når Synk er hoppet over).
    const fra = ALLE_STEG.findIndex((s) => s.id === startSteg)
    const neste = ALLE_STEG.slice(Math.max(fra, 0)).find((s) => STEG.includes(s))
    return (neste ?? STEG[STEG.length - 1]).id
  })
  const harSteg = (id: VeiviserSteg) => STEG.some((s) => s.id === id)
  /** En rad i oppsummeringen: en lenke til steget, eller bare teksten når steget er hoppet over. */
  const oppsummeringsrad = (id: VeiviserSteg, innhold: ReactNode) =>
    harSteg(id) ? (
      <button type="button" className="lenkeknapp" onClick={() => void gåTilSteg(id)}>
        {innhold}
      </button>
    ) : (
      <span className="lenkeknapp oppsummering-fast">{innhold}</span>
    )
  const [feil, setFeil] = useState<string | null>(null)
  const [lagrer, setLagrer] = useState(false)
  const [synkFramdrift, setSynkFramdrift] = useState<DelingsFramdrift | null>(null)

  // Steg 4: Kartopplysninger
  const [kartinfoVerdier, setKartinfoVerdier] = useState<Kartinfo>(() => ({
    ...(kartinfo ?? {}),
  }))
  const sistKarteier = lesSistKarteier()
  const rensetKartinfo = rensKartinfo(kartinfoVerdier)
  const kartinfoEndret =
    JSON.stringify(rensetKartinfo) !== JSON.stringify(rensKartinfo(kartinfo))
  const kartinfoForhånd = kartinfoLinje(rensetKartinfo)

  // Steg 5: Nye løyper som legges til i veiviseren
  const [nyeLøyper, setNyeLøyper] = useState<Array<{ name: string; classesText: string }>>([])
  const [nyttNavn, setNyttNavn] = useState('')
  const [nyeKlasser, setNyeKlasser] = useState('')

  // Løpet: et løp etter normen, eller en trening eller et nærløp. En trening
  // får klubbens standard for utskriften foreslått; valget tas i bruk når man
  // går videre.
  const [type, setType] = useState<Løpstype>(løpstype)
  const [treningsutskrift, setTreningsutskrift] = useState<string | 'norm'>(() =>
    utskriftValgt && utskriftValgt !== 'norm' && klubbutskrift.some((k) => k.navn === utskriftValgt)
      ? utskriftValgt
      : (klubbutskrift.find((k) => k.standard)?.navn ?? 'norm'),
  )
  const utskriftsnavn = (v: string | 'norm' | null) =>
    v === 'norm' ? 'Som normen (ren forstørrelse)' : v ?? 'Egne innstillinger fra Utskrift'
  const løpstypeTekst =
    type === 'trening'
      ? `Trening eller nærløp${klubbutskrift.length > 0 ? ` · ${treningsutskrift === 'norm' ? 'utskrift som normen' : treningsutskrift}` : ''}`
      : 'Løp der normen skal følges'

  // Hva som står ute på postene. Uten svar står ingenting valgt — det er et
  // spørsmål, ikke en standard — med mindre klubbens postregister sier det.
  const [markering, setMarkering] = useState<Postmarkering | null>(
    postmarkering ?? registersystem ?? null,
  )
  // Det som er lagret. Et forslag fra registeret er ikke et svar før man går
  // videre fra steget, og skal ikke stå som et i oppsummeringen.
  const [lagretMarkering, setLagretMarkering] = useState(postmarkering)

  // Steg 6: Valg for synk (kun relevant når innlogget og ikke allerede på server)
  const [synkValg, setSynkValg] = useState<'server' | 'enhet'>(() =>
    lagring === 'enhet' ? 'enhet' : 'server',
  )

  const settSteg = (neste: VeiviserSteg) => {
    setFeil(null)
    setStegIntern(neste)
    onStegEndret?.(neste)
  }

  const indeks = STEG.findIndex((s) => s.id === steg)
  const aktivDef = STEG[indeks] ?? STEG[0]

  const lagreKartinfoHvisEndret = async (): Promise<boolean> => {
    if (!kanEndreKart || !kartinfoEndret) return true
    setLagrer(true)
    setFeil(null)
    try {
      await onLagreKartinfo(rensetKartinfo)
      if (rensetKartinfo?.karteier) lagreSistKarteier(rensetKartinfo.karteier)
      return true
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Kunne ikke lagre kartopplysninger.')
      return false
    } finally {
      setLagrer(false)
    }
  }

  const lagreNyeLøyperHvisNoen = async (): Promise<boolean> => {
    const klargjorte = nyeLøyper
      .map((l) => ({
        name: l.name.trim(),
        classes: l.classesText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
      }))
      .filter((l) => l.name.length > 0)
    if (klargjorte.length === 0) return true
    setLagrer(true)
    setFeil(null)
    try {
      await onLeggTilLøyper(klargjorte)
      setNyeLøyper([])
      return true
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Kunne ikke lagre løypene.')
      return false
    } finally {
      setLagrer(false)
    }
  }

  const lagreLøpstypeHvisEndret = async (): Promise<boolean> => {
    const utskrift = type === 'trening' ? treningsutskrift : 'norm'
    if (!onVelgLøpstype || (type === løpstype && (type === 'konkurranse' || utskrift === utskriftValgt))) return true
    setLagrer(true)
    setFeil(null)
    try {
      await onVelgLøpstype(type, utskrift)
      return true
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Kunne ikke ta i bruk valget for løpet.')
      return false
    } finally {
      setLagrer(false)
    }
  }

  const lagrePostmarkeringHvisEndret = async (): Promise<boolean> => {
    if (!onVelgPostmarkering || !markering || markering === lagretMarkering) return true
    setLagrer(true)
    setFeil(null)
    try {
      await onVelgPostmarkering(markering)
      setLagretMarkering(markering)
      return true
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Kunne ikke lagre postmarkeringen.')
      return false
    } finally {
      setLagrer(false)
    }
  }

  const gåTilSteg = async (mål: VeiviserSteg) => {
    if (lagrer || synkFramdrift) return
    if (steg === 'kartinfo' && !(await lagreKartinfoHvisEndret())) return
    if (steg === 'loyper' && !(await lagreNyeLøyperHvisNoen())) return
    if (steg === 'lopstype' && !(await lagreLøpstypeHvisEndret())) return
    if (steg === 'postmarkering' && !(await lagrePostmarkeringHvisEndret())) return
    settSteg(mål)
  }

  const neste = async () => {
    if (indeks < STEG.length - 1) {
      await gåTilSteg(STEG[indeks + 1].id)
    }
  }

  const forrige = async () => {
    if (indeks > 0) {
      await gåTilSteg(STEG[indeks - 1].id)
    }
  }

  const leggTilÉnLøype = () => {
    const navn = nyttNavn.trim()
    if (!navn) return
    setNyeLøyper((prev) => [...prev, { name: navn, classesText: nyeKlasser.trim() }])
    setNyttNavn('')
    setNyeKlasser('')
  }

  const fullfør = async (mål: 'løyper' | 'felt' | 'lukk') => {
    if (lagrer || synkFramdrift) return
    setFeil(null)
    if (steg === 'kartinfo' && !(await lagreKartinfoHvisEndret())) return
    if (steg === 'loyper' && !(await lagreNyeLøyperHvisNoen())) return
    if (steg === 'lopstype' && !(await lagreLøpstypeHvisEndret())) return
    if (steg === 'postmarkering' && !(await lagrePostmarkeringHvisEndret())) return

    // Utfør valgt synkronisering fra steg 6 når brukeren er innlogget og ikke allerede har synk på.
    if (steg === 'synk' && innlogget && !deltPåServer && vert) {
      if (synkValg === 'server') {
        setSynkFramdrift({ steg: 'Gjør klar …', andel: null })
        try {
          await onLagrePåServer(setSynkFramdrift)
        } catch (err) {
          setFeil(err instanceof Error ? err.message : String(err))
          setSynkFramdrift(null)
          return
        }
        setSynkFramdrift(null)
      } else {
        onBarePåEnheten()
      }
    }
    onFerdig(mål)
  }

  const formatNavn =
    mapFormat === 'ocad'
      ? 'OCAD (.ocd)'
      : mapFormat === 'omap'
        ? 'OpenOrienteering Mapper'
        : 'Bildekart'

  const harKartinfo = Boolean(rensKartinfo(kartinfo) || rensetKartinfo)
  const harLøyper = courses.length > 0 || nyeLøyper.length > 0

  const stegStatus = (id: VeiviserSteg): 'ok' | 'varsel' | 'tom' => {
    switch (id) {
      case 'kart':
        return 'ok'
      case 'georef':
        return georef ? 'ok' : 'varsel'
      case 'utsnitt':
        return kartkropp ? 'ok' : 'tom'
      case 'kartinfo':
        return harKartinfo ? 'ok' : 'tom'
      case 'loyper':
        return harLøyper ? 'ok' : 'tom'
      case 'lopstype':
        return 'ok'
      case 'postmarkering':
        return lagretMarkering ? 'ok' : 'tom'
      case 'synk':
        return deltPåServer ? 'ok' : 'tom'
    }
  }

  const låst = lagrer || Boolean(synkFramdrift)

  return (
    <Dialog
      label="Oppsettveiviser"
      className="veiviser"
      onClose={låst ? undefined : onClose}
      lukkPåEscape={false}
    >
      <ArkHank onClose={låst ? () => {} : onClose} />

        <div className="veiviser-hode">
          <div>
            <p className="veiviser-overtittel">
              {nyttLøp ? 'Oppsett av nytt løp' : 'Oppsettveiviser'} · Steg {indeks + 1} av {STEG.length}
            </p>
            <h2>{aktivDef.tittel}</h2>
          </div>
          <button
            type="button"
            className="ikonknapp"
            aria-label="Lukk veiviseren"
            disabled={låst}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <nav className="veiviser-steg" aria-label="Steg i veiviseren">
          {STEG.map((s, i) => {
            const status = stegStatus(s.id)
            const aktiv = s.id === steg
            return (
              <button
                key={s.id}
                type="button"
                className={`veiviser-stegknapp ${aktiv ? 'aktiv' : ''} status-${status}`}
                aria-current={aktiv ? 'step' : undefined}
                disabled={låst}
                onClick={() => void gåTilSteg(s.id)}
              >
                <span className="veiviser-nummer" aria-hidden="true">
                  {status === 'ok' && !aktiv ? <Check size={14} /> : i + 1}
                </span>
                <span>{s.kort}</span>
              </button>
            )
          })}
        </nav>

        <div className="veiviser-kropp">
          {steg === 'kart' && (
            <div className="veiviser-bolk">
              <p>
                Her er grunnlaget for løpet. Alt annet i veiviseren er valgfritt — du kan hoppe
                over steg og gjøre dem senere fra <strong>Kart</strong>-menyen.
              </p>
              <dl className="veiviser-fakta">
                <div>
                  <dt>Arrangement</dt>
                  <dd>
                    <strong>{title}</strong> ({eventDate})
                  </dd>
                </div>
                <div>
                  <dt>Bakgrunnskart</dt>
                  <dd>
                    {mapFileName} · {formatNavn}
                  </dd>
                </div>
                <div>
                  <dt>Målestokk</dt>
                  <dd>{målestokkTekst(mapScale)}</dd>
                </div>
                {kartStørrelseM && (
                  <div>
                    <dt>Kartstørrelse</dt>
                    <dd>{formaterMålM(kartStørrelseM)}</dd>
                  </div>
                )}
                <div>
                  <dt>Løypefil</dt>
                  <dd>
                    {courseFileName} ({courses.length} {courses.length === 1 ? 'løype' : 'løyper'},{' '}
                    {controlCount} {controlCount === 1 ? 'post' : 'poster'})
                  </dd>
                </div>
              </dl>
              <div className="knapperad">
                <button type="button" onClick={onEndreArrangement}>
                  Endre navn eller dato
                </button>
                {kanEndreKart && (
                  <button type="button" onClick={onByttKart}>
                    Bytt kartfil
                  </button>
                )}
              </div>
            </div>
          )}

          {steg === 'georef' && (
            <div className="veiviser-bolk">
              {georef ? (
                <>
                  <div className="veiviser-status ok">
                    <Compass aria-hidden="true" />
                    <div>
                      <strong>
                        {georef.kind === 'kalibrering'
                          ? 'Kartet er kalibrert'
                          : mapFormat === 'raster'
                            ? 'Bildekartet er georeferert'
                            : 'Kartet har innebygd georeferering'}
                      </strong>
                      <p className="hjelp">
                        {fromMap
                          ? `${crsLabel(fromMap)} · målestokk ${målestokkTekst(mapScale)}.`
                          : `Målestokk ${målestokkTekst(mapScale)}.`}
                        {sjekketOverlegg && ' Sjekket oppå flyfoto.'}
                      </p>
                    </div>
                  </div>
                  <p>
                    Selv georefererte kart kan av og til ligge noen meter feil eller ha feil
                    koordinatsystem. Legg kartet oppå flyfoto et øyeblikk for å se at stier,
                    bygninger og myrkanter treffer der de skal.
                  </p>
                  <div className="knapperad">
                    <button type="button" className="primar" onClick={onVisOverlegg}>
                      Sjekk oppå flyfoto
                    </button>
                    {kanEndreKart && (
                      <button type="button" onClick={onStartKalibrering}>
                        Kalibrer på nytt
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="veiviser-status varsel">
                    <TriangleAlert aria-hidden="true" />
                    <div>
                      <strong>Kartet mangler georeferering</strong>
                      <p className="hjelp">
                        Appen vet ikke hvor i verden kartet ligger ennå.
                      </p>
                    </div>
                  </div>
                  <p>
                    Uten georeferering kan du fortsatt legge løyper og skrive ut kart, men du får
                    ikke GPS-posisjon i skogen, GPX-eksport eller kart til Garmin-klokka. Du kan
                    kalibrere hjemmefra ved å peke ut 2–3 kjente punkter mot flyfoto eller
                    Kartverket.
                  </p>
                  <div className="knapperad">
                    {kanEndreKart && (
                      <button type="button" className="primar" onClick={onStartKalibrering}>
                        Kalibrer mot bakgrunnskart
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {steg === 'utsnitt' && (
            <div className="veiviser-bolk">
              <div className={`veiviser-status ${kartkropp ? 'ok' : 'noytral'}`}>
                <Crop aria-hidden="true" />
                <div>
                  <strong>
                    {kartkropp ? 'Beskåret arbeidsområde' : 'Hele kartet brukes'}
                  </strong>
                  <p className="hjelp">
                    {kartkropp && kroppStørrelseM
                      ? `Valgt utsnitt: ${formaterMålM(kroppStørrelseM)}${
                          kartStørrelseM ? ` (av ${formaterMålM(kartStørrelseM)})` : ''
                        }.`
                      : kartStørrelseM
                        ? `Kartet dekker ${formaterMålM(kartStørrelseM)}.`
                        : 'Ingen beskjæring er satt.'}
                  </p>
                </div>
              </div>
              <p>
                Store klubbkart dekker ofte mye mer terreng enn ett enkelt løp trenger. Beskjærer
                du til området du skal legge løyper i, blir kartet raskere og ryddigere å jobbe i.
                Originalfila røres ikke, og du kan utvide eller fjerne utsnittet når som helst.
              </p>
              {kanEndreKart && (
                <div className="knapperad">
                  <button type="button" className="primar" onClick={onStartBeskjæring}>
                    {kartkropp ? 'Endre kartutsnitt i kartet' : 'Velg kartutsnitt i kartet'}
                  </button>
                  {kartkropp && (
                    <button
                      type="button"
                      disabled={låst}
                      onClick={() => void onFjernBeskjæring()}
                    >
                      Bruk hele kartet
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {steg === 'kartinfo' && (
            <div className="veiviser-bolk">
              <p>
                Opplysningene trykkes automatisk i tittelfeltet når du skriver ut kartene. Alt er
                valgfritt og kan endres senere under <strong>Kart → Kartopplysninger</strong>.
              </p>
              <div className="felt">
                <label htmlFor="veiviser-kart-navn">Kartnavn</label>
                <input
                  id="veiviser-kart-navn"
                  type="text"
                  autoComplete="off"
                  disabled={!kanEndreKart}
                  placeholder={forslagKartnavn(mapFileName) || 'f.eks. Grimevann'}
                  value={kartinfoVerdier.navn ?? ''}
                  onChange={(e) =>
                    setKartinfoVerdier((v) => ({ ...v, navn: e.target.value }))
                  }
                />
                {!kartinfoVerdier.navn && forslagKartnavn(mapFileName) && kanEndreKart && (
                  <button
                    type="button"
                    className="liten"
                    onClick={() =>
                      setKartinfoVerdier((v) => ({
                        ...v,
                        navn: forslagKartnavn(mapFileName),
                      }))
                    }
                  >
                    Bruk «{forslagKartnavn(mapFileName)}»
                  </button>
                )}
              </div>

              <div className="veiviser-to-felt">
                <div className="felt">
                  <label htmlFor="veiviser-kart-utgitt">Utgitt år</label>
                  <input
                    id="veiviser-kart-utgitt"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    disabled={!kanEndreKart}
                    placeholder="f.eks. 2019"
                    value={kartinfoVerdier.utgitt ?? ''}
                    onChange={(e) =>
                      setKartinfoVerdier((v) => ({ ...v, utgitt: e.target.value }))
                    }
                  />
                </div>
                <div className="felt">
                  <label htmlFor="veiviser-kart-revidert">Revidert år</label>
                  <input
                    id="veiviser-kart-revidert"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    disabled={!kanEndreKart}
                    placeholder="f.eks. 2024"
                    value={kartinfoVerdier.revidert ?? ''}
                    onChange={(e) =>
                      setKartinfoVerdier((v) => ({ ...v, revidert: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="veiviser-to-felt">
                <div className="felt">
                  <label htmlFor="veiviser-kart-ekv">Ekvidistanse (meter)</label>
                  <input
                    id="veiviser-kart-ekv"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={!kanEndreKart}
                    placeholder="f.eks. 5"
                    value={kartinfoVerdier.ekvidistanse ?? ''}
                    onChange={(e) =>
                      setKartinfoVerdier((v) => ({ ...v, ekvidistanse: e.target.value }))
                    }
                  />
                  {kanEndreKart && (
                    <div className="veiviser-hurtigvalg">
                      {['2,5', '5'].map((v) => (
                        <button
                          key={v}
                          type="button"
                          className="liten"
                          onClick={() =>
                            setKartinfoVerdier((k) => ({ ...k, ekvidistanse: v }))
                          }
                        >
                          {v} m
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="felt">
                  <label htmlFor="veiviser-kart-eier">Karteier</label>
                  <input
                    id="veiviser-kart-eier"
                    type="text"
                    autoComplete="off"
                    disabled={!kanEndreKart}
                    placeholder={sistKarteier || 'f.eks. Heimby OK'}
                    value={kartinfoVerdier.karteier ?? ''}
                    onChange={(e) =>
                      setKartinfoVerdier((v) => ({ ...v, karteier: e.target.value }))
                    }
                  />
                  {!kartinfoVerdier.karteier && sistKarteier && kanEndreKart && (
                    <button
                      type="button"
                      className="liten"
                      onClick={() =>
                        setKartinfoVerdier((v) => ({ ...v, karteier: sistKarteier }))
                      }
                    >
                      Bruk «{sistKarteier}»
                    </button>
                  )}
                </div>
              </div>

              <p className="hjelp">
                {kartinfoForhånd ? (
                  <>
                    På utskriften: <strong>{kartinfoForhånd}</strong>
                  </>
                ) : (
                  'Fyll inn det du vet — tomme felt faller bort automatisk.'
                )}
              </p>
            </div>
          )}

          {steg === 'loyper' && (
            <div className="veiviser-bolk">
              {courses.length > 0 && (
                <>
                  <div className="veiviser-status ok">
                    <Route aria-hidden="true" />
                    <div>
                      <strong>
                        {courses.length} {courses.length === 1 ? 'løype er' : 'løyper er'} allerede
                        lagt inn
                      </strong>
                      <p className="hjelp">
                        Du kan legge til flere her, eller redigere dem i løypeleggeren.
                      </p>
                    </div>
                  </div>
                  <ul className="veiviser-løypeliste">
                    {courses.map((c) => {
                      const klasser = c.klasser?.length
                        ? c.klasser.join(', ')
                        : c.undertittel ?? ''
                      return (
                        <li key={c.id}>
                          <strong>{c.name}</strong>
                          {klasser && <span className="hjelp"> · {klasser}</span>}
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}

              {courses.length === 0 && (
                <p>
                  Opprett gjerne løypene du planlegger å legge, så står de klare når du åpner
                  løypeleggeren. Du kan også hoppe over og lage dem underveis.
                </p>
              )}

              {erOcadLøypefil ? (
                <p className="hjelp">
                  Løypefila er i OCAD-format. Nye løyper legges til inne i <strong>Løyper</strong>.
                </p>
              ) : (
                kanEndreLøyper && (
                  <>
                    {nyeLøyper.length > 0 && (
                      <ul className="veiviser-løypeliste ny">
                        {nyeLøyper.map((l, i) => (
                          <li key={`${l.name}-${i}`}>
                            <span>
                              <strong>{l.name}</strong>
                              {l.classesText && (
                                <span className="hjelp"> · {l.classesText}</span>
                              )}
                            </span>
                            <button
                              type="button"
                              className="ikonknapp"
                              aria-label={`Fjern ${l.name}`}
                              onClick={() =>
                                setNyeLøyper((prev) => prev.filter((_, j) => j !== i))
                              }
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="veiviser-ny-løype">
                      <div className="felt">
                        <label htmlFor="veiviser-loype-navn">Løypenavn</label>
                        <input
                          id="veiviser-loype-navn"
                          type="text"
                          autoComplete="off"
                          placeholder="f.eks. A-lang"
                          value={nyttNavn}
                          onChange={(e) => setNyttNavn(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              leggTilÉnLøype()
                            }
                          }}
                        />
                      </div>
                      <div className="felt">
                        <label htmlFor="veiviser-loype-klasser">Klasser (valgfritt)</label>
                        <input
                          id="veiviser-loype-klasser"
                          type="text"
                          autoComplete="off"
                          placeholder="f.eks. H17, D17"
                          value={nyeKlasser}
                          onChange={(e) => setNyeKlasser(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              leggTilÉnLøype()
                            }
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!nyttNavn.trim()}
                        onClick={leggTilÉnLøype}
                      >
                        <Plus size={16} aria-hidden="true" /> Legg til
                      </button>
                    </div>
                  </>
                )
              )}
              {onTreningskart && (
                <label className="avkryss veiviser-treningskart">
                  <input
                    type="checkbox"
                    checked={treningskart}
                    onChange={(e) => onTreningskart(e.target.checked)}
                  />
                  <span>
                    <strong>Jeg skal lage treningskart</strong>
                    <small className="hjelp">
                      {' '}
                      Kurvekart, kart uten nord, golf, smultring, blinde strekk og korridor. Valgene
                      vises da i <strong>Utskrift</strong>. De kan også slås på der senere, ved å åpne
                      bolken «Treningskart».
                    </small>
                  </span>
                </label>
              )}
              {onTreningskart && treningskart && <TreningskartEksempler />}
            </div>
          )}

          {steg === 'lopstype' && (
            <div className="veiviser-bolk">
              <p>
                Er dette et løp der kartnormen skal følges, eller en trening eller et nærløp der det
                ikke er så viktig?
              </p>
              <div className="veiviser-valg" role="radiogroup" aria-label="Hva slags løp">
                <label className={`veiviser-valgkort ${type === 'konkurranse' ? 'valgt' : ''}`}>
                  <input
                    type="radio"
                    name="lopstype"
                    checked={type === 'konkurranse'}
                    onChange={() => setType('konkurranse')}
                    disabled={låst}
                  />
                  <ShieldCheck aria-hidden="true" />
                  <span>
                    <strong>Løp der normen skal følges</strong>
                    <small>
                      Kartet skrives ut som normen sier — alt forstørres like mye fra kartets
                      målestokk
                      {medPoster
                        ? ' — og postene går gjennom alle trinnene i utsettingen, med streng modus (koden tastes ved posten)'
                        : ''}
                      .
                    </small>
                  </span>
                </label>
                <label className={`veiviser-valgkort ${type === 'trening' ? 'valgt' : ''}`}>
                  <input
                    type="radio"
                    name="lopstype"
                    checked={type === 'trening'}
                    onChange={() => setType('trening')}
                    disabled={låst}
                  />
                  <Route aria-hidden="true" />
                  <span>
                    <strong>Trening eller nærløp</strong>
                    <small>
                      Normen er ikke så viktig.
                      {medPoster
                        ? ' Postene får bare trinnene «Satt ut» og «Hentet inn», og streng modus (koden tastes ved posten) og krav om at en annen kontrollerer slås av.'
                        : ''}
                      {klubbutskrift.length > 0 ? ' Kartet kan skrives ut med klubbens utskriftsinnstillinger.' : ''}
                    </small>
                  </span>
                </label>
              </div>
              {type === 'trening' && klubbutskrift.length > 0 && (
                <>
                  <h3>Utskrift</h3>
                  <div className="veiviser-valg" role="radiogroup" aria-label="Utskriftsinnstillinger">
                    {klubbutskrift.map((k) => (
                      <label
                        key={k.navn}
                        className={`veiviser-valgkort ${treningsutskrift === k.navn ? 'valgt' : ''}`}
                      >
                        <input
                          type="radio"
                          name="utskrift-valg"
                          checked={treningsutskrift === k.navn}
                          onChange={() => setTreningsutskrift(k.navn)}
                          disabled={låst}
                        />
                        <Printer aria-hidden="true" />
                        <span>
                          <strong>
                            {k.navn}
                            {k.standard ? ' (klubbens standard)' : ''}
                          </strong>
                          <small>{k.beskrivelse ?? klubbutskriftTekst(k)}</small>
                        </span>
                      </label>
                    ))}
                    <label className={`veiviser-valgkort ${treningsutskrift === 'norm' ? 'valgt' : ''}`}>
                      <input
                        type="radio"
                        name="utskrift-valg"
                        checked={treningsutskrift === 'norm'}
                        onChange={() => setTreningsutskrift('norm')}
                        disabled={låst}
                      />
                      <Printer aria-hidden="true" />
                      <span>
                        <strong>{utskriftsnavn('norm')}</strong>
                        <small>Alt forstørres like mye fra kartets målestokk.</small>
                      </span>
                    </label>
                  </div>
                  {(() => {
                    const k = klubbutskrift.find((u) => u.navn === treningsutskrift)
                    if (!k) return null
                    return (
                      <div className="veiviser-detaljer">
                        <h4>Dette gjør «{k.navn}» med utskriften</h4>
                        <ul>
                          {klubbutskriftDetaljer(k, mapScale).map((linje) => (
                            <li key={linje}>{linje}</li>
                          ))}
                        </ul>
                      </div>
                    )
                  })()}
                </>
              )}
              {type === 'konkurranse' && løpstype === 'konkurranse' && utskriftValgt === null && (
                <p className="hjelp">
                  Utskriften har egne innstillinger fra før. De blir stående.
                </p>
              )}
              <p className="hjelp">
                Alt kan endres senere:
                {medPoster ? ' trinnene og streng modus i «Trinn og sjekklister» i Poster,' : ''} utskriften
                under «Trykk» i <strong>Utskrift</strong>.
              </p>
            </div>
          )}

          {steg === 'postmarkering' && (
            <div className="veiviser-bolk">
              <p>
                Hvordan stempler løperne, og hva henger på postene?
                {medPoster ? ' Svaret avgjør hva appen spør om når postene settes ut og kontrolleres.' : ''}
              </p>
              <Postmarkeringvalg
                valgt={markering}
                onVelg={setMarkering}
                registersystem={registersystem}
                medPoster={medPoster}
                låst={låst}
              />
              <p className="hjelp">
                Er det ikke bestemt ennå, går du bare videre. Det settes og endres under
                «Postmarkering» i Oppsett.
              </p>
            </div>
          )}

          {steg === 'synk' && (
            <div className="veiviser-bolk">
              <div className="veiviser-oppsummering">
                <h3>Oppsummering</h3>
                <ul>
                  <li>
                    {oppsummeringsrad(
                      'georef',
                      <>
                        <Compass size={16} aria-hidden="true" />
                        <span>
                          <strong>Georeferering:</strong>{' '}
                          {georef
                            ? sjekketOverlegg
                              ? 'Klar og sjekket mot flyfoto'
                              : 'Klar'
                            : 'Mangler (kan legges til senere)'}
                        </span>
                      </>,
                    )}
                  </li>
                  <li>
                    {oppsummeringsrad(
                      'utsnitt',
                      <>
                        <Crop size={16} aria-hidden="true" />
                        <span>
                          <strong>Kartutsnitt:</strong>{' '}
                          {kartkropp
                            ? kroppStørrelseM
                              ? `Beskåret (${formaterMålM(kroppStørrelseM)})`
                              : 'Beskåret'
                            : 'Hele kartet'}
                        </span>
                      </>,
                    )}
                  </li>
                  {medKartinfo && (
                  <li>
                    {oppsummeringsrad(
                      'kartinfo',
                      <>
                        <FileText size={16} aria-hidden="true" />
                        <span>
                          <strong>Kartopplysninger:</strong>{' '}
                          {kartinfoForhånd || 'Ikke fylt inn ennå'}
                        </span>
                      </>,
                    )}
                  </li>
                  )}
                  {medLøyper && (
                  <li>
                    {oppsummeringsrad(
                      'loyper',
                      <>
                        <MapIcon size={16} aria-hidden="true" />
                        <span>
                          <strong>Løyper:</strong>{' '}
                          {courses.length > 0
                            ? `${courses.length} ${courses.length === 1 ? 'løype' : 'løyper'}`
                            : 'Ingen ennå (kan lages i løypeleggeren)'}
                        </span>
                      </>,
                    )}
                  </li>
                  )}
                  {harSteg('lopstype') && (
                    <li>
                      {oppsummeringsrad(
                        'lopstype',
                        <>
                          <Printer size={16} aria-hidden="true" />
                          <span>
                            <strong>Løpet:</strong> {løpstypeTekst}
                          </span>
                        </>,
                      )}
                    </li>
                  )}
                  {harSteg('postmarkering') && (
                    <li>
                      {oppsummeringsrad(
                        'postmarkering',
                        <>
                          <MapPinned size={16} aria-hidden="true" />
                          <span>
                            <strong>Postmarkering:</strong>{' '}
                            {lagretMarkering ? postmarkeringsnavn(lagretMarkering) : 'Ikke valgt ennå'}
                          </span>
                        </>,
                      )}
                    </li>
                  )}
                </ul>
              </div>

              <div className="veiviser-synk">
                <h3>Synkronisering og personvern</h3>
                {deltPåServer ? (
                  <div className="veiviser-status ok">
                    <Cloud aria-hidden="true" />
                    <div>
                      <strong>Synkronisering er på</strong>
                      <p className="hjelp">
                        Arrangementet synkroniseres med{' '}
                        <strong>{vert ?? 'serveren'}</strong>. Du kan styre hvem som har tilgang
                        under «Del med klubben».
                      </p>
                      <button
                        type="button"
                        className="lenkeknapp"
                        onClick={onÅpneDeling}
                      >
                        Åpne «Del med klubben»
                      </button>
                    </div>
                  </div>
                ) : innlogget && vert ? (
                  <>
                    <div className="veiviser-valg" role="radiogroup" aria-label="Lagring og synkronisering">
                      <label className={`veiviser-valgkort ${synkValg === 'server' ? 'valgt' : ''}`}>
                        <input
                          type="radio"
                          name="synk-valg"
                          checked={synkValg === 'server'}
                          onChange={() => setSynkValg('server')}
                          disabled={låst}
                        />
                        <Cloud aria-hidden="true" />
                        <span>
                          <strong>Slå på synkronisering (privat på serveren)</strong>
                          <small>
                            Kartet og løypene lagres på <strong>{vert}</strong>, knyttet til din
                            bruker. Du får tilgang fra alle enhetene dine og en kopi hvis noe skjer
                            med denne.
                          </small>
                        </span>
                      </label>

                      <label className={`veiviser-valgkort ${synkValg === 'enhet' ? 'valgt' : ''}`}>
                        <input
                          type="radio"
                          name="synk-valg"
                          checked={synkValg === 'enhet'}
                          onChange={() => setSynkValg('enhet')}
                          disabled={låst}
                        />
                        <CloudOff aria-hidden="true" />
                        <span>
                          <strong>Bare på denne enheten (ingen synkronisering)</strong>
                          <small>
                            Ingenting sendes til serveren. Alt ligger kun lokalt i nettleseren her.
                            Du kan slå på synkronisering senere under «Del med klubben».
                          </small>
                        </span>
                      </label>
                    </div>

                    <div className="veiviser-personvern">
                      <ShieldCheck size={18} aria-hidden="true" />
                      <div>
                        <strong>Personvern og tilgang</strong>
                        <ul>
                          <li>
                            <strong>Privat som standard:</strong> Å slå på synkronisering deler{' '}
                            <em>ikke</em> løypene med noen. Bare du kommer inn, helt til du selv
                            deler nøkkelen eller gir tilgang under «Del med klubben».
                          </li>
                          <li>
                            <strong>Hva som lagres:</strong> Bakgrunnskartet, løyper, poststatus og
                            kommentarer lagres på <strong>{vert}</strong>.
                          </li>
                          <li>
                            <strong>Virker uten dekning:</strong> En lokal kopi ligger alltid på
                            enheten din, så appen fungerer i skogen uten mobildekning.
                          </li>
                        </ul>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="veiviser-personvern">
                    <Lock size={18} aria-hidden="true" />
                    <div>
                      <strong>Lagres bare på denne enheten</strong>
                      <p className="hjelp">
                        Ingenting sendes til noen server nå — kartet og løypene ligger kun lokalt i
                        nettleseren din. Vil du synkronisere mellom enheter eller dele med klubben
                        senere, finner du det under <strong>Del med klubben</strong> i Oppsett.
                      </p>
                    </div>
                  </div>
                )}

                {synkFramdrift && <Framdrift framdrift={synkFramdrift} />}
              </div>
            </div>
          )}

          {feil && <p className="feil">{feil}</p>}
        </div>

        <div className="veiviser-fot">
          <button
            type="button"
            disabled={låst || indeks === 0}
            onClick={() => void forrige()}
          >
            <ChevronLeft size={16} aria-hidden="true" /> Tilbake
          </button>

          <div className="veiviser-fot-hoyre">
            {/* Avslutningen står på det siste steget, som er Synk med mindre
                løpet alt var delt. */}
            {indeks < STEG.length - 1 ? (
              <>
                {nyttLøp && (
                  <button
                    type="button"
                    className="liten"
                    disabled={låst}
                    onClick={() =>
                      void fullfør(
                        medLøyper && (controlCount === 0 || !medPoster) ? 'løyper' : 'felt',
                      )
                    }
                  >
                    Hopp over resten
                  </button>
                )}
                <button
                  type="button"
                  className="primar"
                  disabled={låst}
                  onClick={() => void neste()}
                >
                  {lagrer ? 'Lagrer …' : 'Neste'} <ChevronRight size={16} aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                {nyttLøp && !medLøyper ? (
                  <button
                    type="button"
                    className="primar"
                    disabled={låst}
                    onClick={() => void fullfør('felt')}
                  >
                    {synkFramdrift ? 'Lagrer …' : 'Åpne i Poster'}
                  </button>
                ) : nyttLøp && controlCount > 0 && medPoster ? (
                  <>
                    <button
                      type="button"
                      disabled={låst}
                      onClick={() => void fullfør('løyper')}
                    >
                      Åpne i Løyper
                    </button>
                    <button
                      type="button"
                      className="primar"
                      disabled={låst}
                      onClick={() => void fullfør('felt')}
                    >
                      {synkFramdrift ? 'Lagrer …' : 'Åpne i Poster'}
                    </button>
                  </>
                ) : (
                  <>
                    {!nyttLøp && (
                      <button
                        type="button"
                        disabled={låst}
                        onClick={() => void fullfør('lukk')}
                      >
                        Ferdig
                      </button>
                    )}
                    {medLøyper && (
                      <button
                        type="button"
                        className="primar"
                        disabled={låst}
                        onClick={() => void fullfør('løyper')}
                      >
                        {synkFramdrift
                          ? 'Lagrer …'
                          : nyttLøp
                            ? 'Start løypelegging'
                            : 'Gå til Løyper'}
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
    </Dialog>
  )
}
