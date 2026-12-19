/* Telinha — acesso ao YouTube pela YouTube Data API v3 (chave do projeto, sem conta da criança).
   Cota gratuita: 10.000 unidades/dia. Pesquisa custa 100; o resto custa 1 por chamada. */

const BASE = 'https://www.googleapis.com/youtube/v3/';
const CHAVE = import.meta.env.VITE_YT_CHAVE || '';
const FALSO = import.meta.env.VITE_YT_FALSO === '1';

export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export const CANAL_ID = /^UC[A-Za-z0-9_-]{22}$/;

export class ErroYouTube extends Error {}

async function chamar(rota, params) {
  if (FALSO) return falso(rota, params);
  if (!CHAVE) throw new ErroYouTube('Falta configurar a chave da API do YouTube.');
  const u = new URL(BASE + rota);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) u.searchParams.set(k, v);
  u.searchParams.set('key', CHAVE);
  let r;
  try { r = await fetch(u); } catch (e) { throw new ErroYouTube('Sem internet para falar com o YouTube.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const motivo = d.error?.errors?.[0]?.reason;
    if (motivo === 'quotaExceeded') throw new ErroYouTube('Acabou a cota de pesquisas do YouTube por hoje. Amanhã volta.');
    throw new ErroYouTube('O YouTube não respondeu. Tente de novo.');
  }
  return d;
}

/* "PT1H2M3S" → 3723 */
export function segundos(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || '');
  if (!m) return null;
  const [, d, h, mi, s] = m.map((x) => Number(x || 0));
  return d * 86400 + h * 3600 + mi * 60 + s || null;
}

const imagem = (t) => (t?.medium || t?.high || t?.default)?.url || null;
const lotes = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n));

/* Detalhes de vídeos (1 unidade por 50). Descarta os que não podem ser incorporados. */
async function detalhes(ids) {
  const saida = [];
  for (const lote of lotes(ids, 50)) {
    const d = await chamar('videos', { part: 'snippet,contentDetails,status', id: lote.join(','), maxResults: 50 });
    for (const v of d.items || []) {
      if (v.status?.embeddable === false || v.status?.privacyStatus === 'private') continue;
      if (v.snippet?.liveBroadcastContent && v.snippet.liveBroadcastContent !== 'none') continue;
      saida.push({
        id: v.id, titulo: v.snippet.title, duracao: segundos(v.contentDetails?.duration),
        canal: v.snippet.channelTitle, canal_id: v.snippet.channelId,
        publicado: Date.parse(v.snippet.publishedAt) / 1000 || null,
      });
    }
  }
  const ordem = new Map(ids.map((id, i) => [id, i]));
  return saida.sort((a, b) => ordem.get(a.id) - ordem.get(b.id));
}

export async function pesquisarCanais(termo) {
  const d = await chamar('search', {
    part: 'snippet', type: 'channel', q: termo, maxResults: 12, safeSearch: 'strict', regionCode: 'BR', relevanceLanguage: 'pt',
  });
  const ids = (d.items || []).map((i) => i.id.channelId).filter(Boolean);
  if (!ids.length) return [];
  const c = await chamar('channels', { part: 'snippet,statistics', id: ids.join(','), maxResults: 50 });
  const porId = new Map((c.items || []).map((i) => [i.id, i]));
  return ids.filter((id) => porId.has(id)).map((id) => {
    const i = porId.get(id);
    return {
      id, nome: i.snippet.title, avatar: imagem(i.snippet.thumbnails),
      inscritos: i.statistics?.hiddenSubscriberCount ? null : Number(i.statistics?.subscriberCount) || null,
      descricao: (i.snippet.description || '').replace(/\s+/g, ' ').slice(0, 160),
    };
  });
}

export async function pesquisarVideos(termo) {
  const d = await chamar('search', {
    part: 'id', type: 'video', q: termo, maxResults: 24, safeSearch: 'strict', videoEmbeddable: 'true',
    regionCode: 'BR', relevanceLanguage: 'pt',
  });
  const ids = (d.items || []).map((i) => i.id.videoId).filter(Boolean);
  return ids.length ? detalhes(ids) : [];
}

