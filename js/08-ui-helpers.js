/* 365Himobile CRM - js/08-ui-helpers.js: Theme, dropdowns, date pickers, new-customer form layout, age check.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* =====================================================================
   Former theme.js (merged 2026-11-10; folded into the screens 2026-11-12). What's left here
   are self-contained helpers: language strings, the light/dark toggle, the smooth dropdown and
   date pickers, the AI nationality card, the date-range picker and the new-customer form layout.
   ===================================================================== */
/* Chinese / English helper shared by the blocks below (follows the CRM's own language switch) */
(function(){
  var Z={'+ New customer':'+ 新增客户','Average stay by nationality':'各国籍平均停留时间','Expected years in Korea, from each customer record':'按每位客户记录的预计在韩年数','All months':'全部月份','No data for this month.':'本月暂无数据。','yrs':'年',
  'Switch to light mode':'切换到浅色模式','Switch to dark mode':'切换到深色模式','Active subscription':'当前订阅','Current plan':'当前套餐','Plan info':'套餐信息','Plan history':'套餐历史','Income':'收入','Show':'展开','Hide':'收起','More':'更多','Less':'收起',
  'Company':'公司','Carrier type':'运营商类型','Plan length':'套餐时长','Nationality':'国籍','Used':'已使用','Print':'打印','Copy phone number':'复制电话号码','Phone number copied':'电话号码已复制',
  'plan price':'套餐价','monthly discount':'每月优惠','Not accepted: customer is under 19':'不予受理：客户未满19岁','Month':'月份','Previous plan':'上一个套餐','Partner company':'合作公司','Plan':'套餐'};
  function zh(){try{return LANG==='zh';}catch(e){return false;}}
  window.__zh=zh;
  window.__T=function(s){return zh()&&Z[s]?Z[s]:s;};
})();

/* (The shared UI scheduler is gone: every screen now draws its final layout itself, so nothing
   needs to watch the page for changes any more.) */

/* Light / Dark toggle for the 365 Himobile CRM. Adds one round button to the top bar.
   Remembers the choice in this browser. Does not touch any CRM data or function. */
(function(){
  var KEY='himobile_theme';
  var MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  function read(){ try{ return localStorage.getItem(KEY); }catch(e){ return null; } }
  function write(v){ try{ localStorage.setItem(KEY,v); }catch(e){} }
  function current(){ return document.documentElement.getAttribute('data-theme')==='dark' ? 'dark' : 'light'; }
  function paint(){
    var b=document.getElementById('themeToggle'); if(!b) return;
    var dark=current()==='dark';
    b.innerHTML = dark ? SUN : MOON;
    b.title = b.ariaLabel = __T(dark ? 'Switch to light mode' : 'Switch to dark mode');
    b.setAttribute('aria-label', b.title);
  }
  function apply(t){ document.documentElement.setAttribute('data-theme',t); paint(); }
  // the button is now part of index.html (top bar) — just wire it up once
  var b=document.getElementById('themeToggle');
  if(b) b.addEventListener('click',function(){ var t=current()==='dark'?'light':'dark'; write(t); apply(t); });
  apply(read()==='dark' ? 'dark' : 'light');
})();

/* (plan-length tag: now planLengthLabel() + serviceCardHtml; styles in style.css) */
window.__planLab = planLengthLabel;

/* ===== AI page: "Average stay by nationality" card (styles in style.css; drawn by renderAIPage) ===== */
(function(){
  var COL=['#1f5bd8','#f26a21','#0b7a5e','#7c4dff','#d9a400','#c2385a','#2a8fd6','#6b7685'];
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]});}
  /* (dashboard banner is now plain markup in index.html, filled by renderDashboard) */
  function months(){
    var m={};(DB.customers||[]).forEach(function(c){var k=String(c.createdAt||'').slice(0,7);if(/^\d{4}-\d{2}$/.test(k))m[k]=1;});
    return Object.keys(m).sort().reverse();}
  function ai(){
    var host=document.getElementById('aiNatHost'),page=document.getElementById('page-ai');
    if(!host||!page||typeof DB==='undefined')return;
    var c=document.getElementById('aiNatStay');
    if(!c){
      c=document.createElement('div');c.id='aiNatStay';c.className='card';
      c.innerHTML='<div class="ans-head"><div><div class="ans-title"></div><div class="ans-sub"></div></div><select id="ansMonth"></select></div><div id="ansBars"></div>';
      host.appendChild(c);
      c.querySelector('select').onchange=function(){draw(true);};
    }
    c.querySelector('.ans-title').textContent=__T('Average stay by nationality');c.querySelector('.ans-sub').textContent=__T('Expected years in Korea, from each customer record');c.querySelector('select').setAttribute('aria-label',__T('Month'));
    var sel=c.querySelector('select'),ms=months(),sig=ms.join(',')+'|'+(__zh()?'z':'e');
    if(sel.getAttribute('data-sig')!==sig){
      var cur=sel.value;
      sel.innerHTML='<option value="">'+__T('All months')+'</option>'+ms.map(function(m){return'<option value="'+m+'">'+m+'</option>';}).join('');
      sel.value=cur;sel.setAttribute('data-sig',sig);}
    draw(false);
  }
  function draw(force){
    var c=document.getElementById('aiNatStay');if(!c)return;
    var mo=c.querySelector('select').value,agg={};
    (DB.customers||[]).forEach(function(x){
      if(mo&&String(x.createdAt||'').slice(0,7)!==mo)return;
      var y=parseFloat(x.years);if(!(y>0))return;
      var k=(x.nationality||'').trim();if(!k)return;
      var a=agg[k]||(agg[k]={s:0,n:0});a.s+=y;a.n++;});
    var rows=Object.keys(agg).map(function(k){return{k:k,n:agg[k].n,v:agg[k].s/agg[k].n};})
      .sort(function(a,b){return b.n-a.n;}).slice(0,8);
    var max=Math.max.apply(null,rows.map(function(r){return r.v;}).concat([0.1]));
    var sig=(__zh()?'z':'e')+mo+'|'+rows.map(function(r){return r.k+r.n+r.v.toFixed(2);}).join();
    var bars=document.getElementById('ansBars');
    if(!force&&bars.getAttribute('data-sig')===sig)return;
    bars.setAttribute('data-sig',sig);
    bars.innerHTML=rows.length?rows.map(function(r,i){
      return'<div class="ans-row"><span class="ans-name">'+esc(r.k)+'</span><span class="ans-track"><span class="ans-fill" style="display:block;width:0;background:'+COL[i%COL.length]+'" data-w="'+(r.v/max*100).toFixed(1)+'"></span></span><span class="ans-val">'+r.v.toFixed(1)+' '+__T('yrs')+' · '+r.n+'</span></div>';}).join('')
      :'<div class="ans-sub">'+__T('No data for this month.')+'</div>';
    requestAnimationFrame(function(){requestAnimationFrame(function(){bars.querySelectorAll('.ans-fill').forEach(function(f){f.style.width=f.getAttribute('data-w')+'%';});});});
  }
  window.renderNatStay=function(){try{ai();}catch(e){console.error('nationality stay card',e);}};
  var pa=document.getElementById('page-ai'); if(pa&&pa.classList.contains('active')) window.renderNatStay(); // page drawn before this ran
})();

