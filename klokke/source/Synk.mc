using Toybox.Application;
using Toybox.Communications;
using Toybox.Lang;
using Toybox.PersistedContent;
using Toybox.System;
using Toybox.WatchUi;

// Samtalen med serveren.
//
// Alle kall går gjennom Garmin Connect på telefonen, over Bluetooth.
// - Sjekker om telefonen er tilkoblet før kall, og utløser umiddelbar synk når
//   forbindelsen kommer tilbake.
// - Bruker eksponentiell backoff ved feil (30 s -> 60 s -> 120 s) for å spare
//   batteri i områder uten mobildekning.
// - Sender avkryssingskøen i små bolker (maks 20 per kall) så Bluetooth-røret
//   ikke sprenges etter en lang økt offline.
// - Bruker `generasjon` og sikkerhetstimeout så gamle svar etter frakobling
//   eller hengende BLE-kall aldri låser eller forurenser tilstanden.
class Synk {

    const MAKS_BATCH = 20;
    const OPPTATT_TIMEOUT_MS = 45000;
    const BASE_INTERVALL_MS = 30000;
    const LIVE_INTERVALL_MS = 15000;
    const MAKS_INTERVALL_MS = 120000;
    // Tidtakeren tikker hvert 30. sekund, og et tikk som kommer litt før
    // `nesteForsokMs` ville hoppet over en hel runde. Slingringsmonnet tar det.
    const SLINGRING_MS = 3000;
    // Flere sporpunkter enn dette per spørring, og resten venter til neste:
    // spørringen går i adressen, og den skal ikke bli lang.
    const MAKS_SPOR = 40;

    var opptatt as Lang.Boolean = false;
    var opptattSiden as Lang.Number = 0;
    var kallGenerasjon as Lang.Number = 0;

    // Det som sist gikk galt, som en kort setning til skjermen. `null` når alt er vel.
    var feil as Lang.String or Null = null;
    // Koden er sendt, og svaret er ikke kommet. Det er ingen feil, og har derfor
    // ikke fargen til en.
    var kobler as Lang.Boolean = false;
    const KOBLER = "Kobler...";
    // Hvor mange meldinger som er underveis til serveren akkurat nå.
    var sendt as Lang.Number = 0;

    // Backoff og tilkoblingstilstand (wrap-sikre start/varighet-par:
    // `System.getTimer()` er 32-bits med fortegn og slår over etter 24,85 dager).
    var forsokStartMs as Lang.Number = 0;
    var forsokVenteMs as Lang.Number = 0;
    var intervallMs as Lang.Number = BASE_INTERVALL_MS;
    var haddeTelefon as Lang.Boolean = true;
    // Hvor mange sporpunkter som er underveis, se `Modell.fjernSpor`.
    var sporSendt as Lang.Number = 0;
    // Løpenummer på aktiv forespørsel, så forsinkede svar etter tidsavbrudd
    // ikke sletter neste sporbit eller overskriver nyere forespørsler.
    var kallId as Lang.Number = 0;
    var sporKallId as Lang.Number = -1;
    var cachedServerUrl as Lang.String or Null = null;
    // Koden som nettopp ble sendt til `/api/klokke/koble`, så løpet kan huskes.
    var sistKobletKode as Lang.String = "";
    // Løpskoden fra innstillingene som er sendt, og når den kan prøves igjen
    // etter et svar som ikke sa noe om koden (nettfeil). Se `kobleFraInnstilling`.
    var innstiltKode as Lang.String = "";
    var kodeforsokStartMs as Lang.Number = 0;
    var harKodeforsokVente as Lang.Boolean = false;
    const KODEFORSOK_MS = 60000;

    function nullstillKodeforsok() as Void {
        harKodeforsokVente = false;
    }

    const INGEN_TELEFON = "Ingen telefon tilkoblet.";
    const INGEN_DEKNING = "Ingen mobildekning.";
    const TIDSAVBRUDD = "Tidsavbrudd mot telefon.";

    // Da sporet eller tidene i et klokkeløp sist kom fram (getTimer).
    (:loper)
    var framme as Lang.Number or Null = null;
    // Sporet sendes hvert femtende sekund underveis; to uteblitte er greit.
    (:loper)
    const SPORES_MS = 60000;

