'use strict';
/* Telinha — interface da criança e área dos pais. Sem framework; rotas por hash. */

const $app = document.getElementById('app');
const ICONE = 'icone.svg';

const SVG = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5z"/></svg>',
  coracao: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></svg>',
  casa: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6.5 8 6.5"/><path d="M6 10v9.5h12V10"/><path d="M10 19.5v-5h4v5"/></svg>',
  cadeado: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
  voltar: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6l-6 6 6 6"/></svg>',
  denovo: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12a7 7 0 1 0 2.1-5"/><path d="M5 4.5V8h3.5"/></svg>',
  mais: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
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

async function api(caminho, opcoes = {}) {
  const r = await fetch('/api' + caminho, {
    credentials: 'same-origin',
    headers: opcoes.body ? { 'Content-Type': 'application/json' } : {},
    ...opcoes,
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
  });
  if (r.status === 204) return null;
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) {
    const erro = new Error(typeof dados.detail === 'string' ? dados.detail : 'Algo deu errado. Tente de novo.');
    erro.status = r.status;
    throw erro;
  }
  return dados;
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
    try { await api(`/favoritos/${encodeURIComponent(id)}`, { method: ligar ? 'PUT' : 'DELETE' }); } catch (e) { /* a próxima carga mostra o estado real */ }
    return;
  }
  if (ev.target.closest('[data-acao="voltar"]')) {
    ev.preventDefault();
    if (history.length > 1) history.back(); else location.hash = '#/';
  }
});

/* ---------- telas da criança ---------- */

async function telaInicio() {
  const d = await api('/inicio');
  const topo = `<header class="topo">
    <div class="topo__marca"><img src="${ICONE}" alt=""><h1 class="saudacao">Oi! O que vamos ver?</h1></div>
    <div class="topo__acoes"><a class="tl-btn tl-btn--contorno tl-btn--icone cadeado" href="#/pais" aria-label="Área dos pais">${SVG.cadeado}</a></div>
  </header>`;
  if (!d.canais.length) {
    $app.innerHTML = topo + vazio('Ainda não tem vídeos aqui.', '<p class="tl-portao__aviso">Chame um adulto para escolher os canais.</p>');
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
  const d = await api(`/canal/${encodeURIComponent(id)}`);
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
  const url = `/api/progresso/${encodeURIComponent(atual)}`;
  if (evento === 'saida' && navigator.sendBeacon) {
    navigator.sendBeacon(url, new Blob([JSON.stringify(corpo)], { type: 'application/json' }));
  } else {
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), keepalive: true }).catch(() => {});
  }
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
  const d = await api(`/video/${encodeURIComponent(id)}`);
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

