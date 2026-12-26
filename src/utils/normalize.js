/**
 * Normalización compartida para etiquetas de YouTube:
 * minúsculas, espacios, artefactos de encoding y clave sin acentos.
 */

export function stripAccents(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Repara artefactos habituales de encoding (`u0026`, `\u0026`, `&amp;`)
 * que desperdician el presupuesto de 500 caracteres de YouTube.
 */
export function decodeEncodingArtifacts(value) {
  let text = String(value ?? '');

  text = text.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
    String.fromCharCode(Number.parseInt(hex, 16))
  );

  text = text.replace(/\bu0026\b/gi, '&');
  text = text.replace(/\bu00([0-9a-fA-F]{2})\b/gi, (_, hex) =>
    String.fromCharCode(Number.parseInt(hex, 16))
  );

  return text
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

export function hasEncodingArtifact(value) {
  const raw = String(value ?? '');
  return /\\u[0-9a-fA-F]{4}/.test(raw) || /\bu00(?:26|[0-9a-fA-F]{2})\b/i.test(raw);
}

export function normalizeTag(value) {
  return decodeEncodingArtifacts(value)
    .replace(/^#+/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function dedupeKey(value) {
  return stripAccents(normalizeTag(value)).replace(/\s+/g, ' ').trim();
}

export function compactKey(value) {
  return dedupeKey(value).replace(/[^a-z0-9]+/g, '');
}

export function hasAlphanumeric(value) {
  return /[a-z0-9]/i.test(stripAccents(String(value ?? '')));
}
