using Toybox.Application;
using Toybox.Communications;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Math;
using Toybox.PersistedContent;
using Toybox.System;
using Toybox.Timer;
using Toybox.WatchUi;

// O-kartet der du er, satt sammen av kartfliser.
//
// Telefonen tegner hele kartet rundt postene i fliser på 128 × 128 piksler,
// i den samme kartflaten som bildene rundt postene (se FLIS_PIKSLER i
// src/lib/klokkekart.ts), og serveren sender dem som fargeløp, som bildene.
// Klokka henter flisene den trenger der du er, holder de siste i minnet,
// limer dem inn i ett lerret rundt deg og dreier lerretet med kursen opp.
// Det er ett lerret og ikke hver flis for seg som dreies: med bilineær
// filtrering ville skjøtene mellom flisene synes.
//
// Kartet er skjerm 2 i postutsettingen (Sider.mc) og «Kart» i løpemenyen i et
// klokkeløp (LopHjelp.mc), der det merker strekket med † som det andre kartet.
// I klokkeløpet leses flisene fra Storage når de er hentet før start
// (Kartlager.mc), så kartet virker uten telefon.
//
// Klokkene som ikke kan dreie et bilde (`drawBitmap2`, Connect IQ 4.2, se
// `kanDreieKart` i HovedView.mc), har bare kartet i klokkeløpet, og med
// kartets opp øverst; i postutsettingen beholder de bildene rundt postene og
// Garmins eget kart.

// Flisene i minnet, og hentingen av dem. Én om gangen, som bildene rundt
// postene: Bluetooth-røret er smalt.
(:fliser)
class Kartfliser {

    // Så mange fliser holdes i minnet. En flis med 64 farger er 16 kB.
    const MAKS_FLISER = 24;
    // Rader per forespørsel: hele flisa, som er rundt 5–10 kB.
    const RADER_PER_DEL = 128;
    const MINST_RADER_PER_DEL = 16;
    // Vent så lenge før en flis som feilet prøves igjen.
    const VENT_ETTER_FEIL_MS = 20000;
    // Et svar som aldri kom, stenger ikke for alltid.
    const SVAR_TIDSFRIST_MS = 45000;
    // Så mye tegnes per tikk, som i Kartbilder.mc.
    const LOP_PER_TIKK = 1000;
    const LOP_PER_RAD = 6;

    // Settet: merket, flisenes side, avbildningen fra grader, og hvor og med
    // hvilken nøkkel de hentes.
    var fv as Lang.String or Null = null;
    var fl as Lang.Number = 128;
    var g as Lang.Array<Lang.Double> or Null = null;
    var sti as Lang.String = "";
    var nokkel as Lang.String or Null = null;

    // `i_j` → flis, og rekkefølgen de sist ble brukt i (sist brukt bakerst).
    var fliser as Lang.Dictionary<Lang.String, Graphics.BufferedBitmap> = {};
    var bruk as Lang.Array<Lang.String> = [];
    var maks as Lang.Number = MAKS_FLISER;
    // Fliser serveren ikke har: kartet er hvitt der.
    var tomme as Lang.Dictionary<Lang.String, Lang.Boolean> = {};
    var feilet as Lang.Dictionary<Lang.String, Lang.Number> = {};
    // Flisene kartet vil ha, de viktigste først.
    var onsket as Lang.Array<Lang.String> = [];
    // Økes når en flis kommer, så kartet limer lerretet på nytt.
    var versjon as Lang.Number = 0;

    var henter as Lang.String or Null = null;
    var henterSiden as Lang.Number = 0;
    // Hvilken av de to svarmetodene kallet som er ute, svarer til. Byttes når
    // et kall gis opp, så et svar som kommer for sent, ikke tas for svaret på
    // det neste: det ville tegnet radene til en annen flis inn i denne.
    // Kartbilder har ikke det samme: klokkene med 128 kB har ikke plass til det.
    var runde as Lang.Boolean = false;
    // Det er mer å lese fra lageret på klokka (Kartlager.mc).
    var leser as Lang.Boolean = true;
    var spurtFra as Lang.Number = 0;
    var radPerDel as Lang.Number = RADER_PER_DEL;
    var ventende as Lang.Dictionary or Null = null;
    var lerret as Graphics.BufferedBitmap or Null = null;
    var rader as Lang.Array or Null = null;
    var radStart as Lang.Number = 0;
    var nesteRad as Lang.Number = 0;
    var hoyde as Lang.Number = 0;

    function initialize() {
    }

