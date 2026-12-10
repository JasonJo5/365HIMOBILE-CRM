/* 365Himobile CRM - js/10-start.js: Start-up and lock screen - loaded LAST so every function above already exists.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* ---------------- boot ---------------- */
function boot(){
  applyStaticI18n();
  renderNav();
  renderStaffProfileFoot();
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-'+currentPage).classList.add('active');
  document.getElementById('pageTitle').textContent = t('nav.'+currentPage);
  document.getElementById('pageSub').textContent = t('sub.'+currentPage);
  renderPage(currentPage);
}
document.getElementById('navMenu').addEventListener('click', e=>{
  const item = e.target.closest('[data-nav]');
  if(item) goTo(item.getAttribute('data-nav'));
});
document.addEventListener('click', e=>{
  const navEl = e.target.closest('[data-nav]');
  if(navEl && navEl.closest('#navMenu')===null){ /* handled elsewhere for card links */ }
});

/* ---------------- lock screen ---------------- */
// Shown on every page load UNLESS this browser is already marked "stay unlocked" from a
// previous successful unlock — in which case it goes straight to loading the local cache
// and showing the app, no re-entry needed. The only way back to a locked state is the
// explicit Log out button, which also clears the local cache so nothing lingers behind.
function unlockApp(){
  document.getElementById('lockScreen').style.display = 'none';
  document.getElementById('appRoot').style.display = '';
  boot();
  startBackgroundSyncPolling();
  flushExpiryRepairToast();
}
/* Surfaces the one-time expiry-date repair (see repairMismatchedPrepaidExpiry) as a toast
   so it isn't a silent, invisible data change — staff should know some old records just had
   their expiry date corrected. Fires at most once per load, right after the app is unlocked
   and rendered, whether the repair ran during the initial local load or the follow-up
   server pull. */
