export default function handler(req, res) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(`
        <!DOCTYPE html>
        <html lang="fr">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Paiement Réussi - AITHER</title>
            <style>
                body { background: #090a0d; color: white; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
                .box { background: #141418; padding: 40px 30px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.08); max-width: 400px; }
                .icon { font-size: 50px; margin-bottom: 20px; }
                h1 { color: #10b981; font-size: 24px; margin-bottom: 10px; }
                p { color: #9999a5; font-size: 14px; line-height: 1.6; margin-bottom: 25px; }
                a { display: inline-block; background: #7555e8; color: white; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-weight: bold; }
            </style>
        </head>
        <body>
            <div class="box">
                <div class="icon">✅</div>
                <h1>Paiement Réussi !</h1>
                <p>Merci ! Ton compte est en cours de mise à jour.</p>
                <a href="/">Retourner sur AITHER</a>
            </div>
            <script>setTimeout(() => { window.location.href = "/"; }, 3000);</script>
        </body>
        </html>
    `);
}