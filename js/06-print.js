/* 365Himobile CRM - js/06-print.js: Print templates and printing.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* ================= PRINT TEMPLATES & AUTO-FILL PRINTING ================= */

/* merge fields available for placement on a template */
const MERGE_FIELDS = [
  ['customer.name', {zh:'客户姓名', en:'Customer name'}],
  ['customer.dob', {zh:'出生日期', en:'Date of birth'}],
  ['customer.dobShort', {zh:'出生日期（6位 YYMMDD）', en:'Date of birth (6-digit YYMMDD)'}],
  ['customer.age', {zh:'年龄', en:'Age'}],
  ['customer.nationality', {zh:'国籍', en:'Nationality'}],
  ['customer.idType', {zh:'证件类型', en:'ID type'}],
  ['customer.idNumber', {zh:'证件号码', en:'ID number'}],
  ['customer.idExpiry', {zh:'证件有效期', en:'ID expiry date'}],
  ['customer.phone', {zh:'联系电话', en:'Phone number'}],
  ['customer.phoneDash', {zh:'联系电话（010-1234-5678）', en:'Phone (010-1234-5678)'}],
  ['customer.kakao', {zh:'KakaoTalk', en:'KakaoTalk ID'}],
  ['customer.wechat', {zh:'微信', en:'WeChat'}],
  ['customer.address', {zh:'地址', en:'Address'}],
  ['customer.occupation', {zh:'职业', en:'Occupation'}],
  ['customer.workplace', {zh:'工作单位', en:'Workplace'}],
  ['customer.carrierType', {zh:'通信网 (SKT/KT)', en:'Carrier network (SKT/KT)'}],
  ['customer.planType', {zh:'业务类型 (업무구분)', en:'Plan type (업무구분)'}],
  ['customer.branchOffice', {zh:'接收处管理编码', en:'Branch office code'}],
  ['service.carrier', {zh:'通信社', en:'Carrier'}],
  ['service.plan', {zh:'套餐名称', en:'Plan'}],
  ['service.number', {zh:'电话号码', en:'Phone number (service)'}],
  ['service.usimNumber', {zh:'USIM 일련번호', en:'USIM serial number'}],
  ['service.activationDate', {zh:'开通日期', en:'Activation date'}],
  ['service.expiryDate', {zh:'到期日期', en:'Expiry date'}],
  ['service.durationDays', {zh:'合同时长（天）', en:'Duration (days)'}],
  ['store.name', {zh:'门店名称', en:'Store name'}],
  ['today.date', {zh:'今天日期', en:"Today's date"}],
  ['today.year', {zh:'今天 · 年', en:'Today · year'}],
  ['today.month', {zh:'今天 · 月', en:'Today · month'}],
  ['today.day', {zh:'今天 · 日', en:'Today · day'}],
  ['freeze.dates', {zh:'暂停日期（2026.12.20 ~ 2027.02.18）', en:'Freeze dates (2026.12.20 ~ 2027.02.18)'}],
  ['freeze.start', {zh:'暂停开始日', en:'Freeze from'}],
  ['freeze.end', {zh:'暂停结束（恢复使用日）', en:'Freeze to (SIM works again)'}],
  ['freeze.days', {zh:'暂停天数', en:'Freeze days'}],
  ['freeze.copyText', {zh:'暂停复制文字', en:'Freeze copy text'}],
  ['custom.text', {zh:'自定义文字', en:'Custom text'}],
];
function mergeFieldLabel(key){ const f = MERGE_FIELDS.find(m=>m[0]===key); return f ? (f[1][LANG]||f[1].zh) : key; }
/* Formats an ISO date (YYYY-MM-DD) as a 6-digit YYMMDD string, as used on Korean ID-style forms */
function toYYMMDD(isoDate){
  if(!isoDate) return '';
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m) return '';
  return m[1].slice(2)+m[2]+m[3];
}
function resolveMergeValue(key, customer, service, customText){
  if(!key) return ''; // a field with no data chosen yet prints blank instead of breaking the preview
  if(key==='custom.text') return customText || '';
  if(key==='store.name') return '365Himobile';
  // a freeze form prints its own form date (the day of the freeze, or the date staff chose)
  const today = service && service._freeze ? freezeFormDate(service._freeze) : todayISO();
  if(key==='today.date') return today;
  if(key==='customer.dobShort') return toYYMMDD(customer?.dob);
  if(key==='today.year' || key==='today.month' || key==='today.day'){ const d = today; return key==='today.year' ? d.slice(0,4) : (key==='today.month' ? d.slice(5,7) : d.slice(8,10)); }
  if(key==='customer.phoneDash'){ const x = String(customer?.phone||'').replace(/\D/g,''); return x.length===11 ? `${x.slice(0,3)}-${x.slice(3,7)}-${x.slice(7)}` : (x.length===10 ? `${x.slice(0,3)}-${x.slice(3,6)}-${x.slice(6)}` : String(customer?.phone||'')); }
  if(key.startsWith('freeze.')){
    // only on a freeze form print (the freeze is passed along on the plan as _freeze)
    const f = service && service._freeze; if(!f) return '';
    const dot = s=> String(s||'').slice(0,10).replace(/-/g,'.');
    if(key==='freeze.dates') return `${dot(f.startDate)} ~ ${dot(f.endDate)}`;
    if(key==='freeze.start') return dot(f.startDate);
    if(key==='freeze.end') return dot(f.endDate);
    if(key==='freeze.days') return String(freezeDays(f));
    if(key==='freeze.copyText') return freezeCopyText(customer||{}, f);
    return '';
  }
  const [scope, field] = key.split('.');
  const obj = scope==='customer' ? customer : (scope==='service' ? service : null);
  if(!obj) return '';
  if(scope==='customer' && field==='age'){ const a = calcAge(obj.dob); return a===null?'':String(a); }
  if(scope==='customer' && field==='idType') return t('idtype.'+obj.idType) || obj.idType || '';
  let v = obj[field];
  return v==null ? '' : String(v);
}

/* 프리티텔레콤 (Preeti Telecom) prepaid application form — seeded print template.
   Address and data plan are fixed per store policy; only the fields below are editable per customer.
   All fields share one font size for a consistent, aligned look, and are printed in ALL CAPS. */
function buildPreetiTemplate(){
  const fs = PREETI_FIELD_FONT_SIZE;
  return {
    id:'tpl_preeti_3m',
    name:'프리티텔레콤 · 선불 3개월 충전 신청서',
    carrier:'프리티텔레콤',
    imageDataUrl: PREETI_TEMPLATE_IMAGE_URL, // swapped for the embedded data: URL as soon as it loads (inlinePreetiImage)
    fields:[
      {id:'fld_p1', dataKey:'customer.planType',    x:53, y:7.9,  fontSize:fs, customText:''},
      {id:'fld_p2', dataKey:'customer.carrierType', x:28, y:3.9,  fontSize:fs, customText:''},
      {id:'fld_p3', dataKey:'customer.name',        x:27, y:14.3, fontSize:fs, customText:''},
      {id:'fld_p4', dataKey:'customer.dobShort',    x:73, y:14.3, fontSize:fs, customText:''},
      {id:'fld_p5', dataKey:'customer.idNumber',    x:78, y:17.3, fontSize:fs, customText:''},
      {id:'fld_p6', dataKey:'custom.text',          x:27, y:19.3, fontSize:fs, customText:PREETI_FIXED_ADDRESS},
      {id:'fld_p7', dataKey:'customer.nationality', x:66, y:19.3, fontSize:fs, customText:''},
      {id:'fld_p8', dataKey:'custom.text',          x:68, y:29.0, fontSize:fs, customText:PREETI_FIXED_PLAN},
      {id:'fld_p9', dataKey:'customer.branchOffice',x:10, y:96.2, fontSize:fs, customText:''},
      {id:'fld_p10',dataKey:'service.usimNumber',   x:27, y:29.2, fontSize:fs, customText:''},
      {id:'fld_p11',dataKey:'customer.name',        x:68, y:83.6, fontSize:fs, customText:''},
      {id:'fld_p12',dataKey:'customer.name',        x:68, y:91.0, fontSize:fs, customText:''},
      // the 5 REQUIRED (필수) consent checkboxes — auto-marked since the store already
      // walks the customer through these in person before printing; the 2 optional (선택)
      // consent items further down are left blank and still need an actual choice
      {id:'fld_chk1',dataKey:'custom.text', x:77.5, y:51.2, fontSize:11, customText:'✓'},
      {id:'fld_chk2',dataKey:'custom.text', x:77.5, y:54.2, fontSize:11, customText:'✓'},
      {id:'fld_chk3',dataKey:'custom.text', x:77.5, y:57.2, fontSize:11, customText:'✓'},
      {id:'fld_chk4',dataKey:'custom.text', x:77.5, y:60.7, fontSize:11, customText:'✓'},
      {id:'fld_chk5',dataKey:'custom.text', x:77.5, y:64.2, fontSize:11, customText:'✓'},
    ]
  };
}
/* Only create the built-in template if it doesn't exist yet — never overwrite it on reload,
   otherwise any manual edits made in the template editor would be lost every time the app loads. */
