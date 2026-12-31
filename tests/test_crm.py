"""
365 Hi Mobile CRM - automatic checks run by GitHub before every publish.
Uses MADE-UP customers only (generated below) and an in-memory stand-in server.

Run locally:  pip install playwright && playwright install chromium
              python tests/test_crm.py          (from the repo folder)
Exit code 0 = all checks passed; 1 = something broke (the site is then NOT published).
"""
import json, os, sys, threading, functools, http.server, socketserver, subprocess, time, datetime, traceback, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_PORT, API_PORT = 8765, 4000
API = f"http://127.0.0.1:{API_PORT}"
CHROME = os.environ.get("CHROME_PATH") or None

# ---------------------------------------------------------------- made-up data
TODAY = datetime.date.today()
def d(days): return (TODAY + datetime.timedelta(days=days)).isoformat()
def make_seed():
    cs, ss = [], []
    nats = ["VIETNAM", "CHINA", "NEPAL", "UZBEKISTAN", "INDONESIA", "MONGOLIA"]
    for i in range(48):
        cid = f"c{i}"
        post = i % 4 == 0
        dob = "2009-05-01" if i % 11 == 3 else f"{1985 + i % 15}-0{1 + i % 9}-1{i % 9}"   # some under 19
        cs.append({"id": cid, "name": f"TEST CUSTOMER {i}", "phone": f"010-{1000 + i:04d}-{2000 + i:04d}",
                   "nationality": nats[i % len(nats)], "dob": dob, "idType": "Passport" if i % 5 == 0 else "ARC",
                   "idNumber": f"P{i:05d}" if i % 5 == 0 else f"9{i:05d}-5000000", "idExpiry": "2030-01-01",
                   "subType": "postpaid" if post else "prepaid", "carrierType": "KT", "planType": "" if i % 7 == 0 else "신규가입",
                   "referral": "school", "rating": 1 + i % 5, "handlerName": "Staff", "years": i % 6, "occupation": "Student",
                   "createdAt": d(-200 + i)})
        if post:
            plan = ["5G EASY L", "5G PLAN C", "PLAN A", "5G EASY M"][i % 4]
            ss.append({"id": f"s{i}", "customerId": cid, "type": "postpaid", "plan": plan, "activationDate": d(-120 - i),
                       "durationDays": 365, "expiryDate": d(245 - i), "status": "active", "isActive": True, "changeReason": "new",
                       "price": 0, "sellingPrice": 0, "received": 0, "paymentMethod": "", "monthlyFee": 22000,
                       "discountPerMonth": 3000 if i % 8 == 0 else 0, "company": "청춘", "partnerCompany": "SK",
                       "svcCarrierType": "SKT", "carrier": "SKT", "number": f"010-{1000 + i:04d}-{2000 + i:04d}"})
        else:
            dur = [30, 60, 90][i % 3]
            start = -10 - i * 3
            ss.append({"id": f"s{i}", "customerId": cid, "type": "prepaid", "plan": f"{dur}일", "activationDate": d(start),
                       "durationDays": dur, "expiryDate": d(start + dur), "status": "active", "isActive": True,
                       "changeReason": "recharge" if i % 6 == 1 else "new", "price": 36000 if dur == 30 else 99000,
                       "sellingPrice": 36000 if dur == 30 else 99000, "received": 20000 if i % 9 == 2 else (36000 if dur == 30 else 99000),
                       "paymentMethod": "" if i % 3 == 0 else "cash", "company": "프리티Free T", "svcCarrierType": "LGU알뜰폰",
                       "carrier": "LGU알뜰폰", "number": f"010-{1000 + i:04d}-{2000 + i:04d}"})
            if i % 6 == 1:   # an older, ended plan in the history
                ss.append({"id": f"h{i}", "customerId": cid, "type": "prepaid", "plan": "90일", "activationDate": d(start - 90),
                           "durationDays": 90, "expiryDate": d(start), "status": "active", "isActive": False, "endedAt": d(start),
                           "endedSeq": i, "changeReason": "plan_change", "price": 99000, "sellingPrice": 99000, "received": 99000,
                           "paymentMethod": "cash", "company": "프리티Free T", "svcCarrierType": "LGU알뜰폰", "carrier": "LGU알뜰폰"})
    cs[5]["idChangeRequest"] = {"status": "pending", "requestedDate": d(-3), "handledBy": "Staff"}
    dup = dict(cs[6]); dup.update({"id": "c_dup", "name": "TEST CUSTOMER 6 COPY"}); cs.append(dup)
    img = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    tpls = [{"id": "t1", "name": "KT form", "carrier": "KT", "purpose": "general", "imageDataUrl": img, "fields": []},
            {"id": "t2", "name": "SKT form", "carrier": "SKT", "purpose": "general", "imageDataUrl": img, "fields": []}]
    return {"customers": cs, "services": ss, "templates": tpls, "reminderState": {}}

# ---------------------------------------------------------------- servers
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def start_servers():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", SITE_PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    mock = subprocess.Popen(["node", os.path.join(ROOT, "tests", "mock_server.js")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: urllib.request.urlopen(API + "/api/health"); break
        except Exception: time.sleep(0.1)
    return srv, mock
def api_state(): return json.loads(urllib.request.urlopen(API + "/__state").read())
def api_seed(seed):
    urllib.request.urlopen(urllib.request.Request(API + "/__seed", data=json.dumps(seed).encode(), method="POST",
                                                  headers={"Content-Type": "application/json"}))

# ---------------------------------------------------------------- checks
RESULTS = []
def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("  PASS  " if cond else "  FAIL  ") + name + ("" if cond else f"   -> {detail}"))

def open_app(b, seed, lang="en", server=False):
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, timezone_id="Asia/Seoul")
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("dialog", lambda dlg: dlg.accept())
    pg.route("**/cdnjs.cloudflare.com/**", lambda r: r.fulfill(status=200, body="window.XLSX={utils:{}};", content_type="application/javascript"))
    pg.route("**/cdn.sheetjs.com/**", lambda r: r.fulfill(status=200, body="window.XLSX={utils:{}};", content_type="application/javascript"))
    pg.goto(f"http://127.0.0.1:{SITE_PORT}/index.html")
    if server:
        pg.evaluate("(l)=>{localStorage.clear();localStorage.setItem('himobile_crm_lang',l)}", lang); pg.reload(); pg.wait_for_timeout(400)
        pg.fill("#lockServerUrl", API); pg.fill("#lockPassword", "test-only-key"); pg.click("#lockUnlockBtn")
        pg.wait_for_function("document.getElementById('appRoot').style.display!=='none'", timeout=15000); pg.wait_for_timeout(2000)
    else:
        pg.evaluate("(a)=>{localStorage.clear();localStorage.setItem('himobile_crm_v1',JSON.stringify(a[0]));localStorage.setItem('himobile_unlocked','1');localStorage.setItem('himobile_crm_lang',a[1]);}", [seed, lang])
        pg.reload(); pg.wait_for_timeout(1200)
    pg.evaluate("window.quickPrintService=function(){}; window.print=function(){};")
    return ctx, pg, errs

def ids(rows): return {r["id"] for r in rows}

