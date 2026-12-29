using Toybox.Application;
using Toybox.Communications;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.PersistedContent;
using Toybox.StringUtil;
using Toybox.System;
using Toybox.WatchUi;

// Kartbildene rundt postene.
//
// Telefonen tegner et lite bilde av o-kartet rundt hver post og laster det opp
// (se src/lib/klokkekart.ts). Klokka henter bildet til posten den viser vei
// til, og holder de siste i minnet så det går fort å bla fram og tilbake.
//
// Bildet kommer som tekst, ikke PNG: `makeImageRequest` går via en Garmin-
// tjeneste som aldri når serveren vår. Serveren sender i stedet hver rad som
// fargeløp (se server/src/klokkebilde.ts), og klokka tegner dem inn i et
// bilde i minnet, litt om gangen så klokka ikke stopper appen.
//
// Bildet kommer i biter på 70 rader (rundt 18 kB): et helt bilde er over
// 50 kB, og så store svar avviser klokka (-402). Får klokka et for stort
// svar, halverer den bitene. Hver forespørsel koster et par sekunder over
// Bluetooth, så neste bit hentes mens den forrige tegnes. Bare ett bilde om
// gangen: Bluetooth-røret er smalt, og synken trenger det også.
//
// Når klokka ikke henter noe, henter den bildene til de nærmeste postene på
// forhånd, så bildet er klart når du kommer dit.
//
// Klokker med lite minne (fēnix 5, Forerunner 935 og 245 har 128 kB til appen)
// ber om et utsnitt på skjermens størrelse i fire farger, og holder bare det
// ene bildet de viser. Med fire farger i paletten tar bildet to biter per
// piksel: 14 kB på en skjerm på 240 × 240, mot 57 kB med alle 64.
(:arrangor)
class Kartbilder {

    // Så mange bilder holdes i minnet. Et bilde på 280 x 280 med 64 farger
    // er om lag 78 kB.
    const MAKS_BILDER = 3;
    // Av det store settet holdes færre: et bilde på 420 x 420 er 176 kB.
    const MAKS_STORE_BILDER = 2;
    // Rader per bit i det store settet, der hver rad er halvannen gang så
    // lang: om lag like mange kB per svar som ellers.
    const RADER_PER_DEL_STOR = 46;
    // Under så mye minne til appen er klokka en med lite minne, se over.
    const LITE_MINNE = 262144;
    // Det en bit av bildet tar mens den leses og tegnes, og litt til appen. Er det
    // mindre ledig enn dette og bildet selv, vises kompasset i stedet: en klokke
    // som går tom for minne, lukker appen.
    const LEDIG_TIL_BILDET = 7000;
    // Rader per bit på en klokke med lite minne: svaret ligger i minnet
    // samtidig med bildet som tegnes.
    const RADER_PER_DEL_LITE = 35;
    // Rader per bit: først så mange, men aldri færre enn det minste.
    const RADER_PER_DEL = 70;
    const MINST_RADER_PER_DEL = 18;
    // Så mange av de nærmeste postene hentes på forhånd (målet medregnet).
    const FORHAAND = 3;
    // Tikk mellom hver gang klokka ser etter et bilde å hente på forhånd
    // (fire tikk i sekundet).
    const FORHAAND_TIKK = 12;
    // Vent så lenge før et bilde som feilet prøves igjen.
    const VENT_ETTER_FEIL_MS = 30000;
    // Så mye tegnes per tikk, målt i fargeløp. Tegningen går på
    // hovedvisningens tidtaker (hvert kvarter sekund): klokka har bare noen få
    // tidtakere, og en egen ga «Too Many Timers». Blir det for mye i samme
    // kall, stopper vakthunden appen («Code Executed Too Long»): på fēnix 6X
    // Pro gikk 2306 løp i ett tikk, mens 2463 krasjet, men Forerunner 255S
    // krasjet alt med 1600 (simulatoren, 2026-12-12). Et enkelt kart tegnes
    // da mange rader om gangen, et detaljert færre.
    const LOP_PER_TIKK = 1000;
    // Hver rad koster litt i seg selv (teksten pakkes ut), regnet som så
    // mange løp.
    const LOP_PER_RAD = 6;
    // Skjermens hvite farge (nummer 63); hvite løp hoppes over, for bildet
    // er hvitt fra før.
    const HVIT = 63;

