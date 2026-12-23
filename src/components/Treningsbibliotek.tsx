import { useMemo, useState } from 'react'
import { BookOpen, Printer, Search, Trophy, Watch } from 'lucide-react'
import {
  type Bibliotektrening,
  ordneBibliotek,
  silBibliotek,
  utskriftsadresse,
} from '../lib/bibliotek'
import { VERKTØY_FRA } from '../lib/startliste'

/**
 * Treningsbiblioteket på startsida (lib/bibliotek.ts): treningene klubben har
 * lagt ut, hver med beskrivelsen, koden til klokka og løypene å skrive ut.
 */
export function Treningsbibliotek({
  treninger,
  serverUrl,
}: {
  treninger: Bibliotektrening[]
  serverUrl: string
}) {
  const [søk, setSøk] = useState('')
  const rot = serverUrl.replace(/\/+$/, '')
  const vist = useMemo(() => silBibliotek(ordneBibliotek(treninger), søk), [treninger, søk])
  if (treninger.length === 0) return null

  return (
    <section className="start-seksjon" aria-labelledby="bibliotek-tittel" data-omvisning="bibliotek">
      <div className="start-seksjon-hode">
        <h2 id="bibliotek-tittel" className="start-seksjon-tittel">
          Treningsbiblioteket
        </h2>
      </div>
      <p className="start-seksjon-hjelp">
        Treninger klubben har lagt ut, uten fast dato. Skriv ut løypa, tast koden på klokka i
        O-løyper, og løp når det passer.
      </p>
      {treninger.length >= VERKTØY_FRA && (
        <div className="start-verktoy">
          <label className="start-sok">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={søk}
              onChange={(e) => setSøk(e.target.value)}
              placeholder="Søk i treningene"
              aria-label="Søk i treningsbiblioteket"
            />
          </label>
        </div>
      )}
      {vist.length === 0 && <p className="hjelp">Ingen treninger passer «{søk}».</p>}
      <div className="bibliotekliste">
        {vist.map((t) => (
          <details key={t.kode} className="bibliotekkort">
            <summary>
              <BookOpen className="bibliotekkort-ikon" aria-hidden="true" />
              <span className="lopskort-info">
                <strong className="lopskort-tittel">{t.tittel}</strong>
                <span className="lopskort-meta">
                  {t.løyper.map((l) => l.navn).join(' · ')}
                  {t.antall > 0 && ` · ${t.antall} har løpt`}
                  {t.til && ` · til ${new Date(t.til).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })}`}
                </span>
              </span>
            </summary>
            <div className="bibliotekkort-innhold">
              {t.beskrivelse && <p className="bibliotekkort-beskrivelse">{t.beskrivelse}</p>}
              <p className="bibliotekkort-kode">
                <Watch aria-hidden="true" /> Koden på klokka:{' '}
                <strong aria-label={`Koden er ${t.kode}`}>{t.kode}</strong>
                <span className="hjelp">
                  {' '}
                  · stempler innen {t.radius} m{t.hjelp ? '' : ' · uten «Vis vei» og kart'}
                </span>
              </p>
              <ul className="bibliotekløyper">
                {t.løyper.map((l) => (
                  <li key={l.id}>
                    <span>
                      <strong>{l.navn}</strong>{' '}
                      <span className="hjelp">
                        {(l.lengde / 1000).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} km ·{' '}
                        {l.poster} {l.poster === 1 ? 'post' : 'poster'}
                        {l.poeng ? ' · poeng' : ''}
                        {l.klasser ? ` · ${l.klasser.join(', ')}` : ''}
                      </span>
                    </span>
                    {l.ark ? (
                      <a
                        className="knapp"
                        href={`${rot}${utskriftsadresse(t.kode, l.id)}`}
                        target="_blank"
                        rel="noreferrer"
                        title={`Arket er ${l.ark.bredde} × ${l.ark.høyde} mm`}
                      >
                        <Printer aria-hidden="true" /> Skriv ut
                      </a>
                    ) : (
                      <span className="hjelp">Kartet er ikke tegnet ennå</span>
                    )}
                  </li>
                ))}
              </ul>
              <a href={`${rot}/lop/${encodeURIComponent(t.kode)}`} target="_blank" rel="noreferrer">
                <Trophy aria-hidden="true" /> Resultater og spor
              </a>
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}