    // Settet kartet viser: `{ fv, fl, g }` fra pakka eller klokkeløpet, stien
    // flisene hentes fra og nøkkelen. Et nytt merke kaster alt.
    function settKilde(k as Lang.Dictionary or Null, nySti as Lang.String, nyNokkel as Lang.String or Null) as Void {
        var nyFv = k == null ? null : k["fv"];
        if (!(nyFv instanceof Lang.String)) {
            if (fv != null) {
                tom();
            }
            fv = null;
            return;
        }
        if (fv == null || !(fv as Lang.String).equals(nyFv) || !sti.equals(nySti)) {
            tom();
        }
        fv = nyFv;
        var nyFl = (k as Lang.Dictionary)["fl"];
        fl = nyFl instanceof Lang.Number ? nyFl : 128;
        g = (k as Lang.Dictionary)["g"] as Lang.Array<Lang.Double>;
        sti = nySti;
        nokkel = nyNokkel;
    }

    function tom() as Void {
        fliser = {};
        bruk = [];
        tomme = {};
        feilet = {};
        onsket = [];
        avbryt();
        versjon++;
    }

    function avbryt() as Void {
        // Er et kall ute, hører svaret til flisa som nå gis opp.
        runde = !runde;
        henter = null;
        lerret = null;
        rader = null;
        ventende = null;
    }

    // Fra grader til piksler i kartflaten, som `Modell.tilPiksel`.
    function tilPiksel(la as Lang.Double, lo as Lang.Double) as [Lang.Double, Lang.Double] or Null {
        var a = g;
        if (a == null) {
            return null;
        }
        var dLat = la - a[0];
        var dLon = lo - a[1];
        return [ a[2] + a[3] * dLat + a[4] * dLon, a[5] + a[6] * dLat + a[7] * dLon ];
    }

    // En retning i terrenget som vinkel på kartet, som `Modell.retningPaaKart`.
    function retningPaaKart(retning as Lang.Double) as Lang.Double or Null {
        var a = g;
        if (a == null) {
            return null;
        }
        var dLat = Math.cos(retning);
        var dLon = Math.sin(retning) / Modell.cosLat;
        var px = a[3] * dLat + a[4] * dLon;
        var py = a[6] * dLat + a[7] * dLon;
        return Math.atan2(px, -py).toDouble();
    }

    function id(i as Lang.Number, j as Lang.Number) as Lang.String {
        return i.toString() + "_" + j.toString();
    }

    // Flis (i, j), eller `null` når den ikke er hentet (eller er tom).
    function flis(i as Lang.Number, j as Lang.Number) as Graphics.BufferedBitmap or Null {
        var n = id(i, j);
        var b = fliser[n];
        if (b != null) {
            bruk.remove(n);
            bruk.add(n);
        }
        return b;
    }

    // Om flis (i, j) ennå ikke er her: hverken hentet eller kjent tom.
    function mangler(i as Lang.Number, j as Lang.Number) as Lang.Boolean {
        var n = id(i, j);
        return !fliser.hasKey(n) && !tomme.hasKey(n);
    }

    // Flisene kartet trenger, de viktigste først. Aldri flere enn det er
    // plass til, ellers ville de siste kastet de første.
    function onsk(liste as Lang.Array<Lang.String>) as Void {
        if (liste.size() > maks) {
            liste = liste.slice(0, maks);
        }
        onsket = liste;
    }

    // Kalles av kartets tidtaker, fire ganger i sekundet.
    function tikk() as Void {
        if (rader != null) {
            tegnNoen();
            return;
        }
        if (henter == null) {
            leser = fraLager();
            if (leser) {
                return;
            }
        }
        var naa = System.getTimer();
        if (henter != null) {
            if (naa - henterSiden < SVAR_TIDSFRIST_MS) {
                return;
            }
            avbryt();
        }
        if (fv == null || nokkel == null) {
            return;
        }
        for (var i = 0; i < onsket.size(); i++) {
            var n = onsket[i];
            if (fliser.hasKey(n) || tomme.hasKey(n)) {
                continue;
            }
            var t = feilet[n];
            if (t != null && naa - t < VENT_ETTER_FEIL_MS) {
                continue;
            }
            hent(n);
            return;
        }
    }

    // Tar den viktigste flisa som er lagret på klokka (Kartlager.mc). `true`
    // når en er tatt og tegnes nå.
    function fraLager() as Lang.Boolean {
        var naa = System.getTimer();
        for (var i = 0; i < onsket.size(); i++) {
            var n = onsket[i];
            if (fliser.hasKey(n) || tomme.hasKey(n)) {
                continue;
            }
            var t = feilet[n];
            if (t != null && naa - t < VENT_ETTER_FEIL_MS) {
                continue;
            }
            var r = Kartlager.hentRader(fv, n);
            if (r == null) {
                continue;
            }
            if (r.size() == 0) {
                tomme.put(n, true);
                versjon++;
                continue;
            }
            henter = n;
            henterSiden = naa;
            ventende = null;
            lerret = null;
            tegnDel(fl, r.size(), 0, r);
            return true;
        }
        return false;
    }

