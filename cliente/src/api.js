/* Telinha — a mesma API que o servidor do PC tinha, agora dentro do app, sobre o Firestore.

   familias/{uid}                      { pin, bloqueados[] }
   familias/{uid}/perfis/{p}           { nome, cor, criadoEm, canais{id:ts}, videos{id:ts} }
   familias/{uid}/perfis/{p}/progresso/{video}  { posicao, duracao, concluido, vezes, em }
   familias/{uid}/perfis/{p}/favoritos/{video}  { em }
   familias/{uid}/canais/{id}          { nome, avatar, cor, videos[], atualizadoEm, erro }
   familias/{uid}/avulsos/{video}      { titulo, duracao, canal, canal_id, canal_avatar, publicado }

   A criança só lê o que foi aprovado para o perfil dela. Tudo que muda o catálogo exige o PIN. */
import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db, usuario } from './nuvem.js';
import * as yt from './youtube.js';

export class ErroApi extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}
const falha = (status, msg) => { throw new ErroApi(status, msg); };

const CORES_CANAL = ['ceu', 'sol', 'coral', 'rosa'];
const CORES_PERFIL = ['sol', 'rosa', 'coral', 'ceu', 'superficie-ceu'];
const SEIS_HORAS = 6 * 3600;
const agora = () => Date.now() / 1000;

/* ---------- referências ---------- */

const raiz = () => { const u = usuario(); if (!u) falha(401, 'Entre com a conta Google.'); return doc(db, 'familias', u.uid); };
const rPerfil = (p) => doc(raiz(), 'perfis', p);
const rCanal = (c) => doc(raiz(), 'canais', c);
const rAvulso = (v) => doc(raiz(), 'avulsos', v);
const cPerfis = () => collection(raiz(), 'perfis');

const familia = async () => (await getDoc(raiz())).data() || {};
async function listarPerfis() {
  const s = await getDocs(cPerfis());
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
}
async function perfil(p) {
  if (!p) falha(422, 'Falta o perfil.');
  const s = await getDoc(rPerfil(p));
  if (!s.exists()) falha(404, 'Perfil não encontrado.');
  return { id: s.id, ...s.data() };
}
const publico = (p) => ({ id: p.id, nome: p.nome, cor: p.cor });

/* ---------- o "mundo" de um perfil: tudo que ele pode ver ---------- */

async function mundo(p) {
  const pf = await perfil(p);
  const [fam, prog, favs] = await Promise.all([
    familia(), getDocs(collection(rPerfil(p), 'progresso')), getDocs(collection(rPerfil(p), 'favoritos')),
  ]);
  const bloqueados = new Set(fam.bloqueados || []);
  const canaisIds = Object.entries(pf.canais || {}).sort((a, b) => a[1] - b[1]).map(([id]) => id);
  const avulsosIds = Object.keys(pf.videos || {});
  const [canaisDocs, avulsosDocs] = await Promise.all([
    Promise.all(canaisIds.map((id) => getDoc(rCanal(id)))),
    Promise.all(avulsosIds.map((id) => getDoc(rAvulso(id)))),
  ]);
  const canais = new Map();
  const videos = new Map();
  for (const s of canaisDocs) {
    if (!s.exists()) continue;
    const c = { id: s.id, ...s.data() };
    canais.set(c.id, { id: c.id, nome: c.nome, avatar: c.avatar, cor: c.cor, atualizadoEm: c.atualizadoEm, aprovado: true });
    (c.videos || []).forEach((v, i) => {
      if (!bloqueados.has(v.id)) videos.set(v.id, { ...v, canal_id: c.id, canal: c.nome, canal_cor: c.cor, posicao: i });
    });
  }
  for (const s of avulsosDocs) {
    if (!s.exists() || bloqueados.has(s.id) || videos.has(s.id)) continue;
    const a = s.data();
    if (!canais.has(a.canal_id)) {
      canais.set(a.canal_id, { id: a.canal_id, nome: a.canal, avatar: a.canal_avatar, cor: corDe(a.canal_id), aprovado: false });
    }
    const c = canais.get(a.canal_id);
    videos.set(s.id, { id: s.id, titulo: a.titulo, duracao: a.duracao, publicado: a.publicado, canal_id: c.id, canal: c.nome, canal_cor: c.cor, posicao: 9999 });
  }
  const progresso = new Map(prog.docs.map((d) => [d.id, d.data()]));
  const favoritos = new Map(favs.docs.map((d) => [d.id, d.data()]));
  const cartao = (v) => {
    const pr = progresso.get(v.id);
    return {
      id: v.id, titulo: v.titulo, duracao: v.duracao, canal_id: v.canal_id, canal: v.canal, canal_cor: v.canal_cor,
      favorito: favoritos.has(v.id), progresso: pr?.posicao && v.duracao ? pr.posicao / v.duracao : 0,
    };
  };
  return { perfil: pf, canais, videos, progresso, favoritos, cartao };
}