function ensurePreetiTemplate(db){
  if(!db.templates) db.templates = [];
  const exists = db.templates.some(tp=>tp.id==='tpl_preeti_3m');
  if(!exists) db.templates.push(buildPreetiTemplate());
  inlinePreetiImage(db);
  ensureFreezeTemplates(db); // Freeze SIM forms (KT M mobile, KT skylife) — added once
}
/* Converts the built-in template's image from the file link to the same embedded data: URL
   format it has always been stored in, so what's saved (and synced to the other computers)
   is exactly as before. The link itself already displays and prints fine meanwhile. */
let preetiInlineInFlight = false;
function inlinePreetiImage(db){
  const tp = (db.templates||[]).find(x=>x.id==='tpl_preeti_3m');
  if(!tp || tp.imageDataUrl!==PREETI_TEMPLATE_IMAGE_URL || preetiInlineInFlight) return;
  preetiInlineInFlight = true;
  fetch(PREETI_TEMPLATE_IMAGE_URL).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.blob(); })
    .then(blob=> new Promise((res,rej)=>{ const fr = new FileReader(); fr.onload=()=>res(fr.result); fr.onerror=rej; fr.readAsDataURL(blob); }))
    .then(dataUrl=>{
      const cur = (DB.templates||[]).find(x=>x.id==='tpl_preeti_3m');
      if(cur && cur.imageDataUrl===PREETI_TEMPLATE_IMAGE_URL){ cur.imageDataUrl = dataUrl; saveDB(DB); }
    })
    .catch(err=> console.warn('Could not load preeti-template.jpg (template still works via the file link):', err.message))
    .finally(()=>{ preetiInlineInFlight = false; });
}

/* ---------------- templates: list page ---------------- */
/* Information-change templates ("purpose"==='idChange') are the 2-page Passport → ARC form —
   kept out of every GENERAL template picker (new customer signup, quick print on a service
   card) so they never show up by accident there, which used to be exactly the confusing
   mix-up: uploading an Information-change form made it appear as a choice when adding a
   brand new customer, with no way to tell the two apart in that dropdown.
   Each Information-change template is ONE record holding BOTH pages (imageDataUrl/fields for
   page 1, imageDataUrl2/fields2 for page 2) uploaded together — originally this was two
   separate template records (purpose 'idChangePage1' / 'idChangePage2') paired up by matching
   carrier text, which was confusing and error-prone (e.g. uploading page 2 without carefully
   re-picking "page 2" in the dropdown just left it as a general template). migrateIdChangeTemplatePairs()
   below folds any old-style pair still on file into the new single-record shape. */
function isIdChangeTemplatePurpose(purpose){ return purpose==='idChange' || purpose==='idChangePage1' || purpose==='idChangePage2'; }
function getGeneralTemplates(){ return DB.templates.filter(tp=>!isIdChangeTemplatePurpose(tp.purpose) && tp.purpose!=='freeze'); }
function getIdChangeTemplates(){ return DB.templates.filter(tp=>isIdChangeTemplatePurpose(tp.purpose)); }
/* One-time, idempotent upgrade of old-style idChangePage1/idChangePage2 template pairs (two
   separate records, matched by carrier) into the new single-record shape (one 'idChange'
   template holding both pages). Safe to call on every load — once there are no more
   'idChangePage1'/'idChangePage2' records left, it's a no-op. */
function migrateIdChangeTemplatePairs(db){
  if(!db.templates) return;
  const page1s = db.templates.filter(t=>t.purpose==='idChangePage1');
  const page2s = db.templates.filter(t=>t.purpose==='idChangePage2');
  if(!page1s.length && !page2s.length) return;
  const merged = [];
  const usedPage2Ids = new Set();
  page1s.forEach(p1=>{
    const p2 = page2s.find(p=> !usedPage2Ids.has(p.id) && (p.carrier||'').trim()===(p1.carrier||'').trim());
    if(p2) usedPage2Ids.add(p2.id);
    merged.push({
      id: p1.id, name: p1.name, carrier: p1.carrier||'', purpose:'idChange',
      imageDataUrl: p1.imageDataUrl, fields: p1.fields||[],
      imageDataUrl2: p2 ? p2.imageDataUrl : '', fields2: p2 ? (p2.fields||[]) : [],
    });
  });
  // Any leftover page-2 records with no matching page-1 (shouldn't normally happen, but
  // don't silently drop real uploaded data) become their own incomplete record missing page 1.
  page2s.filter(p2=>!usedPage2Ids.has(p2.id)).forEach(p2=>{
    merged.push({
      id: p2.id, name: p2.name, carrier: p2.carrier||'', purpose:'idChange',
      imageDataUrl:'', fields:[], imageDataUrl2: p2.imageDataUrl, fields2: p2.fields||[],
    });
  });
  const mergedIds = new Set([...page1s.map(t=>t.id), ...page2s.map(t=>t.id)]);
  db.templates = db.templates.filter(t=>!mergedIds.has(t.id)).concat(merged);
}
/* Templates list page — split into two clearly separate sections so the two kinds of form
   never look like one undifferentiated pile: general carrier application forms (used for
   every new signup / recharge / plan change print) versus Information-change forms (the
   Passport → ARC 2-page form, one pair per carrier, used only via "Information change" →
   print and never offered as a signup template). */
