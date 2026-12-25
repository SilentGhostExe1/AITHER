import pathlib, sys
def remplace(path, pairs):
    p = pathlib.Path(path)
    t = p.read_text(encoding="utf-8")
    for old, new in pairs:
        n = t.count(old)
        print(path, n, "x", old[:60])
        if n != 1:
            sys.exit("ABANDON : compte inattendu dans " + path)
        t = t.replace(old, new)
    p.write_text(t, encoding="utf-8")

remplace("help.html", [
 ("<strong>PRO et ULTRA :</strong>", "<strong>PRO, ULTRA, PREMIUM et STUDIO :</strong>"),
 ("est réservée aux formules PRO et ULTRA.", "est réservée aux formules PRO ou supérieures."),
])
remplace("terms.html", [
 ("AITHER propose les formules FREE, PRO et ULTRA.", "AITHER propose les formules FREE, PRO, ULTRA, PREMIUM et STUDIO."),
 ("Les formules PRO et ULTRA débloquent", "Les formules payantes débloquent"),
])
print("OK")
