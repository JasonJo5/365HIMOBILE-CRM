/* 365Himobile CRM - js/02-plans.js: Plan helpers: status, stay time, undo cancellation, AI rules.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* ---------------- derived helpers ---------------- */
function getCustomer(id){ return DB.customers.find(c=>c.id===id); }
function customerServices(id){ return DB.services.filter(s=>s.customerId===id); }
/* When a customer was actually acquired: their stored createdAt for customers added through
   this app, falling back to the earliest service activation date for imported/legacy
   customers who never had createdAt set — much more accurate than treating every import as
   "joined today". */
/* ---------------- Years in Korea: a countdown ----------------
   "Years in Korea" is how much longer the customer will stay, as told to staff on a given day.
   It counts down from that day: 5 months entered today shows 0 five months later.
   Start of the countdown: the day staff last typed the value (kept in reminderState as
   'stay:<customerId>' = 'YYYY-MM-DD|value', which already syncs to the server), otherwise the
   customer's first prepaid sign-up (the value is asked at the first sign-up and keeps counting
   down across recharges), otherwise their first plan or the day they were added. */
function stayKey(id){ return 'stay:'+id; }
function hasStay(c){ return !!c && c.years!==undefined && c.years!==null && c.years!=='' && !isNaN(Number(c.years)); }
function stayStart(c){
  const v = DB.reminderState && DB.reminderState[stayKey(c.id)];
  if(v){ const [d, y] = String(v).split('|'); if(isIsoDate(d) && Number(y)===Number(c.years)) return d; }
  const svcs = customerServices(c.id).filter(x=>isIsoDate(x.activationDate));
  const pre = svcs.filter(x=>x.type==='prepaid').map(x=>x.activationDate).sort()[0];
  if(pre) return pre;
  const any = svcs.map(x=>x.activationDate).sort()[0];
  if(any) return any;
  return c.createdAt ? String(c.createdAt).slice(0,10) : null;
}
/* years of stay left today (never below 0), or null when not filled in */
function stayLeft(c){
  if(!hasStay(c)) return null;
  const y = Number(c.years), start = stayStart(c);
  if(!start || !(y>0)) return Math.max(0, y);
  const used = Math.max(0, daysBetween(start, todayISO())) / 365.25;
  return Math.max(0, y - used);
}
/* the same, rounded to 0.1 year — what the form and Sheet View show and edit */
function stayLeftRounded(c){ const v = stayLeft(c); return v==null ? null : Math.round(v*10)/10; }
/* "1 yr 4 mo", "5 mo", "Stay ended" */
function stayLeftText(c){
  const v = stayLeft(c); if(v==null) return '—';
  const zh = LANG==='zh', m = Math.round(v*12);
  if(m<=0) return zh ? '0（已到期）' : '0 (stay ended)';
  const yy = Math.floor(m/12), mm = m%12;
  if(zh) return (yy?yy+'年':'') + (mm?mm+'个月':'');
  return [yy ? yy+(yy===1?' yr':' yrs') : '', mm ? mm+' mo' : ''].filter(Boolean).join(' ');
}
/* call whenever staff type a new value: the countdown starts again from today */
function markStaySet(c){ if(c && c.id){ DB.reminderState = DB.reminderState || {}; DB.reminderState[stayKey(c.id)] = todayISO()+'|'+(Number(c.years)||0); } }
function customerJoinDate(c){
  if(c.createdAt) return c.createdAt;
  const svcs = customerServices(c.id).map(s=>s.activationDate).filter(isIsoDate).sort();
  return svcs.length ? svcs[0] : null;
}
/* Real percentage change between two numbers, for dashboard trend arrows — replaces the
   previous hardcoded "+12%"/"+8%" placeholders that never reflected actual data. */
function computeDelta(current, previous){
  if(!previous && !current) return {pct:0, up:true, na:true};
  if(!previous) return {pct:0, up:true, isNew:true, na:false};
  const pct = Math.round(((current-previous)/previous)*100);
  return {pct: Math.abs(pct), up: pct>=0, na:false};
}
/* SIM freeze — postpaid only. A contract can be frozen for at most 60 days in total (was 76
   until Dec 2026). Stored as an array (not a single freeze object) since a customer can freeze
   more than once across a contract, as long as the total across all of them stays within the
   cap. Rules + saving: checkFreeze / applyFreeze in js/04-customer-forms.js. */
const MAX_FREEZE_DAYS = 60;
/* Freezes saved from Dec 17 2026 on have excl:true — their endDate is the day the SIM works
   again (Dec 20 → Feb 18 = 60 days). Older ones counted the endDate as a frozen day too. */
