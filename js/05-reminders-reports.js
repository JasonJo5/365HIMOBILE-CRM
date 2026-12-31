/* 365Himobile CRM - js/05-reminders-reports.js: Reminders, Reports, Import / Export.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* ---------------- REMINDERS ---------------- */
/* Which list a reminder belongs to. Plans more than 30 days late go to "Old" so they no
   longer bury today's work; nothing is deleted or auto-completed. */
const REM_OLD_AFTER_DAYS = 30;
function remBucket(r){
  if(r.uiStatus==='completed') return 'done';
  if(r.daysLeft===0) return 'today';
  if(r.daysLeft>0 && r.daysLeft<=7) return 'week';
  if(r.daysLeft<0 && r.daysLeft>=-REM_OLD_AFTER_DAYS) return 'overdue';
  if(r.daysLeft<-REM_OLD_AFTER_DAYS) return 'old';
  return 'later'; // 8–30 days ahead
}
/* what the sidebar badge counts: due today + this week (not overdue/old backlog) */
function remBadgeCount(){
  return buildReminders().filter(r=> r.type!=='contract_end' && (remBucket(r)==='today' || remBucket(r)==='week')).length;
}
/* "Good morning / afternoon / evening, <staff member>" for the dashboard banner */
function dashGreetingText(){
  const h = new Date().getHours();
  let who = ''; try{ who = getActiveStaff() || ''; }catch(e){}
  if(LANG==='zh') return (h<12?'早上好':h<18?'下午好':'晚上好') + (who?'，'+who:'');
  return (h<12?'Good morning':h<18?'Good afternoon':'Good evening') + (who?', '+who:'');
}
/* "Today" tiles inside the dashboard banner — each opens the matching Reminders tab */
function renderDashTodayStrip(reminders, renewalsSoon){
  const card = document.querySelector('#page-dashboard>.card:first-child'); if(!card) return;
  let strip = document.getElementById('dashTodayStrip');
  if(!strip){ strip = document.createElement('div'); strip.id = 'dashTodayStrip'; strip.className = 'dash-today'; card.appendChild(strip); }
  const n = k => reminders.filter(r=>remBucket(r)===k).length;
  const zh = LANG==='zh';
  const tiles = [
    {tab:'today', label: zh?'今天到期':'Due today', v:n('today')},
    {tab:'week', label: zh?'本周到期':'This week', v:n('week')},
    {tab:'overdue', label: zh?'已逾期':'Overdue', hint: zh?'过去30天内到期':'expired in the last 30 days', v:n('overdue')},
    {tab:'postpaidContract', label: zh?'合约即将结束':'Contracts ending', hint: zh?'后付合约30天内结束':'postpaid contracts ending in the next 30 days', v:(renewalsSoon||[]).length},
  ];
  const html = tiles.map(x=>`<button type="button" class="dash-today-tile ${x.v?'':'zero'}" data-today-tab="${x.tab}"${x.hint?` title="${escapeHtml(x.hint)}"`:''}><span class="v">${x.v}</span><span class="l">${escapeHtml(x.label)}</span></button>`).join('');
  if(strip.innerHTML!==html){
    strip.innerHTML = html;
    strip.querySelectorAll('[data-today-tab]').forEach(b=> b.addEventListener('click', ()=>{ reminderTab = b.dataset.todayTab; goTo('reminders'); }));
  }
}
/* Ready-to-send text for a reminder (Chinese for Chinese customers, English otherwise) */
function reminderMessage(r, c){
  const zh = /CHINA|中国|CHN/i.test(c.nationality||''), name = c.name||'';
  const svc = DB.services.find(s=>s.id===r.serviceId) || {};
  const date = r.dueDate ? fmtDateHuman(r.dueDate) : '';
  if(r.type==='payment') return zh
    ? `${name}您好，这里是365 Hi Mobile。提醒您，您的${svc.plan||''}套餐还有款项未付清。欢迎到店或回复此短信，谢谢！`
    : `Hi ${name}, this is 365 Hi Mobile. A friendly reminder that the payment for your ${svc.plan||''} plan is still outstanding. Please visit us or reply to this message. Thank you!`;
  if(r.type==='info_change'){
    if(c.idType==='Passport') return zh
      ? `${name}您好，这里是365 Hi Mobile。您的手机号目前以护照登记。拿到外国人登记证（ARC）后，请到店更新登记信息，谢谢！`
      : `Hi ${name}, this is 365 Hi Mobile. Your number is registered with your passport. Once you have your Residence Card (ARC), please visit us to update your registration. Thank you!`;
    return zh
      ? `${name}您好，这里是365 Hi Mobile。请抽空到店更新您手机号的登记信息，谢谢！`
      : `Hi ${name}, this is 365 Hi Mobile. Please visit us when you can to update the registration details on your number. Thank you!`;
  }
  if(r.daysLeft<0) return zh
    ? `${name}您好，这里是365 Hi Mobile。您的套餐已于${date}到期，请尽快续费以保留号码。欢迎到店或回复此短信办理，谢谢！`
    : `Hi ${name}, this is 365 Hi Mobile. Your plan ended on ${date}. Recharge now to keep your number active. Please visit us or reply to renew. Thank you!`;
  return zh
    ? `${name}您好，这里是365 Hi Mobile。您的套餐将于${date}到期，请在到期前续费以保留号码。欢迎到店或回复此短信办理，谢谢！`
    : `Hi ${name}, this is 365 Hi Mobile. Your plan ends on ${date}. Recharge before then to keep your number active. Please visit us or reply to renew. Thank you!`;
}
const REM_ICON = {
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  msg:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
  recharge:'<rect x="3" y="8" width="16" height="8" rx="2"/><path d="M21 11v2M10 10l-2 2h4l-2 2"/>',
  check:'<path d="M5 12l5 5 9-10"/>',
  reopen:'<path d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3"/>',
  print:'<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/>'
};
function remSvg(k){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${REM_ICON[k]}</svg>`; }
function renderReminders(){
  const zh = LANG==='zh';
  const all = buildReminders().filter(r=>r.type!=='contract_end'); // postpaid contract status gets its own list below
  const cohortAll = getPrepaidCohortList(); // unfiltered — used only for the list's count
  const postpaidContractAll = getPostpaidContractList();
  const idChangeAll = getPendingIdChangeRequests();
  const nb = k => all.filter(r=>remBucket(r)===k).length;
  // two clearly separate groups: time-based follow-ups, and standing lists
  const followTabs = [
    {key:'today', label:'rem.tab.today', n:nb('today'), hot:true},
    {key:'week', label:'rem.tab.week', n:nb('week')},
    {key:'overdue', label:'rem.tab.overdue', n:nb('overdue'), warn:true},
    {key:'all', label:'rem.tab.all', n:all.filter(r=>{ const b=remBucket(r); return b!=='done' && b!=='old'; }).length},
  ];
  const listTabs = [
    {key:'expiring', label:'rem.tab.expiring', n:cohortAll.length},
    {key:'postpaidContract', label:'rem.tab.postpaidContract', n:postpaidContractAll.length},
    {key:'idChange', label:'rem.tab.idChange', n:idChangeAll.length},
    {key:'infochange', label:'rem.tab.infochange', n:all.filter(r=>r.type==='info_change' && r.uiStatus!=='completed').length},
  ];
  const archTabs = [
    {key:'old', label:'rem.tab.old', n:nb('old')},
    {key:'done', label:'rem.tab.done', n:all.filter(r=>r.uiStatus==='completed').length},
  ];
  const chip = tb=> `<button class="rem-tab ${reminderTab===tb.key?'on':''} ${tb.hot&&tb.n?'hot':''} ${tb.warn&&tb.n?'warn':''}" data-tab="${tb.key}">${t(tb.label)} <span class="n">${tb.n}</span></button>`;
  document.getElementById('reminderTabs').innerHTML = `
    <div class="rem-nav-group"><span class="rem-nav-label">${zh?'跟进':'Follow-ups'}</span><div class="rem-seg">${followTabs.map(chip).join('')}</div></div>
    <div class="rem-nav-group"><span class="rem-nav-label">${zh?'名单':'Lists'}</span><div class="rem-lists">${listTabs.map(chip).join('')}</div></div>
    <div class="rem-nav-arch">${archTabs.map(tb=>`<button class="rem-arch ${reminderTab===tb.key?'on':''}" data-tab="${tb.key}">${t(tb.label)} · ${tb.n}</button>`).join('')}</div>`;
  document.querySelectorAll('#reminderTabs [data-tab]').forEach(b=> b.addEventListener('click', ()=>{ reminderTab=b.dataset.tab; renderReminders(); }));

  const filterBox = document.getElementById('reminderExpiringFilter');
  filterBox.style.display = reminderTab==='expiring' ? 'flex' : 'none';

  if(reminderTab==='expiring'){ renderExpiringCohortTab(cohortAll); return; }
  if(reminderTab==='postpaidContract'){ renderPostpaidContractTab(postpaidContractAll); return; }
  if(reminderTab==='idChange'){ renderIdChangeTab(idChangeAll); return; }

  let list = all;
  if(['today','week','overdue','old','done'].includes(reminderTab)) list = all.filter(r=>remBucket(r)===reminderTab);
  else if(reminderTab==='infochange') list = all.filter(r=>r.type==='info_change' && r.uiStatus!=='completed');
  else list = all.filter(r=>{ const b=remBucket(r); return b!=='done' && b!=='old'; });
  // overdue lists: most recently expired first (the ones still most likely to recharge)
  if(reminderTab==='overdue' || reminderTab==='old') list = [...list].sort((x,y)=> y.daysLeft - x.daysLeft);

  document.getElementById('reminderList').innerHTML = list.length ? list.map(r=>{
    const c = getCustomer(r.customerId); if(!c) return '';
    const dtxt = oneDay(r.daysLeft<0 ? `${Math.abs(r.daysLeft)} ${t('rem.overdue')}` : (r.daysLeft===0? t('rem.today') : `${r.daysLeft} ${t('rem.dueIn')}`));
    const {month, day} = dateBadgeParts(r.dueDate);
    const accent = r.daysLeft<=0 ? '#DC2626' : (r.daysLeft<=7 ? '#EA580C' : '#94A3B8');
    const done = r.uiStatus==='completed';
    const canRecharge = !done && r.type==='expiry' && activeSubscriptionFor(c.id)?.type==='prepaid';
    return `<div class="rem-row rem-item${done?' done':''}" style="--accent:${accent};" data-open-customer="${c.id}">
      <div class="rem-row-date">
        <div class="rem-row-date-month">${month}${zh?'月':'/'}</div>
        <div class="rem-row-date-day" style="color:${accent}">${day}</div>
      </div>
      <div class="rem-main">
        <div class="rem-name">${escapeHtml(c.name)} <span class="rem-type t-${r.type}">${t('rem.type.'+r.type)}</span></div>
        <div class="rem-sub">${escapeHtml(r.sub||'')}${c.phone?` · ${escapeHtml(c.phone)}`:''}</div>
      </div>
      <span class="pill ${done?'pill-green':(r.daysLeft<=0?'pill-red':'pill-orange')} rem-when">${done ? t('status.completed') : dtxt}</span>
      <div class="rem-act">
        ${c.phone ? `<button class="btn btn-sm btn-ghost rem-ic" data-rem-copy="${escapeHtml(c.phone)}" title="${t('rem.copyNumber')}" aria-label="${t('rem.copyNumber')}">${remSvg('phone')}</button>` : ''}
        <button class="btn btn-sm btn-ghost rem-ic" data-rem-msg="${r.id}" title="${escapeHtml((zh?'复制短信':'Copy message')+':\n\n'+reminderMessage(r, c))}" aria-label="${zh?'复制短信':'Copy message'}">${remSvg('msg')}</button>
        ${canRecharge ? `<button class="btn btn-sm btn-ghost" data-rem-recharge="${c.id}">${remSvg('recharge')}<span>${t('btn.recharge')}</span></button>` : ''}
        ${done
          ? `<button class="btn btn-sm btn-ghost" data-rem-followup="${r.id}">${remSvg('reopen')}<span>${zh?'重新打开':'Reopen'}</span></button>`
          : `<button class="btn btn-sm btn-primary" data-rem-done="${r.id}">${remSvg('check')}<span>${t('btn.complete')}</span></button>`}
      </div>
    </div>`;
  }).join('') : emptyState();
  bindRowOpens();
  const box = document.getElementById('reminderList'), byId = new Map(list.map(r=>[r.id, r]));
  const stop = (sel, fn)=> box.querySelectorAll(sel).forEach(b=> b.addEventListener('click', e=>{ e.stopPropagation(); fn(b); }));
  stop('[data-rem-done]', b=>{ DB.reminderState[b.dataset.remDone]='completed'; saveDB(DB); toast(t('toast.reminderDone')); renderReminders(); renderNav(); });
  stop('[data-rem-followup]', b=>{ DB.reminderState[b.dataset.remFollowup]='pending'; saveDB(DB); toast(t('toast.reminderFollowup')); renderReminders(); renderNav(); });
  stop('[data-rem-copy]', b=> copyTextToClipboard(b.dataset.remCopy, t('rem.copied')+': '+b.dataset.remCopy));
  stop('[data-rem-msg]', b=>{ const r = byId.get(b.dataset.remMsg), c = r && getCustomer(r.customerId); if(c) copyTextToClipboard(reminderMessage(r, c), zh?'短信已复制':'Message copied'); });
  stop('[data-rem-recharge]', b=> openPrepaidAssignModal(b.dataset.remRecharge, 'recharge'));
}
/* The "Prepaid expiring" tab's own render path — deliberately separate from the generic
   reminder list above, since this works over every current prepaid subscription (not a
   30-day actionable window) and needs its own richer filter set: signup month, plan
   duration, nationality, and a current-status breakdown (expired / expiring soon / still
   active), rather than the single due-date sort the other tabs use. */
function renderExpiringCohortTab(cohortAll){
  const durationsPresent = [...new Set(cohortAll.map(x=>x.service.durationDays).filter(Boolean))].sort((a,b)=>a-b);
  const durSel = document.getElementById('reminderDurationFilter');
  durSel.innerHTML = `<option value="all">${t('rep.allTime')}</option>` + durationsPresent.map(d=>`<option value="${d}">${d} ${LANG==='zh'?'天':'days'}</option>`).join('');
  durSel.value = reminderDurationFilter;
  durSel.onchange = ()=>{ reminderDurationFilter = durSel.value; renderReminders(); };

  const natsPresent = [...new Set(cohortAll.map(x=>x.customer.nationality).filter(Boolean))].sort();
  const natSel = document.getElementById('reminderNationalityFilter');
  natSel.innerHTML = `<option value="all">${t('filter.allNationalities')}</option>` + natsPresent.map(n=>`<option value="${n}">${n}</option>`).join('');
  natSel.value = reminderNationalityFilter;
  natSel.onchange = ()=>{ reminderNationalityFilter = natSel.value; renderReminders(); };

  const monthsWithPrepaidSignups = [...new Set(DB.services.filter(s=>s.type==='prepaid' && s.activationDate).map(s=>s.activationDate.slice(0,7)))].sort().reverse();
  const monthSel = document.getElementById('reminderSignupMonth');
  monthSel.innerHTML = `<option value="all">${t('rep.allTime')}</option>` + monthsWithPrepaidSignups.map(m=>`<option value="${m}">${fmtMonthLabel(m)}</option>`).join('');
  monthSel.value = reminderSignupMonth;
  monthSel.onchange = ()=>{ reminderSignupMonth = monthSel.value; renderReminders(); };

  // apply signup month / duration / nationality first, THEN compute status counts off of
  // that already-narrowed set — so the status chip counts reflect the other filters too,
  // rather than always showing totals across everyone regardless of what's been picked
  let scoped = cohortAll;
  if(reminderSignupMonth!=='all') scoped = scoped.filter(x=> x.service.activationDate && x.service.activationDate.slice(0,7)===reminderSignupMonth);
  if(reminderDurationFilter!=='all') scoped = scoped.filter(x=> String(x.service.durationDays)===reminderDurationFilter);
  if(reminderNationalityFilter!=='all') scoped = scoped.filter(x=> x.customer.nationality===reminderNationalityFilter);

  const statusChips = [
    {key:'all', label:t('rem.status.all'), n:scoped.length},
    {key:'expired', label:t('rem.status.expired'), n:scoped.filter(x=>x.status==='expired').length},
    {key:'expiring_soon', label:t('rem.status.expiringSoon'), n:scoped.filter(x=>x.status==='expiring_soon').length},
    {key:'active', label:t('rem.status.active'), n:scoped.filter(x=>x.status==='active').length},
  ];
  document.getElementById('reminderStatusChips').innerHTML = statusChips.map(sc=>`<button class="chip-tab ${reminderStatusFilter===sc.key?'active':''}" data-statuschip="${sc.key}">${sc.label} <span class="n">${sc.n}</span></button>`).join('');
  document.querySelectorAll('[data-statuschip]').forEach(b=> b.addEventListener('click', ()=>{ reminderStatusFilter=b.dataset.statuschip; renderReminders(); }));

  const final = reminderStatusFilter==='all' ? scoped : scoped.filter(x=>x.status===reminderStatusFilter);
  // expired first (most urgent to act on), then soonest-expiring, then everyone else
  final.sort((a,b)=>{
    const order = {expired:0, expiring_soon:1, active:2};
    if(order[a.status]!==order[b.status]) return order[a.status]-order[b.status];
    return (a.daysLeft??999) - (b.daysLeft??999);
  });

  const statusPill = st => st==='expired' ? `<span class="pill pill-red">${t('rem.status.expired')}</span>`
    : st==='expiring_soon' ? `<span class="pill pill-orange">${t('rem.status.expiringSoon')}</span>`
    : `<span class="pill pill-green">${t('rem.status.active')}</span>`;

  document.getElementById('reminderList').innerHTML = final.length ? final.map(x=>{
    const {customer:c, service:svc, daysLeft} = x;
    const dtxt = daysLeft===null ? '' : (daysLeft<0 ? `${Math.abs(daysLeft)} ${t('rem.overdue')}` : (daysLeft===0? t('rem.today') : `${daysLeft} ${t('rem.dueIn')}`));
    const accent = x.status==='expired' ? '#DC2626' : (x.status==='expiring_soon' ? '#EA580C' : '#16A34A');
    return `<div class="rem-row" style="--accent:${accent};">
      <span class="avatar">${initials(c.name)}</span>
      <div style="flex:1;min-width:0;">
        <div style="font-weight:700;cursor:pointer;" data-open-customer="${c.id}">${escapeHtml(c.name)} <span class="pill pill-blue" style="margin-left:4px;">${escapeHtml(c.nationality||'')}</span></div>
        <div class="muted" style="font-size:12px;">${escapeHtml(svc.plan||'')} · ${svc.durationDays||'?'} ${LANG==='zh'?'天':'days'} · ${LANG==='zh'?'开通于':'signed up'} ${fmtDate(svc.activationDate)}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex:0 0 auto;">
        ${dtxt ? `<span class="muted" style="font-size:12px;">${dtxt}</span>` : ''}
        ${statusPill(x.status)}
      </div>
    </div>`;
  }).join('') : emptyState();
  bindRowOpens();
}
/* Deliberately simpler than renderExpiringCohortTab above — no signup-month/duration/
   nationality filters, since the point here isn't segmenting a big list, it's giving a
   clear, honest answer to "is this customer locked in or free to change" without making
   "free to change" look like a problem that needs fixing. */
function renderPostpaidContractTab(list){
  const sorted = [...list].sort((a,b)=>{
    const order = {over_contract:0, expiring_soon:1, active:2};
    if(order[a.status]!==order[b.status]) return order[a.status]-order[b.status];
    return (a.daysLeft??999) - (b.daysLeft??999);
  });
  const statusPill = st => st==='over_contract' ? `<span class="pill pill-blue">${t('rem.status.overContract')}</span>`
    : st==='expiring_soon' ? `<span class="pill pill-orange">${t('rem.status.contractEndingSoon')}</span>`
    : `<span class="pill pill-green">${t('rem.status.inContract')}</span>`;
  const statusNote = st => st==='over_contract' ? t('rem.status.overContractNote')
    : st==='expiring_soon' ? t('rem.status.contractEndingSoonNote')
    : '';
  document.getElementById('reminderList').innerHTML = `
    <div class="section-desc" style="margin-bottom:12px;">${t('rem.postpaidContract.desc')}</div>
    ${sorted.length ? sorted.map(x=>{
      const {customer:c, service:svc, daysLeft} = x;
      const dtxt = daysLeft===null ? '' : (daysLeft<0 ? `${Math.abs(daysLeft)}${LANG==='zh'?' 天前已超期':'d past contract end'}` : (daysLeft===0? t('rem.today') : `${daysLeft} ${t('rem.dueIn')}`));
      const accent = x.status==='over_contract' ? '#2563EB' : (x.status==='expiring_soon' ? '#EA580C' : '#16A34A');
      return `<div class="rem-row" style="--accent:${accent};align-items:flex-start;">
        <span class="avatar">${initials(c.name)}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;cursor:pointer;" data-open-customer="${c.id}">${escapeHtml(c.name)} <span class="pill pill-blue" style="margin-left:4px;">${escapeHtml(c.nationality||'')}</span></div>
          <div class="muted" style="font-size:12px;">${escapeHtml(svc.plan||'')} · ${escapeHtml(c.phone||'—')} · ${LANG==='zh'?'合约期至':'contract through'} ${fmtDate(svc.expiryDate)}</div>
          ${statusNote(x.status) ? `<div class="muted" style="font-size:11.5px;margin-top:2px;">${statusNote(x.status)}</div>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex:0 0 auto;">
          ${dtxt ? `<span class="muted" style="font-size:12px;">${dtxt}</span>` : ''}
          ${statusPill(x.status)}
        </div>
      </div>`;
    }).join('') : emptyState()}`;
  bindRowOpens();
}
/* Same list-row pattern as the other Reminders tabs, but for pending Passport -> Resident
   Card (ARC) change requests — shows who's handling each one and how long it's been
   waiting, with a direct "Mark complete" action right in the list so staff don't need to
   open each customer's profile individually to close these out. */
function renderIdChangeTab(list){
  document.getElementById('reminderList').innerHTML = `
    <div class="section-desc" style="margin-bottom:12px;">${t('rem.idChange.modalDesc')}</div>
    ${list.length ? list.map(({customer:c, request, daysPending})=>{
      const accent = daysPending>=7 ? '#DC2626' : (daysPending>=3 ? '#EA580C' : '#2563EB');
      return `<div class="rem-row" style="--accent:${accent};align-items:flex-start;">
        <span class="avatar">${initials(c.name)}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;cursor:pointer;" data-open-customer="${c.id}">${escapeHtml(c.name)} <span class="pill pill-blue" style="margin-left:4px;">${escapeHtml(c.nationality||'')}</span></div>
          <div class="muted" style="font-size:12px;">${t('rem.idChange.requestedOn')} ${fmtDate(request.requestedDate)} · ${t('rem.idChange.handledBy')} ${escapeHtml(request.handledBy||'—')}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex:0 0 auto;">
          <span class="pill ${daysPending>=7?'pill-red':(daysPending>=3?'pill-orange':'pill-blue')}">${daysPending} ${LANG==='zh'?'天':'days'}</span>
          <button class="btn btn-sm btn-ghost rem-btn-ic" data-idchange-print="${c.id}">${remSvg('print')}<span>${t('btn.print')}</span></button>
          <button class="btn btn-sm btn-primary rem-btn-ic" data-idchange-complete="${c.id}">${remSvg('check')}<span>${t('btn.markComplete')}</span></button>
        </div>
      </div>`;
    }).join('') : emptyState()}`;
  bindRowOpens();
  document.querySelectorAll('[data-idchange-print]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      printIdChangeForm(btn.getAttribute('data-idchange-print'));
    });
  });
  document.querySelectorAll('[data-idchange-complete]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      const custId = btn.getAttribute('data-idchange-complete');
      completeIdChangeRequest(custId, ()=>{
        renderReminders();
        renderNav();
        // Take the user straight to this customer's profile so they can see the
        // completed request land in Plan History right away — rather than just
        // refreshing the Reminders list behind the scenes, which made it look like
        // nothing happened.
        openCustomerDetail(custId);
      });
    });
  });
}

