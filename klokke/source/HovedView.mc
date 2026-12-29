using Toybox.Application;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Math;
using Toybox.Position;
using Toybox.System;
using Toybox.Timer;
using Toybox.WatchUi;

// Hovedskjermen: kompasspil, avstand, kode, utstyr og beskrivelse for posten
// du er på vei til.
//
// Tegner også koblingsskjermen når klokka ikke er koblet til et arrangement.
// Kjører en 250 ms oppdateringstimer bare mens skjermen er synlig, slik at
// kompasspila snur seg jevnt uten å tappe batteri i menyer eller bekreftelser.
class HovedView extends WatchUi.View {

    const KOMPASS_MS = 250;

    var uiTimer as Timer.Timer or Null = null;
    // Cache for kappet beskrivelsestekst, så onUpdate ikke allokerer strenger.
    var cacheId as Lang.String or Null = null;
    var cacheTekst as Lang.String = "";
    var cacheKort as Lang.String = "";

    function initialize() {
        View.initialize();
    }

    var spurTimer as Timer.Timer or Null = null;

    function onShow() as Void {
        sporOmModus();
        sporOmForrigeLop();
        if (uiTimer == null) {
            uiTimer = new Timer.Timer();
            (uiTimer as Timer.Timer).start(method(:onUiTikk), KOMPASS_MS, true);
        }
    }

    function onHide() as Void {
        if (uiTimer != null) {
            (uiTimer as Timer.Timer).stop();
            uiTimer = null;
        }
        if (spurTimer != null) {
            (spurTimer as Timer.Timer).stop();
            spurTimer = null;
        }
        // En knapp åpnet noe annet: da er kvitteringen sett.
        Modell.slippKvittering();
        frigiDreielerret();
    }

    // Ved oppstart: spør hva du skal gjøre — sjekk, utsetting, kontroll,
    // innhenting — så klokka viser de rette postene fra første stund.
    // Aktiviteten tas opp først når modusen er valgt (ModusDelegate), eller
    // med en gang når det ikke er noe å velge. Kalles også fra tikket, så
    // spørsmålet kommer når postene er hentet etter en ny kobling.
    (:ikkeArrangor)
    function sporOmModus() as Void {
    }

    (:arrangor)
    function sporOmModus() as Void {
        if (Modell.nokkel == null || Sider.modusSpurt || spurTimer != null) {
            return;
        }
        var moduser = Modell.tilgjengeligeModuser();
        if (moduser.size() > 1) {
            Sider.modusSpurt = true;
            spurTimer = new Timer.Timer();
            (spurTimer as Timer.Timer).start(method(:spurModus), 50, false);
        } else if (Modell.poster.size() > 0) {
            Sider.modusSpurt = true;
            if (!Opptak.begynt) {
                Opptak.begynn();
            }
        }
    }

    (:arrangor)
    function spurModus() as Void {
        spurTimer = null;
        WatchUi.pushView(lagModusvalg(), new ModusDelegate(), WatchUi.SLIDE_UP);
    }

    // Ved oppstart uten kobling: har løperen brukt en løpskode før, foreslås
    // det samme løpet med tittel og dato så man slipper å taste koden på nytt.
    (:ikkeLoper)
    function sporOmForrigeLop() as Void {
    }

    (:loper)
    function sporOmForrigeLop() as Void {
        if (Modell.nokkel != null || Lop.aktiv() || Lop.sistKode == null
                || Sider.lopSpurt || spurTimer != null) {
            return;
        }
        Sider.lopSpurt = true;
        spurTimer = new Timer.Timer();
        (spurTimer as Timer.Timer).start(method(:spurForrigeLop), 50, false);
    }

    (:loper)
    function spurForrigeLop() as Void {
        spurTimer = null;
        visForrigeLopValg(WatchUi.SLIDE_UP);
    }

    function onUiTikk() as Void {
        Sider.sjekkHold();
        sporOmModus();
        sporOmForrigeLop();
        tikkPoster();
    }

    (:ikkeArrangor)
    function tikkPoster() as Void {
    }

