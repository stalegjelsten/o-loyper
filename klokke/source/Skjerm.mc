using Toybox.Activity;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Math;
using Toybox.Position;
using Toybox.System;
using Toybox.WatchUi;

// Det som skiller skjermene fra hverandre: fargene, og hvor bred en tekst kan
// være der den står.
//
// En tekst nederst eller øverst på en rund skjerm har mye mindre plass enn en
// i midten, og fontene er ulike fra klokke til klokke. En fast tekst tegnes
// derfor med `enAv` (med en kortere å falle tilbake på), en melding med
// `avsnitt` eller `beskjed`, og et navn med `linje`.
//
// Det som er likt på skjermene, står også her: topplinja (`topp`), GPS-en som
// stolper (`gps`), aktiviteten nederst (`opptak`), og hva en knapp gjør, som en
// bue ved knappen (`knapp`).
module Skjerm {

    const SENTER = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

    // --- Farger ---------------------------------------------------------------

    // Det grønne på hvit bunn. Forerunner 55 har bare åtte farger, og gjør det
    // vanlige om til lysegrønt; et mørkere blir svart der, og leses.
    (:hel)
    const GRONN_LYS = Graphics.COLOR_DK_GREEN;
    (:liten)
    const GRONN_LYS = 0x005500;

    // Det som er i orden: stemplet, fullført, framme, og valget som er aktivt.
    function gronn(lys as Lang.Boolean) as Lang.Number {
        return lys ? GRONN_LYS : Graphics.COLOR_GREEN;
    }

    // Det som må gjøres noe med. Gult er ikke lesbart på hvitt.
    function varsel(lys as Lang.Boolean) as Lang.Number {
        return lys ? Graphics.COLOR_ORANGE : Graphics.COLOR_YELLOW;
    }

    // Det som er med, men ikke det viktigste på skjermen.
    function dempet(lys as Lang.Boolean) as Lang.Number {
        return lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
    }

    // Hvor mange av de tre stolpene GPS-en fyller. To eller tre er godt nok
    // til å stemple.
    function gpsnivaa() as Lang.Number {
        var k = Modell.kvalitet;
        return k >= Position.QUALITY_GOOD ? 3 : k >= Position.QUALITY_USABLE ? 2 : k >= Position.QUALITY_POOR ? 1 : 0;
    }

    // Hvor god GPS-en er: tre stolper fra `x` og mot høyre, med midten i `y`,
    // fylt etter kvaliteten. En farget prikk så ut som den for opptaket, og en
    // rød betydde det motsatte.
    function gps(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, lys as Lang.Boolean) as Void {
        var nivaa = gpsnivaa();
        var s = maal(dc, 2);
        if (s < 2) {
            s = 2;
        }
        dc.setPenWidth(1);
        dc.setColor(nivaa >= 2 ? gronn(lys) : nivaa == 1 ? varsel(lys) : Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 3; i++) {
            var hoyde = 2 * s * (i + 1);
            if (i < nivaa) {
                dc.fillRectangle(x + 3 * s * i, y + 3 * s - hoyde, 2 * s, hoyde);
            } else {
                dc.drawRectangle(x + 3 * s * i, y + 3 * s - hoyde, 2 * s, hoyde);
            }
        }
    }

