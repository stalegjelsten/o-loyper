using Toybox.Application;
using Toybox.Lang;

// Serveradressen klokka snakker med, hentet fra App Settings i Garmin Connect IQ.
//
// Brukes både i forgrunnen (Synk.mc, HovedView.mc) og i bakgrunnen
// (Bakgrunn.mc), og ligger derfor i en egen liten (:background)-modul.
//
// Normaliserer vanlige brukerfeil i mobilfeltet: mellomrom før/etter,
// avsluttende skråstreker, store bokstaver i «HTTPS://», og manglende
// «https://» foran et domenenavn (f.eks. «loyper.klubb.no»). Usikker
// «http://» avvises tydelig: Connect IQ krever HTTPS.
(:background)
module ServerUrl {

    // Normaliserer en rå adresse fra innstillingene:
    //   ""     tom (bruk eventuell Standardserver.URL)
    //   "https://..."  gyldig adresse uten avsluttende «/»
    //   null   ugyldig adresse (f.eks. http://, mellomrom eller manglende domene)
    function normaliser(ra as Lang.String) as Lang.String or Null {
        var tekst = trim(ra);
        if (tekst.length() == 0) {
            return "";
        }
        while (tekst.length() > 0) {
            var siste = tekst.substring(tekst.length() - 1, tekst.length());
            if (siste == null || !siste.equals("/")) {
                break;
            }
            var kappet = tekst.substring(0, tekst.length() - 1);
            if (kappet == null) {
                break;
            }
            tekst = kappet;
        }
        if (tekst.length() == 0) {
            return null;
        }

        var lav = tekst.toLower();
        if (lav.find("https://") == 0) {
            var rest0 = tekst.substring(8, tekst.length());
            tekst = "https://" + (rest0 != null ? rest0 : "");
        } else if (lav.find("http://") == 0) {
            return null;
        } else if (tekst.find("://") != null) {
            return null;
        } else {
            tekst = "https://" + tekst;
        }

        var rest = tekst.substring(8, tekst.length());
        if (rest == null || rest.length() < 3) {
            return null;
        }
        var tegn = rest.toCharArray();
        var harPunkt = false;
        var vertSlutt = tegn.size();
        for (var i = 0; i < tegn.size(); i++) {
            var c = tegn[i];
            if (c == ' ' || c == '\t' || c == '\n' || c == '\r') {
                return null;
            }
            if (c == '/' && vertSlutt == tegn.size()) {
                vertSlutt = i;
            }
            if (i < vertSlutt && c == '.') {
                harPunkt = true;
            }
        }
        if (vertSlutt < 3 || !harPunkt || tegn[0] == '.' || tegn[vertSlutt - 1] == '.') {
            return null;
        }
        return tekst;
    }

    function lesRa() as Lang.String {
        try {
            var val = Application.Properties.getValue("serverUrl");
            if (val instanceof Lang.String) {
                return val as Lang.String;
            }
        } catch (e) {
        }
        return "";
    }

    // Gjeldende serveradresse, eller "" når den mangler eller er ugyldig.
    function hent() as Lang.String {
        var norm = normaliser(lesRa());
        if (norm == null) {
            return "";
        }
        if (norm.length() > 0) {
            return norm as Lang.String;
        }
        return Standardserver.URL;
    }

    // Sann når brukeren har skrevet noe i innstillingen som ikke er en gyldig HTTPS-adresse.
    function erUgyldig() as Lang.Boolean {
        return normaliser(lesRa()) == null;
    }

    // Kort tekst for visning i meny på klokka (uten «https://»).
    function visningsnavn() as Lang.String {
        var u = hent();
        if (u.length() > 8 && u.find("https://") == 0) {
            var kort = u.substring(8, u.length());
            return kort != null ? kort : u;
        }
        return u;
    }

    function trim(s as Lang.String) as Lang.String {
        var tegn = s.toCharArray();
        var fra = 0;
        var til = tegn.size();
        while (fra < til && erBlank(tegn[fra])) {
            fra++;
        }
        while (til > fra && erBlank(tegn[til - 1])) {
            til--;
        }
        if (fra == 0 && til == tegn.size()) {
            return s;
        }
        if (fra >= til) {
            return "";
        }
        var ut = s.substring(fra, til);
        return ut != null ? ut : "";
    }

    function erBlank(c as Lang.Char) as Lang.Boolean {
        return c == ' ' || c == '\t' || c == '\n' || c == '\r';
    }
}
