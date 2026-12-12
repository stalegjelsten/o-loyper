import {
  BRIKKESYSTEMNAVN,
  kodeområder,
  registerValg,
  type Postregister,
  type Registersjekk as Sjekk,
} from '../lib/postregister'

/**
 * Den store advarselen: løypa bruker en enhet med åpent avvik.
 *
 * Står for seg, så den kan vises både over kartet og i postoversikten. Der er
 * den den samme setningen begge steder — en advarsel som sier to ulike ting,
 * er to advarsler å tolke.
 */
export function Avviksvarsel({ sjekk }: { sjekk: Sjekk }) {
  if (sjekk.avvik.length === 0) return null
  return (
    <div className="registeravvik" role="alert">
      <strong>
        {sjekk.avvik.length === 1
          ? 'Løypa bruker en postenhet med avvik'
          : `Løypa bruker ${sjekk.avvik.length} postenheter med avvik`}
      </strong>
      <ul>
        {sjekk.avvik.map((a) => (
          <li key={a.kode}>
            <b>{a.kode}</b> {a.tekst}
          </li>
        ))}
      </ul>
      <p>
        Bytt til en annen kode i løypefila, eller få enheten sett på og merk
        avviket som løst i utstyrsregisteret i arrangørsystemet.
      </p>
    </div>
  )
}

/**
 * Hva postregisteret sier om kodene i løypa, og hvilke som er ledige.
 *
 * Tre styrker, med vilje: avviket roper, fordi en enhet som finnes lett blir
 * med ut selv om den er skadet. Koder utenfor registeret står som en liten
 * merknad — det er slik et første utkast ser ut, med kodene løypeprogrammet
 * delte ut selv. De ledige kodene er forslaget: det er dem løypeleggeren skal
 * bytte til.
 */
export function Registersjekk({
  register,
  sjekk,
}: {
  register: Postregister
  sjekk: Sjekk
}) {
  const valg = registerValg(register)
  return (
    <section className="registersjekk" aria-label="Postregisteret">
      <Avviksvarsel sjekk={sjekk} />
      {sjekk.opptatte.length > 0 && (
        <p className="varsel">
          {sjekk.opptatte.length === 1 ? 'Enheten' : 'Enhetene'} til{' '}
          {sjekk.opptatte.map((o) => `${o.kode} (${o.tekst})`).join(', ')} er
          ikke ledig til dette løpet.
        </p>
      )}
      {sjekk.ukjente.length > 0 && (
        <p className="hjelp registermerknad">
          {sjekk.ukjente.length === 1 ? 'Koden' : 'Kodene'}{' '}
          {kodeområder(sjekk.ukjente)} står ikke i klubbens postregister for{' '}
          {BRIKKESYSTEMNAVN[register.system]}. Det er greit i et utkast, men
          bytt til koder klubben har enheter til før kartene trykkes.
        </p>
      )}
      <p className="hjelp registermerknad">
        Løpet bruker {BRIKKESYSTEMNAVN[register.system]}.{' '}
        {sjekk.ledige.length > 0 ? (
          <>
            Ledige postenheter: <span className="koder">{kodeområder(sjekk.ledige)}</span>
          </>
        ) : (
          'Ingen ledige postenheter i klubbens register.'
        )}
      </p>
      {(valg.pakker.length > 0 || valg.typer.length > 1) && (
        <p className="hjelp registermerknad">
          {valg.pakker.length > 0 && <>Utstyrspakker: {valg.pakker.map((p) => p.sti ?? p.navn).join(', ')}. </>}
          {valg.typer.length > 1 && <>Posttyper: {valg.typer.join(', ')}.</>}
        </p>
      )}
    </section>
  )
}