function corDe(id) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CORES_CANAL[h % CORES_CANAL.length];
}

/* Sorteio com semente: a mesma ordem durante o dia, diferente por perfil. */
function sorteador(semente) {
  let a = semente >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function embaralhar(lista, aleatorio) {
  for (let i = lista.length - 1; i > 0; i--) { const j = Math.floor(aleatorio() * (i + 1)); [lista[i], lista[j]] = [lista[j], lista[i]]; }
  return lista;
}
function intercalar(grupos, limite) {
  grupos = grupos.map((g) => [...g]);
  const saida = [];
  while (grupos.some((g) => g.length) && saida.length < limite) {
    for (const g of grupos) if (g.length && saida.length < limite) saida.push(g.shift());
  }
  return saida;
}
function porCanal(lista) {
  const g = new Map();
  for (const v of lista) { if (!g.has(v.canal_id)) g.set(v.canal_id, []); g.get(v.canal_id).push(v); }
  return [...g.values()];
}
const diaDeHoje = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
const hashTexto = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/* ---------- criança ---------- */

async function inicio(p) {
  const m = await mundo(p);
  const todos = [...m.videos.values()];
  const canais = [...m.canais.values()].filter((c) => todos.some((v) => v.canal_id === c.id))
    .map(({ id, nome, avatar, cor }) => ({ id, nome, avatar, cor }));
  const continuar = todos
    .filter((v) => { const pr = m.progresso.get(v.id); return pr && !pr.concluido && pr.posicao > 15 && (!v.duracao || pr.posicao < v.duracao - 20); })
    .sort((a, b) => m.progresso.get(b.id).em - m.progresso.get(a.id).em).slice(0, 12);
  const favoritos = todos.filter((v) => m.favoritos.has(v.id))
    .sort((a, b) => m.favoritos.get(b.id).em - m.favoritos.get(a.id).em).slice(0, 30);
  const ja = new Set(continuar.map((v) => v.id));
  const naoVistos = embaralhar(todos.filter((v) => !m.progresso.has(v.id) && !ja.has(v.id)), sorteador(diaDeHoje() * 1000 + hashTexto(p)));
  const novos = todos.filter((v) => v.posicao < 4).sort((a, b) => a.posicao - b.posicao);
  atualizarSeVelho([...m.canais.values()].filter((c) => c.aprovado));
  return {
    perfil: publico(m.perfil), canais,
    continuar: continuar.map(m.cartao), favoritos: favoritos.map(m.cartao),
    para_voce: intercalar(porCanal(naoVistos), 20).map(m.cartao),
    novidades: intercalar(porCanal(novos), 16).map(m.cartao),
  };
}

async function canalDaCrianca(p, id) {
  const m = await mundo(p);
  const c = m.canais.get(id);
  const videos = [...m.videos.values()].filter((v) => v.canal_id === id).sort((a, b) => a.posicao - b.posicao);
  if (!c || !videos.length) falha(404, 'Esse canal não está aqui.');
  return { canal: { id: c.id, nome: c.nome, avatar: c.avatar, cor: c.cor }, videos: videos.map(m.cartao) };
}

function sugestoes(m, v, limite) {
  const aleatorio = Math.random;
  const livres = [...m.videos.values()].filter((x) => x.id !== v.id && !m.progresso.get(x.id)?.concluido);
  const mesmo = embaralhar(livres.filter((x) => x.canal_id === v.canal_id), aleatorio).slice(0, limite);
  const outros = embaralhar(livres.filter((x) => x.canal_id !== v.canal_id), aleatorio).slice(0, limite);
  return intercalar([outros, mesmo], limite).map(m.cartao);
}

async function video(p, id) {
  const m = await mundo(p);
  const v = m.videos.get(id);
  if (!v) falha(404, 'Esse vídeo não está aqui.');
  const pr = m.progresso.get(id);
  return {
    video: { ...m.cartao(v), inicio: pr && !pr.concluido && pr.posicao > 15 ? Math.floor(pr.posicao) : 0 },
    mais: sugestoes(m, v, 12), fim: sugestoes(m, v, 2),
  };
}

async function visivel(p, id) {
  const m = await mundo(p);
  if (!m.videos.has(id)) falha(404, 'Esse vídeo não está aqui.');
}

async function progresso(p, id, { posicao = 0, duracao = null, evento = 'progresso' }) {
  if (!['inicio', 'progresso', 'pausa', 'fim', 'saida'].includes(evento)) falha(422, 'Evento desconhecido.');
  const ref = doc(rPerfil(p), 'progresso', id);
  const antes = (await getDoc(ref)).data() || { vezes: 0, concluido: false };
  const terminou = evento === 'fim' || Boolean(duracao && posicao >= duracao - 5);
  let concluido = antes.concluido || terminou;
  if (evento === 'inicio' && posicao < 5) concluido = false;   // começar de novo conta como rever
  await setDoc(ref, {
    posicao, duracao: duracao || antes.duracao || null, concluido,
    vezes: (antes.vezes || 0) + (evento === 'inicio' ? 1 : 0), em: agora(),
  });
}

async function favoritar(p, id, ligar) {
  const ref = doc(rPerfil(p), 'favoritos', id);
  if (ligar) { await visivel(p, id); await setDoc(ref, { em: agora() }); } else await deleteDoc(ref);
}

/* ---------- área dos pais: PIN ---------- */

const SESSAO = 'telinha_pais_ate';
const TENTATIVAS = 'telinha_pin_erros';
const DURACAO_SESSAO = 30 * 60;

const pinValido = (pin) => /^[0-9]{4}$/.test(pin || '');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function derivar(pin, sal, iter) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(sal), (c) => c.charCodeAt(0)), iterations: iter }, chave, 256);
  return b64(bits);
}
async function hashNovo(pin) {
  const sal = b64(crypto.getRandomValues(new Uint8Array(16)));
  return { sal, iter: 210000, hash: await derivar(pin, sal, 210000) };
}

