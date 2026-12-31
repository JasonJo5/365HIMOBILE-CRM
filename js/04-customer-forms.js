/* 365Himobile CRM - js/04-customer-forms.js: New customer, profile, paper forms, extension, change plan, recharge, cancel.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* ---------------- NEW CUSTOMER: type chooser + dedicated postpaid form ---------------- */
document.getElementById('btnNewCustomerTop').addEventListener('click', ()=>{
  document.getElementById('newCustomerTypeModalOverlay').classList.add('show');
});
document.getElementById('chooseTypePrepaid').addEventListener('click', ()=>{
  closeAllModals();
  openCustomerModal(null);
});
document.getElementById('chooseTypePostpaid').addEventListener('click', ()=>{
  closeAllModals();
  openNewPostpaidModal();
});
function openNewPostpaidModal(){
  clearDupeWarnings();
  document.getElementById('pc_name').value = '';
  document.getElementById('pc_nationality').value = '';
  document.getElementById('pc_dob').value = '';
  document.getElementById('pc_years').value = '';
  document.getElementById('pc_idNumber').value = '';
  document.getElementById('pc_occupation').value = '';
  renderCompactOptionField('pc_idType_group', ['ARC','Passport'], 'ARC', t('f.idType'));
  renderCompactOptionField('pc_workType_group', POSTPAID_WORK_TYPES, '', t('f.workType'));
  renderCompactOptionField('pc_contractLength_group', POSTPAID_CONTRACT_DAYS.map(String), String(POSTPAID_CONTRACT_DAYS[0]), t('f.contractLength'));
  renderCompactOptionField('pc_company_group', POSTPAID_COMPANIES, '', t('f.company'));
  renderCompactOptionField('pc_partnerCompany_group', POSTPAID_PARTNER_COMPANIES, '', t('f.partnerCompany'));
  renderCompactOptionField('pc_svcCarrierType_group', POSTPAID_CARRIER_TYPES, '', t('f.svcCarrierType'));
  renderPostpaidPlanTiles('pc_plan_group', '');
  document.getElementById('pc_number').value = '';
  document.getElementById('pc_activationDate').value = todayISO();
  renderSimTypeTiles('pc_simType_group', 'physical');
  document.getElementById('pc_monthlyFee').value = '';
  renderTileRadioGroup('pc_handlerName_group', STAFF_MEMBERS, getActiveStaff());
  document.getElementById('pc_expectedProfit').value = '';
  document.getElementById('pc_usimFee').value = '';
  document.getElementById('pc_discountPerMonth').value = '';
  document.getElementById('pc_discountMonths').value = '';
  document.getElementById('pc_netExpectedPreview').value = '';
  document.getElementById('pc_referralFriend').value = '';
  document.getElementById('pc_notes').value = '';
  document.getElementById('newPostpaidModalOverlay').classList.add('show');
  if(window.refreshCustomerForms) refreshCustomerForms();
}
function updatePcNetExpectedPreview(){
  const expected = Number(document.getElementById('pc_expectedProfit').value)||0;
  const usimFee = Number(document.getElementById('pc_usimFee').value)||0;
  const perMonth = Number(document.getElementById('pc_discountPerMonth').value)||0;
  const months = Number(document.getElementById('pc_discountMonths').value)||0;
  document.getElementById('pc_netExpectedPreview').value = fmtWon(Math.max(0, expected - (perMonth*months) - usimFee));
}
['pc_expectedProfit','pc_usimFee','pc_discountPerMonth','pc_discountMonths'].forEach(id=>{
  document.getElementById(id).addEventListener('input', updatePcNetExpectedPreview);
});
document.getElementById('savePostpaidCustomerBtn').addEventListener('click', ()=>{
  const name = document.getElementById('pc_name').value.trim();
  if(!name){ toast(LANG==='zh'?'请输入客户姓名':'Please enter a customer name'); return; }
  if(!confirmNoDuplicates('pc')) return;
  const workType = document.getElementById('pc_workType_group').dataset.selected;
  if(!workType){ toast(LANG==='zh'?'请选择「业务向」':'Please select a work type'); return; }
  const idType = document.getElementById('pc_idType_group').dataset.selected || 'ARC';
  const contractLength = Number(document.getElementById('pc_contractLength_group').dataset.selected || POSTPAID_CONTRACT_DAYS[0]);
  const company = document.getElementById('pc_company_group').dataset.selected || '';
  const partnerCompany = document.getElementById('pc_partnerCompany_group').dataset.selected || '';
  const svcCarrierType = document.getElementById('pc_svcCarrierType_group').dataset.selected || '';
  const referralFriendName = document.getElementById('pc_referralFriend').value.trim();

  const cust = {
    id: uid('c'), name,
    nationality: document.getElementById('pc_nationality').value.trim().toUpperCase() || 'OTHER',
    dob: document.getElementById('pc_dob').value,
    phone: document.getElementById('pc_number').value.trim(),
    idType, idNumber: document.getElementById('pc_idNumber').value.trim(), idExpiry:'',
    occupation: document.getElementById('pc_occupation').value.trim(),
    workplace:'', years: Number(document.getElementById('pc_years').value)||0,
    referral: referralFriendName ? 'friend' : 'other',
    referralFriendName,
    handlerName: document.getElementById('pc_handlerName_group').dataset.selected || '',
    workType,
    carrierType:'SKT', planType:'신규가입', branchOffice:'',
    subType:'postpaid', address:'', notes: document.getElementById('pc_notes').value.trim(),
    rating:3, createdAt: todayISO(),
  };
  DB.customers.push(cust);
  markStaySet(cust);

  const activationDate = document.getElementById('pc_activationDate').value || todayISO();
  const d = new Date(activationDate); d.setDate(d.getDate()+contractLength);
  const svcData = {
    customerId: cust.id, type:'postpaid',
    carrier: svcCarrierType, plan: document.getElementById('pc_plan_group').dataset.selected || '',
    number: document.getElementById('pc_number').value.trim(),
    simType: document.getElementById('pc_simType_group').dataset.selected || 'physical', activationDate, durationDays: contractLength,
    expiryDate: d.toISOString().slice(0,10), status:'active',
    monthlyFee: Number(document.getElementById('pc_monthlyFee').value)||0,
    discount:0,
    // this business earns a one-time carrier commission per signup, not recurring monthly
    // revenue — expectedProfit ("Company Price") is the carrier's catalog/estimated payout
    // at signup; actualProfit ("Real Company Price") gets filled in later (via Sheet View)
    // once the carrier settles at month-end. Net income = that price − discount − USIM fee.
    expectedProfit: Number(document.getElementById('pc_expectedProfit').value)||0,
    actualProfit: 0,
    usimFee: Number(document.getElementById('pc_usimFee').value)||0,
    discountPerMonth: Number(document.getElementById('pc_discountPerMonth').value)||0,
    discountMonths: Number(document.getElementById('pc_discountMonths').value)||0,
    firstMonthPayment:0, activationFee:0, simFee:0,
    sellingPrice:0, cost:0, received:0, paymentMethod: '', commission:0, notes:document.getElementById('pc_notes').value.trim(),
    company, partnerCompany, svcCarrierType,
  };
  setActiveSubscription(cust.id, svcData, 'new');
  saveDB(DB);
  closeAllModals();
  toast(t('toast.customerSaved'));
  renderPage(currentPage);
  renderNav();
});

function openCustomerModal(customer){
  clearDupeWarnings();
  editingCustomerId = customer ? customer.id : null;
  document.getElementById('customerModalTitle').textContent = customer ? t('modal.editCustomer') : t('modal.newCustomer');
  populateStaticSelects();
  populateAddressSuggestions(customer?.address);
  document.getElementById('f_name').value = customer?.name || '';
  document.getElementById('f_phone').value = customer?.phone || '';
  document.getElementById('f_nationality').value = customer?.nationality || '';
  document.getElementById('f_dob').value = toYYMMDD(customer?.dob) || '';
  renderTileRadioGroup('f_idType_group', ['ARC','Passport'], customer?.idType || 'ARC');
  document.getElementById('f_idNumber').value = customer?.idNumber || '';
  document.getElementById('f_idExpiry').value = toYYMMDD(customer?.idExpiry) || '';
  updateIdExpiryHint();
  // Not needed at initial signup time — it's still useful data (AI eligibility checks,
  // data completeness), so it stays available on Edit Profile for filling in later, same
  // reasoning as Payment Method.
  document.getElementById('f_idExpiryField').style.display = editingCustomerId ? '' : 'none';
  // an existing customer's occupation might be old free-text that predates this option set —
  // only pre-select a tile if it actually matches one of the current choices
  renderTileRadioGroup('f_occupation_group', OCCUPATION_OPTIONS, OCCUPATION_OPTIONS.includes(customer?.occupation) ? customer.occupation : '');
  { const fy = document.getElementById('f_years'); const left = customer ? stayLeftRounded(customer) : null;
    fy.value = left==null ? '' : left; fy.dataset.shown = fy.value; }
  // New customer → sensible defaults. Existing customer → exactly what's stored, even if
  // blank or an old value not in today's option list; previously Edit Profile silently
  // saved "SKT" / "Friend" / the current staff member over blanks and old values.
  if(customer){
    setSelectPreserving(document.getElementById('f_referral'), customer.referral || '');
    setSelectPreserving(document.getElementById('f_carrierType'), customer.carrierType || '');
    setSelectPreserving(document.getElementById('f_planType'), customer.planType || '');
    setSelectPreserving(document.getElementById('f_branchOffice'), customer.branchOffice || '');
    setSelectPreserving(document.getElementById('f_handlerName'), customer.handlerName || '');
  } else {
    document.getElementById('f_referral').value = 'friend';
    document.getElementById('f_carrierType').value = 'SKT';
    document.getElementById('f_planType').value = '신규가입';
    document.getElementById('f_branchOffice').value = 'KY0000489';
    document.getElementById('f_handlerName').value = getActiveStaff();
  }
  document.getElementById('f_address').value = customer?.address || '';
  document.getElementById('f_notes').value = customer?.notes || '';
  setRatingStars(customer ? (Number(customer.rating)||0) : 5);
  document.getElementById('p3_number').value = customer?.phone || '';
  document.getElementById('p3_activationDate').value = todayISO();
  document.getElementById('p3_usimNumber').value = '';
  document.getElementById('p3_discount').value = '0';
  document.getElementById('p3_tax').value = '0';
  renderPrepaidPlanTiles('90');
  // a new customer starts with no company / carrier type, not the last edited customer's
  ['p3_company_group','p3_svcCarrierType_group'].forEach(id=> delete document.getElementById(id).dataset.selected);
  updatePrepaidPriceFromPlan();
  renderSimTypeTiles('p3_simType_group', 'physical');
  renderTileRadioGroup('p3_paymentMethod_group', PAYMENT_METHODS, '');
  updateCurrencyBadgeFor('p3_paymentMethod_group'); rmbRowReset('p3');
  // Payment method only makes sense once there's actually something to record — a brand
  // new customer hasn't paid yet at the point their info is being entered, so asking for it
  // here just gets skipped or guessed at. It stays available on Edit Profile (and Sheet
  // View) for filling in later, once the payment has actually happened.
  document.getElementById('p3_paymentMethodField').style.display = editingCustomerId ? '' : 'none';
  // "Edit profile" should give full access to the customer's current plan too, not just
  // their basic identity fields — matching what creating a new customer already shows.
  // Editing updates their CURRENT service in place (no new history entry); this is
  // deliberately different from "Recharge" / "Change Plan", which create a fresh entry
  // because those represent an actual new transaction, not a correction.
  const isEditingPostpaid = !!(editingCustomerId && customer?.subType === 'postpaid');
  const isEditingPrepaid = !!(editingCustomerId && customer?.subType !== 'postpaid');
  const currentSvc = editingCustomerId ? activeSubscriptionFor(editingCustomerId) : null;
  document.getElementById('prepaid3mFields').style.display = isEditingPostpaid ? 'none' : '';
  document.getElementById('postpaidEditFields').style.display = isEditingPostpaid ? '' : 'none';
  document.getElementById('savePrintCustomerBtn').style.display = (isEditingPostpaid || editingCustomerId) ? 'none' : '';
  // when editing, "Save customer" alone (no print requirement) handles everything —
  // printing an application form doesn't make sense for a correction to an existing record
  if(isEditingPrepaid && currentSvc){
    renderPrepaidPlanTiles(String(currentSvc.durationDays||90), 'p3_prepaidPlan_group');
    document.getElementById('p3_price').value = currentSvc.price ?? '';
    document.getElementById('p3_discount').value = currentSvc.discount ?? 0;
    document.getElementById('p3_tax').value = taxFromSaved(currentSvc);
    document.getElementById('p3_usimNumber').value = currentSvc.usimNumber || '';
    document.getElementById('p3_activationDate').value = currentSvc.activationDate || todayISO();
    renderSimTypeTiles('p3_simType_group', currentSvc.simType || 'physical');
    updateP3FinalPricePreview();
    const {companies, carriers} = prepaidCompanyCarrierOptionsFor(currentSvc.durationDays||90, currentSvc.company, currentSvc.svcCarrierType);
    renderTileRadioGroup('p3_company_group', companies, companies.includes(currentSvc.company) ? currentSvc.company : '');
    renderTileRadioGroup('p3_svcCarrierType_group', carriers, carriers.includes(currentSvc.svcCarrierType) ? currentSvc.svcCarrierType : '');
    renderTileRadioGroup('p3_paymentMethod_group', PAYMENT_METHODS, PAYMENT_METHODS.includes(currentSvc.paymentMethod) ? currentSvc.paymentMethod : '');
    updateCurrencyBadgeFor('p3_paymentMethod_group'); rmbRowReset('p3', currentSvc);
    document.getElementById('prepaid3mHint').textContent = t('prepaid3m.editHint');
  } else if(!editingCustomerId){
    document.getElementById('prepaid3mHint').textContent = t('prepaid3m.hint');
  }
  if(isEditingPostpaid && currentSvc){
    renderTileRadioGroup('pe_workType_group', POSTPAID_WORK_TYPES, currentSvc.workType || customer.workType || '');
    renderPostpaidPlanTiles('pe_plan_group', currentSvc.plan || '');
    renderTileRadioGroup('pe_contractLength_group', POSTPAID_CONTRACT_DAYS.map(String), String(currentSvc.durationDays||POSTPAID_CONTRACT_DAYS[0]));
    renderTileRadioGroup('pe_company_group', POSTPAID_COMPANIES, currentSvc.company || '');
    renderTileRadioGroup('pe_partnerCompany_group', POSTPAID_PARTNER_COMPANIES, currentSvc.partnerCompany || '');
    renderTileRadioGroup('pe_svcCarrierType_group', POSTPAID_CARRIER_TYPES, currentSvc.svcCarrierType || '');
    document.getElementById('pe_number').value = currentSvc.number || customer.phone || '';
    document.getElementById('pe_activationDate').value = currentSvc.activationDate || todayISO();
    document.getElementById('pe_monthlyFee').value = currentSvc.monthlyFee ?? '';
    document.getElementById('pe_expectedProfit').value = currentSvc.expectedProfit ?? '';
    document.getElementById('pe_actualProfit').value = currentSvc.actualProfit ?? '';
    document.getElementById('pe_usimFee').value = currentSvc.usimFee ?? '';
    document.getElementById('pe_discountPerMonth').value = currentSvc.discountPerMonth ?? '';
    document.getElementById('pe_discountMonths').value = currentSvc.discountMonths ?? '';
    updatePeNetExpectedPreview();
  }
  if(!isEditingPostpaid) refreshP3TemplateOptions();
  document.getElementById('deleteCustomerBtn').style.display = customer ? '' : 'none';
  document.getElementById('customerModalOverlay').classList.add('show');
  if(window.refreshCustomerForms) refreshCustomerForms(); // card layout (new prepaid only)
}
/* Korean ARC numbers are formatted 6 digits - 7 digits (e.g. 123456-1234567), like a resident
   registration number; passport numbers have no fixed dash pattern, just plain uppercase. */
function formatIdNumberInput(){
  const idType = document.getElementById('f_idType_group').dataset.selected || 'ARC';
  const el = document.getElementById('f_idNumber');
  if(idType==='ARC'){
    let digits = el.value.replace(/[^0-9]/g,'').slice(0,13);
    el.value = digits.length>6 ? digits.slice(0,6)+'-'+digits.slice(6) : digits;
  } else {
    el.value = el.value.replace(/-/g,'').toUpperCase();
  }
}
document.getElementById('f_idNumber').addEventListener('input', formatIdNumberInput);
document.getElementById('f_idType_group').addEventListener('click', ()=> setTimeout(formatIdNumberInput, 0));
/* birthday entered directly as 6 digits, Korean resident-number style (YYMMDD) — digits only,
   no separators, capped at 6 characters as you type */
document.getElementById('f_dob').addEventListener('input', e=>{
  e.target.value = e.target.value.replace(/[^0-9]/g,'').slice(0,6);
});
document.getElementById('f_idExpiry').addEventListener('input', e=>{
  e.target.value = e.target.value.replace(/[^0-9]/g,'').slice(0,6);
  updateIdExpiryHint();
});
/* readable line under ID expiry: "Jan 1, 2029 · in 26 months" / "expired" / how to type it */
function updateIdExpiryHint(){
  const inp = document.getElementById('f_idExpiry'); if(!inp) return;
  const field = inp.closest('.form-field') || inp.parentElement;
  let el = field.querySelector(':scope > .nf-dobinfo.expiry-hint');
  if(!el){ el = document.createElement('div'); el.className = 'nf-dobinfo expiry-hint'; field.appendChild(el); }
  const zh = LANG==='zh';
  const iso = parseExpiryFlexible(inp.value);
  let txt = '', cls = '';
  if(iso){
    const d = new Date(iso+'T00:00:00');
    const months = Math.round(daysBetween(todayISO(), iso)/30.44);
    const when = months<0 ? (zh?'已过期':'already expired') : months===0 ? (zh?'本月到期':'expires this month') : (zh?`还有 ${months} 个月`:`in ${months} month${months===1?'':'s'}`);
    txt = d.toLocaleDateString(zh?'zh-CN':'en-US',{year:'numeric',month:'short',day:'numeric'}) + ' · ' + when;
    cls = months<3 ? 'warn' : 'ok';
  } else if(!inp.value){
    txt = zh ? '输入6位数字：年、月、日' : 'Type 6 digits: year, month, day';
  } else if(inp.value.length===6){
    txt = zh ? '日期无效' : 'Not a valid date'; cls = 'warn';
  }
  if(el.textContent!==txt) el.textContent = txt;
  el.className = 'nf-dobinfo expiry-hint ' + cls;
}
/* postpaid-only companies/carrier that a given prepaid plan is allowed to use — three months
   uses one supplier pairing, 1-2 months uses another, and the 15-day plan is unrestricted */
/* All company / carrier type options are available for every prepaid duration — there's no
   real reason 30/60/90-day plans should be more restricted than 15-day ones, and it was
   confusing staff who expected the same full set of choices no matter which plan length
   they picked, whether signing someone up new or recharging an existing customer. */
/* A company / carrier type already saved on the plan but not in the list (e.g. an imported
   spelling) gets its own tile, so opening and saving a form never blanks or changes it. */
function prepaidCompanyCarrierOptionsFor(days, company, carrier){
  const keep = (list, v)=> v && !list.includes(v) ? list.concat([v]) : list;
  return {companies:keep(PREPAID_COMPANIES, company), carriers:keep(POSTPAID_CARRIER_TYPES, carrier)};
}
/* the company this customer had before: the current plan's, else their latest plan of the same
   type (prepaid / postpaid) that has one — the two types use different companies */
function companyBefore(customerId, type){
  const cur = activeSubscriptionFor(customerId);
  if(cur && cur.type===type && cur.company) return cur.company;
  const past = DB.services.filter(s=> s.customerId===customerId && s.type===type && s.company)
    .sort((a,b)=> String(b.activationDate||'').localeCompare(String(a.activationDate||'')) || (Number(b.endedSeq)||0)-(Number(a.endedSeq)||0));
  return past.length ? past[0].company : '';
}
/* prepaid is a flat one-time catalog price — auto-fill it from the selected plan, but leave
   it editable in case of a discount or special case */
function updatePrepaidPriceFromPlan(){
  const days = Number(document.getElementById('p3_prepaidPlan_group').dataset.selected)||90;
  const plan = allPrepaidPlans().find(p=>p.days===days);
  document.getElementById('p3_price').value = plan ? plan.price : '';
  const curCompany = document.getElementById('p3_company_group').dataset.selected;
  const curCarrier = document.getElementById('p3_svcCarrierType_group').dataset.selected;
  const {companies, carriers} = prepaidCompanyCarrierOptionsFor(days, curCompany, curCarrier);
  renderTileRadioGroup('p3_company_group', companies, companies.includes(curCompany) ? curCompany : '');
  renderTileRadioGroup('p3_svcCarrierType_group', carriers, carriers.includes(curCarrier) ? curCarrier : '');
  refreshP3TemplateOptions();
  updateP3FinalPricePreview();
}
document.getElementById('p3_prepaidPlan_group').addEventListener('click', ()=> setTimeout(updatePrepaidPriceFromPlan, 0));
/* Card tax is typed by hand and only the total is saved (price − discount + tax). When a
   saved plan is edited, the tax is read back out of that total so re-saving keeps it. */
function taxFromSaved(svc){ if(!svc) return 0; const t = (Number(svc.sellingPrice)||0) - Math.max(0, (Number(svc.price)||0) - (Number(svc.discount)||0)); return t>0 ? t : 0; }
function prepaidTotal(prefix){
  const v = id=> Number(document.getElementById(prefix+id).value)||0;
  return Math.max(0, v('_price') - v('_discount')) + Math.max(0, v('_tax'));
}
function updateP3FinalPricePreview(){
  document.getElementById('p3_finalPricePreview').value = fmtWon(prepaidTotal('p3'));
}
['p3_price','p3_discount','p3_tax'].forEach(id=>{
  document.getElementById(id).addEventListener('input', updateP3FinalPricePreview);
});
function updatePeNetExpectedPreview(){
  const expected = Number(document.getElementById('pe_expectedProfit').value)||0;
  const usimFee = Number(document.getElementById('pe_usimFee').value)||0;
  const perMonth = Number(document.getElementById('pe_discountPerMonth').value)||0;
  const months = Number(document.getElementById('pe_discountMonths').value)||0;
  document.getElementById('pe_netExpectedPreview').value = fmtWon(Math.max(0, expected - (perMonth*months) - usimFee));
}
['pe_expectedProfit','pe_usimFee','pe_discountPerMonth','pe_discountMonths'].forEach(id=>{
  document.getElementById(id).addEventListener('input', updatePeNetExpectedPreview);
});
/* ---------------- Picking the right paper form ----------------
   Forms differ per company AND carrier: freeT SKT, freeT LGU, Smartel SKT, KT Asia …
   A template's company/carrier is read from its name and carrier field (e.g. "FREET LGU"),
   the plan's from its Company and Carrier type. Best match wins: company counts double. */