let pendingExpiryRepairToast = 0;
function flushExpiryRepairToast(){
  if(!pendingExpiryRepairToast) return;
  const n = pendingExpiryRepairToast;
  pendingExpiryRepairToast = 0;
  setTimeout(()=> toast(LANG==='zh'
    ? `已自动修正 ${n} 个套餐的到期日期（与合同天数不匹配）`
    : `Auto-corrected the expiry date on ${n} plan(s) that didn't match their contract length`
  ), 400);
}
// Silently pulls fresh data from the server every 15 seconds while the app is just sitting
// open — without this, two computers only ever compared notes when someone happened to
// refresh, so a change on one could sit invisible on another for however long it stayed
// open. Only re-renders when something actually changed, so it doesn't interrupt whatever
// page someone's looking at for no reason.
let backgroundSyncInterval = null;
function startBackgroundSyncPolling(){
  if(backgroundSyncInterval) return; // never start a second one
  backgroundSyncInterval = setInterval(async ()=>{
    if(!isSyncEnabled()) return;
    if(document.hidden) return; // don't burn requests on a tab nobody's looking at
    if(hasPendingOrInFlightPush()) return; // don't let a pull race ahead of a not-yet-sent
    // local edit and silently overwrite it with the server's still-stale copy — try again
    // next cycle, by which point the push should have landed
    const before = JSON.stringify(DB.customers)+JSON.stringify(DB.services);
    const result = await pullFromServer({light:true});
    if(result.ok){
      const after = JSON.stringify(DB.customers)+JSON.stringify(DB.services);
      if(before !== after){
        // The underlying data is always kept fresh — that part is safe. But forcing a
        // visual re-render here was disrupting active work: Sheet View re-sorts and
        // rebuilds its whole table on every render, which visibly shifts rows around even
        // when the change had nothing to do with what someone was looking at, and if
        // someone had a cell mid-edit, replacing the table's HTML wiped out their unsaved
        // keystrokes entirely. Sheet View is where people spend the most time actively
        // typing, so it's deliberately skipped here — the fresh data is already in memory
        // and will show correctly the next time they switch tabs or reload, without ever
        // interrupting them mid-edit. A focused input/textarea/select anywhere else in the
        // app (e.g. a modal) is treated the same way, for the same reason.
        const activeTag = document.activeElement?.tagName;
        const isEditingSomething = activeTag==='INPUT' || activeTag==='TEXTAREA' || activeTag==='SELECT';
        if(currentPage!=='sheet' && !isEditingSomething){ renderPage(currentPage); }
        // Not redrawn (Sheet View, or someone is typing) → say so, instead of quietly showing
        // old values: a small "Updated on another computer · Refresh" button they press when ready
        else showRemoteUpdatePill();
        renderNav(); // safe everywhere — just badge counts, nothing a person is mid-editing
      }
    }
  }, 15000);
}
function isStayUnlocked(){ return localStorage.getItem(UNLOCKED_KEY)==='1'; }
if(isStayUnlocked()){
  // picks up wherever this browser left off: the real synced data if it was unlocked via
  // the server, or the blank local session if it was "skip" — either way, exactly what was
  // last showing before the refresh, with no password prompt in between
  const willSync = isSyncEnabled();
  if(willSync) suppressAutoPush = true; // see scheduleServerSync's comment — blocks a stale
  // local repair-triggered save from pushing before the corrective pull below has run
  DB = loadDB();
  unlockApp();
  // then silently refresh from the server in the background, using the already-saved
  // credentials — this is what makes "refresh to get the other computer's changes" work
  // without re-entering the password each time. Falls back to the local data above if the
  // server can't be reached, exactly like every other sync attempt in this app.
  if(willSync){
    pullFromServer().then(result=>{
      suppressAutoPush = false; // safe to push again — we've now reconciled with the server
      if(result.ok){ renderPage(currentPage); renderNav(); }
    });
  }
} else {
  document.getElementById('lockServerUrl').value = getServerUrl();
  document.getElementById('lockUnlockBtn').addEventListener('click', async ()=>{
    const url = document.getElementById('lockServerUrl').value.trim();
    const pwd = document.getElementById('lockPassword').value.trim();
    const errEl = document.getElementById('lockError');
    errEl.style.display = 'none';
    if(!url || !pwd){
      errEl.textContent = LANG==='zh' ? '请输入服务器地址与密钥' : 'Please enter both the server address and password';
      errEl.style.display = 'block';
      return;
    }
    const btn = document.getElementById('lockUnlockBtn');
    btn.disabled = true;
    setServerUrl(url);
    setApiKey(pwd);
    // enabled BEFORE the pull (not after) so that if the pull's automatic data repairs need
    // to save anything, that save correctly triggers a push back to the server right away
    // instead of silently no-op'ing because sync looked "not enabled yet" at that instant
    setSyncEnabled(true);
    const result = await pullFromServer();
    btn.disabled = false;
    if(result.ok){
      localStorage.setItem(UNLOCKED_KEY, '1');
      unlockApp();
    } else {
      // Only actually disable sync if the credentials themselves are confirmed wrong (a 401
      // from the server) — not for a generic connection failure. A failed unlock attempt
      // used to permanently turn sync off for this browser regardless of the reason, which
      // meant a temporary network hiccup (or, as happened once, a firewall issue that was
      // later fixed) could silently disable all future auto-sync indefinitely, with nothing
      // to signal that had happened beyond this one error message scrolling past.
      const isBadCredentials = /API key|密钥不正确/.test(result.error||'');
      if(isBadCredentials) setSyncEnabled(false);
      errEl.textContent = (LANG==='zh'?'连接或密钥错误：':'Connection or password error: ')+(result.error||'');
      errEl.style.display = 'block';
    }
  });
  document.getElementById('lockPassword').addEventListener('keydown', e=>{
    if(e.key==='Enter') document.getElementById('lockUnlockBtn').click();
  });
  document.getElementById('lockSkipBtn').addEventListener('click', ()=>{
    // a genuinely blank local session — deliberately does NOT use whatever might already be
    // cached in this browser from a previous unlock, so "skip" can never accidentally reveal
    // real data without the password having been entered this session
    setSyncEnabled(false);
    setApiKey(''); // a skipped (no-password) session must not inherit a saved key
    DB = {customers:[], services:[], templates:[], reminderState:{}, meta:{createdAt:Date.now()}};
    ensurePreetiTemplate(DB);
    saveDB(DB);
    localStorage.setItem(UNLOCKED_KEY, '1');
    unlockApp();
  });
}
document.getElementById('btnLogout').addEventListener('click', async ()=>{
  const msg = LANG==='zh'
    ? '退出登录后，本机缓存的客户数据会被清除，下次打开需要重新输入服务器地址与密钥。是否继续？'
    : 'Logging out clears this computer\'s cached customer data — next time you open this, you\'ll need to enter the server address and password again. Continue?';
  if(!confirm(msg)) return;
  // flush any pending debounced push FIRST — logging out reloads the page immediately
  // afterward, which would silently kill that timer and drop whatever was about to sync
  // (e.g. an edit made just before logging out) if this weren't awaited here
  if(isSyncEnabled()){
    clearTimeout(syncTimer);
    try{ await pushToServer(); }catch(e){ /* already handled/logged inside pushToServer */ }
  }
  localStorage.removeItem(UNLOCKED_KEY);
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem(SYNC_ENABLED_KEY);
  // The key IS the password: leaving it behind meant anyone could press "Skip", open
  // Import / Export (key pre-filled) and pull every customer. The server address is kept
  // only as a convenience for the next login — it's useless without the key.
  localStorage.removeItem(API_KEY_STORAGE_KEY);
  localStorage.removeItem(LAST_SYNC_KEY);
  location.reload();
});
// the lock screen's own text should reflect whatever language was last used, even though
// its language toggle isn't visible until after unlocking (the real toggle lives in the
// topbar, which is part of the hidden app content)
applyStaticI18n();