/* ---------------- "Freeze SIM" page (left menu) ----------------
   Find a customer by name or phone, see their postpaid plan, pick From (first frozen day) and
   To (the day the SIM works again) — the length shows straight away, over 60 days is blocked —
   save, and copy the carrier text: 01079802226 / 050227 / 일시정지: 20270101-20270131.
   Right side: every freeze on now, starting soon, or ended in the last 30 days, with
   Copy / Edit / Unfreeze / Cancel (cancel and unfreeze ask for the customer's name).
   Rules live in js/04-customer-forms.js (checkFreeze, applyFreeze, editFreeze, endFreezeEarly). */
let fzTab = {q:'', custId:null, start:'', end:'', dob:'', done:null};
function fzReset(){ fzTab = {q:'', custId:null, start:'', end:'', dob:'', done:null}; }
function freezeListAll(){
  const today = todayISO(), from30 = addDaysISO(today, -30), out = [];
  DB.services.forEach(s=>{
    if(!s.isActive || s.type!=='postpaid' || !(s.freezes||[]).length) return;
    const c = getCustomer(s.customerId); if(!c) return;
    s.freezes.forEach(f=>{
      if(!isIsoDate(f.startDate) || !isIsoDate(f.endDate)) return;
      const last = freezeLastDay(f);
      const state = f.startDate > today ? 'upcoming' : (last >= today ? 'now' : (last >= from30 ? 'ended' : null));
      if(state) out.push({c, s, f, state});
    });
  });
  return out;
}
/* left-menu badge: frozen SIMs whose freeze ends within 3 days */
function freezeEndingSoonCount(){ const T = todayISO(); return freezeListAll().filter(x=> (x.state==='now' && daysBetween(T, freezeLastDay(x.f))<3) || (x.state!=='ended' && !freezeCarrierDone(x.f))).length; } // badge: ending within 3 days, or carrier not finished yet
function fzSearchMatches(q){
  q = String(q||'').trim(); if(!q) return [];
  const ql = q.toLowerCase(), qd = q.replace(/\D/g,'');
  const hits = DB.customers.filter(c=>{
    if(String(c.name||'').toLowerCase().includes(ql)) return true;
    return qd.length>=3 && String(c.phone||'').replace(/\D/g,'').includes(qd);
  }).map(c=>{ const s = activeSubscriptionFor(c.id); return {c, s, ok: !!(s && s.type==='postpaid')}; });
  hits.sort((a,b)=> (b.ok-a.ok) || String(a.c.name||'').localeCompare(String(b.c.name||'')));
  return hits.slice(0, 8);
}
function fzResultsHtml(){
  const zh = LANG==='zh';
  if(!fzTab.q.trim() || fzTab.custId) return '';
  const hits = fzSearchMatches(fzTab.q);
  if(!hits.length) return `<div class="muted fz-none">${zh?'没有找到客户':'No customer found'}</div>`;
  return hits.map(({c, s, ok})=>{
    const why = ok ? `${escapeHtml(s.plan||'Postpaid')} · ${zh?'到期':'ends'} ${fmtDateHuman(s.expiryDate)}`
      : (s ? (zh?'先付卡 — 只有后付卡可以暂停':'Prepaid — only postpaid can be frozen') : (zh?'没有生效中的套餐':'No active plan'));
    return `<button type="button" class="fz-hit${ok?'':' off'}" ${ok?`data-fz-pick="${c.id}"`:'disabled'}>
      <span class="avatar">${initials(c.name)}</span>
      <span class="fz-hit-main"><b>${escapeHtml(c.name||'')}</b><span class="muted">${escapeHtml(c.phone||'')}</span></span>
      <span class="fz-hit-plan ${ok?'':'muted'}">${why}${ok && isServiceCurrentlyFrozen(s) ? ` <span class="pill pill-frozen">${t('freeze.frozen')}</span>` : ''}</span>
    </button>`;
  }).join('');
}
function fzPickHtml(){
  const zh = LANG==='zh';
  if(fzTab.done){
    const c = getCustomer(fzTab.done.custId) || {}, s = activeSubscriptionFor(fzTab.done.custId);
    const f = fzTab.done.freeze, text = freezeCopyText(c, f);
    return `<div class="fz-done">
      <div class="fz-done-h">✓ ${zh?'已暂停':'SIM frozen'} — ${escapeHtml(c.name||'')}</div>
      <div class="fz-copy"><code>${escapeHtml(text)}</code><button class="btn btn-primary btn-sm" data-fz-copy="${escapeHtml(text)}">${zh?'复制':'Copy'}</button></div>
      <div class="muted" style="margin-top:8px;font-size:13px;">${freezeLenText(freezeDays(f))} · ${zh?'合约到期日':'Contract end'}: <b>${fmtDateHuman(s && s.expiryDate)}</b></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <button class="btn btn-primary btn-sm" data-fz-print="${s ? s.id : ''}|${freezeKey(f)}"><span class="ff-ic">${remSvg('print')}</span> ${zh?'打印暂停申请表':'Print freeze form'}</button>
        <button class="btn btn-ghost btn-sm" id="fzAnother">${zh?'再暂停一位客户':'Freeze another customer'}</button>
      </div>
    </div>`;
  }
  const c = fzTab.custId && getCustomer(fzTab.custId);
  const s = c && activeSubscriptionFor(c.id);
  if(!c || !s || s.type!=='postpaid') return '';
  const used = totalFrozenDaysUsed(s), left = Math.max(0, MAX_FREEZE_DAYS - used);
  const row = (k, v)=> `<div class="fz-kv"><span>${k}</span><b>${v}</b></div>`;
  const past = (s.freezes||[]).filter(f=> isIsoDate(f.startDate)).map(f=> `${fmtDateHuman(f.startDate)} → ${fmtDateHuman(f.endDate)} (${freezeDays(f)}${zh?'天':'d'})`).join('<br>');
  return `<div class="fz-detail">
    <div class="fz-detail-h"><span class="avatar">${initials(c.name)}</span><div style="flex:1;min-width:0;"><b data-open-customer="${c.id}" style="cursor:pointer;">${escapeHtml(c.name||'')}</b><div class="muted">${escapeHtml(c.phone||'')} · ${zh?'生日':'Birthday'} ${fmtDateHuman(c.dob)}</div></div>
      <button type="button" class="btn btn-sm btn-ghost" id="fzBack">${zh?'← 换一位客户':'← Change customer'}</button></div>
    <div class="fz-grid">
      ${row(zh?'套餐':'Plan', escapeHtml(s.plan||'—'))}
      ${row(zh?'合作公司 / 通信网':'Partner / carrier', escapeHtml([s.partnerCompany, s.carrier||c.carrierType].filter(Boolean).join(' · ')||'—'))}
      ${row(zh?'合约开始':'Contract start', fmtDateHuman(s.activationDate))}
      ${row(zh?'合约到期':'Contract end', fmtDateHuman(s.expiryDate))}
      ${row(zh?'可暂停天数':'Freeze days left', `${left} / ${MAX_FREEZE_DAYS}${used?` (${zh?'已用':'used'} ${used})`:''}`)}
      ${past ? row(zh?'暂停记录':'Freezes', past) : ''}
    </div>
    ${isIsoDate(c.dob) ? '' : `<div class="form-field fz-dob"><label>${zh?'生日（资料里还没有）':'Birthday (not in the profile yet)'}</label>
      <input id="fzDob" placeholder="${zh?'例如 050227 或 2005-02-27':'e.g. 050227 or 2005-02-27'}" value="${escapeHtml(fzTab.dob)}" inputmode="numeric" autocomplete="off" maxlength="14">
      <div class="fz-dob-hint" id="fzDobHint"></div></div>`}
    <div class="fz-dates">
      <div class="form-field"><label>${zh?'从（开始暂停）':'From (first frozen day)'}</label><input type="date" id="fzStart" max="9999-12-31" value="${fzTab.start}"></div>
      <div class="form-field"><label>${zh?'到（恢复使用日）':'To (SIM works again)'}</label><input type="date" id="fzEnd" max="9999-12-31" value="${fzTab.end}"></div>
    </div>
    <div class="fz-preview" id="fzPreview"></div>
    <div class="fz-actions">
      <button class="btn btn-primary" id="fzSave" disabled>${uiIcon('freeze')} ${zh?'暂停 SIM':'Freeze SIM'}</button>
      <button class="btn btn-ghost" id="fzCancel">${zh?'取消':'Cancel'}</button>
    </div>
  </div>`;
}
function fzUpdatePreview(){
  const box = document.getElementById('fzPreview'), btn = document.getElementById('fzSave');
  if(!box || !btn) return;
  const p = freezePreviewHtml(activeSubscriptionFor(fzTab.custId), fzTab.start, fzTab.end);
  box.innerHTML = p.html;
  let dobOk = true;
  const hint = document.getElementById('fzDobHint');
  if(hint){ const h = freezeDobHint(fzTab.dob); hint.innerHTML = h.html; dobOk = h.ok; }
  btn.disabled = !(p.ok && dobOk);
}
/* --- the page: list of freezes (search, filter chips, foldable sections) + "Freeze a SIM" pop-up --- */
let fzList = {q:'', filter:'all'};
function fzFoldState(){ try{ return JSON.parse(localStorage.getItem('himobile_fz_fold')||'{}') || {}; }catch(e){ return {}; } }
function fzSetFold(state, folded){ const f = fzFoldState(); f[state] = folded; try{ localStorage.setItem('himobile_fz_fold', JSON.stringify(f)); }catch(e){} }
function fzMatchesQuery(x, q){
  q = String(q||'').trim().toLowerCase(); if(!q) return true;
  const qd = q.replace(/\D/g,'');
  if(String(x.c.name||'').toLowerCase().includes(q)) return true;
  if(qd.length>=3 && (String(x.c.phone||'').replace(/\D/g,'').includes(qd) || (x.f.startDate+x.f.endDate).replace(/-/g,'').includes(qd))) return true;
  return String(x.s.plan||'').toLowerCase().includes(q) || String(x.s.partnerCompany||'').toLowerCase().includes(q);
}
function fzRowHtml({c, s, f, state}){
  const zh = LANG==='zh', today = todayISO();
  const text = freezeCopyText(c, f), key = `${s.id}|${freezeKey(f)}`;
  let pill;
  if(state==='now'){ const n = daysBetween(today, freezeLastDay(f)) + 1;
    pill = `<span class="pill ${n<=3?'pill-orange':'pill-blue'}">${zh?`还剩 ${n} 天`:`${n} day${n>1?'s':''} left`}</span>`; }
  else if(state==='upcoming'){ const n = daysBetween(today, f.startDate);
    pill = `<span class="pill pill-purple">${n===0 ? (zh?'今天开始':'starts today') : (zh?`${n} 天后开始`:`in ${n} day${n>1?'s':''}`)}</span>`; }
  else pill = `<span class="pill fzl-ended">${zh?'已结束':'ended'}</span>`;
  // on now: Unfreeze (ends today, keeps the days used) or Cancel (as if it never happened)
  const endBtn = state==='now' ? `<button class="btn btn-sm btn-ghost fzl-danger" data-fz-end="${key}" title="${zh?'从今天起恢复使用，保留已暂停的天数':'Works again from today; the days already frozen stay'}">${zh?'解除':'Unfreeze'}</button><button class="btn btn-sm btn-ghost fzl-danger" data-fz-cancel="${key}" title="${zh?'完全删除这个暂停，到期日改回原来的':'Remove it completely; the contract end goes back'}">${zh?'取消':'Cancel'}</button>`
    : state==='upcoming' ? `<button class="btn btn-sm btn-ghost fzl-danger" data-fz-end="${key}">${zh?'取消':'Cancel'}</button>` : '';
  const editBtn = state!=='ended' ? `<button class="btn btn-sm btn-ghost" data-fz-edit="${key}">${zh?'修改':'Edit'}</button>` : '';
  const copyIc = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>`;
  return `<div class="fz-row fzt-row fzt-${state}">
    <div class="fzt-cell fzt-who"><span class="avatar">${initials(c.name)}</span>
      <div class="fzt-2l"><b class="fzt-name" data-open-customer="${c.id}" title="${escapeHtml(c.name||'')}">${escapeHtml(c.name||'')}</b><span class="muted">${escapeHtml(c.phone||'')}${s.plan?` · ${escapeHtml(s.plan)}`:''}</span></div></div>
    <div class="fzt-cell fzt-2l"><b>${fmtDateHuman(f.startDate)} → ${fmtDateHuman(f.endDate)}</b><span class="muted">${freezeDays(f)} ${zh?'天':(freezeDays(f)===1?'day':'days')} · ${zh?'合约到期':'contract ends'} ${fmtDateHuman(s.expiryDate)}</span></div>
    <div class="fzt-cell">${pill}</div>
    <div class="fzt-cell">${freezeCarrierSwitchHtml(key, f)}</div>
    <div class="fzt-cell fzt-copy">
      <button type="button" class="fzt-code" data-fz-copy="${escapeHtml(text)}" title="${escapeHtml(text)} — ${zh?'点击复制':'click to copy'}"><code>${escapeHtml(text)}</code><span class="fzt-copy-ic">${copyIc}</span></button>
      ${freezeDobFixHtml(c)}
    </div>
    <div class="fzt-cell fzt-act">
      <button class="btn btn-sm btn-ghost" data-fz-print="${key}"><span class="ff-ic">${remSvg('print')}</span> ${zh?'打印':'Print'}</button>
      ${editBtn}${endBtn}
    </div>
  </div>`;
}
function fzListHtml(){
  const zh = LANG==='zh', all = freezeListAll(), fold = fzFoldState();
  const shown = all.filter(x=> fzMatchesQuery(x, fzList.q) && (fzList.filter!=='pending' || !freezeCarrierDone(x.f)));
  const groups = [['now', zh?'暂停中':'Frozen now'], ['upcoming', zh?'即将开始':'Starting soon'], ['ended', zh?'最近结束（30天内）':'Ended (last 30 days)']]
    .filter(([st])=> fzList.filter==='all' || fzList.filter==='pending' || fzList.filter===st);
  let html = '';
  groups.forEach(([st, title])=>{
    const items = shown.filter(x=> x.state===st).sort((a,b)=> st==='ended' ? b.f.endDate.localeCompare(a.f.endDate) : (st==='now' ? a.f.endDate.localeCompare(b.f.endDate) : a.f.startDate.localeCompare(b.f.startDate)));
    if(!items.length) return;
    const folded = !!fold[st] && !fzList.q.trim(); // a search always opens the sections
    html += `<div class="fzl-group fzt-group fzt-g-${st}${folded?' folded':''}">
      <button type="button" class="fzl-group-h" data-fz-fold="${st}"><span class="fzl-caret">▾</span><span class="fzt-dot"></span>${title}<span class="n">${items.length}</span></button>
      <div class="fzl-rows">${items.map(fzRowHtml).join('')}</div></div>`;
  });
  if(html){
    const head = `<div class="fzt-head"><div>${zh?'客户':'Customer'}</div><div>${zh?'暂停日期':'Freeze dates'}</div><div>${zh?'状态':'Status'}</div><div>${zh?'通信社':'Carrier'}</div><div>${zh?'复制文字':'Copy text'}</div><div class="fzt-act">${zh?'操作':'Actions'}</div></div>`;
    return `<div class="fzt-card">${head}${html}</div>`;
  }
  if(fzList.q.trim()) return `<div class="fzl-empty">${zh?`没有找到「${escapeHtml(fzList.q)}」的暂停记录`:`No frozen SIM matches "${escapeHtml(fzList.q)}"`}
    <button class="btn btn-primary btn-sm" data-fz-new-q="1">＋ ${zh?`为「${escapeHtml(fzList.q)}」暂停 SIM`:`Freeze a SIM for "${escapeHtml(fzList.q)}"`}</button></div>`;
  return `<div class="fzl-empty">${zh?'目前没有暂停的 SIM':'No frozen SIMs right now'}<button class="btn btn-primary btn-sm" data-fz-new-q="">＋ ${zh?'暂停 SIM':'Freeze a SIM'}</button></div>`;
}
function renderFreezeList(){
  const box = document.getElementById('fzListBox'); if(!box) return;
  const zh = LANG==='zh', all = freezeListAll();
  const cnt = st=> all.filter(x=> x.state===st).length;
  const pending = all.filter(x=> x.state!=='ended' && !freezeCarrierDone(x.f)).length;
  document.getElementById('fzStats').innerHTML = [['all', zh?'全部':'All', all.length], ['pending', zh?'通信社未完成':'Not finished', pending], ['now', zh?'暂停中':'Frozen now', cnt('now')], ['upcoming', zh?'即将开始':'Starting soon', cnt('upcoming')], ['ended', zh?'最近结束':'Ended (30 days)', cnt('ended')]]
    .map(([k, l, n])=> `<button type="button" class="fzl-stat fzl-stat-${k}${fzList.filter===k?' on':''}" data-fz-filter="${k}"><span class="v">${n}</span><span class="l">${l}</span></button>`).join('');
  box.innerHTML = fzListHtml();
  const body = document.getElementById('freezePageBody');
  body.querySelectorAll('[data-fz-filter]').forEach(b=> b.onclick = ()=>{ fzList.filter = b.getAttribute('data-fz-filter'); renderFreezeList(); });
  box.querySelectorAll('[data-fz-fold]').forEach(b=> b.onclick = ()=>{
    const st = b.getAttribute('data-fz-fold'), g = b.closest('.fzl-group'); const now = !g.classList.contains('folded');
    g.classList.toggle('folded', now); fzSetFold(st, now); });
  box.querySelectorAll('[data-open-customer]').forEach(el=> el.onclick = ()=> openCustomerDetail(el.getAttribute('data-open-customer')));
  box.querySelectorAll('[data-fz-new-q]').forEach(b=> b.onclick = ()=> openFreezeNewModal(b.getAttribute('data-fz-new-q') ? fzList.q : ''));
  wireFreezeButtons(box, renderFreezeList);
}
function renderFreezePage(){
  const zh = LANG==='zh';
  const body = document.getElementById('freezePageBody');
  body.innerHTML = `
    <div class="fzl-top">
      <div class="fzl-stats" id="fzStats"></div>
      <div class="fzl-tools">
        <div class="fzl-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
          <input type="search" id="fzListSearch" placeholder="${zh?'搜索已暂停：姓名、电话、日期':'Search frozen SIMs: name, phone, date'}" value="${escapeHtml(fzList.q)}" autocomplete="off"></div>
        <button class="btn btn-primary" id="fzNewBtn">＋ ${zh?'暂停 SIM':'Freeze a SIM'}</button>
      </div>
    </div>
    <div class="section-desc fzl-rule">${zh?`仅限后付卡 · 每个合约最多 ${MAX_FREEZE_DAYS} 天 · 在最短使用期内暂停，到期日顺延暂停的天数`:`Postpaid only · max ${MAX_FREEZE_DAYS} days per contract · a freeze inside the minimum period moves the contract end back by the frozen days`}</div>
    <div class="fz-list" id="fzListBox"></div>`;
  const ls = document.getElementById('fzListSearch');
  ls.addEventListener('input', ()=>{ fzList.q = ls.value; renderFreezeList(); });
  document.getElementById('fzNewBtn').onclick = ()=> openFreezeNewModal('');
  renderFreezeList();
}
/* "Freeze a SIM" pop-up: search → pick → dates (length + 60-day check) → save → copy / print */
function openFreezeNewModal(prefill){
  const zh = LANG==='zh';
  fzReset(); fzTab.q = prefill || '';
  let ov = document.getElementById('fzNewOverlay');
  if(!ov){ ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'fzNewOverlay'; document.body.appendChild(ov); }
  ov.innerHTML = `<div class="modal" style="max-width:560px;">
    <div class="modal-head"><div class="modal-title">${uiIcon('freeze')} ${zh?'暂停 SIM':'Freeze a SIM'}</div><button class="modal-close" data-fzn-close>✕</button></div>
    <div class="modal-body fz-new">
      <div class="section-desc">${zh?`仅限后付卡 · 每个合约最多 ${MAX_FREEZE_DAYS} 天`:`Postpaid only · max ${MAX_FREEZE_DAYS} days per contract`}</div>
      <input type="search" id="fzSearch" class="fz-search" placeholder="${zh?'搜索姓名或电话号码':'Search name or phone number'}" value="${escapeHtml(fzTab.q)}" autocomplete="off">
      <div id="fzResults" class="fz-results"></div>
      <div id="fzPick"></div>
    </div>
  </div>`;
  const close = ()=>{ ov.classList.remove('show'); fzReset(); };
  ov.querySelectorAll('[data-fzn-close]').forEach(b=> b.onclick = close);
  ov.onclick = e=>{ if(e.target===ov) close(); };
  const redraw = ()=>{ ov.querySelector('#fzResults').innerHTML = fzTab.done ? '' : fzResultsHtml(); ov.querySelector('#fzPick').innerHTML = fzPickHtml(); wire(); fzUpdatePreview(); };
  const wire = ()=>{
    ov.querySelectorAll('[data-open-customer]').forEach(el=> el.onclick = ()=>{ close(); openCustomerDetail(el.getAttribute('data-open-customer')); });
    wireFreezeButtons(ov, ()=>{ redraw(); renderFreezeList(); });
    ov.querySelectorAll('#fzResults [data-fz-pick]').forEach(b=> b.onclick = ()=>{
      fzTab.custId = b.getAttribute('data-fz-pick'); fzTab.start = todayISO(); fzTab.end = ''; fzTab.dob = ''; fzTab.done = null;
      const c = getCustomer(fzTab.custId); fzTab.q = (c && c.name) || fzTab.q;
      ov.querySelector('#fzSearch').value = fzTab.q;
      redraw();
      const e = ov.querySelector('#fzEnd'); if(e) e.focus();
    });
    ['fzStart','fzEnd','fzDob'].forEach(id=>{ const el = ov.querySelector('#'+id); if(!el) return;
      el.oninput = el.onchange = ()=>{ fzTab[{fzStart:'start', fzEnd:'end', fzDob:'dob'}[id]] = el.value; fzUpdatePreview(); }; });
    const save = ov.querySelector('#fzSave');
    if(save) save.onclick = ()=>{
      const needDob = !isIsoDate((getCustomer(fzTab.custId)||{}).dob), raw = String(fzTab.dob||'').trim();
      const dob = needDob && raw ? freezeParseDob(raw) : '';
      if(needDob && raw && !dob){ toast(zh?'生日格式不对：6位数字 YYMMDD':'Birthday: type 6 digits YYMMDD'); fzUpdatePreview(); return; }
      const res = applyFreeze(fzTab.custId, fzTab.start, fzTab.end, {dob});
      if(!res.ok){ toast(res.error); fzUpdatePreview(); return; }
      fzTab.done = {custId: fzTab.custId, freeze: res.freeze};
      copyTextToClipboard(freezeCopyText(getCustomer(fzTab.custId), res.freeze), zh ? '已暂停，文字已复制' : 'Frozen — text copied');
      redraw(); renderFreezeList(); renderNav();
    };
    const back = ov.querySelector('#fzBack'), another = ov.querySelector('#fzAnother');
    [back, another].forEach(b=>{ if(b) b.onclick = ()=>{ fzReset(); ov.querySelector('#fzSearch').value = ''; redraw(); ov.querySelector('#fzSearch').focus(); }; });
    const cancel = ov.querySelector('#fzCancel'); if(cancel) cancel.onclick = close;
  };
  const search = ov.querySelector('#fzSearch');
  search.addEventListener('input', ()=>{
    fzTab.q = search.value;
    // typing a different name (or clearing the box) drops the customer that was picked
    if(fzTab.done || fzTab.custId){ fzTab.custId = null; fzTab.start = ''; fzTab.end = ''; fzTab.dob = ''; fzTab.done = null; }
    redraw();
  });
  redraw();
  ov.classList.add('show');
  setTimeout(()=> search.focus(), 40);
}

/* ---------------- ORDERS PAGE ---------------- */
/* renderOrders() removed 2026-11-11 with the Orders page (see renderPage). */

/* ---------------- REPORTS ---------------- */
let repSelectedMonth = null; // null = all time
let reportView = 'monthly';
let repSelectedDay = null;
/* ---------------- Report plan filter (daily + monthly + export) ----------------
   Count all plans, or e.g. everything without recharges, or only the 3-month plans. */
const REP_PLAN_KEY = 'himobile_rep_plan';
let repPlanFilter = (()=>{ try{ return localStorage.getItem(REP_PLAN_KEY) || 'all'; }catch(e){ return 'all'; } })();
function repPlanOptions(){
  const zh = LANG==='zh';
  return [
    ['all',  zh?'全部套餐':'All plans'],
    ['norc', zh?'不含充值':'Without recharge'],
    ['rc',   zh?'仅充值':'Recharge only'],
    ['m3',   zh?'仅3个月（含번호이동）':'3 months only (incl. 번호이동)'],
    ['ext',  zh?'仅번호이동（携号转网）':'번호이동 (number port) only'],
    ['m2',   zh?'仅2个月（含번호이동）':'2 months only (incl. 번호이동)'],
    ['m1',   zh?'仅1个月（含번호이동，不含充值）':'1 month only (incl. 번호이동, no recharge)'],
    ['m0',   zh?'仅15天':'15 days only'],
    ['pre',  zh?'仅先付':'Prepaid only'],
    ['post', zh?'仅后付':'Postpaid only'],
  ];
}
/* does plan s count under the chosen report filter? */
function repPlanMatch(s, f){
  f = f || repPlanFilter;
  if(f==='all') return true;
  if(f==='post') return s.type==='postpaid';
  if(f==='pre') return s.type==='prepaid';
  const l = s.type==='prepaid' ? planLengthLabel(s) : null, k = l ? l[0] : '';
  if(f==='norc') return k!=='rc';
  const len = k==='ext' ? 'm'+Math.round(Number(s.durationDays)/30) : k;   // a 번호이동 also counts under its length
  if(f==='m3' || f==='m2' || f==='m1') return len===f;
  return k===f;   // rc, ext, m0
}
function repPlanFilterLabel(){ const o = repPlanOptions().find(x=>x[0]===repPlanFilter); return o ? o[1] : ''; }
/* Always the catalog/estimated figure, regardless of whether a real settlement exists yet —
   netProfitFor() deliberately prefers the real figure once reconciled, which is right for
   "current best-known income" but wrong for a card that specifically means "expected". */
function expectedIncomeFor(s){
  if(!s || s.type!=='postpaid') return 0;
  return Math.max(0, (Number(s.expectedProfit)||0) - discountTotalFor(s) - (Number(s.usimFee)||0));
}
function renderReports(){
  const tabs = [{key:'monthly', label:'rep.view.monthly'}, {key:'daily', label:'rep.view.daily'}, {key:'closing', label:'rep.view.closing'}];
  document.getElementById('reportViewTabs').innerHTML = tabs.map(tb=>`<button class="rem-tab ${reportView===tb.key?'on':''}" data-reportview="${tb.key}">${t(tb.label)}</button>`).join('');
  // Closing (the old "Daily closing" page) has its own date bar and export, so the report
  // pickers are hidden there
  const closing = reportView==='closing';
  document.querySelector('#page-reports .rep-tools').style.display = closing ? 'none' : '';
  document.getElementById('page-daily').style.display = closing ? '' : 'none';
  document.getElementById('pageSub').textContent = closing ? t('sub.daily') : t('sub.reports');
  if(closing){
    document.querySelectorAll('[data-reportview]').forEach(b=> b.addEventListener('click', ()=>{ reportView=b.dataset.reportview; renderReports(); }));
    document.getElementById('repMonthlyView').style.display = 'none';
    document.getElementById('repDailyView').style.display = 'none';
    renderDailyClosing();
    return;
  }
  // the toolbar shows the picker for the current view; export is per month
  document.getElementById('repMonthSelect').style.display = reportView==='monthly' ? '' : 'none';
  document.getElementById('btnExportReport').style.display = '';
  document.getElementById('repDaySelect').style.display = reportView==='daily' ? '' : 'none';
  document.querySelectorAll('[data-reportview]').forEach(b=> b.addEventListener('click', ()=>{ reportView=b.dataset.reportview; renderReports(); }));
  document.getElementById('repMonthlyView').style.display = reportView==='monthly' ? '' : 'none';
  document.getElementById('repDailyView').style.display = reportView==='daily' ? '' : 'none';
  const pf = document.getElementById('repPlanFilter');
  if(!repPlanOptions().some(o=>o[0]===repPlanFilter)) repPlanFilter = 'all';
  pf.innerHTML = repPlanOptions().map(([v,l])=>`<option value="${v}">${escapeHtml(l)}</option>`).join('');
  pf.value = repPlanFilter; pf.classList.toggle('is-filtered', repPlanFilter!=='all');
  pf.title = LANG==='zh' ? '报表统计哪些套餐' : 'Which plans the report counts';
  if(reportView==='monthly') renderMonthlyReport(); else renderDailyReport();
}
function renderMonthlyReport(){
  const allSvcs = DB.services.filter(s=>isSubscriptionType(s.type) && repPlanMatch(s));
  const now = new Date();
  const curMonthStr = localMonthKey(0);

  const monthsWithData = [...new Set(allSvcs.map(s=>(s.activationDate||'').slice(0,7)).filter(Boolean))].sort().reverse();
  if(repSelectedMonth===null){
    repSelectedMonth = monthsWithData.includes(curMonthStr) ? curMonthStr : (monthsWithData[0] || 'all');
  }
  const monthSel = document.getElementById('repMonthSelect');
  monthSel.innerHTML = `<option value="all">${t('rep.allTime')}</option>` + monthsWithData.map(m=>`<option value="${m}">${fmtMonthLabel(m)}</option>`).join('');
  monthSel.value = repSelectedMonth;

  const isAllTime = repSelectedMonth==='all';
  const svcs = isAllTime ? allSvcs : allSvcs.filter(s=>(s.activationDate||'').slice(0,7)===repSelectedMonth);
  const prepaidSvcs = svcs.filter(s=>s.type==='prepaid');
  const postpaidSvcs = svcs.filter(s=>s.type==='postpaid');

  const prepaidIncome = prepaidSvcs.reduce((a,s)=>a+(Number(s.sellingPrice)||0),0);
  const postpaidExpected = postpaidSvcs.reduce((a,s)=>a+expectedIncomeFor(s),0);
  const reconciled = postpaidSvcs.filter(s=>s.actualProfit);
  const postpaidActual = reconciled.reduce((a,s)=>a+netProfitFor(s),0);
  const accumulated = prepaidIncome + postpaidSvcs.reduce((a,s)=>a+netProfitFor(s),0);
  // compare with the month before (for the current month: the same days of last month)
  const prev = isAllTime ? null : (()=>{
    const [y,m] = repSelectedMonth.split('-').map(Number);
    const pm = new Date(y, m-2, 1), pk = pm.getFullYear()+'-'+pad2(pm.getMonth()+1);
    const pDays = new Date(pm.getFullYear(), pm.getMonth()+1, 0).getDate();
    const cut = repSelectedMonth===curMonthStr ? pk+'-'+pad2(Math.min(Number(todayISO().slice(8,10)), pDays)) : pk+'-31';
    const ps = allSvcs.filter(s=>(s.activationDate||'').slice(0,7)===pk && s.activationDate<=cut);
    const pPre = ps.filter(s=>s.type==='prepaid'), pPost = ps.filter(s=>s.type==='postpaid');
    return {label: repSelectedMonth===curMonthStr ? (LANG==='zh'?'较上月同期':'vs same days last month') : (LANG==='zh'?'较上月':'vs '+fmtMonthLabel(pk)),
      pre: pPre.reduce((a,s)=>a+(Number(s.sellingPrice)||0),0), postExp: pPost.reduce((a,s)=>a+expectedIncomeFor(s),0),
      acc: pPre.reduce((a,s)=>a+(Number(s.sellingPrice)||0),0) + pPost.reduce((a,s)=>a+netProfitFor(s),0), n: new Set(ps.map(s=>s.customerId)).size};
  })();
  const dl = (cur, old)=>{ if(!prev) return ''; const d = computeDelta(cur, old); if(d.na || d.isNew) return ''; return `<span class="rep-delta ${d.up?'up':'down'}">${d.up?'↑':'↓'} ${d.pct}% <span>${prev.label}</span></span>`; };
  document.getElementById('repIncomeCards').innerHTML = [
    {label:t('rep.prepaidIncome'), value:fmtWon(prepaidIncome), sub:`${prepaidSvcs.length} ${t('rep.transactionCount')}`, delta:dl(prepaidIncome, prev&&prev.pre)},
    {label:t('rep.postpaidExpected'), value:fmtWon(postpaidExpected), sub:`${postpaidSvcs.length} ${t('rep.transactionCount')}`, delta:dl(postpaidExpected, prev&&prev.postExp)},
    {label:t('rep.postpaidActual'), value:reconciled.length?fmtWon(postpaidActual):t('stat.notReconciled'), sub:`${reconciled.length}/${postpaidSvcs.length} ${t('stat.reconciledCount')}`},
    {label:t('rep.accumulated'), value:fmtWon(accumulated), sub:isAllTime?t('rep.allTime'):fmtMonthLabel(repSelectedMonth), delta:dl(accumulated, prev&&prev.acc), highlight:true},
  ].map(s=>`<div class="card stat-card${s.highlight?' rep-hl':''}">
      <div class="stat-label">${s.label}</div>
      <div class="stat-value${/\d/.test(String(s.value))?'':' stat-value-text'}">${s.value}</div>
      <div class="stat-delta">${s.sub}</div>${s.delta||''}
    </div>`).join('');

  const newCustomerIds = new Set(svcs.map(s=>s.customerId));
  // partition by each customer's CURRENT type (not service count) so this sub-label always
  // sums exactly to the total above it — same fix as Dashboard's "New this month" breakdown:
  // a customer with both a prepaid and postpaid transaction in the same month would
  // otherwise get counted in both halves, making "2 Prepaid · 1 Postpaid" add up to 3 when
  // the actual total was 2 unique customers
  const newThisMonthPrepaidCount = DB.customers.filter(c=> newCustomerIds.has(c.id) && (c.subType||'prepaid')==='prepaid').length;
  const newThisMonthPostpaidCount = DB.customers.filter(c=> newCustomerIds.has(c.id) && c.subType==='postpaid').length;
  // sales by staff member (the customer's "Handled by")
  const staff = {};
  svcs.forEach(s=>{
    const c = getCustomer(s.customerId); const k = (c && c.handlerName) || '';
    staff[k] = staff[k] || {n:0, sum:0};
    staff[k].n++; staff[k].sum += s.type==='prepaid' ? (Number(s.sellingPrice)||0) : netProfitFor(s);
  });
  const staffRows = Object.entries(staff).sort((a,b)=> b[1].sum-a[1].sum || b[1].n-a[1].n);
  const staffMax = Math.max(1, ...staffRows.map(r=>r[1].sum));
  document.getElementById('repSecondaryStats').innerHTML = `
    <div class="card stat-card">
      <div class="stat-label">${t('stat.newThisMonth')}</div><div class="stat-value">${newCustomerIds.size}</div>
      <div class="stat-delta">${newThisMonthPrepaidCount} ${t('rep.nowPrepaid')} · ${newThisMonthPostpaidCount} ${t('rep.nowPostpaid')}</div>
      ${prev ? dl(newCustomerIds.size, prev.n) : ''}
    </div>
    <div class="card rep-staff">
      <div class="section-title">${LANG==='zh'?'按办理人统计':'Sales by staff'}</div>
      <div class="section-desc">${LANG==='zh'?'按客户的「办理人」统计该期间的业务数与收入':'Plans sold and income in this period, by the customer\'s "Handled by"'}</div>
      ${staffRows.length ? staffRows.map(([k,v])=>`<div class="rep-staff-row">
        <span class="rep-staff-av">${escapeHtml((k||'?').slice(0,1).toUpperCase())}</span>
        <div class="rep-staff-main"><div class="rep-staff-top"><b>${escapeHtml(k || (LANG==='zh'?'未填写':'Not set'))}</b><span>${v.n} ${LANG==='zh'?'笔':(v.n===1?'plan':'plans')}</span><b class="rep-staff-sum">${fmtWon(v.sum)}</b></div>
          <div class="rep-bar"><i style="width:${Math.round(v.sum/staffMax*100)}%"></i></div></div>
      </div>`).join('') : `<div class="muted" style="padding:10px 0;">${LANG==='zh'?'该期间没有记录':'Nothing in this period'}</div>`}
    </div>`;
  document.getElementById('repMonthlyPaymentBreakdown').innerHTML = paymentBreakdownHtml(prepaidSvcs,
    LANG==='zh'?'该月份没有先付记录':'No prepaid signups in this period');

  const typeMap = {};
  svcs.forEach(s=>{ const k=t('type.'+s.type); typeMap[k]=typeMap[k]||{rev:0}; typeMap[k].rev+=netProfitFor(s); });
  renderMoneyBars('repByType', typeMap);

  const planMap = {};
  svcs.forEach(s=>{ const k=(s.carrier||'')+' · '+(s.plan||''); planMap[k]=(planMap[k]||0)+1; });
  const topPlans = Object.entries(planMap).sort((a,b)=>b[1]-a[1]).slice(0,5);
  renderBarChart('repPlans', topPlans);

  const byMonth = {};
  allSvcs.forEach(s=>{
    const m=(s.activationDate||'').slice(0,7); if(!m) return;
    byMonth[m]=byMonth[m]||{prepaidN:0,prepaidIncome:0,postpaidN:0,postpaidExpected:0,postpaidActual:0,postpaidReconciled:0};
    if(s.type==='prepaid'){ byMonth[m].prepaidN++; byMonth[m].prepaidIncome+=Number(s.sellingPrice)||0; }
    else if(s.type==='postpaid'){
      byMonth[m].postpaidN++;
      byMonth[m].postpaidExpected+=expectedIncomeFor(s);
      if(s.actualProfit){ byMonth[m].postpaidActual+=netProfitFor(s); byMonth[m].postpaidReconciled++; }
    }
  });
  const months = Object.keys(byMonth).sort().reverse();
  const chartMax = Math.max(1, ...months.map(m=>byMonth[m].prepaidIncome + (byMonth[m].postpaidReconciled===byMonth[m].postpaidN ? byMonth[m].postpaidActual : byMonth[m].postpaidExpected)));
  // stacked columns, oldest → newest, last 12 months with activity; proper "Oct 26" labels
  // (the old row chart stripped the month and showed only the year on every row)
  const last12 = []; for(let i=11;i>=0;i--) last12.push(localMonthKey(-i)); // consecutive months, so gaps show as gaps
  const emptyMonth = {prepaidN:0,prepaidIncome:0,postpaidN:0,postpaidExpected:0,postpaidActual:0,postpaidReconciled:0};
  renderColumnChart('repMonthlyChart', last12.map(m=>{
    const d = byMonth[m] || emptyMonth;
    const postpaidVal = d.postpaidReconciled===d.postpaidN && d.postpaidN ? d.postpaidActual : d.postpaidExpected;
    return {label: shortMonthLabel(m), total: d.prepaidIncome + postpaidVal, current: m===repSelectedMonth,
      segments:[{v:d.prepaidIncome, color:'var(--orange)', name:t('opt.prepaidShort')}, {v:postpaidVal, color:'var(--blue)', name:t('opt.postpaidShort')}]};
  }), {legend:[{name:t('opt.prepaidShort'), color:'var(--orange)'}, {name:t('opt.postpaidShort'), color:'var(--blue)'}]});

  // running cumulative total — computed chronologically (oldest first) regardless of the
  // table's newest-first display order, so each month's figure genuinely represents
  // "everything earned up to and including this month"
  const monthsChrono = [...months].reverse();
  let cumulative = 0;
  const cumulativeByMonth = {};
  monthsChrono.forEach(m=>{
    const d = byMonth[m];
    const postpaidVal = d.postpaidReconciled===d.postpaidN && d.postpaidN ? d.postpaidActual : d.postpaidExpected;
    cumulative += d.prepaidIncome + postpaidVal;
    cumulativeByMonth[m] = cumulative;
  });

  document.getElementById('repMonthlyBody').innerHTML = months.length ? months.map(m=>{
    const d = byMonth[m];
    const postpaidVal = d.postpaidReconciled===d.postpaidN && d.postpaidN ? d.postpaidActual : d.postpaidExpected;
    return `<tr class="row-click" data-month-row="${m}">
      <td>${fmtMonthLabel(m)}</td>
      <td>${d.prepaidN}</td>
      <td>${fmtWon(d.prepaidIncome)}</td>
      <td>${d.postpaidN}</td>
      <td>${fmtWon(d.postpaidExpected)}</td>
      <td>${d.postpaidReconciled ? `${fmtWon(d.postpaidActual)} <span class="muted" style="font-size:11px;">(${d.postpaidReconciled}/${d.postpaidN})</span>` : `<span class="muted">${t('stat.notReconciled')}</span>`}</td>
      <td style="font-weight:700;">${fmtWon(d.prepaidIncome + postpaidVal)}</td>
      <td style="font-weight:700;color:var(--blue);">${fmtWon(cumulativeByMonth[m])}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="8">${emptyState()}</td></tr>`;
  document.querySelectorAll('[data-month-row]').forEach(el=>{
    el.addEventListener('click', ()=>{ repSelectedMonth = el.getAttribute('data-month-row'); renderReports(); window.scrollTo({top:0,behavior:'smooth'}); });
  });
}
function renderDailyReport(){
  const allSvcs = DB.services.filter(s=>isSubscriptionType(s.type) && isIsoDate(s.activationDate) && repPlanMatch(s));
  const daySel = document.getElementById('repDaySelect');
  if(!repSelectedDay) repSelectedDay = todayISO();
  daySel.value = repSelectedDay;

  const byDay = {};
  allSvcs.forEach(s=>{
    const d = s.activationDate;
    byDay[d]=byDay[d]||{prepaidN:0,prepaidIncome:0,postpaidN:0,postpaidExpected:0};
    if(s.type==='prepaid'){ byDay[d].prepaidN++; byDay[d].prepaidIncome+=Number(s.sellingPrice)||0; }
    else if(s.type==='postpaid'){ byDay[d].postpaidN++; byDay[d].postpaidExpected+=expectedIncomeFor(s); }
  });

  const sel = byDay[repSelectedDay] || {prepaidN:0,prepaidIncome:0,postpaidN:0,postpaidExpected:0};
  document.getElementById('repDailyCards').innerHTML = [
    {label:t('rep.daily.prepaidCustomers'), value:sel.prepaidN},
    {label:t('rep.prepaidIncome'), value:fmtWon(sel.prepaidIncome)},
    {label:t('rep.daily.postpaidCustomers'), value:sel.postpaidN},
    {label:t('rep.postpaidExpected'), value:fmtWon(sel.postpaidExpected)},
  ].map(s=>`<div class="card stat-card"><div class="stat-label">${s.label}</div><div class="stat-value">${s.value}</div></div>`).join('');

  // per-customer breakdown for the selected day — exactly who signed up and for how much,
  // not just an aggregate count, split by type so it's immediately clear which is which
  const dayPrepaid = allSvcs.filter(s=>s.type==='prepaid' && s.activationDate===repSelectedDay)
    .sort((a,b)=> (Number(b.sellingPrice)||0)-(Number(a.sellingPrice)||0));
  const dayPostpaid = allSvcs.filter(s=>s.type==='postpaid' && s.activationDate===repSelectedDay)
    .sort((a,b)=> expectedIncomeFor(b)-expectedIncomeFor(a));

  // which plan each sale was: prepaid → Recharge / 1-3 months / 번호이동, postpaid → plan name
  const planTagOf = s=>{
    if(s.type==='prepaid'){ const l = planLengthLabel(s); return l ? `<span class="plan-tag ${l[0]}">${escapeHtml(l[1])}</span>` : (s.plan ? `<span class="plan-tag">${escapeHtml(s.plan)}</span>` : ''); }
    return s.plan ? `<span class="plan-tag post">${escapeHtml(s.plan)}</span>` : '';
  };
  const planKeyOf = s=>{ if(s.type==='prepaid'){ const l = planLengthLabel(s); return l ? l[0]+'|'+l[1] : '|'+(s.plan||'—'); } return 'post|'+(s.plan||'—'); };
  // a one-line count per plan above each list, e.g. "Recharge 1 month ×3 · 3 months ×2"
  const planSummaryHtml = list=>{
    if(!list.length) return '';
    const m = new Map(); list.forEach(s=>{ const k = planKeyOf(s); m.set(k, (m.get(k)||0)+1); });
    return `<div class="rep-plan-sum">${[...m.entries()].sort((a,b)=>b[1]-a[1]).map(([k,n])=>{ const [cls,txt] = k.split('|'); return `<span class="plan-tag ${cls}">${escapeHtml(txt)} <b>×${n}</b></span>`; }).join('')}</div>`;
  };
  const custListHtml = (list, priceFn) => list.length ? planSummaryHtml(list) + list.map(s=>{
    const c = getCustomer(s.customerId);
    return `<div class="row-click rep-day-row" data-open-customer="${s.customerId}">
      <div class="rep-day-who"><span class="avatar" style="width:26px;height:26px;font-size:11px;">${initials(c?c.name:'?')}</span><span class="rep-day-name">${c?escapeHtml(c.name):'—'}</span>${planTagOf(s)}</div>
      <b>${fmtWon(priceFn(s))}</b>
    </div>`;
  }).join('') : `<div class="muted" style="padding:10px 4px;">${LANG==='zh'?'当天没有记录':'No signups this day'}</div>`;

  document.getElementById('repDailyPrepaidList').innerHTML = custListHtml(dayPrepaid, s=>Number(s.sellingPrice)||0);
  document.getElementById('repDailyPostpaidList').innerHTML = custListHtml(dayPostpaid, s=>expectedIncomeFor(s));
  document.querySelectorAll('#repDailyPrepaidList [data-open-customer], #repDailyPostpaidList [data-open-customer]').forEach(el=>{
    el.addEventListener('click', ()=> openCustomerDetail(el.getAttribute('data-open-customer')));
  });

  // Payment method breakdown for the day — prepaid only, since postpaid doesn't carry a
  // payment method at all (it's a monthly contract billed by the carrier, not a one-time
  // payment collected in-store the way prepaid is).
  document.getElementById('repDailyPaymentBreakdown').innerHTML = paymentBreakdownHtml(dayPrepaid);

  const days = Object.keys(byDay).sort().reverse().slice(0,30);
  document.getElementById('repDailyBody').innerHTML = days.length ? days.map(d=>{
    const v = byDay[d];
    return `<tr class="row-click" data-day-row="${d}">
      <td class="nowrap">${fmtDate(d)}</td><td>${v.prepaidN}</td><td>${fmtWon(v.prepaidIncome)}</td>
      <td>${v.postpaidN}</td><td>${fmtWon(v.postpaidExpected)}</td>
      <td style="font-weight:700;">${fmtWon(v.prepaidIncome+v.postpaidExpected)}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="6">${emptyState()}</td></tr>`;
  document.querySelectorAll('[data-day-row]').forEach(el=>{
    el.addEventListener('click', ()=>{ repSelectedDay = el.getAttribute('data-day-row'); renderReports(); window.scrollTo({top:0,behavior:'smooth'}); });
  });
}
function fmtMonthLabel(m){
  if(!m || m==='all') return t('rep.allTime');
  const [y,mo] = m.split('-');
  return LANG==='zh' ? `${y}年${Number(mo)}月` : new Date(Number(y),Number(mo)-1,1).toLocaleDateString('en-US',{year:'numeric',month:'long'});
}
document.getElementById('repMonthSelect').addEventListener('change', e=>{ repSelectedMonth = e.target.value; renderReports(); });
document.getElementById('repDaySelect').addEventListener('change', e=>{ repSelectedDay = e.target.value; renderReports(); });
document.getElementById('repPlanFilter').addEventListener('change', e=>{ repPlanFilter = e.target.value; try{ localStorage.setItem(REP_PLAN_KEY, repPlanFilter); }catch(_){} renderReports(); });
function renderMoneyBars(elId, map){
  const entries = Object.entries(map).sort((a,b)=>b[1].rev-a[1].rev);
  const max = Math.max(1, ...entries.map(([,v])=>Math.abs(v.rev)));
  document.getElementById(elId).innerHTML = entries.length ? entries.map(([k,v])=>`
    <div class="bar-row">
      <div class="bar-label">${escapeHtml(k)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${(Math.abs(v.rev)/max*100)}%;${v.rev<0?'background:var(--red);':''}"></div></div>
      <div class="bar-val">${fmtWon(v.rev)}</div>
    </div>`).join('') : `<div class="muted">—</div>`;
}

/* ---------------- IMPORT / EXPORT ---------------- */
function renderIO(){
  // months that have any plan, newest first (a plain list — the browser's month box looked broken)
  const mSel = document.getElementById('bulkClearPaymentMonth');
  const months = [...new Set(DB.services.map(s=>String(s.activationDate||'').slice(0,7)).concat(DB.customers.map(c=>String(c.createdAt||'').slice(0,7))).filter(m=>/^\d{4}-\d{2}$/.test(m)))].sort().reverse();
  const keep = mSel.value;
  mSel.innerHTML = `<option value="">${LANG==='zh'?'选择月份…':'Choose a month…'}</option>` + months.map(m=>`<option value="${m}">${fmtMonthLabel(m)}</option>`).join('');
  if(months.includes(keep)) mSel.value = keep;
  document.getElementById('ioDangerTitle').textContent = LANG==='zh' ? '危险操作' : 'Danger zone';
  document.getElementById('ioDangerDesc').textContent = LANG==='zh' ? '以下操作会一次修改大量客户资料，请先导出备份。' : 'These change many customers at once. Export a backup first.';
  document.getElementById('syncServerUrl').value = getServerUrl();
  document.getElementById('syncApiKey').value = getApiKey();
  document.getElementById('syncEnabledCheckbox').checked = isSyncEnabled();
  updateSyncStatusUI();
  // data issues
  const issues = [];
  DB.customers.forEach(c=>{
    const problems = [];
    if(!c.phone) problems.push(t('issue.noContact'));
    if(!c.idExpiry) problems.push(t('issue.noIdExpiry'));
    if(!c.idNumber) problems.push(t('issue.noIdNumber'));
    const svcs = customerServices(c.id);
    if(!svcs.length) problems.push(t('issue.noActiveService'));
    const unpaid = svcs.some(s=>(s.sellingPrice||0) > (s.received||0));
    if(unpaid) problems.push(t('issue.unpaid'));
    if(problems.length) issues.push({c,problems});
  });
  document.getElementById('dataIssuesList').innerHTML = issues.length ? `<div class="tbl-wrap"><table><thead><tr><th data-i18n="col.customer">${t('col.customer')}</th><th>${LANG==='zh'?'问题':'Issues'}</th><th></th></tr></thead><tbody>${
    issues.map(({c,problems})=>`<tr><td class="name-cell" title="${escapeHtml(c.name)}"><span class="avatar">${initials(c.name)}</span><span class="name-text">${escapeHtml(c.name)}</span></td><td>${problems.map(p=>`<span class="pill pill-red" style="margin-right:4px;">${p}</span>`).join('')}</td><td><button class="btn btn-sm btn-ghost" data-open-customer="${c.id}">${t('btn.view')}</button></td></tr>`).join('')
  }</tbody></table></div>` : `<div class="empty-state">${t('io.issues.none')}</div>`;
  collapseRows(document.getElementById('dataIssuesList'), 'tbody tr', 5, 'dataIssues');
  bindRowOpens();
  renderPlanCheck();
}

/* ============================================================
   PLAN & DATE CHECK — read-only report of customers whose plan length, dates and price
   disagree (e.g. a "3个月" / ₩55,000 plan stored as 30 days, ending one month after it
   started). It never changes anything by itself: each row has explicit fix buttons that
   ask for confirmation first, so no customer data is altered without a person deciding.
   ============================================================ */
const PREPAID_STD_DAYS = PREPAID_PLANS.map(p=>p.days);            // 15, 30, 60, 90
const PREPAID_PRICE_DAYS = {20000:15, 30000:30, 40000:60, 55000:90, 36000:30, 36300:30};
function frozenDaysOf(svc){ return (svc.freezes||[]).reduce((a,f)=> a + (isIsoDate(f.startDate)&&isIsoDate(f.endDate) ? freezeAdded(f) : 0), 0); } // days the freezes added to the contract
function nearestOf(list, v){ return list.reduce((b,x)=> Math.abs(x-v)<Math.abs(b-v)?x:b, list[0]); }
function runPlanCheck(includeHistory){
  const out = [];
  const today = todayISO();
  const add = (c, svc, severity, code, msg, fix) => out.push({c, svc, severity, code, msg, fix: fix||[]});
  DB.customers.forEach(c=>{
    const all = customerServices(c.id).filter(s=>isSubscriptionType(s.type));
    const actives = all.filter(s=>s.isActive);
    if(actives.length > 1) add(c, actives[0], 'high', 'multi', `${actives.length} plans are marked active at the same time`);
    const active = actives[0] || null;
    if(active && c.subType && active.type!==c.subType) add(c, active, 'medium', 'subtype', `Customer is tagged ${c.subType} but the current plan is ${active.type}`);
    const list = includeHistory ? all : actives;
    list.forEach(svc=>{
      const isPre = svc.type==='prepaid';
      const fz = frozenDaysOf(svc);
      const dur = Number(svc.durationDays)||0;
      const base = dur - fz;
      const a = isIsoDate(svc.activationDate) ? svc.activationDate.slice(0,10) : '';
      const e = isIsoDate(svc.expiryDate) ? svc.expiryDate.slice(0,10) : '';
      const past = svc.isActive===false ? ' (past plan)' : '';
      if(!a || !e){ add(c, svc, 'high', 'missing', `Missing ${!a?'start':''}${!a&&!e?' and ':''}${!e?'end':''} date${past}`); return; }
      if(e < a){ add(c, svc, 'high', 'order', `End date ${e} is before start date ${a}${past}`); return; }
      if(a > addDaysISO(today, 7)) add(c, svc, 'medium', 'future', `Start date ${a} is in the future${past}`);
      // recharged early BEFORE Dec 2026: the leftover days of the previous plan were lost — offer to add them
      if(isPre && svc.isActive && !carryDaysOf(svc)){
        const prevRc = all.find(o=> o!==svc && o.type==='prepaid' && o.isActive===false && o.changeReason==='recharge' && o.endedAt===svc.activationDate && isIsoDate(o.expiryDate) && o.expiryDate > svc.activationDate);
        if(prevRc){ const left = daysBetween(svc.activationDate, prevRc.expiryDate);
          add(c, svc, 'medium', 'carry', `Recharged on ${svc.activationDate} while the previous plan still had ${left} day${left>1?'s':''} (ended ${prevRc.expiryDate}) — those days weren't added`,
            [{kind:'carry', days:left, label:`Add the ${left} day${left>1?'s':''} (ends ${addDaysISO(e, left)})`}]); }
      }
      const carry = carryDaysOf(svc);          // early recharge: leftover days of the previous plan
      const span = daysBetween(a, e) - carry;
      // 1) the stored length disagrees with what the plan name / price say
      if(isPre){
        const planDays = planTextDays(svc.plan);
        const priceVal = Number(svc.price)||Number(svc.sellingPrice)||0;
        const priceDays = PREPAID_PRICE_DAYS[priceVal] || (allPrepaidPlans().find(p=> p.price===priceVal)||{}).days || 0;
        const evidence = [];
        if(planDays && Math.abs(planDays - base) > 5) evidence.push(`plan name "${svc.plan}" = ${planDays} days`);
        if(priceDays && Math.abs(priceDays - base) > 5 && !(priceDays===30 && base<=35 && base>=28)) evidence.push(`price ${fmtWon(priceVal)} = ${priceDays}-day price`);
        if(evidence.length){
          const target = nearestOf(PREPAID_STD_DAYS, planDays || priceDays);
          add(c, svc, 'high', 'length', `Stored as ${base} days (${a} → ${e}) but ${evidence.join(' and ')}${past}`,
            [{kind:'length', days: target, label:`Make it ${target} days (ends ${addDaysISO(a, target+fz+carryDaysOf(svc))})`}]);
          return;
        }
      }
      // 2) start → end doesn't equal the stored length
      if(dur && span !== dur){
        add(c, svc, 'medium', 'span', `Start → end is ${span} days, but plan length is ${dur} days${fz?` (incl. ${fz} frozen)`:''}${past}`,
          [{kind:'end', label:`Set end to ${addDaysISO(a, dur+carry)} (keep ${dur} days${carry?` + ${carry} carried over`:''})`},
           {kind:'dur', days: span, label:`Set length to ${span} days (keep end ${e})`}]);
      }
      // 3) lengths that don't exist in the catalogue
      if(isPre && base && !PREPAID_STD_DAYS.includes(base) && !allPrepaidPlans().some(p=> p.days===base) && !(base>=28 && base<=31)){
        add(c, svc, 'low', 'odd', `Unusual prepaid length: ${base} days (normal: 15 / 30 / 60 / 90)${past}`);
      }
      if(!isPre && base && ![185,245,365].includes(base)){
        add(c, svc, 'low', 'odd', `Unusual postpaid contract: ${base} days (normal: 245 / 365)${past}`);
      }
      if(isPre && svc.simType==='esim' && base!==90 && svc.isActive){
        add(c, svc, 'medium', 'esim', `eSIM on a ${base}-day plan — eSIM is only sold on the 90-day plan`);
      }
    });
    if(active && active.type==='postpaid'){
      const age = calcAge(c.dob);
      if(age!==null && age < 19) add(c, active, 'low', 'age', `Postpaid customer is ${age} (postpaid needs 19+)`);
    }
  });
  const rank = {high:0, medium:1, low:2};
  out.sort((x,y)=> rank[x.severity]-rank[y.severity] || String(x.c.name).localeCompare(String(y.c.name)));
  return out;
}
let lastPlanCheck = [];
function renderPlanCheck(){
  const listEl = document.getElementById('planCheckList');
  if(!listEl) return;
  const zh = LANG==='zh';
  document.getElementById('planCheckTitle').textContent = zh ? '套餐与日期核对' : 'Plan & date check';
  document.getElementById('planCheckDesc').textContent = zh ? '套餐天数、开通/到期日期与价格互相不一致的客户。只有点击修正按钮才会更改数据。' : "Customers whose plan length, start/end dates and price don't agree. Nothing is changed unless you press a fix button.";
  document.getElementById('planCheckHistLabel').textContent = zh ? '包含历史套餐' : 'Include past plans';
  document.getElementById('btnPlanCheckExport').textContent = zh ? '下载列表（Excel）' : 'Download list (Excel)';
  const inclHist = document.getElementById('planCheckIncludeHistory').checked;
  const res = runPlanCheck(inclHist);
  lastPlanCheck = res;
  const n = k => res.filter(r=>r.severity===k).length;
  const custCount = new Set(res.map(r=>r.c.id)).size;
  document.getElementById('planCheckSummary').innerHTML = res.length
    ? `<b>${custCount}</b> ${zh?'位客户，':'customer(s), '}<span class="pill pill-red">${n('high')} ${zh?'严重':'high'}</span> <span class="pill pill-orange">${n('medium')} ${zh?'中':'medium'}</span> <span class="pill pill-blue">${n('low')} ${zh?'低':'low'}</span>`
    : `<span class="pill pill-green">${zh?'全部一致 ✓':'Everything matches ✓'}</span>`;
  const sevPill = s => s==='high' ? 'pill-red' : s==='medium' ? 'pill-orange' : 'pill-blue';
  listEl.innerHTML = res.length ? `<div class="tbl-wrap"><table><thead><tr><th>${t('col.customer')}</th><th>${zh?'类型':'Type'}</th><th>${zh?'问题':'Problem'}</th><th>${zh?'操作':'Action'}</th></tr></thead><tbody>${
    res.map((r,i)=>`<tr>
      <td class="name-cell" title="${escapeHtml(r.c.name)}"><span class="avatar">${initials(r.c.name)}</span><span class="name-text">${escapeHtml(r.c.name)}</span></td>
      <td><span class="pill ${sevPill(r.severity)}">${escapeHtml(r.svc?.type||'')}</span></td>
      <td style="white-space:normal;min-width:260px;">${escapeHtml(r.msg)}</td>
      <td style="white-space:normal;"><div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-sm btn-ghost" data-open-customer="${r.c.id}">${t('btn.view')}</button>
        ${r.fix.map((f,j)=>`<button class="btn btn-sm btn-primary" data-plancheck-fix="${i}:${j}">${escapeHtml(f.label)}</button>`).join('')}
      </div></td></tr>`).join('')
  }</tbody></table></div>` : '';
  collapseRows(listEl, 'tbody tr', 5, 'planCheck');
  bindRowOpens();
  listEl.querySelectorAll('[data-plancheck-fix]').forEach(b=> b.addEventListener('click', ()=>{
    const [i,j] = b.dataset.plancheckFix.split(':').map(Number);
    applyPlanCheckFix(lastPlanCheck[i], lastPlanCheck[i]?.fix[j]);
  }));
}
function applyPlanCheckFix(r, f){
  if(!r || !f) return;
  const svc = getService(r.svc.id);
  if(!svc) return;
  const fz = frozenDaysOf(svc);
  const before = `${svc.durationDays} days, ${svc.activationDate} → ${svc.expiryDate}`;
  let durationDays = Number(svc.durationDays)||0, expiryDate = svc.expiryDate;
  if(f.kind==='length'){ durationDays = f.days + fz; expiryDate = addDaysISO(svc.activationDate, durationDays + carryDaysOf(svc)); }
  else if(f.kind==='end'){ expiryDate = addDaysISO(svc.activationDate, durationDays + carryDaysOf(svc)); }
  else if(f.kind==='dur'){ durationDays = f.days; }
  else if(f.kind==='carry'){ expiryDate = addDaysISO(svc.activationDate, durationDays + carryDaysOf(svc) + f.days); }
  const after = `${durationDays} days, ${svc.activationDate} → ${expiryDate}`;
  const zh = LANG==='zh';
  if(!confirm(zh ? `修改「${r.c.name}」的套餐：

原来：${before}
修改后：${after}

是否继续？` : `Change ${r.c.name}'s plan?

Now:   ${before}
After: ${after}

Continue?`)) return;
  if(f.kind==='carry') svc.carryDays = carryDaysOf(svc) + f.days; // recorded, so it stays right from now on
  svc.durationDays = durationDays;
  svc.expiryDate = expiryDate;
  // the plan name is left exactly as it was — only length and end date change
  saveDB(DB);
  toast(zh ? '已修正并保存' : 'Fixed and saved');
  renderPlanCheck();
  renderNav();
}

