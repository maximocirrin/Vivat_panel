# Origen de las publicaciones

La sección **Origen de publicaciones** (`/?view=origins`) consulta la base de Vivat con la conexión privada del servidor. Usa el acceso existente del panel; no crea tablas, políticas ni permisos públicos.

- Una fila por `Publicacion.id_publicacion`, filtrada por `Publicacion.created_at` con límites de día en Argentina, igual que las altas del resumen.
- Persona y email: `Perfil`, relacionado por `Publicacion.id_perfil`. Propiedad: `Propiedad`, relacionada por `Publicacion.id_propiedad`.
- Primer ingreso y último origen conocido: snapshot de `owner_publication_attribution`, relacionado por `publication_id`. Nunca se reemplaza el snapshot por el estado actual de `owner_acquisition`.
- “Con origen” requiere un snapshot `known` y al menos un ingreso con fuente y evidencia. La ausencia de señal no demuestra una visita directa. Se distinguen publicaciones anteriores al seguimiento, ausencia de consentimiento y ausencia de evidencia.
- Las tarjetas cuentan todo el período; la búsqueda, el filtro y el CSV muestran las filas visibles. Los conteos de personas se deduplican por perfil. Las publicaciones pausadas siguen incluidas.
- El CSV contiene ambas señales, sus fechas ISO y parámetros de campaña, y neutraliza fórmulas de planillas. No exporta identificadores de autenticación ni credenciales.

Google orgánico permite identificar la referencia de Google; no revela el término buscado ni demuestra que haya existido una campaña. La atribución expresa señales recibidas por Vivat, no una reconstrucción garantizada de todo el recorrido de la persona.

Verificación: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`. Los tests incluyen primer ingreso desconocido con último origen conocido, varias publicaciones por persona, falta de consentimiento y fallos al paginar.
