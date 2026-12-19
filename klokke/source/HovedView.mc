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
    var erRundSkjerm as Lang.Boolean = false;
    // Cache for kappet beskrivelsestekst, så onUpdate ikke allokerer strenger.
    var cacheId as Lang.String or Null = null;
    var cacheTekst as Lang.String = "";
    var cacheKort as Lang.String = "";

    function initialize() {
        View.initialize();
        erRundSkjerm = System.getDeviceSettings().screenShape == System.SCREEN_SHAPE_ROUND;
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
                Opptak.begynn("Postutsetting");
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
            if (Modell.lat != null && ((System.getTimer() & 768) == 0 || !Modell.visKart || (Modell.kursOpp && kanDreieKart()))) {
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
        var okFarge = lys ? Graphics.COLOR_DK_GREEN : Graphics.COLOR_GREEN;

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
        var lys = Modell.lystTema;

        var post = Modell.maal();
        if (post == null) {
            dc.setColor(fg, bg);
            dc.clear();
            tegnKlokkeOgGps(dc, midt, h, dempet);
            tegnStatus(dc, midt, h, synk, dempet, varsel);

            var tekst = "";
            if (Modell.poster.size() == 0) {
                tekst = synk.feil != null ? (synk.feil as Lang.String) : "Henter poster...";
            } else if (Modell.bareMine && Modell.harMine() && Modell.antallGjenstaarUtenFilter() > 0) {
                tekst = "Alle dine er ferdige.\nMeny: slå av Bare mine";
            } else {
                tekst = Modell.modusFerdigTekst(Modell.modus);
            }
            // Postene er ferdige: pil og avstand tilbake dit økta startet, så
            // du finner bilen også på en klokke uten kart.
            var start = Modell.poster.size() > 0 ? Modell.startpunkt() : null;
            if (start != null) {
                tegnTilStart(dc, midt, h, start as Lang.Array, tekst, fg, dempet, okFarge);
                return;
            }
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            tegnAvsnitt(dc, midt, h / 2, Graphics.FONT_SMALL, tekst);
            // Økta er ikke over fordi postene er ferdige: kartet og
            // treningsdataene er der fortsatt, og aktiviteten tas opp til du
            // avslutter med BACK — på vei tilbake til bilen, for eksempel.
            if (Modell.poster.size() > 0) {
                dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.74).toNumber(), Graphics.FONT_XTINY,
                    (WatchUi has :MapView) || Sider.visesFliser() ? "OPP/NED: kart og data" : "OPP/NED: treningsdata",
                    Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
                if (Opptak.erIGang()) {
                    dc.drawText(midt, (h * 0.83).toNumber(), Graphics.FONT_XTINY,
                        Opptak.erPause() ? "Aktiviteten står på pause" : "Aktiviteten tas opp",
                        Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
                }
            }
            return;
        }

        var d = Modell.avstand(post);
        var framme = d != null && d <= Modell.PAA_POSTEN_M;
        var kode = post[Modell.KODE] as Lang.String;
        var utstyr = Modell.utstyrPaa(post);
        var andel = null as Lang.Float or Null;

        // Kartbildet rundt posten, når telefonen har tegnet det. Sjekkes før
        // kompassvisningen tegnes så vi unngår dobbelt `clear()` og dobbel `statusTekst()`.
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
        tegnKlokkeOgGps(dc, midt, h, dempet);
        tegnStatus(dc, midt, h, synk, dempet, varsel);
        // Framdriften for kartbildet: en tynn bue langs kanten, med klokka fra toppen.
        if (andel != null) {
            tegnFramdrift(dc, midt, h / 2, (w < h ? w : h) / 2 - 3, andel as Lang.Float);
        }

        // Koden øverst: det er den du leser av mot enheten du har i hånda.
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.27).toNumber(), Graphics.FONT_LARGE, kode,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        if (utstyr != null) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.36).toNumber(), Graphics.FONT_XTINY, utstyr,
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }

        var pilY = (h * (utstyr != null ? 0.53 : 0.50)).toNumber();
        var pilR = (h * 0.13).toNumber();

        if (d == null) {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            tegnAvsnitt(dc, midt, pilY, Graphics.FONT_SMALL, "Venter på GPS...");
        } else if (framme) {
            dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(midt, pilY, pilR);
            dc.setColor(lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, pilY, Graphics.FONT_MEDIUM, "HER",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        } else {
            var peil = Modell.peiling(post);
            if (peil != null) {
                tegnPil(dc, midt, pilY, pilR, peil, dempet);
            }
        }

        if (d != null) {
            tegnAvstand(dc, midt, (h * 0.72).toNumber(), d, framme ? okFarge : fg);
        }

        var pid = post[Modell.ID] as Lang.String;
        var beskr = post[Modell.BESKRIVELSE] instanceof Lang.String
            ? (post[Modell.BESKRIVELSE] as Lang.String) : "";
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.85).toNumber(), Graphics.FONT_XTINY,
            kortCached(dc, pid, beskr, (w * 0.64).toNumber()),
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    // Ferdigskjermen: hva som er ferdig øverst, og pil og avstand tilbake til
    // der økta startet. Nærmere enn `PAA_POSTEN_M` er du framme.
    (:arrangor)
    function tegnTilStart(dc as Graphics.Dc, midt as Lang.Number, h as Lang.Number, start as Lang.Array,
            tekst as Lang.String, fg as Lang.Number, dempet as Lang.Number, okFarge as Lang.Number) as Void {
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        tegnAvsnitt(dc, midt, (h * 0.245).toNumber(), Graphics.FONT_XTINY, tekst);

        var pilY = (h * 0.49).toNumber();
        var pilR = (h * 0.12).toNumber();
        var d = Modell.avstand(start);
        var peil = Modell.peiling(start);
        if (d == null || peil == null) {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            tegnAvsnitt(dc, midt, pilY, Graphics.FONT_SMALL, "Venter på GPS...");
        } else if (d <= Modell.PAA_POSTEN_M) {
            dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
            tegnAvsnitt(dc, midt, pilY, Graphics.FONT_MEDIUM, "Ved start");
        } else {
            tegnPil(dc, midt, pilY, pilR, peil as Lang.Double, dempet);
            tegnAvstand(dc, midt, (h * 0.72).toNumber(), d as Lang.Double, fg);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.86).toNumber(), Graphics.FONT_XTINY,
                Opptak.erPause() ? "til start (pause)" : "til start",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    // En svak ring rundt hele skjermen, og en tydelig bue for det som er hentet.
    (:arrangor)
    function tegnFramdrift(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, r as Lang.Number,
            andel as Lang.Float) as Void {
        if (dc has :setPenWidth) {
            dc.setPenWidth(3);
        }
        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(x, y, r);
        var grader = (andel * 360).toNumber();
        if (grader > 0) {
            dc.setColor(Graphics.COLOR_BLUE, Graphics.COLOR_TRANSPARENT);
            if (grader >= 360) {
                dc.drawCircle(x, y, r);
            } else {
                // drawArc teller mot klokka fra klokka tre; start på tolv.
                dc.drawArc(x, y, r, Graphics.ARC_CLOCKWISE, 90, 90 - grader);
            }
        }
        if (dc has :setPenWidth) {
            dc.setPenWidth(1);
        }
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
        var okFarge = Graphics.COLOR_GREEN;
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
                if (erRundSkjerm) {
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
        var tid = System.getClockTime();
        var topp = tid.hour.format("%02d") + ":" + tid.min.format("%02d") + "  " + statusTekst();
        var beskjed = Modell.gjeldendeBeskjed();
        if (beskjed != null) {
            topp = beskjed as Lang.String;
        }
        tekstPaaLapp(dc, mx, (h * 0.12).toNumber(), Graphics.FONT_XTINY, topp,
            beskjed != null || synk.feil != null ? Graphics.COLOR_YELLOW : Graphics.COLOR_WHITE);

        var bunn = kode;
        if (d != null) {
            bunn = bunn + "  " + (framme ? "HER" : (d < 1000.0 ? (d as Lang.Double).toNumber().toString() + " m" : ((d as Lang.Double) / 1000.0).format("%.1f") + " km"));
        } else {
            bunn = bunn + "  venter på GPS";
        }
        tekstPaaLapp(dc, mx, (h * 0.86).toNumber(), Graphics.FONT_TINY, bunn,
            framme ? okFarge : Graphics.COLOR_WHITE);
        if (utstyr != null) {
            tekstPaaLapp(dc, mx, (h * 0.19).toNumber(), Graphics.FONT_XTINY, utstyr, Graphics.COLOR_YELLOW);
        }

        var gpsFarge = Graphics.COLOR_RED;
        if (Modell.kvalitet >= Position.QUALITY_GOOD) {
            gpsFarge = Graphics.COLOR_GREEN;
        } else if (Modell.kvalitet >= Position.QUALITY_USABLE) {
            gpsFarge = Graphics.COLOR_YELLOW;
        } else if (Modell.kvalitet >= Position.QUALITY_POOR) {
            gpsFarge = Graphics.COLOR_ORANGE;
        }
        dc.setColor(gpsFarge, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(mx, (h * 0.03).toNumber() + 2, 4);
    }

    // Tekst på en svart, avrundet lapp, sentrert om (x, y).
    (:arrangor)
    function tekstPaaLapp(
        dc as Graphics.Dc,
        x as Lang.Number,
        y as Lang.Number,
        font as Graphics.FontType,
        tekst as Lang.String,
        farge as Lang.Number
    ) as Void {
        // Får ikke teksten plass i bredden skjermen har der, blir fonten
        // mindre, og til slutt kortes teksten av med «…».
        // Lappen tar `luft` på hver side av teksten.
        var luft = 6;
        var plass = plassI(dc, y, font) - 2 * luft;
        while (dc.getTextWidthInPixels(tekst, font) > plass && font != Graphics.FONT_XTINY) {
            font = font == Graphics.FONT_SMALL ? Graphics.FONT_TINY : Graphics.FONT_XTINY;
            plass = plassI(dc, y, font) - 2 * luft;
        }
        while (dc.getTextWidthInPixels(tekst, font) > plass && tekst.length() > 2) {
            tekst = tekst.substring(0, tekst.length() - 2) + "…";
        }

        var just = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var bredde = dc.getTextWidthInPixels(tekst, font) + 2 * luft;
        var hoyde = dc.getFontHeight(font) + 2;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - bredde / 2, y - hoyde / 2, bredde, hoyde, hoyde / 3);
        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, font, tekst, just);
    }

    // Bredden en tekstlinje med midten i høyde `y` har: på en rund skjerm
    // korden der linjen er smalest, med litt luft på hver side.
    (:arrangor)
    function plassI(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType) as Lang.Number {
        var w = dc.getWidth();
        if (!erRundSkjerm) {
            return w - 8;
        }
        var r = w / 2;
        var dy = (y - dc.getHeight() / 2).abs() + dc.getFontHeight(font) / 2;
        if (dy >= r) {
            return 0;
        }
        return (2 * Math.sqrt(r * r - dy * dy)).toNumber() - 8;
    }

    // Øverst i buen: klokkeslett og en liten farget GPS-prikk.
    (:arrangor)
    function tegnKlokkeOgGps(dc as Graphics.Dc, midt as Lang.Number, h as Lang.Number, dempet as Lang.Number) as Void {
        var tid = System.getClockTime();
        var tekst = tid.hour.format("%02d") + ":" + tid.min.format("%02d");
        var y = (h * 0.08).toNumber();
        var bredde = dc.getTextWidthInPixels(tekst, Graphics.FONT_XTINY);
        var xTekst = midt - 6;

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(xTekst, y, Graphics.FONT_XTINY, tekst,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        var gpsFarge = Graphics.COLOR_RED;
        if (Modell.kvalitet >= Position.QUALITY_GOOD) {
            gpsFarge = Graphics.COLOR_GREEN;
        } else if (Modell.kvalitet >= Position.QUALITY_USABLE) {
            gpsFarge = Graphics.COLOR_YELLOW;
        } else if (Modell.kvalitet >= Position.QUALITY_POOR) {
            gpsFarge = Graphics.COLOR_ORANGE;
        }
        dc.setColor(gpsFarge, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(xTekst + bredde / 2 + 8, y, 4);
    }

    // Statuslinje: modus (når ikke utsetting), antall igjen, manuelt valg og kø.
    (:arrangor)
    function tegnStatus(
        dc as Graphics.Dc,
        midt as Lang.Number,
        h as Lang.Number,
        synk as Synk,
        dempet as Lang.Number,
        varsel as Lang.Number
    ) as Void {
        var tekst = statusTekst();
        var beskjed = Modell.gjeldendeBeskjed();
        if (beskjed != null) {
            tekst = beskjed as Lang.String;
        }
        dc.setColor(synk.feil != null || beskjed != null ? varsel : dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.16).toNumber(), Graphics.FONT_XTINY, tekst,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    // Modus (når ikke utsetting), antall igjen, manuelt valg og kø.
    (:arrangor)
    function statusTekst() as Lang.String {
        var igjen = Modell.antallGjenstaar();
        var tekst = "";
        var kortModus = Modell.modusKort(Modell.modus);
        if (kortModus.length() > 0) {
            tekst = kortModus + " ";
        }
        if (Modell.valgt != null && igjen > 0) {
            var plass = Modell.valgtPlass();
            tekst = tekst + (plass > 0 ? (plass.toString() + "/" + igjen.toString()) : (igjen.toString() + " igjen"));
        } else {
            tekst = tekst + igjen.toString() + " igjen";
        }
        if (Modell.bareMine && Modell.harMine()) {
            tekst = tekst + " (mine)";
        }
        if (Modell.ko.size() > 0) {
            tekst = tekst + " *" + Modell.ko.size().toString();
        }
        return tekst;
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
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.22).toNumber(), Graphics.FONT_MEDIUM, "Koble klokka",
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        tegnAvsnitt(dc, midt, (h * 0.48).toNumber(), Graphics.FONT_XTINY, koblingshjelp());
        dc.setColor(synk.feil != null ? varsel : fg, Graphics.COLOR_TRANSPARENT);
        // Uten gyldig serveradresse (verken i Connect IQ eller fra byggingen)
        // kan ingen kode brukes, så det sies tydelig før koden tastes.
        var startHint = synk.serverUrl().length() == 0
            ? (ServerUrl.erUgyldig() ? "Ugyldig serveradresse\ni Connect IQ." : "Sett serveradressen\ni Connect IQ.")
            : harForrigeLop() ? "START: forrige / ny kode" : "START: tast koden";
        tegnAvsnitt(dc, midt, (h * 0.78).toNumber(), Graphics.FONT_XTINY,
            synk.feil != null ? (synk.feil as Lang.String) : startHint);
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
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        dc.drawCircle(x, y, ringR);
        var nordVinkel = retning != null ? -(retning as Lang.Double) : 0.0;
        var nx = x + Math.sin(nordVinkel) * (ringR + 9);
        var ny = y - Math.cos(nordVinkel) * (ringR + 9);
        dc.drawText(nx.toNumber(), ny.toNumber(), Graphics.FONT_XTINY, "N",
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        var punkter = [ [0.0d, -1.0d], [0.60d, 0.72d], [0.0d, 0.36d], [-0.60d, 0.72d] ];
        var s = Math.sin(vinkel);
        var c = Math.cos(vinkel);
        var ut = new Lang.Array<Graphics.Point2D>[punkter.size()];
        for (var i = 0; i < punkter.size(); i++) {
            var px = (punkter[i][0] as Lang.Double) * r;
            var py = (punkter[i][1] as Lang.Double) * r;
            ut[i] = [ (x + px * c - py * s).toNumber(), (y + px * s + py * c).toNumber() ] as Graphics.Point2D;
        }
        // Rødt når pila følger kompasset, grått når den bare peker med nord opp.
        dc.setColor(retning != null ? Graphics.COLOR_RED : dempet, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(ut);
    }

    // Avstand med tallfont for tallet og tekstfont for enheten («m» / «km»).
    // Garmin sine `FONT_NUMBER_*`-fonter mangler bokstaver som «m» og «k».
    (:arrangor)
    function tegnAvstand(
        dc as Graphics.Dc,
        midt as Lang.Number,
        y as Lang.Number,
        d as Lang.Double,
        farge as Lang.Number
    ) as Void {
        var tall = "";
        var enhet = "";
        if (d < 1000.0) {
            tall = d.toNumber().toString();
            enhet = " m";
        } else {
            tall = (d / 1000.0).format("%.1f");
            enhet = " km";
        }
        var wTall = dc.getTextWidthInPixels(tall, Graphics.FONT_NUMBER_MILD);
        var wEnhet = dc.getTextWidthInPixels(enhet, Graphics.FONT_SMALL);
        var startX = midt - (wTall + wEnhet) / 2;

        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        dc.drawText(startX, y, Graphics.FONT_NUMBER_MILD, tall,
            Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.drawText(startX + wTall, y + 3, Graphics.FONT_SMALL, enhet,
            Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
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
        if (dc.getTextWidthInPixels(tekst, Graphics.FONT_XTINY) <= bredde) {
            cacheKort = tekst;
            return cacheKort;
        }
        var ut = tekst;
        while (ut.length() > 4 && dc.getTextWidthInPixels(ut + "...", Graphics.FONT_XTINY) > bredde) {
            ut = ut.substring(0, ut.length() - 1) as Lang.String;
        }
        cacheKort = ut + "...";
        return cacheKort;
    }

    function tegnAvsnitt(
        dc as Graphics.Dc,
        x as Lang.Number,
        y as Lang.Number,
        font as Graphics.FontType,
        tekst as Lang.String
    ) as Void {
        dc.drawText(x, y, font, tekst,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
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
            if (synk.serverUrl().length() == 0) {
                synk.feil = ServerUrl.erUgyldig()
                    ? "Ugyldig serveradresse\ni Connect IQ."
                    : "Sett serveradressen\ni Connect IQ.";
                WatchUi.requestUpdate();
                return;
            }
            if (harForrigeLop()) {
                visForrigeLopValg(WatchUi.SLIDE_LEFT);
            } else {
                var velger = new TallView("Kode", "000000");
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
        if (Modell.valgt != null) {
            Modell.valgt = null;
            WatchUi.requestUpdate();
            return true;
        }
        return SideDelegate.onBack();
    }
}

// Det koblingsskjermen sier om hva koden er til.
(:hel)
function koblingshjelp() as Lang.String {
    var navn = Modell.hentLopernavn();
    return navn.length() > 0
        ? ("Løper: " + navn + "\nKoble klokke eller\ntast kode til løp.")
        : "Koble klokke i appen,\neller koden til\net klokkeløp.";
}

(:ikkeLoper)
function koblingshjelp() as Lang.String {
    return "Koble klokke i appen,\nog tast koden her.";
}

(:ikkeArrangor)
function koblingshjelp() as Lang.String {
    var navn = Modell.hentLopernavn();
    return (navn.length() > 0 ? "Løper: " + navn + "\n" : "") + "Tast koden til\net klokkeløp.";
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
    meny.addItem(new WatchUi.MenuItem("Løp en løype", "Kode til klokkeløp", :lop, {}));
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
    var meny = new WatchUi.Menu2({ :title => "Samme løp?" });
    var kode = Lop.sistKode != null ? Lop.sistKode as Lang.String : "";
    var tittel = Lop.sistTittel.length() > 0 ? Lop.sistTittel : "Forrige løp";
    var under = Lop.sistDato.length() > 0 ? (Lop.sistDato + " · " + kode) : kode;
    meny.addItem(new WatchUi.MenuItem(tittel, under, :sammeLop, {}));
    meny.addItem(new WatchUi.MenuItem("Ny kode", "Tast ny arrangementskode", :nyKode, {}));
    var navnNaa = Modell.hentLopernavn();
    meny.addItem(new WatchUi.MenuItem("Navnet ditt", navnNaa.length() > 0 ? navnNaa : "Ikke satt", :navn, {}));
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
            var velger = new TallView("Kode", "000000");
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
    var meny = new WatchUi.Menu2({ :title => "Innstillinger" });
    var navnNaa = Modell.hentLopernavn();
    meny.addItem(new WatchUi.MenuItem("Navnet ditt", navnNaa.length() > 0 ? navnNaa : "Ikke satt", :navn, {}));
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
    var meny = new WatchUi.Menu2({ :title => Modell.tittel.length() > 0 ? Modell.tittel : "Meny" });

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

    var navnNaa = Modell.hentLopernavn();
    meny.addItem(new WatchUi.MenuItem("Navnet ditt", navnNaa.length() > 0 ? navnNaa : "Ikke satt", :navn, {}));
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
    var meny = new WatchUi.Menu2({ :title => tittel });
    meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
    meny.addItem(new WatchUi.MenuItem(jaTekst, jaUnder, handling, {}));
    WatchUi.pushView(meny, new JaNeiDelegate(), WatchUi.SLIDE_UP);
}

class JaNeiDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :avslutt || id == :lagre || id == :forkastJa) {
            glemFerdigLop();
        }
        if (id == :avslutt) {
            Modell.glemStart();
            System.exit();
        }
        if (id == :lagre) {
            Modell.glemStart();
            Opptak.lagre();
            System.exit();
        }
        // Å forkaste kan ikke angres, og «Forkast» står rett under «Lagre»:
        // spør en gang til, med «Nei» først og valgt.
        if (id == :forkast) {
            var meny = new WatchUi.Menu2({ :title => "Forkaste økta?" });
            meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
            meny.addItem(new WatchUi.MenuItem("Forkast", "Kan ikke angres", :forkastJa, {}));
            WatchUi.switchToView(meny, new JaNeiDelegate(), WatchUi.SLIDE_LEFT);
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
            if (Modell.angreSiste(synk.sendt)) {
                Modell.dirrBekreft();
                synk.kjorNaa();
            }
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return;
        }
        if (id == :synk) {
            synk.kjorNaa();
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return;
        }
        if (id == :opptak) {
            Opptak.begynn("Postutsetting");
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
    var liste = new WatchUi.Menu2({ :title => tittel });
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
            under = under + "  " + (d < 1000.0 ? d.toNumber().toString() + " m" : (d / 1000.0).format("%.1f") + " km");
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
    var sub = new WatchUi.Menu2({ :title => "Hva gjør du?" });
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
                Opptak.begynn("Postutsetting");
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