function renderTemplates(){
  const grid = document.getElementById('tplGrid');
  // Force #tplGrid itself into a plain vertical block layout. It was originally built to
  // hold one flat row of cards (hence its own grid/flex CSS in style.css, which we can't
  // edit here), but now holds whole sections stacked top to bottom instead, so its own
  // layout mode needs to be a simple column, not a multi-column grid/row.
  grid.style.display = 'block';
  grid.style.gridTemplateColumns = 'none';
  const cardHtml = tp => {
    // Information-change templates now hold both pages on one record — show a small
    // page-count note instead of the old "Page 1"/"Page 2" labels (those only existed
    // because each page used to be its own separate template record). Some carriers'
    // forms are genuinely only 1 page, so a single-page template is normal, not an error.
    let purposeNote = '';
    if(isIdChangeTemplatePurpose(tp.purpose)){
      const pageCount = (tp.imageDataUrl?1:0) + (tp.imageDataUrl2?1:0);
      purposeNote = ` · ${pageCount} ${LANG==='zh'?'页':(pageCount===1?'page':'pages')}`;
    }
    const fieldCount = (tp.fields?.length||0) + (tp.fields2?.length||0);
    const chips = [tp.carrier||'—', `${fieldCount} ${LANG==='zh'?'个字段':'fields'}`, purposeNote.replace(/^ · /,'')].filter(Boolean);
    return `<div class="tpl-card" data-open-tpl="${tp.id}" data-carrier="${escapeHtml(String(tp.carrier||'—').toUpperCase())}">
      <div class="tpl-thumb" style="background-image:url('${tp.imageDataUrl}')"></div>
      <div class="tpl-card-body">
        <div class="tpl-card-name">${escapeHtml(tp.name)}</div>
        <div class="tpl-card-meta">${chips.map((c,i)=>`<span class="tpl-chip${i===0?' tpl-chip-c':''}">${escapeHtml(c)}</span>`).join('')}</div>
        <span class="tpl-edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg><span>${tplText('edit')}</span></span>
      </div>
    </div>`;
  };
  // #tplGrid itself may already carry a CSS grid/flex layout from style.css (we can't see
  // or edit that file here). Since this innerHTML now inserts several top-level sibling
  // blocks (title/desc/inner-grid, twice) instead of one flat list of cards, each of those
  // siblings would otherwise be treated as a single item of #tplGrid's own layout — e.g.
  // squeezed into one column if the parent is a multi-column grid. "grid-column:1/-1" makes
  // a block span every column when the parent is a grid; "width:100%" + "flex:1 1 100%"
  // covers the case where the parent is a flex row instead. display:block overrides either
  // parent treating these as inline/flex items. Together this is defensive against whichever
  // layout #tplGrid actually has.
  const spanAll = 'display:block;width:100%;grid-column:1/-1;flex:1 1 100%;';
  const gridStyle = `${spanAll}display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;`;
  const generalCards = getGeneralTemplates().map(cardHtml).join('');
  const idChangeCards = getIdChangeTemplates().map(cardHtml).join('');
  const freezeCards = getFreezeTemplates().map(cardHtml).join('');
  grid.innerHTML = `
    <div class="section-title" style="${spanAll}margin-bottom:4px;">${t('tpl.section.general')}</div>
    <div class="section-desc" style="${spanAll}margin-bottom:12px;">${t('tpl.section.generalDesc')}</div>
    <div style="${gridStyle}">
      ${generalCards}
      <div class="tpl-new-card" id="tplNewCardGeneral"><div style="font-size:28px;">＋</div><div>${t('tpl.upload')}</div></div>
    </div>
    <div class="form-hr" style="${spanAll}margin:24px 0;"></div>
    <div class="section-title" style="${spanAll}margin-bottom:4px;">${t('tpl.section.idChange')}</div>
    <div class="section-desc" style="${spanAll}margin-bottom:12px;">${t('tpl.section.idChangeDesc')}</div>
    <div style="${gridStyle}">
      ${idChangeCards}
      <div class="tpl-new-card" id="tplNewCardIdChange"><div style="font-size:28px;">＋</div><div>${t('tpl.upload')}</div></div>
    </div>
    <div class="form-hr" style="${spanAll}margin:24px 0;"></div>
    <div class="section-title" style="${spanAll}margin-bottom:4px;">${t('tpl.section.freeze')}</div>
    <div class="section-desc" style="${spanAll}margin-bottom:12px;">${t('tpl.section.freezeDesc')}</div>
    <div style="${gridStyle}">
      ${freezeCards}
      <div class="tpl-new-card" id="tplNewCardFreeze"><div style="font-size:28px;">＋</div><div>${t('tpl.upload')}</div></div>
    </div>
  `;
  document.getElementById('tplNewCardGeneral').addEventListener('click', ()=> openTemplateEditor(null));
  document.getElementById('tplNewCardIdChange').addEventListener('click', ()=> openTemplateEditor(null, 'idChange'));
  document.getElementById('tplNewCardFreeze').addEventListener('click', ()=> openTemplateEditor(null, 'freeze'));
  grid.querySelectorAll('[data-open-tpl]').forEach(el=> el.addEventListener('click', ()=> openTemplateEditor(getTemplate(el.getAttribute('data-open-tpl')))));
  renderTemplateToolbar(grid);
  applyTemplateFilter();
}
/* Search box + carrier chips above the template cards. The filter just shows/hides cards,
   so typing never rebuilds the page (and never loses the cursor). */
const tplFilter = {q:'', carrier:''};
const TPL_TX = {en:{search:'Search templates…',all:'All',edit:'Edit fields',count:'templates',none:'No template matches your search.'},
                zh:{search:'搜索模板…',all:'全部',edit:'编辑字段',count:'个模板',none:'没有符合条件的模板。'},
                ko:{search:'템플릿 검색…',all:'전체',edit:'필드 편집',count:'개 템플릿',none:'검색 결과가 없습니다.'}};
function tplText(k){ return (TPL_TX[LANG]||TPL_TX.en)[k]; }
function renderTemplateToolbar(grid){
  const carriers = [...new Set([...grid.querySelectorAll('.tpl-card')].map(c=>c.dataset.carrier).filter(Boolean))].sort();
  if(tplFilter.carrier && !carriers.includes(tplFilter.carrier)) tplFilter.carrier = '';
  let tb = document.getElementById('tplBar');
  if(!tb){ tb = document.createElement('div'); tb.id = 'tplBar'; tb.className = 'tpl-bar'; grid.parentNode.insertBefore(tb, grid); }
  tb.innerHTML = `<input type="search" id="tplSearch" class="tpl-search" autocomplete="off" placeholder="${escapeHtml(tplText('search'))}"><div class="tpl-chips" id="tplChips">${
    ['',...carriers].map(k=>`<button type="button" class="tpl-fchip${tplFilter.carrier===k?' on':''}" data-tpl-carrier="${escapeHtml(k)}">${escapeHtml(k||tplText('all'))}</button>`).join('')
  }</div><span class="tpl-count" id="tplCount"></span>`;
  const inp = tb.querySelector('#tplSearch'); inp.value = tplFilter.q;
  inp.addEventListener('input', ()=>{ tplFilter.q = inp.value; applyTemplateFilter(); });
  tb.querySelectorAll('[data-tpl-carrier]').forEach(b=> b.addEventListener('click', ()=>{
    tplFilter.carrier = b.dataset.tplCarrier;
    tb.querySelectorAll('[data-tpl-carrier]').forEach(x=> x.classList.toggle('on', x===b));
    applyTemplateFilter();
  }));
}
function applyTemplateFilter(){
  const grid = document.getElementById('tplGrid'); if(!grid) return;
  const q = tplFilter.q.toLowerCase(); let n = 0;
  grid.querySelectorAll('.tpl-card').forEach(c=>{
    const nm = (c.querySelector('.tpl-card-name')||{}).textContent||'', mt = c.dataset.carrier||'';
    const show = (!q || (nm+' '+mt).toLowerCase().includes(q)) && (!tplFilter.carrier || mt===tplFilter.carrier);
    c.style.display = show ? '' : 'none'; if(show) n++;
  });
  const cnt = document.getElementById('tplCount'); if(cnt) cnt.textContent = n+' '+tplText('count');
  let em = document.getElementById('tplEmpty');
  if(!n){ if(!em){ em = document.createElement('div'); em.id = 'tplEmpty'; em.className = 'tpl-empty'; grid.parentNode.insertBefore(em, grid.nextSibling); } em.textContent = tplText('none'); }
  else if(em) em.remove();
}
function getTemplate(id){ return DB.templates.find(t=>t.id===id); }

/* ---------------- template editor ---------------- */
let editingTemplateId = null;
let editorFields = [];       // working copy of fields while editing — page 1
let editorImageDataUrl = '';
let selectedFieldId = null;
let draggingFieldId = null;
// Page 2 — only used/visible when "Use for" = Information change. Kept as a second,
// parallel set of state (rather than an array of pages) since there are always exactly
// two pages for this form and it keeps every function below a direct mirror of the
// page-1 version instead of a more abstract, harder-to-follow loop.
let editorFields2 = [];
let editorImageDataUrl2 = '';
let selectedFieldId2 = null;
let draggingFieldId2 = null;

