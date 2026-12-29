/* 365Himobile CRM - js/09-daily-closing.js: Daily closing (Reports > Closing).
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* =====================================================================================
   Daily closing (每日结算) — replaces the daily Excel sheet.
   • From the CRM, filled in automatically for the chosen day: prepaid sign-ups by length
     (90 / 60 / 30 / 15 days), money by payment method (cash, transfer, card, RMB for
     Alipay/WeChat), postpaid count and total, recharges at 36,000/36,300 vs other.
   • Typed in by staff: other sales (screen protectors and anything else), staff top-ups
     (paid with their own money, paid back by the company at the end of the day), cash
     deposited, the cash counted in the drawer, and a note.
   • Kept apart from the customer records: stored per day in reminderState as
     'daily:YYYY-MM-DD' (JSON), which syncs to the server like the rest — so it never
     changes customers, plans, reports or exports.
   ===================================================================================== */
let dcDay = null;
let dcTopDraft = {who:'Jason', amount:'', note:''};
let dcItemDraft = {name:'Screen protector', qty:1, amount:'', pay:'cash'};   // the sale being typed, before Add
/* quick choices: screen protector first, then items typed on earlier days (most recent first) */
function dcItemPresets(){
  const seen = new Set([LANG==='zh'?'贴膜':'Screen protector']);
  Object.keys(DB.reminderState||{}).filter(k=>k.startsWith('daily:')).sort().reverse().forEach(k=>{
    try{ (JSON.parse(DB.reminderState[k]).items||[]).forEach(it=>{ const n = String(it.name||'').trim(); if(n && !/^(screen protector|贴膜)$/i.test(n)) seen.add(n); }); }catch(e){}
  });
  return [...seen].slice(0, 6);
}   // the top-up being typed, before Add
const DC_PAY = ['cash','transfer','card','rmb','free'];
function dcKey(day){ return 'daily:'+day; }
function dcBlank(){ return {items:[], topups:[], deposit:0, counted:'', note:'', start:''}; }
/* the last day before this one where the drawer was counted (looks back up to 60 days) */
function dcPrevCount(day){
  for(let i=1;i<=60;i++){
    const dd = addDaysISO(day, -i), v = DB.reminderState && DB.reminderState[dcKey(dd)];
    if(!v) continue;
    try{ const o = JSON.parse(v); if(o.counted!=='' && o.counted!=null) return {day: dd, amount: Number(o.counted)||0}; }catch(e){}
  }
  return null;
}
function dcLoad(day){
  try{ const v = DB.reminderState && DB.reminderState[dcKey(day)]; const o = v ? JSON.parse(v) : null;
       return o ? Object.assign(dcBlank(), o) : dcBlank(); }catch(e){ return dcBlank(); }
}
let dcSaveTimer = null;
function dcStore(day, d){
  DB.reminderState = DB.reminderState || {};
  const empty = !d.items.length && !d.topups.length && d.counted==='' && !d.note && (d.start===''||d.start==null);
  if(empty && !DB.reminderState[dcKey(day)]) return;
  DB.reminderState[dcKey(day)] = JSON.stringify(d);
  clearTimeout(dcSaveTimer);
  const el = document.getElementById('dcSaved'); if(el) el.textContent = LANG==='zh' ? '保存中…' : 'Saving…';
  dcSaveTimer = setTimeout(()=>{ saveDB(DB); const e2 = document.getElementById('dcSaved'); if(e2) e2.textContent = LANG==='zh' ? '已保存' : 'Saved'; }, 500);
}
/* payment method → cash / card / transfer / rmb, however it was written (Card, 카드, 刷卡,
   bank transfer, 이체 …). Something else that was filled in (e.g. kakaopay) is 'other' —
   only an empty method is 'unpaid'. */
function dcPayKey(m){
  const v = String(m||'').trim().toLowerCase();
  if(!v) return 'unpaid';
  if(/^(cash|현금|现金)$/.test(v)) return 'cash';
  if(/card|카드|刷卡|信用卡|credit/.test(v)) return 'card';
  if(/transfer|이체|송금|계좌|转账|^tf$|bank/.test(v)) return 'transfer';
  if(/alipay|wechat|支付宝|微信|rmb|人民币/.test(v)) return 'rmb';
  return 'other';
}
/* everything the CRM already knows about that day */
/* A plan swapped for another one on the very same day (e.g. postpaid PLAN A changed to 5G EASY L
   right after signing up) is one sale, not two: only the newer plan is counted. */
function dcReplacedSameDay(s){
  if(s.isActive || CANCEL_REASONS.includes(s.changeReason) || !s.endedAt) return false;
  return DB.services.some(o=> o!==s && o.customerId===s.customerId && o.type===s.type && o.activationDate===s.activationDate
    && (o.isActive || (Number(o.endedSeq)||0) > (Number(s.endedSeq)||0)));
}
function dcAuto(day){
  const a = {rmbY:0, rmbEst:false, otherPayN:0, otherPayAmt:0, otherPayNames:new Set(), cashList:[], d90:0, d60:0, d30:0, d15:0, rc:0, dOther:0, preCount:0, cash:0, transfer:0, card:0, rmb:0, unpaidN:0, unpaidAmt:0,
             postN:0, postAmt:0, rc36:0, rcOther:0, rcAmt:0};
  DB.services.forEach(s=>{
    if(!isSubscriptionType(s.type) || s.activationDate!==day) return;
    if(dcReplacedSameDay(s)){ a.skipped = (a.skipped||0) + 1; a.skippedAmt = (a.skippedAmt||0) + (Number(s.sellingPrice)||0); return; }
    if(s.type==='prepaid'){
      a.preCount++;
      const dd = Number(s.durationDays)||0, isRc = planLengthLabel(s)[0]==='rc';
      // a recharge is counted on its own, not as a 1-month plan
      if(isRc) a.rc++; else if(dd===90) a.d90++; else if(dd===60) a.d60++; else if(dd===30) a.d30++; else if(dd===15 || dd===14) a.d15++; else a.dOther++;
      // each payment part (two when split, e.g. half cash, half card) goes under its own method
      const parts = payParts(s), split = parts.length > 1;
      parts.forEach(({m, k, won:amt})=>{
        if(k==='unpaid'){ a.unpaidN++; a.unpaidAmt += amt; }
        else if(k==='other'){ a.otherPayN++; a.otherPayAmt += amt; a.otherPayNames.add(String(m)); }
        else a[k] += amt;
        if(k==='rmb'){ const r = rmbOf(s); if(!split && r.yuan!=null) a.rmbY += r.yuan; else a.rmbEst = true; }
        if(k==='cash') a.cashList.push({name: (getCustomer(s.customerId)||{}).name || '', plan: planLengthLabel(s)[1] + (split ? (LANG==='zh'?' · 部分现金':' · part cash') : ''), amt, cid: s.customerId, time: saleTimeOf(s)});
        if(planLengthLabel(s)[0]==='rc' && k!=='unpaid' && k!=='other') a.rcAmt += amt;
      });
      if(planLengthLabel(s)[0]==='rc'){ const p = Number(s.price)||0; if(p===36000 || p===36300) a.rc36++; else a.rcOther++; }
    } else if(s.type==='postpaid'){
      a.postN++; a.postAmt += (s.actualProfit ? Number(s.actualProfit) : Number(s.expectedProfit)) || 0;
    }
  });
  // money in by method (₩) still includes recharges — that's what is in the drawer / bank.
  // Recharges are kept apart from the income: prePlans = prepaid money without recharges.
  a.preTotal = a.cash + a.transfer + a.card + a.rmb;   // RMB sales counted at their won price
  a.prePlans = a.preTotal - a.rcAmt;
  return a;
}
/* Top-ups are paid in advance by Jason, Jihan, or with store money (cash from the drawer).
   Jason's and Jihan's are paid back by the company — from the drawer once ticked "Paid back". */