    (:arrangor)
    function tikkPoster() as Void {
        if (Modell.nokkel != null) {
            (Application.getApp() as KlokkeApp).getKartbilder().tikk();
            // Kvitteringen skal bort når tida er ute, også uten GPS.
            if (Modell.kvitteringTil != 0) {
                WatchUi.requestUpdate();
            } else if (Modell.lat != null && ((System.getTimer() & 768) == 0 || !Modell.visKart || (Modell.kursOpp && kanDreieKart()))) {
                WatchUi.requestUpdate();
            }
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var midt = w / 2;
        var synk = (Application.getApp() as KlokkeApp).getSynk();

        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var varsel = lys ? Graphics.COLOR_ORANGE : Graphics.COLOR_YELLOW;
        var okFarge = Skjerm.gronn(lys);

        if (Modell.nokkel == null) {
            dc.setColor(fg, bg);
            dc.clear();
            tegnKobling(dc, midt, h, synk, fg, dempet, varsel);
            return;
        }
        tegnPostskjerm(dc, synk, fg, bg, dempet, varsel, okFarge);
    }

    (:ikkeArrangor)
    function tegnPostskjerm(dc as Graphics.Dc, synk as Synk, fg as Lang.Number, bg as Lang.Number,
            dempet as Lang.Number, varsel as Lang.Number, okFarge as Lang.Number) as Void {
    }

    // Skjermen når klokka er koblet til et arrangement: posten du er på vei
    // til, eller at alt er ferdig.
    (:arrangor)
    function tegnPostskjerm(dc as Graphics.Dc, synk as Synk, fg as Lang.Number, bg as Lang.Number,
            dempet as Lang.Number, varsel as Lang.Number, okFarge as Lang.Number) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var midt = w / 2;

        if (Modell.harKvittering()) {
            dc.setColor(fg, bg);
            dc.clear();
            Skjerm.topp(dc, synk);
            tegnStatus(dc, midt, h, synk, dempet, varsel);
            tegnKvittering(dc, fg, bg, dempet, varsel);
            return;
        }

        var post = Modell.maal();
        if (post == null) {
            dc.setColor(fg, bg);
            dc.clear();
            Skjerm.topp(dc, synk);
            tegnStatus(dc, midt, h, synk, dempet, varsel);

            var tekst = "";
            var dine = Modell.bareMine && Modell.harMine() && Modell.antallGjenstaarUtenFilter() > 0;
            if (Modell.poster.size() == 0) {
                tekst = synk.feil != null ? (synk.feil as Lang.String) : "Henter poster...";
            } else if (dine) {
                tekst = "Alle dine er ferdige.\nMeny: slå av Bare mine";
            } else {
                tekst = Modell.modusFerdigTekst(Modell.modus);
            }
            // Postene er ferdige: pil og avstand tilbake dit økta startet, så
            // du finner bilen også på en klokke uten kart.
            var start = Modell.poster.size() > 0 ? Modell.startpunkt() : null;
            if (start != null) {
                tegnTilStart(dc, midt, h, start as Lang.Array, [ tekst, dine ? "Dine ferdige" : "Alle ferdige" ],
                    fg, dempet, okFarge);
                return;
            }
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            Skjerm.avsnitt(dc, h / 2, Graphics.FONT_SMALL, tekst);
            // Økta er ikke over fordi postene er ferdige: kartet og
            // treningsdataene er der fortsatt, og aktiviteten tas opp til du
            // avslutter med BACK — på vei tilbake til bilen, for eksempel.
            if (Modell.poster.size() > 0) {
                dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
                Skjerm.enAv(dc, (h * 0.76).toNumber(), Graphics.FONT_XTINY,
                    [ (WatchUi has :MapView) || Sider.visesFliser() ? "OPP/NED: kart og data" : "OPP/NED: treningsdata" ]);
                Skjerm.opptak(dc);
            }
            return;
        }

        var d = Modell.avstand(post);
        var framme = d != null && d <= Modell.PAA_POSTEN_M;
        var kode = post[Modell.KODE] as Lang.String;
        var utstyr = Modell.utstyrPaa(post);
        var andel = null as Lang.Float or Null;

        // Kartbildet rundt posten, når telefonen har tegnet det. Sjekkes før
        // kompassvisningen tegnes så vi unngår dobbelt `clear()` og dobbel statuslinje.
        if (Modell.visKart && Modell.kart != null) {
            var kartbilder = (Application.getApp() as KlokkeApp).getKartbilder();
            var pid0 = post[Modell.ID] as Lang.String;
            var bilde = kartbilder.bilde(pid0);
            if (bilde != null) {
                tegnKartvisning(dc, w, h, post, bilde, d, framme, kode, utstyr);
                return;
            }
            andel = kartbilder.framdrift(pid0);
        }

        dc.setColor(fg, bg);
        dc.clear();
        Skjerm.topp(dc, synk);
        tegnStatus(dc, midt, h, synk, dempet, varsel);
        Skjerm.opptak(dc);
        var beskr = post[Modell.BESKRIVELSE] instanceof Lang.String
            ? (post[Modell.BESKRIVELSE] as Lang.String) : "";
        var kort = kortCached(dc, post[Modell.ID] as Lang.String, beskr, (w * 0.64).toNumber());
        var gjor = Modell.modusKnapp(Modell.modus);
        if (framme) {
            tegnFramme(dc, h, kode, utstyr, kort, fg, dempet, varsel, okFarge);
            Skjerm.knapp(dc, Skjerm.START, gjor, okFarge, true);
            return;
        }

        // Pila mellom koden og avstanden, med plass til «N» i ringen både
        // øverst og nederst. Står utstyret under koden, er det mindre plass.
        var pilY = 0.495;
        var pilR = 0.12;
        var avstandY = 0.73;
        if (utstyr != null) {
            pilY = 0.543;
            pilR = 0.097;
            avstandY = 0.74;
        }
        pilY = (h * pilY).toNumber();
        pilR = (h * pilR).toNumber();

        if (d == null) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            Skjerm.avsnitt(dc, (h * 0.55).toNumber(), Graphics.FONT_MEDIUM, "Venter på GPS");
        } else {
            var peil = Modell.peiling(post);
            if (peil != null) {
                tegnPil(dc, midt, pilY, pilR, peil, dempet);
                // Kartbildet er på vei fra telefonen: kompassringen fylles.
                if (andel != null) {
                    tegnFramdrift(dc, midt, pilY, pilR * 118 / 100, andel as Lang.Float);
                }
            }
        }

        // Koden øverst: det er den du leser av mot enheten du har i hånda.
        // Etter pila, så ringen aldri ligger oppå.
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        if (Skjerm.ordVannrett()) {
            // Et vannrett ord ved START står på den samme linja.
            dc.drawText(w * 40 / 100, h * 275 / 1000, Graphics.FONT_LARGE, kode, Skjerm.SENTER);
        } else {
            Skjerm.linje(dc, h * 275 / 1000, Graphics.FONT_LARGE, kode);
        }