    // Om feilen bare er at telefonen eller nettet er borte. Det er det
    // vanlige i skogen, og vises som et ikon (`Skjerm.topp`).
    function uteAvKontakt() as Lang.Boolean {
        var f = feil;
        return f != null && (f.equals(INGEN_TELEFON) || f.equals(INGEN_DEKNING) || f.equals(TIDSAVBRUDD));
    }

    // Om løpet følges direkte: sporet kommer fram mens du løper.
    (:loper)
    function sporesNaa() as Lang.Boolean {
        var t = framme;
        return t != null && Lop.iGang() && !Lop.privat && harTelefon() && System.getTimer() - t < SPORES_MS;
    }

    (:ikkeLoper)
    function sporesNaa() as Lang.Boolean {
        return false;
    }

    function initialize() {
        haddeTelefon = harTelefon();
    }

    function nullstillServerUrl() as Void {
        cachedServerUrl = null;
    }

    // Serveradressen, hentet fra App Settings i Garmin Connect IQ. Står den
    // tom, gjelder `Standardserver.URL` fra byggingen, som også kan være tom:
    // da kan klokka ikke kobles før adressen er satt (se `koble`).
    function serverUrl() as Lang.String {
        if (cachedServerUrl != null) {
            return cachedServerUrl as Lang.String;
        }
        var url = ServerUrl.hent();
        cachedServerUrl = url;
        return url;
    }

    function harTelefon() as Lang.Boolean {
        var innst = System.getDeviceSettings();
        return innst has :phoneConnected ? innst.phoneConnected : true;
    }

    function sjekkOpptattTimeout() as Void {
        if (opptatt && (System.getTimer() - opptattSiden) > OPPTATT_TIMEOUT_MS) {
            opptatt = false;
            kobler = false;
            sendt = 0;
            kallId++;
            feil = TIDSAVBRUDD;
        }
    }

    // Kalles fra timeren hvert 30. sekund. Respekterer backoff og telefonstatus.
    function tikk() as Void {
        var naaHar = harTelefon();
        if (naaHar && !haddeTelefon) {
            // Telefonen kom tilbake — synk med en gang.
            haddeTelefon = true;
            forsokVenteMs = 0;
            intervallMs = BASE_INTERVALL_MS;
            kjorNaa();
            return;
        }
        haddeTelefon = naaHar;
        if (kobler) {
            // Uten svar må START virke igjen, også før klokka er koblet.
            sjekkOpptattTimeout();
            WatchUi.requestUpdate();
        }
        kobleFraInnstilling();

        if (Modell.nokkel == null && !Lop.aktiv() && Lopsspor.venter() == 0) {
            return;
        }
        if (!naaHar) {
            feil = INGEN_TELEFON;
            WatchUi.requestUpdate();
            return;
        }
        sjekkOpptattTimeout();
        if (opptatt) {
            return;
        }
        if (forsokVenteMs > 0 && (System.getTimer() - forsokStartMs) < forsokVenteMs) {
            return;
        }
        kjor();
    }

    // Tvinger fram en umiddelbar synk (ved oppstart, avkryssing eller fra meny).
    function kjorNaa() as Void {
        forsokVenteMs = 0;
        intervallMs = BASE_INTERVALL_MS;
        kjor();
    }

    // Én runde: køen først, så postene.
    function kjor() as Void {
        sjekkOpptattTimeout();
        if ((Modell.nokkel == null && !Lop.aktiv() && Lopsspor.venter() == 0) || opptatt) {
            return;
        }
        if (!harTelefon()) {
            feil = INGEN_TELEFON;
            WatchUi.requestUpdate();
            return;
        }
        if (!kjorLopet()) {
            kjorPostene();
        }
    }

    // Et klokkeløp tar over så lenge det varer: postutsettingen venter. Sporet
    // fra et løp som er over, sendes også før den fortsetter. Svarer om løpet
    // tok runden.
    (:loper)
    function kjorLopet() as Lang.Boolean {
        if (Lop.aktiv()) {
            kjorLop();
            return true;
        }
        if (Lopsspor.venter() > 0) {
            sendSpor();
            return true;
        }
        return false;
    }

    (:ikkeLoper)
    function kjorLopet() as Lang.Boolean {
        return false;
    }

    (:arrangor)
    function kjorPostene() as Void {
        if (Modell.nokkel == null) {
            return;
        }
        if (Modell.ko.size() > 0) {
            sendKo();
        } else {
            hentPakke();
        }
    }

