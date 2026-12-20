(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const t$ = EP.seguro;
  const CHAVE = 'eletroporto-painel';
  let token = null, D = null, aba = 'inicio';
  try { token = sessionStorage.getItem(CHAVE); } catch {}
  const filtro = { busca: '', cat: '', ver: '' };

  /* ---------- utilidades ---------- */
  const reais = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const noCampo = (c) => (c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
  // "1.299,90", "1299.90", "1.299" e "1299" viram centavos; vazio vira null; o resto é erro
  const lerPreco = (s) => {
    let x = String(s).replace(/R\$|\s/g, '');
    if (!x) return null;
    if (x.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(x)) throw new Error('Confira o preço. Escreva assim: 129,90');
    const c = Math.round(x * 100);
    if (c < 1 || c > 99999999) throw new Error('Confira o preço. Deixe vazio para "valor a consultar".');
    return c;
  };
  const limpo = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const quando = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  let tempo;
  const recado = (texto, ruim) => {
    const r = $('#recado');
    r.textContent = texto; r.classList.toggle('ruim', !!ruim);
    try { r.hidePopover(); } catch {} // reabre por cima de qualquer janela
    try { r.showPopover(); } catch {}
    clearTimeout(tempo);
    tempo = setTimeout(() => { try { r.hidePopover(); } catch {} }, ruim ? 6000 : 2800);
  };

  const guardar = (v) => { token = v; try { if (v) sessionStorage.setItem(CHAVE, v); else sessionStorage.removeItem(CHAVE); } catch {} };
  const textoErro = (e) => (e.doBanco || !(e instanceof TypeError) ? e.message : 'Sem conexão com o banco. Confira a internet e tente de novo.');

  // toda ação devolve os dados atualizados, então a tela nunca fica diferente do banco
  const agir = async (acao, p = {}, ok) => {
    try {
      const r = await EP.chamar('painel', { p_token: token, p_acao: acao, p });
      if (r?.produtos) { D = r; desenhar(); }
      if (ok) recado(ok);
      return r || {};
    } catch (e) {
      if (e.status === 401) { guardar(null); fecharTudo(); mostrarPorta(textoErro(e)); } else recado(textoErro(e), true);
      return null;
    }
  };
  const fecharTudo = () => $$('dialog[open]').forEach((d) => d.close());

  const perguntar = (titulo, texto, botao, perigo = true) => new Promise((ok) => {
    const d = $('#confirma');
    d.innerHTML = `<form method="dialog"><h2>${t$(titulo)}</h2><p>${t$(texto)}</p><div class="ficha__fim"><button class="b" value="" autofocus>Cancelar</button><button class="b ${perigo ? 'b--erro' : 'b--azul'}" value="sim">${t$(botao)}</button></div></form>`;
    d.returnValue = '';
    d.onclose = () => ok(d.returnValue === 'sim');
    d.showModal();
  });

  /* ---------- login ---------- */
  const porta = $('#porta'), nome = $('#nome'), senha = $('#senha');
  const luzes = (cheio) => { $('#luz1').classList.toggle('on', !!nome.value); $('#luz2').classList.toggle('on', !!senha.value); $('#luz3').classList.toggle('on', !!cheio); };
  const mostrarPorta = (aviso = '') => {
    D = null; $('#painel').hidden = true; $('#area').innerHTML = ''; porta.hidden = false;
    senha.value = ''; $('#erroLogin').textContent = aviso; luzes(); (nome.value ? senha : nome).focus();
  };
  const mostrarPainel = () => { porta.hidden = true; $('#painel').hidden = false; senha.value = ''; aba = location.hash.slice(1) in ABAS ? location.hash.slice(1) : 'inicio'; desenhar(); };
  [nome, senha].forEach((i) => i.addEventListener('input', () => luzes()));
  $('#verSenha').addEventListener('click', (e) => {
    const ver = senha.type === 'password';
    senha.type = ver ? 'text' : 'password'; e.target.textContent = ver ? 'Esconder' : 'Mostrar'; e.target.setAttribute('aria-pressed', ver);
  });
  $('#entrar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('button[type=submit]', e.target), erro = $('#erroLogin');
    b.disabled = true; b.textContent = 'Entrando...'; erro.textContent = '';
    try {
      const r = await EP.chamar('entrar', { p_nome: nome.value, p_senha: senha.value });
      if (r.erro) throw new Error(r.erro);
      guardar(r.token); luzes(true);
      const [d] = await Promise.all([EP.chamar('painel', { p_token: token, p_acao: 'tudo' }), new Promise((k) => setTimeout(k, 650))]); // tempo de a sala acender
      D = d; mostrarPainel();
    } catch (x) { luzes(); erro.textContent = textoErro(x); senha.select(); }
    b.disabled = false; b.textContent = 'Entrar';
  });
  $('#sair').addEventListener('click', async () => { const k = token; guardar(null); mostrarPorta(); try { await EP.chamar('painel', { p_token: k, p_acao: 'sair' }); } catch {} });

  /* ---------- telas ---------- */
  const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const ABAS = {
    inicio: ['Início', 'M4 11 12 4l8 7M6 10v10h12V10M10 20v-6h4v6'],
    produtos: ['Produtos', 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.500 1 2.500h6c0-1 .2-1.700 1-2.500A6 6 0 0 0 12 3Z'],
    categorias: ['Categorias', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'],
    vendedores: ['Vendedores', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.500-6 8-6s8 2 8 6'],
    loja: ['Loja', 'M4 10v10h16V10M3 10l2-6h14l2 6ZM10 20v-5h4v5'],
  };
  const fundoDe = (cat) => D.categorias.find((c) => c.id === cat)?.fundo || 'claro';
  const imagem = (p, tam = 'pequena') => (p.foto ? `<img src="${EP.vazia}" data-foto="${p.foto}" data-tam="${tam}" alt="">` : p.img ? `<img src="assets/produtos/m/${t$(p.img)}" alt="" loading="lazy">` : '');
  const setas = (i, total, nomeItem) => `<button class="seta" type="button" data-mover="-1" aria-label="Subir ${t$(nomeItem)}"${i ? '' : ' disabled'}>↑</button><button class="seta" type="button" data-mover="1" aria-label="Descer ${t$(nomeItem)}"${i < total - 1 ? '' : ' disabled'}>↓</button>`;

  const tela = {
    inicio() {
      const p = D.produtos;
      const num = (n, texto, ir, ver = '') => `<button type="button" data-ir="${ir}" data-ver="${ver}"><strong>${n}</strong><span>${texto}</span></button>`;
      return `<div class="cabeca"><h1>Olá! Esta é a sua loja.</h1><div><button class="b b--sol" type="button" data-novo="produto">Novo produto</button></div></div>
        <div class="numeros">${num(p.filter((x) => x.ativo).length, 'produtos no site', 'produtos', 'site')}${num(p.filter((x) => !x.preco).length, 'sem preço', 'produtos', 'sem')}${num(p.filter((x) => x.esgotado).length, 'esgotados', 'produtos', 'esgotado')}${num(p.filter((x) => x.promo).length, 'em promoção', 'produtos', 'promo')}</div>`;
    },
    produtos() {
      return `<div class="cabeca"><h1>Produtos</h1><div><button class="b" type="button" data-novo="reajuste">Reajustar preços</button><button class="b b--sol" type="button" data-novo="produto">Novo produto</button></div></div>
        <div class="filtro"><input type="search" id="fBusca" placeholder="Buscar produto" aria-label="Buscar produto" value="${t$(filtro.busca)}">
        <select id="fCat" aria-label="Categoria"><option value="">Todas as categorias</option>${D.categorias.map((c) => `<option value="${t$(c.id)}"${c.id === filtro.cat ? ' selected' : ''}>${t$(c.nome)}</option>`).join('')}</select>
        <select id="fVer" aria-label="Situação">${[['', 'Todos'], ['site', 'No site'], ['fora', 'Fora do site'], ['sem', 'Sem preço'], ['promo', 'Em promoção'], ['esgotado', 'Esgotados']].map(([v, n]) => `<option value="${v}"${v === filtro.ver ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div id="listaProdutos">${listaProdutos()}</div>`;
    },
    categorias() {
      const l = D.categorias;
      return `<div class="cabeca"><h1>Categorias</h1><div><button class="b b--sol" type="button" data-novo="categoria">Nova categoria</button></div></div>
        <ul class="linhas">${l.map((c, i) => `<li class="simples" data-tipo="categorias" data-id="${t$(c.id)}"><div class="comcor"><i class="cor f-${c.fundo}"></i><div class="quem"><strong>${t$(c.nome)}</strong><span>${plural(D.produtos.filter((p) => p.cat === c.id).length, 'produto', 'produtos')}</span></div></div><div class="acoes">${setas(i, l.length, c.nome)}<button class="b b--mini" type="button" data-editar="categoria">Editar</button></div></li>`).join('')}</ul>
        <p class="conta">Categoria sem nenhum produto no site não aparece nos filtros.</p>`;
    },
    vendedores() {
      const l = D.vendedores;
      return `<div class="cabeca"><h1>Vendedores</h1><div><button class="b b--sol" type="button" data-novo="vendedor">Novo vendedor</button></div></div>
        <ul class="linhas">${l.map((v, i) => `<li class="simples${v.ativo ? '' : ' fora-do-site'}" data-tipo="vendedores" data-id="${t$(v.id)}"><div class="quem"><strong>${t$(v.nome)}</strong><span>${EP.telefone(v.zap)}${v.ativo ? '' : ' · fora do site'}</span></div><div class="acoes">${setas(i, l.length, v.nome)}<button class="b b--mini" type="button" data-editar="vendedor">Editar</button></div></li>`).join('')}</ul>`;
    },
    loja() {
      const a = D.ajustes, c = (id, rotulo, extra = '') => `<label>${rotulo}<input name="${id}" value="${t$(a[id])}" ${extra}></label>`;
      return `<div class="cabeca"><h1>Dados da loja</h1></div>
        <form class="folha" id="fLoja">${c('endereco', 'Endereço', 'maxlength="120"')}<div class="par">${c('cidade', 'Cidade e estado', 'maxlength="80"')}${c('cep', 'CEP', 'maxlength="12" inputmode="numeric"')}</div>
        ${c('magalu', 'Link da loja no Magalu', 'type="url" maxlength="300"')}${c('instagram', 'Link do Instagram', 'type="url" maxlength="300"')}
        <label>Aviso no fim do catálogo<textarea name="aviso" maxlength="200">${t$(a.aviso)}</textarea></label>
        <label class="chave"><input type="checkbox" name="mostrar_precos"${a.mostrar_precos !== false ? ' checked' : ''}><span>Mostrar os preços no site</span></label>
        <div><button class="b b--azul" type="submit">Salvar</button></div></form>
        <form class="folha" id="fSenha"><h2>Trocar a senha</h2><input type="text" autocomplete="username" hidden>
        <label>Senha atual<input type="password" name="atual" autocomplete="current-password" required></label>
        <div class="par"><label>Senha nova<input type="password" name="nova" autocomplete="new-password" minlength="8" maxlength="72" required></label><label>Repita a nova<input type="password" name="repete" autocomplete="new-password" required></label></div>
        <p class="erro" role="alert"></p><div><button class="b" type="submit">Trocar senha</button></div></form>
        <div class="folha"><h2>Cópia de segurança</h2><p>Baixa um arquivo com produtos, preços, categorias, e vendedores. As fotos enviadas não vão junto.</p><div><button class="b" type="button" id="copia">Baixar cópia</button></div></div>`;
    },
  };
  const filtrados = () => D.produtos.filter((p) => limpo(`${p.nome} ${p.descricao}`).includes(limpo(filtro.busca.trim())) && (!filtro.cat || p.cat === filtro.cat)
    && ({ '': true, site: p.ativo, fora: !p.ativo, sem: !p.preco, promo: !!p.promo, esgotado: p.esgotado })[filtro.ver]);
  const listaProdutos = () => {
    const l = filtrados(), livre = l.length === D.produtos.length;
    if (!l.length) return `<p class="linhas nada">${D.produtos.length ? 'Nenhum produto com esse filtro.' : 'Nenhum produto ainda. Toque em "Novo produto".'}</p>`;
    return `<ul class="linhas">${l.map((p, i) => `<li class="produto${p.ativo ? '' : ' fora-do-site'}" data-tipo="produtos" data-id="${t$(p.id)}"><div class="mini f-${fundoDe(p.cat)}${p.cheia ? ' cheia' : ''}">${imagem(p)}</div>
      <div class="quem"><strong>${t$(p.nome)}</strong><span>${t$(D.categorias.find((c) => c.id === p.cat)?.nome)}</span>${p.esgotado ? '<span class="marca">Esgotado</span>' : ''}${p.promo ? `<span class="marca marca--sol">Promoção ${reais(p.promo)}</span>` : ''}</div>
      <div class="preco"><input data-preco inputmode="decimal" value="${noCampo(p.preco)}" placeholder="consultar" aria-label="Preço de ${t$(p.nome)}"></div>
      <label class="chave"><input type="checkbox" data-ativo${p.ativo ? ' checked' : ''} aria-label="Mostrar ${t$(p.nome)} no site"><span>No site</span></label>
      <div class="acoes">${livre ? setas(i, l.length, p.nome) : ''}<button class="b b--mini" type="button" data-editar="produto">Editar</button></div></li>`).join('')}</ul>
      <p class="conta">${plural(l.length, 'produto', 'produtos')}${livre ? '. As setas mudam a ordem no site.' : '. Limpe os filtros para mudar a ordem.'}</p>`;
  };

  const desenhar = () => {
    if (!D) return;
    $('#nav').innerHTML = Object.entries(ABAS).map(([k, [n, d]]) => `<button type="button" data-ir="${k}"${k === aba ? ' aria-current="page"' : ''}>${ico(d)}<span>${n}</span></button>`).join('');
    $('#area').innerHTML = tela[aba]();
    EP.carregarFotos($('#area'));
  };
  const ir = (k) => { aba = k; history.replaceState(null, '', '#' + k); desenhar(); scrollTo(0, 0); $('#area').focus({ preventScroll: true }); };

  /* ---------- cliques ---------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !D) return;
    const li = b.closest('[data-id]'), d = b.dataset;
    if (d.ir) { if (d.ver !== undefined) Object.assign(filtro, { busca: '', cat: '', ver: d.ver }); ir(d.ir); }
    else if (d.novo) FICHAS[d.novo]();
    else if (d.editar) FICHAS[d.editar]({ produto: D.produtos, categoria: D.categorias, vendedor: D.vendedores }[d.editar].find((x) => x.id === li.dataset.id));
    else if (d.mover) {
      const { tipo, id } = li.dataset, ids = D[tipo].map((x) => x.id), i = ids.indexOf(id), j = i + +d.mover;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      $$('.seta').forEach((x) => { x.disabled = true; });
      if (!(await agir('ordenar', { tipo, ids }))) return desenhar();
      const linha = $(`[data-tipo="${tipo}"][data-id="${CSS.escape(id)}"]`);
      if (linha) ($(`[data-mover="${d.mover}"]:not(:disabled)`, linha) || $('.seta:not(:disabled)', linha))?.focus();
    } else if (b.id === 'copia') {
      const u = URL.createObjectURL(new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: u, download: `eletroporto-${new Date().toLocaleDateString('sv')}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
  });

  const area = $('#area');
  area.addEventListener('input', (e) => { if (e.target.id === 'fBusca') { filtro.busca = e.target.value; refazer(); } });
  const refazer = () => { $('#listaProdutos').innerHTML = listaProdutos(); EP.carregarFotos($('#listaProdutos')); };
  area.addEventListener('change', async (e) => {
    const i = e.target, id = i.closest('[data-id]')?.dataset.id;
    if (i.id === 'fCat') { filtro.cat = i.value; refazer(); }
    else if (i.id === 'fVer') { filtro.ver = i.value; refazer(); }
    else if (i.matches('[data-preco]')) {
      const p = D.produtos.find((x) => x.id === id);
      let preco;
      try { preco = lerPreco(i.value); } catch (x) { i.value = noCampo(p.preco); return recado(x.message, true); }
      if (preco === p.preco) { i.value = noCampo(preco); return; }
      // salva sem redesenhar a tela, para não tirar o cursor de quem já foi ao próximo preço
      const alvo = p.promo && !(preco > p.promo) ? ' A promoção foi retirada.' : '';
      try {
        const r = await EP.chamar('painel', { p_token: token, p_acao: 'preco', p: { id, preco } });
        D = r; i.value = noCampo(preco); recado((preco ? `${p.nome}: ${reais(preco)}.` : `${p.nome}: valor a consultar.`) + alvo);
        if (alvo) i.closest('li').querySelector('.marca--sol')?.remove();
      } catch (x) { if (x.status === 401) { guardar(null); mostrarPorta(textoErro(x)); } else { i.value = noCampo(p.preco); recado(textoErro(x), true); } }
    } else if (i.matches('[data-ativo]')) { const on = i.checked; i.disabled = true; if (!(await agir('ativo', { id, ativo: on }, on ? 'Apareceu no site' : 'Saiu do site'))) desenhar(); }
  });
  area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-preco]')) e.target.blur(); });
  area.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), b = $('[type=submit]', e.target);
    if (e.target.id === 'fLoja') {
      b.disabled = true;
      if (!(await agir('salvar_ajustes', { ...f, mostrar_precos: !!f.mostrar_precos }, 'Dados salvos'))) b.disabled = false;
    } else if (e.target.id === 'fSenha') {
      const erro = $('.erro', e.target); erro.textContent = '';
      if (f.nova !== f.repete) { erro.textContent = 'As duas senhas novas estão diferentes.'; return; }
      b.disabled = true;
      if (!(await agir('trocar_senha', { atual: f.atual, nova: f.nova }, 'Senha trocada'))) b.disabled = false;
    }
  });

  /* ---------- fotos: reduz no aparelho antes de enviar ---------- */
  const tirarFundo = (cx, n) => { // apaga só o branco ligado às bordas; branco de dentro do produto fica
    const im = cx.getImageData(0, 0, n, n), d = im.data, visto = new Uint8Array(n * n), fila = [];
    const por = (x, y) => { const k = y * n + x; if (x >= 0 && y >= 0 && x < n && y < n && !visto[k] && (d[k * 4 + 3] < 10 || Math.min(d[k * 4], d[k * 4 + 1], d[k * 4 + 2]) > 236)) { visto[k] = 1; fila.push(k); } };
    for (let i = 0; i < n; i++) { por(i, 0); por(i, n - 1); por(0, i); por(n - 1, i); }
    while (fila.length) { const k = fila.pop(), x = k % n, y = (k / n) | 0; d[k * 4 + 3] = 0; por(x + 1, y); por(x - 1, y); por(x, y + 1); por(x, y - 1); }
    // amacia a borda do recorte
    for (let k = 0; k < n * n; k++) if (!visto[k] && d[k * 4 + 3]) { const x = k % n; if ((x && visto[k - 1]) || (x < n - 1 && visto[k + 1]) || visto[k - n] || visto[k + n]) d[k * 4 + 3] = Math.min(d[k * 4 + 3], 140); }
    cx.putImageData(im, 0, 0);
  };
  const preparar = async (arquivo, semBranco) => {
    const url = URL.createObjectURL(arquivo), img = new Image();
    try { img.src = url; await img.decode(); } catch { throw new Error('Não consegui abrir essa foto. Use JPG, PNG ou WebP.'); } finally { URL.revokeObjectURL(url); }
    const N = 760, c = Object.assign(document.createElement('canvas'), { width: N, height: N }), cx = c.getContext('2d', { willReadFrequently: true });
    const desenha = (cheia) => { const f = Math[cheia ? 'max' : 'min'](N / img.naturalWidth, N / img.naturalHeight), w = img.naturalWidth * f, h = img.naturalHeight * f; cx.clearRect(0, 0, N, N); cx.imageSmoothingQuality = 'high'; cx.drawImage(img, (N - w) / 2, (N - h) / 2, w, h); };
    desenha(false);
    if (semBranco) tirarFundo(cx, N);
    const a = cx.getImageData(0, 0, N, N).data;
    let vazios = 0; for (let i = 3; i < a.length; i += 4) if (a[i] < 20) vazios++;
    // foto comum, sem transparência: cobre o cartão inteiro em vez de virar um quadrado solto no meio
    const area1 = img.naturalWidth * img.naturalHeight * Math.min(N / img.naturalWidth, N / img.naturalHeight) ** 2, cheia = vazios <= N * N - area1 + N * 4;
    if (cheia) desenha(true);
    const exporta = (tela) => { let u = tela.toDataURL('image/webp', .86); if (!u.startsWith('data:image/webp')) u = cheia ? tela.toDataURL('image/jpeg', .86) : tela.toDataURL('image/png'); return u; };
    const m = Object.assign(document.createElement('canvas'), { width: 440, height: 440 }), mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high'; mx.drawImage(c, 0, 0, 440, 440);
    return { grande: exporta(c), pequena: exporta(m), cheia };
  };

  /* ---------- janelas de edição ---------- */
  const ficha = $('#ficha');
  let mexeu = false, salvando = false;
  const abrirFicha = (html, curta) => { ficha.classList.toggle('ficha--curta', !!curta); ficha.innerHTML = `<form novalidate>${html}</form>`; mexeu = false; ficha.showModal(); ficha.scrollTop = 0; };
  const fechar = async () => { if (salvando) return; if (!mexeu || await perguntar('Sair sem salvar?', 'O que você mudou aqui vai se perder.', 'Sair sem salvar')) ficha.close(); };
  ficha.addEventListener('input', () => { mexeu = true; });
  ficha.addEventListener('cancel', (e) => { if (e.target === ficha) { e.preventDefault(); fechar(); } }); // cancelar a escolha da foto também dispara "cancel"
  ficha.addEventListener('click', (e) => { if (e.target.closest('[data-fechar]')) fechar(); });
  addEventListener('beforeunload', (e) => { if (ficha.open && mexeu) e.preventDefault(); });
  const fim = (apagar, salvar = 'Salvar') => `<p class="erro" role="alert"></p><div class="ficha__fim">${apagar ? `<button class="b b--quieto" type="button" data-apagar>${apagar}</button>` : ''}<button class="b" type="button" data-fechar>Cancelar</button><button class="b b--azul" type="submit">${salvar}</button></div>`;
  const aoSalvar = (monta) => {
    ficha.firstChild.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (salvando) return;
      const b = $('[type=submit]', ficha), erro = $('.erro', ficha), rotulo = b.textContent;
      erro.textContent = ''; salvando = true; b.disabled = true; b.textContent = 'Salvando...';
      try { if (await monta(Object.fromEntries(new FormData(e.target)))) ficha.close(); } catch (x) { erro.textContent = textoErro(x); erro.scrollIntoView({ block: 'nearest' }); }
      salvando = false; b.disabled = false; b.textContent = rotulo;
    });
  };
  // dentro da janela, o erro aparece nela mesma
  const gravar = async (acao, p, ok) => {
    try { const r = await EP.chamar('painel', { p_token: token, p_acao: acao, p }); if (r?.produtos) { D = r; desenhar(); } if (ok) recado(ok); return r; } catch (e) {
      if (e.status === 401) { guardar(null); salvando = false; fecharTudo(); mostrarPorta(textoErro(e)); return null; }
      throw e;
    }
  };
  const apagar = (titulo, texto, acao, id, ok) => $('[data-apagar]', ficha)?.addEventListener('click', async () => {
    if (!(await perguntar(titulo, texto, 'Apagar'))) return;
    try { if (await gravar(acao, { id }, ok)) ficha.close(); } catch (x) { $('.erro', ficha).textContent = textoErro(x); }
  });

  const FICHAS = {
    produto(p) {
      const novo = !p;
      if (novo && !D.categorias.length) return recado('Crie uma categoria antes.', true);
      p ||= { nome: '', descricao: '', cat: filtro.cat || D.categorias[0].id, preco: null, promo: null, ativo: true };
      let foto = null, arquivo = null;
      const liga = (n, txt, on) => `<label class="chave"><input type="checkbox" name="${n}"${on ? ' checked' : ''}><span>${txt}</span></label>`;
      abrirFicha(`<h2>${novo ? 'Novo produto' : 'Editar produto'}</h2><div class="dois"><div>
        <label class="solta" id="solta"><span id="verFoto"></span><input type="file" id="arquivo" accept="image/*" aria-label="Foto do produto"></label>
        <label class="chave" id="branco" hidden><input type="checkbox" id="semBranco"><span>Tirar o fundo branco</span></label>
        <p class="dica">Toque ou arraste uma foto. Com fundo transparente ou branco fica melhor.</p><div class="previa" id="previa"></div></div>
        <div class="campos"><label>Nome<input name="nome" maxlength="80" value="${t$(p.nome)}" required></label>
        <label>Descrição curta<textarea name="descricao" maxlength="200">${t$(p.descricao)}</textarea></label>
        <label>Categoria<select name="cat">${D.categorias.map((c) => `<option value="${t$(c.id)}"${c.id === p.cat ? ' selected' : ''}>${t$(c.nome)}</option>`).join('')}</select></label>
        <div class="par"><label>Preço<input name="preco" inputmode="decimal" placeholder="129,90" value="${noCampo(p.preco)}"></label><label>Promoção<input name="promo" inputmode="decimal" placeholder="99,90" value="${noCampo(p.promo)}"></label></div>
        <p class="dica">Sem preço, aparece como "valor a consultar". Na promoção, o preço normal fica riscado.</p>
        <div>${liga('ativo', 'Mostrar no site', p.ativo)}${liga('esgotado', 'Esgotado', p.esgotado)}${liga('largo', 'Cartão grande, para dar destaque', p.largo)}</div></div></div>${fim(novo ? '' : 'Apagar produto')}`);
      const f = ficha.firstChild, solta = $('#solta');
      const previa = () => {
        const v = Object.fromEntries(new FormData(f));
        let a = null, b = null; try { a = lerPreco(v.preco); b = lerPreco(v.promo); } catch {}
        const ch = foto ? foto.cheia : p.cheia;
        solta.className = `solta f-${fundoDe(v.cat)}${ch ? ' cheia' : ''}`;
        $('#previa').innerHTML = `<strong>${t$(v.nome || 'Nome do produto')}</strong><span>${t$(v.descricao)}</span><b>${a ? (b && b < a ? `<s>${reais(a)}</s>${reais(b)}` : reais(a)) : 'Valor a consultar'}</b>`;
      };
      const mostrar = () => {
        const s = $('#verFoto'); s.style.display = 'contents';
        s.innerHTML = foto ? `<img src="${foto.grande}" alt="">` : imagem(p, 'grande') || '<p>Escolher foto</p>';
        EP.carregarFotos(s); previa();
      };
      let vez = 0;
      const usar = async () => {
        const eu = ++vez;
        try { const r = await preparar(arquivo, $('#semBranco').checked); if (eu === vez) { foto = r; mexeu = true; $('.erro', f).textContent = ''; mostrar(); } } catch (x) { $('.erro', f).textContent = x.message; }
      };
      const receber = (a) => { if (!a) return; if (!a.type.startsWith('image/')) { $('.erro', f).textContent = 'Escolha um arquivo de imagem.'; return; } arquivo = a; $('#branco').hidden = false; usar(); };
      $('#arquivo').addEventListener('change', (e) => receber(e.target.files[0]));
      $('#semBranco').addEventListener('change', usar);
      ['dragenter', 'dragover'].forEach((n) => solta.addEventListener(n, (e) => { e.preventDefault(); solta.classList.add('arrasta'); }));
      ['dragleave', 'drop'].forEach((n) => solta.addEventListener(n, (e) => { e.preventDefault(); solta.classList.remove('arrasta'); }));
      solta.addEventListener('drop', (e) => receber(e.dataTransfer.files[0]));
      f.addEventListener('input', previa);
      mostrar();
      aoSalvar(async (v) => {
        if (!v.nome.trim()) throw new Error('Escreva o nome do produto.');
        const preco = lerPreco(v.preco), promo = lerPreco(v.promo);
        if (promo && !(promo < preco)) throw new Error('A promoção precisa ser menor que o preço normal.');
        let id = p.foto || null, cheia = !!p.cheia;
        if (foto) { foto.id ||= (await gravar('enviar_foto', { grande: foto.grande, pequena: foto.pequena }))?.foto; if (!foto.id) return false; id = foto.id; cheia = foto.cheia; }
        return gravar('salvar_produto', { id: p.id, nome: v.nome, descricao: v.descricao, cat: v.cat, preco, promo, foto: id, cheia, ativo: !!v.ativo, esgotado: !!v.esgotado, largo: !!v.largo }, novo ? 'Produto criado' : 'Produto salvo');
      });
      apagar(`Apagar ${p.nome}?`, 'Ele sai do site e não dá para recuperar. Se for só por um tempo, desligue "Mostrar no site".', 'excluir_produto', p.id, 'Produto apagado');
    },
    categoria(c) {
      const novo = !c; c ||= { nome: '', fundo: 'claro' };
      abrirFicha(`<h2>${novo ? 'Nova categoria' : 'Editar categoria'}</h2><label>Nome<input name="nome" maxlength="40" value="${t$(c.nome)}"></label>
        <fieldset class="fundos"><legend>Fundo dos cartões</legend>${[['claro', 'Claro'], ['noite', 'Escuro'], ['azul', 'Azul'], ['amarelo', 'Amarelo']].map(([v, n]) => `<label><input type="radio" name="fundo" value="${v}"${v === c.fundo ? ' checked' : ''}><i class="f-${v}"></i>${n}</label>`).join('')}</fieldset>${fim(novo ? '' : 'Apagar')}`, true);
      aoSalvar((v) => gravar('salvar_categoria', { id: c.id, ...v }, 'Categoria salva'));
      apagar(`Apagar ${c.nome}?`, 'A categoria some dos filtros do site.', 'excluir_categoria', c.id, 'Categoria apagada');
    },
    vendedor(v0) {
      const novo = !v0; v0 ||= { nome: '', zap: '', ativo: true };
      abrirFicha(`<h2>${novo ? 'Novo vendedor' : 'Editar vendedor'}</h2><label>Nome<input name="nome" maxlength="40" value="${t$(v0.nome)}"></label>
        <label>WhatsApp com DDD<input name="zap" type="tel" inputmode="tel" placeholder="(38) 9 9999-9999" value="${t$(v0.zap && EP.telefone(v0.zap))}"></label>
        <label class="chave"><input type="checkbox" name="ativo"${v0.ativo ? ' checked' : ''}><span>Mostrar no site</span></label>${fim(novo ? '' : 'Apagar')}`, true);
      aoSalvar((v) => {
        let z = v.zap.replace(/\D/g, ''); if (z.length <= 11) z = '55' + z;
        return gravar('salvar_vendedor', { id: v0.id, nome: v.nome, zap: z, ativo: !!v.ativo }, 'Vendedor salvo');
      });
      apagar(`Apagar ${v0.nome}?`, 'O contato sai do site.', 'excluir_vendedor', v0.id, 'Vendedor apagado');
    },
    reajuste() {
      abrirFicha(`<h2>Reajustar preços</h2><label>Quanto, em %<input name="pct" inputmode="decimal" placeholder="10 para subir, -10 para baixar"></label>
        <label>Em quais produtos<select name="cat"><option value="">Todos</option>${D.categorias.map((c) => `<option value="${t$(c.id)}">${t$(c.nome)}</option>`).join('')}</select></label><p class="dica" id="exemplo">Produtos sem preço não mudam.</p>${fim('', 'Reajustar')}`, true);
      const ler = () => { const n = parseFloat($('[name=pct]', ficha).value.replace('%', '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
      const alvo = () => D.produtos.filter((p) => p.preco && (!$('[name=cat]', ficha).value || p.cat === $('[name=cat]', ficha).value));
      ficha.firstChild.addEventListener('input', () => { const n = ler(), l = alvo(); $('#exemplo').textContent = n && l.length ? `${plural(l.length, 'produto muda', 'produtos mudam')}. Exemplo: ${l[0].nome} vai de ${reais(l[0].preco)} para ${reais(Math.max(1, Math.round(l[0].preco * (1 + n / 100))))}.` : 'Produtos sem preço não mudam.'; });
      aoSalvar(async (v) => {
        const n = ler(), l = alvo();
        if (!n) throw new Error('Escreva quanto quer mudar. Exemplo: 10');
        if (!l.length) throw new Error('Nenhum produto com preço nessa categoria.');
        if (!(await perguntar('Confirmar o reajuste?', `${plural(l.length, 'preço vai', 'preços vão')} ${n > 0 ? 'subir' : 'baixar'} ${String(Math.abs(n)).replace('.', ',')}%. Os preços antigos não ficam guardados.`, 'Reajustar', false))) return false;
        return gravar('reajustar', { pct: n, cat: v.cat || null }, 'Preços reajustados');
      });
    },
  };

  /* ---------- começo ---------- */
  if (!BANCO.url) mostrarPorta('O banco ainda não foi ligado.');
  else if (!token) mostrarPorta();
  else EP.chamar('painel', { p_token: token, p_acao: 'tudo' }).then((d) => { D = d; mostrarPainel(); }, (e) => { if (e.status === 401) guardar(null); mostrarPorta(textoErro(e)); });
})();
