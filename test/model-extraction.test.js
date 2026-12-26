import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  detectChronograph,
  detectGender,
  extractWatchModel,
  resolveWatchContext,
} from '../src/utils/watchContext.js';

describe('extractWatchModel', () => {
  it('detecta el modelo de 4 dígitos en queries típicas de Curren', () => {
    assert.equal(extractWatchModel('reloj curren 8401'), '8401');
    assert.equal(extractWatchModel('Curren 8363'), '8363');
    assert.equal(extractWatchModel('curren m8442'), '8442');
    assert.equal(extractWatchModel('reloj curren m8395 original'), '8395');
    assert.equal(extractWatchModel('curren8291'), '8291');
    assert.equal(extractWatchModel('modelo 9112 dama'), '9112');
  });

  it('ignora años y queries sin modelo', () => {
    assert.equal(extractWatchModel('reloj curren hombre'), null);
    assert.equal(extractWatchModel('como hacer pan casero'), null);
    assert.equal(extractWatchModel('reloj 2024'), null);
    assert.equal(extractWatchModel(''), null);
  });
});

describe('resolveWatchContext', () => {
  it('detecta género, cronógrafo y color desde la query', () => {
    assert.equal(detectGender('reloj curren hombre'), 'hombre');
    assert.equal(detectGender('curren 9112 dama'), 'dama');
    assert.equal(detectGender('reloj curren mujer'), 'mujer');
    assert.equal(detectChronograph('cronógrafo curren 8363'), true);
    assert.equal(detectChronograph('reloj curren 8401'), false);
  });

  it('permite overrides de CLI para modelo, género y cronógrafo', () => {
    const context = resolveWatchContext('reloj curren hombre', {
      model: 'm9112',
      gender: 'mujer',
      chronograph: true,
      color: 'azul',
    });

    assert.equal(context.model, '9112');
    assert.equal(context.gender, 'mujer');
    assert.equal(context.chronograph, true);
    assert.equal(context.color, 'azul');
  });

  it('usa hombre por defecto cuando hay modelo Curren y la query no indica género', () => {
    const context = resolveWatchContext('reloj curren 8401');
    assert.equal(context.model, '8401');
    assert.equal(context.gender, 'hombre');
    assert.equal(context.brand, 'curren');
  });
});