/* ===== Smooth custom dropdown (replaces the harsh native option list) ===== */
(function(){
  var css=
  '.csel-menu{position:fixed;z-index:100000;min-width:160px;max-height:320px;overflow:auto;padding:6px;border-radius:16px;background:var(--card,#fff);border:1px solid var(--border,#e3e7ec);box-shadow:0 18px 48px rgba(10,20,50,.18);transform-origin:top left;animation:cselIn .16s cubic-bezier(.2,.8,.2,1) both;font-family:inherit}'+
  '@keyframes cselIn{from{opacity:0;transform:translateY(-6px) scale(.97)}to{opacity:1;transform:none}}'+
  '.csel-opt{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:40px;padding:0 14px;border-radius:11px;font-size:14.5px;font-weight:500;color:var(--text,#14181f);cursor:pointer;white-space:nowrap;transition:background .12s}'+
  '.csel-opt:hover,.csel-opt.hl{background:var(--blue-light,#e6edfb)}'+
  '.csel-opt.sel{color:var(--blue,#1f5bd8);font-weight:700}'+
  '.csel-opt.sel::after{content:"";width:14px;height:14px;flex:0 0 14px;background:no-repeat center/contain url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%231f5bd8%27 stroke-width=%273%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M5 12l5 5L20 7%27/%3E%3C/svg%3E")}'+
  '.csel-opt.dis{opacity:.4;pointer-events:none}'+
  '.csel-sep{padding:8px 14px 4px;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--text-soft,#6b7685)}'+
  'html[data-theme="dark"] .csel-menu{box-shadow:0 18px 48px rgba(0,0,0,.5)}'+
  'html[data-theme="dark"] .csel-opt.sel{color:#8db0ff}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  var menu=null,cur=null,items=[],hl=-1;
  function close(){if(menu){menu.remove();menu=null;}if(cur){cur.removeAttribute('data-csel-open');cur=null;}items=[];hl=-1;}
  function pick(i){
    var o=items[i];if(!o||!cur)return;var sel=cur;
    sel.selectedIndex=o.idx;
    sel.dispatchEvent(new Event('input',{bubbles:true}));
    sel.dispatchEvent(new Event('change',{bubbles:true}));
    close();try{sel.focus();}catch(e){}
  }
  function setHl(n){
    if(!items.length)return;hl=(n+items.length)%items.length;
    items.forEach(function(o,i){o.el.classList.toggle('hl',i===hl);});
    items[hl].el.scrollIntoView({block:'nearest'});
  }
  function open(sel){
    close();cur=sel;sel.setAttribute('data-csel-open','1');
    menu=document.createElement('div');menu.className='csel-menu';menu.setAttribute('role','listbox');
    var idx=0;
    Array.prototype.forEach.call(sel.children,function(ch){
      var opts=ch.tagName==='OPTGROUP'?ch.children:[ch];
      if(ch.tagName==='OPTGROUP'){var g=document.createElement('div');g.className='csel-sep';g.textContent=ch.label;menu.appendChild(g);}
      Array.prototype.forEach.call(opts,function(op){
        if(op.tagName!=='OPTION')return;
        var el=document.createElement('div');el.className='csel-opt'+(op.index===sel.selectedIndex?' sel':'')+(op.disabled?' dis':'');
        el.setAttribute('role','option');
        var tx=document.createElement('span');tx.textContent=op.textContent;el.appendChild(tx);
        var k=items.length;items.push({el:el,idx:op.index});
        el.addEventListener('mousedown',function(e){e.preventDefault();});
        el.addEventListener('click',function(e){e.stopPropagation();pick(k);});
        el.addEventListener('mouseenter',function(){setHl(k);});
        menu.appendChild(el);
      });
    });
    document.body.appendChild(menu);
    var r=sel.getBoundingClientRect(),mw=Math.max(r.width,160);
    menu.style.minWidth=mw+'px';
    var mh=Math.min(menu.scrollHeight,320),below=window.innerHeight-r.bottom-12;
    var top=below>=mh||below>r.top?r.bottom+6:Math.max(8,r.top-mh-6);
    var left=Math.min(r.left,window.innerWidth-menu.offsetWidth-12);
    menu.style.top=top+'px';menu.style.left=Math.max(8,left)+'px';
    var s=items.findIndex(function(o){return o.idx===sel.selectedIndex;});setHl(s<0?0:s);
    var se=items[s<0?0:s];if(se)se.el.scrollIntoView({block:'nearest'});
  }
  function ok(t){return t&&t.tagName==='SELECT'&&!t.multiple&&!t.disabled&&!(t.size>1)&&!t.hasAttribute('data-native');}
  document.addEventListener('mousedown',function(e){
    var t=e.target;
    if(menu&&!menu.contains(t)&&t!==cur){close();if(!ok(t))return;}
    if(ok(t)){e.preventDefault();if(cur===t){close();}else{t.focus();open(t);}}
  },true);
  document.addEventListener('keydown',function(e){
    var t=e.target;
    if(menu){
      if(e.key==='Escape'){e.preventDefault();close();}
      else if(e.key==='ArrowDown'){e.preventDefault();setHl(hl+1);}
      else if(e.key==='ArrowUp'){e.preventDefault();setHl(hl-1);}
      else if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(hl);}
      else if(e.key==='Tab'){close();}
      return;}
    if(ok(t)&&(e.key==='Enter'||e.key===' '||e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();open(t);}
  },true);
  window.addEventListener('resize',close);
  document.addEventListener('scroll',function(e){if(menu&&!menu.contains(e.target))close();},true);
})();

/* (Customer profile card layout, phone copy, print buttons and the ID-change under-19 rule are
   now part of openCustomerDetail / the ID-change modal themselves) */