// export helpers
function exportCustomersXlsx(){
  const rows = DB.customers.map(c=>({
    Name:c.name, Nationality:c.nationality, DOB:c.dob, Age:calcAge(c.dob),
    Phone:c.phone, Kakao:c.kakao, WeChat:c.wechat, IDType:c.idType, IDNumber:c.idNumber, IDExpiry:c.idExpiry,
    Occupation:c.occupation, Workplace:c.workplace, YearsInKorea:stayLeftRounded(c)??'', Referral:c.referral,
    CarrierType:c.carrierType, PlanType:c.planType, BranchOffice:c.branchOffice, SubType:c.subType,
    Rating:c.rating, Notes:c.notes,
  }));
  downloadXlsx(rows, 'Himobile_Customers.xlsx', 'Customers');
}
function exportOrdersXlsx(){
  const rows = DB.services.map(s=>{
    const c = getCustomer(s.customerId);
    return {Customer:c?c.name:'', Type:s.type, Carrier:s.carrier, Plan:s.plan, Number:s.number, SimType:s.simType,
      ActivationDate:s.activationDate, DurationDays:s.durationDays, ExpiryDate:s.expiryDate, Status:computedStatus(s),
      MonthlyFee:s.monthlyFee, Discount:s.discount, FirstMonthPayment:s.firstMonthPayment, ActivationFee:s.activationFee, SimFee:s.simFee,
      SellingPrice:s.sellingPrice, Cost:s.cost, Received:s.received, Outstanding:Math.max(0,(s.sellingPrice||0)-(s.received||0)),
      PaymentMethod:payLabel(s), Commission:s.commission, Notes:s.notes };
  });
  downloadXlsx(rows, 'Himobile_Orders.xlsx', 'Orders');
}
function exportRemindersXlsx(){
  const rows = buildReminders().map(r=>{
    const c = getCustomer(r.customerId);
    return {Customer:c?c.name:'', Type:r.type, DueDate:r.dueDate, DaysLeft:r.daysLeft, Status:r.uiStatus, Detail:r.sub};
  });
  downloadXlsx(rows, 'Himobile_Reminders.xlsx', 'Reminders');
}
function downloadXlsx(rows, filename, sheetName){
  if(!rows.length){ toast(LANG==='zh'?'没有可导出的数据':'No data to export'); return; }
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
  toast(t('toast.exported'));
}
/* ---------------- unified export/import — matches Sheet View exactly ---------------- */
// One button, one file, two sheets (Prepaid / Postpaid) — every column exactly matches what
// Sheet View shows, in the same order, so what you see on screen is what you get in Excel.
// This replaces the old separate "export customers/orders/reminders/full backup" buttons —
// simpler, and (critically) round-trips cleanly through the matching import below, since the
// headers and field meanings are the same as this app already understands natively.
const PREPAID_EXPORT_HEADERS = ['CUSTOMER','NATIONALITY','PHONE','DATE OF BIRTH','ID TYPE','ID NUMBER',
  'OCCUPATION','YEARS IN KOREA','HANDLED BY','PLAN TYPE','CARRIER TYPE','COMPANY',
  'ACTIVATION DATE','EXPIRY DATE','CONTRACT LENGTH (DAYS)','PRICE','DISCOUNT','FINAL PRICE','PAYMENT METHOD','NOTES'];
