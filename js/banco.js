/* ==========================================================
   ELETROPORTO · ligação com o banco (Supabase)
   A chave abaixo é a pública: pode ficar no site. As tabelas são trancadas
   e o painel só funciona com login. Nunca coloque aqui a chave "secret" ou "service_role".
   ========================================================== */
const BANCO = { url: 'https://camuwjvqxapxrtzbydub.supabase.co', chave: 'sb_publishable_Mk1141d-mtjiUG4PDkCsHg_PWL22WHB' };

const EP = {
  async chamar(funcao, dados = {}, opcoes = {}) {
    const r = await fetch(`${BANCO.url}/rest/v1/rpc/eletroporto_${funcao}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: BANCO.chave },
      body: JSON.stringify(dados),
      ...opcoes,
    });
    const t = await r.text();
    let j = null;
    try { j = t ? JSON.parse(t) : null; } catch {}
    if (!r.ok) throw Object.assign(new Error(j?.message || 'O banco não respondeu.'), { status: r.status, doBanco: !!j?.message });
    return j;
  },
  fotos: {},
  foto(id, tam) {
    const k = id + tam;
    return (this.fotos[k] ||= this.chamar('foto', { p_id: id, p_tam: tam }).catch((e) => { delete this.fotos[k]; throw e; }));
  },
  // preenche as <img data-foto> conforme elas chegam perto da tela
  olho: 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { EP.olho.unobserve(e.target); EP.mostrar(e.target); } }), { rootMargin: '500px' }) : null,
  mostrar(img) { this.foto(img.dataset.foto, img.dataset.tam).then((src) => { if (src) img.src = src; }).catch(() => {}); },
  carregarFotos(el = document) { el.querySelectorAll('img[data-foto]').forEach((i) => (this.olho ? this.olho.observe(i) : this.mostrar(i))); },
  vazia: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==',
  seguro: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
  telefone: (zap) => zap.replace(/^55(\d\d)(\d?)(\d{4})(\d{4})$/, (_, d, n, a, b) => `(${d}) ${n ? n + ' ' : ''}${a}-${b}`),
};
