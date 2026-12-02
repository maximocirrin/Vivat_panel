import 'server-only';
import { metricsClient } from './supabase';
import type { Period } from './period';
import { publicationOrigins, type PublicationOriginRow, type PublisherOriginsResult } from './publisher-origin-data';

export async function getPublisherOrigins(period: Period): Promise<PublisherOriginsResult> {
  const db = metricsClient();
  if (!db) return { data: null, error: 'El origen de las publicaciones requiere la conexión privada a Vivat.' };
  try {
    const rows: PublicationOriginRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await db.from('Publicacion').select(`
        id_publicacion,id_perfil,id_propiedad,created_at,
        publisher:Perfil!Publicacion_id_perfil_fkey(nombre_completo,mail),
        property:Propiedad!Publicacion_id_propiedad_fkey(calle,numero,piso_dpto),
        attribution:owner_publication_attribution!owner_publication_attribution_publication_id_fkey(status,reason,first_published_at,first_touch,last_touch)
      `).gte('created_at', period.start).lt('created_at', period.end)
        .order('created_at', { ascending: false }).order('id_publicacion', { ascending: false })
        .range(offset, offset + 499).abortSignal(AbortSignal.timeout(15000));
      if (error) throw new Error('No se pudo consultar la atribución');
      const page = data as unknown as PublicationOriginRow[];
      rows.push(...page);
      if (page.length < 500) break;
      if (offset >= 100000) throw new Error('Dataset demasiado grande');
    }
    return { data: publicationOrigins(rows), error: null };
  } catch {
    return { data: null, error: 'No se pudo consultar el origen de las publicaciones. Revisá la conexión privada y el acceso a owner_publication_attribution; no se muestran resultados parciales.' };
  }
}
