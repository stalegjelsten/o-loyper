using Toybox.Application;
using Toybox.Lang;
using Toybox.Time;

// Dragene i en intervalløype.
//
// En start- og stopp-post er slutten på et drag, pausen, og starten på det
// neste. Draget slutter når posten stemples, som en vanlig post. Så går
// pausen til løperen løper ut av ringen, regnet fra sist hen var innenfor —
// slik tida starter i starttrekanten. Kommer hen tilbake i ringen før neste
// post er stemplet, går pausen videre, og den siste utgangen gjelder. LAP og
// så START starter draget med en gang, og låser det.
//
// `Lop.tider` er sekunder fra start med pausene i, og avgangene sendes ved
// siden av (`a` i `Lop.melding`): serveren regner dragene av dem (se `drag` og
// `avgang` i src/lib/klokkelop.ts). Klokka viser dragene uten pausene.
(:loper)
module Drag {

    // Plassene i `Lop.poster` der et drag slutter og det neste begynner,
    // eller `null` i en vanlig løype.
    var plasser as Lang.Array<Lang.Number> or Null = null;
    // Når løperen gikk ut på et nytt drag: [plass, sekunder fra start].
    var avgang as Lang.Array<Lang.Array<Lang.Number>> = [] as Lang.Array<Lang.Array<Lang.Number>>;
    // Posten pausen er ved, og var ved til neste post er stemplet; ellers -1.
    var ved as Lang.Number = -1;
    var pause as Lang.Boolean = false;
    // Stedet løperen må løpe ut fra: posten, eller der hen sto da den ble
    // stemplet for hånd et stykke unna.
    var sted as Lang.Array or Null = null;
    // Sist løperen var der (sekunder siden 1970), eller 0 før det er sett.
    var sistVed as Lang.Number = 0;
    // Draget er startet for hånd: da begynner ikke pausen igjen i ringen.
    var laast as Lang.Boolean = false;

    // Løperen kom til posten der draget slutter, med poster igjen: har hen
    // vært et stykke unna den i dette draget, og blir stående så lenge, er
    // draget over. Ellers ventet klokka på posten GPS-en bommet på resten av
    // økta. En som bare løper forbi, er ute av ringen før det.
    const STAA_S = 20;
    var forlatt as Lang.Boolean = false;
    var stoVed as Lang.Number = 0;

    function aktiv() as Lang.Boolean {
        return plasser != null;
    }

    // --- Lagring, med løpet (Lop.mc) ------------------------------------------

    function last(d as Lang.Dictionary) as Void {
        var dr = d["dr"];
        if (!(dr instanceof Lang.Array) || dr.size() == 0) {
            return;
        }
        plasser = dr as Lang.Array<Lang.Number>;
        var av = d["av"];
        if (av instanceof Lang.Array) {
            avgang = av as Lang.Array<Lang.Array<Lang.Number>>;
        }
        var dv = d["dv"];
        ved = (dv instanceof Lang.Number) ? dv : -1;
        var ds = d["ds"];
        sted = (ds instanceof Lang.Array) ? ds : null;
        pause = sann(d["dp"] as Lang.Object or Null);
        if (ved < 0 || sted == null) {
            pause = false;
        }
        laast = sann(d["dl"] as Lang.Object or Null);
        forlatt = sann(d["df"] as Lang.Object or Null);
    }

    function sann(v as Lang.Object or Null) as Lang.Boolean {
        return v instanceof Lang.Boolean ? v : false;
    }

    function lagre(d as Lang.Dictionary<Application.Storage.KeyType, Application.Storage.ValueType>) as Void {
        if (plasser == null) {
            return;
        }
        d.put("dr", plasser as Application.Storage.ValueType);
        d.put("av", avgang as Application.Storage.ValueType);
        d.put("dv", ved);
        if (sted != null) {
            d.put("ds", sted as Application.Storage.ValueType);
        }
        d.put("dp", pause);
        d.put("dl", laast);
        d.put("df", forlatt);
    }