function formCompanyKey(v){
  v = String(v||'');
  if(/프리티|free\s*t|freet|periti|preeti/i.test(v)) return 'freet';
  if(/스마텔|스마델|smartel|smart|sms/i.test(v)) return 'smartel';
  if(/아시아|asia/i.test(v)) return 'asia';
  if(/벨류|value|vcnk|smt/i.test(v)) return 'value';
  if(/모빙|mobing/i.test(v)) return 'mobing';
  return '';
}
function formCarrierKey(v){
  v = String(v||'').toUpperCase();
  if(/SKT|SK텔|\bSK\b/.test(v)) return 'skt';
  if(/LG/.test(v)) return 'lgu';
  if(/KT/.test(v)) return 'kt';
  return '';
}
function templateMatchScore(tp, company, carrierType){
  const tc = formCompanyKey(tp.name+' '+(tp.carrier||'')), tr = formCarrierKey(tp.name+' '+(tp.carrier||''));
  const sc = formCompanyKey(company), sr = formCarrierKey(carrierType);
  let score = 0;
  if(sc && tc){ if(sc===tc) score += 2; else return -1; }
  if(sr && tr){ if(sr===tr) score += 1; else return -1; }
  return score;
}
/* best template for a company + carrier type; null when nothing fits clearly */
function bestTemplateFor(templates, company, carrierType){
  let best = null, bestScore = 0, tie = false;
  templates.forEach(tp=>{ const sc = templateMatchScore(tp, company, carrierType);
    if(sc > bestScore){ best = tp; bestScore = sc; tie = false; } else if(sc===bestScore && sc>0) tie = true; });
  return bestScore>0 && !tie ? best : null;
}
function refreshP3TemplateOptions(){
  const days = Number(document.getElementById('p3_prepaidPlan_group').dataset.selected)||90;
  const p3tpl = document.getElementById('p3_template');
  // General signups should only ever offer general carrier forms — Information-change
  // templates (Passport → ARC) are a completely separate 2-page flow of their own and must
  // never show up here, which used to be exactly the mix-up: uploading one made it appear as
  // a choice when adding a brand new customer.
  const generalTemplates = getGeneralTemplates();
  if(!generalTemplates.length){
    p3tpl.innerHTML = `<option value="">${LANG==='zh'?'（尚未上传模板，请先在「打印模板」页面上传）':'(no templates yet — upload one in Print Templates)'}</option>`;
    return;
  }
  p3tpl.innerHTML = generalTemplates.map(tp=>`<option value="${tp.id}">${escapeHtml(tp.name)}</option>`).join('');
  // the form for the chosen company + carrier type (freeT SKT, freeT LGU, Smartel SKT …)
  const cg = document.getElementById('p3_company_group'), tg = document.getElementById('p3_svcCarrierType_group');
  const match = bestTemplateFor(generalTemplates, cg && cg.dataset.selected, tg && tg.dataset.selected);
  const preeti = getTemplate('tpl_preeti_3m');
  if(match){
    p3tpl.value = match.id;
  } else if(days===90 && preeti){
    p3tpl.value = preeti.id;
  } else {
    // the 15/30/60-day tiers use a different template than the fixed 90-day ("3-month
    // recharge") Preeti form — prefer a non-Preeti template if the store has uploaded one,
    // otherwise leave the first option selected and let staff pick manually
    const nonPreeti = generalTemplates.find(tp=>tp.id!=='tpl_preeti_3m');
    p3tpl.value = nonPreeti ? nonPreeti.id : generalTemplates[0].id;
  }
}
/* populates the shared Company / Partner Company / Carrier Type dropdowns for a given
   field-id prefix (cs_, o_), used across the Change Subscription and Order modals so the
   option lists stay in sync in one place */
function populatePostpaidOptionSelects(prefix){
  const fill = (id, options) => {
    const el = document.getElementById(id);
    if(el && !el.options.length) el.innerHTML = options.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
  };
  fill(prefix+'company', POSTPAID_COMPANIES);
  fill(prefix+'partnerCompany', POSTPAID_PARTNER_COMPANIES);
  fill(prefix+'svcCarrierType', POSTPAID_CARRIER_TYPES);
}
let editingCustomerId = null;
let selectedRating = 5;
function setRatingStars(n){
  selectedRating = n;
  const el = document.getElementById('f_rating');
  el.innerHTML = [1,2,3,4,5].map(i=>`<span data-star="${i}" class="${i<=n?'on':''}">★</span>`).join('');
}
document.getElementById('f_rating').addEventListener('click', e=>{
  if(e.target.dataset.star) setRatingStars(Number(e.target.dataset.star));
});

function saveCustomerFromForm(){
  { const sp = splitFormProblem('p3'); if(sp){ toast(sp); return; } }
  if(window.newCustomerArcBlocked && newCustomerArcBlocked()) return; // ARC must not expire within 3 months (new prepaid)
  // new customers only — an existing pair that legitimately shares a number shouldn't be asked on every edit
  if(!editingCustomerId && !confirmNoDuplicates('cust')) return;
  // Company and Carrier Type are required for prepaid — checked here, before ANYTHING is
  // saved, so a failed check never leaves a half-created customer record behind (with no
  // service attached) if this ran after the customer record was already written.
  const willBePrepaid = editingCustomerId ? getCustomer(editingCustomerId)?.subType!=='postpaid' : true;
  if(willBePrepaid){
    if(!document.getElementById('p3_company_group').dataset.selected){
      toast(LANG==='zh'?'请选择加入的公司':'Please select a Company'); return;
    }
    if(!document.getElementById('p3_svcCarrierType_group').dataset.selected){
      toast(LANG==='zh'?'请选择通信社类型':'Please select a Carrier Type'); return;
    }
  }
  const cust = buildAndSaveCustomer();
  if(!cust) return;
  // "Edit profile" updates the customer's CURRENT plan in place (no new history entry —
  // that's what Recharge / Change Plan are for). For a BRAND NEW prepaid customer, this
  // button creates their first service directly.
  if(!editingCustomerId && cust.subType!=='postpaid'){
    const svcData = buildPrepaidServiceFromForm(cust);
    setActiveSubscription(cust.id, svcData, 'new');
  } else if(editingCustomerId){
    const currentSvc = activeSubscriptionFor(editingCustomerId);
    if(currentSvc && cust.subType!=='postpaid'){
      const durationDays = Number(document.getElementById('p3_prepaidPlan_group').dataset.selected)||currentSvc.durationDays||90;
      const price = Number(document.getElementById('p3_price').value)||0;
      const discount = Number(document.getElementById('p3_discount').value)||0;
      const finalPrice = prepaidTotal('p3'); // price − discount + card tax
      Object.assign(currentSvc, {
        durationDays, price, discount, sellingPrice:finalPrice, received:finalPrice,
        usimNumber: document.getElementById('p3_usimNumber').value.trim(),
        activationDate: document.getElementById('p3_activationDate').value || currentSvc.activationDate,
        company: document.getElementById('p3_company_group').dataset.selected || currentSvc.company,
        svcCarrierType: document.getElementById('p3_svcCarrierType_group').dataset.selected || currentSvc.svcCarrierType,
        carrier: document.getElementById('p3_svcCarrierType_group').dataset.selected || currentSvc.carrier,
        paymentMethod: document.getElementById('p3_paymentMethod_group').dataset.selected!=null ? payMethodFromForm('p3') : (currentSvc.paymentMethod||''),
        ...(()=>{ rmbStore(currentSvc.id, rmbFromForm('p3')); splitStore(currentSvc.id, splitFromForm('p3')); return {}; })(),
        simType: document.getElementById('p3_simType_group').dataset.selected || currentSvc.simType,
      });
      if(currentSvc.activationDate && durationDays){
        currentSvc.expiryDate = expectedExpiryOf(currentSvc); // + days carried over from an early recharge
      }
    } else if(currentSvc && cust.subType==='postpaid'){
      const durationDays = Number(document.getElementById('pe_contractLength_group').dataset.selected)||currentSvc.durationDays;
      Object.assign(currentSvc, {
        workType: document.getElementById('pe_workType_group').dataset.selected || currentSvc.workType,
        plan: document.getElementById('pe_plan_group').dataset.selected || '',
        durationDays,
        company: document.getElementById('pe_company_group').dataset.selected || currentSvc.company,
        partnerCompany: document.getElementById('pe_partnerCompany_group').dataset.selected || currentSvc.partnerCompany,
        svcCarrierType: document.getElementById('pe_svcCarrierType_group').dataset.selected || currentSvc.svcCarrierType,
        carrier: document.getElementById('pe_svcCarrierType_group').dataset.selected || currentSvc.carrier,
        number: document.getElementById('pe_number').value.trim(),
        activationDate: document.getElementById('pe_activationDate').value || currentSvc.activationDate,
        monthlyFee: Number(document.getElementById('pe_monthlyFee').value)||0,
        expectedProfit: Number(document.getElementById('pe_expectedProfit').value)||0,
        actualProfit: Number(document.getElementById('pe_actualProfit').value)||0,
        usimFee: Number(document.getElementById('pe_usimFee').value)||0,
        discountPerMonth: Number(document.getElementById('pe_discountPerMonth').value)||0,
        discountMonths: Number(document.getElementById('pe_discountMonths').value)||0,
      });
      if(currentSvc.activationDate && durationDays){
        const d = new Date(currentSvc.activationDate); d.setDate(d.getDate()+durationDays);
        currentSvc.expiryDate = d.toISOString().slice(0,10);
      }
    }
  }
  saveDB(DB);
  closeAllModals();
  toast(t('toast.customerSaved'));
  // Editing an existing customer should return to THEIR (now updated) detail page —
  // previously this always navigated to the general list page instead, leaving the detail
  // view's content stale until the person happened to reopen it manually. This is exactly
  // what made a successful name edit look like it had silently failed: the data was
  // correct, but the screen kept showing the old name.
  if(editingCustomerId){
    openCustomerDetail(editingCustomerId);
  } else {
    goTo(currentPage==='dashboard'?'sheet':currentPage);
  }
  renderPage(currentPage);
  renderNav();
}
function buildAndSaveCustomer(){
  const name = document.getElementById('f_name').value.trim();
  if(!name){ toast(LANG==='zh'?'请输入客户姓名':'Please enter a customer name'); return null; }
  return saveCustomerCore(name);
}
function saveCustomerCore(name){
  // this modal is only reachable for NEW customers via the Prepaid choice, or for editing an
  // EXISTING customer of any type — never reset an existing customer's subType back to
  // prepaid just because this shared form has no type selector anymore
  const subType = editingCustomerId ? (getCustomer(editingCustomerId)?.subType || 'prepaid') : 'prepaid';
  const idType = document.getElementById('f_idType_group').dataset.selected || 'ARC';
  const occupation = document.getElementById('f_occupation_group').dataset.selected || '';
  const data = {
    name: name.toUpperCase(), phone:document.getElementById('f_phone').value.trim(),
    nationality:document.getElementById('f_nationality').value.trim().toUpperCase(),
    dob:parseDobFlexible(document.getElementById('f_dob').value) || '',
    idType,
    idNumber:document.getElementById('f_idNumber').value.trim().toUpperCase(),
    idExpiry:parseExpiryFlexible(document.getElementById('f_idExpiry').value) || '',
    occupation,
    years:document.getElementById('f_years').value?Number(document.getElementById('f_years').value):0,
    referral:document.getElementById('f_referral').value,
    carrierType:document.getElementById('f_carrierType').value,
    planType:document.getElementById('f_planType').value,
    branchOffice:document.getElementById('f_branchOffice').value,
    handlerName: document.getElementById('f_handlerName').value || '',
    subType,
    address:document.getElementById('f_address').value.trim(),
    notes:document.getElementById('f_notes').value.trim(),
    rating:selectedRating,
  };
  // Years in Korea counts down: a value left as shown keeps its countdown; a typed value restarts it today
  const fyEl = document.getElementById('f_years'), yearsTyped = fyEl.value !== (fyEl.dataset.shown||'');
  if(editingCustomerId){
    const cur = getCustomer(editingCustomerId);
    if(!yearsTyped) data.years = cur.years;
    Object.assign(cur, data);
    if(yearsTyped) markStaySet(cur);
    return cur;
  } else {
    data.id = uid('c');
    data.createdAt = todayISO();
    DB.customers.push(data);
    markStaySet(data);
    return data;
  }
}

/* save customer + create the matching service record + open print preview.
   Prepaid is billed by catalog day-tiers (15/30/60/90) — 90 days auto-applies the fixed
   Preeti Telecom template; the other tiers use whatever other template the store has set up. */
/* Builds the prepaid service record from the form's current values — shared by both
   "Save & Print" (which additionally requires a template and opens the print preview) and
   the plain "Save customer" button, so a new prepaid signup can be saved without being
   forced through template selection. Company and Carrier Type are still required before
   either save path runs — validated by the caller before this is ever called. */
function buildPrepaidServiceFromForm(cust){
  const activationDate = document.getElementById('p3_activationDate').value || todayISO();
  const durationDays = Number(document.getElementById('p3_prepaidPlan_group').dataset.selected)||90;
  const price = Number(document.getElementById('p3_price').value)||0;
  const discount = Number(document.getElementById('p3_discount').value)||0;
  const finalPrice = prepaidTotal('p3'); // price − discount + card tax
  const planInfo = PREPAID_PLANS.find(p=>p.days===durationDays);
  const d = new Date(activationDate); d.setDate(d.getDate()+durationDays);
  return {
    customerId: cust.id, type:'prepaid',
    carrier: cust.carrierType || document.getElementById('f_carrierType').value,
    plan: durationDays===90 ? PREETI_FIXED_PLAN : (planInfo ? `${planInfo.days}일` : `${durationDays}일`),
    number: document.getElementById('p3_number').value.trim(),
    usimNumber: document.getElementById('p3_usimNumber').value.trim(),
    simType: document.getElementById('p3_simType_group').dataset.selected || 'physical', activationDate, durationDays,
    expiryDate: d.toISOString().slice(0,10), status:'active',
    price, discount, sellingPrice:finalPrice, cost:0, received:finalPrice, paymentMethod: payMethodFromForm('p3'), commission:0, notes:'', _rmb: rmbFromForm('p3'), _split: splitFromForm('p3'),
    company: document.getElementById('p3_company_group').dataset.selected || '',
    svcCarrierType: document.getElementById('p3_svcCarrierType_group').dataset.selected || '',
    monthlyFee:0, firstMonthPayment:0, activationFee:0, simFee:0,
  };
}
function saveCustomerAndPrint(){
  { const sp = splitFormProblem('p3'); if(sp){ toast(sp); return; } }
  if(window.newCustomerArcBlocked && newCustomerArcBlocked()) return;
  const name = document.getElementById('f_name').value.trim();
  if(!name){ toast(LANG==='zh'?'请输入客户姓名':'Please enter a customer name'); return; }
  if(!confirmNoDuplicates('cust')) return;
  if(!document.getElementById('p3_company_group').dataset.selected){
    toast(LANG==='zh'?'请选择加入的公司':'Please select a Company'); return;
  }
  if(!document.getElementById('p3_svcCarrierType_group').dataset.selected){
    toast(LANG==='zh'?'请选择通信社类型':'Please select a Carrier Type'); return;
  }
  const templateId = document.getElementById('p3_template').value;
  if(!templateId || !getTemplate(templateId)){
    toast(LANG==='zh'?'请先在「打印模板」页面上传运营商表格':'Please upload a carrier form in Print Templates first');
    closeAllModals();
    goTo('templates');
    return;
  }
  const cust = saveCustomerCore(name);
  const svcData = buildPrepaidServiceFromForm(cust);
  // routes through the same enforcement path as every other subscription change, so saving
  // here for a customer who already has an active plan correctly ends the old one instead
  // of silently creating a second "active-looking" subscription
  const prevActive = activeSubscriptionFor(cust.id);
  const reason = prevActive ? 'plan_change' : 'new';
  const svc = setActiveSubscription(cust.id, svcData, reason);
  saveDB(DB);
  closeAllModals();
  toast(t('toast.customerSaved'));
  renderPage(currentPage);
  renderNav();
  openPrintPreview(cust.id, svc.id, templateId);
}

/* delete a customer and all of their service/order records */
function deleteCustomerById(id){
  const c = getCustomer(id);
  if(!c) return;
  const svcCount = customerServices(id).length;
  const warning = svcCount
    ? (LANG==='zh'
        ? `确定要删除客户「${c.name}」吗？其名下的 ${svcCount} 条业务记录也会一并删除。删除后可点击「撤销」恢复。`
        : `Delete customer "${c.name}"? This will also delete their ${svcCount} order/service record(s). You can undo it right after with the Undo button.`)
    : (LANG==='zh'
        ? `确定要删除客户「${c.name}」吗？删除后可点击「撤销」恢复。`
        : `Delete customer "${c.name}"? You can undo it right after with the Undo button.`);
  if(!confirm(warning)) return;
  const snap = undoSnapshot([id]);
  DB.customers = DB.customers.filter(x=>x.id!==id);
  DB.services = DB.services.filter(s=>s.customerId!==id);
  saveDB(DB);
  const del = deleteCustomerOnServer(id);
  closeAllModals();
  offerUndo((LANG==='zh' ? '已删除客户 — ' : 'Customer deleted — ')+c.name, snap, [del]);
  renderPage(currentPage==='dashboard' ? 'customers' : currentPage);
  renderNav();
}

/* ---------------- Delete a plan from history ----------------
   A wrong or duplicate plan in a customer's history can be deleted. The server only adds
   and updates plans (it never deletes one through sync), so the deleted plan is remembered
   in reminderState as 'svcdel:<planId>' — synced to every PC — and left out whenever data
   is loaded or pulled. Undo brings it back. */
function svcDelKey(id){ return 'svcdel:'+id; }
function dropDeletedPlans(db){
  const rs = db.reminderState || {};
  if(!Object.keys(rs).some(k=> k.startsWith('svcdel:') && rs[k])) return;
  db.services = (db.services||[]).filter(x=> !rs[svcDelKey(x.id)]);
}
function deleteHistoryPlan(serviceId){
  const s = DB.services.find(x=>x.id===serviceId); if(!s) return;
  const zh = LANG==='zh', c = getCustomer(s.customerId) || {};
  if(s.isActive){ toast(zh?'当前套餐不能在这里删除':'The current plan can\'t be deleted here'); return; }
  const what = `${s.type==='postpaid' ? (s.plan||'Postpaid') : planLengthLabel(s)[1]} · ${fmtDateHuman(s.activationDate)}`;
  if(!confirm(zh ? `删除这条套餐历史？\n${what}\n\n删除后不会再计入报表和每日结算。可以马上点「撤销」恢复。`
                 : `Delete this plan from the history?\n${what}\n\nIt will no longer count in reports or the daily closing. You can undo it right after.`)) return;
  const snap = undoSnapshot([s.customerId]);
  DB.services = DB.services.filter(x=> x.id!==serviceId);
  DB.reminderState = DB.reminderState || {};
  DB.reminderState[svcDelKey(serviceId)] = todayISO();
  if(syncBaseline) syncBaseline.services.delete(serviceId);
  saveDB(DB);
  offerUndo((zh ? '已删除套餐 — ' : 'Plan deleted — ') + (c.name||''), snap, []);
  openCustomerDetail(s.customerId);
  renderPage(currentPage); renderNav();
}

/* customer detail */
let detailCustomerId = null;
/* ---- Customer profile building blocks (the profile is drawn in its final card layout
   directly — it used to be drawn plain, then rebuilt by a watcher that matched label text) ---- */
