/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS test runner */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, overrides = {}) {
  const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../lib', file + '.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', source)(id => id in overrides ? overrides[id] : id === 'server-only' ? {} : id.startsWith('./') ? load(id.slice(2), overrides) : require(id), mod, mod.exports);
  return mod.exports;
}

const { publicationOrigins, normalizeTouch, originCsv } = load('publisher-origin-data');
const google = { source: 'google', medium: 'organic', evidence: 'referrer', referrer_host: 'www.google.com', landing_path: '/', captured_at: '2026-10-19T18:10:00Z' };
const row = (id, attribution) => ({ id_publicacion: id, id_perfil: 7, id_propiedad: id + 10, created_at: '2026-10-19T19:00:00Z', publisher: { nombre_completo: 'Persona de prueba', mail: 'persona@example.com' }, property: { calle: 'Calle de prueba', numero: '123', piso_dpto: null }, attribution });

test('Conserva las dos publicaciones de una persona y su origen guardado', () => {
  const snapshot = { status: 'known', reason: 'attributed', first_touch: google, last_touch: google };
  const result = publicationOrigins([row(2, snapshot), row(1, snapshot)]);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(r => r.publicationsByPerson), [2, 2]);
  assert.equal(result[0].first.label, 'Google · orgánico');
  assert.equal(result[0].last.referrerHost, 'www.google.com');
});

test('Una referencia posterior no reemplaza un primer ingreso desconocido', () => {
  const [result] = publicationOrigins([row(1, { status: 'known', first_touch: { source: 'unknown', evidence: 'no_signal' }, last_touch: google })]);
  assert.equal(result.first.known, false);
  assert.equal(result.first.label, 'Origen desconocido');
  assert.equal(result.last.known, true);
  assert.equal(result.known, true);
});

test('No transforma falta de consentimiento, datos históricos o ausencia de snapshot en tráfico directo', () => {
  for (const attribution of [null, { status: 'unknown', reason: 'before_tracking' }, { status: 'unknown', reason: 'consent_not_granted', first_touch: google }]) {
    const [result] = publicationOrigins([row(1, attribution)]);
    assert.equal(result.known, false);
    assert.equal(result.first.source, 'unknown');
    assert.match(result.reason, /anterior|consentimiento|evidencia/);
  }
  assert.equal(normalizeTouch({ source: 'google' }).known, false);
  assert.equal(normalizeTouch({ source: 'direct', evidence: 'no_signal' }).known, false);
});

test('Exporta las campañas de ambos ingresos y neutraliza fórmulas de planilla', () => {
  const rows = publicationOrigins([row(1, { status: 'known', first_touch: { ...google, campaign: 'Campaña A', campaign_id: '123' }, last_touch: { ...google, campaign: 'Campaña B' } })]);
  rows[0].name = ' =HYPERLINK("test")';
  const csv = originCsv(rows);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\' =HYPERLINK(""test"")"'));
  assert.ok(csv.includes('"Campaña A"'));
  assert.ok(csv.includes('"Campaña B"'));
  assert.ok(csv.includes('"123"'));
});

test('Pagina sin perder filas y falla sin mostrar totales parciales', async () => {
  for (const failSecondPage of [false, true]) {
    const offsets = [];
    const period = { start: '2026-10-01T00:00:00-03:00', end: '2026-11-01T03:00:00Z' };
    const db = { from: table => {
      assert.equal(table, 'Publicacion');
      let offset;
      const query = {
        select: columns => { assert.match(columns, /owner_publication_attribution/); return query; },
        gte: (key, value) => { assert.equal(key, 'created_at'); assert.equal(value, period.start); return query; },
        lt: (key, value) => { assert.equal(key, 'created_at'); assert.equal(value, period.end); return query; },
        order: () => query,
        range: start => { offset = start; offsets.push(start); return query; },
        abortSignal: async () => offset === 0 ? { data: Array.from({ length: 500 }, (_, i) => row(i + 1, null)), error: null } : failSecondPage ? { data: null, error: { message: 'connection failed' } } : { data: [row(501, null)], error: null },
      };
      return query;
    } };
    const { getPublisherOrigins } = load('publisher-origins', { './supabase': { metricsClient: () => db } });
    const result = await getPublisherOrigins(period);
    assert.deepEqual(offsets, [0, 500]);
    if (failSecondPage) { assert.equal(result.data, null); assert.ok(result.error); }
    else { assert.equal(result.data.length, 501); assert.equal(result.error, null); }
  }
});