        if (utstyr != null) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            Skjerm.linjeVedBue(dc, (h * 0.36).toNumber(), Graphics.FONT_XTINY, utstyr);
        }

        if (d != null) {
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            Skjerm.avstand(dc, (h * avstandY).toNumber(), d as Lang.Double, false, Graphics.FONT_NUMBER_MILD);
        }
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.845).toNumber(), Graphics.FONT_XTINY, kort, Skjerm.SENTER);

        Skjerm.knapp(dc, Skjerm.START, gjor, dempet, false);
        // Posten er valgt for hånd: BACK går tilbake til den nærmeste. Et
        // vannrett ord ville stått oppå avstanden.
        if (Modell.valgt != null && !Skjerm.ordVannrett()) {
            Skjerm.knapp(dc, Skjerm.BACK, "nærmeste", dempet, false);
        }
    }

    // Framme ved posten: koden stort, det er den du leser av mot enheten du har i
    // hånda, og hva START gjør, i grønt.
    (:arrangor)
    function tegnFramme(dc as Graphics.Dc, h as Lang.Number, kode as Lang.String, utstyr as Lang.String or Null,
            beskr as Lang.String, fg as Lang.Number, dempet as Lang.Number, varsel as Lang.Number,
            okFarge as Lang.Number) as Void {
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        Skjerm.stort(dc, (h * 0.39).toNumber(), kode, true,
            BekreftView.erTall(kode) ? Graphics.FONT_NUMBER_HOT : Graphics.FONT_LARGE);
        dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
        Skjerm.linje(dc, (h * 0.61).toNumber(), Graphics.FONT_SMALL, "Du er framme");
        var y = 0.72;
        if (utstyr != null) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            Skjerm.linje(dc, (h * y).toNumber(), Graphics.FONT_XTINY, utstyr);
            y = 0.80;
        }
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        Skjerm.linje(dc, (h * y).toNumber(), Graphics.FONT_XTINY, beskr);
    }

    // Ferdigskjermen: hva som er ferdig øverst, og pil og avstand tilbake til
    // der økta startet. Nærmere enn `PAA_POSTEN_M` er du framme.
    (:arrangor)
    function tegnTilStart(dc as Graphics.Dc, midt as Lang.Number, h as Lang.Number, start as Lang.Array,
            tekster as Lang.Array<Lang.String>, fg as Lang.Number, dempet as Lang.Number, okFarge as Lang.Number) as Void {
        var pilY = (h * 0.495).toNumber();
        var pilR = (h * 0.12).toNumber();
        var d = Modell.avstand(start);
        var peil = Modell.peiling(start);
        if (d == null || peil == null) {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            Skjerm.avsnitt(dc, pilY, Graphics.FONT_SMALL, "Venter på GPS...");
        } else if (d <= Modell.PAA_POSTEN_M) {
            dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
            Skjerm.avsnitt(dc, pilY, Graphics.FONT_MEDIUM, "Ved start");
        } else {
            tegnPil(dc, midt, pilY, pilR, peil as Lang.Double, dempet);
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            Skjerm.avstand(dc, (h * 0.73).toNumber(), d as Lang.Double, false, Graphics.FONT_NUMBER_MILD);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.845).toNumber(), Graphics.FONT_XTINY, "til start", Skjerm.SENTER);
        }
        Skjerm.opptak(dc);
        // Etter pila, som koden på postskjermen.
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        Skjerm.enAv(dc, (h * 0.245).toNumber(), Graphics.FONT_XTINY, tekster);
    }

    // Det som er hentet av kartbildet, som en tydelig bue på kompassringen, med
    // klokka fra toppen.
    (:arrangor)
    function tegnFramdrift(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, r as Lang.Number,
            andel as Lang.Float) as Void {
        var grader = (andel * 360).toNumber();
        if (grader <= 0) {
            return;
        }
        dc.setPenWidth(3);
        dc.setColor(Graphics.COLOR_BLUE, Graphics.COLOR_TRANSPARENT);
        if (grader >= 360) {
            dc.drawCircle(x, y, r);
        } else {
            // drawArc teller mot klokka fra klokka tre; start på tolv.
            dc.drawArc(x, y, r, Graphics.ARC_CLOCKWISE, 90, 90 - grader);
        }
        dc.setPenWidth(1);
    }

    // Kartbildet rundt posten, med trådkors der posten skal stå og en prikk
    // der du er. Bildet har kartets opp øverst, som papirkartet — eller
    // retningen du peker, på klokkene som kan dreie det.
    (:arrangor)
    function tegnKartvisning(
        dc as Graphics.Dc,
        w as Lang.Number,
        h as Lang.Number,
        post as Lang.Array,
        bilde as Graphics.BufferedBitmap,
        d as Lang.Double or Null,
        framme as Lang.Boolean,
        kode as Lang.String,
        utstyr as Lang.String or Null
    ) as Void {
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        var okFarge = Skjerm.gronn(false);
        var mx = w / 2;
        var my = h / 2;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        // Bildets side står i kartet, eller er utsnittet klokka ba om; et
        // bilde i minnet kan ikke spørres om størrelsen på en fēnix 6.
        var side = (Application.getApp() as KlokkeApp).getKartbilder().bildeside();

        // Retningen du peker, som vinkel på bildet. Leses én gang per
        // tegning: `klokkeretning` glatter for hvert kall.
        var paaKart = null as Lang.Double or Null;
        var retning = Modell.klokkeretning();
        if (retning != null) {
            paaKart = Modell.retningPaaKart(retning as Lang.Double);
        }
        // Klokkene som kan dreie et bilde, viser kartet med kursen opp, og
        // lar utsnittet fylle skjermen: et bilde fra det store settet (se
        // `vilHaStort` i Kartbilder.mc) er tegnet med halvannen gang så mange
        // piksler og skaleres det lille som skiller, og et vanlig bilde som
        // er mindre enn skjermen, forstørres. `dreid` er hvor langt bildet er
        // dreid mot klokka og `skala` hvor mye det er forstørret. `tetthet`
        // er hvor mange bildepiksler det går på én piksel i kartflaten, som
        // er det posisjonene regnes i.
        var dreid = 0.0d;
        var skala = 1.0;
        var tetthet = 1.0;
        var kursOpp = false;
        if (kanDreieKart()) {
            var minst = w < h ? w : h;
            var vanlig = (Modell.kart as Lang.Dictionary)["r"] as Lang.Number;
            if (side > vanlig) {
                tetthet = side.toFloat() / vanlig;
            }
            if (side > 0 && (minst > side || side > vanlig)) {
                skala = minst.toFloat() / side;
            }
            if (Modell.kursOpp && paaKart != null) {
                dreid = paaKart as Lang.Double;
                kursOpp = true;
            }
        }
        tegnKartbilde(dc, mx, my, side, bilde, dreid, skala);

        // Trådkorset: fire armer med et hull i midten, så detaljen der posten
        // skal stå synes. Hvit kant under, så det skiller seg fra kartet.
        var hull = 7;
        var arm = 26;
        for (var lag = 0; lag < 2; lag++) {
            dc.setColor(lag == 0 ? Graphics.COLOR_WHITE : Graphics.COLOR_PINK, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(lag == 0 ? 5 : 3);
            dc.drawLine(mx - arm, my, mx - hull, my);
            dc.drawLine(mx + hull, my, mx + arm, my);
            dc.drawLine(mx, my - arm, mx, my - hull);
            dc.drawLine(mx, my + hull, mx, my + arm);
        }
        dc.setPenWidth(1);

        // Deg: posisjonen i forhold til posten, i kartets piksler.
        if (Modell.lat != null && Modell.lon != null) {
            var meg = Modell.tilPiksel(Modell.lat as Lang.Double, Modell.lon as Lang.Double);
            var den = Modell.tilPiksel(
                (post[Modell.LAT] as Lang.Numeric).toDouble(),
                (post[Modell.LON] as Lang.Numeric).toDouble()
            );
            if (meg != null && den != null) {
                var dx = (meg[0] - den[0]).toFloat();
                var dy = (meg[1] - den[1]).toFloat();
                // Det som synes: bildet, og på en rund skjerm bare sirkelen
                // av det. Utenfor legges prikken i kanten, i den retningen
                // du er.
                var halv = side / tetthet / 2 - 6;
                var stor = dx.abs() > dy.abs() ? dx.abs() : dy.abs();
                var k = 1.0;
                if (stor > halv) {
                    k = halv / stor;
                }
                // Fra bildet til skjermen: dreid og forstørret som bildet.
                var cosD = Math.cos(dreid).toFloat();
                var sinD = Math.sin(dreid).toFloat();
                var paaSkjerm = skala * tetthet;
                var sx = paaSkjerm * (dx * cosD + dy * sinD);
                var sy = paaSkjerm * (dy * cosD - dx * sinD);
                dx = sx;
                dy = sy;
                if (Skjerm.erRund()) {
                    var radius = (w < h ? w : h) / 2 - 10;
                    var avstand = Math.sqrt(dx * dx + dy * dy);
                    if (avstand * k > radius) {
                        k = radius / avstand;
                    }
                }
                var inne = k >= 1.0;
                if (!inne) {
                    dx = dx * k;
                    dy = dy * k;
                }
                var px = (mx + dx).toNumber();
                var py = (my + dy).toNumber();

                if (inne) {
                    if (paaKart != null) {
                        // Med kursen opp peker streken rett opp.
                        var v = (paaKart as Lang.Double) - dreid;
                        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
                        dc.setPenWidth(3);
                        dc.drawLine(px, py, (px + Math.sin(v) * 22).toNumber(), (py - Math.cos(v) * 22).toNumber());
                        dc.setPenWidth(1);
                    }
                }
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(px, py, 8);
                dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
                if (inne) {
                    dc.fillCircle(px, py, 6);
                } else {
                    dc.setPenWidth(3);
                    dc.drawCircle(px, py, 5);
                    dc.setPenWidth(1);
                }
            }
        }

        // Med kursen opp: en rød kile i kanten der nord er, som på et kompass.
        if (kursOpp) {
            var nord = Modell.retningPaaKart(0.0d);
            if (nord != null) {
                var a = (nord as Lang.Double) - dreid;
                var ytterst = (w < h ? w : h) / 2 - 2;
                var sinA = Math.sin(a);
                var cosA = Math.cos(a);
                for (var lag = 0; lag < 2; lag++) {
                    var inn = lag == 0 ? 19 : 16;
                    var bred = lag == 0 ? 9 : 6;
                    var bx = mx + (ytterst - inn) * sinA;
                    var by = my - (ytterst - inn) * cosA;
                    dc.setColor(lag == 0 ? Graphics.COLOR_WHITE : Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
                    dc.fillPolygon([
                        [ (mx + (ytterst - (lag == 0 ? 0 : 3)) * sinA).toNumber(), (my - (ytterst - (lag == 0 ? 0 : 3)) * cosA).toNumber() ],
                        [ (bx + bred * cosA).toNumber(), (by + bred * sinA).toNumber() ],
                        [ (bx - bred * cosA).toNumber(), (by - bred * sinA).toNumber() ]
                    ]);
                }
            }
        }

        // Teksten står på en svart lapp over kartet: en tynn kant rundt
        // bokstavene drukner i et tett o-kart.
        var beskjed = Modell.gjeldendeBeskjed();
        var tekster = beskjed != null ? [ beskjed ] as Lang.Array<Lang.String>
            : synk.kobler ? [ synk.KOBLER ] as Lang.Array<Lang.String> : statustekster();
        tegnTopplapper(dc, mx, h, tekster,
            beskjed != null || synk.feil != null ? Graphics.COLOR_YELLOW : Graphics.COLOR_WHITE, utstyr);

        // Koden og avstanden, med aktiviteten foran: en rød prikk når den går,
        // to streker på pause, og en hul prikk når den ikke er startet.
        var bunn = kode;
        if (d == null) {
            bunn = bunn + "  venter på GPS";
        } else if (framme) {
            bunn = bunn + "  framme";
        } else {
            bunn = bunn + "  " + Skjerm.meter(d as Lang.Double);
        }
        var bunnY = (h * 0.86).toNumber();
        var s4 = Skjerm.maal(dc, 4);
        var kant = tekstPaaLapp(dc, mx + 2 * s4, bunnY, Graphics.FONT_TINY, bunn,
            framme ? okFarge : Graphics.COLOR_WHITE, 5 * s4);
        dc.setColor(Opptak.erPause() ? Graphics.COLOR_YELLOW : Opptak.erIGang() ? Graphics.COLOR_RED
            : Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        if (Opptak.erPause()) {
            Skjerm.pausestreker(dc, kant, bunnY);
        } else if (Opptak.erIGang()) {
            dc.fillCircle(kant - s4, bunnY, s4);
        } else {
            dc.drawCircle(kant - s4, bunnY, s4);
        }
        if (framme) {
            // Hva posten er, og hva START gjør, først når du trenger det: ellers
            // dekker det kartet.
            var beskr = post[Modell.BESKRIVELSE];
            if (beskr instanceof Lang.String && beskr.length() > 0) {
                tekstPaaLapp(dc, mx, (h * 0.75).toNumber(), Graphics.FONT_XTINY, beskr, Graphics.COLOR_WHITE, 0);
            }
            Skjerm.knappPaaKart(dc, Skjerm.START, Modell.modusKnapp(Modell.modus), okFarge);
        }
    }

    // Øverst på kartbildet: klokkeslettet og GPS-en, så den første av statusene
    // som får plass (eller en beskjed), og utstyret under.
    (:arrangor)
    function tegnTopplapper(dc as Graphics.Dc, x as Lang.Number, h as Lang.Number, tekster as Lang.Array<Lang.String>,
            farge as Lang.Number, utstyr as Lang.String or Null) as Void {
        var font = Graphics.FONT_XTINY;
        var tid = System.getClockTime();
        var klokka = tid.hour.format("%02d") + ":" + tid.min.format("%02d");
        var b = dc.getTextWidthInPixels(klokka, font);
        var g = Skjerm.maal(dc, 10);
        var hoyde = dc.getFontHeight(font);
        // Lappen begynner over skjermen, så bare de nedre hjørnene er runde.
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - (b + 4 * g) / 2, -g, b + 4 * g, hoyde + g + 4, g);
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x - g, hoyde / 2 + 2, font, klokka, Skjerm.SENTER);
        Skjerm.gps(dc, x - g + b / 2 + g / 2, hoyde / 2 + 2, false);

        var y = (h * 0.13).toNumber();
        var i = 0;
        while (i < tekster.size() - 1 && dc.getTextWidthInPixels(tekster[i], font) > Skjerm.plass(dc, y, font) - 14) {
            i++;
        }
        tekstPaaLapp(dc, x, y, font, tekster[i], farge, 0);
        if (utstyr != null) {
            tekstPaaLapp(dc, x, (h * 0.205).toNumber(), Graphics.FONT_XTINY, utstyr, Graphics.COLOR_YELLOW, 0);
        }
    }

    // Tekst på en svart, avrundet lapp, sentrert om (x, y). `foran` er plass til
    // et tegn foran teksten. Gir den høyre kanten av den plassen.
    (:arrangor)
    function tekstPaaLapp(
        dc as Graphics.Dc,
        x as Lang.Number,
        y as Lang.Number,
        font as Graphics.FontType,
        tekst as Lang.String,
        farge as Lang.Number,
        foran as Lang.Number
    ) as Lang.Number {
        // Får ikke teksten plass i bredden skjermen har der, blir fonten
        // mindre, og til slutt kuttes teksten på slutten.
        // Lappen tar `luft` på hver side av teksten.
        var luft = 6;
        font = Skjerm.fontFor(dc, y, font, tekst, 2 * luft + foran);
        tekst = Skjerm.kort(dc, tekst, font, Skjerm.plass(dc, y, font) - 2 * luft - foran);

        var just = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var bredde = dc.getTextWidthInPixels(tekst, font) + 2 * luft;
        var hoyde = dc.getFontHeight(font) + 2;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - bredde / 2 - foran, y - hoyde / 2, bredde + foran, hoyde, hoyde / 3);
        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, font, tekst, just);
        return x - bredde / 2;
    }

    // Statuslinja: modusen, hvor mange som er igjen, og det som venter på å bli
    // sendt.
    (:arrangor)
    function tegnStatus(
        dc as Graphics.Dc,
        midt as Lang.Number,
        h as Lang.Number,
        synk as Synk,
        dempet as Lang.Number,
        varsel as Lang.Number
    ) as Void {
        // En feil mot serveren står med ord, som i et klokkeløp. At telefonen
        // eller nettet er borte, viser ikonet øverst: avkryssingene venter.
        var beskjed = Modell.gjeldendeBeskjed();
        if (beskjed == null && !synk.uteAvKontakt()) {
            beskjed = synk.feil;
        }
        var y = (h * 0.16).toNumber();
        if (beskjed != null) {
            Skjerm.beskjed(dc, y, beskjed as Lang.String, varsel, Modell.lystTema);
        } else if (synk.kobler) {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            Skjerm.linje(dc, y, Graphics.FONT_XTINY, synk.KOBLER);
        } else {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            Skjerm.linjeVedKnapp(dc, y, Graphics.FONT_XTINY, statustekster(), true,
                Modell.modusKnapp(Modell.modus).length());
        }
    }

    // «UTSETTING · 4 igjen · 2 venter», og kortere for de små skjermene. Er en post
    // valgt for hånd, står det, med plassen den har fra den nærmeste.
    (:arrangor)
    function statustekster() as Lang.Array<Lang.String> {
        var igjen = Modell.antallGjenstaar();
        var antall = igjen + " igjen";
        var maal = Modell.maal();
        var d = maal != null ? Modell.avstand(maal) : null;
        // Klokka velger selv posten du er framme ved.
        if (Modell.valgt != null && igjen > 0 && (d == null || d > Modell.PAA_POSTEN_M)) {
            var plass = Modell.valgtPlass();
            if (plass > 0) {
                antall = "valgt " + plass + "/" + igjen;
            }
        }
        var mine = Modell.bareMine && Modell.harMine() ? " (mine)" : "";
        var venter = Modell.ko.size() > 0 ? " · " + Modell.ko.size() + " venter" : "";
        var modus = Modell.modusTittel(Modell.modus) + " · ";
        var kort = Modell.modusKort(Modell.modus) + " · ";
        if (venter.length() > 0) {
            // At noe venter, er viktigere enn modusen: den ser du også på det
            // START gjør.
            return [ modus + antall + mine + venter, modus + antall + venter, kort + antall + venter,
                antall + venter, Modell.ko.size() + " venter" ] as Lang.Array<Lang.String>;
        }
        return [ modus + antall + mine, modus + antall, kort + antall, antall ] as Lang.Array<Lang.String>;
    }

    function tegnKobling(
        dc as Graphics.Dc,
        midt as Lang.Number,
        h as Lang.Number,
        synk as Synk,
        fg as Lang.Number,
        dempet as Lang.Number,
        varsel as Lang.Number
    ) as Void {
        // Overskriften står under ordet ved START.
        var ned = Skjerm.ordVannrett() ? 3 : 0;
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        Skjerm.enAv(dc, h * (39 + ned) / 100, Graphics.FONT_MEDIUM, [ "Koble klokka", "Koble til" ]);
        var y = h * (62 + ned) / 100;
        if (synk.kobler) {
            Skjerm.linje(dc, y, Graphics.FONT_SMALL, synk.KOBLER);
            return;
        }
        // Uten gyldig serveradresse (verken i Connect IQ eller fra byggingen)
        // kan ingen kode brukes, så det sies tydelig før koden tastes.
        var utenServer = synk.serverUrl().length() == 0;
        var feil = utenServer ? serverfeil() : synk.feil;
        dc.setColor(feil != null ? varsel : dempet, Graphics.COLOR_TRANSPARENT);
        Skjerm.avsnitt(dc, y, Graphics.FONT_XTINY, feil != null ? feil as Lang.String : koblingshjelp());
        if (!utenServer) {
            Skjerm.knapp(dc, Skjerm.START, harForrigeLop() ? "velg løp" : "tast kode",
                Skjerm.gronn(Modell.lystTema), true);
        }
    }

    // Pila mot posten, omgitt av en diskret kompassring med «N» for nord.
    (:arrangor)
    function tegnPil(
        dc as Graphics.Dc,
        x as Lang.Number,
        y as Lang.Number,
        r as Lang.Number,
        peiling as Lang.Double,
        dempet as Lang.Number
    ) as Void {
        var retning = Modell.klokkeretning();
        var vinkel = retning != null ? (peiling - (retning as Lang.Double)) : peiling;

        // Kompassring og nord-markør («N») så o-løpere ser nord mot papirkartet.
        var ringR = (r * 1.18).toNumber();
        Skjerm.kompassring(dc, x, y, ringR, retning != null ? -(retning as Lang.Double) : 0.0, dempet);

        var punkter = [ [0.0d, -1.0d], [0.60d, 0.72d], [0.0d, 0.36d], [-0.60d, 0.72d] ];
        var s = Math.sin(vinkel);
        var c = Math.cos(vinkel);
        var ut = new Lang.Array<Graphics.Point2D>[punkter.size()];
        for (var i = 0; i < punkter.size(); i++) {
            var px = (punkter[i][0] as Lang.Double) * r;
            var py = (punkter[i][1] as Lang.Double) * r;
            ut[i] = [ (x + px * c - py * s).toNumber(), (y + px * s + py * c).toNumber() ] as Graphics.Point2D;
        }
        Skjerm.pil(dc, ut, retning != null, dempet);
    }

    // Teksten kappet én gang per post så den får plass på én linje.
    (:arrangor)
    function kortCached(
        dc as Graphics.Dc,
        id as Lang.String,
        tekst as Lang.String,
        bredde as Lang.Number
    ) as Lang.String {
        if (cacheId != null && (cacheId as Lang.String).equals(id) && cacheTekst.equals(tekst)) {
            return cacheKort;
        }
        cacheId = id;
        cacheTekst = tekst;
        cacheKort = Skjerm.kort(dc, tekst, Graphics.FONT_XTINY, bredde);
        return cacheKort;
    }
}