function freezeLastDay(f){ return f.excl ? addDaysISO(f.endDate, -1) : f.endDate; }
function freezeDays(f){ return Math.max(0, daysBetween(f.startDate, freezeLastDay(f)) + 1); }
function currentFreezeFor(svc){
  const today = todayISO();
  return ((svc && svc.freezes) || []).find(f=> f.startDate<=today && today<=freezeLastDay(f)) || null;
}
function isServiceCurrentlyFrozen(svc){ return !!currentFreezeFor(svc); }
/* frozen days used on this contract (leaving out `except`, the freeze being edited) */
function totalFrozenDaysUsed(svc, except){
  return ((svc && svc.freezes) || []).filter(f=> f!==except).reduce((sum,f)=> sum + freezeDays(f), 0);
}
function computedStatus(svc){
  // a subscription that's been explicitly superseded (via Change Plan / Change to Postpaid /
  // Cancel Subscription) is never "active" again, no matter what its expiry date says —
  // otherwise it keeps showing a green "Active" pill and looks like a duplicate subscription
  if(isSubscriptionType(svc.type) && svc.isActive===false) return 'superseded';
  if(svc.status==='cancelled') return 'cancelled';
  if(svc.status==='payment_pending' || svc.status==='docs_pending') return svc.status;
  if(!svc.expiryDate) return svc.status||'active';
  const d = daysBetween(todayISO(), svc.expiryDate);
  if(d < 0) return svc.type==='postpaid' ? 'over_contract' : 'expired';
  if(d <= 7) return 'expiring_soon';
  return 'active';
}

/* ============================================================
   Subscription lifecycle — enforces "one customer = one active
   subscription". This is the ONLY code path allowed to create or
   end a prepaid/postpaid subscription, so the rule can't be bypassed
   no matter which button or flow triggers it (per requirement #7).
   ============================================================ */
/* Only 'prepaid' and 'postpaid' service records represent a subscription that this rule
   applies to — porting/transfer/topup/cancel-log entries are just transactional records
   and don't compete for the "one active subscription" slot. */
function isSubscriptionType(type){ return type==='prepaid' || type==='postpaid'; }
function activeSubscriptionFor(customerId){
  return DB.services.find(s=>s.customerId===customerId && s.isActive) || null;
}
function subscriptionHistoryFor(customerId){
  return DB.services.filter(s=>s.customerId===customerId && isSubscriptionType(s.type) && !s.isActive)
    .sort((a,b)=> (b.endedSeq||0)-(a.endedSeq||0) || new Date(b.endedAt||b.activationDate||0)-new Date(a.endedAt||a.activationDate||0));
}
/* Ends whatever subscription is currently active for this customer (if any) and activates
   newServiceData as the new one. This is the single choke point for every "new subscription",
   "change to postpaid", and "change plan" action, so duplicates are structurally impossible. */
/* Early recharge (Dec 2026): a prepaid customer who recharges BEFORE the current plan ends
   doesn't lose the days left — the new plan's end = old end + its own days (old plan ends the
   20th, recharged on the 18th → new end = 20th + 30). The sale still belongs to the payment day
   (activationDate, which every report uses), durationDays stays the plan's own length (30 =
   Recharge), and the leftover days are kept as carryDays. So: end = start + length + carryDays. */
function carryDaysOf(svc){ return Math.max(0, Math.round(Number(svc && svc.carryDays)||0)); }
function expectedExpiryOf(svc){ return addDaysISO(svc.activationDate, (Number(svc.durationDays)||0) + carryDaysOf(svc)); }
/* days still left on `prev` (a prepaid plan) on `day` — what an early recharge carries over */
function prepaidDaysLeftOn(prev, day){
  if(!prev || prev.type!=='prepaid' || !isIsoDate(prev.expiryDate) || !isIsoDate(day)) return 0;
  return Math.max(0, daysBetween(day, prev.expiryDate));
}
function setActiveSubscription(customerId, newServiceData, reason){
  DB.services.filter(s=>s.customerId===customerId && s.isActive).forEach(s=>{
    s.isActive = false;
    s.endedAt = todayISO();
    s.endedSeq = Date.now(); // millisecond-precision tiebreak so same-day history sorts correctly
    s.changeReason = reason || 'other';
  });
  const rmb = newServiceData._rmb; delete newServiceData._rmb;
  const split = newServiceData._split; delete newServiceData._split;
  // when it was entered: now, unless typed by hand (_at: '...') or unknown, as in an Excel import (_at: '')
  const at = newServiceData._at; delete newServiceData._at;
  const svc = { id: uid('s'), isActive:true, endedAt:null, changeReason:'new', ...newServiceData, customerId };
  if(rmb!=null) rmbStore(svc.id, rmb);
  if(split!=null) splitStore(svc.id, split);
  if(isSubscriptionType(svc.type)) saleStampStore(svc.id, at==null ? saleStampNow() : at);
  DB.services.push(svc);
  const cust = getCustomer(customerId);
  if(cust && isSubscriptionType(svc.type)) cust.subType = svc.type;
  return svc;
}
/* Ends the active subscription with no replacement — e.g. the customer is discontinuing. */
function endActiveSubscription(customerId, reason){
  const actives = DB.services.filter(s=>s.customerId===customerId && s.isActive);
  actives.forEach(s=>{
    // remember how the plan looked before, so the cancellation can be undone from any PC
    // (reminderState syncs to the server): 'cancel:<serviceId>' = {d: day cancelled, r: old reason, n: old notes}
    DB.reminderState = DB.reminderState || {};
    DB.reminderState[cancelRecKey(s.id)] = JSON.stringify({d: todayISO(), r: s.changeReason||'new', n: s.notes||''});
    s.isActive=false; s.endedAt=todayISO(); s.endedSeq=Date.now(); s.changeReason=reason||'cancelled';
  });
  return actives;
}
/* ---------------- Undo a cancellation (any time, any PC) ----------------
   A plan ended with "Cancel subscription" can be put back exactly as it was on the day it was
   cancelled: same start and end dates, price and notes. Nothing restarts from today. */