    (:ikkeArrangor)
    function kjorPostene() as Void {
    }

    function markerStart() as Void {
        opptatt = true;
        opptattSiden = System.getTimer();
        kallGenerasjon = Modell.generasjon;
        kallId++;
    }

    function markerOk() as Void {
        feil = null;
        intervallMs = BASE_INTERVALL_MS;
        // Regnet fra da kallet startet, ikke fra svaret: ellers kommer neste
        // tikk et øyeblikk for tidlig, hoppes over, og klokka spør bare hvert
        // minutt.
        forsokStartMs = opptattSiden;
        forsokVenteMs = intervallMs - SLINGRING_MS;
    }

    function markerFeil(tekst as Lang.String) as Void {
        feil = tekst;
        forsokStartMs = System.getTimer();
        forsokVenteMs = intervallMs;
        intervallMs = intervallMs * 2;
        if (intervallMs > MAKS_INTERVALL_MS) {
            intervallMs = MAKS_INTERVALL_MS;
        }
    }

    // --- Kobling --------------------------------------------------------------

    // Løpskoden i innstillingene i Connect IQ-appen kobler klokka til løpet av
    // seg selv, så løperen slipper å taste den med knappene. Bare én gang per
    // kode: «lopskodeBrukt» i Storage er koden serveren har svart på (koblet,
    // eller avvist som ukjent), så den samme koden ikke kobler igjen når løpet
    // er avsluttet. Et løp som er i gang, avbrytes aldri.
    (:ikkeLoper)
    function kobleFraInnstilling() as Void {
    }

    (:loper)
    function kobleFraInnstilling() as Void {
        var kode = Modell.hentLopskode();
        if (kode.length() == 0 || Lop.aktiv()) {
            return;
        }
        var brukt = Application.Storage.getValue("lopskodeBrukt");
        if (brukt instanceof Lang.String && brukt.equals(kode)) {
            return;
        }
        if (!harTelefon() || serverUrl().length() == 0
                || (harKodeforsokVente && (System.getTimer() - kodeforsokStartMs) < KODEFORSOK_MS)) {
            return;
        }
        sjekkOpptattTimeout();
        if (opptatt) {
            return;
        }
        kodeforsokStartMs = System.getTimer();
        harKodeforsokVente = true;
        // Spørsmålet om forrige løp skal ikke dukke opp over løpet som kobles.
        Sider.lopSpurt = true;
        innstiltKode = kode;
        koble(kode);
    }

