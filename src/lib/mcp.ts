/**
 * Koblingene en bruker har gitt til KI-assistenter gjennom MCP, felles for
 * appen og serveren. Serverens halvdel står i `server/src/mcp/`.
 *
 * En kobling er det brukeren godtok på sida `/mcp/autoriser`: én assistent
 * (en klient), og om den bare kan lese eller også skrive. Assistenten får
 * aldri mer enn brukeren selv har i hvert arrangement, se `verktoy.ts`.
 */

export interface McpKobling {
  id: string
  /** Navnet assistenten oppga da den registrerte seg, som «Claude». */
  klientnavn: string
  /** Om assistenten kan skrive (kommentarer), eller bare lese. */
  skrive: boolean
  opprettet: number
  sistBrukt: number | null
}

/** Stien MCP-endepunktet ligger på, under adressen til tjenesten. */
export const MCP_STI = '/mcp'
