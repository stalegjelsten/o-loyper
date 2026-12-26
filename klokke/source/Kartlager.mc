using Toybox.Application;
using Toybox.Communications;
using Toybox.Lang;
using Toybox.Math;
using Toybox.PersistedContent;
using Toybox.System;
using Toybox.WatchUi;

// O-kartet til klokkeløpet, lagret på klokka før løpet.
//
// De fleste løper uten telefon, og da kan ikke kartflisene (Fliskart.mc)
// hentes underveis. Så snart løypa er valgt og telefonen er i nærheten,
// henter klokka derfor flisene langs løypa og legger dem i Storage, der
// kartet i løpemenyen leser dem. Løpeskjermen viser før start hvor mye som
// er på plass (`prosent`).
//
// En flis er 13 kB i snitt og opptil 17 på et detaljert kart, og en løype på
// fire kilometer har rundt 45: om lag 0,6 MB. Simulatoren gir 10 MB. Er det
// mindre plass på en klokke, står det vi fikk plass til, og sporet av løpet
// går foran: når Storage er full, kastes fliser til fordel for det
// (`slippKart`, fra Lopsspor.mc og Lop.mc).
(:fliser)
module Kartlager {

    // Så langt fra strekkene (kartets piksler, 1,25 m) flisene skal rekke.
    const MARG = 80;
    // Avstanden mellom punktene langs strekkene, i piksler: en halv flis.
    const STEG = 64;
    // Flest fliser i alt: langs løypa først, så resten av området.
    const MAKS = 140;
    const SVAR_TIDSFRIST_MS = 45000;
    const VENT_ETTER_FEIL_MS = 10000;
    const RADER = 128;

    // Settet som ligger i Storage, og flisene i det («i_j»). Tomme fliser
    // er med, som en tom liste.
    var lest as Lang.Boolean = false;
    var fv as Lang.String = "";
    var har as Lang.Dictionary<Lang.String, Lang.Boolean> = {};

    // Flisene løypa trenger, de viktigste først; de `kjerne` første ligger
    // langs løypa. Regnet for postene i `listeFor`.
    var liste as Lang.Array<Lang.String> = [];
    var kjerne as Lang.Number = 0;
    var listeFor as Lang.Array or Null = null;
    // Hvor mange av de `kjerne` første som er lagret.
    var klare as Lang.Number = 0;

    var full as Lang.Boolean = false;
    var henter as Lang.String or Null = null;
    var henterSiden as Lang.Number = 0;
    var feilTid as Lang.Number or Null = null;
    // Hvilken svarmetode kallet som er ute, hører til, som i Kartfliser.
    var svar as Kartlagersvar or Null = null;
    var rader as Lang.Array = [];
    var radPerDel as Lang.Number = RADER;

    function last() as Void {
        if (lest) {
            return;
        }
        lest = true;
        var f = Application.Storage.getValue("kfv");
        var ider = Application.Storage.getValue("kfi");
        if (f instanceof Lang.String && ider instanceof Lang.Array) {
            fv = f;
            for (var i = 0; i < ider.size(); i++) {
                har.put(ider[i] as Lang.String, true);
            }
        }
    }

    function lagreListe() as Void {
        try {
            Application.Storage.setValue("kfv", fv);
            Application.Storage.setValue("kfi", har.keys() as Lang.Array<Application.Storage.ValueType>);
        } catch (e) {
        }
    }

    // Kaster alt: løpet er glemt, eller kartet er tegnet på nytt.
    function tom() as Void {
        last();
        var ider = har.keys();
        for (var i = 0; i < ider.size(); i++) {
            Application.Storage.deleteValue("kf" + ider[i]);
        }
        Application.Storage.deleteValue("kfv");
        Application.Storage.deleteValue("kfi");
        fv = "";
        har = {};
        liste = [];
        listeFor = null;
        kjerne = 0;
        klare = 0;
        full = false;
        feilTid = null;
        henter = null;
        svar = null;
        rader = [];
    }

    // Radene i en flis, `null` når den ikke er lagret. Tom liste: hvit flis.
    function hentRader(sett as Lang.String or Null, id as Lang.String) as Lang.Array or Null {
        last();
        if (sett == null || !fv.equals(sett) || !har.hasKey(id)) {
            return null;
        }
        var r = Application.Storage.getValue("kf" + id);
        return r instanceof Lang.Array ? r as Lang.Array : null;
    }

    // Sørger for at settet og lista er de løpet har nå. `false` uten kart.
    function klargjor() as Lang.Boolean {
        last();
        var k = Lop.kart;
        var p = Lop.poster;
        if (k == null || p == null) {
            return false;
        }
        var nyFv = k["fv"] as Lang.String;
        if (!fv.equals(nyFv)) {
            tom();
            fv = nyFv;
        }
        if (listeFor != p) {
            lagListe(p, k);
            listeFor = p;
            tell();
        }
        return true;
    }