    function glem() as Void {
        plasser = null;
        nullstill();
    }

    // Et nytt løp i den samme løypa.
    function nullstill() as Void {
        avgang = [] as Lang.Array<Lang.Array<Lang.Number>>;
        ved = -1;
        pause = false;
        sted = null;
        sistVed = 0;
        laast = false;
        forlatt = false;
        stoVed = 0;
    }

    // Dragene fra serveren (`d` i svaret), for en løype med `antall` poster.
    function settLoype(d as Lang.Object or Null, antall as Lang.Number) as Void {
        glem();
        if (!(d instanceof Lang.Array)) {
            return;
        }
        var ut = [] as Lang.Array<Lang.Number>;
        for (var i = 0; i < d.size(); i++) {
            var p = d[i];
            // Aldri den siste: der er løpet over.
            if (p instanceof Lang.Number && p >= 0 && p < antall - 1) {
                ut.add(p);
            }
        }
        if (ut.size() > 0) {
            plasser = ut;
        }
    }

    // --- Underveis ------------------------------------------------------------

    // Posten `i` er stemplet. `true` når draget sluttet der, og pausen går.
    function stemplet(i as Lang.Number, manuell as Lang.Boolean) as Lang.Boolean {
        var pl = plasser;
        if (pl == null) {
            return false;
        }
        ved = -1;
        pause = false;
        if (Lop.friRekke() || pl.indexOf(i) < 0) {
            return false;
        }
        ved = i;
        pause = true;
        sted = (Lop.poster as Lang.Array<Lang.Array>)[i];
        // Stemplet for hånd kan løperen være utenfor ringen: se `sjekk`.
        sistVed = manuell ? 0 : Time.now().value();
        laast = false;
        return true;
    }

    // Kalles for hver posisjon i løpet, før postene sjekkes. `true` når et
    // nytt drag begynte.
    function sjekk() as Lang.Boolean {
        var s = sted;
        if (ved < 0 || s == null) {
            return false;
        }
        var d = Lop.avstand(s);
        if (d == null) {
            return false;
        }
        var naa = Time.now().value();
        if (d <= Lop.radius) {
            if (!pause && !laast) {
                // Tilbake i ringen før neste post: pausen går videre.
                pause = true;
                Lop.dirrKlar();
                Lop.lagre();
            }
            sistVed = naa;
            return false;
        }
        if (!pause) {
            return false;
        }
        if (sistVed == 0) {
            // Stemplet for hånd et stykke unna (eller appen ble åpnet igjen):
            // pausen varer til løperen løper herfra.
            sted = [ "", Modell.lat, Modell.lon, "p" ] as Lang.Array;
            sistVed = naa;
            Lop.lagre();
            return false;
        }
        begynn(sistVed, false);
        return true;
    }

    // LAP og START i pausen: draget starter nå.
    function startNaa() as Void {
        begynn(Time.now().value(), true);
    }

    // Det neste draget begynte da (sekunder siden 1970).
    function begynn(t as Lang.Number, manuell as Lang.Boolean) as Void {
        if (!pause || ved < 0) {
            return;
        }
        pause = false;
        laast = manuell;
        forlatt = false;
        stoVed = 0;
        var kom = Lop.tider[ved];
        var sek = t - Lop.start;
        if (sek < kom) {
            sek = kom;
        }
        var ny = [ ved, sek ] as Lang.Array<Lang.Number>;
        var n = avgang.size();
        if (n > 0 && avgang[n - 1][0] == ved) {
            avgang[n - 1] = ny;
        } else {
            avgang.add(ny);
        }
        Lop.klarTil = 0;
        // Satte løperen aktiviteten på pause imens, går den igjen. Pausen blir
        // en egen runde i Garmin Connect.
        Opptak.startMed("O-løp");
        Opptak.runde();
        Lop.dirrStart();
        Modell.visBeskjed("Drag " + nr());
        Lop.endret();
    }

