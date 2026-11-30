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
  }

  /* ---------- tabs ---------- */
  const TITLES = {
    orders: ['الطلبات', 'كل طلب جديد بيظهر هنا في نفس اللحظة، وتغيير الحالة بيظهر للعميل في صفحة التتبع.'],
    services: ['الخدمات والأسعار', 'أضف خدمة، غيّر سعرها أو وصفها، أو خبيها من الموقع.'],
    content: ['محتوى الموقع', 'كل نص العميل بيقرأه في الصفحة الرئيسية بيتعدل من هنا.'],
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
  async function loadOrders() {
    try {
      ORDERS = await api('/rest/v1/orders?select=*&order=created_at.desc&limit=200', { token: SESSION.token });
    } catch (e) {
      toast('مش قادر يجيب الطلبات: ' + e.message, 'bad');
      ORDERS = [];
    }
    renderOrders(ORDERS);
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
          + '<td>' + esc(o.service_name) + '</td>'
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
        cb.innerHTML = days.map((d, i) => '<div class="cb"><b>' + cnt[i].toLocaleString('ar-EG') + '</b><i style="height:' + Math.round(cnt[i] / mx * 100) + '%"></i><span>' + d.toLocaleDateString('ar-EG', { weekday: 'short' }) + '</span></div>').join('');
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
  function iconOptions(selected) {
    return Object.keys(ICON_LABELS).map(k =>
      '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' + ICON_LABELS[k] + '</option>').join('');
  }

  async function loadServices() {
    try {
      SERVICES = await api('/rest/v1/services?select=*&order=sort.asc', { token: SESSION.token });
    } catch (e) {
      toast('مش قادر يجيب الخدمات: ' + e.message, 'bad');
      SERVICES = [];
    }
    renderServices();
  }

  function renderServices() {
    const box = $('#svcCards');
    if (!box) return;
    if (!SERVICES.length) {
      box.innerHTML = '<div class="soft" style="font-size:13px">مفيش خدمات. أضف واحدة من تحت.</div>';
      return;
    }
    box.innerHTML = SERVICES.map(s => '<div class="svc-card" data-id="' + esc(s.id) + '">'
      + '<div class="row one"><div><label>اسم الخدمة</label><input class="inp svc-name" value="' + esc(s.name) + '"></div></div>'
      + '<div class="row"><div><label>السعر (ج.م)</label><input class="inp svc-price" inputmode="numeric" value="' + (Number(s.price) || 0) + '"></div>'
      + '<div><label>الوحدة</label><input class="inp svc-unit" value="' + esc(s.unit || '') + '" placeholder="للحملة / للشهر"></div></div>'
      + '<div class="row one"><div><label>الوصف</label><input class="inp svc-desc" value="' + esc(s.description || '') + '"></div></div>'
      + '<div class="row three"><div><label>الأيقونة</label><select class="inp svc-icon">' + iconOptions(s.icon || 'spark') + '</select></div>'
      + '<div><label>شريط صغير</label><input class="inp svc-badge" value="' + esc(s.badge || '') + '" placeholder="الأكثر طلباً"></div>'
      + '<div><label>الترتيب</label><input class="inp svc-sort" inputmode="numeric" value="' + (s.sort || 0) + '"></div></div>'
      + '<div class="acts"><button class="btn btn-primary sm svc-save">حفظ</button>'
      + '<button class="btn btn-ghost sm svc-del">مسح</button>'
      + '<span class="grow"></span>'
      + '<label class="on-off"><input type="checkbox" class="svc-active"' + (s.active ? ' checked' : '') + '> ظاهرة على الموقع</label></div>'
      + '</div>').join('');
  }

  function bindServices() {
    $('#newIcon').innerHTML = iconOptions('spark');

    $('#addSvc').addEventListener('click', async () => {
      const name = $('#newName').value.trim();
      const price = Number($('#newPrice').value) || 0;
      if (!name) return toast('اكتب اسم الخدمة', 'bad');
      if (!price) return toast('اكتب السعر', 'bad');
      const id = 'svc-' + Date.now().toString(36);
      const row = {
        id: id, name: name, description: $('#newDesc').value.trim(),
        price: price, unit: $('#newUnit').value.trim(),
        icon: $('#newIcon').value, badge: $('#newBadge').value.trim() || null,
        active: true, sort: (SERVICES.reduce((a, s) => Math.max(a, s.sort || 0), 0) + 1)
      };
      try {
        await api('/rest/v1/services', { method: 'POST', token: SESSION.token, headers: { 'Prefer': 'return=minimal' }, body: row });
        ['#newName', '#newPrice', '#newUnit', '#newDesc', '#newBadge'].forEach(s => { $(s).value = ''; });
        toast('اتضافت الخدمة — ظاهرة على الموقع دلوقتي');
        loadServices();
      } catch (e) { toast('مش قادر يضيف: ' + (e.message || ''), 'bad'); }
    });

    const box = $('#svcCards');
    box.addEventListener('click', async e => {
      const tr = e.target.closest('.svc-card'); if (!tr) return;
      const id = tr.dataset.id;
      if (e.target.classList.contains('svc-save')) {
        const body = {
          name: tr.querySelector('.svc-name').value.trim(),
          description: tr.querySelector('.svc-desc').value.trim(),
          price: Number(tr.querySelector('.svc-price').value) || 0,
          unit: tr.querySelector('.svc-unit').value.trim(),
          icon: tr.querySelector('.svc-icon').value,
          badge: tr.querySelector('.svc-badge').value.trim() || null,
          sort: Number(tr.querySelector('.svc-sort').value) || 0,
          active: tr.querySelector('.svc-active').checked
        };
        try {
          await api('/rest/v1/services?id=eq.' + encodeURIComponent(id), { method: 'PATCH', token: SESSION.token, body: body });
          toast('اتحفظت — الموقع اتحدث');
        } catch (err) { toast('مش قادر يحفظ: ' + (err.message || ''), 'bad'); }
      }
      if (e.target.classList.contains('svc-del')) {
        if (!confirm('تمسح الخدمة دي من الموقع؟')) return;
        try {
          await api('/rest/v1/services?id=eq.' + encodeURIComponent(id), { method: 'DELETE', token: SESSION.token });
          toast('اتمسحت');
          loadServices();
        } catch (err) { toast('مش قادر يمسح: ' + (err.message || ''), 'bad'); }
      }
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
    $('#saveContact').addEventListener('click', async () => {
      collectForm('#formContact'); collectForm('#formReferral');
      const btn = $('#saveContact'); btn.disabled = true; btn.textContent = 'بنحفظ…';
      try {
        await saveKeys(['contact', 'referral']);
        $('#contactSaved').textContent = 'اتحفظ ✓';
        setTimeout(() => { $('#contactSaved').textContent = ''; }, 5000);
      } catch (e) { toast('مش قادر يحفظ: ' + (e.message || ''), 'bad'); }
      btn.disabled = false; btn.textContent = 'حفظ الأرقام';
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
