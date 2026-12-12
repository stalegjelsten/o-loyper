import { useState } from 'react'
import {
  LUFT_VED_RING_MM,
  NUMMEROMRISS_MM,
  VANLIGE_MALESTOKKER,
  forstørrelse,
  meterITerreng,
  ISOM,
  ISSPROM,
  NORMENS_STØRRELSER,
  erNormensStørrelser,
  mmPåUtskrift,
  målestokkTekst,
  normForMålestokk,
  normmål,
  postringYtreMm,
  type Kartnorm,
  type Paatrykk,
  type PaatrykkModus,
  type Symbolstørrelser,
} from '../lib/kartnorm'

export interface PaatrykkSeksjonProps {
  paatrykk: Paatrykk
  /** Målestokken løypefila selv oppgir, når den gjør det. */
  fraFil?: number
  /** Hvordan løypefila vil ha symbolene målt opp, når den sier det. */
  modusFraFil?: PaatrykkModus
  /** Kartnormen løypefila er satt opp etter, når den sier det. */
  normFraFil?: Kartnorm
  /** Egne størrelser løypefila har, når den har det. */
  størrelserFraFil?: Symbolstørrelser
  /** Navnet på løypefila, slik brukeren kjenner den igjen. */
  filnavn?: string
  onEndre: (neste: {
    utskriftsmålestokk?: number
    modus?: PaatrykkModus
    norm?: Kartnorm
    størrelser?: Symbolstørrelser
    strekluft?: number
    nummeromriss?: number
  }) => void
  /** Tilbake til det løypefila sier. */
  onReset: () => void
  /**
   * Innstillingene gjelder én løype, ikke alle. Da sammenlignes valgene med
   * det som gjelder alle løypene (`felles`), og bare det som er annerledes
   * sendes til `onEndre`. Målestokken vises, men settes i løypeskjemaet.
   */
  løype?: {
    navn: string
    /** Påtrykket alle løypene har, i løypas målestokk. */
    felles: Paatrykk
    /** Om løypa har sin egen målestokk i løypefila. */
    egenMålestokk: boolean
  }
}

/**
 * Innstillinger for løypepåtrykket.
 *
 * Postringens størrelse er ikke pynt: den sier hvor stort området rundt posten
 * er. ISOM oppgir ringen som 5 mm ved 1:15 000, sprintnormen som 6 mm ved
 * 1:4 000, og skal kartet skrives ut i en større målestokk, forstørres
 * symbolene tilsvarende — slik dekker ringen det samme terrenget uansett. Derfor må appen vite hvilken målestokk kartet er
 * tenkt trykket i, ikke bare hvilken kartfila er tegnet i.
 */