const CANCEL_REASONS = ['cancelled','switched_carrier','other'];
function cancelRecKey(serviceId){ return 'cancel:'+serviceId; }
function cancelRecord(serviceId){
  try{ const v = DB.reminderState && DB.reminderState[cancelRecKey(serviceId)]; const o = v ? JSON.parse(v) : null; return o && o.d ? o : null; }catch(e){ return null; }
}
/* the customer's cancelled plan, when they have no active plan and their latest plan was cancelled */
function cancelledPlanFor(customerId){
  if(DB.services.some(x=>x.customerId===customerId && x.isActive && isSubscriptionType(x.type))) return null;
  const last = [...customerServices(customerId)].filter(x=>isSubscriptionType(x.type)).sort((a,b)=> (b.endedSeq||0)-(a.endedSeq||0))[0];
  if(!last || last.isActive || !last.endedAt || !CANCEL_REASONS.includes(last.changeReason)) return null;
  return last;
}
function undoCancelKeepDates(customerId){
  const cust = getCustomer(customerId), s = cancelledPlanFor(customerId);
  if(!cust || !s) return false;
  const rec = cancelRecord(s.id);
  DB.services.filter(x=>x.customerId===customerId && x.isActive && x.id!==s.id).forEach(x=>{ x.isActive=false; });
  s.isActive = true; s.endedAt = null; s.endedSeq = null;
  s.changeReason = rec && rec.r ? rec.r : 'new';
  if(rec && typeof rec.n==='string') s.notes = rec.n;   // drop the note added when cancelling
  if(isSubscriptionType(s.type)) cust.subType = s.type;
  if(rec) DB.reminderState[cancelRecKey(s.id)] = JSON.stringify(Object.assign(rec, {undone: todayISO()}));
  forgetCancelUndo(customerId);
  saveDB(DB);
  toast(LANG==='zh' ? `已撤销取消 — 套餐恢复原样（${fmtDateHuman(s.activationDate)} → ${fmtDateHuman(s.expiryDate)}）`
                    : `Cancellation undone — plan back as it was (${fmtDateHuman(s.activationDate)} → ${fmtDateHuman(s.expiryDate)})`);
  if(typeof hideUndo==='function') hideUndo();
  openCustomerDetail(customerId);
  renderPage(currentPage);
  renderNav();
  return true;
}
/* Brings an inactive customer back — restores their most recent plan to active, exactly as
   it was (same price, discount, company, carrier, notes). Works whether they became
   inactive from an explicit cancellation or their plan simply running out naturally; those
   are different situations, but "bring this customer back" is the same action either way.
   If the old expiry date has already passed (the common case for a naturally-expired
   customer), it's extended forward from today using the same duration, so restoring them
   actually makes them active again instead of leaving them looking expired a second time. */
function undoCancellation(customerId){
  const cust = getCustomer(customerId);
  if(!cust) return;
  const mostRecent = [...customerServices(customerId)].filter(s=>isSubscriptionType(s.type)).sort((a,b)=> (b.endedSeq||0)-(a.endedSeq||0))[0];
  if(!mostRecent) return;
  // any OTHER service that's currently (incorrectly) marked active gets closed first, so
  // restoring this one can't ever leave the customer with two active plans at once
  DB.services.filter(s=>s.customerId===customerId && s.isActive && s.id!==mostRecent.id).forEach(s=>{ s.isActive=false; });
  mostRecent.isActive = true;
  mostRecent.endedAt = null;
  mostRecent.endedSeq = null;
  mostRecent.changeReason = 'new';
  if(mostRecent.expiryDate && mostRecent.expiryDate < todayISO() && mostRecent.durationDays){
    const d = new Date(); d.setDate(d.getDate()+Number(mostRecent.durationDays));
    mostRecent.activationDate = todayISO();
    saleStampStore(mostRecent.id, saleStampNow()); // starts again today, so the time is today's too
    mostRecent.expiryDate = d.toISOString().slice(0,10);
  }
  if(isSubscriptionType(mostRecent.type)) cust.subType = mostRecent.type;
  saveDB(DB);
  toast(t('toast.cancellationUndone'));
  openCustomerDetail(customerId);
  renderPage(currentPage);
  renderNav();
}
/* Migration/self-heal pass for data saved before isActive existed, or any inconsistent state
   (e.g. more than one active record for a customer, however that happened) — guarantees the
   invariant holds even for old data, per requirement #7. */