const PF_ICON = {
  sub:'<path d="M8 3h7l4 4v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM10 12h6M10 16h6M13 9v10"/>',
  list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  hist:'<path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/>',
  cash:'<path d="M12 6v12M9 9.5c0-1 1-1.8 3-1.8s3 .8 3 1.8-1 1.5-3 2-3 1-3 2 1 1.8 3 1.8 3-.8 3-1.8M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/>',
  ai:'<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  warn:'<path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  more:'<path d="M5 12h.01M12 12h.01M19 12h.01"/>'
};
const PF_BTN_ICON = {
  btnRecharge:'<rect x="3" y="8" width="16" height="8" rx="2"/><path d="M21 11v2M10 10l-2 2h4l-2 2"/>',
  btnExtension:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>',
  swap:'<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  freeze:'<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
  btnCancelSub:'<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  btnRequestIdChange:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h4M7 14h6M15 10h2"/>',
  btnStartNewSub:'<path d="M12 5v14M5 12h14"/>',
  btnUndoCancel:'<path d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3"/>',
  print:'<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/>',
  btnCompleteIdChange:'<path d="M5 12l5 5 9-10"/>',
  btnMergeFromProfile:'<path d="M6 4v6a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4v2M18 4v6"/>'
};
function pfSvg(paths, style){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${style?` style="${style}"`:''}>${paths}</svg>`; }
/* small icon at the start of a button label */
function pfBtnIcon(key){ return PF_BTN_ICON[key] ? `<span class="pf-bi">${pfSvg(PF_BTN_ICON[key])}</span>` : ''; }
function pfTitle(text, icon, cls, style){ return `<div class="pf-title"${style?` style="${style}"`:''}><span class="pf-ib ${cls||''}">${pfSvg(PF_ICON[icon])}</span><span>${escapeHtml(text)}</span></div>`; }
/* "What the customer pays" (postpaid) and "What the store earns" blocks of a plan */
function serviceMonthlyPaymentHtml(s, extraClass){
  if(s.type!=='postpaid') return '';
  const fee = Number(s.monthlyFee)||0, dis = Number(s.discountPerMonth)||0;
  // Inside the profile's Income card the amount shown is what the customer actually pays
  // after the monthly discount, with the plan price and discount spelled out underneath.
  const net = extraClass && dis>0 && fee>0;
  const won = n=> '₩'+Math.max(0,Math.round(n)).toLocaleString('en-US');
  return `<div class="profile-subcard${extraClass?' '+extraClass:''}" style="background:#FFF8E8;border-color:#F5DFA6;">
      <div class="profile-subcard-title" style="color:#946200;">${t('f.monthlyPayment')}</div>
      <div style="font-size:22px;font-weight:800;color:#946200;">${net ? won(fee-dis) : fmtWon(s.monthlyFee)}</div>
      ${net ? `<div class="muted" style="font-size:12.5px;margin-top:2px;font-weight:600;">${won(fee)} ${__T('plan price')} − ${won(dis)} ${__T('monthly discount')}</div>` : ''}
      <div class="muted" style="font-size:11px;margin-top:2px;">${t('f.monthlyPaymentHint')}</div>
    </div>`;
}
function serviceFeeSectionHtml(s, extraClass){
  const cls = extraClass ? ' '+extraClass : '';
  if(s.type==='prepaid') return `<div class="profile-subcard${cls}" style="background:#EAF7EF;border-color:#BEE6CC;">
        <div class="profile-subcard-title" style="color:var(--green);">${t('rep.prepaidIncome')}</div>
        <div style="font-size:22px;font-weight:800;color:var(--green);">${fmtWon(s.sellingPrice)}</div>
      </div>`;
  if(s.type==='postpaid') return `<div class="profile-subcard${cls}" style="background:#EAF3FF;border-color:#BFDCFF;">
        <div class="profile-subcard-title" style="color:var(--blue);">${t('detail.storeIncome')}</div>
        <div class="kv-grid">
          <div><div class="k">${t('f.expectedProfit')}</div><div class="v">${fmtWon(s.expectedProfit)}</div></div>
          <div><div class="k">${t('f.actualProfit')}</div><div class="v">${s.actualProfit?fmtWon(s.actualProfit):`<span class="muted">${t('stat.notReconciled')}</span>`}</div></div>
          <div><div class="k">${t('f.usimFee')}</div><div class="v">${fmtWon(s.usimFee)}</div></div>
          <div><div class="k">${t('f.discountTotal')}</div><div class="v">${fmtWon(discountTotalFor(s))}</div></div>
        </div>
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid #BFDCFF;">
          <div class="k">${netIncomeLabelFor(s)}</div>
          <div style="font-size:20px;font-weight:800;color:var(--blue);">${fmtWon(netProfitFor(s))}</div>
        </div>
      </div>`;
  return `<div class="kv-grid" style="margin-top:10px;">
        <div><div class="k">${t('f.sellingPrice')}</div><div class="v">${fmtWon(s.sellingPrice)}</div></div>
        <div><div class="k">${t('f.received')}</div><div class="v">${fmtWon(s.received)}</div></div>
        <div><div class="k">${t('col.outstanding')}</div><div class="v" style="color:${(s.sellingPrice-s.received)>0?'var(--red)':'inherit'}">${fmtWon(Math.max(0,(s.sellingPrice||0)-(s.received||0)))}</div></div>
        <div><div class="k">${t('f.commission')}</div><div class="v">${fmtWon(s.commission)}</div></div>
      </div>`;
}
/* Rows of the profile's "Plan info" card: the plan's rows first, then the customer's own,
   one row per subject (a blank plan value gives way to the customer's value). The first six
   subjects show; everything else sits under "More". */
function profileInfoRows(c, s){
  const rows = []; // [key, label, value]
  const yrs = v=> `${v} ${t('years.suffix')}`;
  if(s){
    rows.push(['phone', t('f.number'), s.number||'—']);
    rows.push(['dob', t('f.dob'), c.dob?fmtDateHuman(c.dob):'—']);
    rows.push(['plan', t('f.plan'), s.plan||'—']);
    rows.push(['subscription', t('col.subType'), s.type==='postpaid'?t('opt.postpaidShort'):t('opt.prepaidShort')]);
    if(c.planType) rows.push(['planType', t('f.planType'), c.planType]);
    if(s.company) rows.push(['company', t('f.company'), s.company]);
    if(s.partnerCompany) rows.push(['partner', t('f.partnerCompany'), s.partnerCompany]);
    if(s.svcCarrierType) rows.push(['carrier', t('f.svcCarrierType'), s.svcCarrierType]);
    if(c.years!=null) rows.push(['years', t('f.years'), stayLeftText(c)]);
  }
  rows.push(['phone', t('f.phone'), c.phone||'—']);
  rows.push(['occupation', t('f.occupation'), c.occupation||'—']);
  rows.push(['years', t('f.years'), stayLeftText(c)]);
  rows.push(['network', t('f.carrierType'), c.carrierType||'—']);
  rows.push(['planType', t('f.planType'), c.planType||'—']);
  rows.push(['subscription', t('f.subType'), c.subType==='postpaid'?t('opt.postpaidShort'):t('opt.prepaidShort')]);
  if(c.workType) rows.push(['workType', t('f.workType'), c.workType]);
  if(c.handlerName) rows.push(['handler', t('f.handlerName'), c.handlerName]);
  rows.push(['address', t('f.address'), c.address||'—']);
  rows.push(['notes', t('f.notes'), c.notes||'—']);
  const blank = v=> /^(—|-|)$/.test(String(v).trim());
  const pool = {}, order = [];
  rows.forEach(r=>{
    if(!pool[r[0]]){ pool[r[0]] = r; order.push(r[0]); }
    else if(blank(pool[r[0]][2]) && !blank(r[2])) pool[r[0]] = r;
  });
  const KEY = ['phone','dob','company','carrier','subscription','years'];
  const shown = KEY.filter(k=>pool[k]).map(k=>pool[k]);
  const extra = (c.nationality ? [['nationality', __T('Nationality'), c.nationality]] : [])
    .concat(order.filter(k=>!KEY.includes(k)).map(k=>pool[k]));
  return {shown, extra};
}
function profileInfoRowHtml(r, hidden){
  const copy = r[0]==='phone' && !/^(—|-|)$/.test(String(r[2]).trim())
    ? `<button type="button" class="pf-copy" data-copy-phone="${escapeHtml(r[2])}" title="${escapeHtml(__T('Copy phone number'))}" aria-label="${escapeHtml(__T('Copy phone number'))}">${pfSvg(PF_ICON.copy)}</button>` : '';
  return `<div${hidden?' class="pf-extra" style="display:none"':''}><div class="k">${escapeHtml(r[1])}</div><div class="v">${escapeHtml(r[2])}${copy}</div></div>`;
}
/* The profile's "Current plan" service card: plan, status, tiles, dates and progress. */
function profileActivePlanHtml(s, c){
  const st = computedStatus(s);
  let progressPct = 0;
  if(s.activationDate && s.expiryDate){
    const total = daysBetween(s.activationDate, s.expiryDate) || 1;
    const used = daysBetween(s.activationDate, todayISO());
    progressPct = Math.min(100, Math.max(0, (used/total)*100));
  }
  const usedDays = usedDaysFor(s);
  const len = planLengthLabel(s);
  const tile = (k,v,cls)=> `<div class="pf-tile${cls?' '+cls:''}"><b>${escapeHtml(__T(k))}</b><span>${escapeHtml(v)}</span></div>`;
  // postpaid: the first tile shows the plan name (e.g. 5G EASY L) instead of the company;
  // prepaid keeps the company (freeT etc.), which is what staff check most there
  // postpaid: plan name with its monthly price, and the partner company (SK / LG / KTM…)
  let first;
  if(s.type==='postpaid'){
    // includes hidden plans: a customer on a plan that's no longer sold still shows its price
    const opt = allPostpaidPlans().find(p=> String(p.name).toUpperCase()===String(s.plan||'').trim().toUpperCase());
    const fee = Number(s.monthlyFee)>0 ? Number(s.monthlyFee) : (opt ? opt.fee : 0);
    first = tile('Plan', s.plan ? (fee ? `${s.plan} · ${fmtWon(fee)}` : s.plan) : '—') + (s.partnerCompany ? tile('Partner company', s.partnerCompany) : '');
  } else first = s.company ? tile('Company', s.company) : '';
  const tiles = (first||s.svcCarrierType||len) ? `<div class="pf-tiles">${
      first + (s.svcCarrierType?tile('Carrier type', s.svcCarrierType):'') +
      (len?tile('Plan length', len[1], /^(m[123]|rc|ext)$/.test(len[0])?len[0]:''):'')}</div>` : '';
  // early recharge: the days that were still left on the previous plan, added to this one
  const carryNote = carryDaysOf(s) ? `<div class="pf-prev"><span class="pf-prev-k">${escapeHtml(LANG==='zh'?'结转天数':'Carried over')}</span><span class="pf-prev-v">${LANG==='zh'?`+${carryDaysOf(s)} 天（上一个套餐剩余）`:`+${carryDaysOf(s)} day${carryDaysOf(s)>1?'s':''} left on the previous plan`}</span></div>` : '';
  // Recharge customers: which plan they had before
  let prev = '';
  if(tiles && len && len[0]==='rc'){
    const p = customerServices(c.id).filter(x=>x.type==='prepaid' && x.id!==s.id && String(x.activationDate||'')<=String(s.activationDate||'9999'))
      .sort((a,b)=> String(b.activationDate||'').localeCompare(String(a.activationDate||'')))[0];
    if(p){
      const pl = planLengthLabel(p);
      const fmt = x=>{ try{ return new Date(x+'T00:00:00').toLocaleDateString(LANG==='zh'?'zh-CN':'en-US',{month:'short',day:'numeric',year:'numeric'}); }catch(e){ return x||''; } };
      prev = `<div class="pf-prev"><span class="pf-prev-k">${escapeHtml(__T('Previous plan'))}</span><span class="pf-prev-v">${escapeHtml((pl?pl[1]:(p.durationDays+' days'))+(p.plan?' · '+p.plan:'')+' · '+fmt(p.activationDate)+' → '+fmt(p.endedAt||p.expiryDate))}</span></div>`;
    }
  }
  const status = contractStatusTextFor(s, false) + (usedDays!==null ? ` · ${__T('Used')} ${usedDays} ${LANG==='zh'?'天':(usedDays===1?'day':'days')}` : '');
  const printBtn = (cls, style)=> `<button class="btn btn-sm btn-ghost" data-print-service="${s.id}"${style?` style="${style}"`:''}>${pfBtnIcon('print')}${t('btn.print')}</button>`;
  return `<div class="service-card">
    <div class="service-card-head">
      <div>
        <div style="font-weight:800;">${t('type.'+s.type)} · ${escapeHtml(s.carrier||'—')}</div>
        <div class="muted" style="font-size:12px;margin-top:2px;">${[s.plan?escapeHtml(s.plan):'', s.number?escapeHtml(s.number):'', s.simType==='esim'?'eSIM':t('opt.physical')].filter(Boolean).join(' · ')}</div>
      </div>
      <div style="text-align:right;">
        <span class="pill ${statusPillClass(st)}">${t('status.'+st)}</span>${len ? `<span class="plan-tag ${len[0]}">${escapeHtml(len[1])}</span>` : ''}
        ${isServiceCurrentlyFrozen(s) ? `<span class="pill pill-frozen">${uiIcon('freeze')}${t('freeze.frozen')}</span>` : ''}
        <div class="pf-head-btns">
          <button class="btn btn-sm btn-ghost" data-edit-order="${s.id}" title="${LANG==='zh'?'编辑套餐详情（价格、已收款、日期…）':'Edit plan details (price, received, dates…)'}">${t('btn.editRecord')}</button>
          ${s.type==='prepaid' ? printBtn('', s.durationDays===90 ? 'color:var(--orange);' : '') : ''}
        </div>
      </div>
    </div>
    ${profileFreezeBannerHtml(s, c)}
    ${s.expiryDate ? `${tiles}${prev}${carryNote}<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap;">
      <div>
        <div class="muted" style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;">${t('detail.planStarted')}</div>
        <div style="font-size:15px;font-weight:800;">${fmtDateHuman(s.activationDate)}${saleTimeHtml(s)}</div>${saleEnteredHtml(s)}
      </div>
      <div style="flex:1;text-align:center;color:var(--text-soft);font-size:13px;">→</div>
      <div style="text-align:right;">
        <div class="muted" style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;">${t('detail.planEnds')}</div>
        <div style="font-size:15px;font-weight:800;">${fmtDateHuman(s.expiryDate)}</div>
      </div>
    </div>
    <div class="progress-bar" style="margin-top:8px;"><div class="progress-fill ${progressStateClass(s)}" style="width:${progressPct}%"></div></div>
    <div class="muted" style="font-size:11.5px;margin-top:6px;">${status}</div>` : ''}
  </div>`;
}
/* Small line icons for markup built in JS (same style as the rest of the app) */
const UI_ICON = {
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  freeze:'<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9 4.5l3 2 3-2M9 19.5l3-2 3 2"/>',
  merge:'<path d="M6 4v6a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4v2M18 4v6"/>',
  doc:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  warn:'<path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
};
function uiIcon(name, cls){ return `<span class="ui-ic${cls?' '+cls:''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICON[name]}</svg></span>`; }
function copyTextToClipboard(text, msg){
  const done = ()=> toast(msg || (LANG==='zh'?'已复制':'Copied'));
  const fallback = ()=>{ const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try{ document.execCommand('copy'); done(); }catch(e){} a.remove(); };
  try{ navigator.clipboard.writeText(text).then(done, fallback); }catch(e){ fallback(); }
}
/* Information change to an ARC is only accepted from age 19 */
/* Birth date from an ARC / resident number: the first 6 digits are YYMMDD. The 7th digit gives
   the century (1,2,5,6 → 1900s · 3,4,7,8 → 2000s); when it's missing or gives an impossible age,
   the year is guessed (04 → 2004, 98 → 1998). Returns 'YYYY-MM-DD' or ''. */
function birthFromArc(num){
  const d = String(num||'').replace(/\D/g,''); if(d.length<6) return '';
  const yy = +d.slice(0,2), mm = +d.slice(2,4), dd = +d.slice(4,6), g = d[6] || '';
  if(mm<1 || mm>12 || dd<1 || dd>31) return '';
  const iso = y=>{ const dt = new Date(Date.UTC(y, mm-1, dd)); return dt.getUTCMonth()===mm-1 ? dt.toISOString().slice(0,10) : ''; };
  const ok = v=>{ if(!v) return false; const a = calcAge(v); return a!==null && a>=0 && a<=100; };
  let v = '';
  if(/[3478]/.test(g)) v = iso(2000+yy); else if(/[1256]/.test(g)) v = iso(1900+yy);
  if(!ok(v)){ const nowYY = new Date().getFullYear() % 100; v = iso((yy<=nowYY ? 2000 : 1900) + yy); }
  return ok(v) ? v : '';
}
/* Information change to an ARC is only accepted from age 19. The ARC typed in is the official
   card, so its birth date counts — the saved birth date is only used while the ARC is incomplete. */
function idChangeUnder19(){
  const c = getCustomer(idChangeCustomerId), inp = document.getElementById('idc_arcNumber');
  const arcDob = birthFromArc(inp ? inp.value : '');
  const a = arcDob ? calcAge(arcDob) : (c ? calcAge(c.dob) : null);
  return {age:a, bad: a!==null && a<19, arcDob, savedDob: c && isIsoDate(c.dob) ? String(c.dob).slice(0,10) : ''};
}
function idChangeDobNote(r){
  const inp = document.getElementById('idc_arcNumber'); if(!inp) return;
  let n = document.getElementById('idc_dobNote');
  const show = !!r.arcDob && !r.bad && r.arcDob!==r.savedDob;
  if(!show){ if(n) n.remove(); return; }
  if(!n){ n = document.createElement('div'); n.id = 'idc_dobNote'; n.className = 'idc-dob-note'; (document.getElementById('idc_ageWarn') || inp).insertAdjacentElement('afterend', n); }
  const zh = LANG==='zh';
  n.textContent = r.savedDob
    ? (zh ? `ARC 上的出生日期 ${r.arcDob}（${r.age} 岁）和资料里的 ${r.savedDob} 不一样 — 保存后会改成 ARC 上的日期` : `Birth date on the ARC is ${r.arcDob} (${r.age} years old), the profile says ${r.savedDob} — saving updates it to the ARC date`)
    : (zh ? `ARC 上的出生日期 ${r.arcDob}（${r.age} 岁）— 保存后会填进资料` : `Birth date on the ARC: ${r.arcDob} (${r.age} years old) — saved to the profile`);
}
function idChangeAgeWarn(){
  const inp = document.getElementById('idc_arcNumber'); if(!inp) return false;
  let w = document.getElementById('idc_ageWarn'); const r = idChangeUnder19(), bad = !!inp.value.trim() && r.bad;
  if(bad){
    if(!w){ w = document.createElement('div'); w.id = 'idc_ageWarn'; w.setAttribute('role','alert'); inp.insertAdjacentElement('afterend', w); }
    w.innerHTML = pfSvg(PF_ICON.warn)+'<span></span>';
    w.lastChild.textContent = LANG==='zh' ? '客户 '+r.age+' 岁。仅年满19岁方可办理变更为外国人登记证（ARC）。' : 'Customer is '+r.age+' years old. An Information change to a Resident Card (ARC) is only accepted from age 19.';
    inp.style.borderColor = 'var(--red)';
  } else { if(w) w.remove(); inp.style.borderColor = ''; }
  idChangeDobNote(r);
  return bad;
}
function openCustomerDetail(id){
  detailCustomerId = id;
  // Delete lives behind "More" in the footer — hidden again every time a profile opens
  const delBtn = document.getElementById('detailDeleteBtn'); if(delBtn) delBtn.style.display = 'none';
  const moreBtn = document.getElementById('detailMoreBtn'); if(moreBtn) moreBtn.textContent = LANG==='zh' ? '⋯ 更多' : '⋯ More';
  const c = getCustomer(id);
  if(!c) return;
  const active = activeSubscriptionFor(id);
  const history = subscriptionHistoryFor(id);
  // A completed ID change isn't a service/plan record, but it's still a real event in this
  // customer's history — merging it into the same chronological timeline (rather than
  // leaving it as a separate, disconnected box) is what actually makes it "part of their
  // history" rather than just a status indicator that happens to sit near the history.
  const idChangeHistoryEntries = (c.idChangeRequest && c.idChangeRequest.status==='completed')
    ? [{sortDate: c.idChangeRequest.completedDate || c.idChangeRequest.requestedDate, html: idChangeHistoryItemHtml(c.idChangeRequest)}]
    : [];
  const combinedHistoryHtml = [
    ...history.map(s=>({sortDate: s.endedAt||s.activationDate||'', html: historyItemHtml(s)})),
    ...idChangeHistoryEntries,
  ].sort((a,b)=> new Date(b.sortDate||0) - new Date(a.sortDate||0)).map(x=>x.html).join('');
  const otherRecords = customerServices(id).filter(s=> !isSubscriptionType(s.type));
  const age = calcAge(c.dob);
  const intel = computeCustomerIntelligence(c);

  let actionButtons = '';
  // Only a genuinely PENDING or COMPLETED request should hide the "Request ID change"
  // button — checking truthiness of c.idChangeRequest alone used to hide it forever on any
  // leftover/partial object too (e.g. one left behind by the sync bug where the database
  // had no column to actually store this field: a request could get created locally, then
  // get overwritten mid-flight by a background pull into a half-formed object that was
  // neither pending nor completed). That left a customer with no banner, no history entry,
  // AND no way to ever request again — permanently stuck. Checking the actual status makes
  // the button reappear and self-heal whenever there's no real request in progress.
  const hasRealIdChangeRequest = !!(c.idChangeRequest && (c.idChangeRequest.status==='pending' || c.idChangeRequest.status==='completed'));
  if(active && active.type==='prepaid'){
    actionButtons = `
      <button class="btn btn-primary" id="btnRecharge">${pfBtnIcon('btnRecharge')}${t('btn.recharge')}</button>
      ${(()=>{ const pc = prepaidChangeInfo(c.id); if(!pc.show) return '';
        const lab = LANG==='zh' ? '变更套餐' : 'Change plan';
        return pc.ok
          ? `<button class="btn btn-ghost" id="btnChangePrepaidPlan" title="${LANG==='zh'?'套餐已到期：换一个新的先付卡套餐':'Plan expired: switch to a different prepaid plan'}">${pfBtnIcon('swap')}${lab}</button>`
          : `<button class="btn btn-ghost" id="btnChangePrepaidPlan" disabled title="${escapeHtml(pc.why)}">${pfBtnIcon('swap')}${lab} · 19+</button>`; })()}
      ${(()=>{ const ex = extensionInfo(c.id); if(!ex.show) return '';
        const lab = t('btn.numberPort');
        return ex.eligible
          ? `<button class="btn btn-ghost btn-ext" id="btnExtension" title="${LANG==='zh'?'同一号码再办新套餐：1、2或3个月（次数不限）':'New plan on the same number: 1, 2 or 3 months (as many times as needed)'}">${pfBtnIcon('btnExtension')}${lab}</button>`
          : `<button class="btn btn-ghost btn-ext" id="btnExtension" disabled title="${LANG==='zh'?`从第${ex.fromDay}天（${fmtDateHuman(ex.from)}）起可办理，从 ${fmtDateHuman(ex.since)} 算起`:`Available from day ${ex.fromDay} (${fmtDateHuman(ex.from)}), counted from ${fmtDateHuman(ex.since)}`}">${pfBtnIcon('btnExtension')}${lab} · ${shortDay(ex.from)}</button>`; })()}
      <button class="btn btn-ghost" id="btnChangeToPostpaid">${pfBtnIcon('swap')}${t('btn.changeToPostpaid')}</button>
      ${c.idType==='Passport' && !hasRealIdChangeRequest ? `<button class="btn btn-ghost" id="btnRequestIdChange">${pfBtnIcon('btnRequestIdChange')}${t('btn.requestIdChange')}</button>` : ''}
      <button class="btn btn-danger" id="btnCancelSub">${pfBtnIcon('btnCancelSub')}${t('btn.cancelSubscription')}</button>`;
  } else if(active && active.type==='postpaid'){
    const frozen = isServiceCurrentlyFrozen(active);
    actionButtons = `
      <button class="btn btn-primary" id="btnChangePlan">${pfBtnIcon('swap')}${t('btn.changePlan')}</button>
      <button class="btn btn-ghost" id="btnChangeToPrepaid">${pfBtnIcon('swap')}${t('btn.changeToPrepaid')}</button>
      ${frozen
        ? `<button class="btn btn-ghost" id="btnUnfreezeSim" style="color:#2563EB;">${pfBtnIcon('freeze')}${t('btn.unfreezeSim')}</button>`
        : `<button class="btn btn-ghost" id="btnFreezeSim" style="color:#2563EB;">${pfBtnIcon('freeze')}${t('btn.freezeSim')}</button>`}
      <button class="btn btn-danger" id="btnCancelSub">${pfBtnIcon('btnCancelSub')}${t('btn.cancelSubscription')}</button>`;
  } else {
    // any inactive customer with at least one past plan can be reactivated — not just
    // ones cancelled through the explicit "Cancel Subscription" button. Most inactive
    // customers ended up that way because their plan simply ran out, and staff need to be
    // able to bring them back just as easily as reversing an accidental cancellation.
    const mostRecent = [...customerServices(id)].filter(s=>isSubscriptionType(s.type)).sort((a,b)=> (b.endedSeq||0)-(a.endedSeq||0))[0];
    // cancelled from this browser and untouched since → exact undo; otherwise "Reactivate"
    const exactUndo = cancelUndoFor(id);
    // latest plan was cancelled → "Undo cancellation" puts it back with its own dates (works on any PC)
    const cancelledPlan = !exactUndo && cancelledPlanFor(id);
    const undoTitle = LANG==='zh'?'把被取消的套餐原样恢复（日期不变）':'Put the cancelled plan back exactly as it was (same dates)';
    actionButtons = (exactUndo ? `<button class="btn btn-primary" id="btnUndoCancelExact" title="${undoTitle}">${pfBtnIcon('btnUndoCancel')}${LANG==='zh'?'撤销取消':'Undo cancellation'}</button> ` : '')
      + (cancelledPlan ? `<button class="btn btn-primary" id="btnUndoCancelKeep" title="${undoTitle}">${pfBtnIcon('btnUndoCancel')}${LANG==='zh'?'撤销取消':'Undo cancellation'}</button> ` : '')
      + `<button class="btn ${(exactUndo||cancelledPlan)?'btn-ghost':'btn-primary'}" id="btnStartNewSub">${pfBtnIcon('btnStartNewSub')}${t('btn.startNewSubscription').replace(/^[＋+]\s*/,'')}</button>`
      + (mostRecent && !exactUndo && !cancelledPlan ? ` <button class="btn btn-ghost" id="btnUndoCancel">${pfBtnIcon('btnUndoCancel')}${t('btn.undoCancel')}</button>` : '');
  }
  // a finished information change (Passport → ARC) can be printed again at any time
  if(c.idChangeRequest && c.idChangeRequest.status==='completed'){
    actionButtons += `<button class="btn btn-ghost" id="btnReprintIdChange" title="${LANG==='zh'?'再次打印信息变更申请表':'Print the information change form again'}">${pfBtnIcon('print')}${LANG==='zh'?'重新打印信息变更':'Reprint info change'}</button>`;
  }

  // Surfaces a pending Passport → Resident Card (ARC) change request right on the profile,
  // similar to how duplicate-detection works below — so staff see it immediately when
  // opening this customer, rather than needing to remember to check the Reminders tab.
  // Once completed, this banner intentionally disappears — the event still lives on, just
  // down in Plan History below, where every other change to this customer's record lives.
  let idChangeBannerHtml = '';
  if(c.idChangeRequest && c.idChangeRequest.status==='pending'){
    const req = c.idChangeRequest;
    const daysPending = daysBetween(req.requestedDate, todayISO());
    idChangeBannerHtml = `<div class="service-card" style="background:#EFF6FF;border-color:#BFDBFE;margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-weight:800;color:#1D4ED8;" class="ic-title">${uiIcon('doc')}${t('rem.idChange.pendingTitle')}</div>
          <div class="section-desc" style="margin-top:4px;">${t('rem.idChange.requestedOn')} ${fmtDate(req.requestedDate)} (${daysPending} ${LANG==='zh'?'天前':'days ago'}) · ${t('rem.idChange.handledBy')} ${escapeHtml(req.handledBy||'—')}</div>
        </div>
        <button class="btn btn-ghost" id="btnPrintIdChange" style="flex:none;">${pfBtnIcon('print')}${t('btn.print')}</button>
        <button class="btn btn-primary" id="btnCompleteIdChange" style="flex:none;">${pfBtnIcon('btnCompleteIdChange')}${t('btn.markComplete')}</button>
      </div>
    </div>`;
  }
  // surface duplicate-detection right on the profile too, not just the Duplicates tab —
  // if this customer is the newest in their group, offer to merge directly from here;
  // otherwise point at whichever record IS the newest, since that's the one merge targets
  let dupeBannerHtml = '';
  const dupeGroupForThis = getDuplicateGroups().find(g=>g.some(x=>x.id===id));
  if(dupeGroupForThis && dupeGroupForThis.length>1){
    const sortedGroup = [...dupeGroupForThis].sort((a,b)=> new Date(customerJoinDate(b)||0)-new Date(customerJoinDate(a)||0));
    const isNewest = sortedGroup[0].id===id;
    const others = sortedGroup.filter(x=>x.id!==id);
    if(isNewest){
      dupeBannerHtml = `<div class="service-card" style="background:#FEF2F2;border-color:#FCA5A5;margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <div style="font-weight:800;color:#C0392B;" class="ic-title">${uiIcon('warn')}${LANG==='zh'?'检测到重复档案':'Duplicate profiles detected'}</div>
            <div class="section-desc" style="margin-top:4px;">${LANG==='zh'?`与 ${others.length} 个其他档案重复（按姓名或电话匹配）。合并会将它们的历史记录并入本档案，并删除多余档案。`:`Matches ${others.length} other profile${others.length>1?'s':''} by name or phone. Merging moves their history into this one and removes the extras.`}</div>
          </div>
          <button class="btn btn-primary" id="btnMergeFromProfile" style="flex:none;">${pfBtnIcon('btnMergeFromProfile')}${t('btn.merge')}</button>
        </div>
      </div>`;
    } else {
      const newest = sortedGroup[0];
      dupeBannerHtml = `<div class="service-card" style="background:var(--gray-light);margin-bottom:16px;">
        <div style="font-weight:800;" class="ic-title">${uiIcon('info')}${LANG==='zh'?'这可能是重复档案':'This looks like a duplicate profile'}</div>
        <div class="section-desc" style="margin-top:4px;">${LANG==='zh'?'较新的档案':'The newer profile is'} <b>${escapeHtml(newest.name)}</b>（${fmtDate(customerJoinDate(newest))}）。${LANG==='zh'?'请到该档案进行合并。':'Merge from there instead.'}</div>
        <button class="btn btn-sm btn-ghost" style="margin-top:8px;" data-open-customer="${newest.id}">${LANG==='zh'?'前往该档案':'Go to that profile'} →</button>
      </div>`;
    }
  }
  const aiInsightHtml = intel.priority==='none' ? '' : `
    <div class="service-card" style="background:var(--blue-light);border-color:var(--blue);margin-bottom:16px;">
      <div class="service-card-head">
        ${pfTitle(t('ai.insight.title'), 'ai', 'o', 'font-weight:800;')}
        <span class="pill ${AI_PRIORITY_PILL[intel.priority]}"><span class="prio-dot"></span>${intel.score}/100</span>
      </div>
      <div class="kv-grid" style="margin-top:10px;">
        <div><div class="k">${t('ai.col.opportunity')}</div><div class="v">${intel.opportunityType==='none'?'—':t('ai.opp.'+intel.opportunityType)}</div></div>
        <div><div class="k">${t('ai.col.action')}</div><div class="v">${escapeHtml(intel.recommendedAction)}</div></div>
        <div><div class="k">${t('ai.col.currentRev')}</div><div class="v">${fmtWon(intel.currentRevenue)}</div></div>
        <div><div class="k">${t('ai.col.uplift')}</div><div class="v" style="color:${intel.uplift>0?'var(--green)':'inherit'}">${intel.uplift>0?'+':''}${fmtWon(intel.uplift)}</div></div>
      </div>
      <div class="section-desc" style="margin-top:10px;"><b>${LANG==='zh'?'原因：':'Why: '}</b>${escapeHtml(intel.reason)}</div>
    </div>`;

  // ---- final card layout: Current plan · Plan info · Plan history · Income · AI insight ----
  const actionBtnList = actionButtons.match(/<button[\s\S]*?<\/button>/g) || [];
  const firstBtns = actionBtnList.slice(0,3).join('\n'), restBtns = actionBtnList.slice(3).join('\n');
  const actionsHtml = `<div class="section-head"><div class="pf-btn-row">${firstBtns}${restBtns
      ? `<button type="button" class="btn btn-ghost pf-more">${pfSvg(PF_ICON.more,'width:16px;height:16px')}<span>${escapeHtml(__T('More'))}</span></button>` : ''}</div>${restBtns
      ? `<div class="pf-rest" style="display:none">${restBtns}</div>` : ''}</div>`;
  const currentCard = `<section class="pf-card">${pfTitle(__T('Current plan'),'sub')}
    <div id="detailActiveSub">${active ? profileActivePlanHtml(active, c) : `<div class="muted">${t('detail.noActiveSubscription')}</div>`}</div>
    ${actionsHtml}</section>`;
  const info = profileInfoRows(c, active);
  const infoGrid = `<div class="kv-grid">${info.shown.map(r=>profileInfoRowHtml(r,false)).join('')}${info.extra.map(r=>profileInfoRowHtml(r,true)).join('')}</div>`;
  const infoCard = `<section class="pf-card">${pfTitle(active ? t('detail.planInfo') : __T('Plan info'),'list')}
    ${active ? `<div class="profile-subcard">${infoGrid}</div>` : infoGrid}
    ${info.extra.length ? `<button type="button" class="btn btn-sm btn-ghost pf-toggle">${escapeHtml(__T('More'))}</button>` : ''}</section>`;
  const histCount = history.length + idChangeHistoryEntries.length;
  const histOpen = histCount>0 && histCount<=3;
  const histCard = `<section class="pf-card"><div class="pf-head-row"${histCount?'':' style="cursor:default"'}>${pfTitle(__T('Plan history')+' ('+histCount+')','hist','','margin:0')}<span class="pf-link">${histCount ? escapeHtml(__T(histOpen?'Hide':'Show')) : ''}</span></div>
    <div id="detailHistory" class="pf-hist-body"${histOpen?'':' style="display:none"'}>${histCount ? combinedHistoryHtml : `<div class="muted">${t('detail.noHistory')}</div>`}</div></section>`;
  const incomeParts = active && isSubscriptionType(active.type) ? serviceMonthlyPaymentHtml(active, 'pf-sub pf-monthly') + serviceFeeSectionHtml(active, 'pf-sub pf-store') : '';
  const incomeCard = incomeParts ? `<section class="pf-card pf-income">${pfTitle(__T('Income'),'cash','g')}${incomeParts}</section>` : '';
  const aiCard = aiInsightHtml ? `<section class="pf-card pf-ai">${aiInsightHtml}</section>` : '';
  const detailBody = document.getElementById('detailBody');
  detailBody.classList.add('pf');
  detailBody.innerHTML = `
    <div class="profile-head">
      <div class="profile-avatar">${initials(c.name)}</div>
      <div>
        <div class="profile-name">${escapeHtml(c.name)}<button class="copy-name-btn copy-name-btn-lg" data-copy-name="${c.id}" title="${t('btn.copyName')}" aria-label=\"${t('btn.copyName')}\"></button></div>
        <div class="profile-tags">
          <span class="pill pill-blue">${escapeHtml(c.nationality)}</span>
          <span class="pill pill-gray">${(c.idType?t('idtype.'+c.idType):'—')} · ${escapeHtml(c.idNumber||'—')}</span>
          ${age!==null?`<span class="pill pill-gray">${age} ${t('age.years')}</span>`:''}
          <span class="pill pill-gray">${'★'.repeat(c.rating||0)}</span>
        </div>
      </div>
    </div>
    ${idChangeBannerHtml}
    ${dupeBannerHtml}
    ${otherRecords.length ? `
    <div class="section-title" style="margin-bottom:10px;">${t('detail.otherRecords')}</div>
    <div id="detailOtherRecords">${otherRecords.map(s=>serviceCardHtml(s, c)).join('')}</div>` : ''}
    ${currentCard}
    ${infoCard}
    ${histCard}
    ${incomeCard}
    ${aiCard}
  `;
  document.getElementById('detailModalOverlay').classList.add('show');
  detailBody.querySelectorAll('[data-print-service]').forEach(b=>{
    b.addEventListener('click', ()=> quickPrintService(id, b.dataset.printService));
  });
  const moreBtnA = detailBody.querySelector('.pf-more'), rest = detailBody.querySelector('.pf-rest');
  if(moreBtnA && rest) moreBtnA.addEventListener('click', ()=>{ const o = rest.style.display==='none'; rest.style.display = o?'flex':'none'; moreBtnA.querySelector('span').textContent = __T(o?'Less':'More'); });
  const infoToggle = detailBody.querySelector('.pf-toggle');
  if(infoToggle){ let open = false; infoToggle.addEventListener('click', ()=>{ open = !open; detailBody.querySelectorAll('.pf-extra').forEach(r=> r.style.display = open?'':'none'); infoToggle.textContent = __T(open?'Less':'More'); }); }
  const histRow = detailBody.querySelector('.pf-head-row'), histBody = document.getElementById('detailHistory');
  if(histRow) histRow.addEventListener('click', ()=>{ const o = histBody.style.display==='none'; histBody.style.display = o?'':'none'; histRow.querySelector('.pf-link').textContent = __T(o?'Hide':'Show'); });
  detailBody.querySelectorAll('[data-copy-phone]').forEach(b=> b.addEventListener('click', e=>{
    e.stopPropagation(); copyTextToClipboard(b.dataset.copyPhone, __T('Phone number copied'));
  }));
  detailBody.querySelectorAll('[data-copy-name]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      copyCustomerNameToClipboard(btn.getAttribute('data-copy-name'), btn);
    });
  });
  const btnToPostpaid = document.getElementById('btnChangeToPostpaid');
  if(btnToPostpaid) btnToPostpaid.addEventListener('click', ()=> openChangeSubModal(id, 'to_postpaid'));
  const btnChangePlan = document.getElementById('btnChangePlan');
  if(btnChangePlan) btnChangePlan.addEventListener('click', ()=> openChangeSubModal(id, 'plan_change'));
  const btnRecharge = document.getElementById('btnRecharge');
  if(btnRecharge) btnRecharge.addEventListener('click', ()=> openPrepaidAssignModal(id, 'recharge'));
  const btnChangePrepaidPlan = document.getElementById('btnChangePrepaidPlan');
  if(btnChangePrepaidPlan) btnChangePrepaidPlan.addEventListener('click', ()=> openPrepaidAssignModal(id, 'prepaid_change'));
  const btnExtension = document.getElementById('btnExtension');
  if(btnExtension) btnExtension.addEventListener('click', ()=> openPrepaidAssignModal(id, 'extension'));
  const btnToPrepaid = document.getElementById('btnChangeToPrepaid');
  if(btnToPrepaid) btnToPrepaid.addEventListener('click', ()=> openPrepaidAssignModal(id, 'to_prepaid'));
  const btnCancelSub = document.getElementById('btnCancelSub');
  if(btnCancelSub) btnCancelSub.addEventListener('click', ()=> openCancelSubModal(id));
  const btnStartNew = document.getElementById('btnStartNewSub');
  if(btnStartNew) btnStartNew.addEventListener('click', ()=>{ closeAllModals(); openOrderModal(null, id); });
  const btnUndoCancel = document.getElementById('btnUndoCancel');
  if(btnUndoCancel) btnUndoCancel.addEventListener('click', ()=> undoCancellation(id));
  const btnUndoCancelExact = document.getElementById('btnUndoCancelExact');
  if(btnUndoCancelExact) btnUndoCancelExact.addEventListener('click', ()=>{ const e = cancelUndoFor(id); if(e) runUndo(e); });
  const btnUndoCancelKeep = document.getElementById('btnUndoCancelKeep');
  if(btnUndoCancelKeep) btnUndoCancelKeep.addEventListener('click', ()=> undoCancelKeepDates(id));
  const btnFreezeSim = document.getElementById('btnFreezeSim');
  if(btnFreezeSim) btnFreezeSim.addEventListener('click', ()=> openFreezeSimModal(id));
  const btnUnfreezeSim = document.getElementById('btnUnfreezeSim');
  if(btnUnfreezeSim) btnUnfreezeSim.addEventListener('click', ()=> unfreezeSim(id));
  // the frozen banner on the Current plan card: Copy / Edit / Cancel / Unfreeze / add birthday
  wireFreezeButtons(detailBody, ()=>{ openCustomerDetail(id); if(currentPage==='freeze') renderFreezePage(); });
  const btnReqIdChange = document.getElementById('btnRequestIdChange');
  if(btnReqIdChange) btnReqIdChange.addEventListener('click', ()=> openIdChangeModal(id));
  const btnPrintIdChange = document.getElementById('btnPrintIdChange');
  if(btnPrintIdChange) btnPrintIdChange.addEventListener('click', ()=> printIdChangeForm(id));
  const btnReprintIdChange = document.getElementById('btnReprintIdChange');
  if(btnReprintIdChange) btnReprintIdChange.addEventListener('click', ()=> printIdChangeForm(id));
  detailBody.querySelectorAll('[data-idchange-reprint]').forEach(b=> b.addEventListener('click', e=>{ e.stopPropagation(); printIdChangeForm(id); }));
  detailBody.querySelectorAll('[data-del-plan]').forEach(b=> b.addEventListener('click', e=>{ e.stopPropagation(); deleteHistoryPlan(b.dataset.delPlan); }));
  const btnCompleteIdChange = document.getElementById('btnCompleteIdChange');
  if(btnCompleteIdChange) btnCompleteIdChange.addEventListener('click', ()=>{
    completeIdChangeRequest(id, ()=> openCustomerDetail(id));
  });
  const btnMergeFromProfile = document.getElementById('btnMergeFromProfile');
  if(btnMergeFromProfile) btnMergeFromProfile.addEventListener('click', ()=>{
    const group = getDuplicateGroups().find(g=>g.some(x=>x.id===id));
    if(!group || group.length<2) return;
    const sortedGroup = [...group].sort((a,b)=> new Date(customerJoinDate(b)||0)-new Date(customerJoinDate(a)||0));
    const others = sortedGroup.slice(1);
    const msg = LANG==='zh'
      ? `将「${others.map(c=>c.name).join(', ')}」的所有业务记录合并到「${sortedGroup[0].name}」（最新记录）中，其余重复客户档案将被删除，仅保留一个客户档案，历史套餐可在该客户资料中查看。是否继续？`
      : `This will move all service records from "${others.map(c=>c.name).join(', ')}" into "${sortedGroup[0].name}" (the newest record), then delete the other duplicate profiles — leaving just one customer with everything visible in their Plan History. Continue?`;
    if(!confirm(msg)) return;
    mergeDuplicateGroup(sortedGroup.map(c=>c.id));
    openCustomerDetail(id);
    renderNav();
  });
}
function getService(id){ return DB.services.find(s=>s.id===id); }
function usedDaysFor(s){
  if(!s || !s.activationDate || !isIsoDate(s.activationDate)) return null;
  return Math.max(0, daysBetween(s.activationDate, todayISO()));
}
/* Plain-language framing of where a subscription stands relative to its contract — shared
   by the profile's Active Subscription card and the Customers list table, so the wording is
   always identical wherever it appears. Returns '' if there's no expiry date to judge by. */