    // Med poster igjen i draget: er løperen ved posten det slutter ved? 0 nei,
    // 1 ja, men ikke lenge nok, 2 posten er stemplet, fra da løperen kom.
    function sjekkSlutt() as Lang.Number {
        var i = nesteSlutt();
        if (i < 0) {
            return 0;
        }
        var d = Lop.avstand((Lop.poster as Lang.Array<Lang.Array>)[i]);
        if (d == null) {
            return 0;
        }
        if (d > Lop.radius) {
            stoVed = 0;
            if (!forlatt && d > Lop.unna()) {
                forlatt = true;
                Lop.lagre();
            }
            return 0;
        }
        if (!forlatt) {
            return 1;
        }
        var naa = Time.now().value();
        if (stoVed == 0) {
            stoVed = naa;
        }
        if (naa - stoVed < STAA_S) {
            return 1;
        }
        Lop.neste = i;
        Lop.stempleVed(stoVed, false);
        return 2;
    }

    // Posten draget slutter ved, når klokka venter på en post før den; ellers -1.
    function nesteSlutt() as Lang.Number {
        var pl = plasser;
        for (var k = 0; pl != null && k < pl.size(); k++) {
            if (pl[k] >= Lop.neste) {
                return pl[k] > Lop.neste ? pl[k] : -1;
            }
        }
        return -1;
    }

    // --- Tidene ---------------------------------------------------------------

    // Draget løperen er på, fra 1, eller det neste mens pausen går.
    function nr() as Lang.Number {
        var pl = plasser;
        var n = 1;
        for (var k = 0; pl != null && k < pl.size(); k++) {
            if (pl[k] < Lop.neste) {
                n++;
            }
        }
        return n;
    }

    function antall() as Lang.Number {
        return plasser == null ? 1 : (plasser as Lang.Array).size() + 1;
    }

    // Da draget som slutter ved `plass` begynte, i sekunder fra start.
    function fra(plass as Lang.Number) as Lang.Number {
        var t = 0;
        for (var k = 0; k < avgang.size(); k++) {
            if (avgang[k][0] < plass) {
                t = avgang[k][1];
            }
        }
        return t;
    }

    // Tida på skjermen: på draget, eller hvor lenge pausen har vart.
    function tidNaa() as Lang.Number {
        var t = Lop.tid();
        if (pause) {
            return t - Lop.tider[ved];
        }
        return t - fra(Lop.tider.size());
    }

    // Tida på draget som sluttet der pausen er.
    function sisteTid() as Lang.Number {
        return ved < 0 ? 0 : Lop.tider[ved] - fra(ved);
    }

    // Pausene før posten `i`, lagt sammen.
    function pauserFor(i as Lang.Number) as Lang.Number {
        var sum = 0;
        for (var k = 0; k < avgang.size(); k++) {
            var p = avgang[k][0];
            if (p < i && Lop.tider[p] >= 0) {
                sum += avgang[k][1] - Lop.tider[p];
            }
        }
        return sum;
    }

    // Tidene uten pausene, til strekktidene etter løpet.
    function utenPauser() as Lang.Array<Lang.Number> {
        var t = Lop.tider;
        var ut = new Lang.Array<Lang.Number>[t.size()];
        for (var i = 0; i < t.size(); i++) {
            ut[i] = t[i] < 0 ? -1 : t[i] - pauserFor(i);
        }
        return ut;
    }

    // Tida på hvert drag, -1 når en av endene mangler.
    function dragtider() as Lang.Array<Lang.Number> {
        var ut = [] as Lang.Array<Lang.Number>;
        var pl = plasser;
        if (pl == null) {
            return ut;
        }
        var start = 0;
        for (var k = 0; k <= pl.size(); k++) {
            var til = k < pl.size() ? pl[k] : Lop.tider.size() - 1;
            var t = Lop.tider[til];
            ut.add(start >= 0 && t >= start ? t - start : -1);
            start = -1;
            for (var j = 0; j < avgang.size(); j++) {
                if (avgang[j][0] == til) {
                    start = avgang[j][1];
                }
            }
        }
        return ut;
    }
}
