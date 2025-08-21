// robust app.js - fixes sidebar always visible + background + avatar + basic flows
document.addEventListener('DOMContentLoaded', () => {
  console.log('Health Hunter booting...');
  const STORAGE = 'hh_state_v3';
  const TZ = 'Africa/Cairo';

  // DOM
  const menuBtn = document.getElementById('menuBtn');
  const sidebar = document.getElementById('sidebar');
  const closeSidebar = document.getElementById('closeSidebar');
  const scrim = document.getElementById('scrim');
  const sections = Array.from(document.querySelectorAll('.section'));
  const dailyPopup = document.getElementById('dailyPopup');
  const dailyList = document.getElementById('dailyList');
  const closeDaily = document.getElementById('closeDaily');
  const dailyDismiss = document.getElementById('dailyDismiss');

  // HUD elements
  const elLevel = document.getElementById('level');
  const elHealth = document.getElementById('health');
  const elExp = document.getElementById('exp');
  const elRank = document.getElementById('rank');
  const elEgDate = document.getElementById('eg-date');
  const avatarEl = document.getElementById('avatar');

  // settings / files
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importFile = document.getElementById('importFile');
  const importGuestBtn = document.getElementById('importGuestBtn');
  const guestFile = document.getElementById('guestFile');
  const shareWhats = document.getElementById('shareWhats');
  const resetBtn = document.getElementById('resetBtn');

  // state
  const DEFAULT = {
    level: 1,
    exp: 0,
    health: 100,
    rank: 'F',
    lastResetCairo: null,
    assessments: [],
    tasksToday: [],
    settings: { theme: 'dark' }
  };
  let state = loadState() || DEFAULT;
  let guestState = null;

  // helpers - Cairo date/time
  function cairoParts() {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
    return Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
  }
  function todayCairoStr(){ const p = cairoParts(); return `${p.year}-${p.month}-${p.day}`; }
  function timeCairoStr(){ const p = cairoParts(); return `${p.hour}:${p.minute}:${p.second}`; }

  // save/load
  function save() { try { localStorage.setItem(STORAGE, JSON.stringify(state)); } catch(e) { console.warn('save failed', e); } }
  function loadState() { try { const raw = localStorage.getItem(STORAGE); return raw ? JSON.parse(raw) : null; } catch(e) { return null; } }

  // avatar selection
  function pickAvatar() {
    if (state.health < 30) return 'avatars/weak_injured.png';
    if (state.level >= 35) return 'avatars/final.png';
    if (state.level >= 20) return 'avatars/strong.png';
    if (state.level >= 7) return 'avatars/mid.png';
    return 'avatars/weak.png';
  }

  function renderHUD(useGuest=false){
    const s = useGuest && guestState ? guestState : state;
    elLevel.textContent = s.level;
    elHealth.textContent = s.health;
    elExp.textContent = s.exp;
    elRank.textContent = s.rank;
    elEgDate.textContent = `${todayCairoStr()} — ${timeCairoStr()}`;
    // avatar
    if (useGuest && guestState && guestState.avatar) {
      avatarEl.src = guestState.avatar;
    } else {
      const src = pickAvatar();
      avatarEl.src = src;
      avatarEl.onerror = ()=> { avatarEl.classList.add('fallback'); avatarEl.src=''; };
    }
  }

  // Sidebar toggle
  function openSidebar(){ sidebar.classList.add('show'); scrim.classList.add('show'); scrim.hidden = false; sidebar.setAttribute('aria-hidden','false'); }
  function closeSidebarFn(){ sidebar.classList.remove('show'); scrim.classList.remove('show'); setTimeout(()=>{ scrim.hidden = true; sidebar.setAttribute('aria-hidden','true'); }, 200); }
  menuBtn.addEventListener('click', ()=>{ openSidebar(); });
  closeSidebar.addEventListener('click', closeSidebarFn);
  scrim.addEventListener('click', ()=>{ closeDailyPopup(); closeSidebarFn(); });

  // routing panels
  document.querySelectorAll('.side-links button').forEach(b=>{
    b.addEventListener('click', ()=>{
      const id = b.dataset.nav;
      sections.forEach(s=>s.classList.add('hidden'));
      const panel = document.getElementById(id);
      if (panel) panel.classList.remove('hidden');
      closeSidebarFn();
    });
  });

  // assessment form handler
  const assessForm = document.getElementById('assessForm');
  const assessResult = document.getElementById('assessResult');
  assessForm.addEventListener('submit', (ev)=>{
    ev.preventDefault();
    const fd = new FormData(assessForm);
    const scores = {
      strength: Number(fd.get('strength')||3),
      stamina: Number(fd.get('stamina')||3),
      flexibility: Number(fd.get('flexibility')||3),
      agility: Number(fd.get('agility')||3),
      balance: Number(fd.get('balance')||3),
      core: Number(fd.get('core')||3)
    };
    const avg = Object.values(scores).reduce((a,b)=>a+b,0)/6;
    const label = avg < 2.5 ? 'ضعيف' : (avg < 4 ? 'متوسط' : 'قوي');
    // store assessment
    state.assessments.push({ date: todayCairoStr(), scores, avg: Number(avg.toFixed(2)), label });
    if (state.assessments.length > 20) state.assessments.shift();
    // reward & generate tasks
    state.exp += Math.round(avg*5);
    state.health = Math.min(100, state.health + 5);
    state.tasksToday = buildPlan(scores);
    state.lastResetCairo = todayCairoStr();
    save();
    renderHUD();
    assessResult.innerHTML = `<div class="muted">النتيجة: <strong>${label}</strong> (المعدل: ${avg.toFixed(2)}) — تم إنشاء خطة اليوم.</div>`;
    openDailyPopup();
  });

  // plan builder (same mapping as discussed)
  function band(n){ return n<=2 ? 'weak' : (n<=4 ? 'mid' : 'strong'); }
  function buildPlan(s){
    const tasks = [];
    // strength
    if (band(s.strength) === 'weak') tasks.push('ضغط 3 × 5 عدات','قرفصاء 3 × 10 عدات');
    else if (band(s.strength) === 'mid') tasks.push('ضغط 3 × 10 عدات','قرفصاء 3 × 15 عدات','سحب مطاط مقاومة');
    else tasks.push('ضغط 4 × 15 عدات','قرفصاء 4 × 20 عدات','تمارين أوزان حرة');
    // stamina
    if (band(s.stamina) === 'weak') tasks.push('مشي سريع 10 دقائق','قفز حبل 2 × 30 ثانية');
    else if (band(s.stamina) === 'mid') tasks.push('جري خفيف 15 دقيقة','قفز حبل 3 × 1 دقيقة');
    else tasks.push('جري 25 دقيقة','HIIT (20 ثانية × 8)');
    // flexibility
    if (band(s.flexibility) === 'weak') tasks.push('إطالات Hamstring','يوغا (قط/بقرة) 5 د');
    else if (band(s.flexibility) === 'mid') tasks.push('إطالات + يوغا 10 د');
    else tasks.push('يوغا كاملة 20 د','إطالات متقدمة');
    // pick unique and map to objects
    return Array.from(new Set(tasks)).slice(0,12).map((t,i)=>({ id:`t${Date.now()}_${i}`, title:t, done:false, reward:10 }));
  }

  // daily popup
  function openDailyPopup() {
    if (!state.tasksToday || state.tasksToday.length === 0) return;
    const ul = document.getElementById('dailyList');
    ul.innerHTML = '';
    state.tasksToday.forEach((t, i)=>{
      const li = document.createElement('li');
      li.className = 'task';
      li.innerHTML = `<div><strong>${t.title}</strong></div><div><button class="icon-btn task-toggle" data-i="${i}">${t.done? '↺':'✓'}</button></div>`;
      ul.appendChild(li);
    });
    dailyPopup.classList.remove('hidden');
    scrim.classList.add('show'); scrim.hidden = false;
    renderHUD();
  }
  function closeDailyPopup(){
    dailyPopup.classList.add('hidden');
    scrim.classList.remove('show');
    setTimeout(()=>{ if(!sidebar.classList.contains('show')) scrim.hidden = true; }, 180);
  }
  // task toggles
  document.addEventListener('click', (e)=>{
    const t = e.target;
    if (t.matches('.task-toggle')){
      const idx = Number(t.dataset.i);
      if (!state.tasksToday || !state.tasksToday[idx]) return;
      state.tasksToday[idx].done = !state.tasksToday[idx].done;
      if (state.tasksToday[idx].done) { state.exp += state.tasksToday[idx].reward; state.health = Math.min(100, state.health + 2); }
      else { state.exp = Math.max(0, state.exp - state.tasksToday[idx].reward); state.health = Math.max(1, state.health - 2); }
      save(); renderHUD(); openDailyPopup();
    }
  });
  closeDaily.addEventListener('click', closeDailyPopup);
  dailyDismiss.addEventListener('click', closeDailyPopup);

  // export/import/guest/share/reset
  exportBtn.addEventListener('click', ()=>{
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], {type:'application/json'});
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `health_hunter_backup_${state.lastResetCairo||todayCairoStr()}.json`;
      a.click();
    } catch(e){ console.error(e); alert('فشل التصدير'); }
  });
  importBtn.addEventListener('click', ()=> importFile.click());
  importFile.addEventListener('change', (ev)=>{
    const f = ev.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ()=> {
      try {
        const obj = JSON.parse(r.result);
        state = {...DEFAULT, ...obj};
        save();
        renderHUD();
        alert('تم استيراد بياناتك بنجاح');
      } catch(e){ alert('ملف غير صالح'); }
      importFile.value = '';
    };
    r.readAsText(f);
  });

  importGuestBtn.addEventListener('click', ()=> guestFile.click());
  guestFile.addEventListener('change', (ev)=>{
    const f = ev.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ()=> {
      try {
        guestState = JSON.parse(r.result);
        // show guest in popup read-only
        if (guestState.tasksToday && guestState.tasksToday.length) {
          // render guest tasks
          const ul = document.getElementById('dailyList');
          ul.innerHTML = '';
          guestState.tasksToday.forEach((t)=>{
            const li = document.createElement('li');
            li.className = 'task';
            li.innerHTML = `<div><strong>${t.title}</strong><div class="muted">عرض فقط</div></div>`;
            ul.appendChild(li);
          });
          dailyPopup.classList.remove('hidden');
          scrim.classList.add('show'); scrim.hidden = false;
          document.getElementById('guestNotice').textContent = 'عرض بيانات الضيف (قراءة فقط).';
          renderHUD(true);
        } else {
          alert('ملف الضيف لا يحتوي مهام.');
        }
      } catch(e){ alert('ملف غير صالح'); }
      guestFile.value = '';
    };
    r.readAsText(f);
  });

  shareWhats.addEventListener('click', ()=>{
    const summary = `Health Hunter — مستوى: ${state.level}, صحة: ${state.health}, رتبة: ${state.rank}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, '_blank');
  });

  resetBtn.addEventListener('click', ()=>{
    if (!confirm('هل تريد إعادة التعيين؟ سيتم مسح التقدم المحلي.')) return;
    localStorage.removeItem(STORAGE);
    location.reload();
  });

  // daily reset watcher (Cairo midnight)
  function ensureDailyReset(){
    const today = todayCairoStr();
    if (state.lastResetCairo !== today) {
      state.lastResetCairo = today;
      // regenerate tasks from last assessment if any
      const last = state.assessments[state.assessments.length - 1];
      if (last) state.tasksToday = buildPlan(last.scores);
      else state.tasksToday = [];
      save();
    }
  }
  setInterval(()=> {
    elEgDate.textContent = `${todayCairoStr()} — ${timeCairoStr()}`;
  }, 1000);
  setInterval(ensureDailyReset, 20000);
  // initial render
  renderHUD();
  ensureDailyReset();
  // start with HUD visible only (hide panels)
  sections.forEach(s=>s.classList.add('hidden'));
});