def run(b):
    seed = make_seed()

    print("Every page and every customer profile opens without errors")
    for lang in ("en", "zh"):
        ctx, pg, errs = open_app(b, seed, lang)
        for page in ("dashboard", "sheet", "ai", "reminders", "reports", "templates", "io"):
            pg.evaluate(f"goTo('{page}')"); pg.wait_for_timeout(150)
        bad = pg.evaluate("""()=>{const out=[]; for(const c of DB.customers){ openCustomerDetail(c.id);
            const b=document.getElementById('detailBody'); if(!b.querySelector('.pf-card')||!b.querySelector('#detailActiveSub')) out.push(c.id); closeAllModals(); } return out; }""")
        check(f"[{lang}] all pages render", not errs, errs[:3])
        check(f"[{lang}] all {len(seed['customers'])} profiles show their cards", not bad, bad[:5])
        ctx.close()

    print("New customer, edit, and the data rules")
    ctx, pg, errs = open_app(b, seed)
    n0 = pg.evaluate("[DB.customers.length, DB.services.length]")
    pg.click("#btnNewCustomerTop"); pg.click("#chooseTypePrepaid"); pg.wait_for_timeout(300)
    pg.fill("#f_name", "CI NEW PREPAID"); pg.fill("#f_phone", "010-7777-0001"); pg.fill("#f_nationality", "NEPAL"); pg.fill("#f_dob", "990101")
    pg.evaluate("[...document.querySelectorAll('#f_idType_group .tile-radio')].find(x=>x.dataset.val==='Passport').click()"); pg.fill("#f_idNumber", "PCI1")
    pg.select_option("#p3_company_group_mirror", index=2); pg.wait_for_timeout(100)
    pg.select_option("#p3_svcCarrierType_group_mirror", index=1); pg.wait_for_timeout(200)
    pg.evaluate("[...document.querySelectorAll('#p3_prepaidPlan_group [data-val]')].find(x=>x.dataset.val==='90').click()"); pg.wait_for_timeout(100)
    pg.fill("#p3_tax", "5000"); pg.wait_for_timeout(50)
    check("card tax is added to the total (55,000 + 5,000)", pg.input_value("#p3_finalPricePreview") == "₩60,000", pg.input_value("#p3_finalPricePreview"))
    pg.click("#saveCustomerBtn"); pg.wait_for_timeout(700)
    r = pg.evaluate("""(()=>{const c=DB.customers.find(c=>c.name==='CI NEW PREPAID'); if(!c) return null; const s=activeSubscriptionFor(c.id);
        return {phone:c.phone, num:s&&s.number, type:s&&s.type, dur:s&&s.durationDays, pay:s?(s.paymentMethod||''):null}})()""")
    check("new prepaid customer is saved with its plan", r and r["type"] == "prepaid" and r["num"] == "010-7777-0001", r)
    check("payment method is blank unless chosen", r and r["pay"] == "", r)
    tot = pg.evaluate("(s=>[s.price,s.sellingPrice,s.received])(activeSubscriptionFor(DB.customers.find(c=>c.name==='CI NEW PREPAID').id))")
    check("only the total is saved (price 55,000, total 60,000)", tot == [55000, 60000, 60000], tot)
    pg.evaluate("closeAllModals(); openCustomerModal(DB.customers.find(c=>c.name==='CI NEW PREPAID'))"); pg.wait_for_timeout(300)
    check("editing shows the tax again, so re-saving keeps it", pg.input_value("#p3_tax") == "5000")
    pg.evaluate("closeAllModals()")

    cid = "c1"
    before = pg.evaluate(f"JSON.stringify(getCustomer('{cid}'))")
    pg.evaluate("closeAllModals()"); pg.evaluate(f"openCustomerModal(getCustomer('{cid}'))"); pg.wait_for_timeout(300)
    check("Edit profile after New customer keeps the prepaid fields", pg.evaluate("!!document.getElementById('p3_number')"))
    pg.fill("#f_notes", "ci note"); pg.click("#saveCustomerBtn"); pg.wait_for_timeout(600)
    after = pg.evaluate(f"JSON.stringify(getCustomer('{cid}'))")
    b0, a0 = json.loads(before), json.loads(after)
    norm = lambda v: "" if v is None else v      # a missing field saved as "" is the same thing
    changed = sorted(k for k in set(b0) | set(a0) if norm(b0.get(k)) != norm(a0.get(k)) and k not in ("updatedAt",))
    check("editing one field changes only that field", changed == ["notes"], changed)

    pg.evaluate("closeAllModals()"); pg.click("#btnNewCustomerTop"); pg.click("#chooseTypePrepaid"); pg.wait_for_timeout(300)
    pg.fill("#f_name", "CI ARC SOON"); pg.fill("#f_phone", "010-7777-0002")
    pg.evaluate("[...document.querySelectorAll('#f_idType_group .tile-radio')].find(x=>x.dataset.val==='ARC').click()")
    soon = (TODAY + datetime.timedelta(days=40)).strftime("%y%m%d")
    pg.fill("#f_idExpiry", soon)
    pg.select_option("#p3_company_group_mirror", index=2); pg.select_option("#p3_svcCarrierType_group_mirror", index=1); pg.wait_for_timeout(200)
    pg.click("#saveCustomerBtn"); pg.wait_for_timeout(500)
    check("ARC expiring within 3 months blocks a new prepaid customer", pg.evaluate("!DB.customers.some(c=>c.name==='CI ARC SOON')"))
    pg.evaluate("closeAllModals()")

    expect = {"5G EASY M": ["청춘", "SK", "SKT"], "5G EASY L": ["청춘", "SK", "SKT"], "5G PLAN C": ["청춘", "LG", "LGU"], "PLAN A": ["청춘", "KTM", "KT"]}
    for plan, want in expect.items():
        pg.evaluate("openNewPostpaidModal()"); pg.wait_for_timeout(200)
        pg.evaluate(f"[...document.querySelectorAll('#pc_plan_group [data-val]')].find(x=>x.dataset.val==={json.dumps(plan)}).click()"); pg.wait_for_timeout(150)
        got = pg.evaluate("['pc_company_group','pc_partnerCompany_group','pc_svcCarrierType_group'].map(i=>document.getElementById(i).dataset.selected)")
        check(f"postpaid plan {plan} fills in its company / partner / carrier", got == want, got)
        pg.evaluate("closeAllModals()")
    pg.evaluate("openNewPostpaidModal()"); pg.wait_for_timeout(200)
    pg.fill("#pc_name", "CI NEW POSTPAID"); pg.fill("#pc_nationality", "CHINA"); pg.fill("#pc_number", "010-7777-0003")
    pg.evaluate("[...document.querySelectorAll('#pc_plan_group [data-val]')].find(x=>x.dataset.val==='5G EASY L').click()"); pg.wait_for_timeout(150)
    pg.click("#savePostpaidCustomerBtn"); pg.wait_for_timeout(600)
    r = pg.evaluate("(()=>{const c=DB.customers.find(c=>c.name==='CI NEW POSTPAID'); const s=c&&activeSubscriptionFor(c.id); return s&&[s.plan,s.durationDays]})()")
    check("new postpaid customer is saved with its plan", r == ["5G EASY L", 365], r)

    print("Dashboard and Reminders")
    pg.evaluate("closeAllModals(); goTo('dashboard')"); pg.wait_for_timeout(400)
    check("dashboard shows 4 key figures", pg.locator("#dashStats .dash-kpi").count() == 4)
    check("revenue is compared with the same days last month", "same days last month" in pg.inner_text("#dashStats") or "no data" in pg.inner_text("#dashStats") or "New vs" in pg.inner_text("#dashStats"))
    shown = pg.evaluate("[...document.querySelectorAll('#chartNationality .bar-row')].filter(r=>r.style.display!=='none').length")
    total = pg.evaluate("document.querySelectorAll('#chartNationality .bar-row').length")
    if total > 6:
        pg.click("#chartNationality .more-toggle"); pg.wait_for_timeout(100)
        opened = pg.evaluate("[...document.querySelectorAll('#chartNationality .bar-row')].filter(r=>r.style.display!=='none').length")
        check("long lists fold to 6 with 'Show more'", shown == 6 and opened == total, (shown, opened, total))
    pg.click("[data-dash-opp=u19]"); pg.wait_for_timeout(400)
    check("an opportunity on the dashboard opens that AI Insights list", pg.evaluate("currentPage==='ai' && aiGroup==='u19'"))
    pg.evaluate("reminderTab='all'; goTo('reminders')"); pg.wait_for_timeout(300)
    rid = pg.evaluate("document.querySelector('#reminderList [data-rem-done]')?.dataset.remDone")
    if rid:
        pg.click(f"#reminderList [data-rem-done='{rid}']"); pg.wait_for_timeout(200)
        check("Complete marks a reminder done (and stays on the page)", pg.evaluate(f"DB.reminderState['{rid}']==='completed' && currentPage==='reminders'"))
        pg.evaluate("reminderTab='done'; renderReminders()"); pg.wait_for_timeout(200)
        pg.click(f"#reminderList [data-rem-followup='{rid}']"); pg.wait_for_timeout(200)
        check("Reopen puts it back", pg.evaluate(f"DB.reminderState['{rid}']==='pending'"))
    for tab in ("today", "week", "overdue", "all", "expiring", "postpaidContract", "idChange", "infochange", "old", "done"):
        pg.evaluate(f"reminderTab='{tab}'; renderReminders()"); pg.wait_for_timeout(60)
    check("every Reminders tab opens", not errs, errs[:3])

    print("Reports and Import / Export")
    pg.evaluate("goTo('reports')"); pg.wait_for_timeout(300)
    check("Reports shows sales by staff", pg.locator(".rep-staff-row").count() > 0)
    opts = pg.evaluate("[...document.getElementById('repMonthSelect').options].map(o=>o.value)")
    for v in opts[:4]:
        pg.select_option("#repMonthSelect", v); pg.wait_for_timeout(120)
    pg.click("[data-reportview=daily]"); pg.wait_for_timeout(200)
    day = pg.evaluate("DB.services.find(s=>s.activationDate)?.activationDate")
    pg.fill("#repDaySelect", day); pg.dispatch_event("#repDaySelect", "change"); pg.wait_for_timeout(200)
    rows = pg.locator("#repDailyPrepaidList .rep-day-row, #repDailyPostpaidList .rep-day-row").count()
    tagged = pg.locator("#repDailyPrepaidList .rep-day-row .plan-tag, #repDailyPostpaidList .rep-day-row .plan-tag").count()
    check("daily report shows each sale's plan", rows > 0 and tagged == rows, (rows, tagged))
    check("Reports month and daily views work", not errs and pg.is_visible("#repDaySelect") and not pg.is_visible("#repMonthSelect"), errs[:3])
    pg.click("[data-reportview=monthly]"); pg.wait_for_timeout(100)
    pg.evaluate("goTo('io')"); pg.wait_for_timeout(300)
    check("Import / Export month list is filled in", pg.evaluate("document.getElementById('bulkClearPaymentMonth').options.length") > 1)
    n_c = pg.evaluate("DB.customers.length")
    pg.click("#btnFormatData"); pg.wait_for_timeout(200)
    check("Delete all data asks to type 365HIMOBILE", pg.is_visible(".danger-box") and pg.is_disabled(".danger-box [data-ok]"))
    pg.fill(".danger-input", "365himobile"); pg.wait_for_timeout(50)
    still = pg.is_disabled(".danger-box [data-ok]")
    pg.fill(".danger-input", "365HIMOBILE"); pg.wait_for_timeout(50)
    check("only the exact word unlocks the button", still and not pg.is_disabled(".danger-box [data-ok]"))
    pg.click(".danger-box [data-x]"); pg.wait_for_timeout(150)
    check("Cancel leaves all data untouched", pg.evaluate("DB.customers.length") == n_c and not pg.is_visible(".danger-box"))
    month = pg.evaluate("[...document.getElementById('bulkClearPaymentMonth').options].map(o=>o.value).find(v=>v && DB.services.some(s=>(s.activationDate||'').startsWith(v) && s.paymentMethod))")
    if month:
        pg.select_option("#bulkClearPaymentMonth", month); pg.click("#btnBulkClearPayment"); pg.wait_for_timeout(200)
        pg.fill(".danger-input", "365HIMOBILE"); pg.click(".danger-box [data-ok]"); pg.wait_for_timeout(400)
        left = pg.evaluate(f"DB.services.filter(s=>(s.activationDate||'').startsWith('{month}') && s.paymentMethod).length")
        check("bulk clear runs after typing 365HIMOBILE", left == 0, left)

    print("AI Insights")
    pg.evaluate("closeAllModals(); goTo('ai')"); pg.wait_for_timeout(400)
    n_before = pg.evaluate("Number(document.getElementById('aiListCount').textContent)")
    check("AI Insights shows a list straight away", n_before > 0 and pg.locator(".aio-row").count() == n_before, n_before)
    pg.click(".aio-row [data-ai-done]"); pg.wait_for_timeout(300)
    n_after = pg.evaluate("Number(document.getElementById('aiListCount').textContent)")
    marked = pg.evaluate("Object.entries(DB.reminderState).filter(([k,v])=>k.startsWith('ai:')&&v.startsWith('contacted|')).length")
    check("'Mark contacted' saves and takes the customer off the list", n_after == n_before - 1 and marked == 1, (n_before, n_after, marked))
    pg.check("#aiShowContacted"); pg.wait_for_timeout(200); pg.click(".aio-row.done [data-ai-undone]"); pg.wait_for_timeout(200); pg.uncheck("#aiShowContacted"); pg.wait_for_timeout(200)
    check("undoing 'contacted' puts the customer back", pg.evaluate("Number(document.getElementById('aiListCount').textContent)") == n_before)
    for g in ("u19", "rech", "end", "up"):
        pg.click(f"[data-ai-group={g}]"); pg.wait_for_timeout(150)
    check("every AI group opens", not errs, errs[:3])

    print("번호이동 / number port")
    pg.evaluate("closeAllModals(); window.__dbKeep = JSON.stringify(DB); true")
    # one customer moved through each situation; plans = [start (days ago), length, company, why it was replaced]
    pg.evaluate("""window.__port = plans=>{ const c = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';}); c.phone = '010-9999-0001';
        DB.services = DB.services.filter(s=>s.customerId!==c.id);
        plans.forEach(([ago, len, company, why], i)=> DB.services.push({id:'port'+i, customerId:c.id, type:'prepaid', plan:len+'일', activationDate:addDaysISO(todayISO(),-ago), durationDays:len,
          expiryDate:addDaysISO(todayISO(),len-ago), isActive:i===plans.length-1, endedSeq:i+1, changeReason:why||'new', price:len===30?36000:55000, sellingPrice:55000, received:55000, paymentMethod:'cash', company, number:c.phone, simType:'esim'}));
        closeAllModals(); openCustomerDetail(c.id); return c.id; };
      window.__portBtn = plans=>{ __port(plans); const b = document.getElementById('btnExtension'); return !b ? 'none' : b.disabled ? (b.title.match(/day \\d+/)||[''])[0] : 'on'; }; true;""")
    days = pg.evaluate("[['스마텔SMS',90],['스마텔SMS',91],['프리티Free T',93],['프리티Free T',94],['벨류컨SMT',93],['',93]].map(([co,n])=>__portBtn([[n,90,co]]))")
    check("번호이동 opens on day 91 for 스마텔, day 94 for the others", days == ["day 91", "on", "day 94", "on", "day 94", "day 94"], days)
    cnt = pg.evaluate("""[ __portBtn([[400,90,'프리티Free T']]),
        __portBtn([[600,90,'프리티Free T','extension'],[500,90,'프리티Free T','extension'],[400,90,'프리티Free T','extension'],[300,90,'프리티Free T','extension'],[200,90,'프리티Free T','extension'],[100,90,'프리티Free T']]),
        __portBtn([[200,90,'프리티Free T','extension'],[50,90,'프리티Free T']]),
        __portBtn([[100,30,'프리티Free T','recharge'],[70,30,'프리티Free T','recharge'],[40,30,'프리티Free T','recharge'],[10,30,'프리티Free T']]),
        __portBtn([[200,90,'프리티Free T','plan_change'],[20,60,'프리티Free T']]) ]""")
    check("no end date, no maximum; counted from the last sign-up or 번호이동, recharges don't restart it", cnt == ["on", "on", "day 94", "on", "day 94"], cnt)
    name = pg.evaluate("(__port([[100,90,'스마텔SMS']]), document.getElementById('btnExtension').textContent.trim())")
    check("the button is called 번호이동 / Number port", name == "번호이동 Number port", name)
    made = []
    for n in (30, 60, 90):
        cid = pg.evaluate("__port([[100,90,'스마텔SMS']])")
        pg.click("#btnExtension"); pg.wait_for_timeout(200)
        tiles = pg.evaluate("[...document.querySelectorAll('#pa_prepaidPlan_group [data-val]')].map(x=>x.dataset.val)")
        pg.evaluate(f"document.querySelector('#pa_prepaidPlan_group [data-val=\"{n}\"]').click()"); pg.wait_for_timeout(150)
        if n == 30: pg.fill("#pa_price", "36000")   # priced like a recharge, still a 번호이동
        note = pg.evaluate(f"document.getElementById('pa_endNote').textContent.includes(fmtDateHuman(addDaysISO(todayISO(),{n})))")
        pg.click("#savePrepaidAssignBtn"); pg.wait_for_timeout(300)
        made.append(pg.evaluate("""([cid,n])=>{ const a = activeSubscriptionFor(cid), l = planLengthLabel(a), e = extensionInfo(cid);
            return [a.durationDays===n && a.expiryDate===addDaysISO(todayISO(),n), a.number, a.simType, l[0], l[1], e.eligible, e.since===todayISO(),
              ['m1','m2','m3','ext','norc','rc'].filter(f=>repPlanMatch(a,f)).join(' '), prepaidExportRow(getCustomer(cid),a)[9]]; }""", [cid, n]) + [tiles, note])
    exp = lambda n, sim, txt, f: [True, "010-9999-0001", sim, "ext", txt, False, True, f + " ext norc", "번호이동", ["30", "60", "90"], True]
    check("번호이동 for 1, 2 or 3 months: same number, right end date, own tag, right report filters", made ==
          [exp(30, "physical", "번호이동 1 month", "m1"), exp(60, "physical", "번호이동 2 months", "m2"), exp(90, "esim", "번호이동 3 months", "m3")], made)

    pg.evaluate("closeAllModals(); Object.assign(DB, JSON.parse(__dbKeep)); saveDB(DB)")   # back to the test data as it was

    print("New customer starts with no company")
    pg.evaluate("(()=>{ closeAllModals(); const c = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid' && a.company;}); openCustomerDetail(c.id); })()")
    pick = "['p3_company_group','p3_svcCarrierType_group'].flatMap(i=>[document.getElementById(i).dataset.selected||'', (document.getElementById(i+'_mirror')||{value:''}).value])"
    pg.click("text=Edit profile"); pg.wait_for_timeout(300); edited = pg.evaluate(pick)
    pg.evaluate("closeAllModals()"); pg.click("#btnNewCustomerTop"); pg.click("#chooseTypePrepaid"); pg.wait_for_timeout(300); fresh = pg.evaluate(pick)
    check("after editing a customer, New customer has no company or carrier filled in", edited[0] and edited[2] and fresh == [""] * 4, (edited, fresh))
    pg.evaluate("closeAllModals()")

    print("Recharge starts from the customer's own company")
    rcg = pg.evaluate("""(()=>{ const cs = DB.customers.filter(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';}).slice(0,3);
        const want = [['스마텔SMS','SKT알뜰폰'],['프리티Free T','LGU알뜰폰'],['','']], out = [];
        const sel = id => document.getElementById(id).dataset.selected || '';
        const now = () => [sel('pa_company_group'), sel('pa_svcCarrierType_group')];
        cs.forEach((c,i)=>{ const a = activeSubscriptionFor(c.id); a.company = want[i][0]; a.svcCarrierType = want[i][1]; });
        for(const mode of ['recharge','to_prepaid']) cs.forEach(c=>{ openPrepaidAssignModal(c.id, mode); out.push(now()); closeAllModals(); });
        // a choice made by hand stays when the plan length is changed
        openPrepaidAssignModal(cs[0].id, 'to_prepaid');
        document.querySelector('#pa_company_group [data-val="모빙Mobing"]').click();
        document.querySelector('#pa_prepaidPlan_group [data-val="60"]').click();
        return new Promise(r=>setTimeout(()=>{ out.push(now()); r(out); }, 50)); })()""")
    own = [["스마텔SMS", "SKT알뜰폰"], ["프리티Free T", "LGU알뜰폰"], ["", ""]]
    check("Recharge shows each customer's own company and carrier, not the last customer's", rcg[:6] == own + own, rcg)
    kept = pg.evaluate("""(()=>{ closeAllModals(); const out = {}, sel = id => document.getElementById(id).dataset.selected || '';
        const pre = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';}), post = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='postpaid';});
        const act = c => activeSubscriptionFor(c.id);
        for(const co of ['프리티Free T','OLD NAME']){ const r = out[co] = [];
          act(pre).company = co; act(pre).svcCarrierType = 'SKT알뜰폰';
          openOrderModal(act(pre)); saveOrderFromForm(); r.push(act(pre).company);               // Edit on the plan
          openCustomerModal(getCustomer(pre.id)); saveCustomerFromForm(); r.push(act(pre).company);  // Edit profile
          openPrepaidAssignModal(pre.id, 'recharge'); document.getElementById('savePrepaidAssignBtn').click(); r.push(act(pre).company);
          act(pre).company = ''; openPrepaidAssignModal(pre.id, 'recharge'); r.push(sel('pa_company_group')); closeAllModals(); act(pre).company = co; // blank on this plan: the plan before
          openOrderModal(null, pre.id); r.push(document.getElementById('o_company').value); closeAllModals(); }   // Add service
        act(post).company = 'Media'; openOrderModal(act(post)); saveOrderFromForm(); out.post = [act(post).company];
        openCustomerModal(getCustomer(post.id)); autoFillPostpaidFromPlan('pe', '5G EASY L'); out.post.push(sel('pe_company_group')); closeAllModals();
        openChangeSubModal(post.id, 'plan_change'); autoFillPostpaidFromPlan('cs', '5G EASY L'); out.post.push(sel('cs_company_group')); closeAllModals();
        openChangeSubModal(pre.id, 'to_postpaid'); autoFillPostpaidFromPlan('cs', '5G EASY L'); out.toPost = sel('cs_company_group'); closeAllModals();
        return out; })()""")
    check("editing, recharging or adding a plan keeps the company the customer had", kept ==
          {"프리티Free T": ["프리티Free T"] * 5, "OLD NAME": ["OLD NAME"] * 5, "post": ["Media"] * 3, "toPost": "청춘"}, kept)
    check("a company picked by hand stays when the plan length changes", rcg[6:] == [["모빙Mobing", "SKT알뜰폰"]], rcg)
    pg.evaluate("closeAllModals(); Object.assign(DB, JSON.parse(__dbKeep)); saveDB(DB)")

    print("Date typing")
    pg.evaluate("closeAllModals(); openCustomerModal && openCustomerModal()") if pg.evaluate("typeof openCustomerModal==='function'") else None
    dmax = pg.evaluate("[...document.querySelectorAll('input[type=date]')].every(i=>i.max==='9999-12-31')")
    check("every date field jumps from year to month after 4 digits (max year 9999)", dmax)
    pg.evaluate("closeAllModals()")

    print("Prepaid: change plan after it expired (19+)")
    cp = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';});
        const a = activeSubscriptionFor(c.id), keep = [c.dob, a.activationDate, a.expiryDate], out = {};
        const btn = () => { closeAllModals(); openCustomerDetail(c.id); const b = document.getElementById('btnChangePrepaidPlan'); return b ? (b.disabled ? 'disabled' : 'on') : 'none'; };
        c.dob = '2000-01-01'; a.activationDate = addDaysISO(todayISO(), 10); a.expiryDate = addDaysISO(todayISO(), 40); out.notExpired = btn();
        a.activationDate = addDaysISO(todayISO(), -40); a.expiryDate = addDaysISO(todayISO(), -10); out.adult = btn();
        c.dob = addDaysISO(todayISO(), -365*17); out.u19 = btn();
        c.dob = ''; out.noDob = btn();
        c.dob = '2000-01-01'; btn();
        document.getElementById('btnChangePrepaidPlan').click();
        out.modal = document.getElementById('prepaidAssignModalOverlay').classList.contains('show') && /Change prepaid plan/.test(document.getElementById('prepaidAssignModalTitle').textContent);
        const tile = document.querySelector('#pa_prepaidPlan_group [data-val="60"]'); if(tile) tile.click();
        return new Promise(r=>setTimeout(()=>{
          document.getElementById('pa_company_group').querySelector('[data-val]')?.click();
          document.getElementById('pa_svcCarrierType_group').querySelector('[data-val]')?.click();
          document.getElementById('savePrepaidAssignBtn').click();
          const n = activeSubscriptionFor(c.id);
          out.saved = [n && n.id!==a.id, n && n.durationDays, a.changeReason, a.isActive];
          out.cid = c.id; r(out); }, 50)); })()""")
    check("no Change plan button while the prepaid plan is still running", cp["notExpired"] == "none", cp)
    check("expired prepaid, 19 or older: Change plan button", cp["adult"] == "on", cp)
    check("under 19 or no date of birth: the button is locked", cp["u19"] == "disabled" and cp["noDob"] == "disabled", cp)
    check("Change plan opens the prepaid plan window", cp["modal"] is True, cp)
    check("saving starts the new prepaid plan (60 days) and ends the expired one", cp["saved"] == [True, 60, "plan_change", False], cp)
    pg.evaluate("closeAllModals()")

    print("Report plan filter")
    rf = pg.evaluate("""(()=>{ const cs = DB.customers.slice(0,3), day = '2031-03-10', ids = [];
        const add = (c, o) => { const s = Object.assign({id: uid('s'), customerId: c.id, isActive:false, activationDate: day, endedAt: day, endedSeq: 1}, o); DB.services.push(s); ids.push(s.id); };
        add(cs[0], {type:'prepaid', durationDays:30, price:36000, sellingPrice:36000, changeReason:'recharge', plan:'R'});
        add(cs[1], {type:'prepaid', durationDays:90, price:99000, sellingPrice:99000, plan:'Q'});
        add(cs[2], {type:'postpaid', durationDays:365, plan:'PLAN A', expectedProfit:100000});
        const keep = repPlanFilter, out = {};
        goTo('reports'); reportView = 'daily'; repSelectedDay = day;
        const run = f => { const pf = document.getElementById('repPlanFilter'); pf.value = f; pf.dispatchEvent(new Event('change'));
          const nPre = document.querySelectorAll('#repDailyPrepaidList .rep-day-row').length, nPost = document.querySelectorAll('#repDailyPostpaidList .rep-day-row').length;
          return [nPre, nPost, document.getElementById('repDailyCards').textContent.replace(/\\s+/g,' ')]; };
        out.all = run('all'); out.norc = run('norc'); out.m3 = run('m3'); out.rc = run('rc'); out.post = run('post');
        out.hl = document.getElementById('repPlanFilter').classList.contains('is-filtered');
        reportView = 'monthly'; repSelectedMonth = '2031-03'; run('norc');
        out.month = document.getElementById('repIncomeCards').textContent.replace(/\\s+/g,' ');
        run('all'); out.monthAll = document.getElementById('repIncomeCards').textContent.replace(/\\s+/g,' ');
        out.saved = localStorage.getItem('himobile_rep_plan');
        DB.services = DB.services.filter(s=>!ids.includes(s.id)); repPlanFilter = keep; localStorage.setItem('himobile_rep_plan', keep);
        reportView = 'monthly'; repSelectedMonth = null; repSelectedDay = null; goTo('dashboard');
        return out; })()""")
    check("All plans: recharge, 3 months and postpaid are all counted", rf["all"][:2] == [2, 1], rf["all"])
    check("Without recharge: the recharge is left out, the rest stays", rf["norc"][:2] == [1, 1] and "99,000" in rf["norc"][2], rf["norc"])
    check("3 months only / Recharge only / Postpaid only", rf["m3"][:2] == [1, 0] and rf["rc"][:2] == [1, 0] and rf["post"][:2] == [0, 1], [rf["m3"], rf["rc"], rf["post"]])
    check("monthly report uses the same filter", "99,000" in rf["month"] and "135,000" in rf["monthAll"], [rf["month"], rf["monthAll"]])
    check("the filter is highlighted when it is not All plans, and remembered", rf["hl"] is True and rf["saved"] == "all", rf)

    print("Profit summary export")
    px = pg.evaluate("""(()=>{ const cs = DB.customers.slice(0,3), day = '2031-04-08', ids = [];
        const add = (c, o) => { const s = Object.assign({id: uid('s'), customerId: c.id, isActive:false, activationDate: day, endedAt: day, endedSeq: 1}, o); DB.services.push(s); ids.push(s.id); };
        add(cs[0], {type:'prepaid', durationDays:30, price:36000, discount:0, sellingPrice:36000, cost:32400, changeReason:'recharge', paymentMethod:'cash'});
        add(cs[1], {type:'prepaid', durationDays:90, price:55000, discount:0, sellingPrice:60000, paymentMethod:'card'});
        add(cs[2], {type:'postpaid', durationDays:365, plan:'PLAN A', expectedProfit:100000, discountPerMonth:5000, discountMonths:2, usimFee:8000});
        const keep = [repPlanFilter, reportView, repSelectedDay, window.XLSX], out = {}, books = [];
        window.XLSX = {utils:{book_new:()=>({s:[]}), aoa_to_sheet:a=>({a}), book_append_sheet:(wb,ws,n)=>wb.s.push([n,ws.a])}, writeFile:(wb,f)=>books.push([f,wb.s])};
        goTo('reports'); repPlanFilter = 'all'; reportView = 'daily'; repSelectedDay = day; renderReports();
        out.btnShown = document.getElementById('btnExportReport').offsetParent !== null;
        document.getElementById('btnExportReport').click(); out.menu = !document.getElementById('repExportMenu').hidden;
        document.querySelector('[data-rep-export="profit"]').click();
        const [file, sheets] = books[0] || [];
        out.file = file; out.sheetNames = (sheets||[]).map(x=>x[0]);
        const sales = (sheets||[]).find(x=>x[0]==='Sales')[1];
        out.header = sales[0].length; out.rows = sales.slice(1, 4).map(r=>[r[4], r[7], r[8], r[9], r[10]]);
        out.total = sales[sales.length-1];
        const sum = (sheets||[]).find(x=>x[0]==='Summary')[1];
        out.note = sum.some(r=>/no cost filled in/.test(String(r[0]||'')));
        window.XLSX = keep[3]; DB.services = DB.services.filter(s=>!ids.includes(s.id));
        repPlanFilter = keep[0]; reportView = keep[1]; repSelectedDay = keep[2]; goTo('dashboard');
        return out; })()""")
    check("export menu: Profit summary, also in Daily view", px["btnShown"] and px["menu"], px)
    check("profit summary has 12 short columns plus a Summary sheet", px["header"] == 12 and px["sheetNames"] == ["Summary", "Sales"] and px["file"] == "Himobile_Profit_2031-04-08.xlsx", px)
    check("recharge 36,000 with cost 32,400 = profit 3,600; card tax 5,000 shown; postpaid 100,000 - 18,000 = 82,000",
          [r[1:] for r in px["rows"]] == [[36000, "", 32400, 3600], [60000, 5000, "", ""], [100000, "", 18000, 82000]] and px["rows"][0][0].startswith("Recharge") and px["rows"][2][0] == "PLAN A", px["rows"])
    check("totals row, and a note when a cost is missing", px["total"][7] == 196000 and px["total"][10] == 85600 and px["note"], px)

    print("Delete a plan from history")
    dh = pg.evaluate("""(async()=>{ const s = DB.services.find(x=> !x.isActive && isSubscriptionType(x.type) && getCustomer(x.customerId)); const out = {};
        if(!s) return {none:true};
        await pushToServer(); const keepConfirm = window.confirm; window.confirm = ()=> true;
        closeAllModals(); openCustomerDetail(s.customerId);
        const btn = document.querySelector('#detailBody [data-del-plan="'+s.id+'"]');
        out.btn = !!btn && !document.querySelector('#detailBody [data-del-plan="'+(activeSubscriptionFor(s.customerId)||{}).id+'"]');
        btn.click();
        out.gone = !DB.services.some(x=>x.id===s.id) && !!DB.reminderState['svcdel:'+s.id];
        await pushToServer(); await pullFromServer();
        out.staysGone = !DB.services.some(x=>x.id===s.id);
        await runUndo();
        out.back = DB.services.some(x=>x.id===s.id) && !DB.reminderState['svcdel:'+s.id];
        await pushToServer(); await pullFromServer();
        out.backAfterPull = DB.services.some(x=>x.id===s.id);
        window.confirm = keepConfirm; closeAllModals();
        return out; })()""")
    check("history plans have a delete button (not the current plan)", dh.get("btn") is True, dh)
    check("deleting removes it, and it stays deleted after syncing with the server", dh.get("gone") and dh.get("staysGone"), dh)
    check("Undo brings the deleted plan back, also after syncing", dh.get("back") and dh.get("backAfterPull"), dh)

    print("Picking the right paper form")
    pf = pg.evaluate("""(()=>{ const T = [{id:'a', name:'FREET SKT', carrier:'SKT'}, {id:'b', name:'FREET LGU', carrier:'LGU+'}, {id:'c', name:'SMARTEL SKT', carrier:'SKT'}, {id:'d', name:'KT ASIA (1 MONTH)', carrier:'KT'}];
        const pick = (co, ct)=> (bestTemplateFor(T, co, ct)||{}).id || null;
        return [pick('프리티Free T','SKT알뜰폰'), pick('프리티Free T','LGU알뜰폰'), pick('스마텔SMS','SKT알뜰폰'), pick('스마델SMS','SKT알뜰폰'), pick('아시아Asia','KT알뜰폰'), pick('모빙Mobing','SKT알뜰폰'), pick('','')]; })()""")
    check("form picked by company + carrier: freeT SKT / freeT LGU / Smartel SKT / KT Asia; unknown company → no guess",
          pf == ["a", "b", "c", "c", "d", None, None], pf)

    print("Daily closing")
    dc = pg.evaluate("""(async()=>{ const cs = DB.customers.slice(0,6), day = '2020-02-11', ids = [], out = {};
        const add = (c, o) => { const s = Object.assign({id: uid('s'), customerId: c.id, isActive:false, activationDate: day, endedAt: day, endedSeq: 1}, o); DB.services.push(s); ids.push(s.id); };
        add(cs[0], {type:'prepaid', durationDays:90, price:55000, sellingPrice:55000, paymentMethod:'cash'});
        add(cs[1], {type:'prepaid', durationDays:30, price:36000, sellingPrice:36000, paymentMethod:'card', changeReason:'recharge'});
        add(cs[2], {type:'prepaid', durationDays:15, price:20000, sellingPrice:20000, paymentMethod:'bank transfer'});
        add(cs[3], {type:'prepaid', durationDays:30, price:300, sellingPrice:300, paymentMethod:'alipay'});
        add(cs[4], {type:'prepaid', durationDays:60, price:40000, sellingPrice:40000, paymentMethod:''});
        add(cs[5], {type:'postpaid', durationDays:365, plan:'PLAN A', expectedProfit:100000});
        const nSvc = DB.services.length, nCust = DB.customers.length;
        goTo('daily'); dcDay = day; renderDailyClosing();
        const a = dcAuto(day);
        out.auto = [a.d90, a.d60, a.d30, a.rc, a.d15, a.preCount, a.cash, a.transfer, a.card, a.preTotal, a.rmb, a.unpaidN, a.postN, a.postAmt, a.rc36];
        const ev = (el, v, type) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); };
        // other sales: press "Add sale" → pop-up → Screen protector, price, payment → Save
        document.getElementById('dcOpenItem').click();
        out.itemModal = document.getElementById('dcItemModal').classList.contains('show');
        document.querySelector('[data-preset="Screen protector"]').click();
        const am = document.getElementById('dcItemAmt'); am.value = '10000'; am.dispatchEvent(new Event('input', {bubbles:true}));
        document.querySelector('[data-dpay="cash"]').click(); document.getElementById('dcItemAdd').click();
        await new Promise(r=>setTimeout(r, 30));
        out.itemForm = [dcLoad(day).items.length, document.getElementById('dcItemModal').classList.contains('show'), !!document.querySelector('.dc-order.item')];
        // typed by hand and free; no price (not free) isn't saved and the pop-up stays open
        document.getElementById('dcOpenItem').click();
        const nm = document.getElementById('dcItemName'); nm.value = 'Phone case'; nm.dispatchEvent(new Event('input', {bubbles:true}));
        document.querySelector('[data-dpay="free"]').click(); document.getElementById('dcItemAdd').click(); await new Promise(r=>setTimeout(r, 30));
        document.getElementById('dcOpenItem').click(); document.querySelector('[data-dpay="card"]').click(); document.getElementById('dcItemAdd').click();
        out.stayOpen = document.getElementById('dcItemModal').classList.contains('show'); closeAllModals();
        out.itemForm2 = dcLoad(day).items.map(it=>[it.name, it.amount, it.pay]);
        { const d0 = dcLoad(day); d0.items = d0.items.slice(0,1); dcStore(day, d0); renderDailyClosing(); }
        const addTop = (who, amt) => { document.getElementById('dcOpenTop').click(); document.querySelector('#dcTopModal [data-draft-who="'+who+'"]').click(); const el = document.getElementById('dcTopAmt'); el.value = amt; el.dispatchEvent(new Event('input', {bubbles:true})); document.getElementById('dcTopAdd').click(); };
        out.noPaidBack = (document.getElementById('dcOpenTop').click(), !document.querySelector('#dcTopModal [data-repaid]')); closeAllModals();
        addTop('Store', '30000'); await new Promise(r=>setTimeout(r, 30));
        out.formCleared = !document.getElementById('dcTopModal').classList.contains('show') && !!document.querySelector('.dc-order.top2');
        ev(document.getElementById('dcCounted'), '35000'); await new Promise(r=>setTimeout(r, 30));
        out.cashDetail = [...document.querySelectorAll('.dc-cashlist:not(.dc-wholist) .dc-cl:not(.tot):not(.none)')].map(x=> x.querySelector('.sg').textContent + x.querySelector(':scope > b').textContent);
        const c = dcCalc(day, dcLoad(day));
        out.calc = [c.o.spQty, c.o.spCharged, c.topAll, c.topPaid, c.cashExpected, c.diff, c.income];
        out.kpiOk = !!document.querySelector('.dc-cash-state.ok');
        out.rc = [c.a.rcAmt, c.a.prePlans, c.income, c.allIn, /All total [(]incl[.] recharge[)]/.test(document.querySelector('.dc-sum').textContent)];
        { const tr = document.querySelector('[data-dc-day="'+day+'"]'), hd = [...document.querySelectorAll('#dcMonthCard thead th')].map(x=>x.textContent.trim());
          const val = h=> Number((tr.children[hd.indexOf(h)].textContent||'').replace(/[^0-9]/g,''))||0;
          out.rmbCol = hd.includes('RMB') && /¥ \\?/.test(tr.children[hd.indexOf('RMB')].textContent) && /₩300/.test(tr.children[hd.indexOf('RMB')].textContent);
          out.rowAdds = val('Cash') + val('Transfer') + val('Card') + 300 === val('Total') && val('Total') - val('Recharge ₩') + val('Postpaid ₩') === val('Prepaid + Postpaid + Other') && val('Cash') === 55000 + 10000; }
        out.rcCol = /Recharge ₩/.test(document.querySelector("#dcMonthCard thead").textContent) && /Recharge [(]separate[)]/.test(document.querySelector('.dc-mtiles').textContent);
        // Jason's and Jihan's own top-ups: totals per person, the drawer is not touched
        addTop('Jason', '5000'); await new Promise(r=>setTimeout(r, 30));
        addTop('Jason', '3000'); await new Promise(r=>setTimeout(r, 30));
        addTop('Jihan', '7000'); await new Promise(r=>setTimeout(r, 30));
        out.totals = [...document.querySelectorAll('.dc-wt')].map(x=> x.querySelector('span').textContent + ' ' + x.querySelector('b').textContent);
        const nBefore = dcLoad(day).topups.length; document.getElementById('dcOpenTop').click(); document.getElementById('dcTopAdd').click();
        out.noEmpty = dcLoad(day).topups.length === nBefore && document.getElementById('dcTopModal').classList.contains('show'); closeAllModals();
        // yesterday's count is today's starting drawer: yesterday 36,000, today 72,000 counted
        const y = addDaysISO(day, -1), t = day;
        DB.reminderState['daily:'+y] = JSON.stringify({items:[], topups:[], deposit:0, counted:36000, note:''});
        const keepT = DB.reminderState['daily:'+t];
        const tmp = Object.assign(dcLoad(t), {counted: 72000}); DB.reminderState['daily:'+t] = JSON.stringify(tmp);
        const cy = dcCalc(t, dcLoad(t)); out.yday = [cy.start, cy.prev && cy.prev.day===y, cy.grew, cy.cashExpected - cy.start === cy.cashToday];
        renderDailyClosing(); out.compare = !!document.querySelector('.dc-compare') && /Drawer went up today/.test(document.querySelector('.dc-compare').textContent) && /[+]₩36,000/.test(document.querySelector('.dc-compare').textContent);
        DB.reminderState['daily:'+t] = keepT; delete DB.reminderState['daily:'+y]; renderDailyClosing();
        const c2 = dcCalc(day, dcLoad(day)); out.who = [c2.topStore, c2.byWho.Jason, c2.byWho.Jihan, c2.cashExpected, document.querySelectorAll('.dc-order.top2').length];
        out.short = /Cash matches/.test(document.querySelector('.dc-cash-state').textContent);
        out.stored = !!DB.reminderState['daily:'+day];
        out.untouched = DB.services.length===nSvc && DB.customers.length===nCust;
        out.monthRow = !!document.querySelector('[data-dc-day="'+day+'"]');
        const keepX = window.XLSX, books = [];
        window.XLSX = {utils:{book_new:()=>({s:[]}), aoa_to_sheet:a=>({a}), book_append_sheet:(wb,ws,n)=>wb.s.push([n,ws.a])}, writeFile:(wb,f)=>books.push([f,wb.s])};
        document.getElementById('dcExport').click(); window.XLSX = keepX;
        const sh = books[0] && books[0][1][0][1];
        out.export = sh ? [books[0][0], sh[0][1], sh[1][1], sh.find(r=>r[0]===day)] : null;
        // "See who": every plan of the day by name; the same customer's postpaid twice is flagged
        localStorage.removeItem('himobile_dc_who_open'); renderDailyClosing();
        { const bx = document.getElementById('dcWhoBox'); out.tuck = [bx.open]; bx.open = true; bx.dispatchEvent(new Event('toggle')); renderDailyClosing(); out.tuck.push(document.getElementById('dcWhoBox').open); }
        out.who1 = [document.querySelectorAll('.dc-people .dc-wr').length, !!document.querySelector('.dc-people .dc-wr.dup'), [...document.querySelectorAll('.dc-wg-h b')].map(x=>x.textContent)];
        add(cs[5], {type:'postpaid', durationDays:365, plan:'PLAN A', expectedProfit:100000}); renderDailyClosing();
        out.who2 = [document.querySelectorAll('.dc-people .dc-wr').length, document.querySelectorAll('.dc-people .dc-wr.dup').length, true];
        DB.services.pop(); ids.pop();
        // a postpaid plan changed to another one on the same day counts once
        add(cs[5], {type:'postpaid', durationDays:365, plan:'5G EASY L', expectedProfit:179000, isActive:true});
        { const old = DB.services.find(x=>x.customerId===cs[5].id && x.type==='postpaid' && x.plan==='PLAN A' && x.activationDate===day); old.isActive=false; old.endedAt=day; old.endedSeq=Date.now(); old.changeReason='plan_change';
          const aa = dcAuto(day); renderDailyClosing(); out.sameDay = [aa.postN, aa.postAmt, !!document.querySelector('.dc-people .dc-wr.skip'), !document.querySelector('.dc-people .dc-wr.dup')];
          old.isActive=false; DB.services.pop(); ids.pop(); delete old.endedAt; delete old.changeReason; }
        renderDailyClosing();
        // a day with only unpaid 1-month plans (like Nov 13) still shows in the month table, with plans and 'Not paid'
        const d3 = addDaysISO(day, -3); add(cs[0], {type:'prepaid', durationDays:30, price:30000, sellingPrice:30000, paymentMethod:'', activationDate:d3}); add(cs[1], {type:'prepaid', durationDays:30, price:30000, sellingPrice:30000, paymentMethod:'', activationDate:d3});
        renderDailyClosing(); const r3 = document.querySelector('[data-dc-day="'+d3+'"]');
        out.unpaidDay = !!r3 && /Not paid/.test(document.querySelector("#dcMonthCard thead").textContent) && /60,000/.test(r3.textContent) && /90.*60.*30.*Recharge.*Postpaid/.test(document.querySelector("#dcMonthCard thead").textContent);
        window.scrollTo(0, document.body.scrollHeight); const y0 = window.scrollY; r3.click();
        out.noJump = dcDay===d3 && (y0===0 || window.scrollY > 0);
        DB.services = DB.services.filter(s=>!ids.includes(s.id)); delete DB.reminderState['daily:'+day]; goTo('dashboard');
        return out; })()""")
    check("Daily closing counts the day from the CRM: 90/60 days, 1 month and recharge separately, 15 days, cash, transfer, card, RMB, unpaid, postpaid, recharge 36",
          dc["auto"] == [1, 1, 1, 1, 1, 5, 55000, 20000, 36000, 111300, 300, 1, 1, 100000, 1], dc["auto"])
    check("recharge kept apart: income 185,000 without it; 'All total (incl. recharge)' 221,000 = income + 36,000",
          dc["rc"] == [36000, 75300, 185300, 221300, True] and dc["rcCol"], dc["rc"])
    check("month table RMB column shows the won amount (yuan '?' when not typed), counted in the total", dc["rmbCol"], dc)
    check("month table adds up: Cash + Transfer + Card + RMB (won) = Total (other sales included); Total − recharge + Postpaid = Income", dc["rowAdds"], dc)
    check("screen protector and a store-money top-up: drawer today should be 55,000+10,000-30,000 = 35,000 and it matches",
          dc["calc"] == [1, 10000, 30000, 0, 35000, 0, 185300] and dc["kpiOk"], dc["calc"])
    check("Jason / Jihan top-ups: a total for each person, no 'paid back', and they don't change the drawer",
          dc["noPaidBack"] and dc["who"] == [30000, 8000, 7000, 35000, 4] and dc["short"]
          and dc["totals"] == ["Jason ₩8,000", "Jihan ₩7,000", "Store money ₩30,000", "Total ₩45,000"], [dc["who"], dc["totals"]])
    check("yesterday's count (36,000) is today's start; counted 72,000 shows the drawer went up +36,000, compared with today's cash", dc["yday"] == [36000, True, 36000, True] and dc["compare"], [dc["yday"], dc["compare"]])
    check("other sales: Add sale opens a pop-up; Screen protector, price, payment, Save closes it and the sale is listed",
          dc["itemModal"] and dc["itemForm"] == [1, False, True], [dc["itemModal"], dc["itemForm"]])
    check("an item can be typed by hand and given free; no price means it isn't added",
          dc["itemForm2"] == [["Screen protector", 10000, "cash"], ["Phone case", 0, "free"]] and dc["stayOpen"], dc["itemForm2"])
    check("today's cash one by one: the 90-day cash sale, the screen protector, the store-money top-up",
          dc["cashDetail"] == ["+₩55,000", "+₩10,000", "−₩30,000"], dc["cashDetail"])
    check("'Who today' lists every plan by name in Prepaid (incl. recharge) / Postpaid groups, and flags the same customer twice (e.g. 3 postpaid when there were 2)",
          dc["who1"] == [6, False, ["Prepaid (incl. recharge)", "Postpaid"]] and dc["who2"] == [7, 2, True], [dc["who1"], dc["who2"]])
    check("'Who today' is tucked away by default; once opened it stays open", dc["tuck"] == [False, True], dc["tuck"])
    check("a postpaid plan changed on the same day is counted once (the newer plan), marked 'not counted'",
          dc["sameDay"] == [1, 179000, True, True], dc["sameDay"])
    check("days with only unpaid plans still show in the month table (Plans + Not paid)", dc["unpaidDay"], dc)
    check("clicking a day in the table opens it without jumping to the top", dc["noJump"], dc)
    check("top-up: Add top-up opens a pop-up; who + amount + Save closes it and lists it; empty amount isn't saved", dc["formCleared"] and dc["noEmpty"], dc)
    check("typed-in daily entries are saved apart from customers and plans", dc["stored"] and dc["untouched"] and dc["monthRow"], dc)
    check("month export has the old sheet's layout (先付办理数量 / 90天 ...)", dc["export"] and dc["export"][0] == "Himobile_Daily_2020-02.xlsx" and dc["export"][1] == "先付办理数量" and dc["export"][2] == "90天" and dc["export"][3][1] == 1, dc["export"])

    print("Closing lives in Reports")
    cl = pg.evaluate("""(()=>{ goTo('daily'); const out = [currentPage, reportView, document.getElementById('page-daily').offsetParent!==null,
        [...document.querySelectorAll('#reportViewTabs .rem-tab')].map(b=>b.textContent), !document.querySelector('.nav-item[data-nav="daily"]') && !!document.querySelector('.nav-item[data-nav="reports"]'),
        document.querySelector('#page-reports .rep-tools').style.display];
        document.querySelector('[data-reportview="monthly"]').click(); out.push(document.getElementById('page-daily').offsetParent===null, document.getElementById('repMonthlyView').style.display);
        goTo('dashboard'); return out; })()""")
    check("Daily closing is the 'Closing' tab in Reports (next to Monthly / Daily), not a separate menu item",
          cl == ["reports", "closing", True, ["Monthly", "Daily", "Closing"], True, "none", True, ""], cl)

    print("Postpaid: other plan typed by hand")
    op = pg.evaluate("""(()=>{ const out = {}; closeAllModals(); openNewPostpaidModal();
        const g = document.getElementById('pc_plan_group'), row = ()=> document.getElementById('pc_plan_group_otherRow');
        out.hiddenFirst = row().hidden;
        g.querySelector('[data-val="__other"]').click();
        return new Promise(r=> setTimeout(()=>{
          out.shown = !row().hidden;
          const inp = row().querySelector('input'); inp.value = '5G PREMIER'; inp.dispatchEvent(new Event('input', {bubbles:true}));
          out.selected = g.dataset.selected;
          g.querySelector('[data-val="PLAN A"]').click();
          setTimeout(()=>{ out.back = [g.dataset.selected, row().hidden];
            renderPostpaidPlanTiles('pc_plan_group', '5G PREMIER');
            out.reopen = [!!g.querySelector('.tile-other.selected'), !row().hidden, row().querySelector('input').value, g.dataset.selected];
            closeAllModals(); r(out); }, 30); }, 30)); })()""")
    check("postpaid 'Other plan…': a box to type the plan name appears; the typed name is what gets saved",
          op["hiddenFirst"] and op["shown"] and op["selected"] == "5G PREMIER" and op["back"] == ["PLAN A", True], op)
    check("a plan typed by hand opens again on 'Other plan…' with its name filled in", op["reopen"] == [True, True, "5G PREMIER", "5G PREMIER"], op["reopen"])

    print("Paid in RMB")
    rm = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';}); const out = {};
        closeAllModals(); openPrepaidAssignModal(c.id, 'recharge');
        const vis = ()=> document.getElementById('pa_rmbRow').offsetParent !== null;
        out.hiddenFirst = !vis();
        const pr = document.getElementById('pa_price'); pr.value = 36000; pr.dispatchEvent(new Event('input', {bubbles:true}));
        document.querySelector('#pa_paymentMethod_group [data-val="alipay"]').click();
        return new Promise(r=> setTimeout(()=>{
          out.shown = vis(); out.emptyY = document.getElementById('pa_rmb').value === '';
          document.querySelector('#pa_paymentMethod_group [data-val="cash"]').click();
          setTimeout(()=>{ out.hiddenOnCash = !vis();
            document.querySelector('#pa_paymentMethod_group [data-val="wechat"]').click();
            setTimeout(()=>{
              const y = document.getElementById('pa_rmb'), w = document.getElementById('pa_rmbKrw');
              y.value = '175'; w.value = '35000';
              document.getElementById('pa_company_group').querySelector('[data-val]')?.click();
              document.getElementById('pa_svcCarrierType_group').querySelector('[data-val]')?.click();
              document.getElementById('savePrepaidAssignBtn').click();
              const n = activeSubscriptionFor(c.id); const rr = rmbOf(n); out.saved = [n.paymentMethod, n.sellingPrice, rr.yuan, rr.won];
              closeAllModals(); r(out); }, 30); }, 30); }, 50)); })()""")
    check("the RMB / KRW boxes show only for Alipay or WeChat (hidden again for cash); nothing is filled in automatically",
          rm["hiddenFirst"] and rm["shown"] and rm["emptyY"] and rm["hiddenOnCash"], rm)
    check("RMB ¥175 and KRW ₩35,000 typed by hand are saved; reports use the KRW amount", rm["saved"] == ["wechat", 36000, 175, 35000], rm["saved"])

    print("Split payment (2 methods)")
    spr = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';}); const out = {};
        closeAllModals(); openPrepaidAssignModal(c.id, 'recharge');
        const row = ()=> document.getElementById('pa_splitRow');
        out.hiddenFirst = row().hidden;
        const pr = document.getElementById('pa_price'); pr.value = 36000; pr.dispatchEvent(new Event('input', {bubbles:true}));
        document.querySelector('#pa_paymentMethod_group [data-val="__split"]').click();
        return new Promise(r=> setTimeout(()=>{
          out.shown = !row().hidden && document.getElementById('pa_rmbRow').hidden;
          out.defaults = [document.getElementById('pa_splitM1').value, document.getElementById('pa_splitM2').value];
          const a1 = document.getElementById('pa_splitA1'); a1.value = '20000'; a1.dispatchEvent(new Event('input', {bubbles:true}));
          out.auto = document.getElementById('pa_splitA2').value;
          out.ok = document.getElementById('pa_splitHint').classList.contains('ok');
          document.getElementById('pa_company_group').querySelector('[data-val]')?.click();
          document.getElementById('pa_svcCarrierType_group').querySelector('[data-val]')?.click();
          document.getElementById('savePrepaidAssignBtn').click();
          const n = activeSubscriptionFor(c.id);
          out.saved = [n.paymentMethod, JSON.stringify(splitOf(n)), paidWon(n), payLabel(n)];
          const a = dcAuto(n.activationDate), cashItem = a.cashList.find(x=>x.cid===c.id);
          out.dc = [!!cashItem && cashItem.amt === 20000];
          // the same day's card total includes the 16,000 part
          const before = {...a}; splitStore(n.id, null); const b = dcAuto(n.activationDate);
          out.dc.push(before.card - b.card === 16000, b.cash - before.cash === 16000);
          splitStore(n.id, [{m:'cash',w:20000},{m:'card',w:16000}]);
          // editing the customer opens the split again
          closeAllModals(); openCustomerModal(c);
          setTimeout(()=>{ const g = document.getElementById('p3_paymentMethod_group');
            out.reopen = [g.dataset.selected, !document.getElementById('p3_splitRow').hidden, document.getElementById('p3_splitA2').value];
            closeAllModals(); r(out); }, 30); }, 30)); })()""")
    check("'Split (2)' shows two method + amount lines; the second amount fills in what's left of the total",
          spr["hiddenFirst"] and spr["shown"] and spr["defaults"] == ["cash","card"] and spr["auto"] == "16000" and spr["ok"], spr)
    check("a split is saved (first method kept on the plan) and Closing counts cash ₩20,000 + card ₩16,000",
          spr["saved"][0] == "cash" and spr["saved"][2] == 36000 and "card" in spr["saved"][3] and spr["dc"] == [True, True, True], spr)
    check("editing the customer shows the split again", spr["reopen"] == ["__split", True, "16000"], spr["reopen"])

    print("Split payment: card tax")
    stx = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';}); const out = {};
        closeAllModals(); openPrepaidAssignModal(c.id, 'recharge');
        const set = (id,v)=>{ const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', {bubbles:true})); };
        set('pa_price', 36000);
        document.querySelector('#pa_paymentMethod_group [data-val="__split"]').click();
        out.taxShown = !document.getElementById('pa_splitTaxWrap').hidden;
        set('pa_splitA1', '20000'); set('pa_splitA2', '17600');
        const fix = document.querySelector('#pa_splitHint .split-taxfix'); out.offer = !!fix;
        fix.click();
        out.after = [document.getElementById('pa_tax').value, document.getElementById('pa_splitTax').value, document.getElementById('pa_splitHint').classList.contains('ok'), prepaidTotal('pa')];
        set('pa_splitTax', '500'); out.mirror = document.getElementById('pa_tax').value;
        const m2 = document.getElementById('pa_splitM2'); m2.value = 'transfer'; m2.dispatchEvent(new Event('change', {bubbles:true}));
        out.hiddenNoCard = document.getElementById('pa_splitTaxWrap').hidden;
        closeAllModals(); return out; })()""")
    check("split with card: a Card tax box shows, and paying too much by card offers 'Add ₩1,600 as card tax'",
          stx["taxShown"] and stx["offer"] and stx["after"] == ["1600","1600",True,37600], stx)
    check("the split's card tax box is the form's Tax (card) field, and hides when no part is card",
          stx["mirror"] == "500" and stx["hiddenNoCard"], stx)

    print("Information change: age from the ARC")
    ar = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>c.idType!=='ARC') || DB.customers[0]; const keep = {dob:c.dob, idType:c.idType, idNumber:c.idNumber, req:c.idChangeRequest};
        const out = {}; c.dob = '2020-04-16';
        out.parse = [birthFromArc('040601-1111111'), birthFromArc('040601-7123456'), birthFromArc('981231-5123456'), birthFromArc('041301-1'), birthFromArc('12')];
        closeAllModals(); openIdChangeModal(c.id);
        const inp = document.getElementById('idc_arcNumber'), type = v=>{ inp.value = v; inp.dispatchEvent(new Event('input')); };
        type('040601111111');
        out.adult = [!document.getElementById('idc_ageWarn'), !!document.getElementById('idc_dobNote')];
        type('1001017123456');
        out.child = !!document.getElementById('idc_ageWarn') && document.getElementById('idc_ageWarn').textContent.includes(' 16 ');
        type('0406011111111');
        document.querySelector('#idc_handler_group [data-val]').click();
        out.saved = saveIdChangeRequest() === c.id; out.dob = c.dob;
        closeAllModals(); Object.assign(c, {dob:keep.dob, idType:keep.idType, idNumber:keep.idNumber, idChangeRequest:keep.req});
        return out; })()""")
    check("birth date is read from the ARC (YYMMDD, century from the 7th digit or guessed)",
          ar["parse"] == ["2004-06-01","2004-06-01","1998-12-31","",""], ar["parse"])
    check("ARC 040601-… is 22, not under 19, even when the saved birth date is wrong; a note shows the difference",
          ar["adult"] == [True, True] and ar["child"], ar)
    check("saving the information change takes the birth date from the ARC", ar["saved"] and ar["dob"] == "2004-06-01", ar)

    print("Daily closing: payment methods however written")
    pk = pg.evaluate("['card','Card',' CARD ','카드','刷卡','cash','현금','bank transfer','Transfer','이체','alipay','WeChat','kakaopay','',null].map(dcPayKey)")
    check("Card / 카드 / 刷卡 count as card, 현금 as cash, 이체 as transfer; kakaopay is 'other' (shown), only empty is not paid",
          pk == ["card","card","card","card","card","cash","cash","transfer","transfer","transfer","rmb","rmb","other","unpaid","unpaid"], pk)

    print("Payment method starts blank")
    pm = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';});
        const a = activeSubscriptionFor(c.id), keep = a.paymentMethod, out = {}; a.paymentMethod = 'card';
        closeAllModals(); openPrepaidAssignModal(c.id, 'recharge');
        const g = document.getElementById('pa_paymentMethod_group');
        out.rechargeStart = [g.dataset.selected, !!g.querySelector('.tile-blank.selected')];
        g.querySelector('[data-val="cash"]').click(); g.querySelector('.tile-blank').click();
        out.backToBlank = [g.dataset.selected, g.querySelector('.tile-blank').classList.contains('selected')];
        closeAllModals();
        // editing a plan: the saved method is shown, and can be set back to blank
        openCustomerModal(c);
        const g3 = document.getElementById('p3_paymentMethod_group');
        out.editShows = g3 ? g3.dataset.selected : null;
        closeAllModals(); a.paymentMethod = keep;
        return out; })()""")
    check("recharge / change plan / 번호이동 start with payment method blank (Not paid yet)", pm["rechargeStart"] == ["", True], pm)
    check("a chosen method can be set back to blank", pm["backToBlank"] == ["", True], pm)

    print("Search with dashes in the phone number")
    sr = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>c.phone && searchDigits(c.phone).length>=10 && activeSubscriptionFor(c.id)); const d = searchDigits(c.phone);
        const dash = d.slice(0,3)+'-'+d.slice(3,d.length-4)+'-'+d.slice(-4), sp = dash.replace(/-/g,' '), intl = '+82 '+d.slice(1,3)+'-'+d.slice(3,d.length-4)+'-'+d.slice(-4);
        const hits = [dash, sp, intl, d, d.slice(-4), dash.slice(4)].map(q=>customerSearchHit(c, q, activeSubscriptionFor(c.id)));
        const keep = c.phone; c.phone = dash; const savedDash = customerSearchHit(c, d, null); c.phone = keep;
        const out = {hits, savedDash, miss: customerSearchHit(c, '999-9999-9999', null), name: customerSearchHit(c, (c.name||'').slice(0,3), null)};
        // dashboard quick search and Sheet View use it
        goTo('dashboard'); const dq = document.getElementById('dashQuickSearch'); dq.value = dash; dq.dispatchEvent(new Event('input'));
        out.dash = !!document.querySelector('#dashQuickSearchResults [data-open-customer="'+c.id+'"]'); dq.value=''; dq.dispatchEvent(new Event('input'));
        const a = activeSubscriptionFor(c.id), keepTab = sheetTypeTab; sheetTypeTab = a.type; goTo('sheet');
        const ss = document.getElementById('sheetSearch'); ss.value = dash; ss.dispatchEvent(new Event('input'));
        out.sheet = document.getElementById('page-sheet').textContent.includes(c.name); ss.value=''; sheetTypeTab = keepTab; ss.dispatchEvent(new Event('input')); goTo('dashboard');
        return out; })()""")
    check("010-1234-5678, 010 1234 5678, +82 10-..., plain digits and parts of the number all match", all(sr["hits"]) and sr["savedDash"], sr)
    check("a different number or the name still works as before", sr["miss"] is False and sr["name"] is True, sr)
    check("dashboard quick search finds the customer by a dashed number", sr["dash"] is True, sr)
    check("Sheet View search finds the customer by a dashed number", sr["sheet"] is True, sr)

    print("Age check")
    ag = pg.evaluate("""(()=>{ const out = {};
        out.parse = ['2007-05-12','20070512','070512','0705124123456','990101','2007.5.12','hello','2030-01-01'].map(parseBirthInput);
        const u = addDaysISO(todayISO(), -365*17);   // about 17 years old
        document.getElementById('btnAgeCheck').click();
        out.open = document.getElementById('ageCheckModalOverlay').classList.contains('show');
        const inp = document.getElementById('ageCheckInput'); inp.value = u; inp.dispatchEvent(new Event('input'));
        const r = document.getElementById('ageCheckResult');
        out.u19 = [!!r.querySelector('.age-card.warn'), /Turns 19 on/.test(r.textContent), /In about/.test(r.textContent)];
        out.t19 = birthdayOn(u, 19);
        inp.value = '2000-01-01'; inp.dispatchEvent(new Event('input'));
        out.adult = [!!r.querySelector('.age-card.ok'), /19 or older/.test(r.textContent)];
        out.diff = calDiffText(calDiff('2026-11-24','2028-01-30'));
        closeAllModals(); return out; })()""")
    check("reads 2007-05-12, 20070512, 070512, a full ID number, 1999 dates; rejects junk and future dates",
          ag["parse"] == ["2007-05-12","2007-05-12","2007-05-12","2007-05-12","1999-01-01","2007-05-12",None,None], ag["parse"])
    check("Age check opens from the top bar", ag["open"] is True, ag)
    check("under 19: shows the day they turn 19 and how long until then", ag["u19"] == [True, True, True], ag)
    check("19 or older is shown in green", ag["adult"] == [True, True], ag)
    check("time left reads as years, months, days", ag["diff"] == "1 year 2 months 6 days", ag["diff"])

    print("Years in Korea counts down")
    st = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>activeSubscriptionFor(c.id)); const keep = [c.years, DB.reminderState[stayKey(c.id)]];
        const ago = d => addDaysISO(todayISO(), -d), out = {};
        c.years = 5/12; DB.reminderState[stayKey(c.id)] = ago(0)+'|'+c.years; out.today = stayLeftText(c);
        DB.reminderState[stayKey(c.id)] = ago(61)+'|'+c.years; out.after2mo = stayLeftText(c);
        DB.reminderState[stayKey(c.id)] = ago(160)+'|'+c.years; out.after5mo = [stayLeft(c), stayLeftText(c)];
        c.years = 1.5; DB.reminderState[stayKey(c.id)] = ago(0)+'|1.5'; out.y15 = stayLeftText(c);
        // value typed in Sheet View restarts the countdown today
        DB.reminderState[stayKey(c.id)] = ago(365)+'|1.5'; out.sheetBefore = stayLeftRounded(c);
        sheetCommitEdit('customer', c.id, 'years', 2); out.sheetAfter = [c.years, DB.reminderState[stayKey(c.id)] === todayISO()+'|2'];
        // the edit form shows the time left and leaves the countdown alone when untouched
        DB.reminderState[stayKey(c.id)] = ago(183)+'|2';
        closeAllModals(); openCustomerModal(c); out.form = document.getElementById('f_years').value;
        closeAllModals();
        c.years = keep[0]; if(keep[1]===undefined) delete DB.reminderState[stayKey(c.id)]; else DB.reminderState[stayKey(c.id)] = keep[1];
        return out; })()""")
    check("5 months entered today shows 5 mo, 3 mo after 2 months, 0 after 5 months",
          st["today"] == "5 mo" and st["after2mo"] == "3 mo" and st["after5mo"] == [0, "0 (stay ended)"], st)
    check("1.5 years shows as 1 yr 6 mo", st["y15"] == "1 yr 6 mo", st)
    check("a new value typed in Sheet View restarts the countdown", st["sheetBefore"] == 0.5 and st["sheetAfter"] == [2, True], st)
    check("the edit form shows the time left (2 yrs half a year ago -> 1.5)", st["form"] == "1.5", st)

    print("Reprint information change")
    rp = pg.evaluate("""(()=>{ const c = DB.customers.find(c=>activeSubscriptionFor(c.id) && activeSubscriptionFor(c.id).type==='prepaid');
        const keep = [c.idChangeRequest, c.idType], orig = window.printIdChangeForm, calls = [];
        c.idChangeRequest = {status:'completed', requestedDate:'2026-10-01', completedDate:'2026-10-05', handledBy:'Test'};
        window.printIdChangeForm = id => calls.push(id);
        closeAllModals(); openCustomerDetail(c.id);
        const top = document.getElementById('btnReprintIdChange'), hist = document.querySelector('#detailBody [data-idchange-reprint]');
        if(top) top.click(); if(hist) hist.click();
        window.printIdChangeForm = orig; c.idChangeRequest = keep[0]; c.idType = keep[1]; closeAllModals();
        return [!!top, !!hist, calls.length===2 && calls.every(x=>x===c.id)]; })()""")
    check("a completed info change has Reprint buttons (actions + history) that print it", rp == [True, True, True], rp)

    print("Sheet View")
    pg.evaluate("closeAllModals(); goTo('sheet')"); pg.wait_for_timeout(300)
    total = pg.evaluate("document.querySelectorAll('#sheetTable tbody tr [data-open-customer]').length")
    pg.select_option("#sheetSortOrder", "u19"); pg.wait_for_timeout(300)
    u19 = pg.evaluate("document.getElementById('sheetCount').textContent")
    # Sheet View opens on the Prepaid tab
    prepaid_ids = {x["customerId"] for x in seed["services"] if x["type"] == "prepaid" and x["isActive"]}
    want = sum(1 for c in seed["customers"] if c["dob"] == "2009-05-01" and c["id"] in prepaid_ids)
    check("Sheet View lists customers", total > 0, total)
    check("under-19 view finds exactly the under-19 customers", u19.startswith(str(want) + " "), (u19, want))
    pg.select_option("#sheetSortOrder", index=0); pg.wait_for_timeout(200)

    n1 = pg.evaluate("[DB.customers.length, DB.services.length]")
    have = pg.evaluate("[DB.customers.map(c=>c.id), DB.services.map(s=>s.id)]")
    check("no customer or plan was lost", ids(seed["customers"]) <= set(have[0]) and ids(seed["services"]) <= set(have[1]), (n0, n1))
    check("no script errors during all of the above", not errs, errs[:3])
    ctx.close()

    print("Sync with the server")
    api_seed(seed)
    ctx, pg, errs = open_app(b, seed, server=True)
    check("everything downloads from the server", pg.evaluate("DB.customers.length") == len(seed["customers"]), pg.evaluate("DB.customers.length"))
    pg.evaluate("closeAllModals(); openCustomerModal(getCustomer('c2'))"); pg.wait_for_timeout(300)
    pg.fill("#f_notes", "synced note"); pg.click("#saveCustomerBtn"); pg.wait_for_timeout(500)
    pg.evaluate("closeAllModals(); deleteCustomerById('c3')"); pg.wait_for_timeout(500)
    pg.evaluate("pushToServer()"); pg.wait_for_timeout(2000)
    st = api_state()
    srv_c = {c["id"]: c for c in st["customers"]}
    check("an edit reaches the server", srv_c.get("c2", {}).get("notes") == "synced note", srv_c.get("c2", {}).get("notes"))
    check("a deleted customer is deleted on the server", "c3" not in srv_c)
    check("every other customer is still on the server", ids(seed["customers"]) - {"c3"} <= set(srv_c), len(srv_c))
    check("plans on the server untouched (except the deleted customer's)",
          {s["id"] for s in seed["services"] if s["customerId"] != "c3"} <= {s["id"] for s in st["services"]})
    blank_pay = [s["id"] for s in st["services"] if s["id"] in ids(seed["services"]) and s.get("paymentMethod") == "cash"
                 and not next(x for x in seed["services"] if x["id"] == s["id"]).get("paymentMethod")]
    check("blank payment methods stay blank on the server", not blank_pay, blank_pay[:5])
    pg.evaluate("pullFromServer()"); pg.wait_for_timeout(1500)
    check("deleted customer does not come back after a refresh", pg.evaluate("!getCustomer('c3')"))

    print("Undo")
    snap = lambda cid: pg.evaluate(f"JSON.stringify([getCustomer('{cid}'), customerServices('{cid}').map(x=>JSON.stringify(x)).sort()])")
    def srv_snap(cid):
        st = api_state(); c = next((x for x in st["customers"] if x["id"] == cid), None)
        return [c, sorted(json.dumps(x, sort_keys=True) for x in st["services"] if x["customerId"] == cid)]
    # cancel subscription -> undo
    b4, sb4 = snap("c4"), srv_snap("c4")
    pg.evaluate("closeAllModals(); openCustomerDetail('c4')"); pg.wait_for_timeout(200)
    if not pg.is_visible("#btnCancelSub"): pg.click("#detailBody .pf-more")   # postpaid: under "More"
    if not pg.is_visible("#btnCancelSub"): pg.click("#detailBody .pf-more")
    pg.click("#btnCancelSub"); pg.wait_for_timeout(200); pg.click("#confirmCancelSubBtn"); pg.wait_for_timeout(400)
    check("cancelling a subscription shows an Undo button", pg.evaluate("document.getElementById('undoBar')?.classList.contains('show')"))
    check("cancel really ended the plan", pg.evaluate("!activeSubscriptionFor('c4')"))
    pg.evaluate("pushToServer()"); pg.wait_for_timeout(1200)
    pg.click("#undoBar .undo-btn"); pg.wait_for_timeout(500)
    check("Undo puts the cancelled plan back exactly", snap("c4") == b4)
    pg.evaluate("pushToServer()"); pg.wait_for_timeout(1500)
    check("...and on the server too", srv_snap("c4") == sb4)
    # cancel -> close the bar -> sync -> the profile still offers an exact undo
    b9, sb9 = snap("c9"), srv_snap("c9")
    pg.evaluate("closeAllModals(); openCustomerDetail('c9')"); pg.wait_for_timeout(200)
    if not pg.is_visible("#btnCancelSub"): pg.click("#detailBody .pf-more")
    pg.click("#btnCancelSub"); pg.wait_for_timeout(200); pg.click("#confirmCancelSubBtn"); pg.wait_for_timeout(400)
    pg.wait_for_timeout(1500)
    check("the Undo bar does not disappear by itself", pg.evaluate("document.getElementById('undoBar').classList.contains('show')"))
    pg.click("#undoBar .undo-x"); pg.evaluate("pushToServer()"); pg.wait_for_timeout(1500); pg.evaluate("pullFromServer()"); pg.wait_for_timeout(1500)
    pg.evaluate("closeAllModals(); openCustomerDetail('c9')"); pg.wait_for_timeout(300)
    check("the profile keeps an 'Undo cancellation' button (after closing the bar and a sync)", pg.is_visible("#btnUndoCancelExact"))
    pg.click("#btnUndoCancelExact"); pg.wait_for_timeout(600)
    check("that button puts the plan back exactly", snap("c9") == b9)
    check("...and then goes away", not pg.is_visible("#btnUndoCancelExact"))
    pg.evaluate("pushToServer()"); pg.wait_for_timeout(1500)
    check("...and the server has the plan back exactly", srv_snap("c9") == sb9)
    # cancelled on another PC (no local undo kept), plan already past its end date:
    # "Undo cancellation" still shows and puts the plan back with its own dates, not from today
    pg.evaluate("""(()=>{ const a = activeSubscriptionFor('c9'); a.activationDate = addDaysISO(todayISO(), -120); a.expiryDate = addDaysISO(a.activationDate, 90); a.changeReason = 'recharge'; saveDB(DB); })()""")
    b9b = pg.evaluate("customerServices('c9').map(x=>{const o={}; Object.keys(x).sort().forEach(k=>{ if(x[k]!==null && x[k]!==undefined && x[k]!=='') o[k]=x[k]; }); return JSON.stringify(o);}).sort().join('\\n')")
    pg.evaluate("closeAllModals(); openCustomerDetail('c9')"); pg.wait_for_timeout(200)
    if not pg.is_visible("#btnCancelSub"): pg.click("#detailBody .pf-more")
    pg.click("#btnCancelSub"); pg.wait_for_timeout(200); pg.fill("#cs_cancelNotes", "wrong person"); pg.click("#confirmCancelSubBtn"); pg.wait_for_timeout(400)
    pg.evaluate("localStorage.removeItem('himobile_cancel_undo'); hideUndo(); pushToServer()"); pg.wait_for_timeout(1500)
    pg.evaluate("pullFromServer()"); pg.wait_for_timeout(1500)
    pg.evaluate("closeAllModals(); openCustomerDetail('c9')"); pg.wait_for_timeout(300)
    check("'Undo cancellation' shows even without this PC's undo history", pg.is_visible("#btnUndoCancelKeep") and not pg.is_visible("#btnUndoCancel"))
    pg.click("#btnUndoCancelKeep"); pg.wait_for_timeout(600)
    def plan_state(cid):   # blank, null and missing count as the same
        return pg.evaluate(f"customerServices('{cid}').map(x=>{{const o={{}}; Object.keys(x).sort().forEach(k=>{{ if(x[k]!==null && x[k]!==undefined && x[k]!=='') o[k]=x[k]; }}); return JSON.stringify(o);}}).sort().join('\\n')")
    a9 = plan_state("c9")
    check("...and puts the plan back as on the cancel day (same dates, reason and notes)", a9 == b9b)

    # delete customer -> undo
    b8, sb8 = snap("c8"), srv_snap("c8")
    pg.evaluate("closeAllModals(); deleteCustomerById('c8')"); pg.wait_for_timeout(1200)
    check("delete removed the customer on the server", srv_snap("c8")[0] is None)
    pg.click("#undoBar .undo-btn"); pg.wait_for_timeout(500)
    check("Undo brings a deleted customer back with all plans", snap("c8") == b8)
    pg.evaluate("pushToServer()"); pg.wait_for_timeout(1500)
    check("...and on the server too", srv_snap("c8") == sb8)
    pg.evaluate("pullFromServer()"); pg.wait_for_timeout(1500)
    check("...and it stays after a refresh", snap("c8") == b8)
    # merge -> undo
    b6, bd = snap("c6"), snap("c_dup")
    pg.evaluate("closeAllModals(); mergeDuplicateGroup(['c_dup','c6'])"); pg.wait_for_timeout(1200)
    check("merge folded the duplicate", pg.evaluate("!getCustomer('c6')"))
    pg.click("#undoBar .undo-btn"); pg.wait_for_timeout(500)
    check("Undo splits a merge back into both customers", snap("c6") == b6 and snap("c_dup") == bd)
    pg.evaluate("pushToServer()"); pg.wait_for_timeout(1500)
    check("...and on the server too", srv_snap("c6")[0] is not None and len(srv_snap("c6")[1]) == len(json.loads(b6)[1]))
    check("no script errors while syncing", not errs, errs[:3])
    ctx.close()

    print("Scripts")
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    js_files = sorted(f for f in os.listdir(os.path.join(ROOT, "js")) if f.endswith(".js"))
    tags = [l.split('"')[1].split("?")[0] for l in html.splitlines() if l.startswith('<script src="js/')]
    check("index.html loads every file in js/, in order, each once", tags == ["js/" + f for f in js_files], tags)

    print("Freeze SIM (postpaid only, max 60 days, To = day the SIM works again)")
    ctx, pg, errs = open_app(b, seed)
    r = pg.evaluate("""()=>{
        const T = todayISO(), A = n=> addDaysISO(T, n);
        DB.customers.push({id:'fzc', name:'FREEZE TEST', phone:'010-7980-2226', dob:'2005-02-27'});
        DB.customers.push({id:'fzp', name:'PREPAID ONLY', phone:'010-1111-2222', dob:'2001-01-01'});
        const svc = {id:'fzs', customerId:'fzc', type:'postpaid', isActive:true, plan:'5G EASY L', activationDate:A(-30), expiryDate:A(335), durationDays:365};
        DB.services.push(svc);
        DB.services.push({id:'fzps', customerId:'fzp', type:'prepaid', isActive:true, activationDate:A(-10), expiryDate:A(80), durationDays:90});
        const out = {};
        out.c61 = checkFreeze(svc, A(1), A(62)); out.c60 = checkFreeze(svc, A(1), A(61));
        out.dec = daysBetween('2026-12-20','2027-02-18');
        out.same = checkFreeze(svc, A(1), A(1)).ok;
        out.len31 = freezeLenText(31);
        const orig = svc.expiryDate;
        const r1 = applyFreeze('fzc', A(10), A(40));  // 30 days (A(40) = works again)
        out.after1 = {ok:r1.ok, exp:svc.expiryDate, want:addDaysISO(orig,30), dur:svc.durationDays, n:svc.freezes.length, days:freezeDays(r1.freeze)};
        out.overlap = applyFreeze('fzc', A(39), A(45)).ok;
        out.touch = checkFreeze(svc, A(40), A(41)).ok;  // starts the day the SIM works again: fine
        out.over = checkFreeze(svc, A(50), A(81));      // 31 more -> 61 total
        out.ok30 = checkFreeze(svc, A(50), A(80)).ok;   // 30 more -> 60 total
        out.copy = freezeCopyText(getCustomer('fzc'), r1.freeze);
        out.wantCopy = '01079802226 / 050227 / 일시정지: ' + A(10).replace(/-/g,'') + '-' + A(40).replace(/-/g,'');
        const e1 = editFreeze(svc, r1.freeze, A(10), A(30)); // 20 days now
        out.edit = {ok:e1.ok, exp:svc.expiryDate, want:addDaysISO(orig,20), dur:svc.durationDays};
        endFreezeEarly(svc, r1.freeze);              // cancel the upcoming one
        out.afterCancel = {exp:svc.expiryDate, orig, n:svc.freezes.length, dur:svc.durationDays};
        const r2 = applyFreeze('fzc', A(-5), A(5));  // 10 days, on now
        const frozenNow = isServiceCurrentlyFrozen(svc);
        endFreezeEarly(svc, r2.freeze);              // unfreeze today: 5 days were frozen, works again today
        out.afterEarly = {exp:svc.expiryDate, want:addDaysISO(orig,5), end:svc.freezes[0].endDate, wantEnd:A(0), frozenNow, nowAfter:isServiceCurrentlyFrozen(svc)};
        const old = {startDate:A(-5), endDate:A(5)};  // saved before Dec 2026: end day counted as frozen
        out.oldf = {days:freezeDays(old), now:isServiceCurrentlyFrozen({freezes:[old]})};
        out.prepaid = checkFreeze(activeSubscriptionFor('fzp'), A(1), A(10)).ok;
        // the 'contract' is only the minimum period: freezing after it is fine and moves nothing
        const endNow = svc.expiryDate, pa = checkFreeze(svc, addDaysISO(endNow,1), addDaysISO(endNow,11));
        const ra = applyFreeze('fzc', addDaysISO(endNow,1), addDaysISO(endNow,11));
        out.afterEnd = {ok:pa.ok, added:pa.added, same: svc.expiryDate===endNow, prev: freezePreviewHtml(svc, addDaysISO(endNow,20), addDaysISO(endNow,25)).html};
        endFreezeEarly(svc, ra.freeze); out.afterEnd.back = svc.expiryDate===endNow && svc.freezes.length===1;
        // starting just before the end and running past it: all frozen days are added
        const rb = applyFreeze('fzc', addDaysISO(endNow,-2), addDaysISO(endNow,8));
        out.across = {added: rb.freeze && rb.freeze.added, exp: svc.expiryDate, want: addDaysISO(endNow,10)};
        out.beforeStart = checkFreeze(svc, A(-40), A(-35)).ok;
        svc.freezes = []; svc.expiryDate = orig; svc.durationDays = 365; saveDB(DB); hideUndo();
        return out;
    }""")
    check("Dec 20 -> Feb 18 counts as 60 days", r["dec"] == 60 and r["c60"]["ok"] and r["c60"]["days"] == 60, [r["dec"], r["c60"]])
    check("61 days is blocked ('over 60 days'); To must be after From", (not r["c61"]["ok"]) and "60" in r["c61"]["error"] and r["same"] is False, r["c61"])
    check("length text: 31 days (≈ 1 month 1 day)", r["len31"].startswith("31 days") and "1 month 1 day" in r["len31"], r["len31"])
    a1 = r["after1"]
    check("freezing 30 days moves the contract end back 30 days", a1["ok"] and a1["exp"] == a1["want"] and a1["dur"] == 395 and a1["n"] == 1 and a1["days"] == 30, a1)
    check("overlapping freezes are refused; starting on the 'works again' day is fine", r["overlap"] is False and r["touch"] is True, [r["overlap"], r["touch"]])
    check("total over 60 days on one contract is refused; up to 60 is fine", (not r["over"]["ok"]) and r["over"]["left"] == 30 and r["ok30"], [r["over"], r["ok30"]])
    check("copy text: phone / YYMMDD birthday / 일시정지: from-to", r["copy"] == r["wantCopy"], [r["copy"], r["wantCopy"]])
    check("editing a freeze to 20 days moves the end date to +20", r["edit"]["ok"] and r["edit"]["exp"] == r["edit"]["want"] and r["edit"]["dur"] == 385, r["edit"])
    ac = r["afterCancel"]
    check("cancelling a freeze that hasn't started puts the end date back", ac["exp"] == ac["orig"] and ac["n"] == 0 and ac["dur"] == 365, ac)
    ae = r["afterEarly"]
    check("unfreezing early keeps only the days really frozen", ae["frozenNow"] and not ae["nowAfter"] and ae["exp"] == ae["want"] and ae["end"] == ae["wantEnd"], ae)
    check("older freezes keep their old count (end day frozen too)", r["oldf"]["days"] == 11 and r["oldf"]["now"], r["oldf"])
    check("prepaid can't be frozen; nothing before the contract start", (not r["prepaid"]) and (not r["beforeStart"]), [r["prepaid"], r["beforeStart"]])
    ae2 = r["afterEnd"]
    check("after the minimum period: freeze allowed, end date stays the same (and says so)", ae2["ok"] and ae2["added"] == 0 and ae2["same"] and ae2["back"] and "Minimum period already done" in ae2["prev"], ae2)
    check("a freeze starting inside the minimum period and running past it adds all its days", r["across"]["added"] == 10 and r["across"]["exp"] == r["across"]["want"], r["across"])

    # the Freeze SIM page (left menu), as staff use it
    pg.evaluate("fzReset(); goTo('freeze')"); pg.wait_for_timeout(200)
    pg.click("#fzNewBtn"); pg.wait_for_timeout(150)
    navs = pg.evaluate("({fz:!!document.querySelector('#navMenu [data-nav=freeze]'), remTab:!!document.querySelector('#reminderTabs [data-tab=freeze]')})")
    check("Freeze SIM is its own page in the left menu (not a Reminders tab)", navs["fz"] and not navs["remTab"], navs)
    pg.fill("#fzSearch", "7980"); pg.wait_for_timeout(100)
    hits = pg.evaluate("[...document.querySelectorAll('#fzResults .fz-hit')].map(b=>b.textContent.replace(/\\s+/g,' ').trim())")
    pg.fill("#fzSearch", "prepaid only"); pg.wait_for_timeout(100)
    prepaid_disabled = pg.evaluate("[...document.querySelectorAll('#fzResults .fz-hit')].every(b=>b.disabled)")
    pg.fill("#fzSearch", "freeze test"); pg.wait_for_timeout(100)
    pg.click("[data-fz-pick='fzc']"); pg.wait_for_timeout(100)
    d = pg.evaluate("({s:addDaysISO(todayISO(),1), e61:addDaysISO(todayISO(),62), e31:addDaysISO(todayISO(),32), e20:addDaysISO(todayISO(),21)})")
    pg.fill("#fzStart", d["s"]); pg.fill("#fzEnd", d["e61"]); pg.wait_for_timeout(100)
    p61 = pg.evaluate("({t:document.getElementById('fzPreview').textContent, dis:document.getElementById('fzSave').disabled})")
    pg.fill("#fzSearch", ""); pg.wait_for_timeout(100)
    cleared = pg.evaluate("!document.getElementById('fzStart') && !document.querySelector('.fz-detail')")
    pg.fill("#fzSearch", "freeze test"); pg.click("[data-fz-pick='fzc']"); pg.wait_for_timeout(100)
    pg.click("#fzCancel"); pg.wait_for_timeout(100)
    cancelled = pg.evaluate("!document.getElementById('fzNewOverlay').classList.contains('show') && !fzTab.custId")
    pg.click("#fzNewBtn"); pg.wait_for_timeout(150)
    reopened = pg.evaluate("document.getElementById('fzSearch').value==='' && !document.querySelector('#fzNewOverlay .fz-detail')")
    pg.fill("#fzSearch", "freeze test"); pg.click("[data-fz-pick='fzc']"); pg.wait_for_timeout(100)
    pg.fill("#fzStart", d["s"]); pg.fill("#fzEnd", d["e31"]); pg.wait_for_timeout(100)
    p31 = pg.evaluate("({t:document.getElementById('fzPreview').textContent, dis:document.getElementById('fzSave').disabled})")
    check("page: search by phone finds the customer", any("FREEZE TEST" in h for h in hits), hits)
    check("page: prepaid customers show but can't be picked", prepaid_disabled, prepaid_disabled)
    check("page: 61 days shows the length and blocks the button", "61 days" in p61["t"] and "60" in p61["t"] and p61["dis"], p61)
    check("pop-up: deleting the name clears the form; Cancel closes it and it reopens empty", cleared and cancelled and reopened, [cleared, cancelled, reopened])
    check("page: 31 days shows length + new end date and allows saving", "31 days" in p31["t"] and not p31["dis"], p31)
    pg.click("#fzSave"); pg.wait_for_timeout(200)
    done = pg.evaluate("({t:(document.querySelector('.fz-done code')||{}).textContent||'', list:document.querySelector('.fz-list').textContent, exp:activeSubscriptionFor('fzc').expiryDate, want:addDaysISO(addDaysISO(todayISO(),335),31)})")
    check("page: saving shows the copy text", done["t"].startswith("01079802226 / 050227 / 일시정지: "), done["t"])
    check("page: listed under 'Starting soon'; end date moved 31 days", "Starting soon" in done["list"] and done["exp"] == done["want"], done)
    # Edit button
    pg.click("[data-fzn-close]"); pg.wait_for_timeout(100)
    # list: search + filter chips + fold
    pg.fill("#fzListSearch", "nobody here"); pg.wait_for_timeout(100)
    empty = pg.evaluate("({rows:document.querySelectorAll('.fz-list .fz-row').length, offer:!!document.querySelector('.fz-list [data-fz-new-q]')})")
    pg.fill("#fzListSearch", "7980"); pg.wait_for_timeout(100)
    found = pg.evaluate("[...document.querySelectorAll('.fz-list .fz-row')].map(r=>r.textContent).join('|')")
    pg.fill("#fzListSearch", ""); pg.wait_for_timeout(100)
    pg.click("[data-fz-filter='now']"); pg.wait_for_timeout(100)
    onlyNow = pg.evaluate("document.querySelector('.fz-list').textContent.includes('Starting soon')")
    pg.click("[data-fz-filter='all']"); pg.wait_for_timeout(100)
    pg.click("[data-fz-fold='upcoming']"); pg.wait_for_timeout(100)
    foldedNow = pg.evaluate("getComputedStyle(document.querySelector('.fzl-group.folded .fzl-rows')||document.body).display==='none' && !!document.querySelector('.fzl-group.folded')")
    pg.evaluate("renderFreezePage()"); pg.wait_for_timeout(100)
    foldKept = pg.evaluate("!!document.querySelector('.fzl-group.folded')")
    pg.click("[data-fz-fold='upcoming']"); pg.wait_for_timeout(100)
    check("list search: no match offers 'Freeze a SIM for …'; a phone search finds the freeze", empty["rows"] == 0 and empty["offer"] and "FREEZE TEST" in found, [empty, found[:60]])
    check("list: 'Frozen now' chip filters out 'Starting soon'; sections fold and stay folded", (not onlyNow) and foldedNow and foldKept, [onlyNow, foldedNow, foldKept])
    pg.evaluate("hideUndo()"); pg.click(".fz-list [data-fz-edit]"); pg.wait_for_timeout(100)
    pg.fill("#feEnd", d["e20"]); pg.wait_for_timeout(100); pg.click("#feSave"); pg.wait_for_timeout(200)
    ed = pg.evaluate("({exp:activeSubscriptionFor('fzc').expiryDate, want:addDaysISO(addDaysISO(todayISO(),335),20), f:activeSubscriptionFor('fzc').freezes[0].endDate})")
    check("page: Edit changes the dates and the end date follows (31 -> 20 days)", ed["exp"] == ed["want"] and ed["f"] == d["e20"], ed)
    # profile shows the freeze
    pg.evaluate("openCustomerDetail('fzc')"); pg.wait_for_timeout(200)
    banner = pg.evaluate("(document.querySelector('#detailBody .pf-freeze')||{}).textContent||''")
    check("profile shows 'Freeze scheduled' with the dates and copy text", "Freeze scheduled" in banner and "일시정지" in banner, banner[:120])
    pg.evaluate("closeAllModals()")
    # Cancel freeze asks for the customer's name
    pg.evaluate("hideUndo()"); pg.click(".fz-list [data-fz-end]"); pg.wait_for_timeout(100)
    pg.fill("#ncInput", "FREEZE"); wrong = pg.evaluate("document.getElementById('ncOk').disabled")
    pg.fill("#ncInput", "freeze test"); right = pg.evaluate("document.getElementById('ncOk').disabled")
    pg.click("#ncOk"); pg.wait_for_timeout(200)
    back = pg.evaluate("({n:(activeSubscriptionFor('fzc').freezes||[]).length, exp:activeSubscriptionFor('fzc').expiryDate, want:addDaysISO(todayISO(),335)})")
    check("Cancel freeze needs the customer's name typed (wrong name = button stays off)", wrong and not right, [wrong, right])
    check("Cancel freeze removes it and restores the end date", back["n"] == 0 and back["exp"] == back["want"], back)
    # profile -> Freeze SIM button: same rules, and shows the copy text after saving
    pg.evaluate("openFreezeSimModal('fzc')"); pg.wait_for_timeout(100)
    pg.fill("#fz_rangeStart", d["s"]); pg.fill("#fz_rangeEnd", d["e61"]); pg.wait_for_timeout(100)
    m61 = pg.evaluate("document.getElementById('freezeModalSave').disabled")
    pg.fill("#fz_rangeEnd", d["e31"]); pg.wait_for_timeout(100)
    pg.click("#freezeModalSave"); pg.wait_for_timeout(300)
    mdone = pg.evaluate("({shown:document.getElementById('freezeDoneOverlay')?.classList.contains('show'), t:document.getElementById('fzDoneText')?.textContent})")
    check("profile: 61 days can't be saved; 31 days saves and shows the copy text", m61 and mdone["shown"] and (mdone["t"] or "").startswith("01079802226 / 050227 / 일시정지:"), [m61, mdone])
    pg.evaluate("closeAllModals(); document.getElementById('freezeDoneOverlay').classList.remove('show'); hideUndo()")
    # no birthday in the profile: the freeze form asks for it and saves it to the profile
    pg.evaluate("""()=>{ DB.customers.push({id:'fzn', name:'NO BIRTHDAY', phone:'010-3333-4444'});
        DB.services.push({id:'fzns', customerId:'fzn', type:'postpaid', isActive:true, plan:'PLAN A', activationDate:addDaysISO(todayISO(),-20), expiryDate:addDaysISO(todayISO(),225), durationDays:245});
        DB.customers.push({id:'fzm', name:'NO BIRTHDAY TWO', phone:'010-6666-7777'});
        DB.services.push({id:'fzms', customerId:'fzm', type:'postpaid', isActive:true, plan:'PLAN B', activationDate:addDaysISO(todayISO(),-20), expiryDate:addDaysISO(todayISO(),225), durationDays:245});
        DB.customers.push({id:'fzo', name:'OLD FREEZE', phone:'010-8888-9999'});
        DB.services.push({id:'fzos', customerId:'fzo', type:'postpaid', isActive:true, plan:'PLAN C', activationDate:addDaysISO(todayISO(),-20), expiryDate:addDaysISO(todayISO(),225), durationDays:245,
          freezes:[{startDate:addDaysISO(todayISO(),3), endDate:addDaysISO(todayISO(),20)}]});
        saveDB(DB); fzReset(); goTo('freeze'); }""")
    pg.click("#fzNewBtn"); pg.wait_for_timeout(150)
    pg.fill("#fzSearch", "3333"); pg.click("[data-fz-pick='fzn']"); pg.wait_for_timeout(100)
    pg.fill("#fzStart", d["s"]); pg.fill("#fzEnd", d["e31"]); pg.wait_for_timeout(100)
    nodob = pg.evaluate("({box:!!document.getElementById('fzDob'), dis:document.getElementById('fzSave').disabled})")
    pg.fill("#fzDob", "051340"); pg.wait_for_timeout(100)
    baddob = pg.evaluate("({hint:document.getElementById('fzDobHint').textContent, dis:document.getElementById('fzSave').disabled})")
    pg.fill("#fzDob", "050227"); pg.wait_for_timeout(100)
    gooddob = pg.evaluate("({hint:document.getElementById('fzDobHint').textContent, dis:document.getElementById('fzSave').disabled})")
    pg.click("#fzSave"); pg.wait_for_timeout(200)
    saved = pg.evaluate("({dob:getCustomer('fzn').dob, t:(document.querySelector('.fz-done code')||{}).textContent||''})")
    check("pop-up: no birthday -> box shown, empty is allowed (optional), a wrong one blocks saving", nodob["box"] and (not nodob["dis"]) and baddob["dis"] and "6 digits" in baddob["hint"], [nodob, baddob])
    check("page: 050227 is read as Feb 27, 2005 and can be saved", (not gooddob["dis"]) and "Feb 27, 2005" in gooddob["hint"], gooddob)
    check("page: the birthday is saved to the profile and used in the copy text", saved["dob"] == "2005-02-27" and saved["t"].startswith("01033334444 / 050227 / 일시정지:"), saved)
    # freezing WITHOUT a birthday works; the list then offers to add it
    pg.click("[data-fzn-close]"); pg.wait_for_timeout(100)
    pg.evaluate("hideUndo(); fzReset()"); pg.click("#fzNewBtn"); pg.wait_for_timeout(150)
    pg.evaluate("DB.customers.push({id:'fzq', name:'NO DOB SAVE', phone:'010-2323-4545'}); DB.services.push({id:'fzqs', customerId:'fzq', type:'postpaid', isActive:true, plan:'PLAN A', activationDate:addDaysISO(todayISO(),-20), expiryDate:addDaysISO(todayISO(),225), durationDays:245}); saveDB(DB);")
    pg.fill("#fzSearch", "2323"); pg.click("[data-fz-pick='fzq']"); pg.wait_for_timeout(100)
    pg.fill("#fzStart", d["s"]); pg.fill("#fzEnd", d["e31"]); pg.wait_for_timeout(100)
    pg.click("#fzSave"); pg.wait_for_timeout(200)
    nd = pg.evaluate("({n:(activeSubscriptionFor('fzq').freezes||[]).length, t:(document.querySelector('#fzNewOverlay .fz-done code')||{}).textContent||''})")
    pg.click("[data-fzn-close]"); pg.wait_for_timeout(100)
    ndRow = pg.evaluate("!!document.querySelector(\"[data-fz-dob='fzq']\")")
    check("freezing without a birthday is allowed; the list shows 'No birthday' to add it later", nd["n"] == 1 and nd["t"].startswith("01023234545 /  / 일시정지:") and ndRow, [nd, ndRow])
    # an older freeze without a birthday: add it from the list row
    pg.evaluate("hideUndo()")
    pg.fill("[data-fz-dob='fzo']", "990812"); pg.click("[data-fz-dob-save='fzo']"); pg.wait_for_timeout(200)
    rowdob = pg.evaluate("({dob:getCustomer('fzo').dob, row:[...document.querySelectorAll('.fz-row')].map(r=>r.textContent).find(t=>t.includes('OLD FREEZE'))||''})")
    check("list: a freeze with no birthday can get one right from its row", rowdob["dob"] == "1999-08-12" and "/ 990812 /" in rowdob["row"], rowdob)
    pg.evaluate("openFreezeSimModal('fzm')"); pg.wait_for_timeout(100)
    pg.fill("#fz_rangeStart", d["s"]); pg.fill("#fz_rangeEnd", d["e31"]); pg.wait_for_timeout(100)
    m1 = pg.evaluate("({shown:getComputedStyle(document.getElementById('fz_dobWrap')).display!=='none', dis:document.getElementById('freezeModalSave').disabled})")
    pg.fill("#fz_dob", "040227-7200083"); pg.wait_for_timeout(100)
    pg.click("#freezeModalSave"); pg.wait_for_timeout(300)
    m2 = pg.evaluate("({dob:getCustomer('fzm').dob, t:document.getElementById('fzDoneText')?.textContent||''})")
    pg.evaluate("document.getElementById('freezeDoneOverlay').classList.remove('show'); closeAllModals(); runUndo()"); pg.wait_for_timeout(300)
    m3 = pg.evaluate("({dob:getCustomer('fzm').dob||'', n:(activeSubscriptionFor('fzm').freezes||[]).length})")
    pg.evaluate("openFreezeSimModal('fzc')"); pg.wait_for_timeout(100)
    m4 = pg.evaluate("getComputedStyle(document.getElementById('fz_dobWrap')).display==='none'")
    pg.evaluate("closeAllModals()")
    check("profile freeze: birthday box only when missing (optional); ARC number fills it; saved to profile", m1["shown"] and (not m1["dis"]) and m2["dob"] == "2004-02-27" and "/ 040227 /" in m2["t"] and m4, [m1, m2, m4])
    check("undo of that freeze also takes the birthday back off", m3["dob"] == "" and m3["n"] == 0, m3)
    tiles = pg.evaluate("""()=>{ const s = activeSubscriptionFor('fzc'); s.company = '청춘'; s.svcCarrierType = 'SKT알뜰폰';
        s.partnerCompany = 'SK'; s.monthlyFee = 0;
        const h = profileActivePlanHtml(s, getCustomer('fzc')); const d = document.createElement('div'); d.innerHTML = h;
        const p = {type:'prepaid', company:'freeT', svcCarrierType:'LGU알뜰폰', activationDate:todayISO(), expiryDate:addDaysISO(todayISO(),89), durationDays:90};
        const d2 = document.createElement('div'); d2.innerHTML = profileActivePlanHtml(p, getCustomer('fzp'));
        return {post:[...d.querySelectorAll('.pf-tile span')].map(x=>x.textContent), pre:[...d2.querySelectorAll('.pf-tile span')].map(x=>x.textContent)}; }""")
    check("profile: postpaid shows plan with price + partner company (not 청춘); prepaid still shows the company", tiles["post"][:3] == ["5G EASY L · ₩22,000", "SK", "SKT알뜰폰"] and "청춘" not in tiles["post"] and tiles["pre"][0] == "freeT", tiles)
    # freeze forms are editable print templates (KT M mobile / KT skylife), picked by partner company
    pg.evaluate("""()=>{ const s = activeSubscriptionFor('fzc'); s.partnerCompany = 'KTSKY'; s.freezes = []; s.expiryDate = addDaysISO(todayISO(),335); s.durationDays = 365;
        applyFreeze('fzc', addDaysISO(todayISO(),3), addDaysISO(todayISO(),20)); hideUndo(); fzReset(); goTo('freeze'); }""")
    pg.wait_for_timeout(200)
    pg.click(".fz-row:has-text('FREEZE TEST') [data-fz-print]"); pg.wait_for_timeout(300)
    ff = pg.evaluate("""()=>{ const pgEl = document.querySelector('#ffPage .print-page'); return {
        bg: pgEl ? pgEl.style.backgroundImage : '', text: pgEl ? pgEl.textContent : '',
        active: (document.querySelector('#ffPick .chip-tab.active')||{}).textContent||'',
        tpls: getFreezeTemplates().map(t=>t.id), general: getGeneralTemplates().some(t=>t.purpose==='freeze'),
        pick: [freezeTemplateFor({partnerCompany:'KTM'})?.id, freezeTemplateFor({partnerCompany:'KTSKY'})?.id, freezeTemplateFor({partnerCompany:'SK7'})] }; }""")
    pg.click("#ffPick [data-ff='tpl_freeze_ktm']"); pg.wait_for_timeout(100)
    ff2 = pg.evaluate("(document.querySelector('#ffPage .print-page')||{style:{}}).style.backgroundImage")
    pg.click("#ffPrint"); pg.wait_for_timeout(300)
    printed = pg.evaluate("(document.querySelector('#printOverlay .print-page')||{textContent:''}).textContent")
    imgs = pg.evaluate("""async ()=> Promise.all(['forms/freeze-ktm.jpg','forms/freeze-ktsky.jpg'].map(u=> fetch(u).then(r=>r.status)))""")
    check("freeze forms are templates in Print Templates (not offered for sign-up printing)", ff["tpls"] == ["tpl_freeze_ktm", "tpl_freeze_ktsky"] and not ff["general"], ff)
    check("freeze form: KTSKY partner opens the KT skylife form, filled with name, birthday and dates", "freeze-ktsky.jpg" in ff["bg"] and "FREEZE TEST" in ff["text"] and "050227" in ff["text"] and " ~ " in ff["text"] and ff["active"] == "KTSKY", ff)
    check("freeze form: KTM -> M mobile, KTSKY -> skylife, other partners -> choose", ff["pick"] == ["tpl_freeze_ktm", "tpl_freeze_ktsky", None] and "freeze-ktm.jpg" in ff2, [ff["pick"], ff2])
    check("freeze form: Print puts the filled form on the page; both form images are in the CRM", "FREEZE TEST" in printed and imgs == [200, 200], [printed[:60], imgs])
    # the date on the form: the day of the freeze by default, any other date can be chosen and is kept
    ffd = pg.evaluate("""()=>{
        const f = findFreeze(activeSubscriptionFor('fzc'), activeSubscriptionFor('fzc').freezes[0].id);
        const svcId = activeSubscriptionFor('fzc').id, key = freezeKey(f), inp = ()=> document.getElementById('ffDate');
        const day = ()=>{ const c = getCustomer('fzc'), s = {_freeze:f}; return ['year','month','day'].map(k=> resolveMergeValue('today.'+k, c, s)).join('-'); };
        const set = v=>{ inp().value = v; inp().dispatchEvent(new Event('change')); };
        const out = {}, was = f.createdAt;
        f.createdAt = '2026-03-04'; openFreezeFormModal(svcId, key); out.def = [inp().value, day()];
        set('2027-08-19'); out.custom = [f.formDate, day(), document.querySelector('#ffPage .print-page').textContent.includes('20270819')];
        openFreezeFormModal(svcId, key); out.again = inp().value;
        set('0002-08-19'); out.half = day();
        set('2027-08-19'); document.getElementById('ffDateReset').click(); out.reset = [inp().value, day(), 'formDate' in f];
        out.other = resolveMergeValue('today.date', {}, {}) === todayISO();
        f.createdAt = was; openFreezeFormModal(svcId, key); return out; }""")
    check("freeze form: date is the freeze day by default; a chosen date prints and is remembered; reset goes back",
          ffd["def"] == ["2026-03-04"] * 2 and ffd["custom"] == ["2027-08-19", "2027-08-19", True] and ffd["again"] == "2027-08-19"
          and ffd["half"] == "2026-03-04" and ffd["reset"] == ["2026-03-04", "2026-03-04", False] and ffd["other"], ffd)
    pg.click("#ffPick [data-ff='tpl_freeze_ktm']"); pg.wait_for_timeout(100)
    # 'Edit this template' opens the normal template editor; a change there shows on the next print
    pg.click("#ffEditTpl"); pg.wait_for_timeout(300)
    ed = pg.evaluate("({open:document.getElementById('templateEditorOverlay').classList.contains('show'), name:document.getElementById('tpl_name').value, purpose:document.getElementById('tpl_purpose').value})")
    pg.evaluate("closeAllModals(); const t = getTemplate('tpl_freeze_ktm'); t.fields.push({id:'fld_test', dataKey:'custom.text', x:50, y:50, fontSize:12, customText:'HELLO TEMPLATE'}); saveDB(DB);")
    pg.click(".fz-row:has-text('FREEZE TEST') [data-fz-print]"); pg.wait_for_timeout(200)
    pg.click("#ffPick [data-ff='tpl_freeze_ktm']"); pg.wait_for_timeout(100)
    edited = pg.evaluate("(document.querySelector('#ffPage .print-page')||{textContent:''}).textContent")
    pg.evaluate("document.getElementById('freezeFormOverlay').classList.remove('show'); const t = getTemplate('tpl_freeze_ktm'); t.fields = t.fields.filter(f=>f.id!=='fld_test');")
    # a freeze template deleted on purpose stays deleted after a reload
    pg.evaluate("DB.templates = DB.templates.filter(t=>t.id!=='tpl_freeze_ktsky'); saveDB(DB);")
    pg.reload(); pg.wait_for_timeout(800)
    gone = pg.evaluate("({ktsky:!!getTemplate('tpl_freeze_ktsky'), ktm:!!getTemplate('tpl_freeze_ktm')})")
    check("'Edit this template' opens the template editor for that freeze form", ed["open"] and "KT M mobile" in ed["name"] and ed["purpose"] == "freeze", ed)
    check("an edit to the freeze template shows on the next freeze print", "HELLO TEMPLATE" in edited, edited[:80])
    check("a freeze template deleted on purpose doesn't come back after reload", gone == {"ktsky": False, "ktm": True}, gone)
    # carrier status: new freezes are "Not finished" until staff press "Finished"
    pg.evaluate("closeAllModals(); document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('show')); fzList={q:'',filter:'all'}; goTo('freeze'); hideUndo()"); pg.wait_for_timeout(150)
    c0 = pg.evaluate("""()=>{ const f = activeSubscriptionFor('fzc').freezes[0]; return {done:freezeCarrierDone(f), pend: +document.querySelector('[data-fz-filter=pending] .v').textContent}; }""")
    pg.click(".fz-row:has-text('FREEZE TEST') [data-fz-done$='|1']"); pg.wait_for_timeout(150)
    c1 = pg.evaluate("""()=>{ const f = activeSubscriptionFor('fzc').freezes[0]; return {done:freezeCarrierDone(f), pend: +document.querySelector('[data-fz-filter=pending] .v').textContent,
        on:(document.querySelector(".fz-row .fz-cs.on.done")||{}).textContent||''}; }""")
    pg.click("[data-fz-filter='pending']"); pg.wait_for_timeout(100)
    inPending = pg.evaluate("[...document.querySelectorAll('.fz-list .fz-row')].some(r=>r.textContent.includes('FREEZE TEST'))")
    pg.click("[data-fz-filter='all']"); pg.wait_for_timeout(100)
    pg.evaluate("(()=>{ const s = activeSubscriptionFor('fzc'), f = s.freezes[0]; editFreeze(s, f, f.startDate, addDaysISO(f.endDate,-1)); })()")
    c2 = pg.evaluate("freezeCarrierDone(activeSubscriptionFor('fzc').freezes[0])")
    check("new freeze starts 'Not finished'; pressing Finished marks it and the 'Not finished' count drops", (not c0["done"]) and c1["done"] and c1["pend"] == c0["pend"]-1 and "Finished" in c1["on"], [c0, c1])
    check("the 'Not finished' filter hides finished freezes; changing the dates sets it back to not finished", (not inPending) and c2 is False, [inPending, c2])
    # a freeze that's already on can be cancelled completely (end date back to before)
    pg.evaluate("""()=>{ const s = activeSubscriptionFor('fzc'); s.freezes = []; s.expiryDate = addDaysISO(todayISO(),335); s.durationDays = 365;
        applyFreeze('fzc', addDaysISO(todayISO(),-5), addDaysISO(todayISO(),10)); hideUndo(); fzList={q:'',filter:'all'}; goTo('freeze'); }""")
    pg.wait_for_timeout(150)
    pg.click(".fz-row:has-text('FREEZE TEST') [data-fz-cancel]"); pg.wait_for_timeout(100)
    pg.fill("#ncInput", "freeze test"); pg.click("#ncOk"); pg.wait_for_timeout(200)
    cx = pg.evaluate("({n:(activeSubscriptionFor('fzc').freezes||[]).length, exp:activeSubscriptionFor('fzc').expiryDate, want:addDaysISO(todayISO(),335), dur:activeSubscriptionFor('fzc').durationDays})")
    check("a freeze that's on now has Cancel: removed as if it never happened (end date back)", cx["n"] == 0 and cx["exp"] == cx["want"] and cx["dur"] == 365, cx)
    check("no script errors in Freeze SIM", not errs, errs[:3])
    ctx.close()

    print("Early recharge keeps the days left (ends 20th, recharge 18th -> 20th + 30)")
    ctx, pg, errs = open_app(b, seed)
    r = pg.evaluate("""()=>{
        const T = todayISO(), A = n=> addDaysISO(T, n);
        DB.customers.push({id:'rcx', name:'RECHARGE EARLY', phone:'010-4444-5555', dob:'2000-01-01', carrierType:'LGU알뜰폰'});
        DB.services.push({id:'rcxs', customerId:'rcx', type:'prepaid', isActive:true, plan:'30일', activationDate:A(-28), durationDays:30, expiryDate:A(2), price:36000, sellingPrice:36000, company:'freeT', svcCarrierType:'LGU알뜰폰'});
        DB.customers.push({id:'rcy', name:'RECHARGE LATE', phone:'010-6666-5555', dob:'2000-01-01', carrierType:'LGU알뜰폰'});
        DB.services.push({id:'rcys', customerId:'rcy', type:'prepaid', isActive:true, plan:'30일', activationDate:A(-35), durationDays:30, expiryDate:A(-5), price:36000, sellingPrice:36000, company:'freeT', svcCarrierType:'LGU알뜰폰'});
        saveDB(DB); return {T};
    }""")
    def recharge(cid):
        pg.evaluate(f"openPrepaidAssignModal('{cid}', 'recharge')"); pg.wait_for_timeout(150)
        note = pg.evaluate("(document.getElementById('pa_endNote')||{}).textContent||''")
        pg.evaluate("document.querySelector('#pa_paymentMethod_group [data-value]')?.click()")
        pg.click("#savePrepaidAssignBtn"); pg.wait_for_timeout(250)
        svc = pg.evaluate(f"(()=>{{ const s = activeSubscriptionFor('{cid}'); return {{start:s.activationDate, end:s.expiryDate, dur:s.durationDays, carry:s.carryDays||0, want:addDaysISO(todayISO(),2+30), wantLate:addDaysISO(todayISO(),30)}}; }})()")
        pg.evaluate("closeAllModals()")
        return note, svc
    n1, s1 = recharge('rcx')
    n2, s2 = recharge('rcy')
    check("recharge 2 days before the end: new end = old end + 30, sale stays on today", s1["start"] == r["T"] and s1["end"] == s1["want"] and s1["dur"] == 30 and s1["carry"] == 2, s1)
    check("the recharge pop-up says the days left are kept and shows the new end", "2 days left" in n1 and "new end" in n1, n1)
    check("recharge after the plan already ended: 30 days from today (nothing to carry)", s2["end"] == s2["wantLate"] and s2["carry"] == 0, s2)
    pg.evaluate("repairMismatchedPrepaidExpiry(DB)")
    kept = pg.evaluate("({end:activeSubscriptionFor('rcx').expiryDate, check: runPlanCheck(false).filter(x=>x.c.id==='rcx').map(x=>x.msg)})")
    check("start-up repair and Plan check leave the carried-over end date alone", kept["end"] == s1["want"] and kept["check"] == [], kept)
    pg.evaluate("openCustomerDetail('rcx')"); pg.wait_for_timeout(200)
    prof = pg.evaluate("document.getElementById('detailBody').textContent")
    pg.evaluate("closeAllModals()")
    check("profile shows 'Carried over +2 days'", "Carried over" in prof and "+2 days" in prof, prof[:0])
    # a recharge saved the OLD way (days lost) is found by Plan check and fixed with one click
    old = pg.evaluate("""()=>{ const T=todayISO(), A=n=>addDaysISO(T,n);
        DB.customers.push({id:'rco', name:'OLD RECHARGE', phone:'010-1010-2020', dob:'2000-01-01'});
        DB.services.push({id:'rco1', customerId:'rco', type:'prepaid', isActive:false, changeReason:'recharge', endedAt:A(-3), plan:'30일', activationDate:A(-30), durationDays:30, expiryDate:A(0), price:36000});
        DB.services.push({id:'rco2', customerId:'rco', type:'prepaid', isActive:true, plan:'30일', activationDate:A(-3), durationDays:30, expiryDate:A(27), price:36000});
        saveDB(DB); const r = runPlanCheck(false).find(x=>x.c.id==='rco' && x.code==='carry'); return r ? {msg:r.msg, fix:r.fix[0]} : null; }""")
    pg.evaluate("(()=>{ const r = runPlanCheck(false).find(x=>x.c.id==='rco' && x.code==='carry'); applyPlanCheckFix(r, r.fix[0]); })()")
    fixed = pg.evaluate("({end:getService('rco2').expiryDate, want:addDaysISO(todayISO(),30), carry:getService('rco2').carryDays, again:runPlanCheck(false).some(x=>x.c.id==='rco')})")
    check("Plan check finds an old early recharge that lost 3 days, and the fix adds them", old and "3 days" in old["msg"] and fixed["end"] == fixed["want"] and fixed["carry"] == 3 and not fixed["again"], [old, fixed])
    check("no script errors in early recharge", not errs, errs[:3])
    ctx.close()

    print("Time of a sale: saved by itself on prepaid, recharge and postpaid")
    api_seed(seed)
    ctx, pg, errs = open_app(b, seed, server=True)
    pg.evaluate("""()=>{ const A=n=>addDaysISO(todayISO(),n);
        DB.customers.push({id:'tm1', name:'TIME PREPAID', phone:'010-3030-4040', dob:'1995-01-01', subType:'prepaid', carrierType:'LGU알뜰폰'});
        DB.services.push({id:'tm1s', customerId:'tm1', type:'prepaid', isActive:true, plan:'30일', activationDate:A(-35), durationDays:30, expiryDate:A(-5), price:36000, sellingPrice:36000, paymentMethod:'cash', company:'freeT', svcCarrierType:'LGU알뜰폰'});
        saveDB(DB); }""")
    pg.evaluate("window.__t0 = saleStampNow()")
    pg.evaluate("openPrepaidAssignModal('tm1', 'recharge')"); pg.wait_for_timeout(150)
    pg.click("#savePrepaidAssignBtn"); pg.wait_for_timeout(250)
    r = pg.evaluate("""()=>{ const s = activeSubscriptionFor('tm1'), v = DB.reminderState['at:'+s.id];
        return {ok: v>=window.__t0 && v<=saleStampNow(), v, time: saleTimeOf(s), id: s.id, leak: '_at' in s, old: 'at:tm1s' in DB.reminderState, body: document.getElementById('detailBody').textContent}; }""")
    check("a recharge saves the time by itself and the profile shows it", r["ok"] and r["time"] and r["time"] in r["body"] and not r["leak"], [r["v"], r["time"], r["leak"]])
    check("a plan from before has no time and gets none", not r["old"], r["old"])
    rc = r["id"]
    # postpaid through the real form
    pg.evaluate("closeAllModals(); openNewPostpaidModal()"); pg.wait_for_timeout(200)
    pg.fill("#pc_name", "TIME POSTPAID")
    pg.evaluate("document.getElementById('pc_workType_group').dataset.selected='신규가입'; document.getElementById('savePostpaidCustomerBtn').click()"); pg.wait_for_timeout(250)
    r = pg.evaluate("(()=>{ const c = DB.customers.find(x=>/TIME POSTPAID/i.test(x.name)); const s = c && activeSubscriptionFor(c.id); return s && {type:s.type, time:saleTimeOf(s)}; })()")
    check("a new postpaid customer saves the time too", r and r["type"] == "postpaid" and r["time"], r)
    # correcting it in Edit
    pg.evaluate(f"closeAllModals(); openOrderModal(getService('{rc}'))"); pg.wait_for_timeout(100)
    shown = pg.evaluate("document.getElementById('o_saleTime').value")
    pg.fill("#o_saleTime", "09:05"); pg.evaluate("saveOrderFromForm()"); pg.wait_for_timeout(200)
    r = pg.evaluate(f"saleTimeOf(getService('{rc}'))")
    check("Edit shows the time and a typed time is saved", shown and r == "09:05", [shown, r])
    # Closing: time in 'Who today'; a plan without a time shows a dash
    pg.evaluate("closeAllModals(); DB.services.push({id:'tmx', customerId:'c1', type:'prepaid', isActive:false, plan:'60일', activationDate:todayISO(), durationDays:60, expiryDate:addDaysISO(todayISO(),60), price:1000, sellingPrice:1000, paymentMethod:'cash'})")
    r = pg.evaluate("(()=>{ const d = document.createElement('div'); d.innerHTML = dcWhoListHtml(todayISO()); const row = n=> [...d.querySelectorAll('.dc-wr')].find(x=>x.querySelector('.nm b').textContent===n)?.querySelector('.tm').textContent; return [row('TIME PREPAID'), row('TEST CUSTOMER 1')]; })()")
    check("Closing lists the time of each sale, a dash when none was saved", r == ["09:05", "—"], r)
    pg.evaluate("DB.services = DB.services.filter(s=>s.id!=='tmx')")
    # date moved to another day: the time is no longer claimed for that day
    pg.evaluate(f"openOrderModal(getService('{rc}'))"); pg.wait_for_timeout(100)
    pg.evaluate("(()=>{ const e = document.getElementById('o_activationDate'); e.value = addDaysISO(todayISO(),-2); e.dispatchEvent(new Event('input',{bubbles:true})); })()")
    blank = pg.evaluate("document.getElementById('o_saleTime').value"); pg.evaluate("saveOrderFromForm()"); pg.wait_for_timeout(200)
    r = pg.evaluate(f"[saleTimeOf(getService('{rc}')), saleEnteredText(getService('{rc}'))]")
    check("moved to an earlier day: no time claimed for that day, shown as 'Entered <day> <time>'", blank == "" and r[0] == "" and r[1].startswith("Entered") and r[1].endswith("09:05"), [blank, r])
    imp = pg.evaluate("(()=>{ const s = setActiveSubscription('c2', {type:'prepaid', activationDate:todayISO(), durationDays:30, _at:''}, 'new'); return ['at:'+s.id in DB.reminderState, '_at' in s]; })()")
    check("a plan from an Excel import gets no made-up time", imp == [False, False], imp)
    pg.evaluate("saveDB(DB)"); pg.wait_for_timeout(1500)
    ctx2, pg2, errs2 = open_app(b, seed, server=True)
    r = pg2.evaluate(f"DB.reminderState['at:{rc}']||''")
    check("the time reaches the server and another computer", r.endswith("T09:05"), r)
    check("no script errors with the sale time", not errs and not errs2, (errs + errs2)[:3])
    ctx2.close(); ctx.close()

    print("Plans page: add / edit / hide postpaid plans")
    ctx, pg, errs = open_app(b, seed)
    pg.evaluate("goTo('plans')"); pg.wait_for_timeout(200)
    base = pg.evaluate("document.querySelectorAll('#plansPageBody .pl-row:not(.pl-head)').length")
    pg.click("#plAdd"); pg.wait_for_timeout(100)
    pg.fill("#plName", "5g easy l"); pg.fill("#plFee", "12000"); pg.click("#plSave"); pg.wait_for_timeout(100)
    dup = pg.evaluate("document.getElementById('plErr').textContent")
    pg.fill("#plName", "5G EASY S"); pg.select_option("#plCompany", "청춘"); pg.select_option("#plPartner", "SK"); pg.select_option("#plCarrier", "SKT"); pg.select_option("#plContract", "365")
    pg.click("#plSave"); pg.wait_for_timeout(200)
    added = pg.evaluate("""()=>{ const el = document.createElement('div'); el.id='tmpPlanTiles'; el.className='tile-radio-group'; document.body.appendChild(el);
        renderPostpaidPlanTiles('tmpPlanTiles',''); const t = [...el.querySelectorAll('.tile-radio')].map(x=>x.textContent); el.remove();
        return {rows: document.querySelectorAll('#plansPageBody .pl-row:not(.pl-head)').length, tile: t.find(x=>x.startsWith('5G EASY S'))||'', defaults: POSTPAID_PLAN_DEFAULTS['5G EASY S']}; }""")
    check("Plans page lists the built-in plans; adding '5G EASY S ₩12,000' works (a duplicate name is refused)", base == 10 and "already" in dup and added["rows"] == 11 and added["tile"] == "5G EASY S · ₩12,000", [base, dup, added])
    check("the new plan fills Company / Partner / Carrier / contract when picked", added["defaults"] == {"company":"청춘","partnerCompany":"SK","svcCarrierType":"SKT","contractLength":"365"}, added["defaults"])
    # a customer on the new plan shows its price; hiding keeps that, but removes it from the choices
    pg.evaluate("""()=>{ DB.customers.push({id:'plc', name:'PLAN USER', phone:'010-9090-8080'}); DB.services.push({id:'plcs', customerId:'plc', type:'postpaid', isActive:true, plan:'5G EASY S', activationDate:todayISO(), durationDays:365, expiryDate:addDaysISO(todayISO(),365)}); saveDB(DB); renderPlansPage(); }""")
    pg.click("[data-pl-hide='5G EASY S']"); pg.wait_for_timeout(100)
    hid = pg.evaluate("""()=>{ const el = document.createElement('div'); el.id='tmpPlanTiles'; el.className='tile-radio-group'; document.body.appendChild(el);
        renderPostpaidPlanTiles('tmpPlanTiles',''); const inTiles = [...el.querySelectorAll('.tile-radio')].some(x=>x.textContent.startsWith('5G EASY S')); el.remove();
        const d = document.createElement('div'); d.innerHTML = profileActivePlanHtml(getService('plcs'), getCustomer('plc'));
        return {inTiles, tile: (d.querySelector('.pf-tile span')||{}).textContent, delBtn: !!document.querySelector("[data-pl-del='5G EASY S']"), count: (document.querySelector('.pl-row.hidden-plan .pl-count')||{}).textContent}; }""")
    check("hiding a plan removes it from the choices; its customer still shows '5G EASY S · ₩12,000'; in use = no Delete", (not hid["inTiles"]) and hid["tile"] == "5G EASY S · ₩12,000" and not hid["delBtn"] and hid["count"] == "1", hid)
    # change a built-in plan's price; persists after reload
    pg.click("[data-pl-edit='PLAN A']"); pg.wait_for_timeout(100)
    locked = not pg.evaluate("document.getElementById('plName').disabled")  # names can be edited now
    pg.fill("#plFee", "14900"); pg.click("#plSave"); pg.wait_for_timeout(150)
    # rename a plan customers are on: their records follow (current and past)
    pg.evaluate("DB.services.push({id:'plold', customerId:'plc', type:'postpaid', isActive:false, plan:'5G EASY S', activationDate:addDaysISO(todayISO(),-400), durationDays:365, expiryDate:addDaysISO(todayISO(),-35)}); saveDB(DB); renderPlansPage();")
    pg.click("[data-pl-edit='5G EASY S']"); pg.wait_for_timeout(100)
    hint = pg.evaluate("document.querySelector('#planOverlay .pl-hint').textContent")
    pg.fill("#plName", "5G EASY SLIM"); pg.click("#plSave"); pg.wait_for_timeout(200)
    rn = pg.evaluate("({cur:getService('plcs').plan, old:getService('plold').plan, inList: allPostpaidPlans().some(p=>p.name==='5G EASY SLIM'), oldGone: !allPostpaidPlans().some(p=>p.name==='5G EASY S'), hidden: allPostpaidPlans().find(p=>p.name==='5G EASY SLIM').hidden})")
    pg.click("[data-pl-edit='5G EASY M']"); pg.wait_for_timeout(100)
    pg.fill("#plName", "5G EASY MINI"); pg.click("#plSave"); pg.wait_for_timeout(200)
    bi = pg.evaluate("({names: allPostpaidPlans().map(p=>p.name), fee: allPostpaidPlans().find(p=>p.name==='5G EASY MINI').fee, d: POSTPAID_PLAN_DEFAULTS['5G EASY MINI']})")
    check("renaming a plan renames every customer record on it (asks first); a built-in plan can be renamed too", "2 customer records" in hint and rn == {"cur":"5G EASY SLIM","old":"5G EASY SLIM","inList":True,"oldGone":True,"hidden":True} and "5G EASY MINI" in bi["names"] and "5G EASY M" not in bi["names"] and bi["fee"] == 16700 and bi["d"]["partnerCompany"] == "SK", [hint, rn, bi])
    pg.reload(); pg.wait_for_timeout(800)
    after = pg.evaluate("""()=>{ applyPlanConfig(); return {a: (POSTPAID_PLAN_OPTIONS.find(p=>p.name==='PLAN A')||{}).fee, s_hidden: !POSTPAID_PLAN_OPTIONS.some(p=>p.name==='5G EASY SLIM'), mini: POSTPAID_PLAN_OPTIONS.some(p=>p.name==='5G EASY MINI'), all: allPostpaidPlans().length}; }""")
    check("a built-in plan's price can change, and every change stays after a reload", locked and after == {"a":14900, "s_hidden":True, "mini":True, "all":11}, [locked, after])
    # prepaid tab: change a price, add a length, change Recharge, hide one — the forms follow
    pg.evaluate("goTo('plans')"); pg.wait_for_timeout(150)
    pg.click("[data-pl-tab='prepaid']"); pg.wait_for_timeout(150)
    pg.click("[data-pp-edit='30']"); pg.wait_for_timeout(100)
    d30 = pg.evaluate("document.getElementById('ppDays').disabled")
    pg.fill("#ppPrice", "32000"); pg.click("#ppSave"); pg.wait_for_timeout(150)
    pg.click("#ppAdd"); pg.wait_for_timeout(100); pg.fill("#ppDays", "30"); pg.fill("#ppPrice", "1"); pg.click("#ppSave"); pg.wait_for_timeout(100)
    dup = pg.evaluate("document.getElementById('ppErr').textContent")
    pg.fill("#ppDays", "180"); pg.fill("#ppPrice", "99000"); pg.click("#ppSave"); pg.wait_for_timeout(150)
    pg.click("[data-pp-edit='recharge']"); pg.wait_for_timeout(100); pg.fill("#ppPrice", "35000"); pg.click("#ppSave"); pg.wait_for_timeout(150)
    pg.click("[data-pp-hide='15']"); pg.wait_for_timeout(150)
    no90hide = pg.evaluate("!document.querySelector(\"[data-pp-hide='90']\")")
    pp = pg.evaluate("""()=>{ const r = {};
      renderPrepaidPlanTiles('90');
      r.tiles = [...document.querySelectorAll('#p3_prepaidPlan_group .tile-radio')].map(x=> x.textContent);
      document.getElementById('p3_prepaidPlan_group').dataset.selected = '30'; updatePrepaidPriceFromPlan(); r.p30 = document.getElementById('p3_price').value;
      const c = DB.customers.find(c=> c.subType!=='postpaid' && activeSubscriptionFor(c.id)); openPrepaidAssignModal(c.id,'recharge');
      r.rc = document.getElementById('pa_price').value; closeAllModals();
      r.saved = JSON.parse(DB.reminderState['cfg:prepaidPlans']); return r; }""")
    check("Plans page has a Prepaid tab: change prices (and Recharge), add a new length, hide one; the forms use them", d30 and "already" in dup and no90hide and pp["tiles"] == ["30 Days · ₩32,000","60 Days · ₩40,000","90 Days · ₩55,000","180 Days · ₩99,000"] and pp["p30"] == "32000" and pp["rc"] == "35000" and pp["saved"]["recharge"] == 35000, [d30, dup, no90hide, pp])
    pg.evaluate("delete DB.reminderState['cfg:prepaidPlans']; saveDB(DB); applyPrepaidPlanConfig(); plansTab='postpaid'; renderPlansPage();"); pg.wait_for_timeout(100)
    # a plan you added that nobody used can be deleted
    pg.evaluate("goTo('plans')"); pg.wait_for_timeout(100)
    pg.click("#plAdd"); pg.fill("#plName", "TEST DELETE"); pg.fill("#plFee", "9900"); pg.click("#plSave"); pg.wait_for_timeout(150)
    pg.once("dialog", lambda dlg: dlg.accept()) if False else None
    pg.click("[data-pl-del='TEST DELETE']"); pg.wait_for_timeout(150)
    gone = pg.evaluate("!allPostpaidPlans().some(p=>p.name==='TEST DELETE')")
    check("a plan you added that no customer used can be deleted", gone, gone)
    check("no script errors on the Plans page", not errs, errs[:3])
    ctx.close()

    print("Dates in Korea time (no day lost to UTC)")
    ctx, pg, errs = open_app(b, seed)
    r = pg.evaluate("""()=>{
        const pad=n=>String(n).padStart(2,'0'), now=new Date();
        const ago19 = days=>{ const d=new Date(now.getFullYear()-19, now.getMonth(), now.getDate()+days); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); };
        const soon = {id:'tmp_u19', name:'TMP', dob: ago19(10)};
        DB.customers.push(soon); const e = eligPostpaidConversion(soon); DB.customers.pop();
        return {b1: birthdayAtAgeISO('2008-01-15',19), b2: birthdayAtAgeISO('2008-02-29',19),
                t1: parseFlexibleDate('Dec 5, 2026'), t2: parseFlexibleDate(new Date(2026,11,5)), t3: parseFlexibleDate('2026/12/5'),
                ageToday: calcAge(ago19(0)), ageTomorrow: calcAge(ago19(1)), soonDays: e.days, soonStatus: e.status};
    }""")
    check("19th birthday is the real date (2008-01-15 -> 2027-01-15)", r["b1"] == "2027-01-15", r)
    check("29 Feb birthday -> 1 Mar in a non-leap year", r["b2"] == "2027-03-01", r)
    check("text date 'Dec 5, 2026' imports as 2026-12-05", r["t1"] == "2026-12-05" and r["t2"] == "2026-12-05" and r["t3"] == "2026-12-05", r)
    check("turns 19 today = 19; tomorrow = still 18", r["ageToday"] == 19 and r["ageTomorrow"] == 18, r)
    check("'turns 19 in 10 days' really says 10 days", r["soonDays"] == 10 and r["soonStatus"] == "soon", r)
    pg.evaluate("goTo('sheet')"); pg.wait_for_timeout(200)
    pg.evaluate("showRemoteUpdatePill()")
    shown = pg.evaluate("getComputedStyle(document.getElementById('remoteUpdatePill')).display!=='none'")
    pg.click("#remoteUpdatePill"); pg.wait_for_timeout(200)
    gone = pg.evaluate("document.getElementById('remoteUpdatePill').style.display==='none' && document.querySelectorAll('#sheetTable tbody tr').length>0")
    check("Sheet View shows 'Updated on another computer' and Refresh redraws it", shown and gone, [shown, gone])
    pg.evaluate("showRemoteUpdatePill(); toast('Information change done'); document.getElementById('printOverlay').innerHTML='<div class=print-page>FORM</div>'")
    pg.emulate_media(media="print")
    vis = pg.evaluate("""()=>[...document.body.children].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.id||e.className)""")
    pg.emulate_media(media="screen")
    check("printing shows only the form (no toast / refresh button on the paper)", vis == ["printOverlay"], vis)
    check("no script errors in the date checks", not errs, errs[:3])
    ctx.close()

def main():
    srv, mock = start_servers()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
            try: run(b)
            except Exception:
                traceback.print_exc(); RESULTS.append(("test run crashed", False, ""))
            b.close()
    finally:
        mock.terminate(); srv.shutdown()
    failed = [r for r in RESULTS if not r[1]]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