/* ===== Smooth custom date picker (replaces the browser's harsh native calendar) ===== */
(function(){
  var pop=null,cur=null,vy=0,vm=0;
  function zhL(){try{return LANG;}catch(e){return 'en';}}
  function loc(){var l=zhL();return l==='zh'?'zh-CN':l==='ko'?'ko-KR':'en-US';}
  function pad(n){return (n<10?'0':'')+n;}
  function iso(y,m,d){return y+'-'+pad(m+1)+'-'+pad(d);}
  function ok(t){return t&&t.tagName==='INPUT'&&t.type==='date'&&!t.disabled&&!t.readOnly&&!t.hasAttribute('data-native');}
  function close(){if(pop){pop.remove();pop=null;}cur=null;}
  function setVal(v){
    if(!cur)return;var i=cur;i.value=v;
    i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function render(){
    if(!pop||!cur)return;
    var L=loc(),first=new Date(vy,vm,1),startDow=first.getDay(),days=new Date(vy,vm+1,0).getDate();
    var sel=cur.value,today=new Date(),ts=iso(today.getFullYear(),today.getMonth(),today.getDate());
    var title=new Intl.DateTimeFormat(L,{year:'numeric',month:'long'}).format(first);
    var wd=[];for(var i=0;i<7;i++){wd.push(new Intl.DateTimeFormat(L,{weekday:'short'}).format(new Date(2023,0,1+i)));}
    var h='<div class="dp-head"><button type="button" class="dp-nav" data-dp="-1" aria-label="Previous month">&#8249;</button><button type="button" class="dp-title" data-dp="ym"></button><button type="button" class="dp-nav" data-dp="1" aria-label="Next month">&#8250;</button></div><div class="dp-grid">';
    wd.forEach(function(w){h+='<span class="dp-wd">'+w+'</span>';});
    for(var b=0;b<startDow;b++)h+='<span></span>';
    for(var d=1;d<=days;d++){
      var s=iso(vy,vm,d),dis=(cur.min&&s<cur.min)||(cur.max&&s>cur.max);
      h+='<button type="button" class="dp-day'+(s===sel?' sel':'')+(s===ts?' today':'')+'"'+(dis?' disabled':'')+' data-d="'+s+'">'+d+'</button>';
    }
    var zh=L==='zh-CN',ko=L==='ko-KR';
    h+='</div><div class="dp-foot"><button type="button" class="dp-link" data-dp="today">'+(zh?'今天':ko?'오늘':'Today')+'</button>'+(cur.required?'':'<button type="button" class="dp-link" data-dp="clear">'+(zh?'清除':ko?'지우기':'Clear')+'</button>')+'</div>';
    pop.innerHTML=h;pop.querySelector('.dp-title').textContent=title;
  }
  function place(){
    var r=cur.getBoundingClientRect(),w=pop.offsetWidth||288,h=pop.offsetHeight||320;
    var below=window.innerHeight-r.bottom-12,top=below>=h||below>r.top?r.bottom+6:Math.max(8,r.top-h-6);
    pop.style.top=top+'px';pop.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-12))+'px';
  }
  function open(inp){
    close();cur=inp;
    var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(inp.value),n=new Date();
    vy=m?+m[1]:n.getFullYear();vm=m?+m[2]-1:n.getMonth();
    pop=document.createElement('div');pop.className='dp-pop';pop.setAttribute('role','dialog');
    document.body.appendChild(pop);render();place();
    pop.addEventListener('mousedown',function(e){e.preventDefault();});
    pop.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;e.stopPropagation();
      if(b.dataset.d){setVal(b.dataset.d);var i=cur;close();try{i.focus();}catch(x){}return;}
      var a=b.dataset.dp;
      if(a==='-1'||a==='1'){vm+=+a;if(vm<0){vm=11;vy--;}if(vm>11){vm=0;vy++;}render();}
      else if(a==='today'){var t=new Date();setVal(iso(t.getFullYear(),t.getMonth(),t.getDate()));close();}
      else if(a==='clear'){setVal('');close();}
    });
  }
  document.addEventListener('mousedown',function(e){
    var t=e.target;
    if(pop&&!pop.contains(t)&&t!==cur){close();}
    if(ok(t)){
      var r=t.getBoundingClientRect();
      if(e.clientX>r.right-40){e.preventDefault();t.focus();if(cur===t)close();else open(t);}
      else if(cur!==t){open(t);}
    }
  },true);
  document.addEventListener('click',function(e){if(ok(e.target)){e.preventDefault();}},true);
  document.addEventListener('keydown',function(e){var t=e.target;if(ok(t)&&(e.altKey&&e.key==='ArrowDown'||e.key==='F4')){e.preventDefault();if(!pop||cur!==t)open(t);}},true);
  document.addEventListener('keydown',function(e){if(pop&&e.key==='Escape'){close();}else if(pop&&e.key==='Tab'){close();}},true);
  window.addEventListener('resize',close);
  document.addEventListener('scroll',function(e){if(pop&&!pop.contains(e.target))close();},true);
})();

/* (Print templates page: search, carrier chips and card chips are now part of renderTemplates) */

/* ===== Date-range filter (Sheet View): presets + one calendar, no more two native pickers ===== */
(function(){
  var pop=null,pill=null,vy=0,vm=0,st='',en='',hov='';
  function Lg(){try{return LANG;}catch(e){return 'en';}}
  function loc(){var l=Lg();return l==='zh'?'zh-CN':l==='ko'?'ko-KR':'en-US';}
  var TX={en:{any:'Any activation date',all:'All time',today:'Today',yest:'Yesterday',d7:'Last 7 days',d30:'Last 30 days',tm:'This month',lm:'Last month',m3:'Last 3 months',ty:'This year',hint:'Pick a start and an end date'},
          zh:{any:'任意开通日期',all:'全部时间',today:'今天',yest:'昨天',d7:'最近7天',d30:'最近30天',tm:'本月',lm:'上月',m3:'最近3个月',ty:'今年',hint:'依次选择开始和结束日期'},
          ko:{any:'개통일 전체',all:'전체 기간',today:'오늘',yest:'어제',d7:'최근 7일',d30:'최근 30일',tm:'이번 달',lm:'지난달',m3:'최근 3개월',ty:'올해',hint:'시작일과 종료일을 선택하세요'}};
  function T(k){return (TX[Lg()]||TX.en)[k];}
  function pad(n){return (n<10?'0':'')+n;}
  function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function pd(s){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');return m?new Date(+m[1],+m[2]-1,+m[3]):null;}
  function fmt(s){var d=pd(s);return d?new Intl.DateTimeFormat(loc(),{month:'short',day:'numeric',year:'numeric'}).format(d):'';}
  function inputs(){return [document.getElementById('sheetDateFrom'),document.getElementById('sheetDateTo')];}
  function setRange(a,b){
    var i=inputs();if(!i[0]||!i[1])return;
    i[0].value=a||'';i[1].value=b||'';
    if(a||b){var rf=document.getElementById('sheetRecentFilter');if(rf&&rf.value!==''){rf.value='';rf.dispatchEvent(new Event('change',{bubbles:true}));}}
    [i[0],i[1]].forEach(function(x){x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}));});
    label();
  }
  function label(){
    var p=document.getElementById('sheetDateRangePill'),i=inputs();if(!p||!i[0])return;
    var b=p.querySelector('.dr-btn');if(!b)return;
    var a=i[0].value,z=i[1].value,t=a||z?(fmt(a)||'…')+' – '+(fmt(z)||'…'):T('any');
    if(b.textContent!==t)b.textContent=t;
    p.classList.toggle('dr-has',!!(a||z));
  }
  function setup(){
    var p=document.getElementById('sheetDateRangePill');if(!p||p.dataset.dr)return;
    p.dataset.dr='1';p.classList.add('dr-on');
    var b=document.createElement('button');b.type='button';b.className='dr-btn';
    var ic=p.querySelector('.date-range-icon');if(ic)ic.insertAdjacentElement('afterend',b);else p.insertBefore(b,p.firstChild);
    b.addEventListener('click',function(e){e.stopPropagation();if(pop){close();}else open(p);});
    label();
  }
  function close(){if(pop){pop.remove();pop=null;}pill=null;}
  function presets(){
    var n=new Date(),t=new Date(n.getFullYear(),n.getMonth(),n.getDate()),add=function(d,k){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+k);};
    return [
      ['all','',''],['today',iso(t),iso(t)],['yest',iso(add(t,-1)),iso(add(t,-1))],['d7',iso(add(t,-6)),iso(t)],['d30',iso(add(t,-29)),iso(t)],
      ['tm',iso(new Date(t.getFullYear(),t.getMonth(),1)),iso(new Date(t.getFullYear(),t.getMonth()+1,0))],
      ['lm',iso(new Date(t.getFullYear(),t.getMonth()-1,1)),iso(new Date(t.getFullYear(),t.getMonth(),0))],
      ['m3',iso(new Date(t.getFullYear(),t.getMonth()-2,1)),iso(t)],
      ['ty',iso(new Date(t.getFullYear(),0,1)),iso(new Date(t.getFullYear(),11,31))]
    ];
  }
  function render(){
    if(!pop)return;
    var L=loc(),first=new Date(vy,vm,1),sd=first.getDay(),days=new Date(vy,vm+1,0).getDate(),ts=iso(new Date());
    var e2=en||hov;var lo=st&&e2&&e2<st?e2:st,hi=st&&e2&&e2<st?st:e2;
    var h='<div class="dr-presets">';
    presets().forEach(function(p){var on=(p[1]===st&&p[2]===en);h+='<button type="button" class="dr-pre'+(on?' on':'')+'" data-p="'+p[0]+'">'+T(p[0])+'</button>';});
    h+='</div><div class="dr-cal"><div class="dp-head"><button type="button" class="dp-nav" data-n="-1">&#8249;</button><span class="dp-title"></span><button type="button" class="dp-nav" data-n="1">&#8250;</button></div><div class="dp-grid">';
    for(var i=0;i<7;i++)h+='<span class="dp-wd">'+new Intl.DateTimeFormat(L,{weekday:'short'}).format(new Date(2023,0,1+i))+'</span>';
    for(var b=0;b<sd;b++)h+='<span></span>';
    for(var d=1;d<=days;d++){
      var s=vy+'-'+pad(vm+1)+'-'+pad(d),c='dp-day dr-day';
      if(lo&&hi&&s>=lo&&s<=hi)c+=' in';if(s===lo)c+=' edge s';if(s===hi)c+=' edge e';if(s===ts)c+=' today';
      h+='<button type="button" class="'+c+'" data-d="'+s+'">'+d+'</button>';
    }
    h+='</div><div class="dr-hint"></div></div>';
    pop.innerHTML=h;
    pop.querySelector('.dp-title').textContent=new Intl.DateTimeFormat(L,{year:'numeric',month:'long'}).format(first);
    pop.querySelector('.dr-hint').textContent=st&&!en?fmt(st)+' → …':(st&&en?fmt(st)+' → '+fmt(en):T('hint'));
  }
  function place(){
    var r=pill.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
    var below=window.innerHeight-r.bottom-12,top=below>=h||below>r.top?r.bottom+6:Math.max(8,r.top-h-6);
    pop.style.top=top+'px';pop.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-12))+'px';
  }
  function open(p){
    close();pill=p;var i=inputs();st=i[0].value;en=i[1].value;hov='';
    var base=pd(st)||pd(en)||new Date();vy=base.getFullYear();vm=base.getMonth();
    pop=document.createElement('div');pop.className='dr-pop';document.body.appendChild(pop);render();place();
    pop.addEventListener('mousedown',function(e){e.preventDefault();});
    pop.addEventListener('mouseover',function(e){var b=e.target.closest('.dr-day');if(b&&st&&!en&&b.dataset.d!==hov){hov=b.dataset.d;render();}});
    pop.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;e.stopPropagation();
      if(b.dataset.p){var p2=presets().filter(function(x){return x[0]===b.dataset.p;})[0];setRange(p2[1],p2[2]);st=p2[1];en=p2[2];hov='';var bd=pd(st);if(bd){vy=bd.getFullYear();vm=bd.getMonth();}render();if(!st)close();return;}
      if(b.dataset.n){vm+=+b.dataset.n;if(vm<0){vm=11;vy--;}if(vm>11){vm=0;vy++;}render();return;}
      if(b.dataset.d){
        var d=b.dataset.d;
        if(!st||(st&&en)){st=d;en='';hov='';setRange(d,'');render();}
        else{var a=st<d?st:d,z=st<d?d:st;setRange(a,z);close();}
      }
    });
  }
  document.addEventListener('mousedown',function(e){if(pop&&!pop.contains(e.target)&&!(pill&&pill.contains(e.target)))close();},true);
  function excl(e){var x=e.target;if(x&&x.id==='sheetRecentFilter'&&x.value!==''){var i=inputs();if(i[0]&&(i[0].value||i[1].value)){i[0].value='';i[1].value='';label();setTimeout(function(){try{renderSheetPage();}catch(er){}},0);}}}
  document.addEventListener('input',excl,true);document.addEventListener('change',excl,true);
  document.addEventListener('keydown',function(e){if(pop&&e.key==='Escape')close();},true);
  document.addEventListener('click',function(e){var c=e.target.closest&&e.target.closest('#sheetDateRangeClear');if(c)setTimeout(label,50);});
  window.addEventListener('resize',close);
  /* called by renderSheetPage (and once now) — no polling */
  window.dateRangeLabel=function(){try{setup();label();}catch(e){}};
  window.dateRangeLabel();
})();

