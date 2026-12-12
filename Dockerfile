# Bildet for Raspberry Pi (arm64) og x86 om hverandre.
#
# Serveren har nesten ingen avhengigheter: SQLite er innebygd i Node, og
# TypeScript kjøres rett av Node som stripper typene. Det er derfor det ikke
# finnes noe byggesteg for serveren. Den ene pakka den trenger (WebAuthn, for
# passkey — se `server/package.json`) er ren JavaScript, så bildet bygges like
# greit for arm64: det er ingen native moduler å kompilere.

# --- Byggesteg: bare klienten trenger et --------------------------------------
# Klienten er lik for alle plattformer, så den bygges på maskinen som bygger
# ($BUILDPLATFORM): et arm64-bilde bygd på x86 slipper å kjøre Vite emulert.
FROM --platform=$BUILDPLATFORM node:24-alpine AS bygg
WORKDIR /app

# Avhengighetene først, så laget gjenbrukes når bare kildekoden er endret.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
# Begrens heap under bygging så en Raspberry Pi med 2 GB RAM ikke går i swap/OOM.
RUN NODE_OPTIONS="--max-old-space-size=1024" npx vite build

# --- Kildekoden: AGPL-3.0-or-later krever at den tilbys brukerne -------------
# Pakket av git-utsjekkingen bildet bygges fra, så det er nøyaktig koden som
# kjører, også når en klubb har endret den. Serveren gir den ut på
# `/kildekode.tar.gz` (se server/src/kildekode.ts). `.git` er derfor med i
# byggekonteksten, men bare dette steget leser den. Uten git (en utpakket
# kopi) pakkes byggekonteksten, uten det .dockerignore holder utenfor.
FROM --platform=$BUILDPLATFORM alpine:3 AS kilde
RUN apk add --no-cache git tar
WORKDIR /kilde
COPY . .
RUN if git -c safe.directory='*' rev-parse --verify HEAD >/dev/null 2>&1; then \
      git -c safe.directory='*' archive --format=tar.gz --prefix=o-loyper/ -o /kildekode.tar.gz HEAD; \
    else \
      tar --exclude=./.git -czf /kildekode.tar.gz --transform 's,^\.,o-loyper,' .; \
    fi

# --- Kjøresteg ----------------------------------------------------------------
FROM node:24-alpine
WORKDIR /app

ENV NODE_ENV=production \
    NODE_OPTIONS="--max-old-space-size=384" \
    PORT=8080 \
    DATA_DIR=/data \
    CLIENT_DIR=/app/dist \
    KILDEKODE_FIL=/app/kildekode.tar.gz

# Adressen appen bor på utenfra. Appen henter den fra `/api/konfig` ved oppstart
# og bruker den både til api-kall og til delelenkene, så ingen trenger å skrive
# den inn på hver telefon. Står den tom, brukes adressen appen ble hentet fra —
# som holder helt til noen åpner appen på `127.0.0.1:8297` eller en lokal IP og
# sender lenka videre.
#
# Verdien hører til stedet, ikke til bildet, så den settes i
# `docker-compose.yml`. Den leses ved oppstart: å bytte adresse er en omstart,
# ikke en ny bygging — det siste tar sin tid på en Raspberry Pi.
ENV SERVER_URL=""

# Serverens egne avhengigheter, i `server/node_modules` der Node finner dem fra
# `server/src`. Før kildekoden, så laget gjenbrukes når bare den er endret.
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# Serveren importerer typer fra src/lib. Typeimportene forsvinner når Node
# stripper dem, men filene må ligge der for at stiene skal kunne løses opp.
COPY server ./server
COPY src/lib ./src/lib
COPY --from=bygg /app/dist ./dist
COPY --from=kilde /kildekode.tar.gz ./kildekode.tar.gz

# Mappa lages og gis til `node`-brukeren FØR VOLUME. Rekkefølgen er ikke til å
# bytte om: endringer et RUN-steg gjør i en sti som alt er erklært som volum,
# forkastes av Docker — og serveren ville startet med «EACCES: mkdir /data/files».
#
# Et navngitt volum arver eierskapet fra bildet ved første oppstart, så dette
# holder. Monteres en mappe fra verten i stedet, er det vertens eierskap som
# gjelder, og den må da eies av uid 1000 (`node`).
RUN mkdir -p /data/files && chown -R node:node /data

# Databasen og de opplastede filene ligger utenfor bildet, så en oppgradering
# ikke tar med seg dataene.
VOLUME /data

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:8080/api/helse').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/src/index.ts"]