const POSTPAID_EXPORT_HEADERS = ['CUSTOMER','NATIONALITY','PHONE','DATE OF BIRTH','ID TYPE','ID NUMBER',
  'OCCUPATION','YEARS IN KOREA','HANDLED BY','PLAN TYPE','CARRIER TYPE','COMPANY','PARTNER COMPANY',
  'ACTIVATION DATE','EXPIRY DATE','CONTRACT LENGTH (DAYS)','MONTHLY FEE','COMPANY PRICE','REAL COMPANY PRICE',
  'USIM FEE','DISCOUNT / MONTH','DISCOUNT MONTHS','EXPECTED INCOME','NOTES'];
function prepaidExportRow(c, s){
  const lab = planLengthLabel(s); // recharge plans are written as "Recharge" in PLAN TYPE (same rule as the CRM)
  return [c.name, c.nationality||'', c.phone||'', c.dob||'', c.idType||'', c.idNumber||'', c.occupation||'', stayLeftRounded(c)||0,
    c.handlerName||'', (lab && lab[0]==='rc') ? 'Recharge' : ((lab && lab[0]==='ext') ? '번호이동' : (c.planType||'')), s.svcCarrierType||'', s.company||'',
    s.activationDate||'', s.expiryDate||'', s.durationDays||'', Number(s.price)||0, Number(s.discount)||0,
    Math.max(0,(Number(s.price)||0)-(Number(s.discount)||0)), payLabel(s), s.notes||''];
}
function postpaidExportRow(c, s){
  return [c.name, c.nationality||'', c.phone||'', c.dob||'', c.idType||'', c.idNumber||'', c.occupation||'', stayLeftRounded(c)||0,
    c.handlerName||'', c.workType||c.planType||'', s.svcCarrierType||'', s.company||'', s.partnerCompany||'',
    s.activationDate||'', s.expiryDate||'', s.durationDays||'', Number(s.monthlyFee)||0, Number(s.expectedProfit)||0,
    Number(s.actualProfit)||0, Number(s.usimFee)||0, Number(s.discountPerMonth)||0, Number(s.discountMonths)||0,
    expectedIncomeFor(s), s.notes||''];
}
function exportAll(){
  const prepaidRows = [PREPAID_EXPORT_HEADERS];
  const postpaidRows = [POSTPAID_EXPORT_HEADERS];
  DB.customers.forEach(c=>{
    customerServices(c.id).forEach(s=>{
      if(s.type==='prepaid') prepaidRows.push(prepaidExportRow(c, s));
      else if(s.type==='postpaid') postpaidRows.push(postpaidExportRow(c, s));
    });
  });
  // safety net: a header/row column-count mismatch silently shifts every value into the
  // wrong column (this happened once already — a missing phone number field shifted every
  // later column by one, corrupting activation dates and prices without any visible error)
  [['Prepaid', PREPAID_EXPORT_HEADERS, prepaidRows], ['Postpaid', POSTPAID_EXPORT_HEADERS, postpaidRows]].forEach(([label, headers, rows])=>{
    rows.slice(1).forEach((row,i)=>{
      if(row.length !== headers.length) console.error(`Export column mismatch on ${label} row ${i+1}: expected ${headers.length} columns, got ${row.length}`);
    });
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(prepaidRows), 'Prepaid');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(postpaidRows), 'Postpaid');
  XLSX.writeFile(wb, `Himobile_Export_${todayISO()}.xlsx`);
  toast(t('toast.exported'));
}
/* The Reports page's own export — same Prepaid/Postpaid structure and full pricing detail
   as exportAll() above (Sheet View's exact columns), but scoped to whichever month is
   currently selected there, since a monthly report is usually what someone actually wants
   to hand off or file away, not the entire history every time. "All time" exports
   everything, same as the general export. */
