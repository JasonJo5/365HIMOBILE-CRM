/* 365Himobile CRM - js/07-app.js: Modals, Undo bar, toast, button wiring.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* ---------------- modal plumbing ---------------- */
// closeAllModals() lives in js/01-core.js (other files wire it to buttons while loading)
document.querySelectorAll('[data-close]').forEach(b=> b.addEventListener('click', closeAllModals));
document.querySelectorAll('.overlay').forEach(o=> o.addEventListener('click', e=>{ if(e.target===o) closeAllModals(); }));

/* ---------------- Undo for risky actions ----------------
   Cancel subscription, Delete customer and Merge take a snapshot of the customers they touch
   (profile + every plan). The Undo bar stays until it is closed or the next such action, and
   puts that snapshot back exactly — locally and on the server.
   Cancellations are also remembered in this browser, so the customer's profile keeps an
   "Undo cancellation" button for as long as that plan is still cancelled. */
let undoState = null;
const CANCEL_UNDO_KEY = 'himobile_cancel_undo';
const CANCEL_UNDO_KEEP_DAYS = 90;
function undoSnapshot(customerIds){
  const ids = new Set(customerIds);
  return {
    ids: [...ids],
    customers: DB.customers.filter(c=>ids.has(c.id)).map(c=>JSON.parse(JSON.stringify(c))),
    services: DB.services.filter(x=>ids.has(x.customerId)).map(x=>JSON.parse(JSON.stringify(x)))
  };
}
/* The state of the touched records that matters (which customers exist, which plans are
   active / ended and how). Only these fields, blanks normalised, so a routine sync with the
   server (which fills in empty fields its own way) is not mistaken for a later edit. */