// Knappene på hovedskjermen. Det som er felles for skjermene, står i
// SideDelegate (Sider.mc).
class HovedDelegate extends SideDelegate {

    function initialize() {
        SideDelegate.initialize();
    }

    // Kort trykk på START: forrige løp eller tast koden før klokka er koblet, ellers bekreft posten.
    function kortStart() as Void {
        if (Modell.nokkel == null) {
            var synk = (Application.getApp() as KlokkeApp).getSynk();
            // Uten serveradresse, og mens koden sendes, er det ingenting å velge.
            if (synk.kobler || synk.serverUrl().length() == 0) {
                WatchUi.requestUpdate();
                return;
            }
            if (harForrigeLop()) {
                visForrigeLopValg(WatchUi.SLIDE_LEFT);
            } else {
                var velger = new TallView(kodetittel(), "000000");
                WatchUi.pushView(velger, new TallDelegate(velger, method(:onKode)), WatchUi.SLIDE_LEFT);
            }
            return;
        }
        bekreftMaal();
    }

    (:ikkeArrangor)
    function bekreftMaal() as Void {
    }

    (:arrangor)
    function bekreftMaal() as Void {
        Modell.slippKvittering();
        var post = Modell.maal();
        if (post != null) {
            var pid = post[Modell.ID] as Lang.String;
            WatchUi.pushView(new BekreftView(pid), new BekreftDelegate(pid), WatchUi.SLIDE_LEFT);
        }
    }