/* ---------------- Profit summary export ----------------
   A short Excel with only what is needed to count money — one row per sale:
   date, customer, plan, payment, what came in, card tax, cost, profit, staff — plus a
   Summary sheet with totals by plan and by payment method.
   Follows the report on screen: the chosen month (or the chosen day in Daily view) and the
   plan filter. Prepaid profit = paid − cost, left empty while the cost isn't filled in yet;
   postpaid profit = company payout − discount − USIM fee (as everywhere in the CRM). */
function profitRowsForReport(){
  const daily = reportView==='daily';
  const inScope = s=>{
    if(!isSubscriptionType(s.type) || !isIsoDate(s.activationDate) || !repPlanMatch(s)) return false;
    if(daily) return s.activationDate===repSelectedDay;
    return repSelectedMonth==='all' || !repSelectedMonth || s.activationDate.slice(0,7)===repSelectedMonth;
  };
  const rows = [];
  DB.services.filter(inScope).sort((a,b)=> a.activationDate.localeCompare(b.activationDate)).forEach(s=>{
    const c = getCustomer(s.customerId) || {};
    const pre = s.type==='prepaid';
    const lab = pre ? planLengthLabel(s)[1] : (s.plan || 'Postpaid');
    let paidIn, tax = 0, cost = null, profit = null;
    if(pre){
      paidIn = Number(s.sellingPrice)||0; tax = taxFromSaved(s);
      cost = Number(s.cost)>0 ? Number(s.cost) : null;
      profit = cost!=null ? paidIn - cost : null;
    } else {
      paidIn = s.actualProfit ? Number(s.actualProfit) : (Number(s.expectedProfit)||0);   // company payout
      cost = discountTotalFor(s) + (Number(s.usimFee)||0);                                // discount + USIM
      profit = netProfitFor(s);
    }
    rows.push({date:s.activationDate, name:c.name||'', phone:s.number||c.phone||'', type: pre?'Prepaid':'Postpaid', plan:lab,
      company:s.company||'', pay: pre ? (payLabel(s)||'Not paid yet') : '', paidIn, tax, cost, profit, staff:c.handlerName||''});
  });
  return rows;
}
function exportProfitSummary(){
  const zh = LANG==='zh', rows = profitRowsForReport();
  if(!rows.length){ toast(zh?'没有可导出的记录':'No sales to export for this period'); return; }
  const H = ['Date','Customer','Phone','Type','Plan','Company','Payment','Paid / Payout','Card tax','Cost / Deductions','Profit','Staff'];
  const sum = k=> rows.reduce((a,r)=> a + (Number(r[k])||0), 0);
  const noCost = rows.filter(r=> r.type==='Prepaid' && r.cost==null).length;
  const sales = [H, ...rows.map(r=>[r.date, r.name, r.phone, r.type, r.plan, r.company, r.pay, r.paidIn, r.tax||'', r.cost==null?'':r.cost, r.profit==null?'':r.profit, r.staff]),
    [], ['TOTAL','','','','','','', sum('paidIn'), sum('tax'), sum('cost'), sum('profit'), '']];
  // Summary: by plan and by payment method
  const group = (key)=>{ const m = new Map(); rows.forEach(r=>{ const k = r[key] || '—'; const o = m.get(k) || {n:0, paid:0, profit:0}; o.n++; o.paid += r.paidIn; o.profit += Number(r.profit)||0; m.set(k, o); }); return [...m.entries()].sort((a,b)=> b[1].paid - a[1].paid); };
  const period = reportView==='daily' ? repSelectedDay : (repSelectedMonth==='all'||!repSelectedMonth ? 'All time' : repSelectedMonth);
  const summary = [['Period', period], ['Plans', repPlanFilterLabel()], [],
    ['', 'Sales', 'Paid / Payout', 'Profit'],
    ['All', rows.length, sum('paidIn'), sum('profit')],
    ['Prepaid', rows.filter(r=>r.type==='Prepaid').length, rows.filter(r=>r.type==='Prepaid').reduce((a,r)=>a+r.paidIn,0), rows.filter(r=>r.type==='Prepaid').reduce((a,r)=>a+(Number(r.profit)||0),0)],
    ['Postpaid', rows.filter(r=>r.type==='Postpaid').length, rows.filter(r=>r.type==='Postpaid').reduce((a,r)=>a+r.paidIn,0), rows.filter(r=>r.type==='Postpaid').reduce((a,r)=>a+(Number(r.profit)||0),0)],
    [], ['By plan', 'Sales', 'Paid / Payout', 'Profit'], ...group('plan').map(([k,o])=>[k, o.n, o.paid, o.profit]),
    [], ['By payment (prepaid)', 'Sales', 'Paid', ''], ...group('pay').filter(([k])=>k!=='—').map(([k,o])=>[k, o.n, o.paid, '']),
    [], ['Card tax collected', sum('tax')]];
  if(noCost) summary.push([], [`Note: ${noCost} prepaid sale(s) have no cost filled in yet, so their profit is left empty.`]);
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet(sales), ws2 = XLSX.utils.aoa_to_sheet(summary);
  ws1['!cols'] = [12,22,15,10,20,14,14,14,10,16,12,12].map(w=>({wch:w}));
  ws2['!cols'] = [{wch:26},{wch:10},{wch:16},{wch:14}];
  XLSX.utils.book_append_sheet(wb, ws2, 'Summary');
  XLSX.utils.book_append_sheet(wb, ws1, 'Sales');
  const suffix = ({norc:'_NoRecharge', rc:'_RechargeOnly', m3:'_3Months', ext:'_NumberPort', m2:'_2Months', m1:'_1Month', m0:'_15Days', pre:'_PrepaidOnly', post:'_PostpaidOnly'}[repPlanFilter]||'');
  XLSX.writeFile(wb, `Himobile_Profit_${String(period).replace(/\s+/g,'')}${suffix}.xlsx`);
  toast(t('toast.exported'));
}
function exportReportForMonth(){
  const isAllTime = repSelectedMonth==='all' || !repSelectedMonth;
  const prepaidRows = [PREPAID_EXPORT_HEADERS];
  const postpaidRows = [POSTPAID_EXPORT_HEADERS];
  DB.customers.forEach(c=>{
    customerServices(c.id).forEach(s=>{
      if(!isAllTime && (!s.activationDate || s.activationDate.slice(0,7)!==repSelectedMonth)) return;
      if(!repPlanMatch(s)) return;   // same plan filter as the report on screen
      if(s.type==='prepaid') prepaidRows.push(prepaidExportRow(c, s));
      else if(s.type==='postpaid') postpaidRows.push(postpaidExportRow(c, s));
    });
  });
  if(prepaidRows.length===1 && postpaidRows.length===1){
    toast(LANG==='zh'?'该月份没有可导出的记录':'No records to export for this month');
    return;
  }
  [['Prepaid', PREPAID_EXPORT_HEADERS, prepaidRows], ['Postpaid', POSTPAID_EXPORT_HEADERS, postpaidRows]].forEach(([label, headers, rows])=>{
    rows.slice(1).forEach((row,i)=>{
      if(row.length !== headers.length) console.error(`Export column mismatch on ${label} row ${i+1}: expected ${headers.length} columns, got ${row.length}`);
    });
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(prepaidRows), 'Prepaid');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(postpaidRows), 'Postpaid');
  const label = (isAllTime ? 'AllTime' : repSelectedMonth) + ({norc:'_NoRecharge', rc:'_RechargeOnly', m3:'_3Months', ext:'_NumberPort', m2:'_2Months', m1:'_1Month', m0:'_15Days', pre:'_PrepaidOnly', post:'_PostpaidOnly'}[repPlanFilter]||'');
  XLSX.writeFile(wb, `Himobile_Report_${label}.xlsx`);
  toast(t('toast.exported'));
}
/* Recognizes this app's own export by its distinctive header combination (real carrier
   spreadsheets never have "Final Price" or "Real Company Price" columns) — when detected,
   restores directly by exact field position instead of guessing column meaning the way the
   general importer does for messy real-world files. This is what lets ONE import button
   correctly handle both this app's own export AND an unrelated carrier spreadsheet. */
