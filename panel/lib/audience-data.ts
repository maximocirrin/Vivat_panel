import type { Period } from './period';
import { normalizeTouch } from './publisher-origin-data';

export type AccountRow = { id_perfil: number; user_id: string | null; created_at: string; fecha_baja: string | null };
export type AcquisitionRow = { user_id: string; first_touch: unknown; last_touch: unknown };
export type PropertyViewRow = {
  id_registro_visualizacion: number; id_publicacion: number; id_perfil: number | null;
  visitor_token: string | null; created_at: string;
  publication: { property: { calle: string | null; numero: string | null } | null } | null;
};
export type OriginCount = { name: string; accounts: number };
export type AudienceData = {
  registeredAccounts: number; newAccounts: number; propertyViews: number;
  browsers: number; identifiedViewers: number; publicationsViewed: number;
  viewsWithBrowser: number; accountsWithOrigin: number;
  daily: { day: string; newAccounts: number; registeredAccounts: number; propertyViews: number; browsers: number }[];
  firstOrigins: OriginCount[]; lastOrigins: OriginCount[];
  topProperties: { publicationId: number; name: string; views: number; browsers: number }[];
  fetchedAt: string;
};
export type AudienceResult = { data: AudienceData | null; error: string | null };

export function calculateAudience(period: Period, profiles: AccountRow[], views: PropertyViewRow[], acquisitions: AcquisitionRow[], now = Date.now()): AudienceData {
  const start = Date.parse(period.start), end = Date.parse(period.end), cutoff = Math.min(now, end - 1);
  const inside = (date: string) => Date.parse(date) >= start && Date.parse(date) < end && Date.parse(date) <= now;
  const dayOf = (date: string) => new Date(Date.parse(date) - 3 * 3600000).toISOString().slice(0, 10);
  // Multiple profiles for the same authentication account must never inflate the account KPI.
  const accounts = new Map<string, AccountRow>();
  for (const profile of profiles) {
    if (!profile.user_id || !Number.isFinite(Date.parse(profile.created_at)) || Date.parse(profile.created_at) > cutoff) continue;
    const prior = accounts.get(profile.user_id);
    if (!prior || Date.parse(profile.created_at) < Date.parse(prior.created_at)) accounts.set(profile.user_id, profile);
  }
  const activeAt = (account: AccountRow, time: number) => Date.parse(account.created_at) <= time && (!account.fecha_baja || Date.parse(account.fecha_baja) > time);
  const active = [...accounts.values()].filter(a => activeAt(a, cutoff));
  const periodViews = views.filter(v => inside(v.created_at));
  const browserToken = (v: PropertyViewRow) => v.visitor_token?.trim() || null;
  const uniqueBrowsers = (items: PropertyViewRow[]) => new Set(items.map(browserToken).filter(Boolean)).size;
  const byDay = new Map<string, PropertyViewRow[]>();
  for (const view of periodViews) {
    const day = dayOf(view.created_at);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day)!.push(view);
  }
  const daily: AudienceData['daily'] = [];
  for (let d = Date.parse(period.from); d <= Date.parse(period.to) && d + 3 * 3600000 <= now; d += 86400000) {
    const day = new Date(d).toISOString().slice(0, 10);
    const dayEnd = Math.min(d + 27 * 3600000 - 1, cutoff);
    const dayViews = byDay.get(day) || [];
    daily.push({ day, newAccounts: [...accounts.values()].filter(a => dayOf(a.created_at) === day).length,
      registeredAccounts: [...accounts.values()].filter(a => activeAt(a, dayEnd)).length,
      propertyViews: dayViews.length, browsers: uniqueBrowsers(dayViews) });
  }
  const acquisitionByUser = new Map(acquisitions.map(a => [a.user_id, a]));
  const firstOrigins = new Map<string, number>(), lastOrigins = new Map<string, number>();
  let accountsWithOrigin = 0;
  const validTouch = (value: unknown) => {
    const touch = normalizeTouch(value);
    return touch.capturedAt && Date.parse(touch.capturedAt) <= cutoff ? touch : normalizeTouch(null);
  };
  for (const account of active) {
    const acquisition = acquisitionByUser.get(account.user_id!);
    const first = validTouch(acquisition?.first_touch);
    const last = validTouch(acquisition?.last_touch);
    const latestKnown = last.known ? last : first;
    const firstLabel = first.known ? first.label : 'Sin origen registrado';
    const lastLabel = latestKnown.known ? latestKnown.label : 'Sin origen registrado';
    firstOrigins.set(firstLabel, (firstOrigins.get(firstLabel) || 0) + 1);
    lastOrigins.set(lastLabel, (lastOrigins.get(lastLabel) || 0) + 1);
    if (latestKnown.known) accountsWithOrigin++;
  }
  const counts = (map: Map<string, number>) => [...map].map(([name, accounts]) => ({ name, accounts })).sort((a, b) => b.accounts - a.accounts || a.name.localeCompare(b.name));
  const byPublication = new Map<number, PropertyViewRow[]>();
  for (const view of periodViews) {
    if (!byPublication.has(view.id_publicacion)) byPublication.set(view.id_publicacion, []);
    byPublication.get(view.id_publicacion)!.push(view);
  }
  const topProperties = [...byPublication].map(([publicationId, items]) => {
    const property = items[0].publication?.property;
    const address = [property?.calle, property?.numero].filter(Boolean).join(' ');
    return { publicationId, name: (address || 'Publicación') + ' · #' + publicationId, views: items.length, browsers: uniqueBrowsers(items) };
  }).sort((a, b) => b.views - a.views || b.publicationId - a.publicationId).slice(0, 10);
  return {
    registeredAccounts: active.length, newAccounts: [...accounts.values()].filter(a => inside(a.created_at)).length,
    propertyViews: periodViews.length, browsers: uniqueBrowsers(periodViews),
    identifiedViewers: new Set(periodViews.map(v => v.id_perfil).filter(id => id !== null)).size,
    publicationsViewed: byPublication.size, viewsWithBrowser: periodViews.filter(v => browserToken(v)).length,
    accountsWithOrigin, daily, firstOrigins: counts(firstOrigins), lastOrigins: counts(lastOrigins), topProperties,
    fetchedAt: new Date(now).toISOString(),
  };
}
