(() => {
  'use strict';
  const LIMIT = 900;
  const EXAMPLE = 'Vertical 3D animated movie scene, soft cinematic light, expressive characters with big eyes. A tall man in a sharp navy suit steps out of a shiny luxury car on a sunny city street. A young woman in a yellow dress waits next to the passenger door, smiling, expecting him to open it for her. He checks his watch, shrugs, and walks away, leaving her standing there. Her smile fades, she crosses her arms and tilts her head. Slow push-in camera, warm golden hour glow, smooth animation, car reflections, no text on screen.';

  const $ = (id) => document.getElementById(id);
  const state = { user: null, pack: { uses: 20, price: '4.99' }, plans: [], pendingProduct: null, authMode: 'login', orderId: null, pollTimer: null, photos: [] };
  const MAX_PHOTOS = 4;
  const MAX_IDEA = 30000;

  /* ---------- utilidades ---------- */
  async function api(path, method = 'GET', body) {
    const opt = { method, headers: {} };
    if (method !== 'GET') { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body || {}); }
    const r = await fetch(path, opt);
    let data = {};
    try { data = await r.json(); } catch (_) { /* sem corpo */ }
    if (!r.ok) { const e = new Error(data.error || 'error'); e.status = r.status; e.data = data; throw e; }
    return data;
  }
  const money = (p) => 'R$ ' + Number(p).toFixed(2).replace('.', ',');
  const usesWord = (n) => (n === 1 ? '1 uso' : n + ' usos');

  function setText(id, text, kind) {
    const el = $(id);
    el.textContent = text || '';
    if (kind) el.setAttribute('data-kind', kind); else el.removeAttribute('data-kind');
  }
  function flash(btn, text) {
    const old = btn.dataset.label || btn.textContent;
    btn.dataset.label = old;
    btn.textContent = text;
    setTimeout(() => { btn.textContent = old; }, 1600);
  }
  async function copyFrom(text, btn, ta) {
    try { await navigator.clipboard.writeText(text); flash(btn, 'Copiado!'); }
    catch (_) {
      if (ta) { ta.focus(); ta.select(); flash(btn, 'Texto selecionado'); }
      else flash(btn, 'Não consegui copiar');
    }
  }
  const levelFor = (n) => (n > LIMIT ? 'bad' : n > 800 ? 'warn' : 'ok');

  /* ---------- tela conforme o login ---------- */
  function render() {
    const u = state.user;
    $('account').hidden = !u;
    $('auth').hidden = !!u;
    $('form').hidden = !u;
    renderPricing();
    $('auth-offer').textContent = usesWord(state.pack.uses) + ' por ' + money(state.pack.price) + ' ou planos de 30 dias, pagos por Pix.';
    if (u) {
      $('account-email').textContent = u.email;
      const badge = $('credits-badge');
      badge.textContent = usesWord(u.credits);
      badge.setAttribute('data-empty', String(u.credits < 1));
      $('cost-hint').textContent = 'Cada clique usa 1 uso, mesmo com 5 cenas e fotos.';
      const pl = u.plan;
      $('plan-line').textContent = pl ? 'Plano ' + pl.name + ': ' + usesWord(pl.usesLeft) + ' até ' + new Date(pl.expiresAt).toLocaleDateString('pt-BR') : '';
    }
  }
  /* ---------- tabela de preços na página ---------- */
  function productInfo(id) {
    if (id === 'pack') return { id, title: 'Pacote avulso', info: usesWord(state.pack.uses) + ', não vencem', price: state.pack.price, uses: state.pack.uses };
    const pl = state.plans.find((x) => x.id === id);
    return pl ? { id, title: 'Plano ' + pl.name, info: usesWord(pl.uses) + ' por ' + pl.days + ' dias', price: pl.price, uses: pl.uses } : null;
  }
  function renderPricing() {
    const box = $('pricing-list');
    box.textContent = '';
    const ids = state.plans.map((x) => x.id).concat('pack');
    $('pricing').hidden = state.plans.length === 0;
    ids.forEach((id) => {
      const p = productInfo(id);
      if (!p) return;
      box.appendChild(planButton(p.id, p.title, p.info, p.price, p.uses, () => buyProduct(p.id)));
    });
  }
  function buyProduct(id) {
    const p = productInfo(id);
    if (!p) return;
    if (!state.user) {
      state.pendingProduct = id;
      setAuthMode('signup');
      setText('auth-status', 'Crie sua conta para assinar o ' + p.title + '.', 'ok');
      $('auth').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    openBuy();
    startCheckout(p.id, p.title, p.uses, p.price);
  }
  function setCredits(n) { if (state.user) { state.user.credits = n; render(); } }
  // atualiza saldo e plano de uma vez, quando o servidor manda o usuário completo
  function applyUser(data) {
    if (data && data.user && state.user) { state.user = Object.assign(state.user, data.user); render(); }
    else if (data && typeof data.credits === 'number') setCredits(data.credits);
  }

  /* ---------- entrar e criar conta ---------- */
  function setAuthMode(mode) {
    state.authMode = mode;
    const login = mode === 'login';
    $('tab-login').setAttribute('aria-selected', String(login));
    $('tab-signup').setAttribute('aria-selected', String(!login));
    $('auth-submit').textContent = login ? 'Entrar' : 'Criar conta';
    $('password').setAttribute('autocomplete', login ? 'current-password' : 'new-password');
    $('password-hint').hidden = login;
    setText('auth-status', '');
  }
  const AUTH_ERRORS = {
    invalid_email: 'Digite um e-mail válido.',
    weak_password: 'A senha precisa ter pelo menos 8 caracteres.',
    email_in_use: 'Esse e-mail já tem conta. Toque em "Entrar".',
    invalid_credentials: 'E-mail ou senha incorretos.',
    too_many: 'Muitas tentativas. Espere alguns minutos.'
  };
  async function submitAuth(e) {
    e.preventDefault();
    const btn = $('auth-submit');
    btn.disabled = true;
    setText('auth-status', '');
    try {
      const data = await api(state.authMode === 'login' ? '/api/login' : '/api/signup', 'POST', {
        email: $('email').value, password: $('password').value
      });
      state.user = data.user;
      state.pack = data.pack || state.pack;
      state.plans = data.plans || state.plans;
      $('password').value = '';
      render();
      if (state.pendingProduct) { const id = state.pendingProduct; state.pendingProduct = null; buyProduct(id); }
    } catch (err) {
      setText('auth-status', AUTH_ERRORS[err.message] || 'Não consegui agora. Tente de novo.', 'bad');
    } finally { btn.disabled = false; }
  }
  async function logout() {
    try { await api('/api/logout', 'POST'); } catch (_) { /* segue */ }
    state.user = null;
    closeBuy();
    render();
  }

  /* ---------- cartões de cena ---------- */
  function renderScenes(list, isExample) {
    const box = $('scenes');
    box.textContent = '';
    list.forEach((text, i) => {
      const card = document.createElement('article');
      card.className = 'slate';
      const bar = document.createElement('div');
      bar.className = 'slate-bar';
      card.appendChild(bar);

      const top = document.createElement('div');
      top.className = 'slate-top';
      const name = document.createElement('div');
      name.className = 'slate-name';
      name.textContent = isExample ? 'Cena exemplo' : 'Cena ' + (i + 1) + ' de ' + list.length;
      if (isExample) {
        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = 'Exemplo';
        name.appendChild(tag);
      }
      top.appendChild(name);
      card.appendChild(top);

      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('aria-label', 'Prompt da cena ' + (i + 1));
      card.appendChild(ta);

      const foot = document.createElement('div');
      foot.className = 'slate-foot';
      const count = document.createElement('span');
      count.className = 'count';
      const upd = () => {
        const n = ta.value.length;
        count.textContent = n + ' / ' + LIMIT;
        count.setAttribute('data-level', levelFor(n));
      };
      ta.addEventListener('input', upd);
      upd();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost';
      btn.textContent = 'Copiar prompt';
      btn.addEventListener('click', () => copyFrom(ta.value, btn, ta));
      foot.appendChild(count);
      foot.appendChild(btn);
      card.appendChild(foot);
      box.appendChild(card);
    });
  }
  const currentTexts = () => Array.from(document.querySelectorAll('#scenes textarea')).map((t) => t.value.trim());


  /* ---------- fotos dos personagens ---------- */
  // Reduz a foto no próprio celular (lado maior 1024px, JPEG) para o envio ser leve e rápido.
  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('read'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode'));
        img.onload = () => {
          const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const url = c.toDataURL('image/jpeg', 0.82);
          resolve({ url, data: url.slice(url.indexOf(',') + 1) });
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function renderPhotos() {
    const box = $('photos');
    box.textContent = '';
    state.photos.forEach((p, i) => {
      const w = document.createElement('div');
      w.className = 'photo';
      const im = document.createElement('img');
      im.src = p.url;
      im.alt = 'Foto ' + (i + 1);
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = 'Foto ' + (i + 1);
      const x = document.createElement('button');
      x.type = 'button';
      x.setAttribute('aria-label', 'Remover foto ' + (i + 1));
      x.textContent = '×';
      x.addEventListener('click', () => { state.photos.splice(i, 1); renderPhotos(); setText('photo-status', ''); });
      w.append(im, num, x);
      box.appendChild(w);
    });
    $('photo-add').disabled = state.photos.length >= MAX_PHOTOS;
    $('photo-add').textContent = state.photos.length ? 'Adicionar outra foto' : 'Adicionar foto';
  }
  async function addPhotos(files) {
    setText('photo-status', '');
    const room = MAX_PHOTOS - state.photos.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) setText('photo-status', 'O máximo é ' + MAX_PHOTOS + ' fotos.', 'warn');
    for (const f of list) {
      if (!f.type.startsWith('image/')) { setText('photo-status', 'Escolha um arquivo de imagem.', 'warn'); continue; }
      try { state.photos.push(await shrinkImage(f)); }
      catch (_) { setText('photo-status', 'Não consegui abrir essa imagem. Tente uma foto em JPG ou PNG.', 'warn'); }
    }
    renderPhotos();
  }
  function updateIdeaCount() {
    const n = $('idea').value.length;
    $('idea-count').textContent = n + ' / ' + MAX_IDEA;
  }

  /* ---------- gerar ---------- */
  async function generate(e) {
    e.preventDefault();
    const idea = $('idea').value.trim();
    if (idea.length < 3) { setText('status', 'Escreva a ideia do vídeo primeiro.', 'warn'); $('idea').focus(); return; }
    if (state.user && state.user.credits < 1) { openBuy('Seus usos acabaram.'); return; }
    const btn = $('go');
    btn.disabled = true;
    btn.textContent = 'Criando…';
    setText('status', '');
    try {
      const data = await api('/api/generate', 'POST', {
        idea,
        style: $('style').value,
        scenes: Number((document.querySelector('input[name="scenes"]:checked') || {}).value || 5),
        safe: $('safe').checked,
        images: state.photos.map((p) => ({ type: 'image/jpeg', data: p.data }))
      });
      renderScenes(data.scenes, false);
      applyUser(data);
      setText('status', 'Pronto. Você pode editar o texto antes de copiar.');
      $('scenes').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      if (err.status === 401) { state.user = null; render(); }
      else if (err.message === 'no_credits') { openBuy('Seus usos acabaram.'); }
      else if (err.message === 'too_many') setText('status', 'Muitos pedidos seguidos. Espere um pouco e tente de novo.', 'warn');
      else if (err.message === 'invalid_images' || err.status === 413) setText('status', 'Não consegui enviar as fotos. Remova uma delas ou escolha fotos menores.', 'warn');
      else if (err.message === 'invalid_idea') setText('status', 'A ideia precisa ter entre 3 e ' + MAX_IDEA + ' caracteres.', 'warn');
      else if (err.message === 'ai_failed') {
        applyUser(err.data);
        setText('status', 'Não consegui criar agora. Seu uso foi devolvido, tente de novo.', 'bad');
      } else setText('status', 'Não consegui criar agora. Tente de novo.', 'bad');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Criar prompts';
    }
  }

  /* ---------- compra por Pix ---------- */
  const dlg = $('buy');
  function showDialog() {
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
  }
  function stopPolling() { if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; } }
  function closeBuy() {
    stopPolling();
    if (typeof dlg.close === 'function') { if (dlg.open) dlg.close(); } else dlg.removeAttribute('open');
  }

  function showChoose() {
    stopPolling();
    state.orderId = null;
    $('buy-choose').hidden = false;
    $('buy-qr').hidden = true;
    $('buy-loading').hidden = true;
    setText('buy-status', '');
  }
  function planButton(id, title, info, price, uses, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'plan';
    b.dataset.product = id;
    const n = document.createElement('span'); n.className = 'plan-name'; n.textContent = title;
    const p = document.createElement('span'); p.className = 'plan-price'; p.textContent = money(price);
    const i = document.createElement('span'); i.className = 'plan-info'; i.textContent = info;
    const per = document.createElement('span'); per.className = 'plan-per'; per.textContent = money(Number(price) / uses) + ' por uso';
    b.append(n, p, i, per);
    b.addEventListener('click', onClick);
    return b;
  }
  function openBuy(reason) {
    if (!state.user) return;
    const r = $('buy-reason');
    r.hidden = !reason;
    r.textContent = reason || '';
    const box = $('plans');
    box.textContent = '';
    state.plans.forEach((pl) => box.appendChild(planButton(pl.id, 'Plano ' + pl.name, usesWord(pl.uses) + ' por ' + pl.days + ' dias', pl.price, pl.uses, () => startCheckout(pl.id, 'Plano ' + pl.name, pl.uses, pl.price))));
    box.appendChild(planButton('pack', 'Pacote avulso', usesWord(state.pack.uses) + ', não vencem', state.pack.price, state.pack.uses, () => startCheckout('pack', 'Pacote avulso', state.pack.uses, state.pack.price)));
    showChoose();
    showDialog();
  }
  async function startCheckout(product, title, uses, price) {
    $('buy-choose').hidden = true;
    $('buy-qr').hidden = true;
    $('buy-loading').hidden = false;
    setText('buy-status', '');
    try {
      const order = await api('/api/checkout', 'POST', { product });
      state.orderId = order.orderId;
      $('buy-uses').textContent = title + ' · ' + usesWord(uses);
      $('buy-price').textContent = money(price);
      if (order.qr_code_base64) $('qr-img').src = 'data:image/png;base64,' + order.qr_code_base64;
      $('qr-img').hidden = !order.qr_code_base64;
      $('qr-code').value = order.qr_code;
      $('buy-loading').hidden = true;
      $('buy-qr').hidden = false;
      setText('buy-status', 'Aguardando o pagamento…');
      stopPolling();
      state.pollTimer = setInterval(pollOrder, 4000);
    } catch (err) {
      $('buy-loading').hidden = true;
      if (err.status === 401) { closeBuy(); state.user = null; render(); return; }
      $('buy-choose').hidden = false;
      const msg = err.message === 'too_many' ? 'Muitas tentativas. Espere um pouco e tente de novo.'
        : err.message === 'payments_not_configured' ? 'O pagamento ainda não está disponível. Fale com o suporte.'
        : 'Não consegui gerar o Pix agora. Tente de novo em instantes.';
      setText('buy-status', msg, 'bad');
    }
  }
  async function pollOrder() {
    if (!state.orderId) return;
    try {
      const o = await api('/api/orders/' + encodeURIComponent(state.orderId));
      if (o.status === 'paid') {
        stopPolling();
        applyUser(o);
        $('buy-qr').hidden = true;
        setText('buy-status', 'Pagamento confirmado! Seus usos já estão na conta.', 'ok');
      } else if (o.status === 'closed' || o.status === 'mismatch') {
        stopPolling();
        $('buy-qr').hidden = true;
        setText('buy-status', o.status === 'mismatch'
          ? 'O pagamento não bateu com o pedido. Fale com o suporte.'
          : 'Esse Pix venceu ou foi cancelado. Feche e toque em "Comprar mais usos" para gerar outro.', 'warn');
      }
    } catch (err) {
      if (err.status === 401) { closeBuy(); state.user = null; render(); }
    }
  }

  /* ---------- início ---------- */
  function init() {
    $('tab-login').addEventListener('click', () => setAuthMode('login'));
    $('tab-signup').addEventListener('click', () => setAuthMode('signup'));
    $('auth-form').addEventListener('submit', submitAuth);
    $('form').addEventListener('submit', generate);
    $('idea').addEventListener('input', updateIdeaCount);
    updateIdeaCount();
    $('photo-add').addEventListener('click', () => $('photo-input').click());
    $('photo-input').addEventListener('change', (e) => { const f = e.target.files; if (f && f.length) addPhotos(f).then(() => { e.target.value = ''; }); });
    renderPhotos();
    $('logout').addEventListener('click', logout);
    $('open-buy').addEventListener('click', () => openBuy(''));
    $('buy-close').addEventListener('click', closeBuy);
    $('buy-back').addEventListener('click', showChoose);
    dlg.addEventListener('close', stopPolling);
    $('copy-pix').addEventListener('click', () => copyFrom($('qr-code').value, $('copy-pix'), $('qr-code')));
    $('copyall').addEventListener('click', () => {
      const all = currentTexts().map((t, i) => 'SCENE ' + (i + 1) + ':\n' + t).join('\n\n');
      copyFrom(all, $('copyall'), null);
    });
    // quem volta do app do banco confirma o pagamento na hora
    document.addEventListener('visibilitychange', () => { if (!document.hidden && state.pollTimer) pollOrder(); });

    renderScenes([EXAMPLE], true);
    api('/api/me').then((d) => { state.user = d.user; state.pack = d.pack || state.pack; state.plans = d.plans || []; render(); })
      .catch(() => { render(); });
  }
  init();
})();
