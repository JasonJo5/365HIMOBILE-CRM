/* 365Himobile CRM - js/03-screens.js: Page shell, Dashboard, search, Sheet View, AI Insights.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* ---------------- rendering: shell ---------------- */
const NAV_ITEMS = [
  {key:'dashboard', icon:'grid', label:'nav.dashboard'},
  // "Customers" as a standalone page was merged into Sheet View (which now has its own
  // search/filters plus Inactive/Duplicate tabs) — no longer a separate nav destination
  {key:'sheet', icon:'sheet', label:'nav.sheet'},
  {key:'ai', icon:'sparkle', label:'nav.ai'},
  {key:'reminders', icon:'clock', label:'nav.reminders'},
  {key:'freeze', icon:'snow', label:'nav.freeze'},
  // (Orders page retired 2026-11-11 — Sheet View lists every plan; other services and edits live in each customer's profile)
  {key:'reports', icon:'chart', label:'nav.reports'},
  {key:'templates', icon:'printer', label:'nav.templates'},
  {key:'plans', icon:'tag', label:'nav.plans'},
  {key:'io', icon:'cloud', label:'nav.io'},
];
const ICONS = {
  grid:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
  user:'<circle cx="12" cy="8" r="3.4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M4.5 20c1.5-4 5-5.5 7.5-5.5S18 16 19.5 20" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  clock:'<circle cx="12" cy="12" r="8.4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  chart:'<path d="M4 20V10M11 20V4M18 20v-7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  calc:'<rect x="5" y="3" width="14" height="18" rx="2.5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15v2.5M8.5 18h.01M12 18h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  cloud:'<path d="M7 18a4 4 0 010-8 5 5 0 019.6-1.5A3.5 3.5 0 0117.5 15H17M9 18h8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  printer:'<path d="M7 8V4h10v4M7 17h10v4H7v-4zM5 8h14a2 2 0 012 2v5h-3M5 15H2v-5a2 2 0 012-2h0" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>',
  sheet:'<rect x="4" y="4" width="16" height="16" rx="2" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M4 10h16M9 4v16" stroke="currentColor" stroke-width="1.6"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8L3 12z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/><circle cx="7.5" cy="8.5" r="1.4" fill="currentColor"/>',
  snow:'<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9 4.5l3 2 3-2M9 19.5l3-2 3 2" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  sparkle:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" stroke="currentColor" stroke-width="1.2" fill="none" stroke-linejoin="round"/>',
};
let currentPage = 'dashboard';
let reminderTab = 'today';
let reminderSignupMonth = 'all'; // used only by the "expiring" tab's filters
let reminderDurationFilter = 'all';
let reminderNationalityFilter = 'all';
let reminderStatusFilter = 'all'; // 'all' | 'expired' | 'expiring_soon' | 'active'

function renderNav(){
  // badge = due today + this week only; overdue / old backlog lives in its own tabs, and
  // postpaid over-contract in its own tab (see remBadgeCount)
  const dueSoonCount = remBadgeCount();
  const nav = document.getElementById('navMenu');
  nav.innerHTML = NAV_ITEMS.map(it=>{
    // Freeze SIM: badge = frozen SIMs whose freeze ends within 3 days (time to tell the customer)
    const fzSoon = it.key==='freeze' ? freezeEndingSoonCount() : 0;
    const badge = it.key==='reminders' && dueSoonCount>0 ? `<span class="nav-badge">${dueSoonCount}</span>`
      : (fzSoon>0 ? `<span class="nav-badge">${fzSoon}</span>` : '');
    return `<a class="nav-item ${currentPage===it.key?'active':''}" data-nav="${it.key}"><svg viewBox="0 0 24 24">${ICONS[it.icon]}</svg><span data-i18n="${it.label}">${t(it.label)}</span>${badge}</a>`;
  }).join('');
}

function goTo(page){
  if(page==='orders') page = 'sheet'; // Orders page retired 2026-11-11 — old links/saved state land on Sheet View
  if(page==='daily'){ reportView = 'closing'; page = 'reports'; } // Daily closing lives in Reports now (Closing tab)
  currentPage = page;
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-'+page).classList.add('active');
  document.getElementById('pageTitle').textContent = t('nav.'+page);
  document.getElementById('pageSub').textContent = t('sub.'+page);
  renderNav();
  renderPage(page);
  document.getElementById('sidebar').classList.remove('open');
  window.scrollTo(0,0);
}

/* "Updated on another computer" button — shown when the 15-second background check brought in
   changes but the screen was deliberately not redrawn (Sheet View / someone mid-edit). Pressing
   it redraws the current page, keeping the scroll position; any redraw hides it again. */
function showRemoteUpdatePill(){
  let el = document.getElementById('remoteUpdatePill');
  if(!el){
    el = document.createElement('button');
    el.type = 'button'; el.id = 'remoteUpdatePill'; el.className = 'remote-update-pill';
    el.addEventListener('click', ()=>{
      const wrap = document.querySelector('#page-'+currentPage+' .tbl-wrap');
      const x = wrap ? wrap.scrollLeft : 0, y = wrap ? wrap.scrollTop : 0, wy = window.scrollY;
      renderPage(currentPage);
      const wrap2 = document.querySelector('#page-'+currentPage+' .tbl-wrap');
      if(wrap2){ wrap2.scrollLeft = x; wrap2.scrollTop = y; }
      window.scrollTo(0, wy);
    });
    document.body.appendChild(el);
  }
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5"/></svg>'
    + escapeHtml(LANG==='zh' ? '其他电脑已更新数据 · 点击刷新' : 'Updated on another computer · Refresh');
  el.style.display = '';
}
function hideRemoteUpdatePill(){ const el = document.getElementById('remoteUpdatePill'); if(el) el.style.display = 'none'; }
function renderPage(page){
  hideRemoteUpdatePill();
  if(page==='dashboard') renderDashboard();
  if(page==='customers') renderCustomers();
  if(page==='sheet') renderSheetPage();
  if(page==='ai') renderAIPage();
  if(page==='reminders') renderReminders();
  if(page==='freeze') renderFreezePage();
  if(page==='plans') renderPlansPage();
  if(page==='reports') renderReports();
  if(page==='daily') renderDailyClosing();
  if(page==='templates') renderTemplates();
  if(page==='io') renderIO();
}