    function tell() as Void {
        klare = 0;
        for (var i = 0; i < kjerne; i++) {
            if (har.hasKey(liste[i])) {
                klare++;
            }
        }
    }

    // Hvor mye av kartet langs løypa som er på klokka, 0–100, eller -1 når
    // løpet ikke har noe o-kart.
    function prosent() as Lang.Number {
        if (!klargjor()) {
            return -1;
        }
        return kjerne == 0 ? 100 : klare * 100 / kjerne;
    }

    function gulv(a as Lang.Double, b as Lang.Number) as Lang.Number {
        return Math.floor(a / b).toNumber();
    }

    function leggTil(sett as Lang.Dictionary<Lang.String, Lang.Boolean>, x as Lang.Double, y as Lang.Double, fl as Lang.Number) as Void {
        var i1 = gulv(x + MARG, fl);
        var j0 = gulv(y - MARG, fl);
        var j1 = gulv(y + MARG, fl);
        for (var i = gulv(x - MARG, fl); i <= i1; i++) {
            for (var j = j0; j <= j1; j++) {
                var n = i.toString() + "_" + j.toString();
                if (liste.size() < MAKS && !sett.hasKey(n)) {
                    sett.put(n, true);
                    liste.add(n);
                }
            }
        }
    }

    // Flisene langs strekkene i løypeorden, og så resten av rektangelet
    // rundt løypa: løperen kan ta postene i en annen rekkefølge.
    function lagListe(p as Lang.Array<Lang.Array>, k as Lang.Dictionary) as Void {
        var g = k["g"] as Lang.Array<Lang.Double>;
        var fl = k["fl"] as Lang.Number;
        var sett = {} as Lang.Dictionary<Lang.String, Lang.Boolean>;
        liste = [];
        var alle = [] as Lang.Array<Lang.Array>;
        if (Lop.startPost != null) {
            alle.add(Lop.startPost as Lang.Array);
        }
        alle.addAll(p);
        var fx = 0.0d;
        var fy = 0.0d;
        var minX = 0.0d;
        var maxX = 0.0d;
        var minY = 0.0d;
        var maxY = 0.0d;
        for (var i = 0; i < alle.size(); i++) {
            var dLat = (alle[i][Lop.LAT] as Lang.Numeric).toDouble() - g[0];
            var dLon = (alle[i][Lop.LON] as Lang.Numeric).toDouble() - g[1];
            var x = g[2] + g[3] * dLat + g[4] * dLon;
            var y = g[5] + g[6] * dLat + g[7] * dLon;
            if (i == 0) {
                minX = x;
                maxX = x;
                minY = y;
                maxY = y;
            } else {
                var dx = x - fx;
                var dy = y - fy;
                var n = (Math.sqrt(dx * dx + dy * dy) / STEG).toNumber();
                for (var s = 1; s <= n; s++) {
                    var t = s.toDouble() / (n + 1);
                    leggTil(sett, fx + dx * t, fy + dy * t, fl);
                }
                if (x < minX) { minX = x; }
                if (x > maxX) { maxX = x; }
                if (y < minY) { minY = y; }
                if (y > maxY) { maxY = y; }
            }
            leggTil(sett, x, y, fl);
            fx = x;
            fy = y;
        }
        kjerne = liste.size();
        var i1 = gulv(maxX + MARG, fl);
        var j1 = gulv(maxY + MARG, fl);
        for (var i = gulv(minX - MARG, fl); i <= i1 && liste.size() < MAKS; i++) {
            for (var j = gulv(minY - MARG, fl); j <= j1 && liste.size() < MAKS; j++) {
                var n = i.toString() + "_" + j.toString();
                if (!sett.hasKey(n)) {
                    liste.add(n);
                }
            }
        }
    }

    // Henter neste flis som mangler. Kalles når løypa er hentet, etter hver
    // flis, og av tidtakeren i appen. Tidene og sporet går foran.
    function fyll() as Void {
        if (!Lop.aktiv() || Lop.ferdig || !Lop.hjelpTillatt || full) {
            return;
        }
        var naa = System.getTimer();
        if (henter != null && naa - henterSiden < SVAR_TIDSFRIST_MS) {
            return;
        }
        var ft = feilTid;
        if (ft != null && naa - ft < VENT_ETTER_FEIL_MS) {
            return;
        }
        if (Lop.usendt() || Lopsspor.venter() > 0 || !klargjor()) {
            return;
        }
        if (!(Application.getApp() as KlokkeApp).getSynk().harTelefon()) {
            return;
        }
        henter = null;
        for (var i = 0; i < liste.size(); i++) {
            if (!har.hasKey(liste[i])) {
                henter = liste[i];
                rader = [];
                hentDel();
                return;
            }
        }
    }

