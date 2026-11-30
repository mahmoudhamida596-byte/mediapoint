/* ميديا بوينت — لوحة التحكم */
(function () {
  const CFG = window.APP_CONFIG || {};
  const LS_SESSION = 'mp_session_v1';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(n || 0) + ' ج.م';

  const STATUS = {
    pending_transfer: { label: 'بانتظار مراجعة التحويل', cls: 'b-new' },
    confirmed: { label: 'بانتظار التنفيذ', cls: 'b-run' },
    running: { label: 'قيد التنفيذ', cls: 'b-run' },
    done: { label: 'تم التنفيذ', cls: 'b-done' },
    rejected: { label: 'مرفوض', cls: 'b-no' }
  };

  const ICON_LABELS = {
    spark: 'نجمة', ads: 'مكبر صوت (إعلانات)', shield: 'درع (توثيق)', badge: 'شارة (حساب موثّق)',
    doc: 'مستند', card: 'كارت دفع', star: 'نجمة مميزة', chart: 'رسم بياني',
    users: 'أشخاص', globe: 'كرة أرضية', bolt: 'برق (سريع)', phone: 'موبايل'
  };

  let SESSION = null;
  let SETTINGS = {};
  let SERVICES = [];
  let FAQ = [];
  let RULES = [];
  let ORDERS = [];

  function toast(msg, kind) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.className = 'toast show ' + (kind || '');
    clearTimeout(t._t);
    t._t = setTimeout(() => { t.className = 'toast'; }, 4000);
  }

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

  /* ---------- settings helpers ---------- */
  function getPath(obj, path) {
    return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function setPath(obj, path, val) {
    const parts = String(path).split('.');
    let o = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i], next = parts[i + 1];
      if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(next) ? [] : {};
      o = o[k];
    }
    o[parts[parts.length - 1]] = val;
  }

  async function loadSettings() {
    try {
      const s = await api('/rest/v1/rpc/get_settings', { method: 'POST', body: {} });
      if (s && typeof s === 'object') SETTINGS = s;
    } catch (e) { toast('مش قادر يجيب إعدادات الموقع: ' + e.message, 'bad'); }
    return SETTINGS;
  }

  async function saveKeys(keys) {
    const rows = keys.map(k => ({ key: k, value: SETTINGS[k] == null ? {} : SETTINGS[k] }));
    await api('/rest/v1/settings?on_conflict=key', {
      method: 'POST', token: SESSION.token,
      headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
      body: rows
    });
  }

  /* ---------- login ---------- */
  function showApp() {
    $('#login').classList.add('hidden');
    $('#dash').classList.remove('hidden');
  }

  function boot() {
    try {
      const h = new URLSearchParams((location.hash || '').replace(/^#/, ''));
      if (h.get('access_token')) {
        SESSION = { email: h.get('email') || '', token: h.get('access_token') };
        localStorage.setItem(LS_SESSION, JSON.stringify(SESSION));
        history.replaceState(null, '', location.pathname);
      }
    } catch (e) {}
    if (!SESSION) {
      try { SESSION = JSON.parse(localStorage.getItem(LS_SESSION) || 'null'); } catch (e) { SESSION = null; }
    }
    if (SESSION && SESSION.token) { showApp(); start(); }

    $('#loginBtn').addEventListener('click', async () => {
      const email = $('#email').value.trim(), pass = $('#pass').value;
      if (!email || !pass) return toast('اكتب الإيميل والباسورد', 'bad');
      const btn = $('#loginBtn'); btn.disabled = true; btn.textContent = 'بندخل…';
      try {
        const r = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: pass }, token: CFG.key });
        SESSION = { email: email, token: r.access_token };
        localStorage.setItem(LS_SESSION, JSON.stringify(SESSION));
        showApp(); start();
      } catch (e) {
        toast('الدخول مش صح: ' + (e.message || ''), 'bad');
      }
      btn.disabled = false; btn.textContent = 'دخول';
    });

    $('#pass').addEventListener('keydown', e => { if (e.key === 'Enter') $('#loginBtn').click(); });

    $('#otpBtn').addEventListener('click', async () => {
      const email = $('#email').value.trim();
      if (!email) return toast('اكتب الإيميل الأول', 'bad');
      const b = $('#otpBtn'); b.disabled = true; b.textContent = 'بنبعت…';
      try {
        const back = location.origin + location.pathname.replace(/[^/]*$/, '') + 'dashboard.html';
        await api('/auth/v1/otp?redirect_to=' + encodeURIComponent(back), { method: 'POST', body: { email: email }, token: CFG.key });
        toast('بعتنالك لينك دخول على الإيميل — افتحه من نفس الجهاز');
      } catch (e) { toast(e.message || 'مش قادر يبعت اللينك', 'bad'); }
      b.disabled = false; b.textContent = 'ابعتلي لينك دخول على الإيميل';
    });

    $('#logout').addEventListener('click', e => {
      e.preventDefault();
      localStorage.removeItem(LS_SESSION);
      location.reload();
    });
  }

  async function start() {
    await loadSettings();
    await loadServices();
    bindTabs();
    bindServices();
    bindContent();
    bindContact();
    await loadOrders();
    autoRefreshOrders();
  }

  /* ---------- tabs ---------- */
  const TITLES = {
    orders: ['الطلبات', 'كل طلب جديد بيظهر هنا في نفس اللحظة، وتغيير الحالة بيظهر للعميل في صفحة التتبع.'],
    services: ['الخدمات والأسعار', 'أضف خدمة، غيّر سعرها أو وصفها، أو خبيها من الموقع.'],
    content: ['محتوى الموقع', 'كل نص العميل بيقرأه في الصفحة الرئيسية بيتعدل من هنا.'],
    customers: ['العملاء', 'كل عميل وعدد طلباته وإجمالي اللي دفعه.'],
    coupons: ['الكوبونات', 'اعمل كود خصم وحدد نسبته وعدد مرات استخدامه.'],
    contact: ['الأرقام والإعدادات', 'رقم المحفظة وواتساب ونسبة الخصم.']
  };

  function showTab(tab) {
    $$('[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
    $$('.tab-panel').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== tab));
    const t = TITLES[tab] || ['', ''];
    $('#pageTitle').textContent = t[0];
    $('#pageSub').textContent = t[1];
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function bindTabs() {
    $$('[data-tab]').forEach(a => {
      a.addEventListener('click', e => {
        e.preventDefault();
        showTab(a.dataset.tab);
      });
    });
  }

  /* ---------- orders ---------- */
  async function loadOrders(silent) {
    try {
      ORDERS = await api('/rest/v1/orders?select=*&order=created_at.desc&limit=200', { token: SESSION.token });
    } catch (e) {
      if (silent) return;
      toast('مش قادر يجيب الطلبات: ' + e.message, 'bad');
      ORDERS = [];
    }
    renderOrders(ORDERS);
    renderCustomers();
  }
  let OT = null;
  function autoRefreshOrders() {
    if (OT) return;
    OT = setInterval(() => {
      if (document.hidden || !SESSION || !SESSION.token) return;
      const ae = document.activeElement;
      if (ae && ae.classList && ae.classList.contains('stat-sel')) return;
      loadOrders(true);
    }, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && SESSION && SESSION.token) loadOrders(true); });
    window.addEventListener('focus', () => { if (SESSION && SESSION.token) loadOrders(true); });
  }

  function renderOrders(list) {
    const t = $('#rows');
    if (!list.length) {
      t.innerHTML = '<tr><td colspan="9" class="soft" style="text-align:center;padding:22px">مفيش طلبات لسه. أول طلب هيظهر هنا أول ما حد يطلبه من الموقع.</td></tr>';
    } else {
      t.innerHTML = list.map(o => {
        const s = STATUS[o.status] || STATUS.pending_transfer;
        return '<tr data-code="' + esc(o.code) + '">'
          + '<td><b>' + esc(o.code) + '</b></td>'
          + '<td class="who"><b>' + esc(o.customer_name) + '</b><small>' + esc(o.phone) + '</small></td>'
          + '<td class="osv">' + (window.MP_ICON ? ico((SERVICES.find(x => x.id === o.service_id || x.name === o.service_name) || {}).platform_key || '', 30) : '') + '<span>' + esc(o.service_name) + '</span></td>'
          + '<td><b>' + money(o.total) + '</b></td>'
          + '<td>' + (o.receipt_path && o.receipt_path !== 'no-file'
            ? '<a class="link" href="#" data-receipt="' + esc(o.receipt_path) + '">صورة التحويل</a>'
            : '<span class="soft">مفيش صورة</span>') + ' <span class="pay-tag">' + esc(o.transfer_from || '—') + '</span></td>'
          + '<td><span class="badge ' + s.cls + '">' + s.label + '</span></td>'
          + '<td class="soft">' + new Date(o.created_at).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + '</td>'
          + '<td><select class="inp stat-sel" data-code="' + esc(o.code) + '">'
          + ['pending_transfer', 'confirmed', 'running', 'done', 'rejected'].map(k =>
            '<option value="' + k + '"' + (o.status === k ? ' selected' : '') + '>' + STATUS[k].label + '</option>').join('')
          + '</select></td>'
          + '<td><button class="btn btn-ghost sm del-order" data-code="' + esc(o.code) + '" title="مسح الطلب">مسح</button></td>'
          + '</tr>';
      }).join('');
    }

    $('#sTotal').textContent = list.length;
    $('#sNew').textContent = list.filter(o => o.status === 'pending_transfer').length;
    $('#sRun').textContent = list.filter(o => o.status === 'confirmed' || o.status === 'running').length;
    $('#sDone').textContent = list.filter(o => o.status === 'done').length;
    const sum = list.filter(o => o.status !== 'rejected').reduce((a, o) => a + Number(o.total || 0), 0);
    $('#sMoney').textContent = money(sum);
    try {
      const cb = $('#ordChart');
      if (cb) {
        const days = [];
        for (let i = 6; i >= 0; i--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); days.push(d); }
        const cnt = days.map(d => list.filter(o => { const t = new Date(o.created_at); return t >= d && t < new Date(d.getTime() + 864e5); }).length);
        const mx = Math.max(1, ...cnt);
        const W = 320, H = 130, pts = cnt.map((v, i) => [W - 14 - i * (W - 28) / 6, H - 22 - v / mx * (H - 44)]);
        const dd = 'M' + pts.map(p => p[0].toFixed(0) + ',' + p[1].toFixed(0)).join(' L');
        cb.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F6F6B" stop-opacity=".35"/><stop offset="1" stop-color="#2F6F6B" stop-opacity="0"/></linearGradient></defs>'
          + '<path d="' + dd + ' L' + pts[pts.length - 1][0].toFixed(0) + ',' + (H - 8) + ' L' + pts[0][0].toFixed(0) + ',' + (H - 8) + 'Z" fill="url(#lg)"/>'
          + '<path d="' + dd + '" fill="none" stroke="#2F6F6B" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>'
          + pts.map((p, i) => '<circle cx="' + p[0].toFixed(0) + '" cy="' + p[1].toFixed(0) + '" r="' + (i === 0 ? 5 : 3) + '" fill="' + (i === 0 ? '#C9A66B' : '#2F6F6B') + '"/>').join('') + '</svg>'
          + '<div class="dl">' + days.slice().reverse().map(d => '<span>' + d.toLocaleDateString('ar-EG', { weekday: 'short' }) + '</span>').join('') + '</div>';
      }
    } catch (e) {}

    t.querySelectorAll('[data-receipt]').forEach(a => {
      a.addEventListener('click', async ev => {
        ev.preventDefault();
        try {
          const r = await api('/storage/v1/object/sign/receipts/' + a.dataset.receipt, {
            method: 'POST', body: { expiresIn: 3600 }, token: SESSION.token
          });
          window.open(CFG.url + '/storage/v1' + r.signedURL, '_blank');
        } catch (e) { toast('مش قادر يفتح الصورة: ' + (e.message || ''), 'bad'); }
      });
    });

    t.querySelectorAll('.stat-sel').forEach(sel => {
      sel.addEventListener('change', async () => {
        const code = sel.dataset.code, status = sel.value;
        try {
          await api('/rest/v1/orders?code=eq.' + encodeURIComponent(code), { method: 'PATCH', body: { status: status }, token: SESSION.token });
          toast('اتغيرت حالة ' + code);
          loadOrders();
        } catch (e) { toast('مش راضية تتغير: ' + (e.message || ''), 'bad'); }
      });
    });

    t.querySelectorAll('.del-order').forEach(b => {
      b.addEventListener('click', async () => {
        const code = b.dataset.code;
        if (!confirm('تمسح الطلب ' + code + '؟ الخطوة دي مش بترجع.')) return;
        try {
          await api('/rest/v1/rpc/delete_order', { method: 'POST', body: { p_code: code }, token: SESSION.token });
          toast('اتمسح ' + code);
          loadOrders();
        } catch (e) { toast('مش قادر يمسح: ' + (e.message || ''), 'bad'); }
      });
    });
  }

  /* ---------- services ---------- */
  /* ---------- services (phase 1: categories, platforms, discount, archive) ---------- */
  let CATS = [], PLATS = [], SF = { q: '', cat: '', view: 'active' };
  const num = n => Number(n || 0).toLocaleString('ar-EG', { maximumFractionDigits: 2, useGrouping: false });
  const ico = (key, size) => (window.MP_ICON ? window.MP_ICON(key, size || 40, (PLATS.find(p => p.key === key) || {}).brand_color) : '');

  async function loadServices() {
    try {
      const r = await Promise.all([
        api('/rest/v1/services?select=*&order=sort.asc', { token: SESSION.token }),
        api('/rest/v1/categories?select=*&order=sort.asc', { token: SESSION.token }).catch(() => null),
        api('/rest/v1/platforms?select=*&order=sort.asc', { token: SESSION.token }).catch(() => null)
      ]);
      SERVICES = r[0]; CATS = r[1] || []; PLATS = r[2] || [];
      if (!r[1] || !r[2]) toast('الأقسام والمنصات مش جاهزة في القاعدة بعد', 'bad');
    } catch (e) {
      toast('مش قادر يجيب الخدمات: ' + e.message, 'bad');
      SERVICES = [];
    }
    renderServices();
  }

  function finalPrice(s) {
    const p = Number(s.price) || 0;
    if (s.discount_ends_at && new Date(s.discount_ends_at) < new Date()) return p;
    if (s.discount_type === 'percent') return Math.max(0, Math.round(p * (1 - Number(s.discount_value || 0) / 100) * 100) / 100);
    if (s.discount_type === 'fixed') return Math.max(0, p - Number(s.discount_value || 0));
    return p;
  }
  const hasDiscount = s => finalPrice(s) < (Number(s.price) || 0);
  const isArchived = s => !!s.archived_at;

  function renderServices() {
    const box = $('#svcCards');
    if (!box) return;
    const cnt = { active: 0, hidden: 0, archived: 0 };
    SERVICES.forEach(s => { cnt[isArchived(s) ? 'archived' : (s.active ? 'active' : 'hidden')]++; });
    $('#svcViews').innerHTML = [['active', 'ظاهرة'], ['hidden', 'مخفية'], ['archived', 'مؤرشفة']].map(v =>
      '<button class="chip' + (SF.view === v[0] ? ' on' : '') + '" data-view="' + v[0] + '">' + v[1] + ' <b>' + num(cnt[v[0]]) + '</b></button>').join('');
    $('#svcCats').innerHTML = '<button class="chip' + (!SF.cat ? ' on' : '') + '" data-cat="">كل الأقسام</button>'
      + CATS.map(c => '<button class="chip' + (SF.cat === c.id ? ' on' : '') + '" data-cat="' + esc(c.id) + '">' + esc(c.name) + '</button>').join('');
    const q = SF.q.trim();
    const list = SERVICES.filter(s => {
      const st = isArchived(s) ? 'archived' : (s.active ? 'active' : 'hidden');
      return st === SF.view && (!SF.cat || s.category_id === SF.cat) && (!q || (s.name + ' ' + (s.description || '')).indexOf(q) >= 0);
    }).sort((a, b) => (a.sort || 0) - (b.sort || 0));
    if (!list.length) { box.innerHTML = '<div class="empty">مفيش خدمات هنا.</div>'; return; }
    box.innerHTML = list.map(s => {
      const cat = CATS.find(c => c.id === s.category_id);
      const fp = finalPrice(s);
      const priceHtml = (Number(s.price) > 0)
        ? (hasDiscount(s) ? '<b>' + money(fp) + '</b><s>' + money(s.price) + '</s>' : '<b>' + money(s.price) + '</b>')
        : '<b class="soft">بالاتفاق</b>';
      return '<div class="svc-row' + (s.active ? '' : ' off') + '" data-id="' + esc(s.id) + '">'
        + '<div class="svc-ic">' + ico(s.platform_key || '', 44) + '</div>'
        + '<div class="svc-main"><b class="svc-t">' + esc(s.name) + '</b>'
        + '<small>' + (cat ? esc(cat.name) : 'بدون قسم') + (s.unit ? ' · ' + esc(s.unit) : '') + '</small>'
        + '<div class="svc-tags">' + (s.show_home ? '<span class="tg">في الرئيسية</span>' : '') + (hasDiscount(s) ? '<span class="tg g">خصم</span>' : '') + '</div></div>'
        + '<div class="svc-pr">' + priceHtml + '</div>'
        + '<div class="svc-act">'
        + (isArchived(s) ? '<button class="btn btn-ghost sm" data-a="restore">استرجاع</button>'
          : '<button class="btn btn-ghost sm" data-a="up" title="لفوق">▲</button><button class="btn btn-ghost sm" data-a="down" title="لتحت">▼</button>'
            + '<button class="btn btn-ghost sm" data-a="toggle">' + (s.active ? 'إخفاء' : 'إظهار') + '</button>'
            + '<button class="btn btn-primary sm" data-a="edit">تعديل</button>')
        + '</div></div>';
    }).join('');
  }

  function platOptions(sel) {
    return '<option value="">بدون منصة (أيقونة عامة)</option>' + PLATS.filter(p => p.active || p.key === sel).map(p =>
      '<option value="' + esc(p.key) + '"' + (p.key === sel ? ' selected' : '') + '>' + esc(p.name_ar) + '</option>').join('');
  }
  function catOptions(sel) {
    return '<option value="">بدون قسم</option>' + CATS.map(c => '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
  }
  const toLocalDT = iso => { if (!iso) return ''; const d = new Date(iso); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };

  function openEditor(id) {
    const s = id ? SERVICES.find(x => x.id === id) : { active: true, discount_type: 'none', discount_value: 0, price: 0, show_home: false, sort: SERVICES.reduce((a, x) => Math.max(a, x.sort || 0), 0) + 1 };
    if (!s) return;
    const ed = $('#svcEditor');
    ed.dataset.id = id || '';
    ed.querySelector('h3').textContent = id ? 'تعديل الخدمة' : 'خدمة جديدة';
    $('#eName').value = s.name || ''; $('#eDesc').value = s.description || '';
    $('#eCat').innerHTML = catOptions(s.category_id || ''); $('#ePlat').innerHTML = platOptions(s.platform_key || '');
    $('#ePrice').value = Number(s.price) || 0; $('#eUnit').value = s.unit || '';
    $('#eDT').value = s.discount_type || 'none'; $('#eDV').value = Number(s.discount_value) || 0; $('#eDE').value = toLocalDT(s.discount_ends_at);
    $('#eHome').checked = !!s.show_home; $('#eHomeSort').value = s.home_sort || 0; $('#eSort').value = s.sort || 0;
    $('#eActive').checked = s.active !== false; $('#eBadge').value = s.badge || '';
    $('#ePrev').innerHTML = ico(s.platform_key || '', 44);
    $('#eArchive').classList.toggle('hidden', !id);
    ed.classList.remove('hidden');
  }
  const closeEditor = () => $('#svcEditor').classList.add('hidden');

  function slugify(name, id) { return (id || '').toLowerCase(); }

  async function saveEditor() {
    const id = $('#svcEditor').dataset.id;
    const name = $('#eName').value.trim();
    const price = Number($('#ePrice').value);
    const dt = $('#eDT').value, dv = Number($('#eDV').value) || 0;
    if (!name) return toast('اكتب اسم الخدمة', 'bad');
    if (!(price >= 0)) return toast('السعر مش صح', 'bad');
    if (dt !== 'none' && dv <= 0) return toast('اكتب قيمة الخصم', 'bad');
    if (dt === 'percent' && dv > 100) return toast('نسبة الخصم أكبر من ١٠٠٪', 'bad');
    if (dt === 'fixed' && dv > price) return toast('الخصم أكبر من السعر', 'bad');
    const ends = $('#eDE').value ? new Date($('#eDE').value).toISOString() : null;
    const body = {
      name: name, description: $('#eDesc').value.trim(), category_id: $('#eCat').value || null, platform_key: $('#ePlat').value || null,
      price: price, unit: $('#eUnit').value.trim(), discount_type: dt, discount_value: dt === 'none' ? 0 : dv, discount_ends_at: dt === 'none' ? null : ends,
      show_home: $('#eHome').checked, home_sort: Number($('#eHomeSort').value) || 0, sort: Number($('#eSort').value) || 0,
      active: $('#eActive').checked, badge: $('#eBadge').value.trim() || null
    };
    const btn = $('#eSave'); btn.disabled = true;
    try {
      if (id) {
        await api('/rest/v1/services?id=eq.' + encodeURIComponent(id), { method: 'PATCH', token: SESSION.token, body: body });
      } else {
        const nid = 'svc-' + Date.now().toString(36);
        await api('/rest/v1/services', { method: 'POST', token: SESSION.token, headers: { 'Prefer': 'return=minimal' }, body: Object.assign({ id: nid, slug: nid, icon: 'spark' }, body) });
      }
      toast(id ? 'اتحفظت' : 'اتضافت الخدمة');
      closeEditor(); await loadServices();
    } catch (e) { toast('مش قادر يحفظ: ' + (e.message || ''), 'bad'); }
    btn.disabled = false;
  }

  async function patchService(id, body, msg) {
    try {
      await api('/rest/v1/services?id=eq.' + encodeURIComponent(id), { method: 'PATCH', token: SESSION.token, body: body });
      toast(msg); await loadServices();
    } catch (e) { toast('مش قادر ينفذ: ' + (e.message || ''), 'bad'); }
  }

  async function moveService(id, dir) {
    const list = SERVICES.filter(s => !isArchived(s)).sort((a, b) => (a.sort || 0) - (b.sort || 0));
    list.forEach((s, i) => { s._o = i + 1; });
    const i = list.findIndex(s => s.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    try {
      await api('/rest/v1/services?id=eq.' + encodeURIComponent(list[i].id), { method: 'PATCH', token: SESSION.token, body: { sort: list[j]._o } });
      await api('/rest/v1/services?id=eq.' + encodeURIComponent(list[j].id), { method: 'PATCH', token: SESSION.token, body: { sort: list[i]._o } });
      await loadServices();
    } catch (e) { toast('الترتيب ماتغيرش: ' + (e.message || ''), 'bad'); }
  }

  function renderTaxo() {
    $('#catList').innerHTML = CATS.map(c => '<div class="tx" data-id="' + esc(c.id) + '"><input class="inp tx-n" value="' + esc(c.name) + '">'
      + '<label class="on-off"><input type="checkbox" class="tx-a"' + (c.active ? ' checked' : '') + '> ظاهر</label>'
      + '<label class="on-off"><input type="checkbox" class="tx-h"' + (c.show_home ? ' checked' : '') + '> الرئيسية</label>'
      + '<button class="btn btn-ghost sm tx-s">حفظ</button></div>').join('');
    $('#platList').innerHTML = PLATS.map(p => '<div class="tx" data-key="' + esc(p.key) + '">' + ico(p.key, 34)
      + '<input class="inp tx-n" value="' + esc(p.name_ar) + '"><label class="on-off"><input type="checkbox" class="tx-a"' + (p.active ? ' checked' : '') + '> ظاهر</label>'
      + '<button class="btn btn-ghost sm tx-s">حفظ</button></div>').join('');
  }

  function bindServices() {
    $('#svcSearch').addEventListener('input', e => { SF.q = e.target.value; renderServices(); });
    $('#svcViews').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) { SF.view = b.dataset.view; renderServices(); } });
    $('#svcCats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { SF.cat = b.dataset.cat; renderServices(); } });
    $('#addSvc').addEventListener('click', () => openEditor(null));
    $('#eClose').addEventListener('click', closeEditor);
    $('#eSave').addEventListener('click', saveEditor);
    $('#ePlat').addEventListener('change', e => { $('#ePrev').innerHTML = ico(e.target.value, 44); });
    $('#eArchive').addEventListener('click', () => {
      const id = $('#svcEditor').dataset.id;
      if (!id) return;
      if (!confirm('تأرشف الخدمة؟ هتختفي من الموقع وتفضل محفوظة وتقدر تسترجعها.')) return;
      closeEditor(); patchService(id, { archived_at: new Date().toISOString(), active: false }, 'اتأرشفت');
    });
    $('#svcCards').addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.closest('.svc-row').dataset.id, s = SERVICES.find(x => x.id === id); if (!s) return;
      const a = b.dataset.a;
      if (a === 'edit') openEditor(id);
      if (a === 'toggle') patchService(id, { active: !s.active }, s.active ? 'اتخبت من الموقع' : 'ظاهرة على الموقع');
      if (a === 'restore') patchService(id, { archived_at: null }, 'اتسترجعت (مخفية، فعّلها لما تحب)');
      if (a === 'up') moveService(id, -1);
      if (a === 'down') moveService(id, 1);
    });
    $('#taxoBtn').addEventListener('click', () => { $('#taxo').classList.toggle('hidden'); renderTaxo(); });
    $('#catList').addEventListener('click', async e => {
      if (!e.target.classList.contains('tx-s')) return;
      const r = e.target.closest('.tx'); const id = r.dataset.id;
      try { await api('/rest/v1/categories?id=eq.' + encodeURIComponent(id), { method: 'PATCH', token: SESSION.token, body: { name: r.querySelector('.tx-n').value.trim(), active: r.querySelector('.tx-a').checked, show_home: r.querySelector('.tx-h').checked } }); toast('اتحفظ القسم'); loadServices().then(renderTaxo); } catch (err) { toast(err.message, 'bad'); }
    });
    $('#platList').addEventListener('click', async e => {
      if (!e.target.classList.contains('tx-s')) return;
      const r = e.target.closest('.tx'); const k = r.dataset.key;
      try { await api('/rest/v1/platforms?key=eq.' + encodeURIComponent(k), { method: 'PATCH', token: SESSION.token, body: { name_ar: r.querySelector('.tx-n').value.trim(), active: r.querySelector('.tx-a').checked } }); toast('اتحفظت المنصة'); loadServices().then(renderTaxo); } catch (err) { toast(err.message, 'bad'); }
    });
    $('#addCat').addEventListener('click', async () => {
      const n = $('#newCat').value.trim(); if (!n) return toast('اكتب اسم القسم', 'bad');
      const id = 'cat-' + Date.now().toString(36);
      try { await api('/rest/v1/categories', { method: 'POST', token: SESSION.token, headers: { 'Prefer': 'return=minimal' }, body: { id: id, name: n, slug: id, sort: CATS.length + 1 } }); $('#newCat').value = ''; toast('اتضاف القسم'); loadServices().then(renderTaxo); } catch (err) { toast(err.message, 'bad'); }
    });
    $('#addPlat').addEventListener('click', async () => {
      const n = $('#newPlat').value.trim(), k = $('#newPlatKey').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!n || !k) return toast('اكتب اسم المنصة ومعرّف بالإنجليزي', 'bad');
      try { await api('/rest/v1/platforms', { method: 'POST', token: SESSION.token, headers: { 'Prefer': 'return=minimal' }, body: { key: k, name_ar: n, brand_color: '#2F6F6B', sort: PLATS.length + 1 } }); $('#newPlat').value = ''; $('#newPlatKey').value = ''; toast('اتضافت المنصة'); loadServices().then(renderTaxo); } catch (err) { toast(err.message, 'bad'); }
    });
  }

  /* ---------- content forms ---------- */
  function field(f) {
    const val = getPath(SETTINGS, f.k);
    if (f.type === 'bool') {
      return '<div class="field full"><label class="check"><input type="checkbox" data-k="' + f.k + '"' + (val ? ' checked' : '') + '> ' + esc(f.label) + '</label></div>';
    }
    if (f.type === 'textarea') {
      return '<div class="field full"><label>' + esc(f.label) + '</label><textarea class="inp ta" data-k="' + f.k + '" rows="2">' + esc(val || '') + '</textarea></div>';
    }
    return '<div class="field"><label>' + esc(f.label) + '</label><input class="inp" data-k="' + f.k + '"' + (f.type === 'num' ? ' inputmode="numeric"' : '') + ' value="' + esc(val == null ? '' : val) + '" placeholder="' + esc(f.ph || '') + '"></div>';
  }

  function buildForm(sel, fields) {
    const box = $(sel);
    if (!box) return;
    box.innerHTML = fields.map(field).join('');
  }

  const F_HERO = [
    { k: 'hero.eyebrow', label: 'سطر صغير فوق العنوان' },
    { k: 'hero.title', label: 'العنوان الرئيسي', type: 'textarea' },
    { k: 'hero.lead', label: 'النص اللي تحت العنوان', type: 'textarea' },
    { k: 'hero.chips.0', label: 'الشريط ١' },
    { k: 'hero.chips.1', label: 'الشريط ٢' },
    { k: 'hero.chips.2', label: 'الشريط ٣' },
    { k: 'brand.name', label: 'اسم الموقع' },
    { k: 'brand.tagline', label: 'السطر تحت الاسم' }
  ];
  const F_ANNOUNCE = [
    { k: 'announce.on', label: 'شريط الإعلان ظاهر فوق الموقع', type: 'bool' },
    { k: 'announce.text', label: 'نص الشريط', type: 'textarea' }
  ];
  const F_MAINT = [
    { k: 'maintenance.on', label: 'تشغيل وضع الصيانة', type: 'bool' },
    { k: 'maintenance.text', label: 'رسالة الصيانة للزوار', type: 'textarea' }
  ];
  const F_SECTIONS = [
    { k: 'sections.services.title', label: 'قسم الخدمات — العنوان' },
    { k: 'sections.services.sub', label: 'قسم الخدمات — السطر تحته', type: 'textarea' },
    { k: 'sections.how.title', label: 'قسم طريقة الطلب — العنوان' },
    { k: 'sections.how.sub', label: 'قسم طريقة الطلب — السطر تحته', type: 'textarea' },
    { k: 'sections.ads.title', label: 'قسم الإعلانات — العنوان' },
    { k: 'sections.ads.sub', label: 'قسم الإعلانات — السطر تحته', type: 'textarea' },
    { k: 'sections.payfull.title', label: 'قسم الدفع بالنيابة — العنوان' },
    { k: 'sections.payfull.sub', label: 'قسم الدفع بالنيابة — السطر تحته', type: 'textarea' },
    { k: 'sections.rules.title', label: 'قسم الشروط — العنوان' },
    { k: 'sections.rules.sub', label: 'قسم الشروط — النص', type: 'textarea' },
    { k: 'sections.faq.title', label: 'قسم الأسئلة — العنوان' },
    { k: 'sections.referral.title', label: 'قسم كود الإحالة — العنوان' },
    { k: 'sections.referral.sub', label: 'قسم كود الإحالة — النص', type: 'textarea' }
  ];
  const F_CONTACT = [
    { k: 'contact.phone', label: 'الرقم اللي بيظهر للعميل' },
    { k: 'contact.whatsapp', label: 'رقم واتساب (بصيغة دولية 20…)' },
    { k: 'contact.wallet', label: 'رقم اتصالات كاش' },
    { k: 'contact.walletName', label: 'اسم المحفظة' },
    { k: 'contact.hours', label: 'مواعيد الشغل' },
    { k: 'contact.payNote', label: 'سطر طرق الدفع' }
  ];
  const F_REFERRAL = [
    { k: 'referral.discount', label: 'نسبة الخصم لأول طلب بكود إحالة (%)', type: 'num' }
  ];

  function renderFaq() {
    const box = $('#faqEditor');
    box.innerHTML = FAQ.map((x, i) => '<div class="edit-row" data-i="' + i + '">'
      + '<input class="inp faq-q" placeholder="السؤال" value="' + esc(x.q || '') + '">'
      + '<textarea class="inp ta faq-a" rows="2" placeholder="الإجابة">' + esc(x.a || '') + '</textarea>'
      + '<button class="btn btn-ghost sm faq-del">مسح</button></div>').join('')
      || '<div class="soft" style="font-size:13px">مفيش أسئلة.</div>';
  }

  function renderRules() {
    const box = $('#rulesEditor');
    box.innerHTML = RULES.map((x, i) => '<div class="edit-row one" data-i="' + i + '">'
      + '<input class="inp rule-v" value="' + esc(x || '') + '">'
      + '<button class="btn btn-ghost sm rule-del">مسح</button></div>').join('')
      || '<div class="soft" style="font-size:13px">مفيش بنود.</div>';
  }

  function collectForm(sel) {
    $$(sel + ' [data-k]').forEach(el => {
      const k = el.dataset.k;
      const v = el.type === 'checkbox' ? el.checked : el.value.trim();
      setPath(SETTINGS, k, v);
    });
  }

  function bindContent() {
    buildForm('#formHero', F_HERO);
    buildForm('#formAnnounce', F_ANNOUNCE);
    buildForm('#formSections', F_SECTIONS);
    FAQ = Array.isArray(getPath(SETTINGS, 'faq.items')) ? getPath(SETTINGS, 'faq.items').slice() : [];
    RULES = Array.isArray(getPath(SETTINGS, 'rules.items')) ? getPath(SETTINGS, 'rules.items').slice() : [];
    renderFaq(); renderRules();

    $('#addFaq').addEventListener('click', () => { FAQ.push({ q: '', a: '' }); renderFaq(); });
    $('#faqEditor').addEventListener('click', e => {
      if (!e.target.classList.contains('faq-del')) return;
      const i = Number(e.target.closest('.edit-row').dataset.i);
      FAQ.splice(i, 1); renderFaq();
    });
    $('#faqEditor').addEventListener('input', e => {
      const row = e.target.closest('.edit-row'); if (!row) return;
      const i = Number(row.dataset.i);
      if (e.target.classList.contains('faq-q')) FAQ[i].q = e.target.value;
      if (e.target.classList.contains('faq-a')) FAQ[i].a = e.target.value;
    });

    $('#addRule').addEventListener('click', () => { RULES.push(''); renderRules(); });
    $('#rulesEditor').addEventListener('click', e => {
      if (!e.target.classList.contains('rule-del')) return;
      const i = Number(e.target.closest('.edit-row').dataset.i);
      RULES.splice(i, 1); renderRules();
    });
    $('#rulesEditor').addEventListener('input', e => {
      const row = e.target.closest('.edit-row'); if (!row) return;
      RULES[Number(row.dataset.i)] = e.target.value;
    });

    $('#saveContent').addEventListener('click', async () => {
      collectForm('#formHero'); collectForm('#formAnnounce'); collectForm('#formSections');
      SETTINGS.faq = { items: FAQ.filter(x => (x.q || '').trim()) };
      SETTINGS.rules = { items: RULES.filter(x => (x || '').trim()) };
      const btn = $('#saveContent'); btn.disabled = true; btn.textContent = 'بنحفظ…';
      try {
        await saveKeys(['hero', 'announce', 'sections', 'faq', 'rules', 'brand']);
        $('#contentSaved').textContent = 'اتحفظ ✓ — افتح الموقع تشوفه';
        setTimeout(() => { $('#contentSaved').textContent = ''; }, 5000);
      } catch (e) { toast('مش قادر يحفظ: ' + (e.message || ''), 'bad'); }
      btn.disabled = false; btn.textContent = 'حفظ محتوى الموقع';
    });
  }

  function bindContact() {
    buildForm('#formContact', F_CONTACT);
    buildForm('#formReferral', F_REFERRAL);
    buildForm('#formMaint', F_MAINT);
    $('#saveContact').addEventListener('click', async () => {
      collectForm('#formContact'); collectForm('#formReferral'); collectForm('#formMaint');
      const btn = $('#saveContact'); btn.disabled = true; btn.textContent = 'بنحفظ…';
      try {
        await saveKeys(['contact', 'referral', 'maintenance']);
        $('#contactSaved').textContent = 'اتحفظ ✓';
        setTimeout(() => { $('#contactSaved').textContent = ''; }, 5000);
      } catch (e) { toast('مش قادر يحفظ: ' + (e.message || ''), 'bad'); }
      btn.disabled = false; btn.textContent = 'حفظ الأرقام';
    });
  }

  /* ---------- customers (from orders) ---------- */
  function renderCustomers() {
    const tb = $('#custRows'); if (!tb) return;
    const m = {};
    ORDERS.forEach(o => {
      const k = o.phone || '—';
      const c = m[k] || (m[k] = { name: o.customer_name, phone: k, n: 0, sum: 0, last: o.created_at });
      c.n++; if (o.status !== 'rejected') c.sum += Number(o.total || 0);
      if (o.created_at > c.last) c.last = o.created_at;
    });
    const rows = Object.values(m).sort((x, y) => (y.last > x.last ? 1 : -1));
    tb.innerHTML = rows.length ? rows.map(c => '<tr><td>' + esc(c.name) + '</td><td style="direction:ltr;text-align:right">' + esc(c.phone) + '</td><td>' + c.n.toLocaleString('ar-EG') + '</td><td>' + money(c.sum) + '</td><td>' + esc(new Date(c.last).toLocaleDateString('ar-EG')) + '</td></tr>').join('')
      : '<tr><td colspan="5" class="soft" style="text-align:center;padding:22px">مفيش عملاء لسه. أول طلب هيظهر هنا.</td></tr>';
  }

  /* ---------- coupons ---------- */
  let COUPONS = [];
  async function loadCoupons() {
    try { COUPONS = await api('/rest/v1/mp_coupons?select=*&order=created_at.desc', { token: SESSION.token }); }
    catch (e) { COUPONS = []; toast('مش قادر يجيب الكوبونات: ' + e.message, 'bad'); }
    const tb = $('#cpRows');
    tb.innerHTML = COUPONS.length ? COUPONS.map(c => '<tr><td><b style="direction:ltr;display:inline-block">' + esc(c.code) + '</b></td><td>' + Number(c.percent).toLocaleString('ar-EG') + '٪</td><td>'
      + Number(c.uses).toLocaleString('ar-EG') + (c.max_uses ? ' / ' + Number(c.max_uses).toLocaleString('ar-EG') : '') + '</td><td>' + (c.expires_at ? esc(new Date(c.expires_at).toLocaleDateString('ar-EG')) : '—') + '</td>'
      + '<td><button class="btn btn-ghost sm cp-tg" data-id="' + Number(c.id) + '">' + (c.active ? 'شغّال (اضغط للإيقاف)' : 'موقوف (اضغط للتشغيل)') + '</button></td>'
      + '<td><button class="btn btn-ghost sm cp-del" data-id="' + Number(c.id) + '">مسح</button></td></tr>').join('')
      : '<tr><td colspan="6" class="soft" style="text-align:center;padding:22px">مفيش كوبونات. أضف أول كوبون من تحت.</td></tr>';
  }
  function bindCoupons() {
    loadCoupons();
    $('#cpRows').addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const id = Number(t.dataset.id), c = COUPONS.find(x => Number(x.id) === id); if (!c) return;
      try {
        if (t.classList.contains('cp-tg')) {
          await api('/rest/v1/mp_coupons?id=eq.' + id, { method: 'PATCH', token: SESSION.token, headers: { 'Prefer': 'return=minimal' }, body: { active: !c.active } });
        } else if (t.classList.contains('cp-del')) {
          if (!confirm('تمسح الكوبون ' + c.code + '؟')) return;
          await api('/rest/v1/mp_coupons?id=eq.' + id, { method: 'DELETE', token: SESSION.token, headers: { 'Prefer': 'return=minimal' } });
        } else return;
        loadCoupons();
      } catch (er) { toast('فشل: ' + er.message, 'bad'); }
    });
    $('#cpAdd').addEventListener('click', async () => {
      const code = $('#cpCode').value.trim().toUpperCase(), pct = Number($('#cpPct').value);
      if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return toast('الكود حروف إنجليزي وأرقام (٣ لـ ٢٠)', 'bad');
      if (!(pct > 0 && pct <= 90)) return toast('النسبة من ١ لـ ٩٠', 'bad');
      const mx = parseInt($('#cpMax').value, 10), ex = $('#cpExp').value;
      try {
        await api('/rest/v1/mp_coupons', { method: 'POST', token: SESSION.token, headers: { 'Prefer': 'return=minimal' },
          body: { code: code, percent: pct, max_uses: mx > 0 ? mx : null, expires_at: ex ? new Date(ex + 'T23:59:59').toISOString() : null } });
        ['cpCode', 'cpPct', 'cpMax', 'cpExp'].forEach(i => { $('#' + i).value = ''; });
        toast('اتضاف الكوبون', 'ok'); loadCoupons();
      } catch (er) { toast('فشل: ' + (/duplicate|unique/i.test(er.message) ? 'الكود موجود قبل كده' : er.message), 'bad'); }
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