function looksLikeOwnExportSheet(headerRow){
  const h = (headerRow||[]).map(v=>String(v||'').trim().toUpperCase());
  return h.includes('FINAL PRICE') || h.includes('REAL COMPANY PRICE');
}
function restoreOwnExportSheet(sheetName, rows){
  const isPrepaid = sheetName==='Prepaid';
  let added = 0;
  rows.forEach(rawRow=>{
    // case-insensitive field lookup — works whether the file has the current ALL CAPS
    // headers or an older export's Title Case headers, without needing two code paths
    const norm = {};
    Object.keys(rawRow).forEach(k=> norm[k.trim().toUpperCase()] = rawRow[k]);
    const row = norm;
    const name = String(row['CUSTOMER']||'').trim();
    if(!name) return;
    let cust = DB.customers.find(c=>c.name.toUpperCase()===name.toUpperCase() && (c.phone||'')===String(row['PHONE']||'').trim());
    if(!cust){
      cust = {
        id: uid('c'), name: name.toUpperCase(), nationality: String(row['NATIONALITY']||'').toUpperCase(),
        dob: normDateForImport(row['DATE OF BIRTH']), phone: String(row['PHONE']||'').trim(),
        idType: row['ID TYPE']||'ARC', idNumber: String(row['ID NUMBER']||'').toUpperCase(),
        occupation: row['OCCUPATION']||'', years: Number(row['YEARS IN KOREA'])||0,
        handlerName: row['HANDLED BY']||'', planType: row['PLAN TYPE']||'신규가입',
        workType: !isPrepaid ? (row['PLAN TYPE']||'신규가입') : undefined,
        subType: isPrepaid?'prepaid':'postpaid', referral:'other', carrierType:'SKT',
        // the export's "NOTES" column is the service/plan-level notes field, not this
        // customer-level one (a separate field, e.g. set via Edit Profile) — those aren't
        // part of this export format at all, so this stays blank for a newly-created
        // customer rather than incorrectly pulling in the service-level note instead
        address:'', notes:'', rating:5, createdAt: normDateForImport(row['ACTIVATION DATE'])||todayISO(),
      };
      DB.customers.push(cust);
      markStaySet(cust); // the exported Years in Korea is the time left on the export day
    }
    const activationDate = normDateForImport(row['ACTIVATION DATE'])||todayISO();
    const expiryDate = normDateForImport(row['EXPIRY DATE'])||'';
    // "Carrier" and "Carrier Type" were merged into one column (Carrier Type) — populate
    // both internal fields from it, so the rest of the app (forms, Sheet View, print
    // templates) that still reference either one keeps working exactly as before
    const carrierType = row['CARRIER TYPE']||'';
    const base = {
      customerId: cust.id, type: isPrepaid?'prepaid':'postpaid', carrier: carrierType,
      svcCarrierType: carrierType, company: row['COMPANY']||'',
      number: cust.phone, simType:'physical', activationDate, expiryDate,
      durationDays: Number(row['CONTRACT LENGTH (DAYS)'])||null, status:'active', notes: row['NOTES']||'',
    };
    const svcData = isPrepaid ? {
      ...base, price: Number(row['PRICE'])||0, discount: Number(row['DISCOUNT'])||0,
      sellingPrice: Number(row['FINAL PRICE'])||0, received: Number(row['FINAL PRICE'])||0,
      cost:0, commission:0, paymentMethod: normPaymentMethod(row['PAYMENT METHOD']), monthlyFee:0, firstMonthPayment:0, activationFee:0, simFee:0,
    } : {
      ...base, partnerCompany: row['PARTNER COMPANY']||'', monthlyFee: Number(row['MONTHLY FEE'])||0,
      expectedProfit: Number(row['COMPANY PRICE'])||0, actualProfit: Number(row['REAL COMPANY PRICE'])||0,
      usimFee: Number(row['USIM FEE'])||0, discountPerMonth: Number(row['DISCOUNT / MONTH'])||0,
      discountMonths: Number(row['DISCOUNT MONTHS'])||0, sellingPrice:0, cost:0, received:0,
      commission:0, paymentMethod:'', firstMonthPayment:0, activationFee:0, simFee:0, discount:0,
    };
    setActiveSubscription(cust.id, {...svcData, _at:''}, 'new'); // a file has no time of sale
    added++;
  });
  return added;
}
// Matches whatever's in the Excel cell against the known payment method values, case- and
// whitespace-insensitively — blank or unrecognized (e.g. a manually-typed variant) stays
// blank rather than being guessed at, same principle as every other blank default here.
function normPaymentMethod(v){
  const norm = String(v||'').trim().toLowerCase();
  return PAYMENT_METHODS.includes(norm) ? norm : '';
}
function normDateForImport(v){
  if(v==null || v==='') return '';
  if(isIsoDate(v)) return String(v).slice(0,10);
  return parseFlexibleDate(v)||'';
}

// import
let pendingImportRows = [];
let pendingWorkbook = null;
let pendingSheetName = '';
let pendingHeaderRowIdx = 0; // 0-based index into the raw sheet rows
let checkedImportSheets = []; // sheet names currently checked in the multi-select checklist
function handleImportFile(file){
  const reader = new FileReader();
  reader.onload = (e)=>{
    try{
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, {type:'array'});
      if(!wb.SheetNames.length){ toast(LANG==='zh'?'文件中没有数据':'No data found in file'); return; }
      pendingWorkbook = wb;
      // default-check every sheet that actually looks like customer data (skip calculator/
      // helper tabs) — this is what lets prepaid + postpaid import together in one go without
      // the user having to hunt for and tick each one manually
      const dataSheets = wb.SheetNames.filter(n=> !/计算器|智能表/.test(n));
      checkedImportSheets = dataSheets.length ? [...dataSheets] : [wb.SheetNames[0]];
      renderImportSheetChecklist();
      updateImportSheetSelectionUI();
    }catch(err){
      toast(LANG==='zh'?'文件解析失败':'Failed to parse file');
    }
  };
  reader.readAsArrayBuffer(file);
}
function renderImportSheetChecklist(){
  const el = document.getElementById('importSheetChecklist');
  el.innerHTML = pendingWorkbook.SheetNames.map(name=>{
    const checked = checkedImportSheets.includes(name);
    let rowCount = '';
    try{
      const aoa = XLSX.utils.sheet_to_json(pendingWorkbook.Sheets[name], {header:1, defval:''});
      const headerIdx = detectHeaderRowIndex(aoa);
      rowCount = rowsFromHeaderIndex(aoa, headerIdx).length;
    }catch(e){}
    return `<label class="sheet-select-tile ${checked?'checked':''}" data-sheet-name="${escapeHtml(name)}">
      <input type="checkbox" ${checked?'checked':''}>
      ${escapeHtml(name)} ${rowCount!==''?`<span class="n">(${rowCount})</span>`:''}
    </label>`;
  }).join('');
  el.querySelectorAll('.sheet-select-tile').forEach(tile=>{
    tile.addEventListener('click', e=>{
      e.preventDefault();
      const name = tile.dataset.sheetName;
      if(checkedImportSheets.includes(name)) checkedImportSheets = checkedImportSheets.filter(n=>n!==name);
      else checkedImportSheets.push(name);
      tile.classList.toggle('checked');
      tile.querySelector('input').checked = checkedImportSheets.includes(name);
      updateImportSheetSelectionUI();
    });
  });
}
/* Single sheet checked → show the full detailed preview grid with manual header-row/type
   overrides (existing behavior). 2+ sheets checked → each is auto-detected independently
   (header row + prepaid/postpaid) and summarized in a compact list instead, since a single
   data grid can't meaningfully preview sheets with completely different columns. */
function updateImportSheetSelectionUI(){
  const single = checkedImportSheets.length===1;
  document.getElementById('importSingleSheetControls').style.display = single ? '' : 'none';
  document.getElementById('importPreviewTable').parentElement.style.display = single ? '' : 'none';
  document.getElementById('importMultiSheetSummary').style.display = single ? 'none' : '';
  if(!checkedImportSheets.length){
    document.getElementById('importInfo').textContent = LANG==='zh' ? '请至少选择一个表格' : 'Select at least one sheet to import';
    document.getElementById('importMultiSheetSummary').innerHTML = '';
    document.getElementById('importModalOverlay').classList.add('show');
    return;
  }
  if(single){
    loadSheetForImport(checkedImportSheets[0], null);
    return;
  }
  document.getElementById('importInfo').textContent = '';
  document.getElementById('importNameWarning').style.display = 'none';
  document.getElementById('importMultiSheetSummary').innerHTML = checkedImportSheets.map(name=>{
    const aoa = XLSX.utils.sheet_to_json(pendingWorkbook.Sheets[name], {header:1, defval:''});
    const headerIdx = detectHeaderRowIndex(aoa);
    const rows = rowsFromHeaderIndex(aoa, headerIdx);
    const detectedType = guessSubTypeFromSheetName(name);
    const typeLabel = detectedType==='postpaid' ? (LANG==='zh'?'后付卡':'Postpaid') : (LANG==='zh'?'先付卡':'Prepaid');
    const sampleHasName = rows.slice(0,10).some(r=> guessField(r, NAME_GUESS_KEYS));
    return `<div class="service-card" style="margin-bottom:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <b>${escapeHtml(name)}</b>
        <span class="pill ${detectedType==='postpaid'?'pill-blue':'pill-orange'}">${typeLabel}</span>
      </div>
      <div class="muted" style="font-size:12px;margin-top:4px;">${rows.length} ${t('io.rows')} · ${LANG==='zh'?'第':'row'} ${headerIdx+1} ${LANG==='zh'?'行为标题行':'used as header row'}</div>
      ${!sampleHasName ? `<div style="color:#C0392B;font-size:12px;margin-top:4px;" class="ic-title">${uiIcon('warn')}${LANG==='zh'?'未找到姓名列，此表格可能不会新增客户':"Couldn't find a name column — this sheet may add nothing"}</div>` : ''}
    </div>`;
  }).join('');
  document.getElementById('importModalOverlay').classList.add('show');
}
/* Many real-world spreadsheets have a title/merged-cell row above the actual column headers.
   Auto-detect the real header row as the row (within the first 10) with the most non-empty cells,
   instead of blindly assuming row 1 is the header — this is what was silently breaking imports. */
function detectHeaderRowIndex(aoa){
  let bestIdx = 0, bestCount = -1;
  const scanLimit = Math.min(10, aoa.length);
  for(let i=0;i<scanLimit;i++){
    const row = aoa[i] || [];
    const count = row.filter(v=> v!==null && v!==undefined && String(v).trim()!=='').length;
    if(count > bestCount){ bestCount = count; bestIdx = i; }
  }
  return bestIdx;
}
function rowsFromHeaderIndex(aoa, headerIdx){
  const headerRow = aoa[headerIdx] || [];
  const cols = headerRow.map((h,i)=> (h!==null && h!==undefined && String(h).trim()!=='') ? String(h).trim() : `_col${i+1}`);
  const rows = [];
  for(let r=headerIdx+1; r<aoa.length; r++){
    const raw = aoa[r] || [];
    if(raw.every(v=> v===null || v===undefined || String(v).trim()==='')) continue; // skip blank rows
    const obj = {};
    cols.forEach((c,i)=>{ obj[c] = raw[i]!==undefined && raw[i]!==null ? raw[i] : ''; });
    rows.push(obj);
  }
  return rows;
}
/* Guess whether a sheet holds prepaid or postpaid customers from its name/tab title,
   e.g. "2026PRE" -> prepaid, "后付长期卡POST" -> postpaid. Defaults to prepaid if unclear. */
function guessSubTypeFromSheetName(name){
  const s = String(name||'');
  if(/post|后付|후불/i.test(s)) return 'postpaid';
  if(/pre(?!sent)|先付|선불/i.test(s)) return 'prepaid';
  return 'prepaid';
}
function loadSheetForImport(sheetName, manualHeaderIdx){
  pendingSheetName = sheetName;
  const sheet = pendingWorkbook.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json(sheet, {header:1, defval:''});
  const headerIdx = manualHeaderIdx!=null ? manualHeaderIdx : detectHeaderRowIndex(aoa);
  pendingHeaderRowIdx = headerIdx;
  document.getElementById('importHeaderRow').value = headerIdx+1;
  document.getElementById('importSubType').value = 'auto';
  const rows = rowsFromHeaderIndex(aoa, headerIdx);
  pendingImportRows = rows;
  showImportPreview(rows);
}
document.getElementById('importHeaderRow').addEventListener('change', e=>{
  const idx = Math.max(0, (Number(e.target.value)||1) - 1);
  if(pendingWorkbook) loadSheetForImport(pendingSheetName, idx);
});
function showImportPreview(rows){
  if(!rows.length){
    document.getElementById('importInfo').textContent = LANG==='zh' ? '此表格中没有可导入的数据行' : 'No data rows found in this sheet';
    document.getElementById('importPreviewTable').innerHTML = '';
    document.getElementById('importNameWarning').style.display = 'none';
    document.getElementById('importModalOverlay').classList.add('show');
    return;
  }
  const cols = Object.keys(rows[0]);
  const detectedType = guessSubTypeFromSheetName(pendingSheetName);
  const typeLabel = detectedType==='postpaid' ? (LANG==='zh'?'后付卡':'Postpaid') : (LANG==='zh'?'先付卡':'Prepaid');
  document.getElementById('importInfo').textContent = `${rows.length} ${t('io.rows')} · ${cols.length} ${LANG==='zh'?'列':'columns'} ${t('io.detected')} (${LANG==='zh'?'第':'row'} ${pendingHeaderRowIdx+1} ${LANG==='zh'?'行为标题行':'used as header row'}) · ${LANG==='zh'?'检测到':'detected as'}: ${typeLabel}`;
  const head = '<thead><tr>'+cols.map(c=>`<th>${escapeHtml(c)}</th>`).join('')+'</tr></thead>';
  const body = '<tbody>'+rows.slice(0,30).map(r=>'<tr>'+cols.map(c=>`<td>${escapeHtml(r[c])}</td>`).join('')+'</tr>').join('')+'</tbody>';
  document.getElementById('importPreviewTable').innerHTML = head+body;
  document.getElementById('importMode_merge').checked = true;
  document.getElementById('importSkipDupes').checked = true;
  updateImportSkipDupesUI();
  // sanity check: warn up front if we can't find a name column, so it's obvious before confirming
  const sampleHasName = rows.slice(0,10).some(r=> guessField(r, NAME_GUESS_KEYS));
  const warnEl = document.getElementById('importNameWarning');
  if(!sampleHasName){
    warnEl.style.display = '';
    warnEl.textContent = LANG==='zh'
      ? '未能在此标题行中找到客户姓名列，导入可能不会新增任何客户。请检查上方「标题行」是否正确，或换一个表格 (Sheet)。'
      : "Couldn't find a customer-name column using this header row — import may add nothing. Check the header row number above, or try a different sheet.";
  } else {
    warnEl.style.display = 'none';
  }
  document.getElementById('importModalOverlay').classList.add('show');
}
const NAME_GUESS_KEYS = ['name','customername','客户姓名','姓名','客户名'];
/* Real-world sheets often store ID type as a mixed Korean/English tag like "등록증ARC" or "여권Ps" —
   normalize to a clean ARC/Passport value so it matches the app's dropdown. */
function normalizeIdType(raw){
  const s = String(raw||'');
  if(/passport|여권|ps\b/i.test(s)) return 'Passport';
  if(/arc|등록증|외국인등록/i.test(s)) return 'ARC';
  return s ? s : 'ARC';
}
function guessField(row, keys){
  const rowKeys = Object.keys(row);
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
  // pass 1: normalized exact match — handles headers with an embedded English word, e.g. "客户名Name"
  for(const k of keys){
    const nk = norm(k);
    if(!nk) continue;
    const found = rowKeys.find(rk => norm(rk) === nk);
    if(found && row[found]!=='') return row[found];
  }
  // pass 2: raw substring match — handles headers that are pure Chinese/Korean with no English word
  for(const k of keys){
    const found = rowKeys.find(rk => rk.includes(k));
    if(found && row[found]!=='') return row[found];
  }
  return '';
}
// Real-world spreadsheets often format money as text with a currency symbol and thousands
// separators (e.g. "₩65,000") — Number() on that string alone returns NaN. Strips everything
// except digits, minus sign, and decimal point before parsing.
function guessNumber(row, keys){
  const raw = guessField(row, keys);
  if(raw===''||raw==null) return 0;
  if(typeof raw==='number') return raw;
  const cleaned = String(raw).replace(/[^0-9.-]/g,'');
  return cleaned==='' ? 0 : (Number(cleaned)||0);
}
/* Parses a "contract length" cell into a day count, tolerating the unit-word formats real
   spreadsheets actually use — "30일" (Korean "30 days"), "1개월"/"1달" (Korean "1 month"),
   "3个月" (Chinese "3 months"), "30 days", "1 month" — not just a bare number. A plain
   Number() on any of these returns NaN, which previously made the importer treat the whole
   cell as "no duration info at all" and silently default to the longest (90-day) prepaid
   tier — the worst possible guess, and the reason a customer who was actually sold a 30-day
   plan (written in the sheet as "30일") could come out of import looking like a 3-month
   customer. A bare number is still assumed to already be in days, exactly as before. */