function undoFingerprint(snap){
  const ids = new Set(snap.ids), svcIds = new Set(snap.services.map(x=>x.id)), v = x=> (x===undefined||x===null)?'':String(x);
  // a date may come back from the server as a full timestamp — compare the calendar day only
  const dv = x=>{ const t = v(x); if(/^\d{4}-\d{2}-\d{2}T/.test(t)){ const d = new Date(t); if(!isNaN(d.getTime())) return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); } return t.slice(0,10); };
  return JSON.stringify([
    DB.customers.filter(c=>ids.has(c.id)).map(c=>c.id).sort(),
    DB.services.filter(x=>ids.has(x.customerId)||svcIds.has(x.id))
      .map(x=>[x.id, x.customerId, !!x.isActive, dv(x.endedAt), v(x.endedSeq), v(x.changeReason), v(x.type), v(x.plan), dv(x.activationDate), dv(x.expiryDate)].join('|')).sort()
  ]);
}
function getCancelUndos(){ try{ const o = JSON.parse(localStorage.getItem(CANCEL_UNDO_KEY)||'{}'); return (o && typeof o==='object') ? o : {}; }catch(e){ return {}; } }
function setCancelUndos(o){
  const cutoff = Date.now() - CANCEL_UNDO_KEEP_DAYS*86400000;
  Object.keys(o).forEach(k=>{ if(!o[k] || o[k].at < cutoff) delete o[k]; });
  try{ localStorage.setItem(CANCEL_UNDO_KEY, JSON.stringify(o)); }catch(e){}
}
function rememberCancelUndo(customerId, snap){
  const o = getCancelUndos(); o[customerId] = {at: Date.now(), snap, after: undoFingerprint(snap)}; setCancelUndos(o);
}
/* the remembered cancellation for this customer, if the plan is still exactly as cancelled */
function cancelUndoFor(customerId){
  const e = getCancelUndos()[customerId];
  if(!e || !e.snap) return null;
  return undoFingerprint(e.snap) === e.after ? e : null;
}
function forgetCancelUndo(customerId){ const o = getCancelUndos(); if(o[customerId]){ delete o[customerId]; setCancelUndos(o); } }
function offerUndo(message, snap, serverDeletes){
  undoState = {snap, after: undoFingerprint(snap), serverDeletes: serverDeletes||[]};
  let bar = document.getElementById('undoBar');
  if(!bar){
    bar = document.createElement('div'); bar.id = 'undoBar'; bar.className = 'undo-bar'; bar.setAttribute('role','status');
    bar.innerHTML = '<span class="undo-msg"></span><button type="button" class="undo-btn"></button><button type="button" class="undo-x" aria-label="Close">×</button>';
    document.body.appendChild(bar);
    bar.querySelector('.undo-btn').addEventListener('click', ()=> runUndo());
    bar.querySelector('.undo-x').addEventListener('click', hideUndo);
  }
  bar.querySelector('.undo-msg').textContent = message;
  bar.querySelector('.undo-btn').textContent = LANG==='zh' ? '撤销' : 'Undo';
  bar.classList.add('show');
}
function hideUndo(){
  undoState = null;
  const bar = document.getElementById('undoBar'); if(bar) bar.classList.remove('show');
}
async function runUndo(entry){
  const st = entry || undoState; if(!st) return;
  if(undoFingerprint(st.snap) !== st.after &&
     !confirm(LANG==='zh' ? '这些客户在此之后又有修改，撤销会把这些修改也一并取消。是否继续？'
                          : 'These customers were changed again since then — undoing also removes those later changes. Continue?')) return;
  if(st === undoState || (undoState && undoState.snap.ids.join()===st.snap.ids.join())) hideUndo();
  const {snap} = st, ids = new Set(snap.ids), svcIds = new Set(snap.services.map(x=>x.id));
  // a server delete must finish before the restored records are sent back, or it could win
  await Promise.all((st.serverDeletes||[]).map(p=> Promise.resolve(p).catch(()=>{})));
  setPendingDeletes(getPendingDeletes().filter(id=> !ids.has(id)));
  DB.customers = DB.customers.filter(c=> !ids.has(c.id)).concat(snap.customers.map(c=>JSON.parse(JSON.stringify(c))));
  DB.services = DB.services.filter(x=> !ids.has(x.customerId) && !svcIds.has(x.id)).concat(snap.services.map(x=>JSON.parse(JSON.stringify(x))));
  // make the next sync send every restored record (they may be gone from the server)
  if(syncBaseline){ ids.forEach(id=> syncBaseline.customers.delete(id)); svcIds.forEach(id=> syncBaseline.services.delete(id)); }
  ids.forEach(forgetCancelUndo);
  svcIds.forEach(id=>{ if(DB.reminderState && DB.reminderState[svcDelKey(id)]) DB.reminderState[svcDelKey(id)] = ''; });   // un-delete
  saveDB(DB);
  toast(LANG==='zh' ? '已撤销' : 'Undone — restored as it was');
  const overlay = document.getElementById('detailModalOverlay');
  const show = (overlay && overlay.classList.contains('show') && ids.has(detailCustomerId)) ? detailCustomerId : (snap.ids.length===1 ? snap.ids[0] : null);
  renderPage(currentPage); renderNav();
  if(show && getCustomer(show)) openCustomerDetail(show);
}

/* ---------------- toast ---------------- */
let toastTimer;
function toast(msg){
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> el.classList.remove('show'), 2200);
}

/* ---------------- event bindings ---------------- */
document.getElementById('saveCustomerBtn').addEventListener('click', saveCustomerFromForm);
document.getElementById('savePrintCustomerBtn').addEventListener('click', saveCustomerAndPrint);
document.getElementById('detailEditBtn').addEventListener('click', ()=>{ const c=getCustomer(detailCustomerId); closeAllModals(); openCustomerModal(c); });
document.getElementById('detailAddServiceBtn').addEventListener('click', ()=>{ const id=detailCustomerId; closeAllModals(); openOrderModal(null, id); });
document.getElementById('detailDeleteBtn').addEventListener('click', ()=> deleteCustomerById(detailCustomerId));
// Edit / Print buttons on the profile's plan cards and history entries
document.getElementById('detailBody').addEventListener('click', e=>{
  const ed = e.target.closest('[data-edit-order]');
  if(ed){ e.preventDefault(); e.stopPropagation(); const svc = getService(ed.dataset.editOrder); if(svc){ closeAllModals(); openOrderModal(svc); } }
  // (Print buttons are wired in openCustomerDetail)
});
document.getElementById('detailMoreBtn').addEventListener('click', ()=>{
  const d = document.getElementById('detailDeleteBtn');
  const show = d.style.display==='none';
  d.style.display = show ? '' : 'none';
  document.getElementById('detailMoreBtn').textContent = show ? (LANG==='zh'?'收起':'Less') : (LANG==='zh'?'⋯ 更多':'⋯ More');
});
document.getElementById('deleteCustomerBtn').addEventListener('click', ()=> deleteCustomerById(editingCustomerId));
document.getElementById('saveOrderBtn').addEventListener('click', saveOrderFromForm);
document.getElementById('confirmImportBtn').addEventListener('click', confirmImport);
document.getElementById('menuBtn').addEventListener('click', ()=> document.getElementById('sidebar').classList.toggle('open'));

