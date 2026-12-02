import 'server-only';
import { metricsClient } from './supabase';
import type { Period } from './period';
import { calculateAudience, type AccountRow, type AcquisitionRow, type PropertyViewRow, type AudienceResult } from './audience-data';

export async function getAudience(period: Period): Promise<AudienceResult> {
  const db = metricsClient();
  if (!db) return { data: null, error: 'No se pudo conectar con las métricas privadas de Vivat.' };
  async function rows<T>(table: string, columns: string, key: string, dateWindow?: 'period' | 'history'): Promise<T[]> {
    const all: T[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = db!.from(table).select(columns).order(key).range(offset, offset + 499);
      if (dateWindow) query = query.lt('created_at', period.end);
      if (dateWindow === 'period') query = query.gte('created_at', period.start);
      const { data, error } = await query.abortSignal(AbortSignal.timeout(15000));
      if (error) throw new Error('Error en ' + table);
      const page = data as unknown as T[];
      all.push(...page);
      if (page.length < 500) return all;
      if (offset >= 100000) throw new Error('Demasiados registros');
    }
  }
  try {
    const [accounts, views, acquisitions] = await Promise.all([
      rows<AccountRow>('Perfil', 'id_perfil,user_id,created_at,fecha_baja', 'id_perfil', 'history'),
      rows<PropertyViewRow>('Registro_visualizacion', 'id_registro_visualizacion,id_publicacion,id_perfil,visitor_token,created_at,publication:Publicacion(property:Propiedad(calle,numero))', 'id_registro_visualizacion', 'period'),
      rows<AcquisitionRow>('owner_acquisition', 'user_id,first_touch,last_touch', 'user_id'),
    ]);
    return { data: calculateAudience(period, accounts, views, acquisitions), error: null };
  } catch {
    return { data: null, error: 'No se pudieron consultar todas las métricas de audiencia de Vivat. No se muestran conteos parciales.' };
  }
}