const DC_PEOPLE = ['Jason','Jihan','Store'];
function dcWho(t){ const w = t.who || t.staff || ''; return DC_PEOPLE.find(p=> p.toLowerCase()===String(w).trim().toLowerCase()) || (w ? w : 'Jason'); }
function dcCalc(day, d){
  const a = dcAuto(day);
  const o = {cash:0, transfer:0, card:0, rmb:0, freeQty:0, total:0, spQty:0, spCharged:0, spFree:0};
  d.items.forEach(it=>{
    const qty = Number(it.qty)||0, amt = Number(it.amount)||0, pay = DC_PAY.includes(it.pay) ? it.pay : 'cash';
    const isSp = /screen|protector|贴膜|膜/i.test(it.name||'');
    if(pay==='free'){ o.freeQty += qty; if(isSp) o.spFree += qty; }
    else { o[pay] += amt; if(pay!=='rmb') o.total += amt; if(isSp) o.spCharged += amt; }
    if(isSp) o.spQty += qty;
  });
  // top-ups: totals per person. Only store money comes out of the drawer; Jason's and
  // Jihan's own money is settled by hand later, so it doesn't touch the cash count
  const amt = t=> Number(t.amount)||0;
  const byWho = {}; d.topups.forEach(t=>{ const w = dcWho(t); byWho[w] = (byWho[w]||0) + amt(t); });
  const topStore = byWho.Store || 0;
  const topAll = d.topups.reduce((x,t)=> x + amt(t), 0), topPaid = 0, topOwed = 0;
  // money in by method, prepaid sales and other sales (screen protectors…) together
  const cashAll = a.cash + o.cash, tfAll = a.transfer + o.transfer, cardAll = a.card + o.card;
  const total = cashAll + tfAll + cardAll + a.rmb;   // RMB sales at their won price (e.g. ¥180 = ₩36,000)
  const income = total - a.rcAmt + a.postAmt;   // recharges are not part of the income
  const allIn = total + a.postAmt;              // everything together, recharges included
  const drawerOut = topStore;
  // today's cash only: what should have been added to the drawer today
  const cashToday = a.cash + o.cash - drawerOut;
  // drawer at the start of the day = the last cash count before today (or typed by hand)
  const prev = dcPrevCount(day);
  const startTyped = d.start!=='' && d.start!=null;
  const start = startTyped ? (Number(d.start)||0) : (prev ? prev.amount : 0);
  const cashExpected = start + cashToday;
  const counted = d.counted==='' || d.counted==null ? null : Number(d.counted)||0;
  return {cashAll, tfAll, cardAll, total, allIn, a, o, byWho, topAll, topPaid, topStore, topOwed, drawerOut, income, cashToday, start, startTyped, prev, cashExpected, counted,
          grew: counted==null ? null : counted - start, diff: counted==null ? null : counted - cashExpected};
}
function dcFmtY(n){ n = Math.round((Number(n)||0)*100)/100; return '¥'+n.toLocaleString('en-US'); }
function renderDailyClosing(){
  const zh = LANG==='zh';
  if(!dcDay || !isIsoDate(dcDay)) dcDay = todayISO();
  document.getElementById('dcDate').value = dcDay;
  document.getElementById('dcToday').textContent = zh ? '今天' : 'Today';
  document.getElementById('dcToday').classList.toggle('on', dcDay===todayISO());
  document.getElementById('dcExport').textContent = zh ? '导出本月 Excel' : 'Export month to Excel';
  document.getElementById('dcSaved').textContent = '';

  const d = dcLoad(dcDay), c = dcCalc(dcDay, d), a = c.a;
  const W = n=> fmtWon(n);
  const step = (n, title, sub, body, done)=> `<div class="card dc-step ${done?'done':''}">
      <div class="dc-step-h"><span class="dc-num">${done ? '✓' : n}</span><div><div class="dc-step-t">${title}</div>${sub?`<div class="dc-step-s">${sub}</div>`:''}</div></div>${body}</div>`;
  const payName = k=> ({cash:zh?'现金':'Cash', card:zh?'刷卡':'Card', transfer:zh?'转账':'Transfer', rmb:zh?'人民币':'RMB', free:zh?'免费':'Free'})[k];
  const whoName = w=> w==='Store' ? (zh?'店里的钱':'Store money') : w;

  // ---- summary (right side)
  const cashState = c.diff==null ? `<div class="dc-cash-state wait">${zh?'还没点钞':'Not counted yet'}</div>`
    : c.diff===0 ? `<div class="dc-cash-state ok">✓ ${zh?'现金对上了':'Cash matches'}</div>`
    : `<div class="dc-cash-state bad">${c.diff>0 ? (zh?'多了 ':'Over by ') : (zh?'少了 ':'Short by ')}${W(Math.abs(c.diff))}</div>`;
  document.getElementById('dcKpis').innerHTML = `
    <div class="card dc-sum">
      <div class="dc-sum-l">${zh?'当日收入总':'Today\'s income'}</div>
      <div class="dc-sum-v">${W(c.income)}</div>
      <div class="dc-sum-cap">${zh?'先付 + 后付 + 其他（不含充值）':'Prepaid + Postpaid + Other (no recharge)'}</div>
      <div class="dc-sum-all"><span>${zh?'全部合计（含充值）':'All total (incl. recharge)'}</span><b>${W(c.allIn)}</b></div>
      <div class="dc-sum-rows">
        <div><span><i class="dcdot dc-cash"></i>${zh?'现金':'Cash'}</span><b>${W(c.cashAll)}</b></div>
        <div><span><i class="dcdot dc-tf"></i>${zh?'转账':'Transfer'}</span><b>${W(c.tfAll)}</b></div>
        <div><span><i class="dcdot dc-card"></i>${zh?'刷卡':'Card'}</span><b>${W(c.cardAll)}</b></div>
        ${a.rmb ? `<div><span><i class="dcdot dc-rmb"></i>${zh?'人民币':'RMB'} <small class="incl" style="display:inline">${dcFmtY(a.rmbY)}${a.rmbEst?(zh?' + 未填':' + ? not typed'):''}</small></span><b>${W(a.rmb)}</b></div>` : ''}
        <div class="sub"><span><b>${zh?'合计':'Total'}</b>${c.o.total ? `<small class="incl">${zh?`含其他销售 ${W(c.o.total)}`:`incl. other sales ${W(c.o.total)}`}</small>` : ''}</span><b>${W(c.total)}</b></div>
        ${a.rcAmt || a.rc ? `<div class="sub rcline"><span>${zh?`− 其中充值 ${a.rc} 笔`:`− of which recharge × ${a.rc}`}<small class="incl">${zh?'不算收入':'not counted as income'}</small></span><b>${W(a.rcAmt)}</b></div>` : ''}
        <div class="sub"><span>${zh?'+ 后付':'+ Postpaid'}</span><b>${W(a.postAmt)}</b></div>
      </div>
      ${a.otherPayN ? `<div class="dc-alert">${zh?`${a.otherPayN} 笔用了其他付款方式（${escapeHtml([...a.otherPayNames].join(', '))}）${W(a.otherPayAmt)} — 没算进现金/转账/刷卡`:`${a.otherPayN} sale${a.otherPayN===1?'':'s'} paid by another method (${escapeHtml([...a.otherPayNames].join(', '))}) ${W(a.otherPayAmt)} — not in cash / transfer / card`}</div>` : ''}
      ${a.skipped ? `<div class="dc-alert soft">${zh?`${a.skipped} 笔当天换了套餐，只算新的那笔`:`${a.skipped} plan${a.skipped===1?'':'s'} changed the same day — only the new one counts`}</div>` : ''}
      ${a.unpaidN ? `<div class="dc-alert">${zh?`${a.unpaidN} 笔先付还没付款 / 没选付款方式（${W(a.unpaidAmt)}）— 不算在收入里`:`${a.unpaidN} prepaid sale${a.unpaidN===1?'':'s'} not paid yet / no method (${W(a.unpaidAmt)}) — not counted`}</div>` : ''}
      <div class="dc-sum-cash"><span>${zh?'抽屉应有现金':'Cash in drawer'}</span><b>${W(c.cashExpected)}</b></div>
      ${cashState}
    </div>`;

  // ---- step 1: from the CRM
  const s1 = `
    <div class="dc-chips">
      <div class="dc-chip"><b>${a.d90}</b><span>${zh?'90天':'90 days'}</span></div>
      <div class="dc-chip"><b>${a.d60}</b><span>${zh?'60天':'60 days'}</span></div>
      <div class="dc-chip"><b>${a.d30}</b><span>${zh?'1个月':'1 month'}</span></div>
      <div class="dc-chip"><b>${a.d15}</b><span>${zh?'15天':'15 days'}</span></div>
      <div class="dc-chip rc"><b>${a.rc}</b><span>${zh?'充值':'Recharge'}</span></div>
      <div class="dc-chip"><b>${a.postN}</b><span>${zh?'后付':'Postpaid'}</span></div>
      <div class="dc-chip total"><b>${a.preCount + a.postN}</b><span>${zh?'合计':'Total'}</span></div>
    </div>
    ${a.rc ? `<div class="dc-mini">${zh?`充值里 36/36.3：<b>${a.rc36}</b> · 其他：<b>${a.rcOther}</b>`:`Recharges at 36,000 / 36,300: <b>${a.rc36}</b> · other: <b>${a.rcOther}</b>`}</div>` : ''}
    ${dcWhoListHtml(dcDay)}`;

  // ---- step 2: other sales — same as a top-up: choose the item, quantity, price, payment, press Add
  const s2 = `
    <div class="dc-listhead"><button type="button" class="btn btn-primary" id="dcOpenItem">+ ${zh?'添加销售':'Add sale'}</button></div>
    <div class="dc-orders">
      ${d.items.map((it,i)=>{ const free = it.pay==='free'; return `<div class="dc-order item" data-i="${i}">
        <span class="dc-order-name">${escapeHtml(it.name||'—')}</span>
        <span class="dc-order-qty">× ${Number(it.qty)||0}</span>
        <b class="dc-order-amt">${free ? (zh?'免费':'Free') : W(Number(it.amount)||0)}</b>
        <span class="dc-paypill ${it.pay||'cash'}">${payName(it.pay||'cash')}</span>
        <button class="dc-x" data-del-item="${i}" title="${zh?'删除':'Remove'}" aria-label="Remove">×</button>
      </div>`; }).join('') || `<div class="dc-empty">${zh?'今天没有其他销售':'No other sales today'}</div>`}
    </div>
    ${d.items.length ? `<div class="dc-adds"><span class="dc-adds-total">${zh?'合计':'Total'} <b>${W(c.o.total)}</b>${c.o.freeQty?` · ${zh?'免费':'free'} ${c.o.freeQty}`:''}</span></div>` : ''}`;

  // ---- step 3: top-ups — pick who paid, type the amount, press Add (like an order)
  const s3 = `
    <div class="dc-listhead"><button type="button" class="btn btn-primary" id="dcOpenTop">+ ${zh?'添加垫付':'Add top-up'}</button></div>
    <div class="dc-orders">
      ${d.topups.map((t2,i)=>{ const who = dcWho(t2); return `<div class="dc-order top2" data-t="${i}">
        <span class="dc-who ${who==='Store'?'store':''}">${escapeHtml(whoName(who))}</span>
        <span class="dc-order-note">${escapeHtml(t2.note||'')}</span>
        <b class="dc-order-amt">${W(Number(t2.amount)||0)}</b>
        <button class="dc-x" data-del-top="${i}" title="${zh?'删除':'Remove'}" aria-label="Remove">×</button>
      </div>`; }).join('') || `<div class="dc-empty">${zh?'今天没有垫付':'No top-ups today'}</div>`}
    </div>
    ${d.topups.length ? `<div class="dc-whototals">${[...DC_PEOPLE, ...Object.keys(c.byWho).filter(w=>!DC_PEOPLE.includes(w))].filter(w=> c.byWho[w]).map(w=>`<div class="dc-wt ${w==='Store'?'store':''}"><span>${escapeHtml(whoName(w))}</span><b>${W(c.byWho[w])}</b>${w==='Store'?`<small>${zh?'从抽屉出':'from the drawer'}</small>`:`<small>${d.topups.filter(t=>dcWho(t)===w).length} ${zh?'笔':(d.topups.filter(t=>dcWho(t)===w).length===1?'top-up':'top-ups')}</small>`}</div>`).join('')}
      <div class="dc-wt all"><span>${zh?'合计':'Total'}</span><b>${W(c.topAll)}</b></div></div>` : ''}`;

  // ---- step 4: close the day
  const prevLbl = c.prev ? (zh ? `${shortDay(c.prev.day)} 点的钱` : `counted on ${shortDay(c.prev.day)}`) : (zh ? '没有之前的点钞 — 可手动填写' : 'no earlier count — type it if needed');
  const s4 = `
    <div class="dc-calc">
      <div class="in"><span>${zh?'抽屉里原有的现金（昨天）':'Drawer at the start (yesterday)'}<small>${c.startTyped ? (zh?'手动填写':'typed by hand') : prevLbl}</small></span>
        <div class="dc-money"><span>₩</span><input class="dc-in" id="dcStart" type="number" min="0" step="1000" value="${escapeHtml(String(c.startTyped ? d.start : (c.prev ? c.prev.amount : '')))}" placeholder="0"></div></div>
      <div><span>${zh?'+ 今天先付现金':'+ Prepaid cash today'}</span><b>${W(a.cash)}</b></div>
      <div><span>${zh?'+ 今天其他销售现金':'+ Other sales cash today'}</span><b>${W(c.o.cash)}</b></div>
      ${c.drawerOut ? `<div><span>${zh?'− 店里的钱垫付':'− Top-ups with store money'}</span><b>${W(c.drawerOut)}</b></div>` : ''}
      <div class="eq"><span>${zh?'= 现在抽屉应有现金':'= Cash that should be in the drawer now'}</span><b>${W(c.cashExpected)}</b></div>
      <div class="in today"><span>${zh?'今天抽屉里的钱':'Drawer money today'}<small>${zh?'点一下抽屉里的现金，填在这里':'count the cash in the drawer and type it here'}</small></span>
        <div class="dc-money big"><span>₩</span><input class="dc-in" id="dcCounted" type="number" step="1000" value="${escapeHtml(String(d.counted??''))}" placeholder="${zh?'输入金额':'amount'}"></div></div>
    </div>
    ${(()=>{ // today's cash, one by one — to match against what's in the drawer
      const lines = [];
      a.cashList.forEach(x=> lines.push(['+', x.amt, `${x.time ? `<span class="sale-time">${x.time}</span> ` : ''}<b>${escapeHtml(x.plan)}</b> · ${escapeHtml(x.name||'—')}`, 'pre', x.cid]));
      d.items.filter(it=> (it.pay||'cash')==='cash' && Number(it.amount)).forEach(it=> lines.push(['+', Number(it.amount)||0, `<b>${escapeHtml(it.name||'—')}</b> × ${Number(it.qty)||1}`, 'oth']));
      d.topups.forEach(t2=>{ if(dcWho(t2)==='Store') lines.push(['−', Number(t2.amount)||0, (zh?'垫付 · 店里的钱':'Top-up · store money')+(t2.note?` · ${escapeHtml(t2.note)}`:''), 'out']); });
      return `<details class="dc-cashlist" ${lines.length ? 'open' : ''}>
        <summary><span>${zh?'今天的现金明细':'Today\'s cash, one by one'}</span><b>${c.cashToday>=0?'+':'−'}${W(Math.abs(c.cashToday))}</b></summary>
        ${lines.length ? lines.map(([sg, v, txt, cls, cid])=>`<div class="dc-cl ${cls}" ${cid?`data-open-customer="${cid}" title="${zh?'打开客户':'Open customer'}"`:''}><span class="sg">${sg}</span><span class="tx">${txt}</span><b>${W(v)}</b></div>`).join('')
          : `<div class="dc-cl none">${zh?'今天没有现金':'No cash today'}</div>`}
        <div class="dc-cl tot"><span class="sg">=</span><span class="tx">${zh?`${a.cashList.length} 笔先付现金 · ${d.items.filter(it=>(it.pay||'cash')==='cash'&&Number(it.amount)).length} 笔其他现金`:`${a.cashList.length} prepaid in cash · ${d.items.filter(it=>(it.pay||'cash')==='cash'&&Number(it.amount)).length} other sale${d.items.filter(it=>(it.pay||'cash')==='cash'&&Number(it.amount)).length===1?'':'s'} in cash`}</span><b>${c.cashToday>=0?'+':'−'}${W(Math.abs(c.cashToday))}</b></div>
      </details>`; })()}
    ${c.counted==null ? '' : `<div class="dc-compare">
      <div><span>${zh?'抽屉今天多了':'Drawer went up today'}</span><b>${c.grew>=0?'+':'−'}${W(Math.abs(c.grew))}</b><small>${W(c.counted)} − ${W(c.start)}</small></div>
      <div class="vs">${zh?'对比':'vs'}</div>
      <div><span>${zh?'今天现金收入应为':'Today\'s cash should add'}</span><b>${c.cashToday>=0?'+':'−'}${W(Math.abs(c.cashToday))}</b><small>${zh?'只算现金':'cash only'}</small></div>
    </div>`}
    ${cashState}
    <textarea class="dc-in dc-note" id="dcNote" rows="2" placeholder="${zh?'备注（可选）':'Note (optional)'}">${escapeHtml(d.note||'')}</textarea>`;

  document.getElementById('dcAutoCard').outerHTML = `<div id="dcAutoCard">${
      step(1, zh?'今天的业务（自动）':'Today\'s sales (automatic)', zh?'来自 CRM — 不用输入':'From the CRM — nothing to type', s1, true)
    + step(2, zh?'其他销售':'Other sales', zh?'贴膜等 — 只用于当天结算，不进客户记录':'Screen protectors etc. — only for the daily count, never in customer records', s2, false)
    + step(3, zh?'垫付充值':'Top-ups paid in advance', zh?'Jason、Jihan 或店里的钱 — 只有店里的钱从抽屉出':'Jason, Jihan or store money — only store money comes out of the drawer', s3, false)
    + step(4, zh?'结束今天 — 点钞':'Close the day — count the cash', '', s4, c.diff===0)
  }</div>`;
  renderDailyMonth();
}
/* one row per day of the month, the same columns as the old Excel sheet */
function dcMonthRows(month){
  const [y, m] = month.split('-').map(Number), last = new Date(y, m, 0).getDate(), today = todayISO(), rows = [];
  for(let i=1;i<=last;i++){
    const day = `${month}-${String(i).padStart(2,'0')}`; if(day > today) break;
    const d = dcLoad(day), c = dcCalc(day, d), a = c.a;
    rows.push({day, a, c, d});
  }
  return rows;
}
/* Every plan counted on that day, by name — so a number that looks wrong can be checked.
   Plans that were later cancelled or replaced still count as a sale on their day; they are
   tagged, and the same customer twice on one day is flagged (often a plan entered twice). */
