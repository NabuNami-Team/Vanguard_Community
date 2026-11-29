// ค่าตั้งต้น (CFG) อยู่ใน config.js ที่โหลดก่อนไฟล์นี้

const sb = supabase.createClient(CFG.url, CFG.key);
const $ = s => document.querySelector(s);
const msg = (t, ok) => { const m = $('#msg'); m.textContent = t || ''; m.className = ok ? 'ok' : ''; };
const busy = (f, on) => f.querySelectorAll('button').forEach(b => b.disabled = on);

// ---------- ช่อง "ฉันไม่ใช่หุ่นยนต์" (Cloudflare Turnstile) ----------
const W = {};
const rst = k => turnstile.reset(W[k]);
const human = k => {
  const t = turnstile.getResponse(W[k]);
  if (!t) msg('Please confirm you are not a robot');
  return t;
};

// ---------- สลับหน้า Register / Login / OTP / Admin ----------
let pending = '';
let admTry = false;
function show(id) {
  ['reg', 'log', 'otp', 'adm'].forEach(x => $('#f-' + x).hidden = x !== id);
  $('#t-reg').classList.toggle('on', id === 'reg');
  $('#t-log').classList.toggle('on', id === 'log');
  $('#adm-btn').classList.toggle('on', id === 'adm');
  $('.panel').classList.toggle('solo', id === 'otp');   // หน้ากรอกรหัส 6 หลัก = หน้าถัดไปแยกต่างหาก
  msg('');
}
$('#t-reg').onclick = () => show('reg');
$('#t-log').onclick = () => show('log');
$('#adm-btn').onclick = () => show($('#f-adm').hidden ? 'adm' : 'log');

// ---------- ล็อกอิน (ใช้ชื่อผู้ใช้หรืออีเมลก็ได้) ----------
async function signIn(id, pw, t) {
  const email = id.includes('@') ? id : (await sb.rpc('email_for_username', { u: id })).data;
  if (!email) return { error: { message: 'invalid' } };
  const r = await sb.auth.signInWithPassword({ email, password: pw, options: { captchaToken: t } });
  return { ...r, email };
}

$('#f-log').onsubmit = async e => {
  e.preventDefault();
  const t = human('log'); if (!t) return;
  const f = e.target; busy(f, true); msg('');
  const r = await signIn($('#l-id').value.trim(), $('#l-pw').value, t);
  if (r.error) {
    if (/not confirmed/i.test(r.error.message)) { pending = r.email; show('otp'); msg('Email not verified yet. Press "Send code again".'); }
    else msg('Wrong username/email or password');
  }
  rst('log'); busy(f, false);
};

// ---------- สมัครสมาชิก -> ส่งรหัส 6 หลักทางอีเมล ----------
$('#f-reg').onsubmit = async e => {
  e.preventDefault();
  const t = human('reg'); if (!t) return;
  const n = $('#r-name').value.trim(), m = $('#r-mail').value.trim().toLowerCase(), p = $('#r-pw').value;
  if (!/^\w{3,20}$/.test(n)) return msg('Username: A-Z, a-z, 0-9, _ (3-20 characters)');
  if (!/^\S+@\S+\.\S+$/.test(m)) return msg('Please enter a valid gmail');
  if (p.length < 8) return msg('Password must be at least 8 characters');
  const f = e.target; busy(f, true); msg('');
  if ((await sb.rpc('username_taken', { u: n })).data) { rst('reg'); busy(f, false); return msg('This username is already taken'); }
  const { error } = await sb.auth.signUp({ email: m, password: p, options: { data: { username: n }, captchaToken: t } });
  rst('reg'); busy(f, false);
  if (error) return msg(error.message);
  pending = m; show('otp'); msg('Code sent! Check your gmail (and spam).', true);
};

// ---------- ยืนยันรหัส 6 หลัก ----------
$('#f-otp').onsubmit = async e => {
  e.preventDefault();
  busy(e.target, true);
  const { error } = await sb.auth.verifyOtp({ email: pending, token: $('#o-code').value.trim(), type: 'signup' });
  busy(e.target, false);
  if (error) msg('Wrong or expired code');
};
$('#back').onclick = () => show('reg');
$('#resend').onclick = async () => {
  const t = human('otp'); if (!t) return;
  const { error } = await sb.auth.resend({ type: 'signup', email: pending, options: { captchaToken: t } });
  rst('otp'); msg(error ? error.message : 'New code sent', !error);
};

// ---------- หลังล็อกอิน ----------
async function route(s) {
  $('#auth').hidden = !!s;
  $('#app').hidden = !s;
  if (!s) return;
  initShell();   // อยู่ใน shell.js
}

