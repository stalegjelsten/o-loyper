# Privacy Policy / Personvernerklæring — O-løyper (Garmin Connect IQ)

*English below · Norsk først*

## Norsk

**O-løyper** er en åpen kildekode-app (AGPL-3.0-or-later) for orienteringsklubber som driver sin egen O-løyper-server.

- **Ingen sentral server:** Utvikleren av klokkeappen samler ikke inn, lagrer ikke og har ikke tilgang til dataene dine.
- **Kun din valgte server:** Klokkeappen kommuniserer utelukkende med serveradressen du selv legger inn i innstillingene i Garmin Connect IQ-appen (klubben din sin egen O-løyper-instans), over kryptert HTTPS via Garmin Connect på telefonen.
- **Hvilke data som sendes til klubbens server:**
  - Ved **postutsetting og løypekontroll** (krever engangskode fra klubbens app): poststatuser, avkryssinger, sjekkpunkter, markeringer og (hvis du har «Del posisjon» på) GPS-posisjon og loggspor for klubben.
  - Ved **klokkeløp** (krever løpskode): ditt valgfrie navn, klubb og Eventor-ID (fra innstillingene), strekktider og GPS-sporet fra løpet. **Pulsen** sendes bare hvis du svarer ja når klokka spør «Send pulsen?»; du ombestemmer deg med «Puls i sporet» i løpemenyen. De som har tilgang til arrangementet på klubbens server, kan se den, men ikke publikum. Velger du **«Privat»** på klokka når løypa velges, forlater verken tider, GPS-spor eller puls klokka.
- **Lokal lagring:** Aktivitetsopptak lagres som en vanlig aktivitet på klokka og synkroniseres til Garmin Connect etter dine egne Garmin-innstillinger.
- **Behandlingsansvarlig og sletting:** Klubben som driver serveradressen du kobler deg til, er behandlingsansvarlig. Hver O-løyper-server har sin egen personvernerklæring på `https://<klubbens-adresse>/personvern` med kontaktinformasjon for innsyn og sletting.

---

## English

**O-løyper** is an open-source watch app (AGPL-3.0-or-later) for orienteering clubs running their own self-hosted O-løyper server.

- **No central backend:** The developer of the watch app does not collect, store, or have access to any of your data.
- **Only your chosen club server:** The watch app communicates exclusively with the HTTPS server URL you configure in the Garmin Connect IQ app settings (your orienteering club's own instance), routed through Garmin Connect on your phone.
- **Data sent to your club's server:**
  - During **control hanging / course checking** (requires a one-time pairing code from your club's web app): control statuses, checklists, field notes, and (when "Share position" is enabled) your GPS position and track for the team.
  - During **watch courses / time trials** (requires a course code): your optional name, club, and Eventor ID (from app settings), split times, and the GPS track of the run. Your **heart rate** is sent only if you answer yes when the watch asks "Send pulsen?"; you can change your mind with "Puls i sporet" in the race menu. People with access to the event on your club's server can see it, the public cannot. If you choose **"Privat"** on the watch when starting a course, neither split times, GPS tracks nor heart rate leave the watch.
- **Local activity recording:** Recorded activities are saved as standard FIT activities on your Garmin watch and follow your normal Garmin Connect settings.
- **Data controller & deletion:** The club operating the server URL you connect to is the data controller. Each O-løyper server publishes its own privacy notice and contact details for access and deletion requests at `https://<your-club-server>/personvern`.
