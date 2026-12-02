'use client';
import { useState } from 'react';
import { Download, Users } from 'lucide-react';
import { originCsv, type Touch, type PublisherOriginsResult } from '@/lib/publisher-origin-data';
import type { Period } from '@/lib/period';

function dateTime(value: string | null) {
  if (!value || Number.isNaN(Date.parse(value))) return 'Sin fecha registrada';
  return new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

function Evidence({ title, touch }: { title: string; touch: Touch }) {
  const fields = [
    ['Origen', touch.label], ['Capturado', dateTime(touch.capturedAt)],
    ['Sitio de referencia', touch.referrerHost], ['Página de entrada', touch.landingPath],
    ['Fuente / medio', [touch.source, touch.medium].filter(Boolean).join(' / ')],
    ['Campaña', touch.campaign], ['Contenido', touch.content], ['ID campaña', touch.campaignId],
    ['ID conjunto de anuncios', touch.adsetId], ['ID anuncio', touch.adId],
    ['Evidencia', touch.evidence === 'referrer' ? 'Referencia del navegador' : touch.evidence === 'no_signal' ? 'Sin señal de origen' : touch.evidence],
  ];
  return <div><h3>{title}</h3><dl>{fields.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>;
}

export default function PublisherOrigins({ result, period }: { result: PublisherOriginsResult; period: Period }) {
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('all');
  const rows = result.data || [];
  const sources = [...new Set(rows.flatMap(r => [r.first, r.last].filter(t => t.known).map(t => t.source)))].sort();
  const term = search.trim().toLocaleLowerCase('es-AR');
  const visible = rows.filter(r => {
    const matchesSource = source === 'all' || (source === 'unknown' ? !r.known : [r.first, r.last].some(t => t.known && t.source === source));
    return matchesSource && [r.name, r.email, r.address, r.publicationId, r.profileId, r.propertyId, r.first.label, r.last.label, r.first.campaign, r.last.campaign].join(' ').toLocaleLowerCase('es-AR').includes(term);
  });
  function download() {
    const url = URL.createObjectURL(new Blob([originCsv(visible)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = `vivat-origen-publicaciones-${period.from}-${period.to}.csv`; link.click(); URL.revokeObjectURL(url);
  }
  return <section className="origins-section" aria-label="Origen de las publicaciones">
    <div className="stats-grid">
      {[
        ['Personas que publicaron', new Set(rows.map(r => r.profileId)).size],
        ['Publicaciones del período', rows.length],
        ['Publicaciones con origen', rows.filter(r => r.known).length],
        ['Publicaciones sin origen', rows.filter(r => !r.known).length],
      ].map(([title, value]) => <article className="stat" key={title}><span>{title}</span><strong>{result.data ? Number(value).toLocaleString('es-AR') : '—'}</strong></article>)}
    </div>
    <p className="footnote">Se incluyen las publicaciones creadas en el período, aunque luego se hayan pausado. Una persona puede tener varias publicaciones. El primer ingreso es el primero observado, y puede ser posterior al registro de la cuenta.</p>
    <section className="panel origins-panel">
      <div className="panel-heading"><div><h2>Quién publicó y de dónde llegó</h2><p>Primer ingreso y último origen conocido guardados para cada publicación.</p></div><button className="button subtle" onClick={download} disabled={!result.data || !visible.length}><Download size={15} />Exportar CSV</button></div>
      {result.error && <p className="connection-notice" role="alert">{result.error}</p>}
      <div className="table-toolbar"><input type="search" aria-label="Buscar publicador, propiedad o campaña" placeholder="Buscar persona, email, propiedad o campaña…" value={search} onChange={e => setSearch(e.target.value)} /><select aria-label="Filtrar origen de publicaciones" value={source} onChange={e => setSource(e.target.value)}><option value="all">Todos los orígenes</option>{sources.map(s => <option key={s} value={s}>{s}</option>)}<option value="unknown">Sin origen registrado</option></select></div>
      {visible.length ? <div className="table-scroll"><table className="origins-table"><caption className="sr-only">Origen de cada publicación, fechas en hora argentina</caption><thead><tr><th scope="col">Persona</th><th scope="col">Publicación y propiedad</th><th scope="col">Creada · Argentina</th><th scope="col">Primer ingreso observado</th><th scope="col">Último origen conocido</th><th scope="col">Campaña y evidencia</th></tr></thead><tbody>{visible.map(row => <tr key={row.publicationId}>
        <td><strong>{row.name}</strong><small>{row.email || 'Sin email registrado'}</small><small>{row.publicationsByPerson} {row.publicationsByPerson === 1 ? 'publicación' : 'publicaciones'} en el período · Perfil #{row.profileId}</small></td>
        <td><strong>Publicación #{row.publicationId}</strong><span>{row.address}</span><small>Propiedad #{row.propertyId}</small></td>
        <td><time dateTime={row.createdAt}>{dateTime(row.createdAt)}</time></td>
        <td><span className={'origin-label ' + (row.first.known ? 'known' : '')}>{row.first.label}</span><small>{row.first.referrerHost}</small></td>
        <td><span className={'origin-label ' + (row.last.known ? 'known' : '')}>{row.last.label}</span><small>{row.last.referrerHost}</small></td>
        <td><span>{row.first.campaign || row.last.campaign || 'Sin campaña registrada'}</span><small>{row.reason}</small><details className="origin-evidence"><summary>Ver evidencia</summary><div className="origin-evidence-grid"><Evidence title="Primer ingreso observado" touch={row.first} /><Evidence title="Último origen conocido" touch={row.last} /></div></details></td>
      </tr>)}</tbody></table></div> : <div className="empty-state"><span className="empty-icon"><Users size={25} /></span><h3>{result.data ? 'No hay publicaciones para mostrar' : 'Origen no disponible'}</h3><p>{result.data ? 'Ajustá el período o los filtros de búsqueda.' : 'La información aparecerá cuando se pueda consultar la conexión privada.'}</p></div>}
      <div className="table-footer" role="status"><span>{visible.length} de {rows.length} publicaciones · {new Set(visible.map(r => r.profileId)).size} personas visibles</span><span>Hora de Argentina</span></div>
    </section>
    <p className="footnote">El origen refleja la referencia o los parámetros de campaña recibidos por Vivat. Google orgánico no informa la búsqueda exacta. Sin evidencia o consentimiento, el origen queda como desconocido; no se supone que haya sido una visita directa.</p>
  </section>;
}