    function hentDel() as Void {
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        var s = new Kartlagersvar();
        svar = s;
        henterSiden = System.getTimer();
        Communications.makeWebRequest(
            synk.serverUrl() + "/api/klokke/lop/flis/" + fv + "/" + henter + "/" + rader.size() + "/" + radPerDel + "?lop=1",
            null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :headers => { "Authorization" => "Bearer " + Lop.nokkel },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            s.method(:onSvar)
        );
    }

    function vedSvar(kode as Lang.Number, data as Lang.Object or Null) as Void {
        var n = henter;
        if (n == null) {
            return;
        }
        if (kode == 200 && data instanceof Lang.Dictionary && data["r"] instanceof Lang.Array
                && data["h"] instanceof Lang.Number && (data["r"] as Lang.Array).size() > 0) {
            rader.addAll(data["r"] as Lang.Array);
            if (rader.size() < (data["h"] as Lang.Number)) {
                hentDel();
                return;
            }
            lagreFlis(n);
        } else if ((kode == -402 || kode == -403) && radPerDel > 16) {
            radPerDel = radPerDel / 2;
            hentDel();
            return;
        } else if (kode == 404 && data instanceof Lang.Dictionary && "nytt-kart".equals(data["code"] as Lang.Object or Null)) {
            // Kartet er tegnet på nytt: før start hentes merket igjen
            // (Synk.kjorLop). Underveis er det gamle bedre enn ingenting.
            henter = null;
            feilTid = System.getTimer();
            if (Lop.start <= 0) {
                tom();
                Lop.kart = null;
            }
            return;
        } else if (kode == 404) {
            rader = [];
            lagreFlis(n);
        } else {
            henter = null;
            rader = [];
            feilTid = System.getTimer();
            return;
        }
        WatchUi.requestUpdate();
        fyll();
    }

    function lagreFlis(n as Lang.String) as Void {
        henter = null;
        feilTid = null;
        try {
            Application.Storage.setValue("kf" + n, rader as Lang.Array<Application.Storage.ValueType>);
            har.put(n, true);
            lagreListe();
            tell();
        } catch (e) {
            // Fullt. Litt gis tilbake, så sporet av løpet får plass.
            slipp(8);
        }
        rader = [];
    }

    // Kaster de minst viktige flisene, og henter ikke flere. `true` når noe
    // ble kastet.
    function slipp(antall as Lang.Number) as Lang.Boolean {
        last();
        full = true;
        var kastet = 0;
        for (var i = liste.size() - 1; i >= 0 && kastet < antall; i--) {
            if (har.hasKey(liste[i])) {
                Application.Storage.deleteValue("kf" + liste[i]);
                har.remove(liste[i]);
                kastet++;
            }
        }
        // Uten lista (appen er nettopp åpnet): hvilke som helst.
        var ider = har.keys();
        for (var i = 0; i < ider.size() && kastet < antall; i++) {
            Application.Storage.deleteValue("kf" + ider[i]);
            har.remove(ider[i]);
            kastet++;
        }
        if (kastet > 0) {
            lagreListe();
            tell();
        }
        return kastet > 0;
    }
}

// Mottakeren av ett svar. Hvert kall har sin egen, så svaret på et kall som er
// gitt opp, ikke tas for svaret på det neste.
(:fliser)
class Kartlagersvar {
    function initialize() {
    }

    function onSvar(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        if (Kartlager.svar == self) {
            Kartlager.vedSvar(svarkode, data as Lang.Object or Null);
        }
    }
}

// --- Det resten av appen kaller, og svarene på klokkene uten o-kart ----------

(:fliser)
function fyllKart() as Void {
    Kartlager.fyll();
}

(:ikkeFliser)
function fyllKart() as Void {
}

(:fliser)
function glemKart() as Void {
    Kartlager.tom();
}

(:ikkeFliser)
function glemKart() as Void {
}

// Gjør plass i Storage til noe viktigere. `true` når noe ble kastet.
(:fliser)
function slippKart() as Lang.Boolean {
    return Kartlager.slipp(8);
}

(:ikkeFliser)
function slippKart() as Lang.Boolean {
    return false;
}

// Om klokka skal spørre serveren om løpet har fått o-kart: telefonen til
// verten kan ha tegnet det etter at løpet ble hentet.
(:fliser)
function savnerKart() as Lang.Boolean {
    return Lop.kart == null && Lop.hjelpTillatt && Lop.start <= 0 && Lop.poster != null;
}

(:ikkeFliser)
function savnerKart() as Lang.Boolean {
    return false;
}

// Hvor mye av kartet som er på klokka (0–100), -1 når løpet er uten o-kart,
// og `null` når det ikke er noe å melde: ingen hjelp i løpet, eller en
// klokke uten o-kart.
(:fliser)
function kartstatus() as Lang.Number or Null {
    return Lop.hjelpTillatt ? Kartlager.prosent() : null;
}

(:ikkeFliser)
function kartstatus() as Lang.Number or Null {
    return null;
}