    // Post-id → bilde, og rekkefølgen de sist ble brukt i (sist brukt bakerst).
    var bilder as Lang.Dictionary<Lang.String, Graphics.BufferedBitmap> = {};
    var bruk as Lang.Array<Lang.String> = [];
    // Kartversjonen bildene hører til. Et nytt kart kaster alle.
    var versjon as Lang.String or Null = null;

    var henter as Lang.String or Null = null;
    // Raden og antallet klokka sist ba om, så et for stort svar kan prøves
    // igjen i mindre biter.
    var spurtFra as Lang.Number = 0;
    var radPerDel as Lang.Number = RADER_PER_DEL;
    // En bit som kom mens den forrige ennå ble tegnet.
    var ventende as Lang.Dictionary or Null = null;
    // Hvor langt bildet som hentes er tegnet, for framdriften.
    var tegnetTil as Lang.Number = 0;
    var tikkTeller as Lang.Number = 0;
    var henterSiden as Lang.Number = 0;
    var feiletId as Lang.String or Null = null;
    var feiletTid as Lang.Number = 0;
    // Posten serveren ikke har bilde av, så klokka ikke spør igjen.
    var mangler as Lang.Dictionary<Lang.String, Lang.Boolean> = {};

    // Bildet som tegnes nå: biten fra serveren, hvilken rad i bildet den
    // starter på, hvor langt den er tegnet, og hvor høyt bildet er.
    var lerret as Graphics.BufferedBitmap or Null = null;
    var rader as Lang.Array or Null = null;
    var radStart as Lang.Number = 0;
    var nesteRad as Lang.Number = 0;
    var bildeHoyde as Lang.Number = 0;
    var lerretVersjon as Lang.String or Null = null;

    // Skjermens 64 farger, `r * 16 + g * 4 + b` med to biter per kanal.
    var farger as Lang.Array<Lang.Number> = [];
    // Fargene serveren sendte med bildet på en klokke med lite minne, som
    // skjermfarger. `null` er alle 64.
    var palett as Lang.Array<Lang.Number> or Null = null;
    var liteMinne as Lang.Boolean = false;
    var skjermBredde as Lang.Number = 0;
    // Siden til bildene i piksler, når klokka ba om et mindre utsnitt.
    var side as Lang.Number = 0;

    function initialize() {
        for (var f = 0; f < 64; f++) {
            farger.add(((f >> 4) & 3) * 0x550000 + ((f >> 2) & 3) * 0x5500 + (f & 3) * 0x55);
        }
        skjermBredde = System.getDeviceSettings().screenWidth;
        liteMinne = System.getSystemStats().totalMemory < LITE_MINNE;
        if (liteMinne) {
            radPerDel = RADER_PER_DEL_LITE;
        }
    }

    // Om klokka henter det store bildesettet: skjermen er større enn de
    // vanlige bildene, klokka kan skalere et bilde (se `kanDreieKart`), og
    // serveren har settet. Se STOR_FAKTOR i src/lib/klokkekart.ts.
    function vilHaStort() as Lang.Boolean {
        var kart = Modell.kart;
        if (kart == null || liteMinne || !kanDreieKart()) {
            return false;
        }
        var k = kart as Lang.Dictionary;
        if (!(k["stor"] instanceof Lang.Number)) {
            return false;
        }
        return skjermBredde > (k["r"] as Lang.Number);
    }

    // Siden til bildene: utsnittet klokka fikk, ellers kartets.
    function bildeside() as Lang.Number {
        if (side > 0) {
            return side;
        }
        var kart = Modell.kart;
        return kart == null ? 0 : (kart as Lang.Dictionary)["r"] as Lang.Number;
    }

    // Bildet til posten, eller `null` når det ikke er hentet ennå. Ber om det
    // når det mangler.
    function bilde(postId as Lang.String) as Graphics.BufferedBitmap or Null {
        var kart = Modell.kart;
        if (kart == null) {
            return null;
        }
        var v = kart["v"] as Lang.String;
        if (versjon == null || !(versjon as Lang.String).equals(v)) {
            bilder = {};
            bruk = [];
            mangler = {};
            versjon = v;
        }
        var b = bilder[postId];
        if (b != null) {
            bruk.remove(postId);
            bruk.add(postId);
            return b;
        }
        hent(postId);
        return null;
    }

