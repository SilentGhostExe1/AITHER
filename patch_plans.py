import pathlib, sys

def remplace(path, pairs):
    p = pathlib.Path(path)
    t = p.read_text(encoding="utf-8")
    for old, new, attendu in pairs:
        n = t.count(old)
        print(path, n, "x", old[:60])
        if n != attendu:
            sys.exit("ABANDON : compte inattendu dans " + path)
        t = t.replace(old, new)
    p.write_text(t, encoding="utf-8")

remplace("api/chat.js", [
 ("un abonnement PRO ou ULTRA", "un abonnement PRO ou supérieur", 4),
])

remplace("models.js", [
 ('notify(model.name + " nécessite un abonnement PRO ou ULTRA.")',
  'notify(model.name + " nécessite un abonnement " + (model.minPlan || "PRO") + " ou supérieur.")', 1),
])

remplace("settings.js", [
 ("un abonnement PRO ou ULTRA", "un abonnement PRO ou supérieur", 3),
 ("a PRO or ULTRA subscription", "a PRO subscription or higher", 3),
 ("una suscripción PRO o ULTRA", "una suscripción PRO o superior", 3),
 ("uma assinatura PRO ou ULTRA", "uma assinatura PRO ou superior", 3),
 ("yon abònman PRO oswa ULTRA", "yon abònman PRO ou sipéryè", 3),
 ("ein PRO- oder ULTRA-Abo", "ein PRO-Abo oder höher", 3),
 ("un abbonamento PRO o ULTRA", "un abbonamento PRO o superiore", 3),
 ("PRO 或 ULTRA 订阅", "PRO 或更高级别的订阅", 3),
])
print("OK, tout est corrigé")