const sessaoAtiva = () => Number(sessionStorage.getItem(SESSAO) || 0) > agora();
const abrirSessao = () => sessionStorage.setItem(SESSAO, String(agora() + DURACAO_SESSAO));
function exigirPais() {
  if (!sessaoAtiva()) falha(401, 'Digite o PIN para entrar.');
  abrirSessao();   // renova enquanto o adulto mexe
}

async function conferirPin(pin) {
  const t = JSON.parse(localStorage.getItem(TENTATIVAS) || '{"n":0,"ate":0}');
  if (t.ate > agora()) falha(429, `Muitas tentativas. Espere ${Math.ceil(t.ate - agora())} segundos.`);
  const { pin: salvo } = await familia();
  if (!salvo) falha(409, 'Crie um PIN primeiro.');
  if (pinValido(pin) && (await derivar(pin, salvo.sal, salvo.iter)) === salvo.hash) {
    localStorage.removeItem(TENTATIVAS);
    return;
  }
  t.n += 1;
  if (t.n >= 5) { t.n = 0; t.ate = agora() + 60; }
  localStorage.setItem(TENTATIVAS, JSON.stringify(t));
  falha(403, 'PIN incorreto.');
}

/* ---------- área dos pais: catálogo ---------- */

let atualizando = false;