window.addEventListener('load', () => {
  ['reg', 'log', 'otp', 'adm'].forEach(k => W[k] = turnstile.render('#ts-' + k, { sitekey: CFG.ts }));
  sb.auth.onAuthStateChange((_e, s) => { if (!admTry) setTimeout(() => route(s), 0); });
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
Id(pId);
  if (!regEl || !pSel) return;
  const reg = regEl.value;
  pSel.innerHTML = "";
  if (rId === "filter-region") pSel.add(new Option("ทุกจังหวัด", "ALL"));
  (reg === "ALL" ? Object.values(THAI_REGIONS).flat() : THAI_REGIONS[reg] || []).forEach(p => pSel.add(new Option(p, p)));
}
function handleCreateQuest(e) {
  e.preventDefault();
  const user = getCurrentUser();
  const gradeInfo = getGradeInfo(user);
  const reward = parseInt(document.getElementById("q-reward").value, 10);
  if (!user.isAdmin && (user.dailyUsed + reward > gradeInfo.quota)) { alert("เกินโควตาประจำวัน!"); return; }
  const newQ = {
    id: "Q" + Date.now(),
    title: document.getElementById("q-title").value.trim(),
    tag: document.getElementById("q-tag").value,
    reward, region: document.getElementById("q-region").value,
    province: document.getElementById("q-province").value,
    desc: document.getElementById("q-desc").value.trim(),
    creator: user.username, completedBy: null
  };
  const qs = getQuests();
  qs.unshift(newQ);
  saveQuests(qs);
  if (!user.isAdmin) {
    const users = getUsers();
    users.find(u => u.username === user.username).dailyUsed += reward;
    saveUsers(users);
  }
  e.target.reset();
  alert("ประกาศเควสสำเร็จ!");
  switchPage("quests");
}
function renderQuests() {
  const regF = document.getElementById("filter-region")?.value || "ALL";
  const provF = document.getElementById("filter-province")?.value || "ALL";
  const tagF = document.getElementById("filter-tag")?.value || "ALL";
  const filtered = getQuests().filter(q => (regF === "ALL" || q.region === regF) && (provF === "ALL" || q.province === provF) && (tagF === "ALL" || q.tag === tagF));
  const container = document.getElementById("quest-list");
  if (!container) return;
  if (filtered.length === 0) { container.innerHTML = `<div class="col-span-full text-center py-10 text-slate-500">ไม่พบเควส</div>`; return; }
  container.innerHTML = filtered.map(q => `
    <div class="vg-card rounded-xl p-5 flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between mb-2"><span class="px-2 py-0.5 rounded text-xs bg-sky-500/20 text-sky-300">${q.tag}</span><span class="font-cyber text-sm font-bold text-amber-400">+${q.reward} PT</span></div>
        <h3 class="text-base font-bold text-white mb-2">${q.title}</h3>
        <p class="text-xs text-slate-300 mb-4">${q.desc}</p>
      </div>
      <div class="border-t border-slate-800 pt-3 text-xs">
        <div class="flex justify-between text-slate-400 mb-2"><span>${q.province}</span><span>โดย ${q.creator}</span></div>
        ${q.completedBy ? `<div class="text-center py-1 rounded bg-slate-800 text-emerald-400">สำเร็จแล้วโดย ${q.completedBy}</div>` : `<button onclick="completeQuest('${q.id}')" class="w-full py-2 rounded bg-amber-500 text-slate-950 font-bold">รับเควส (+${q.reward} PT)</button>`}
      </div>
    </div>
  `).join("");
}
function completeQuest(id) {
  const user = getCurrentUser();
  const qs = getQuests();
  const idx = qs.findIndex(q => q.id === id);
  qs[idx].completedBy = user.username;
  saveQuests(qs);
  const users = getUsers();
  users.find(u => u.username === user.username).points += qs[idx].reward;
  saveUsers(users);
  refreshAllUI();
}

// Ranking
function renderRanking() {
  const monthLbl = document.getElementById("ranking-month-label");
  if (monthLbl) {
    const now = new Date();
    monthLbl.textContent = `เดือน${THAI_MONTHS[now.getMonth()]} ${now.getFullYear() + 543}`;
  }
  const regular = getUsers().filter(u => !u.isAdmin).sort((a, b) => b.points - a.points);
  const tbody = document.getElementById("ranking-tbody");
  if (tbody) {
    tbody.innerHTML = regular.map((u, i) => `
      <tr><td class="py-3 px-4 font-bold text-amber-400">#${i + 1}</td><td class="py-3 px-4 font-semibold">${u.username}</td><td class="py-3 px-4">${getGradeInfo(u).grade}</td><td class="py-3 px-4 text-right text-emerald-400 font-bold">${u.points.toLocaleString()} PT</td></tr>
    `).join("");
  }
  const adminBox = document.getElementById("admin-list-box");
  if (adminBox) {
    adminBox.innerHTML = getUsers().filter(u => u.isAdmin).map(a => `<span class="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500 text-xs text-rose-200">🛡️ ${a.username}</span>`).join("");
  }
}

initStorage();
if (typeof lucide !== 'undefined') lucide.createIcons();
if (getCurrentUser()) enterApp();