    function hent(n as Lang.String) as Void {
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        if (!synk.harTelefon()) {
            return;
        }
        henter = n;
        hoyde = 0;
        ventende = null;
        lerret = null;
        hentDel(0);
    }

    function hentDel(fra as Lang.Number) as Void {
        var n = henter;
        var merke = fv;
        var k = nokkel;
        if (n == null || merke == null || k == null) {
            return;
        }
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        henterSiden = System.getTimer();
        spurtFra = fra;
        // `i_j` er bare sifre, minus og understrek: trenger ingen koding.
        var url = synk.serverUrl() + sti + merke + "/" + n + "/" + fra + "/" + radPerDel + "?lop=1";
        Communications.makeWebRequest(
            url,
            null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :headers => { "Authorization" => "Bearer " + k },
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            runde ? method(:onSvarB) : method(:onSvarA)
        );
    }

    function onSvarA(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        if (!runde) {
            onSvar(svarkode, data);
        }
    }

    function onSvarB(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        if (runde) {
            onSvar(svarkode, data);
        }
    }

    function onSvar(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        var n = henter;
        if (n == null) {
            return;
        }
        if (svarkode == 200 && data instanceof Lang.Dictionary
                && data["r"] instanceof Lang.Array && data["w"] instanceof Lang.Number
                && data["h"] instanceof Lang.Number && data["f"] instanceof Lang.Number) {
            var r = data["r"] as Lang.Array;
            var w = data["w"] as Lang.Number;
            var h = data["h"] as Lang.Number;
            var f = data["f"] as Lang.Number;
            if (r.size() > 0 && w > 0 && h > 0 && f + r.size() <= h) {
                if (rader == null) {
                    if (!tegnDel(w, h, f, r)) {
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
        if ((svarkode == -402 || svarkode == -403) && radPerDel > MINST_RADER_PER_DEL) {
            radPerDel = radPerDel / 2;
            hentDel(spurtFra);
            return;
        }
        avbryt();
        if (svarkode == 404) {
            // Tom flis, eller settet er byttet: da har pakka et nytt merke.
            tomme.put(n as Lang.String, true);
            versjon++;
        } else {
            feilet.put(n as Lang.String, System.getTimer());
        }
        WatchUi.requestUpdate();
    }

    // Gjør klar en bit; den første lager flisa. `false` når det ikke var
    // minne til den: da holdes færre fliser.
    function tegnDel(w as Lang.Number, h as Lang.Number, f as Lang.Number, r as Lang.Array) as Lang.Boolean {
        if (lerret == null || f == 0) {
            var kb = (Application.getApp() as KlokkeApp).getKartbilder();
            var b = null as Graphics.BufferedBitmap or Null;
            try {
                b = kb.lagBilde(w, h, kb.farger);
            } catch (e) {
                b = null;
            }
            if (b == null) {
                slippEldste(2);
                if (maks > 6) {
                    maks = maks - 2;
                }
                var n = henter;
                avbryt();
                if (n != null) {
                    feilet.put(n as Lang.String, System.getTimer());
                }
                return false;
            }
            var dc = (b as Graphics.BufferedBitmap).getDc();
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
            dc.clear();
            lerret = b;
        }
        hoyde = h;
        rader = r;
        radStart = f;
        nesteRad = 0;
        return true;
    }

    function slippEldste(antall as Lang.Number) as Void {
        for (var i = 0; i < antall && bruk.size() > 0; i++) {
            var eldste = bruk[0];
            bruk.remove(eldste);
            fliser.remove(eldste);
        }
    }

    // Tegner noen rader til; når flisa er ferdig, legges den i minnet.
    function tegnNoen() as Void {
        var b = lerret;
        var r = rader;
        if (b == null || r == null) {
            rader = null;
            return;
        }
        var kb = (Application.getApp() as KlokkeApp).getKartbilder();
        var dc = b.getDc();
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
                kb.tegnRad(dc, radStart + y, rad);
            }
            igjen -= kost;
            y++;
        }
        nesteRad = y;
        if (nesteRad < r.size()) {
            return;
        }
        if (radStart + r.size() < hoyde) {
            rader = null;
            var neste = ventende;
            ventende = null;
            if (neste != null) {
                var nf = neste["f"] as Lang.Number;
                var nr = neste["r"] as Lang.Array;
                var nh = neste["h"] as Lang.Number;
                if (tegnDel(neste["w"] as Lang.Number, nh, nf, nr) && nf + nr.size() < nh) {
                    hentDel(nf + nr.size());
                }
            }
            return;
        }

        var n = henter;
        avbryt();
        if (n == null) {
            return;
        }
        while (bruk.size() >= maks) {
            slippEldste(1);
        }
        fliser.put(n as Lang.String, b);
        bruk.add(n as Lang.String);
        feilet.remove(n as Lang.String);
        versjon++;
        WatchUi.requestUpdate();
    }

    // Hvor mange av de ønskede flisene som ennå ikke er her.
    function venterPaa() as Lang.Number {
        var antall = 0;
        for (var i = 0; i < onsket.size(); i++) {
            if (!fliser.hasKey(onsket[i]) && !tomme.hasKey(onsket[i])) {
                antall++;
            }
        }
        return antall;
    }
}

// Flisene i minnet lever videre når kartet lukkes, så de ikke hentes på
// nytt hver gang du blar tilbake til det.
(:fliser)
module Fliskart {
    var fliser as Kartfliser or Null = null;

    function hent() as Kartfliser {
        if (fliser == null) {
            fliser = new Kartfliser();
        }
        return fliser as Kartfliser;
    }
}

// O-kartet rundt deg. `lop` er kartet i et klokkeløp, med løypa tegnet inn;
// ellers postene i postutsettingen.
(:fliser)
class FlisKartView extends WatchUi.View {

    // Så langt (i kartets piksler) du kan flytte deg før lerretet limes på
    // nytt. Lerretet er så mye større enn skjermen på hver side.
    const FLYTT = 24;
    // Minnet som skal være igjen når flisene er tegnet, på klokkene der
    // bildene tar av minnet til appen.
    const RESERVE = 200000;
    // Postringene, som andel av skjermen.
    const RING = 0.045;
    // Lilla som i løypetrykket, en av skjermens 64 farger.
    const LILLA = 0xAA00AA;

    var lop as Lang.Boolean;
    var fliser as Kartfliser;
    var timer as Timer.Timer or Null = null;
    // START bytter mellom kursen opp og kartets opp.
    var kartOpp as Lang.Boolean = false;

    var lerret as Graphics.BufferedBitmap or Null = null;
    var lerretSide as Lang.Number = 0;
    // Øvre venstre hjørne av lerretet i kartflatens piksler.
    var lerretX as Lang.Number = 0;
    var lerretY as Lang.Number = 0;
    var lerretVersjon as Lang.Number = -1;
    var lerretFeil as Lang.Boolean = false;
    var erRund as Lang.Boolean = false;
    var tikkNr as Lang.Number = 0;
    // Fliser på lerretet som ennå ikke er her.
    var hull as Lang.Number = 0;

    function initialize(iLop as Lang.Boolean) {
        View.initialize();
        lop = iLop;
        fliser = Fliskart.hent();
        erRund = System.getDeviceSettings().screenShape == System.SCREEN_SHAPE_ROUND;
        settKilde();
    }

    function settKilde() as Void {
        if (lop) {
            fliser.settKilde(Lop.kart, "/api/klokke/lop/flis/", Lop.nokkel);
        } else {
            fliser.settKilde(Modell.kart, "/api/klokke/flis/", Modell.nokkel);
        }
    }

    function onShow() as Void {
        if (lop) {
            Lop.hjelpVises(true);
        }
        if (timer == null) {
            timer = new Timer.Timer();
            // I et løp ofte: flisene fra lageret tegnes litt for hvert tikk,
            // og løperen venter på kartet.
            (timer as Timer.Timer).start(method(:onTikk), lop ? 50 : 250, true);
        }
    }

    function onHide() as Void {
        if (lop) {
            Lop.hjelpVises(false);
        }
        if (timer != null) {
            (timer as Timer.Timer).stop();
            timer = null;
        }
        // Lerretet er stort; flisene beholdes.
        lerret = null;
        lerretVersjon = -1;
    }

    function onTikk() as Void {
        settKilde();
        fliser.tikk();
        tikkNr++;
        if (!lop) {
            Sider.sjekkHold();
        } else if (tikkNr % 5 != 0) {
            return;
        }
        WatchUi.requestUpdate();
    }

    function byttRetning() as Void {
        kartOpp = !kartOpp;
        WatchUi.requestUpdate();
    }

    // Posten kartet viser vei til: [lat, lon], eller `null`.
    function maalPunkt() as Lang.Array<Lang.Double> or Null {
        if (lop) {
            var p = Lop.hjelpMaal();
            return p == null ? null
                : [(p[Lop.LAT] as Lang.Numeric).toDouble(), (p[Lop.LON] as Lang.Numeric).toDouble()];
        }
        var m = Modell.maal();
        return m == null ? null
            : [(m[Modell.LAT] as Lang.Numeric).toDouble(), (m[Modell.LON] as Lang.Numeric).toDouble()];
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var mx = w / 2;
        var my = h / 2;
        var minst = w < h ? w : h;
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_WHITE);
        dc.clear();

        if (fliser.fv == null) {
            dc.drawText(mx, my, Graphics.FONT_SMALL, "Kartet er ikke\nklart ennå", senter);
            return;
        }
        // Midten: deg, ellers posten.
        var midt = null as [Lang.Double, Lang.Double] or Null;
        var harGps = Modell.lat != null && Modell.lon != null;
        if (harGps) {
            midt = fliser.tilPiksel(Modell.lat as Lang.Double, Modell.lon as Lang.Double);
        } else {
            var m = maalPunkt();
            if (m != null) {
                midt = fliser.tilPiksel(m[0], m[1]);
            }
        }
        if (midt == null) {
            dc.drawText(mx, my, Graphics.FONT_SMALL, "Venter på GPS...", senter);
            return;
        }
        var cx = midt[0];
        var cy = midt[1];

        // Som bildene rundt postene: en skjerm over 280 piksler forstørrer.
        var skala = minst > 280 && kanDreieKart() ? minst / 280.0 : 1.0;
        var dreid = 0.0d;
        var paaKart = null as Lang.Double or Null;
        var retning = Modell.klokkeretning();
        if (retning != null) {
            paaKart = fliser.retningPaaKart(retning as Lang.Double);
            if (paaKart != null && !kartOpp && kanDreieKart()) {
                dreid = paaKart as Lang.Double;
            }
        }

        limLerret(w, h, skala, cx, cy);
        var b = lerret;
        if (b != null) {
            tegnLerret(dc, b, mx, my, (lerretX - cx).toFloat(), (lerretY - cy).toFloat(), skala, dreid.toFloat());
        } else if (lerretFeil) {
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.drawText(mx, my - 40, Graphics.FONT_XTINY, "For lite minne til kartet", senter);
        }

        var cosD = Math.cos(dreid).toFloat();
        var sinD = Math.sin(dreid).toFloat();
        var ring = (minst * RING).toNumber();
        if (ring < 8) {
            ring = 8;
        }
        if (lop) {
            tegnLoypa(dc, mx, my, cx, cy, skala, cosD, sinD, ring);
        } else {
            tegnPostene(dc, mx, my, cx, cy, skala, cosD, sinD, ring);
        }

        // Deg: en prikk i midten, og en strek dit du peker.
        if (harGps) {
            if (paaKart != null) {
                var v = (paaKart as Lang.Double) - dreid;
                dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(3);
                dc.drawLine(mx, my, (mx + Math.sin(v) * 24).toNumber(), (my - Math.cos(v) * 24).toNumber());
                dc.setPenWidth(1);
            }
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(mx, my, 8);
            dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(mx, my, 6);
        }

        // Nord, i kanten.
        var nord = fliser.retningPaaKart(0.0d);
        if (nord != null) {
            var nv = (nord as Lang.Double) - dreid;
            var nr = minst / 2 - 14;
            var nx = (mx + Math.sin(nv) * nr).toNumber();
            var ny = (my - Math.cos(nv) * nr).toNumber();
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(nx, ny, 10);
            dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
            dc.drawText(nx, ny, Graphics.FONT_XTINY, "N", senter);
        }

        // Avstanden til posten nederst, og om kartet fortsatt hentes.
        var tekst = null as Lang.String or Null;
        var m = maalPunkt();
        if (m != null && harGps) {
            var nordM = (m[0] - (Modell.lat as Lang.Double)) * Modell.METER_PER_GRAD;
            var ostM = (m[1] - (Modell.lon as Lang.Double)) * Modell.METER_PER_GRAD * Modell.cosLat;
            var d = Math.sqrt(nordM * nordM + ostM * ostM).toNumber();
            tekst = d >= 1000 ? (d / 1000.0).format("%.1f") + " km" : d.toString() + " m";
        }
        // I et løp teller bare det du ser: resten av kartet er kanskje aldri
        // hentet, og avstanden skal ikke vente på det.
        if ((lop ? hull : fliser.venterPaa()) > 0) {
            var synk = (Application.getApp() as KlokkeApp).getSynk();
            tekst = fliser.leser || synk.harTelefon() ? "Henter kart..." : "Ikke hele kartet";
        }
        if (tekst != null) {
            var ty = (h * 0.86).toNumber();
            var tw = dc.getTextWidthInPixels(tekst as Lang.String, Graphics.FONT_XTINY) + 12;
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(mx - tw / 2, ty - 12, tw, 24, 6);
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.drawText(mx, ty, Graphics.FONT_XTINY, tekst as Lang.String, senter);
        }
    }

    // Tegner lerretet dreid og forstørret om (mx, my), med hjørnet sitt i
    // (x, y) i kartets piksler derfra.
    (:bitmapNy)
    function tegnLerret(dc as Graphics.Dc, b as Graphics.BufferedBitmap, mx as Lang.Number, my as Lang.Number,
            x as Lang.Float, y as Lang.Float, skala as Lang.Float, dreid as Lang.Float) as Void {
        // Leses bakfra: deg til origo, forstørr, drei, og origo i midten.
        var t = new Graphics.AffineTransform();
        t.rotate(-dreid);
        t.scale(skala, skala);
        t.translate(x, y);
        dc.drawBitmap2(mx, my, b, {
            :transform => t,
            :filterMode => Graphics.FILTER_MODE_BILINEAR
        });
    }

    // Uten dreining og forstørring: `skala` er 1 og `dreid` 0 på disse klokkene.
    (:bitmapGammel)
    function tegnLerret(dc as Graphics.Dc, b as Graphics.BufferedBitmap, mx as Lang.Number, my as Lang.Number,
            x as Lang.Float, y as Lang.Float, skala as Lang.Float, dreid as Lang.Float) as Void {
        dc.drawBitmap(Math.round(mx + x).toNumber(), Math.round(my + y).toNumber(), b);
    }

    // Uten palett: `drawBitmap2` avviser et bilde med palett («Source must not
    // use a color palette»). Flisene limes inn med `drawBitmap`, og kan ha den.
    (:bitmapNy)
    function lagLerret(side as Lang.Number) as Graphics.BufferedBitmap {
        return Graphics.createBufferedBitmap({ :width => side, :height => side }).get() as Graphics.BufferedBitmap;
    }

    // Med palett, som er halvparten så stort. Bildene ligger her i minnet til
    // appen, og går det tomt, stopper den: antallet fliser følger det som er
    // ledig når lerretet er laget.
    (:bitmapGammel)
    function lagLerret(side as Lang.Number) as Graphics.BufferedBitmap {
        var kb = (Application.getApp() as KlokkeApp).getKartbilder();
        var b = kb.lagBilde(side, side, kb.farger);
        var ledig = System.getSystemStats().freeMemory - RESERVE;
        var plass = fliser.fliser.size() + ledig / (fliser.fl * fliser.fl + 512);
        fliser.maks = plass < 4 ? 4 : (plass > fliser.MAKS_FLISER ? fliser.MAKS_FLISER : plass);
        return b;
    }

    // Limer flisene rundt (cx, cy) inn i lerretet, når du har flyttet deg et
    // stykke, eller en ny flis har kommet. Sier også fra hvilke fliser
    // kartet trenger: de som synes først, nærmest midten, så en ring rundt.
    function limLerret(w as Lang.Number, h as Lang.Number, skala as Lang.Float,
            cx as Lang.Double, cy as Lang.Double) as Void {
        // En rund skjerm dekkes av et lerret på diameteren, uansett dreining;
        // en firkantet av diagonalen.
        var synlig = erRund ? (w < h ? w : h) : Math.sqrt(w * w + h * h);
        var side = Math.ceil(synlig / skala).toNumber() + 2 * FLYTT;
        var x0 = cx.toNumber() - side / 2;
        var y0 = cy.toNumber() - side / 2;
        var flyttet = lerret == null
            || (cx - (lerretX + lerretSide / 2)).abs() > FLYTT
            || (cy - (lerretY + lerretSide / 2)).abs() > FLYTT
            || lerretSide != side;
        if (!flyttet && lerretVersjon == fliser.versjon) {
            return;
        }
        if (flyttet) {
            lerretX = x0;
            lerretY = y0;
        }
        if (lerret == null || lerretSide != side) {
            lerret = null;
            try {
                lerret = lagLerret(side);
                lerretSide = side;
                lerretFeil = false;
            } catch (e) {
                lerretFeil = true;
                return;
            }
        }
        var b = lerret as Graphics.BufferedBitmap;
        var ldc = b.getDc();
        ldc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
        ldc.clear();
        var fl = fliser.fl;
        var i0 = gulv(lerretX, fl);
        var i1 = gulv(lerretX + lerretSide - 1, fl);
        var j0 = gulv(lerretY, fl);
        var j1 = gulv(lerretY + lerretSide - 1, fl);
        hull = 0;
        for (var j = j0; j <= j1; j++) {
            for (var i = i0; i <= i1; i++) {
                if (fliser.mangler(i, j)) {
                    hull++;
                }
                var f = fliser.flis(i, j);
                if (f != null) {
                    ldc.drawBitmap(i * fl - lerretX, j * fl - lerretY, f);
                }
            }
        }
        lerretVersjon = fliser.versjon;

        // Flisene kartet vil ha: de som synes, etter avstanden fra midten,
        // og så de rundt, så de er klare når du løper dit.
        var ci = gulv(cx.toNumber(), fl);
        var cj = gulv(cy.toNumber(), fl);
        var liste = [] as Lang.Array<Lang.String>;
        var lengst = (i1 - i0 > j1 - j0 ? i1 - i0 : j1 - j0) + 2;
        for (var ring = 0; ring <= lengst && liste.size() < fliser.maks; ring++) {
            for (var dj = -ring; dj <= ring; dj++) {
                for (var di = -ring; di <= ring; di++) {
                    if (di.abs() != ring && dj.abs() != ring) {
                        continue;
                    }
                    var i = ci + di;
                    var j = cj + dj;
                    if (i >= i0 - 1 && i <= i1 + 1 && j >= j0 - 1 && j <= j1 + 1) {
                        liste.add(fliser.id(i, j));
                    }
                }
            }
        }
        fliser.onsk(liste);
    }

    // Heltallsdivisjon som runder ned, også for negative tall.
    function gulv(a as Lang.Number, b as Lang.Number) as Lang.Number {
        var q = a / b;
        if (a < 0 && q * b != a) {
            q--;
        }
        return q;
    }

    // Et punkt i grader på skjermen, dreid og forstørret som kartet.
    function paaSkjerm(la as Lang.Double, lo as Lang.Double, mx as Lang.Number, my as Lang.Number,
            cx as Lang.Double, cy as Lang.Double, skala as Lang.Float, cosD as Lang.Float,
            sinD as Lang.Float) as [Lang.Number, Lang.Number] or Null {
        var p = fliser.tilPiksel(la, lo);
        if (p == null) {
            return null;
        }
        var dx = (p[0] - cx).toFloat();
        var dy = (p[1] - cy).toFloat();
        return [
            (mx + skala * (dx * cosD + dy * sinD)).toNumber(),
            (my + skala * (dy * cosD - dx * sinD)).toNumber()
        ];
    }

    // Løypa i klokkeløpet: starttrekanten, strekkene, postene og målet,
    // med posten klokka venter på tydeligst.
    function tegnLoypa(dc as Graphics.Dc, mx as Lang.Number, my as Lang.Number,
            cx as Lang.Double, cy as Lang.Double, skala as Lang.Float, cosD as Lang.Float,
            sinD as Lang.Float, ring as Lang.Number) as Void {
        var poster = Lop.poster;
        if (poster == null) {
            return;
        }
        var punkter = [] as Lang.Array<[Lang.Number, Lang.Number] or Null>;
        var arter = [] as Lang.Array<Lang.String>;
        var sp = Lop.startPost;
        if (sp != null) {
            punkter.add(paaSkjerm((sp[Lop.LAT] as Lang.Numeric).toDouble(), (sp[Lop.LON] as Lang.Numeric).toDouble(),
                mx, my, cx, cy, skala, cosD, sinD));
            arter.add("s");
        }
        var forste = punkter.size();
        for (var i = 0; i < poster.size(); i++) {
            var p = poster[i];
            punkter.add(paaSkjerm((p[Lop.LAT] as Lang.Numeric).toDouble(), (p[Lop.LON] as Lang.Numeric).toDouble(),
                mx, my, cx, cy, skala, cosD, sinD));
            arter.add(p[Lop.ART] instanceof Lang.String ? p[Lop.ART] as Lang.String : "p");
        }
        var neste = Lop.start > 0 ? forste + Lop.neste : (sp != null ? 0 : -1);
        dc.setColor(LILLA, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(3);
        // Strekkene, kortet inn ved ringene. I poengløype er rekkefølgen fri, så strekk tegnes ikke.
        for (var i = 1; !Lop.erPoeng() && i < punkter.size(); i++) {
            var a = punkter[i - 1];
            var b = punkter[i];
            if (a == null || b == null) {
                continue;
            }
            var dx = (b[0] - a[0]).toFloat();
            var dy = (b[1] - a[1]).toFloat();
            var l = Math.sqrt(dx * dx + dy * dy).toFloat();
            if (l <= 2 * ring + 2) {
                continue;
            }
            var kx = dx / l * (ring + 1);
            var ky = dy / l * (ring + 1);
            dc.drawLine((a[0] + kx).toNumber(), (a[1] + ky).toNumber(), (b[0] - kx).toNumber(), (b[1] - ky).toNumber());
        }
        for (var i = 0; i < punkter.size(); i++) {
            var p = punkter[i];
            if (p == null) {
                continue;
            }
            dc.setPenWidth(i == neste ? 5 : 3);
            var art = arter[i];
            if ("s".equals(art)) {
                var r = ring + 2;
                dc.drawLine(p[0], p[1] - r, p[0] + r * 87 / 100, p[1] + r / 2);
                dc.drawLine(p[0] + r * 87 / 100, p[1] + r / 2, p[0] - r * 87 / 100, p[1] + r / 2);
                dc.drawLine(p[0] - r * 87 / 100, p[1] + r / 2, p[0], p[1] - r);
            } else {
                dc.drawCircle(p[0], p[1], ring);
                if ("m".equals(art)) {
                    dc.drawCircle(p[0], p[1], ring * 2 / 3);
                }
            }
        }
        dc.setPenWidth(1);
    }

    // Postene i postutsettingen: lilla ring for det som gjenstår, en tynn
    // grønn for det som er ferdig, og posten klokka viser vei til i rødt.
    function tegnPostene(dc as Graphics.Dc, mx as Lang.Number, my as Lang.Number,
            cx as Lang.Double, cy as Lang.Double, skala as Lang.Float, cosD as Lang.Float,
            sinD as Lang.Float, ring as Lang.Number) as Void {
        var maal = Modell.maal();
        var maalId = maal != null ? maal[Modell.ID] as Lang.String : null;
        var w = dc.getWidth();
        var h = dc.getHeight();
        var maalPaa = null as [Lang.Number, Lang.Number] or Null;
        for (var i = 0; i < Modell.poster.size(); i++) {
            var post = Modell.poster[i];
            var p = paaSkjerm((post[Modell.LAT] as Lang.Numeric).toDouble(),
                (post[Modell.LON] as Lang.Numeric).toDouble(), mx, my, cx, cy, skala, cosD, sinD);
            if (p == null || p[0] < -ring || p[1] < -ring || p[0] > w + ring || p[1] > h + ring) {
                continue;
            }
            if (maalId != null && (post[Modell.ID] as Lang.String).equals(maalId)) {
                maalPaa = p;
                continue;
            }
            var gjen = Modell.gjenstaarStatus(post);
            dc.setColor(gjen ? LILLA : Graphics.COLOR_DK_GREEN, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(gjen ? 3 : 2);
            dc.drawCircle(p[0], p[1], ring);
        }
        if (maalPaa != null) {
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(7);
            dc.drawCircle(maalPaa[0], maalPaa[1], ring);
            dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(4);
            dc.drawCircle(maalPaa[0], maalPaa[1], ring);
        }
        dc.setPenWidth(1);
    }
}

// Kartet i postutsettingen, skjerm 2 (Sider.mc): START bytter mellom
// kursen opp og kartets opp, OPP og NED blar som på de andre skjermene.
(:fliser)
class FlisKartDelegate extends SideDelegate {

    var view as FlisKartView;

    function initialize(v as FlisKartView) {
        SideDelegate.initialize();
        view = v;
    }

    function kortStart() as Void {
        view.byttRetning();
    }

    function onSelect() as Lang.Boolean {
        view.byttRetning();
        return true;
    }
}

// Kartet i klokkeløpet, åpnet fra løpemenyen. BACK lukker.
(:fliser)
class FlisLopDelegate extends WatchUi.BehaviorDelegate {

    var view as FlisKartView;

    function initialize(v as FlisKartView) {
        BehaviorDelegate.initialize();
        view = v;
    }

    function onSelect() as Lang.Boolean {
        view.byttRetning();
        return true;
    }

    function onBack() as Lang.Boolean {
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}

// Om o-kartet i fliser kan vises: serveren har flisene, til løpet (`lop`)
// eller til arrangementet — det siste bare på klokkene som kan dreie det.
(:fliser)
function harFlisKart(lop as Lang.Boolean) as Lang.Boolean {
    if (lop) {
        return Lop.kart != null;
    }
    var k = Modell.kart;
    return kanDreieKart() && k != null && (k as Lang.Dictionary).hasKey("fv");
}

(:ikkeFliser)
function harFlisKart(lop as Lang.Boolean) as Lang.Boolean {
    return false;
}

// Viser o-kartet: skjerm 2 i postutsettingen, eller over løpeskjermen.
(:fliser)
function visFlisKart(lop as Lang.Boolean, overgang as WatchUi.SlideType) as Void {
    var kart = new FlisKartView(lop);
    if (lop) {
        WatchUi.pushView(kart, new FlisLopDelegate(kart), overgang);
    } else {
        WatchUi.switchToView(kart, new FlisKartDelegate(kart), overgang);
    }
}

(:ikkeFliser)
function visFlisKart(lop as Lang.Boolean, overgang as WatchUi.SlideType) as Void {
}
