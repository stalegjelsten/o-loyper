import { SIDESTIL, tryggHtml } from '../innlogging.ts'

/**
 * Sida brukeren godtar en assistent på (`GET /mcp/autoriser`). Håndskrevet
 * HTML som innloggingssida, uten skript: et skjema med to knapper.
 *
 * Navnet assistenten oppga, er dens egen påstand. Sida viser derfor også
 * hvor svaret sendes (vertsnavnet i adressen), som er det som faktisk
 * avgjør hvem som får nøkkelen.
 */
export function samtykkeside(valg: {
  appnavn: string
  brukernavn: string
  klientnavn: string
  mottaker: string
  forespørsel: string
  skrive: boolean
}): string {
  const { appnavn, brukernavn, klientnavn, mottaker, forespørsel, skrive } = valg
  return ramme(
    appnavn,
    `<form method="post" action="/mcp/autoriser">
    <h1>Koble til ${tryggHtml(appnavn)}</h1>
    <p>Assistenten som kaller seg <strong>${tryggHtml(klientnavn)}</strong> vil bruke
    ${tryggHtml(appnavn)} som <strong>${tryggHtml(brukernavn)}</strong>. Svaret sendes til
    <strong>${tryggHtml(mottaker)}</strong>.</p>
    <p>Den ser bare arrangementene du selv er med i, og får aldri gjøre mer enn du
    får i hvert av dem. Du kan koble den fra under «Innlogging» i appen.</p>
    <fieldset>
      <legend>Hva får den gjøre?</legend>
      <label class="valg"><input type="radio" name="valg" value="les"${skrive ? '' : ' checked'} />
        Bare lese: arrangementer, løyper, poster, kommentarer og kartarkivet, og i arrangementer
        du eier, resultatene fra løpene med klokka (med navnene på løperne)</label>
      <label class="valg"><input type="radio" name="valg" value="skriv"${skrive ? ' checked' : ''} />
        Lese det samme, og skrive og svare på kommentarer i ditt navn (der du har nivået Felt)</label>
    </fieldset>
    <input type="hidden" name="foresporsel" value="${tryggHtml(forespørsel)}" />
    <button type="submit" id="knapp" name="svar" value="godta">Godta</button>
    <button type="submit" class="avbryt" name="svar" value="avbryt">Avbryt</button>
  </form>`,
  )
}

/** En side med bare en melding, når forespørselen ikke kan godtas. */
export function meldingsside(appnavn: string, tittel: string, tekst: string, lenke?: { href: string; tekst: string }): string {
  return ramme(
    appnavn,
    `<form>
    <h1>${tryggHtml(tittel)}</h1>
    <p>${tryggHtml(tekst)}</p>
    ${lenke ? `<p><a href="${tryggHtml(lenke.href)}">${tryggHtml(lenke.tekst)}</a></p>` : ''}
  </form>`,
  )
}

function ramme(navn: string, innhold: string): string {
  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#7a1fa2" />
<meta name="robots" content="noindex" />
<meta name="referrer" content="no-referrer" />
<link rel="icon" href="/favicon.png" sizes="48x48" />
<title>${tryggHtml(navn)}</title>
<style>
${SIDESTIL}
  fieldset { border: 0; padding: 0; margin: 0 0 0.5rem; }
  legend { font-size: 0.85rem; color: #5c5c6b; margin-bottom: 0.4rem; }
  label.valg { display: flex; gap: 0.5rem; align-items: flex-start; color: #16161a; font-size: 0.92rem; margin: 0.5rem 0; }
  label.valg input { width: auto; margin-top: 0.25rem; }
  .avbryt {
    width: 100%; margin-top: 0.6rem; padding: 0.7rem 1rem; font-size: 1rem;
    border: 1px solid #d5d5de; border-radius: 10px; background: #fff; color: #5c5c6b; cursor: pointer;
  }
</style>
</head>
<body>
  ${innhold}
</body>
</html>
`
}
