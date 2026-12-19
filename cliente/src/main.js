/* Telinha — interface da criança e área dos pais. Sem framework; rotas por hash.
   Os dados vêm de ./api.js (Firestore + YouTube), com as mesmas rotas do antigo servidor do PC. */
import '../../web/tokens.css';
import '../../web/componentes.css';
import '../../web/app.css';
import './extra.css';
import ICONE from '../../web/icone.svg?url';
import { api } from './api.js';
import { configurado, entrarComGoogle, entrarDeTeste, quandoPronto, sair, usuario } from './nuvem.js';

const $app = document.getElementById('app');
if (import.meta.env.VITE_EMULADOR === '1') window.__entrarDeTeste = entrarDeTeste;
let perfilAtual = null;
let totalPerfis = 0;
const comPerfil = (c) => c + (c.includes('?') ? '&' : '?') + 'p=' + encodeURIComponent(perfilAtual.id);

function lerPerfilSalvo() { try { return localStorage.getItem('telinha_perfil'); } catch (e) { return null; } }
function salvarPerfil(id) { try { localStorage.setItem('telinha_perfil', String(id)); } catch (e) { /* sem armazenamento: pergunta de novo */ } }

/* Garante um perfil escolhido. Devolve false se mostrou outra tela no lugar. */
async function garantirPerfil(forcarEscolha = false) {
  const { perfis } = await api('/perfis');
  totalPerfis = perfis.length;
  if (!perfis.length) {
    perfilAtual = null;
    $app.innerHTML = cabecalhoSimples() + vazio('Ainda não tem ninguém aqui.', '<p class="tl-portao__aviso">Chame um adulto para criar o seu perfil.</p>');
    return false;
  }
  const salvo = perfis.find((p) => p.id === lerPerfilSalvo());
  if (!forcarEscolha && (salvo || perfis.length === 1)) {
    perfilAtual = salvo || perfis[0];
    return true;
  }
  $app.innerHTML = cabecalhoSimples() + `<section class="quem">
    <h1 class="saudacao">Quem vai assistir?</h1>
    <div class="quem__lista">${perfis.map((p) => `
      <button class="tl-canal quem__perfil" data-perfil="${p.id}">
        <span class="tl-canal__avatar" style="background:var(--${esc(p.cor)})">${esc(p.nome.trim().charAt(0).toUpperCase())}</span>${esc(p.nome)}
      </button>`).join('')}</div>
  </section>`;
  $app.querySelector('.quem__lista').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-perfil]');
    if (!b) return;
    perfilAtual = perfis.find((p) => p.id === b.dataset.perfil);
    salvarPerfil(perfilAtual.id);
    if (location.hash === '#/' || location.hash === '') rotear(); else location.hash = '#/';
  });
  $app.querySelector('.quem__perfil')?.focus();
  return false;
}

function cabecalhoSimples() {
  return `<header class="topo">
    <div class="topo__marca"><img src="${ICONE}" alt=""></div>
    <div class="topo__acoes"><a class="tl-btn tl-btn--contorno tl-btn--icone cadeado" href="#/pais" aria-label="Área dos pais">${SVG.cadeado}</a></div>
  </header>`;
}

const SVG = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5z"/></svg>',
  coracao: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></svg>',
  casa: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6.5 8 6.5"/><path d="M6 10v9.5h12V10"/><path d="M10 19.5v-5h4v5"/></svg>',
  cadeado: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
  voltar: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6l-6 6 6 6"/></svg>',
  denovo: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12a7 7 0 1 0 2.1-5"/><path d="M5 4.5V8h3.5"/></svg>',
  mais: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.4 3-4.1 5.6-4.1z"/></svg>',
  atualizar: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 4.5V8h-3.5"/></svg>',
};

/* ---------- utilidades ---------- */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const miniatura = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;