    function onKode(kode as Lang.String) as Void {
        (Application.getApp() as KlokkeApp).getSynk().koble(kode);
    }

    function onBack() as Lang.Boolean {
        if (angreKvittering()) {
            return true;
        }
        if (Modell.valgt != null) {
            Modell.valgt = null;
            WatchUi.requestUpdate();
            return true;
        }
        return SideDelegate.onBack();
    }
}

function serverfeil() as Lang.String {
    return ServerUrl.erUgyldig() ? "Ugyldig serveradresse\ni Connect IQ." : "Sett serveradressen\ni Connect IQ.";
}

// Det koblingsskjermen sier om hvilken kode det er, og tittelen når den tastes.
(:hel)
function koblingshjelp() as Lang.String {
    return lopernavnlinje() + "Tast koden fra appen\neller fra løpet.";
}

(:hel)
function kodetittel() as Lang.String {
    return "Kode fra appen eller løpet";
}

(:ikkeLoper)
function koblingshjelp() as Lang.String {
    return "Tast koden fra appen.";
}

(:ikkeLoper)
function kodetittel() as Lang.String {
    return "Kode fra appen";
}

(:ikkeArrangor)
function koblingshjelp() as Lang.String {
    return lopernavnlinje() + "Tast koden til løpet.";
}