    // Bytter koden fra appen mot en nøkkel.
    function koble(kode as Lang.String) as Void {
        sjekkOpptattTimeout();
        if (opptatt) {
            return;
        }
        if (!harTelefon()) {
            feil = INGEN_TELEFON;
            WatchUi.requestUpdate();
            return;
        }
        if (serverUrl().length() == 0) {
            feil = ServerUrl.erUgyldig()
                ? "Ugyldig serveradresse\ni Connect IQ."
                : "Sett serveradressen\ni Connect IQ.";
            WatchUi.requestUpdate();
            return;
        }
        markerStart();
        sistKobletKode = kode;
        feil = null;
        kobler = true;
        Communications.makeWebRequest(
            serverUrl() + "/api/klokke/koble",
            { "kode" => kode, "navn" => lopernavn() },
            {
                :method => Communications.HTTP_REQUEST_METHOD_POST,
                :headers => { "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onKoblet)
        );
        WatchUi.requestUpdate();
    }

    function onKoblet(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        opptatt = false;
        kobler = false;
        if (kallGenerasjon != Modell.generasjon) {
            return;
        }
        var fraInnstilling = innstiltKode.length() > 0 && innstiltKode.equals(sistKobletKode);
        if (fraInnstilling && (svarkode == 200 || svarkode == 401)) {
            try {
                Application.Storage.setValue("lopskodeBrukt", innstiltKode);
            } catch (e) {
                // Fullt lager: koden prøves heller én gang til enn å krasje appen.
            }
            innstiltKode = "";
        }
        if (svarkode == 200 && data instanceof Lang.Dictionary && data["nokkel"] instanceof Lang.String) {
            markerOk();
            if (data["lop"] != null) {
                kobletLop(data);
            } else {
                kobletArrangement(data);
            }
        } else if (svarkode == 401) {
            feil = fraInnstilling ? "Ukjent kode i\ninnstillingene." : "Ukjent kode.";
        } else if (svarkode == 409) {
            feil = "Løpet er fullt.";
        } else if (svarkode == 429) {
            feil = "For mange forsøk.\nVent litt.";
        } else if (svarkode == 404) {
            // En ukjent kode er 401: her er det ingen O-løyper på adressen.
            feil = "Fant ikke serveren.";
        } else {
            feil = feiltekst(svarkode);
        }
        WatchUi.requestUpdate();
    }

    // Koden til et klokkeløp: løpet tar over skjermen, og koblingen til et
    // arrangement blir liggende til løpet er avsluttet.
    (:loper)
    function kobletLop(data as Lang.Dictionary) as Void {
        var lt = data["tittel"];
        var ld = data["dato"];
        var tittelTekst = (lt instanceof Lang.String) ? lt : null;
        var datoTekst = (ld instanceof Lang.String) ? ld : null;
        if (sistKobletKode.length() > 0) {
            Lop.huskLop(sistKobletKode, tittelTekst, datoTekst);
        }
        Lop.begynn(data["nokkel"] as Lang.String, tittelTekst);
        // Ingenting tas opp før løperen starter klokka eller forlater starten.
        Sider.side = Sider.HOVED;
        Sider.loypeSpurt = false;
        Sider.navnSpurt = false;
        Sider.vis(WatchUi.SLIDE_IMMEDIATE);
        kjorLop();
    }

    // Den lille appen med postutsettingen kan ikke løpe en løype.
    (:ikkeLoper)
    function kobletLop(data as Lang.Dictionary) as Void {
        feil = "Feil app. Bruk\nløperappen.";
    }

    (:arrangor)
    function kobletArrangement(data as Lang.Dictionary) as Void {
        var t = data["tittel"];
        var eid = data["eid"];
        Modell.settNokkel(
            data["nokkel"] as Lang.String,
            (t instanceof Lang.String) ? t : null,
            (eid instanceof Lang.String) ? eid : null
        );
        hentPakke();
    }

    // Den lille appen med klokkeløpene har ingen postutsetting.
    (:ikkeArrangor)
    function kobletArrangement(data as Lang.Dictionary) as Void {
        feil = "Feil app. Bruk\narrangørappen.";
    }

    // --- Postene --------------------------------------------------------------

    (:arrangor)
    function hentPakke() as Void {
        if (Modell.nokkel == null) {
            return;
        }
        markerStart();
        var parametre = {} as Lang.Dictionary<Lang.Object, Lang.Object>;
        if (Modell.merke != null) {
            parametre.put("m", Modell.merke as Lang.String);
        }
        if (Modell.geomMerke != null && Modell.poster.size() > 0) {
            parametre.put("gm", Modell.geomMerke as Lang.String);
        }
        // Legg ved klokkens posisjon når brukeren har slått på deling.
        if (Modell.delPosisjon && Modell.lat != null && Modell.lon != null) {
            parametre.put("lat", (Modell.lat as Lang.Double).format("%.5f"));
            parametre.put("lon", (Modell.lon as Lang.Double).format("%.5f"));
            var acc = Modell.noyaktighetM();
            if (acc != null) {
                parametre.put("acc", acc.toString());
            }
        }
        // Loggsporet: punktene siden forrige gang, eldste først.
        sporSendt = 0;
        if (Modell.delPosisjon && Modell.spor.size() >= 3) {
            sporSendt = Modell.spor.size() / 3;
            if (sporSendt > MAKS_SPOR) {
                sporSendt = MAKS_SPOR;
            }
            parametre.put("spor", Modell.sporTekst(sporSendt));
        }
        Communications.makeWebRequest(
            serverUrl() + "/api/klokke/pakke",
            parametre.size() > 0 ? parametre : null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :headers => { "Authorization" => "Bearer " + (Modell.nokkel as Lang.String) },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onPakke)
        );
    }

    (:arrangor)
    function onPakke(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        opptatt = false;
        if (kallGenerasjon != Modell.generasjon || Modell.nokkel == null) {
            return;
        }
        if (svarkode == 200 && data instanceof Lang.Dictionary) {
            markerOk();
            if (sporSendt > 0) {
                Modell.fjernSpor(sporSendt);
                sporSendt = 0;
            }
            if (data["p"] != null) {
                Modell.settPakke(data);
            } else if (data["st"] != null) {
                if (!Modell.settDelta(data)) {
                    // Delta stemte ikke med lokal liste: tving full henting.
                    Modell.merke = null;
                    Modell.geomMerke = null;
                    hentPakke();
                }
            }
        } else {
            vedFeil(svarkode);
        }
        WatchUi.requestUpdate();
    }

    // --- Avkryssingene --------------------------------------------------------

    (:arrangor)
    function sendKo() as Void {
        if (Modell.nokkel == null || Modell.ko.size() == 0) {
            return;
        }
        markerStart();
        sendt = Modell.ko.size();
        if (sendt > MAKS_BATCH) {
            sendt = MAKS_BATCH;
        }
        Communications.makeWebRequest(
            serverUrl() + "/api/klokke/status",
            { "meldinger" => Modell.ko.slice(0, sendt) },
            {
                :method => Communications.HTTP_REQUEST_METHOD_POST,
                :headers => {
                    "Authorization" => "Bearer " + (Modell.nokkel as Lang.String),
                    "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON
                },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onSendt)
        );
    }

    (:arrangor)
    function onSendt(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        var antallSendt = sendt;
        sendt = 0;
        opptatt = false;
        if (kallGenerasjon != Modell.generasjon || Modell.nokkel == null) {
            return;
        }
        if (svarkode == 200) {
            markerOk();
            Modell.kvitter(antallSendt);
            // Send neste bolk hvis køen fortsatt har mer, ellers hent oppdatering.
            if (Modell.ko.size() > 0) {
                sendKo();
            } else {
                hentPakke();
            }
        } else {
            vedFeil(svarkode);
        }
        WatchUi.requestUpdate();
    }

    // --- Klokkeløp --------------------------------------------------------------

    // Navnet på resultatene: fra klokka («lopernavn»), eller Garmin Connect-innstillingen.
    function lopernavn() as Lang.String {
        return Modell.hentLopernavn();
    }

    // Da klokka sist spurte om løpet hadde fått o-kart.
    (:loper)
    var kartSpurt as Lang.Number or Null = null;

    // Det løpet trenger nå: løypene, postene i den valgte, eller å sende tidene.
    (:loper)
    function kjorLop() as Void {
        var nk = Lop.nokkel;
        if (nk == null || opptatt) {
            return;
        }
        var adresse = null as Lang.String or Null;
        if (Lop.oversikt == null) {
            adresse = serverUrl() + "/api/klokke/lop";
        } else if (Lop.loype >= 0 && Lop.poster == null) {
            adresse = serverUrl() + "/api/klokke/lop/" + Lop.loype.toString();
        } else if (savnerKart()) {
            // Løpet har ikke noe o-kart ennå: telefonen til verten tegner det
            // kanskje nå. Spør igjen, men ikke oftere enn synken ellers går.
            var ks = kartSpurt;
            if (ks == null || System.getTimer() - ks > BASE_INTERVALL_MS - SLINGRING_MS) {
                kartSpurt = System.getTimer();
                adresse = serverUrl() + "/api/klokke/lop";
            }
        }
        fyllKart();
        if (adresse != null) {
            markerStart();
            Communications.makeWebRequest(
                adresse as Lang.String,
                null,
                {
                    :method => Communications.HTTP_REQUEST_METHOD_GET,
                    :headers => { "Authorization" => "Bearer " + nk },
                    :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
                },
                method(:onLop)
            );
            return;
        }
        if (Lop.usendt()) {
            markerStart();
            lopSendt = Lop.versjon;
            Communications.makeWebRequest(
                serverUrl() + "/api/klokke/lop",
                Lop.melding(),
                {
                    :method => Communications.HTTP_REQUEST_METHOD_POST,
                    :headers => {
                        "Authorization" => "Bearer " + nk,
                        "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON
                    },
                    :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
                },
                method(:onLopSendt)
            );
            return;
        }
        // Underveis med telefon tilkoblet: send siste sporpunkter oftere for sanntidssporing.
        if (Lop.iGang() && !Lop.privat && harTelefon()) {
            Lopsspor.lukkForLive();
        }
        // Løpet er over: biten som fylles, er ferdig, så hele sporet kommer
        // fram før strekktidene regnes av det.
        if (!Lop.iGang()) {
            Lopsspor.lukk();
        }
        // Tidene er sendt: så sporet, om det venter biter.
        if (Lopsspor.venter() > 0) {
            sendSpor();
            return;
        }
        // Så strekktidene, regnet av serveren med hele sporet.
        if (Lop.skalHenteStrekk()) {
            hentStrekk();
            return;
        }
        // Ingenting å gjøre: neste tikk kommer om 15 s underveis, ellers 30 s.
        markerOkUtenKall();
    }

    // --- Sporet fra løpet -------------------------------------------------------

    // Sender den eldste biten av sporet, med nøkkelen til løpet den hører
    // til. Se Lopsspor.mc.
    (:loper)
    function sendSpor() as Void {
        var b = Lopsspor.eldste();
        if (b == null) {
            markerOkUtenKall();
            return;
        }
        markerStart();
        sporKallId = kallId;
        Communications.makeWebRequest(
            serverUrl() + "/api/klokke/lop/spor",
            Lopsspor.melding(b),
            {
                :method => Communications.HTTP_REQUEST_METHOD_POST,
                :headers => {
                    "Authorization" => "Bearer " + (b[0] as Lang.String),
                    "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON
                },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onSporSendt)
        );
    }

    (:loper)
    function onSporSendt(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        // Et forsinket svar fra en tidligere forespørsel som alt fikk tidsavbrudd
        // skal ikke slette neste usendte sporbit.
        if (sporKallId != kallId) {
            return;
        }
        sporKallId = -1;
        opptatt = false;
        if (svarkode == 200 || svarkode == 400 || svarkode == 401 || svarkode == 409) {
            // Sendt, eller avvist for godt (ødelagt bit, løpet er slettet
            // eller fullt):
            // biten skal ikke stå og sperre for de neste.
            Lopsspor.fjern();
            markerOk();
            if (svarkode == 200) {
                framme = System.getTimer();
            }
            if (Lopsspor.venter() > 0) {
                sendSpor();
            } else {
                markerOkUtenKall();
            }
        } else {
            markerFeil(feiltekst(svarkode));
        }
        WatchUi.requestUpdate();
    }

    // --- Strekktidene etter løpet ------------------------------------------------

    // Forsøket strekktidene er spurt om for, så svaret havner riktig.
    (:loper)
    var strekkNokkel as Lang.String = "";
    (:loper)
    var strekkForsok as Lang.Number = 0;

    // Henter strekktidene til det siste løpet (`Lop.forrige`) med nøkkelen
    // det ble løpt med, se `klokkestrekk` i src/lib/klokkestrekk.ts.
    (:loper)
    function hentStrekk() as Void {
        var f = Lop.forrige;
        if (f == null) {
            markerOkUtenKall();
            return;
        }
        var nk = f["nk"];
        var fo = f["fo"];
        if (!(nk instanceof Lang.String) || !(fo instanceof Lang.Number)) {
            Lop.strekkFersk = true;
            markerOkUtenKall();
            return;
        }
        strekkNokkel = nk;
        strekkForsok = fo;
        markerStart();
        Communications.makeWebRequest(
            serverUrl() + "/api/klokke/lop/strekk/" + fo.toString(),
            null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :headers => { "Authorization" => "Bearer " + nk },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onStrekk)
        );
    }