function parseDurationDaysFlexible(raw){
  if(raw===''||raw==null) return NaN;
  if(typeof raw==='number') return raw;
  const s = String(raw).trim();
  const bare = Number(s);
  if(!isNaN(bare)) return bare; // plain "30" — already a day count, no unit text to strip
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)/);
  if(!m) return NaN;
  const n = Number(m[1]);
  if(/개월|달|月|month/i.test(s)) return n*30;
  if(/년|年|year/i.test(s)) return n*365;
  if(/주|주일|week/i.test(s)) return n*7;
  // "일"/"日"/"day(s)" or no recognizable unit at all — treat the number as already-days
  return n;
}
/* Finds the CONTRACT-length cell of an imported row. The old lookup used loose keywords
   including "已使用天" (days USED) and a bare "天数" (days) that also matches "剩余天数"
   (days LEFT) — so on a sheet with no contract-days column, a 3-month customer who had used
   ~30 days was imported as a 30-day plan. Used/remaining/left columns are now never read. */
const CONTRACT_DAYS_EXCLUDE = /已使用|使用|剩余|剩|还有|used|remain|left|사용|남은|잔여/i;
function guessContractDaysCell(row){
  const keys = Object.keys(row);
  const ok = k => !CONTRACT_DAYS_EXCLUDE.test(k) && row[k]!=='' && row[k]!=null;
  const strong = keys.find(k=> ok(k) && /contract\s*(days|length)|contractdays|合同天数|合约天数|套餐天数|合同期|계약일수|계약기간|약정/i.test(k));
  if(strong) return row[strong];
  const weak = keys.find(k=> ok(k) && /天数|일수|duration|^days$/i.test(k.trim()));
  return weak ? row[weak] : '';
}
/* Day count stated in a plan name — "3个月", "3개월 충전", "90일", "1 month", "15天".
   Requires a unit word, so names like "Korea 90" or "PLAN A" are not guessed at. */
function planTextDays(plan){
  const s = String(plan||'').trim();
  if(!s) return 0;
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)\s*(개월|个月|個月|달|月|months?|일|日|天|days?)/i);
  if(!m) return 0;
  const n = Number(m[1]);
  return /개월|个月|個月|달|月|month/i.test(m[2]) ? Math.round(n*30) : Math.round(n);
}
function updateImportSkipDupesUI(){
  const mode = document.querySelector('input[name="importMode"]:checked')?.value || 'merge';
  const skip = document.getElementById('importSkipDupes').checked;
  const wrap = document.getElementById('importSkipDupeWrap');
  const isReplace = mode === 'replace';
  wrap.style.opacity = isReplace ? '.45' : '1';
  document.getElementById('importSkipDupes').disabled = isReplace;
  const hint = document.getElementById('importSkipDupesHint');
  if(isReplace){
    hint.textContent = LANG==='zh' ? '（清空模式下所有记录都会重新载入，此选项不适用）' : '(not applicable in replace mode — everything is reloaded fresh)';
  } else if(skip){
    hint.textContent = LANG==='zh'
      ? '按姓名或电话匹配到已存在客户时会跳过，不新增；但会更正其先付/后付标签'
      : 'Rows matching an existing customer (by name or phone) are skipped, not added — but their prepaid/postpaid tag will still be corrected if wrong';
  } else {
    hint.textContent = LANG==='zh'
      ? '不会检查重复，文件中每一行都会作为新客户导入，即使姓名或电话已存在'
      : 'No duplicate check — every row will be imported as a new customer, even if the name or phone already exists';
  }
}
document.querySelectorAll('input[name="importMode"]').forEach(el=> el.addEventListener('change', updateImportSkipDupesUI));
document.getElementById('importSkipDupes').addEventListener('change', updateImportSkipDupesUI);

/* Imports one sheet's already-parsed rows into DB.customers/DB.services. Extracted from
   confirmImport so the same logic can run once per sheet when multiple sheets are selected
   (e.g. prepaid + postpaid together), each resolving its own subtype/header row. */
function importRowsIntoDB(rows, sheetName, subTypeChoice, skipDupes){
  let added = 0, dupes = 0, retagged = 0;
  const resolvedSubType = subTypeChoice==='auto' ? guessSubTypeFromSheetName(sheetName) : subTypeChoice;
  rows.forEach(row=>{
    const name = guessField(row, NAME_GUESS_KEYS);
    if(!name) return;
    const phone = guessField(row,['phone','contact','联系电话','电话','phonenumber','开通号码','号码']);
    const existing = skipDupes ? DB.customers.find(c=> c.name.toLowerCase()===String(name).toLowerCase() || (phone && c.phone===String(phone))) : null;
    if(existing){
      dupes++;
      // self-heal: if this customer was previously imported with the wrong prepaid/postpaid tag
      // (e.g. from before per-sheet type detection existed), fix it on re-import rather than
      // silently skipping — otherwise re-importing never corrects already-stored records.
      if(existing.subType !== resolvedSubType){
        existing.subType = resolvedSubType;
        DB.services.filter(s=>s.customerId===existing.id).forEach(s=>{
          if(s.type==='prepaid' || s.type==='postpaid') s.type = resolvedSubType;
        });
        retagged++;
      }
      return;
    }
    const rawIdType = guessField(row,['idtype','证件类型','证件id','证件']);
    const cust = {
      id:uid('c'), name:String(name), phone:String(phone||''),
      nationality:String(guessField(row,['nationality','国籍','国家'])||'OTHER').toUpperCase(),
      dob:parseDobFlexible(guessField(row,['dob','dateofbirth','出生日期','生年月'])),
      kakao:String(guessField(row,['kakao','kakaotalk'])||''),
      wechat:String(guessField(row,['wechat','微信'])||''),
      idType:normalizeIdType(rawIdType),
      idNumber:String(guessField(row,['idnumber','证件号码','证件号'])||''),
      idExpiry:parseFlexibleDate(guessField(row,['idexpiry','证件有效期'])),
      occupation:String(guessField(row,['occupation','职业','school','学校','身份'])||''),
      workplace:String(guessField(row,['workplace','工作单位'])||''),
      years:Number(guessField(row,['yearsinkorea','在韩年数','在韩年']))||0,
      referral:String(guessField(row,['referral','来源','介绍人'])||'other'),
      carrierType:String(guessField(row,['carriertype','通信网'])||'SKT').toUpperCase(),
      planType:String(guessField(row,['plantype','业务类型','业务向'])||'신규가입'),
      branchOffice:String(guessField(row,['branchoffice','接收处管理编码'])||''),
      subType:resolvedSubType,
      address:String(guessField(row,['address','地址'])||''),
      notes:String(guessField(row,['notes','备注','客户备注'])||''),
      rating:Number(guessField(row,['rating','评分','客户星级']))||3,
      handlerName:String(guessField(row,['handlername','办理人','担当者'])||''),
    };
    DB.customers.push(cust);
    markStaySet(cust); // Years in Korea in the file counts as time left from today
    cust.workType = String(guessField(row,['worktype','业务向','업무향'])||'');
    const plan = guessField(row,['plan','套餐']);
    const carrier = guessField(row,['carrier','통신사','통신社','签约公司','开通社']);
    const rawDurationDays = guessContractDaysCell(row);
    let durationDays;
    // Was the duration actually read off the sheet, or did we have to fall back to a
    // default because that column was blank/unparseable? This distinction matters below —
    // a duration we genuinely parsed is more trustworthy than whatever the sheet's own
    // "Expiry Date" column says, since that column is very often stale (left over from an
    // old plan, copy-pasted from a template, or never updated when the plan tier changed).
    let parsedDays = parseDurationDaysFlexible(rawDurationDays);
    const parsedDurationOk = parsedDays > 0;
    // No real contract-length column: before falling back to a default, use what the row
    // itself says — the plan name ("3个月", "90일", "1 month") or, failing that, the gap
    // between the sheet's own activation and expiry dates.
    if(!(parsedDays > 0)){
      const fromPlan = planTextDays(plan);
      if(fromPlan) parsedDays = fromPlan;
      else {
        const a0 = parseFlexibleDate(guessField(row,['activationdate','开通日期','开通日']));
        const e0 = parseFlexibleDate(guessField(row,['expirydate','到期日期','有效使用期']));
        if(a0 && e0 && e0 > a0) parsedDays = daysBetween(a0, e0);
      }
    }
    if(resolvedSubType==='prepaid'){
      // real prepaid plans come in 15/30/60/90-day tiers — snap to the nearest one instead
      // of assuming every prepaid signup is 90 days regardless of what the sheet says
      const tiers = PREPAID_PLANS.map(p=>p.days);
      durationDays = parsedDays > 0 ? tiers.reduce((best,v)=>Math.abs(v-parsedDays)<Math.abs(best-parsedDays)?v:best, tiers[0]) : tiers[tiers.length-1];
    } else {
      durationDays = parsedDays > 0 ? POSTPAID_CONTRACT_DAYS.reduce((best,v)=>Math.abs(v-parsedDays)<Math.abs(best-parsedDays)?v:best, POSTPAID_CONTRACT_DAYS[0]) : POSTPAID_CONTRACT_DAYS[0];
    }
    if(plan || carrier){
      const importedActivationDate = parseFlexibleDate(guessField(row,['activationdate','开通日期','开通日']))||todayISO();
      const importedExpiryDate = parseFlexibleDate(guessField(row,['expirydate','到期日期','有效使用期']));
      const computedFromDuration = (()=>{
        const d = new Date(importedActivationDate); d.setDate(d.getDate()+durationDays);
        return d.toISOString().slice(0,10);
      })();
      // BUG FIX: this used to trust the sheet's own "Expiry Date" column whenever one was
      // present, and only computed activation+duration as a fallback for blank cells. That
      // meant a row whose Contract Days column correctly said "30" but whose Expiry Date
      // column still held a stale 3-month-out date (a very common spreadsheet mistake —
      // that cell was never updated after the plan tier changed) imported BOTH values as-is,
      // so the customer's profile showed a 30-day plan with a 90-day-out expiry.
      // Now: whenever we genuinely parsed a duration from the sheet, activation date + that
      // duration is treated as the source of truth and the Expiry Date column is ignored —
      // it's only consulted when there's no usable duration to compute from at all.
      const computedExpiryDate = parsedDurationOk ? computedFromDuration : (importedExpiryDate || computedFromDuration);
      const baseFields = {
        type:resolvedSubType, carrier:String(carrier||''), plan:String(plan||''),
        number:String(guessField(row,['number','号码','currentnumber','开通号码'])||''), simType:'physical',
        activationDate:importedActivationDate, durationDays,
        expiryDate:computedExpiryDate, status:'active', notes:'', paymentMethod:'', commission:0,
        company:String(guessField(row,['company','가입회사','开通社','通信公司'])||''),
        partnerCompany:String(guessField(row,['partnercompany','签约公司','파트너사'])||''),
        svcCarrierType:String(guessField(row,['carriertype','통신사','통신사長신사','通信社'])||''),
      };
      // routes through the same enforcement path as every other subscription change, so the
      // imported record is immediately recognized as active — without this, imported customers
      // silently show "No active subscription" everywhere (including Sheet View) until the next
      // page reload triggers the self-heal migration
      let svcData;
      if(resolvedSubType==='prepaid'){
        // Real spreadsheets track price and discount as separate columns that together
        // explain the final amount received (e.g. price 70,000 minus a 5,000 discount =
        // 65,000 received) — reading price/discount directly and computing the final price
        // ourselves is more reliable than trying to parse a "received" column that's often
        // formatted as currency text (e.g. "₩65,000", which Number() alone can't parse).
        const price = guessNumber(row, ['price','价格','金额']);
        const discount = Math.abs(guessNumber(row, ['discount','支出','团体折扣','优惠']));
        svcData = {
          ...baseFields, price, discount, sellingPrice:Math.max(0, price-discount), received:Math.max(0, price-discount),
          cost:0, monthlyFee:0, firstMonthPayment:0, activationFee:0, simFee:0,
        };
      } else {
        svcData = {
          ...baseFields,
          monthlyFee:guessNumber(row, ['monthlyfee','月租','월세']),
          discount:guessNumber(row, ['discount','月租优惠','优惠']),
          firstMonthPayment:guessNumber(row, ['amount','金额','价格','实收']),
          sellingPrice:guessNumber(row, ['amount','金额','价格','实收']),
          received:guessNumber(row, ['amount','金额','价格','实收']),
          activationFee:0, simFee:0,
        };
      }
      setActiveSubscription(cust.id, {...svcData, _at:''}, 'new'); // a file has no time of sale
    }
    added++;
  });
  return {added, dupes, retagged};
}
function confirmImport(){
  const mode = document.querySelector('input[name="importMode"]:checked')?.value || 'merge';
  if(mode === 'replace'){
    if(DB.customers.length){
      if(!confirm(LANG==='zh'
        ? `即将清空现有 ${DB.customers.length} 位客户及其业务记录，并改用此文件的数据。系统会先自动导出一份备份 Excel。是否继续？`
        : `This will clear the existing ${DB.customers.length} customers and their orders, then load this file instead. A backup Excel will be exported automatically first. Continue?`)){
        return;
      }
      try{
        exportAll();
      }catch(err){
        toast(LANG==='zh' ? '备份导出失败，为安全起见已取消导入，现有数据未被清空' : 'Backup export failed — import cancelled for safety, existing data was not cleared');
        return;
      }
    }
    DB.customers = [];
    DB.services = [];
  }
  const skipDupes = mode === 'merge' && document.getElementById('importSkipDupes').checked;
  let added = 0, dupes = 0, retagged = 0;
  const perSheetResults = [];
  if(checkedImportSheets.length===1){
    // single-sheet mode respects the manual header-row/type overrides shown in the form —
    // except when this app's own export format is detected, which always takes priority
    // since it doesn't need any of those manual overrides (everything is already unambiguous)
    if(looksLikeOwnExportSheet(Object.keys(pendingImportRows[0]||{}))){
      const n = restoreOwnExportSheet(pendingSheetName, pendingImportRows);
      added += n;
      perSheetResults.push({name:pendingSheetName, added:n, dupes:0, retagged:0});
    } else {
      const subTypeChoice = document.getElementById('importSubType').value;
      const r = importRowsIntoDB(pendingImportRows, pendingSheetName, subTypeChoice, skipDupes);
      added+=r.added; dupes+=r.dupes; retagged+=r.retagged;
      perSheetResults.push({name:pendingSheetName, ...r});
    }
  } else {
    // multi-sheet mode: each sheet is parsed and auto-detected fresh and independently —
    // this is what lets prepaid + postpaid (or any combination) import together in one go,
    // and each sheet is checked for this app's own export format before falling back to the
    // general column-guessing importer meant for messy real-world carrier spreadsheets
    checkedImportSheets.forEach(sheetName=>{
      const aoa = XLSX.utils.sheet_to_json(pendingWorkbook.Sheets[sheetName], {header:1, defval:''});
      const headerIdx = detectHeaderRowIndex(aoa);
      const rows = rowsFromHeaderIndex(aoa, headerIdx);
      if(looksLikeOwnExportSheet(aoa[headerIdx])){
        const n = restoreOwnExportSheet(sheetName, rows);
        added += n;
        perSheetResults.push({name:sheetName, added:n, dupes:0, retagged:0});
      } else {
        const r = importRowsIntoDB(rows, sheetName, 'auto', skipDupes);
        added+=r.added; dupes+=r.dupes; retagged+=r.retagged;
        perSheetResults.push({name:sheetName, ...r});
      }
    });
  }
  renamePartnerCompanies(DB); // older Excel files still say LG本社 / SK本社
  saveDB(DB);
  closeAllModals();
  const perSheetHtml = perSheetResults.length>1 ? perSheetResults.map(r=>
    `<div class="section-desc" style="margin-top:4px;">${escapeHtml(r.name)}: ${r.added} ${LANG==='zh'?'已导入':'imported'}, ${r.dupes} ${LANG==='zh'?'重复':'dupes'}${r.retagged?`, ${r.retagged} ${LANG==='zh'?'已更正':'corrected'}`:''}</div>`
  ).join('') : '';
  document.getElementById('importSummary').innerHTML = `<div class="pill pill-green" style="margin-top:12px;">${added} ${LANG==='zh'?'条已导入':'imported'}</div> <div class="pill pill-gray" style="margin-top:12px;">${dupes} ${LANG==='zh'?'条重复已跳过':'duplicates skipped'}</div>` + (retagged ? ` <div class="pill pill-blue" style="margin-top:12px;">${retagged} ${LANG==='zh'?'条已更正开通方式（先付/后付）':'had their prepaid/postpaid tag corrected'}</div>` : '') + perSheetHtml;
  toast(t('toast.imported'));
  renderPage(currentPage);
  renderNav();
}


/* ---------------- "Plans" page (left menu) ----------------
   The postpaid plan list the whole CRM uses (new customer, Change Plan, Edit): add a new plan,
   change a price or what it fills in (Company / Partner / Carrier / contract length), hide a plan
   that's no longer sold, or delete one you added that no customer has used. Saved with
   savePlanConfig() in js/01-core.js (synced to every computer). */
