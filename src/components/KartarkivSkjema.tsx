import type { ReactNode } from 'react'
import {
  ARKIVNORMER,
  type Arkivkart,
  arkivfelt,
  type Arkivnorm,
  egetKlubbnavn,
  erEgenKlubb,
  kanVæreUtsnittAv,
  KARTSLAG,
  kartslag,
  lesArkivnorm,
  MAKS_MERKNADER,
  MAKS_NORMANNET,
  slagfarge,
} from '../lib/kartarkiv'
import { type Kartinfo, rensKartinfo, utenArkvalg } from '../lib/kartinfo'
import { målestokkTekst } from '../lib/kartnorm'
import { Kartarbeidsliste } from './KartinfoDialog'
import { useKlubbensFarger } from '../lib/klubbensFarger'
import { medKart } from '../lib/klubbfarger'
import { type Grunneier, rensGrunneiere } from '../lib/grunneiere'
import { useKlubbprofil } from '../lib/klubbprofil'

/**
 * Alt som står om et kart i kartarkivet og skrives inn av administratoren, i
 * ett skjema: det som må med, det som bør med, resten, og eierskapet. Felles
 * for et nytt kart og et som alt ligger i arkivet. Se `arkivfelt` i
 * `lib/kartarkiv.ts`.
 */
export interface Opplysninger {
  navn: string
  filnavn: string
  beskrivelse: string
  merknader: string
  norm: Arkivnorm | null
  normAnnet: string
  /** Kartopplysningene som følger med inn i løpet, uten valget for arket (`utenArkvalg`). */
  kartinfo: Kartinfo
  utsnittAv: string | null
  /** En annen klubb eier kartet. Krysses av når karteieren ikke er klubben selv. */
  annenEier: boolean
  /** Vi har en bruksavtale med eieren. Gjelder bare når `annenEier`. */
  bruksavtale: boolean
  /** Klubbens fargeoppsett som er anbefalt for kartet, se `lib/klubbfarger.ts`. */
  fargeoppsett: string[]
  /** Eiendommene og eierne, se `lib/grunneiere.ts`. */
  grunneiere: Grunneier[]
}

export function opplysningerFor(k: Arkivkart): Opplysninger {
  return {
    navn: k.navn,
    filnavn: k.filnavn,
    beskrivelse: k.beskrivelse,
    merknader: k.merknader,
    norm: k.norm,
    normAnnet: k.normAnnet,
    kartinfo: utenArkvalg(k.kartinfo) ?? {},
    utsnittAv: k.utsnittAv,
    annenEier: k.annenEier,
    bruksavtale: k.bruksavtale,
    fargeoppsett: k.fargeoppsett ?? [],
    grunneiere: k.grunneiere ?? [],
  }
}

/** Opplysningene slik de lagres: trimmet, og kartopplysningene renset. */
export function lagringsform(o: Opplysninger) {
  return {
    navn: o.navn.trim(),
    filnavn: o.filnavn.trim(),
    beskrivelse: o.beskrivelse.trim(),
    merknader: o.merknader.trim(),
    norm: o.norm,
    normAnnet: o.norm === 'annet' ? o.normAnnet.trim() : '',
    kartinfo: utenArkvalg(rensKartinfo(o.kartinfo)),
    utsnittAv: o.utsnittAv,
    annenEier: o.annenEier,
    bruksavtale: o.annenEier && o.bruksavtale,
    fargeoppsett: [...o.fargeoppsett].sort(),
    grunneiere: rensGrunneiere(o.grunneiere),
  }
}

export function likeOpplysninger(a: Opplysninger, b: Opplysninger): boolean {
  return JSON.stringify(lagringsform(a)) === JSON.stringify(lagringsform(b))
}

/** Feltene i `arkivfelt` regnet av det som står i skjemaet nå. */
export function skjemafelt(o: Opplysninger) {
  return arkivfelt({ ...o, kartinfo: rensKartinfo(o.kartinfo) })
}