    (:loper)
    function onStrekk(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        opptatt = false;
        if (kallGenerasjon != Modell.generasjon) {
            return;
        }
        if (svarkode == 200 && data instanceof Lang.Dictionary) {
            markerOk();
            Lop.settStrekk(strekkNokkel, strekkForsok, data);
            oppdaterStrekktider();
        } else if (svarkode == 401 || svarkode == 404) {
            // Løpet eller resultatet er borte: klokkas egne tider får stå.
            Lop.strekkFersk = true;
            markerOkUtenKall();
        } else {
            markerFeil(feiltekst(svarkode));
        }
        WatchUi.requestUpdate();
    }

    // Versjonen av løpet som er underveis til serveren.
    (:loper)
    var lopSendt as Lang.Number = 0;

    (:loper)
    function markerOkUtenKall() as Void {
        var aktivtLop = Lop.iGang() && !Lop.privat;
        intervallMs = aktivtLop ? LIVE_INTERVALL_MS : BASE_INTERVALL_MS;
        forsokStartMs = System.getTimer();
        forsokVenteMs = intervallMs - SLINGRING_MS;
    }

    (:loper)
    function onLop(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        opptatt = false;
        if (kallGenerasjon != Modell.generasjon || !Lop.aktiv()) {
            return;
        }
        if (svarkode == 200 && data instanceof Lang.Dictionary) {
            markerOk();
            if (data["l"] != null) {
                Lop.settOversikt(data);
            } else if (data["p"] != null) {
                Lop.settLoype(data);
            }
            // Postene kan hentes med en gang løypa er valgt.
            kjorLop();
        } else {
            vedLopFeil(svarkode);
        }
        WatchUi.requestUpdate();
    }