async function gravarCanal(id, limite) {
  const ref = rCanal(id);
  const antes = (await getDoc(ref)).data();
  try {
    const lido = await yt.lerCanal(id, limite);
    const novos = new Set(lido.videos.map((v) => v.id));
    const videos = [...lido.videos, ...(antes?.videos || []).filter((v) => !novos.has(v.id))].slice(0, 400);
    await setDoc(ref, { nome: lido.nome, avatar: lido.avatar, cor: antes?.cor || corDe(id), videos, atualizadoEm: agora(), erro: null });
    return { nome: lido.nome, videos: videos.length };
  } catch (e) {
    if (antes) await updateDoc(ref, { erro: e.message });
    throw e;
  }
}

async function canaisAprovados() {
  const ids = new Set();
  for (const p of await listarPerfis()) Object.keys(p.canais || {}).forEach((c) => ids.add(c));
  return [...ids];
}

async function atualizarTodos(forcar = false) {
  if (atualizando) return;
  atualizando = true;
  try {
    for (const id of await canaisAprovados()) {
      const c = (await getDoc(rCanal(id))).data();
      if (!forcar && c?.atualizadoEm && agora() - c.atualizadoEm < SEIS_HORAS) continue;
      await gravarCanal(id, c?.videos?.length ? 50 : 200).catch(() => {});
    }
  } finally { atualizando = false; }
}

function atualizarSeVelho(canais) {
  if (canais.some((c) => !c.atualizadoEm || agora() - c.atualizadoEm > SEIS_HORAS)) atualizarTodos().catch(() => {});
}

/* Apaga do catálogo o que nenhum perfil aprova mais. */
async function limpar() {
  const perfis = await listarPerfis();
  const canais = new Set(perfis.flatMap((p) => Object.keys(p.canais || {})));
  const avulsos = new Set(perfis.flatMap((p) => Object.keys(p.videos || {})));
  const lote = writeBatch(db);
  (await getDocs(collection(raiz(), 'canais'))).docs.forEach((d) => { if (!canais.has(d.id)) lote.delete(d.ref); });
  (await getDocs(collection(raiz(), 'avulsos'))).docs.forEach((d) => { if (!avulsos.has(d.id)) lote.delete(d.ref); });
  await lote.commit();
}

const vistos = new Map();   // resultados recentes da pesquisa, para aprovar sem gastar cota

async function aprovarVideo(p, id) {
  if (!yt.VIDEO_ID.test(id || '')) falha(422, 'Vídeo inválido.');
  await perfil(p);
  let v = vistos.get(id);
  let avatar = null;
  if (!v || !v.canal_avatar) {
    const lido = await yt.lerVideo(id);
    v = lido; avatar = lido.canal_avatar;
  }
  await setDoc(rAvulso(id), {
    titulo: v.titulo, duracao: v.duracao || null, canal: v.canal, canal_id: v.canal_id,
    canal_avatar: avatar || v.canal_avatar || null, publicado: v.publicado || null,
  });
  await updateDoc(rPerfil(p), { [`videos.${id}`]: agora() });
  return { id, titulo: v.titulo, tipo: 'video' };
}

async function aprovarCanal(p, { link, canal_id: canalId }) {
  await perfil(p);
  let id = canalId;
  if (link) {
    const r = await yt.resolverLink(link);
    if (r.tipo === 'video') return aprovarVideo(p, r.id);
    id = r.id;
  }
  if (!yt.CANAL_ID.test(id || '')) falha(422, 'Escolha um canal ou cole um link.');
  const existente = (await getDoc(rCanal(id))).data();
  const r = existente?.videos?.length ? { nome: existente.nome, videos: existente.videos.length } : await gravarCanal(id, 200);
  await updateDoc(rPerfil(p), { [`canais.${id}`]: agora() });
  return { id, nome: r.nome, videos: r.videos, tipo: 'canal' };
}