function contractStatusTextFor(s, short){
  if(!s || !s.expiryDate) return '';
  const remaining = daysBetween(todayISO(), s.expiryDate);
  const isPostpaid = s.type==='postpaid';
  if(short){
    // compact form for a table column — same three states, fewer words
    if(remaining < 0) return isPostpaid
      ? (LANG==='zh' ? `已超合约 ${Math.abs(remaining)} 天` : `Over contract ${Math.abs(remaining)}d`)
      : (LANG==='zh' ? `已到期 ${Math.abs(remaining)} 天` : `Expired ${Math.abs(remaining)}d ago`);
    if(remaining <= 7) return LANG==='zh' ? `剩 ${remaining} 天（即将到期）` : `${remaining}d left (soon)`;
    return LANG==='zh' ? `合约内，剩 ${remaining} 天` : `${remaining}d left, in contract`;
  }
  // postpaid service doesn't just stop when the contract term ends — the customer keeps
  // their current plan or switches to a new one, so "expired" would be misleading; only
  // prepaid genuinely stops working once its paid-up period is over
  const dd = n=> n===1 ? '1 day' : `${n} days`;
  if(remaining < 0) return isPostpaid
    ? (LANG==='zh' ? `已超过合约期 ${Math.abs(remaining)} 天 — 可保留原套餐或更换新套餐` : `${dd(Math.abs(remaining))} over the contract term — can keep the current plan or switch to a new one`)
    : (LANG==='zh' ? `已超过合约期 ${Math.abs(remaining)} 天（已到期）` : `${dd(Math.abs(remaining))} past contract end — expired`);
  if(remaining === 0) return LANG==='zh' ? '今天到期' : 'Ends today';
  if(remaining <= 7) return LANG==='zh' ? `仍在合约内，剩余 ${remaining} 天（即将到期）` : `${dd(remaining)} remaining, in contract — expiring soon`;
  return LANG==='zh' ? `仍在合约内，剩余 ${remaining} 天` : `${dd(remaining)} remaining, in contract`;
}
/* Progress bar colour: red once a prepaid plan has expired, orange in its last 7 days,
   calm grey for a postpaid past its contract term (it keeps working — not an alarm). */
function progressStateClass(s){
  if(!s || !s.expiryDate) return '';
  const rem = daysBetween(todayISO(), s.expiryDate);
  if(rem < 0) return s.type==='postpaid' ? 'pg-over' : 'pg-expired';
  if(rem <= 7) return 'pg-soon';
  return '';
}
/* Plan-length tag for prepaid plans: 15 days / 1 / 2 / 3 months, or Recharge — a 30-day plan
   bought with the Recharge button, or priced ₩36,000 / ₩36,300 (except SAFARBAYEV BERIK, who is a
   normal 1-month plan). Returns [cssClass, label] or null. Used by the profile, Sheet View and
   the Excel export, so all three always agree. */
/* ---------------- 번호이동 / Number port (was "3-Month Extension") ----------------
   A prepaid customer keeps the phone number and starts a new 1, 2 or 3-month plan, as many
   times as they like, once enough days have passed since the last sign-up or 번호이동 on that
   number: 91 for 스마텔, 94 for the other companies. Monthly recharges in between don't restart
   the count. A plan made with the button is marked in reminderState as 'port:<planId>' (synced);
   older ones are recognised as a second 90-day plan on the same number. */