(:ikkeArrangor)
function kodetittel() as Lang.String {
    return "Kode til løpet";
}

// Hvem klokka løper for, når navnet er satt.
(:loper)
function lopernavnlinje() as Lang.String {
    var navn = Modell.hentLopernavn();
    return navn.length() > 0 ? "Løper: " + navn + "\n" : "";
}

// Om klokka husker et løp fra før, som kan velges uten å taste koden.
(:loper)
function harForrigeLop() as Lang.Boolean {
    return Lop.sistKode != null;
}

(:loper)
function kobleForrigeLop() as Void {
    if (Lop.sistKode != null) {
        (Application.getApp() as KlokkeApp).getSynk().koble(Lop.sistKode as Lang.String);
    }
}

// Raden med forrige løp i menyen før klokka er koblet.
(:loper)
function leggTilForrigeLop(meny as WatchUi.Menu2) as Void {
    if (Lop.sistKode != null) {
        var tittel = Lop.sistTittel.length() > 0 ? Lop.sistTittel : "Forrige løp";
        var under = Lop.sistDato.length() > 0 ? (Lop.sistDato + " · " + (Lop.sistKode as Lang.String)) : (Lop.sistKode as Lang.String);
        meny.addItem(new WatchUi.MenuItem(tittel, under, :sammeLop, {}));
    }
}

// «Løp en løype» i menyen i postutsettingen: forrige løp, eller koden.
(:loper)
function leggTilLop(meny as WatchUi.Menu2) as Void {
    meny.addItem(new WatchUi.MenuItem("Løp en løype", "Kode til løpet", :lop, {}));
}

(:loper)
function visLopskode() as Void {
    if (Lop.sistKode != null) {
        WatchUi.switchToView(lagForrigeLopMeny(), new ForrigeLopDelegate(), WatchUi.SLIDE_LEFT);
    } else {
        var velger = new TallView("Kode til løpet", "000000");
        WatchUi.switchToView(velger, new TallDelegate(velger, new ForrigeLopDelegate().method(:onNyKode)), WatchUi.SLIDE_LEFT);
    }
}

// Foreslår forrige løpskode med navn og dato, eller å taste ny kode.
(:loper)
function lagForrigeLopMeny() as WatchUi.Menu2 {
    var meny = Skjerm.meny("Samme løp?");
    var kode = Lop.sistKode != null ? Lop.sistKode as Lang.String : "";
    var tittel = Lop.sistTittel.length() > 0 ? Lop.sistTittel : "Forrige løp";
    var under = Lop.sistDato.length() > 0 ? (Lop.sistDato + " · " + kode) : kode;
    meny.addItem(new WatchUi.MenuItem(tittel, under, :sammeLop, {}));
    meny.addItem(new WatchUi.MenuItem("Ny kode", Modell.nokkel == null ? kodetittel() : "Kode til løpet", :nyKode, {}));
    leggTilNavn(meny);
    return meny;
}

(:loper)
function visForrigeLopValg(overgang as WatchUi.SlideType) as Void {
    WatchUi.pushView(lagForrigeLopMeny(), new ForrigeLopDelegate(), overgang);
}

(:loper)
class ForrigeLopDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :sammeLop) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
            kobleForrigeLop();
            return;
        }
        if (id == :nyKode) {
            // Er klokka alt koblet til et arrangement, er det et løp som mangler.
            var velger = new TallView(Modell.nokkel == null ? kodetittel() : "Kode til løpet", "000000");
            WatchUi.switchToView(velger, new TallDelegate(velger, method(:onNyKode)), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :navn) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            aapneNavnevelger(WatchUi.SLIDE_LEFT);
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
    }

    function onNyKode(kode as Lang.String) as Void {
        (Application.getApp() as KlokkeApp).getSynk().koble(kode);
    }
}

// Menyen når klokka ikke er koblet ennå: sett løpernavn, se serveradresse og lyst tema.
function visKoblingsmeny() as Void {
    var meny = Skjerm.meny("Innstillinger");
    leggTilNavn(meny);
    var serverVis = ServerUrl.visningsnavn();
    var serverUnder = ServerUrl.erUgyldig()
        ? "Ugyldig (endre i Connect IQ)"
        : (serverVis.length() > 0 ? serverVis : "Ikke satt (Connect IQ)");
    meny.addItem(new WatchUi.MenuItem("Server", serverUnder, :server, {}));
    leggTilForrigeLop(meny);
    meny.addItem(new WatchUi.ToggleMenuItem("Lyst tema", "Bedre i sollys", :lys, Modell.lystTema, {}));
    WatchUi.pushView(meny, new KoblingsmenyDelegate(), WatchUi.SLIDE_UP);
}

class KoblingsmenyDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :lys && item instanceof WatchUi.ToggleMenuItem) {
            Modell.lystTema = item.isEnabled();
            Modell.lagreInnstillinger();
            return;
        }
        if (id == :navn) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            aapneNavnevelger(WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :sammeLop) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            kobleForrigeLop();
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}