/* index.html only ships the single-page editor (upload zone + canvas + field list) since
   that's all templates used to need. Since that file isn't editable in this environment, the
   Page 2 editor is built once at runtime by cloning the page-1 editor's own DOM (so it always
   matches its styling exactly) and renaming every cloned id with a "_p2" suffix, then wiring
   fresh event listeners onto the clone. */
function ensureIdChangePage2Editor(){
  if(document.getElementById('tplPage2Section')) return;
  const origUZ = document.getElementById('tplUploadZone');
  const origEW = document.getElementById('tplEditorWrap');
  if(!origUZ || !origEW) return;

  const section = document.createElement('div');
  section.id = 'tplPage2Section';
  section.style.display = 'none';
  section.innerHTML = `<div class="form-hr" style="margin:20px 0 14px;"></div>
    <div id="tplPage2Label" style="font-weight:700;font-size:13px;margin-bottom:10px;"></div>`;

  const uz2 = origUZ.cloneNode(true);
  uz2.id = 'tplUploadZone_p2';
  uz2.classList.remove('drag');
  uz2.querySelectorAll('[id]').forEach(el=>{ el.id = el.id+'_p2'; });
  section.appendChild(uz2);

  const ew2 = origEW.cloneNode(true);
  ew2.id = 'tplEditorWrap_p2';
  ew2.style.display = 'none';
  ew2.querySelectorAll('[id]').forEach(el=>{ el.id = el.id+'_p2'; });
  const canvas2 = ew2.querySelector('#tplCanvas_p2');
  if(canvas2) canvas2.innerHTML = '';
  const list2 = ew2.querySelector('#tplFieldList_p2');
  if(list2) list2.innerHTML = '';
  section.appendChild(ew2);

  origEW.insertAdjacentElement('afterend', section);

  const input2 = uz2.querySelector('input[type="file"]') || (()=>{
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*'; i.style.display = 'none'; i.id = 'tplImageInput_p2';
    section.appendChild(i);
    return i;
  })();
  input2.addEventListener('change', e=>{ if(e.target.files[0]) loadTplImage2(e.target.files[0]); });
  uz2.addEventListener('click', ()=> input2.click());
  uz2.addEventListener('dragover', e=>{ e.preventDefault(); uz2.classList.add('drag'); });
  uz2.addEventListener('dragleave', ()=> uz2.classList.remove('drag'));
  uz2.addEventListener('drop', e=>{ e.preventDefault(); uz2.classList.remove('drag'); if(e.dataTransfer.files[0]) loadTplImage2(e.dataTransfer.files[0]); });

  const changeBtn2 = ew2.querySelector('#tplChangeImageBtn_p2');
  if(changeBtn2){
    changeBtn2.addEventListener('click', ()=>{
      editorImageDataUrl2 = ''; editorFields2 = [];
      uz2.style.display = '';
      ew2.style.display = 'none';
    });
  }
  if(canvas2){
    document.addEventListener('mousemove', e=>{
      if(!draggingFieldId2) return;
      const rect = canvas2.getBoundingClientRect();
      const f = editorFields2.find(f=>f.id===draggingFieldId2);
      if(!f) return;
      f.x = Math.min(100,Math.max(0, ((e.clientX-rect.left)/rect.width*100)));
      f.y = Math.min(100,Math.max(0, ((e.clientY-rect.top)/rect.height*100)));
      const chip = canvas2.querySelector(`[data-field-chip2="${draggingFieldId2}"]`);
      if(chip){ chip.style.left = f.x+'%'; chip.style.top = f.y+'%'; }
    });
  }
  document.addEventListener('mouseup', ()=>{ draggingFieldId2 = null; });
}

/* The "Use for" dropdown used to offer 3 choices (general / Information-change page 1 /
   Information-change page 2) baked into index.html. Since an Information-change template is
   now a single record holding both pages, it's simplified here to just 2 choices. */
function ensureTplPurposeOptions(){
  const sel = document.getElementById('tpl_purpose');
  if(!sel) return;
  // Rebuilding the two <option> labels every call keeps them correct after a language
  // switch (they carry no data-i18n attribute of their own, since they replace index.html's
  // original static 3-option list, so the normal data-i18n refresh loop never touches them).
  const current = sel.value;
  sel.innerHTML = `<option value="">${t('tpl.purpose.general')}</option><option value="idChange">${t('tpl.purpose.idChange')}</option><option value="freeze">${t('tpl.purpose.freeze')}</option>`;
  sel.value = (current==='idChange' || current==='freeze') ? current : '';
  if(sel.dataset.simplified==='1') return; // listener already attached — only re-done once
  sel.dataset.simplified = '1';
  sel.addEventListener('change', e=>{
    const sec = document.getElementById('tplPage2Section');
    if(sec) sec.style.display = e.target.value==='idChange' ? '' : 'none';
  });
}

function openTemplateEditor(tpl, defaultPurpose){
  ensureIdChangePage2Editor();
  ensureTplPurposeOptions();
  const label2 = document.getElementById('tplPage2Label');
  if(label2) label2.textContent = t('tpl.page2Label');

  editingTemplateId = tpl ? tpl.id : null;
  editorFields = tpl ? JSON.parse(JSON.stringify(tpl.fields||[])) : [];
  editorImageDataUrl = tpl ? (tpl.imageDataUrl||'') : '';
  selectedFieldId = null;
  editorFields2 = tpl ? JSON.parse(JSON.stringify(tpl.fields2||[])) : [];
  editorImageDataUrl2 = tpl ? (tpl.imageDataUrl2||'') : '';
  selectedFieldId2 = null;

  document.getElementById('templateEditorTitle').textContent = tpl ? t('tpl.editor.edit') : t('tpl.editor.new');
  document.getElementById('tpl_name').value = tpl?.name || '';
  document.getElementById('tpl_carrier').value = tpl?.carrier || '';
  // "+" from the Information-change section pre-selects it so staff don't have to
  // remember to switch "Use for" away from the general-form default every single time.
  const purpose = tpl?.purpose || defaultPurpose || '';
  document.getElementById('tpl_purpose').value = isIdChangeTemplatePurpose(purpose) ? 'idChange' : (purpose==='freeze' ? 'freeze' : '');
  document.getElementById('tplDeleteBtn').style.display = tpl ? '' : 'none';

  if(editorImageDataUrl){
    document.getElementById('tplUploadZone').style.display = 'none';
    document.getElementById('tplEditorWrap').style.display = 'flex';
    renderTplCanvas();
  } else {
    document.getElementById('tplUploadZone').style.display = '';
    document.getElementById('tplEditorWrap').style.display = 'none';
  }

  const page2Section = document.getElementById('tplPage2Section');
  const isIdChange = isIdChangeTemplatePurpose(purpose);
  if(page2Section) page2Section.style.display = isIdChange ? '' : 'none';
  if(editorImageDataUrl2){
    document.getElementById('tplUploadZone_p2').style.display = 'none';
    document.getElementById('tplEditorWrap_p2').style.display = 'flex';
    renderTplCanvas2();
  } else {
    document.getElementById('tplUploadZone_p2').style.display = '';
    document.getElementById('tplEditorWrap_p2').style.display = 'none';
  }

  document.getElementById('templateEditorOverlay').classList.add('show');
}
function renderTplCanvas(){
  const canvas = document.getElementById('tplCanvas');
  canvas.style.backgroundImage = `url('${editorImageDataUrl}')`;
  canvas.innerHTML = `<img src="${editorImageDataUrl}" id="tplCanvasImg">` + editorFields.map(f=>`
    <div class="tpl-field-chip ${f.id===selectedFieldId?'selected':''}" data-field-chip="${f.id}" style="left:${f.x}%;top:${f.y}%;font-size:${(f.fontSize||11)}px;">${mergeFieldLabel(f.dataKey)}</div>
  `).join('');
  renderTplFieldList();
  // click to add new field
  canvas.onclick = (e)=>{
    if(e.target.closest('[data-field-chip]')) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX-rect.left)/rect.width*100).toFixed(2);
    const y = ((e.clientY-rect.top)/rect.height*100).toFixed(2);
    const f = {id:uid('fld'), dataKey:'customer.name', x:Number(x), y:Number(y), fontSize:12, customText:''};
    editorFields.push(f);
    selectedFieldId = f.id;
    renderTplCanvas();
  };
  canvas.querySelectorAll('[data-field-chip]').forEach(chip=>{
    chip.addEventListener('mousedown', e=>{
      e.stopPropagation();
      draggingFieldId = chip.getAttribute('data-field-chip');
      selectedFieldId = draggingFieldId;
      renderTplCanvas();
    });
  });
}
document.getElementById('tplCanvas')?.addEventListener('mousemove', e=>{
  if(!draggingFieldId) return;
  const canvas = document.getElementById('tplCanvas');
  const rect = canvas.getBoundingClientRect();
  const f = editorFields.find(f=>f.id===draggingFieldId);
  if(!f) return;
  f.x = Math.min(100,Math.max(0, ((e.clientX-rect.left)/rect.width*100)));
  f.y = Math.min(100,Math.max(0, ((e.clientY-rect.top)/rect.height*100)));
  const chip = canvas.querySelector(`[data-field-chip="${draggingFieldId}"]`);
  if(chip){ chip.style.left = f.x+'%'; chip.style.top = f.y+'%'; }
});
document.addEventListener('mouseup', ()=>{ draggingFieldId = null; });