    (:loper)
    function onLopSendt(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        opptatt = false;
        if (kallGenerasjon != Modell.generasjon || !Lop.aktiv()) {
            return;
        }
        if (svarkode == 200) {
            markerOk();
            framme = System.getTimer();
            if (data instanceof Lang.Dictionary) {
                Lop.settPlass(data);
            }
            if (Lop.versjon == lopSendt) {
                Lop.sendtVersjon = lopSendt;
                Lop.lagre();
            } else {
                // Stemplet mens tidene var underveis: send igjen.
                kjorLop();
            }
        } else {
            vedLopFeil(svarkode);
        }
        WatchUi.requestUpdate();
    }

    (:loper)
    function vedLopFeil(svarkode as Lang.Number) as Void {
        if (svarkode == 401) {
            markerFeil("Løpet finnes ikke lenger.");
        } else if (svarkode == 404) {
            markerFeil("Fant ikke løypa.");
        } else if (svarkode == 409) {
            markerFeil("Løpet er fullt.");
        } else {
            markerFeil(feiltekst(svarkode));
        }
    }

    // --- Markeringen på telefonen ----------------------------------------------

    // Åpner siste markering i løypeleggingen på telefonen, der den kan utdypes
    // med tastaturet. Garmin Connect viser et varsel på telefonen, og siden
    // åpnes når du trykker på det. Markeringen sendes først, så den er på
    // serveren når siden spør etter den.
    (:arrangor)
    function aapneMerke() as Void {
        var tid = Modell.sistMerkeTid;
        var eid = Modell.arrangementId;
        if (tid == null || eid == null) {
            return;
        }
        if (!harTelefon()) {
            Modell.visBeskjed("Ingen telefon");
            return;
        }
        kjorNaa();
        try {
            Communications.openWebPage(
                serverUrl() + "/#/merke/" + eid + "/" + tid.toString(),
                null,
                null
            );
            Modell.visBeskjed("Se telefonen");
        } catch (e) {
            Modell.visBeskjed("Kunne ikke åpne");
        }
    }