const PORT_FROM_DAY = 94, PORT_FROM_DAY_SMARTEL = 91;
const PORT_PLAN_DAYS = [30,60,90];
const portFromDay = svc=> formCompanyKey(svc && svc.company)==='smartel' ? PORT_FROM_DAY_SMARTEL : PORT_FROM_DAY;
function portPlans(){ return PREPAID_PLANS.filter(p=> PORT_PLAN_DAYS.includes(p.days)); }
function portStampStore(serviceId){ DB.reminderState = DB.reminderState || {}; DB.reminderState['port:'+serviceId] = '1'; }
const normNum = n=> String(n||'').replace(/[^0-9]/g,'');
function is90(s){ return s && s.type==='prepaid' && Number(s.durationDays)>=85 && Number(s.durationDays)<=95; }
/* the customer's prepaid plans on one phone number, oldest first */
function prepaidPlansOnNumber(customerId, number){
  const cust = getCustomer(customerId), n = normNum(number || (cust && cust.phone));
  return DB.services.filter(x=> x.customerId===customerId && x.type==='prepaid' && x.changeReason!=='merged' &&
    normNum(x.number || (cust && cust.phone))===n)
    .sort((a,b)=> String(a.activationDate||'').localeCompare(String(b.activationDate||'')) || (a.isActive?1:0)-(b.isActive?1:0) || (a.endedSeq||0)-(b.endedSeq||0));
}
/* was plan `s` a monthly recharge of `prev`? changeReason on a plan says what REPLACED it */
function isRechargeOf(s, prev){
  if(isPortPlan(s)) return false;
  const why = prev.changeReason;
  if(why==='recharge') return true;
  if(why==='plan_change' || why==='extension' || why==='upgraded_to_postpaid') return false;
  return (planLengthLabel(s)||[])[0]==='rc';
}
/* {show, eligible, from, fromDay, since, plan} for the customer's current plan */
function extensionInfo(customerId){
  const cur = activeSubscriptionFor(customerId);
  if(!cur || cur.type!=='prepaid' || !isIsoDate(cur.activationDate)) return {show:false};
  const plans = prepaidPlansOnNumber(customerId, cur.number);
  let i = plans.indexOf(cur);
  while(i>0 && isIsoDate(plans[i-1].activationDate) && isRechargeOf(plans[i], plans[i-1])) i--;
  const since = (plans[i]||cur).activationDate, fromDay = portFromDay(cur), from = addDaysISO(since, fromDay);
  return {show:true, eligible: todayISO() >= from, from, fromDay, since, plan:cur};
}
/* was this plan itself started with 번호이동? */
function isPortPlan(s){
  if(DB.reminderState && DB.reminderState['port:'+s.id]) return true;
  return !!is90(s) && prepaidPlansOnNumber(s.customerId, s.number).filter(is90).indexOf(s) > 0;
}
function planLengthLabel(s){
  if(!s || s.type!=='prepaid') return null;
  const d = Number(s.durationDays); let n = null;
  if(d>=85&&d<=95) n=3; else if(d>=55&&d<=65) n=2; else if(d>=28&&d<=35) n=1;
  const zh = LANG==='zh';
  if(!n) return (d>=13&&d<=17) ? ['m0', zh?'15天':'15 days'] : null;
  if(isPortPlan(s)) return ['ext', '번호이동 '+(zh ? n+'个月' : n+(n>1?' months':' month'))];
  // the plan price before discount / card tax (the total can include tax); older records may only have the total
  const pr = Number(s.price)>0 ? Number(s.price) : Number(s.sellingPrice);
  let cn = ''; try{ cn = ((getCustomer(s.customerId)||{}).name||'').toUpperCase(); }catch(e){}
  const rc = n===1 && (/recharge/i.test(s.changeReason||'') || ((pr===36000||pr===36300) && cn.indexOf('SAFARBAYEV BERIK')<0));
  const txt = zh ? n+'个月' : n+(n>1?' months':' month');
  return rc ? ['rc', zh?'充值'+txt:'Recharge '+txt] : ['m'+n, txt];
}
function serviceCardHtml(s, customer){
  const st = computedStatus(s);
  let progressPct = 0;
  if(s.activationDate && s.expiryDate){
    const total = daysBetween(s.activationDate, s.expiryDate) || 1;
    const used = daysBetween(s.activationDate, todayISO());
    progressPct = Math.min(100, Math.max(0, (used/total)*100));
  }
  const usedDays = usedDaysFor(s);
  const contractStatusText = contractStatusTextFor(s, false);
  // "Who this is" — identity + plan basics, grouped in a neutral card since this is
  // reference info, not something that needs a color signal
  const identityCard = `<div class="profile-subcard">
      <div class="profile-subcard-title">${t('detail.planInfo')}</div>
      <div class="kv-grid">
        <div><div class="k">${t('f.number')}</div><div class="v">${s.number||'—'}</div></div>
        <div><div class="k">${t('f.dob')}</div><div class="v">${customer?.dob?fmtDateHuman(customer.dob):'—'}</div></div>
        <div><div class="k">${t('f.plan')}</div><div class="v">${escapeHtml(s.plan||'—')}</div></div>
        <div><div class="k">${t('col.subType')}</div><div class="v">${s.type==='postpaid'?t('opt.postpaidShort'):t('opt.prepaidShort')}</div></div>
        ${customer?.planType?`<div><div class="k">${t('f.planType')}</div><div class="v">${escapeHtml(customer.planType)}</div></div>`:''}
        ${s.company?`<div><div class="k">${t('f.company')}</div><div class="v">${escapeHtml(s.company)}</div></div>`:''}
        ${s.partnerCompany?`<div><div class="k">${t('f.partnerCompany')}</div><div class="v">${escapeHtml(s.partnerCompany)}</div></div>`:''}
        ${s.svcCarrierType?`<div><div class="k">${t('f.svcCarrierType')}</div><div class="v">${escapeHtml(s.svcCarrierType)}</div></div>`:''}
        ${usedDays!==null?`<div><div class="k">${t('f.usedDays')}</div><div class="v">${usedDays} ${LANG==='zh'?'天':'days'}</div></div>`:''}
        ${customer && customer.years!=null?`<div><div class="k">${t('f.years')}</div><div class="v">${stayLeftText(customer)}</div></div>`:''}
      </div>
    </div>`;
  // "What the customer pays" (postpaid only) — deliberately its own card, visually
  // separate from the store's income figures below, since it's a different concept
  // entirely: what the carrier bills the customer, not what the store earns. Display and
  // tracking only — never read by any income/revenue calculation in the app.
  const monthlyPaymentCard = serviceMonthlyPaymentHtml(s);
  // "What the store earns" — kept as its own clearly-labeled card so it's never confused
  // with the customer's own monthly bill above
  const feeSection = serviceFeeSectionHtml(s);
  return `<div class="service-card">
    <div class="service-card-head">
      <div>
        <div style="font-weight:800;">${t('type.'+s.type)} · ${escapeHtml(s.carrier||'—')}</div>
        <div class="muted" style="font-size:12px;margin-top:2px;">${[s.plan?escapeHtml(s.plan):'', s.number?escapeHtml(s.number):'', s.simType==='esim'?'eSIM':t('opt.physical')].filter(Boolean).join(' · ')}</div>
      </div>
      <div style="text-align:right;">
        <span class="pill ${statusPillClass(st)}">${t('status.'+st)}</span>${(()=>{ const l = planLengthLabel(s); return l ? `<span class="plan-tag ${l[0]}">${escapeHtml(l[1])}</span>` : ''; })()}
        ${isServiceCurrentlyFrozen(s) ? `<span class="pill pill-frozen">${uiIcon('freeze')}${t('freeze.frozen')}</span>` : ''}
        <button class="btn btn-sm btn-ghost" data-edit-order="${s.id}" style="margin-left:6px;" title="${LANG==='zh'?'编辑套餐详情（价格、已收款、日期…）':'Edit plan details (price, received, dates…)'}">${t('btn.editRecord')}</button>
        <div style="margin-top:6px;display:flex;gap:6px;justify-content:flex-end;">
          ${(s.type==='prepaid' && s.durationDays===90) ? `<button class="btn btn-sm btn-ghost" data-print-service="${s.id}" style="color:var(--orange);">${pfBtnIcon('print')}${t('btn.print')}</button>` : ''}
        </div>
      </div>
    </div>
    ${s.expiryDate?`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap;">
      <div>
        <div class="muted" style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;">${t('detail.planStarted')}</div>
        <div style="font-size:15px;font-weight:800;">${fmtDateHuman(s.activationDate)}${saleTimeHtml(s)}</div>${saleEnteredHtml(s)}
      </div>
      <div style="flex:1;text-align:center;color:var(--text-soft);font-size:13px;">→</div>
      <div style="text-align:right;">
        <div class="muted" style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;">${t('detail.planEnds')}</div>
        <div style="font-size:15px;font-weight:800;">${fmtDateHuman(s.expiryDate)}</div>
      </div>
    </div>
    <div class="progress-bar" style="margin-top:8px;"><div class="progress-fill ${progressStateClass(s)}" style="width:${progressPct}%"></div></div>
    <div class="muted" style="font-size:11.5px;margin-top:6px;">${contractStatusText}</div>`:''}
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:12px;">
      ${identityCard}
      ${monthlyPaymentCard}
      ${feeSection}
    </div>
  </div>`;
}
/* compact read-only row for a subscription that has been superseded or cancelled */
function historyItemHtml(s){
  const typeLabel = s.type==='postpaid' ? t('opt.postpaidShort') : t('opt.prepaidShort');
  const reasonLabel = t('reason.'+(s.changeReason||'other'));
  return `<div class="service-card" style="opacity:.88;">
    <div class="service-card-head">
      <div>
        <div style="font-weight:800;">${typeLabel} · ${escapeHtml(s.plan||s.carrier||'—')}</div>
        <div class="muted" style="font-size:12px;margin-top:2px;">${escapeHtml(s.carrier||'')} ${s.number?'· '+s.number:''}</div>
      </div>
      <div style="text-align:right;display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap;">
        <span class="pill pill-gray">${reasonLabel}</span>
        ${s.type==='prepaid' ? `<button class="btn btn-sm btn-ghost" data-print-service="${s.id}" title="${t('btn.print')}">${pfBtnIcon('print')}</button>` : ''}
        <button class="btn btn-sm btn-ghost" data-edit-order="${s.id}">${t('btn.editRecord')}</button>
        ${s.isActive ? '' : `<button class="btn btn-sm btn-ghost hist-del" data-del-plan="${s.id}" title="${LANG==='zh'?'删除这条历史':'Delete this plan from the history'}" aria-label="${LANG==='zh'?'删除':'Delete'}">${uiIcon('trash')}</button>`}
      </div>
    </div>
    <div class="muted" style="font-size:12px;margin-top:8px;font-weight:600;">${fmtDateHuman(s.activationDate)}${saleTimeHtml(s)} → ${fmtDateHuman(s.endedAt||s.expiryDate)}</div>${saleEnteredHtml(s)}
    <div class="kv-grid" style="margin-top:10px;">
      <div><div class="k">${t('f.sellingPrice')}</div><div class="v">${fmtWon(s.sellingPrice||s.monthlyFee)}</div></div>
      <div><div class="k">${t('f.cancelReason')}</div><div class="v">${reasonLabel}</div></div>
    </div>
  </div>`;
}
/* Same visual language as historyItemHtml above, for the one non-service event type that
   also belongs in this timeline: a completed ID change. */
function idChangeHistoryItemHtml(req){
  return `<div class="service-card" style="opacity:.88;">
    <div class="service-card-head">
      <div>
        <div style="font-weight:800;" class="ic-title">${uiIcon('doc')}${t('rem.idChange.completedTitle')}</div>
        <div class="muted" style="font-size:12px;margin-top:2px;">${t('rem.idChange.handledBy')} ${escapeHtml(req.handledBy||'—')}</div>
      </div>
      <div style="text-align:right;">
        <span class="pill pill-gray">${t('status.completed')}</span>
        <div class="pf-head-btns"><button class="btn btn-sm btn-ghost" data-idchange-reprint="1" title="${LANG==='zh'?'再次打印信息变更申请表':'Print the information change form again'}">${pfBtnIcon('print')}${LANG==='zh'?'重新打印':'Reprint'}</button></div>
      </div>
    </div>
    <div class="muted" style="font-size:12px;margin-top:8px;font-weight:600;">${t('rem.idChange.completedOn')} ${fmtDateHuman(req.completedDate||req.requestedDate)}</div>
    ${req.newIdNumber ? `<div class="muted" style="font-size:12px;margin-top:4px;">${req.previousIdNumber ? `${escapeHtml(req.previousIdNumber)} → ` : ''}<b>${escapeHtml(req.newIdNumber)}</b></div>` : ''}
  </div>`;
}

/* ---------------- ORDER / SERVICE modal ---------------- */
let editingOrderId = null;
let orderModalOpening = false;
/* Sets a <select> to a stored value even when that value isn't one of the current options
   (old/imported data). Without this the browser silently selects nothing, and the next save
   writes a blank or a default over the customer's real value. */
function setSelectPreserving(el, value){
  if(!el) return;
  [...el.options].filter(o=>o.dataset.legacy==='1').forEach(o=>o.remove()); // from a previous opening
  const v = value==null ? '' : String(value);
  if(v && ![...el.options].some(o=>o.value===v)){
    const o = document.createElement('option'); o.value = v; o.textContent = v; o.dataset.legacy = '1';
    el.appendChild(o);
  }
  el.value = v;
}
function openOrderModal(service, presetCustomerId){
  editingOrderId = service ? service.id : null;
  document.getElementById('orderModalTitle').textContent = service ? t('modal.editOrder') : t('modal.newOrder');
  populateStaticSelects();
  const custSel = document.getElementById('o_customer');
  // starts blank (instead of silently pre-picking the first customer in the list) so a new
  // order can't be saved onto the wrong person by accident — saving blank is already blocked
  custSel.innerHTML = `<option value="">${LANG==='zh'?'— 请选择客户 —':'— Choose customer —'}</option>` + DB.customers.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}${c.phone?' · '+escapeHtml(c.phone):''}</option>`).join('');
  custSel.value = service ? service.customerId : (presetCustomerId || '');
  document.getElementById('o_type').value = service?.type || 'prepaid';
  document.getElementById('o_plan').value = service?.plan || '';
  document.getElementById('o_number').value = service?.number || '';
  document.getElementById('o_simType').value = service?.simType || 'physical';
  document.getElementById('o_activationDate').value = service?.activationDate || todayISO();
  delete document.getElementById('o_saleTime').dataset.typed;
  updateOrderTimeField();
  document.getElementById('o_durationDays').value = service?.durationDays ?? '';
  document.getElementById('o_expiryDate').value = service?.expiryDate || '';
  document.getElementById('o_status').value = service?.status || 'active';
  document.getElementById('o_monthlyFee').value = service?.monthlyFee ?? '';
  document.getElementById('o_discount').value = service?.discount ?? '';
  document.getElementById('o_firstMonthPayment').value = service?.firstMonthPayment ?? '';
  document.getElementById('o_activationFee').value = service?.activationFee ?? '';
  document.getElementById('o_simFee').value = service?.simFee ?? '';
  document.getElementById('o_sellingPrice').value = service?.sellingPrice ?? '';
  document.getElementById('o_cost').value = service?.cost ?? '';
  document.getElementById('o_received').value = service?.received ?? '';
  setSelectPreserving(document.getElementById('o_paymentMethod'), service?.paymentMethod || '');
  document.getElementById('o_commission').value = service?.commission ?? '';
  document.getElementById('o_notes').value = service?.notes || '';
  document.getElementById('o_expectedProfit').value = service?.expectedProfit ?? '';
  document.getElementById('o_actualProfit').value = service?.actualProfit ?? '';
  document.getElementById('o_usimFee').value = service?.usimFee ?? '';
  document.getElementById('o_discountPerMonth').value = service?.discountPerMonth ?? '';
  document.getElementById('o_discountMonths').value = service?.discountMonths ?? '';
  // populate the company/partner/carrier dropdowns' options BEFORE assigning their value,
  // otherwise setting .value on a still-empty <select> silently does nothing
  populatePostpaidOptionSelects('o_');
  // (Company itself is filled in by updateOrderTypeUI below: its choices depend on the type)
  setSelectPreserving(document.getElementById('o_partnerCompany'), service?.partnerCompany || '');
  // "Carrier" and "Carrier Type" were merged into a single tile-radio field, used for both
  // prepaid and postpaid — matching the same 6-option set used everywhere else in the app
  renderTileRadioGroup('o_carrierType_group', POSTPAID_CARRIER_TYPES, service?.svcCarrierType || service?.carrier || '');
  // postpaid contract-length quick picker — guess the closest real option from existing duration
  const rawDays = service?.durationDays || POSTPAID_CONTRACT_DAYS[0];
  const guessedDays = POSTPAID_CONTRACT_DAYS.reduce((best,v)=> Math.abs(v-rawDays)<Math.abs(best-rawDays)?v:best, POSTPAID_CONTRACT_DAYS[0]);
  document.getElementById('o_planDuration').value = String(guessedDays);
  // While the modal is being filled in, updateOrderTypeUI() must NOT push the picker's
  // rounded 245/365 value into Duration — that silently rewrote the contract length and
  // erased frozen days on any postpaid that was opened here and saved.
  orderModalOpening = !!service;
  // "used days" is informational only — computed from activation date, not stored
  if(service && service.type==='postpaid' && service.activationDate){
    document.getElementById('o_usedDaysField').style.display = '';
    document.getElementById('o_usedDaysDisplay').value = Math.max(0, daysBetween(service.activationDate, todayISO()));
  } else {
    document.getElementById('o_usedDaysField').style.display = 'none';
  }
  updateOrderTypeUI();
  orderModalOpening = false;
  document.getElementById('orderModalOverlay').classList.add('show');
}
document.getElementById('o_type').addEventListener('change', updateOrderTypeUI);
document.getElementById('o_customer').addEventListener('change', fillOrderCompany);
/* Company in the Edit / Add service window: shown for prepaid too, and always starts as the
   company saved on this plan — or, for a new one, the company the customer had before */
function fillOrderCompany(){
  const type = document.getElementById('o_type').value, el = document.getElementById('o_company');
  const svc = editingOrderId ? getService(editingOrderId) : null;
  const list = type==='prepaid' ? PREPAID_COMPANIES : POSTPAID_COMPANIES;
  el.innerHTML = '<option value=""></option>' + list.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
  setSelectPreserving(el, svc && svc.type===type ? (svc.company||'') : companyBefore(document.getElementById('o_customer').value, type));
}
document.getElementById('o_planDuration').addEventListener('change', applyPlanDurationToDays);
function updateOrderTypeUI(){
  const type = document.getElementById('o_type').value;
  const isPostpaid = type === 'postpaid';
  const isPrepaid = type === 'prepaid';
  document.getElementById('o_saleTimeField').style.display = (isPostpaid || isPrepaid) ? '' : 'none';
  document.getElementById('o_planDurationField').style.display = isPostpaid ? '' : 'none';
  document.getElementById('o_companyField').style.display = (isPostpaid || isPrepaid) ? '' : 'none';
  fillOrderCompany();
  document.getElementById('o_partnerCompanyField').style.display = isPostpaid ? '' : 'none';
  if(isPostpaid){ populatePostpaidOptionSelects('o_'); if(!orderModalOpening) applyPlanDurationToDays(); }

  // prepaid is a flat one-time payment (just a price); postpaid now tracks expected/actual
  // profit + discount instead of the old cost/received/commission model — only "other"
  // transactional types (porting/transfer/topup/cancel) still use the full generic fee grid
  const fullFeeFields = ['o_monthlyFeeField','o_discountField','o_firstMonthPaymentField','o_activationFeeField','o_simFeeField','o_costField','o_receivedField','o_paymentMethodField','o_commissionField'];
  const showFullFees = !isPrepaid && !isPostpaid;
  fullFeeFields.forEach(id=> document.getElementById(id).style.display = showFullFees ? '' : 'none');
  document.getElementById('o_feeInfoTitle').style.display = showFullFees ? '' : 'none';
  document.getElementById('o_paymentHr').style.display = showFullFees ? '' : 'none';
  document.getElementById('o_paymentInfoTitle').style.display = (showFullFees || isPrepaid) ? '' : 'none';
  document.getElementById('o_sellingPriceField').style.display = (showFullFees || isPrepaid) ? '' : 'none';
  document.getElementById('o_sellingPriceLabel').textContent = isPrepaid ? t('f.price') : t('f.sellingPrice');
  document.getElementById('o_expectedProfitField').style.display = isPostpaid ? '' : 'none';
  document.getElementById('o_actualProfitField').style.display = isPostpaid ? '' : 'none';
  document.getElementById('o_usimFeeField').style.display = isPostpaid ? '' : 'none';
  document.getElementById('o_discountPerMonthField').style.display = isPostpaid ? '' : 'none';
  document.getElementById('o_discountMonthsField').style.display = isPostpaid ? '' : 'none';
}
/* Time next to the date in Edit: shows the saved time while the date is the day it belongs to.
   Moving the date to another day empties it (that day's time isn't known) unless it was typed. */
function updateOrderTimeField(){
  const inp = document.getElementById('o_saleTime'), hint = document.getElementById('o_saleTimeHint');
  const svc = editingOrderId ? getService(editingOrderId) : null;
  const asShown = svc ? {id: svc.id, activationDate: document.getElementById('o_activationDate').value} : null;
  if(!inp.dataset.typed) inp.value = asShown ? saleTimeOf(asShown) : '';
  hint.textContent = !svc ? (LANG==='zh' ? '不填则自动记录现在的时间' : 'Leave empty to save the time now')
    : inp.value ? '' : saleEnteredText(asShown);
}
document.getElementById('o_saleTime').addEventListener('input', e=>{ e.target.dataset.typed = '1'; updateOrderTimeField(); });
['input','change'].forEach(ev=> document.getElementById('o_activationDate').addEventListener(ev, updateOrderTimeField));
/* the time to save: undefined = leave what is saved (or "now" for a new record) */
function orderTimeFromForm(){
  const inp = document.getElementById('o_saleTime'), day = document.getElementById('o_activationDate').value;
  if(!inp.dataset.typed) return undefined;
  if(!inp.value) return editingOrderId ? '' : undefined;
  return isIsoDate(day) ? day+'T'+inp.value.slice(0,5) : undefined;
}
function applyPlanDurationToDays(){
  const days = Number(document.getElementById('o_planDuration').value) || POSTPAID_CONTRACT_DAYS[0];
  document.getElementById('o_durationDays').value = days;
  autoCalcExpiry();
}
document.getElementById('o_durationDays').addEventListener('input', autoCalcExpiry);
document.getElementById('o_activationDate').addEventListener('input', autoCalcExpiry);
function autoCalcExpiry(){
  const start = document.getElementById('o_activationDate').value;
  const dur = Number(document.getElementById('o_durationDays').value);
  if(start && dur){
    const d = new Date(start); d.setDate(d.getDate()+dur);
    document.getElementById('o_expiryDate').value = d.toISOString().slice(0,10);
  }
}
function saveOrderFromForm(){
  const customerId = document.getElementById('o_customer').value;
  if(!customerId){ toast(LANG==='zh'?'请选择客户':'Please select a customer'); return; }
  const type = document.getElementById('o_type').value;
  const sellingPrice = Number(document.getElementById('o_sellingPrice').value)||0;
  const data = {
    customerId,
    type,
    carrier:document.getElementById('o_carrierType_group').dataset.selected || '',
    plan:document.getElementById('o_plan').value.trim(),
    number:document.getElementById('o_number').value.trim(),
    simType:document.getElementById('o_simType').value,
    activationDate:document.getElementById('o_activationDate').value,
    durationDays:Number(document.getElementById('o_durationDays').value)||0,
    expiryDate:document.getElementById('o_expiryDate').value,
    status:document.getElementById('o_status').value,
    monthlyFee:Number(document.getElementById('o_monthlyFee').value)||0,
    discount:Number(document.getElementById('o_discount').value)||0,
    firstMonthPayment:Number(document.getElementById('o_firstMonthPayment').value)||0,
    activationFee:Number(document.getElementById('o_activationFee').value)||0,
    simFee:Number(document.getElementById('o_simFee').value)||0,
    // prepaid is paid in full at signup — there's no partial-payment concept, so "received"
    // always matches the price rather than being entered separately
    sellingPrice, cost:Number(document.getElementById('o_cost').value)||0,
    received: type==='prepaid' ? sellingPrice : Number(document.getElementById('o_received').value)||0,
    paymentMethod:document.getElementById('o_paymentMethod').value,
    commission:Number(document.getElementById('o_commission').value)||0,
    notes:document.getElementById('o_notes').value.trim(),
    company: isSubscriptionType(type) ? document.getElementById('o_company').value : '',
    partnerCompany: type==='postpaid' ? document.getElementById('o_partnerCompany').value : '',
    svcCarrierType: document.getElementById('o_carrierType_group').dataset.selected || '',
    expectedProfit: type==='postpaid' ? Number(document.getElementById('o_expectedProfit').value)||0 : 0,
    actualProfit: type==='postpaid' ? Number(document.getElementById('o_actualProfit').value)||0 : 0,
    usimFee: type==='postpaid' ? Number(document.getElementById('o_usimFee').value)||0 : 0,
    discountPerMonth: type==='postpaid' ? Number(document.getElementById('o_discountPerMonth').value)||0 : 0,
    discountMonths: type==='postpaid' ? Number(document.getElementById('o_discountMonths').value)||0 : 0,
  };
  const at = orderTimeFromForm();
  if(editingOrderId){
    if(at!==undefined && isSubscriptionType(type)) saleStampStore(editingOrderId, at);
    // editing an existing record just corrects its details — it doesn't change which
    // subscription is active, so this never touches the isActive/history mechanism
    Object.assign(getService(editingOrderId), data);
  } else if(isSubscriptionType(data.type)){
    // creating a NEW prepaid/postpaid record always goes through setActiveSubscription,
    // so it's structurally impossible to end up with two active subscriptions for the
    // same customer, no matter which screen/button was used to get here (requirement #7)
    const prevActive = activeSubscriptionFor(customerId);
    let reason = 'new';
    if(prevActive){
      reason = (prevActive.type==='prepaid' && data.type==='postpaid') ? 'upgraded_to_postpaid' : 'plan_change';
    }
    setActiveSubscription(customerId, {...data, _at: at}, reason);
  } else {
    // porting / transfer / topup / cancel-log entries are just transactional records,
    // not competing subscriptions, so they're simply appended as before
    data.id = uid('s');
    data.isActive = false;
    DB.services.push(data);
  }
  saveDB(DB);
  closeAllModals();
  toast(t('toast.orderSaved'));
  if(detailCustomerId){ openCustomerDetail(detailCustomerId); }
  renderPage(currentPage);
  renderNav();
}

/* ---------------- CHANGE SUBSCRIPTION (Change to Postpaid / Change Plan) ---------------- */
let changeSubCustomerId = null;
let changeSubMode = null; // 'to_postpaid' | 'plan_change'
function planLabel(svc){
  if(!svc) return '';
  const typeLabel = svc.type==='postpaid' ? t('opt.postpaidShort') : t('opt.prepaidShort');
  return `${typeLabel}${svc.plan?' · '+escapeHtml(svc.plan):''}${svc.carrier?' · '+escapeHtml(svc.carrier):''}`;
}
/* Freeze SIM (postpaid only) — pauses the contract clock for a chosen stretch of time.
   The "contract" here is the MINIMUM usage period (245/365 days): the plan carries on after it.
   A freeze that starts inside that period pauses it, so its end date moves back by exactly the
   frozen days. A freeze that starts after it (the minimum period is already done) is allowed
   too, but moves nothing. Each freeze remembers what it added (f.added). Max
   MAX_FREEZE_DAYS (60) per contract, all its freezes together.
   Counting (Dec 2026): From = first frozen day, To = the day the SIM works again, so
   Dec 20 → Feb 18 = 60 days, like a calendar counts. Those freezes are saved with excl:true;
   older ones (no excl) counted the To day as frozen too, and keep their old count
   (freezeLastDay / freezeDays in js/02-plans.js handle both).
   The Freeze SIM page, the profile and Sheet View all use the functions below. */

/* "60 days (≈ 2 months)" — months counted as 30 days, the way the shop counts them */
function freezeLenText(days){
  const zh = LANG==='zh', m = Math.floor(days/30), d = days%30;
  if(zh) return `${days} 天` + (m ? `（约 ${m} 个月${d ? ` ${d} 天` : ''}）` : '');
  return `${days} day${days===1?'':'s'}` + (m ? ` (≈ ${m} month${m>1?'s':''}${d ? ` ${d} day${d>1?'s':''}` : ''})` : '');
}
/* the freeze on this plan, by its id (or start date for old freezes saved without an id) */
function findFreeze(svc, key){ return ((svc && svc.freezes) || []).find(f=> (f.id && f.id===key) || f.startDate===key) || null; }
function freezeKey(f){ return f.id || f.startDate; }
/* Checks a planned freeze against every rule. `except` = the freeze being edited (left out of the
   checks, and its days taken back off the end date first). Returns {ok, error?, days, used, left, newExpiry?}. */
function checkFreeze(svc, start, end, except){
  const zh = LANG==='zh';
  const bad = (z, e, extra)=> Object.assign({ok:false, error: zh ? z : e}, extra||{});
  if(!svc || svc.type!=='postpaid' || !svc.isActive) return bad('只有生效中的后付卡套餐可以暂停', 'Only a customer with an active postpaid plan can be frozen');
  if(!isIsoDate(start) || !isIsoDate(end)) return bad('请选择开始和结束日期', 'Choose the From and To dates');
  if(end <= start) return bad('结束日期要晚于开始日期', 'The To date must be after the From date');
  const days = daysBetween(start, end);
  const used = totalFrozenDaysUsed(svc, except), left = Math.max(0, MAX_FREEZE_DAYS - used);
  const info = {days, used, left};
  const baseExpiry = isIsoDate(svc.expiryDate) ? (except ? addDaysISO(svc.expiryDate, -freezeAdded(except)) : svc.expiryDate) : '';
  if(isIsoDate(svc.activationDate) && start < svc.activationDate)
    return bad(`开始日期早于合约开始日（${fmtDateHuman(svc.activationDate)}）`, `Starts before the contract began (${fmtDateHuman(svc.activationDate)})`, info);
  // starts inside the minimum period → it pauses it (end moves back); after it → nothing to move
  info.extends = !!baseExpiry && start < baseExpiry;
  info.added = info.extends ? days : 0;
  info.baseExpiry = baseExpiry;
  const last = addDaysISO(end, -1);
  const clash = (svc.freezes||[]).find(f=> f!==except && !(last < f.startDate || start > freezeLastDay(f)));
  if(clash) return bad(`与已有的暂停重叠（${fmtDateHuman(clash.startDate)} → ${fmtDateHuman(clash.endDate)}）`, `Overlaps another freeze (${fmtDateHuman(clash.startDate)} → ${fmtDateHuman(clash.endDate)})`, info);
  if(days > left){
    if(used) return bad(`超过 ${MAX_FREEZE_DAYS} 天上限：本合约已暂停 ${used} 天，最多还能暂停 ${left} 天`, `Over the ${MAX_FREEZE_DAYS}-day limit: this contract already has ${used} frozen days, only ${left} left`, info);
    return bad(`超过 ${MAX_FREEZE_DAYS} 天，不能暂停`, `Over ${MAX_FREEZE_DAYS} days — can't freeze`, info);
  }
  return Object.assign({ok:true, newExpiry: baseExpiry ? addDaysISO(baseExpiry, info.added) : ''}, info);
}
/* days this freeze added to the contract end (older freezes: all their frozen days) */
function freezeAdded(f){ return (f && f.added!=null) ? (Number(f.added)||0) : freezeDays(f); }
/* Birthday typed in a freeze form when the profile has none: 050227, 2005-02-27, 20050227,
   or an ARC number (050227-7200083, whose 7th digit gives the century). '' if not a real date. */