function renderTplFieldList(){
  const list = document.getElementById('tplFieldList');
  if(!editorFields.length){ list.innerHTML = `<div class="tpl-hint">${t('tpl.noFields')}</div>`; return; }
  list.innerHTML = editorFields.map(f=>`
    <div class="tpl-field-list-item ${f.id===selectedFieldId?'selected':''}" data-select-field="${f.id}">
      <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
        <select data-set-key="${f.id}" style="width:100%;padding:5px 6px;border-radius:6px;border:1px solid var(--border);font-size:12px;">
          ${MERGE_FIELDS.map(([k,l])=>`<option value="${k}" ${f.dataKey===k?'selected':''}>${l[LANG]||l.zh}</option>`).join('')}
        </select>
        ${f.dataKey==='custom.text' ? `<input data-set-text="${f.id}" placeholder="${LANG==='zh'?'输入文字':'Enter text'}" value="${escapeHtml(f.customText||'')}" style="width:100%;padding:5px 6px;border-radius:6px;border:1px solid var(--border);font-size:12px;">` : ''}
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="font-size:11px;color:var(--text-soft);">${LANG==='zh'?'字号':'Size'}</span>
          <input type="number" data-set-size="${f.id}" value="${f.fontSize||12}" min="6" max="40" style="width:56px;padding:4px 6px;border-radius:6px;border:1px solid var(--border);font-size:12px;">
          <button class="btn btn-sm btn-danger" data-del-field="${f.id}" style="margin-left:auto;">✕</button>
        </div>
      </div>
    </div>`).join('');
  list.querySelectorAll('[data-select-field]').forEach(el=> el.addEventListener('click', (e)=>{ if(e.target.closest('select,input,button')) return; selectedFieldId = el.getAttribute('data-select-field'); renderTplCanvas(); }));
  list.querySelectorAll('[data-set-key]').forEach(el=> el.addEventListener('change', e=>{ const f=editorFields.find(f=>f.id===el.getAttribute('data-set-key')); f.dataKey = el.value; renderTplCanvas(); }));
  list.querySelectorAll('[data-set-text]').forEach(el=> el.addEventListener('input', e=>{ const f=editorFields.find(f=>f.id===el.getAttribute('data-set-text')); f.customText = el.value; }));
  list.querySelectorAll('[data-set-size]').forEach(el=> el.addEventListener('input', e=>{ const f=editorFields.find(f=>f.id===el.getAttribute('data-set-size')); f.fontSize = Number(el.value)||12; renderTplCanvas(); }));
  list.querySelectorAll('[data-del-field]').forEach(el=> el.addEventListener('click', e=>{ editorFields = editorFields.filter(f=>f.id!==el.getAttribute('data-del-field')); if(selectedFieldId===el.getAttribute('data-del-field')) selectedFieldId=null; renderTplCanvas(); }));
}

/* Page 2 mirrors of renderTplCanvas/renderTplFieldList/loadTplImage above — same behavior,
   operating on the editorFields2/editorImageDataUrl2/selectedFieldId2 state and the cloned
   "_p2" DOM elements built by ensureIdChangePage2Editor(). */
function renderTplCanvas2(){
  const canvas = document.getElementById('tplCanvas_p2');
  if(!canvas) return;
  canvas.style.backgroundImage = `url('${editorImageDataUrl2}')`;
  canvas.innerHTML = `<img src="${editorImageDataUrl2}" id="tplCanvasImg_p2">` + editorFields2.map(f=>`
    <div class="tpl-field-chip ${f.id===selectedFieldId2?'selected':''}" data-field-chip2="${f.id}" style="left:${f.x}%;top:${f.y}%;font-size:${(f.fontSize||11)}px;">${mergeFieldLabel(f.dataKey)}</div>
  `).join('');
  renderTplFieldList2();
  canvas.onclick = (e)=>{
    if(e.target.closest('[data-field-chip2]')) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX-rect.left)/rect.width*100).toFixed(2);
    const y = ((e.clientY-rect.top)/rect.height*100).toFixed(2);
    const f = {id:uid('fld'), dataKey:'customer.name', x:Number(x), y:Number(y), fontSize:12, customText:''};
    editorFields2.push(f);
    selectedFieldId2 = f.id;
    renderTplCanvas2();
  };
  canvas.querySelectorAll('[data-field-chip2]').forEach(chip=>{
    chip.addEventListener('mousedown', e=>{
      e.stopPropagation();
      draggingFieldId2 = chip.getAttribute('data-field-chip2');
      selectedFieldId2 = draggingFieldId2;
      renderTplCanvas2();
    });
  });
}
function renderTplFieldList2(){
  const list = document.getElementById('tplFieldList_p2');
  if(!list) return;
  if(!editorFields2.length){ list.innerHTML = `<div class="tpl-hint">${t('tpl.noFields')}</div>`; return; }
  list.innerHTML = editorFields2.map(f=>`
    <div class="tpl-field-list-item ${f.id===selectedFieldId2?'selected':''}" data-select-field="${f.id}">
      <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
        <select data-set-key="${f.id}" style="width:100%;padding:5px 6px;border-radius:6px;border:1px solid var(--border);font-size:12px;">
          ${MERGE_FIELDS.map(([k,l])=>`<option value="${k}" ${f.dataKey===k?'selected':''}>${l[LANG]||l.zh}</option>`).join('')}
        </select>
        ${f.dataKey==='custom.text' ? `<input data-set-text="${f.id}" placeholder="${LANG==='zh'?'输入文字':'Enter text'}" value="${escapeHtml(f.customText||'')}" style="width:100%;padding:5px 6px;border-radius:6px;border:1px solid var(--border);font-size:12px;">` : ''}
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="font-size:11px;color:var(--text-soft);">${LANG==='zh'?'字号':'Size'}</span>
          <input type="number" data-set-size="${f.id}" value="${f.fontSize||12}" min="6" max="40" style="width:56px;padding:4px 6px;border-radius:6px;border:1px solid var(--border);font-size:12px;">
          <button class="btn btn-sm btn-danger" data-del-field="${f.id}" style="margin-left:auto;">✕</button>
        </div>
      </div>
    </div>`).join('');
  list.querySelectorAll('[data-select-field]').forEach(el=> el.addEventListener('click', (e)=>{ if(e.target.closest('select,input,button')) return; selectedFieldId2 = el.getAttribute('data-select-field'); renderTplCanvas2(); }));
  list.querySelectorAll('[data-set-key]').forEach(el=> el.addEventListener('change', e=>{ const f=editorFields2.find(f=>f.id===el.getAttribute('data-set-key')); f.dataKey = el.value; renderTplCanvas2(); }));
  list.querySelectorAll('[data-set-text]').forEach(el=> el.addEventListener('input', e=>{ const f=editorFields2.find(f=>f.id===el.getAttribute('data-set-text')); f.customText = el.value; }));
  list.querySelectorAll('[data-set-size]').forEach(el=> el.addEventListener('input', e=>{ const f=editorFields2.find(f=>f.id===el.getAttribute('data-set-size')); f.fontSize = Number(el.value)||12; renderTplCanvas2(); }));
  list.querySelectorAll('[data-del-field]').forEach(el=> el.addEventListener('click', e=>{ editorFields2 = editorFields2.filter(f=>f.id!==el.getAttribute('data-del-field')); if(selectedFieldId2===el.getAttribute('data-del-field')) selectedFieldId2=null; renderTplCanvas2(); }));
}
function loadTplImage2(file){
  const reader = new FileReader();
  reader.onload = e=>{
    editorImageDataUrl2 = e.target.result;
    document.getElementById('tplUploadZone_p2').style.display = 'none';
    document.getElementById('tplEditorWrap_p2').style.display = 'flex';
    renderTplCanvas2();
  };
  reader.readAsDataURL(file);
}