function duracao(seg) {
  if (!seg) return '';
  seg = Math.round(seg);
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function haQuanto(ts) {
  if (!ts) return 'ainda não atualizado';
  const min = Math.round((Date.now() / 1000 - ts) / 60);
  if (min < 2) return 'atualizado agora';
  if (min < 60) return `atualizado há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `atualizado há ${h} h`;
  return `atualizado há ${Math.round(h / 24)} dias`;
}

function avatar(c, classe) {
  const inicial = esc((c.nome || '?').trim().charAt(0).toUpperCase());
  const img = c.avatar ? `<img src="${esc(c.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : inicial;
  return `<span class="${classe}" style="background:var(--${esc(c.cor)})">${img}</span>`;
}

/* ---------- peças da tela da criança ---------- */

function cartao(v) {
  const prog = v.progresso > 0.03 && v.progresso < 0.97
    ? `<span class="tl-video__progresso"><i style="width:${Math.round(v.progresso * 100)}%"></i></span>` : '';
  return `<div class="cartao">
    <a class="tl-video" href="#/v/${esc(v.id)}">
      <div class="tl-video__thumb">
        <img src="${miniatura(v.id)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        ${v.duracao ? `<span class="tl-video__dur">${duracao(v.duracao)}</span>` : ''}${prog}
      </div>
      <h3 class="tl-video__titulo">${esc(v.titulo)}</h3>
      <p class="tl-video__canal"><span class="tl-bolinha" style="background:var(--${esc(v.canal_cor)})"></span>${esc(v.canal)}</p>
    </a>
    <button class="tl-fav" data-fav="${esc(v.id)}" aria-pressed="${v.favorito}" aria-label="${v.favorito ? 'Tirar dos favoritos' : 'Guardar nos favoritos'}">${SVG.coracao}</button>
  </div>`;
}

function fileira(titulo, cor, itens) {
  if (!itens.length) return '';
  return `<section class="tl-fileira">
    <h2 class="tl-fileira__titulo"><span class="tl-fileira__marca" style="background:var(--${cor})"></span>${titulo}</h2>
    <div class="tl-fileira__trilho">${itens.join('')}</div>
  </section>`;
}

function botaoCanal(c) {
  return `<a class="tl-canal" href="#/canal/${encodeURIComponent(c.id)}">${avatar(c, 'tl-canal__avatar')}${esc(c.nome)}</a>`;
}

function topoNavegacao() {
  return `<header class="topo">
    <div class="topo__acoes">
      <button class="tl-btn tl-btn--contorno tl-btn--icone" data-acao="voltar" aria-label="Voltar">${SVG.voltar}</button>
      <a class="tl-btn tl-btn--contorno" href="#/">${SVG.casa} Início</a>
    </div>
  </header>`;
}

function vazio(titulo, extra = '') {
  return `<div class="vazio"><img src="${ICONE}" alt=""><h2>${titulo}</h2>${extra}</div>`;
}

/* Coração: funciona em qualquer tela */
document.addEventListener('click', async (ev) => {
  const fav = ev.target.closest('[data-fav]');
  if (fav) {
    ev.preventDefault();
    const id = fav.dataset.fav;
    const ligar = fav.getAttribute('aria-pressed') !== 'true';
    document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((b) => {
      b.setAttribute('aria-pressed', String(ligar));
      if (b.classList.contains('tl-fav')) b.setAttribute('aria-label', ligar ? 'Tirar dos favoritos' : 'Guardar nos favoritos');
      const rot = b.querySelector('.rotulo-fav');
      if (rot) rot.textContent = ligar ? 'Favorito' : 'Guardar';
    });
    try { await api(comPerfil(`/favoritos/${encodeURIComponent(id)}`), { method: ligar ? 'PUT' : 'DELETE' }); } catch (e) { /* a próxima carga mostra o estado real */ }
    return;
  }
  if (ev.target.closest('[data-acao="voltar"]')) {
    ev.preventDefault();
    if (history.length > 1) history.back(); else location.hash = '#/';
  }
});

/* ---------- telas da criança ---------- */

async function telaInicio() {
  const d = await api(comPerfil('/inicio'));
  const trocar = totalPerfis > 1
    ? `<a class="tl-btn tl-btn--contorno" href="#/perfis" aria-label="Trocar de perfil"><span class="mini-avatar" style="background:var(--${esc(d.perfil.cor)})">${esc(d.perfil.nome.trim().charAt(0).toUpperCase())}</span>Trocar</a>` : '';
  const topo = `<header class="topo">
    <div class="topo__marca"><img src="${ICONE}" alt=""><h1 class="saudacao">Oi, ${esc(d.perfil.nome)}! O que vamos ver?</h1></div>
    <div class="topo__acoes">${trocar}<a class="tl-btn tl-btn--contorno tl-btn--icone cadeado" href="#/pais" aria-label="Área dos pais">${SVG.cadeado}</a></div>
  </header>`;
  if (!d.canais.length) {
    $app.innerHTML = topo + vazio('Ainda não tem vídeos aqui.', '<p class="tl-portao__aviso">Chame um adulto para escolher os vídeos.</p>');
    return;
  }
  $app.innerHTML = topo + `<div class="fileiras">
    ${fileira('Canais', 'ceu', d.canais.map(botaoCanal))}
    ${fileira('Continuar assistindo', 'ceu', d.continuar.map(cartao))}
    ${fileira('Favoritos', 'coral', d.favoritos.map(cartao))}
    ${fileira('Para você', 'sol', d.para_voce.map(cartao))}
    ${fileira('Novidades dos canais', 'rosa', d.novidades.map(cartao))}
  </div>`;
}

async function telaCanal(id) {
  const d = await api(comPerfil(`/canal/${encodeURIComponent(id)}`));
  $app.innerHTML = topoNavegacao() + `
    <div class="cabeca-canal">${avatar(d.canal, 'tl-canal__avatar')}<h1>${esc(d.canal.nome)}</h1></div>
    ${d.videos.length ? `<div class="grade">${d.videos.map(cartao).join('')}</div>` : vazio('Esse canal ainda não tem vídeos.')}`;
}

/* Player: YouTube IFrame API, servidor sem cookies */
let player = null;
let relogio = null;
let atual = null;

function carregarApiYouTube() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  return new Promise((ok) => {
    const anterior = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { anterior && anterior(); ok(); };
    if (!document.querySelector('script[data-yt]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.dataset.yt = '1';
      document.head.appendChild(s);
    }
  });
}

function enviar(evento) {
  if (!player || !atual || typeof player.getCurrentTime !== 'function') return;
  const corpo = { posicao: player.getCurrentTime() || 0, duracao: player.getDuration() || null, evento };
  api(comPerfil(`/progresso/${encodeURIComponent(atual)}`), { method: 'POST', body: corpo }).catch(() => {});
}

function pararPlayer() {
  if (player) {
    enviar('saida');
    try { player.destroy(); } catch (e) { /* já destruído */ }
  }
  clearInterval(relogio);
  player = null; relogio = null; atual = null;
}
window.addEventListener('pagehide', () => enviar('saida'));

function telaFim(d) {
  return `<section class="tl-fim" aria-label="O vídeo acabou">
    <img class="tl-fim__mascote" src="${ICONE}" alt="">
    <h2 class="tl-fim__titulo">Acabou! Quer ver outro?</h2>
    ${d.fim.length ? `<div class="tl-fim__opcoes">${d.fim.map(cartao).join('')}</div>` : ''}
    <div class="tl-fim__acoes">
      <button class="tl-btn tl-btn--sol" data-acao="denovo">${SVG.denovo} Ver de novo</button>
      <a class="tl-btn tl-btn--contorno" href="#/">${SVG.casa} Início</a>
    </div>
  </section>`;
}

async function telaVideo(id) {
  const d = await api(comPerfil(`/video/${encodeURIComponent(id)}`));
  const v = d.video;
  $app.innerHTML = topoNavegacao() + `
    <div class="palco"><div id="player"></div><div id="fim" hidden></div></div>
    <div class="info-video">
      <div class="info-video__texto"><h1>${esc(v.titulo)}</h1>
        <p><a href="#/canal/${encodeURIComponent(v.canal_id)}" style="color:inherit">${esc(v.canal)}</a></p></div>
      <button class="tl-btn tl-btn--contorno btn-fav" data-fav="${esc(v.id)}" aria-pressed="${v.favorito}">${SVG.coracao} <span class="rotulo-fav">${v.favorito ? 'Favorito' : 'Guardar'}</span></button>
    </div>
    <div class="fileiras">${fileira('Mais vídeos', 'sol', d.mais.map(cartao))}</div>`;

  const fim = document.getElementById('fim');
  fim.innerHTML = telaFim(d);
  fim.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-acao="denovo"]')) {
      fim.hidden = true;
      player.seekTo(0, true);
      player.playVideo();
      enviar('inicio');
    }
  });

  await carregarApiYouTube();
  if (location.hash !== `#/v/${id}`) return; // a criança já saiu da tela
  atual = id;
  player = new YT.Player('player', {
    host: 'https://www.youtube-nocookie.com',
    videoId: id,
    playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, start: v.inicio || 0 },
    events: {
      onReady: () => { player.playVideo(); enviar('inicio'); },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.ENDED) {
          enviar('fim');
          fim.hidden = false;
          fim.querySelector('.tl-btn')?.focus();
        } else if (e.data === YT.PlayerState.PAUSED) {
          enviar('pausa');
        }
      },
    },
  });
  relogio = setInterval(() => {
    if (player && player.getPlayerState && player.getPlayerState() === YT.PlayerState.PLAYING) enviar('progresso');
  }, 10000);
}

