# Audiencia y visitas

Sección: `/?view=audience`. Usa datos privados del servidor y los filtros globales de fechas del panel.

## Fuentes que ya están conectadas

- **Perfil**: cuentas distintas por `user_id`, con al menos un perfil creado hasta el cierre y sin baja a esa fecha. Las altas se cuentan por la primera fecha de creación de perfil de cada cuenta. No equivale al total de visitantes ni incluye cuentas que todavía no generaron perfil.
- **Registro_visualizacion**: aperturas de fichas en el intervalo `[inicio, fin)`, con días de Argentina. `record_publication_view` excluye al dueño y deduplica la misma publicación por perfil o navegador dentro de una ventana móvil de 24 horas. Por eso estos registros no equivalen a todas las páginas vistas.
- **Navegadores**: identificadores `visitor_token` distintos en todo el período. No se suman los únicos diarios ni los únicos por publicación; no se presentan como personas. Los tokens nunca se envían al navegador del panel.
- **Origen de cuentas**: señales de `owner_acquisition` cuya captura no sea posterior al cierre. El primer origen observado y el último origen conocido no necesariamente coinciden con el momento del registro. Si el último registro es posterior al cierre, sólo se usa un primer origen anterior conocido; no existe un historial completo de visitas que permita reconstruir el último origen de cualquier fecha pasada.
- **Origen de publicaciones**: snapshots existentes de `owner_publication_attribution`, con una fila por publicación creada en el período. Incluye publicaciones posteriormente pausadas y no equivale a usuarios únicos.

Gráficos: vistas diarias de fichas, cuentas acumuladas al cierre diario, propiedades más vistas, último origen conocido de cuentas, altas diarias y origen de publicaciones. El ranking muestra hasta 10 publicaciones; el total incluye todas.

## Google Analytics

Propiedad indicada por el usuario: **Vivat web, 552895182**. Cuenta: 407012790. Etiqueta encontrada en el sitio: `G-RQET5XVCSH`.

El panel necesita `GA_PROPERTY_ID=552895182` y una credencial privada con permiso de lectura en esa propiedad: `GOOGLE_ANALYTICS_CREDENTIALS_JSON`. El ID ya se configuró en Vercel para producción. La credencial no estaba configurada al comenzar este cambio.

Mientras no exista acceso a GA4, no se generan usuarios únicos del sitio, fuentes de tráfico o páginas vistas a partir de los registros de propiedades. Se muestra la limitación y los gráficos propios de Vivat conservan sus nombres y fuentes.

Para dar acceso desde Google Cloud: habilitar Google Analytics Data API, crear una cuenta de servicio y agregar su correo como Lector en Administrar → Gestión de accesos a la propiedad de GA4. Guardar su JSON como variable secreta de producción en el proyecto Vercel **vivat-panel**, sin pegarlo en el chat ni subirlo a Git. Después, desplegar nuevamente. La conexión existente del panel consulta sesiones, usuarios activos, vistas y tasa de interacción; los reportes adicionales de adquisición y navegación requieren terminar la integración y validarla con esa propiedad.

## Verificación

Se contrastaron los agregados con consultas de la base real: al inicio de este cambio, 18 cuentas con perfil y, del 1 al 20 de octubre, 84 vistas de fichas, 61 tokens de navegador distintos y 4 perfiles identificados. Estos son datos observados en ese momento, no constantes del panel.

Las pruebas verifican deduplicación entre días y publicaciones, límites argentinos, altas/bajas, perfiles múltiples por cuenta, ausencia de identidad en las respuestas y exclusión de señales posteriores al cierre. La lectura falla sin mostrar conteos parciales si alguna fuente de Vivat no está disponible.