function freezeParseDob(v){
  const s = String(v||'').trim(); if(!s) return '';
  const iso = /^\d{6}-?\d{1,7}$/.test(s) ? birthFromArc(s) : parseDobFlexible(s);
  if(!isIsoDate(iso)) return '';
  const day = iso.slice(0,10), d = new Date(day+'T00:00:00Z');
  if(isNaN(d.getTime()) || d.toISOString().slice(0,10)!==day) return '';
  const a = calcAge(day); return (a===null || a<0 || a>100) ? '' : day;
}
/* the little line under a birthday box: "→ Feb 27, 2005 · 21 yrs" or what's wrong */
function freezeDobHint(raw){
  const zh = LANG==='zh', iso = freezeParseDob(raw);
  if(iso) return {iso, ok:true, html:`<span style="color:var(--green);">→ ${fmtDateHuman(iso)} · ${calcAge(iso)} ${zh?'岁':'yrs'}</span>`};
  // empty is fine: the birthday is optional (the freeze can be saved; add it later from the list)
  if(!String(raw||'').trim()) return {iso:'', ok:true, html:`<span class="muted">${zh?'可不填 — 复制文字需要生日，以后也可以在列表里补上':'Optional — the copy text needs it; you can also add it later from the list'}</span>`};
  return {iso:'', ok:false, html:`<span style="color:var(--red);">${zh?'请输入6位数字 YYMMDD，例如 050227（或留空）':'Type 6 digits YYMMDD, e.g. 050227 (or leave it empty)'}</span>`};
}
/* Saves a new freeze (after checking it). Returns the checkFreeze result plus {freeze, svc}.
   opts.dob: a birthday to save to the profile when it has none (typed in the freeze form). */
function applyFreeze(customerId, start, end, opts){
  const svc = activeSubscriptionFor(customerId);
  const chk = checkFreeze(svc, start, end);
  if(!chk.ok) return chk;
  const snap = undoSnapshot([customerId]);
  const cust = getCustomer(customerId);
  if(cust && opts && isIsoDate(opts.dob) && !isIsoDate(cust.dob)) cust.dob = opts.dob; // undo also takes it back off
  // carrierDone: false until the carrier confirms the freeze is done (staff press "Finished")
  const freeze = {id: uid('fz'), startDate: start, endDate: end, excl: true, added: chk.added, carrierDone: false, createdAt: todayISO()};
  svc.freezes = (svc.freezes||[]).concat([freeze]);
  // frozen days inside the minimum period don't count → end date and length both move back
  if(isIsoDate(svc.expiryDate)) svc.expiryDate = addDaysISO(svc.expiryDate, chk.added);
  svc.durationDays = (Number(svc.durationDays)||0) + chk.added;
  saveDB(DB);
  offerUndo((LANG==='zh' ? '已暂停 — ' : 'SIM frozen — ') + ((cust||{}).name||''), snap);
  return Object.assign({freeze, svc}, chk);
}
/* Changes a freeze's dates: the end date moves by the difference in frozen days. */
function editFreeze(svc, freeze, start, end){
  const chk = checkFreeze(svc, start, end, freeze);
  if(!chk.ok) return chk;
  const snap = undoSnapshot([svc.customerId]);
  const diff = chk.added - freezeAdded(freeze);
  if(freeze.startDate!==start || freeze.endDate!==end) freeze.carrierDone = false; // new dates → send to the carrier again
  freeze.startDate = start; freeze.endDate = end; freeze.excl = true; freeze.added = chk.added;
  if(isIsoDate(svc.expiryDate)) svc.expiryDate = addDaysISO(svc.expiryDate, diff);
  svc.durationDays = Math.max(0, (Number(svc.durationDays)||0) + diff);
  saveDB(DB);
  offerUndo((LANG==='zh' ? '已修改暂停 — ' : 'Freeze changed — ') + ((getCustomer(svc.customerId)||{}).name||''), snap);
  return Object.assign({freeze, svc}, chk);
}
/* Ends a freeze early (or cancels one that hasn't started): only the days actually frozen stay
   added to the contract, so the end date moves forward again by the unused days. */
function endFreezeEarly(svc, freeze){
  if(!svc || !freeze) return false;
  const today = todayISO();
  if(today > freezeLastDay(freeze)) return false; // already over — nothing to change
  const oldAdded = freezeAdded(freeze);
  const base = isIsoDate(svc.expiryDate) ? addDaysISO(svc.expiryDate, -oldAdded) : '';
  let shrinkBy;
  if(today <= freeze.startDate){
    // not started yet (or starts today) → remove it completely
    svc.freezes = (svc.freezes||[]).filter(f=> f!==freeze);
    shrinkBy = oldAdded;
  } else {
    // frozen up to yesterday, working again from today; only days inside the minimum period stay added
    freeze.endDate = freeze.excl ? today : addDaysISO(today, -1);
    const newAdded = (base && freeze.startDate < base) ? freezeDays(freeze) : 0;
    freeze.added = newAdded;
    shrinkBy = oldAdded - newAdded;
  }
  if(isIsoDate(svc.expiryDate)) svc.expiryDate = addDaysISO(svc.expiryDate, -shrinkBy);
  svc.durationDays = Math.max(0, (Number(svc.durationDays)||0) - shrinkBy);
  return true;
}
/* 01079802226 / 050227 / 일시정지: 20270101-20270131 — phone / birthday (YYMMDD) / freeze dates */
function freezeCopyText(c, f){
  const phone = String((c && c.phone) || '').replace(/\D/g,'');
  const dob = c && isIsoDate(c.dob) ? c.dob.slice(2,4)+c.dob.slice(5,7)+c.dob.slice(8,10) : '';
  const ymd = d=> String(d||'').slice(0,10).replace(/-/g,'');
  return `${phone} / ${dob} / 일시정지: ${ymd(f.startDate)}-${ymd(f.endDate)}`;
}
/* the plan's freeze that is on now, or else the next one coming up */
function activeOrNextFreeze(svc){
  const today = todayISO();
  const list = ((svc && svc.freezes) || []).filter(f=> isIsoDate(f.startDate) && freezeLastDay(f) >= today)
    .sort((a,b)=> a.startDate.localeCompare(b.startDate));
  return list[0] || null;
}

/* ---- "type the customer's name to confirm" (cancel / unfreeze) ---- */
function normName(s){ return String(s||'').toUpperCase().replace(/\s+/g,''); }
function confirmByName(customer, opts, onOk){
  const zh = LANG==='zh';
  let ov = document.getElementById('nameConfirmOverlay');
  if(!ov){ ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'nameConfirmOverlay'; document.body.appendChild(ov); }
  const name = (customer && customer.name) || '';
  ov.innerHTML = `<div class="modal" style="max-width:460px;">
    <div class="modal-head"><div class="modal-title">${escapeHtml(opts.title)}</div><button class="modal-close" data-nc-close>✕</button></div>
    <div class="modal-body">
      <div class="section-desc" style="margin-bottom:12px;">${opts.messageHtml}</div>
      <label style="display:block;font-size:13px;font-weight:600;margin-bottom:6px;">${zh?'请输入客户姓名确认':'Type the customer\'s name to confirm'}: <b>${escapeHtml(name)}</b></label>
      <input id="ncInput" class="fz-search" style="margin-top:0;" autocomplete="off" placeholder="${escapeHtml(name)}">
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-nc-close>${zh?'返回':'Back'}</button><button class="btn btn-danger" id="ncOk" disabled>${escapeHtml(opts.button)}</button></div>
  </div>`;
  const inp = ov.querySelector('#ncInput'), ok = ov.querySelector('#ncOk');
  const close = ()=> ov.classList.remove('show');
  const matches = ()=> !!name && normName(inp.value)===normName(name);
  inp.addEventListener('input', ()=>{ ok.disabled = !matches(); });
  inp.addEventListener('keydown', e=>{ if(e.key==='Enter' && matches()){ close(); onOk(); } if(e.key==='Escape') close(); });
  ok.addEventListener('click', ()=>{ if(!matches()) return; close(); onOk(); });
  ov.querySelectorAll('[data-nc-close]').forEach(b=> b.addEventListener('click', close));
  ov.onclick = e=>{ if(e.target===ov) close(); };
  ov.classList.add('show');
  setTimeout(()=> inp.focus(), 30);
}
/* Cancel (not started) or unfreeze (on now) — after typing the name. after() redraws the caller. */
function cancelOrUnfreeze(svc, freeze, after){
  if(!svc || !freeze) return;
  const zh = LANG==='zh', c = getCustomer(svc.customerId) || {};
  const started = freeze.startDate <= todayISO();
  const range = `${fmtDateHuman(freeze.startDate)} → ${fmtDateHuman(freeze.endDate)}`;
  confirmByName(c, {
    title: started ? (zh?'解除暂停':'Unfreeze SIM') : (zh?'取消暂停':'Cancel freeze'),
    messageHtml: started
      ? (zh ? `${escapeHtml(c.name)} 的 SIM 将从今天起恢复使用（${range}）。合约到期日按未使用的天数提前。` : `${escapeHtml(c.name)}'s SIM works again from today (${range}). The contract end moves forward by the unused days.`)
      : (zh ? `取消 ${escapeHtml(c.name)} 的暂停（${range}），合约到期日改回原来的日期。` : `Cancel ${escapeHtml(c.name)}'s freeze (${range}). The contract end goes back to what it was.`),
    button: started ? (zh?'解除暂停':'Unfreeze') : (zh?'取消暂停':'Cancel freeze'),
  }, ()=>{
    const snap = undoSnapshot([svc.customerId]);
    if(endFreezeEarly(svc, freeze)){
      saveDB(DB);
      offerUndo((started ? (zh?'已解除暂停 — ':'Unfrozen — ') : (zh?'已取消暂停 — ':'Freeze cancelled — ')) + (c.name||''), snap);
      toast(started ? t('toast.unfreezeSaved') : (zh?'已取消暂停':'Freeze cancelled'));
    }
    if(after) after();
    renderNav();
  });
}
/* Cancel a freeze completely — also one that's already on (e.g. the carrier said no): it's
   removed as if it never happened and the contract end goes back to what it was. */