function repairActiveSubscriptions(db){
  let changed = false;
  const byCustomer = {};
  (db.services||[]).forEach(s=>{
    if(s.isActive===undefined) changed = true;
    if(!isSubscriptionType(s.type)) return; // porting/transfer/topup/etc are never "the" active subscription
    (byCustomer[s.customerId] = byCustomer[s.customerId]||[]).push(s);
  });
  Object.values(byCustomer).forEach(svcs=>{
    const activeCount = svcs.filter(s=>s.isActive).length;
    const allMarked = svcs.every(s=>s.isActive!==undefined);
    if(allMarked && activeCount<=1) return;
    changed = true;
    const sorted = [...svcs].sort((a,b)=> new Date(b.activationDate||0)-new Date(a.activationDate||0));
    const winner = sorted.find(s=>{ const st=computedStatus(s); return st!=='expired' && st!=='cancelled'; }) || sorted[0];
    svcs.forEach(s=>{
      if(s===winner){ s.isActive=true; s.endedAt=null; if(!s.changeReason) s.changeReason='new'; }
      else{ s.isActive=false; if(!s.endedAt) s.endedAt = s.expiryDate || s.activationDate || todayISO(); if(!s.changeReason) s.changeReason='other'; }
    });
  });
  // non-subscription service types (porting/transfer/topup/cancel) are simply never "active"
  (db.services||[]).forEach(s=>{ if(!isSubscriptionType(s.type) && s.isActive===undefined){ s.isActive=false; changed=true; } });
  if(changed) saveDB(db);
}

/* ============================================================
   AI BUSINESS INTELLIGENCE ENGINE
   Two clearly separated layers, per spec:
   - Eligibility Engine: deterministic business rules (age, contract dates,
     ID completeness). Never guesses — if data is missing, it says so.
   - Opportunity Scoring: a transparent, explainable weighted-scoring
     formula (not a black-box ML model) that ranks customers by business
     value. Every number shown is computed live from real CRM data.
   ============================================================ */
const POSTPAID_MIN_AGE = 19; // Korean legal adult age — postpaid requires a credit-liable adult
const CONTRACT_APPROACHING_DAYS = 30;
const ELIGIBLE_SOON_DAYS = 90;

/* ---- Eligibility Engine ---- */
/* Three stay-duration-driven opportunity categories, distinct from the existing AI
   opportunity engine above (which is score/priority based and covers many signal types at
   once). These are specifically about matching an offer to how much longer a customer
   plans to remain in Korea, using the "Years in Korea" field — which, in how this store
   actually uses it, records REMAINING intended stay rather than time already spent, so it
   can be read directly as a countdown rather than needing any new field on the form.
     🟢 readyForPostpaid — prepaid customers old enough, ID-verified, and staying long
        enough that postpaid's better per-month value would suit them.
     🔵 prepaidRecharge — prepaid customers on a 1/2/3-month plan running out soon who are
        still sticking around, so recharging (not converting) is the right offer.
     🟣 postpaidUpgrade — customers whose postpaid contract already ended who are staying
        8+ more months, worth a fresh longer-term contract rather than lapsing. */
function getStayBasedOpportunities(){
  const readyForPostpaid = [], prepaidRecharge = [], postpaidUpgrade = [], finishedNeedsRecharge = [];
  DB.customers.forEach(c=>{
    const svc = activeSubscriptionFor(c.id);
    if(!svc) return;
    const age = calcAge(c.dob);
    const hasYears = hasStay(c);
    // "Years in Korea" is stated ONCE, the first time a customer signs up — it's a
    // countdown from THAT moment, and needs to keep counting down across every recharge
    // afterward, not reset at each one. Someone who said "1 year" at their very first
    // signup, then did a 3-month prepaid plan followed by a 1-month recharge, has used up
    // 4 of those 12 months by the time the recharge ends — not just the 1 month of the
    // most recent service alone. Measuring from the earliest prepaid activation on record
    // (rather than the current/most recent one) is what makes that accumulate correctly.
    // (now done by stayLeft(), which also restarts the countdown when staff type a new value)
    const remainingStayYears = stayLeft(c);
    if(svc.type==='prepaid'){
      // "Ready for postpaid" now surfaces as soon as someone qualifies by age/ID/stay —
      // even while their current prepaid plan is still running. Staff can go ahead and set
      // up the postpaid switch early rather than waiting for the prepaid period to actually
      // run out; the row still shows how many days are left on the current plan (via
      // `days`, computed below from svc.expiryDate) so it's clear at a glance whether it's
      // "ends in 4 days" or already finished. Both Passport and ARC holders qualify now —
      // previously this required Passport specifically. The under-19 case is unchanged:
      // it's a heads-up countdown, not an action to take right now, so it doesn't wait on
      // plan status at all — someone turning 19 in 3 months is worth knowing about whether
      // their current plan still has 80 days left or has already run out.
      const eligibleForPostpaid = age!==null && age>=POSTPAID_MIN_AGE && (c.idType==='Passport' || c.idType==='ARC') && hasYears && remainingStayYears>=(8/12);
      if(age!==null && age<POSTPAID_MIN_AGE){
        const bday19 = birthdayAtAgeISO(c.dob, POSTPAID_MIN_AGE);
        const daysUntil19 = bday19 ? daysBetween(todayISO(), bday19) : null;
        readyForPostpaid.push({customer:c, service:svc, subStatus:'underage', daysUntil19});
      } else if(eligibleForPostpaid){
        readyForPostpaid.push({customer:c, service:svc, subStatus:'eligible', remainingStayYears});
      }
      if([30,60,90].includes(Number(svc.durationDays)) && computedStatus(svc)==='expiring_soon' && hasYears && remainingStayYears>0){
        prepaidRecharge.push({customer:c, service:svc});
      }
      // Plan already ran out, and postpaid isn't an option for them — either they're under
      // 19, or they simply won't be in Korea long enough to make postpaid worthwhile — but
      // they still have SOME real time left, so recharging (not upgrading) is the only
      // move that makes sense. Age-eligible-but-otherwise-excluded people still land here
      // too (e.g. no passport on file) since the recommendation is the same either way:
      // recharge, since postpaid isn't happening right now regardless of the reason.
      if(computedStatus(svc)==='expired' && !eligibleForPostpaid && hasYears && remainingStayYears>0){
        finishedNeedsRecharge.push({customer:c, service:svc, remainingStayYears});
      }
    } else if(svc.type==='postpaid'){
      if(computedStatus(svc)==='over_contract' && hasYears && remainingStayYears>=(8/12)){
        postpaidUpgrade.push({customer:c, service:svc, remainingStayYears});
      }
    }
  });
  return {readyForPostpaid, prepaidRecharge, postpaidUpgrade, finishedNeedsRecharge};
}
/* All three categories above silently skip anyone missing the data they need to judge —
   there's no way to tell if someone's "ready" without knowing their ID type or expected
   stay, so leaving them out (rather than guessing) is correct. But that silence can make
   the counts look mysteriously low with no way to tell why. This walks the same candidate
   pools and counts specifically who got skipped and for which missing field, so that's
   visible instead of hidden. */