/* ===== New customer form: cards, dropdowns, plan rows, date-of-birth picker, ID-expiry rule ===== */
(function(){
  var TX={
    zh:{'Customer':'客户信息','Application':'申请信息','Prepaid plan':'预付费套餐','Notes':'备注','Postpaid plan':'后付费套餐','Plan':'套餐','Company price & discount':'公司价格与折扣','Choose…':'请选择','Years':'年',
      'Type 6 digits: year, month, day':'输入6位数字：年月日','years old':'岁','under 19':'未满19岁','Pick the year':'选择年份','Pick the month':'选择月份','Pick the day':'选择日期','Close':'关闭','Clear':'清除',
      "Prepaid can't be made with this ARC":'此外国人登录证不能办理预付费','This ARC has already expired.':'此外国人登录证已过期。','A prepaid SIM needs at least 3 months of validity left. Ask the customer for a renewed ARC, or use a passport.':'预付费SIM要求证件至少还有3个月有效期。请客户更新证件，或改用护照。','days':'天','Plan type':'套餐类型','ID expiry date':'证件到期日','Fix the ID expiry date to save.':'请先处理证件到期日。','Not saved: ARC expires in less than 3 months':'未保存：外国人登录证有效期不足3个月'},
    ko:{'Customer':'고객 정보','Application':'신청 정보','Prepaid plan':'선불 요금제','Notes':'메모','Postpaid plan':'후불 요금제','Plan':'요금제','Company price & discount':'회사 가격 및 할인','Choose…':'선택','Years':'년',
      'Type 6 digits: year, month, day':'6자리 입력: 년월일','years old':'세','under 19':'19세 미만','Pick the year':'연도 선택','Pick the month':'월 선택','Pick the day':'일 선택','Close':'닫기','Clear':'지우기',
      "Prepaid can't be made with this ARC":'이 외국인등록증으로는 선불 개통 불가','This ARC has already expired.':'외국인등록증이 이미 만료되었습니다.','A prepaid SIM needs at least 3 months of validity left. Ask the customer for a renewed ARC, or use a passport.':'선불 유심은 유효기간이 3개월 이상 남아 있어야 합니다. 갱신된 등록증이나 여권을 사용하세요.','days':'일','Plan type':'가입 유형','ID expiry date':'증명서 만료일','Fix the ID expiry date to save.':'만료일을 확인하세요.','Not saved: ARC expires in less than 3 months':'저장 안 됨: 등록증 만료 3개월 미만'}
  };
  function lg(){try{return LANG;}catch(e){return 'en';}}
  function T(s){var d=TX[lg()];return (d&&d[s])||s;}
  function $(id){return document.getElementById(id);}
  function ov(){return $('customerModalOverlay');}
  function shown(o){return o&&o.classList.contains('show');}
  function isNew(){try{return editingCustomerId===null||editingCustomerId===undefined;}catch(e){return false;}}
  function vis(el){return !!el&&el.getClientRects().length>0;}
  function ico(d){return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';}
  var ICO={user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',doc:'<path d="M9 11l3 3 8-8M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h9"/>',card:'<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M3 10h18"/>',bars:'<path d="M5 20V14M10 20V9M15 20V12M20 20V5"/>',coin:'<path d="M12 3v18M16 7.5c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 2.6 4 3 4 1.3 4 3-1.8 3-4 3-4-1.3-4-3"/>',note:'<path d="M5 4h11l3 3v13H5z"/><path d="M8 11h8M8 15h5"/>'};
  function card(title,ic,cls){
    var c=document.createElement('section');c.className='nf-card '+(cls||'');
    c.innerHTML='<div class="nf-head"><span class="nf-ib">'+ico(ICO[ic])+'</span><span class="nf-ttl"></span></div><div class="nf-body"></div>';
    c.querySelector('.nf-ttl').textContent=T(title);c.dataset.t=title;return c;
  }
  function ff(id){var x=$(id);return x&&x.closest('.form-field');}
  function mv(body,ids){ids.forEach(function(id){var f=ff(id);if(f)body.appendChild(f);});}
  /* ---------- build / unbuild the card layout ---------- */
  function unbuild(form){
    if(!form||!form.dataset.nf)return;
    /* the prepaid box is turned into a card in place — undo that FIRST, so removing the
       cards below can never delete it (it used to: Edit profile then lost its prepaid
       fields and could not save, and the New customer form broke until a reload) */
    var p=$('prepaid3mFields');if(p){p.classList.remove('nf-card');var h=p.querySelector(':scope > .nf-head');if(h)h.remove();}
    (form.__nfOrig||[]).forEach(function(n){form.appendChild(n);});
    (form.__nfCards||[]).forEach(function(c){c.remove();});form.__nfCards=null;
    form.classList.remove('nf','nf-pre','nf-post');delete form.dataset.nf;
    /* put back the Plan type options the new-customer layout trimmed — but only if they are still
       trimmed (opening a form rebuilds them anyway), and keep whatever is selected, including
       "nothing": restoring stale options used to select 신규가입 over a customer's blank value */
    var sel=$('f_planType');
    if(sel&&sel.__all){
      if(sel.options.length<=2){var idx=sel.selectedIndex,v=sel.value;sel.innerHTML='';sel.__all.forEach(function(o){sel.appendChild(o);});if(idx<0)sel.selectedIndex=-1;else sel.value=v;}
      sel.__all=null;
    }
    document.querySelectorAll('.nf-extra').forEach(function(x){x.remove();});
    ['f_carrierType','p3_number'].forEach(function(id){var f=ff(id);if(f)f.style.display='';});
    var nm=$('p3_company_group'),sc=$('p3_svcCarrierType_group');[nm,sc].forEach(function(g){if(g){g.style.display='';var m=$(g.id+'_mirror');if(m)m.remove();}});
  }
  function buildPre(form){
    if(form.dataset.nf==='pre')return;
    unbuild(form);
    form.__nfOrig=[].slice.call(form.children);
    var c1=card('Customer','user'),c2=card('Application','doc'),c4=card('Notes','note');
    var b1=c1.querySelector('.nf-body'),b2=c2.querySelector('.nf-body'),b4=c4.querySelector('.nf-body');
    mv(b1,['f_name','f_phone','f_nationality','f_dob','f_idType_group','f_idNumber','f_idExpiry','f_occupation_group','f_years','f_referral']);
    mv(b2,['f_planType','f_branchOffice','f_handlerName','f_address','f_rating']);
    mv(b4,['f_notes']);
    var p=$('prepaid3mFields');
    form.insertBefore(c1,form.firstChild);form.insertBefore(c2,c1.nextSibling);
    if(p){p.classList.add('nf-card');var h=document.createElement('div');h.className='nf-head';h.innerHTML='<span class="nf-ib">'+ico(ICO.card)+'</span><span class="nf-ttl"></span>';h.querySelector('.nf-ttl').textContent=T('Prepaid plan');p.insertBefore(h,p.firstChild);form.insertBefore(p,c2.nextSibling);}
    form.insertBefore(c4,(p&&p.nextSibling)||null);
    form.__nfCards=[c1,c2,c4];
    form.classList.add('nf','nf-pre');form.dataset.nf='pre';
  }
  /* ---------- helpers ---------- */
  function chipVals(g){return [].slice.call(g.querySelectorAll('.tile-radio')).map(function(c){return c.getAttribute('data-val');});}
  function mirror(gid,label){
    var g=$(gid);if(!g)return;var fld=g.closest('.form-field');
    var m=$(gid+'_mirror'),vals=chipVals(g);
    if(!vals.length)return;
    var labs=[].slice.call(g.querySelectorAll('.tile-radio')).map(function(c){return c.textContent.trim();});
    var sig=vals.join('|')+'|'+labs.join('|')+'|'+lg();
    if(!m){m=document.createElement('select');m.id=gid+'_mirror';m.className='select-input nf-mirror';fld.appendChild(m);
      m.addEventListener('change',function(){var v=m.value;var c=[].slice.call(g.querySelectorAll('.tile-radio')).filter(function(x){return x.getAttribute('data-val')===v;})[0];if(c)c.click();});}
    g.style.display='none';
    if(m.dataset.sig!==sig){m.dataset.sig=sig;m.innerHTML='<option value="">'+T('Choose…')+'</option>'+vals.map(function(v,i){return '<option value="'+String(v).replace(/"/g,'&quot;')+'">'+String(labs[i]||v).replace(/</g,'&lt;')+'</option>';}).join('');}
    var cur=g.dataset.selected||'';if(cur&&vals.indexOf(cur)<0&&vals.indexOf('__other')>=0)cur='__other';if(m.value!==cur)m.value=cur;
  }
  var PL={'15':{ic:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',t:'15 days',s:'Short stay',c:'o'},'30':{ic:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',t:'1 month',s:'30 days',c:'g'},'60':{ic:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4"/>',t:'2 months',s:'60 days',c:'b'},'90':{ic:'<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7L12 3z"/>',t:'3 months',s:'90 days',c:'v'}};
  var PLZ={zh:{'15 days':'15天','1 month':'1个月','2 months':'2个月','3 months':'3个月','Short stay':'短期','30 days':'30天','60 days':'60天','90 days':'90天'},ko:{'15 days':'15일','1 month':'1개월','2 months':'2개월','3 months':'3개월','Short stay':'단기','30 days':'30일','60 days':'60일','90 days':'90일'}};
  function pz(s){var d=PLZ[lg()];return (d&&d[s])||s;}
  function planTiles(){
    var g=$('p3_prepaidPlan_group');if(!g)return;
    [].slice.call(g.querySelectorAll('.tile-radio')).forEach(function(c){
      var d=c.getAttribute('data-val'),P=PL[d];if(!P)return;
      var price=((c.getAttribute('data-nfp'))||(c.textContent.split('·')[1]||'').trim());
      var sig=d+'|'+price+'|'+lg();
      if(c.dataset.nfs===sig)return;
      c.dataset.nfs=sig;c.setAttribute('data-nfp',price);c.classList.add('nf-plan','nf-'+P.c);
      c.innerHTML='<span class="nf-pb">'+ico(P.ic).replace('width="17" height="17"','width="26" height="26"')+'</span><span class="nf-pm"><b>'+pz(P.t)+'</b><i>'+pz(P.s==='Short stay'?'Short stay':P.s)+'</i></span><span class="nf-pc">'+price+'</span><span class="nf-pr"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg></span>';
    });
  }
  function carrierNet(v){v=String(v||'');if(/SKT/i.test(v))return 'SKT';if(/LGU|LG/i.test(v))return 'LG';if(/KT/i.test(v))return 'KT';return '';}
  /* ---------- date-of-birth drill picker (year → month → day) ---------- */
  var DP={pop:null,inp:null,view:'year',yp:1993,vy:2000,vm:0,fmt:'yymmdd'};
  function pad(n){return (n<10?'0':'')+n;}
  function parseDob(inp){
    var v=(inp.value||'').trim();
    if(inp.type==='date'){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);return m?{y:+m[1],m:+m[2],d:+m[3]}:null;}
    var dg=v.replace(/\D/g,'');var y,mo,d;
    if(dg.length===6){var yy=+dg.slice(0,2);y=yy>(new Date().getFullYear()%100)?1900+yy:2000+yy;mo=+dg.slice(2,4);d=+dg.slice(4,6);}
    else if(dg.length===8){y=+dg.slice(0,4);mo=+dg.slice(4,6);d=+dg.slice(6,8);}
    else return null;
    var t=new Date(y,mo-1,d);if(t.getFullYear()!==y||t.getMonth()!==mo-1||t.getDate()!==d)return null;
    return {y:y,m:mo,d:d};
  }
  function ageOf(p){var n=new Date(),a=n.getFullYear()-p.y;if(n.getMonth()+1<p.m||(n.getMonth()+1===p.m&&n.getDate()<p.d))a--;return a;}
  function dobInfo(inp){
    var f=inp.closest('.form-field');if(!f)return;var el=f.querySelector('.nf-dobinfo');
    if(!el){el=document.createElement('div');el.className='nf-dobinfo';f.appendChild(el);}
    var p=parseDob(inp),txt='',cls='';
    if(p){var a=ageOf(p);txt=new Date(p.y,p.m-1,p.d).toLocaleDateString(lg()==='zh'?'zh-CN':lg()==='ko'?'ko-KR':'en-US',{month:'short',day:'numeric',year:'numeric'})+' · '+a+(lg()==='en'?' '+T('years old'):T('years old'))+(a<19?' · '+T('under 19'):'');cls=a<19?'warn':'ok';}
    else if(inp.value){txt='';}
    else txt=T('Type 6 digits: year, month, day');
    if(el.textContent!==txt)el.textContent=txt;el.className='nf-dobinfo '+cls;
  }
  function dpClose(){if(DP.pop){DP.pop.remove();DP.pop=null;}DP.inp=null;}
  function dpWrite(y,m,d){
    var inp=DP.inp;if(!inp)return;
    inp.value=inp.type==='date'?(y+'-'+pad(m)+'-'+pad(d)):(pad(y%100)+pad(m)+pad(d));
    inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}));dobInfo(inp);
  }
  function dpRender(){
    var pop=DP.pop;if(!pop)return;
    var h='<div class="nf-dh"><button type="button" class="nf-dn" data-a="p">&#8249;</button><button type="button" class="nf-dt" data-a="up"></button><button type="button" class="nf-dn" data-a="n">&#8250;</button></div><div class="nf-ds"></div>';
    var title='',step='',cur=parseDob(DP.inp);
    if(DP.view==='year'){
      title=DP.yp+' – '+(DP.yp+15);step='1/3 · '+T('Pick the year');h+='<div class="nf-dg4">';
      for(var i=0;i<16;i++){var y=DP.yp+i;h+='<button type="button" class="nf-dc'+(cur&&cur.y===y?' sel':'')+'" data-y="'+y+'">'+y+'</button>';}h+='</div>';
    }else if(DP.view==='month'){
      title=String(DP.vy);step='2/3 · '+T('Pick the month');h+='<div class="nf-dg3">';
      for(var k=0;k<12;k++){var nm=new Date(2000,k,1).toLocaleDateString(lg()==='zh'?'zh-CN':lg()==='ko'?'ko-KR':'en-US',{month:'short'});h+='<button type="button" class="nf-dc'+(cur&&cur.y===DP.vy&&cur.m===k+1?' sel':'')+'" data-m="'+k+'">'+nm+'</button>';}h+='</div>';
    }else{
      var first=new Date(DP.vy,DP.vm,1),sd=first.getDay(),dim=new Date(DP.vy,DP.vm+1,0).getDate();
      title=first.toLocaleDateString(lg()==='zh'?'zh-CN':lg()==='ko'?'ko-KR':'en-US',{month:'long',year:'numeric'});step='3/3 · '+T('Pick the day');h+='<div class="nf-dg7">';
      for(var w=0;w<7;w++)h+='<span class="nf-dw">'+new Date(2023,0,1+w).toLocaleDateString(lg()==='zh'?'zh-CN':lg()==='ko'?'ko-KR':'en-US',{weekday:'short'})+'</span>';
      for(var b=0;b<sd;b++)h+='<span></span>';
      for(var d=1;d<=dim;d++)h+='<button type="button" class="nf-dd'+(cur&&cur.y===DP.vy&&cur.m===DP.vm+1&&cur.d===d?' sel':'')+'" data-d="'+d+'">'+d+'</button>';
      h+='</div>';
    }
    h+='<div class="nf-df"><button type="button" class="nf-dl" data-a="x">'+T('Close')+'</button></div>';
    pop.innerHTML=h;pop.querySelector('.nf-dt').textContent=title;pop.querySelector('.nf-ds').textContent=step;
  }
  function dpPlace(){
    var r=DP.inp.getBoundingClientRect(),p=DP.pop,w=p.offsetWidth||296,hh=p.offsetHeight||340;
    var below=window.innerHeight-r.bottom-10,top=below>=hh||below>r.top?r.bottom+6:Math.max(8,r.top-hh-6);
    p.style.top=top+'px';p.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-12))+'px';
  }
  function dpOpen(inp){
    dpClose();DP.inp=inp;var cur=parseDob(inp);
    DP.vy=cur?cur.y:2000;DP.vm=cur?cur.m-1:0;DP.yp=DP.vy-7;DP.view='year';
    var pop=document.createElement('div');pop.className='nf-dpop';pop.tabIndex=-1;document.body.appendChild(pop);DP.pop=pop;
    pop.addEventListener('mousedown',function(e){e.preventDefault();});
    pop.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;e.stopPropagation();
      var a=b.dataset.a;
      if(b.dataset.y){DP.vy=+b.dataset.y;DP.view='month';}
      else if(b.dataset.m){DP.vm=+b.dataset.m;DP.view='day';}
      else if(b.dataset.d){dpWrite(DP.vy,DP.vm+1,+b.dataset.d);dpClose();return;}
      else if(a==='x'){dpClose();return;}
      else if(a==='up'){DP.view=DP.view==='day'?'month':'year';}
      else if(a==='p'||a==='n'){var k=a==='n'?1:-1;if(DP.view==='year')DP.yp+=16*k;else if(DP.view==='month')DP.vy+=k;else{DP.vm+=k;if(DP.vm<0){DP.vm=11;DP.vy--;}if(DP.vm>11){DP.vm=0;DP.vy++;}}}
      dpRender();
    });
    dpRender();dpPlace();
  }
  document.addEventListener('mousedown',function(e){
    var t=e.target;
    if(DP.pop&&!DP.pop.contains(t)&&t!==DP.inp)dpClose();
  },true);
  document.addEventListener('click',function(e){
    var t=e.target;
    if(t&&t.classList&&t.classList.contains('nf-dob')){e.preventDefault();if(DP.inp===t&&DP.pop)dpClose();else dpOpen(t);}
  },true);
  document.addEventListener('keydown',function(e){if(DP.pop&&(e.key==='Escape'||e.key==='Tab'))dpClose();},true);
  document.addEventListener('scroll',function(e){if(DP.pop&&!DP.pop.contains(e.target)){dpPlace();}},true);
  window.addEventListener('resize',dpClose);
  function dobSetup(id){
    var i=$(id);if(!i||i.dataset.nfd)return;i.dataset.nfd='1';i.classList.add('nf-dob');i.setAttribute('data-native','1');i.autocomplete='off';
    i.addEventListener('input',function(){dobInfo(i);});
  }
  /* ---------- years stepper ---------- */
  function stepper(id){
    var i=$(id);if(!i||i.dataset.nfs)return;i.dataset.nfs='1';
    var w=document.createElement('div');w.className='nf-step';
    var mk=function(sign){var b=document.createElement('button');b.type='button';b.className='nf-stp';b.setAttribute('aria-label',sign>0?'More (0.5)':'Less (0.5)');b.innerHTML=sign>0?'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>':'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h12"/></svg>';
      b.addEventListener('click',function(){var v=parseFloat(i.value);if(isNaN(v))v=0;v=Math.max(0,Math.round((v+sign*0.5)*2)/2);i.value=String(v);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));});return b;};
    i.parentNode.insertBefore(w,i);w.appendChild(mk(-1));w.appendChild(i);w.appendChild(mk(1));
    w.parentNode.classList.add('nf-years');
  }
  /* ---------- ARC expiry rule (prepaid) ---------- */
  function arcState(){
    var g=$('f_idType_group'),ex=$('f_idExpiry');
    if(!g||!ex||!ex.value)return {block:false};
    if((g.dataset.selected||'ARC')!=='ARC')return {block:false};
    var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(parseExpiryFlexible(ex.value));if(!m)return {block:false}; // 6-digit typing since 2026-11-11
    var d=new Date(+m[1],+m[2]-1,+m[3]),n=new Date(),lim=new Date(n.getFullYear(),n.getMonth()+3,n.getDate()),t0=new Date(n.getFullYear(),n.getMonth(),n.getDate());
    if(d>=lim)return {block:false};
    return {block:true,days:Math.round((d-t0)/86400000)};
  }
  function arcUI(on){
    var f=$('f_idExpiryField'),g=$('f_idType_group');if(!f||!g)return;
    var isArc=(g.dataset.selected||'ARC')==='ARC';
    /* Only the NEW prepaid form controls this field. On Edit Profile the CRM shows ID expiry
       for every ID type (so missing expiry dates can be filled in) — hiding it there every
       250 ms made that impossible. */
    if(on)f.style.display=isArc?'':'none';
    else if(!isNew()&&f.style.display==='none')f.style.display='';
    var w=$('nfArcWarn');
    var st=on&&isArc?arcState():{block:false};
    if(!st.block){if(w)w.remove();}
    else{
      if(!w){w=document.createElement('div');w.id='nfArcWarn';w.className='nf-warn full';w.setAttribute('role','alert');f.insertAdjacentElement('afterend',w);}
      var msg=st.days<0?T('This ARC has already expired.'):({en:'This ARC expires in '+st.days+' days.',zh:'此证件将在'+st.days+'天后到期。',ko:'등록증이 '+st.days+'일 후 만료됩니다.'})[lg()];
      var sig=msg+lg();
      if(w.dataset.s!==sig){w.dataset.s=sig;w.innerHTML='<b></b><span></span>';w.firstChild.textContent=T("Prepaid can't be made with this ARC");w.lastChild.textContent=msg+' '+T('A prepaid SIM needs at least 3 months of validity left. Ask the customer for a renewed ARC, or use a passport.');}
    }
    ['saveCustomerBtn','savePrintCustomerBtn'].forEach(function(id){var b=$(id);if(b)b.classList.toggle('nf-dis',!!(on&&st.block));});
  }
  /* called at the top of both save functions: true = blocked (and says why) */
  window.newCustomerArcBlocked=function(){
    tick();
    var b=$('saveCustomerBtn');
    if(b&&b.classList.contains('nf-dis')){try{toast(T('Not saved: ARC expires in less than 3 months'));}catch(x){}return true;}
    return false;
  };
  /* ---------- per-open setup and ticking ---------- */
  var wasOn=false;
  function today(){var n=new Date();return n.getFullYear()+'-'+pad(n.getMonth()+1)+'-'+pad(n.getDate());}
  function tickPre(form){
    var pre=isNew()&&vis($('prepaid3mFields'));
    if(!pre){if(form.dataset.nf==='pre')unbuild(form);arcUI(false);return;}
    buildPre(form);
    /* plan type: only new sign-up or number port */
    var pt=$('f_planType');
    if(pt&&pt.options.length>2){pt.__all=pt.__all||[].slice.call(pt.options);var keep=[].slice.call(pt.options).filter(function(o){return /신규가입|번호이동/.test(o.value+o.text);}).slice(0,2);var cur=pt.value;pt.innerHTML='';keep.forEach(function(o){pt.appendChild(o);});if(keep.some(function(o){return o.value===cur;}))pt.value=cur;}
    /* carrier network is taken from the carrier type; SIM phone from the phone field */
    var cf=ff('f_carrierType');if(cf)cf.style.display='none';
    var pf=ff('p3_number');if(pf)pf.style.display='none';
    var sc=$('p3_svcCarrierType_group'),cn=$('f_carrierType');
    if(sc&&cn){var net=carrierNet(sc.dataset.selected);if(net&&cn.value!==net)cn.value=net;}
    var ph=$('f_phone'),pn=$('p3_number');if(ph&&pn&&pn.value!==ph.value&&document.activeElement!==pn)pn.value=ph.value;
    mirror('p3_company_group','Company');mirror('p3_svcCarrierType_group','Carrier type');
    planTiles();dobSetup('f_dob');dobInfo($('f_dob'));stepper('f_years');arcUI(true);
    var ad=$('p3_activationDate');if(ad&&!ad.value)ad.value=today();
  }
  /* ---------- postpaid new-customer modal ---------- */
  function ovP(){return $('newPostpaidModalOverlay');}
  function buildPost(form){
    if(form.dataset.nf==='post')return;
    var groups=[
      ['Customer','user',['pc_name','pc_nationality','pc_dob','pc_idType_group','pc_idNumber','pc_occupation','pc_years']],
      ['Application','doc',['pc_workType_group','pc_handlerName_group']],
      ['Postpaid plan','card',['pc_plan_group','pc_contractLength_group','pc_company_group','pc_partnerCompany_group','pc_svcCarrierType_group','pc_number','pc_activationDate','pc_monthlyFee','pc_simType_group']],
      ['Company price & discount','coin',['pc_expectedProfit','pc_usimFee','pc_discountPerMonth','pc_discountMonths','pc_netExpectedPreview']],
      ['Notes','note',['pc_referralFriend','pc_notes']]
    ];
    var made=groups.map(function(g){var c=card(g[0],g[1]);mv(c.querySelector('.nf-body'),g[2]);return c;});
    made.forEach(function(c){form.appendChild(c);});
    form.classList.add('nf','nf-post');form.dataset.nf='post';
  }
  function tickPost(){
    var o=ovP();if(!o)return;
    var form=o.querySelector('.modal-body > .form-grid');if(!form)return;
    buildPost(form);
    var w=$('pc_workType_group');
    if(w){
      var wo=[];try{wo=JSON.parse(w.dataset.options||'[]');}catch(e){}
      var wl=ff('pc_workType_group');var lb=wl&&wl.querySelector('label');
      if(wo.length!==2||!w.dataset.selected){var ws=w.dataset.selected;if(['신규가입','번호이동'].indexOf(ws)<0)ws='신규가입';renderCompactOptionField('pc_workType_group',['신규가입','번호이동'],ws,T('Plan type'));}
      if(lb&&lb.textContent!==T('Plan type')){lb.removeAttribute('data-i18n');lb.textContent=T('Plan type');}
    }
    var cl=$('pc_contractLength_group');
    if(cl){
      var co=[];try{co=JSON.parse(cl.dataset.options||'[]');}catch(e){}
      if(co.length!==2||co.indexOf('185')>=0){var cs=cl.dataset.selected;if(['245','365'].indexOf(cs)<0)cs='245';renderCompactOptionField('pc_contractLength_group',['245','365'],cs,cl.dataset.title||'Contract length');}
    }
    chipsFor('pc_contractLength_group',' '+T('days'));
    mirror('pc_plan_group');
    dobSetup('pc_dob');dobInfo($('pc_dob'));stepper('pc_years');
  }
  function chipsFor(gid,suffix){
    var g=$(gid);if(!g)return;
    var opts=[];try{opts=JSON.parse(g.dataset.options||'[]');}catch(e){}
    if(!opts.length)return;
    var cid=gid+'_chips',row=$(cid);
    if(!row){row=document.createElement('div');row.id=cid;row.className='nf-chips';g.insertAdjacentElement('afterend',row);
      row.addEventListener('click',function(e){var b=e.target.closest('.nf-chip');if(!b)return;var cur=$(gid);var o=[];try{o=JSON.parse(cur.dataset.options||'[]');}catch(x){}
        renderCompactOptionField(gid,o,b.getAttribute('data-v'),cur.dataset.title);});}
    g.style.display='none';
    var sel=g.dataset.selected||'';var sig=opts.join('|')+'|'+sel+'|'+lg();
    if(row.dataset.sig===sig)return;row.dataset.sig=sig;
    row.innerHTML='';
    opts.forEach(function(v){var b=document.createElement('button');b.type='button';b.className='nf-chip'+(v===sel?' on':'');b.setAttribute('data-v',v);b.textContent=v+suffix;row.appendChild(b);});
  }
  function tick(){
    var po=ovP();if(po&&shown(po)){tickPost();}
    var o=ov(),form=$('customerForm');if(!o||!form)return;
    if(!shown(o)){wasOn=false;if(!(ovP()&&shown(ovP())))dpClose();return;}
    if(!wasOn){wasOn=true;}
    tickPre(form);
  }
  window.refreshCustomerForms=function(){try{tick();}catch(e){console.error('customer form layout',e);}};
  ['input','change','click'].forEach(function(t){
    document.addEventListener(t,function(e){
      var x=e.target;if(x&&x.closest&&x.closest('#customerModalOverlay,#newPostpaidModalOverlay'))setTimeout(window.refreshCustomerForms,0);
    });
  });
})();