document.getElementById('tplImageInput').addEventListener('change', e=>{ if(e.target.files[0]) loadTplImage(e.target.files[0]); });
document.getElementById('tplUploadZone').addEventListener('click', ()=> document.getElementById('tplImageInput').click());
document.getElementById('tplUploadZone').addEventListener('dragover', e=>{ e.preventDefault(); document.getElementById('tplUploadZone').classList.add('drag'); });
document.getElementById('tplUploadZone').addEventListener('dragleave', ()=> document.getElementById('tplUploadZone').classList.remove('drag'));
document.getElementById('tplUploadZone').addEventListener('drop', e=>{ e.preventDefault(); document.getElementById('tplUploadZone').classList.remove('drag'); if(e.dataTransfer.files[0]) loadTplImage(e.dataTransfer.files[0]); });
document.getElementById('tplChangeImageBtn').addEventListener('click', ()=>{
  editorImageDataUrl = ''; editorFields = [];
  document.getElementById('tplUploadZone').style.display = '';
  document.getElementById('tplEditorWrap').style.display = 'none';
});
function loadTplImage(file){
  const reader = new FileReader();
  reader.onload = e=>{
    editorImageDataUrl = e.target.result;
    document.getElementById('tplUploadZone').style.display = 'none';
    document.getElementById('tplEditorWrap').style.display = 'flex';
    renderTplCanvas();
  };
  reader.readAsDataURL(file);
}
document.getElementById('tplSaveBtn').addEventListener('click', ()=>{
  const name = document.getElementById('tpl_name').value.trim();
  if(!name){ toast(LANG==='zh'?'请输入模板名称':'Please enter a template name'); return; }
  if(!editorImageDataUrl){ toast(LANG==='zh'?'请先上传表格图片':'Please upload a form image first'); return; }
  const purpose = document.getElementById('tpl_purpose').value;
  const isIdChange = purpose==='idChange';
  // Page 2 is optional — some carriers' Information-change form really is only 1 page.
  // doPrintIdChangePair / getIdChangeFormPairs below only print whichever pages exist.
  const data = {
    name, carrier:document.getElementById('tpl_carrier').value.trim(), purpose,
    imageDataUrl:editorImageDataUrl, fields:editorFields,
    imageDataUrl2: isIdChange ? editorImageDataUrl2 : '',
    fields2: isIdChange ? editorFields2 : [],
  };
  if(editingTemplateId){
    Object.assign(getTemplate(editingTemplateId), data);
  } else {
    data.id = uid('tpl');
    DB.templates.push(data);
  }
  saveDB(DB);
  closeAllModals();
  toast(t('toast.customerSaved'));
  renderTemplates();
});
document.getElementById('tplDeleteBtn').addEventListener('click', async ()=>{
  if(!editingTemplateId) return;
  if(!confirm(t('confirm.delete'))) return;
  const deletedId = editingTemplateId;
  DB.templates = DB.templates.filter(t=>t.id!==deletedId);
  saveDB(DB);
  // /api/sync is upsert-only by design (never deletes, to protect against an incomplete
  // sync payload wiping data) — so a deleted template needs this explicit call too, same
  // as deleting a customer, or it would just reappear on the next pull from any computer
  if(isSyncEnabled()){
    const base = getServerUrl();
    try{
      const res = await fetch(base+'/api/templates/'+deletedId, {method:'DELETE', headers: authHeaders()});
      if(!res.ok && res.status!==404) throw new Error('HTTP '+res.status);
      setOfflineBanner(false);
    }catch(err){
      console.warn('Could not delete template on the server — it may reappear after the next pull until this succeeds:', err.message);
      setOfflineBanner(true, err.message);
    }
  }
  closeAllModals();
  toast(t('toast.deleted'));
  renderTemplates();
});

/* ---------------- print preview & output ---------------- */
let previewCustomerId = null, previewServiceId = null;
function openPrintPreview(customerId, serviceId, preferredTemplateId){
  // Same separation as the signup template picker — this is for general per-service prints
  // (quick print, save & print on signup), never the Information-change pair.
  const generalTemplates = getGeneralTemplates();
  if(!generalTemplates.length){
    toast(LANG==='zh'?'请先在「打印模板」页面上传运营商表格':'Please upload a carrier form in Print Templates first');
    goTo('templates');
    return;
  }
  previewCustomerId = customerId; previewServiceId = serviceId;
  const sel = document.getElementById('pp_template');
  sel.innerHTML = generalTemplates.map(tp=>`<option value="${tp.id}">${escapeHtml(tp.name)}</option>`).join('');
  sel.value = preferredTemplateId && getTemplate(preferredTemplateId) && !isIdChangeTemplatePurpose(getTemplate(preferredTemplateId).purpose)
    ? preferredTemplateId : generalTemplates[0].id;
  document.getElementById('pp_showbg').checked = true;
  renderPrintPreviewArea();
  document.getElementById('printPreviewOverlay').classList.add('show');
}
document.getElementById('pp_template').addEventListener('change', renderPrintPreviewArea);
document.getElementById('pp_showbg').addEventListener('change', renderPrintPreviewArea);
function buildPrintPageHtml(tpl, customer, service, showBg){
  const fieldsHtml = tpl.fields.map(f=>{
    const val = resolveMergeValue(f.dataKey, customer, service, f.customText);
    // printed application forms are filled in all-caps by store convention
    let fs = f.fontSize||12, top = Number(f.y);
    // fields with a max width (maxW, % of the page) shrink long text to fit, staying centred
    if(f.maxW && val){ const room = f.maxW/100*794, len = String(val).length;
      if(len*fs*0.62 > room){ const nfs = Math.max(7, Math.floor(room/(len*0.62)*10)/10); top += (fs-nfs)*0.6/1123*100; fs = nfs; } }
    return `<div class="print-field" style="left:${f.x}%;top:${Math.round(top*100)/100}%;font-size:${fs}px;">${escapeHtml(String(val).toUpperCase())}</div>`;
  }).join('');
  const bgStyle = showBg ? `background-image:url('${tpl.imageDataUrl}');` : '';
  return `<div class="print-page ${showBg?'showbg':''}" style="${bgStyle}">${fieldsHtml}</div>`;
}
function renderPrintPreviewArea(){
  const tpl = getTemplate(document.getElementById('pp_template').value);
  if(!tpl) return;
  const customer = getCustomer(previewCustomerId);
  const service = getService(previewServiceId) || {};
  const showBg = document.getElementById('pp_showbg').checked;
  document.getElementById('printPreviewArea').innerHTML = buildPrintPageHtml(tpl, customer, service, showBg);
}
document.getElementById('pp_printBtn').addEventListener('click', ()=>{
  const tpl = getTemplate(document.getElementById('pp_template').value);
  if(!tpl) return;
  const customer = getCustomer(previewCustomerId);
  const service = getService(previewServiceId) || {};
  // printing always includes background image so it lines up with a blank page;
  // untick "include background" in the checkbox above if feeding pre-printed carrier paper.
  const showBg = document.getElementById('pp_showbg').checked;
  document.getElementById('printOverlay').innerHTML = buildPrintPageHtml(tpl, customer, service, showBg);
  setTimeout(()=> window.print(), 80);
});