function getStayBasedDiagnostics(){
  const missingYearsOnly=[], missingIdTypeOnly=[], missingBoth=[], noDobOnExpiredPlan=[];
  DB.customers.forEach(c=>{
    const svc = activeSubscriptionFor(c.id);
    if(!svc) return;
    const age = calcAge(c.dob);
    const hasYears = hasStay(c);
    // "Ready for postpaid" no longer waits for the prepaid plan to actually expire — anyone
    // old enough is a candidate regardless of their current plan's status (matches the
    // eligibility check in getStayBasedOpportunities above).
    const isCandidate = (svc.type==='prepaid' && age!==null && age>=POSTPAID_MIN_AGE)
      || (svc.type==='prepaid' && [30,60,90].includes(Number(svc.durationDays)) && computedStatus(svc)==='expiring_soon')
      || (svc.type==='postpaid' && computedStatus(svc)==='over_contract');
    if(!isCandidate) return;
    const needsIdType = svc.type==='prepaid' && age!==null && age>=POSTPAID_MIN_AGE;
    // Both Passport and ARC are valid now — only flag as "missing" if it's neither.
    const missingId = needsIdType && c.idType!=='Passport' && c.idType!=='ARC';
    const missingYr = !hasYears;
    if(missingId && missingYr) missingBoth.push(c);
    else if(missingId) missingIdTypeOnly.push(c);
    else if(missingYr) missingYearsOnly.push(c);
  });
  DB.customers.forEach(c=>{
    const svc = activeSubscriptionFor(c.id);
    if(svc && svc.type==='prepaid' && calcAge(c.dob)===null) noDobOnExpiredPlan.push(c);
  });
  return {missingYearsOnly, missingIdTypeOnly, missingBoth, noDobOnExpiredPlan,
    total: missingYearsOnly.length+missingIdTypeOnly.length+missingBoth.length+noDobOnExpiredPlan.length};
}
function eligPostpaidConversion(c){
  const active = activeSubscriptionFor(c.id);
  if(!active || active.type!=='postpaid'){
    const age = calcAge(c.dob);
    if(age===null) return {status:'unknown', reason:t('ai.elig.noDob')};
    if(age>=POSTPAID_MIN_AGE) return {status:'eligible', reason:t('ai.elig.ageOk').replace('{age}',age)};
    const bday19 = birthdayAtAgeISO(c.dob, POSTPAID_MIN_AGE);
    if(!bday19) return {status:'unknown', reason:t('ai.elig.noDob')};
    const days = daysBetween(todayISO(), bday19);
    if(days<=ELIGIBLE_SOON_DAYS) return {status:'soon', reason:t('ai.elig.turningAge').replace('{days}',days), days};
    return {status:'not_yet', reason:t('ai.elig.tooYoung').replace('{age}',age)};
  }
  return {status:'na', reason:t('ai.elig.alreadyPostpaid')};
}
function eligContractStatus(c){
  const active = activeSubscriptionFor(c.id);
  if(!active || active.type!=='postpaid' || !active.expiryDate || !isIsoDate(active.expiryDate)) return {status:'na'};
  const days = daysBetween(todayISO(), active.expiryDate);
  if(days<0) return {status:'completed', daysSince:Math.abs(days), reason:t('ai.elig.contractCompleted').replace('{days}',Math.abs(days))};
  if(days<=CONTRACT_APPROACHING_DAYS) return {status:'approaching', daysUntil:days, reason:t('ai.elig.contractApproaching').replace('{days}',days)};
  return {status:'mid', daysUntil:days, reason:t('ai.elig.contractMid').replace('{days}',days)};
}
function eligResidentCard(c){
  if(c.idType!=='ARC') return {status:'not_eligible', reason:t('ai.elig.needsArc')};
  if(!c.idNumber) return {status:'needs_verification', reason:t('ai.elig.missingIdNumber')};
  if(!c.idExpiry || !isIsoDate(c.idExpiry)) return {status:'needs_verification', reason:t('ai.elig.missingIdExpiry')};
  if(daysBetween(todayISO(), c.idExpiry) < 0) return {status:'needs_verification', reason:t('ai.elig.idExpired')};
  return {status:'eligible', reason:t('ai.elig.idComplete')};
}
function churnRisk(c){
  const active = activeSubscriptionFor(c.id);
  if(!active){
    const hist = subscriptionHistoryFor(c.id);
    if(!hist.length) return {level:'none', score:0};
    const daysSince = daysBetween(hist[0].endedAt||hist[0].activationDate, todayISO());
    return {level:'high', score:85, reason:t('ai.churn.noActive').replace('{days}',daysSince)};
  }
  const st = computedStatus(active);
  if(st==='expired' || st==='over_contract') return {level:'high', score:80, reason: st==='over_contract' ? t('ai.churn.overContract') : t('ai.churn.expired')};
  if(st==='expiring_soon') return {level:'medium', score:50, reason:t('ai.churn.expiringSoon')};
  const outstanding = Math.max(0,(active.sellingPrice||0)-(active.received||0));
  if(outstanding>0) return {level:'medium', score:40, reason:t('ai.churn.outstanding')};
  return {level:'low', score:10, reason:t('ai.churn.stable')};
}
/* This business earns a ONE-TIME commission per signup from the carrier — not recurring
   monthly revenue. Staff type in an estimate at signup ("expected profit"); the carrier
   tells them the real number at month-end ("actual profit") for manual reconciliation.
   Discounts given to the customer (a per-month amount over N months) reduce that profit. */
