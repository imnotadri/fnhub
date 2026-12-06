# FN Hub

App personal de Adri (PWA) con la tienda diaria de Fortnite, el catálogo completo, drops, colección y noticias.
App no oficial: no está afiliada a Epic Games. Datos de [Fortnite-API](https://fortnite-api.com).

- `index.html`, `styles.css`, `app.js`: la app (sin dependencias ni claves).
- `sw.js`, `manifest.webmanifest`, `icons/`: instalación como app y modo sin conexión.
- `scripts/snapshot.mjs` + `.github/workflows/deploy.yml`: cada día tras la rotación guarda la tienda en `data/history/`, genera un catálogo ligero y publica en GitHub Pages.
