export type Touch = {
  source: string; medium: string | null; campaign: string | null; content: string | null;
  campaignId: string | null; adsetId: string | null; adId: string | null;
  landingPath: string | null; referrerHost: string | null; capturedAt: string | null;
  evidence: string | null; known: boolean; label: string;
};
export type AttributionSnapshot = {
  status: string; reason: string | null; first_published_at: string | null;
  first_touch: unknown; last_touch: unknown;
};
type Relation<T> = T | T[] | null;
export type PublicationOriginRow = {
  id_publicacion: number; id_perfil: number; id_propiedad: number; created_at: string;
  publisher: Relation<{ nombre_completo: string | null; mail: string | null }>;
  property: Relation<{ calle: string | null; numero: string | null; piso_dpto: string | null }>;
  attribution: Relation<AttributionSnapshot>;
};
export type PublisherOrigin = {
  publicationId: number; profileId: number; propertyId: number; createdAt: string;
  name: string; email: string; address: string; first: Touch; last: Touch;
  known: boolean; reason: string; publicationsByPerson: number;
};
export type PublisherOriginsResult = { data: PublisherOrigin[] | null; error: string | null };

const one = <T,>(value: Relation<T>): T | null => Array.isArray(value) ? value[0] ?? null : value;
const field = (obj: Record<string, unknown>, key: string): string | null =>
  typeof obj[key] === 'string' && obj[key].trim() ? obj[key].trim().slice(0, 500) : null;

export function normalizeTouch(value: unknown): Touch {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const source = field(raw, 'source') || 'unknown';
  const medium = field(raw, 'medium');
  const evidence = field(raw, 'evidence');
  // An absent referrer does not prove a direct visit. Keep the original unknown first touch.
  const known = Boolean(evidence && evidence !== 'no_signal' && !['unknown', 'direct', '(direct)'].includes(source.toLowerCase()));
  const names: Record<string, string> = { google: 'Google', facebook: 'Facebook', instagram: 'Instagram', bing: 'Bing', meta: 'Meta' };
  const channels: Record<string, string> = { organic: 'orgánico', referral: 'referencia', cpc: 'pago por clic', paid_social: 'redes pagas', email: 'email' };
  return {
    source, medium, evidence, known,
    label: known ? (names[source.toLowerCase()] || source) + (medium ? ' · ' + (channels[medium] || medium) : '') : 'Origen desconocido',
    campaign: field(raw, 'campaign'), content: field(raw, 'content'),
    campaignId: field(raw, 'campaign_id'), adsetId: field(raw, 'adset_id'), adId: field(raw, 'ad_id'),
    landingPath: field(raw, 'landing_path'), referrerHost: field(raw, 'referrer_host'), capturedAt: field(raw, 'captured_at'),
  };
}

const reasons: Record<string, string> = {
  before_tracking: 'Publicación anterior al seguimiento de origen.',
  consent_not_granted: 'Sin consentimiento para registrar el origen.',
  no_signal: 'No se recibió una referencia ni una campaña identificable.',
  no_attribution: 'No hay evidencia de origen guardada para esta publicación.',
};

export function publicationOrigins(rows: PublicationOriginRow[]): PublisherOrigin[] {
  const counts = new Map<number, number>();
  rows.forEach(row => counts.set(row.id_perfil, (counts.get(row.id_perfil) || 0) + 1));
  return rows.map(row => {
    const publisher = one(row.publisher);
    const property = one(row.property);
    const snapshot = one(row.attribution);
    // Use only evidence saved for this publication, never the account's current attribution.
    const first = normalizeTouch(snapshot?.status === 'known' ? snapshot.first_touch : null);
    const last = normalizeTouch(snapshot?.status === 'known' ? snapshot.last_touch : null);
    const known = first.known || last.known;
    return {
      publicationId: row.id_publicacion, profileId: row.id_perfil, propertyId: row.id_propiedad,
      createdAt: row.created_at, name: publisher?.nombre_completo || 'Perfil #' + row.id_perfil,
      email: publisher?.mail || '', address: [property?.calle, property?.numero, property?.piso_dpto].filter(Boolean).join(' ') || 'Propiedad #' + row.id_propiedad,
      first, last, known, publicationsByPerson: counts.get(row.id_perfil) || 1,
      reason: known ? 'Evidencia guardada al publicar.' : (reasons[snapshot?.reason || 'no_attribution'] || 'No hay evidencia de origen suficiente para esta publicación.'),
    };
  });
}

export function originCsv(rows: PublisherOrigin[]): string {
  const touch = (t: Touch) => [t.label, t.source, t.medium, t.campaign, t.content, t.campaignId, t.adsetId, t.adId, t.referrerHost, t.landingPath, t.capturedAt, t.evidence];
  const touchHeaders = ['Origen', 'Fuente', 'Medio', 'Campaña', 'Contenido', 'ID campaña', 'ID conjunto', 'ID anuncio', 'Referencia', 'Página de entrada', 'Fecha de captura', 'Evidencia'];
  const headers = ['Publicación', 'Perfil', 'Persona', 'Email', 'Propiedad', 'Dirección', 'Creada (ISO)', 'Publicaciones de la persona en el período', 'Estado', 'Motivo', ...touchHeaders.map(h => 'Primer ingreso: ' + h), ...touchHeaders.map(h => 'Último origen: ' + h)];
  const cell = (value: unknown) => '"' + String(value ?? '').replace(/^(\s*[=+\-@\t\r])/, "'$1").replaceAll('"', '""') + '"';
  return '\uFEFF' + [headers, ...rows.map(r => [r.publicationId, r.profileId, r.name, r.email, r.propertyId, r.address, r.createdAt, r.publicationsByPerson, r.known ? 'Con origen' : 'Desconocido', r.reason, ...touch(r.first), ...touch(r.last)])].map(row => row.map(cell).join(';')).join('\r\n');
}