/* quick print trigger from an existing service card (customer detail / orders) */
function quickPrintService(customerId, serviceId){
  const svc = getService(serviceId);
  if(!svc) return;
  const generalTemplates = getGeneralTemplates();
  if(!generalTemplates.length){
    toast(LANG==='zh'?'请先在「打印模板」页面上传运营商表格':'Please upload a carrier form in Print Templates first');
    goTo('templates');
    return;
  }
  const best = bestTemplateFor(generalTemplates, svc.company, svc.svcCarrierType || svc.carrier);
  const carrierMatch = best || generalTemplates.find(tp=> tp.carrier && svc.carrier && tp.carrier.trim()===svc.carrier.trim());
  openPrintPreview(customerId, serviceId, carrierMatch ? carrierMatch.id : generalTemplates[0].id);
}
/* Prints the ID change (Passport -> Resident Card) form as one continuous 2-page job —
   both pages use the same real, physical multi-page document, so they need to come out of
   the printer together as a single job, not as two separate individually-triggered prints.
   Different carriers have their own separate 2-page form, which is why each Information-
   change template still carries its own "carrier" field — but as of the single-record
   redesign, both pages now live on that ONE template, so there's no more cross-record
   pairing-by-carrier-text to get out of sync. */
let idChangePrintCustomerId = null;
/* Carrier forms aren't all 2 pages — some are genuinely just 1 page — so a template only
   needs page 1 to be printable here; page2 is included only when it was actually uploaded. */
function getIdChangeFormPairs(){
  return getIdChangeTemplates()
    .filter(tp=> tp.imageDataUrl) // page 1 is the only hard requirement
    .map(tp=> ({
      tp, name: tp.name||'',
      carrier: tp.carrier||'',
      page1: {imageDataUrl: tp.imageDataUrl, fields: tp.fields||[]},
      page2: tp.imageDataUrl2 ? {imageDataUrl: tp.imageDataUrl2, fields: tp.fields2||[]} : null,
    }));
}
function printIdChangeForm(customerId){
  const pairs = getIdChangeFormPairs();
  if(!pairs.length){
    toast(LANG==='zh'?'请先在「打印模板」页面上传信息变更申请表，并填写对应通信社':'Please upload the Information-change form in Print Templates first, with the matching carrier set');
    goTo('templates');
    return;
  }
  if(pairs.length===1){ doPrintIdChangePair(customerId, pairs[0]); return; }
  // More than one carrier's form is on file — try an exact match against the customer's
  // current service first, since that's almost always the right one without having to ask.
  const svc = activeSubscriptionFor(customerId);
  // freeT SKT / freeT LGU / Smartel SKT: pick by the plan's company + carrier type
  const bestTp = svc && bestTemplateFor(pairs.map(p=>p.tp), svc.company, svc.svcCarrierType || svc.carrier);
  const autoMatch = (bestTp && pairs.find(p=> p.tp===bestTp)) || (svc && pairs.find(p=> p.carrier && svc.carrier && p.carrier.trim()===svc.carrier.trim()));
  if(autoMatch){ doPrintIdChangePair(customerId, autoMatch); return; }
  // No confident match — let staff pick rather than silently guessing wrong and printing
  // the wrong carrier's form.
  idChangePrintCustomerId = customerId;
  const sel = document.getElementById('idcp_carrier');
  sel.innerHTML = pairs.map((p,i)=>`<option value="${i}">${escapeHtml(p.name || p.carrier || (LANG==='zh'?'（未填写通信社）':'(no carrier set)'))}</option>`).join('');
  document.getElementById('idChangePrintPickerOverlay').classList.add('show');
}
/* Both pages go out as a single print job — the OfficeJet Pro 9010 has automatic duplex, so
   enabling "Two-sided" / "Print on both sides" in the print dialog puts Page 1 and Page 2 on
   the front and back of one sheet automatically, with no manual flipping needed. A template
   with only page 1 on file (some carriers' forms really are just 1 page) simply prints that
   single page — there's no page 2 to include. */
function doPrintIdChangePair(customerId, pair){
  const customer = getCustomer(customerId);
  const service = activeSubscriptionFor(customerId) || {};
  const html = buildPrintPageHtml(pair.page1, customer, service, true)
    + (pair.page2 ? buildPrintPageHtml(pair.page2, customer, service, true) : '');
  document.getElementById('printOverlay').innerHTML = html;
  setTimeout(()=> window.print(), 80);
}
document.getElementById('idChangePrintPickerClose').addEventListener('click', closeAllModals);
document.getElementById('idChangePrintPickerCancel').addEventListener('click', closeAllModals);
document.getElementById('idChangePrintPickerPrint').addEventListener('click', ()=>{
  const pairs = getIdChangeFormPairs();
  const pair = pairs[Number(document.getElementById('idcp_carrier').value)];
  closeAllModals();
  if(pair) doPrintIdChangePair(idChangePrintCustomerId, pair);
});


/* ---------------- Freeze SIM forms (일시정지 신청서) ----------------
   Freeze forms are normal print templates with purpose 'freeze' — they show in Print Templates
   (own section) and can be edited there like any other form: drag fields, change size, add
   fields. Two are added once, ready to use: KT M mobile (carrier KTM) and KT skylife
   (carrier KTSKY). The freeze pop-up picks the template whose "Carrier" matches the plan's
   partner company. Freeze-only fields: freeze.dates / start / end / days / copyText, plus
   today.year / month / day and customer.phoneDash. */
function isFreezeTemplate(tp){ return !!tp && tp.purpose==='freeze'; }
function getFreezeTemplates(){ return (DB.templates||[]).filter(isFreezeTemplate); }
// [what to print, x %, middle-of-text y %, widest it may get (% of page width), font size, fixed text]
const FREEZE_TPL_SEEDS = [
  {id:'tpl_freeze_ktm', name:'KT M mobile · 일시정지 (서비스변경 신청서)', carrier:'KTM', img:'forms/freeze-ktm.jpg?v=1', fields:[
    ['customer.name', 27.7, 41.06, 23, 13], ['customer.dobShort', 71.3, 41.06, 12, 13], ['customer.idNumber', 27.7, 43.94, 23, 13],
    ['customer.phoneDash', 71.3, 43.94, 22, 13], ['customer.phoneDash', 27.7, 46.81, 23, 13], ['custom.text', 34.3, 79.45, 2, 15, 'V'],
    ['freeze.dates', 32.2, 85.38, 55, 14], ['today.year', 15.6, 92.55, 5, 13], ['today.month', 27.4, 92.55, 3, 13],
    ['today.day', 35.9, 92.55, 3, 13], ['customer.name', 73.0, 93.5, 15.5, 13]]},
  {id:'tpl_freeze_ktsky', name:'KT skylife · 일시정지 변경 신청서', carrier:'KTSKY', img:'forms/freeze-ktsky.jpg?v=1', fields:[
    ['customer.phoneDash', 28.8, 17.81, 60, 13], ['customer.name', 28.8, 20.30, 17.5, 13], ['customer.dobShort', 64.6, 20.30, 26, 13],
    ['customer.phoneDash', 28.8, 22.71, 17.5, 13], ['custom.text', 38.0, 66.64, 2, 15, 'V'], ['freeze.dates', 35.4, 74.0, 55, 14],
    ['today.year', 16.5, 83.98, 5, 13], ['today.month', 24.9, 83.98, 3, 13], ['today.day', 31.4, 83.98, 3, 13], ['customer.name', 57.2, 83.98, 26, 13]]},
];
function buildFreezeTemplate(sd){
  return {id: sd.id, name: sd.name, carrier: sd.carrier, purpose:'freeze', imageDataUrl: sd.img,
    // template fields are placed by their top edge: middle - about 0.6 × font size (A4 = 1123px tall)
    fields: sd.fields.map(([k, x, y, w, fs, txt], i)=> ({id:`fld_${sd.id}_${i}`, dataKey:k, x, y: Math.round((y - fs*0.6/1123*100)*100)/100, fontSize:fs, customText: txt||'', maxW:w}))};
}
/* Adds the two freeze templates once. Remembered in reminderState, so a template someone
   deletes on purpose doesn't come back on the next reload. */