/* Date fields: Chrome lets the year run to 6 digits, so after typing "2007" it waits instead of
   jumping to the month. A 4-digit max year makes it move on to month, then day, by itself.
   Also covers date fields added to the page later. */
(function(){
  const fix = el=>{ if(el && el.type==='date' && !el.max) el.max = '9999-12-31'; };
  document.querySelectorAll('input[type="date"]').forEach(fix);
  document.addEventListener('focusin', e=> fix(e.target), true);
})();

/* ---------------- Age check (top bar) ----------------
   Type a date of birth (2007-05-12, 20070512, or the first 6 digits of an ARC / ID number such as
   070512) and see the age. Under 19: the day they turn 19 and roughly how long until then. */
function parseBirthInput(v){
  v = String(v||'').trim(); if(!v) return null;
  let y, m, d, mm;
  const digits = v.replace(/\D/g,'');
  if((mm = v.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/))){ y=+mm[1]; m=+mm[2]; d=+mm[3]; }
  else if(/^\d{8}$/.test(digits)){ y=+digits.slice(0,4); m=+digits.slice(4,6); d=+digits.slice(6,8); }
  else if(/^\d{6}$/.test(digits) || /^\d{6}\d{7}$/.test(digits)){   // YYMMDD, or a full 13-digit ARC / ID number
    const yy = +digits.slice(0,2), cur = new Date().getFullYear() % 100;
    y = (yy > cur ? 1900 : 2000) + yy; m=+digits.slice(2,4); d=+digits.slice(4,6);
  } else return null;
  const dt = new Date(y, m-1, d);
  if(dt.getFullYear()!==y || dt.getMonth()!==m-1 || dt.getDate()!==d) return null;
  if(dt > new Date()) return null;
  return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