/* ---------- área dos pais ---------- */

function portao({ titulo, aviso, aoCompletar }) {
  $app.innerHTML = `<div class="portao-tela"><div class="tl-portao" role="dialog" aria-label="Portão dos pais">
    <p class="tl-portao__rotulo">Área dos pais</p>
    <h2 class="tl-portao__titulo">${titulo}</h2>
    <p class="tl-portao__aviso"><img src="${ICONE}" alt="">${aviso}</p>
    <div class="tl-portao__pontos" aria-live="polite" aria-label="0 de 4 dígitos"><i></i><i></i><i></i><i></i></div>
    <p class="tl-portao__erro" role="alert"></p>
    <div class="tl-teclado">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="tl-tecla" data-n="${n}">${n}</button>`).join('')}
      <a class="tl-tecla" href="#/" aria-label="Voltar para a Telinha">${SVG.casa}</a>
      <button class="tl-tecla" data-n="0">0</button>
      <button class="tl-tecla" data-apagar aria-label="Apagar">${SVG.voltar}</button>
    </div>
  </div></div>`;
  let pin = '';
  const pontos = $app.querySelector('.tl-portao__pontos');
  const erro = $app.querySelector('.tl-portao__erro');
  const desenhar = () => {
    pontos.querySelectorAll('i').forEach((p, i) => p.classList.toggle('cheio', i < pin.length));
    pontos.setAttribute('aria-label', `${pin.length} de 4 dígitos`);
  };
  const digitar = async (n) => {
    if (pin.length >= 4) return;
    pin += n; erro.textContent = ''; desenhar();
    if (pin.length === 4) {
      const p = pin;
      try { await aoCompletar(p); } catch (e) { erro.textContent = e.message; pin = ''; desenhar(); }
    }
  };
  $app.querySelector('.tl-teclado').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.n !== undefined) digitar(b.dataset.n);
    if (b.hasAttribute('data-apagar')) { pin = pin.slice(0, -1); desenhar(); }
  });
  teclasPortao = (ev) => {
    if (/^[0-9]$/.test(ev.key)) digitar(ev.key);
    if (ev.key === 'Backspace') { pin = pin.slice(0, -1); desenhar(); }
  };
  $app.querySelector('.tl-tecla').focus();
}
let teclasPortao = null;
document.addEventListener('keydown', (ev) => { if (teclasPortao) teclasPortao(ev); });

async function telaPais() {
  document.body.classList.add('modo-pais');
  const e = await api('/pais/estado');
  if (!e.pin_definido) {
    let primeiro = null;
    portao({
      titulo: 'Crie um PIN', aviso: 'Escolha 4 números que só os adultos saibam.',
      aoCompletar: async (pin) => {
        if (!primeiro) {
          primeiro = pin;
          $app.querySelector('.tl-portao__titulo').textContent = 'Digite de novo';
          throw new Error('');
        }
        if (pin !== primeiro) { primeiro = null; $app.querySelector('.tl-portao__titulo').textContent = 'Crie um PIN'; throw new Error('Os PINs não bateram. Comece de novo.'); }
        await api('/pais/pin', { method: 'POST', body: { pin } });
        painelPais();
      },
    });
    return;
  }
  if (!e.autenticado) {
    portao({
      titulo: 'Digite o PIN', aviso: 'Chame um adulto para entrar aqui.',
      aoCompletar: async (pin) => { await api('/pais/entrar', { method: 'POST', body: { pin } }); painelPais(); },
    });
    return;
  }
  painelPais();
}

const pais$ = { perfil: null, tipo: 'canais', resultados: null, termo: '' };

const numero = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  : n >= 1e3 ? `${(n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(n));

async function painelPais() {
  teclasPortao = null;
  let perfis;
  try { ({ perfis } = await api('/pais/perfis')); } catch (err) { if (err.status === 401) return telaPais(); throw err; }
  if (!perfis.length) return primeiroPerfil();
  if (!perfis.some((p) => p.id === pais$.perfil)) pais$.perfil = perfis[0].id;
  const d = await api(`/pais/perfis/${pais$.perfil}/aprovados`);
  const nome = esc(d.perfil.nome);

  $app.innerHTML = `<div class="pais">
    <header class="pais__topo">
      <div><p class="rotulo">Área dos pais</p><h1>O que cada criança vê</h1></div>
      <a class="tl-btn tl-btn--contorno" href="#/">${SVG.casa} Voltar para a Telinha</a>
      <button class="tl-btn tl-btn--contorno" data-acao="sair">${SVG.cadeado} Sair</button>
    </header>

    <nav class="abas" aria-label="Perfis">
      ${perfis.map((p) => `<button class="aba" data-aba="${p.id}" aria-pressed="${p.id === pais$.perfil}">
        <span class="mini-avatar" style="background:var(--${esc(p.cor)})">${esc(p.nome.trim().charAt(0).toUpperCase())}</span>${esc(p.nome)}</button>`).join('')}
      <button class="aba" data-acao="novo-perfil">${SVG.mais} Novo perfil</button>
    </nav>

    <section class="painel">
      <h2>Pesquisar no YouTube para ${nome}</h2>
      <form class="campo-linha" id="form-pesquisa" role="search">
        <input class="campo" id="termo" type="search" minlength="2" maxlength="80" required autocomplete="off"
          placeholder="Ex.: Galinha Pintadinha, Mundo Bita, dinossauros" aria-label="O que pesquisar" value="${esc(pais$.termo)}">
        <div class="segmento" role="group" aria-label="Tipo de pesquisa">
          <button type="button" data-tipo="canais" aria-pressed="${pais$.tipo === 'canais'}">Canais</button>
          <button type="button" data-tipo="videos" aria-pressed="${pais$.tipo === 'videos'}">Vídeos</button>
        </div>
        <button class="tl-btn tl-btn--ceu" type="submit">Pesquisar</button>
      </form>
      <p class="ajuda">A pesquisa usa o Modo Restrito do YouTube. Mesmo assim, só aparece para ${nome} o que você aprovar.</p>
      <div id="resultados" aria-live="polite"></div>

      <details class="colar">
        <summary>Ou cole um link de canal, playlist ou vídeo</summary>
        <form class="campo-linha" id="form-link">
          <input class="campo" id="link" type="url" inputmode="url" autocomplete="off" required
            placeholder="https://www.youtube.com/@nomedocanal" aria-label="Link do YouTube">
          <button class="tl-btn tl-btn--ceu" type="submit">${SVG.mais} Aprovar</button>
        </form>
      </details>
      <p class="aviso" id="status-aprovar" role="status" hidden></p>
    </section>

    <section class="painel">
      <div class="campo-linha" style="align-items:center;margin-bottom:var(--espaco-2)">
        <h2 style="margin:0;flex:1">Canais de ${nome} · ${d.canais.length}</h2>
        <button class="tl-btn tl-btn--contorno" data-acao="atualizar">${SVG.atualizar} Atualizar canais</button>
      </div>
      ${d.atualizando ? '<p class="aviso">Atualizando os canais agora. Recarregue em alguns segundos.</p>' : ''}
      ${d.canais.length ? `<ul class="lista-canais">${d.canais.map(linhaCanal).join('')}</ul>`
        : '<p class="ajuda">Nenhum canal inteiro aprovado. Pesquise acima e toque em Aprovar.</p>'}
    </section>

    <section class="painel">
      <h2>Vídeos avulsos de ${nome} · ${d.videos.length}</h2>
      ${d.videos.length ? `<ul class="lista-videos lista-videos--solta">${d.videos.map((v) => `
        <li data-video="${esc(v.id)}">
          <img src="${miniatura(v.id)}" alt="" loading="lazy" referrerpolicy="no-referrer">
          <span>${esc(v.titulo)}<small>${esc(v.canal)}${v.duracao ? ` · ${duracao(v.duracao)}` : ''}</small></span>
          <button class="tl-btn tl-btn--contorno" data-acao="tirar-video">Tirar</button>
        </li>`).join('')}</ul>`
        : '<p class="ajuda">Nenhum vídeo avulso. Na pesquisa, escolha "Vídeos" para aprovar um vídeo sem liberar o canal todo.</p>'}
    </section>

    <section class="painel">
      <h2>Perfil</h2>
      <form class="campo-linha" id="form-perfil">
        <input class="campo" id="nome-perfil" maxlength="30" required value="${nome}" aria-label="Nome do perfil">
        <div class="cores" role="radiogroup" aria-label="Cor do perfil">${['sol', 'rosa', 'coral', 'ceu', 'superficie-ceu'].map((c) => `
          <label class="cor"><input type="radio" name="cor" value="${c}" ${c === d.perfil.cor ? 'checked' : ''}>
          <span style="background:var(--${c})" aria-label="${c}"></span></label>`).join('')}</div>
        <button class="tl-btn tl-btn--contorno" type="submit">Salvar</button>
        <button class="tl-btn tl-btn--contorno" type="button" data-acao="apagar-perfil">Apagar perfil</button>
      </form>
      <p class="aviso" id="status-perfil" role="status" hidden></p>
    </section>

    <section class="painel">
      <h2>Conta deste aparelho</h2>
      <p class="ajuda">Os perfis e as aprovações ficam guardados em <strong>${esc(usuario()?.email || 'sua conta Google')}</strong> e aparecem em todo aparelho conectado a ela.</p>
      <div class="campo-linha" id="conta"><button class="tl-btn tl-btn--contorno" type="button" data-acao="desconectar">Desconectar este aparelho</button></div>
    </section>

    <section class="painel">
      <h2>Trocar PIN</h2>
      <form class="campo-linha" id="form-pin">
        <input class="campo campo--pin" id="pin-atual" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="Atual" aria-label="PIN atual" autocomplete="off">
        <input class="campo campo--pin" id="pin-novo" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="Novo" aria-label="PIN novo" autocomplete="off">
        <button class="tl-btn tl-btn--contorno" type="submit">Trocar</button>
      </form>
      <p class="aviso" id="status-pin" role="status" hidden></p>
    </section>
  </div>`;
  if (pais$.resultados) desenharResultados();
  ligarPainel(d);
}

function primeiroPerfil() {
  $app.innerHTML = `<div class="pais">
    <header class="pais__topo"><div><p class="rotulo">Área dos pais</p><h1>Crie o primeiro perfil</h1></div></header>
    <section class="painel">
      <h2>Quem vai usar a Telinha?</h2>
      <form class="campo-linha" id="form-novo">
        <input class="campo" id="nome-novo" maxlength="30" required placeholder="Nome da criança" aria-label="Nome da criança">
        <button class="tl-btn tl-btn--ceu" type="submit">${SVG.mais} Criar perfil</button>
      </form>
      <p class="ajuda">Cada perfil tem os próprios canais, vídeos e favoritos. Dá para criar outros depois.</p>
      <p class="aviso" id="status-novo" role="status" hidden></p>
    </section></div>`;
  document.getElementById('form-novo').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const p = await api('/pais/perfis', { method: 'POST', body: { nome: document.getElementById('nome-novo').value } });
      pais$.perfil = p.id;
      painelPais();
    } catch (err) { const s = document.getElementById('status-novo'); s.textContent = err.message; s.hidden = false; }
  });
  document.getElementById('nome-novo').focus();
}