function applyStaticI18n(){
  document.querySelectorAll('[data-i18n]').forEach(el=>{ el.textContent = t(el.getAttribute('data-i18n')); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el=>{ el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
  document.querySelectorAll('[data-i18n-title]').forEach(el=>{ el.setAttribute('title', t(el.getAttribute('data-i18n-title'))); });
  document.querySelectorAll('.lang-btn').forEach(b=> b.classList.toggle('active', b.dataset.lang===LANG));
  populateStaticSelects();
}

/* Every address a customer has ever had, remembered as browser-native autocomplete — most
   useful for repeat addresses like shared dorms/apartments where several customers from the
   same university end up typing the exact same thing. Newest-used first, since that's most
   likely to be relevant again soon. */
// Always-available address, in addition to whatever customers have actually used before —
// useful for a common/default address (e.g. the store's own) that should be suggested even
// before any customer record has it.
const DEFAULT_ADDRESS_SUGGESTIONS = ['대전시 동구 동대전로 171'];
/* A real dropdown, matching the style of Carrier Type / Handled By — pass the address of
   whichever customer is currently being edited (if any) so their existing address is always
   included as an option, even if it's unique and not otherwise in the list. Without this,
   opening an existing customer for editing would silently show/select the wrong address the
   moment the dropdown defaults to its first option. */
function populateAddressSuggestions(currentValue){
  const seen = new Set();
  const addresses = [];
  const cur = (currentValue||'').trim();
  if(cur){ seen.add(cur); addresses.push(cur); }
  DEFAULT_ADDRESS_SUGGESTIONS.forEach(a=>{ if(a && !seen.has(a)){ seen.add(a); addresses.push(a); } });
  [...DB.customers].sort((a,b)=> new Date(customerJoinDate(b)||0)-new Date(customerJoinDate(a)||0)).forEach(c=>{
    const addr = (c.address||'').trim();
    if(addr && !seen.has(addr)){ seen.add(addr); addresses.push(addr); }
  });
  if(!addresses.length) addresses.push('');
  document.getElementById('f_address').innerHTML = addresses.map(a=>`<option value="${escapeHtml(a)}">${escapeHtml(a)||'—'}</option>`).join('');
}
function populateStaticSelects(){
  // nationality is now free-text (f_nationality input) — no options to populate
  const fr = document.getElementById('f_referral');
  fr.innerHTML = REFERRALS_KEY.map(k=>`<option value="${k}">${REFERRALS_LABEL[LANG][k]}</option>`).join('');
  const fp = document.getElementById('f_planType');
  fp.innerHTML = PLAN_TYPES.map(([k,l])=>`<option value="${k}">${t(l)}</option>`).join('');
  // order form
  const ot = document.getElementById('o_type');
  ot.innerHTML = SERVICE_TYPES.map(k=>`<option value="${k}">${t('type.'+k)}</option>`).join('');
  const os = document.getElementById('o_status');
  os.innerHTML = STATUSES.map(k=>`<option value="${k}">${t('status.'+k)}</option>`).join('');
  const opm = document.getElementById('o_paymentMethod');
  // Same payment list as the rest of the CRM (customer form, Sheet View, reports). The old
  // separate list here (cash/transfer/card/kakaopay/other) didn't contain alipay / wechat /
  // bank transfer, so opening Edit Order on those customers and saving wiped the method.
  // Legacy values from that old list are still offered so older records keep theirs.
  const payOpts = [...PAYMENT_METHODS, ...PAY_METHODS.filter(k=>!PAYMENT_METHODS.includes(k))];
  opm.innerHTML = `<option value="">—</option>` + payOpts.map(k=>{ const lbl = t('pay.'+k); return `<option value="${escapeHtml(k)}">${escapeHtml(lbl==='pay.'+k ? k : lbl)}</option>`; }).join('');
  // filters — preserve whatever the user already had selected when rebuilding option labels
  // (this is what silently broke the nationality filter: it used to reset to blank on every render)
  const custNat = document.getElementById('custNationalityFilter');
  { const prev = custNat.value; custNat.innerHTML = `<option value="">${t('filter.allNationalities')}</option>` + NATIONALITIES.map(n=>`<option value="${n}">${n}</option>`).join(''); custNat.value = prev; }
  const orderType = document.getElementById('orderTypeFilter');
  if(orderType){ const prev = orderType.value; orderType.innerHTML = `<option value="">${t('filter.allTypes')}</option>` + SERVICE_TYPES.map(k=>`<option value="${k}">${t('type.'+k)}</option>`).join(''); orderType.value = prev; }
  const orderStatus = document.getElementById('orderStatusFilter');
  if(orderStatus){ const prev = orderStatus.value; orderStatus.innerHTML = `<option value="">${t('filter.allStatus')}</option>` + STATUSES.map(k=>`<option value="${k}">${t('status.'+k)}</option>`).join(''); orderStatus.value = prev; }
}

/* ---------------- DASHBOARD ---------------- */
function renderDashboard(){
  const custs = DB.customers;
  const svcs = DB.services;
  const zh = LANG==='zh';

  // postpaid over-contract has its own calm tab and must never count as "due" here
  const reminders = buildReminders().filter(r=>r.uiStatus==='pending' && r.type!=='contract_end');

  // ---- fair month comparison: this month so far vs the SAME days of last month
  // (comparing a half-finished month against a whole one always looked like a big drop)
  const today = todayISO(), dayOfMonth = Number(today.slice(8,10));
  const monthStr = localMonthKey(0), lastMonthStr = localMonthKey(-1);
  const lastMonthDays = new Date(Number(lastMonthStr.slice(0,4)), Number(lastMonthStr.slice(5,7)), 0).getDate();
  const lastMonthCut = lastMonthStr+'-'+pad2(Math.min(dayOfMonth, lastMonthDays));
  const inThisMonth = s=> s.activationDate && s.activationDate.slice(0,7)===monthStr && s.activationDate<=today;
  const inLastMonthSoFar = s=> s.activationDate && s.activationDate.slice(0,7)===lastMonthStr && s.activationDate<=lastMonthCut;
  const revOf = list=> list.reduce((a,s)=>a+totalRevenueFor(s),0);
  const thisSvcs = svcs.filter(inThisMonth), lastSvcs = svcs.filter(inLastMonthSoFar);
  const monthRevenue = revOf(thisSvcs), lastRevenue = revOf(lastSvcs);
  const revPre = revOf(thisSvcs.filter(s=>s.type!=='postpaid')), revPost = revOf(thisSvcs.filter(s=>s.type==='postpaid'));
  // "new this month" = customers with any plan activated this month (signups, recharges, switches)
  const custIds = list=> new Set(list.map(s=>s.customerId).filter(id=>getCustomer(id)));
  const newIds = custIds(thisSvcs), newLastIds = custIds(lastSvcs);
  const newPre = [...newIds].filter(id=>(getCustomer(id).subType||'prepaid')==='prepaid').length;
  const vsLabel = zh ? '较上月同期' : 'vs same days last month';
  const deltaHtml = d => d.na ? `<span class="muted">${zh?'上月同期无数据':'no data for last month yet'}</span>`
    : (d.isNew ? `<span class="up">${t('stat.newActivity')}</span>` : `<span class="${d.up?'up':'down'}">${d.up?'↑':'↓'} ${d.pct}%</span> ${vsLabel}`);

  document.getElementById('pageTitle').textContent = zh ? '仪表盘' : 'Dashboard';
  const heroTitle = document.getElementById('dashHeroTitle');
  if(heroTitle) heroTitle.innerHTML = `${escapeHtml(dashGreetingText())} <span class="dh-count">· ${zh ? '共 '+custs.length+' 位客户' : custs.length+' customers'}</span>`;
  document.getElementById('pageSub').textContent = new Date().toLocaleDateString(zh?'zh-CN':'en-US',{year:'numeric',month:'long',day:'numeric',weekday:'long'});

  // ---- 4 key figures
  let activePre = 0, activePost = 0;
  custs.forEach(c=>{ const a = activeSubscriptionFor(c.id); if(a && a.type==='prepaid') activePre++; else if(a && a.type==='postpaid') activePost++; });
  const unpaidCusts = new Set(svcs.filter(s=>unpaidOf(s)>0).map(s=>s.customerId));
  const outstandingTotal = svcs.reduce((a,s)=>a+unpaidOf(s),0);
  const kpis = [
    {label:t('stat.revenueMonth'), value:fmtWon(monthRevenue), sub:deltaHtml(computeDelta(monthRevenue, lastRevenue)),
     foot: `${t('opt.prepaidShort')} ${fmtWonShort(revPre)} · ${t('opt.postpaidShort')} ${fmtWonShort(revPost)}`, go:'reports', icon:'<path d="M12 6v12M9 9.5c0-1 1-1.8 3-1.8s3 .8 3 1.8-1 1.5-3 2-3 1-3 2 1 1.8 3 1.8 3-.8 3-1.8M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/>', tone:'green'},
    {label:t('stat.newThisMonth'), value:newIds.size, sub:deltaHtml(computeDelta(newIds.size, newLastIds.size)),
     foot: `${newPre} ${t('opt.prepaidShort')} · ${newIds.size-newPre} ${t('opt.postpaidShort')}`, go:'sheet:all', icon:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6"/>', tone:'blue'},
    {label: zh?'在用客户':'Active customers', value: activePre+activePost, sub:`<span class="muted">${zh?'当前有有效套餐':'with a plan running now'}</span>`,
     foot: `${activePre} ${t('opt.prepaidShort')} · ${activePost} ${t('opt.postpaidShort')}`, go:'sheet:all', icon:'<path d="M5 12l5 5 9-10"/>', tone:'violet'},
    {label:t('stat.outstanding'), value:fmtWon(outstandingTotal), sub:`<span class="muted">${zh?`${unpaidCusts.size} 位客户未付清`:`${unpaidCusts.size} customer${unpaidCusts.size===1?'':'s'} with a balance`}</span>`,
     foot: zh?'点击查看名单':'Click to see who', go:'sheet:all:unpaid', icon:'<path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>', tone: outstandingTotal>0?'red':'gray'},
  ];
  const kSvg = p=> `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  document.getElementById('dashStats').innerHTML = kpis.map(k=>`
    <button type="button" class="card dash-kpi tone-${k.tone}" data-dash-go="${k.go}">
      <span class="dash-kpi-top"><span class="dash-kpi-label">${k.label}</span><span class="dash-kpi-ic">${kSvg(k.icon)}</span></span>
      <span class="dash-kpi-value">${k.value}</span>
      <span class="dash-kpi-delta">${k.sub}</span>
      <span class="dash-kpi-foot">${k.foot}</span>
    </button>`).join('');
  document.querySelectorAll('#dashStats [data-dash-go]').forEach(card=> card.addEventListener('click', ()=>{
    const [where, tab, sort] = card.dataset.dashGo.split(':');
    if(where==='reports'){ goTo('reports'); return; }
    sheetTypeTab = tab || 'all';
    const so = document.getElementById('sheetSortOrder'); if(so) so.value = sort || '';
    goTo('sheet');
  }));

  // ---- duplicate customers: a calm notice, not an alarm
  const dupeGroups = getDuplicateGroups();
  const dupeBanner = document.getElementById('dashDupeBanner');
  if(dupeGroups.length){
    dupeBanner.style.display = '';
    const n = dupeGroups.reduce((a,g)=>a+g.length,0);
    const txt = zh ? `发现 ${dupeGroups.length} 组可能重复的客户（共 ${n} 位）`
                   : `${dupeGroups.length} possible duplicate${dupeGroups.length===1?'':'s'} found (${n} customer profiles) — worth a quick check`;
    dupeBanner.innerHTML = `<div class="dash-notice">
      <span class="dash-notice-ic">${kSvg('<circle cx="9" cy="8" r="3.5"/><circle cx="16" cy="9" r="3"/><path d="M3 20c.8-3.3 3.2-5 6-5s5.2 1.7 6 5M15 15c2.5 0 4.6 1.4 5.5 4"/>')}</span>
      <span class="dash-notice-txt">${escapeHtml(txt)}</span>
      <button class="btn btn-sm btn-ghost" id="dashDupeBannerBtn">${t('dash.dupeBannerBtn')}</button>
    </div>`;
    document.getElementById('dashDupeBannerBtn').addEventListener('click', ()=>{ sheetTypeTab='dupes'; goTo('sheet'); });
  } else dupeBanner.style.display = 'none';

  // ---- today's follow-ups (top 5) and the hero tiles
  const prio = {today:0, overdue:1, week:2};
  const due = reminders.filter(r=> prio[remBucket(r)]!==undefined)
    .sort((a,b)=> prio[remBucket(a)]-prio[remBucket(b)] || (remBucket(a)==='overdue' ? b.daysLeft-a.daysLeft : a.daysLeft-b.daysLeft));
  const renewalsSoon = getUpcomingRenewals(30);
  renderDashTodayStrip(reminders, renewalsSoon);
  document.getElementById('dashFollowups').innerHTML = due.length
    ? due.slice(0,5).map(r=>renderFollowRow(r)).join('') + (due.length>5 ? `<a class="dash-more" data-nav="reminders">${zh?`还有 ${due.length-5} 项 →`:`+ ${due.length-5} more →`}</a>` : '')
    : emptyState();

  // ---- opportunities preview (AI Insights groups)
  renderDashOpportunities();

  // ---- revenue trend, prepaid + postpaid stacked
  document.getElementById('dashTrendTitle').textContent = zh ? '营收趋势' : 'Revenue trend';
  document.getElementById('dashTrendDesc').textContent = zh ? '近6个月 · 先付与后付' : 'Last 6 months · prepaid and postpaid';
  renderRevenueTrend();

  document.getElementById('dashPaymentToday').innerHTML = paymentBreakdownHtml(svcs.filter(s=>s.type==='prepaid' && s.activationDate===today),
    zh?'今天还没有先付记录':'No prepaid signups yet today');

  // contract renewals (postpaid ending within 30 days)
  renderContractRenewals(renewalsSoon);

  // win-back list (customers with no active subscription, most recently ended first)
  renderWinback();

  // revenue trend, last 6 months
  renderRevenueTrend();

  // cancellation reasons, last 6 months
  renderCancelReasons();

  // recent customers table (by most recent service activation)
  const recentSvcs = [...svcs].sort((a,b)=> new Date(b.activationDate||0)-new Date(a.activationDate||0)).slice(0,6);
  document.getElementById('dashRecentBody').innerHTML = recentSvcs.map(s=>{
    const c = getCustomer(s.customerId); if(!c) return '';
    const st = computedStatus(s);
    return `<tr class="row-click" data-open-customer="${c.id}">
      <td class="name-cell" title="${escapeHtml(c.name)}"><span class="avatar">${initials(c.name)}</span><span class="name-text">${escapeHtml(c.name)}</span></td>
      <td>${s.number||'—'}</td>
      <td>${t('type.'+s.type)}</td>
      <td>${escapeHtml(s.carrier||'—')}</td>
      <td class="nowrap">${fmtDate(s.activationDate)}</td>
      <td><span class="pill ${statusPillClass(st)}">${t('status.'+st)}</span></td>
    </tr>`;
  }).join('') || `<tr><td colspan="6">${emptyState()}</td></tr>`;

  // nationality + referral bar charts
  renderBarChart('chartNationality', groupCount(custs,'nationality'));
  renderBarChart('chartReferral', groupCount(custs,'referral', k=>REFERRALS_LABEL[LANG][k]||k));

  bindRowOpens();
}

/* Dashboard: the AI Insights groups at a glance — click one to open that list */
function renderDashOpportunities(){
  const el = document.getElementById('dashOpportunities'); if(!el || typeof aiAllGroups!=='function') return;
  document.getElementById('dashOppTitle').textContent = LANG==='zh' ? '商机' : 'Opportunities';
  document.getElementById('dashOppDesc').textContent = LANG==='zh' ? '来自 AI 洞察 · 尚未联系的客户' : 'From AI Insights · not contacted yet';
  const groups = aiAllGroups();
  el.innerHTML = AI_GROUPS.map(g=>{
    const n = groups[g.key].filter(x=>{ const ci = aiContactInfo(g.key, x.service); return !(ci && ci.quiet); }).length;
    return `<button type="button" class="dash-opp${n?'':' zero'}" data-dash-opp="${g.key}" style="--ac:${g.color};--acbg:${g.bg};">
      <span class="dash-opp-ic">${aiSvg(g.icon)}</span><span class="dash-opp-l">${escapeHtml(aiT('g_'+g.key))}</span><b>${n}</b><span class="dash-opp-go">→</span>
    </button>`;
  }).join('');
  el.querySelectorAll('[data-dash-opp]').forEach(b=> b.addEventListener('click', ()=>{ aiGroup = b.dataset.dashOpp; goTo('ai'); }));
}
/* postpaid customers whose active subscription expires within `days` days */
function getUpcomingRenewals(days){
  return DB.customers.map(c=>({c, svc:activeSubscriptionFor(c.id)}))
    .filter(({svc})=> svc && svc.type==='postpaid' && svc.expiryDate && isIsoDate(svc.expiryDate))
    .map(({c,svc})=>({c, svc, daysLeft:daysBetween(todayISO(), svc.expiryDate)}))
    .filter(x=> x.daysLeft>=0 && x.daysLeft<=days)
    .sort((a,b)=> a.daysLeft-b.daysLeft);
}
function renderContractRenewals(list){
  const el = document.getElementById('dashRenewals');
  if(!list.length){ el.innerHTML = `<div class="empty-state"><b>${t('dash.renewals.emptyTitle')}</b>${t('dash.renewals.emptyDesc')}</div>`; return; }
  el.innerHTML = list.slice(0,5).map(({c,svc,daysLeft})=>`
    <div class="mini-row row-click" data-open-customer="${c.id}">
      <div>
        <div class="mini-row-name">${escapeHtml(c.name)}</div>
        <div class="mini-row-sub">${escapeHtml(svc.plan||svc.carrier||'')} · ${fmtDate(svc.expiryDate)}</div>
      </div>
      <span class="pill ${daysLeft<=7?'pill-red':'pill-orange'}">${oneDay(daysLeft+' '+t('detail.days'))}</span>
    </div>`).join('');
  bindRowOpens();
}

/* customers whose most recent subscription was cancelled/ended and never replaced */
function getWinbackCustomers(){
  return DB.customers.filter(c=>!activeSubscriptionFor(c.id))
    .map(c=>{ const h = subscriptionHistoryFor(c.id); return {c, last: h[0]||null}; })
    .filter(x=>x.last) // only customers who actually HAD a subscription before
    .sort((a,b)=> (b.last.endedSeq||0)-(a.last.endedSeq||0));
}
function renderWinback(){
  const list = getWinbackCustomers();
  const el = document.getElementById('dashWinback');
  const viewAllBtn = document.getElementById('dashWinbackViewAll');
  viewAllBtn.style.display = list.length>5 ? '' : 'none';
  if(!list.length){ el.innerHTML = `<div class="empty-state"><b>${t('dash.winback.emptyTitle')}</b>${t('dash.winback.emptyDesc')}</div>`; return; }
  el.innerHTML = list.slice(0,5).map(({c,last})=>`
    <div class="mini-row row-click" data-open-customer="${c.id}">
      <div>
        <div class="mini-row-name">${escapeHtml(c.name)}</div>
        <div class="mini-row-sub">${escapeHtml(last.plan||last.carrier||'')} · ${t('reason.'+(last.changeReason||'other'))}</div>
      </div>
      <span class="pill pill-gray">${fmtDate(last.endedAt)}</span>
    </div>`).join('');
  bindRowOpens();
}
document.getElementById('dashWinbackViewAll').addEventListener('click', ()=>{
  sheetTypeTab = 'inactive';
  goTo('sheet');
});

/* revenue trend: last 6 months of actual received payments */
function renderRevenueTrend(){
  const months = [];
  const now = new Date();
  for(let i=5;i>=0;i--){
    months.push(localMonthKey(-i));
  }
  const cur = localMonthKey(0);
  const pre = LANG==='zh'?'先付':'Prepaid', post = LANG==='zh'?'后付':'Postpaid';
  renderColumnChart('dashRevenueTrend', months.map(m=>{
    const inM = DB.services.filter(s=>s.activationDate && s.activationDate.slice(0,7)===m);
    const vPre = inM.filter(s=>s.type!=='postpaid').reduce((a,s)=>a+totalRevenueFor(s),0);
    const vPost = inM.filter(s=>s.type==='postpaid').reduce((a,s)=>a+totalRevenueFor(s),0);
    return {label: shortMonthLabel(m), total: vPre+vPost, current: m===cur,
            segments:[{v:vPre, color:'var(--blue)', name:pre}, {v:vPost, color:'#8B5CF6', name:post}]};
  }), {legend:[{name:pre, color:'var(--blue)'}, {name:post, color:'#8B5CF6'}]});
}

/* why customers have cancelled, last 6 months of ended subscriptions */
function renderCancelReasons(){
  const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth()-6);
  const ended = DB.services.filter(s=> isSubscriptionType(s.type) && s.isActive===false && s.changeReason && s.endedAt && new Date(s.endedAt)>=cutoff
    && (s.changeReason==='cancelled' || s.changeReason==='switched_carrier' || s.changeReason==='other' || s.changeReason==='expired_natural'));
  const pairs = groupCount(ended, 'changeReason', k=>t('reason.'+k));
  const el = document.getElementById('dashCancelReasons');
  if(!pairs.length){ el.innerHTML = `<div class="muted">${t('dash.noCancellations')}</div>`; return; }
  renderBarChart('dashCancelReasons', pairs);
}

/* quick search: type-ahead over name/phone/idNumber, click a result to open their profile */
/* ---------------- Search: names, numbers, ID ----------------
   A phone or ID number matches however it is typed: 010-7980-2226, 010 7980 2226, 01079802226
   and +82 10-7980-2226 all find the same customer, whether or not the saved number has dashes. */
function searchDigits(v){ let d = String(v||'').replace(/\D/g,''); if(/^8210\d{7,8}$/.test(d)) d = '0'+d.slice(2); return d; }
function customerSearchHit(c, query, svc){
  const q = String(query||'').trim().toLowerCase(); if(!q) return true;
  const hay = [c.name, c.phone, c.nationality, c.idNumber, svc && svc.number].join(' ').toLowerCase();
  if(hay.includes(q)) return true;
  // looks like a number (digits with - . space + ( ) in between): compare digits only
  if(/^[\d\s\-.+()]+$/.test(q)){
    const qd = searchDigits(q);
    if(qd.length >= 3) return [c.phone, c.idNumber, svc && svc.number, svc && svc.usimNumber].some(v=> v && searchDigits(v).includes(qd));
  }
  return false;
}
function renderDashQuickSearchResults(query){
  const el = document.getElementById('dashQuickSearchResults');
  if(!query){ el.innerHTML = ''; el.className = ''; return; }
  const q = query.toLowerCase();
  const matches = DB.customers.filter(c=> customerSearchHit(c, query, activeSubscriptionFor(c.id))).slice(0,8);
  el.className = 'qsearch-results';
  if(!matches.length){ el.innerHTML = `<div class="qsearch-empty">${t('dash.noMatches')}</div>`; return; }
  el.innerHTML = matches.map(c=>{
    const active = activeSubscriptionFor(c.id);
    const subLabel = active ? (active.type==='postpaid'?t('opt.postpaidShort'):t('opt.prepaidShort')) : t('detail.noActiveSubscription');
    return `<div class="qsearch-item" data-open-customer="${c.id}">
      <span class="avatar">${initials(c.name)}</span>
      <div>
        <div style="font-weight:700;font-size:13px;">${escapeHtml(c.name)}</div>
        <div class="muted" style="font-size:11.5px;">${escapeHtml(c.phone||'—')} · ${subLabel}</div>
      </div>
    </div>`;
  }).join('');
  el.querySelectorAll('[data-open-customer]').forEach(row=>{
    row.addEventListener('click', ()=>{
      openCustomerDetail(row.getAttribute('data-open-customer'));
      document.getElementById('dashQuickSearch').value = '';
      el.innerHTML = ''; el.className = '';
    });
  });
}
document.getElementById('dashQuickSearch').addEventListener('input', e=> renderDashQuickSearchResults(e.target.value.trim()));
/* English "1 days" → "1 day" */
/* "Nov 21" / "11月21日" — a date without the year, for tight spots */
function shortDay(iso){ try{ return new Date(iso+'T00:00:00').toLocaleDateString(LANG==='zh'?'zh-CN':'en-US',{month:LANG==='zh'?'numeric':'short',day:'numeric'}); }catch(e){ return iso; } }
function oneDay(txt){ return LANG==='zh' ? txt : String(txt).replace(/^(-?1) days\b/, '$1 day'); }
function emptyState(){ return `<div class="empty-state"><b>${t('rem.empty.title')}</b>${t('rem.empty.desc')}</div>`; }

function dateBadgeParts(dueDate){
  if(!isIsoDate(dueDate)) return {month:'--', day:'--'};
  return {month:dueDate.slice(5,7), day:dueDate.slice(8,10)};
}
function renderFollowRow(r){
  const c = getCustomer(r.customerId);
  const dtxt = oneDay(r.daysLeft<0 ? `${Math.abs(r.daysLeft)} ${t('rem.overdue')}` : (r.daysLeft===0? t('rem.today') : `${r.daysLeft} ${t('rem.dueIn')}`));
  const {month, day} = dateBadgeParts(r.dueDate);
  return `<div class="service-card" style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;" data-open-customer="${c?c.id:''}">
    <div style="display:flex;align-items:center;gap:10px;">
      <div style="min-width:56px;text-align:center;">
        <div style="font-size:11px;color:var(--text-soft);font-weight:700;">${month}${LANG==='zh'?'月':'/'}</div>
        <div style="font-size:18px;font-weight:800;color:var(--orange)">${day}</div>
      </div>
      <div>
        <div style="font-weight:700;">${c?escapeHtml(c.name):''}</div>
        <div class="muted" style="font-size:12px;">${escapeHtml(r.sub||'')}</div>
      </div>
    </div>
    <span class="pill pill-orange">${dtxt}</span>
  </div>`;
}

function groupCount(arr, field, labelFn){
  const m = {};
  arr.forEach(x=>{ const k = x[field]||'other'; m[k]=(m[k]||0)+1; });
  return Object.entries(m).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[labelFn?labelFn(k):k, v]);
}
/* Short money label for chart columns: ₩1.68M / ₩520K / ₩9,000 (full amount on hover) */
function fmtWonShort(n){
  n = Math.round(Number(n)||0);
  if(Math.abs(n)>=1e6) return '₩'+(n/1e6).toFixed(n>=1e7?1:2).replace(/\.?0+$/,'')+'M';
  if(Math.abs(n)>=1e4) return '₩'+Math.round(n/1e3)+'K';
  return fmtWon(n);
}
/* Vertical column chart. cols = [{label, total, segments:[{v, color, name}], current}] —
   one segment = simple columns, several = stacked (bottom first). */
function renderColumnChart(elId, cols, opts){
  const el = document.getElementById(elId); if(!el) return;
  const max = Math.max(1, ...cols.map(c=>c.total));
  const legend = (opts && opts.legend) ? `<div class="cc-legend">${opts.legend.map(l=>`<span><i style="background:${l.color}"></i>${escapeHtml(l.name)}</span>`).join('')}</div>` : '';
  el.innerHTML = `<div class="colchart" style="--cols:${cols.length}">${cols.map(c=>{
    const h = c.total ? Math.max(2, c.total/max*100) : 0;
    const tip = c.segments.length>1 ? c.segments.map(sg=>`${sg.name}: ${fmtWon(sg.v)}`).join('\n')+`\n= ${fmtWon(c.total)}` : fmtWon(c.total);
    return `<div class="cc-col${c.current?' current':''}" title="${escapeHtml(c.label+'\n'+tip)}">
      <div class="cc-val">${c.total?fmtWonShort(c.total):'—'}</div>
      <div class="cc-track"><div class="cc-bar" style="height:${h}%">${c.segments.filter(sg=>sg.v>0).map(sg=>`<div class="cc-seg" style="flex:${sg.v};background:${sg.color}"></div>`).join('')}</div></div>
      <div class="cc-lbl">${escapeHtml(c.label)}</div>
    </div>`;}).join('')}</div>${legend}`;
}
function shortMonthLabel(m){
  const [y,mo] = m.split('-');
  return LANG==='zh' ? `${String(y).slice(2)}年${Number(mo)}月` : new Date(Number(y),Number(mo)-1,1).toLocaleDateString('en-US',{month:'short', year:'2-digit'});
}
function renderBarChart(elId, pairs, valFmt){
  const el = document.getElementById(elId);
  const max = Math.max(1, ...pairs.map(p=>p[1]));
  el.innerHTML = pairs.length ? pairs.map(([label,val])=>`
    <div class="bar-row">
      <div class="bar-label">${escapeHtml(label)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${(val/max*100)}%"></div></div>
      <div class="bar-val">${valFmt?valFmt(val):val}</div>
    </div>`).join('') : `<div class="muted">—</div>`;
  if(BAR_CHART_LIMIT[elId]) collapseRows(el, '.bar-row', BAR_CHART_LIMIT[elId], elId);
}
const BAR_CHART_LIMIT = {chartNationality:6, chartReferral:6, dashCancelReasons:6};

/* Long lists: show the first `limit` rows and a "Show more (N)" button. Whether a list is
   opened stays remembered (by key) while the page is open, so re-drawing doesn't fold it again. */
const collapseOpen = new Set();
function collapseRows(el, rowSelector, limit, key){
  if(!el) return;
  const rows = [...el.querySelectorAll(rowSelector)];
  const old = el.querySelector(':scope > .more-toggle'); if(old) old.remove();
  if(rows.length <= limit) return;
  const open = collapseOpen.has(key), hidden = rows.length - limit;
  rows.forEach((r,i)=>{ r.style.display = (!open && i>=limit) ? 'none' : ''; });
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'more-toggle';
  b.innerHTML = open ? `${LANG==='zh'?'收起':'Show less'} <span>▴</span>` : `${LANG==='zh'?`显示更多（${hidden}）`:`Show more (${hidden})`} <span>▾</span>`;
  b.addEventListener('click', e=>{ e.stopPropagation(); if(collapseOpen.has(key)) collapseOpen.delete(key); else collapseOpen.add(key); collapseRows(el, rowSelector, limit, key); });
  el.appendChild(b);
}
function bindRowOpens(){
  document.querySelectorAll('[data-open-customer]').forEach(el=>{
    el.addEventListener('click', ()=>{ const id = el.getAttribute('data-open-customer'); if(id) openCustomerDetail(id); });
  });
  document.querySelectorAll('[data-nav]').forEach(el=>{
    el.addEventListener('click', ()=> goTo(el.getAttribute('data-nav')));
  });
}

/* ---------------- CUSTOMERS ---------------- */
let custTypeTab = 'all';
/* the postpaid service used to measure "how long has this customer been active" —
   prefers an active postpaid service, falls back to the most recent one either way */
function postpaidServiceFor(customerId){
  const svcs = customerServices(customerId).filter(s=>s.type==='postpaid');
  if(!svcs.length) return null;
  return svcs.find(s=>s.isActive) || [...svcs].sort((a,b)=> new Date(b.activationDate||0)-new Date(a.activationDate||0))[0];
}
/* Groups customers that share the same name and/or phone number (the same criteria used
   when merge-importing), so the store can spot and clean up accidental duplicates.
   Uses union-find so e.g. A↔B sharing a name and B↔C sharing a phone all land in one group. */
function getDuplicateGroups(){
  const customers = DB.customers;
  const parent = {};
  const find = x => { while(parent[x]!==x){ parent[x]=parent[parent[x]]; x=parent[x]; } return x; };
  const union = (a,b) => { const ra=find(a), rb=find(b); if(ra!==rb) parent[ra]=rb; };
  customers.forEach(c=> parent[c.id]=c.id);
  const byName = {}, byPhone = {};
  customers.forEach(c=>{
    const nameKey = (c.name||'').trim().toLowerCase();
    if(nameKey){ if(byName[nameKey]!=null) union(c.id, byName[nameKey]); else byName[nameKey]=c.id; }
    const phoneKey = (c.phone||'').replace(/[^0-9]/g,'');
    if(phoneKey){ if(byPhone[phoneKey]!=null) union(c.id, byPhone[phoneKey]); else byPhone[phoneKey]=c.id; }
  });
  const groups = {};
  customers.forEach(c=>{ const root = find(c.id); (groups[root] = groups[root]||[]).push(c); });
  return Object.values(groups).filter(g=>g.length>1).sort((a,b)=> a[0].name.localeCompare(b[0].name));
}
/* ---------------- DUPLICATE WARNING WHILE TYPING ----------------
   On the customer forms, typing a phone number or ID number that already belongs to
   another customer shows a warning under that field, with that customer's name, current
   plan and an "Open" button. It does NOT block saving (a returning customer, a shared
   family number…), but saving asks once to confirm. Phone numbers are compared by digits
   only and also against existing SIM numbers; ID numbers ignoring dashes and spaces. */
function dupePhoneKey(v){ const d = String(v||'').replace(/[^0-9]/g,''); return d.length>=9 ? d : ''; }
function dupeIdKey(v){ const k = String(v||'').toUpperCase().replace(/[^0-9A-Z]/g,''); return k.length>=6 ? k : ''; }
function findExistingMatches(kind, value, excludeId){
  const key = kind==='phone' ? dupePhoneKey(value) : dupeIdKey(value);
  if(!key) return [];
  const hits = new Map();
  DB.customers.forEach(c=>{
    if(c.id===excludeId) return;
    if(kind==='phone' ? dupePhoneKey(c.phone)===key : dupeIdKey(c.idNumber)===key) hits.set(c.id, c);
  });
  if(kind==='phone') DB.services.forEach(sv=>{
    if(sv.customerId===excludeId || dupePhoneKey(sv.number)!==key) return;
    const c = getCustomer(sv.customerId); if(c) hits.set(c.id, c);
  });
  return [...hits.values()];
}
// [input id, what it holds, which form]
const DUPE_WATCH = [['f_phone','phone','cust'], ['f_idNumber','id','cust'], ['pc_number','phone','pc'], ['pc_idNumber','id','pc']];
function dupeExcludeId(form){ return form==='cust' ? (editingCustomerId||null) : null; }
function dupePlanText(c){
  const sv = activeSubscriptionFor(c.id);
  if(!sv) return LANG==='zh' ? '无当前套餐' : 'no current plan';
  const kind = sv.type==='postpaid' ? (LANG==='zh'?'后付':'Postpaid') : (LANG==='zh'?'预付':'Prepaid');
  return `${kind}${sv.plan?' '+sv.plan:''}${sv.expiryDate?(LANG==='zh'?' · 到期 ':' · ends ')+sv.expiryDate:''}`;
}
function renderDupeWarning(inputId, kind, form){
  const input = document.getElementById(inputId); if(!input) return;
  const field = input.closest('.form-field') || input.parentElement;
  let box = field.querySelector(':scope > .dupe-warn');
  const matches = findExistingMatches(kind, input.value, dupeExcludeId(form));
  if(!matches.length){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement('div'); box.className = 'dupe-warn'; field.appendChild(box); }
  const zh = LANG==='zh';
  const title = kind==='phone' ? (zh?'这个电话号码已在系统中':'This phone number is already in the CRM') : (zh?'这个证件号码已在系统中':'This ID number is already in the CRM');
  box.innerHTML = `<div class="dupe-warn-title ic-title">${uiIcon('warn')}${title}</div>` + matches.slice(0,3).map(c=>
    `<div class="dupe-warn-row"><span><b>${escapeHtml(c.name)}</b>${c.phone?' · '+escapeHtml(c.phone):''} · ${escapeHtml(dupePlanText(c))}</span>`+
    `<button type="button" class="btn btn-sm btn-ghost" data-dupe-open="${escapeHtml(c.id)}">${zh?'查看':'Open'}</button></div>`).join('') +
    (matches.length>3 ? `<div class="dupe-warn-row">+${matches.length-3} ${zh?'位':'more'}</div>` : '');
}
function clearDupeWarnings(){ document.querySelectorAll('.dupe-warn').forEach(b=>b.remove()); }
let dupeTimer = null;
document.addEventListener('input', e=>{
  const w = DUPE_WATCH.find(x=>x[0]===e.target.id); if(!w) return;
  clearTimeout(dupeTimer); dupeTimer = setTimeout(()=> renderDupeWarning(w[0], w[1], w[2]), 200);
});
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-dupe-open]'); if(!b) return;
  e.preventDefault();
  if(!confirm(LANG==='zh' ? '离开这个表单并打开现有客户？未保存的内容会丢失。' : 'Leave this form and open the existing customer? What you typed here will not be saved.')) return;
  const id = b.dataset.dupeOpen;
  closeAllModals(); openCustomerDetail(id);
});
/* Called by the save buttons. Returns true when it's OK to save: no matches, or the user
   confirmed saving anyway. */
function confirmNoDuplicates(form){
  const lines = [];
  DUPE_WATCH.filter(w=>w[2]===form).forEach(([id, kind])=>{
    const el = document.getElementById(id); if(!el) return;
    findExistingMatches(kind, el.value, dupeExcludeId(form)).slice(0,3).forEach(c=>{
      lines.push(`${kind==='phone'?(LANG==='zh'?'电话':'Phone'):(LANG==='zh'?'证件号码':'ID number')} ${el.value.trim()} → ${c.name}`);
    });
  });
  if(!lines.length) return true;
  return confirm((LANG==='zh' ? '以下信息已属于其他客户：\n\n' : 'Already used by another customer:\n\n') + [...new Set(lines)].join('\n') + (LANG==='zh' ? '\n\n仍然保存？' : '\n\nSave anyway?'));
}
/* ---------------- AI BUSINESS INTELLIGENCE PAGE ---------------- */
const AI_PRIORITY_PILL = {high:'pill-red', medium:'pill-orange', low:'pill-blue', none:'pill-gray'};
function renderAIPage(){
  renderAIOpportunities();
  if(window.renderNatStay) renderNatStay();
}
/* ================= AI Insights: who to contact today =================
   Five groups worked out from age, ID, expected stay in Korea and plan dates
   (getStayBasedOpportunities). Each customer can be marked "contacted" — stored in
   DB.reminderState under "ai:<group>:<plan id>", so it syncs to every PC and resets by
   itself when the customer gets a new plan. Contacted customers drop off the list for
   AI_CONTACT_QUIET_DAYS days, then come back marked "follow up". */
const AI_CONTACT_QUIET_DAYS = 30;
let aiGroup = null, aiSearch = '', aiNat = '', aiMonth = '', aiShowContacted = false, aiMissingOpen = false;
const AI_TX = {
  en:{title:'Who to contact today', across:'customers across 5 groups', contactedWeek:'contacted in the last 7 days',
      estPost:'Est. postpaid profit', estRech:'Est. recharge sales', estNote:'from your own average sales',
      g_post:'Ready for postpaid', g_post_d:'19+, Passport or ARC, and staying 8+ more months. Listed even while the current prepaid plan is still running.',
      g_u19:'Turning 19 soon', g_u19_d:'Prepaid customers under 19. Postpaid becomes possible at 19 — soonest birthday first.',
      g_rech:'Recharge due soon', g_rech_d:'1, 2 or 3-month prepaid plans ending soon, for customers still staying in Korea.',
      g_end:'Plan ended — recharge', g_end_d:'Prepaid plan already finished; postpaid is not an option for them yet, so a recharge is the offer.',
      g_up:'Contract upgrade', g_up_d:'Postpaid contract finished, and the customer is staying 8+ more months.',
      search:'Search name or phone…', allNat:'All nationalities', allMonths:'Any signup month', showContacted:'Show contacted',
      copyPhones:'Copy phone numbers', copyMsg:'Copy message', markDone:'Mark contacted', undoDone:'Undo', contactedOn:'Contacted', followUp:'Follow up',
      by:'by', none:'Nobody here right now', noneSub:'Everyone in this group has been contacted, or nobody matches the filters.',
      age:'Age', stay:'stay', mo:'mo', turns19:'Turns 19 in', days:'days', today:'today', left:'left', ended:'Ended', ago:'ago', due:'Due today',
      overContract:'Over contract', phonesCopied:'phone numbers copied', msgCopied:'Message copied', markedDone:'Marked as contacted',
      missingTitle:'Left out — missing information', missingSub:'These customers can\'t be sorted into a group until the data is filled in.',
      inContract:'In contract'},
  zh:{title:'今日待联系客户', across:'位客户，分布在5个分组', contactedWeek:'位近7天已联系',
      estPost:'预计后付利润', estRech:'预计续费收入', estNote:'按本店平均销售额估算',
      g_post:'可转后付', g_post_d:'已满19岁、持护照或ARC、预计在韩停留8个月以上；当前先付套餐未结束也会列出。',
      g_u19:'即将满19岁', g_u19_d:'未满19岁的先付客户，满19岁后可办后付 — 生日最近的排在最前。',
      g_rech:'即将续费', g_rech_d:'1/2/3个月先付套餐即将到期、仍在韩停留的客户。',
      g_end:'已到期 — 续费', g_end_d:'先付套餐已结束，暂时无法转后付，建议续费。',
      g_up:'后付续约', g_up_d:'后付合约已到期，且预计还在韩停留8个月以上。',
      search:'搜索姓名或电话…', allNat:'全部国籍', allMonths:'全部签约月份', showContacted:'显示已联系',
      copyPhones:'复制电话号码', copyMsg:'复制短信', markDone:'标记已联系', undoDone:'撤销', contactedOn:'已联系', followUp:'需跟进',
      by:'', none:'暂无客户', noneSub:'该分组的客户都已联系，或没有符合筛选条件的客户。',
      age:'年龄', stay:'在韩', mo:'个月', turns19:'距19岁还有', days:'天', today:'今天', left:'剩余', ended:'已结束', ago:'前', due:'今天到期',
      overContract:'合约已到期', phonesCopied:'个电话号码已复制', msgCopied:'短信已复制', markedDone:'已标记为已联系',
      missingTitle:'未纳入 — 资料不全', missingSub:'补全资料后这些客户才能被分组。', inContract:'合约中'}
};
function aiT(k){ return (AI_TX[LANG]||AI_TX.en)[k] || AI_TX.en[k] || k; }
const AI_GROUPS = [
  {key:'post', color:'#16A34A', bg:'#ECFDF5', icon:'<path d="M7 17L17 7M9 7h8v8"/>'},
  {key:'u19',  color:'#0EA5E9', bg:'#F0F9FF', icon:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'},
  {key:'rech', color:'#2563EB', bg:'#EFF6FF', icon:'<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>'},
  {key:'end',  color:'#EA580C', bg:'#FFF7ED', icon:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5M12 16h.01"/>'},
  {key:'up',   color:'#8B5CF6', bg:'#F5F3FF', icon:'<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"/>'}
];
function aiSvg(p){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`; }
function aiContactKey(g, svc){ return 'ai:'+g+':'+svc.id; }
function aiContactInfo(g, svc){
  const v = (DB.reminderState||{})[aiContactKey(g, svc)];
  if(!v || String(v).indexOf('contacted|')!==0) return null;
  const [, date, by] = String(v).split('|');
  const ageDays = date ? daysBetween(date, todayISO()) : 0;
  return {date, by: by||'', ageDays, quiet: ageDays < AI_CONTACT_QUIET_DAYS};
}
function aiAllGroups(){
  const o = getStayBasedOpportunities();
  const withDays = x=> ({...x, days: x.service.expiryDate ? daysBetween(todayISO(), x.service.expiryDate) : null});
  const byDays = (a,b)=> (a.days??0)-(b.days??0);
  return {
    post: o.readyForPostpaid.filter(x=>x.subStatus==='eligible').map(withDays).sort(byDays),
    u19:  o.readyForPostpaid.filter(x=>x.subStatus==='underage').map(withDays).sort((a,b)=>(a.daysUntil19??99999)-(b.daysUntil19??99999)),
    rech: o.prepaidRecharge.map(withDays).sort(byDays),
    end:  o.finishedNeedsRecharge.map(withDays).sort(byDays),
    up:   o.postpaidUpgrade.map(withDays).sort(byDays)
  };
}
/* average of the store's own recent sales, for the "estimated value" figures */
function aiAverages(){
  const since = addDaysISO(todayISO(), -365);
  const post = DB.services.filter(s=>s.type==='postpaid' && Number(s.expectedProfit)>0 && String(s.activationDate||'')>=since).map(s=>Number(s.expectedProfit));
  const rech = DB.services.filter(s=>s.type==='prepaid' && Number(s.sellingPrice)>0 && String(s.activationDate||'')>=since && (s.changeReason==='recharge' || Number(s.durationDays)===30)).map(s=>Number(s.sellingPrice));
  const avg = a=> a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
  return {post: avg(post), rech: avg(rech)};
}
function aiMessage(g, c, x){
  const zh = /CHINA|中国|CHN/i.test(c.nationality||'');
  const name = c.name || '';
  const end = x.service && x.service.expiryDate ? fmtDateHuman(x.service.expiryDate) : '';
  if(g==='end') return zh
    ? `${name}您好，这里是365 Hi Mobile。您的预付套餐已到期，续费即可继续使用原号码。欢迎到店或回复此短信办理，谢谢！`
    : buildRechargeSmsText(c, x.remainingStayYears);
  if(g==='rech') return zh
    ? `${name}您好，这里是365 Hi Mobile。您的预付套餐将于${end}到期，请在到期前续费以保留号码。欢迎到店或回复此短信办理，谢谢！`
    : `Hi ${name}, this is 365 Hi Mobile. Your prepaid plan ends on ${end}. Recharge before then to keep your number active. Please visit us or reply to renew. Thank you!`;
  if(g==='post') return zh
    ? `${name}您好，这里是365 Hi Mobile。好消息：您现在可以办理月付（后付）套餐了 — 无需每月充值、流量更多、号码不变。欢迎到店或回复此短信，我们为您办理，谢谢！`
    : `Hi ${name}, this is 365 Hi Mobile. Good news — you can now switch to a monthly postpaid plan: no more recharges, more data, and you keep the same number. Visit us or reply to this message and we'll set it up. Thank you!`;
  if(g==='u19') return zh
    ? `${name}您好，这里是365 Hi Mobile。满19岁后您就可以办理月付（后付）套餐，无需每月充值。届时欢迎到店咨询，谢谢！`
    : `Hi ${name}, this is 365 Hi Mobile. Once you turn 19 you can switch to a monthly postpaid plan — no more recharges. Visit us any time after your birthday and we'll set it up. Thank you!`;
  return zh
    ? `${name}您好，这里是365 Hi Mobile。您的后付合约已到期，我们可以为您提供新的合约和更优惠的套餐。欢迎到店或回复此短信咨询，谢谢！`
    : `Hi ${name}, this is 365 Hi Mobile. Your postpaid contract has finished — we can offer you a new contract with a better plan. Visit us or reply to this message to find out more. Thank you!`;
}
/* short "why" chips for a row */
function aiWhy(g, c, x){
  const out = [], age = calcAge(c.dob);
  if(age!==null) out.push(`${aiT('age')} ${age}`);
  if(c.idType) out.push(c.idType);
  if(x.remainingStayYears!=null){ const m = Math.max(0, x.remainingStayYears*12).toFixed(0); out.push(LANG==='zh' ? `${aiT('stay')}约${m}${aiT('mo')}` : `~${m}${aiT('mo')} ${aiT('stay')}`); }
  return out;
}
function aiUrgency(g, x){
  if(g==='u19'){
    if(x.daysUntil19==null) return ['', ''];
    return [`${aiT('turns19')} ${x.daysUntil19} ${aiT('days')}`, x.daysUntil19<=30 ? 'pill-blue' : 'pill-gray'];
  }
  if(g==='up') return [aiT('overContract')+(x.days!=null&&x.days<0?` · ${Math.abs(x.days)}${LANG==='zh'?'天':'d'}`:''), 'pill-purple'];
  const d = x.days; if(d==null) return ['', ''];
  if(d<0) return [LANG==='zh' ? `${aiT('ended')} ${Math.abs(d)} 天${aiT('ago')}` : `${aiT('ended')} ${Math.abs(d)}d ${aiT('ago')}`, 'pill-red'];
  if(d===0) return [aiT('due'), 'pill-red'];
  if(g==='post') return [LANG==='zh' ? `${aiT('inContract')} · ${aiT('left')} ${d} 天` : `${aiT('inContract')} · ${d}d ${aiT('left')}`, d<=7?'pill-orange':'pill-gray'];
  return [LANG==='zh' ? `${aiT('left')} ${d} 天` : `${d}d ${aiT('left')}`, d<=7?'pill-orange':'pill-gray'];
}
function renderAIOpportunities(){
  const page = document.getElementById('page-ai'); if(!page) return;
  const groups = aiAllGroups(), avg = aiAverages();
  const open = g=> groups[g].filter(x=>{ const ci = aiContactInfo(g, x.service); return !(ci && ci.quiet); });
  if(!aiGroup || !groups[aiGroup]) aiGroup = (AI_GROUPS.find(g=>open(g.key).length)||AI_GROUPS[0]).key;
  // ---- summary
  const totalOpen = AI_GROUPS.reduce((n,g)=> n+open(g.key).length, 0);
  const weekAgo = addDaysISO(todayISO(), -7);
  const contactedWeek = Object.entries(DB.reminderState||{}).filter(([k,v])=> k.indexOf('ai:')===0 && String(v).indexOf('contacted|')===0 && String(v).split('|')[1]>=weekAgo).length;
  const estPost = Math.round(avg.post * open('post').length);
  const estRech = Math.round(avg.rech * (open('rech').length + open('end').length));
  document.getElementById('aiSummary').innerHTML = `
    <div class="aio-sum-main">
      <div class="aio-sum-ic">${aiSvg('<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>')}</div>
      <div><div class="aio-sum-title">${aiT('title')}</div>
        <div class="aio-sum-sub"><b>${totalOpen}</b> ${aiT('across')} · <b>${contactedWeek}</b> ${aiT('contactedWeek')}</div></div>
    </div>
    <div class="aio-sum-stats">
      ${avg.post ? `<div class="aio-sum-stat"><span>${aiT('estPost')}</span><b>${fmtWon(estPost)}</b></div>` : ''}
      ${avg.rech ? `<div class="aio-sum-stat"><span>${aiT('estRech')}</span><b>${fmtWon(estRech)}</b></div>` : ''}
      ${(avg.post||avg.rech) ? `<div class="aio-sum-note">${aiT('estNote')}</div>` : ''}
    </div>`;
  // ---- group cards
  document.getElementById('aiGroups').innerHTML = AI_GROUPS.map(g=>{
    const n = open(g.key).length, done = groups[g.key].length - n;
    return `<button type="button" class="aio-group${aiGroup===g.key?' on':''}" data-ai-group="${g.key}" style="--ac:${g.color};--acbg:${g.bg};">
      <span class="aio-g-ic">${aiSvg(g.icon)}</span>
      <span class="aio-g-label">${escapeHtml(aiT('g_'+g.key))}</span>
      <span class="aio-g-n">${n}</span>
      <span class="aio-g-sub">${done ? `+${done} ${escapeHtml(aiT('contactedOn').toLowerCase())}` : '&nbsp;'}</span>
    </button>`;
  }).join('');
  page.querySelectorAll('[data-ai-group]').forEach(b=> b.addEventListener('click', ()=>{ aiGroup = b.dataset.aiGroup; renderAIOpportunities(); }));
  renderAIList(groups);
  renderAIMissing();
}
function renderAIList(groups){
  const g = AI_GROUPS.find(x=>x.key===aiGroup), all = groups[aiGroup];
  const card = document.getElementById('aiListCard'); card.style.setProperty('--ac', g.color); card.style.setProperty('--acbg', g.bg);
  document.getElementById('aiListTitle').textContent = aiT('g_'+aiGroup);
  document.getElementById('aiListDesc').textContent = aiT('g_'+aiGroup+'_d');
  // filters
  const nats = [...new Set(all.map(x=>x.customer.nationality).filter(Boolean))].sort();
  const months = [...new Set(DB.services.filter(s=>s.type==='prepaid' && s.activationDate).map(s=>s.activationDate.slice(0,7)))].sort().reverse();
  if(aiNat && !nats.includes(aiNat)) aiNat = '';
  const natSel = document.getElementById('aiNatFilter'), monSel = document.getElementById('aiMonthFilter');
  natSel.innerHTML = `<option value="">${aiT('allNat')}</option>`+nats.map(n=>`<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  natSel.value = aiNat;
  monSel.innerHTML = `<option value="">${aiT('allMonths')}</option>`+months.map(m=>`<option value="${m}">${fmtMonthLabel(m)}</option>`).join('');
  monSel.value = aiMonth;
  const srch = document.getElementById('aiSearch'); srch.placeholder = aiT('search'); if(srch.value!==aiSearch) srch.value = aiSearch;
  document.getElementById('aiShowContactedLabel').textContent = aiT('showContacted');
  document.getElementById('aiShowContacted').checked = aiShowContacted;
  document.getElementById('aiCopyPhones').lastChild.textContent = aiT('copyPhones');
  const q = aiSearch.trim().toLowerCase(), qd = q.replace(/[^0-9]/g,'');
  const rows = all.filter(x=>{
    const c = x.customer, ci = aiContactInfo(aiGroup, x.service);
    if(ci && ci.quiet && !aiShowContacted) return false;
    if(aiNat && c.nationality!==aiNat) return false;
    if(aiMonth && String(x.service.activationDate||'').slice(0,7)!==aiMonth) return false;
    if(q && !customerSearchHit(c, q, x.service)) return false;
    return true;
  });
  document.getElementById('aiListCount').textContent = rows.length;
  const box = document.getElementById('aiList');
  box.innerHTML = rows.length ? rows.map(x=>{
    const c = x.customer, s = x.service, ci = aiContactInfo(aiGroup, s);
    const [ul, uc] = aiUrgency(aiGroup, x);
    const why = aiWhy(aiGroup, c, x);
    const contacted = ci && ci.quiet;
    return `<div class="aio-row${contacted?' done':''}" data-open-customer="${c.id}">
      <span class="avatar">${initials(c.name)}</span>
      <div class="aio-who">
        <div class="aio-name">${escapeHtml(c.name)}</div>
        <div class="aio-meta"><span class="pill pill-blue">${escapeHtml(c.nationality||'—')}</span><span>${escapeHtml(c.phone||'—')}</span></div>
      </div>
      <div class="aio-plan">
        <div class="aio-plan-name">${escapeHtml(s.plan||'—')}${(()=>{ const l = planLengthLabel(s); return l ? ` <span class="plan-tag ${l[0]}">${escapeHtml(l[1])}</span>` : ''; })()}</div>
        <div class="aio-why">${why.map(w=>`<span>${escapeHtml(w)}</span>`).join('')}</div>
      </div>
      <div class="aio-when">${ul ? `<span class="pill ${uc}">${escapeHtml(ul)}</span>` : ''}
        ${ci ? `<div class="aio-contacted">${ci.quiet ? '✓ '+aiT('contactedOn') : aiT('followUp')+' · '+aiT('contactedOn')} ${fmtDateHuman(ci.date)}${ci.by&&aiT('by')?` ${aiT('by')} ${escapeHtml(ci.by)}`:(ci.by?` · ${escapeHtml(ci.by)}`:'')}</div>` : ''}</div>
      <div class="aio-act">
        <button type="button" class="btn btn-sm btn-ghost aio-msg-btn" data-ai-msg="${c.id}" aria-label="${escapeHtml(aiT('copyMsg'))}" title="${escapeHtml(aiT('copyMsg')+':\n\n'+aiMessage(aiGroup, c, x))}">${aiSvg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>')}</button>
        ${contacted
          ? `<button type="button" class="btn btn-sm btn-ghost" data-ai-undone="${s.id}">${aiT('undoDone')}</button>`
          : `<button type="button" class="btn btn-sm aio-done-btn" data-ai-done="${s.id}">${aiSvg('<path d="M5 12l5 5 9-10"/>')}<span>${aiT('markDone')}</span></button>`}
      </div>
    </div>`;
  }).join('') : `<div class="aio-empty"><div class="aio-empty-ic">${aiSvg('<path d="M5 12l5 5 9-10"/>')}</div><b>${aiT('none')}</b><span>${aiT('noneSub')}</span></div>`;
  bindRowOpens();
  const byId = new Map(rows.map(x=>[x.customer.id, x]));
  box.querySelectorAll('[data-ai-msg]').forEach(b=> b.addEventListener('click', e=>{
    e.stopPropagation(); const x = byId.get(b.dataset.aiMsg); if(!x) return;
    copyTextToClipboard(aiMessage(aiGroup, x.customer, x), aiT('msgCopied'));
  }));
  box.querySelectorAll('[data-ai-done]').forEach(b=> b.addEventListener('click', e=>{
    e.stopPropagation(); const svc = DB.services.find(s=>s.id===b.dataset.aiDone); if(!svc) return;
    DB.reminderState = DB.reminderState || {};
    DB.reminderState[aiContactKey(aiGroup, svc)] = 'contacted|'+todayISO()+'|'+getActiveStaff();
    saveDB(DB); toast(aiT('markedDone')); renderAIOpportunities();
  }));
  box.querySelectorAll('[data-ai-undone]').forEach(b=> b.addEventListener('click', e=>{
    e.stopPropagation(); const svc = DB.services.find(s=>s.id===b.dataset.aiUndone); if(!svc) return;
    DB.reminderState[aiContactKey(aiGroup, svc)] = 'pending'; // a real value so the change syncs
    saveDB(DB); renderAIOpportunities();
  }));
  document.getElementById('aiCopyPhones').onclick = ()=>{
    const phones = [...new Set(rows.map(x=>x.customer.phone).filter(Boolean))];
    if(!phones.length) return;
    copyTextToClipboard(phones.join('\n'), phones.length+' '+aiT('phonesCopied'));
  };
}
function renderAIMissing(){
  const diag = getStayBasedDiagnostics(), box = document.getElementById('aiMissing');
  if(!diag.total){ box.style.display = 'none'; return; }
  box.style.display = '';
  const groups = [
    {list:diag.missingBoth, label:t('ai.stay.missing.both')},
    {list:diag.missingIdTypeOnly, label:t('ai.stay.missing.idType')},
    {list:diag.missingYearsOnly, label:t('ai.stay.missing.years')},
    {list:diag.noDobOnExpiredPlan, label:t('ai.stay.missing.dob')},
  ].filter(g=>g.list.length);
  box.innerHTML = `<div class="aio-side-head" data-ai-missing-toggle>
      <div><div class="aio-side-title">${aiSvg('<path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>')} ${aiT('missingTitle')}</div>
      <div class="aio-side-sub">${aiT('missingSub')}</div></div>
      <span class="aio-missing-n">${diag.total}</span>
    </div>
    ${groups.map(g=>`<div class="aio-miss-group">
      <div class="aio-miss-label"><span>${escapeHtml(g.label)}</span><b>${g.list.length}</b></div>
      ${aiMissingOpen ? `<div class="aio-miss-names">${g.list.map(c=>`<span class="pill pill-gray" data-open-customer="${c.id}">${escapeHtml(c.name)}</span>`).join('')}</div>` : ''}
    </div>`).join('')}
    <button type="button" class="btn btn-sm btn-ghost aio-miss-more" data-ai-missing-toggle>${aiMissingOpen ? t('btn.hide') : t('btn.show')}</button>`;
  box.querySelectorAll('[data-ai-missing-toggle]').forEach(el=> el.addEventListener('click', ()=>{ aiMissingOpen = !aiMissingOpen; renderAIMissing(); }));
  bindRowOpens();
}
(function wireAIFilters(){
  const on = (id, ev, fn)=>{ const el = document.getElementById(id); if(el) el.addEventListener(ev, fn); };
  on('aiSearch', 'input', e=>{ aiSearch = e.target.value; renderAIList(aiAllGroups()); });
  on('aiNatFilter', 'change', e=>{ aiNat = e.target.value; renderAIList(aiAllGroups()); });
  on('aiMonthFilter', 'change', e=>{ aiMonth = e.target.value; renderAIList(aiAllGroups()); });
  on('aiShowContacted', 'change', e=>{ aiShowContacted = e.target.checked; renderAIList(aiAllGroups()); });
})();

/* Builds the recharge-reminder SMS text for a customer whose prepaid plan has finished but
   who isn't eligible for postpaid yet (under 19, or not staying long enough) — the only
   real move left for them is recharging for whatever time they have left. Kept in English
   since that's broadly understandable across this store's international customer base. */
function buildRechargeSmsText(c, remainingStayYears){
  const monthsLeft = remainingStayYears!=null ? Math.max(1, Math.round(remainingStayYears*12)) : 1;
  return `Hi ${c.name}, this is 365 Hi Mobile. Your prepaid plan has ended. You can recharge for about ${monthsLeft} more month${monthsLeft>1?'s':''} to keep your number active. Please visit us or reply to renew. Thank you!`;
}
function renderCustomers(){
  populateStaticSelects();
  const search = (document.getElementById('custSearch').value||'').toLowerCase();
  const natFilter = document.getElementById('custNationalityFilter').value;
  const sortBy = document.getElementById('custSortBy').value;
  const durFilter = document.getElementById('custDurationFilter').value;
  const recentFilter = document.getElementById('custRecentFilter').value;
  const sortComparators = {
    newest: (a,b)=> new Date(customerJoinDate(b)||0)-new Date(customerJoinDate(a)||0),
    oldest: (a,b)=> new Date(customerJoinDate(a)||0)-new Date(customerJoinDate(b)||0),
    nameAsc: (a,b)=> a.name.localeCompare(b.name),
    nameDesc: (a,b)=> b.name.localeCompare(a.name),
    ratingHigh: (a,b)=> (b.rating||0)-(a.rating||0),
    ratingLow: (a,b)=> (a.rating||0)-(b.rating||0),
  };
  const sortFn = sortComparators[sortBy] || sortComparators.newest;

  const allCusts = DB.customers;
  const dupeGroupsRaw = getDuplicateGroups();
  // each group sorted newest member first, and groups themselves ordered by their newest
  // member — this is also what "merge into newest" targets, so the row showing the Merge
  // button is always the one everything else in the group gets folded into
  const dupeGroups = dupeGroupsRaw.map(g=>[...g].sort((a,b)=> new Date(customerJoinDate(b)||0)-new Date(customerJoinDate(a)||0)))
    .sort((a,b)=> new Date(customerJoinDate(b[0])||0)-new Date(customerJoinDate(a[0])||0));
  const dupeCount = dupeGroups.reduce((n,g)=>n+g.length,0);
  const inactiveCount = allCusts.filter(c=>!activeSubscriptionFor(c.id)).length;
  const tabs = [
    {key:'all', label:'custtab.all', n:allCusts.length},
    {key:'prepaid', label:'custtab.prepaid', n:allCusts.filter(c=>(c.subType||'prepaid')==='prepaid').length},
    {key:'postpaid', label:'custtab.postpaid', n:allCusts.filter(c=>c.subType==='postpaid').length},
    {key:'inactive', label:'custtab.inactive', n:inactiveCount},
    {key:'dupes', label:'custtab.dupes', n:dupeCount},
  ];
  document.getElementById('custTypeTabs').innerHTML = tabs.map(tb=>`<button class="chip-tab ${custTypeTab===tb.key?'active':''} ${tb.key==='dupes'&&tb.n?'chip-tab-warn':''}" data-custtab="${tb.key}">${t(tb.label)} <span class="n">${tb.n}</span></button>`).join('');
  document.querySelectorAll('[data-custtab]').forEach(b=> b.addEventListener('click', ()=>{ custTypeTab=b.dataset.custtab; renderCustomers(); }));

  // the "how long active" filter and column only make sense for postpaid customers
  const showDuration = custTypeTab==='postpaid';
  document.getElementById('custDurationFilter').style.display = showDuration ? '' : 'none';
  document.getElementById('colActiveFor').style.display = showDuration ? '' : 'none';
  if(!showDuration) document.getElementById('custDurationFilter').value = '';

  const isDupeView = custTypeTab==='dupes';
  document.getElementById('colDupeReason').style.display = isDupeView ? '' : 'none';

  // group-index lookup so duplicate rows can be visually banded together
  const groupIndexById = {};
  if(isDupeView) dupeGroups.forEach((g,i)=> g.forEach(c=> groupIndexById[c.id]=i));

  let list;
  if(isDupeView){
    list = dupeGroups.flat().filter(c=>{
      if(natFilter && c.nationality!==natFilter) return false;
      if(recentFilter){ const jd=customerJoinDate(c); if(!jd || daysBetween(jd, todayISO())>Number(recentFilter)) return false; }
      if(search && !customerSearchHit(c, search, activeSubscriptionFor(c.id))) return false;
      return true;
    });
  } else {
    list = DB.customers.filter(c=>{
      if(custTypeTab==='prepaid' && (c.subType||'prepaid')!=='prepaid') return false;
      if(custTypeTab==='postpaid' && c.subType!=='postpaid') return false;
      if(custTypeTab==='inactive' && activeSubscriptionFor(c.id)) return false;
      if(natFilter && c.nationality!==natFilter) return false;
      if(recentFilter){ const jd=customerJoinDate(c); if(!jd || daysBetween(jd, todayISO())>Number(recentFilter)) return false; }
      if(durFilter){
        const svc = postpaidServiceFor(c.id);
        const months = svc ? monthsSince(svc.activationDate) : null;
        if(months===null || months < Number(durFilter)) return false;
      }
      if(search && !customerSearchHit(c, search, activeSubscriptionFor(c.id))) return false;
      return true;
    })
    // sorted per the "Sort by" dropdown — defaults to newest first
    .sort(sortFn);
  }
  document.getElementById('custCount').textContent = isDupeView
    ? `${dupeGroups.length} ${LANG==='zh'?'组重复 · 共':'duplicate groups · '} ${dupeCount} ${LANG==='zh'?'位客户 · 按姓名或电话匹配':'customers involved · matched by name or phone'}`
    : `${list.length} ${LANG==='zh'?'位客户 · 一个客户可关联多项业务':'customers · each can have multiple services'}`;
  document.getElementById('customersBody').innerHTML = list.length ? list.map(c=>{
    const svcs = customerServices(c.id);
    const active = activeSubscriptionFor(c.id);
    const recent = [...svcs].sort((a,b)=> new Date(b.activationDate||0)-new Date(a.activationDate||0))[0];
    const postpaidSvc = showDuration ? postpaidServiceFor(c.id) : null;
    const months = postpaidSvc ? monthsSince(postpaidSvc.activationDate) : null;
    const durTxt = months===null ? '—' : (LANG==='zh' ? `${months} 个月` : `${months} ${months===1?'month':'months'}`);
    const groupBand = isDupeView ? (groupIndexById[c.id]%2===0 ? 'dupe-band-a' : 'dupe-band-b') : '';
    let dupeReasonCell = '';
    let isNewestInGroup = false;
    if(isDupeView){
      const group = dupeGroups[groupIndexById[c.id]];
      isNewestInGroup = group[0].id === c.id;
      const sameName = group.filter(x=>x.id!==c.id).some(x=>x.name.trim().toLowerCase()===c.name.trim().toLowerCase());
      const samePhone = c.phone && group.filter(x=>x.id!==c.id).some(x=>x.phone===c.phone);
      const reasons = [sameName?t('dupe.reasonName'):null, samePhone?t('dupe.reasonPhone'):null].filter(Boolean).join(' + ');
      dupeReasonCell = `<td><span class="pill pill-red">${reasons||t('dupe.reasonName')}</span></td>`;
    }
    const subBadge = active
      ? `<span class="pill ${active.type==='postpaid'?'pill-blue':'pill-orange'}">${active.type==='postpaid'?t('opt.postpaidShort'):t('opt.prepaidShort')}</span>`
      : `<span class="pill pill-gray">${t('detail.noActiveSubscription')}</span>`;
    let statusCell = '<span class="muted">—</span>';
    if(active && active.expiryDate){
      const remainingDays = daysBetween(todayISO(), active.expiryDate);
      const color = remainingDays<0 ? 'var(--red)' : (remainingDays<=7 ? 'var(--orange)' : 'var(--green)');
      statusCell = `<span style="color:${color};font-weight:700;font-size:12px;">${contractStatusTextFor(active, true)}</span>`;
    } else if(!active && recent){
      // no active subscription — show why/when their last plan ended, so the Inactive tab
      // is actually informative instead of just a blank dash
      const reasonTxt = recent.changeReason==='cancelled' ? t('reason.cancelled') : (LANG==='zh'?'未续约':'Not renewed');
      const endedOn = recent.endedAt || recent.expiryDate;
      const daysAgo = endedOn ? daysBetween(endedOn, todayISO()) : null;
      statusCell = `<span style="color:var(--red);font-weight:700;font-size:12px;">${reasonTxt}${daysAgo!==null && daysAgo>=0 ? (LANG==='zh'?` · ${daysAgo}天前`:` · ${daysAgo}d ago`) : ''}</span>`;
    }
    return `<tr class="row-click ${groupBand}" data-open-customer="${c.id}">
      <td class="name-cell" title="${escapeHtml(c.name)}"><span class="avatar">${initials(c.name)}</span><span class="name-text">${escapeHtml(c.name)}</span></td>
      <td>${escapeHtml((active&&active.number)||c.phone||'—')}</td>
      <td><span class="cell-ellipsis">${escapeHtml(c.nationality)}</span></td>
      <td>${(c.idType?t('idtype.'+c.idType):'—')}</td>
      <td>${subBadge}</td>
      <td>${statusCell}</td>
      <td>${recent? t('type.'+recent.type) : '—'}</td>
      <td class="nowrap">${fmtDate(customerJoinDate(c))}</td>
      ${showDuration ? `<td>${durTxt}</td>` : ''}
      ${isDupeView ? dupeReasonCell : ''}
      <td>${'★'.repeat(c.rating||0)}<span style="color:#DADEEA">${'★'.repeat(5-(c.rating||0))}</span></td>
      <td style="white-space:nowrap;">${isNewestInGroup ? `<button class="btn btn-sm btn-primary" data-merge-group="${groupIndexById[c.id]}" title="${LANG==='zh'?'将本组其他重复客户合并到这条最新记录中':'Merge the other duplicates in this group into this newest record'}">${uiIcon('merge')}${t('btn.merge')}</button> ` : ''}<button class="btn btn-sm btn-ghost" data-open-customer="${c.id}">${t('btn.view')}</button></td>
    </tr>`;
  }).join('') : `<tr><td colspan="10">${isDupeView ? emptyStateDupes() : emptyState()}</td></tr>`;
  bindRowOpens();
  document.querySelectorAll('[data-merge-group]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      const group = dupeGroups[Number(btn.dataset.mergeGroup)];
      if(!group || group.length<2) return;
      const [primary, ...others] = group;
      const otherNames = others.map(c=>c.name).join(', ');
      const msg = LANG==='zh'
        ? `将「${otherNames}」的所有业务记录合并到「${primary.name}」（最新记录）中，其余重复客户档案将被删除，仅保留一个客户档案，历史套餐可在该客户资料中查看。是否继续？`
        : `This will move all service records from "${otherNames}" into "${primary.name}" (the newest record), then delete the other duplicate profiles — leaving just one customer with everything visible in their Plan History. Continue?`;
      if(!confirm(msg)) return;
      mergeDuplicateGroup(group.map(c=>c.id));
      renderCustomers();
      renderNav();
    });
  });
}
/* Folds every OTHER customer in a duplicate group into the first one (the group's newest
   record) — moves all their service records over as history, fills any blank profile fields
   on the primary from the others so nothing is lost, then deletes the redundant profiles. */
function mergeDuplicateGroup(customerIds){
  const primaryId = customerIds[0];
  const primary = getCustomer(primaryId);
  if(!primary) return;
  const others = customerIds.slice(1);
  const snap = undoSnapshot(customerIds), serverDeletes = [];
  const fillGapFields = ['idNumber','idType','idExpiry','dob','nationality','occupation','years','address','notes','workType','handlerName','referralFriendName','branchOffice','carrierType','planType','phone'];
  others.forEach(otherId=>{
    const otherCust = getCustomer(otherId);
    if(!otherCust) return;
    fillGapFields.forEach(f=>{
      if((primary[f]===undefined || primary[f]==='' || primary[f]===null) && otherCust[f]) primary[f] = otherCust[f];
    });
    DB.services.filter(s=>s.customerId===otherId).forEach(s=>{ s.customerId = primaryId; });
    DB.customers = DB.customers.filter(c=>c.id!==otherId);
    serverDeletes.push(deleteCustomerOnServer(otherId));
  });
  // moving records over can leave the primary with more than one "active" subscription at
  // once (e.g. two of the merged duplicates each had their own active plan) — enforce the
  // one-active-subscription rule by keeping only the most recently activated as active and
  // folding the rest into history, exactly like every other subscription change does.
  // changeReason is force-overwritten (not just filled in if blank) because a demoted record
  // already carries whatever reason it was ORIGINALLY created with (e.g. "new") — leaving
  // that in place would mislabel it as a fresh signup instead of a merged duplicate.
  const activeSvcs = DB.services.filter(s=>s.customerId===primaryId && isSubscriptionType(s.type) && s.isActive);
  if(activeSvcs.length > 1){
    const winner = activeSvcs.reduce((a,b)=> new Date(b.activationDate||0) > new Date(a.activationDate||0) ? b : a);
    activeSvcs.forEach(s=>{
      if(s!==winner){ s.isActive=false; s.endedAt = s.endedAt||todayISO(); s.endedSeq = s.endedSeq||Date.now(); s.changeReason = 'merged'; }
    });
  }
  saveDB(DB);
  setTimeout(()=> offerUndo((LANG==='zh' ? '已合并重复客户 — ' : 'Duplicates merged — ')+primary.name, snap, serverDeletes), 0); // after the caller's own message
}
function emptyStateDupes(){
  return `<div class="empty-state"><b>${LANG==='zh'?'没有发现重复客户':'No duplicate customers found'}</b>${LANG==='zh'?'按姓名或电话号码匹配，未发现重复记录':'Checked by matching name and phone number — nothing to clean up'}</div>`;
}