function ensureFreezeTemplates(db){
  if(!db.templates) db.templates = [];
  db.reminderState = db.reminderState || {};
  FREEZE_TPL_SEEDS.forEach(sd=>{
    const flag = 'tplseed:'+sd.id;
    if(db.reminderState[flag]) return;
    if(!db.templates.some(tp=> tp.id===sd.id)) db.templates.push(buildFreezeTemplate(sd));
    db.reminderState[flag] = todayISO();
  });
}
/* the freeze template for this plan: its Carrier matches the partner company (KTM, KTSKY…) */
function freezeTemplateFor(svc){
  const norm = x=> String(x||'').toUpperCase().replace(/[\s·._-]/g,'');
  const p = norm(svc && svc.partnerCompany); if(!p) return null;
  const list = getFreezeTemplates();
  return list.find(tp=> norm(tp.carrier)===p) || list.find(tp=> norm(tp.carrier) && (norm(tp.carrier).includes(p) || p.includes(norm(tp.carrier)))) || null;
}
/* Date printed on the freeze form (신청일자): the date staff chose (f.formDate), otherwise the
   day the freeze was saved in the CRM. Very old freezes without that day use today. */
function freezeDefaultFormDate(f){ const d = String((f && f.createdAt)||'').slice(0,10); return isIsoDate(d) ? d : todayISO(); }
function freezeFormDate(f){ return f && isIsoDate(f.formDate) ? f.formDate : freezeDefaultFormDate(f); }
/* Pop-up: pick the form, see it filled in, Print (or Save as PDF from the print window). */
function openFreezeFormModal(svcId, key){
  const zh = LANG==='zh';
  const svc = DB.services.find(s=> s.id===svcId), f = findFreeze(svc, key);
  if(!svc || !f) return;
  const list = getFreezeTemplates();
  if(!list.length){
    toast(zh?'请先在「打印模板」里添加暂停 SIM 表格':'Add a Freeze SIM form in Print Templates first');
    goTo('templates'); return;
  }
  const c = getCustomer(svc.customerId) || {};
  const auto = freezeTemplateFor(svc);
  let tpl = auto || list[0];
  const svcF = Object.assign({}, svc, {_freeze: f});
  let ov = document.getElementById('freezeFormOverlay');
  if(!ov){ ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'freezeFormOverlay'; document.body.appendChild(ov); }
  ov.innerHTML = `<div class="modal wide" style="max-width:760px;">
    <div class="modal-head"><div class="modal-title"><span class="ff-ic">${remSvg('print')}</span> ${zh?'暂停申请表':'Freeze form'} — ${escapeHtml(c.name||'')}</div><button class="modal-close" data-ff-close>✕</button></div>
    <div class="modal-body">
      <div class="ff-bar">
        <div class="chip-tabs" id="ffPick">${list.map(tp=> `<button type="button" class="chip-tab${tp===tpl?' active':''}" data-ff="${tp.id}">${escapeHtml(tp.carrier || tp.name)}</button>`).join('')}</div>
        <span class="muted" style="font-size:12px;">${auto ? (zh?`按合作公司 ${escapeHtml(svc.partnerCompany)} 自动选择`:`Picked for partner ${escapeHtml(svc.partnerCompany)}`) : (zh?'没有对应合作公司的表格，请选择':'No form for this partner company — choose one')}</span>
        <button type="button" class="btn btn-sm btn-ghost" id="ffEditTpl" style="margin-left:auto;">${zh?'编辑这个模板':'Edit this template'}</button>
      </div>
      <div class="ff-bar ff-date">
        <label for="ffDate">${zh?'表格日期（신청일자）':'Date on the form (신청일자)'}</label>
        <input type="date" id="ffDate" min="2000-01-01" max="9999-12-31" value="${freezeFormDate(f)}">
        <button type="button" class="btn btn-sm btn-ghost" id="ffDateReset">${zh?'改回暂停当天':'Use the freeze day'} · ${fmtDateHuman(freezeDefaultFormDate(f))}</button>
      </div>
      <div class="ff-preview"><div class="ff-scale" id="ffPage"></div></div>
    </div>
    <div class="modal-foot"><span class="muted" style="font-size:12px;margin-right:auto;">${zh?'要保存成 PDF：打印窗口里选「另存为 PDF」':'To save it: choose "Save as PDF" in the print window'}</span>
      <button class="btn btn-ghost" data-ff-close>${zh?'返回':'Back'}</button><button class="btn btn-primary" id="ffPrint"><span class="ff-ic">${remSvg('print')}</span> ${zh?'打印 / 保存':'Print / Save'}</button></div>
  </div>`;
  const draw = ()=>{ ov.querySelector('#ffPage').innerHTML = buildPrintPageHtml(tpl, c, svcF, true); };
  ov.querySelectorAll('[data-ff]').forEach(b=> b.addEventListener('click', ()=>{
    tpl = getTemplate(b.getAttribute('data-ff')) || tpl; ov.querySelectorAll('[data-ff]').forEach(x=> x.classList.toggle('active', x===b)); draw(); }));
  // the chosen date is kept on the freeze, so printing the form again gives the same date
  const dateIn = ov.querySelector('#ffDate'), dateReset = ov.querySelector('#ffDateReset');
  const setFormDate = v=>{
    const custom = isIsoDate(v) && v>='2000-01-01' && v!==freezeDefaultFormDate(f) ? v : ''; // half-typed years don't count
    dateReset.style.display = custom ? '' : 'none';
    if((f.formDate||'')===custom) return;
    // look it up again: a sync may have replaced the saved data while this pop-up is open
    const live = findFreeze(DB.services.find(s=> s.id===svcId), key);
    [f, live].forEach(x=>{ if(x){ if(custom) x.formDate = custom; else delete x.formDate; } });
    saveDB(DB); draw();
  };
  dateIn.addEventListener('change', ()=> setFormDate(dateIn.value));
  dateReset.addEventListener('click', ()=>{ dateIn.value = freezeDefaultFormDate(f); setFormDate(''); });
  setFormDate(f.formDate);
  const close = ()=> ov.classList.remove('show');
  ov.querySelectorAll('[data-ff-close]').forEach(b=> b.addEventListener('click', close));
  ov.onclick = e=>{ if(e.target===ov) close(); };
  ov.querySelector('#ffEditTpl').addEventListener('click', ()=>{ close(); openTemplateEditor(tpl); });
  ov.querySelector('#ffPrint').addEventListener('click', ()=>{
    document.getElementById('printOverlay').innerHTML = buildPrintPageHtml(tpl, c, svcF, true);
    setTimeout(()=> window.print(), 120);
  });
  draw();
  ov.classList.add('show');
}
