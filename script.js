const $ = id => document.getElementById(id);
const STATUS = { progress: 'قيد المعالجة', done: 'تم الحل', rejected: 'مرفوض' };
const GUEST_ONLY = ['login', 'register'];          // صفحات للزائر فقط
const PROTECTED = ['new', 'track', 'success'];     // تتطلب تسجيل دخول
const VIEWS = ['home', ...PROTECTED, ...GUEST_ONLY];
let user = null, reports = [], filter = 'all', after = null; // after: الصفحة المطلوبة قبل تسجيل الدخول

const serverDown = () => location.protocol === 'file:'
 
async function api(action, data) {
  let res;
  try { res = await fetch('api.php?action=' + action, data ? { method: 'POST', body: data } : {}); }
  catch (e) { throw new Error(serverDown()); }
  const json = await res.json().catch(() => ({ error: serverDown() }));
  if (res.status === 401 && action !== 'login') { setUser(null); go('login', 'انتهت الجلسة، سجّل دخولك من جديد'); }
  if (!res.ok || json.error) throw new Error(json.error || 'حدث خطأ');
  return json;
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const badge = s => `<span class="badge b-${s}">${STATUS[s]}</span>`;
function message(id, text) { $(id).textContent = text; $(id).hidden = !text; }

function setUser(u) {
  user = u;
  if (!u) {
    reports = []; filter = 'all';
    $('tbody').innerHTML = ''; $('searchBox').value = '';
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.filter === 'all'));
    closeModal();
  }
  document.body.classList.toggle('guest', !u);
  $('userName').textContent = u ? 'مرحبًا، ' + u.name : '';
}

function go(name, notice) {
  if (!VIEWS.includes(name)) name = 'home';
  if (name === 'success' && !$('ticketNo').textContent) name = 'home';
  if (!user && PROTECTED.includes(name)) {
    after = name === 'success' ? null : name;
    notice = notice || (name === 'new' ? 'يجب تسجيل الدخول أولاً لإرسال بلاغ' : 'يجب تسجيل الدخول أولاً');
    name = 'login';
  } else if (!GUEST_ONLY.includes(name)) after = null;
  if (user && GUEST_ONLY.includes(name)) name = 'home';
  if (name === 'login') message('loginMessage', notice || '');
  if (location.hash !== '#' + name) history.pushState(null, '', '#' + name);
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
  if (name === 'track') loadReports();
  window.scrollTo(0, 0);
}
window.addEventListener('popstate', () => go(location.hash.slice(1)));

async function loadReports() {
  try { reports = await api('reports'); renderTable(); } catch (e) { $('tbody').innerHTML = ''; }
}
function renderTable() {
  const q = $('searchBox').value.trim().replace('#', '');
  const rows = reports.filter(r => (filter === 'all' || r.status === filter) &&
    (String(r.id).includes(q) || r.type.includes(q)));
  $('tbody').innerHTML = rows.map(r => `<tr><td>#${r.id}</td><td>${esc(r.type)}</td><td>${r.date}</td>
    <td>${badge(r.status)}</td><td><button class="view-btn" data-id="${r.id}">عرض التفاصيل</button></td></tr>`).join('');
  $('empty').hidden = rows.length > 0;
}

function openModal(html) { $('modalBody').innerHTML = html; $('modal').hidden = false; }
function closeModal() { $('modal').hidden = true; }
const INFO = {
  faq: `<h3>الأسئلة الشائعة</h3><div class="faq-q">كيف أرسل بلاغًا؟</div><p>سجّل دخولك ثم اضغط «إرسال بلاغ جديد» واملأ البيانات.</p>
    <div class="faq-q">كيف أتابع بلاغي؟</div><p>بعد تسجيل الدخول، من صفحة «متابعة البلاغات».</p>`,
  contact: `<h3>تواصل معنا</h3><div class="kv"><span>الهاتف</span><b dir="ltr">0100 000 0000</b></div>
    <div class="kv"><span>البريد</span><b dir="ltr">support@hayy.example</b></div>`
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-link], [data-modal], .view-btn, .tab');
  if (e.target === $('modal') || e.target === $('modalX')) return closeModal();
  if (!el) return;
  e.preventDefault();
  if (el.dataset.link) go(el.dataset.link);
  else if (el.dataset.modal) openModal(INFO[el.dataset.modal]);
  else if (el.classList.contains('tab')) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === el));
    filter = el.dataset.filter;
    renderTable();
  } else {
    const r = reports.find(x => x.id == el.dataset.id);
    if (!r) return;
    openModal(`<h3>تفاصيل البلاغ #${r.id}</h3>
      <div class="kv"><span>النوع</span><b>${esc(r.type)}</b></div><div class="kv"><span>الموقع</span><b>${esc(r.loc)}</b></div>
      <div class="kv"><span>التاريخ</span><b>${r.date}</b></div><div class="kv"><span>الحالة</span>${badge(r.status)}</div>
      <p><b>الوصف:</b> ${esc(r.description)}</p>${r.image ? `<img class="report-img" src="uploads/${esc(r.image)}" alt="صورة البلاغ">` : ''}`);
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
$('searchBox').addEventListener('input', renderTable);

/* النماذج */
function onSubmit(formId, msgId, handler) {
  $(formId).addEventListener('submit', async e => {
    e.preventDefault();
    const button = e.target.querySelector('[type=submit]');
    button.disabled = true;
    message(msgId, '');
    try { await handler(new FormData(e.target), e.target); }
    catch (err) { message(msgId, err.message); }
    button.disabled = false;
  });
}
for (const action of GUEST_ONLY) {
  onSubmit(action + 'Form', action + 'Message', async (data, form) => {
    if (action === 'register' && data.get('password') !== data.get('confirm')) throw new Error('كلمتا المرور غير متطابقتين');
    setUser((await api(action, data)).user);
    form.reset();
    const dest = after || 'home';  
    go(dest);
  });
}
function resetForm() { $('reportForm').reset(); $('dropText').textContent = 'اسحب الصورة هنا أو اختر ملف'; message('formErr', ''); }
onSubmit('reportForm', 'formErr', async data => {
  $('ticketNo').textContent = '#' + (await api('add', data)).id;
  resetForm();
  go('success');
});
$('cancelBtn').addEventListener('click', () => { resetForm(); go('home'); });
$('fFile').addEventListener('change', () => { $('dropText').textContent = $('fFile').files[0]?.name || 'اختر ملف'; });
$('drop').addEventListener('dragover', e => e.preventDefault());
$('drop').addEventListener('drop', e => {
  e.preventDefault();
  $('fFile').files = e.dataTransfer.files;
  $('fFile').dispatchEvent(new Event('change'));
});
$('logoutBtn').addEventListener('click', async () => {
  try { await api('logout', new FormData()); } catch (e) { return alert(e.message); }
  resetForm(); $('ticketNo').textContent = ''; setUser(null); go('home');
});


document.querySelectorAll('.sidebar').forEach(s => s.append($('sideTpl').content.cloneNode(true)));
api('me').then(r => setUser(r.user)).catch(() => setUser(null)).finally(() => go(location.hash.slice(1)));
