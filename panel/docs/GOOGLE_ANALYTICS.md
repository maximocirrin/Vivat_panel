# Google Analytics en el panel

El panel lee la propiedad GA4 `552895182` (Vivat web) con la Analytics Data API. Necesita una cuenta de servicio de Google Cloud con rol **Lector** en esa propiedad.

## Opción recomendada: federación con el token OIDC de Vercel (sin claves)

Vercel firma un token OIDC para cada solicitud del proyecto `vivat-panel` (OIDC activado, emisor de equipo). Google lo canjea por un acceso temporal de la cuenta de servicio. No hay clave JSON que guardar, rotar ni filtrar.

En Google Cloud (proyecto que aloje la cuenta de servicio):

1. Habilitar **Google Analytics Data API**, **IAM Service Account Credentials API** y **Security Token Service API**.
2. Crear la cuenta de servicio `vivat-panel` (sin roles de proyecto).
3. IAM → Workload Identity Federation → crear el pool `vercel` con un proveedor OIDC `vercel`:
   - Emisor: `https://oidc.vercel.com/maximocirrins-projects`
   - Audiencia permitida: `https://vercel.com/maximocirrins-projects`
   - Asignación de atributos: `google.subject = assertion.sub`
   - Condición: `assertion.sub.startsWith('owner:maximocirrins-projects:project:vivat-panel:environment:production')`
4. En la cuenta de servicio, otorgar **Usuario de Workload Identity** (`roles/iam.workloadIdentityUser`) al principal del pool:
   `principalSet://iam.googleapis.com/projects/<NÚMERO>/locations/global/workloadIdentityPools/vercel/*`
5. En Google Analytics → Administrar → Acceso a la propiedad, agregar el correo de la cuenta de servicio con rol **Lector**.

En Vercel → vivat-panel → Environment Variables (Production):

| Variable | Valor |
| --- | --- |
| `GCP_PROJECT_NUMBER` | Número (no ID) del proyecto de Google Cloud |
| `GCP_WORKLOAD_IDENTITY_POOL_ID` | `vercel` |
| `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID` | `vercel` |
| `GCP_SERVICE_ACCOUNT_EMAIL` | `vivat-panel@<proyecto>.iam.gserviceaccount.com` |

Ninguno es secreto. Volver a desplegar después de cargarlos.

## Alternativa: clave JSON

`GOOGLE_ANALYTICS_CREDENTIALS_JSON` con la clave de la cuenta de servicio, como variable sensible. Solo se usa si no están las variables `GCP_*`.

## Diagnóstico

Sin acceso configurado, la pestaña Audiencia indica qué variable falta. Si Google rechaza el acceso, el panel muestra «Google Analytics no está disponible» y el motivo queda en los logs de la función con el prefijo `Google Analytics (federation|json|file):`.
