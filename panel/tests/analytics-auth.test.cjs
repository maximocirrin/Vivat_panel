/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS test runner */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../lib/analytics-auth.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} };
new Function('require', 'module', 'exports', source)(require, mod, mod.exports);
const { resolveAnalyticsAuth } = mod.exports;

const none = () => false;
const federation = {
  GCP_PROJECT_NUMBER: '123456789012',
  GCP_WORKLOAD_IDENTITY_POOL_ID: 'vercel',
  GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID: 'vercel',
  GCP_SERVICE_ACCOUNT_EMAIL: 'vivat-panel@vivat-123.iam.gserviceaccount.com',
};

test('without any credential it reports what is missing and never opens the default file', () => {
  const asked = [];
  const auth = resolveAnalyticsAuth({}, file => { asked.push(file); return false; }, '/var/task/google-credentials.json');
  assert.equal(auth.kind, 'missing');
  assert.match(auth.message, /GCP_|GOOGLE_ANALYTICS_CREDENTIALS_JSON/);
  assert.deepEqual(asked, ['/var/task/google-credentials.json']);
});

test('Vercel OIDC federation builds the workload identity audience and wins over a JSON key', () => {
  const auth = resolveAnalyticsAuth({ ...federation, GOOGLE_ANALYTICS_CREDENTIALS_JSON: '{"type":"service_account"}' }, none, 'x');
  assert.deepEqual(auth, {
    kind: 'federation',
    audience: '//iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/vercel/providers/vercel',
    serviceAccount: 'vivat-panel@vivat-123.iam.gserviceaccount.com',
  });
});

test('a partial federation setup names the missing variables', () => {
  const auth = resolveAnalyticsAuth({ GCP_PROJECT_NUMBER: '1', GCP_SERVICE_ACCOUNT_EMAIL: federation.GCP_SERVICE_ACCOUNT_EMAIL }, none, 'x');
  assert.equal(auth.kind, 'missing');
  assert.match(auth.message, /GCP_WORKLOAD_IDENTITY_POOL_ID, GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID/);
});

test('a project ID instead of the project number is rejected before calling Google', () => {
  const auth = resolveAnalyticsAuth({ ...federation, GCP_PROJECT_NUMBER: 'vivat-123' }, none, 'x');
  assert.equal(auth.kind, 'missing');
  assert.match(auth.message, /número del proyecto/);
});

test('a JSON key is parsed; invalid JSON is reported without echoing it', () => {
  assert.deepEqual(resolveAnalyticsAuth({ GOOGLE_ANALYTICS_CREDENTIALS_JSON: '{"client_email":"a@b"}' }, none, 'x'), { kind: 'json', credentials: { client_email: 'a@b' } });
  const bad = resolveAnalyticsAuth({ GOOGLE_ANALYTICS_CREDENTIALS_JSON: 'secreto-roto' }, none, 'x');
  assert.equal(bad.kind, 'missing');
  assert.doesNotMatch(bad.message, /secreto-roto/);
});

test('credential files are used only when they exist', () => {
  assert.deepEqual(resolveAnalyticsAuth({ GOOGLE_APPLICATION_CREDENTIALS: '/k.json' }, file => file === '/k.json', 'x'), { kind: 'file', path: '/k.json' });
  assert.equal(resolveAnalyticsAuth({ GOOGLE_APPLICATION_CREDENTIALS: '/k.json' }, none, 'x').kind, 'missing');
  assert.deepEqual(resolveAnalyticsAuth({}, file => file === 'local.json', 'local.json'), { kind: 'file', path: 'local.json' });
});