    // Pila mot posten. Rød når den følger kompasset, dempet når den bare
    // peker med nord opp.
    function pil(dc as Graphics.Dc, form as Lang.Array<Graphics.Point2D>, folger as Lang.Boolean, dempet as Lang.Number) as Void {
        dc.setColor(folger ? Graphics.COLOR_RED : dempet, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(form);
    }

    // Kompassringen rundt pila, med nord `vinkel` radianer med klokka fra
    // toppen. «N» står i ringen, i et hull: utenfor var den oppå postkoden
    // når du gikk mot nord, og oppå avstanden når du gikk mot sør. Teksten
    // over og under ringen tegnes etterpå.
    function kompassring(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, ring as Lang.Number,
            vinkel as Lang.Double or Lang.Float, dempet as Lang.Number) as Void {
        var font = Graphics.FONT_XTINY;
        var nx = (x + Math.sin(vinkel) * ring).toNumber();
        var ny = (y - Math.cos(vinkel) * ring).toNumber();
        dc.setPenWidth(1);
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(x, y, ring);
        dc.setColor(Modell.lystTema ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(nx, ny, dc.getFontHeight(font) * 3 / 10 + 1);
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(nx, ny, font, "N", SENTER);
    }

    // Et mål på en skjerm som er 280 piksler bred, på denne: minst 1.
    function maal(dc as Graphics.Dc, piksler as Lang.Number) as Lang.Number {
        var m = (dc.getWidth() * piksler + 140) / 280;
        return m < 1 ? 1 : m;
    }

    // --- Øverst og nederst, likt på alle skjermene ------------------------------

    // Telefonen, klokkeslettet og GPS-en. Telefonen er grå med en strek over når
    // den ikke er tilkoblet, og grønn med bølger når løpet følges direkte.
    function topp(dc as Graphics.Dc, synk as Synk) as Void {
        var lys = Modell.lystTema;
        var h = dc.getHeight();
        var klokka = System.getClockTime();
        var tekst = klokka.hour.format("%02d") + ":" + klokka.min.format("%02d");
        var y = (h * 0.08).toNumber();
        var bredde = dc.getTextWidthInPixels(tekst, Graphics.FONT_XTINY);
        dc.setColor(dempet(lys), Graphics.COLOR_TRANSPARENT);
        var x = dc.getWidth() / 2 - 6;
        dc.drawText(x, y, Graphics.FONT_XTINY, tekst, SENTER);
        gps(dc, x + bredde / 2 + 8, y, lys);
        // Tegnet for en skjerm på 260 piksler, og større på de større.
        var s = h > 260 ? h / 260.0 : 1.0;
        x = x - bredde / 2 - (12 * s).toNumber() - 2;
        var b = (4 * s).toNumber();
        var l = (7 * s).toNumber();
        var spores = synk.sporesNaa();
        dc.setColor(spores ? gronn(lys) : dempet(lys), Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawRoundedRectangle(x - b, y - l, 2 * b + 1, 2 * l + 1, 2);
        if (!synk.harTelefon()) {
            dc.drawLine(x - l - 1, y + l + 1, x + l + 1, y - l - 1);
        } else if (spores) {
            dc.drawArc(x, y, 2 * b + 1, Graphics.ARC_COUNTER_CLOCKWISE, 140, 220);
            dc.drawArc(x, y, 3 * b + 1, Graphics.ARC_COUNTER_CLOCKWISE, 145, 215);
        }
        dc.setPenWidth(1);
    }

    // Aktiviteten, nederst: en rød prikk og tida når den går, to streker på
    // pause, og ellers at den ikke er startet. Bare opptaket har en rød prikk.
    function opptak(dc as Graphics.Dc) as Void {
        var lys = Modell.lystTema;
        var midt = dc.getWidth() / 2;
        var y = (dc.getHeight() * 0.92).toNumber();
        var font = Graphics.FONT_XTINY;
        if (!Opptak.erIGang()) {
            dc.setColor(dempet(lys), Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, y, font, "Ikke startet", SENTER);
            return;
        }
        var pause = Opptak.erPause();
        var tekst = "Pauset";
        if (!pause) {
            var info = Activity.getActivityInfo();
            var ms = info != null ? info.timerTime : null;
            tekst = tid(ms != null ? ms / 1000 : 0);
        }
        var s = maal(dc, 4);
        var x = midt - dc.getTextWidthInPixels(tekst, font) / 2 - s;
        dc.setColor(pause ? varsel(lys) : Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        if (pause) {
            pausestreker(dc, x, y);
        } else {
            dc.fillCircle(x, y, s);
            dc.setColor(dempet(lys), Graphics.COLOR_TRANSPARENT);
        }
        dc.drawText(midt + s, y, font, tekst, SENTER);
    }

    // To loddrette streker som slutter i `x`, i fargen som er satt.
    function pausestreker(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number) as Void {
        var s = maal(dc, 3);
        dc.fillRectangle(x - 3 * s, y - 2 * s, s, 4 * s);
        dc.fillRectangle(x - s, y - 2 * s, s, 4 * s);
    }

    // «45:12», eller «1:02:03» over en time.
    function tid(s as Lang.Number) as Lang.String {
        if (s < 0) {
            s = 0;
        }
        var t = s / 3600;
        var m = (s % 3600) / 60;
        var ss = (s % 60).format("%02d");
        return t > 0 ? t.toString() + ":" + m.format("%02d") + ":" + ss : m.toString() + ":" + ss;
    }

    // --- Knappene ---------------------------------------------------------------

    // Der knappene sitter, i grader mot klokka fra klokka tre. De er innenfor
    // fem grader av dette på alle klokkene i manifestene.
    const START = 30;
    const BACK = -30;
    const OPP = 180;
    const NED = 210;

    var knapper as Lang.Number or Null = null;

    // Om klokka har knappen. Klokkene med berøringsskjerm mangler gjerne OPP og
    // NED (der sveiper man), og vívoactive 3 har bare én.
    function harKnapp(hvilken as Lang.Number) as Lang.Boolean {
        if (knapper == null) {
            knapper = System.getDeviceSettings().inputButtons as Lang.Number;
        }
        var bit = hvilken == START ? System.BUTTON_INPUT_SELECT : hvilken == BACK ? System.BUTTON_INPUT_ESC
            : hvilken == OPP ? System.BUTTON_INPUT_UP : System.BUTTON_INPUT_DOWN;
        return ((knapper as Lang.Number) & (bit as Lang.Number)) != 0;
    }

    // Hva en knapp gjør: en bue ved knappen, og ett eller to ord langs den.
    // `stor` er for den viktigste knappen på skjermen. Høyst to av gangen,
    // bortsett fra på bekreftelsen.
    function knapp(dc as Graphics.Dc, hvilken as Lang.Number, tekst as Lang.String, farge as Lang.Number,
            stor as Lang.Boolean) as Void {
        if (harKnapp(hvilken)) {
            tegnKnapp(dc, hvilken, tekst, farge, stor);
        }
    }

    function tegnKnapp(dc as Graphics.Dc, hvilken as Lang.Number, tekst as Lang.String, farge as Lang.Number,
            stor as Lang.Boolean) as Void {
        var r = dc.getWidth() / 2;
        var tykk = maal(dc, 5) < 3 ? 3 : maal(dc, 5);
        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        if (!erRund()) {
            // Firkantede skjermer: en strek ved kanten, i høyden til knappen.
            // START og BACK sitter litt nærmere midten der (20-27 grader).
            var h = dc.getHeight();
            var hoyde = h / 7;
            var hoyre = hvilken == START || hvilken == BACK;
            var midtY = hvilken == OPP ? h / 2 : hvilken == START ? h * 28 / 100 : h * (hoyre ? 71 : 73) / 100;
            dc.fillRectangle(hoyre ? dc.getWidth() - tykk : 0, midtY - hoyde / 2, tykk, hoyde);
            if (tegnFortegn(dc, hoyre ? dc.getWidth() - 4 * tykk : 4 * tykk, midtY, tekst)) {
                return;
            }
            dc.drawText(hoyre ? dc.getWidth() - 2 * tykk : 2 * tykk, midtY, stor ? Graphics.FONT_TINY : Graphics.FONT_XTINY,
                tekst, (hoyre ? Graphics.TEXT_JUSTIFY_RIGHT : Graphics.TEXT_JUSTIFY_LEFT) | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }
        // Med bare én knapp sitter den klokka tre.
        var v = hvilken == START && !harKnapp(BACK) ? 0 : hvilken;
        dc.setPenWidth(tykk);
        dc.drawArc(r, r, r - tykk * 4 / 5, Graphics.ARC_COUNTER_CLOCKWISE, v - 11, v + 11);
        dc.setPenWidth(1);
        if (tekst.length() == 0) {
            return;
        }
        var ut = Math.toRadians(v);
        var inne = r - maal(dc, 20);
        if (tegnFortegn(dc, (r + Math.cos(ut) * inne).toNumber(), (r - Math.sin(ut) * inne).toNumber(), tekst)) {
            return;
        }
        if (!buetekst(dc, v, tekst, stor, farge)) {
            inne = r - maal(dc, 14);
            dc.drawText((r + Math.cos(ut) * inne).toNumber(), (r - Math.sin(ut) * inne).toNumber(),
                stor ? Graphics.FONT_TINY : Graphics.FONT_XTINY, tekst,
                (v > 90 ? Graphics.TEXT_JUSTIFY_LEFT : Graphics.TEXT_JUSTIFY_RIGHT) | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    // En knapp med to vannrette linjer: kort trykk, og langt trykk under. Tomme
    // linjer tegnes ikke. Har klokka ikke knappen, står teksten uten buen.
    (:hel)
    function knapplinjer(dc as Graphics.Dc, hvilken as Lang.Number, tekst as Lang.String, langt as Lang.String,
            farge as Lang.Number, svak as Lang.Number) as Void {
        if (tekst.length() == 0) {
            return;
        }
        if (harKnapp(hvilken)) {
            tegnKnapp(dc, hvilken, "", farge, false);
        }
        var w = dc.getWidth();
        var h = dc.getHeight();
        var hoyre = hvilken == START || hvilken == BACK;
        var v = Math.toRadians(hvilken == START && !harKnapp(BACK) ? 0 : hvilken);
        var inn = erRund() ? w / 2 - Math.cos(v).abs() * (w / 2 - maal(dc, 24)) : maal(dc, 14);
        var x = (hoyre ? w - inn : inn).toNumber();
        var y = erRund() ? (h / 2 - Math.sin(v) * (h / 2 - maal(dc, 14))).toNumber()
            : hvilken == OPP ? h / 2 : hvilken == START ? h * 28 / 100 : h * 71 / 100;
        var font = Graphics.FONT_XTINY;
        var just = (hoyre ? Graphics.TEXT_JUSTIFY_RIGHT : Graphics.TEXT_JUSTIFY_LEFT) | Graphics.TEXT_JUSTIFY_VCENTER;
        // NED og BACK står like høyt: det korte trykket er på samme linje, så det
        // lange ved NED kan gå inn under det ved BACK.
        var halv = langt.length() > 0 || hvilken == BACK || hvilken == NED ? dc.getFontHeight(font) * 55 / 100 : 0;
        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y - halv, Graphics.FONT_TINY, tekst, just);
        if (langt.length() > 0) {
            dc.setColor(svak, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, y + halv, font, langt, just);
        }
    }

    // En knapp oppå kartbildet: buen og ordet trenger svart bunn.
    (:arrangor)
    function knappPaaKart(dc as Graphics.Dc, hvilken as Lang.Number, tekst as Lang.String, farge as Lang.Number) as Void {
        if (!harKnapp(hvilken)) {
            return;
        }
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        var r = dc.getWidth() / 2;
        if (erRund() && !ordVannrett()) {
            var bredde = maal(dc, 36);
            // Ordet er om lag åtte grader for hver tredje bokstav.
            var halv = 6 + tekst.length() * 5 / 3;
            dc.setPenWidth(bredde);
            dc.drawArc(r, r, r - bredde / 2, Graphics.ARC_COUNTER_CLOCKWISE, hvilken - halv, hvilken + halv);
            dc.setPenWidth(1);
        } else {
            var b = dc.getTextWidthInPixels(tekst, Graphics.FONT_TINY) + maal(dc, 34);
            var hoyde = dc.getFontHeight(Graphics.FONT_TINY);
            var y = dc.getHeight() * 28 / 100;
            dc.fillRoundedRectangle(dc.getWidth() - b, y - hoyde / 2, b, hoyde, hoyde / 3);
        }
        knapp(dc, hvilken, tekst, farge, true);
    }

    // «+» og «-» ved en knapp tegnes som streker: tegnene er små i skriftene.
    // Svarer om teksten var en av dem.
    function tegnFortegn(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, tekst as Lang.String) as Lang.Boolean {
        var pluss = tekst.equals("+");
        if (!pluss && !tekst.equals("-")) {
            return false;
        }
        var s = maal(dc, 6);
        var t = maal(dc, 3);
        dc.fillRectangle(x - s, y - t / 2, 2 * s + 1, t);
        if (pluss) {
            dc.fillRectangle(x - t / 2, y - s, t, 2 * s + 1);
        }
        return true;
    }

    // Midten til det store på en skjerm med en knapp ved siden av. Der ordet
    // står vannrett, må det store litt til venstre; langs buen er det plass.
    (:bue)
    function midtVedKnapp(dc as Graphics.Dc) as Lang.Number {
        return dc.getWidth() / 2;
    }

    (:bueUten)
    function midtVedKnapp(dc as Graphics.Dc) as Lang.Number {
        return dc.getWidth() / 2 - maal(dc, 12);
    }

    // Så stor del av bredden det store får når START har et ord ved siden av.
    (:bue)
    const STORPLASS = 72;
    (:bueUten)
    const STORPLASS = 56;
    // Så langt ned (prosent av høyden) det som står nederst på skjermen, må
    // flyttes for å gå klar av et vannrett ord ved BACK.
    (:bue)
    const ORDPLASS = 0;
    (:bueUten)
    const ORDPLASS = 6;

    // Om ordet ved en knapp står vannrett. Spør her og ikke etter ORDPLASS i en
    // `if`: kompilatoren krasjer med -O 2 når konstanten er 0.
    (:bue)
    function ordVannrett() as Lang.Boolean {
        return false;
    }

    (:bueUten)
    function ordVannrett() as Lang.Boolean {
        return true;
    }

    // Det ene som er stort på skjermen, et tall eller en tid, i fargen som er
    // satt: i `font`, eller en mindre når den ikke får plass. `knapp` sier at
    // START har et ord ved siden av.
    function stort(dc as Graphics.Dc, y as Lang.Number, tekst as Lang.String, knapp as Lang.Boolean,
            font as Graphics.FontType) as Void {
        var h = dc.getHeight();
        // Er det lite plass under, eller et ord ved siden av, må det være lavere.
        var kode = font == Graphics.FONT_NUMBER_HOT;
        font = storfont(dc, tekst, knapp || y < h * 38 / 100, font, 0);
        if (dc.getFontHeight(font) > h * 30 / 100) {
            y -= h * 3 / 100;
        }
        var x = knapp ? midtVedKnapp(dc) : dc.getWidth() / 2;
        if (kode && ordVannrett()) {
            // En postkode kan være så bred at den når bort til ordet ved START.
            x = dc.getWidth() * 42 / 100;
        }
        dc.drawText(x, y, font, tekst, SENTER);
    }

    function storfont(dc as Graphics.Dc, tekst as Lang.String, knapp as Lang.Boolean, font as Graphics.FontType,
            luft as Lang.Number) as Graphics.FontType {
        var bredde = dc.getWidth() * (knapp ? STORPLASS : 80) / 100 - luft;
        // Forerunner 55 har tall som er halve skjermen høye. En postkode står
        // alene, og kan være høyere enn ei tid med noe rett under.
        var maks = dc.getHeight() * (font == Graphics.FONT_NUMBER_HOT ? 45 : 32) / 100;
        if (font == Graphics.FONT_NUMBER_HOT && (dc.getTextWidthInPixels(tekst, font) > bredde || dc.getFontHeight(font) > maks)) {
            font = Graphics.FONT_NUMBER_MEDIUM;
        }
        var forHoy = knapp && dc.getFontHeight(font) > maks;
        if (font == Graphics.FONT_NUMBER_MEDIUM && (forHoy || dc.getTextWidthInPixels(tekst, font) > bredde)) {
            font = Graphics.FONT_NUMBER_MILD;
        }
        if (font == Graphics.FONT_NUMBER_MILD && dc.getTextWidthInPixels(tekst, font) > bredde) {
            font = Graphics.FONT_LARGE;
        }
        return font;
    }

    // En avstand, stort: tallet i en tallskrift og enheten bak i en tekstskrift,
    // siden tallskriftene mangler bokstaver.
    function avstand(dc as Graphics.Dc, y as Lang.Number, d as Lang.Double, knapp as Lang.Boolean,
            font as Graphics.FontType) as Void {
        var tall = d < 1000.0 ? d.toNumber().toString() : (d / 1000.0).format("%.1f");
        var enhet = d < 1000.0 ? " m" : " km";
        var bEnhet = dc.getTextWidthInPixels(enhet, Graphics.FONT_SMALL);
        font = storfont(dc, tall, knapp, font, bEnhet);
        var bTall = dc.getTextWidthInPixels(tall, font);
        var x = (knapp ? midtVedKnapp(dc) : dc.getWidth() / 2) - (bTall + bEnhet) / 2;
        var venstre = Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.drawText(x, y, font, tall, venstre);
        // Bunnen av bokstavene på linje med bunnen av tallet.
        var ned = (dc.getFontHeight(font) - dc.getFontHeight(Graphics.FONT_SMALL)) / 4;
        dc.drawText(x + bTall, y + ned, Graphics.FONT_SMALL, enhet, venstre);
    }

    // Som `linje`, øverst på en skjerm der START har et ord til høyre: den
    // første av tekstene som får plass, i en mindre font om den må, og ellers
    // den siste, kuttet. Med `heller` er en kortere tekst bedre enn en mindre font.
    // `bokstaver` er hvor langt ordet ved START er. Et vannrett ord står lavere, så
    // linja helt øverst går klar av det.
    function linjeVedKnapp(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType,
            tekster as Lang.Array<Lang.String>, heller as Lang.Boolean, bokstaver as Lang.Number) as Void {
        var luft = ordVannrett() && y < dc.getHeight() * 18 / 100 ? 0 : maal(dc, 14 + 3 * bokstaver);
        var fonter = [ font, Graphics.FONT_XTINY ] as Lang.Array<Graphics.FontType>;
        var antall = tekster.size();
        for (var i = 0; i < 2 * antall; i++) {
            var tekst = tekster[heller ? i % antall : i / 2];
            var f = fonter[heller ? i / antall : i % 2];
            if (dc.getTextWidthInPixels(tekst, f) <= plass(dc, y, f) - luft) {
                linje(dc, y, f, tekst);
                return;
            }
        }
        font = Graphics.FONT_XTINY;
        linje(dc, y, font, kort(dc, tekster[antall - 1], font, plass(dc, y, font) - luft));
    }

    // En linje i høyde med et ord langs buen ved START eller BACK: den kuttes før
    // ordet. Et vannrett ord står på sin egen linje.
    (:bue)
    function linjeVedBue(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, tekst as Lang.String) as Void {
        linjeVedKnapp(dc, y, font, [ tekst ] as Lang.Array<Lang.String>, true, 7);
    }

    (:bueUten)
    function linjeVedBue(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, tekst as Lang.String) as Void {
        linje(dc, y, font, tekst);
    }

    // Teksten langs buen, midt på vinkelen `v`, i fargen som er satt. Øverst til
    // høyre og til venstre peker toppen av bokstavene ut, og nederst inn, så den
    // aldri står på hodet. Svarer om den ble tegnet: de små appene og et par andre
    // klokker har den ikke, og da står ordet vannrett.
    (:bueUten)
    function buetekst(dc as Graphics.Dc, v as Lang.Number, tekst as Lang.String, stor as Lang.Boolean,
            farge as Lang.Number) as Lang.Boolean {
        return false;
    }

    (:bue)
    var buefonter as Lang.Array<Graphics.FontType or Null> = [ null, null ] as Lang.Array<Graphics.FontType or Null>;
    // Bokstavene i BueLiten og BueStor, og dreiningen mellom radene, som i
    // ikon/bueskrift.py.
    (:bueGammel)
    const BUETEGN = "abdefghijklmnoprstuvyæøå ";
    (:bueGammel)
    const BUESTEG = 6;

    (:bue)
    function buetekst(dc as Graphics.Dc, v as Lang.Number, tekst as Lang.String, stor as Lang.Boolean,
            farge as Lang.Number) as Lang.Boolean {
        var w = dc.getWidth();
        var font = buefont(w, stor);
        if (font == null) {
            return false;
        }
        var ut = v >= 0 && v <= OPP;
        // Store bokstaver er 0,71 av skriftstørrelsen.
        var hoyde = 0.71 * buestorrelse(w, stor);
        var ytterst = w / 2.0 - maal(dc, 10);
        var grunn = ut ? ytterst - hoyde : ytterst;
        var midt = ytterst - hoyde / 2;
        var lengde = buelengde(dc, font, tekst);
        if (lengde == null) {
            return false;
        }
        var halv = Math.toDegrees(lengde / 2 / midt).toFloat();
        // NED ligger tett på OPP: et langt ord begynner nedenfor den.
        var vinkel = v.toFloat();
        if (v == NED && vinkel - halv < 201) {
            vinkel = 201 + halv;
        }
        tegnBuetekst(dc, font, tekst, farge, vinkel, grunn.toFloat(), midt.toFloat(), ut);
        return true;
    }

    // Som skriftene i resources-bue, og større i forhold på de store skjermene.
    (:bue)
    function buestorrelse(w as Lang.Number, stor as Lang.Boolean) as Lang.Number {
        var liten = w <= 240 ? 18 : w * 18 / 280;
        return stor ? liten * 4 / 3 : liten;
    }

    (:bueGammel)
    function buelengde(dc as Graphics.Dc, font as Graphics.FontType, tekst as Lang.String) as Lang.Float or Null {
        var tegn = tekst.toCharArray();
        var lengde = 0.0;
        for (var i = 0; i < tegn.size(); i++) {
            var n = BUETEGN.find(tegn[i].toString());
            if (n == null) {
                return null;
            }
            lengde += buebredde(dc, font, n);
        }
        return lengde;
    }

    // Bokstav for bokstav langs buen: hver er dreid ferdig, så den tas fra
    // raden i skriften som er nærmest.
    (:bueGammel)
    function tegnBuetekst(dc as Graphics.Dc, font as Graphics.FontType, tekst as Lang.String,
            farge as Lang.Number, vinkel as Lang.Float, grunn as Lang.Float, midt as Lang.Float, ut as Lang.Boolean) as Void {
        var w = dc.getWidth();
        // Midten under bokstaven ligger midt i linjehøyden, og like langt inn.
        var rot = dc.getFontHeight(font) / 2;
        var tegn = tekst.toCharArray();
        var her = -(buelengde(dc, font, tekst) as Lang.Float) / 2;
        for (var i = 0; i < tegn.size(); i++) {
            var n = BUETEGN.find(tegn[i].toString()) as Lang.Number;
            var b = buebredde(dc, font, n);
            var grader = Math.toDegrees((her + b / 2) / midt);
            her += b;
            grader = ut ? vinkel - grader : vinkel + grader;
            // Dreiningen mot klokka, og raden den har i skriften.
            var dreid = ut ? grader - 90 : (grader > 90 ? grader - 270 : grader + 90);
            // De elleve første er fra -90 til -30, resten fra 30 og oppover; et langt
            // ord på en liten skjerm går litt forbi.
            var rad = Math.round((dreid < 0 ? dreid + 90 : dreid - 30) / BUESTEG).toNumber();
            rad = rad < 0 ? 0 : rad > (dreid < 0 ? 10 : 13) ? (dreid < 0 ? 10 : 13) : rad;
            if (dreid > 0) {
                rad += 11;
            }
            var a = Math.toRadians(grader);
            dc.drawText(Math.round(w / 2.0 + Math.cos(a) * grunn).toNumber() - rot,
                Math.round(w / 2.0 - Math.sin(a) * grunn).toNumber() - rot, font,
                (0xE000 + rad * BUETEGN.length() + n).toChar().toString(), Graphics.TEXT_JUSTIFY_LEFT);
        }
    }

    // Bredden til en bokstav: skriften har den i åttedels piksler.
    (:bueGammel)
    function buebredde(dc as Graphics.Dc, font as Graphics.FontType, n as Lang.Number) as Lang.Float {
        return dc.getTextWidthInPixels((0xE000 + n).toChar().toString(), font) / 8.0;
    }

    (:bueGammel)
    function buefont(w as Lang.Number, stor as Lang.Boolean) as Graphics.FontType or Null {
        var i = stor ? 1 : 0;
        if (buefonter[i] == null) {
            try {
                buefonter[i] = WatchUi.loadResource(stor ? Rez.Fonts.BueStor : Rez.Fonts.BueLiten) as Graphics.FontType;
            } catch (e) {
            }
        }
        return buefonter[i];
    }

    // Klokkene som kan dreie bokstavene selv.
    (:bueNy)
    function buefont(w as Lang.Number, stor as Lang.Boolean) as Graphics.FontType or Null {
        var i = stor ? 1 : 0;
        if (buefonter[i] == null) {
            buefonter[i] = Graphics.getVectorFont({
                :face => [ "RobotoCondensedBold", "RobotoBold", "RobotoRegular" ],
                // Høyden på linja, ikke på bokstavene.
                :size => buestorrelse(w, stor) * 7 / 6
            });
        }
        return buefonter[i];
    }

    (:bueNy)
    function buelengde(dc as Graphics.Dc, font as Graphics.FontType, tekst as Lang.String) as Lang.Float or Null {
        return dc.getTextWidthInPixels(tekst, font).toFloat();
    }

    (:bueNy)
    function tegnBuetekst(dc as Graphics.Dc, font as Graphics.FontType, tekst as Lang.String,
            farge as Lang.Number, vinkel as Lang.Float, grunn as Lang.Float, midt as Lang.Float, ut as Lang.Boolean) as Void {
        dc.drawRadialText(dc.getWidth() / 2, dc.getHeight() / 2, font as Graphics.VectorFont, tekst,
            Graphics.TEXT_JUSTIFY_CENTER, vinkel, grunn.toNumber(),
            ut ? Graphics.RADIAL_TEXT_DIRECTION_CLOCKWISE : Graphics.RADIAL_TEXT_DIRECTION_COUNTER_CLOCKWISE);
    }

    // Klokkene med stor skjerm som ikke kan dreie skriften, men et bilde: hver
    // bokstav i klokkas egen skrift tegnes i et lite lerret, som så dreies.
    (:bueBilde)
    var bokstaver as Lang.Dictionary<Lang.String, Graphics.BufferedBitmap> =
        {} as Lang.Dictionary<Lang.String, Graphics.BufferedBitmap>;

    (:bueBilde)
    function buefont(w as Lang.Number, stor as Lang.Boolean) as Graphics.FontType or Null {
        return stor ? Graphics.FONT_TINY : Graphics.FONT_XTINY;
    }

    (:bueBilde)
    function buelengde(dc as Graphics.Dc, font as Graphics.FontType, tekst as Lang.String) as Lang.Float or Null {
        return dc.getTextWidthInPixels(tekst, font).toFloat();
    }

    // Bokstaven på gjennomsiktig bunn, med to piksler luft på hver side. De siste
    // huskes, så de ikke tegnes for hvert sekund.
    (:bueBilde)
    function bokstav(dc as Graphics.Dc, font as Graphics.FontType, tegn as Lang.String,
            farge as Lang.Number) as Graphics.BufferedBitmap {
        var navn = tegn + farge.toString() + (font == Graphics.FONT_TINY ? "s" : "l");
        var bilde = bokstaver[navn];
        if (bilde == null) {
            if (bokstaver.size() >= 40) {
                bokstaver = {} as Lang.Dictionary<Lang.String, Graphics.BufferedBitmap>;
            }
            bilde = Graphics.createBufferedBitmap({
                :width => dc.getTextWidthInPixels(tegn, font) + 4, :height => dc.getFontHeight(font)
            }).get() as Graphics.BufferedBitmap;
            var d = bilde.getDc();
            d.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            d.clear();
            d.setColor(farge, Graphics.COLOR_TRANSPARENT);
            d.drawText(2, 0, font, tegn, Graphics.TEXT_JUSTIFY_LEFT);
            bokstaver[navn] = bilde;
        }
        return bilde;
    }

    (:bueBilde)
    function tegnBuetekst(dc as Graphics.Dc, font as Graphics.FontType, tekst as Lang.String,
            farge as Lang.Number, vinkel as Lang.Float, grunn as Lang.Float, midt as Lang.Float, ut as Lang.Boolean) as Void {
        var fot = Graphics.getFontAscent(font).toFloat();
        var r = dc.getWidth() / 2.0;
        var halv = dc.getTextWidthInPixels(tekst, font) / 2.0;
        var fra = 0;
        for (var i = 1; i <= tekst.length(); i++) {
            var til = dc.getTextWidthInPixels(tekst.substring(0, i) as Lang.String, font);
            var tegn = tekst.substring(i - 1, i) as Lang.String;
            if (!tegn.equals(" ")) {
                var bilde = bokstav(dc, font, tegn, farge);
                var grader = Math.toDegrees(((fra + til) / 2.0 - halv) / midt);
                var a = Math.toRadians(ut ? vinkel - grader : vinkel + grader).toFloat();
                // Midten under bokstaven til origo, og så dreid.
                var t = new Graphics.AffineTransform();
                t.rotate((ut ? Math.PI / 2 - a : -Math.PI / 2 - a).toFloat());
                t.translate(-bilde.getWidth() / 2.0, -fot);
                dc.drawBitmap2(r + Math.cos(a) * grunn, r - Math.sin(a) * grunn, bilde, {
                    :transform => t, :filterMode => Graphics.FILTER_MODE_BILINEAR
                });
            }
            fra = til;
        }
    }

    // --- Plassen en linje har -------------------------------------------------

    var rund as Lang.Boolean or Null = null;

    function erRund() as Lang.Boolean {
        if (rund == null) {
            rund = System.getDeviceSettings().screenShape == System.SCREEN_SHAPE_ROUND;
        }
        return rund as Lang.Boolean;
    }

    // Der en linje med midten i høyde `y` begynner: på en rund skjerm korden
    // der bokstavene er nærmest kanten. De er om lag seks tideler av fonten høye.
    function venstre(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType) as Lang.Number {
        if (!erRund()) {
            return 2;
        }
        var r = dc.getWidth() / 2;
        var dy = (y - dc.getHeight() / 2).abs() + dc.getFontHeight(font) * 3 / 10;
        return dy >= r ? r : r - Math.sqrt(r * r - dy * dy).toNumber() + 2;
    }

    function hoyre(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType) as Lang.Number {
        return dc.getWidth() - venstre(dc, y, font);
    }

    function plass(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType) as Lang.Number {
        return hoyre(dc, y, font) - venstre(dc, y, font);
    }

    // --- Tekst som får plass --------------------------------------------------

    // En meny med tittel. De eldre klokkene kutter en tittel som går over to linjer,
    // så der tegnes den her (`Menytittel`). De nye, fra Connect IQ 4, gjør det selv.
    (:hel)
    function meny(tittel as Lang.String) as WatchUi.Menu2 {
        return new WatchUi.Menu2({ :title => Graphics has :createBufferedBitmap ? tittel : new Menytittel(tittel) });
    }

    (:liten)
    function meny(tittel as Lang.String) as WatchUi.Menu2 {
        return new WatchUi.Menu2({ :title => new Menytittel(tittel) });
    }

    // «240 m» eller «1.2 km».
    function meter(d as Lang.Numeric) as Lang.String {
        return d < 1000 ? d.toNumber().toString() + " m" : (d / 1000.0).format("%.1f") + " km";
    }

    // Teksten, kuttet på slutten når den er bredere enn `bredde`: begynnelsen
    // av et navn sier mer enn midten.
    function kort(dc as Graphics.Dc, tekst as Lang.String, font as Graphics.FontType, bredde as Lang.Number) as Lang.String {
        var hel = dc.getTextWidthInPixels(tekst, font);
        if (hel <= bredde) {
            return tekst;
        }
        // Om lag så mange tegn får plass; resten prøves ett og ett.
        var n = tekst.length();
        var trolig = n * bredde / hel + 3;
        if (trolig < n) {
            n = trolig;
        }
        var ut = tekst.substring(0, n) + "...";
        while (n > 1 && (dc.getTextWidthInPixels(ut, font) > bredde || " ".equals(tekst.substring(n - 1, n)))) {
            n--;
            ut = tekst.substring(0, n) + "...";
        }
        return ut;
    }

    function mindre(font as Graphics.FontType) as Graphics.FontType {
        return font == Graphics.FONT_LARGE ? Graphics.FONT_MEDIUM
            : font == Graphics.FONT_MEDIUM ? Graphics.FONT_SMALL
            : font == Graphics.FONT_SMALL ? Graphics.FONT_TINY : Graphics.FONT_XTINY;
    }

    // Fonten, eller en mindre når teksten ikke får plass på linja. `luft` er
    // det som skal være ledig i tillegg.
    function fontFor(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, tekst as Lang.String,
            luft as Lang.Number) as Graphics.FontType {
        while (font != Graphics.FONT_XTINY && dc.getTextWidthInPixels(tekst, font) > plass(dc, y, font) - luft) {
            font = mindre(font);
        }
        return font;
    }

    // Én linje midt på skjermen, i fargen som er satt: i en mindre font når
    // den er for lang, og til slutt kuttet på slutten. Til navn og annet som
    // kan bli så langt det vil.
    function linje(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, tekst as Lang.String) as Void {
        if (!passer(dc, y, font, tekst)) {
            font = fontFor(dc, y, font, tekst, 0);
            tekst = kort(dc, tekst, font, plass(dc, y, font));
        }
        dc.drawText(dc.getWidth() / 2, y, font, tekst, SENTER);
    }

    // Om teksten får plass med midten i høyde `y`. Med luften `venstre` og
    // `hoyre` legger på, kan den gå helt ut til kanten.
    function passer(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, tekst as Lang.String) as Lang.Boolean {
        return linjer(dc, y, font, del(tekst, false), false);
    }

    // Den første av tekstene som får plass, i fargen som er satt: hele
    // setningen der den passer, og ellers en kortere.
    function enAv(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, tekster as Lang.Array<Lang.String>) as Void {
        for (var i = 0; i < tekster.size(); i++) {
            var l = del(tekster[i], false);
            if (linjer(dc, y, font, l, false)) {
                linjer(dc, y, font, l, true);
                return;
            }
        }
        linje(dc, y, font, tekster[tekster.size() - 1]);
    }

    // En tekst som kan gå over flere linjer, med midten i `y`: slik den er
    // delt, når den får plass, og ellers brutt mellom ordene og til slutt i
    // en mindre font.
    function avsnitt(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, tekst as Lang.String) as Void {
        var l = del(tekst, false) as Lang.Array<Lang.String> or Null;
        if (!linjer(dc, y, font, l as Lang.Array<Lang.String>, false)) {
            var ord = del(tekst, true);
            l = fordel(dc, y, font, ord);
            while (l == null && font != Graphics.FONT_XTINY) {
                font = mindre(font);
                l = fordel(dc, y, font, ord);
            }
        }
        if (l != null) {
            linjer(dc, y, font, l as Lang.Array<Lang.String>, true);
        } else {
            linje(dc, y, font, tekst);
        }
    }

    // Overskriften på en skjerm, eller en beskjed eller feil i statuslinja.
    // Får den ikke plass på linja i `y`, går den over to, øverst på skjermen
    // der klokkeslettet og statuslinja ellers står.
    function beskjed(dc as Graphics.Dc, y as Lang.Number, tekst as Lang.String, farge as Lang.Number,
            lys as Lang.Boolean) as Void {
        var font = Graphics.FONT_XTINY;
        var ord = del(tekst, true);
        var hel = ord[0];
        for (var j = 1; j < ord.size(); j++) {
            hel = hel + " " + ord[j];
        }
        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        if (passer(dc, y, font, hel)) {
            linje(dc, y, font, hel);
            return;
        }
        var h = dc.getHeight();
        var y1 = (h * 0.085).toNumber();
        var y2 = (h * 0.175).toNumber();
        dc.setColor(lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, 0, hoyre(dc, y2, font) + 12, (h * 0.23).toNumber());
        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        // Så mange hele ord som får plass øverst, men alltid det første.
        var forst = ord[0];
        var i = 1;
        while (i < ord.size() && passer(dc, y1, font, forst + " " + ord[i])) {
            forst = forst + " " + ord[i];
            i++;
        }
        if (i >= ord.size()) {
            linje(dc, y2, font, forst);
            return;
        }
        var resten = ord[i];
        for (i++; i < ord.size(); i++) {
            resten = resten + " " + ord[i];
        }
        linje(dc, y1, font, forst);
        linje(dc, y2, font, resten);
    }

    // Linjene i teksten, eller ordene.
    function del(tekst as Lang.String, iOrd as Lang.Boolean) as Lang.Array<Lang.String> {
        var ut = [] as Lang.Array<Lang.String>;
        var tegn = tekst.toCharArray();
        var fra = 0;
        for (var i = 0; i <= tegn.size(); i++) {
            if (i == tegn.size() || tegn[i] == '\n' || (iOrd && tegn[i] == ' ')) {
                if (i > fra) {
                    ut.add(tekst.substring(fra, i) as Lang.String);
                }
                fra = i + 1;
            }
        }
        if (ut.size() == 0) {
            ut.add("");
        }
        return ut;
    }

    // Går gjennom linjene under hverandre med midten i `y`: tegner dem, eller
    // svarer om alle får plass der de skal stå.
    function linjer(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType, l as Lang.Array<Lang.String>,
            tegn as Lang.Boolean) as Lang.Boolean {
        var fh = dc.getFontHeight(font);
        for (var i = 0; i < l.size(); i++) {
            var ly = y + fh * (2 * i - l.size() + 1) / 2;
            if (tegn) {
                dc.drawText(dc.getWidth() / 2, ly, font, l[i], SENTER);
            } else if (dc.getTextWidthInPixels(l[i], font) > plass(dc, ly, font) + 4) {
                return false;
            }
        }
        return true;
    }

    // Ordene fordelt på så få linjer som mulig, to til fire, eller `null`.
    function fordel(dc as Graphics.Dc, y as Lang.Number, font as Graphics.FontType,
            ord as Lang.Array<Lang.String>) as Lang.Array<Lang.String> or Null {
        var fh = dc.getFontHeight(font);
        for (var n = 2; n <= 4; n++) {
            var l = [] as Lang.Array<Lang.String>;
            var i = 0;
            for (var k = 0; k < n; k++) {
                var bredde = plass(dc, y + fh * (2 * k - n + 1) / 2, font) + 4;
                // Minst ett ord til hver av linjene som er igjen.
                var til = ord.size() - (n - k - 1);
                var s = "";
                while (i < til) {
                    var med = s.length() > 0 ? s + " " + ord[i] : ord[i];
                    if (dc.getTextWidthInPixels(med, font) > bredde) {
                        break;
                    }
                    s = med;
                    i++;
                }
                l.add(s);
            }
            if (i == ord.size() && l.indexOf("") < 0) {
                return l;
            }
        }
        return null;
    }
}