function dcWhoListHtml(day){
  const zh = LANG==='zh';
  const svcs = DB.services.filter(s=> isSubscriptionType(s.type) && s.activationDate===day);
  if(!svcs.length) return `<div class="dc-who-empty">${zh?'这天没有开通的套餐':'No plans activated on this day'}</div>`;
  const seen = {}; svcs.filter(s=>!dcReplacedSameDay(s)).forEach(s=>{ const k = s.customerId+'|'+s.type; seen[k] = (seen[k]||0) + 1; });
  const tag = s=>{
    if(dcReplacedSameDay(s)) return `<span class="dc-tag bad">${zh?'当天换了套餐 — 不计算':'Changed the same day — not counted'}</span>`;
    if(s.isActive) return '';
    if(CANCEL_REASONS.includes(s.changeReason)) return `<span class="dc-tag bad">${zh?'已取消':'Cancelled'}</span>`;
    return `<span class="dc-tag">${zh?'已换套餐':'Replaced'}</span>`;
  };
  const payTag = s=>{ const sp = splitOf(s);
    if(sp) return `<span class="dc-paystack">${sp.map(p=>{ const k = dcPayKey(p.m); return `<span class="dc-paypill ${k==='unpaid'?'other':k}">${k==='other'||k==='unpaid' ? escapeHtml(p.m) : dcPayName(k)}<small>${fmtWon(p.w)}</small></span>`; }).join('')}</span>`;
    const k = dcPayKey(s.paymentMethod);
    return k==='unpaid' ? `<span class="dc-unpaid">${zh?'未付款':'Not paid'}</span>`
         : k==='other' ? `<span class="dc-paypill other" title="${zh?'没算进现金/转账/刷卡':'Not in cash / transfer / card'}">${escapeHtml(String(s.paymentMethod))}</span>`
         : k==='rmb' ? `<span class="dc-paypill rmb" title="${escapeHtml(String(s.paymentMethod))}">${/wechat|微信/i.test(String(s.paymentMethod)) ? 'WeChat' : 'Alipay'}${rmbOf(s).yuan!=null ? `<small>${dcFmtY(rmbOf(s).yuan)}</small>` : ''}</span>`
         : `<span class="dc-paypill ${k}">${dcPayName(k)}</span>`; };
  const row = s=>{
    const c = getCustomer(s.customerId) || {}, pre = s.type==='prepaid', skip = dcReplacedSameDay(s);
    const plan = pre ? planLengthLabel(s)[1] : (s.plan || (zh?'后付':'Postpaid'));
    const dup = !skip && seen[s.customerId+'|'+s.type] > 1;
    const amt = pre ? (splitOf(s) ? paidWon(s) : dcPayKey(s.paymentMethod)==='rmb' ? rmbOf(s).won : (Number(s.sellingPrice)||0)) : ((s.actualProfit ? Number(s.actualProfit) : Number(s.expectedProfit))||0);
    return `<div class="dc-wr ${dup?'dup':''} ${skip?'skip':''}" data-open-customer="${s.customerId}" title="${zh?'打开客户':'Open customer'}">
      <span class="tm" title="${escapeHtml(saleTimeOf(s) ? '' : (saleEnteredText(s) || (zh?'没有记录时间':'No time saved')))}">${saleTimeOf(s) || '—'}</span>
      <span class="nm"><b>${escapeHtml(c.name||'—')}</b>${c.phone?`<small>${escapeHtml(c.phone)}</small>`:''}</span>
      <span class="pl ${pre && planLengthLabel(s)[0]==='rc' ? 'rc' : ''}">${escapeHtml(plan)} ${tag(s)} ${dup?`<span class="dc-tag warn">${zh?'同一客户两次':'Same customer twice'}</span>`:''}</span>
      <span class="py">${pre ? payTag(s) : ''}</span>
      <b class="am">${fmtWon(amt)}</b></div>`;
  };
  const isRc = s=> s.type==='prepaid' && planLengthLabel(s)[0]==='rc';
  // recharges are listed with the prepaid sales (marked orange), their amount shown on its own
  const groups = [
    {key:'pre',  title: zh?'先付（含充值）':'Prepaid (incl. recharge)',  list: svcs.filter(s=> s.type==='prepaid')},
    {key:'post', title: zh?'后付':'Postpaid', list: svcs.filter(s=> s.type==='postpaid')},
  ].filter(g=> g.list.length);
  // tucked away by default — tap to open; the choice is remembered
  let open = false; try{ open = localStorage.getItem('himobile_dc_who_open')==='1'; }catch(e){}
  const anyDup = svcs.some(s=> !dcReplacedSameDay(s) && seen[s.customerId+'|'+s.type] > 1);
  const nPre = svcs.filter(s=> s.type==='prepaid' && !dcReplacedSameDay(s)).length, nPost = svcs.filter(s=> s.type==='postpaid' && !dcReplacedSameDay(s)).length;
  return `<details class="dc-whobox" id="dcWhoBox" ${open?'open':''}>
    <summary><span class="t">${zh?'今天是谁':'Who today'}</span>
      <span class="c pre">${zh?'先付':'Prepaid'} ${nPre}</span><span class="c post">${zh?'后付':'Postpaid'} ${nPost}</span>
      ${anyDup ? `<span class="dc-tag warn">${zh?'有重复':'Possible duplicate'}</span>` : ''}
      <span class="tg">${zh?'展开 / 收起':'Show / hide'}</span></summary>
    <div class="dc-people">${groups.map(g=>{
    const counted = g.list.filter(s=>!dcReplacedSameDay(s));
    const sum = counted.reduce((x,s)=> x + (s.type==='prepaid' ? (splitOf(s) ? paidWon(s) : dcPayKey(s.paymentMethod)==='unpaid' ? 0 : Number(s.sellingPrice)||0) : ((s.actualProfit ? Number(s.actualProfit) : Number(s.expectedProfit))||0)), 0);
    return `<div class="dc-wg ${g.key}">
      ${(()=>{ const rcs = counted.filter(isRc), rcSum = rcs.reduce((x,s)=> x + (splitOf(s) ? paidWon(s) : dcPayKey(s.paymentMethod)==='unpaid' ? 0 : Number(s.sellingPrice)||0), 0);
        return `<div class="dc-wg-h"><span class="dot"></span><b>${g.title}</b><span class="n">${counted.length}</span>${rcs.length ? `<span class="rcnote">${zh?`其中充值 ${rcs.length} 笔 · ${fmtWon(rcSum)}`:`recharge ${rcs.length} · ${fmtWon(rcSum)}`}</span>` : ''}<span class="sum">${fmtWon(sum)}</span></div>`; })()}
      ${g.list.sort((a2,b2)=> (Number(b2.sellingPrice||b2.expectedProfit)||0) - (Number(a2.sellingPrice||a2.expectedProfit)||0)).map(row).join('')}
    </div>`; }).join('')}
    <div class="dc-who-foot">${zh?'点名字打开客户资料 · 已取消或之后换了套餐的，仍算在开通那天':'Tap a name to open the customer · plans cancelled or changed later still count on the day they started'}</div>
  </div></details>`;
}
/* the two pop-ups: add a sale / add a top-up — same look as the other CRM windows */
function dcPayName(k){ const zh = LANG==='zh'; return ({cash:zh?'现金':'Cash', card:zh?'刷卡':'Card', transfer:zh?'转账':'Transfer', rmb:zh?'人民币':'RMB', free:zh?'免费':'Free'})[k]; }
function dcOpenItemModal(){
  const zh = LANG==='zh', presets = dcItemPresets();
  dcItemDraft = {name: dcItemDraft.name || presets[0], qty:1, amount:'', pay: dcItemDraft.pay || 'cash'};
  const it0 = dcItemDraft;
  document.getElementById('dcItemTitle').textContent = zh ? '添加其他销售' : 'Add a sale';
  document.getElementById('dcItemAdd').textContent = zh ? '保存' : 'Save';
  document.getElementById('dcItemCancel').textContent = zh ? '取消' : 'Cancel';
  document.getElementById('dcItemBody').innerHTML = `
    <div class="form-field full"><label>${zh?'卖了什么？':'What was sold?'}</label>
      <div class="dc-presets">${presets.map(p=>`<button type="button" class="dc-preset ${it0.name===p?'on':''}" data-preset="${escapeHtml(p)}">${escapeHtml(p)}</button>`).join('')}</div>
      <input class="dc-in" id="dcItemName" value="${escapeHtml(it0.name||'')}" placeholder="${zh?'或者自己输入…':'or type it yourself…'}" list="dcItemList" style="margin-top:8px">
      <datalist id="dcItemList">${presets.map(p=>`<option value="${escapeHtml(p)}">`).join('')}</datalist></div>
    <div class="dc-form2">
      <div class="form-field"><label>${zh?'数量':'Quantity'}</label>
        <div class="dc-qty"><button type="button" data-dqty="-1" aria-label="Less">−</button><input id="dcItemQty" type="number" min="1" step="1" value="1"><button type="button" data-dqty="1" aria-label="More">+</button></div></div>
      <div class="form-field"><label>${zh?'价格（合计）':'Price (total)'}</label>
        <div class="dc-money"><span>₩</span><input id="dcItemAmt" type="number" min="0" step="1000" value="" placeholder="0" ${it0.pay==='free'?'disabled':''}></div></div>
    </div>
    <div class="form-field full"><label>${zh?'付款方式':'Payment method'}</label>
      <div class="dc-seg wide" id="dcItemPay">${['cash','card','transfer','free'].map(k=>`<button type="button" data-dpay="${k}" class="${it0.pay===k?'on':''}">${dcPayName(k)}</button>`).join('')}</div></div>`;
  document.getElementById('dcItemModal').classList.add('show');
  setTimeout(()=>{ const a = document.getElementById('dcItemAmt'); (a.disabled ? document.getElementById('dcItemName') : a).focus(); }, 60);
}
function dcTopHintText(who){
  const zh = LANG==='zh';
  return who==='Store' ? (zh?'店里的钱 — 从抽屉里出，会从应有现金里扣掉':'Store money — comes out of the drawer, so it is taken off the cash')
                       : (zh?'员工自己的钱 — 之后手动结算，不影响抽屉':'Their own money — settled by hand later, doesn\'t touch the drawer');
}
function dcOpenTopModal(){
  const zh = LANG==='zh', who = DC_PEOPLE.includes(dcTopDraft.who) ? dcTopDraft.who : 'Jason';
  dcTopDraft = {who, amount:'', note:''};
  const whoName = w=> w==='Store' ? (zh?'店里的钱':'Store money') : w;
  document.getElementById('dcTopTitle').textContent = zh ? '添加垫付充值' : 'Add a top-up';
  document.getElementById('dcTopAdd').textContent = zh ? '保存' : 'Save';
  document.getElementById('dcTopCancel').textContent = zh ? '取消' : 'Cancel';
  document.getElementById('dcTopBody').innerHTML = `
    <div class="form-field full"><label>${zh?'谁付的？':'Who paid?'}</label>
      <div class="dc-seg wide" id="dcTopWho">${DC_PEOPLE.map(p=>`<button type="button" data-draft-who="${p}" class="${who===p?'on':''}">${whoName(p)}</button>`).join('')}</div>
      <div class="dc-hint" id="dcTopHint">${dcTopHintText(who)}</div></div>
    <div class="form-field full"><label>${zh?'金额':'Amount'}</label>
      <div class="dc-money big"><span>₩</span><input id="dcTopAmt" type="number" min="0" step="1000" value="" placeholder="0"></div></div>
    <div class="form-field full"><label>${zh?'给谁充的（号码，可选）':'For whom (number, optional)'}</label>
      <input class="dc-in" id="dcTopNote" value="" placeholder="010-0000-0000"></div>`;
  document.getElementById('dcTopModal').classList.add('show');
  setTimeout(()=> document.getElementById('dcTopAmt').focus(), 60);
}
function renderDailyMonth(){
  const zh = LANG==='zh', month = dcDay.slice(0,7), rows = dcMonthRows(month);
  const tot = k=> rows.reduce((x,r)=> x + (Number(k(r))||0), 0);
  // every day with a sign-up, a recharge or any money — including sales not paid yet
  const shown = rows.slice().reverse().filter(r=> r.day===dcDay || r.a.preCount || r.a.postN || r.c.o.total || r.c.o.freeQty || r.a.unpaidN || r.c.o.rmb);
  const anyUnpaid = rows.some(r=> r.a.unpaidN);
  const cols = [
    {h: zh?'日期':'Date', v: r=> shortDay(r.day), k:'date'},
    // sign-ups by plan length; 15 days only shows when the month has any
    {h: zh?'90天':'90', v: r=> r.a.d90, k:'n', t: zh?'3个月':'3 months', cls:'c90'},
    {h: zh?'60天':'60', v: r=> r.a.d60, k:'n', t: zh?'2个月':'2 months', cls:'c60'},
    {h: zh?'30天':'30', v: r=> r.a.d30, k:'n', t: zh?'1个月（不含充值）':'1 month (not recharges)', cls:'c30'},
    ...(rows.some(r=> r.a.d15) ? [{h: zh?'15天':'15', v: r=> r.a.d15, k:'n', t: zh?'15天':'15 days', cls:'c15'}] : []),
    {h: zh?'充值':'Recharge', v: r=> r.a.rc, k:'n', cls:'crc'},
    {h: zh?'后付':'Postpaid', v: r=> r.a.postN, k:'n', t: zh?'后付卡数量':'Postpaid lines', cls:'cpo'},
    {h: zh?'现金':'Cash', v: r=> r.c.cashAll, k:'w', grp:'money', t: zh?'先付 + 其他销售':'Prepaid + other sales'},
    {h: zh?'转账':'Transfer', v: r=> r.c.tfAll, k:'w'},
    {h: zh?'刷卡':'Card', v: r=> r.c.cardAll, k:'w'},
    {h: zh?'人民币':'RMB', v: r=> r, k:'rmb', cls:'rmb', t: zh?'支付宝 / 微信：人民币实收 · 韩元价格（算进合计）':'Alipay / WeChat: yuan paid · won price (counted in the total)'},
    {h: zh?'合计':'Total', v: r=> r.c.total, k:'w', grp:'sum', t: zh?'现金 + 转账 + 刷卡（含充值和其他销售）':'Cash + transfer + card (incl. recharge and other sales)'},
    {h: zh?'其中充值':'Recharge ₩', v: r=> r.a.rcAmt, k:'w', cls:'rcw', t: zh?'包含在合计里，但不算收入':'Part of the total, but not counted as income'},
    {h: zh?'后付金额':'Postpaid ₩', v: r=> r.a.postAmt, k:'w'},
    ...(anyUnpaid ? [{h: zh?'未付款':'Not paid', v: r=> r.a.unpaidAmt, k:'u', t: zh?'还没付款 / 没选付款方式 — 不算在收入里':'Not paid yet / no payment method — not in the income'}] : []),
    {h: zh?'先付+后付+其他':'Prepaid + Postpaid + Other', v: r=> r.c.income, k:'w', cls:'inc', t: zh?'收入：先付（不含充值）+ 后付 + 其他销售':'Income: prepaid (no recharge) + postpaid + other sales'},
    {h: zh?'全部':'All total', v: r=> r.c.allIn, k:'w', cls:'allin', t: zh?'全部合计（含充值）= 收入 + 充值':'Everything incl. recharge = income + recharge'},
  ];
  const cell = (v, k)=> k==='w' ? (v ? fmtWon(v) : '<span class="z">–</span>')
    : k==='y' ? (v ? dcFmtY(v) : '<span class="z">–</span>')
    : k==='rmb' ? (v && v.a.rmb ? `${v.a.rmbY ? dcFmtY(v.a.rmbY) : '¥ ?'}${v.a.rmbEst && v.a.rmbY ? '+' : ''}<small class="won">${fmtWon(v.a.rmb)}</small>` : '<span class="z">–</span>')
    : k==='u' ? (v ? `<span class="dc-unpaid">${fmtWon(v)}</span>` : '<span class="z">–</span>')
    : k==='n' ? (v ? `<span class="dc-cnt">${v}</span>` : '<span class="z">–</span>') : v;
  const sumTiles = [
    [zh?'先付+后付+其他':'Prepaid + Postpaid + Other', fmtWon(tot(r=>r.c.income)), 'main'],
    [zh?'全部（含充值）':'All incl. recharge', fmtWon(tot(r=>r.c.allIn)), 'allin'],
    [zh?'现金':'Cash', fmtWon(tot(r=>r.c.cashAll))], [zh?'转账':'Transfer', fmtWon(tot(r=>r.c.tfAll))], [zh?'刷卡':'Card', fmtWon(tot(r=>r.c.cardAll))],
    [zh?'人民币':'RMB', `${dcFmtY(tot(r=>r.a.rmbY))} · ${fmtWon(tot(r=>r.a.rmb))}`, 'rmb'],
    [zh?'充值（另计）':'Recharge (separate)', `${tot(r=>r.a.rc)} · ${fmtWon(tot(r=>r.a.rcAmt))}`, 'rc'],
    [zh?'先付':'Plans', `${tot(r=>r.a.preCount - r.a.rc)} · ${fmtWon(tot(r=>r.a.prePlans))}`], [zh?'后付':'Postpaid', `${tot(r=>r.a.postN)} · ${fmtWon(tot(r=>r.a.postAmt))}`],
  ];
  const [yy, mm] = month.split('-').map(Number);
  const monthName = new Date(yy, mm-1, 1).toLocaleDateString(zh?'zh-CN':'en-US', {year:'numeric', month:'long'});
  document.getElementById('dcMonthCard').innerHTML = `
    <div class="dc-mhead">
      <div><div class="dc-step-t">${monthName}</div><div class="dc-step-s">${zh?'点一行就能打开那一天':'Tap a row to open that day'}</div></div>
      <div class="dc-mnav"><button type="button" class="btn btn-ghost btn-sm" data-dc-month="-1" aria-label="Previous month">‹</button><button type="button" class="btn btn-ghost btn-sm" data-dc-month="1" aria-label="Next month">›</button></div>
    </div>
    <div class="dc-mtiles">${sumTiles.map(([l,v,c2])=>`<div class="dc-mtile ${c2||''}"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
    <div class="dc-table-wrap"><table class="dc-table">
      <thead><tr>${cols.map(c2=>`<th class="${c2.k} ${c2.grp?'g-'+c2.grp:''} ${c2.cls||''}" ${c2.t?`title="${escapeHtml(c2.t)}"`:''}>${c2.h}</th>`).join('')}</tr></thead>
      <tbody>${shown.map(r=>`<tr data-dc-day="${r.day}" class="${r.day===dcDay?'on':''}" tabindex="0">${cols.map(c2=>`<td class="${c2.k} ${c2.grp?'g-'+c2.grp:''} ${c2.cls||''}">${cell(c2.v(r), c2.k)}</td>`).join('')}</tr>`).join('')
        || `<tr><td colspan="${cols.length}" class="dc-none">${zh?'这个月还没有记录':'Nothing this month yet'}</td></tr>`}</tbody>
      <tfoot><tr>${cols.map((c2,i)=>`<td class="${c2.k} ${c2.grp?'g-'+c2.grp:''} ${c2.cls||''}">${i===0 ? (zh?'合计':'Total') : c2.k==='rmb' ? (tot(r=>r.a.rmb) ? `${dcFmtY(tot(r=>r.a.rmbY))}<small class="won">${fmtWon(tot(r=>r.a.rmb))}</small>` : '<span class="z">–</span>') : cell(tot(c2.v), c2.k)}</td>`).join('')}</tr></tfoot>
    </table></div>`;
}
/* Excel in the same layout as the old sheet (two header rows, Chinese headers) */
function exportDailyMonth(){
  const month = dcDay.slice(0,7), rows = dcMonthRows(month);
  const h1 = ['日期','先付办理数量','','','','','','当日现金（cash）','转账金额（tf）','刷卡金额（card）','合计（含其他）','存现金额','人民币金额','后付卡数量','后付卡总金额','当日收入总（不含充值）','全部合计（含充值）','充值','','','贴膜','','','垫付合计','备注'];
  const h2 = ['','90天','60天','1个月','15天','充值','合计','','','','','','','','','','','36/363','其他','充值金额','数量','收费','未收费','',''];
  const data = rows.map(r=>[r.day, r.a.d90, r.a.d60, r.a.d30, r.a.d15, r.a.rc, r.a.preCount, r.c.cashAll, r.c.tfAll, r.c.cardAll, r.c.total,
    r.c.counted==null ? '' : r.c.counted, r.a.rmbY, r.a.postN, r.a.postAmt, r.c.income, r.c.allIn, r.a.rc36, r.a.rcOther, r.a.rcAmt, r.c.o.spQty, r.c.o.spCharged, r.c.o.spFree, r.c.topAll, r.d.note||'']);
  const sumCol = i=> data.reduce((x,r)=> x + (Number(r[i])||0), 0);
  const total = ['合计', ...Array.from({length:23}, (_,k)=> sumCol(k+1)), ''];
  const ws = XLSX.utils.aoa_to_sheet([h1, h2, ...data, total]);
  ws['!merges'] = [{s:{r:0,c:0},e:{r:1,c:0}}, {s:{r:0,c:1},e:{r:0,c:6}}, ...[7,8,9,10,11,12,13,14,15,16,23,24].map(c=>({s:{r:0,c},e:{r:1,c}})), {s:{r:0,c:17},e:{r:0,c:19}}, {s:{r:0,c:20},e:{r:0,c:22}}];
  ws['!cols'] = [12,6,6,6,6,6,6,14,14,14,14,12,12,10,14,14,16,8,8,12,6,10,8,12,24].map(w=>({wch:w}));
  // staff top-ups listed one by one on a second sheet
  const tops = [['日期','谁付的','金额','给谁充的']];
  rows.forEach(r=> r.d.topups.forEach(t2=>{ const w = dcWho(t2); tops.push([r.day, w==='Store'?'店里的钱':w, Number(t2.amount)||0, t2.note||'']); }));
  // totals per person for the month
  const per = {}; rows.forEach(r=> r.d.topups.forEach(t2=>{ const w = dcWho(t2); per[w] = (per[w]||0) + (Number(t2.amount)||0); }));
  tops.push([], ['合计']); Object.keys(per).forEach(w=> tops.push(['', w==='Store'?'店里的钱':w, per[w]]));
  const items = [['日期','项目','数量','金额','付款']];
  rows.forEach(r=> r.d.items.forEach(it=> items.push([r.day, it.name||'', Number(it.qty)||0, Number(it.amount)||0, it.pay||'cash'])));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, month);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(items), '其他销售');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tops), '垫付');
  XLSX.writeFile(wb, `Himobile_Daily_${month}.xlsx`);
  toast(t('toast.exported'));
}
(function(){
  const page = document.getElementById('page-daily'); if(!page) return;
  const roots = [page, document.getElementById('dcItemModal'), document.getElementById('dcTopModal')];
  const go = day=>{ if(isIsoDate(day)){ dcDay = day; renderDailyClosing(); } };
  document.getElementById('dcPrev').addEventListener('click', ()=> go(addDaysISO(dcDay, -1)));
  document.getElementById('dcNext').addEventListener('click', ()=> go(addDaysISO(dcDay, 1)));
  document.getElementById('dcToday').addEventListener('click', ()=> go(todayISO()));
  document.getElementById('dcDate').addEventListener('change', e=> go(e.target.value));
  document.getElementById('dcExport').addEventListener('click', exportDailyMonth);

  // typing: save right away, refresh the totals once the field is left (so the cursor isn't lost)
  const edit = (e, rerender)=>{
    const el = e.target; if(!el.classList || !el.classList.contains('dc-in') && !(el.type==='checkbox' && el.dataset.f)) return;
    const d = dcLoad(dcDay), item = el.closest('[data-i]'), top = el.closest('[data-t]'), f = el.dataset.f;
    const val = el.type==='checkbox' ? el.checked : (el.type==='number' ? (el.value==='' ? '' : Number(el.value)) : el.value);
    if(item) d.items[Number(item.dataset.i)][f] = val;
    else if(top) d.topups[Number(top.dataset.t)][f] = val;
    else if(el.id==='dcDeposit') d.deposit = val==='' ? 0 : val;
    else if(el.id==='dcCounted') d.counted = val;
    else if(el.id==='dcStart') d.start = val;
    else if(el.id==='dcNote') d.note = val;
    else return;
    dcStore(dcDay, d);
    if(rerender) setTimeout(dcRerenderKeepFocus, 0);
  };
  // re-draw the totals but keep the cursor in whatever field staff moved to
  function dcRerenderKeepFocus(){
    const f = document.activeElement, inPage = f && page.contains(f);
    const key = inPage ? { id: f.id, i: f.closest('[data-i]')?.dataset.i, t: f.closest('[data-t]')?.dataset.t, f: f.dataset.f } : null;
    const sel = inPage && f.selectionStart!=null ? [f.selectionStart, f.selectionEnd] : null;
    renderDailyClosing();
    if(!key) return;
    let el = key.id ? document.getElementById(key.id)
      : key.i!=null ? page.querySelector(`[data-i="${key.i}"] [data-f="${key.f}"]`)
      : key.t!=null ? page.querySelector(`[data-t="${key.t}"] [data-f="${key.f}"]`) : null;
    if(el){ el.focus(); if(sel && el.setSelectionRange) try{ el.setSelectionRange(sel[0], sel[1]); }catch(_){} }
  }
  // re-draw without the page jumping: the month table stays exactly where it was on screen
  function dcKeepMonthInView(fn){
    const card = document.getElementById('dcMonthCard'), before = card.getBoundingClientRect().top;
    fn();
    const after = document.getElementById('dcMonthCard').getBoundingClientRect().top;
    window.scrollBy(0, after - before);
  }
  // the top-up form: remember what's typed (no saving until Add); Enter adds it
  function dcAddTopup(){
    const amt = Number(document.getElementById('dcTopAmt').value)||0;
    if(!(amt>0)){ toast(LANG==='zh'?'先输入金额':'Type the amount first'); document.getElementById('dcTopAmt').focus(); return; }
    const d = dcLoad(dcDay);
    d.topups.push({id: uid('t'), who: dcTopDraft.who || 'Jason', amount: amt, note: document.getElementById('dcTopNote').value.trim()});
    dcStore(dcDay, d);
    dcTopDraft = {who: dcTopDraft.who, amount:'', note:''};   // same person next time
    document.getElementById('dcTopModal').classList.remove('show');
    renderDailyClosing();
    toast(LANG==='zh' ? '已添加' : 'Added');
  }
  function dcAddItem(){
    const zh = LANG==='zh', name = document.getElementById('dcItemName').value.trim();
    const qty = Math.max(1, Number(document.getElementById('dcItemQty').value)||1), free = dcItemDraft.pay==='free';
    const amt = free ? 0 : Number(document.getElementById('dcItemAmt').value)||0;
    if(!name){ toast(zh?'先选或输入项目':'Choose or type the item first'); document.getElementById('dcItemName').focus(); return; }
    if(!free && !(amt>0)){ toast(zh?'先输入价格（或选免费）':'Type the price first (or choose Free)'); document.getElementById('dcItemAmt').focus(); return; }
    const d = dcLoad(dcDay);
    d.items.push({id: uid('i'), name, qty, amount: amt, pay: dcItemDraft.pay||'cash'});
    dcStore(dcDay, d);
    dcItemDraft = {name, qty:1, amount:'', pay: dcItemDraft.pay||'cash'};   // same item and payment next time
    document.getElementById('dcItemModal').classList.remove('show');
    renderDailyClosing();
    toast(zh ? '已添加' : 'Added');
  }
  roots.forEach(root=> root.addEventListener('input', e=>{
    if(e.target.id==='dcItemName'){ dcItemDraft.name = e.target.value; document.querySelectorAll('[data-preset]').forEach(x=> x.classList.toggle('on', x.dataset.preset===e.target.value)); return; }
    if(e.target.id==='dcItemQty'){ dcItemDraft.qty = e.target.value; return; }
    if(e.target.id==='dcItemAmt'){ dcItemDraft.amount = e.target.value; return; }
    if(e.target.id==='dcTopAmt'){ dcTopDraft.amount = e.target.value; return; }
    if(e.target.id==='dcTopNote'){ dcTopDraft.note = e.target.value; return; }
  }));
  roots.forEach(root=> root.addEventListener('keydown', e=>{
    if(e.key==='Enter' && (e.target.id==='dcTopAmt' || e.target.id==='dcTopNote')){ e.preventDefault(); dcAddTopup(); }
    if(e.key==='Enter' && ['dcItemName','dcItemQty','dcItemAmt'].includes(e.target.id)){ e.preventDefault(); dcAddItem(); }
    if(e.key==='Enter' && e.target.matches && e.target.matches('tr[data-dc-day]')){ e.preventDefault(); e.target.click(); }
  }));
  page.addEventListener('toggle', e=>{ if(e.target.id==='dcWhoBox'){ try{ localStorage.setItem('himobile_dc_who_open', e.target.open ? '1' : '0'); }catch(_){} } }, true);
  page.addEventListener('input', e=> edit(e, false));
  page.addEventListener('change', e=> edit(e, true));
  roots.forEach(root=> root.addEventListener('click', e=>{
    const t2 = e.target;
    const oc = t2.closest('.dc-cl[data-open-customer], .dc-wr[data-open-customer]'); if(oc){ openCustomerDetail(oc.dataset.openCustomer); return; }
    if(t2.closest('#dcOpenItem')){ dcOpenItemModal(); return; }
    if(t2.closest('#dcOpenTop')){ dcOpenTopModal(); return; }
    const mn = t2.closest('[data-dc-month]'); if(mn){
      const [y2, m2] = dcDay.slice(0,7).split('-').map(Number), dt = new Date(y2, m2-1+Number(mn.dataset.dcMonth), 1);
      const first = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-01`;
      if(first > todayISO()) return;
      const last = new Date(dt.getFullYear(), dt.getMonth()+1, 0); let target = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(last.getDate()).padStart(2,'0')}`;
      if(target > todayISO()) target = todayISO();
      dcKeepMonthInView(()=> go(target)); return;
    }
    // open that day but stay where you are on the page
    const row = t2.closest('[data-dc-day]'); if(row){ dcKeepMonthInView(()=> go(row.dataset.dcDay)); return; }
    const d = dcLoad(dcDay), zh = LANG==='zh';
    if(t2.closest('[data-add-item]')){
      const sp = t2.closest('[data-add-item]').dataset.addItem==='sp';
      d.items.push({id: uid('i'), name: sp ? (zh?'贴膜':'Screen protector') : '', qty:1, amount:'', pay:'cash'});
      dcStore(dcDay, d); renderDailyClosing();
      const ins = page.querySelectorAll('.dc-line:not(.top)'); const last = ins[ins.length-1];
      if(last) last.querySelector(sp ? '[data-f="amount"]' : '[data-f="name"]').focus();
      return;
    }
    const dw = t2.closest('[data-draft-who]'); if(dw){ dcTopDraft.who = dw.dataset.draftWho; document.querySelectorAll('[data-draft-who]').forEach(x=> x.classList.toggle('on', x===dw));
      const h = document.getElementById('dcTopHint'); if(h) h.textContent = dcTopHintText(dcTopDraft.who);
      document.getElementById('dcTopAmt').focus(); return; }
    if(t2.closest('#dcTopAdd')){ dcAddTopup(); return; }
    const pr = t2.closest('[data-preset]'); if(pr){ dcItemDraft.name = pr.dataset.preset; document.getElementById('dcItemName').value = pr.dataset.preset; document.querySelectorAll('[data-preset]').forEach(x=> x.classList.toggle('on', x===pr)); document.getElementById('dcItemAmt').focus(); return; }
    const dq = t2.closest('[data-dqty]'); if(dq){ const el = document.getElementById('dcItemQty'); dcItemDraft.qty = Math.max(1, (Number(el.value)||1) + Number(dq.dataset.dqty)); el.value = dcItemDraft.qty; return; }
    const dp = t2.closest('[data-dpay]'); if(dp){ dcItemDraft.pay = dp.dataset.dpay; document.querySelectorAll('[data-dpay]').forEach(x=> x.classList.toggle('on', x===dp)); const am = document.getElementById('dcItemAmt'); am.disabled = dcItemDraft.pay==='free'; if(!am.disabled) am.focus(); return; }
    if(t2.closest('#dcItemAdd')){ dcAddItem(); return; }
    if(t2.closest('[data-add-top]')){
      d.topups.push({id: uid('t'), who: t2.closest('[data-add-top]').dataset.addTop, amount:'', note:'', repaid:false});
      dcStore(dcDay, d); renderDailyClosing();
      const ins = page.querySelectorAll('.dc-line.top'); const last = ins[ins.length-1];
      if(last) last.querySelector('[data-f="amount"]').focus();
      return;
    }
    const pay = t2.closest('[data-pay]'); if(pay){ const i = Number(pay.closest('[data-seg-item]').dataset.segItem); d.items[i].pay = pay.dataset.pay; if(pay.dataset.pay==='free') d.items[i].amount = 0; dcStore(dcDay, d); renderDailyClosing(); return; }
    const who = t2.closest('[data-who]'); if(who){ const i = Number(who.closest('[data-seg-top]').dataset.segTop); d.topups[i].who = who.dataset.who; delete d.topups[i].staff; if(who.dataset.who==='Store') d.topups[i].repaid = false; dcStore(dcDay, d); renderDailyClosing(); return; }
    const rp = t2.closest('[data-repaid]'); if(rp){ const i = Number(rp.dataset.repaid); d.topups[i].repaid = !d.topups[i].repaid; dcStore(dcDay, d); renderDailyClosing(); return; }
    const q = t2.closest('[data-qty]'); if(q){ const i = Number(q.closest('[data-i]').dataset.i); d.items[i].qty = Math.max(0, (Number(d.items[i].qty)||0) + Number(q.dataset.qty)); dcStore(dcDay, d); renderDailyClosing(); return; }
    const di = t2.closest('[data-del-item]'); if(di){ d.items.splice(Number(di.dataset.delItem), 1); dcStore(dcDay, d); renderDailyClosing(); return; }
    const dt = t2.closest('[data-del-top]'); if(dt){ d.topups.splice(Number(dt.dataset.delTop), 1); dcStore(dcDay, d); renderDailyClosing(); return; }
  }));
})();

/* Keep sticky panels (Daily closing summary) below the sticky top bar, whatever its height */
(function(){
  const bar = document.querySelector('.topbar'); if(!bar) return;
  const set = ()=> document.documentElement.style.setProperty('--topbar-h', Math.ceil(bar.getBoundingClientRect().height)+'px');
  set(); window.addEventListener('resize', set);
  if(window.ResizeObserver) new ResizeObserver(set).observe(bar);
})();