function discountTotalFor(svc){
  if(!svc) return 0;
  return (Number(svc.discountPerMonth)||0) * (Number(svc.discountMonths)||0);
}
// "Expected income" until the carrier's real settlement figure is filled in, then
// "Actual income" — used anywhere a single specific service's net figure is labeled
function netIncomeLabelFor(svc){
  return svc && svc.actualProfit ? t('f.actualIncome') : t('f.expectedIncome');
}
/* expected income = Company Price (catalog estimate) − discount − USIM fee
   actual income   = Real Company Price (carrier's final settlement) − discount − USIM fee,
   once that real figure has been filled in — this one function is used everywhere profit
   is shown (Dashboard, Reports, Customer Detail, Sheet View, Orders, AI Insights), so this
   is the single place the formula needs to be correct. */
function netProfitFor(svc){
  if(!svc) return 0;
  const gross = svc.actualProfit ? Number(svc.actualProfit) : Number(svc.expectedProfit)||0;
  // never a negative "income" — if there's no real company price known yet (0), that means
  // "not estimated," not "this signup is expected to lose money"
  return Math.max(0, gross - discountTotalFor(svc) - (Number(svc.usimFee)||0));
}
/* The one true "how much did this transaction earn us" figure — prepaid is its full one-time
   catalog price, postpaid is the tracked expected/actual profit net of discount, and every
   other transactional type (porting/transfer/topup/cancel) keeps the original received-based
   bookkeeping. Used anywhere revenue needs to be totaled across a mixed list of services —
   Dashboard and Reports must both use this so postpaid isn't silently dropped from the numbers. */
