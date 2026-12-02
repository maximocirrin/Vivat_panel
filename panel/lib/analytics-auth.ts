// Decide cómo se autentica el panel ante Google Analytics sin tocar la red.
// Orden: federación de identidad con el token OIDC de Vercel (sin claves guardadas),
// clave JSON de una cuenta de servicio, archivo de credenciales existente.
export type AnalyticsAuth =
  | { kind: 'federation'; audience: string; serviceAccount: string }
  | { kind: 'json'; credentials: Record<string, unknown> }
  | { kind: 'file'; path: string }
  | { kind: 'missing'; message: string };

type Env = Record<string, string | undefined>;

export const FEDERATION_VARIABLES = ['GCP_PROJECT_NUMBER', 'GCP_WORKLOAD_IDENTITY_POOL_ID', 'GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'GCP_SERVICE_ACCOUNT_EMAIL'] as const;

export function resolveAnalyticsAuth(env: Env, fileExists: (path: string) => boolean, defaultFile: string): AnalyticsAuth {
  const federation = FEDERATION_VARIABLES.map(name => [name, env[name]?.trim()] as const);
  const present = federation.filter(([, value]) => value);
  if (present.length === FEDERATION_VARIABLES.length) {
    const [project, pool, provider, serviceAccount] = federation.map(([, value]) => value as string);
    if (!/^\d+$/.test(project)) return { kind: 'missing', message: 'GCP_PROJECT_NUMBER debe ser el número del proyecto de Google Cloud, no su ID.' };
    if (!/^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/.test(serviceAccount)) return { kind: 'missing', message: 'GCP_SERVICE_ACCOUNT_EMAIL no es el correo de una cuenta de servicio de Google Cloud.' };
    return {
      kind: 'federation',
      audience: `//iam.googleapis.com/projects/${project}/locations/global/workloadIdentityPools/${pool}/providers/${provider}`,
      serviceAccount,
    };
  }
  if (present.length > 0) {
    const missing = federation.filter(([, value]) => !value).map(([name]) => name).join(', ');
    return { kind: 'missing', message: 'Falta completar la conexión con Google Cloud: ' + missing + '.' };
  }

  const raw = env.GOOGLE_ANALYTICS_CREDENTIALS_JSON?.trim();
  if (raw) {
    try {
      const credentials = JSON.parse(raw);
      if (credentials && typeof credentials === 'object' && !Array.isArray(credentials)) return { kind: 'json', credentials };
    } catch { /* Se informa abajo sin mostrar el contenido. */ }
    return { kind: 'missing', message: 'GOOGLE_ANALYTICS_CREDENTIALS_JSON no contiene un JSON de credenciales válido.' };
  }

  const file = env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (file) return fileExists(file) ? { kind: 'file', path: file } : { kind: 'missing', message: 'No existe el archivo indicado en GOOGLE_APPLICATION_CREDENTIALS.' };
  if (fileExists(defaultFile)) return { kind: 'file', path: defaultFile };

  return { kind: 'missing', message: 'Falta conectar el acceso a Google Analytics: configurá la federación con Google Cloud (GCP_*) o GOOGLE_ANALYTICS_CREDENTIALS_JSON.' };
}
