import 'server-only';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { BetaAnalyticsDataClient } from '@google-analytics/data';
import { IdentityPoolClient } from 'google-auth-library';
import { getVercelOidcToken } from '@vercel/oidc';
import { resolveAnalyticsAuth, type AnalyticsAuth } from './analytics-auth';
import type { Period } from './period';

const ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

function createClient(auth: Exclude<AnalyticsAuth, { kind: 'missing' }>) {
  if (auth.kind === 'json') return new BetaAnalyticsDataClient({ credentials: auth.credentials, fallback: true });
  if (auth.kind === 'file') return new BetaAnalyticsDataClient({ keyFilename: auth.path, fallback: true });
  // Vercel firma un token OIDC por solicitud; Google lo canjea por un acceso temporal de la cuenta de servicio.
  // La Data API rechaza el alcance por defecto (cloud-platform): pedir solo lectura de Analytics.
  const authClient = new IdentityPoolClient({
    type: 'external_account',
    audience: auth.audience,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${auth.serviceAccount}:generateAccessToken`,
    subject_token_supplier: { getSubjectToken: () => getVercelOidcToken() },
    scopes: [ANALYTICS_SCOPE],
  });
  return new BetaAnalyticsDataClient({ authClient, fallback: true });
}

export async function getAnalyticsMetrics(period: Period) {
  const propertyId = process.env.GA_PROPERTY_ID || process.env.NEXT_PUBLIC_GA_PROPERTY_ID;
  if (!propertyId) return { data: null, error: 'Falta configurar la propiedad de Google Analytics.' };
  const auth = resolveAnalyticsAuth(process.env, existsSync, path.join(process.cwd(), 'google-credentials.json'));
  if (auth.kind === 'missing') return { data: null, error: auth.message };
  try {
    const client = createClient(auth);
    const base = { property: 'properties/' + propertyId, dateRanges: [{ startDate: period.from, endDate: period.to }] };
    const event = process.env.GA_APPLICATION_EVENT;
    const [report, clicks] = await Promise.all([
      client.runReport({ ...base, metrics: ['sessions', 'activeUsers', 'screenPageViews', 'engagementRate'].map(name => ({ name })) }, { timeout: 15000 }),
      event ? client.runReport({ ...base, metrics: [{ name: 'eventCount' }], dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: event, matchType: 'EXACT' } } } }, { timeout: 15000 }) : null,
    ]);
    const values = report[0].rows?.[0]?.metricValues;
    return { data: { sessions: Number(values?.[0]?.value || 0), users: Number(values?.[1]?.value || 0), views: Number(values?.[2]?.value || 0), engagement: Number(values?.[3]?.value || 0), clicks: clicks ? Number(clicks[0].rows?.[0]?.metricValues?.[0]?.value || 0) : null }, error: null };
  } catch (error) {
    // Solo el mensaje, para diagnosticar en los logs de Vercel sin exponer credenciales.
    console.error('Google Analytics (' + auth.kind + '):', (error as Error)?.message || error);
    return { data: null, error: 'Google Analytics no está disponible. Revisá el acceso de la cuenta de servicio a la propiedad.' };
  }
}