    // --- Feil -----------------------------------------------------------------

    (:arrangor)
    function vedFeil(svarkode as Lang.Number) as Void {
        if (svarkode == 401) {
            Modell.mistNokkel();
            feil = "Er ikke koblet.";
        } else {
            markerFeil(feiltekst(svarkode));
        }
    }

    function feiltekst(svarkode as Lang.Number) as Lang.String {
        if (svarkode < 0) {
            if (svarkode == Communications.NETWORK_RESPONSE_TOO_LARGE
                || svarkode == Communications.NETWORK_RESPONSE_OUT_OF_MEMORY) {
                return "For mange poster\nfor klokka.";
            }
            if (svarkode == Communications.NETWORK_REQUEST_TIMED_OUT) {
                return INGEN_DEKNING;
            }
            if (svarkode == Communications.BLE_CONNECTION_UNAVAILABLE
                || svarkode == Communications.BLE_HOST_TIMEOUT
                || svarkode == Communications.BLE_QUEUE_FULL) {
                return INGEN_TELEFON;
            }
            if (svarkode == Communications.INVALID_HTTP_BODY_IN_NETWORK_RESPONSE) {
                return "Ugyldig svar fra server.";
            }
            return "Nettfeil (" + svarkode.toString() + ").";
        }
        if (svarkode == 404) {
            return "Ingen poster.\nÅpne appen.";
        }
        return "Serveren svarte " + svarkode.toString() + ".";
    }
}