export function Opplysningsskjema({
  id,
  verdier,
  onEndre,
  kart,
  forKart = null,
  målestokk,
  normFraFil,
  disabled,
  normknapper,
  etterEierskap,
}: {
  id: string
  verdier: Opplysninger
  onEndre: (verdier: Opplysninger) => void
  /** Kartene i arkivet, til «Utsnitt av et større kart». */
  kart: Arkivkart[]
  /** Kartet skjemaet gjelder, eller `null` for et nytt. */
  forKart?: string | null
  målestokk: number | null
  /** Normen fila foreslo, når den nettopp er lest. */
  normFraFil?: Arkivnorm | null
  disabled: boolean
  /** Knapper under normen, som «Les normen fra fila». */
  normknapper?: ReactNode
  /** Bolken etter «Eierskap og merknader»: grunneierne (`Grunneierbolk`). */
  etterEierskap?: ReactNode
}) {
  const info = verdier.kartinfo
  const profil = useKlubbprofil()
  const settInfo = (felt: Partial<Kartinfo>) =>
    onEndre({ ...verdier, kartinfo: { ...info, ...felt } })
  const felt = skjemafelt(verdier)
  const mangler = (navn: string) => felt.må.some((f) => f.navn === navn && !f.fylt)
  const tekstfelt = (
    navn: string,
    etikett: string,
    verdi: string,
    endre: (v: string) => void,
    valg: { placeholder?: string; inputMode?: 'numeric' | 'decimal'; må?: boolean } = {},
  ) => (
    <div className={`felt${valg.må && mangler(navn) ? ' mangler' : ''}`}>
      <label htmlFor={`${id}-${navn}`}>
        {etikett}
        {valg.må && <span className="må-merke"> *</span>}
      </label>
      <input
        id={`${id}-${navn}`}
        type="text"
        autoComplete="off"
        inputMode={valg.inputMode}
        placeholder={valg.placeholder}
        value={verdi}
        disabled={disabled}
        onChange={(e) => endre(e.target.value)}
      />
    </div>
  )

  return (
    <>
      <Utfylling verdier={verdier} />

      <section className="kartarkiv-bolk">
        <h4>Må med</h4>
        <div className="kartarkiv-to">
          {tekstfelt('Navn i arkivet', 'Navn i arkivet', verdier.navn, (navn) => onEndre({ ...verdier, navn }), {
            må: true,
          })}
          {tekstfelt('Filnavn', 'Filnavn', verdier.filnavn, (filnavn) => onEndre({ ...verdier, filnavn }), {
            må: true,
          })}
        </div>
        <Normvelger
          id={id}
          norm={verdier.norm}
          normAnnet={verdier.normAnnet}
          målestokk={målestokk}
          fraFil={normFraFil}
          mangler={mangler('Kartnorm')}
          disabled={disabled}
          onNorm={(norm) => onEndre({ ...verdier, norm })}
          onNormAnnet={(normAnnet) => onEndre({ ...verdier, normAnnet })}
        />
        {normknapper}
        {tekstfelt(
          'Karteier',
          'Karteier',
          info.karteier ?? '',
          (karteier) => {
            // Er eieren en annen enn klubben selv, er det en annen klubbs kart.
            const egen = erEgenKlubb(karteier, profil)
            onEndre({
              ...verdier,
              kartinfo: { ...info, karteier },
              annenEier: egen === null ? verdier.annenEier : !egen,
            })
          },
          { placeholder: egetKlubbnavn(profil) ?? 'f.eks. Heimby OK', må: true },
        )}
        <Eierskap
          annenEier={verdier.annenEier}
          bruksavtale={verdier.bruksavtale}
          disabled={disabled}
          onAnnenEier={(annenEier) => onEndre({ ...verdier, annenEier })}
          onBruksavtale={(bruksavtale) => onEndre({ ...verdier, bruksavtale })}
        />
        <div className="kartarkiv-to">
          {tekstfelt(
            'Ekvidistanse',
            'Ekvidistanse (meter)',
            info.ekvidistanse ?? '',
            (ekvidistanse) => settInfo({ ekvidistanse }),
            { placeholder: 'f.eks. 5', inputMode: 'decimal', må: true },
          )}
          {tekstfelt('Utgitt år', 'Utgitt år', info.utgitt ?? '', (utgitt) => settInfo({ utgitt }), {
            placeholder: 'f.eks. 2019',
            inputMode: 'numeric',
            må: true,
          })}
        </div>
      </section>

      <section className="kartarkiv-bolk">
        <h4>Bør med</h4>
        <div className="kartarkiv-to">
          {tekstfelt('Kartnavn', 'Kartnavn, slik det står på kartet', info.navn ?? '', (navn) =>
            settInfo({ navn }),
          )}
          {tekstfelt('Revidert år', 'Revidert år', info.revidert ?? '', (revidert) => settInfo({ revidert }), {
            placeholder: 'f.eks. 2024',
            inputMode: 'numeric',
          })}
        </div>
        <div className="felt">
          <label>Hvem har laget kartet</label>
          <p className="hjelp">
            Én linje for hver omgang: konstruksjon, synfaring, rentegning og revisjon, med hvem og
            når. Hvert løp velger selv om det trykkes på arket.
          </p>
          <Kartarbeidsliste
            arbeid={info.arbeid ?? []}
            onEndre={(arbeid) => settInfo({ arbeid })}
          />
        </div>
      </section>

      <section className="kartarkiv-bolk">
        <h4>Mer om kartet</h4>
        <div className="felt">
          <label htmlFor={`${id}-beskrivelse`}>Beskrivelse</label>
          <input
            id={`${id}-beskrivelse`}
            type="text"
            autoComplete="off"
            placeholder="Sprintkart for sentrum"
            value={verdier.beskrivelse}
            disabled={disabled}
            onChange={(e) => onEndre({ ...verdier, beskrivelse: e.target.value })}
          />
        </div>
        <label className="avkryss">
          <input
            type="checkbox"
            checked={!!info.godkjent}
            disabled={disabled}
            onChange={(e) => settInfo({ godkjent: e.target.checked })}
          />
          Kartet er godkjent av kretsen
        </label>
        {info.godkjent && (
          <div className="kartarkiv-to">
            {tekstfelt('Godkjent av', 'Godkjent av', info.godkjentAv ?? '', (godkjentAv) =>
              settInfo({ godkjentAv }),
              { placeholder: 'f.eks. Heimby o-krets' },
            )}
            {tekstfelt('Godkjent år', 'Godkjent år', info.godkjentÅr ?? '', (godkjentÅr) =>
              settInfo({ godkjentÅr }),
              { placeholder: 'f.eks. 2020 eller 04/11' },
            )}
          </div>
        )}
      </section>

      <section className="kartarkiv-bolk">
        <h4>Eierskap og merknader</h4>
        <Utsnittvelger
          id={id}
          kart={kart}
          forKart={forKart}
          utsnittAv={verdier.utsnittAv}
          disabled={disabled}
          onUtsnitt={(utsnittAv) => onEndre({ ...verdier, utsnittAv })}
        />
        <div className="felt">
          <label htmlFor={`${id}-merknader`}>
            {verdier.annenEier && verdier.bruksavtale ? 'Merknader om avtalen og kartet' : 'Merknader'}
          </label>
          <textarea
            id={`${id}-merknader`}
            rows={4}
            maxLength={MAKS_MERKNADER}
            disabled={disabled}
            placeholder={
              verdier.annenEier && verdier.bruksavtale
                ? 'Kontaktperson, vilkårene i avtalen (hva vi kan bruke kartet til), hvor lenge den gjelder …'
                : verdier.annenEier
                  ? 'Kontaktperson hos eieren, hva vi har lov til uten avtale …'
                  : 'Kontaktperson, hva som er nytt i kartet …'
            }
            value={verdier.merknader}
            onChange={(e) => onEndre({ ...verdier, merknader: e.target.value })}
          />
        </div>
      </section>

      {etterEierskap}

      <Fargeoppsettvalg
        valgt={verdier.fargeoppsett}
        disabled={disabled}
        onEndre={(fargeoppsett) => onEndre({ ...verdier, fargeoppsett })}
      />
    </>
  )
}