async function painelPais() {
  teclasPortao = null;
  let d;
  try { d = await api('/pais/canais'); } catch (err) { if (err.status === 401) return telaPais(); throw err; }
  $app.innerHTML = `<div class="pais">
    <header class="pais__topo">
      <div><p class="rotulo">Área dos pais</p><h1>Canais aprovados</h1></div>
      <a class="tl-btn tl-btn--contorno" href="#/">${SVG.casa} Voltar para a Telinha</a>
      <button class="tl-btn tl-btn--contorno" data-acao="sair">${SVG.cadeado} Sair</button>
    </header>

    <section class="painel">
      <h2>Adicionar canal</h2>
      <form class="campo-linha" id="form-canal">
        <input class="campo" id="link-canal" name="link" type="url" inputmode="url" autocomplete="off" required
          placeholder="https://www.youtube.com/@nomedocanal" aria-label="Link do canal ou da playlist">
        <button class="tl-btn tl-btn--ceu" type="submit">${SVG.mais} Adicionar</button>
      </form>
      <p class="ajuda">Cole o link de um canal do YouTube (ou de uma playlist). Só os vídeos dele vão aparecer para a criança.</p>
      <p class="aviso" id="status-canal" role="status" hidden></p>
    </section>

    <section class="painel">
      <div class="campo-linha" style="align-items:center;margin-bottom:var(--espaco-2)">
        <h2 style="margin:0;flex:1">${d.canais.length} ${d.canais.length === 1 ? 'canal' : 'canais'}</h2>
        <button class="tl-btn tl-btn--contorno" data-acao="atualizar">${SVG.atualizar} Atualizar todos</button>
      </div>
      ${d.atualizando ? '<p class="aviso">Atualizando os canais agora. Recarregue em alguns segundos.</p>' : ''}
      ${d.canais.length ? `<ul class="lista-canais">${d.canais.map(linhaCanal).join('')}</ul>`
        : '<p class="ajuda">Nenhum canal ainda. Adicione o primeiro acima.</p>'}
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
  ligarPainel();
}

function linhaCanal(c) {
  const meta = [`${c.videos} vídeos`, c.bloqueados ? `${c.bloqueados} bloqueados` : '', haQuanto(c.atualizado_em)].filter(Boolean).join(' · ');
  return `<li data-canal="${esc(c.id)}">
    <div class="linha-canal">
      ${avatar(c, 'linha-canal__avatar')}
      <div class="linha-canal__texto">
        <p class="linha-canal__nome">${esc(c.nome)}</p>
        <p class="linha-canal__meta">${esc(meta)}</p>
        ${c.erro ? '<p class="linha-canal__erro">A última atualização falhou. Tente "Atualizar todos" mais tarde.</p>' : ''}
      </div>
      <div class="linha-canal__acoes">
        <button class="tl-btn tl-btn--contorno" data-acao="videos" aria-expanded="false">Vídeos</button>
        <button class="tl-btn tl-btn--contorno" data-acao="remover">Remover</button>
      </div>
    </div>
    <div class="videos-canal"></div>
  </li>`;
}

function ligarPainel() {
  const status = (id, texto) => { const el = document.getElementById(id); el.textContent = texto; el.hidden = !texto; };

  document.getElementById('form-canal').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const campo = document.getElementById('link-canal');
    const botao = ev.target.querySelector('button');
    botao.disabled = true;
    status('status-canal', 'Lendo o canal. Isso leva alguns segundos…');
    try {
      const r = await api('/pais/canais', { method: 'POST', body: { link: campo.value } });
      campo.value = '';
      await painelPais();
      status('status-canal', `${r.nome} foi adicionado com ${r.videos} vídeos.`);
    } catch (err) {
      status('status-canal', err.message);
      botao.disabled = false;
    }
  });

  document.getElementById('form-pin').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await api('/pais/pin/trocar', { method: 'POST', body: { atual: document.getElementById('pin-atual').value, novo: document.getElementById('pin-novo').value } });
      ev.target.reset();
      status('status-pin', 'PIN trocado.');
    } catch (err) { status('status-pin', err.message); }
  });

  $app.querySelector('.pais').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button[data-acao]');
    if (!b) return;
    const li = b.closest('[data-canal]');
    const acao = b.dataset.acao;
    if (acao === 'sair') { await api('/pais/sair', { method: 'POST' }); location.hash = '#/'; }
    if (acao === 'atualizar') {
      b.disabled = true;
      await api('/pais/atualizar', { method: 'POST' });
      b.insertAdjacentHTML('afterend', '<span class="ajuda" style="margin:0">Atualizando em segundo plano.</span>');
    }
    if (acao === 'remover') {
      const acoes = b.parentElement;
      acoes.innerHTML = `<span class="confirmar">Remover este canal e os vídeos dele?
        <button class="tl-btn tl-btn--ceu" data-acao="remover-sim">Remover</button>
        <button class="tl-btn tl-btn--contorno" data-acao="remover-nao">Cancelar</button></span>`;
    }
    if (acao === 'remover-sim') { await api(`/pais/canais/${encodeURIComponent(li.dataset.canal)}`, { method: 'DELETE' }); painelPais(); }
    if (acao === 'remover-nao') painelPais();
    if (acao === 'videos') {
      const caixa = li.querySelector('.videos-canal');
      const aberto = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!aberto));
      if (aberto) { caixa.innerHTML = ''; return; }
      const r = await api(`/pais/canais/${encodeURIComponent(li.dataset.canal)}/videos`);
      caixa.innerHTML = `<ul class="lista-videos">${r.videos.map((v) => `
        <li class="${v.bloqueado ? 'bloqueado' : ''}">
          <img src="${miniatura(v.id)}" alt="" loading="lazy" referrerpolicy="no-referrer">
          <span>${esc(v.titulo)}${v.duracao ? ` · ${duracao(v.duracao)}` : ''}</span>
          <label class="interruptor"><input type="checkbox" data-bloquear="${esc(v.id)}" ${v.bloqueado ? 'checked' : ''}> Bloqueado</label>
        </li>`).join('')}</ul>`;
    }
  });

  $app.querySelector('.pais').addEventListener('change', async (ev) => {
    const caixa = ev.target.closest('[data-bloquear]');
    if (!caixa) return;
    caixa.closest('li').classList.toggle('bloqueado', caixa.checked);
    try {
      await api(`/pais/videos/${encodeURIComponent(caixa.dataset.bloquear)}`, { method: 'PUT', body: { bloqueado: caixa.checked } });
    } catch (err) { caixa.checked = !caixa.checked; caixa.closest('li').classList.toggle('bloqueado', caixa.checked); }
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
    if (partes[0] === 'v' && partes[1]) await telaVideo(decodeURIComponent(partes[1]));
    else if (partes[0] === 'canal' && partes[1]) await telaCanal(decodeURIComponent(partes[1]));
    else if (partes[0] === 'pais') await telaPais();
    else await telaInicio();
  } catch (err) {
    $app.innerHTML = topoNavegacao() + vazio(esc(err.message || 'Não consegui abrir essa tela.'));
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', rotear);
rotear();
