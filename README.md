# yt-seo-analyzer

Sistema en Node.js que, a partir de **una sola frase de búsqueda**, ejecuta el flujo completo de SEO para YouTube y genera un reporte listo para posicionar un video.

## Qué hace

1. Extrae sugerencias reales del autocompletado de YouTube.
2. Analiza los videos mejor posicionados (título, tags, vistas, likes y suscriptores).
3. Puntúa etiquetas por frecuencia, vistas, oportunidad para canales pequeños y bonus long-tail.
4. Detecta el modelo de reloj en la query (por ejemplo `8401` o `m8401`) y genera la plantilla de etiquetas ganadoras de Relojes Curren México.
5. Filtra ruido de competencia: modelos ajenos, nombres de canal, duplicados, artefactos de encoding y términos irrelevantes.
6. Devuelve un bloque de tags optimizado para el límite de 500 caracteres de YouTube.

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

Para análisis de relojes Curren, el modelo se detecta solo. Si hace falta, puedes forzarlo:

```bash
npm run cli -- "reloj curren 8401" --regionCode MX --relevanceLanguage es
npm run cli -- "reloj curren hombre" --model 8401 --gender hombre --chronograph
npm run cli -- "curren 9112" --gender dama --color azul
```

Overrides disponibles:

- `--model 8401` (acepta también `m8401`)
- `--gender hombre|mujer|dama`
- `--chronograph` / `--no-chronograph`
- `--color azul`

Si la query trae un modelo Curren y no indica género, se asume `hombre`. Para modelos de dama como el 9112, incluye `dama`/`mujer` en la búsqueda o usa `--gender`.

## Plantilla ganadora y limpieza de tags

Cuando hay un modelo, el bloque recomendado empieza por las etiquetas que mejor funcionaron en el canal:

- variantes del código: `curren 8401`, `curren m8401`, `curren8401`, `reloj curren 8401 original`
- intención de compra e investigación: `manual`, `como funciona`, `comprar`, `unboxing`, `opinion`, `analisis`
- marca y locale: `relojes curren mexico`, `curren mexico`, `relojes curren`
- género y, si aplica, cronógrafo o color

Después se mezclan las etiquetas scrapeadas con mejor score, ya limpias. El filtro descarta:

- cualquier código de 4 dígitos distinto al modelo objetivo (`8355` en un análisis de `8401`)
- nombres de canal de la competencia presentes en los videos recuperados
- duplicados por mayúsculas o acentos (`CURREN 8363` / `curren 8363`, `análisis` / `analisis`)
- artefactos de encoding como `u0026`
- stop-words y términos irrelevantes configurables en `config/tag-filters.json` (`aliexpress`, `smartwatch`, marketplaces, etc.)

Las queries sin modelo de reloj siguen el flujo original: query, sugerencias long-tail y tags puntuados.

## Salida

- Resumen visual en el frontend: top 15 etiquetas, sugerencias, títulos de la competencia y tags listos para copiar.
- El bloque copiable informa el conteo exacto `X / 500`.
- Archivo JSON completo en `/output`, incluyendo `watchContext`, `templateTags`, `recommendedTagsBlock` y `recommendedTagsCharCount`.

## Tests

```bash
npm test
```

Cubren extracción de modelo, filtrado de ruido, deduplicación, mezcla con la plantilla ganadora y el límite de 500 caracteres.

## Cuota de API

Cada análisis consume aproximadamente:

- `search.list`: 100 unidades
- `videos.list`: 1 unidad
- `channels.list`: 1 unidad

La cuota diaria por defecto de YouTube Data API es 10,000 unidades.
