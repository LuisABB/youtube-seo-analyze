import { normalizeTag } from './normalize.js';

/**
 * Plantilla de etiquetas ganadoras de Relojes Curren México,
 * extraída de los videos con mejor rendimiento del canal.
 *
 * @param {{
 *   brand?: string | null,
 *   model?: string | null,
 *   gender?: string | null,
 *   chronograph?: boolean,
 *   color?: string | null,
 * }} context
 * @returns {string[]}
 */
export function buildWinningTagTemplate(context = {}) {
  const model = context.model ? String(context.model).trim() : '';
  if (!model) return [];

  const tags = [];
  const push = (value) => {
    const tag = normalizeTag(value);
    if (tag) tags.push(tag);
  };

  // Variantes exactas del código de modelo (incluye el prefijo M de fábrica).
  push(`curren ${model}`);
  push(`curren m${model}`);
  push(`curren${model}`);
  push(`reloj curren ${model}`);
  push(`reloj curren ${model} original`);
  push(`curren modelo ${model}`);
  push(`modelo ${model}`);
  push(`curren m${model} watch`);

  // Marca y locale.
  push('relojes curren mexico');
  push('curren mexico');
  push('relojes curren');

  // Consultas de investigación y compra.
  push(`manual curren ${model}`);
  push(`como funciona curren ${model}`);
  push(`comprar curren ${model}`);
  push(`unboxing curren ${model}`);
  push(`opinion curren ${model}`);
  push(`analisis curren ${model}`);
  push(`video curren ${model}`);
  push(`ver curren ${model}`);

  if (context.chronograph) {
    push(`cronografo curren ${model}`);
    push(`reloj cronografo ${model}`);
  }

  for (const genderTag of genderTags(context.gender)) {
    push(genderTag);
  }

  if (context.color) {
    push(`curren ${context.color} reloj`);
    push(`reloj curren ${context.color}`);
  }

  return uniquePreserveOrder(tags);
}

function genderTags(gender) {
  if (gender === 'dama') {
    return [
      'reloj curren dama',
      'reloj dama curren',
      'curren dama',
      'reloj curren mujer',
      'curren mujer',
    ];
  }

  if (gender === 'mujer') {
    return [
      'reloj curren mujer',
      'reloj mujer curren',
      'curren mujer',
      'reloj curren dama',
      'curren dama',
    ];
  }

  if (gender === 'hombre') {
    return ['reloj curren hombre', 'reloj hombre curren', 'curren hombre'];
  }

  return [];
}

function uniquePreserveOrder(tags) {
  const seen = new Set();
  const unique = [];

  for (const tag of tags) {
    if (seen.has(tag)) continue;
    seen.add(tag);
    unique.push(tag);
  }

  return unique;
}