function totalRevenueFor(svc){
  if(!svc) return 0;
  if(svc.type==='prepaid') return Number(svc.sellingPrice)||0;
  if(svc.type==='postpaid') return netProfitFor(svc);
  return Number(svc.received)||0;
}
function monthlyEquivRevenue(svc){
  if(!svc) return 0;
  // prefer real profit tracking when available; fall back to the old estimate only for
  // legacy records saved before profit tracking existed
  if(svc.expectedProfit || svc.actualProfit) return netProfitFor(svc);
  if(svc.type==='postpaid') return Number(svc.monthlyFee)||0;
  if(svc.type==='prepaid') return (Number(svc.sellingPrice)||0)/3;
  return 0;
}
function avgActivePostpaidRevenue(){
  const active = DB.customers.map(c=>activeSubscriptionFor(c.id)).filter(s=>s && s.type==='postpaid');
  const withProfit = active.filter(s=>s.expectedProfit||s.actualProfit);
  if(withProfit.length) return withProfit.reduce((a,s)=>a+netProfitFor(s),0)/withProfit.length;
  const withFee = active.filter(s=>s.monthlyFee>0);
  if(!withFee.length) return 0;
  return withFee.reduce((a,s)=>a+Number(s.monthlyFee),0)/withFee.length;
}
/* ---- Opportunity Scoring (transparent weighted formula) ---- */
function computeCustomerIntelligence(c){
  const active = activeSubscriptionFor(c.id);
  const postpaidElig = eligPostpaidConversion(c);
  const contractStatus = eligContractStatus(c);
  const residentCard = eligResidentCard(c);
  const churn = churnRisk(c);
  const currentRevenue = monthlyEquivRevenue(active);
  const avgPostpaidRev = avgActivePostpaidRevenue();

  let opportunityType = 'none', score = 0, potentialRevenue = currentRevenue, reasonParts = [];

  if(active && active.type==='prepaid' && postpaidElig.status==='eligible'){
    opportunityType = 'postpaid_conversion';
    score += 45;
    potentialRevenue = avgPostpaidRev || currentRevenue*3;
    reasonParts.push(t('ai.reason.postpaidReady'));
  } else if(active && active.type==='prepaid' && postpaidElig.status==='soon'){
    opportunityType = 'postpaid_conversion_soon';
    score += 20;
    reasonParts.push(postpaidElig.reason);
  }
  if(contractStatus.status==='completed'){
    score += 30;
    if(opportunityType==='none') opportunityType = 'plan_review';
    reasonParts.push(contractStatus.reason);
  } else if(contractStatus.status==='approaching'){
    score += 15;
    if(opportunityType==='none') opportunityType = 'renewal_followup';
    reasonParts.push(contractStatus.reason);
  }
  if(residentCard.status==='needs_verification'){
    score += 10;
    if(opportunityType==='none') opportunityType = 'id_verification';
    reasonParts.push(residentCard.reason);
  }
  if(churn.level==='high'){
    score += 25;
    opportunityType = active ? opportunityType : 'winback';
    reasonParts.push(churn.reason);
  } else if(churn.level==='medium'){
    score += 10;
    reasonParts.push(churn.reason);
  }
  const joinDate = customerJoinDate(c);
  if(joinDate){
    const tenureMonths = monthsSince(joinDate) || 0;
    score += Math.min(10, Math.floor(tenureMonths/6));
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  let priority = 'none';
  if(score>=55) priority = 'high';
  else if(score>=30) priority = 'medium';
  else if(score>=10) priority = 'low';

  const actionMap = {
    postpaid_conversion:'ai.action.postpaidConversion',
    postpaid_conversion_soon:'ai.action.waitEligibility',
    plan_review:'ai.action.planReview',
    renewal_followup:'ai.action.renewalFollowup',
    id_verification:'ai.action.idVerification',
    winback:'ai.action.winback',
    none:'ai.action.none',
  };

  return {
    customer:c, active, postpaidElig, contractStatus, residentCard, churn,
    opportunityType, score, priority,
    currentRevenue, potentialRevenue, uplift: Math.max(0, potentialRevenue-currentRevenue),
    recommendedAction: t(actionMap[opportunityType]||actionMap.none),
    reason: reasonParts.filter(Boolean).join(' · ') || t('ai.reason.noAction'),
  };
}
function computeAllIntelligence(){
  return DB.customers.map(computeCustomerIntelligence);
}
function computeBISummary(){
  const all = computeAllIntelligence();
  const currentRevenue = all.reduce((a,x)=>a+x.currentRevenue,0);
  const potentialAdditional = all.reduce((a,x)=>a+x.uplift,0);
  const postpaidOpps = all.filter(x=>x.opportunityType==='postpaid_conversion');
  const postpaidOppsSoon = all.filter(x=>x.opportunityType==='postpaid_conversion_soon');
  const planReview = all.filter(x=>x.opportunityType==='plan_review');
  const renewalFollowup = all.filter(x=>x.opportunityType==='renewal_followup');
  const idVerification = all.filter(x=>x.residentCard.status==='needs_verification');
  const atRisk = all.filter(x=>x.churn.level==='high'||x.churn.level==='medium');
  const atRiskRevenue = atRisk.reduce((a,x)=>a+x.currentRevenue,0);
  const highPriority = all.filter(x=>x.priority==='high');
  return {
    all, currentRevenue, potentialAdditional,
    postpaidOpps, postpaidOppsSoon, planReview, renewalFollowup, idVerification,
    atRisk, atRiskRevenue, highPriority,
  };
}
function statusPillClass(st){
  return {active:'pill-green',payment_pending:'pill-orange',docs_pending:'pill-orange',expiring_soon:'pill-orange',expired:'pill-red',over_contract:'pill-orange',cancelled:'pill-gray',completed:'pill-green',waiting:'pill-orange',superseded:'pill-gray'}[st]||'pill-gray';
}

/* reminders are derived from services + customers, with a persisted state map (id -> status) */
/* Unlike buildReminders() (which only surfaces things due within 30 days, since that's
   built for actionable near-term follow-ups), this covers EVERY current prepaid
   subscription regardless of how far off its expiry is — someone asking "show me everyone
   who signed up this month" wants to see their 90-day customers too, not just the ones
   who happen to fall inside a 30-day window. Cancelled/superseded plans are excluded since
   they're not a meaningful "expired" for this purpose — this is about plans running their
   natural course, not ones someone explicitly ended. */
function getPrepaidCohortList(){
  const now = todayISO();
  return DB.customers.map(c=>{
    const svc = activeSubscriptionFor(c.id);
    if(!svc || svc.type!=='prepaid') return null;
    const status = computedStatus(svc); // 'expired' | 'expiring_soon' | 'active' (or others we don't care about here)
    if(!['expired','expiring_soon','active'].includes(status)) return null;
    return {customer:c, service:svc, status, daysLeft: svc.expiryDate ? daysBetween(now, svc.expiryDate) : null};
  }).filter(Boolean);
}
/* Postpaid contract status, kept deliberately separate from prepaid expiry (and out of the
   generic "overdue" reminder tabs) because "over contract" doesn't mean the same thing as
   "expired" — the service keeps running exactly as before either way. Being over-contract
   just means the lock-in period has passed, so the customer is FREE to change plans now,
   not that they need to. Treating it as an urgent red "overdue" item — the same visual
   language used for a prepaid SIM that's actually stopped working — would misrepresent a
   status that's really just an open option. */
function getPostpaidContractList(){
  const now = todayISO();
  return DB.customers.map(c=>{
    const svc = activeSubscriptionFor(c.id);
    if(!svc || svc.type!=='postpaid') return null;
    const status = computedStatus(svc); // 'over_contract' | 'expiring_soon' | 'active' (or others we don't care about here)
    if(!['over_contract','expiring_soon','active'].includes(status)) return null;
    return {customer:c, service:svc, status, daysLeft: svc.expiryDate ? daysBetween(now, svc.expiryDate) : null};
  }).filter(Boolean);
}
function getPendingIdChangeRequests(){
  return DB.customers
    .filter(c=> c.idChangeRequest && c.idChangeRequest.status==='pending')
    .map(c=> ({customer:c, request:c.idChangeRequest, daysPending: daysBetween(c.idChangeRequest.requestedDate, todayISO())}))
    .sort((a,b)=> b.daysPending - a.daysPending); // longest-waiting first — those are most overdue for a follow-up
}
function buildReminders(){
  const list = [];
  const now = todayISO();
  DB.services.forEach(svc=>{
    if(svc.status==='cancelled') return;
    // a prepaid/postpaid plan that was replaced (recharge, plan change, cancellation) is
    // history — only the customer's CURRENT plan should create follow-up reminders,
    // otherwise every old recharge keeps showing as "overdue" forever
    if(isSubscriptionType(svc.type) && svc.isActive===false) return;
    const cust = getCustomer(svc.customerId);
    if(!cust) return;
    if(svc.expiryDate){
      const dleft = daysBetween(now, svc.expiryDate);
      // prepaid expiry reminders 30/14/7/1 & postpaid contract end
      const isPrepaid = svc.type==='prepaid' || svc.type==='topup' || svc.type==='porting' || svc.type==='transfer';
      const thresholds = [30,14,7,1,0];
      if(dleft<=30){
        const kind = (svc.type==='postpaid') ? 'contract_end' : 'expiry';
        list.push({
          id:'r_'+svc.id+'_exp', customerId:cust.id, serviceId:svc.id, type:kind,
          dueDate:svc.expiryDate, daysLeft:dleft,
          title:cust.name, sub:svc.carrier+' · '+svc.plan
        });
      }
    }
    // first payment reminder
    if(svc.status==='payment_pending'){
      list.push({id:'r_'+svc.id+'_pay', customerId:cust.id, serviceId:svc.id, type:'payment', dueDate:svc.activationDate||now, daysLeft:daysBetween(now,svc.activationDate||now), title:cust.name, sub:svc.carrier+' · '+svc.plan});
    }
    // discount/renewal end placeholder — reuse expiry if discount present
    // info change auto-rule: prepaid service, customer uses passport OR under 19
    const age = calcAge(cust.dob);
    const isMinor = age!==null && age<19;
    if((svc.type==='prepaid') && (cust.idType==='Passport' || isMinor) && computedStatus(svc)!=='cancelled' && computedStatus(svc)!=='expired'){
      list.push({id:'r_'+svc.id+'_info', customerId:cust.id, serviceId:svc.id, type:'info_change', dueDate:svc.expiryDate||now, daysLeft:daysBetween(now,svc.expiryDate||now), title:cust.name, sub:(cust.idType==='Passport'? (LANG==='zh'?'护照登记':'Registered with passport') : (LANG==='zh'?'客户未满19岁':'Customer under 19'))});
    }
  });
  // apply persisted status
  list.forEach(r=>{ r.uiStatus = DB.reminderState[r.id] || 'pending'; });
  // safety net: drop any reminder whose date couldn't be understood, rather than showing "NaN days left"
  const clean = list.filter(r=> isIsoDate(r.dueDate) && !isNaN(r.daysLeft));
  // sort by due date
  clean.sort((a,b)=> new Date(a.dueDate) - new Date(b.dueDate));
  return clean;
}