/**
 * Hvor fullstendige opplysningene er: det som må med og mangler (rødt), og
 * det som bør med og mangler (gult). Står øverst i skjemaet.
 */
function Utfylling({ verdier }: { verdier: Opplysninger }) {
  const { må, bør } = skjemafelt(verdier)
  const alle = [...må, ...bør]
  const fylt = alle.filter((f) => f.fylt).length
  const manglerMå = må.filter((f) => !f.fylt)
  const manglerBør = bør.filter((f) => !f.fylt)
  return (
    <div className={`kartarkiv-utfylling${manglerMå.length > 0 ? ' mangler' : ''}`} role="status">
      <div className="kartarkiv-utfylling-linje">
        <strong>
          {manglerMå.length > 0
            ? `${manglerMå.length} av det som må med, mangler`
            : manglerBør.length > 0
              ? 'Det som må med, er fylt inn'
              : 'Alle opplysningene er fylt inn'}
        </strong>
        <span className="svak">
          {fylt} av {alle.length}
        </span>
      </div>
      <div className="kartarkiv-utfylling-stolpe" aria-hidden>
        <span style={{ width: `${(fylt / alle.length) * 100}%` }} />
      </div>
      {(manglerMå.length > 0 || manglerBør.length > 0) && (
        <div className="kartarkiv-utfylling-felt">
          {manglerMå.map((f) => (
            <span key={f.navn} className="kartarkiv-brikke advarsel">
              {f.navn}
            </span>
          ))}
          {manglerBør.map((f) => (
            <span key={f.navn} className="kartarkiv-brikke bør">
              {f.navn}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Normen kartet er tegnet etter: en nedtrekksliste gruppert i skog, sprint og
 * annet, og et felt for hvilken når den er «Annen norm, eller ingen». Under
 * står målestokken fra fila, og om normen er lest derfra.
 */
function Normvelger({
  id,
  norm,
  normAnnet,
  målestokk,
  fraFil,
  mangler,
  disabled,
  onNorm,
  onNormAnnet,
}: {
  id: string
  norm: Arkivnorm | null
  normAnnet: string
  målestokk: number | null
  fraFil?: Arkivnorm | null
  mangler: boolean
  disabled: boolean
  onNorm: (norm: Arkivnorm | null) => void
  onNormAnnet: (tekst: string) => void
}) {
  const navn = (n: Arkivnorm | null | undefined) => ARKIVNORMER.find((x) => x.verdi === n)?.navn
  return (
    <>
      <div className={`felt${mangler ? ' mangler' : ''}`}>
        <label htmlFor={`${id}-norm`}>
          Kartnorm<span className="må-merke"> *</span>
        </label>
        <select
          id={`${id}-norm`}
          value={norm ?? ''}
          disabled={disabled}
          style={
            norm
              ? { boxShadow: `inset 4px 0 0 ${slagfarge(kartslag({ norm, målestokk }))}` }
              : undefined
          }
          onChange={(e) => onNorm(lesArkivnorm(e.target.value))}
        >
          <option value="">Velg normen …</option>
          {KARTSLAG.map((s) => (
            <optgroup key={s.verdi} label={s.navn}>
              {ARKIVNORMER.filter((n) => n.slag === s.verdi).map((n) => (
                <option key={n.verdi} value={n.verdi}>
                  {n.navn}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      {norm === 'annet' && (
        <div className="felt">
          <label htmlFor={`${id}-normannet`}>Hvilken norm</label>
          <input
            id={`${id}-normannet`}
            type="text"
            autoComplete="off"
            maxLength={MAKS_NORMANNET}
            placeholder="Skolekart, ISOM 1990, turorientering …"
            value={normAnnet}
            disabled={disabled}
            onChange={(e) => onNormAnnet(e.target.value)}
          />
        </div>
      )}
      <p className="hjelp">
        {målestokk
          ? `Fila er tegnet i ${målestokkTekst(målestokk)}.`
          : 'Målestokken er ikke lest av fila.'}{' '}
        {fraFil
          ? norm === fraFil
            ? 'Normen er lest av fila (målestokken og symbolnumrene) — velg en annen om den ikke stemmer.'
            : `Fila tyder på ${navn(fraFil)}.`
          : fraFil === null && målestokk
            ? 'Målestokken passer ikke med noen av normene, så velg den selv.'
            : ''}
      </p>
    </>
  )
}

/**
 * Hvem som eier kartet: en annen klubb (krysset av av seg selv når
 * karteieren ikke er klubben selv, se `erEgenKlubb`), og om vi da har en
 * bruksavtale med den. Vilkårene står i merknadene.
 */
function Eierskap({
  annenEier,
  bruksavtale,
  disabled,
  onAnnenEier,
  onBruksavtale,
}: {
  annenEier: boolean
  bruksavtale: boolean
  disabled: boolean
  onAnnenEier: (på: boolean) => void
  onBruksavtale: (på: boolean) => void
}) {
  return (
    <div className="kartarkiv-eierskap">
      <label className="avkryss">
        <input
          type="checkbox"
          checked={annenEier}
          disabled={disabled}
          onChange={(e) => onAnnenEier(e.target.checked)}
        />
        <span>
          En annen klubb eier kartet
          <small>Står bare framme bak «Andre klubbers kart».</small>
        </span>
      </label>
      {annenEier && (
        <label className="avkryss kartarkiv-avtale">
          <input
            type="checkbox"
            checked={bruksavtale}
            disabled={disabled}
            onChange={(e) => onBruksavtale(e.target.checked)}
          />
          <span>
            Vi har en bruksavtale for kartet
            <small>Vilkårene skrives i merknadene under «Eierskap og merknader».</small>
          </span>
        </label>
      )}
    </div>
  )
}

/**
 * «Utsnitt av» (et større kart i arkivet). Bare kartene det kan være et
 * utsnitt av, står i lista (`kanVæreUtsnittAv`).
 */
function Utsnittvelger({
  id,
  kart,
  forKart = null,
  utsnittAv,
  disabled,
  onUtsnitt,
}: {
  id: string
  kart: Arkivkart[]
  forKart?: string | null
  utsnittAv: string | null
  disabled: boolean
  onUtsnitt: (id: string | null) => void
}) {
  const mulige = kart.filter((k) => kanVæreUtsnittAv(forKart, k.id, kart))
  if (mulige.length === 0 && !utsnittAv) return null
  return (
    <div className="felt">
      <label htmlFor={`${id}-utsnitt`}>Utsnitt av et større kart</label>
      <select
        id={`${id}-utsnitt`}
        value={utsnittAv ?? ''}
        disabled={disabled}
        onChange={(e) => onUtsnitt(e.target.value || null)}
      >
        <option value="">Nei, et kart for seg</option>
        {mulige.map((k) => (
          <option key={k.id} value={k.id}>
            {k.navn}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * Klubbens fargeoppsett som er anbefalt for kartet: de står først i «Kartets
 * farger» i utskriften for løp laget av kartet. Oppsettene lagres fra
 * utskriften («Del med klubben …»); her velges bare hvilke som passer.
 */
function Fargeoppsettvalg({
  valgt,
  disabled,
  onEndre,
}: {
  valgt: string[]
  disabled: boolean
  onEndre: (valgt: string[]) => void
}) {
  const { oppsett } = useKlubbensFarger()
  return (
    <section className="kartarkiv-bolk">
      <h4>Fargeoppsett til utskriften</h4>
      {oppsett.length === 0 ? (
        <p className="hjelp">
          Klubben har ingen fargeoppsett ennå. Juster «Kartets farger» i Utskrift, og velg «Del med
          klubben …» der.
        </p>
      ) : (
        <>
          <p className="hjelp">
            De som er krysset av, står først som «Anbefalt for kartet» i Kartets farger i utskriften.
          </p>
          {oppsett.map((o) => (
            <label key={o.id} className="avkryss">
              <input
                type="checkbox"
                checked={valgt.includes(o.id)}
                disabled={disabled}
                onChange={(e) => onEndre(medKart(valgt, o.id, e.target.checked))}
              />
              <span>
                {o.navn}
                {o.beskrivelse && <span className="hjelp"> — {o.beskrivelse}</span>}
              </span>
            </label>
          ))}
        </>
      )}
    </section>
  )
}