function linhaCanal(c) {
  const meta = [`${c.videos} vídeos`, c.bloqueados ? `${c.bloqueados} bloqueados` : '', haQuanto(c.atualizado_em)].filter(Boolean).join(' · ');
  return `<li data-canal="${esc(c.id)}">
    <div class="linha-canal">
      ${avatar(c, 'linha-canal__avatar')}
      <div class="linha-canal__texto">
        <p class="linha-canal__nome">${esc(c.nome)}</p>
        <p class="linha-canal__meta">${esc(meta)}</p>
        ${c.erro ? '<p class="linha-canal__erro">A última atualização falhou. Tente "Atualizar canais" mais tarde.</p>' : ''}
      </div>
      <div class="linha-canal__acoes">
        <button class="tl-btn tl-btn--contorno" data-acao="videos" aria-expanded="false">Vídeos</button>
        <button class="tl-btn tl-btn--contorno" data-acao="remover">Tirar</button>
      </div>
    </div>
    <div class="videos-canal"></div>
  </li>`;
}

function desenharResultados() {
  const caixa = document.getElementById('resultados');
  const r = pais$.resultados;
  if (!r.itens.length) { caixa.innerHTML = '<p class="ajuda">Nada encontrado. Tente outras palavras.</p>'; return; }
  const botao = (i) => i.aprovado
    ? '<button class="tl-btn tl-btn--contorno" disabled>Aprovado</button>'
    : `<button class="tl-btn tl-btn--ceu" data-aprovar="${esc(i.id)}">${SVG.mais} Aprovar</button>`;
  if (r.tipo === 'canais') {
    caixa.innerHTML = `<ul class="lista-canais resultados">${r.itens.map((i) => `<li><div class="linha-canal">
      <span class="linha-canal__avatar" style="background:var(--superficie-ceu)">${i.avatar ? `<img src="${esc(i.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc(i.nome.charAt(0))}</span>
      <div class="linha-canal__texto"><p class="linha-canal__nome">${esc(i.nome)}</p>
        <p class="linha-canal__meta">${i.inscritos ? `${numero(i.inscritos)} inscritos` : 'Inscritos não informados'}${i.descricao ? ` · ${esc(i.descricao)}` : ''}</p></div>
      <div class="linha-canal__acoes">
        <a class="tl-btn tl-btn--contorno" href="https://www.youtube.com/channel/${encodeURIComponent(i.id)}" target="_blank" rel="noopener">Ver no YouTube</a>
        ${botao(i)}</div></div></li>`).join('')}</ul>`;
  } else {
    caixa.innerHTML = `<ul class="grade-resultados">${r.itens.map((i) => `<li>
      <a href="https://www.youtube.com/watch?v=${encodeURIComponent(i.id)}" target="_blank" rel="noopener" class="res-thumb">
        <img src="${miniatura(i.id)}" alt="" loading="lazy" referrerpolicy="no-referrer">${i.duracao ? `<span class="tl-video__dur">${duracao(i.duracao)}</span>` : ''}</a>
      <p class="res-titulo">${esc(i.titulo)}</p><p class="linha-canal__meta">${esc(i.canal || '')}</p>
      ${botao(i)}</li>`).join('')}</ul>`;
  }
}

function ligarPainel(d) {
  const status = (id, texto) => { const el = document.getElementById(id); el.textContent = texto; el.hidden = !texto; };
  const raiz = $app.querySelector('.pais');

  document.getElementById('form-pesquisa').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pais$.termo = document.getElementById('termo').value.trim();
    const caixa = document.getElementById('resultados');
    caixa.innerHTML = '<p class="aviso">Pesquisando no YouTube…</p>';
    try {
      const r = await api(`/pais/pesquisa?${new URLSearchParams({ q: pais$.termo, tipo: pais$.tipo, perfil: pais$.perfil })}`);
      pais$.resultados = { tipo: pais$.tipo, itens: r.itens };
      desenharResultados();
    } catch (err) { caixa.innerHTML = `<p class="aviso">${esc(err.message)}</p>`; }
  });

  document.getElementById('form-link').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const botao = ev.target.querySelector('button');
    botao.disabled = true;
    status('status-aprovar', 'Lendo o link. Isso leva alguns segundos…');
    try {
      const r = await api(`/pais/perfis/${pais$.perfil}/canais`, { method: 'POST', body: { link: document.getElementById('link').value } });
      await painelPais();
      status('status-aprovar', r.tipo === 'video' ? `Vídeo aprovado: ${r.titulo}.` : `${r.nome} aprovado, com ${r.videos} vídeos.`);
    } catch (err) { status('status-aprovar', err.message); botao.disabled = false; }
  });

  document.getElementById('form-perfil').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const cor = ev.target.querySelector('input[name="cor"]:checked')?.value;
    try {
      await api(`/pais/perfis/${pais$.perfil}`, { method: 'PATCH', body: { nome: document.getElementById('nome-perfil').value, cor } });
      await painelPais();
      status('status-perfil', 'Perfil salvo.');
    } catch (err) { status('status-perfil', err.message); }
  });

  document.getElementById('form-pin').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await api('/pais/pin/trocar', { method: 'POST', body: { atual: document.getElementById('pin-atual').value, novo: document.getElementById('pin-novo').value } });
      ev.target.reset();
      status('status-pin', 'PIN trocado.');
    } catch (err) { status('status-pin', err.message); }
  });

  raiz.addEventListener('click', async (ev) => {
    const aba = ev.target.closest('[data-aba]');
    if (aba) { pais$.perfil = aba.dataset.aba; pais$.resultados = null; return painelPais(); }
    const tipo = ev.target.closest('[data-tipo]');
    if (tipo) {
      pais$.tipo = tipo.dataset.tipo;
      raiz.querySelectorAll('[data-tipo]').forEach((b) => b.setAttribute('aria-pressed', String(b === tipo)));
      if (document.getElementById('termo').value.trim().length >= 2) document.getElementById('form-pesquisa').requestSubmit();
      return;
    }
    const aprovar = ev.target.closest('[data-aprovar]');
    if (aprovar) {
      const id = aprovar.dataset.aprovar;
      aprovar.disabled = true;
      aprovar.textContent = 'Aprovando…';
      try {
        if (pais$.resultados.tipo === 'canais') await api(`/pais/perfis/${pais$.perfil}/canais`, { method: 'POST', body: { canal_id: id } });
        else await api(`/pais/perfis/${pais$.perfil}/videos`, { method: 'POST', body: { video_id: id } });
        pais$.resultados.itens.forEach((i) => { if (i.id === id) i.aprovado = true; });
        await painelPais();
        document.getElementById('resultados')?.scrollIntoView({ block: 'start' });
      } catch (err) { aprovar.disabled = false; aprovar.textContent = 'Aprovar'; status('status-aprovar', err.message); }
      return;
    }
    const b = ev.target.closest('button[data-acao]');
    if (!b) return;
    const li = b.closest('[data-canal]');
    const acao = b.dataset.acao;
    if (acao === 'sair') { await api('/pais/sair', { method: 'POST' }); location.hash = '#/'; }
    if (acao === 'novo-perfil') {
      b.outerHTML = `<form class="aba aba--form" id="form-aba"><input class="campo" id="nome-aba" maxlength="30" required placeholder="Nome" aria-label="Nome do novo perfil">
        <button class="tl-btn tl-btn--ceu" type="submit">Criar</button></form>`;
      const f = document.getElementById('form-aba');
      document.getElementById('nome-aba').focus();
      f.addEventListener('submit', async (e2) => {
        e2.preventDefault();
        try { const p = await api('/pais/perfis', { method: 'POST', body: { nome: document.getElementById('nome-aba').value } }); pais$.perfil = p.id; painelPais(); }
        catch (err) { status('status-perfil', err.message); }
      });
    }
    if (acao === 'apagar-perfil') {
      b.outerHTML = `<span class="confirmar">Apagar ${esc(d.perfil.nome)}, com aprovações, favoritos e histórico?
        <button class="tl-btn tl-btn--ceu" type="button" data-acao="apagar-sim">Apagar</button>
        <button class="tl-btn tl-btn--contorno" type="button" data-acao="cancelar">Cancelar</button></span>`;
    }
    if (acao === 'desconectar') {
      b.outerHTML = `<span class="confirmar">Desconectar? A Telinha deste aparelho fica vazia até um adulto entrar de novo.
        <button class="tl-btn tl-btn--ceu" type="button" data-acao="desconectar-sim">Desconectar</button>
        <button class="tl-btn tl-btn--contorno" type="button" data-acao="cancelar">Cancelar</button></span>`;
    }
    if (acao === 'desconectar-sim') { await api('/pais/sair', { method: 'POST' }); await sair(); location.hash = '#/'; rotear(); }
    if (acao === 'apagar-sim') { await api(`/pais/perfis/${pais$.perfil}`, { method: 'DELETE' }); pais$.perfil = null; painelPais(); }
    if (acao === 'cancelar' || acao === 'remover-nao') painelPais();
    if (acao === 'atualizar') {
      b.disabled = true;
      await api('/pais/atualizar', { method: 'POST' });
      b.insertAdjacentHTML('afterend', '<span class="ajuda" style="margin:0">Atualizando em segundo plano.</span>');
    }
    if (acao === 'tirar-video') {
      await api(`/pais/perfis/${pais$.perfil}/videos/${encodeURIComponent(b.closest('[data-video]').dataset.video)}`, { method: 'DELETE' });
      painelPais();
    }
    if (acao === 'remover') {
      b.parentElement.innerHTML = `<span class="confirmar">Tirar este canal de ${esc(d.perfil.nome)}?
        <button class="tl-btn tl-btn--ceu" data-acao="remover-sim">Tirar</button>
        <button class="tl-btn tl-btn--contorno" data-acao="remover-nao">Cancelar</button></span>`;
    }
    if (acao === 'remover-sim') { await api(`/pais/perfis/${pais$.perfil}/canais/${encodeURIComponent(li.dataset.canal)}`, { method: 'DELETE' }); painelPais(); }
    if (acao === 'videos') {
      const caixa = li.querySelector('.videos-canal');
      const aberto = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!aberto));
      if (aberto) { caixa.innerHTML = ''; return; }
      const r = await api(`/pais/canais/${encodeURIComponent(li.dataset.canal)}/videos`);
      caixa.innerHTML = `<p class="ajuda">Bloquear tira o vídeo de todos os perfis.</p><ul class="lista-videos">${r.videos.map((v) => `
        <li class="${v.bloqueado ? 'bloqueado' : ''}">
          <img src="${miniatura(v.id)}" alt="" loading="lazy" referrerpolicy="no-referrer">
          <span>${esc(v.titulo)}${v.duracao ? ` · ${duracao(v.duracao)}` : ''}</span>
          <label class="interruptor"><input type="checkbox" data-bloquear="${esc(v.id)}" ${v.bloqueado ? 'checked' : ''}> Bloqueado</label>
        </li>`).join('')}</ul>`;
    }
  });

  raiz.addEventListener('change', async (ev) => {
    const caixa = ev.target.closest('[data-bloquear]');
    if (!caixa) return;
    caixa.closest('li').classList.toggle('bloqueado', caixa.checked);
    try {
      await api(`/pais/videos/${encodeURIComponent(caixa.dataset.bloquear)}`, { method: 'PUT', body: { bloqueado: caixa.checked } });
    } catch (err) { caixa.checked = !caixa.checked; caixa.closest('li').classList.toggle('bloqueado', caixa.checked); }
  });
}

/* ---------- primeira vez no aparelho: o adulto entra com a conta Google ---------- */

function telaEntrar() {
  document.body.classList.add('modo-pais');
  $app.innerHTML = `<div class="portao-tela"><div class="tl-portao entrar" role="dialog" aria-label="Entrar">
    <img class="entrar__mascote" src="${ICONE}" alt="">
    <p class="tl-portao__rotulo">Para adultos</p>
    <h2 class="tl-portao__titulo">Bem-vindo à Telinha</h2>
    <p class="ajuda">Os perfis, canais aprovados e favoritos ficam guardados na sua conta Google. Só um adulto faz isso, uma vez em cada aparelho.</p>
    <button class="tl-btn tl-btn--ceu" data-acao="google">${SVG.google} Entrar com Google</button>
    <p class="tl-portao__erro" role="alert"></p>
  </div></div>`;
  const botao = $app.querySelector('[data-acao="google"]');
  botao.focus();
  botao.addEventListener('click', async () => {
    botao.disabled = true;
    try { await entrarComGoogle(); rotear(); } catch (e) {
      console.error('Falha ao entrar:', e?.code, e?.message);
      botao.disabled = false;
      const cancelou = /cancel|closed|popup-closed/i.test(String(e?.code || e?.message));
      $app.querySelector('.tl-portao__erro').textContent = cancelou ? '' : 'Não consegui entrar. Tente de novo.';
    }
  });
}

/* ---------- rotas ---------- */

async function rotear() {
  pararPlayer();
  teclasPortao = null;
  document.body.classList.remove('modo-pais');
  const h = location.hash.replace(/^#/, '') || '/';
  const partes = h.split('/').filter(Boolean);
  try {
    if (!configurado) { $app.innerHTML = vazio('Falta configurar o Firebase.', '<p class="tl-portao__aviso">Veja cliente/.env.exemplo.</p>'); return; }
    await quandoPronto();
    if (!usuario()) { telaEntrar(); return; }
    if (partes[0] === 'pais') await telaPais();
    else if (partes[0] === 'perfis') await garantirPerfil(true);
    else if (!(await garantirPerfil())) { /* mostrou a escolha de perfil ou o aviso */ }
    else if (partes[0] === 'v' && partes[1]) await telaVideo(decodeURIComponent(partes[1]));
    else if (partes[0] === 'canal' && partes[1]) await telaCanal(decodeURIComponent(partes[1]));
    else await telaInicio();
  } catch (err) {
    $app.innerHTML = topoNavegacao() + vazio(esc(err.message || 'Não consegui abrir essa tela.'));
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', rotear);
rotear();