async function aprovados(p) {
  const pf = await perfil(p);
  const bloqueados = new Set((await familia()).bloqueados || []);
  const canais = [];
  for (const [id, em] of Object.entries(pf.canais || {}).sort((a, b) => a[1] - b[1])) {
    const c = (await getDoc(rCanal(id))).data();
    if (!c) continue;
    canais.push({
      id, nome: c.nome, avatar: c.avatar, cor: c.cor, videos: c.videos.length,
      bloqueados: c.videos.filter((v) => bloqueados.has(v.id)).length, atualizado_em: c.atualizadoEm, erro: c.erro, aprovado_em: em,
    });
  }
  const videos = [];
  for (const [id, em] of Object.entries(pf.videos || {}).sort((a, b) => b[1] - a[1])) {
    const a = (await getDoc(rAvulso(id))).data();
    if (a) videos.push({ id, titulo: a.titulo, canal: a.canal, duracao: a.duracao, aprovado_em: em });
  }
  return { perfil: publico(pf), canais, videos, atualizando };
}

async function pesquisa(q, tipo, p) {
  q = (q || '').trim();
  if (q.length < 2) falha(422, 'Digite pelo menos 2 letras.');
  const pf = p ? await perfil(p) : { canais: {}, videos: {} };
  if (tipo === 'videos') {
    const itens = await yt.pesquisarVideos(q);
    itens.forEach((v) => vistos.set(v.id, v));
    if (vistos.size > 2000) vistos.clear();
    return { itens: itens.map((v) => ({ ...v, aprovado: Boolean(pf.videos?.[v.id] || pf.canais?.[v.canal_id]) })) };
  }
  const itens = await yt.pesquisarCanais(q);
  return { itens: itens.map((c) => ({ ...c, aprovado: Boolean(pf.canais?.[c.id]) })) };
}

/* ---------- roteador: mesmas rotas do servidor antigo ---------- */

export async function api(caminho, opcoes = {}) {
  try {
    return await rotear(caminho, (opcoes.method || 'GET').toUpperCase(), opcoes.body || {});
  } catch (e) {
    if (e instanceof ErroApi) throw e;
    if (e instanceof yt.ErroYouTube) throw new ErroApi(502, e.message);
    if (e?.code === 'permission-denied') throw new ErroApi(401, 'Entre de novo com a conta Google.');
    if (e?.code === 'unavailable') throw new ErroApi(503, 'Sem internet agora. Tente de novo daqui a pouco.');
    console.error(e);
    throw new ErroApi(500, 'Algo deu errado. Tente de novo.');
  }
}