function cancelFreezeEntirely(svc, freeze, after){
  if(!svc || !freeze) return;
  const zh = LANG==='zh', c = getCustomer(svc.customerId) || {};
  const range = `${fmtDateHuman(freeze.startDate)} → ${fmtDateHuman(freeze.endDate)}`;
  const back = isIsoDate(svc.expiryDate) ? addDaysISO(svc.expiryDate, -freezeAdded(freeze)) : '';
  confirmByName(c, {
    title: zh ? '取消暂停' : 'Cancel freeze',
    messageHtml: zh ? `完全删除 ${escapeHtml(c.name)} 的暂停（${range}），就像没有暂停过一样。${back?`合约到期日改回 ${fmtDateHuman(back)}。`:''}`
                    : `Remove ${escapeHtml(c.name)}'s freeze (${range}) completely, as if it never happened.${back?` The contract end goes back to ${fmtDateHuman(back)}.`:''}`,
    button: zh ? '取消暂停' : 'Cancel freeze',
  }, ()=>{
    const snap = undoSnapshot([svc.customerId]);
    const add = freezeAdded(freeze);
    svc.freezes = (svc.freezes||[]).filter(f=> f!==freeze);
    if(isIsoDate(svc.expiryDate)) svc.expiryDate = addDaysISO(svc.expiryDate, -add);
    svc.durationDays = Math.max(0, (Number(svc.durationDays)||0) - add);
    saveDB(DB);
    offerUndo((zh?'已取消暂停 — ':'Freeze cancelled — ') + (c.name||''), snap);
    toast(zh?'已取消暂停':'Freeze cancelled');
    if(after) after();
    renderNav();
  });
}
/* ---- edit a freeze's dates (pop-up) ---- */
function openFreezeEditModal(svcId, key, after){
  const zh = LANG==='zh';
  const svc = DB.services.find(s=> s.id===svcId), f = findFreeze(svc, key);
  if(!svc || !f) return;
  const c = getCustomer(svc.customerId) || {};
  let ov = document.getElementById('freezeEditOverlay');
  if(!ov){ ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'freezeEditOverlay'; document.body.appendChild(ov); }
  ov.innerHTML = `<div class="modal" style="max-width:480px;">
    <div class="modal-head"><div class="modal-title">${uiIcon('freeze')} ${zh?'修改暂停':'Edit freeze'} — ${escapeHtml(c.name||'')}</div><button class="modal-close" data-fe-close>✕</button></div>
    <div class="modal-body">
      <div class="fz-dates">
        <div class="form-field"><label>${zh?'从':'From'}</label><input type="date" id="feStart" max="9999-12-31" value="${f.startDate}"></div>
        <div class="form-field"><label>${zh?'到（恢复使用日）':'To (SIM works again)'}</label><input type="date" id="feEnd" max="9999-12-31" value="${f.excl ? f.endDate : addDaysISO(f.endDate, 1)}"></div>
      </div>
      <div class="fz-preview" id="fePreview"></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-fe-close>${zh?'返回':'Back'}</button><button class="btn btn-primary" id="feSave">${zh?'保存':'Save'}</button></div>
  </div>`;
  const st = ov.querySelector('#feStart'), en = ov.querySelector('#feEnd'), sv = ov.querySelector('#feSave');
  const upd = ()=>{ const p = freezePreviewHtml(svc, st.value, en.value, f); ov.querySelector('#fePreview').innerHTML = p.html; sv.disabled = !p.ok; };
  [st, en].forEach(el=> ['input','change'].forEach(ev=> el.addEventListener(ev, upd)));
  const close = ()=> ov.classList.remove('show');
  ov.querySelectorAll('[data-fe-close]').forEach(b=> b.addEventListener('click', close));
  ov.onclick = e=>{ if(e.target===ov) close(); };
  sv.addEventListener('click', ()=>{
    const res = editFreeze(svc, f, st.value, en.value);
    if(!res.ok){ toast(res.error); upd(); return; }
    close(); toast(zh?'暂停已修改':'Freeze updated');
    if(after) after();
    renderNav();
  });
  upd();
  ov.classList.add('show');
}
/* Copy / Edit / Cancel / Unfreeze / add-birthday buttons, wherever freezes are shown. */
function wireFreezeButtons(root, after){
  if(!root) return;
  root.querySelectorAll('[data-fz-copy]').forEach(b=> b.onclick = e=>{ e.stopPropagation(); copyTextToClipboard(b.getAttribute('data-fz-copy')); });
  root.querySelectorAll('[data-fz-edit]').forEach(b=> b.onclick = e=>{
    e.stopPropagation(); const [sid, key] = b.getAttribute('data-fz-edit').split('|'); openFreezeEditModal(sid, key, after); });
  root.querySelectorAll('[data-fz-done]').forEach(b=> b.onclick = e=>{
    e.stopPropagation(); const [sid, key, v] = b.getAttribute('data-fz-done').split('|');
    const s = DB.services.find(x=> x.id===sid);
    if(setFreezeCarrierDone(s, findFreeze(s, key), v==='1')){ if(after) after(); renderNav(); } });
  root.querySelectorAll('[data-fz-print]').forEach(b=> b.onclick = e=>{
    e.stopPropagation(); const [sid, key] = b.getAttribute('data-fz-print').split('|'); openFreezeFormModal(sid, key); });
  root.querySelectorAll('[data-fz-cancel]').forEach(b=> b.onclick = e=>{
    e.stopPropagation(); const [sid, key] = b.getAttribute('data-fz-cancel').split('|');
    const s = DB.services.find(x=> x.id===sid); cancelFreezeEntirely(s, findFreeze(s, key), after); });
  root.querySelectorAll('[data-fz-end]').forEach(b=> b.onclick = e=>{
    e.stopPropagation(); const [sid, key] = b.getAttribute('data-fz-end').split('|');
    const s = DB.services.find(x=> x.id===sid); cancelOrUnfreeze(s, findFreeze(s, key), after); });
  root.querySelectorAll('[data-fz-dob-save]').forEach(b=> b.onclick = e=>{
    e.stopPropagation();
    const id = b.getAttribute('data-fz-dob-save'), inp = root.querySelector(`[data-fz-dob="${id}"]`);
    const iso = freezeParseDob(inp && inp.value);
    if(!iso){ toast(LANG==='zh'?'请输入6位数字 YYMMDD，例如 050227':'Type 6 digits YYMMDD, e.g. 050227'); if(inp) inp.focus(); return; }
    const c = getCustomer(id); if(!c) return;
    const snap = undoSnapshot([id]); c.dob = iso; saveDB(DB);
    offerUndo((LANG==='zh'?'已保存生日 — ':'Birthday saved — ')+(c.name||''), snap);
    if(after) after();
  });
  root.querySelectorAll('[data-fz-dob]').forEach(inp=> inp.onkeydown = e=>{ if(e.key==='Enter'){ const b = root.querySelector(`[data-fz-dob-save="${inp.getAttribute('data-fz-dob')}"]`); if(b) b.click(); } });
}
/* Carrier status: a freeze written in the CRM isn't approved yet. "Not finished" until the
   carrier says it's done, then staff press "Finished" (and can switch back). Freezes saved
   before this existed count as not finished. */
function freezeCarrierDone(f){ return !!(f && f.carrierDone); }
function freezeCarrierSwitchHtml(key, f){
  const zh = LANG==='zh', done = freezeCarrierDone(f);
  return `<div class="fz-carrier" role="group" title="${zh?'通信社处理完后点「已完成」':'Press Finished when the carrier says it\'s done'}">
    <span class="fz-carrier-k">${zh?'通信社':'Carrier'}</span>
    <button type="button" class="fz-cs${done?'':' on pending'}" data-fz-done="${key}|0">${zh?'未完成':'Not finished'}</button>
    <button type="button" class="fz-cs${done?' on done':''}" data-fz-done="${key}|1">✓ ${zh?'已完成':'Finished'}</button>
  </div>`;
}
function setFreezeCarrierDone(svc, f, done){
  if(!svc || !f || freezeCarrierDone(f)===!!done) return false;
  const snap = undoSnapshot([svc.customerId]);
  f.carrierDone = !!done;
  saveDB(DB);
  const c = getCustomer(svc.customerId) || {}, zh = LANG==='zh';
  offerUndo((done ? (zh?'通信社已完成 — ':'Carrier finished — ') : (zh?'改为未完成 — ':'Marked not finished — ')) + (c.name||''), snap);
  return true;
}
/* small "No birthday — [050227] Save" box used where the copy text needs one */
function freezeDobFixHtml(c){
  if(!c || isIsoDate(c.dob)) return '';
  const zh = LANG==='zh';
  return `<span class="fz-nodob"><span>${zh?'缺少生日':'No birthday'}</span><input data-fz-dob="${c.id}" placeholder="050227" inputmode="numeric" maxlength="14"><button class="btn btn-sm btn-ghost" data-fz-dob-save="${c.id}">${zh?'保存':'Save'}</button></span>`;
}
/* Profile "Current plan" card: shows the freeze that is on now or coming up */
function profileFreezeBannerHtml(s, c){
  if(!s || s.type!=='postpaid') return '';
  const f = activeOrNextFreeze(s); if(!f) return '';
  const zh = LANG==='zh', today = todayISO(), now = f.startDate <= today;
  const n = now ? daysBetween(today, freezeLastDay(f)) + 1 : daysBetween(today, f.startDate);
  const when = now ? (zh ? `还剩 ${n} 天 · ${fmtDateHuman(f.endDate)} 恢复使用` : `${n} day${n>1?'s':''} left · works again ${fmtDateHuman(f.endDate)}`)
                   : (zh ? `${n} 天后开始` : `starts in ${n} day${n>1?'s':''}`);
  const text = freezeCopyText(c, f), key = `${s.id}|${freezeKey(f)}`;
  return `<div class="pf-freeze ${now?'now':'soon'}">
    <div class="pf-freeze-h">${uiIcon('freeze')}<b>${now ? (zh?'SIM 暂停中':'SIM frozen') : (zh?'已安排暂停':'Freeze scheduled')}</b>
      <span>${fmtDateHuman(f.startDate)} → ${fmtDateHuman(f.endDate)} · ${freezeLenText(freezeDays(f))} · ${when}</span></div>
    <div class="fz-row-bar">
      <div class="fz-copy fz-copy-sm"><code>${escapeHtml(text)}</code></div>
      <button class="btn btn-sm btn-ghost" data-fz-copy="${escapeHtml(text)}">${zh?'复制':'Copy'}</button>
      <button class="btn btn-sm btn-ghost" data-fz-print="${key}"><span class="ff-ic">${remSvg('print')}</span> ${zh?'打印表格':'Print form'}</button>
      <button class="btn btn-sm btn-ghost" data-fz-edit="${key}">${zh?'修改':'Edit'}</button>
      <button class="btn btn-sm btn-ghost" data-fz-end="${key}">${now ? (zh?'解除暂停':'Unfreeze now') : (zh?'取消暂停':'Cancel freeze')}</button>
      ${now ? `<button class="btn btn-sm btn-ghost" data-fz-cancel="${key}">${zh?'取消暂停':'Cancel freeze'}</button>` : ''}
      ${freezeDobFixHtml(c)}
      ${freezeCarrierSwitchHtml(key, f)}
    </div>
  </div>`;
}
/* "Frozen — copy this" pop-up shown right after a freeze is saved (from the profile). */
function showFreezeDone(customerId, freeze){
  const c = getCustomer(customerId) || {}, zh = LANG==='zh';
  const svc = activeSubscriptionFor(customerId);
  const text = freezeCopyText(c, freeze);
  let ov = document.getElementById('freezeDoneOverlay');
  if(!ov){
    ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'freezeDoneOverlay';
    document.body.appendChild(ov);
    ov.addEventListener('click', e=>{ if(e.target===ov || e.target.closest('[data-fzdone-close]')) ov.classList.remove('show'); });
  }
  ov.innerHTML = `<div class="modal" style="max-width:520px;">
    <div class="modal-head"><div class="modal-title">${uiIcon('freeze')} ${zh?'已暂停':'SIM frozen'} — ${escapeHtml(c.name||'')}</div><button class="modal-close" data-fzdone-close>✕</button></div>
    <div class="modal-body">
      <div class="fz-copy"><code id="fzDoneText">${escapeHtml(text)}</code><button class="btn btn-primary btn-sm" id="fzDoneCopy">${zh?'复制':'Copy'}</button></div>
      <button class="btn btn-ghost btn-sm" id="fzDonePrint" style="margin-top:10px;"><span class="ff-ic">${remSvg('print')}</span> ${zh?'打印暂停申请表':'Print freeze form'}</button>
      <div class="section-desc" style="margin-top:10px;">${freezeLenText(freezeDays(freeze))} · ${zh?'合约到期日':'Contract end'}: <b>${fmtDateHuman(svc && svc.expiryDate)}</b></div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" data-fzdone-close>${zh?'关闭':'Close'}</button></div>
  </div>`;
  ov.querySelector('#fzDoneCopy').addEventListener('click', ()=> copyTextToClipboard(text));
  ov.querySelector('#fzDonePrint').addEventListener('click', ()=>{ ov.classList.remove('show'); openFreezeFormModal(svc.id, freezeKey(freeze)); });
  ov.classList.add('show');
  copyTextToClipboard(text, zh ? '已暂停，文字已复制' : 'Frozen — text copied');
}

/* ---- profile → "Freeze SIM" pop-up ---- */
let freezeCustomerId = null;
let freezeMode = 'range';
function openFreezeSimModal(customerId){
  freezeCustomerId = customerId;
  freezeMode = 'range';
  const svc = activeSubscriptionFor(customerId);
  const usedDays = totalFrozenDaysUsed(svc);
  const remaining = Math.max(0, MAX_FREEZE_DAYS - usedDays);
  document.getElementById('freezeAllowanceNote').textContent =
    (LANG==='zh'
      ? `本合约可用暂停天数：${remaining} 天（上限 ${MAX_FREEZE_DAYS} 天，已使用 ${usedDays} 天）`
      : `Freeze days available on this contract: ${remaining} (of ${MAX_FREEZE_DAYS} max, ${usedDays} already used)`);
  document.getElementById('fz_startDate').value = todayISO();
  document.getElementById('fz_days').value = '';
  document.getElementById('fz_rangeStart').value = todayISO();
  document.getElementById('fz_rangeEnd').value = '';
  ensureFreezeDobField();
  const needDob = !isIsoDate((getCustomer(customerId)||{}).dob);
  document.getElementById('fz_dobWrap').style.display = needDob ? '' : 'none';
  document.getElementById('fz_dob').value = '';
  document.getElementById('freezeModeDays').classList.toggle('active', freezeMode==='days');
  document.getElementById('freezeModeRange').classList.toggle('active', freezeMode==='range');
  document.getElementById('freezeDaysPane').style.display = freezeMode==='days' ? '' : 'none';
  document.getElementById('freezeRangePane').style.display = freezeMode==='range' ? '' : 'none';
  updateFreezePreview();
  document.getElementById('freezeSimModalOverlay').classList.add('show');
}
/* Birthday box in the profile's Freeze SIM pop-up — built here (no index.html change needed),
   shown only when the customer has no birthday saved. */
function ensureFreezeDobField(){
  if(document.getElementById('fz_dobWrap')) return;
  const prev = document.getElementById('freezePreview'); if(!prev) return;
  const zh = LANG==='zh', w = document.createElement('div');
  w.id = 'fz_dobWrap'; w.className = 'form-field'; w.style.marginTop = '12px';
  w.innerHTML = `<label>${zh?'生日（资料里还没有）':'Birthday (not in the profile yet)'}</label>
    <input id="fz_dob" placeholder="${zh?'例如 050227 或 2005-02-27':'e.g. 050227 or 2005-02-27'}" inputmode="numeric" autocomplete="off" maxlength="14">
    <div id="fz_dobHint" style="font-size:12.5px;margin-top:4px;"></div>`;
  prev.parentElement.insertBefore(w, prev);
  ['input','change'].forEach(ev=> w.querySelector('#fz_dob').addEventListener(ev, updateFreezePreview));
  // the To date is the day the SIM works again
  const toLbl = document.querySelector('label[data-i18n="freeze.endDate"]');
  if(toLbl){ toLbl.removeAttribute('data-i18n'); toLbl.textContent = zh ? '到（恢复使用日）' : 'To (SIM works again)'; }
}
function getFreezeModalDates(){
  if(freezeMode==='days'){
    const start = document.getElementById('fz_startDate').value;
    const days = Math.floor(Number(document.getElementById('fz_days').value)||0);
    if(!isIsoDate(start) || days<1) return null;
    return {startDate: start, endDate: addDaysISO(start, days)};
  }
  const start = document.getElementById('fz_rangeStart').value;
  const end = document.getElementById('fz_rangeEnd').value;
  if(!isIsoDate(start) || !isIsoDate(end)) return null;
  return {startDate: start, endDate: end};
}
function freezePreviewHtml(svc, start, end, except){
  const zh = LANG==='zh';
  if(!isIsoDate(start) || !isIsoDate(end)) return {ok:false, html:''};
  const chk = checkFreeze(svc, start, end, except);
  const len = chk.days ? `<b>${fmtDateHuman(start)} → ${fmtDateHuman(end)}</b> · ${freezeLenText(chk.days)}` : '';
  if(!chk.ok) return {ok:false, html:`${len ? len+'<br>' : ''}<span style="color:var(--red);">✕ ${escapeHtml(chk.error)}</span>`};
  if(!chk.extends && chk.baseExpiry) return {ok:true, html:`${len}<br><span style="color:var(--green,#16A34A);">✓ ${zh?`最短使用期已在 ${fmtDateHuman(chk.baseExpiry)} 满了 — 到期日不变`:`Minimum period already done (${fmtDateHuman(chk.baseExpiry)}) — end date stays the same`}</span>`};
  return {ok:true, html:`${len}<br><span style="color:var(--green,#16A34A);">✓ ${zh?'合约到期日':'Contract end'}: ${fmtDateHuman(svc.expiryDate)} → <b>${fmtDateHuman(chk.newExpiry)}</b></span>`};
}
function updateFreezePreview(){
  const box = document.getElementById('freezePreview');
  const svc = activeSubscriptionFor(freezeCustomerId);
  const range = getFreezeModalDates();
  const p = range ? freezePreviewHtml(svc, range.startDate, range.endDate) : {ok:false, html:''};
  box.style.color = 'var(--text)';
  box.innerHTML = p.html;
  let dobOk = true;
  const wrap = document.getElementById('fz_dobWrap');
  if(wrap && wrap.style.display!=='none'){
    const h = freezeDobHint(document.getElementById('fz_dob').value);
    document.getElementById('fz_dobHint').innerHTML = h.html; dobOk = h.ok;
  }
  document.getElementById('freezeModalSave').disabled = !(p.ok && dobOk);
}
document.querySelectorAll('[data-freeze-mode]').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    freezeMode = btn.dataset.freezeMode;
    document.getElementById('freezeModeDays').classList.toggle('active', freezeMode==='days');
    document.getElementById('freezeModeRange').classList.toggle('active', freezeMode==='range');
    document.getElementById('freezeDaysPane').style.display = freezeMode==='days' ? '' : 'none';
    document.getElementById('freezeRangePane').style.display = freezeMode==='range' ? '' : 'none';
    updateFreezePreview();
  });
});
['fz_startDate','fz_days','fz_rangeStart','fz_rangeEnd'].forEach(id=>{
  ['input','change'].forEach(ev=> document.getElementById(id).addEventListener(ev, updateFreezePreview));
});
document.getElementById('freezeModalClose').addEventListener('click', closeAllModals);
document.getElementById('freezeModalCancel').addEventListener('click', closeAllModals);
document.getElementById('freezeModalSave').addEventListener('click', ()=>{
  const range = getFreezeModalDates();
  if(!range){ toast(LANG==='zh'?'请填写有效的日期/天数':'Please enter valid dates/days'); return; }
  const wrap = document.getElementById('fz_dobWrap');
  const dobRaw = wrap && wrap.style.display!=='none' ? document.getElementById('fz_dob').value.trim() : '';
  const dob = dobRaw ? freezeParseDob(dobRaw) : '';
  if(dobRaw && !dob){ toast(LANG==='zh'?'生日格式不对：6位数字 YYMMDD':'Birthday: type 6 digits YYMMDD'); return; }
  const res = applyFreeze(freezeCustomerId, range.startDate, range.endDate, {dob});
  if(!res.ok){ toast(res.error); return; }
  closeAllModals();
  openCustomerDetail(freezeCustomerId);
  renderNav();
  showFreezeDone(freezeCustomerId, res.freeze);
});
/* profile / Sheet View "Unfreeze" button — asks for the customer's name first */
function unfreezeSim(customerId, refreshProfile){
  const svc = activeSubscriptionFor(customerId);
  const freeze = svc && currentFreezeFor(svc);
  if(!freeze) return;
  cancelOrUnfreeze(svc, freeze, ()=>{
    // Only reopens the profile when called FROM the profile (its default) — from Sheet View
    // (refreshProfile=false) it just redraws the sheet.
    if(refreshProfile!==false) openCustomerDetail(customerId);
    else if(currentPage==='sheet') renderSheetPage();
  });
}
/* Tracks a customer's request to switch their registered ID from Passport to a Korean
   Resident Card (ARC) — needed for many everyday Korean apps (banking, delivery, etc.)
   that require ARC rather than passport for verification. Kept as its own small, direct
   flow — separate from the general "info_change" auto-signal — specifically so staff can
   record exactly who's handling it and when it was asked for, and so it shows up as a
   trackable task with an owner, not just a passive signal. */
let idChangeCustomerId = null;
/* The ID change modal's markup (idc_date, idc_handler_group) lives in index.html as a fixed
   form — there's no ARC number field there yet, and adding one means touching the HTML file
   directly, which isn't available to patch from here. Instead, this builds the field once at
   runtime and inserts it right before the "handled by" picker, so it looks and behaves like a
   normal part of the form without needing an index.html change. Safe to call every time the
   modal opens — it's a no-op after the first call since it checks for the field first. */
function ensureArcNumberField(){
  if(document.getElementById('idc_arcNumber')) return;
  const handlerGroup = document.getElementById('idc_handler_group');
  if(!handlerGroup || !handlerGroup.parentElement) return;
  const wrapper = document.createElement('div');
  wrapper.style.marginBottom = '14px';
  wrapper.innerHTML = `
    <label style="display:block;font-weight:600;font-size:13px;margin-bottom:6px;">${t('f.idNumber')} (ARC)</label>
    <input type="text" id="idc_arcNumber" placeholder="123456-1234567" maxlength="14"
      style="width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #D1D5DB;border-radius:8px;font-size:14px;">
  `;
  handlerGroup.parentElement.insertBefore(wrapper, handlerGroup);
  // Same auto-dash formatting as the main profile form's ARC number field (6 digits, dash, 7 digits)
  document.getElementById('idc_arcNumber').addEventListener('input', e=>{
    let digits = e.target.value.replace(/[^0-9]/g,'').slice(0,13);
    e.target.value = digits.length>6 ? digits.slice(0,6)+'-'+digits.slice(6) : digits;
    idChangeAgeWarn();
  });
}
function openIdChangeModal(customerId){
  idChangeCustomerId = customerId;
  document.getElementById('idc_date').value = todayISO();
  renderTileRadioGroup('idc_handler_group', STAFF_MEMBERS, '');
  ensureArcNumberField();
  // Pre-fill with their current ID number only if they're already ARC (e.g. re-opening this
  // after a correction) — for the normal Passport → ARC case this starts blank, since the new
  // ARC number is genuinely new information staff need to type in from the card itself.
  const cust = getCustomer(customerId);
  document.getElementById('idc_arcNumber').value = (cust && cust.idType==='ARC') ? (cust.idNumber||'') : '';
  idChangeAgeWarn();
  document.getElementById('idChangeModalOverlay').classList.add('show');
}
document.getElementById('idChangeModalClose').addEventListener('click', closeAllModals);
document.getElementById('idChangeModalCancel').addEventListener('click', closeAllModals);
/* Shared by both the plain "Save" and "Save & Print" buttons — validates and writes the
   request, returning the customer id on success (or null if validation failed) so the
   print button can chain straight into printIdChangeForm() without duplicating this logic. */
function saveIdChangeRequest(){
  // Previously this created a "pending" request that had to be separately marked complete
  // later — a two-step flow that turned out to be more than staff actually needed. Now
  // picking a date and saving immediately records the change as done on that date: no
  // pending banner, no separate "Mark complete" step, no chance of it getting stuck pending.
  const date = document.getElementById('idc_date').value || todayISO();
  const handledBy = document.getElementById('idc_handler_group').dataset.selected;
  if(!handledBy){ toast(LANG==='zh'?'请选择经办人':'Please select who is handling this'); return null; }
  const arcNumberEl = document.getElementById('idc_arcNumber');
  const arcNumber = arcNumberEl ? arcNumberEl.value.trim().toUpperCase() : '';
  if(!arcNumber){ toast(LANG==='zh'?'请输入外国人登记证（ARC）号码':'Please enter the ARC number'); return null; }
  if(idChangeAgeWarn()){ toast(__T('Not accepted: customer is under 19')); return null; } // ARC change only from age 19
  const cust = getCustomer(idChangeCustomerId);
  const previousIdNumber = cust.idNumber || '';
  cust.idChangeRequest = {requestedDate: date, handledBy, status:'completed', completedDate: date, previousIdNumber, newIdNumber: arcNumber};
  cust.idType = 'ARC'; // the whole point of this — reflect the actual outcome right away
  cust.idNumber = arcNumber; // swap the stored ID number from the old passport number to the new ARC number
  { const ad = birthFromArc(arcNumber); if(ad) cust.dob = ad; } // the ARC's birth date is the official one
  saveDB(DB);
  toast(t('toast.idChangeCompleted'));
  renderNav();
  return idChangeCustomerId;
}
/* Shared by the profile banner's "Mark complete" and the Reminders tab's version of the same
   button. Guards against cust.idChangeRequest having gone missing between when this button was
   rendered and when it was clicked — which used to crash with "Cannot set properties of
   undefined" and, worse, silently ate the click with no explanation. This can genuinely happen
   if the on-screen banner/row is stale (e.g. a background sync refreshed the underlying data
   without re-rendering an open modal) or if the request was never actually saved server-side
   in the first place on a server whose database is missing the id_change_request column —
   see schema.sql. Either way, failing loudly with a toast (and telling the person to re-open
   the customer / retry) is far better than a dead click or a JS crash. */