// Menyen, på langt trykk på OPP fra alle skjermene.
(:arrangor)
function visHovedmeny() as Void {
    var meny = Skjerm.meny(Modell.tittel.length() > 0 ? Modell.tittel : "Meny");

    var moduser = Modell.tilgjengeligeModuser();
    if (moduser.size() > 1) {
        meny.addItem(new WatchUi.MenuItem("Modus", Modell.modusNavn(Modell.modus), :modus, {}));
    }

    if (!Opptak.erIGang()) {
        meny.addItem(new WatchUi.MenuItem("Start aktiviteten", "Til Garmin Connect", :opptak, {}));
    }
    meny.addItem(new WatchUi.MenuItem("Marker her", "Kartfeil o.l.", :marker, {}));
    leggTilLop(meny);
    if (Modell.sistMerkeTid != null && Modell.arrangementId != null) {
        meny.addItem(new WatchUi.MenuItem("Skriv på telefon", "Siste markering", :skrivMerke, {}));
    }
    meny.addItem(new WatchUi.MenuItem("Radar", "Nærmeste poster", :radar, {}));
    meny.addItem(new WatchUi.MenuItem("Poster", "Status, og velg neste", :poster, {}));
    meny.addItem(new WatchUi.MenuItem("Gå til post", "Tast koden", :gaaTil, {}));
    if (Modell.kart != null) {
        meny.addItem(new WatchUi.ToggleMenuItem("Kartbilde", "Kart rundt posten", :visKart, Modell.visKart, {}));
        if (kanDreieKart()) {
            meny.addItem(new WatchUi.ToggleMenuItem("Kursen opp", "Kartbildet følger deg", :kursOpp, Modell.kursOpp, {}));
        }
    }

    if (Modell.harMine()) {
        meny.addItem(new WatchUi.ToggleMenuItem("Bare mine", "Tildelte poster", :mine, Modell.bareMine, {}));
    }

    if (Modell.kanAngre()) {
        meny.addItem(new WatchUi.MenuItem("Angre " + Modell.sistKode, "Tilbake til forrige status", :angre, {}));
    }

    leggTilKnappene(meny);
    leggTilNavn(meny);
    meny.addItem(new WatchUi.ToggleMenuItem("Lyst tema", "Bedre i sollys", :lys, Modell.lystTema, {}));
    meny.addItem(new WatchUi.ToggleMenuItem("Del posisjon", "Vis deg for klubben", :posisjon, Modell.delPosisjon, {}));
    meny.addItem(new WatchUi.MenuItem("Synkroniser nå", null, :synk, {}));
    meny.addItem(new WatchUi.MenuItem("Koble fra", "Glemmer postene", :kobleFra, {}));

    WatchUi.pushView(meny, new MenyDelegate(), WatchUi.SLIDE_UP);
}

// Et ja/nei-spørsmål som meny, i stedet for systemets Confirmation: den
// viser «Cancel»/«Confirm» side om side på enhetens språk, uten å si hvilken
// knapp som gjør hva. Her står «Nei» først og er valgt, så et feiltrykk på
// START ikke gjør noe, og valgene beskriver hva som skjer.
function visJaNei(
    tittel as Lang.String,
    jaTekst as Lang.String,
    jaUnder as Lang.String,
    handling as Lang.Symbol
) as Void {
    var meny = Skjerm.meny(tittel);
    meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
    meny.addItem(new WatchUi.MenuItem(jaTekst, jaUnder, handling, {}));
    WatchUi.pushView(meny, new JaNeiDelegate(), WatchUi.SLIDE_UP);
}

// «Lagre og lukk appen», fra en meny. Er et løp i gang, spør klokka en gang
// til: løpet er ikke tapt, men ingenting stemples mens appen er lukket.
function lagreOgLukk() as Void {
    if (Lop.iGang()) {
        var meny = Skjerm.meny("Lukke midt i løpet?");
        meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
        meny.addItem(new WatchUi.MenuItem("Lagre og lukk appen", "Stemplingen stopper", :lagreJa, {}));
        WatchUi.switchToView(meny, new JaNeiDelegate(), WatchUi.SLIDE_LEFT);
        return;
    }
    glemFerdigLop();
    Modell.glemStart();
    Opptak.lagre();
    System.exit();
}

// Å forkaste kan ikke angres, og «Forkast» står rett under «Lagre»: klokka spør
// en gang til, med «Nei» først og valgt.
function sporOmForkast() as Void {
    var meny = Skjerm.meny("Forkaste?");
    meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
    meny.addItem(new WatchUi.MenuItem("Forkast aktiviteten", "Kan ikke angres", :forkastJa, {}));
    WatchUi.switchToView(meny, new JaNeiDelegate(), WatchUi.SLIDE_LEFT);
}

class JaNeiDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :lagre) {
            lagreOgLukk();
            return;
        }
        if (id == :avslutt || id == :lagreJa || id == :forkastJa) {
            glemFerdigLop();
        }
        if (id == :avslutt) {
            Modell.glemStart();
            System.exit();
        }
        if (id == :lagreJa) {
            Modell.glemStart();
            Opptak.lagre();
            System.exit();
        }
        if (id == :forkast) {
            sporOmForkast();
            return;
        }
        if (id == :forkastJa) {
            Modell.glemStart();
            Opptak.forkast();
            System.exit();
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :kobleFra) {
            Modell.kobleFra();
            WatchUi.requestUpdate();
        }
    }
}

(:arrangor)
class MenyDelegate extends WatchUi.Menu2InputDelegate {

    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        var synk = (Application.getApp() as KlokkeApp).getSynk();

        if (id == :knappene) {
            visKnappene();
            return;
        }
        if (id == :modus) {
            WatchUi.switchToView(lagModusvalg(), new ModusDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :marker) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            visMarkering();
            return;
        }
        if (id == :skrivMerke) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            synk.aapneMerke();
            WatchUi.requestUpdate();
            return;
        }
        if (id == :lop) {
            visLopskode();
            return;
        }
        if (id == :navn) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            aapneNavnevelger(WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :radar) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            var radar = new RadarView();
            WatchUi.pushView(radar, new RadarDelegate(radar), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :mine && item instanceof WatchUi.ToggleMenuItem) {
            Modell.bareMine = item.isEnabled();
            Modell.valgt = null;
            Modell.lagreInnstillinger();
            return;
        }
        if (id == :poster) {
            WatchUi.switchToView(lagPostliste(false), new PosterDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :gaaTil) {
            var start = "000";
            var maal = Modell.maal();
            if (maal != null) {
                var tall = (maal[Modell.KODE] as Lang.String).toNumber();
                if (tall != null && tall < 1000) {
                    start = tall.format("%03d");
                }
            }
            var velger = new TallView("Gå til post", start);
            WatchUi.switchToView(velger, new TallDelegate(velger, method(:onGaaTil)), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :visKart && item instanceof WatchUi.ToggleMenuItem) {
            Modell.visKart = item.isEnabled();
            Modell.lagreInnstillinger();
            return;
        }
        if (id == :kursOpp && item instanceof WatchUi.ToggleMenuItem) {
            Modell.kursOpp = item.isEnabled();
            Modell.lagreInnstillinger();
            return;
        }
        if (id == :lys && item instanceof WatchUi.ToggleMenuItem) {
            Modell.lystTema = item.isEnabled();
            Modell.lagreInnstillinger();
            return;
        }
        if (id == :posisjon && item instanceof WatchUi.ToggleMenuItem) {
            Modell.delPosisjon = item.isEnabled();
            if (Modell.delPosisjon) {
                synk.kjorNaa();
            }
            return;
        }
        if (id == :angre) {
            angreSistePost();
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return;
        }
        if (id == :synk) {
            synk.kjorNaa();
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return;
        }
        if (id == :opptak) {
            Opptak.begynn();
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return;
        }
        if (id == :kobleFra) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            visJaNei("Koble fra?", "Koble fra", "Glemmer postene", :kobleFra);
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }

    function onGaaTil(kode as Lang.String) as Void {
        var tall = kode.toNumber();
        if (tall != null) {
            Modell.velgKode(tall);
        }
        WatchUi.requestUpdate();
    }
}