/* calendar difference from date a to later date b: {y, m, d} */
function calDiff(a, b){
  const A = new Date(a+'T00:00:00'), B = new Date(b+'T00:00:00');
  let y = B.getFullYear()-A.getFullYear(), m = B.getMonth()-A.getMonth(), d = B.getDate()-A.getDate();
  if(d < 0){ m--; d += new Date(B.getFullYear(), B.getMonth(), 0).getDate(); }
  if(m < 0){ y--; m += 12; }
  return {y, m, d};
}
function calDiffText(x){
  const zh = LANG==='zh', parts = [];
  if(x.y) parts.push(zh ? x.y+'年' : x.y+(x.y===1?' year':' years'));
  if(x.m) parts.push(zh ? x.m+'个月' : x.m+(x.m===1?' month':' months'));
  if(x.d || !parts.length) parts.push(zh ? x.d+'天' : x.d+(x.d===1?' day':' days'));
  return zh ? parts.join('') : parts.join(' ');
}
function birthdayOn(dob, years){   // Feb 29 birthdays fall on Mar 1 in other years
  const y = Number(dob.slice(0,4))+years, m = Number(dob.slice(5,7)), d = Number(dob.slice(8,10));
  const dt = new Date(y, m-1, d); if(dt.getMonth()!==m-1) dt.setDate(0), dt.setDate(dt.getDate()+1);
  return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
}
function renderAgeCheck(){
  const zh = LANG==='zh', inp = document.getElementById('ageCheckInput'), out = document.getElementById('ageCheckResult'), hint = document.getElementById('ageCheckHint');
  const raw = inp.value, dob = parseBirthInput(raw);
  hint.textContent = raw.trim() && !dob ? (zh ? '日期无法识别 — 例如 2007-05-12、20070512 或 070512' : 'Can\'t read that date — try 2007-05-12, 20070512 or 070512') : (dob ? fmtDateHuman(dob) : '');
  hint.classList.toggle('bad', !!(raw.trim() && !dob));
  if(!dob){ out.innerHTML = ''; return; }
  const age = calcAge(dob), today = todayISO();
  if(age < 19){
    const t19 = birthdayOn(dob, 19), left = calDiff(today, t19), days = daysBetween(today, t19);
    out.innerHTML = `<div class="age-card warn">
      <div class="age-big">${age}<span>${zh?'岁':(age===1?' year old':' years old')}</span></div>
      <div class="age-tag">${zh?'未满19岁':'Under 19'}</div>
      <div class="age-line">${zh?`<b>${fmtDateHuman(t19)}</b> 满19岁`:`Turns 19 on <b>${fmtDateHuman(t19)}</b>`}</div>
      <div class="age-line">${zh?`还有约 <b>${calDiffText(left)}</b>（${days}天）`:`In about <b>${calDiffText(left)}</b> (${days} ${days===1?'day':'days'})`}</div>
    </div>`;
  } else {
    const next = birthdayOn(dob, age+1), nd = daysBetween(today, next);
    const isToday = birthdayOn(dob, age)===today;
    out.innerHTML = `<div class="age-card ok">
      <div class="age-big">${age}<span>${zh?'岁':' years old'}</span></div>
      <div class="age-tag">${zh?'已满19岁':'19 or older'}</div>
      <div class="age-line">${isToday ? (zh?'今天生日':'Birthday today') : (zh?`下次生日：${fmtDateHuman(next)}（${nd}天后）`:`Next birthday: ${fmtDateHuman(next)} (in ${nd} ${nd===1?'day':'days'})`)}</div>
    </div>`;
  }
}
function openAgeCheck(prefill){
  const zh = LANG==='zh';
  document.getElementById('ageCheckTitle').textContent = zh ? '年龄计算' : 'Age check';
  document.getElementById('ageCheckLabel').textContent = zh ? '出生日期' : 'Date of birth';
  const inp = document.getElementById('ageCheckInput');
  if(prefill!==undefined) inp.value = prefill;
  renderAgeCheck();
  document.getElementById('ageCheckModalOverlay').classList.add('show');
  setTimeout(()=>{ inp.focus(); inp.select(); }, 50);
}
(function(){
  const b = document.getElementById('btnAgeCheck'); if(!b) return;
  b.addEventListener('click', ()=> openAgeCheck());
  document.getElementById('ageCheckInput').addEventListener('input', renderAgeCheck);
  const setTitle = ()=>{ const tt = LANG==='zh' ? '年龄计算' : 'Age check'; b.title = tt; b.setAttribute('aria-label', tt); };
  setTitle(); document.addEventListener('click', e=>{ if(e.target.closest && e.target.closest('.lang-btn')) setTimeout(setTitle, 0); });
})();