document.getElementById('custSearch').addEventListener('input', renderCustomers);
document.getElementById('custNationalityFilter').addEventListener('change', renderCustomers);
document.getElementById('custSortBy').addEventListener('change', renderCustomers);
document.getElementById('custDurationFilter').addEventListener('change', renderCustomers);
document.getElementById('custRecentFilter').addEventListener('change', renderCustomers);
document.getElementById('btnExportCustomers').addEventListener('click', exportAll);
document.getElementById('exportAllBtn').addEventListener('click', exportAll);
document.getElementById('syncServerUrl').addEventListener('change', e=> setServerUrl(e.target.value.trim()));
document.getElementById('syncApiKey').addEventListener('change', e=> setApiKey(e.target.value.trim()));
document.getElementById('syncEnabledCheckbox').addEventListener('change', e=>{
  const url = document.getElementById('syncServerUrl').value.trim();
  if(e.target.checked && !url){
    toast(LANG==='zh'?'请先输入服务器地址':'Please enter a server address first');
    e.target.checked = false;
    return;
  }
  setServerUrl(url);
  setApiKey(document.getElementById('syncApiKey').value.trim());
  setSyncEnabled(e.target.checked);
  updateSyncStatusUI();
  if(!e.target.checked) setOfflineBanner(false); // don't leave a stale banner up after turning sync off
  if(e.target.checked) toast(LANG==='zh'?'已启用同步':'Sync enabled');
});
document.getElementById('btnTestSync').addEventListener('click', async ()=>{
  const url = document.getElementById('syncServerUrl').value.trim();
  const btn = document.getElementById('btnTestSync');
  btn.disabled = true;
  const result = await testServerConnection(url);
  btn.disabled = false;
  toast(result.ok ? (LANG==='zh'?'连接成功':'Connected successfully') : (LANG==='zh'?'连接失败：':'Connection failed: ')+(result.error||''));
});
document.getElementById('btnPushSync').addEventListener('click', async ()=>{
  const url = document.getElementById('syncServerUrl').value.trim();
  if(!url){ toast(LANG==='zh'?'请先输入服务器地址':'Please enter a server address first'); return; }
  setServerUrl(url);
  setApiKey(document.getElementById('syncApiKey').value.trim());
  const btn = document.getElementById('btnPushSync');
  btn.disabled = true;
  // the manual button is the "send everything" recovery tool — always a full push
  const result = await pushToServer({full:true});
  btn.disabled = false;
  if(!result.ok){
    toast((LANG==='zh'?'推送失败：':'Push failed: ')+(result.error||''));
    return;
  }
  const failedCount = (result.failedCustomers?.length||0) + (result.failedServices?.length||0);
  if(failedCount > 0){
    toast(LANG==='zh'
      ? `已推送大部分数据，但有 ${failedCount} 条记录失败 — 详见浏览器控制台（按 F12 → Console）`
      : `Most data was pushed, but ${failedCount} record(s) failed — check the browser console (F12 → Console) for details`);
  } else {
    toast(LANG==='zh'?`已推送 ${DB.customers.length} 位客户、${DB.services.length} 条业务记录`:`Pushed ${DB.customers.length} customers, ${DB.services.length} services`);
  }
});
/* One-time cleanup tool: clears the payment method field for every service activated in a
   given month, so staff can go back and fill it in accurately rather than leaving it stuck
   on whatever default it was saved with when the actual method wasn't known yet at signup
   time. Requires typing the exact record count to confirm, since this touches many records
   at once and there's no per-record undo for a bulk change like this. */