// Postene sortert etter kode, med status og avstand. Som standard bare de som
// gjenstår i aktiv modus; `alle` tar med de ferdige også.
(:arrangor)
function lagPostliste(alle as Lang.Boolean) as WatchUi.Menu2 {
    var tittel = alle ? "Alle poster" : Modell.modusNavn(Modell.modus) + ": igjen";
    var liste = Skjerm.meny(tittel);
    var rekke = Modell.indekserEtterKode();
    for (var i = 0; i < rekke.size(); i++) {
        var gjen = Modell.gjenstaarIndeks(rekke[i]);
        if (!alle && !gjen) {
            continue;
        }
        var post = Modell.poster[rekke[i]];
        var under = Modell.statusNavn(post[Modell.STATUS] as Lang.String);
        var d = Modell.avstand(post);
        if (d != null) {
            under = under + "  " + Skjerm.meter(d);
        }
        if (alle && !gjen) {
            under = under + " (ferdig)";
        }
        liste.addItem(new WatchUi.MenuItem(post[Modell.KODE] as Lang.String, under, post[Modell.ID] as Lang.String, {}));
    }
    if (!alle) {
        liste.addItem(new WatchUi.MenuItem("Vis alle poster", "Også de ferdige", :alle, {}));
    }
    return liste;
}

// Lista over postene: å velge en gjør den til den neste.
(:arrangor)
class PosterDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :alle) {
            WatchUi.switchToView(lagPostliste(true), new PosterDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id instanceof Lang.String) {
            var idx = Modell.finnIndeks(id);
            if (idx >= 0 && Modell.gjenstaarIndeks(idx)) {
                Modell.valgt = id;
            } else {
                Modell.visBeskjed("Post " + item.getLabel() + " er ferdig");
            }
        }
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        WatchUi.requestUpdate();
    }
}

// Trinnene arrangementet bruker, med den aktive valgt.
(:arrangor)
function lagModusvalg() as WatchUi.Menu2 {
    var sub = Skjerm.meny("Hva gjør du?");
    var moduser = Modell.tilgjengeligeModuser();
    var aktiv = 0;
    for (var i = 0; i < moduser.size(); i++) {
        var m = moduser[i];
        var igjen = Modell.antallGjenstaarI(m);
        var under = igjen.toString() + " igjen" + (m.equals(Modell.modus) ? " · aktiv" : "");
        if (m.equals(Modell.modus)) {
            aktiv = i;
        }
        sub.addItem(new WatchUi.MenuItem(Modell.modusNavn(m), under, m, {}));
    }
    sub.setFocus(aktiv);
    return sub;
}

(:arrangor)
class ModusDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id instanceof Lang.String) {
            Modell.settModus(id);
            // Modusen er valgt: nå tas aktiviteten opp, med beskjed.
            if (!Opptak.begynt) {
                Opptak.begynn();
            }
        }
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
    }
}

// Kartbildet med kursen opp trenger `drawBitmap2` og `AffineTransform`, som
// kom i API 4.2. Klokkene som har dem, er de samme som lager bildene med
// `createBufferedBitmap`, så monkey.jungle velger utgave med samme merke.
// fēnix 6X Pro og eldre beholder kartets opp, med den røde streken for kursen.
(:bitmapNy)
function kanDreieKart() as Lang.Boolean {
    return true;
}

(:bitmapGammel)
function kanDreieKart() as Lang.Boolean {
    return false;
}

// Kartbildene til postene har palett (se `lagBilde` i Kartbilder.mc), og
// `drawBitmap2` avviser et bilde med palett («Source must not use a color
// palette»). Bildet kopieres derfor over i dette lerretet uten palett før
// det dreies eller forstørres. Paletten får stå i bildene som holdes, der den
// sparer minne.
(:bitmapNy)
var dreielerret as Graphics.BufferedBitmap or Null = null;

(:bitmapNy)
function frigiDreielerret() as Void {
    dreielerret = null;
}

(:bitmapGammel)
function frigiDreielerret() as Void {
}

// Tegner kartbildet med midten i (mx, my), dreid `dreid` radianer mot klokka
// og forstørret `skala` ganger.
(:bitmapNy)
function tegnKartbilde(dc as Graphics.Dc, mx as Lang.Number, my as Lang.Number, side as Lang.Number,
        bilde as Graphics.BufferedBitmap, dreid as Lang.Double, skala as Lang.Float) as Void {
    if (dreid == 0.0d && skala == 1.0) {
        dc.drawBitmap(mx - side / 2, my - side / 2, bilde);
        return;
    }
    var lerret = dreielerret;
    if (lerret == null || lerret.getWidth() != side) {
        dreielerret = null;
        try {
            lerret = Graphics.createBufferedBitmap({ :width => side, :height => side }).get()
                as Graphics.BufferedBitmap;
        } catch (e) {
            // Ikke plass i grafikkminnet: kartbildet med nord opp.
            dc.drawBitmap(mx - side / 2, my - side / 2, bilde);
            return;
        }
        dreielerret = lerret;
    }
    lerret.getDc().drawBitmap(0, 0, bilde);
    // Leses bakfra: midten av bildet til origo, forstørr, drei — og origo
    // havner i (mx, my).
    var t = new Graphics.AffineTransform();
    t.rotate(-dreid.toFloat());
    t.scale(skala, skala);
    t.translate(-side / 2.0, -side / 2.0);
    dc.drawBitmap2(mx, my, lerret, {
        :transform => t,
        :filterMode => Graphics.FILTER_MODE_BILINEAR
    });
}

(:bitmapGammel)
function tegnKartbilde(dc as Graphics.Dc, mx as Lang.Number, my as Lang.Number, side as Lang.Number,
        bilde as Graphics.BufferedBitmap, dreid as Lang.Double, skala as Lang.Float) as Void {
    dc.drawBitmap(mx - side / 2, my - side / 2, bilde);
}
