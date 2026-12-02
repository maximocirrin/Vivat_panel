/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS test runner */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file) {
  const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../lib', file + '.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', source)(id => id.startsWith('./') ? load(id.slice(2)) : require(id), mod, mod.exports);
  return mod.exports;
}
const { calculateAudience } = load('audience-data');
const { getPeriod } = load('period');
const period = getPeriod('2026-10-01', '2026-10-02');
const now = Date.parse('2026-10-03T03:00:00Z');
const account = (id, user, date, deleted = null) => ({ id_perfil: id, user_id: user, created_at: date, fecha_baja: deleted });
const view = (id, pub, token, date, profile = null) => ({ id_registro_visualizacion: id, id_publicacion: pub, visitor_token: token, id_perfil: profile, created_at: date, publication: { property: { calle: 'Calle de prueba', numero: String(pub) } } });
const profiles = [
  account(1, 'account-a', '2026-09-20T12:00:00Z'),
  account(2, 'account-b', '2026-10-01T13:00:00Z'),
  account(3, 'account-b', '2026-10-01T14:00:00Z'),
  account(4, 'account-c', '2026-10-02T02:00:00Z', '2026-10-02T20:00:00Z'),
  account(5, null, '2026-10-01T15:00:00Z'),
  account(6, 'account-future', '2026-10-04T12:00:00Z'),
];

test('Cuenta cuentas únicas, altas y bajas al cierre sin sumar perfiles duplicados', () => {
  const result = calculateAudience(period, profiles, [], [], now);
  assert.equal(result.registeredAccounts, 2);
  assert.equal(result.newAccounts, 2);
  assert.deepEqual(result.daily.map(d => [d.day, d.newAccounts, d.registeredAccounts]), [['2026-10-01', 2, 3], ['2026-10-02', 0, 2]]);
  assert.equal(result.daily.reduce((n, d) => n + d.newAccounts, 0), result.newAccounts);
});

test('Deduplica navegadores en todo el período y mantiene las vistas por publicación', () => {
  const views = [
    view(1, 10, 'browser-a', '2026-10-01T12:00:00Z', 1),
    view(2, 10, 'browser-a', '2026-10-02T13:00:00Z', 1),
    view(3, 20, 'browser-a', '2026-10-02T14:00:00Z'),
    view(4, 20, 'browser-b', '2026-10-02T15:00:00Z'),
    view(5, 20, null, '2026-10-02T16:00:00Z', 2),
    view(6, 20, 'outside', '2026-10-03T03:00:00Z'),
  ];
  const result = calculateAudience(period, profiles, views, [], now);
  assert.equal(result.propertyViews, 5);
  assert.equal(result.browsers, 2);
  assert.equal(result.viewsWithBrowser, 4);
  assert.equal(result.identifiedViewers, 2);
  assert.equal(result.publicationsViewed, 2);
  assert.deepEqual(result.topProperties.map(p => [p.publicationId, p.views, p.browsers]), [[20, 3, 2], [10, 2, 1]]);
  assert.equal(result.daily.reduce((n, d) => n + d.propertyViews, 0), result.propertyViews);
  assert.ok(result.daily.reduce((n, d) => n + d.browsers, 0) > result.browsers);
  assert.equal(JSON.stringify(result).includes('browser-a'), false);
  assert.equal(JSON.stringify(result).includes('account-a'), false);
});

test('No atribuye a un período pasado una visita posterior y reconcilia las categorías con las cuentas', () => {
  const signal = (source, date) => ({ source, medium: 'organic', evidence: 'referrer', captured_at: date });
  const acquisitions = [
    { user_id: 'account-a', first_touch: signal('google', '2026-09-20T12:00:00Z'), last_touch: signal('bing', '2026-10-04T12:00:00Z') },
    { user_id: 'account-b', first_touch: { source: 'unknown', evidence: 'no_signal', captured_at: '2026-10-01T13:00:00Z' }, last_touch: signal('google', '2026-10-02T13:00:00Z') },
  ];
  const result = calculateAudience(period, profiles, [], acquisitions, now);
  assert.equal(result.accountsWithOrigin, 2);
  assert.deepEqual(result.lastOrigins, [{ name: 'Google · orgánico', accounts: 2 }]);
  assert.equal(result.firstOrigins.reduce((n, o) => n + o.accounts, 0), result.registeredAccounts);
  assert.equal(result.lastOrigins.reduce((n, o) => n + o.accounts, 0), result.registeredAccounts);
});

test('No incluye días futuros ni convierte un fallo de fuente en muestras o identidades', () => {
  const result = calculateAudience(getPeriod('2026-10-01', '2026-10-20'), [], [], [], Date.parse('2026-10-02T02:00:00Z'));
  assert.deepEqual(result.daily.map(d => d.day), ['2026-10-01']);
  assert.equal(result.propertyViews, 0);
  assert.equal(result.browsers, 0);
  assert.equal(result.registeredAccounts, 0);
});