/* Canal: dados e até `limite` vídeos mais recentes (≈ 1 + limite/25 unidades). */
export async function lerCanal(canalId, limite = 200) {
  const c = await chamar('channels', { part: 'snippet,contentDetails', id: canalId });
  const i = c.items?.[0];
  if (!i) throw new ErroYouTube('Esse canal não existe mais no YouTube.');
  const uploads = i.contentDetails?.relatedPlaylists?.uploads;
  const ids = [];
  let pagina;
  while (uploads && ids.length < limite) {
    const p = await chamar('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: 50, pageToken: pagina });
    ids.push(...(p.items || []).map((x) => x.contentDetails.videoId));
    pagina = p.nextPageToken;
    if (!pagina) break;
  }
  return {
    id: canalId, nome: i.snippet.title, avatar: imagem(i.snippet.thumbnails),
    videos: (await detalhes(ids.slice(0, limite))).map(({ id, titulo, duracao, publicado }) => ({ id, titulo, duracao, publicado })),
  };
}

export async function lerVideo(videoId) {
  const [v] = await detalhes([videoId]);
  if (!v) throw new ErroYouTube('Esse vídeo não existe ou não pode ser tocado fora do YouTube.');
  const c = await chamar('channels', { part: 'snippet', id: v.canal_id });
  return { ...v, canal_avatar: imagem(c.items?.[0]?.snippet?.thumbnails) };
}

/* Link colado → { tipo: 'video'|'canal', id } */
export async function resolverLink(link) {
  let u;
  try { u = new URL(/^https?:\/\//.test(link.trim()) ? link.trim() : 'https://' + link.trim()); } catch (e) { u = null; }
  const host = (u?.hostname || '').toLowerCase().replace(/^(www|m)\./, '');
  if (host === 'youtu.be') {
    const id = u.pathname.split('/')[1];
    if (VIDEO_ID.test(id)) return { tipo: 'video', id };
  }
  if (host === 'youtube.com') {
    const v = u.searchParams.get('v');
    if (u.pathname === '/watch' && VIDEO_ID.test(v || '')) return { tipo: 'video', id: v };
    let m = /^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})/.exec(u.pathname);
    if (m) return { tipo: 'video', id: m[1] };
    m = /^\/channel\/(UC[A-Za-z0-9_-]{22})/.exec(u.pathname);
    if (m) return { tipo: 'canal', id: m[1] };
    m = /^\/(@[^/?#]+)/.exec(u.pathname);
    if (m) {
      const d = await chamar('channels', { part: 'id', forHandle: decodeURIComponent(m[1]) });
      if (d.items?.[0]) return { tipo: 'canal', id: d.items[0].id };
    }
  }
  throw new ErroYouTube('Esse link não é de um canal ou vídeo do YouTube. Use a pesquisa acima.');
}

/* ---------- modo de teste: dados reais gravados, sem chave nem cota ---------- */

let base = null;
async function falso(rota, p) {
  base ||= await (await fetch('/dev/youtube-falso.json')).json();
  await new Promise((ok) => setTimeout(ok, 150));
  const canais = base.canais;
  const todos = canais.flatMap((c) => c.videos.map((v) => ({ ...v, c })));
  const achar = (q) => (q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (rota === 'search') {
    const palavras = achar(p.q);
    if (p.type === 'channel') {
      return { items: canais.filter((c) => palavras.some((w) => c.nome.toLowerCase().includes(w))).map((c) => ({ id: { channelId: c.id } })) };
    }
    return { items: todos.filter((v) => palavras.every((w) => (v.titulo + ' ' + v.c.nome).toLowerCase().includes(w))).slice(0, 24).map((v) => ({ id: { videoId: v.id } })) };
  }
  if (rota === 'channels') {
    const ids = (p.id || '').split(',');
    const lista = p.forHandle ? canais.slice(0, 1) : canais.filter((c) => ids.includes(c.id));
    return {
      items: lista.map((c) => ({
        id: c.id,
        snippet: { title: c.nome, description: `Canal de teste: ${c.nome}`, thumbnails: { medium: { url: c.avatar } } },
        statistics: { subscriberCount: String(c.inscritos || 1000) },
        contentDetails: { relatedPlaylists: { uploads: 'UU' + c.id.slice(2) } },
      })),
    };
  }
  if (rota === 'playlistItems') {
    const c = canais.find((x) => 'UU' + x.id.slice(2) === p.playlistId);
    const ini = Number(p.pageToken || 0);
    const fatia = (c?.videos || []).slice(ini, ini + 50);
    return { items: fatia.map((v) => ({ contentDetails: { videoId: v.id } })), nextPageToken: c && ini + 50 < c.videos.length ? String(ini + 50) : undefined };
  }
  if (rota === 'videos') {
    const ids = new Set(p.id.split(','));
    return {
      items: todos.filter((v) => ids.has(v.id)).map((v) => ({
        id: v.id, status: { embeddable: true, privacyStatus: 'public' },
        snippet: { title: v.titulo, channelTitle: v.c.nome, channelId: v.c.id, publishedAt: new Date((v.publicado || 1.7e9) * 1000).toISOString(), liveBroadcastContent: 'none' },
        contentDetails: { duration: v.duracao ? `PT${v.duracao}S` : 'PT0S' },
      })),
    };
  }
  return { items: [] };
}