function planUseCounts(){
  const active = {}, any = {};
  DB.services.forEach(s=>{ if(s.type!=='postpaid' || !s.plan) return; const k = String(s.plan).trim().toUpperCase();
    any[k] = (any[k]||0) + 1; if(s.isActive) active[k] = (active[k]||0) + 1; });
  return {active, any};
}
let plansTab = 'postpaid';
function plansTabsHtml(){
  const zh = LANG==='zh';
  return `<div class="pl-tabs">
    <button class="pl-tab ${plansTab==='postpaid'?'on':''}" data-pl-tab="postpaid">${zh?'后付卡':'Postpaid'} <span class="n">${allPostpaidPlans().length}</span></button>
    <button class="pl-tab ${plansTab==='prepaid'?'on':''}" data-pl-tab="prepaid">${zh?'先付卡':'Prepaid'} <span class="n">${allPrepaidPlans().length+1}</span></button>
  </div>`;
}
function wirePlansTabs(body){
  body.querySelectorAll('[data-pl-tab]').forEach(b=> b.onclick = ()=>{ plansTab = b.getAttribute('data-pl-tab'); renderPlansPage(); });
}
function renderPlansPage(){
  if(plansTab==='prepaid') return renderPrepaidPlansPage();
  const zh = LANG==='zh', body = document.getElementById('plansPageBody');
  applyPlanConfig();
  const plans = allPostpaidPlans(), use = planUseCounts();
  const dash = '<span class="muted">—</span>';
  const rows = plans.map(p=>{
    const d = p.defaults || {}, n = use.active[p.name.toUpperCase()]||0, ever = use.any[p.name.toUpperCase()]||0;
    const canDelete = !p.builtin && ever===0;
    return `<div class="pl-row${p.hidden?' hidden-plan':''}">
      <div class="pl-name"><b>${escapeHtml(p.name)}</b>${p.hidden?`<span class="pill pl-hid">${zh?'已隐藏':'Hidden'}</span>`:''}${!p.builtin?`<span class="pill pill-blue pl-new">${zh?'自己添加':'Added'}</span>`:''}</div>
      <div class="pl-fee">${fmtWon(p.fee)}</div>
      <div>${d.company?escapeHtml(d.company):dash}</div>
      <div>${d.partnerCompany?escapeHtml(d.partnerCompany):dash}</div>
      <div>${d.svcCarrierType?escapeHtml(d.svcCarrierType):dash}</div>
      <div>${d.contractLength?`${escapeHtml(String(d.contractLength))} ${zh?'天':'days'}`:dash}</div>
      <div class="pl-count">${n}</div>
      <div class="pl-act">
        <button class="btn btn-sm btn-ghost" data-pl-edit="${escapeHtml(p.name)}">${zh?'修改':'Edit'}</button>
        <button class="btn btn-sm btn-ghost" data-pl-hide="${escapeHtml(p.name)}">${p.hidden ? (zh?'显示':'Show') : (zh?'隐藏':'Hide')}</button>
        ${canDelete?`<button class="btn btn-sm btn-ghost fzl-danger" data-pl-del="${escapeHtml(p.name)}">${zh?'删除':'Delete'}</button>`:''}
      </div>
    </div>`;
  }).join('');
  body.innerHTML = plansTabsHtml() + `
    <div class="pl-top">
      <div class="section-desc" style="margin:0;max-width:760px;">${zh
        ? '这些套餐会出现在选择后付卡套餐的地方（新客户、更改套餐、编辑）。选择套餐时会自动填入月费，以及下面的公司 / 合作公司 / 通信网 / 合约期（之后仍可手动修改）。隐藏的套餐不再出现在选项里，但正在用它的客户不受影响。'
        : 'These appear wherever a postpaid plan is chosen (new customer, Change Plan, Edit). Picking one fills in its monthly price and the Company / Partner / Carrier / contract length below — still changeable by hand. A hidden plan stops appearing in the choices, but customers already on it keep it.'}</div>
      <button class="btn btn-primary" id="plAdd">＋ ${zh?'添加套餐':'Add plan'}</button>
    </div>
    <div class="pl-card">
      <div class="pl-row pl-head"><div>${zh?'套餐':'Plan'}</div><div>${zh?'月费':'Monthly price'}</div><div>${zh?'公司':'Company'}</div><div>${zh?'合作公司':'Partner'}</div><div>${zh?'通信网':'Carrier type'}</div><div>${zh?'合约期':'Contract'}</div><div class="pl-count">${zh?'在用客户':'Customers'}</div><div></div></div>
      ${rows}
    </div>`;
  wirePlansTabs(body);
  body.querySelector('#plAdd').onclick = ()=> openPlanModal(null);
  body.querySelectorAll('[data-pl-edit]').forEach(b=> b.onclick = ()=> openPlanModal(b.getAttribute('data-pl-edit')));
  body.querySelectorAll('[data-pl-hide]').forEach(b=> b.onclick = ()=>{
    const name = b.getAttribute('data-pl-hide'), cfg = planConfig();
    cfg.hidden = cfg.hidden.includes(name) ? cfg.hidden.filter(x=> x!==name) : cfg.hidden.concat([name]);
    savePlanConfig(cfg); toast(cfg.hidden.includes(name) ? (zh?`已隐藏 ${name}`:`${name} hidden`) : (zh?`已显示 ${name}`:`${name} shown again`)); renderPlansPage(); });
  body.querySelectorAll('[data-pl-del]').forEach(b=> b.onclick = ()=>{
    const name = b.getAttribute('data-pl-del');
    if(!confirm(zh?`删除套餐「${name}」？`:`Delete the plan "${name}"?`)) return;
    const cfg = planConfig(); cfg.added = cfg.added.filter(p=> p.name!==name); delete cfg.fees[name]; delete cfg.defaults[name]; cfg.hidden = cfg.hidden.filter(x=> x!==name);
    savePlanConfig(cfg); toast(zh?'已删除':'Plan deleted'); renderPlansPage(); });
}
/* Add / edit a plan. Editing a built-in plan changes its price / defaults (name stays: it's on
   customers' records). A plan you added can be renamed while no customer has used it yet. */
function openPlanModal(name){
  const zh = LANG==='zh';
  const plan = name ? allPostpaidPlans().find(p=> p.name===name) : null;
  const d = (plan && plan.defaults) || {};
  const used = plan ? (planUseCounts().any[plan.name.toUpperCase()]||0) : 0;
  const nameLocked = false; // any plan can be renamed; customers on it are renamed with it
  let ov = document.getElementById('planOverlay');
  if(!ov){ ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'planOverlay'; document.body.appendChild(ov); }
  const sel = (id, opts, val, blank)=> `<select id="${id}" class="pl-input"><option value="">${blank}</option>${opts.map(o=> `<option value="${escapeHtml(String(o))}"${String(o)===String(val||'')?' selected':''}>${escapeHtml(String(o))}${id==='plContract'?(zh?' 天':' days'):''}</option>`).join('')}</select>`;
  const none = zh?'（不自动填）':'(leave empty)';
  ov.innerHTML = `<div class="modal" style="max-width:520px;">
    <div class="modal-head"><div class="modal-title">${plan ? (zh?'修改套餐':'Edit plan') : (zh?'添加套餐':'Add a plan')}</div><button class="modal-close" data-pl-close>✕</button></div>
    <div class="modal-body">
      <div class="pl-form">
        <div class="form-field pl-full"><label>${zh?'套餐名称':'Plan name'}</label>
          <input id="plName" class="pl-input" value="${plan?escapeHtml(plan.name):''}" placeholder="${zh?'例如 5G EASY S':'e.g. 5G EASY S'}" ${nameLocked?'disabled':''} autocomplete="off">
          ${used?`<div class="pl-hint">${zh?`改名后，${used} 条客户记录（现在和以前的）也会一起改成新名称`:`If you rename it, the ${used} customer record${used>1?'s':''} on this plan (current and past) change to the new name too`}</div>`:''}</div>
        <div class="form-field pl-full"><label>${zh?'月费（₩）':'Monthly price (₩)'}</label>
          <input id="plFee" class="pl-input" type="number" min="0" step="10" value="${plan?plan.fee:''}" placeholder="22000"></div>
        <div class="form-field"><label>${zh?'公司':'Company'}</label>${sel('plCompany', POSTPAID_COMPANIES, d.company, none)}</div>
        <div class="form-field"><label>${zh?'合作公司':'Partner company'}</label>${sel('plPartner', POSTPAID_PARTNER_COMPANIES, d.partnerCompany, none)}</div>
        <div class="form-field"><label>${zh?'通信网':'Carrier type'}</label>${sel('plCarrier', POSTPAID_CARRIER_TYPES, d.svcCarrierType, none)}</div>
        <div class="form-field"><label>${zh?'合约期':'Contract length'}</label>${sel('plContract', POSTPAID_CONTRACT_DAYS, d.contractLength, none)}</div>
      </div>
      <div class="pl-hint" style="margin-top:6px;">${zh?'选择这个套餐时会自动填入这些（之后仍可手动修改）':'Picking this plan fills these in (still changeable by hand)'}</div>
      <div id="plErr" class="pl-err"></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-pl-close>${zh?'返回':'Back'}</button><button class="btn btn-primary" id="plSave">${zh?'保存':'Save'}</button></div>
  </div>`;
  const close = ()=> ov.classList.remove('show');
  ov.querySelectorAll('[data-pl-close]').forEach(b=> b.onclick = close);
  ov.onclick = e=>{ if(e.target===ov) close(); };
  ov.querySelector('#plSave').onclick = ()=>{
    const err = m=>{ ov.querySelector('#plErr').textContent = m; };
    const newName = (ov.querySelector('#plName').value||'').trim().replace(/\s+/g,' ');
    const fee = Math.round(Number(ov.querySelector('#plFee').value));
    const defs = {company: ov.querySelector('#plCompany').value, partnerCompany: ov.querySelector('#plPartner').value,
      svcCarrierType: ov.querySelector('#plCarrier').value, contractLength: ov.querySelector('#plContract').value};
    if(!newName) return err(zh?'请输入套餐名称':'Type the plan name');
    if(!(fee>0)) return err(zh?'请输入月费':'Type the monthly price');
    const clash = allPostpaidPlans().find(p=> p.name.toUpperCase()===newName.toUpperCase() && (!plan || p.name!==plan.name));
    if(clash) return err(zh?`已经有「${clash.name}」这个套餐了`:`There's already a plan called "${clash.name}"`);
    const cfg = planConfig();
    const renaming = !!plan && newName!==plan.name;
    if(renaming && used && !confirm(zh ? `把「${plan.name}」改名为「${newName}」？\n${used} 条客户记录也会改成新名称。` : `Rename "${plan.name}" to "${newName}"?\n${used} customer record${used>1?'s':''} on this plan will change to the new name too.`)) return;
    if(!plan){
      cfg.added.push(Object.assign({name:newName, fee}, defs));
    } else if(plan.builtin){
      if(renaming){ if(newName===plan.origName) delete cfg.renamed[plan.origName]; else cfg.renamed[plan.origName] = newName; }
      delete cfg.fees[plan.name]; delete cfg.defaults[plan.name];
      cfg.fees[newName] = fee; cfg.defaults[newName] = defs;
    } else {
      const a = cfg.added.find(p=> p.name===plan.name);
      if(a) Object.assign(a, {name:newName, fee}, defs);
    }
    if(renaming){
      cfg.hidden = cfg.hidden.map(x=> x===plan.name ? newName : x);
      // every customer record on the old name (current and past) moves to the new name
      const old = plan.name.toUpperCase();
      DB.services.forEach(s=>{ if(s.type==='postpaid' && String(s.plan||'').trim().toUpperCase()===old) s.plan = newName; });
    }
    savePlanConfig(cfg);
    close(); toast(plan ? (zh?'套餐已更新':'Plan updated') : (zh?`已添加 ${newName}`:`${newName} added`));
    if(currentPage==='plans') renderPlansPage();
  };
  ov.classList.add('show');
  setTimeout(()=> (nameLocked ? ov.querySelector('#plFee') : ov.querySelector('#plName')).focus(), 40);
}

/* ---- Prepaid tab of the Plans page ---- */
function prepaidUseCounts(){
  const active = {}, any = {};
  DB.services.forEach(s=>{ if(s.type!=='prepaid') return; const k = Number(s.durationDays)||0; if(!k) return;
    any[k] = (any[k]||0) + 1; if(s.isActive) active[k] = (active[k]||0) + 1; });
  return {active, any};
}
function renderPrepaidPlansPage(){
  const zh = LANG==='zh', body = document.getElementById('plansPageBody');
  applyPrepaidPlanConfig();
  const plans = allPrepaidPlans(), use = prepaidUseCounts();
  const dd = n=> `${n} ${zh?'天':(n===1?'day':'days')}`;
  const rows = plans.map(p=>{
    const n = use.active[p.days]||0, ever = use.any[p.days]||0;
    return `<div class="pl-row pl-row-pre${p.hidden?' hidden-plan':''}">
      <div class="pl-name"><b>${dd(p.days)}</b>${p.hidden?`<span class="pill pl-hid">${zh?'已隐藏':'Hidden'}</span>`:''}${!p.builtin?`<span class="pill pill-blue pl-new">${zh?'自己添加':'Added'}</span>`:''}</div>
      <div class="pl-fee">${fmtWon(p.price)}</div>
      <div class="muted">${zh?'新客户 · 更改套餐':'New customer · Change plan'}${PORT_PLAN_DAYS.includes(p.days)?' · 번호이동':''}</div>
      <div class="pl-count">${n}</div>
      <div class="pl-act">
        <button class="btn btn-sm btn-ghost" data-pp-edit="${p.days}">${zh?'修改':'Edit'}</button>
        ${p.days===90?'':`<button class="btn btn-sm btn-ghost" data-pp-hide="${p.days}">${p.hidden ? (zh?'显示':'Show') : (zh?'隐藏':'Hide')}</button>`}
        ${!p.builtin && !ever?`<button class="btn btn-sm btn-ghost fzl-danger" data-pp-del="${p.days}">${zh?'删除':'Delete'}</button>`:''}
      </div>
    </div>`;
  }).join('');
  const rc = `<div class="pl-row pl-row-pre">
      <div class="pl-name"><b>${zh?'充值':'Recharge'}</b> <span class="muted">· ${dd(30)}</span></div>
      <div class="pl-fee">${fmtWon(rechargePrice())}</div>
      <div class="muted">${zh?'老客户续费（充值按钮）':'Existing customer extending (Recharge button)'}</div>
      <div class="pl-count">—</div>
      <div class="pl-act"><button class="btn btn-sm btn-ghost" data-pp-edit="recharge">${zh?'修改':'Edit'}</button></div>
    </div>`;
  body.innerHTML = plansTabsHtml() + `
    <div class="pl-top">
      <div class="section-desc" style="margin:0;max-width:760px;">${zh
        ? '先付卡按天数区分。选择套餐时会自动填入价格（之后仍可手动修改，比如打折）。改价格只影响以后的新付款，已有记录不变。隐藏的套餐不再出现在选项里。'
        : 'Prepaid plans go by number of days. Picking one fills in its price (still changeable by hand, e.g. a discount). A new price only applies to new payments — saved records keep what was paid. A hidden plan stops appearing in the choices.'}</div>
      <button class="btn btn-primary" id="ppAdd">＋ ${zh?'添加先付卡套餐':'Add prepaid plan'}</button>
    </div>
    <div class="pl-card">
      <div class="pl-row pl-row-pre pl-head"><div>${zh?'套餐':'Plan'}</div><div>${zh?'价格':'Price'}</div><div>${zh?'用在':'Used for'}</div><div class="pl-count">${zh?'在用客户':'Customers'}</div><div></div></div>
      ${rows}${rc}
    </div>`;
  wirePlansTabs(body);
  body.querySelector('#ppAdd').onclick = ()=> openPrepaidPlanModal(null);
  body.querySelectorAll('[data-pp-edit]').forEach(b=> b.onclick = ()=> openPrepaidPlanModal(b.getAttribute('data-pp-edit')));
  body.querySelectorAll('[data-pp-hide]').forEach(b=> b.onclick = ()=>{
    const days = Number(b.getAttribute('data-pp-hide')), cfg = prepaidPlanConfig();
    const hiding = !cfg.hidden.includes(days);
    if(hiding && allPrepaidPlans().filter(p=> !p.hidden && p.days!==days).length===0){ toast(zh?'至少要留一个套餐':'Keep at least one plan showing'); return; }
    cfg.hidden = hiding ? cfg.hidden.concat([days]) : cfg.hidden.filter(x=> x!==days);
    savePrepaidPlanConfig(cfg); toast(hiding ? (zh?`已隐藏 ${days} 天`:`${days} days hidden`) : (zh?`已显示 ${days} 天`:`${days} days shown again`)); renderPlansPage(); });
  body.querySelectorAll('[data-pp-del]').forEach(b=> b.onclick = ()=>{
    const days = Number(b.getAttribute('data-pp-del'));
    if(!confirm(zh?`删除 ${days} 天套餐？`:`Delete the ${days}-day plan?`)) return;
    const cfg = prepaidPlanConfig(); cfg.added = cfg.added.filter(p=> Number(p.days)!==days); delete cfg.prices[days]; cfg.hidden = cfg.hidden.filter(x=> x!==days);
    savePrepaidPlanConfig(cfg); toast(zh?'已删除':'Plan deleted'); renderPlansPage(); });
}
/* key: a day count, 'recharge', or null for a new plan */
function openPrepaidPlanModal(key){
  const zh = LANG==='zh', isRc = key==='recharge';
  const plan = key && !isRc ? allPrepaidPlans().find(p=> p.days===Number(key)) : null;
  const used = plan ? (prepaidUseCounts().any[plan.days]||0) : 0;
  const daysLocked = isRc || (plan && (plan.builtin || used>0));
  let ov = document.getElementById('prepaidPlanOverlay');
  if(!ov){ ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'prepaidPlanOverlay'; document.body.appendChild(ov); }
  const title = isRc ? (zh?'修改充值价格':'Edit Recharge price') : plan ? (zh?'修改先付卡套餐':'Edit prepaid plan') : (zh?'添加先付卡套餐':'Add a prepaid plan');
  const lockWhy = isRc ? (zh?'充值固定 30 天':'Recharge is always 30 days')
    : plan && plan.builtin ? (zh?'基本套餐的天数不能改 — 要别的天数请添加新套餐':'A standard plan\'s days can\'t change — add a new plan for a different length')
    : used ? (zh?`已有 ${used} 条客户记录用这个天数，所以不能改`:`${used} customer record${used>1?'s':''} use this length, so it can't change`) : '';
  ov.innerHTML = `<div class="modal" style="max-width:460px;">
    <div class="modal-head"><div class="modal-title">${title}</div><button class="modal-close" data-pp-close>✕</button></div>
    <div class="modal-body">
      <div class="pl-form">
        <div class="form-field pl-full"><label>${zh?'天数':'Number of days'}</label>
          <input id="ppDays" class="pl-input" type="number" min="1" max="730" step="1" value="${isRc?30:plan?plan.days:''}" placeholder="${zh?'例如 180':'e.g. 180'}" ${daysLocked?'disabled':''}>
          ${lockWhy?`<div class="pl-hint">${lockWhy}</div>`:''}</div>
        <div class="form-field pl-full"><label>${zh?'价格（₩）':'Price (₩)'}</label>
          <input id="ppPrice" class="pl-input" type="number" min="0" step="100" value="${isRc?rechargePrice():plan?plan.price:''}" placeholder="30000"></div>
      </div>
      <div class="pl-hint" style="margin-top:6px;">${zh?'新价格只用于以后的付款，已有客户记录不变':'The new price is used for new payments only — saved customer records don\'t change'}</div>
      <div id="ppErr" class="pl-err"></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-pp-close>${zh?'返回':'Back'}</button><button class="btn btn-primary" id="ppSave">${zh?'保存':'Save'}</button></div>
  </div>`;
  const close = ()=> ov.classList.remove('show');
  ov.querySelectorAll('[data-pp-close]').forEach(b=> b.onclick = close);
  ov.onclick = e=>{ if(e.target===ov) close(); };
  ov.querySelector('#ppSave').onclick = ()=>{
    const err = m=>{ ov.querySelector('#ppErr').textContent = m; };
    const days = Math.round(Number(ov.querySelector('#ppDays').value));
    const price = Math.round(Number(ov.querySelector('#ppPrice').value));
    if(!(days>0 && days<=730)) return err(zh?'请输入天数（1–730）':'Type the number of days (1–730)');
    if(!(price>0)) return err(zh?'请输入价格':'Type the price');
    const cfg = prepaidPlanConfig();
    if(isRc){ cfg.recharge = price===BUILTIN_RECHARGE_PRICE ? null : price; }
    else {
      const clash = allPrepaidPlans().find(p=> p.days===days && (!plan || p.days!==plan.days));
      if(clash) return err(zh?`已经有 ${days} 天的套餐了`:`There's already a ${days}-day plan`);
      if(!plan){ cfg.added.push({days, price}); }
      else if(plan.builtin){ const b = BUILTIN_PREPAID_PLANS.find(x=> x.days===plan.days); if(b && b.price===price) delete cfg.prices[plan.days]; else cfg.prices[plan.days] = price; }
      else {
        const a = cfg.added.find(p=> Number(p.days)===plan.days);
        if(a){ if(days!==plan.days){ cfg.hidden = cfg.hidden.map(x=> x===plan.days ? days : x); delete cfg.prices[plan.days]; } a.days = days; a.price = price; }
      }
    }
    savePrepaidPlanConfig(cfg);
    close(); toast(plan||isRc ? (zh?'已更新':'Price updated') : (zh?`已添加 ${days} 天`:`${days}-day plan added`));
    if(currentPage==='plans') renderPlansPage();
  };
  ov.classList.add('show');
  setTimeout(()=> (daysLocked ? ov.querySelector('#ppPrice') : ov.querySelector('#ppDays')).focus(), 40);
}