function completeIdChangeRequest(customerId, onDone){
  const cust = getCustomer(customerId);
  if(!cust || !cust.idChangeRequest){
    toast(LANG==='zh'
      ? '找不到该证件变更申请（可能已刷新丢失）— 请重新打开客户资料并重新申请'
      : 'Could not find that ID change request (it may have been lost on refresh) — please reopen this customer and submit it again');
    if(onDone) onDone();
    return false;
  }
  cust.idChangeRequest.status = 'completed';
  cust.idChangeRequest.completedDate = todayISO(); // so it's possible to actually answer "when did this happen" later, not just "when was it asked for"
  cust.idType = 'ARC'; // the whole point of this request — reflect the actual outcome once it's done
  saveDB(DB);
  toast(t('toast.idChangeCompleted'));
  if(onDone) onDone();
  return true;
}
document.getElementById('idChangeModalSave').addEventListener('click', ()=>{
  const savedId = saveIdChangeRequest();
  if(!savedId) return;
  closeAllModals();
  openCustomerDetail(savedId);
});
document.getElementById('idChangeModalSavePrint').addEventListener('click', ()=>{
  const savedId = saveIdChangeRequest();
  if(!savedId) return;
  closeAllModals();
  printIdChangeForm(savedId);
});
function openChangeSubModal(customerId, mode){
  const cust = getCustomer(customerId);
  const current = activeSubscriptionFor(customerId);
  if(!cust) return;
  changeSubCustomerId = customerId;
  changeSubMode = mode;
  document.getElementById('changeSubModalTitle').textContent = mode==='to_postpaid' ? t('modal.changeToPostpaid') : t('modal.changePlan');
  document.getElementById('changeSubCurrentPlan').innerHTML = current
    ? `${t('detail.currentPlan')}: <b>${planLabel(current)}</b>`
    : `<i>${t('detail.noActiveSubscription')}</i>`;

  // auto-fill everything already known about this existing customer — they're not a new
  // signup, just switching plan type, so there's no reason to make staff retype this
  document.getElementById('cs_name').value = cust.name || '';
  document.getElementById('cs_nationality').value = cust.nationality || '';
  document.getElementById('cs_number').value = current?.number || cust.phone || '';
  document.getElementById('cs_occupation').value = cust.occupation || '';
  document.getElementById('cs_idNumber').value = cust.idNumber || '';
  // ARC only for this flow — a customer already in the store's system converting to
  // postpaid is essentially always ARC-eligible; Passport isn't offered here
  renderCompactOptionField('cs_idType_group', ['ARC'], 'ARC', t('f.idType'));

  renderCompactOptionField('cs_workType_group', POSTPAID_WORK_TYPES, current?.workType || cust.workType || '신규가입', t('f.workType'));
  renderCompactOptionField('cs_contractLength_group', POSTPAID_CONTRACT_DAYS.map(String),
    current?.durationDays ? String(POSTPAID_CONTRACT_DAYS.reduce((b,v)=>Math.abs(v-current.durationDays)<Math.abs(b-current.durationDays)?v:b,POSTPAID_CONTRACT_DAYS[0])) : String(POSTPAID_CONTRACT_DAYS[0]),
    t('f.contractLength'));
  renderCompactOptionField('cs_company_group', POSTPAID_COMPANIES, current?.company || '', t('f.company'));
  renderCompactOptionField('cs_partnerCompany_group', POSTPAID_PARTNER_COMPANIES, current?.partnerCompany || '', t('f.partnerCompany'));
  renderCompactOptionField('cs_svcCarrierType_group', POSTPAID_CARRIER_TYPES, current?.svcCarrierType || '', t('f.svcCarrierType'));

  // genuinely new information for this signup — left blank for staff to fill in
  renderPostpaidPlanTiles('cs_plan_group', '');
  document.getElementById('cs_activationDate').value = todayISO();
  document.getElementById('cs_monthlyFee').value = '';
  renderTileRadioGroup('cs_handlerName_group', STAFF_MEMBERS, getActiveStaff());
  document.getElementById('cs_expectedProfit').value = '';
  document.getElementById('cs_usimFee').value = '';
  document.getElementById('cs_discountPerMonth').value = '';
  document.getElementById('cs_discountMonths').value = '';
  document.getElementById('cs_netExpectedPreview').value = '';
  document.getElementById('cs_notes').value = '';
  document.getElementById('changeSubModalOverlay').classList.add('show');
}
function updateCsNetExpectedPreview(){
  const expected = Number(document.getElementById('cs_expectedProfit').value)||0;
  const usimFee = Number(document.getElementById('cs_usimFee').value)||0;
  const perMonth = Number(document.getElementById('cs_discountPerMonth').value)||0;
  const months = Number(document.getElementById('cs_discountMonths').value)||0;
  document.getElementById('cs_netExpectedPreview').value = fmtWon(Math.max(0, expected - (perMonth*months) - usimFee));
}
['cs_expectedProfit','cs_usimFee','cs_discountPerMonth','cs_discountMonths'].forEach(id=>{
  document.getElementById(id).addEventListener('input', updateCsNetExpectedPreview);
});
document.getElementById('saveChangeSubBtn').addEventListener('click', ()=>{
  if(!changeSubCustomerId) return;
  const workType = document.getElementById('cs_workType_group').dataset.selected;
  if(!workType){ toast(LANG==='zh'?'请选择「业务向」':'Please select a work type'); return; }
  const cust = getCustomer(changeSubCustomerId);
  // the auto-filled identity fields are editable, so save any corrections back onto the
  // customer record itself — not just the new service
  cust.name = document.getElementById('cs_name').value.trim() || cust.name;
  cust.nationality = document.getElementById('cs_nationality').value.trim().toUpperCase() || cust.nationality;
  cust.phone = document.getElementById('cs_number').value.trim() || cust.phone;
  cust.occupation = document.getElementById('cs_occupation').value.trim();
  cust.idNumber = document.getElementById('cs_idNumber').value.trim();
  cust.idType = document.getElementById('cs_idType_group').dataset.selected || 'ARC';
  cust.workType = workType;

  const contractLength = Number(document.getElementById('cs_contractLength_group').dataset.selected || POSTPAID_CONTRACT_DAYS[0]);
  const company = document.getElementById('cs_company_group').dataset.selected || '';
  const partnerCompany = document.getElementById('cs_partnerCompany_group').dataset.selected || '';
  const svcCarrierType = document.getElementById('cs_svcCarrierType_group').dataset.selected || '';
  const activationDate = document.getElementById('cs_activationDate').value || todayISO();
  const d = new Date(activationDate); d.setDate(d.getDate()+contractLength);
  const svcData = {
    customerId: changeSubCustomerId, type:'postpaid',
    carrier: svcCarrierType,
    plan: document.getElementById('cs_plan_group').dataset.selected || '',
    number: document.getElementById('cs_number').value.trim(),
    simType:'physical', activationDate, durationDays: contractLength,
    expiryDate: d.toISOString().slice(0,10), status:'active',
    monthlyFee: Number(document.getElementById('cs_monthlyFee').value)||0,
    discount:0,
    expectedProfit: Number(document.getElementById('cs_expectedProfit').value)||0,
    actualProfit: 0,
    usimFee: Number(document.getElementById('cs_usimFee').value)||0,
    discountPerMonth: Number(document.getElementById('cs_discountPerMonth').value)||0,
    discountMonths: Number(document.getElementById('cs_discountMonths').value)||0,
    firstMonthPayment:0, activationFee:0, simFee:0,
    sellingPrice:0, cost:0, received:0, paymentMethod: '', commission:0,
    notes:document.getElementById('cs_notes').value.trim(),
    company, partnerCompany, svcCarrierType,
  };
  const reason = changeSubMode==='to_postpaid' ? 'upgraded_to_postpaid' : 'plan_change';
  setActiveSubscription(changeSubCustomerId, svcData, reason);
  saveDB(DB);
  closeAllModals();
  toast(t('toast.orderSaved'));
  openCustomerDetail(changeSubCustomerId);
  renderPage(currentPage);
  renderNav();
});

/* ---------------- RECHARGE / CHANGE TO PREPAID (shared modal) ---------------- */
let prepaidAssignCustomerId = null;
let prepaidAssignMode = null; // 'recharge' | 'to_prepaid'
/* "Change plan" for prepaid: once the current prepaid plan has expired, a customer aged 19 or
   older can switch to a different prepaid plan (any length, company, carrier). It is not the
   change to postpaid. {show, ok, why} */
function prepaidChangeInfo(customerId){
  const cust = getCustomer(customerId), cur = activeSubscriptionFor(customerId);
  if(!cust || !cur || cur.type!=='prepaid' || computedStatus(cur)!=='expired') return {show:false};
  const zh = LANG==='zh', age = calcAge(cust.dob);
  if(age===null) return {show:true, ok:false, why: zh?'需要先填写出生日期（须满19岁）':'Add the date of birth first (must be 19 or older)'};
  if(age < 19) return {show:true, ok:false, why: zh?`客户 ${age} 岁 — 满19岁才能变更套餐`:`Customer is ${age} — must be 19 or older to change plan`};
  return {show:true, ok:true, age};
}
function openPrepaidAssignModal(customerId, mode){
  const cust = getCustomer(customerId);
  const current = activeSubscriptionFor(customerId);
  if(!cust) return;
  prepaidAssignCustomerId = customerId;
  prepaidAssignMode = mode;
  applyPrepaidPlanConfig(); // prices / plans set on the Plans page
  const zh = LANG==='zh', ext = mode==='extension', chg = mode==='prepaid_change';
  if(chg){ const pc = prepaidChangeInfo(customerId); if(!pc.show || !pc.ok){ toast(pc.why || (zh?'该客户不能变更套餐':'This customer can\'t change plan')); return; } }
  if(ext){
    const info = extensionInfo(customerId);
    if(!info.show){ toast(zh?'该客户不能办理번호이동':'This customer can\'t do a number port'); return; }
    if(!info.eligible){ toast(zh?`从 ${fmtDateHuman(info.from)} 起可办理`:`Available from ${fmtDateHuman(info.from)}`); return; }
  }
  document.getElementById('prepaidAssignModalTitle').textContent = ext ? t('btn.numberPort') : chg ? (zh?'变更先付卡套餐':'Change prepaid plan') : (mode==='recharge' ? t('btn.recharge') : t('btn.changeToPrepaid'));
  document.getElementById('savePrepaidAssignBtn').textContent = ext ? (zh?'确认번호이동':'Confirm number port') : chg ? (zh?'确认变更':'Confirm change') : (mode==='recharge' ? t('btn.confirmRecharge') : t('btn.confirmChange'));
  document.getElementById('prepaidAssignCurrentPlan').innerHTML = (current
    ? `${t('detail.currentPlan')}: <b>${planLabel(current)}</b>`
    : `<i>${t('detail.noActiveSubscription')}</i>`) + (ext ? `<div class="ext-note">${zh
      ? `同一号码 <b>${escapeHtml(current.number||cust.phone||'')}</b> 办理新套餐：1、2或3个月。下次번호이동从新套餐开始日重新计算（스마텔 ${PORT_FROM_DAY_SMARTEL}天，其他公司 ${PORT_FROM_DAY}天）。`
      : `New plan on the same number <b>${escapeHtml(current.number||cust.phone||'')}</b>: 1, 2 or 3 months. The next 번호이동 is counted from this plan's start date (${PORT_FROM_DAY_SMARTEL} days for 스마텔, ${PORT_FROM_DAY} for others).`}</div>` : '')
    + (chg ? `<div class="ext-note">${zh
      ? `套餐已于 <b>${fmtDateHuman(current.expiryDate)}</b> 到期。选择新的先付卡套餐（客户 ${calcAge(cust.dob)} 岁，满19岁可办理）。`
      : `This plan expired on <b>${fmtDateHuman(current.expiryDate)}</b>. Choose the new prepaid plan (customer is ${calcAge(cust.dob)} — 19 or older can change).`}</div>` : '');

  const plansForMode = ext ? portPlans() : (mode==='recharge' ? RECHARGE_PLAN : PREPAID_PLANS);
  renderPrepaidPlanTiles(String(ext ? 90 : plansForMode[0].days), 'pa_prepaidPlan_group', plansForMode);
  document.getElementById('pa_activationDate').value = todayISO();
  updatePrepaidAssignEndNote();
  // carries over the same physical SIM by default (recharging usually means "keep using
  // what they have"), and the same company/carrier they were already on — staff can still
  // change either if this is actually a new SIM or a different deal
  document.getElementById('pa_usimNumber').value = current?.usimNumber || '';
  document.getElementById('pa_discount').value = '0';
  document.getElementById('pa_tax').value = '0';
  // forget the choice left from the last customer this window was opened for, so the company
  // and carrier type start from THIS customer's current plan
  ['pa_company_group','pa_svcCarrierType_group'].forEach(id=> delete document.getElementById(id).dataset.selected);
  updatePrepaidAssignPriceFromPlan();
  document.getElementById('pa_notes').value = '';
  // a new payment (recharge, change plan, 번호이동…) starts blank — not the last plan's method
  renderTileRadioGroup('pa_paymentMethod_group', PAYMENT_METHODS, '');
  updateCurrencyBadgeFor('pa_paymentMethod_group'); rmbRowReset('pa');
  document.getElementById('prepaidAssignModalOverlay').classList.add('show');
}
function updatePrepaidAssignPriceFromPlan(){
  const plansForMode = prepaidAssignMode==='extension' ? portPlans() : (prepaidAssignMode==='recharge' ? RECHARGE_PLAN : PREPAID_PLANS);
  const days = Number(document.getElementById('pa_prepaidPlan_group').dataset.selected)||plansForMode[0].days;
  const plan = plansForMode.find(p=>p.days===days);
  document.getElementById('pa_price').value = plan ? plan.price : '';
  const current = activeSubscriptionFor(prepaidAssignCustomerId);
  const curCompany = document.getElementById('pa_company_group').dataset.selected || companyBefore(prepaidAssignCustomerId, 'prepaid');
  const curCarrier = document.getElementById('pa_svcCarrierType_group').dataset.selected || current?.svcCarrierType || '';
  const {companies, carriers} = prepaidCompanyCarrierOptionsFor(days, curCompany, curCarrier);
  renderTileRadioGroup('pa_company_group', companies, companies.includes(curCompany) ? curCompany : '');
  renderTileRadioGroup('pa_svcCarrierType_group', carriers, carriers.includes(curCarrier) ? curCarrier : '');
  updatePrepaidAssignFinalPricePreview();
  updatePrepaidAssignEndNote();
}
/* Under the date in Recharge: the new end date — and, for an early recharge, that the days
   left on the current plan are kept ("ends Dec 20 → new end Jan 19 = Dec 20 + 30 days"). */
function updatePrepaidAssignEndNote(){
  const inp = document.getElementById('pa_activationDate'); if(!inp) return;
  let note = document.getElementById('pa_endNote');
  if(!note){ note = document.createElement('div'); note.id = 'pa_endNote'; note.className = 'pa-end-note'; inp.parentElement.appendChild(note); }
  const zh = LANG==='zh', ext = prepaidAssignMode==='extension';
  const plans = ext ? portPlans() : (prepaidAssignMode==='recharge' ? RECHARGE_PLAN : PREPAID_PLANS);
  const days = Number(document.getElementById('pa_prepaidPlan_group').dataset.selected)||plans[0].days;
  const start = inp.value || todayISO();
  if(!isIsoDate(start)){ note.innerHTML = ''; return; }
  const before = activeSubscriptionFor(prepaidAssignCustomerId);
  const carry = prepaidAssignMode==='recharge' ? prepaidDaysLeftOn(before, start) : 0;
  const end = addDaysISO(start, days + carry);
  note.innerHTML = carry
    ? (zh ? `当前套餐 ${fmtDateHuman(before.expiryDate)} 到期，还剩 ${carry} 天 → 新到期日 <b>${fmtDateHuman(end)}</b>（${fmtDateHuman(before.expiryDate)} + ${days} 天）`
          : `Current plan ends ${fmtDateHuman(before.expiryDate)} (${carry} day${carry>1?'s':''} left) → new end <b>${fmtDateHuman(end)}</b> (${fmtDateHuman(before.expiryDate)} + ${days} days)`)
    : (zh ? `新到期日 <b>${fmtDateHuman(end)}</b>` : `New end date <b>${fmtDateHuman(end)}</b>`);
}
document.getElementById('pa_activationDate').addEventListener('input', updatePrepaidAssignEndNote);
document.getElementById('pa_activationDate').addEventListener('change', updatePrepaidAssignEndNote);
function updatePrepaidAssignFinalPricePreview(){
  document.getElementById('pa_finalPricePreview').value = fmtWon(prepaidTotal('pa'));
}
document.getElementById('pa_prepaidPlan_group').addEventListener('click', ()=> setTimeout(updatePrepaidAssignPriceFromPlan, 0));
['pa_price','pa_discount','pa_tax'].forEach(id=>{
  document.getElementById(id).addEventListener('input', updatePrepaidAssignFinalPricePreview);
});
document.getElementById('savePrepaidAssignBtn').addEventListener('click', ()=>{
  if(!prepaidAssignCustomerId) return;
  { const sp = splitFormProblem('pa'); if(sp){ toast(sp); return; } }
  const cust = getCustomer(prepaidAssignCustomerId);
  const ext = prepaidAssignMode==='extension';
  const before = activeSubscriptionFor(prepaidAssignCustomerId);
  if(ext){ const info = extensionInfo(prepaidAssignCustomerId); if(!info.show || !info.eligible){ toast(LANG==='zh'?'该客户不能办理번호이동':'This customer can\'t do a number port'); return; } }
  if(prepaidAssignMode==='prepaid_change'){ const pc = prepaidChangeInfo(prepaidAssignCustomerId); if(!pc.show || !pc.ok){ toast(pc.why); return; } }
  const durationDays = Number(document.getElementById('pa_prepaidPlan_group').dataset.selected)||90;
  const activationDate = document.getElementById('pa_activationDate').value || todayISO();
  const price = Number(document.getElementById('pa_price').value)||0;
  const discount = Number(document.getElementById('pa_discount').value)||0;
  const finalPrice = prepaidTotal('pa'); // price − discount + card tax
  const planInfo = PREPAID_PLANS.find(p=>p.days===durationDays);
  // recharge before the current prepaid plan ends → the days left carry over (new end = old end + 30)
  const carryDays = prepaidAssignMode==='recharge' ? prepaidDaysLeftOn(before, activationDate) : 0;
  const expiryDate = addDaysISO(activationDate, durationDays + carryDays);
  const svcData = {
    customerId: prepaidAssignCustomerId, type:'prepaid',
    carrier: document.getElementById('pa_svcCarrierType_group').dataset.selected || cust.carrierType,
    plan: durationDays===90 ? PREETI_FIXED_PLAN : (planInfo ? `${planInfo.days}일` : `${durationDays}일`),
    // 번호이동 keeps the same number and kind of SIM (eSIM stays eSIM, but only the 90-day plan has eSIM)
    number: ext ? (before.number || cust.phone) : cust.phone, usimNumber: document.getElementById('pa_usimNumber').value.trim(),
    simType: ext && durationDays===90 ? (before.simType || 'physical') : 'physical', activationDate, durationDays,
    expiryDate, ...(carryDays ? {carryDays} : {}), status:'active',
    price, discount, sellingPrice:finalPrice, received:finalPrice, cost:0,
    monthlyFee:0, firstMonthPayment:0, activationFee:0, simFee:0, paymentMethod: payMethodFromForm('pa'), commission:0, _rmb: rmbFromForm('pa'), _split: splitFromForm('pa'),
    notes:document.getElementById('pa_notes').value.trim(),
    company: document.getElementById('pa_company_group').dataset.selected || '',
    svcCarrierType: document.getElementById('pa_svcCarrierType_group').dataset.selected || '',
  };
  const reason = ext ? 'extension' : prepaidAssignMode==='prepaid_change' ? 'plan_change' : (prepaidAssignMode==='recharge' ? 'recharge' : 'downgraded_to_prepaid');
  const saved = setActiveSubscription(prepaidAssignCustomerId, svcData, reason);
  if(ext) portStampStore(saved.id);
  saveDB(DB);
  closeAllModals();
  toast(t('toast.orderSaved'));
  openCustomerDetail(prepaidAssignCustomerId);
  renderPage(currentPage);
  renderNav();
});

/* ---------------- CANCEL SUBSCRIPTION ---------------- */
let cancelSubCustomerId = null;
function openCancelSubModal(customerId){
  const current = activeSubscriptionFor(customerId);
  cancelSubCustomerId = customerId;
  document.getElementById('cancelSubCurrentPlan').innerHTML = current
    ? `${t('detail.currentPlan')}: <b>${planLabel(current)}</b>`
    : `<i>${t('detail.noActiveSubscription')}</i>`;
  document.getElementById('cs_cancelReason').value = 'cancelled';
  document.getElementById('cs_cancelNotes').value = '';
  document.getElementById('cancelSubModalOverlay').classList.add('show');
}
document.getElementById('confirmCancelSubBtn').addEventListener('click', ()=>{
  if(!cancelSubCustomerId) return;
  const reason = document.getElementById('cs_cancelReason').value;
  const notes = document.getElementById('cs_cancelNotes').value.trim();
  const snap = undoSnapshot([cancelSubCustomerId]);
  const ended = endActiveSubscription(cancelSubCustomerId, reason);
  if(notes) ended.forEach(s=> s.notes = (s.notes ? s.notes+' — ' : '')+notes);
  saveDB(DB);
  closeAllModals();
  const cn = (getCustomer(cancelSubCustomerId)||{}).name||'';
  rememberCancelUndo(cancelSubCustomerId, snap);
  offerUndo((LANG==='zh' ? '已取消订阅 — ' : 'Subscription cancelled — ')+cn, snap);
  openCustomerDetail(cancelSubCustomerId);
  renderPage(currentPage);
  renderNav();
});

