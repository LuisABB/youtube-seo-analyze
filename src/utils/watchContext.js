import { stripAccents } from './normalize.js';

const YEAR_RE = /^(19|20)\d{2}$/;
const MODEL_RE = /^\d{4}$/;

const GENDER_ALIASES = {
  hombre: 'hombre',
  hombres: 'hombre',
  caballero: 'hombre',
  caballeros: 'hombre',
  men: 'hombre',
  man: 'hombre',
  male: 'hombre',
  mujer: 'mujer',
  mujeres: 'mujer',
  women: 'mujer',
  woman: 'mujer',
  female: 'mujer',
  dama: 'dama',
  damas: 'dama',
};

const COLOR_WORDS = [
  'azul',
  'negro',
  'negra',
  'plateado',
  'plata',
  'dorado',
  'oro',
  'rojo',
  'verde',
  'blanco',
  'blanca',
  'cafe',
  'marron',
  'gris',
  'rosa',
  'naranja',
];

/**
 * Extrae un código de modelo de 4 dígitos desde la query.
 * Prioriza variantes de fábrica (`m8401`) y menciones junto a Curren/modelo.
 *
 * @param {string} query
 * @returns {string | null}
 */
export function extractWatchModel(query) {
  const text = fold(query);
  if (!text) return null;

  const patterns = [
    /\bcurren\s*m\s*(\d{4})\b/,
    /\bm(\d{4})\b/,
    /\bcurren\s*(\d{4})\b/,
    /\bmodelo\s*(\d{4})\b/,
    /\breloj(?:es)?\s+(?:curren\s+)?(?:m\s*)?(\d{4})\b/,
    /\b(\d{4})\b/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    const model = match?.[1];
    if (isWatchModel(model)) return model;
  }

  return null;
}

export function detectGender(query) {
  const text = fold(query);
  if (!text) return null;

  if (/\b(dama|damas)\b/.test(text)) return 'dama';
  if (/\b(mujer|mujeres|women|woman|female)\b/.test(text)) return 'mujer';
  if (/\b(hombre|hombres|caballero|caballeros|men|male)\b/.test(text)) return 'hombre';
  return null;
}

export function detectChronograph(query) {
  return /\b(cronografo|chronograph|chrono)\b/.test(fold(query));
}

export function detectColor(query) {
  const text = fold(query);
  for (const color of COLOR_WORDS) {
    if (new RegExp(`\\b${color}\\b`).test(text)) {
      return canonicalizeColor(color);
    }
  }
  return null;
}

export function detectBrand(query) {
  return /\bcurren\b/.test(fold(query)) ? 'curren' : null;
}

/**
 * Combina detección automática con overrides opcionales de CLI/API.
 *
 * @param {string} query
 * @param {{
 *   model?: string | number | null,
 *   gender?: string | null,
 *   chronograph?: boolean | string | null,
 *   color?: string | null,
 * }} [options]
 */
export function resolveWatchContext(query, options = {}) {
  const detectedModel = extractWatchModel(query);
  const overrideModel = normalizeModel(options.model);
  const model = overrideModel || detectedModel;

  const detectedGender = detectGender(query);
  const overrideGender = normalizeGender(options.gender);
  const brand = detectBrand(query) || (model ? 'curren' : null);

  let gender = overrideGender || detectedGender;
  if (!gender && brand === 'curren' && model) {
    // El canal publica sobre todo modelos de hombre; los de dama se indican en query o CLI.
    gender = 'hombre';
  }

  const chronographOverride = parseOptionalBoolean(options.chronograph);
  const chronograph =
    chronographOverride == null ? detectChronograph(query) : chronographOverride;

  const color = canonicalizeColor(options.color) || detectColor(query);

  return {
    brand,
    model,
    gender,
    chronograph,
    color,
    detected: {
      model: detectedModel,
      gender: detectedGender,
      chronograph: detectChronograph(query),
      color: detectColor(query),
    },
    overrides: {
      model: overrideModel,
      gender: overrideGender,
      chronograph: chronographOverride,
      color: canonicalizeColor(options.color),
    },
  };
}

export function normalizeModel(value) {
  if (value == null || value === '') return null;
  const digits = String(value).trim().toLowerCase().replace(/^m/, '');
  return isWatchModel(digits) ? digits : null;
}

export function normalizeGender(value) {
  if (value == null || value === '') return null;
  const key = fold(value);
  return GENDER_ALIASES[key] || null;
}

export function isWatchModel(value) {
  return MODEL_RE.test(String(value || '')) && !YEAR_RE.test(String(value || ''));
}

export function extractFourDigitCodes(value) {
  const text = fold(value);
  const codes = [];
  const matches = text.matchAll(/\b(?:m)?(\d{4})\b/g);

  for (const match of matches) {
    if (isWatchModel(match[1])) codes.push(match[1]);
  }

  return [...new Set(codes)];
}

function parseOptionalBoolean(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'boolean') return value;

  const normalized = fold(value);
  if (['1', 'true', 'yes', 'si', 'sí', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return null;
}

function canonicalizeColor(value) {
  const color = fold(value);
  if (!color) return null;
  if (color === 'negra') return 'negro';
  if (color === 'blanca') return 'blanco';
  if (color === 'plata') return 'plateado';
  if (color === 'oro') return 'dorado';
  if (color === 'marron') return 'cafe';
  return COLOR_WORDS.includes(color) ? color : color;
}

function fold(value) {
  return stripAccents(String(value ?? ''))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