async function rotear(caminho, metodo, corpo) {
  const u = new URL(caminho, 'http://telinha');
  const q = Object.fromEntries(u.searchParams);
  const r = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const rota = `${metodo} ${u.pathname}`;
  const [a, b, c, d, e] = r;

  // criança
  if (metodo === 'GET' && a === 'perfis' && !b) return { perfis: (await listarPerfis()).map(publico) };
  if (metodo === 'GET' && a === 'inicio') return inicio(q.p);
  if (metodo === 'GET' && a === 'canal' && b) return canalDaCrianca(q.p, b);
  if (metodo === 'GET' && a === 'video' && b) return video(q.p, b);
  if (metodo === 'POST' && a === 'progresso' && b) { await visivel(q.p, b); return progresso(q.p, b, corpo); }
  if (a === 'favoritos' && b && (metodo === 'PUT' || metodo === 'DELETE')) return favoritar(q.p, b, metodo === 'PUT');

  if (a !== 'pais') falha(404, `Rota desconhecida: ${rota}`);

  // pais sem sessão
  if (metodo === 'GET' && b === 'estado') return { pin_definido: Boolean((await familia()).pin), autenticado: sessaoAtiva() };
  if (metodo === 'POST' && b === 'pin' && !c) {
    if ((await familia()).pin) falha(409, 'O PIN já foi criado.');
    if (!pinValido(corpo.pin)) falha(422, 'O PIN tem 4 números.');
    await setDoc(raiz(), { pin: await hashNovo(corpo.pin), bloqueados: [], criadoEm: agora() }, { merge: true });
    abrirSessao();
    return null;
  }
  if (metodo === 'POST' && b === 'entrar') { await conferirPin(corpo.pin); abrirSessao(); return null; }
  if (metodo === 'POST' && b === 'sair') { sessionStorage.removeItem(SESSAO); return null; }

  exigirPais();

  if (metodo === 'POST' && b === 'pin' && c === 'trocar') {
    await conferirPin(corpo.atual);
    if (!pinValido(corpo.novo)) falha(422, 'O PIN novo tem 4 números.');
    await updateDoc(raiz(), { pin: await hashNovo(corpo.novo) });
    return null;
  }
  if (b === 'perfis' && !c) {
    if (metodo === 'GET') return { perfis: (await listarPerfis()).map(publico) };
    if (metodo === 'POST') {
      const nome = (corpo.nome || '').trim();
      if (!nome || nome.length > 30) falha(422, 'O nome tem de 1 a 30 letras.');
      const perfis = await listarPerfis();
      if (perfis.length >= 8) falha(409, 'Dá para ter até 8 perfis.');
      const cor = CORES_PERFIL.includes(corpo.cor) ? corpo.cor : CORES_PERFIL[perfis.length % CORES_PERFIL.length];
      const ref = await addDoc(cPerfis(), { nome, cor, criadoEm: agora(), canais: {}, videos: {} });
      return { id: ref.id, nome, cor };
    }
  }
  if (b === 'perfis' && c && !d) {
    await perfil(c);
    if (metodo === 'PATCH') {
      const mudar = {};
      if (corpo.nome !== undefined) {
        const nome = corpo.nome.trim();
        if (!nome || nome.length > 30) falha(422, 'O nome tem de 1 a 30 letras.');
        mudar.nome = nome;
      }
      if (corpo.cor && CORES_PERFIL.includes(corpo.cor)) mudar.cor = corpo.cor;
      await updateDoc(rPerfil(c), mudar);
      return null;
    }
    if (metodo === 'DELETE') {
      const lote = writeBatch(db);
      for (const sub of ['progresso', 'favoritos']) (await getDocs(collection(rPerfil(c), sub))).docs.forEach((x) => lote.delete(x.ref));
      lote.delete(rPerfil(c));
      await lote.commit();
      await limpar();
      return null;
    }
  }
  if (b === 'perfis' && c && d === 'aprovados' && metodo === 'GET') return aprovados(c);
  if (b === 'perfis' && c && d === 'canais') {
    if (metodo === 'POST' && !e) return aprovarCanal(c, corpo);
    if (metodo === 'DELETE' && e) { await updateDoc(rPerfil(c), { [`canais.${e}`]: deleteField() }); await limpar(); return null; }
  }
  if (b === 'perfis' && c && d === 'videos') {
    if (metodo === 'POST' && !e) return aprovarVideo(c, corpo.video_id);
    if (metodo === 'DELETE' && e) { await updateDoc(rPerfil(c), { [`videos.${e}`]: deleteField() }); await limpar(); return null; }
  }
  if (metodo === 'GET' && b === 'pesquisa') return pesquisa(q.q, q.tipo, q.perfil);
  if (metodo === 'POST' && b === 'atualizar') { atualizarTodos(true).catch(() => {}); return null; }
  if (metodo === 'GET' && b === 'canais' && c && d === 'videos') {
    const cn = (await getDoc(rCanal(c))).data();
    if (!cn) falha(404, 'Canal não encontrado.');
    const bloqueados = new Set((await familia()).bloqueados || []);
    return { videos: cn.videos.map((v) => ({ ...v, bloqueado: bloqueados.has(v.id) })) };
  }
  if (metodo === 'PUT' && b === 'videos' && c) {
    await updateDoc(raiz(), { bloqueados: corpo.bloqueado ? arrayUnion(c) : arrayRemove(c) });
    return null;
  }
  falha(404, `Rota desconhecida: ${rota}`);
}
