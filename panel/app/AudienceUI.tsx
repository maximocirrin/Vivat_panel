'use client';
import { useId } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartNoAxesCombined, Eye, Globe, Users } from 'lucide-react';
import type { AudienceResult } from '@/lib/audience-data';
import type { getAnalyticsMetrics } from '@/lib/analytics';
import type { PublisherOriginsResult } from '@/lib/publisher-origin-data';

const fmt = (n: number) => n.toLocaleString('es-AR');
const day = (s: string) => s.slice(8, 10) + '/' + s.slice(5, 7);
const stamp = (s: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' }).format(new Date(s));
const grid = <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece7e7" />;
const tooltipStyle = { borderRadius: 12, border: '1px solid #e5dede', fontSize: 12 };

function Card({ title, value, detail }: { title: string; value: number | string; detail: string }) {
  return <article className="stat"><span>{title}</span><strong>{typeof value === 'number' ? fmt(value) : value}</strong><small>{detail}</small></article>;
}

function ChartPanel({ title, subtitle, children, empty = false }: { title: string; subtitle: string; children: React.ReactNode; empty?: boolean }) {
  return <section className="panel audience-chart-panel"><div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><ChartNoAxesCombined size={18} /></div>{empty ? <div className="audience-chart-empty">Sin actividad registrada en el período.</div> : children}</section>;
}

export default function AudienceUI({ audience, analytics, origins }: { audience: AudienceResult; analytics: Awaited<ReturnType<typeof getAnalyticsMetrics>>; origins: PublisherOriginsResult }) {
  const gradient = useId().replaceAll(':', '');
  const a = audience.data, ga = analytics.data;
  const channels = new Map<string, number>();
  for (const publication of origins.data || []) {
    const label = publication.last.known ? publication.last.label : publication.first.known ? publication.first.label : 'Sin origen registrado';
    channels.set(label, (channels.get(label) || 0) + 1);
  }
  const publisherChannels = [...channels].map(([name, publications]) => ({ name, publications })).sort((x, y) => y.publications - x.publications);
  return <div className="audience-view">
    <div className="section-heading"><h2><Globe size={18} /> Visitantes de todo el sitio</h2><span>Google Analytics 4</span></div>
    {ga ? <><div className="audience-stats-grid"><Card title="Usuarios activos" value={ga.users} detail="Usuarios activos medidos por GA4 en el período" /><Card title="Sesiones" value={ga.sessions} detail="Visitas al sitio medidas por GA4" /><Card title="Vistas de páginas" value={ga.views} detail="Vistas de páginas y pantallas medidas por GA4" /><Card title="Tasa de interacción" value={(ga.engagement * 100).toFixed(1) + '%'} detail="Sesiones con interacción / sesiones" /></div><p className="footnote">Analytics mide el tráfico que permite la medición. Los usuarios activos del período se deduplican en GA4, no sumando los usuarios de cada día.</p></> : <div className="analytics-connection"><Globe size={22} /><div><h3>Falta conectar los reportes de Google Analytics</h3><p>Vivat tiene instalada la etiqueta de Analytics. Para mostrar visitantes únicos de todo el sitio, canales de llegada y páginas más visitadas, el panel necesita acceso a esa propiedad.</p><details><summary>Cómo habilitar los reportes</summary><p>{analytics.error}</p><p>En Vercel → vivat-panel → Settings → Environment Variables, configurá <code>GA_PROPERTY_ID</code> con el ID numérico de GA4 y el acceso de una cuenta de servicio con permiso de lector en esa propiedad: la federación con Google Cloud (<code>GCP_PROJECT_NUMBER</code>, <code>GCP_WORKLOAD_IDENTITY_POOL_ID</code>, <code>GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID</code>, <code>GCP_SERVICE_ACCOUNT_EMAIL</code>), que no guarda claves, o <code>GOOGLE_ANALYTICS_CREDENTIALS_JSON</code>. Luego volvé a desplegar el panel.</p></details></div></div>}
    <div className="section-heading"><h2><Users size={18} /> Cuentas y actividad en propiedades</h2><span>Base de Vivat · hora argentina</span></div>
    {audience.error && <p className="connection-notice" role="alert">{audience.error}</p>}
    {a && <>
      <div className="audience-stats-grid">
        <Card title="Usuarios registrados con perfil" value={a.registeredAccounts} detail="Cuentas únicas sin baja al cierre; incluye altas anteriores" />
        <Card title="Usuarios nuevos con perfil" value={a.newAccounts} detail="Cuentas que crearon su perfil en el período" />
        <Card title="Vistas registradas de propiedades" value={a.propertyViews} detail="Repeticiones en la misma ficha dentro de 24 h se excluyen" />
        <Card title="Navegadores distintos en fichas" value={a.browsers} detail="Identificadores de navegador distintos; no equivale a personas" />
      </div>
      <div className="audience-facts"><span><Eye size={15} /><b>{fmt(a.identifiedViewers)}</b> perfiles identificados vieron propiedades</span><span><b>{fmt(a.publicationsViewed)}</b> publicaciones recibieron vistas</span><span><b>{fmt(a.accountsWithOrigin)} / {fmt(a.registeredAccounts)}</b> cuentas con algún origen conocido</span></div>
      <div className="audience-charts-grid">
        <ChartPanel title="Vistas de propiedades por día" subtitle="Vistas registradas por Vivat · no incluye vistas del dueño" empty={!a.propertyViews}>
          <div className="audience-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={a.daily} margin={{ top: 12, right: 16, left: -18, bottom: 4 }} accessibilityLayer><defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#811b1e" stopOpacity={0.18} /><stop offset="100%" stopColor="#811b1e" stopOpacity={0.01} /></linearGradient></defs>{grid}<XAxis dataKey="day" tickFormatter={day} minTickGap={28} fontSize={11} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} fontSize={11} tickLine={false} axisLine={false} /><Tooltip labelFormatter={v => day(String(v))} contentStyle={tooltipStyle} /><Area type="linear" dataKey="propertyViews" name="Vistas registradas" stroke="#811b1e" strokeWidth={2} fill={'url(#' + gradient + ')'} /></AreaChart></ResponsiveContainer></div>
        </ChartPanel>
        <ChartPanel title="Usuarios registrados: evolución" subtitle="Cuentas únicas con perfil y sin baja · acumulado al cierre de cada día" empty={!a.registeredAccounts && !a.newAccounts}>
          <div className="audience-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={a.daily} margin={{ top: 12, right: 16, left: -18, bottom: 4 }} accessibilityLayer>{grid}<XAxis dataKey="day" tickFormatter={day} minTickGap={28} fontSize={11} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} domain={[0, 'auto']} fontSize={11} tickLine={false} axisLine={false} /><Tooltip labelFormatter={v => day(String(v))} contentStyle={tooltipStyle} /><Line type="stepAfter" dataKey="registeredAccounts" name="Usuarios con perfil" stroke="#811b1e" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>
        </ChartPanel>
        <ChartPanel title="Propiedades más vistas" subtitle="Hasta 10 publicaciones · vistas registradas dentro del período" empty={!a.topProperties.length}>
          <div className="audience-ranking-chart" style={{ height: Math.max(250, a.topProperties.length * 38) }}><ResponsiveContainer width="100%" height="100%"><BarChart data={a.topProperties} layout="vertical" margin={{ top: 4, right: 26, left: 0, bottom: 0 }} accessibilityLayer><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#ece7e7" /><XAxis type="number" allowDecimals={false} fontSize={10} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" width={165} fontSize={10} tickLine={false} axisLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="views" name="Vistas registradas" fill="#811b1e" radius={[0, 4, 4, 0]} maxBarSize={18} /></BarChart></ResponsiveContainer></div>
        </ChartPanel>
        <ChartPanel title="Último origen conocido de las cuentas" subtitle="Usuarios registrados al cierre · una cuenta por categoría" empty={!a.registeredAccounts}>
          <div className="audience-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={a.lastOrigins} layout="vertical" margin={{ top: 10, right: 24, left: 0, bottom: 0 }} accessibilityLayer><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#ece7e7" /><XAxis type="number" allowDecimals={false} fontSize={10} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" width={160} fontSize={10} tickLine={false} axisLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="accounts" name="Cuentas" fill="#a75c5f" radius={[0, 4, 4, 0]} maxBarSize={28} /></BarChart></ResponsiveContainer></div>
          <p className="footnote">Es el último origen observado, que puede ser posterior al registro. No representa todos los visitantes ni demuestra el origen inicial de la cuenta.</p>
        </ChartPanel>
        <ChartPanel title="Nuevos usuarios por día" subtitle="Altas de perfiles vinculados a cuentas · deduplicadas por cuenta" empty={!a.newAccounts}>
          <div className="audience-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={a.daily} margin={{ top: 12, right: 16, left: -18, bottom: 4 }} accessibilityLayer>{grid}<XAxis dataKey="day" tickFormatter={day} minTickGap={28} fontSize={11} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} fontSize={11} tickLine={false} axisLine={false} /><Tooltip labelFormatter={v => day(String(v))} contentStyle={tooltipStyle} /><Bar dataKey="newAccounts" name="Nuevos usuarios con perfil" fill="#a75c5f" radius={[4, 4, 0, 0]} maxBarSize={22} /></BarChart></ResponsiveContainer></div>
        </ChartPanel>
        {origins.data ? <ChartPanel title="Publicaciones según origen" subtitle="Publicaciones creadas en el período · último origen conocido al publicar" empty={!publisherChannels.length}>
          <div className="audience-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={publisherChannels} layout="vertical" margin={{ top: 10, right: 24, left: 0, bottom: 0 }} accessibilityLayer><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#ece7e7" /><XAxis type="number" allowDecimals={false} fontSize={10} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" width={160} fontSize={10} tickLine={false} axisLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="publications" name="Publicaciones" fill="#811b1e" radius={[0, 4, 4, 0]} maxBarSize={28} /></BarChart></ResponsiveContainer></div>
          <p className="footnote">Incluye publicaciones luego pausadas. Una persona puede tener varias; no es un conteo de visitantes únicos.</p>
        </ChartPanel> : <section className="panel"><h2>Publicaciones según origen</h2><p className="footnote">{origins.error}</p></section>}
      </div>
      <section className="panel audience-detail-table"><div className="panel-heading"><div><h2>Detalle de propiedades más vistas</h2><p>El conteo de navegadores se deduplica dentro de cada publicación.</p></div></div><div className="table-scroll"><table><thead><tr><th scope="col">Publicación</th><th scope="col">Propiedad</th><th scope="col" className="align-right">Vistas registradas</th><th scope="col" className="align-right">Navegadores distintos</th></tr></thead><tbody>{a.topProperties.map(p => <tr key={p.publicationId}><td>#{p.publicationId}</td><td>{p.name.replace(/ · #\d+$/, '')}</td><td className="align-right">{fmt(p.views)}</td><td className="align-right">{fmt(p.browsers)}</td></tr>)}</tbody></table></div>{!a.topProperties.length && <p className="empty-state">Sin vistas registradas en el período.</p>}</section>
      <details className="panel audience-definitions"><summary>Qué mide cada fuente</summary><p><b>Usuarios registrados:</b> cuentas únicas vinculadas a un perfil en Vivat, sin baja al cierre. No incluye registros que todavía no crearon perfil.</p><p><b>Vistas de propiedades:</b> registros de apertura de fichas. Vivat excluye al dueño y deduplica una misma publicación durante 24 horas. No equivalen a todas las páginas vistas.</p><p><b>Navegadores distintos:</b> identificadores de navegador que vieron alguna ficha; cambiar de dispositivo o borrar datos puede contar otro navegador. No se suman los valores diarios para obtener el total del período.</p><p><b>Origen:</b> señales guardadas con consentimiento. Los registros históricos sin evidencia siguen sin origen; una visita posterior no cambia el snapshot de una publicación anterior.</p><p><b>Google Analytics:</b> es la fuente para usuarios únicos del sitio, canales y páginas vistas. Los conteos pueden diferir de Vivat por el consentimiento, el alcance y la deduplicación.</p><p>{fmt(a.viewsWithBrowser)} de {fmt(a.propertyViews)} vistas tienen identificador de navegador. Datos consultados: {stamp(a.fetchedAt)} · hora argentina.</p></details>
    </>}
  </div>;
}
