# yt-seo-analyzer

Sistema en Node.js que, a partir de **una sola frase de búsqueda**, ejecuta el flujo completo de SEO para YouTube y genera un reporte listo para posicionar un video.

## Qué hace

1. Extrae sugerencias reales del autocompletado de YouTube.
2. Analiza los videos mejor posicionados (título, tags, vistas, likes y suscriptores).
3. Puntúa etiquetas por frecuencia, vistas, oportunidad para canales pequeños y bonus long-tail.
4. Devuelve un bloque de tags optimizado para el límite de 500 caracteres de YouTube.

## Instalación

```bash
npm install
cp .env.example .env
```

Edita `.env` y coloca tu `YOUTUBE_API_KEY` de [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).

## Uso

```bash
npm start
```

Abre la URL que imprime la terminal (`http://localhost:3000` o el siguiente puerto libre) y completa en el frontend:

- frase de búsqueda (`query`)
- `maxResults`
- `regionCode`
- `relevanceLanguage`

También existe un modo CLI opcional:

```bash
npm run cli -- "como hacer pan casero" --maxResults 20 --regionCode MX --relevanceLanguage es
```

## Salida

- Resumen visual en el frontend: top 15 etiquetas, sugerencias, títulos de la competencia y tags listos para copiar.
- Archivo JSON completo en `/output`.

## Cuota de API

Cada análisis consume aproximadamente:

- `search.list`: 100 unidades
- `videos.list`: 1 unidad
- `channels.list`: 1 unidad

La cuota diaria por defecto de YouTube Data API es 10,000 unidades.
