import pathlib, json, sys
p = pathlib.Path("landing.js")
t = p.read_text(encoding="utf-8")

pairs = [
 ("une formule PRO, ULTRA, PREMIUM ou STUDIO", "une formule PRO ou supérieure", 1),
 ("nécessitent PRO, ULTRA, PREMIUM ou STUDIO", "nécessitent une formule PRO ou supérieure", 1),
 ("a PRO, ULTRA, PREMIUM or STUDIO plan", "a PRO plan or higher", 1),
 ("require PRO, ULTRA, PREMIUM or STUDIO", "require a PRO plan or higher", 1),
 ("un plan PRO, ULTRA, PREMIUM o STUDIO", "un plan PRO o superior", 1),
 ("requieren PRO, ULTRA, PREMIUM o STUDIO", "requieren un plan PRO o superior", 1),
 ("um plano PRO, ULTRA, PREMIUM ou STUDIO", "um plano PRO ou superior", 1),
 ("exigem PRO, ULTRA, PREMIUM ou STUDIO", "exigem um plano PRO ou superior", 1),
 ("yon plan PRO, ULTRA, PREMIUM oswa STUDIO", "yon plan PRO ou sipéryè", 1),
 ("mande PRO, ULTRA, PREMIUM oswa STUDIO", "mande yon plan PRO ou sipéryè", 1),
 ("PRO, ULTRA, PREMIUM oder STUDIO erforderlich", "ein PRO-Abo oder höher erforderlich", 1),
 ("un piano PRO, ULTRA, PREMIUM o STUDIO", "un piano PRO o superiore", 1),
 ("richiedono PRO, ULTRA, PREMIUM o STUDIO", "richiedono un piano PRO o superiore", 1),
 ("需要 PRO、ULTRA、PREMIUM 或 STUDIO 套餐", "需要 PRO 或更高级别的套餐", 2),
]
for old, new, attendu in pairs:
    n = t.count(old)
    print(n, "x", old[:55])
    if n != attendu:
        sys.exit("ABANDON : compte inattendu, rien n'a été écrit.")
    t = t.replace(old, new)

nouvelles = [
 ["POUR CRÉER","TO CREATE","PARA CREAR","PARA CRIAR","POU KREYE","ZUM ERSTELLEN","PER CREARE","用于创作"],
 ["PRO / ULTRA","PRO / ULTRA","PRO / ULTRA","PRO / ULTRA","PRO / ULTRA","PRO / ULTRA","PRO / ULTRA","PRO / ULTRA"],
 ["Découvrez la vidéo IA avec son et créez régulièrement.","Discover AI video with sound and create regularly.","Descubre el video con IA y sonido y crea con regularidad.","Descubra o vídeo com IA e som e crie regularmente.","Dekouvri videyo IA ak son epi kreye regilyèman.","Entdecken Sie KI-Video mit Ton und erstellen Sie regelmäßig.","Scopri il video IA con audio e crea regolarmente.","体验带声音的 AI 视频，定期创作。"],
 ["3 À 5 $ / MOIS","$3 TO $5 / MONTH","DE 3 A 5 $ / MES","DE 3 A 5 $ / MÊS","3 A 5 $ / MWA","3 BIS 5 $ / MONAT","DA 3 A 5 $ / MESE","每月 3 至 5 美元"],
 ["3 à 5 crédits vidéo par mois, recherche Web, pièces jointes et génération d'images selon la formule.","3 to 5 video credits per month, web search, attachments and image generation depending on the plan.","De 3 a 5 créditos de video al mes, búsqueda web, archivos adjuntos y generación de imágenes según el plan.","3 a 5 créditos de vídeo por mês, pesquisa na web, anexos e geração de imagens conforme o plano.","3 a 5 kredi videyo pa mwa, rechèch sou entènèt, pyès jwent ak jenerasyon imaj selon plan an.","3 bis 5 Video-Credits pro Monat, Websuche, Anhänge und Bildgenerierung je nach Abo.","Da 3 a 5 crediti video al mese, ricerca web, allegati e generazione di immagini a seconda del piano.","每月 3 至 5 个视频积分，根据套餐提供网络搜索、附件和图像生成。"],
 ["PREMIUM POPULAIRE","POPULAR PREMIUM","PREMIUM POPULAR","PREMIUM POPULAR","PREMIUM POPILÈ","BELIEBT: PREMIUM","PREMIUM POPOLARE","PREMIUM 热门"],
 ["PREMIUM / STUDIO","PREMIUM / STUDIO","PREMIUM / STUDIO","PREMIUM / STUDIO","PREMIUM / STUDIO","PREMIUM / STUDIO","PREMIUM / STUDIO","PREMIUM / STUDIO"],
 ["Le meilleur rapport prix / vidéos, jusqu'aux créateurs intensifs.","The best price-to-video ratio, up to intensive creators.","La mejor relación precio / videos, hasta los creadores intensivos.","A melhor relação preço / vídeos, até os criadores intensivos.","Pi bon rapò pri / videyo, jiska kreyatè entansif yo.","Das beste Preis-Video-Verhältnis, bis hin zu intensiven Creatorn.","Il miglior rapporto prezzo / video, fino ai creatori intensivi.","最佳价格与视频比例，适合高强度创作者。"],
 ["10 À 20 $ / MOIS","$10 TO $20 / MONTH","DE 10 A 20 $ / MES","DE 10 A 20 $ / MÊS","10 A 20 $ / MWA","10 BIS 20 $ / MONAT","DA 10 A 20 $ / MESE","每月 10 至 20 美元"],
 ["12 à 30 crédits vidéo par mois, limites maximales et support prioritaire.","12 to 30 video credits per month, maximum limits and priority support.","De 12 a 30 créditos de video al mes, límites máximos y soporte prioritario.","12 a 30 créditos de vídeo por mês, limites máximos e suporte prioritário.","12 a 30 kredi videyo pa mwa, limit maksimòm ak sipò priyoritè.","12 bis 30 Video-Credits pro Monat, maximale Limits und vorrangiger Support.","Da 12 a 30 crediti video al mese, limiti massimi e supporto prioritario.","每月 12 至 30 个视频积分，最高限额和优先支持。"],
]

i = t.index("[", t.index("const rows"))
rows, consumed = json.JSONDecoder().raw_decode(t[i:])
cles = {row[0] for row in rows}
for row in nouvelles:
    if row[0] in cles:
        sys.exit("ABANDON : phrase déjà présente : " + row[0])
fin = i + consumed - 1
ajout = "," + ",".join(json.dumps(r, ensure_ascii=False) for r in nouvelles)
t = t[:fin] + ajout + t[fin:]
p.write_text(t, encoding="utf-8")
print("OK :", len(rows), "->", len(rows) + len(nouvelles), "phrases")
