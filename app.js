/* ميديا بوينت — منطق الموقع */
(function () {
  const CFG = window.APP_CONFIG || {};
  const MOCK = !CFG.url || !CFG.key;
  const LS_ORDERS = 'mp_orders_v1';
  const LS_SESSION = 'mp_session_v1';

  const SERVICES = [
    { id: 'ads',      name: 'إدارة إعلانات ممولة',      desc: 'ميتا أو تيك توك — حملة كاملة بمتابعة', price: 1500, unit: 'للحملة' },
    { id: 'biz',      name: 'توثيق بيزنس بالأوراق',      desc: 'بيزنس مانجر وصفحة الشركة بمستندات حقيقية', price: 2000, unit: 'للبيزنس' },
    { id: 'adacc',    name: 'توثيق حساب إعلاني',         desc: 'ربط الحساب بالبيزنس وفك التعليق', price: 1200, unit: 'للحساب' },
    { id: 'portfolio',name: 'توثيق محفظة أعمال',         desc: 'إثبات إن الشغل باسمك', price: 800,  unit: 'للمحفظة' },
    { id: 'ai',       name: 'اشتراك ذكاء اصطناعي',       desc: 'ChatGPT Plus · Claude · Midjourney', price: 650, unit: 'للشهر' },
    { id: 'pay',      name: 'دفع بالنيابة (ميزانية إعلان)', desc: 'بنشحن أو بندفع ميزانية الحملة بدالك', price: 300, unit: '+ الميزانية' }
  ];

  const STATUS = {
    pending_transfer: { label: 'بانتظار مراجعة التحويل', cls: 'b-new', step: 2 },
    confirmed:        { label: 'بانتظار التنفيذ',        cls: 'b-run', step: 3 },
    running:          { label: 'قيد التنفيذ',            cls: 'b-run', step: 3 },
    done:             { label: 'تم التنفيذ',             cls: 'b-done', step: 4 },
    rejected:         { label: 'مرفوض',                  cls: 'b-no',  step: 2 }
  };

  let SERVICES_LIST = SERVICES;
  let SETTINGS = {};

  const ICONS = {
    spark: '<path d="M12 3l1.8 4.6L18 9.5l-4.2 1.9L12 16l-1.8-4.6L6 9.5l4.2-1.9L12 3z"/><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9L18 15z"/>',
    ads: '<path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M16 8.5a5 5 0 0 1 0 7"/><path d="M19 6a9 9 0 0 1 0 12"/>',
    shield: '<path d="M12 3l7 3v6c0 4.2-3 7.5-7 9-4-1.5-7-4.8-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    badge: '<circle cx="12" cy="10" r="6"/><path d="M9 15.5L8 21l4-2 4 2-1-5.5"/><path d="M10 10l1.5 1.5L14 9"/>',
    doc: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/>',
    card: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10.5h18"/><path d="M7 15h3"/>',
    star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7L12 3z"/>',
    chart: '<path d="M4 20V9"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M17 11a3 3 0 1 0 0-6"/><path d="M18 20a6 6 0 0 0-2-4.5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18z"/>',
    bolt: '<path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/>',
    phone: '<path d="M7 3h3l2 5-2.5 1.5a12 12 0 0 0 5 5L16 12l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2z"/>'
  };

  async function loadSettings() {
    if (MOCK) return SETTINGS;
    try {
      const s = await api('/rest/v1/rpc/get_settings', { method: 'POST', body: {} });
      if (s && typeof s === 'object') SETTINGS = s;
    } catch (e) { /* keep built-in copy */ }
    return SETTINGS;
  }

  function st(path, fb) {
    let o = SETTINGS;
    const parts = String(path).split('.');
    for (let i = 0; i < parts.length; i++) {
      if (o == null || typeof o !== 'object') return fb;
      o = o[parts[i]];
    }
    return (o == null || o === '') ? fb : o;
  }

  /* brand, contact numbers and the announcement bar on every page */
  function applyMaintenance() {
    const m = st('maintenance', {});
    if (!m || !m.on || document.body.dataset.page === 'dash' || document.body.classList.contains('app')) return;
    const o = document.createElement('div');
    o.className = 'maint';
    o.innerHTML = '<div class="maint-card"><span class="mark">م</span><h2>الموقع في صيانة دلوقتي</h2><p></p></div>';
    o.querySelector('p').textContent = m.text || 'بنظبط شوية حاجات ونرجعلك قريب. تقدر تكلمنا على واتساب.';
    document.body.appendChild(o);
  }
  function applyChrome() {
    const name = st('brand.name', 'ميديا بوينت'), tag = st('brand.tagline', ''), mark = st('brand.mark', 'م');
    $$('.bname').forEach(el => {
      const tn = Array.from(el.childNodes).find(n => n.nodeType === 3);
      if (tn) tn.nodeValue = name;
      else el.insertBefore(document.createTextNode(name), el.querySelector('small'));
      const small = el.querySelector('small');
      if (small && tag) small.textContent = tag;
    });
    $$('.mark').forEach(el => { el.textContent = mark; });
    const wa = st('contact.whatsapp', CFG.whatsapp || '');
    if (wa) {
      CFG.whatsapp = wa;
      $$('a[href^="https://wa.me/"]').forEach(a => {
        a.href = 'https://wa.me/' + wa + (a.dataset.msg ? '?text=' + encodeURIComponent(a.dataset.msg) : '');
      });
    }
    const phone = st('contact.phone', '');
    const fp = $('#footPhone');
    if (fp && phone) fp.textContent = 'للتواصل: ' + phone;
    const fn = $('#footNote');
    if (fn) fn.textContent = st('contact.payNote', '') + (st('contact.hours', '') ? ' — ' + st('contact.hours', '') : '');
    const an = $('#announce');
    if (an) {
      const on = st('announce.on', false), text = st('announce.text', '');
      if (on && text) { $('#announceText').textContent = text; an.classList.remove('hidden'); }
      else an.classList.add('hidden');
    }
    if (document.title) document.title = document.title.replace(/ميديا بوينت/g, name);
  }

  /* ---------- home page ---------- */
  async function initHome() {
    await loadSettings();
    await loadServices();
    applyChrome(); applyMaintenance();

    const setTxt = (sel, v) => { const el = $(sel); if (el && v) el.textContent = v; };
    setTxt('#heroEyebrow', st('hero.eyebrow', ''));
    setTxt('#heroTitle', st('hero.title', ''));
    setTxt('#heroLead', st('hero.lead', ''));

    const chips = st('hero.chips', []);
    if ($('#heroChips') && Array.isArray(chips) && chips.length) {
      $('#heroChips').innerHTML = chips.filter(Boolean).map(c => '<span class="chip"><span class="dot"></span> ' + esc(c) + '</span>').join('');
    }

    $$('[data-sec]').forEach(el => {
      const v = st(el.dataset.sec, '');
      if (v) el.textContent = v;
    });

    const grid = $('#svcGrid');
    if (grid) {
      const CATS = { ads: 'إعلانات', adacc: 'إعلانات', pay: 'دفع بالنيابة', biz: 'توثيق', portfolio: 'أعمال', ai: 'اشتراكات' };
      SERVICES_LIST.forEach(s => { if (!s.cat) s.cat = CATS[s.id] || 'أخرى'; });
      const HOME = SERVICES_LIST.filter(s => s.showHome !== false).sort((a, b) => (a.homeSort || 0) - (b.homeSort || 0) || (a.sort || 0) - (b.sort || 0));
      const present = Array.from(new Set(HOME.map(s => s.cat)));
      const cats = ['الكل'].concat(CAT_ORDER.filter(c => present.indexOf(c) >= 0), present.filter(c => CAT_ORDER.indexOf(c) < 0));
      let curCat = 'الكل', q = '';
      const bar = $('#svcBar');
      const draw = () => {
        const list = HOME.filter(s => (curCat === 'الكل' || s.cat === curCat) && (!q || (s.name + ' ' + s.desc).includes(q)));
        if (!list.length) { grid.innerHTML = '<div class="soft">مفيش خدمات بالشكل ده. جرّب كلمة تانية.</div>'; return; }
        const groups = [];
        list.forEach(s => { let g = groups.find(x => x.cat === s.cat); if (!g) groups.push(g = { cat: s.cat, items: [] }); g.items.push(s); });
        let n = 0;
        grid.innerHTML = groups.map(g => '<div class="svc-grp"><div class="svc-grp-h"><span class="grp-ico"><svg viewBox="0 0 24 24">' + (ICONS[g.items[0].icon] || ICONS.spark) + '</svg></span>' + esc(g.cat) + '</div><div class="svc-cardgrid">'
          + g.items.map(s => '<div class="scard"><div class="scard-t">' + pico(s, 38) + '<b>' + esc(s.name) + '</b>' + (s.badge ? '<span class="svc-badge-i">' + esc(s.badge) + '</span>' : '') + '</div>'
            + '<p class="scard-d">' + esc(s.desc || 'كلمني على واتساب لأي تفاصيل.') + '</p>'
            + '<div class="scard-f"><div class="c-price">' + priceHtml(s) + '</div>'
            + '<div class="scard-b"><button type="button" class="btn-view">عرض</button><a class="btn btn-primary sm" href="order.html">اطلب</a></div></div></div>').join('')
          + '</div></div>').join('');
        grid.querySelectorAll('.btn-view').forEach(b => b.onclick = () => { const c = b.closest('.scard'); c.classList.toggle('open'); b.textContent = c.classList.contains('open') ? 'إخفاء' : 'عرض'; });
      };
      if (bar) {
        bar.innerHTML = '<div class="svc-tabs">' + cats.map((c, i) => '<button type="button" class="svc-tab' + (i ? '' : ' on') + '">' + esc(c) + '</button>').join('') + '</div>'
          + '<input class="svc-search" id="svcQ" type="search" placeholder="ابحث عن خدمة...">';
        bar.querySelectorAll('.svc-tab').forEach(b => b.onclick = () => {
          bar.querySelectorAll('.svc-tab').forEach(x => x.classList.remove('on')); b.classList.add('on'); curCat = b.textContent; draw();
        });
        $('#svcQ').oninput = e => { q = e.target.value.trim(); draw(); };
      }
      if (!HOME.length) grid.innerHTML = '<div class="soft">مفيش خدمات منشورة دلوقتي.</div>'; else draw();
    }

    const faqBox = $('#faqList');
    const faqItems = st('faq.items', []);
    if (faqBox) {
      faqBox.innerHTML = (Array.isArray(faqItems) ? faqItems : []).filter(x => x && x.q)
        .map(x => '<div class="q"><b>' + esc(x.q) + '</b><p>' + esc(x.a || '') + '</p></div>').join('');
    }

    const rules = st('rules.items', []);
    if ($('#rulesList')) {
      $('#rulesList').innerHTML = (Array.isArray(rules) ? rules : []).filter(Boolean)
        .map(x => '<li>' + esc(x) + '</li>').join('');
    }
    setTxt('#rulesTitle', st('sections.rules.title', ''));
    setTxt('#rulesText', st('sections.rules.sub', ''));
  }

  async function loadServices() {
    if (MOCK) return SERVICES;
    try {
      let cat = null;
      try { cat = await api('/rest/v1/rpc/list_catalog', { method: 'POST', body: {} }); } catch (e) { cat = null; }
      if (cat && Array.isArray(cat.services) && cat.services.length) {
        const cn = {}; (cat.categories || []).forEach(c => { cn[c.id] = c.name; });
        SERVICES_LIST = cat.services.map(r => ({
          id: r.id, name: r.name, desc: r.description || '', price: Number(r.price) || 0, final: Number(r.final_price), unit: r.unit || '',
          icon: r.icon || 'spark', badge: r.badge || '', platform: r.platform || '', cat: cn[r.category_id] || 'أخرى', showHome: !!r.show_home,
          homeSort: r.home_sort || 0, sort: r.sort || 0, discType: r.discount_type || 'none', discValue: Number(r.discount_value) || 0
        }));
        CAT_ORDER = (cat.categories || []).map(c => c.name);
        (cat.platforms || []).forEach(p => { PLAT_COLOR[p.key] = p.color; });
      } else {
        const rows = await api('/rest/v1/rpc/list_services', { method: 'POST', body: {} });
        if (Array.isArray(rows) && rows.length) {
          SERVICES_LIST = rows.map(r => ({ id: r.id, name: r.name, desc: r.description || '', price: Number(r.price) || 0, final: Number(r.price) || 0, unit: r.unit || '', icon: r.icon || 'spark', badge: r.badge || '', platform: '', showHome: true }));
        }
      }
    } catch (e) { /* fall back to built-in list */ }
    return SERVICES_LIST;
  }
  let CAT_ORDER = [];
  const PLAT_COLOR = {};
  const fin = s => (s.final != null && !isNaN(s.final)) ? s.final : s.price;
  const priceHtml = s => s.price > 0
    ? (fin(s) < s.price ? '<span class="pr-new">' + money(fin(s)) + '</span><s class="pr-old">' + money(s.price) + '</s>' : money(s.price)) + (s.unit ? '<small>' + esc(s.unit) + '</small>' : '')
    : 'بالاتفاق';
  const pico = (s, n) => window.MP_ICON ? window.MP_ICON(s.platform || '', n || 36, PLAT_COLOR[s.platform]) : '';

  const money = n => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(n || 0) + ' ج.م';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg, kind) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.className = 'toast show ' + (kind || '');
    clearTimeout(t._t);
    t._t = setTimeout(() => { t.className = 'toast'; }, 4000);
  }

  /* ---------- mock storage ---------- */
  function mockOrders() {
    let raw = localStorage.getItem(LS_ORDERS);
    if (!raw) {
      raw = JSON.stringify([
        { code: 'MB-1042', customer_name: 'محمود رمضان أحمد', phone: '01132082640', service_name: 'اشتراك ذكاء اصطناعي',
          amount: 1450, discount: 218, total: 1232, status: 'pending_transfer', transfer_from: '01132082640',
          receipt_path: 'demo.jpg', created_at: new Date(Date.now() - 3.6e6).toISOString() },
        { code: 'MB-1041', customer_name: 'سارة إبراهيم علي', phone: '01001234567', service_name: 'إدارة إعلانات ممولة',
          amount: 2500, discount: 0, total: 2500, status: 'confirmed', transfer_from: '01001234567',
          receipt_path: 'demo.jpg', created_at: new Date(Date.now() - 8e6).toISOString() },
        { code: 'MB-1040', customer_name: 'كريم مصطفى', phone: '01224567890', service_name: 'توثيق بيزنس بالأوراق',
          amount: 2200, discount: 0, total: 2200, status: 'done', transfer_from: '01224567890',
          receipt_path: 'demo.jpg', created_at: new Date(Date.now() - 1.2e7).toISOString() }
      ]);
      localStorage.setItem(LS_ORDERS, raw);
    }
    return JSON.parse(raw);
  }
  function mockSave(list) { localStorage.setItem(LS_ORDERS, JSON.stringify(list)); }

  /* ---------- api ---------- */
  async function api(path, opts) {
    opts = opts || {};
    const headers = Object.assign({
      'apikey': CFG.key,
      'Authorization': 'Bearer ' + (opts.token || CFG.key),
      'Content-Type': 'application/json'
    }, opts.headers || {});
    const res = await fetch(CFG.url + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.message || data.error_description || data.hint)) || ('خطأ ' + res.status);
      throw new Error(msg);
    }
    return data;
  }

  async function uploadReceipt(file) {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    const res = await fetch(CFG.url + '/storage/v1/object/receipts/' + path, {
      method: 'POST',
      headers: { 'apikey': CFG.key, 'Authorization': 'Bearer ' + CFG.key, 'x-upsert': 'false', 'Content-Type': file.type || 'image/jpeg' },
      body: file
    });
    if (!res.ok) throw new Error('الصورة مش راضية ترفع، جرب تاني');
    return path;
  }

  async function createOrder(payload) {
    if (MOCK) {
      const list = mockOrders();
      const code = 'MB-' + (1043 + list.length);
      list.unshift(Object.assign({ code: code, created_at: new Date().toISOString(), status: 'pending_transfer' }, payload));
      mockSave(list);
      return code;
    }
    const rpcBody = {
        p_service_id: payload.service_id,
        p_name: payload.customer_name, p_phone: payload.phone,
        p_details: payload.details || '', p_purpose: payload.purpose || '',
        p_referral: payload.referral_code || '',
        p_transfer_from: payload.transfer_from || '', p_transfer_ref: payload.transfer_ref || '',
        p_receipt: payload.receipt_path || ''
    };
    return api('/rest/v1/rpc/create_order_v2', { method: 'POST', body: rpcBody });
  }

  async function trackOrder(code, phone) {
    if (MOCK) {
      const o = mockOrders().find(x => x.code.toUpperCase() === code.trim().toUpperCase() && x.phone === phone.trim());
      return o || null;
    }
    const rows = await api('/rest/v1/rpc/track_order', { method: 'POST', body: { p_code: code, p_phone: phone } });
    return rows && rows[0] ? rows[0] : null;
  }

  /* ---------- order page ---------- */
  function initOrder() {
    const pct = Number(st('referral.discount', 15)) || 0;
    const walletEl = $('#walletNum');
    if (walletEl) walletEl.textContent = st('contact.wallet', CFG.wallet || '');
    const wl = document.querySelector('.pay-lbl');
    if (wl) wl.textContent = 'حوّل على رقم ' + st('contact.walletName', 'اتصالات كاش');
    const dl = $('#discLabel');
    if (dl) dl.textContent = 'خصم كود الإحالة (' + pct + '٪)';
    const rh = $('#refHint');
    if (rh) rh.textContent = 'لو حد دلك على الموقع، اكتب كوده وهتاخد خصم ' + pct + '٪ على الطلب';
    let step = 1, chosen = null;
    const picks = $('#picks');
    function renderPicks() {
      picks.innerHTML = SERVICES_LIST.map(s => `
      <label class="pick" data-id="${s.id}">
        <input type="radio" name="svc" value="${s.id}" hidden>
        <span class="rb"></span>${pico(s, 40)}
        <div><h4>${esc(s.name)}</h4><p>${esc(s.desc)}</p>
          <div class="p-price">${s.price > 0 ? 'من ' + priceHtml(s) : 'بالاتفاق، كلمنا على واتساب'}</div></div>
      </label>`).join('');
    }
    renderPicks();
    if (!MOCK) loadServices().then(() => { if (!chosen) renderPicks(); });

    picks.addEventListener('click', e => {
      const card = e.target.closest('.pick'); if (!card) return;
      $$('#picks .pick').forEach(c => c.classList.remove('on'));
      card.classList.add('on');
      chosen = SERVICES_LIST.find(s => s.id === card.dataset.id);
      if (chosen && !(fin(chosen) > 0)) { chosen = null; card.classList.remove('on'); $('#nextBtn').disabled = true; updateSummary(); toast('السعر بالاتفاق، كلمنا على واتساب ونحدد معاك'); return; }
      $('#nextBtn').disabled = false;
      updateSummary();
    });

    function go(n) {
      step = n;
      $$('.step-panel').forEach(p => p.classList.toggle('hidden', Number(p.dataset.step) !== n));
      $$('.st').forEach(st => {
        const k = Number(st.dataset.k);
        st.classList.toggle('done', k < n);
        st.classList.toggle('active', k === n);
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function updateSummary() {
      const amount = chosen ? fin(chosen) : 0;
      const ref = ($('#referral').value || '').trim();
      const pct = (ref && cpState.code === ref.toUpperCase() && cpState.pct != null) ? cpState.pct : (Number(st('referral.discount', 15)) || 0);
      const disc = ref && pct ? Math.round(amount * pct / 100) : 0;
      $('#sumService').textContent = chosen ? chosen.name : '—';
      $('#sumPrice').textContent = money(amount);
      $('#sumDisc').textContent = disc ? '− ' + money(disc) : '—';
      $('#sumTotal').textContent = money(amount - disc);
      return { amount, disc, total: amount - disc };
    }
    const cpState = { code: '', pct: null };
    let cpT;
    $('#referral').addEventListener('input', () => {
      updateSummary();
      clearTimeout(cpT);
      const ref = ($('#referral').value || '').trim().toUpperCase();
      if (ref.length < 3) { cpState.code = ''; cpState.pct = null; return; }
      cpT = setTimeout(async () => {
        try {
          const r = await api('/rest/v1/rpc/mp_coupon_info', { method: 'POST', body: { p_code: ref } });
          cpState.code = ref; cpState.pct = (r == null || r === '') ? null : Number(r);
          const dl2 = $('#discLabel'); if (dl2) dl2.textContent = cpState.pct != null ? 'خصم الكوبون (' + cpState.pct + '٪)' : 'خصم كود الإحالة (' + (Number(st('referral.discount', 15)) || 0) + '٪)';
          updateSummary();
        } catch (e) {}
      }, 400);
    });

    $('#nextBtn').addEventListener('click', () => go(2));
    $('#backBtn').addEventListener('click', () => go(1));
    $('#toPayBtn').addEventListener('click', () => {
      const name = $('#fullName').value.trim(), phone = $('#phone').value.trim();
      if (name.split(/\s+/).length < 3) return toast('اكتب الاسم الثلاثي', 'bad');
      if (!/^01[0-9]{9}$/.test(phone)) return toast('رقم الموبايل لازم يبدأ بـ 01 ويكون 11 رقم', 'bad');
      if (!$('#purpose').value.trim()) return toast('اكتب الخدمة أو الاشتراك المطلوب', 'bad');
      updateSummary();
      $('#payAmount').textContent = money(updateSummary().total);
      go(3);
    });
    $('#backBtn2').addEventListener('click', () => go(2));

    $('#receipt').addEventListener('change', e => {
      const f = e.target.files[0];
      $('#fileName').textContent = f ? f.name + ' — ' + Math.round(f.size / 1024) + 'KB' : 'مفيش صورة مرفقة';
      $('#fileRow').classList.toggle('hidden', !f);
    });

    $('#submitBtn').addEventListener('click', async () => {
      const btn = $('#submitBtn');
      const file = $('#receipt').files[0];
      const from = $('#transferFrom').value.trim();
      if (!/^01[0-9]{9}$/.test(from)) return toast('اكتب رقم المحفظة اللي حوّلت منه', 'bad');
      if (!file) return toast('ارفق صورة التحويل', 'bad');
      btn.disabled = true; btn.textContent = 'بنبعت الطلب…';
      try {
        const s = updateSummary();
        let path = 'no-file';
        if (!MOCK) path = await uploadReceipt(file);
        const code = await createOrder({
          customer_name: $('#fullName').value.trim(), phone: $('#phone').value.trim(),
          service_name: chosen.name, service_id: chosen.id, details: $('#details').value.trim(), purpose: $('#purpose').value.trim(),
          amount: s.amount, discount: s.disc, total: s.total,
          referral_code: ($('#referral').value || '').trim(),
          transfer_from: from, transfer_ref: $('#transferRef').value.trim(), receipt_path: path
        });
        showDone(code, s.total);
      } catch (err) {
        toast(err.message || 'حصلت مشكلة، جرب تاني', 'bad');
        btn.disabled = false; btn.textContent = 'تأكيد وإرسال الطلب';
        showFallback();
      }
    });

    function showFallback() {
      const msg = 'طلب خدمة — ميديا بوينت\nالخدمة: ' + (chosen ? chosen.name : '') + '\nالاسم: ' + $('#fullName').value.trim() + '\nالموبايل: ' + $('#phone').value.trim() + '\nالمطلوب: ' + $('#purpose').value.trim() + '\nحوّلت من: ' + $('#transferFrom').value.trim() + '\n(الموقع مش قادر يسجل الطلب دلوقتي)';
      const wa = 'https://wa.me/' + CFG.whatsapp + '?text=' + encodeURIComponent(msg);
      let box = $('#fallbackBox');
      if (!box) {
        box = document.createElement('div');
        box.id = 'fallbackBox';
        box.className = 'note';
        box.style.marginTop = '14px';
        box.innerHTML = 'مش قادرين نسجل الطلب في السيستم دلوقتي. بياناتك جاهزة — <a class="link" id="fallbackWa" target="_blank" rel="noopener">ابعت الطلب على واتساب</a> ومش هيضيع.';
        $('#submitBtn').parentNode.insertAdjacentElement('afterend', box);
      }
      $('#fallbackWa').href = wa;
      box.classList.remove('hidden');
    }

    function showDone(code, total) {
      const msg = `طلب جديد رقم ${code}\nالخدمة: ${chosen.name}\nالاسم: ${$('#fullName').value.trim()}\nالموبايل: ${$('#phone').value.trim()}\nالمبلغ: ${money(total)}\nحوّلت من: ${$('#transferFrom').value.trim()}`;
      const wa = 'https://wa.me/' + CFG.whatsapp + '?text=' + encodeURIComponent(msg);
      $('#doneCode').textContent = code;
      $('#doneWa').href = wa;
      $$('.step-panel').forEach(p => p.classList.add('hidden'));
      $('#donePanel').classList.remove('hidden');
      $('#stepper').classList.add('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    go(1);
  }

  /* ---------- track page ---------- */
  function initTrack() {
    $('#trackBtn').addEventListener('click', async () => {
      const code = $('#trackCode').value.trim(), phone = $('#trackPhone').value.trim();
      if (!code || !phone) return toast('اكتب رقم الطلب ورقم الموبايل', 'bad');
      const btn = $('#trackBtn'); btn.disabled = true; btn.textContent = 'بندور…';
      try {
        const o = await trackOrder(code, phone);
        if (!o) { $('#result').classList.add('hidden'); return toast('مفيش طلب بالبيانات دي', 'bad'); }
        renderResult(o);
      } catch (e) { toast(e.message || 'حصلت مشكلة', 'bad'); }
      btn.disabled = false; btn.textContent = 'اعرض حالة الطلب';
    });
  }

  function renderResult(o) {
    const st = STATUS[o.status] || STATUS.pending_transfer;
    $('#resCode').textContent = 'طلب رقم ' + o.code;
    $('#resBadge').textContent = st.label;
    $('#resBadge').className = 'badge ' + st.cls;
    $('#resService').textContent = o.service_name;
    $('#resAmount').textContent = money(o.amount);
    $('#resTotal').textContent = money(o.total);
    $('#resDate').textContent = new Date(o.created_at).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'long' });
    const steps = [1, 2, 3, 4];
    steps.forEach(k => {
      const el = $('#ts' + k);
      el.className = 'tstep' + (k < st.step ? ' done' : k === st.step ? ' now' : ' dim');
    });
    $('#result').classList.remove('hidden');
    $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- login link lands on any page: carry it to the dashboard ---------- */
  (function carryLoginLink() {
    try {
      const h = new URLSearchParams((location.hash || '').replace(/^#/, ''));
      const page = (document.body.dataset.page || '');
      if (h.get('access_token') && page !== 'dash') {
        location.replace('dashboard.html' + location.hash);
        return;
      }
      if (h.get('error_description') && page === 'dash') {
        history.replaceState(null, '', location.pathname);
        setTimeout(() => toast('اللينك ده انتهت صلاحيته — اطلب واحد جديد', 'bad'), 400);
      }
    } catch (e) {}
  })();

  /* ---------- dashboard ---------- */
  function initDash() {
    let DASH_SESSION = null;
    // دخول بلينك الإيميل: التوكن بيوصل في الـ hash
    try {
      const h = new URLSearchParams((location.hash || '').replace(/^#/, ''));
      if (h.get('access_token')) {
        sessionStorage.setItem(LS_SESSION, JSON.stringify({ email: h.get('email') || '', token: h.get('access_token') }));
        history.replaceState(null, '', location.pathname);
      }
    } catch (e) {}
    const saved = sessionStorage.getItem(LS_SESSION);
    if (saved) { $('#login').classList.add('hidden'); $('#dash').classList.remove('hidden'); loadOrders(JSON.parse(saved)); }

    $('#loginBtn').addEventListener('click', async () => {
      const email = $('#email').value.trim(), pass = $('#pass').value;
      if (!email || !pass) return toast('اكتب الإيميل والباسورد', 'bad');
      if (MOCK) {
        const s = { email: email, token: 'mock' };
        sessionStorage.setItem(LS_SESSION, JSON.stringify(s));
        $('#login').classList.add('hidden'); $('#dash').classList.remove('hidden');
        return loadOrders(s);
      }
      try {
        const r = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: pass }, token: CFG.key });
        const s = { email: email, token: r.access_token };
        sessionStorage.setItem(LS_SESSION, JSON.stringify(s));
        $('#login').classList.add('hidden'); $('#dash').classList.remove('hidden');
        loadOrders(s);
      } catch (e) { toast('الدخول مش صح: ' + (e.message || ''), 'bad'); }
    });

    const otpBtn = $('#otpBtn');
    if (otpBtn) otpBtn.addEventListener('click', async () => {
      const email = $('#email').value.trim();
      if (!email) return toast('اكتب الإيميل الأول', 'bad');
      if (MOCK) return toast('وضع تجريبي — اللينك بيتبعت بعد ربط قاعدة البيانات', 'bad');
      otpBtn.disabled = true; otpBtn.textContent = 'بنبعت…';
      try {
        const back = location.origin + location.pathname.replace(/[^/]*$/, '') + 'dashboard.html';
        await api('/auth/v1/otp?redirect_to=' + encodeURIComponent(back), { method: 'POST', body: { email: email }, token: CFG.key });
        toast('بعتنالك لينك دخول على الإيميل — افتحه من نفس الجهاز');
      } catch (e) { toast(e.message || 'مش قادر يبعت اللينك', 'bad'); }
      otpBtn.disabled = false; otpBtn.textContent = 'ابعتلي لينك دخول على الإيميل';
    });

    $('#logout').addEventListener('click', () => {
      sessionStorage.removeItem(LS_SESSION);
      location.reload();
    });

    async function loadServicePrices() {
      const session = DASH_SESSION;
      const box = $('#svcRows');
      if (!box) return;
      let list;
      if (MOCK) list = SERVICES.map(x => ({ id: x.id, name: x.name, price: x.price, unit: x.unit }));
      else {
        try { list = await api('/rest/v1/services?select=*&order=sort.asc', { token: session.token }); }
        catch (e) { box.innerHTML = '<tr><td colspan="3" class="soft">مش قادر يجيب الأسعار</td></tr>'; return; }
      }
      box.innerHTML = list.map(x => `<tr>
        <td><b>${esc(x.name)}</b><small class="soft"> ${esc(x.unit || '')}</small></td>
        <td><input class="inp price-inp" data-id="${esc(x.id)}" value="${Number(x.price) || 0}" inputmode="numeric" style="width:110px;height:34px;padding:4px 8px"></td>
        <td><button class="btn btn-ghost sm save-price" data-id="${esc(x.id)}">حفظ</button></td>
      </tr>`).join('');
      box.querySelectorAll('.save-price').forEach(b => {
        b.addEventListener('click', async () => {
          const id = b.dataset.id;
          const inp = box.querySelector('.price-inp[data-id="' + id + '"]');
          const val = Number(inp.value);
          if (!val || val < 0) return toast('السعر غلط', 'bad');
          if (MOCK) return toast('وضع تجريبي — الأسعار بتتحفظ بعد ربط قاعدة البيانات', 'bad');
          try {
            await api('/rest/v1/services?id=eq.' + encodeURIComponent(id), {
              method: 'PATCH', body: { price: val }, token: session.token
            });
            toast('اتحفظ سعر ' + id);
          } catch (e) { toast('مش راضي يحفظ: ' + (e.message || ''), 'bad'); }
        });
      });
    }

    async function loadOrders(session) {
      DASH_SESSION = session;
      let list;
      if (MOCK) list = mockOrders();
      else list = await api('/rest/v1/orders?select=*&order=created_at.desc&limit=200', { token: session.token });
      renderOrders(list);
    }

    function renderOrders(list) {
      const t = $('#rows');
      t.innerHTML = list.map(o => {
        const st = STATUS[o.status] || STATUS.pending_transfer;
        return `<tr data-code="${esc(o.code)}">
          <td><b>${esc(o.code)}</b></td>
          <td class="who"><b>${esc(o.customer_name)}</b><small>${esc(o.phone)}</small></td>
          <td>${esc(o.service_name)}</td>
          <td><b>${money(o.total)}</b></td>
          <td>${o.receipt_path && o.receipt_path !== 'no-file'
            ? `<a class="link" href="#" data-receipt="${esc(o.receipt_path)}">صورة التحويل</a>`
            : '<span class="soft">مفيش صورة</span>'} <span class="pay-tag">${esc(o.transfer_from || '—')}</span></td>
          <td><span class="badge ${st.cls}">${st.label}</span></td>
          <td class="soft">${new Date(o.created_at).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</td>
          <td><select class="inp stat-sel" data-code="${esc(o.code)}">
            <option value="pending_transfer"${o.status === 'pending_transfer' ? ' selected' : ''}>بانتظار مراجعة التحويل</option>
            <option value="confirmed"${o.status === 'confirmed' ? ' selected' : ''}>بانتظار التنفيذ</option>
            <option value="running"${o.status === 'running' ? ' selected' : ''}>قيد التنفيذ</option>
            <option value="done"${o.status === 'done' ? ' selected' : ''}>تم التنفيذ</option>
            <option value="rejected"${o.status === 'rejected' ? ' selected' : ''}>مرفوض</option>
          </select></td>
        </tr>`;
      }).join('');

      $('#sTotal').textContent = list.length;
      $('#sNew').textContent = list.filter(o => o.status === 'pending_transfer').length;
      $('#sRun').textContent = list.filter(o => o.status === 'confirmed' || o.status === 'running').length;
      $('#sDone').textContent = list.filter(o => o.status === 'done').length;
      const sum = list.filter(o => o.status !== 'rejected').reduce((a, o) => a + Number(o.total || 0), 0);
      $('#sMoney').textContent = money(sum);
      loadServicePrices();

      t.querySelectorAll('[data-receipt]').forEach(a => {
        a.addEventListener('click', async ev => {
          ev.preventDefault();
          const path = a.dataset.receipt;
          if (MOCK) return toast('وضع تجريبي — الصورة مش مرفوعة على السيرفر', 'bad');
          try {
            const s = JSON.parse(sessionStorage.getItem(LS_SESSION));
            const r = await api('/storage/v1/object/sign/receipts/' + path, {
              method: 'POST', body: { expiresIn: 3600 }, token: s.token
            });
            window.open(CFG.url + '/storage/v1' + r.signedURL, '_blank');
          } catch (e) { toast('مش قادر يفتح الصورة: ' + (e.message || ''), 'bad'); }
        });
      });

      t.querySelectorAll('.stat-sel').forEach(sel => {
        sel.addEventListener('change', async () => {
          const code = sel.dataset.code, status = sel.value;
          try {
            if (MOCK) {
              const arr = mockOrders().map(o => o.code === code ? Object.assign(o, { status: status }) : o);
              mockSave(arr); renderOrders(arr); toast('اتغيرت حالة ' + code);
            } else {
              const s = JSON.parse(sessionStorage.getItem(LS_SESSION));
              await api('/rest/v1/orders?code=eq.' + encodeURIComponent(code), { method: 'PATCH', body: { status: status }, token: s.token });
              toast('اتغيرت حالة ' + code);
              loadOrders(s);
            }
          } catch (e) { toast('مش راضية تتغير: ' + (e.message || ''), 'bad'); }
        });
      });
    }
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    const page = document.body.dataset.page;
    if (page === 'dash') return initDash();
    await loadSettings();
    applyChrome(); applyMaintenance();
    if (page === 'home') initHome();
    if (page === 'order') initOrder();
    if (page === 'track') initTrack();
    if (MOCK && page !== 'dash') {
      const b = document.createElement('div');
      b.className = 'mockbar';
      b.textContent = 'وضع تجريبي — البيانات محفوظة على الجهاز لحد ما نربط Supabase';
      document.body.appendChild(b);
    }
  });
})();