    // Om klokka venter på bildet til posten.
    function venter(postId as Lang.String) as Lang.Boolean {
        return henter != null && (henter as Lang.String).equals(postId);
    }

    // Hvor mye av bildet til posten som er hentet og tegnet, fra 0 til 1,
    // eller `null` når klokka ikke henter det.
    function framdrift(postId as Lang.String) as Lang.Float or Null {
        if (!venter(postId)) {
            return null;
        }
        if (bildeHoyde <= 0) {
            return 0.0;
        }
        return tegnetTil.toFloat() / bildeHoyde;
    }

    function hent(postId as Lang.String) as Void {
        var naa = System.getTimer();
        if (henter != null) {
            // Et svar som aldri kom, skal ikke stenge for alltid.
            if (naa - henterSiden < 45000) {
                return;
            }
            stoppTegning();
            lerret = null;
            henter = null;
        }
        if (Modell.nokkel == null || Modell.kart == null || mangler.hasKey(postId)) {
            return;
        }
        if (feiletId != null && (feiletId as Lang.String).equals(postId)
                && naa - feiletTid < VENT_ETTER_FEIL_MS) {
            return;
        }
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        if (!synk.harTelefon()) {
            return;
        }
        if (liteMinne) {
            // Bare ett bilde om gangen: det forrige slippes før det neste lages.
            bilder = {};
            bruk = [];
            // Fire farger er to biter per piksel.
            if (System.getSystemStats().freeMemory < skjermBredde * skjermBredde / 4 + LEDIG_TIL_BILDET) {
                feiletId = postId;
                feiletTid = naa;
                return;
            }
        }
        henter = postId;
        lerretVersjon = (Modell.kart as Lang.Dictionary)["v"] as Lang.String;
        bildeHoyde = 0;
        tegnetTil = 0;
        ventende = null;
        hentDel(0);
    }