export function PaatrykkSeksjon({
  paatrykk,
  fraFil,
  modusFraFil,
  normFraFil,
  størrelserFraFil,
  filnavn,
  onEndre,
  onReset,
  løype,
}: PaatrykkSeksjonProps) {
  const skala = paatrykk.utskriftsmålestokk
  const modus = paatrykk.modus
  const norm = normmål(paatrykk)
  /** Normen uten egne størrelser, som de egne regnes fra. */
  const grunnorm = normmål(norm.norm)
  const filnorm = normFraFil ?? normForMålestokk(paatrykk.kartmålestokk)
  const størrelser = paatrykk.størrelser ?? NORMENS_STØRRELSER
  // Egne størrelser kan godt starte likt med normens; avkrysningen holder
  // feltene framme til de er fylt inn.
  const [egne, settEgne] = useState(!erNormensStørrelser(paatrykk.størrelser))
  const visEgne = egne || !erNormensStørrelser(paatrykk.størrelser)

  const valg = [...new Set([...VANLIGE_MALESTOKKER, skala])].sort((a, b) => b - a)

  /**
   * Lagrer valget — eller sletter overstyringen når det er fila si egen.
   *
   * Stemmer begge valgene med fila, lagres ingenting. Da følger arrangementet
   * fila videre om løypene byttes ut, framfor å bli stående på et tall som var
   * riktig for forrige versjon.
   */
  const endre = (endring: {
    utskriftsmålestokk?: number
    modus?: PaatrykkModus
    norm?: Kartnorm
    størrelser?: Symbolstørrelser
    strekluft?: number
    nummeromriss?: number
  }) => {
    const neste = {
      utskriftsmålestokk: skala,
      modus,
      norm: norm.norm,
      størrelser,
      strekluft: paatrykk.strekluft,
      nummeromriss: paatrykk.nummeromriss,
      ...endring,
    }
    if (løype) {
      // Bare det løypa har annerledes enn de andre, lagres på løypa. Endres
      // det felles siden, følger løypa med i alt den ikke har satt selv.
      const f = løype.felles
      const luft = (v: number | undefined) => v ?? LUFT_VED_RING_MM
      return onEndre({
        ...(neste.modus !== f.modus ? { modus: neste.modus } : {}),
        ...(neste.norm !== normmål(f).norm ? { norm: neste.norm } : {}),
        ...(likeStørrelser(neste.størrelser, f.størrelser) ? {} : { størrelser: neste.størrelser }),
        ...(Math.abs(luft(neste.strekluft) - luft(f.strekluft)) < 1e-6
          ? {}
          : { strekluft: luft(neste.strekluft) }),
        ...((neste.nummeromriss ?? 0) === (f.nummeromriss ?? 0)
          ? {}
          : { nummeromriss: neste.nummeromriss ?? 0 }),
      })
    }
    const sammeNorm = neste.norm === filnorm
    const sammeStørrelser = likeStørrelser(neste.størrelser, størrelserFraFil)
    const somFil =
      neste.utskriftsmålestokk === (fraFil ?? paatrykk.kartmålestokk) &&
      neste.modus === (modusFraFil ?? 'forstørret')
    const egenLuft = {
      ...(neste.strekluft !== undefined ? { strekluft: neste.strekluft } : {}),
      // Omrisset står bare på arrangementet; løypefila har ikke plass til det.
      ...(neste.nummeromriss ? { nummeromriss: neste.nummeromriss } : {}),
    }
    if (somFil && sammeNorm && sammeStørrelser) return onEndre(egenLuft)
    // Normen og størrelsene lagres bare når de er andre enn fila sier, så
    // en ny løypefil med andre størrelser får gjennomslag.
    onEndre({
      utskriftsmålestokk: neste.utskriftsmålestokk,
      modus: neste.modus,
      ...(sammeNorm ? {} : { norm: neste.norm }),
      ...(sammeStørrelser ? {} : { størrelser: neste.størrelser }),
      ...egenLuft,
    })
  }

  /** Et mål i millimeter, slik Purple Pen viser det, gjort om til forhold. */
  const settMål = (felt: keyof Symbolstørrelser, mm: number) => {
    if (!Number.isFinite(mm) || mm <= 0) return
    const grunn =
      felt === 'ring' ? postringYtreMm(grunnorm) : felt === 'strek' ? grunnorm.strek : grunnorm.nummer
    endre({ størrelser: { ...størrelser, [felt]: mm / grunn } })
  }

  return (
    <>
      {løype ? (
        <p className="hjelp">
          «{løype.navn}» skrives ut i {målestokkTekst(skala)}
          {løype.egenMålestokk
            ? ', målestokken løypa har i løypeskjemaet.'
            : ', som de andre løypene. En egen målestokk settes i løypeskjemaet.'}{' '}
          Det du endrer her, gjelder bare denne løypa; resten følger det som
          gjelder alle løypene.
        </p>
      ) : (
        <p className="hjelp">
          Kartfila er tegnet i {målestokkTekst(paatrykk.kartmålestokk)}, og
          påtrykket følger {norm.navn}.
          {fraFil
            ? ` Løypefila${filnavn ? ` «${filnavn}»` : ''} skal skrives ut i ${målestokkTekst(fraFil)}.`
            : ' Løypefila oppgir ingen utskriftsmålestokk.'}
        </p>
      )}

      {!løype && (
      <div className="felt">
        <label htmlFor="utskriftsmalestokk">Utskriftsmålestokk</label>
        <select
          id="utskriftsmalestokk"
          value={skala}
          onChange={(e) => endre({ utskriftsmålestokk: Number(e.target.value) })}
        >
          {valg.map((s) => (
            <option key={s} value={s}>
              {målestokkTekst(s)}
              {s === fraFil ? ' — fra løypefila' : ''}
            </option>
          ))}
        </select>
      </div>
      )}

      <div className="felt">
        <label htmlFor="paatrykksmodus">Symbolstørrelse</label>
        <select
          id="paatrykksmodus"
          value={modus}
          onChange={(e) => endre({ modus: e.target.value as PaatrykkModus })}
        >
          <option value="forstørret">
            Forstørret fra {målestokkTekst(norm.målestokk)}-normen — anbefalt
          </option>
          <option value="kart">Normmål i kartets målestokk</option>
          <option value="utskrift">Fast normmål på utskriften</option>
        </select>
      </div>

      <div className="felt">
        <label htmlFor="kartnorm">Kartnorm</label>
        <select
          id="kartnorm"
          value={norm.norm}
          onChange={(e) => endre({ norm: e.target.value as Kartnorm })}
        >
          {[ISOM, ISSPROM].map((n) => (
            <option key={n.norm} value={n.norm}>
              {n.navn} — {n.norm === 'issprom' ? 'sprint' : 'skog'}
              {løype
                ? n.norm === normmål(løype.felles).norm
                  ? ' — som alle løypene'
                  : ''
                : n.norm === filnorm
                  ? normFraFil
                    ? ' — fra løypefila'
                    : ' — ut fra kartets målestokk'
                  : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="felt">
        <label>
          <input
            type="checkbox"
            checked={!visEgne}
            onChange={(e) => {
              settEgne(!e.target.checked)
              if (e.target.checked) endre({ størrelser: NORMENS_STØRRELSER })
              else if (størrelserFraFil && !erNormensStørrelser(størrelserFraFil)) {
                endre({ størrelser: størrelserFraFil })
              }
            }}
          />{' '}
          Normens størrelser (IOF)
        </label>
      </div>

      {visEgne ? (
        <fieldset className="egne-storrelser">
          <legend>Egne størrelser, i mm ved {målestokkTekst(grunnorm.målestokk)}</legend>
          {(
            [
              ['ring', 'Postring, ytre diameter', postringYtreMm(norm)],
              ['strek', 'Strekbredde', norm.strek],
              ['nummer', 'Nummerhøyde', norm.nummer],
            ] as const
          ).map(([felt, navn, mm]) => (
            <div className="felt" key={felt}>
              <label htmlFor={`storrelse-${felt}`}>{navn}</label>
              <input
                id={`storrelse-${felt}`}
                type="number"
                min="0.05"
                step="0.05"
                defaultValue={+mm.toFixed(2)}
                key={`${felt}-${mm.toFixed(3)}`}
                onBlur={(e) => {
                  const ny = Number(e.target.value.replace(',', '.'))
                  if (Math.abs(ny - mm) > 0.001) settMål(felt, ny)
                }}
              />
            </div>
          ))}
        </fieldset>
      ) : null}

      <div className="felt">
        <label htmlFor="strekluft">Luft mellom strek og postring (mm)</label>
        <input
          id="strekluft"
          type="number"
          min="0"
          max="3"
          step="0.05"
          defaultValue={+(paatrykk.strekluft ?? LUFT_VED_RING_MM).toFixed(2)}
          key={`strekluft-${paatrykk.strekluft ?? 'norm'}`}
          onBlur={(e) => {
            const ny = Number(e.target.value.replace(',', '.'))
            if (!Number.isFinite(ny) || ny < 0) return
            const verdi = Math.abs(ny - LUFT_VED_RING_MM) < 0.001 ? undefined : ny
            if (verdi !== paatrykk.strekluft) endre({ strekluft: verdi })
          }}
        />
        <p className="hjelp">
          Målt fra ytterkanten av ringen, i {målestokkTekst(grunnorm.målestokk)}-normens mål.
          ISOM sier at strekene skal stoppe et stykke fra ringen, men ikke hvor langt;
          appen bruker {String(LUFT_VED_RING_MM).replace('.', ',')} mm. Purple Pen lar
          streken gå helt inn til ringen, som er 0.
        </p>
      </div>

      <div className="felt">
        <label>
          <input
            type="checkbox"
            checked={(paatrykk.nummeromriss ?? 0) > 0}
            onChange={(e) => endre({ nummeromriss: e.target.checked ? NUMMEROMRISS_MM : undefined })}
          />{' '}
          Hvitt omriss på postnumrene
        </label>
        {(paatrykk.nummeromriss ?? 0) > 0 ? (
          <>
            <label htmlFor="nummeromriss">Omrissets bredde (mm)</label>
            <input
              id="nummeromriss"
              type="number"
              min="0.05"
              max="1.5"
              step="0.05"
              defaultValue={+(paatrykk.nummeromriss ?? NUMMEROMRISS_MM).toFixed(2)}
              key={`nummeromriss-${paatrykk.nummeromriss}`}
              onBlur={(e) => {
                const ny = Number(e.target.value.replace(',', '.'))
                if (!Number.isFinite(ny) || ny <= 0) return
                if (Math.abs(ny - (paatrykk.nummeromriss ?? 0)) > 0.001) endre({ nummeromriss: ny })
              }}
            />
          </>
        ) : null}
        <p className="hjelp">
          Et hvitt felt tett rundt sifrene, så tallene er lette å lese der de står
          over stier, kurver og annet i kartet. Bredden er i{' '}
          {målestokkTekst(grunnorm.målestokk)}-normens mål, og forstørres som resten
          av påtrykket.
        </p>
      </div>

      <table className="paatrykkstabell">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>På utskriften</th>
            <th>I terrenget</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['Postring', norm.postring],
            ['Startrekant', norm.start],
            ['Målsirkel', norm.målYtre],
          ].map(([navn, mm]) => (
            <tr key={navn as string}>
              <td>{navn}</td>
              <td>{tall(mmPåUtskrift(mm as number, paatrykk))} mm</td>
              <td>{tall(meterITerreng(mm as number, paatrykk))} m</td>
            </tr>
          ))}
          <tr>
            <td>Strek</td>
            <td>{tall2(mmPåUtskrift(norm.strek, paatrykk))} mm</td>
            <td>—</td>
          </tr>
        </tbody>
      </table>

      <p className="hjelp">
        {modus === 'forstørret'
          ? `Symbolene forstørres ${tall(forstørrelse(paatrykk))} ganger fra normen, slik OCAD og Purple Pen gjør. Postringen dekker de samme ${tall(meterITerreng(norm.postring, { ...paatrykk, modus: 'forstørret', utskriftsmålestokk: norm.målestokk }))} metrene uansett målestokk.`
          : modus === 'kart'
            ? `Normmålet gjelder i kartets egen målestokk, og forstørres ${tall(forstørrelse(paatrykk))} ganger på utskriften — like mye som kartet. Slik settes sprintløyper gjerne opp, og det er dette Purple Pen kaller «relativt til kartet».`
            : 'Normmålet står fast på papiret. Ringen dekker mindre terreng og skjuler mindre av det, men sier samtidig mindre om hvor nøyaktig posten er plassert.'}
      </p>

      <div className="knapperad">
        <button onClick={onReset}>
          {løype ? 'Som alle løypene' : 'Bruk løypefila'}
        </button>
      </div>
    </>
  )
}

/** Om to sett egne størrelser er like; ingen størrelser er normens. */
function likeStørrelser(a?: Symbolstørrelser, b?: Symbolstørrelser): boolean {
  const x = a ?? NORMENS_STØRRELSER
  const y = b ?? NORMENS_STØRRELSER
  return (
    Math.abs(x.ring - y.ring) < 1e-6 &&
    Math.abs(x.strek - y.strek) < 1e-6 &&
    Math.abs(x.nummer - y.nummer) < 1e-6
  )
}

/** To desimaler, men uten etterslepende nuller — til strekbredden. */
function tall2(v: number): string {
  return String(Math.round(v * 100) / 100).replace('.', ',')
}

/** Ett desimal, men uten et etterslepende null. */
function tall(v: number): string {
  return String(Math.round(v * 10) / 10).replace('.', ',')
}
