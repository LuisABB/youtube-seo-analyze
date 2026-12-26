import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeSeo } from '../src/utils/analyzer.js';
import { buildWinningTagTemplate } from '../src/utils/tagTemplate.js';
import { resolveWatchContext } from '../src/utils/watchContext.js';

describe('winning tag template', () => {
  it('genera las variantes de modelo, compra, marca y género para un Curren de hombre', () => {
    const tags = buildWinningTagTemplate(resolveWatchContext('reloj curren 8401'));

    for (const expected of [
      'curren 8401',
      'curren m8401',
      'curren8401',
      'reloj curren 8401',
      'reloj curren 8401 original',
      'curren modelo 8401',
      'modelo 8401',
      'curren m8401 watch',
      'manual curren 8401',
      'como funciona curren 8401',
      'comprar curren 8401',
      'unboxing curren 8401',
      'opinion curren 8401',
      'analisis curren 8401',
      'video curren 8401',
      'ver curren 8401',
      'reloj curren hombre',
      'reloj hombre curren',
      'curren hombre',
      'relojes curren mexico',
      'curren mexico',
      'relojes curren',
    ]) {
      assert.ok(tags.includes(expected), `faltó la etiqueta ${expected}`);
    }

    assert.equal(tags.includes('cronografo curren 8401'), false);
  });

  it('adapta género, cronógrafo y color cuando corresponden', () => {
    const women = buildWinningTagTemplate(
      resolveWatchContext('curren 9112', { gender: 'dama', color: 'azul' })
    );
    assert.ok(women.includes('reloj curren dama'));
    assert.ok(women.includes('curren mujer'));
    assert.ok(women.includes('curren azul reloj'));
    assert.equal(women.includes('curren hombre'), false);

    const chrono = buildWinningTagTemplate(
      resolveWatchContext('cronografo curren 8363')
    );
    assert.ok(chrono.includes('cronografo curren 8363'));
    assert.ok(chrono.includes('reloj cronografo 8363'));
  });
});

describe('template blending', () => {
  it('prioriza la plantilla ganadora y luego mezcla tags scrapeados limpios', () => {
    const analysis = analyzeSeo({
      query: 'reloj curren 8401',
      suggestions: ['reloj curren 8401 precio', 'curren 8442'],
      videos: [
        {
          videoId: 'win1',
          title: 'Curren 8401 unboxing',
          tags: ['reloj de vestir hombre', 'curren 8355', 'mathiventasonline', 'correa de acero'],
          viewCount: 25000,
          channelTitle: 'MathiVentasOnline',
          subscriberCount: 1200,
        },
        {
          videoId: 'win2',
          title: 'Review Curren 8401',
          tags: ['reloj de vestir hombre', 'caja original curren'],
          viewCount: 9000,
          channelTitle: 'Reviews MX',
          subscriberCount: 400,
        },
      ],
    });

    assert.equal(analysis.watchContext.model, '8401');
    assert.ok(analysis.templateTags.includes('curren m8401'));
    assert.equal(analysis.recommendedTags[0], 'curren 8401');
    assert.ok(analysis.recommendedTags.includes('curren m8401'));
    assert.ok(analysis.recommendedTags.includes('relojes curren mexico'));
    assert.ok(analysis.recommendedTags.includes('reloj de vestir hombre'));
    assert.equal(analysis.recommendedTags.includes('curren 8355'), false);
    assert.equal(analysis.recommendedTags.includes('curren 8442'), false);
    assert.equal(analysis.recommendedTags.includes('mathiventasonline'), false);
  });

  it('conserva el flujo original cuando la query no tiene modelo de reloj', () => {
    const analysis = analyzeSeo({
      query: 'como hacer pan casero',
      suggestions: ['como hacer pan casero fácil', 'pan'],
      videos: [
        {
          videoId: 'pan1',
          title: 'Pan casero',
          tags: ['pan casero', 'receta de pan'],
          viewCount: 5000,
          channelTitle: 'Cocina Facil',
          subscriberCount: 200,
        },
      ],
    });

    assert.equal(analysis.watchContext.model, null);
    assert.deepEqual(analysis.templateTags, []);
    assert.equal(analysis.recommendedTags[0], 'como hacer pan casero');
    assert.ok(analysis.recommendedTags.includes('pan casero'));
    assert.ok(analysis.recommendedTagsBlock.length <= 500);
  });
});