    // Én bit av bildet til posten klokka henter, fra raden `fra`.
    function hentDel(fra as Lang.Number) as Void {
        var postId = henter;
        var v = lerretVersjon;
        if (postId == null || v == null || Modell.nokkel == null) {
            return;
        }
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        henterSiden = System.getTimer();
        spurtFra = fra;
        // Post-id-en som heks, så stien aldri trenger koding.
        var antall = radPerDel;
        if (vilHaStort() && antall > RADER_PER_DEL_STOR) {
            antall = RADER_PER_DEL_STOR;
        }
        var url = synk.serverUrl() + "/api/klokke/bilde/" + v + "/" + heks(postId) + "/" + fra + "/" + antall;
        // `lop=1`: klokka tegner etter antall løp (`LOP_PER_TIKK`), så
        // serveren trenger ikke dele et detaljert kart i små biter.
        url += "?lop=1";
        if (liteMinne) {
            url += "&side=" + skjermBredde + "&farger=4";
        } else if (vilHaStort()) {
            url += "&stor=1";
        }
        Communications.makeWebRequest(
            url,
            null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :headers => { "Authorization" => "Bearer " + (Modell.nokkel as Lang.String) },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onSvar)
        );
    }

    function heks(tekst as Lang.String) as Lang.String {
        return StringUtil.convertEncodedString(tekst, {
            :fromRepresentation => StringUtil.REPRESENTATION_STRING_PLAIN_TEXT,
            :toRepresentation => StringUtil.REPRESENTATION_STRING_HEX
        }) as Lang.String;
    }

    function onSvar(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        var id = henter;
        if (id == null) {
            return;
        }
        if (svarkode == 200 && data instanceof Lang.Dictionary
                && data["r"] instanceof Lang.Array && data["w"] instanceof Lang.Number
                && data["h"] instanceof Lang.Number && data["f"] instanceof Lang.Number) {
            var r = data["r"] as Lang.Array;
            var w = data["w"] as Lang.Number;
            var h = data["h"] as Lang.Number;
            var f = data["f"] as Lang.Number;
            if (f == 0) {
                lesPalett(data["p"] as Lang.Object or Null);
            }
            if (r.size() > 0 && w > 0 && h > 0 && f + r.size() <= h) {
                // Tegnes ingenting, tegnes denne, og neste bit hentes imens.
                // Ellers venter den til biten før er tegnet, og neste hentes
                // først da: høyst én bit venter, så ingen går tapt.
                if (rader == null) {
                    if (!tegnDel(w, h, f, r)) {
                        ventende = null;
                        stoppTegning();
                        lerret = null;
                        henter = null;
                        feiletId = id;
                        feiletTid = System.getTimer();
                        WatchUi.requestUpdate();
                        return;
                    }
                    if (f + r.size() < h) {
                        hentDel(f + r.size());
                    }
                } else {
                    ventende = { "w" => w, "h" => h, "f" => f, "r" => r };
                }
                return;
            }
        }
        // For stort svar, eller for lite minne til å lese det: mindre biter.
        if ((svarkode == -402 || svarkode == -403) && radPerDel > MINST_RADER_PER_DEL) {
            radPerDel = radPerDel / 2;
            if (radPerDel < MINST_RADER_PER_DEL) {
                radPerDel = MINST_RADER_PER_DEL;
            }
            hentDel(spurtFra);
            return;
        }
        ventende = null;
        stoppTegning();
        lerret = null;
        henter = null;
        if (svarkode == 404) {
            // Posten har ikke noe bilde, eller kartet er tegnet på nytt; den
            // neste pakka har i så fall en ny versjon.
            mangler.put(id as Lang.String, true);
        } else {
            feiletId = id;
            feiletTid = System.getTimer();
        }
        WatchUi.requestUpdate();
    }

    // Paletten serveren sender med et bilde i fire farger, som tall fra 0 til
    // 63. Uten den brukes alle skjermens farger.
    function lesPalett(p as Lang.Object or Null) as Void {
        palett = null;
        if (!(p instanceof Lang.Array)) {
            return;
        }
        var ut = [] as Lang.Array<Lang.Number>;
        for (var i = 0; i < p.size(); i++) {
            var f = p[i];
            if (!(f instanceof Lang.Number) || f < 0 || f > 63) {
                return;
            }
            ut.add(farger[f]);
        }
        if (ut.size() > 0) {
            palett = ut;
        }
    }

    // API 4.0 og nyere lager bildet med createBufferedBitmap, i
    // grafikkminnet; den gamle konstruktøren finnes ikke der. Hvilken av de
    // to som bygges inn, står per klokke i monkey.jungle.
    (:bitmapNy)
    function lagBilde(w as Lang.Number, h as Lang.Number, p as Lang.Array<Lang.Number>) as Graphics.BufferedBitmap {
        return Graphics.createBufferedBitmap({ :width => w, :height => h, :palette => p }).get()
            as Graphics.BufferedBitmap;
    }

    (:bitmapGammel)
    function lagBilde(w as Lang.Number, h as Lang.Number, p as Lang.Array<Lang.Number>) as Graphics.BufferedBitmap {
        return new Graphics.BufferedBitmap({ :width => w, :height => h, :palette => p });
    }

    // Gjør klar en bit. Den første lager bildet. Selve tegningen skjer bare
    // i `tikk`, høyst `LOP_PER_TIKK` løp om gangen: mer i samme kall utløser
    // klokkas vakthund («Code Executed Too Long»).
    function tegnDel(w as Lang.Number, h as Lang.Number, f as Lang.Number, r as Lang.Array) as Lang.Boolean {
        if (lerret == null || f == 0) {
            // Med skjermens 64 farger som palett tar bildet en byte per
            // piksel framfor to; med fire farger en fjerdedel av det.
            var b;
            try {
                b = lagBilde(w, h, palett == null ? farger : palett as Lang.Array<Lang.Number>);
            } catch (e) {
                lerret = null;
                return false;
            }
            side = w;
            var dc = b.getDc();
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
            dc.clear();
            lerret = b;
        }
        bildeHoyde = h;
        rader = r;
        radStart = f;
        nesteRad = 0;
        return true;
    }

    // Kalles av hovedvisningens tidtaker.
    function tikk() as Void {
        if (rader != null) {
            tegnNoen();
            return;
        }
        tikkTeller++;
        if (henter == null && tikkTeller >= FORHAAND_TIKK) {
            tikkTeller = 0;
            hentPaaForhaand();
        }
    }

    // Henter bildet til en av de nærmeste postene som ikke er hentet ennå.
    function hentPaaForhaand() as Void {
        // Med plass til bare ett bilde ville det kastet det som vises.
        if (liteMinne || !Modell.visKart || Modell.kart == null || Modell.nokkel == null) {
            return;
        }
        var liste = Modell.naermesteIndekser(FORHAAND);
        var n = liste.size();
        for (var i = 0; i < n; i++) {
            var id = Modell.poster[liste[i]][Modell.ID] as Lang.String;
            if (bilder.hasKey(id) || mangler.hasKey(id)) {
                continue;
            }
            if (feiletId != null && (feiletId as Lang.String).equals(id)
                    && System.getTimer() - feiletTid < VENT_ETTER_FEIL_MS) {
                continue;
            }
            hent(id);
            return;
        }
    }

    // Tegner noen rader til. Når biten er tegnet, hentes den neste, og når
    // hele bildet er tegnet, legges det i minnet.
    function tegnNoen() as Void {
        var b = lerret;
        var r = rader;
        if (b == null || r == null) {
            stoppTegning();
            return;
        }
        var dc = b.getDc();
        // Rader til løpene er brukt opp, men alltid minst én: en rad er
        // høyst så mange løp som bildet er bredt, godt under grensen.
        var igjen = LOP_PER_TIKK;
        var y = nesteRad;
        while (y < r.size()) {
            var rad = r[y];
            var kost = LOP_PER_RAD;
            if (rad instanceof Lang.String) {
                kost += rad.length() / 2;
            }
            if (y > nesteRad && kost > igjen) {
                break;
            }
            if (rad instanceof Lang.String) {
                tegnRad(dc, radStart + y, rad);
            }
            igjen -= kost;
            y++;
        }
        nesteRad = y;
        tegnetTil = radStart + nesteRad;
        WatchUi.requestUpdate();
        if (nesteRad < r.size()) {
            return;
        }
        var ferdig = radStart + r.size();
        if (ferdig < bildeHoyde) {
            // Neste bit er allerede bedt om; tegn den om den har kommet,
            // ellers gjør `onSvar` det.
            rader = null;
            var neste = ventende;
            ventende = null;
            if (neste != null) {
                var nf = neste["f"] as Lang.Number;
                var nr = neste["r"] as Lang.Array;
                var nh = neste["h"] as Lang.Number;
                tegnDel(neste["w"] as Lang.Number, nh, nf, nr);
                if (nf + nr.size() < nh) {
                    hentDel(nf + nr.size());
                }
            }
            return;
        }

        var id = henter;
        var v = lerretVersjon;
        stoppTegning();
        lerret = null;
        henter = null;
        // Et kart som er tegnet på nytt mens bildet ble tegnet, gjør det
        // gammelt.
        if (id == null || v == null || versjon == null || !(versjon as Lang.String).equals(v)) {
            return;
        }
        if (bruk.size() >= (vilHaStort() ? MAKS_STORE_BILDER : MAKS_BILDER)) {
            var eldste = bruk[0];
            bruk.remove(eldste);
            bilder.remove(eldste);
        }
        bilder.put(id as Lang.String, b);
        bruk.add(id as Lang.String);
        feiletId = null;
        WatchUi.requestUpdate();
    }

    // Én rad: to tegn per løp, fargen og lengden minus én.
    function tegnRad(dc as Graphics.Dc, y as Lang.Number, rad as Lang.String) as Void {
        var tegn = rad.toCharArray();
        var x = 0;
        var n = tegn.size() - 1;
        for (var i = 0; i < n; i += 2) {
            var f = verdi(tegn[i]);
            var lengde = verdi(tegn[i + 1]) + 1;
            if (f != HVIT && f >= 0 && f < farger.size()) {
                var farge = farger[f];
                dc.setColor(farge, farge);
                dc.fillRectangle(x, y, lengde, 1);
            }
            x += lengde;
        }
    }

    // Tegnene `0-9A-Za-z-_` er tallene 0 til 63.
    function verdi(c as Lang.Char) as Lang.Number {
        var k = c.toNumber();
        if (k >= 97) {
            return k - 61;
        }
        if (k >= 65) {
            return k == 95 ? 63 : k - 55;
        }
        if (k >= 48) {
            return k - 48;
        }
        return 62;
    }

    function stoppTegning() as Void {
        rader = null;
        nesteRad = 0;
    }
}
