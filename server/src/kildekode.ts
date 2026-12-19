import { tryggHtml } from './innlogging.ts'
import { åpenSide } from './personvern.ts'

/**
 * Sida `/kildekode`, åpen for alle: lisensen, kildekoden og varemerkene.
 *
 * O-løyper er lisensiert under GNU Affero General Public License, versjon 3
 * eller senere (`LICENSE` i rota). Biblioteket som leser OCAD-filene,
 * ocad2geojson, har samme lisens, og den krever at alle som bruker tjenesten
 * over nettet, får tilbud om kildekoden (AGPL § 13). Tilbudet er denne sida,
 * lenket fra foten av startsida.
 *
 * Kildekoden er enten en lenke verten har satt (`KILDEKODE_URL`, for eksempel
 * et åpent repo), eller fila bildet bygger av `git archive HEAD`
 * (`KILDEKODE_FIL`, se Dockerfile), slik at en klubb som har endret koden,
 * gir ut nettopp den koden tjenesten kjører.
 */
export interface Kildekodeoppsett {
  /** Navnet på tjenesten (`INSTANSNAVN`, ellers vertsnavnet). */
  instansnavn: string
  /** Hvor kildekoden ligger, når verten har satt det (`KILDEKODE_URL`). */
  url?: string
  /** Om serveren har kildekoden som fil (`/kildekode.tar.gz`). */
  harFil: boolean
}

const avsnitt = (tekst: string) => `<p>${tekst}</p>`
const liste = (punkter: string[]) => `<ul>${punkter.map((p) => `<li>${p}</li>`).join('')}</ul>`

export function kildekodeside(o: Kildekodeoppsett): string {
  const her = tryggHtml(o.instansnavn)
  const hentes: string[] = []
  if (o.harFil) {
    hentes.push(
      '<a href="/kildekode.tar.gz" download>Last ned kildekoden til denne tjenesten (.tar.gz)</a> — nøyaktig den koden som kjører her.',
    )
  }
  if (o.url && /^https?:\/\//i.test(o.url)) {
    const url = tryggHtml(o.url)
    hentes.push(`Kildekoden ligger også her: <a href="${url}">${url}</a>`)
  }

  const innhold = `
    <h1>Kildekode og lisens</h1>
    ${avsnitt(
      `${her} kjører O-løyper, som er fri programvare. Du kan bruke den, se hvordan den er laget, endre den og dele den videre på vilkårene i <a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU Affero General Public License</a>, versjon 3 eller (om du vil) en senere versjon (AGPL-3.0-or-later).`,
    )}
    <h2>Kildekoden</h2>
    ${
      hentes.length > 0
        ? liste(hentes)
        : avsnitt(
            `Kildekoden ligger ikke på denne serveren. Spør den som driver ${her}, så skal du få den.`,
          )
    }
    <h2>Kort om lisensen</h2>
    ${avsnitt('Dette er en oppsummering, ikke lisensen. Det er lisensteksten (fila <code>LICENSE</code> i kildekoden) som gjelder.')}
    ${liste([
      'Du kan bruke programmet til hva du vil, også i en klubb eller i et firma.',
      'Du kan endre det, og dele det videre, endret eller ikke, gratis eller mot betaling.',
      'Den du deler det med, skal få kildekoden og de samme rettighetene, under den samme lisensen. Du kan ikke legge til vilkår som tar dem bort.',
      'Kjører du en endret utgave som en tjeneste andre bruker over nettet, skal også de få tilbud om kildekoden til den — slik denne sida gjør.',
      'Merknadene om opphavsrett og lisens skal stå i koden, og endringer du gjør, skal merkes som dine.',
      'Programmet kommer uten noen garanti, og den som har laget det, er ikke ansvarlig for skade det gjør — heller ikke for en kart- eller løypefil som blir feil.',
    ])}
    <h2>Andres programvare</h2>
    ${avsnitt(
      'O-løyper bygger på programvare fra andre, hver med sin lisens. Den som leser OCAD-filene, er <a href="https://github.com/perliedman/ocad2geojson">ocad2geojson</a> av Per Liedman, under AGPL-3.0. Resten står i <code>package.json</code> og <code>server/package.json</code> i kildekoden.',
    )}
    <h2>Varemerker</h2>
    ${avsnitt(
      'OCAD er et varemerke for OCAD AG. O-løyper er ikke tilknyttet, godkjent eller støttet av OCAD AG. Appen leser og skriver OCAD-filer for å kunne arbeide sammen med OCAD, ikke på vegne av OCAD AG.',
    )}
    ${avsnitt(
      'Purple Pen, OpenOrienteering Mapper, Eventor og Garmin er navn og varemerker som tilhører sine eiere. O-løyper er ikke tilknyttet noen av dem.',
    )}
    <p class="tilbake"><a href="/">Til ${her}</a></p>`

  return åpenSide(`Kildekode og lisens – ${her}`, innhold)
}