/* Danger zone: the action runs only after typing the confirmation word exactly. */
const DANGER_WORD = '365HIMOBILE';
function confirmDanger(opts){
  return new Promise(resolve=>{
    const zh = LANG==='zh';
    const back = document.createElement('div'); back.className = 'danger-back';
    back.innerHTML = `<div class="danger-box" role="dialog" aria-modal="true">
      <div class="danger-box-head"><span class="io-danger-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg></span><b></b></div>
      <p class="danger-msg"></p>
      ${opts.details ? '<div class="danger-details"></div>' : ''}
      <label class="danger-label">${zh ? '请输入 <code>'+DANGER_WORD+'</code> 以确认' : 'Type <code>'+DANGER_WORD+'</code> to confirm'}</label>
      <input class="danger-input" autocomplete="off" spellcheck="false" placeholder="${DANGER_WORD}">
      <div class="danger-actions"><button type="button" class="btn btn-ghost" data-x>${zh?'取消':'Cancel'}</button><button type="button" class="btn btn-danger" data-ok disabled></button></div>
    </div>`;
    back.querySelector('b').textContent = opts.title;
    back.querySelector('.danger-msg').textContent = opts.message;
    if(opts.details) back.querySelector('.danger-details').textContent = opts.details;
    const ok = back.querySelector('[data-ok]'), inp = back.querySelector('.danger-input');
    ok.textContent = opts.button || (zh?'确认':'Confirm');
    const close = v=>{ document.removeEventListener('keydown', onKey, true); back.remove(); resolve(v); };
    const onKey = e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(false); } else if(e.key==='Enter' && !ok.disabled){ e.preventDefault(); close(true); } };
    inp.addEventListener('input', ()=>{ ok.disabled = inp.value.trim() !== DANGER_WORD; });
    back.querySelector('[data-x]').addEventListener('click', ()=> close(false));
    back.addEventListener('click', e=>{ if(e.target===back) close(false); });
    ok.addEventListener('click', ()=>{ if(!ok.disabled) close(true); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(back);
    setTimeout(()=> inp.focus(), 30);
  });
}
document.getElementById('btnBulkClearPayment').addEventListener('click', async ()=>{
  const monthVal = document.getElementById('bulkClearPaymentMonth').value; // "YYYY-MM"
  if(!monthVal){ toast(LANG==='zh'?'请先选择月份':'Please select a month first'); return; }
  // "Customers from August" can genuinely mean two different things — activated in August,
  // or added to the system in August — and those aren't always the same set of records.
  // Letting the person choose which one, rather than silently picking one, avoids a repeat
  // of the exact confusion that came up when this only matched by activation date.
  const dateField = document.getElementById('bulkClearPaymentDateField').value; // 'activationDate' | 'createdAt'
  const affected = dateField==='activationDate'
    ? DB.services.filter(s=> s.activationDate && s.activationDate.slice(0,7)===monthVal && s.paymentMethod)
    : DB.services.filter(s=> s.paymentMethod && getCustomer(s.customerId)?.createdAt && String(getCustomer(s.customerId).createdAt).slice(0,7)===monthVal);
  if(!affected.length){
    toast(LANG==='zh'?'该月份没有已填写付款方式的记录':'No records with a payment method set for that month');
    return;
  }
  const monthLabel = new Date(monthVal+'-01').toLocaleDateString(LANG==='zh'?'zh-CN':'en-US', {year:'numeric', month:'long'});
  const names = affected.map(s=> getCustomer(s.customerId)?.name || '?');
  const namesPreview = names.length<=15 ? names.join(', ') : names.slice(0,15).join(', ')+(LANG==='zh'?` 等共${names.length}位`:` and ${names.length-15} more`);
  const go = await confirmDanger({
    title: LANG==='zh' ? '批量清空付款方式' : 'Clear payment methods',
    message: LANG==='zh' ? `将清空 ${monthLabel} 共 ${affected.length} 条记录的付款方式，此操作不可撤销。` : `This clears the payment method on ${affected.length} record(s) from ${monthLabel}. This cannot be undone.`,
    details: (LANG==='zh' ? '受影响客户：' : 'Affected customers: ') + namesPreview,
    button: LANG==='zh' ? '清空付款方式' : 'Clear payment methods'
  });
  if(!go) return;
  affected.forEach(s=>{ s.paymentMethod = ''; splitStore(s.id, null); });
  saveDB(DB);
  renderPage(currentPage);
  // Explicitly pushes and WAITS for the server to actually confirm it, rather than relying
  // on the normal 400ms debounce — a bulk change touching many records is exactly the kind
  // of thing someone might refresh right after to check, and the debounce alone was too
  // easy to beat with a fast refresh, silently discarding the change entirely since the
  // page would reload and pull the server's still-old copy before the push ever went out.
  if(isSyncEnabled()){
    toast(LANG==='zh'?'正在保存到服务器…请勿刷新页面':'Saving to server… please don\'t refresh yet');
    clearTimeout(syncTimer); // the debounced push saveDB() just scheduled is redundant now
    const result = await pushToServer();
    toast(result.ok
      ? (LANG==='zh'?`已清空并保存 ${affected.length} 条记录的付款方式`:`Cleared and saved payment method on ${affected.length} record(s)`)
      : (LANG==='zh'?'已在本机清空，但保存到服务器失败——请检查网络后重试，暂时不要刷新页面':'Cleared locally, but saving to the server failed — check your connection and try again; don\'t refresh yet'));
  } else {
    toast(LANG==='zh'?`已清空 ${affected.length} 条记录的付款方式`:`Cleared payment method on ${affected.length} record(s)`);
  }
});
document.getElementById('btnPullSync').addEventListener('click', async ()=>{
  const url = document.getElementById('syncServerUrl').value.trim();
  if(!url){ toast(LANG==='zh'?'请先输入服务器地址':'Please enter a server address first'); return; }
  setServerUrl(url);
  setApiKey(document.getElementById('syncApiKey').value.trim());
  if(!confirm(LANG==='zh'?'这会用服务器上的数据覆盖本机当前显示的数据（本机的本地存储也会更新）。是否继续？':'This will replace what you see on this computer with the server\'s data (this computer\'s local copy will be updated too). Continue?')) return;
  const btn = document.getElementById('btnPullSync');
  btn.disabled = true;
  const result = await pullFromServer();
  btn.disabled = false;
  if(result.ok){
    toast(LANG==='zh'?'已从服务器拉取最新数据':'Pulled the latest data from the server');
    renderPage(currentPage);
    renderNav();
  } else {
    toast((LANG==='zh'?'拉取失败：':'Pull failed: ')+(result.error||''));
  }
});
document.getElementById('btnFormatData').addEventListener('click', async ()=>{
  if(!DB.customers.length && !DB.services.length){
    toast(LANG==='zh' ? '目前没有数据可清空' : 'There\'s no data to clear right now');
    return;
  }
  const syncOn = isSyncEnabled();
  const wipeMsg = LANG==='zh'
    ? `即将清空全部 ${DB.customers.length} 位客户及 ${DB.services.length} 条业务记录${syncOn?'，包括服务器上其他电脑共享的数据':''}。系统会先自动导出一份 Excel 备份，此操作无法撤销。是否继续？`
    : `This will permanently clear all ${DB.customers.length} customers and ${DB.services.length} service records${syncOn?', including the shared data on the server that other computers use':''}. A backup Excel file will be exported automatically first. This cannot be undone. Continue?`;
  const go = await confirmDanger({
    title: LANG==='zh' ? '清空全部数据' : 'Delete all data',
    message: wipeMsg.replace(/ ?(是否继续？|Continue\?)$/, ''),
    button: LANG==='zh' ? '清空全部数据' : 'Delete all data'
  });
  if(!go) return;
  // always back up first, no optional prompt — if the export itself fails, stop entirely
  // rather than risk wiping data with no copy of it anywhere
  try{
    exportAll();
  }catch(err){
    toast(LANG==='zh' ? '备份导出失败，为安全起见已取消清空，数据未被清空' : 'Backup export failed — clearing was cancelled for safety, your data was not touched');
    return;
  }
  // clear the shared server database next — if this fails (server unreachable, wrong key),
  // stop here rather than clearing locally and having the old data silently reappear on
  // the next sync
  if(syncOn){
    const base = getServerUrl();
    try{
      const res = await fetch(base+'/api/wipe', {method:'POST', headers: authHeaders()});
      if(!res.ok) throw new Error('HTTP '+res.status);
    }catch(err){
      toast(LANG==='zh' ? '无法清空服务器数据，已取消（本机数据也未清空，备份已保存）：'+err.message : 'Could not clear the server — cancelled (local data was not touched either, but your backup was saved): '+err.message);
      return;
    }
  }
  DB.customers = [];
  DB.services = [];
  DB.reminderState = {};
  if(syncOn) setSyncBaselineFrom([], []); // the server is empty now too
  saveDB(DB);
  toast(syncOn
    ? (LANG==='zh' ? '已备份，本机与服务器数据均已清空，可以导入新的文件了' : 'Backed up, then cleared on this computer AND the server — ready to import a new file')
    : (LANG==='zh' ? '已备份并清空数据，可以导入新的文件了' : 'Backed up and cleared — ready to import a new file'));
  renderPage(currentPage);
  renderNav();
});
document.getElementById('btnExportReport').addEventListener('click', e=>{
  e.stopPropagation();
  const m = document.getElementById('repExportMenu'), zh = LANG==='zh';
  document.getElementById('repExpProfitT').textContent = zh ? '利润汇总' : 'Profit summary';
  document.getElementById('repExpProfitD').textContent = zh ? '只含算钱需要的：套餐、实收、税、成本、利润' : 'Only what you need to count money: plan, paid, tax, cost, profit';
  document.getElementById('repExpFullT').textContent = zh ? '全部明细' : 'Full details';
  document.getElementById('repExpFullD').textContent = zh ? '所有字段（和以前一样）' : 'Every field, as before';
  m.hidden = !m.hidden;
});
document.getElementById('repExportMenu').addEventListener('click', e=>{
  const b = e.target.closest('[data-rep-export]'); if(!b) return;
  document.getElementById('repExportMenu').hidden = true;
  if(b.dataset.repExport==='profit') exportProfitSummary(); else exportReportForMonth();
});
document.addEventListener('click', e=>{ const m = document.getElementById('repExportMenu'); if(m && !m.hidden && !e.target.closest('.rep-export-wrap')) m.hidden = true; });
document.getElementById('planCheckIncludeHistory').addEventListener('change', renderPlanCheck);
document.getElementById('btnPlanCheckExport').addEventListener('click', ()=>{
  const rows = (lastPlanCheck||[]).map(r=>({
    Severity: r.severity, Customer: r.c.name, Phone: r.c.phone||'', Type: r.svc?.type||'',
    Plan: r.svc?.plan||'', 'Length (days)': r.svc?.durationDays??'', Start: r.svc?.activationDate||'', End: r.svc?.expiryDate||'',
    Price: r.svc?.price ?? r.svc?.sellingPrice ?? '', Current: r.svc?.isActive===false ? 'past plan' : 'current', Problem: r.msg,
  }));
  if(!rows.length){ toast(LANG==='zh'?'没有需要核对的记录':'Nothing to export — everything matches'); return; }
  downloadXlsx(rows, 'Himobile_Plan_Check_'+todayISO()+'.xlsx', 'Plan check');
});

const dz = document.getElementById('dropzone');
dz.addEventListener('click', ()=> document.getElementById('fileInput').click());
document.getElementById('fileInput').addEventListener('change', e=>{ if(e.target.files[0]) handleImportFile(e.target.files[0]); });
dz.addEventListener('dragover', e=>{ e.preventDefault(); dz.classList.add('drag'); });
dz.addEventListener('dragleave', ()=> dz.classList.remove('drag'));
dz.addEventListener('drop', e=>{ e.preventDefault(); dz.classList.remove('drag'); if(e.dataTransfer.files[0]) handleImportFile(e.dataTransfer.files[0]); });

document.querySelectorAll('.lang-btn').forEach(b=>{
  b.addEventListener('click', ()=>{
    LANG = b.dataset.lang;
    localStorage.setItem(LANG_KEY, LANG);
    boot();
    toast(t('toast.langChanged'));
  });
});

