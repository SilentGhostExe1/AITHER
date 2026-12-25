import pathlib, sys

# ---------- landing.html ----------
p = pathlib.Path("landing.html")
t = p.read_text(encoding="utf-8")

old_card = '<article class="plan-card plan-highlight reveal"><span class="plan-label">POUR ALLER PLUS LOIN</span><h3>PRO / ULTRA / PREMIUM / STUDIO</h3><p>Accédez aux modèles avancés et aux fonctions correspondantes.</p><div class="plan-rule"></div><b>ONE+ · OMNI V1 · OMNI V1.LITE</b><small>Fichiers, analyse multimodale, recherche Web, images ou vidéos selon le modèle.</small><a class="text-link" href="/app">Voir les offres dans AITHER <span>↗</span></a></article>'

new_cards = (
 '<article class="plan-card reveal"><span class="plan-label">POUR CRÉER</span><h3>PRO / ULTRA</h3>'
 '<p>Découvrez la vidéo IA avec son et créez régulièrement.</p><div class="plan-rule"></div>'
 '<b>3 À 5 $ / MOIS</b><small>3 à 5 crédits vidéo par mois, recherche Web, pièces jointes et génération d\'images selon la formule.</small>'
 '<a class="text-link" href="/app">Voir les offres dans AITHER <span>↗</span></a></article>\n'
 '          <article class="plan-card plan-highlight reveal"><span class="plan-badge">PREMIUM POPULAIRE</span><span class="plan-label">POUR ALLER PLUS LOIN</span><h3>PREMIUM / STUDIO</h3>'
 '<p>Le meilleur rapport prix / vidéos, jusqu\'aux créateurs intensifs.</p><div class="plan-rule"></div>'
 '<b>10 À 20 $ / MOIS</b><small>12 à 30 crédits vidéo par mois, limites maximales et support prioritaire.</small>'
 '<a class="text-link" href="/app">Voir les offres dans AITHER <span>↗</span></a></article>'
)

pairs = [
    (old_card, new_cards),
    ("nécessitent une formule PRO, ULTRA, PREMIUM ou STUDIO.", "nécessitent une formule PRO ou supérieure."),
    ("nécessitent PRO, ULTRA, PREMIUM ou STUDIO", "nécessitent une formule PRO ou supérieure"),
]
for old, new in pairs:
    n = t.count(old)
    print("landing.html :", n, "x", old[:60])
    if n != 1:
        sys.exit("ABANDON : remplacement introuvable ou ambigu, rien n'a été écrit.")
    t = t.replace(old, new)
p.write_text(t, encoding="utf-8")

# ---------- landing.css ----------
p = pathlib.Path("landing.css")
t = p.read_text(encoding="utf-8")
old_grid = ".plan-grid{display:grid;grid-template-columns:1fr 1fr;"
print("landing.css :", t.count(old_grid), "x grille 2 colonnes")
if t.count(old_grid) != 1:
    sys.exit("ABANDON : grille introuvable.")
t = t.replace(old_grid, ".plan-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));")
if ".plan-badge" not in t:
    t += """

/* Badge populaire sur la carte PREMIUM / STUDIO */
.plan-card { position:relative; }
.plan-badge {
  position:absolute; top:18px; right:18px;
  font-size:8px; letter-spacing:.14em; font-weight:600;
  color:#0c0d12; background:#aaa3ff;
  padding:5px 9px; border-radius:999px;
}
"""
    print("landing.css : badge ajouté")
p.write_text(t, encoding="utf-8")
print("OK")
