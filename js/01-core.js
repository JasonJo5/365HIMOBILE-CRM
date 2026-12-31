/* 365Himobile CRM - js/01-core.js: Error box, languages, data model, payments, saving and server sync.
   Part of the CRM's scripts; index.html loads js/01 ... js/10 in order (they share one global scope). */
/* =========================================================
   365Himobile CRM — vanilla JS application, split into js/01 … js/10 (was one script.js)
   Data persisted to localStorage. Bilingual ZH / EN.
   ========================================================= */

// Surfaces any unexpected JavaScript error directly on screen — a modal that silently
// fails to open (an error partway through, after something else already closed) otherwise
// leaves no clue behind for someone who can't easily check the browser console themselves.
// This makes that error visible and reportable without needing dev tools at all.
window.addEventListener('error', e=>{
  const msg = `Error: ${e.message}\nFile: ${(e.filename||'').split('/').pop()}\nLine: ${e.lineno}`;
  console.error('Uncaught error:', e.error);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;bottom:16px;left:16px;right:16px;max-width:520px;margin:0 auto;background:#2A0E0E;color:#FFD9D9;padding:14px 16px;border-radius:10px;font:12px/1.5 monospace;white-space:pre-wrap;z-index:99999;box-shadow:0 8px 24px rgba(0,0,0,.3);';
  box.textContent = msg + '\n\n(Tap to dismiss — please screenshot this first)';
  box.addEventListener('click', ()=> box.remove());
  document.body.appendChild(box);
});

/* The built-in Preeti form image now lives in its own file (preeti-template.jpg, ~290 KB)
   instead of being embedded here as ~395 KB of base64 text that every computer downloaded
   on every load. It's only needed the first time the built-in template is created (fresh
   browser / fresh install) — every existing setup already has it saved with its data. */
const PREETI_TEMPLATE_IMAGE_URL = 'preeti-template.jpg?v=1';


const DB_KEY = 'himobile_crm_v1';
// declared early (before loadDB/saveDB run) since saveDB() can be called immediately during
// the very first load (seeding fresh data) — these must exist before that happens
const SERVER_URL_KEY = 'himobile_server_url';
const SYNC_ENABLED_KEY = 'himobile_sync_enabled';
const LAST_SYNC_KEY = 'himobile_last_sync';
const API_KEY_STORAGE_KEY = 'himobile_api_key';
const UNLOCKED_KEY = 'himobile_unlocked'; // persists "stay unlocked" across refreshes until Log out
// The store's real server address, baked in as the default so a brand-new browser (a laptop
// opening the GitHub Pages link for the first time, on the store's WiFi) starts syncing
// immediately with zero setup. Overridable (or turn-off-able) via Import/Export settings.
let syncTimer = null; // debounce handle for scheduleServerSync() — declared early for the same reason as above
let pushPending = false; // a push is scheduled (timer running) but hasn't been sent yet
let pushInFlight = false; // a push request is actually in progress right now
const LANG_KEY = 'himobile_crm_lang';

/* ---------------- i18n ---------------- */
const I18N = {
  zh: {
    'sidebar.sub':'客户管理系统 · 고객 관리','sidebar.store':'韩国手机店','sidebar.staffSub':'点击切换办理人',
    'nav.dashboard':'工作台','nav.customers':'客户档案','nav.sheet':'表格视图','nav.ai':'AI 商业洞察','nav.reminders':'到期跟进','nav.orders':'业务订单','nav.reports':'报表分析','nav.templates':'打印模板','nav.io':'导入导出','nav.daily':'每日结算',
    'sub.sheet':'像表格一样直接编辑客户与套餐信息',
    'sheet.hint':'点击彩色标签可直接选择新值；点击文字/数字/日期可直接编辑，回车或点击其他地方即保存',
    'sub.dashboard':'门店运营总览','sub.customers':'客户资料与套餐管理','sub.ai':'找出适合转后付、需要续费、或适合升级合约的客户','sub.reminders':'到期、合同与信息变更提醒','sub.orders':'先付、后付、号码移动等业务记录','sub.reports':'营收、利润与客户结构报表','sub.templates':'运营商申请表自动填写与打印','sub.io':'Excel 导入与数据备份','sub.daily':'每天的收款、其他销售和垫付 — 自动加总',
    'btn.newCustomer':'新建客户','btn.exportExcel':'导出 Excel','btn.exportMonthExcel':'导出 Excel','btn.addFollowup':'＋ 添加跟进','btn.newOrder':'＋ 新增业务','btn.cancel':'取消','btn.saveCustomer':'保存客户','btn.saveOrder':'保存业务','btn.edit':'编辑资料','btn.addService':'＋ 新增业务','btn.confirmImport':'确认导入','btn.view':'查看','btn.complete':'完成','btn.followUpAgain':'再次跟进','btn.delete':'删除','btn.deleteCustomer':'删除客户','btn.saveTemplate':'保存模板','btn.print':'打印','btn.savePrint':'保存并打印申请表','btn.merge':'合并','btn.copyName':'复制姓名','btn.save':'保存','btn.requestIdChange':'信息变更','btn.markComplete':'标记已完成','btn.freezeSim':'暂停卡号','btn.unfreezeSim':'解除暂停',
    'freeze.modalTitle':'暂停卡号（Freeze SIM）','freeze.modalDesc':'暂停期间不计入合约期限，合约到期日将顺延相应天数。仅限后付卡，每个合约最多 60 天。','freeze.byDays':'按天数','freeze.byRange':'按日期范围','freeze.startDate':'开始日期','freeze.endDate':'结束日期','freeze.days':'暂停天数','freeze.frozen':'暂停中','freeze.colHeader':'暂停状态','freeze.clickToUnfreeze':'点击解除暂停',
    'btn.changeToPostpaid':'转为后付卡','btn.changePlan':'变更套餐','btn.cancelSubscription':'取消订阅','btn.startNewSubscription':'开通新订阅','btn.confirmChange':'确认变更','btn.confirmCancel':'确认取消订阅','btn.back':'返回','btn.undoCancel':'恢复订阅 Reactivate',
    'btn.recharge':'充值续约','btn.changeToPrepaid':'转为先付卡','btn.confirmRecharge':'确认充值',
    'dash.greeting':'早上好，店长','dash.followup.title':'今天要跟进','dash.followup.desc':'优先联系即将到期的客户','dash.viewall':'查看全部 →','dash.overview.title':'业务概览','dash.overview.desc':'本月开通类型','dash.recent.title':'最近新增客户','dash.recent.desc':'快速确认新开的号码与套餐','dash.customerlist':'客户列表 →','dash.nationality.title':'客户国籍分布','dash.referral.title':'客户来源分布','dash.paymentToday.title':'今日付款方式汇总（先付）','dash.paymentToday.desc':'今日各付款方式的客户数与收入合计',
    'dash.quickSearch':'快速搜索客户姓名、号码或证件号...','dash.noMatches':'没有找到匹配的客户','dash.dupeBanner':'发现 {groups} 组重复客户（共 {n} 位），建议检查并合并','dash.dupeBannerBtn':'立即查看','dash.renewals.title':'合约即将到期（30天内）','dash.renewals.desc':'后付卡合约即将到期，建议提前联系续约','dash.renewals.emptyTitle':'近期没有合约到期','dash.renewals.emptyDesc':'未来30天内没有后付卡合约到期','dash.winback.title':'流失客户 / 待挽回','dash.winback.desc':'已取消订阅、尚未重新开通的客户','dash.winback.emptyTitle':'暂无流失客户','dash.winback.emptyDesc':'所有曾经订阅过的客户目前都有有效订阅','dash.revenueTrend.title':'营收趋势（近6个月）','dash.cancelReasons.title':'取消原因分布','dash.noCancellations':'近6个月内没有取消记录',
    'stat.totalCustomers':'客户总数','stat.newThisMonth':'本月新开通','stat.followup7':'7天内需跟进','stat.revenueMonth':'本月实收','stat.fromRecords':'来自现有先付 / 后付记录','stat.vsLastMonth':'较上月','stat.includesExpiry':'包含到期与首月入账','stat.expiringSoon':'即将到期客户','stat.infoChangeNeeded':'需信息变更客户',
    'stat.activePrepaid':'当前先付卡客户','stat.activePostpaid':'当前后付卡客户','stat.activeBook':'目前有效订阅','stat.outstanding':'未收总额','stat.outstandingSub':'所有有效及近期订单','stat.renewalsSoon':'即将到期合约','stat.renewalsSub':'30天内到期（后付卡）','stat.newActivity':'较上月新增',
    'col.customer':'客户','col.number':'号码','col.service':'业务','col.carrier':'通信社','col.activated':'开通日期','col.status':'状态','col.contact':'联系方式','col.phoneNumber':'电话号码','col.nationality':'国籍','col.id':'证件','col.subType':'开通方式','col.currentNumber':'当前号码','col.recentActivity':'最近业务','col.rating':'评分','col.serviceType':'业务类型','col.plan':'套餐','col.amount':'金额','col.outstanding':'欠款','col.month':'月份','col.orders':'订单数','col.revenue':'营收','col.cost':'成本','col.profit':'利润','col.outstandingTotal':'未收合计','col.dupeReason':'重复原因','col.contractStatus':'合约状态',
    'dupe.reasonName':'姓名相同','dupe.reasonPhone':'电话相同',
    'col.expectedProfit':'预期利润','col.actualProfit':'实际利润（已核对）','col.variance':'差异','col.discountGiven':'折扣总额','col.netExpected':'净预期利润',
    'custtab.all':'全部客户','custtab.prepaid':'先付卡客户','custtab.postpaid':'后付卡客户','custtab.inactive':'已停用客户','custtab.dupes':'重复客户',
    'ph.search':'搜索姓名、号码、国籍或证件号',
    'filter.allNationalities':'全部国籍','filter.allRatings':'全部评分','filter.allTypes':'全部业务类型','filter.allStatus':'全部状态',
    'filter.allDurations':'开通时长：不限','filter.duration6':'已开通 6 个月以上','filter.duration8':'已开通 8 个月以上','filter.duration12':'已开通 1 年以上','col.activeFor':'开通时长',
    'filter.allTime':'添加时间：不限','filter.today':'今天新增','filter.last7':'最近7天','filter.thisMonth':'本月','filter.last30':'最近30天','col.dateAdded':'添加日期','filter.activationDateRange':'开通日期范围','filter.clearDates':'清除日期','filter.activationDateFrom':'开通日期起','filter.activationDateTo':'开通日期止',
    'sort.newest':'排序：最新优先','sort.oldest':'排序：最旧优先','sort.nameAsc':'姓名 A → Z','sort.nameDesc':'姓名 Z → A','sort.ratingHigh':'评分：高到低','sort.ratingLow':'评分：低到高',
    'modal.newCustomer':'新建客户','modal.editCustomer':'编辑客户','modal.customerProfile':'客户档案','modal.newOrder':'新增业务','modal.editOrder':'编辑业务','modal.importPreview':'导入预览','modal.changeToPostpaid':'转为后付卡','modal.changePlan':'变更套餐','modal.cancelSubscription':'取消订阅',
    'cs.autofillHint':'姓名 / 电话 / 国籍 / 职业 / 证件号码已根据现有客户资料自动填写，可直接修改','cs.idNumberArc':'证件号码 (ARC)',
    'modal.chooseType':'新建客户','modal.chooseTypeDesc':'先选择客户类型，两种表单的字段不同','modal.prepaidDesc':'固定3个月充值套餐','modal.postpaidDesc':'按月合约，可选运营商与套餐','modal.newPostpaidCustomer':'新建后付卡客户',
    'f.contactHandle':'联系账号 / ID','f.workType':'业务向','f.handlerName':'办理人','f.referralFriend':'介绍人（朋友姓名）','f.date':'日期',
    'f.profitSection':'公司价格与折扣','f.expectedProfit':'公司价格','f.actualProfit':'公司实际结算价','f.usimFee':'USIM 费用','f.discountPerMonth':'每月折扣','f.discountMonths':'折扣月数','f.netExpectedProfit':'预期收入','f.expectedIncome':'预期收入','f.actualIncome':'实际收入','f.discountTotal':'折扣总额','f.actualProfitHint':'「公司实际结算价」会在月底运营商结算后填写，用于计算实际收入并与预期收入核对 — 可在保存客户后于「表格视图」中随时补填。',
    'f.name':'客户姓名','f.phone':'联系电话','f.nationality':'国籍','f.nationalityPh':'例如：CHINA / VIETNAM','f.dob':'出生日期','f.kakao':'KakaoTalk ID','f.wechat':'微信 WeChat','f.idType':'证件类型','f.idNumber':'证件号码','f.idExpiry':'证件有效期至','f.occupation':'职业','f.workplace':'工作单位','f.years':'在韩年数','f.referral':'客户来源','f.carrierType':'通信网','f.planType':'业务类型','f.branchOffice':'接收处管理编码','f.subType':'开通方式','f.address':'地址','f.addressPh':'韩国地址（用于打印申请表）','f.rating':'客户评分','f.notes':'备注','f.notesPh':'职业、客户来源等',
    'opt.prepaid':'先付卡（3个月充值）','opt.postpaid':'后付卡','opt.prepaidShort':'先付卡','opt.postpaidShort':'后付卡','prepaid3m.hint':'先付卡按充值月数计算，选择3个月时会自动套用프리티电信申请表；1/2个月请另外选择对应模板','prepaid3m.editHint':'修改该客户当前套餐的完整信息（不会新增历史记录，仅更正当前记录）','postpaidEdit.hint':'编辑该客户当前后付套餐的完整信息','postpaid.hint':'后付卡为按月合约，保存时会用下方选择的模板生成申请表（请先在「打印模板」页面上传后付卡运营商表格）',
    'plantype.new':'신규가입 新申请','plantype.mnp':'번호이동 携号转网','plantype.transfer':'명의변경 过户/名义变更','plantype.extend':'기간연장 有效期延长','plantype.convert':'선불전환 转为先付',
    'f.customer':'客户','f.time':'时间','f.serviceInfo':'业务信息','f.serviceType':'业务类型','f.planDuration':'套餐期限（月）','f.contractLength':'合约期限','f.carrier':'通信社 / MVNO','f.plan':'套餐名称','f.number':'电话号码','f.simType':'SIM 类型','f.activationDate':'开通日期','f.durationDays':'合同时长（天）','f.expiryDate':'到期日期','f.status':'办理状态','f.feeInfo':'费用信息','f.monthlyFee':'月租费','f.discount':'折扣','f.firstMonthPayment':'首月费用','f.activationFee':'开通费','f.simFee':'SIM 卡费','f.paymentInfo':'收款与利润','f.sellingPrice':'销售价','f.cost':'成本','f.received':'已收金额','f.paymentMethod':'付款方式','f.commission':'返点 / 提成',
    'f.prepaidPlan':'充值套餐','f.price':'价格','f.discount':'折扣','f.cardTax':'税费（刷卡）','f.finalPrice':'最终价格','f.usimNumber':'USIM 일련번호',
    'f.company':'가입회사 Company','f.partnerCompany':'파트너사 Partner company','f.svcCarrierType':'통신사 Carrier type','f.usedDays':'已使用天数 Used days','f.contactMethod':'联系方式','f.planOptions':'套餐选项',
    'f.monthlyPayment':'客户每月缴费 Monthly payment','f.monthlyPaymentHint':'客户支付给运营商的金额 · 仅作记录，不计入本店收入','detail.planInfo':'套餐信息','detail.storeIncome':'本店收入','detail.planStarted':'开通日期','detail.planEnds':'到期日期',
    'opt.physical':'实体卡',
    'lang.zh':'中文','lang.en':'英文','lang.ko':'韩文',
    'idtype.ARC':'ARC','idtype.Passport':'护照',
    'type.prepaid':'先付卡','type.postpaid':'后付卡','type.porting':'号码移动','type.transfer':'过户 / 名义变更','type.topup':'充值 / 续费','type.cancel':'解约',
    'status.active':'正常','status.payment_pending':'待付款','status.docs_pending':'待补件','status.expiring_soon':'即将到期','status.expired':'已到期','status.over_contract':'已超合约期','status.cancelled':'已解约','status.completed':'已完成','status.waiting':'等待联系','status.superseded':'已变更（历史）',
    'pay.cash':'现金','pay.transfer':'银行转账','pay.card':'刷卡','pay.kakaopay':'KakaoPay','pay.other':'其他',
    'rem.title':'到期与跟进','rem.desc':'把有效期与合同自动转换为可执行的联系任务','rem.tab.all':'全部','rem.tab.today':'今日到期','rem.tab.week':'7天内','rem.tab.done':'已完成','rem.tab.infochange':'信息变更','rem.tab.expiring':'先付即将到期','rem.expiring.signedUpIn':'签约月份','rem.expiring.duration':'套餐时长','rem.status.all':'全部','rem.status.expired':'已过期','rem.status.expiringSoon':'即将到期','rem.status.active':'未到期','rem.tab.postpaidContract':'后付合约状态','rem.postpaidContract.desc':'合约期已过不代表服务有问题——客户可以选择更换套餐，也可以维持原套餐不变。','rem.status.overContract':'合约期已过','rem.status.contractEndingSoon':'合约即将期满','rem.status.inContract':'合约期内','rem.status.overContractNote':'客户现在可以自由更换套餐，但并非必须——继续使用原套餐也完全没问题。','rem.status.contractEndingSoonNote':'合约期即将结束，届时客户将可以自由选择是否更换套餐。','rem.idChange.pendingTitle':'待处理：信息变更（护照 → 外国人登记证）','rem.idChange.requestedOn':'申请日期','rem.idChange.handledBy':'经办人','rem.idChange.modalTitle':'信息变更（护照 → 外国人登记证）','rem.idChange.modalDesc':'用于记录客户将证件登记从护照改为外国人登记证（ARC），以便使用需要 ARC 的手机应用。','rem.idChange.pickCarrierTitle':'选择信息变更申请表（按通信社）','rem.idChange.pickCarrierDesc':'该客户的通信社有多份或未能自动匹配的信息变更申请表，请选择要打印的版本。','rem.idChange.saveAndPrint':'保存并打印申请表','rem.idChange.completedTitle':'信息变更（护照 → 外国人登记证）','rem.idChange.completedOn':'变更日期','rem.tab.idChange':'信息变更','toast.idChangeSaved':'已记录信息变更','toast.idChangeCompleted':'信息变更已完成，客户证件类型已更新为外国人登记证','toast.freezeSaved':'已保存暂停记录，合约到期日已顺延','toast.unfreezeSaved':'已解除暂停',
    'rem.type.expiry':'有效期到期','rem.type.contract_end':'合同到期','rem.type.payment':'首付款提醒','rem.type.renewal':'折扣到期提醒','rem.type.info_change':'信息变更提醒',
    'rem.dueIn':'天后到期','rem.overdue':'天前已到期','rem.today':'今日到期','rem.auto':'自动生成','rem.empty.title':'暂无提醒','rem.empty.desc':'当有客户即将到期或需要跟进时，会显示在这里',
    'orders.title':'业务订单','orders.desc':'记录先付、后付、号码移动、充值和名义变更','orders.showHistory':'显示已变更的历史记录',
    'rep.byCarrier':'按通信社的营收 / 收入','rep.byType':'按业务类型的营收 / 收入','rep.popularPlans':'热门套餐 Top 5','rep.rates':'续约率 / 回头客率','rep.monthly':'全部月份对账','rep.renewalRate':'续约率','rep.repeatRate':'回头客率','rep.totalOrders':'累计订单数','rep.avgProfit':'平均单笔收入',
    'rep.view.monthly':'月度报表','rep.view.daily':'每日报表','rep.view.closing':'日结','rep.monthlyComparison':'月度对比 — 先付 / 后付收入','rep.prepaidIncome':'先付总收入','rep.postpaidExpected':'后付预期收入','rep.postpaidActual':'后付实际收入','rep.accumulated':'累计总收入',
    'rep.daily.title':'每日报表','rep.daily.desc':'按日期查看先付 / 后付客户数与收入','rep.daily.recent':'近期每日记录','rep.daily.prepaidCustomers':'先付客户数','rep.daily.postpaidCustomers':'后付客户数',
    'col.prepaidCustomers':'先付客户数','col.postpaidCustomers':'后付客户数','col.prepaidIncome':'先付收入','col.postpaidExpected':'后付预期收入','col.postpaidActual':'后付实际收入','col.monthTotal':'合计','col.date':'日期','col.accumulated':'累计总收入',
    'rep.daily.prepaidListTitle':'先付客户明细（本日）','rep.daily.postpaidListTitle':'后付客户明细（本日）','rep.daily.paymentBreakdownTitle':'付款方式汇总（先付，本日）','rep.daily.paymentBreakdownDesc':'按付款方式统计当日先付客户数与收入合计','rep.daily.notSet':'未填写','rep.monthly.paymentBreakdownTitle':'付款方式汇总（先付）','rep.monthly.paymentBreakdownDesc':'按付款方式统计所选月份先付客户数与收入合计',
    'rep.selectMonth':'选择月份','rep.selectMonthDesc':'查看该月份的详细营收报告','rep.allTime':'全部时间','rep.transactions':'本月交易明细','rep.allTransactions':'全部交易明细','rep.profit':'收入','rep.totalExpected':'累计预期收入','rep.transactionCount':'笔交易记录','rep.nowPrepaid':'位客户目前为先付卡','rep.nowPostpaid':'位客户目前为后付卡',
    'stat.weekProfit':'本周收入','stat.monthExpected':'本月预期收入','stat.monthActual':'本月实际收入','stat.notReconciled':'尚未核对','stat.reconciledCount':'笔已核对','stat.pendingReminders':'待处理提醒',
    'io.import.title':'导入 Excel','io.import.desc':'支持导入现有的先付 / 后付客户记录（.xlsx / .csv）','io.import.drop':'拖拽文件到此处，或点击选择文件',
    'io.import.modeTitle':'导入方式','io.import.modeMerge':'与现有客户合并','io.import.modeMergeDesc':'保留现有客户档案，仅新增导入文件中不重复的客户','io.import.modeReplace':'清空现有客户，改用此文件的数据','io.import.modeReplaceDesc':'导入前会先自动导出当前客户数据备份（Excel），再清空并载入新文件','io.import.skipDupes':'自动跳过重复客户（按姓名或电话匹配）',
    'io.import.sheet':'选择表格 Sheet','io.import.sheets':'选择要导入的表格 Sheets to import（可多选，例如同时导入先付卡与后付卡）','io.import.headerRow':'标题行 Header row','io.import.subType':'这批客户属于','io.import.subTypeAuto':'自动判断（根据表格名称）','io.import.subTypePrepaid':'先付卡','io.import.subTypePostpaid':'后付卡',
    'io.export.title':'导出数据','io.export.desc':'导出全部客户与业务数据为一个 Excel 文件（先付/后付各一个分页），结构与「表格视图」完全一致','io.export.all':'导出全部数据',
    'io.yearExport.title':'按类型与年份导出','io.yearExport.desc':'按先付/后付与年份导出，格式为一个年份一个分页，月份之间用一行分隔 — 适合整理归档或未来导入数据库','io.yearExport.typeLabel':'业务类型','io.yearExport.yearLabel':'年份','io.yearExport.btn':'导出该年份数据',
    'io.format.title':'清空数据，重新开始','io.format.desc':'清空全部客户与业务记录，方便导入全新的数据。此操作无法撤销 — 建议先导出备份。','io.format.btn':'清空全部数据',
    'sync.title':'服务器同步（多台电脑共享数据）','sync.desc':'连接店内共享服务器后，本电脑与其他电脑可以使用同一份客户数据。未连接前，数据仅保存在本电脑。','sync.urlLabel':'服务器地址','sync.keyLabel':'密钥 API Key（在服务器 .env 文件中设置）','sync.test':'测试连接','sync.pushNow':'立即推送本机数据到服务器','sync.pullNow':'从服务器拉取最新数据','sync.enable':'启用自动同步（保存时自动推送，打开页面时自动拉取）',
    'lock.title':'365Himobile 客户管理系统','lock.desc':'请输入服务器地址与密钥以载入客户数据','lock.passwordLabel':'密钥 / 密码','lock.unlock':'解锁并载入数据','lock.skip':'跳过 — 仅在本机使用（空白，不含任何客户数据）','lock.logout':'退出登录 Log out',
    'io.issues.title':'数据完整性检查','io.issues.desc':'缺失联系方式、有效期、证件信息或付款信息的客户','io.issues.none':'没有发现数据问题，档案很完整','io.bulkClearPayment.title':'批量清空付款方式','io.bulkClearPayment.desc':'用于一次性清空某个月份所有客户的付款方式，方便之后逐一核实填写','io.bulkClearPayment.btn':'清空该月份付款方式','io.bulkClearPayment.byActivation':'按开通日期匹配','io.bulkClearPayment.byAdded':'按添加日期匹配',
    'issue.noContact':'缺少联系电话','issue.noIdExpiry':'缺少证件有效期','issue.noIdNumber':'缺少证件号码','issue.noActiveService':'没有任何业务记录','issue.unpaid':'存在未结清欠款',
    'toast.customerSaved':'客户已保存','toast.orderSaved':'业务已保存','toast.reminderDone':'已标记完成','toast.reminderFollowup':'已设为再次跟进','toast.imported':'导入完成','toast.exported':'已导出','toast.deleted':'已删除','toast.langChanged':'语言已切换为中文','toast.cancellationUndone':'客户已恢复为活跃状态',
    'age.years':'岁','years.suffix':'年',
    'detail.contract':'合同 / 有效期','detail.remaining':'剩余','detail.days':'天','detail.usedOf':'已使用 / 总时长','detail.noServices':'该客户暂无业务记录','detail.services':'业务与号码记录','detail.profile':'客户资料',
    'detail.activeSubscription':'当前订阅','detail.noActiveSubscription':'暂无有效订阅','detail.planHistory':'套餐历史记录','detail.noHistory':'暂无历史记录','detail.otherRecords':'其他业务记录（携号转网 / 过户 / 充值等）','detail.currentPlan':'当前套餐',
    'f.cancelReason':'取消原因',
    'reason.new':'新开通','reason.upgraded_to_postpaid':'升级为后付卡','reason.plan_change':'变更套餐','reason.cancelled':'客户不再续约','reason.switched_carrier':'转换其他通信社','reason.expired_natural':'自然到期','reason.other':'其他','reason.merged':'重复客户已合并','reason.recharge':'充值续约','reason.extension':'번호이동 携号转网','btn.numberPort':'번호이동 携号转网','reason.downgraded_to_prepaid':'转为先付卡',
    'ai.elig.noDob':'缺少出生日期，无法判断资格','ai.elig.ageOk':'已年满 {age} 岁，符合后付卡开通资格','ai.elig.turningAge':'{days} 天后年满19岁，即将符合资格','ai.elig.tooYoung':'目前 {age} 岁，未满19岁','ai.elig.alreadyPostpaid':'目前已是后付卡客户',
    'ai.elig.contractCompleted':'合约已到期 {days} 天，尚未处理','ai.elig.contractApproaching':'合约将在 {days} 天后到期','ai.elig.contractMid':'合约进行中，{days} 天后到期',
    'ai.elig.needsArc':'需持外国人登录证（ARC）才符合资格','ai.elig.missingIdNumber':'缺少证件号码，需核实','ai.elig.missingIdExpiry':'缺少证件有效期，需核实','ai.elig.idExpired':'证件已过期，需更新','ai.elig.idComplete':'证件信息完整有效',
    'ai.churn.noActive':'已 {days} 天没有有效订阅','ai.churn.expired':'订阅已到期尚未续约','ai.churn.overContract':'已超过合约期，尚未续约或更换套餐','ai.churn.expiringSoon':'订阅即将到期','ai.churn.outstanding':'账单有未收余额','ai.churn.stable':'订阅状态稳定',
    'ai.reason.postpaidReady':'先付卡客户，已符合转后付卡资格','ai.reason.noAction':'暂无需要处理的事项',
    'ai.action.postpaidConversion':'联系客户，推荐转为后付卡','ai.action.waitEligibility':'暂缓联系，待资格达成后再跟进','ai.action.planReview':'合约已到期，建议协助办理续约或更换套餐','ai.action.renewalFollowup':'合约即将到期，提前联系提醒续约','ai.action.idVerification':'联系客户补充或更新证件信息','ai.action.winback':'客户已流失，建议主动联系挽回','ai.action.none':'暂无建议操作',
    'ai.disclaimer':'优先级评分与商机建议由规则引擎与透明的加权评分计算得出，并非黑箱机器学习模型 — 每一项数字均可追溯到真实客户数据。',
    'ai.topActions.title':'今日建议优先处理','ai.topActions.desc':'点击每一类查看对应客户名单','ai.topActions.emptyTitle':'目前没有需要优先处理的事项','ai.topActions.emptyDesc':'所有客户目前都没有紧急商机或风险',
    'ai.stay.title':'按预计在韩时长的商机','ai.stay.desc':'点击每一类查看对应客户名单','ai.stay.category':'类别','ai.stay.count':'客户数','ai.stay.action':'建议操作','ai.stay.pageDesc':'找出适合转后付、需要续费、或适合升级合约的客户 — 点击任意卡片查看名单与明细',
    'ai.stay.readyForPostpaid':'可转后付','ai.stay.readyForPostpaidAction':'联系转后付事宜','ai.stay.readyForPostpaidDesc':'先付卡客户——已满19岁、持护照或外国人登记证（ARC）、预计在韩停留8个月以上的视为符合资格，即使目前套餐尚未用完也会列出（并显示当前套餐剩余天数）；未满19岁的也会列出，并显示距离19岁生日还有多少天','ai.stay.underage':'未满19岁','ai.stay.missing.summary':'位客户因资料不全，未能纳入上方统计','ai.stay.missing.both':'缺少证件类型与在韩年数','ai.stay.missing.idType':'证件类型非护照/ARC或未填写','ai.stay.missing.years':'缺少在韩年数','ai.stay.missing.dob':'缺少出生日期，无法判断年龄','btn.hide':'收起','btn.show':'展开',
    'ai.stay.prepaidRecharge':'先付续费','ai.stay.prepaidRechargeAction':'联系续费事宜','ai.stay.prepaidRechargeDesc':'1/2/3个月套餐即将到期，且仍有剩余在韩时间的先付客户',
    'ai.stay.postpaidUpgrade':'后付续约','ai.stay.postpaidUpgradeAction':'提供新合约','ai.stay.postpaidUpgradeDesc':'合约已到期，且预计还将在韩停留8个月以上的后付客户',
    'ai.stay.finishedNeedsRecharge':'仅可续费','ai.stay.finishedNeedsRechargeAction':'发送续费提醒短信','ai.stay.finishedNeedsRechargeDesc':'先付套餐已到期，但因未满19岁或在韩停留不足8个月而无法转后付的客户——建议发送短信提醒其续费','btn.openSms':'发送短信','btn.copySms':'复制短信文字','toast.smsCopied':'短信文字已复制',
    'ai.stay.noYearsNote':'（结果基于客户档案中的「在韩年数」字段，代表预计剩余停留时长；未填写该字段的客户不会出现在此处）',
    'ai.ask.title':'向 AI 商业分析师提问','ai.ask.desc':'用真实客户数据回答，并展示计算依据（点击下方问题试试看）','ai.ask.placeholder':'例如：本月有多少客户可以升级？','ai.ask.btn':'提问',
    'ai.opps.title':'客户商机列表','ai.opps.desc':'按优先级排序，点击客户可查看详细的 AI 洞察',
    'ai.filter.allPriority':'全部优先级','ai.filter.allTypes':'全部商机类型',
    'ai.priority.high':'高优先级','ai.priority.medium':'中优先级','ai.priority.low':'低优先级','ai.priority.none':'无需处理',
    'ai.opp.postpaid_conversion':'先付转后付','ai.opp.postpaid_conversion_soon':'即将符合资格','ai.opp.plan_review':'合约已到期','ai.opp.renewal_followup':'即将到期','ai.opp.id_verification':'证件待核实','ai.opp.winback':'流失待挽回',
    'ai.col.priority':'优先级','ai.col.score':'评分','ai.col.opportunity':'商机类型','ai.col.action':'建议操作','ai.col.currentRev':'目前营收','ai.col.uplift':'潜在增量',
    'ai.stat.currentRevenue':'目前每月营收','ai.stat.currentRevenueSub':'所有有效订阅','ai.stat.potentialRevenue':'潜在增量营收','ai.stat.potentialRevenueSub':'来自识别出的商机（估算值）','ai.stat.highPriority':'高优先级商机','ai.stat.highPrioritySub':'建议优先联系的客户数','ai.stat.atRiskRevenue':'风险营收','ai.stat.atRiskRevenueSub':'可能流失客户的月营收',
    'ai.topAction.postpaidNow':'位先付卡客户已符合转后付卡资格','ai.topAction.contractDone':'位后付卡客户合约已到期尚未处理','ai.topAction.renewalSoon':'位后付卡客户合约即将到期','ai.topAction.approachingAge':'位客户即将符合后付卡资格','ai.topAction.atRisk':'位客户存在流失风险','ai.topAction.idVerify':'位客户证件信息需要核实',
    'ai.q.potentialRevenue':'我们现有客户还有多少潜在营收？','ai.q.howManyUpgrade':'本月有多少客户可以升级？','ai.q.prepaidToPostpaid':'有多少先付卡客户可以转后付卡？','ai.q.contactToday':'今天应该联系哪些客户？','ai.q.bestPlan':'哪个套餐营收最高？','ai.q.atRisk':'有多少客户存在流失风险？','ai.q.forecast20pct':'如果20%符合资格客户升级，能增加多少营收？',
    'ai.insight.title':'AI 客户洞察',
    'toast.subscriptionCancelled':'订阅已取消',
    'confirm.delete':'确定要删除吗？此操作无法撤销。',
    'io.rows':'行','io.detected':'检测到',
    'tpl.title':'运营商纸质表格模板','tpl.desc':'上传通信社的申请表底图，标记字段位置，即可用新客户信息自动打印','tpl.upload':'上传新模板','tpl.editor.new':'新建模板','tpl.editor.edit':'编辑模板','tpl.name':'模板名称','tpl.carrier':'通信社','tpl.purpose':'用途','tpl.purpose.general':'一般（运营商申请表）','tpl.purpose.idChange':'信息变更申请表（第1页 + 第2页）','tpl.page2Label':'第2页图片','tpl.uploadHint':'点击或拖拽上传运营商表格图片（JPG / PNG，建议 A4 比例扫描件）','tpl.canvasHint':'点击图片任意位置添加字段，拖动字段调整位置','tpl.changeImage':'更换图片','tpl.fieldsList':'已添加字段','tpl.noFields':'点击左侧图片添加第一个字段',
    'tpl.section.general':'一般运营商申请表','tpl.section.generalDesc':'用于新客户开通、续约与变更套餐 — 会出现在「新建客户」等模板选择列表中','tpl.section.idChange':'信息变更申请表（护照 → 外国人登记证）','tpl.section.idChangeDesc':'每个通信社一个模板，第1页与第2页图片一起上传 — 仅用于「信息变更」打印，不会出现在新客户或一般打印的模板列表中',
    'print.preview':'打印预览','print.template':'选择模板','print.includeBg':'预览显示底图（打印在空白纸上勾选此项）','print.bgHint':'如果打印出来没有底图，请在浏览器打印对话框中开启「背景图形 / Background graphics」选项后再打印，否则底图不会被打印出来。',
    'prepaid3m.toggle':'同时开通「3个月先付卡」并打印申请表',
  },
  en: {
    'sidebar.sub':'Customer Management · CRM','sidebar.store':'Korea SIM Store','sidebar.staffSub':'Click to switch staff',
    'nav.dashboard':'Dashboard','nav.customers':'Customers','nav.sheet':'Sheet View','nav.ai':'AI Insights','nav.reminders':'Reminders','nav.orders':'Orders','nav.reports':'Reports','nav.templates':'Print Templates','nav.io':'Import / Export','nav.daily':'Daily closing',
    'sub.sheet':'Edit customer & plan info directly, like a spreadsheet',
    'sheet.hint':'Click a colored tag to pick a new value; click text/numbers/dates to edit directly — press Enter or click away to save',
    'sub.dashboard':'Store operations overview','sub.customers':'Customer profiles & plan management','sub.ai':'Find who\'s ready for postpaid, due for a recharge, or worth a contract upgrade','sub.reminders':'Expiry, contract & info-change reminders','sub.orders':'Prepaid, postpaid, porting and other service records','sub.reports':'Revenue, profit and customer breakdowns','sub.templates':'Auto-fill and print carrier application forms','sub.io':'Excel import and data backup','sub.daily':'The day\'s money, other sales and top-ups — added up for you',
    'btn.newCustomer':'New customer','btn.exportExcel':'Export Excel','btn.exportMonthExcel':'Export to Excel','btn.addFollowup':'＋ Add reminder','btn.newOrder':'＋ New order','btn.cancel':'Cancel','btn.saveCustomer':'Save customer','btn.saveOrder':'Save order','btn.edit':'Edit profile','btn.addService':'＋ Add service','btn.confirmImport':'Confirm import','btn.view':'View','btn.complete':'Complete','btn.followUpAgain':'Follow up again','btn.delete':'Delete','btn.deleteCustomer':'Delete customer','btn.saveTemplate':'Save template','btn.print':'Print','btn.savePrint':'Save & print application form','btn.merge':'Merge','btn.copyName':'Copy name','btn.save':'Save','btn.requestIdChange':'Information change','btn.markComplete':'Mark complete','btn.freezeSim':'Freeze SIM','btn.unfreezeSim':'Unfreeze SIM',
    'freeze.modalTitle':'Freeze SIM','freeze.modalDesc':'Frozen time doesn\'t count toward the contract — the end date pushes back by however many days are frozen. Postpaid only, max 60 days per contract.','freeze.byDays':'By days','freeze.byRange':'By date range','freeze.startDate':'Start date','freeze.endDate':'End date','freeze.days':'Days to freeze','freeze.frozen':'Frozen','freeze.colHeader':'Freeze status','freeze.clickToUnfreeze':'Click to unfreeze',
    'btn.changeToPostpaid':'Change to Postpaid','btn.changePlan':'Change Plan','btn.cancelSubscription':'Cancel Subscription','btn.startNewSubscription':'＋ Start New Subscription','btn.confirmChange':'Confirm Change','btn.confirmCancel':'Confirm Cancellation','btn.back':'Back','btn.undoCancel':'Reactivate',
    'btn.recharge':'Recharge','btn.changeToPrepaid':'Change to Prepaid','btn.confirmRecharge':'Confirm Recharge',
    'dash.greeting':'Good morning, Manager','dash.followup.title':"Today's follow-ups",'dash.followup.desc':'Reach out to customers expiring soon','dash.viewall':'View all →','dash.overview.title':'Service overview','dash.overview.desc':'Activations this month','dash.recent.title':'Recently added customers','dash.recent.desc':'Confirm newly activated numbers and plans','dash.customerlist':'Customer list →','dash.nationality.title':'Customers by nationality','dash.referral.title':'Customers by referral source','dash.paymentToday.title':"Today's payment method breakdown (prepaid)",'dash.paymentToday.desc':'Customer count and income total per payment method today',
    'dash.quickSearch':'Quick search by name, phone, or ID...','dash.noMatches':'No matching customers found','dash.dupeBanner':'Found {groups} duplicate groups ({n} customers total) — worth reviewing and merging','dash.dupeBannerBtn':'Review now','dash.renewals.title':'Contracts ending soon (30 days)','dash.renewals.desc':'Postpaid contracts nearing renewal — reach out ahead of time','dash.renewals.emptyTitle':'No contracts ending soon','dash.renewals.emptyDesc':'No postpaid contracts due for renewal in the next 30 days','dash.winback.title':'Cancelled / win-back opportunities','dash.winback.desc':'Customers who cancelled and haven\'t restarted','dash.winback.emptyTitle':'No lapsed customers','dash.winback.emptyDesc':'Everyone who ever subscribed currently has an active plan','dash.revenueTrend.title':'Revenue trend (last 6 months)','dash.cancelReasons.title':'Cancellation reasons','dash.noCancellations':'No cancellations in the last 6 months',
    'stat.totalCustomers':'Total customers','stat.newThisMonth':'New this month','stat.followup7':'Due within 7 days','stat.revenueMonth':'Revenue this month','stat.fromRecords':'From existing prepaid / postpaid records','stat.vsLastMonth':'vs last month','stat.includesExpiry':'Includes expiries & first-month payments','stat.expiringSoon':'Expiring soon','stat.infoChangeNeeded':'Need info change',
    'stat.activePrepaid':'Active prepaid','stat.activePostpaid':'Active postpaid','stat.activeBook':'Currently active','stat.outstanding':'Outstanding total','stat.outstandingSub':'Across active & recent orders','stat.renewalsSoon':'Contracts renewing soon','stat.renewalsSub':'Postpaid, due within 30 days','stat.newActivity':'New vs last month',
    'col.customer':'Customer','col.number':'Number','col.service':'Service','col.carrier':'Carrier','col.activated':'Activated','col.status':'Status','col.contact':'Contact','col.phoneNumber':'Phone number','col.nationality':'Nationality','col.id':'ID','col.subType':'Subscription','col.currentNumber':'Current number','col.recentActivity':'Recent activity','col.rating':'Rating','col.serviceType':'Service type','col.plan':'Plan','col.amount':'Amount','col.outstanding':'Outstanding','col.month':'Month','col.orders':'Orders','col.revenue':'Revenue','col.cost':'Cost','col.profit':'Profit','col.outstandingTotal':'Total outstanding','col.dupeReason':'Match reason','col.contractStatus':'Contract status',
    'dupe.reasonName':'Same name','dupe.reasonPhone':'Same phone',
    'col.expectedProfit':'Expected profit','col.actualProfit':'Actual profit (reconciled)','col.variance':'Variance','col.discountGiven':'Discount given','col.netExpected':'Net expected profit',
    'custtab.all':'All customers','custtab.prepaid':'Prepaid customers','custtab.postpaid':'Postpaid customers','custtab.inactive':'Inactive customers','custtab.dupes':'Duplicate customers',
    'ph.search':'Search name, number, nationality or ID',
    'filter.allNationalities':'All nationalities','filter.allRatings':'All ratings','filter.allTypes':'All service types','filter.allStatus':'All statuses',
    'filter.allDurations':'Active for: any length','filter.duration6':'Active 6+ months','filter.duration8':'Active 8+ months','filter.duration12':'Active 1+ year','col.activeFor':'Active for',
    'filter.allTime':'Added: any time','filter.today':'Added today','filter.last7':'Last 7 days','filter.thisMonth':'This month','filter.last30':'Last 30 days','col.dateAdded':'Date added','filter.activationDateRange':'Activation date range','filter.clearDates':'Clear dates','filter.activationDateFrom':'Activation date from','filter.activationDateTo':'Activation date to',
    'sort.newest':'Sort: Newest first','sort.oldest':'Sort: Oldest first','sort.nameAsc':'Name A → Z','sort.nameDesc':'Name Z → A','sort.ratingHigh':'Rating: High to low','sort.ratingLow':'Rating: Low to high',
    'modal.newCustomer':'New customer','modal.editCustomer':'Edit customer','modal.customerProfile':'Customer profile','modal.newOrder':'New order','modal.editOrder':'Edit order','modal.importPreview':'Import preview','modal.changeToPostpaid':'Change to Postpaid','modal.changePlan':'Change Plan','modal.cancelSubscription':'Cancel Subscription',
    'cs.autofillHint':'Name / phone / nationality / occupation / ID number are auto-filled from the existing customer record — edit directly if needed','cs.idNumberArc':'ID number (ARC)',
    'modal.chooseType':'New customer','modal.chooseTypeDesc':'Choose the customer type first — the two forms have different fields','modal.prepaidDesc':'Fixed 3-month recharge plan','modal.postpaidDesc':'Monthly contract, pick carrier & plan','modal.newPostpaidCustomer':'New postpaid customer',
    'f.contactHandle':'Contact account / ID','f.workType':'Work type','f.handlerName':'Handled by','f.referralFriend':'Referred by (friend\'s name)','f.date':'Date',
    'f.profitSection':'Company price & discount','f.expectedProfit':'Company price','f.actualProfit':'Real company price','f.usimFee':'USIM fee','f.discountPerMonth':'Discount / month','f.discountMonths':'Discount months','f.netExpectedProfit':'Expected income','f.expectedIncome':'Expected income','f.actualIncome':'Actual income','f.discountTotal':'Total discount','f.actualProfitHint':'"Real company price" gets filled in later once the carrier settles at month-end, used to calculate actual income and compare it against your estimate — you can fill it in anytime from Sheet View after saving.',
    'f.name':'Customer name','f.phone':'Phone number','f.nationality':'Nationality / Country','f.nationalityPh':'e.g. CHINA / VIETNAM','f.dob':'Date of birth','f.kakao':'KakaoTalk ID','f.wechat':'WeChat ID','f.idType':'ID type','f.idNumber':'ID number (ARC/Passport)','f.idExpiry':'ID expiry date','f.occupation':'Occupation','f.workplace':'Workplace','f.years':'Years in Korea','f.referral':'Referral source','f.carrierType':'Carrier network','f.planType':'Plan type','f.branchOffice':'Branch office code','f.subType':'Subscription type','f.address':'Address','f.addressPh':'Korean address (used for printing application forms)','f.rating':'Customer rating','f.notes':'Notes','f.notesPh':'Occupation, referral source, etc.',
    'opt.prepaid':'Prepaid (3-month recharge, fixed)','opt.postpaid':'Postpaid','opt.prepaidShort':'Prepaid','opt.postpaidShort':'Postpaid','prepaid3m.hint':'Prepaid is billed by recharge months — choosing 3 months auto-applies the Preeti Telecom form; 1/2-month plans use whichever other template you select','prepaid3m.editHint':'Editing this customer\'s current plan in full (this corrects the existing record — it does not add a new history entry)','postpaidEdit.hint':'Editing this customer\'s current postpaid plan in full','postpaid.hint':'Postpaid is a monthly contract — saving will generate the application form using the template selected below (upload your postpaid carrier form in Print Templates first)',
    'plantype.new':'신규가입 New sign-up','plantype.mnp':'번호이동 Number port (MNP)','plantype.transfer':'명의변경 Ownership/name change','plantype.extend':'기간연장 Period extension','plantype.convert':'선불전환 Convert to prepaid',
    'f.customer':'Customer','f.time':'Time','f.serviceInfo':'Service details','f.serviceType':'Service type','f.planDuration':'Plan duration (months)','f.contractLength':'Contract length','f.carrier':'Carrier / MVNO','f.plan':'Plan name','f.number':'Phone number','f.simType':'SIM type','f.activationDate':'Activation date','f.durationDays':'Contract length (days)','f.expiryDate':'Expiry date','f.status':'Status','f.feeInfo':'Fee details','f.monthlyFee':'Monthly fee','f.discount':'Discount','f.firstMonthPayment':'First month payment','f.activationFee':'Activation fee','f.simFee':'SIM card fee','f.paymentInfo':'Payment & profit','f.sellingPrice':'Selling price','f.cost':'Cost','f.received':'Amount received','f.paymentMethod':'Payment method','f.commission':'Commission / rebate',
    'f.prepaidPlan':'Plan','f.price':'Price','f.discount':'Discount','f.cardTax':'Tax (card)','f.finalPrice':'Final price','f.usimNumber':'USIM serial number',
    'f.company':'Company','f.partnerCompany':'Partner company','f.svcCarrierType':'Carrier type','f.usedDays':'Used days','f.contactMethod':'Contact method','f.planOptions':'Plan options',
    'f.monthlyPayment':'Monthly payment','f.monthlyPaymentHint':'What the customer pays the carrier · display only, not counted as store income','detail.planInfo':'Plan info','detail.storeIncome':'Store income','detail.planStarted':'Started','detail.planEnds':'Ends',
    'opt.physical':'Physical SIM',
    'lang.zh':'Chinese','lang.en':'English','lang.ko':'Korean',
    'idtype.ARC':'ARC','idtype.Passport':'Passport',
    'type.prepaid':'Prepaid SIM','type.postpaid':'Postpaid SIM','type.porting':'Number porting','type.transfer':'Ownership transfer','type.topup':'Top-up / renewal','type.cancel':'Cancellation',
    'status.active':'Active','status.payment_pending':'Payment pending','status.docs_pending':'Documents pending','status.expiring_soon':'Expiring soon','status.expired':'Expired','status.over_contract':'Over contract','status.cancelled':'Cancelled','status.completed':'Completed','status.waiting':'Awaiting contact','status.superseded':'Replaced (history)',
    'pay.cash':'Cash','pay.transfer':'Bank transfer','pay.card':'Card','pay.kakaopay':'KakaoPay','pay.other':'Other',
    'rem.title':'Reminder centre','rem.desc':'Turns expiry dates and contracts into actionable follow-up tasks','rem.tab.all':'All','rem.tab.today':'Due today','rem.tab.week':'Within 7 days','rem.tab.done':'Completed','rem.tab.infochange':'Info change','rem.tab.expiring':'Prepaid expiring','rem.expiring.signedUpIn':'Signed up in','rem.expiring.duration':'Plan duration','rem.status.all':'All','rem.status.expired':'Expired','rem.status.expiringSoon':'Expiring soon','rem.status.active':'Not expired','rem.tab.postpaidContract':'Postpaid contract status','rem.postpaidContract.desc':'Being over contract doesn\'t mean anything\'s wrong with the service — the customer is free to change plans if they want, but can just as easily keep the one they\'re on.','rem.status.overContract':'Over contract','rem.status.contractEndingSoon':'Contract ending soon','rem.status.inContract':'In contract','rem.status.overContractNote':'Free to change plans now, but doesn\'t have to — keeping the current plan is completely fine.','rem.status.contractEndingSoonNote':'Contract period ending soon — the customer will be free to change plans once it does.','rem.idChange.pendingTitle':'Pending: Information change (Passport → Resident Card)','rem.idChange.requestedOn':'Requested on','rem.idChange.handledBy':'Handled by','rem.idChange.modalTitle':'Information change (Passport → Resident Card)','rem.idChange.modalDesc':'Records that this customer\'s registered ID was switched from Passport to a Resident Card (ARC), so they can use apps that require one.','rem.idChange.pickCarrierTitle':'Pick the information change form (by carrier)','rem.idChange.pickCarrierDesc':'This customer\'s carrier has multiple forms on file, or couldn\'t be auto-matched — pick which version to print.','rem.idChange.saveAndPrint':'Save & print application form','rem.idChange.completedTitle':'Information change (Passport → Resident Card)','rem.idChange.completedOn':'Changed on','rem.tab.idChange':'Information changes','toast.idChangeSaved':'Information change saved','toast.idChangeCompleted':'Information change saved — customer\'s ID type updated to Resident Card','toast.freezeSaved':'Freeze saved — contract end date has been pushed back','toast.unfreezeSaved':'SIM unfrozen',
    'rem.type.expiry':'Expiry','rem.type.contract_end':'Contract end','rem.type.payment':'First payment','rem.type.renewal':'Discount ending','rem.type.info_change':'Information change',
    'rem.dueIn':'days left','rem.overdue':'days overdue','rem.today':'due today','rem.auto':'auto-generated','rem.empty.title':'No reminders','rem.empty.desc':'Reminders will appear here once customers are expiring or need follow-up',
    'orders.title':'Service orders','orders.desc':'Prepaid, postpaid, porting, top-up and ownership-transfer records','orders.showHistory':'Show replaced/history records',
    'rep.byCarrier':'Revenue / income by carrier','rep.byType':'Revenue / income by service type','rep.popularPlans':'Top 5 popular plans','rep.rates':'Renewal rate / repeat-customer rate','rep.monthly':'All months reconciliation','rep.renewalRate':'Renewal rate','rep.repeatRate':'Repeat-customer rate','rep.totalOrders':'Total orders','rep.avgProfit':'Avg. income / order',
    'rep.view.monthly':'Monthly','rep.view.daily':'Daily','rep.view.closing':'Closing','rep.monthlyComparison':'Month-to-month comparison — Prepaid / Postpaid income','rep.prepaidIncome':'Prepaid total income','rep.postpaidExpected':'Postpaid expected income','rep.postpaidActual':'Postpaid actual income','rep.accumulated':'Accumulated income',
    'rep.daily.title':'Daily Report','rep.daily.desc':'View prepaid / postpaid customer counts and income by date','rep.daily.recent':'Recent daily records','rep.daily.prepaidCustomers':'Prepaid customers','rep.daily.postpaidCustomers':'Postpaid customers',
    'col.prepaidCustomers':'Prepaid customers','col.postpaidCustomers':'Postpaid customers','col.prepaidIncome':'Prepaid income','col.postpaidExpected':'Postpaid expected','col.postpaidActual':'Postpaid actual','col.monthTotal':'Total','col.date':'Date','col.accumulated':'Accumulated total',
    'rep.daily.prepaidListTitle':'Prepaid customers (today)','rep.daily.postpaidListTitle':'Postpaid customers (today)','rep.daily.paymentBreakdownTitle':'Payment method breakdown (prepaid, today)','rep.daily.paymentBreakdownDesc':'Customer count and income total for each payment method used today','rep.daily.notSet':'Not set','rep.monthly.paymentBreakdownTitle':'Payment method breakdown (prepaid)','rep.monthly.paymentBreakdownDesc':'Customer count and income total for each payment method used in the selected month',
    'rep.selectMonth':'Select month','rep.selectMonthDesc':'View a detailed revenue report for that month','rep.allTime':'All time','rep.transactions':'Transactions this month','rep.allTransactions':'All transactions','rep.profit':'Income','rep.totalExpected':'Total expected income','rep.transactionCount':'transactions','rep.nowPrepaid':'now prepaid','rep.nowPostpaid':'now postpaid',
    'stat.weekProfit':'Income this week','stat.monthExpected':'Expected income this month','stat.monthActual':'Actual income this month','stat.notReconciled':'Not reconciled yet','stat.reconciledCount':'reconciled','stat.pendingReminders':'Pending reminders',
    'io.import.title':'Import Excel','io.import.desc':'Import existing prepaid / postpaid customer records (.xlsx / .csv)','io.import.drop':'Drag a file here, or click to choose',
    'io.import.modeTitle':'Import mode','io.import.modeMerge':'Merge with existing customers','io.import.modeMergeDesc':'Keeps existing customer records; only adds new customers that aren\'t already in the list','io.import.modeReplace':'Clear existing customers and use this file instead','io.import.modeReplaceDesc':'Automatically exports a backup of current customer data (Excel) first, then clears and loads the new file','io.import.skipDupes':'Automatically skip duplicate customers (matched by name or phone)',
    'io.import.sheet':'Sheet','io.import.sheets':'Sheets to import (select multiple — e.g. prepaid and postpaid together)','io.import.headerRow':'Header row','io.import.subType':'Customer type for this sheet','io.import.subTypeAuto':'Auto-detect from sheet name','io.import.subTypePrepaid':'Prepaid','io.import.subTypePostpaid':'Postpaid',
    'io.export.title':'Export data','io.export.desc':'Export all customer and business data as one Excel file (Prepaid and Postpaid on separate sheets) — matches Sheet View exactly','io.export.all':'Export all data',
    'io.yearExport.title':'Export by type & year','io.yearExport.desc':'Export by prepaid/postpaid and year, formatted as one sheet per year with months separated by a divider row — good for archiving or a future database import','io.yearExport.typeLabel':'Subscription type','io.yearExport.yearLabel':'Year','io.yearExport.btn':'Export this year',
    'io.format.title':'Clear data and start fresh','io.format.desc':'Clears all customers and service records so you can import a brand new file. This cannot be undone — exporting a backup first is recommended.','io.format.btn':'Delete all data',
    'sync.title':'Server sync (share data across computers)','sync.desc':'Once connected to your store\'s shared server, this computer and others can use the same customer data. Until connected, data stays on this computer only.','sync.urlLabel':'Server address','sync.keyLabel':'API Key (set in the server\'s .env file)','sync.test':'Test connection','sync.pushNow':'Push this computer\'s data to the server now','sync.pullNow':'Pull latest data from the server','sync.enable':'Enable automatic sync (push on save, pull on page load)',
    'lock.title':'365Himobile Customer Management','lock.desc':'Enter the server address and password to load customer data','lock.passwordLabel':'Password / Key','lock.unlock':'Unlock & Load Data','lock.skip':'Skip — use this computer only (blank, no customer data)','lock.logout':'Log out',
    'io.issues.title':'Data health check','io.issues.desc':'Customers missing contact info, expiry dates, ID details or payment info','io.issues.none':'No data issues found — records look complete','io.bulkClearPayment.title':'Bulk clear payment method','io.bulkClearPayment.desc':'Clears the payment method for every customer in a given month at once, so you can go back and fill each one in accurately','io.bulkClearPayment.btn':'Clear payment method for this month','io.bulkClearPayment.byActivation':'Match by activation date','io.bulkClearPayment.byAdded':'Match by date added',
    'issue.noContact':'Missing phone number','issue.noIdExpiry':'Missing ID expiry date','issue.noIdNumber':'Missing ID number','issue.noActiveService':'No service records','issue.unpaid':'Has outstanding balance',
    'toast.customerSaved':'Customer saved','toast.orderSaved':'Order saved','toast.reminderDone':'Marked as completed','toast.reminderFollowup':'Set to follow up again','toast.imported':'Import complete','toast.exported':'Exported','toast.deleted':'Deleted','toast.langChanged':'Language switched to English','toast.cancellationUndone':'Customer reactivated',
    'age.years':'yrs','years.suffix':'yrs',
    'detail.contract':'Contract / validity','detail.remaining':'Remaining','detail.days':'days','detail.usedOf':'Used / total length','detail.noServices':'No service records yet','detail.services':'Services & numbers','detail.profile':'Profile',
    'detail.activeSubscription':'Active Subscription','detail.noActiveSubscription':'No active subscription','detail.planHistory':'Plan History','detail.noHistory':'No history yet','detail.otherRecords':'Other records (porting / ownership transfer / top-ups etc.)','detail.currentPlan':'Current plan',
    'f.cancelReason':'Cancellation reason',
    'reason.new':'New subscription','reason.upgraded_to_postpaid':'Upgraded to postpaid','reason.plan_change':'Plan change','reason.cancelled':'Customer discontinued (not renewing)','reason.switched_carrier':'Switched carrier','reason.expired_natural':'Expired naturally','reason.other':'Other','reason.merged':'Merged duplicate record','reason.recharge':'Recharged','reason.extension':'번호이동 Number port','btn.numberPort':'번호이동 Number port','reason.downgraded_to_prepaid':'Changed to prepaid',
    'ai.elig.noDob':'Missing date of birth — can\'t determine eligibility','ai.elig.ageOk':'Already {age} years old — meets postpaid eligibility','ai.elig.turningAge':'Turns 19 in {days} days — approaching eligibility','ai.elig.tooYoung':'Currently {age} years old — under 19','ai.elig.alreadyPostpaid':'Already a postpaid customer',
    'ai.elig.contractCompleted':'Contract ended {days} days ago, not yet actioned','ai.elig.contractApproaching':'Contract ends in {days} days','ai.elig.contractMid':'Contract active, {days} days remaining',
    'ai.elig.needsArc':'Requires an Alien Registration Card (ARC) to be eligible','ai.elig.missingIdNumber':'Missing ID number — needs verification','ai.elig.missingIdExpiry':'Missing ID expiry date — needs verification','ai.elig.idExpired':'ID has expired — needs updating','ai.elig.idComplete':'ID information complete and valid',
    'ai.churn.noActive':'No active subscription for {days} days','ai.churn.expired':'Subscription expired and not renewed','ai.churn.overContract':'Past the contract term — hasn\'t renewed or changed plans yet','ai.churn.expiringSoon':'Subscription expiring soon','ai.churn.outstanding':'Unpaid balance on this account','ai.churn.stable':'Subscription is stable',
    'ai.reason.postpaidReady':'Prepaid customer who now meets postpaid eligibility','ai.reason.noAction':'No action needed right now',
    'ai.action.postpaidConversion':'Contact customer about postpaid conversion','ai.action.waitEligibility':'Hold off — follow up once eligible','ai.action.planReview':'Contract completed — help arrange renewal or plan change','ai.action.renewalFollowup':'Contract ending soon — send a renewal reminder','ai.action.idVerification':'Contact customer to update or complete ID info','ai.action.winback':'Customer has lapsed — worth a win-back outreach','ai.action.none':'No recommended action',
    'ai.disclaimer':'Priority scores and opportunities come from a rule engine and a transparent weighted formula — not a black-box ML model. Every number traces back to real customer data.',
    'ai.topActions.title':'Top actions today','ai.topActions.desc':'Click a category to see the matching customers','ai.topActions.emptyTitle':'Nothing urgent right now','ai.topActions.emptyDesc':'No customers currently have pressing opportunities or risks',
    'ai.stay.title':'Opportunities by expected time remaining in Korea','ai.stay.desc':'Click a category to see the matching customers','ai.stay.category':'Category','ai.stay.count':'Customers','ai.stay.action':'Suggested action','ai.stay.pageDesc':'Find customers ready to move to postpaid, due for a recharge, or worth offering a longer contract — click any card to see the list and details',
    'ai.stay.readyForPostpaid':'Ready for postpaid','ai.stay.readyForPostpaidAction':'Contact about postpaid','ai.stay.readyForPostpaidDesc':'Prepaid customers who are 19+, hold a Passport or Resident Card (ARC), and are staying 8+ more months — listed even if their current plan hasn\'t finished yet (shows days left on the current plan); under-19 customers are listed too, showing days until their 19th birthday','ai.stay.underage':'Under 19','ai.stay.missing.summary':'customers are missing data and aren\'t included in the counts above','ai.stay.missing.both':'Missing both ID type and Years in Korea','ai.stay.missing.idType':'ID type isn\'t Passport or ARC, or is blank','ai.stay.missing.years':'Missing Years in Korea','ai.stay.missing.dob':'Missing date of birth, so age can\'t be determined','btn.hide':'Hide','btn.show':'Show',
    'ai.stay.prepaidRecharge':'Prepaid recharge','ai.stay.prepaidRechargeAction':'Contact about recharge','ai.stay.prepaidRechargeDesc':'Prepaid customers on a 1/2/3-month plan ending soon who still have remaining stay time',
    'ai.stay.postpaidUpgrade':'Postpaid upgrade','ai.stay.postpaidUpgradeAction':'Offer new contract','ai.stay.postpaidUpgradeDesc':'Postpaid customers whose contract has ended, staying 8+ more months',
    'ai.stay.finishedNeedsRecharge':'Recharge only','ai.stay.finishedNeedsRechargeAction':'Send recharge reminder SMS','ai.stay.finishedNeedsRechargeDesc':'Prepaid customers whose plan has ended but can\'t move to postpaid yet (under 19, or staying under 8 more months) — send a text reminding them to recharge','btn.openSms':'Open SMS','btn.copySms':'Copy SMS text','toast.smsCopied':'SMS text copied',
    'ai.stay.noYearsNote':'(based on the "Years in Korea" field on each customer profile, read as expected remaining stay — customers with that field left blank won\'t appear here)',
    'ai.ask.title':'Ask the AI business analyst','ai.ask.desc':'Answered from real customer data, with the calculation shown (try a suggestion below)','ai.ask.placeholder':'e.g. How many customers can upgrade this month?','ai.ask.btn':'Ask',
    'ai.opps.title':'Customer opportunities','ai.opps.desc':'Sorted by priority — click a customer to see their full AI insight',
    'ai.filter.allPriority':'All priorities','ai.filter.allTypes':'All opportunity types',
    'ai.priority.high':'High priority','ai.priority.medium':'Medium priority','ai.priority.low':'Low priority','ai.priority.none':'No action needed',
    'ai.opp.postpaid_conversion':'Prepaid → Postpaid','ai.opp.postpaid_conversion_soon':'Approaching eligibility','ai.opp.plan_review':'Contract completed','ai.opp.renewal_followup':'Renewing soon','ai.opp.id_verification':'ID needs verification','ai.opp.winback':'Lapsed / win-back',
    'ai.col.priority':'Priority','ai.col.score':'Score','ai.col.opportunity':'Opportunity','ai.col.action':'Recommended action','ai.col.currentRev':'Current revenue','ai.col.uplift':'Potential uplift',
    'ai.stat.currentRevenue':'Current monthly revenue','ai.stat.currentRevenueSub':'Across all active subscriptions','ai.stat.potentialRevenue':'Potential additional revenue','ai.stat.potentialRevenueSub':'From identified opportunities (estimate)','ai.stat.highPriority':'High-priority opportunities','ai.stat.highPrioritySub':'Customers worth contacting first','ai.stat.atRiskRevenue':'Revenue at risk','ai.stat.atRiskRevenueSub':'Monthly revenue from at-risk customers',
    'ai.topAction.postpaidNow':'prepaid customers now eligible for postpaid conversion','ai.topAction.contractDone':'postpaid customers whose contract ended and hasn\'t been actioned','ai.topAction.renewalSoon':'postpaid customers with contracts ending soon','ai.topAction.approachingAge':'customers approaching postpaid eligibility','ai.topAction.atRisk':'customers at risk of churning','ai.topAction.idVerify':'customers whose ID info needs verification',
    'ai.q.potentialRevenue':'How much potential revenue do we have from existing customers?','ai.q.howManyUpgrade':'How many customers can upgrade this month?','ai.q.prepaidToPostpaid':'How many prepaid customers can move to postpaid?','ai.q.contactToday':'Which customers should we contact today?','ai.q.bestPlan':'Which plan generates the most revenue?','ai.q.atRisk':'How many customers are at risk of leaving?','ai.q.forecast20pct':'How much revenue could we gain if 20% of eligible customers upgraded?',
    'ai.insight.title':'AI Customer Insight',
    'toast.subscriptionCancelled':'Subscription cancelled',
    'confirm.delete':'Delete this record? This cannot be undone.',
    'io.rows':'rows','io.detected':'detected',
    'tpl.title':'Carrier paper form templates','tpl.desc':'Upload a scan of the carrier application form and mark field positions — new customer data will auto-fill and print onto it','tpl.upload':'Upload new template','tpl.editor.new':'New template','tpl.editor.edit':'Edit template','tpl.name':'Template name','tpl.carrier':'Carrier','tpl.purpose':'Use for','tpl.purpose.general':'General (carrier application form)','tpl.purpose.idChange':'Information change form (Page 1 + Page 2)','tpl.page2Label':'Page 2 image','tpl.uploadHint':'Click or drag to upload a scan of the carrier form (JPG / PNG, A4 aspect ratio recommended)','tpl.canvasHint':'Click anywhere on the image to add a field, drag fields to reposition','tpl.changeImage':'Change image','tpl.fieldsList':'Fields added','tpl.noFields':'Click the image on the left to add your first field',
    'tpl.section.general':'General carrier forms','tpl.section.generalDesc':'Used for new signups, renewals and plan changes — these appear in template pickers like "New customer"','tpl.section.idChange':'Information change forms (Passport → Resident Card)','tpl.section.idChangeDesc':'One template per carrier — upload both the Page 1 and Page 2 images together here. Used only for "Information change" printing — never shown in the new-customer or general-print template lists',
    'print.preview':'Print preview','print.template':'Select template','print.includeBg':'Show background in preview (tick this if printing onto blank paper)','print.bgHint':'If the background form doesn\'t appear on paper, enable "Background graphics" in your browser\'s print dialog before printing — otherwise the background image will not be printed.',
    'prepaid3m.toggle':'Also activate a "3-month prepaid" service and print the application form',
  }
};
/* 2026-11-11 reminder tabs: clearer names + new buckets */
Object.assign(I18N.en, {'btn.editRecord':'Edit'});
Object.assign(I18N.zh, {'btn.editRecord':'编辑'});
Object.assign(I18N.en, {'sort.u19':'Under 19 only (turning 19 first)', 'col.u19':'Age · turns 19', 'sort.unpaid':'Unpaid only (biggest first)'});
Object.assign(I18N.zh, {'sort.u19':'仅未满19岁（最快满19岁优先）', 'col.u19':'年龄 · 满19岁', 'sort.unpaid':'仅未收款（金额最大优先）'});
Object.assign(I18N.en, {'ph.custName':'e.g. KIM MINJUN', 'ph.nationality':'e.g. CHINA / VIETNAM', 'ph.dob6':'e.g. 040728', 'ph.idExpiry6':'e.g. 290101', 'f.idExpiry6':'ID expiry date (6 digits YYMMDD)'});
Object.assign(I18N.zh, {'ph.custName':'例如：KIM MINJUN', 'ph.nationality':'例如：CHINA / VIETNAM', 'ph.dob6':'例如：040728', 'ph.idExpiry6':'例如：290101', 'f.idExpiry6':'证件有效期至（6位数字 YYMMDD）'});
Object.assign(I18N.en, {
  'rem.tab.today':'Today', 'rem.tab.week':'This week', 'rem.tab.overdue':'Overdue', 'rem.tab.all':'All open',
  'rem.tab.old':'Old (30+ days late)', 'rem.tab.idChange':'ID change requests', 'rem.tab.infochange':'Passport → ARC',
  'rem.copyNumber':'Copy number', 'rem.profile':'Profile', 'rem.copied':'Number copied',
});
Object.assign(I18N.en, {'tpl.purpose.freeze':'Freeze SIM form', 'tpl.section.freeze':'Freeze SIM forms', 'tpl.section.freezeDesc':'Printed from Freeze SIM (Print form). The form whose Carrier matches the plan\'s partner company (KTM, KTSKY…) is picked first. Freeze fields: freeze dates, today\'s year / month / day, phone with dashes.'});
Object.assign(I18N.zh, {'tpl.purpose.freeze':'暂停 SIM 表格', 'tpl.section.freeze':'暂停 SIM 表格', 'tpl.section.freezeDesc':'在「暂停 SIM」里点「打印表格」时使用。通信社一栏与套餐合作公司（KTM、KTSKY…）相同的表格会自动选中。可用字段：暂停日期、今天的年/月/日、带横线的电话号码。'});
Object.assign(I18N.en, {'nav.plans':'Plans', 'sub.plans':'Postpaid and prepaid plans and prices — add, change or hide plans here'});
Object.assign(I18N.zh, {'nav.plans':'套餐', 'sub.plans':'后付卡和先付卡的套餐和价格 — 在这里添加、修改或隐藏套餐'});
Object.assign(I18N.en, {'nav.freeze':'Freeze SIM', 'sub.freeze':'Pause a postpaid SIM (max 60 days) — the contract end moves back by the frozen days'});
Object.assign(I18N.zh, {'nav.freeze':'暂停 SIM', 'sub.freeze':'暂停后付卡 SIM（最多 60 天）— 合约到期日按暂停天数顺延'});
Object.assign(I18N.zh, {
  'rem.tab.today':'今天', 'rem.tab.week':'本周', 'rem.tab.overdue':'已逾期', 'rem.tab.all':'全部待办',
  'rem.tab.old':'旧的（逾期30天以上）', 'rem.tab.idChange':'证件变更申请', 'rem.tab.infochange':'护照 → 外国人登录证',
  'rem.copyNumber':'复制号码', 'rem.profile':'客户资料', 'rem.copied':'号码已复制',
});
let LANG = localStorage.getItem(LANG_KEY) || 'zh';
function t(key){ return (I18N[LANG] && I18N[LANG][key]) || (I18N.zh[key]) || key; }

/* ---------------- data model ---------------- */
const NATIONALITIES = ['CHINA','VIETNAM','UZBEKISTAN','INDONESIA','THAILAND','PHILIPPINES','NEPAL','MONGOLIA','RUSSIA','KOREA','OTHER'];
/* postpaid-specific option sets, taken directly from the store's real Tencent Docs tracking sheet.
   Note: "svcCarrierType" (KT알뜰폰/SKT/etc) is deliberately a different field from the existing
   customer-level carrierType (SKT/KT only, used for the Preeti prepaid print form) — they serve
   different purposes and would collide if merged. */
const POSTPAID_CONTRACT_DAYS = [185, 245, 365];
const POSTPAID_COMPANIES = ['청춘','SK-SMS','모빙','Media'];
const POSTPAID_PARTNER_COMPANIES = ['LG','SK','KTM','KTSKY','LGM','SK7','MobingLG','MobingKT','MobingSK'];
const POSTPAID_CARRIER_TYPES = ['KT알뜰폰','LGU알뜰폰','SKT알뜰폰','KT','SKT','LGU'];
const POSTPAID_PLAN_OPTIONS = [
  {name:'PLAN A', fee:13900}, {name:'PLAN B', fee:17900}, {name:'PLAN C', fee:26400}, {name:'PLAN D', fee:34000},
  // 2026-11-10: added 5G EASY M; 5G PLAN A renamed 5G EASY L, 5G PLAN B renamed 5G EASY XL (same prices)
  {name:'5G EASY M', fee:16700}, {name:'5G EASY L', fee:22000}, {name:'5G EASY XL', fee:36250}, {name:'5G PLAN C', fee:30500},
  {name:'5G PLAN D', fee:34250}, {name:'5G PLAN E', fee:38750},
];
const CONTACT_METHODS = ['Wechat','Kakaotalk','INS','Phone','Other'];
/* postpaid "업무향" (work type) — from the store's real Tencent Docs single-select field */
const POSTPAID_WORK_TYPES = ['번호이동','신규가입','유심/이심변경','기타변경','일시정지','번호해지'];
/* prepaid-specific option sets */
const PREPAID_COMPANIES = ['스마텔SMS','프리티Free T','모빙Mobing','아시아Asia','벨류컨Vcnk','벨류컨SMT'];
const PAYMENT_METHODS = ['card','cash','alipay','wechat','bank transfer'];
const SIM_TYPES = ['physical','esim'];
const OCCUPATION_OPTIONS = ['Student','Worker','Professor','Other'];
/* real prepaid catalog tiers — a one-time payment, no recurring fees. 90 days is the store's
   "3-month recharge" plan and is the only one currently paired with the Preeti print template. */
const PREPAID_PLANS = [
  {days:15, price:20000, label:'Korea 15'},
  {days:30, price:30000, label:'Korea 30'},
  {days:60, price:40000, label:'Korea 60'},
  {days:90, price:55000, label:'Korea 90'},
];
// Recharge is deliberately just one option — an existing customer extending their line
// isn't shopping between plan tiers the way a new signup is, so there's no need to show
// the full catalog list. "Change to Prepaid" (a postpaid customer's first prepaid signup)
// still uses the full PREPAID_PLANS list above, since that's closer to a new signup.
const RECHARGE_PLAN = [{days:30, price:36000, label:'Recharge 30'}];
const STAFF_MEMBERS = ['Jason','Jihan','Himobile365'];
/* the store's active staff profile — persists across sessions, and is what the "Handled by"
   field on new customers defaults to (staff can still override it per-customer) */
const STAFF_PROFILE_KEY = 'himobile_active_staff';
function getActiveStaff(){
  const saved = localStorage.getItem(STAFF_PROFILE_KEY);
  return STAFF_MEMBERS.includes(saved) ? saved : 'Jason';
}
function setActiveStaff(name){
  localStorage.setItem(STAFF_PROFILE_KEY, name);
  renderStaffProfileFoot();
}
function renderStaffProfileFoot(){
  const name = getActiveStaff();
  document.getElementById('staffProfileName').textContent = name;
  document.getElementById('staffProfileBadge').textContent = name.charAt(0).toUpperCase();
}
document.getElementById('staffProfileFoot').addEventListener('click', e=>{
  e.stopPropagation();
  const pop = document.getElementById('cellPopover');
  const current = getActiveStaff();
  document.getElementById('cellPopoverTitle').textContent = LANG==='zh' ? '选择办理人' : 'Switch staff profile';
  document.getElementById('cellPopoverOptions').innerHTML = STAFF_MEMBERS.map(name=>{
    const c = sheetColorFor(STAFF_MEMBERS, name);
    const selected = name===current;
    return `<div class="cell-popover-opt ${selected?'selected':''}" style="background:${c.bg};color:${c.fg};" data-val="${escapeHtml(name)}"><span>${escapeHtml(name)}</span><span class="check">✓</span></div>`;
  }).join('');
  const rect = e.currentTarget.getBoundingClientRect();
  pop.style.left = Math.min(rect.left, window.innerWidth-270)+'px';
  pop.style.top = 'auto';
  pop.style.bottom = (window.innerHeight - rect.top + 8) + 'px';
  pop.style.display = 'block';
  pop.querySelectorAll('[data-val]').forEach(opt=>{
    opt.onclick = ()=>{ setActiveStaff(opt.dataset.val); closeCellPopover(); };
  });
});

/* ============================================================
   EDITABLE SHEET VIEW — a spreadsheet-style page where every field
   is directly editable: colored tag fields open a popover of options
   (matching the Notion/Feishu-style single-select UI), and free-text/
   number/date fields become an inline <input> on click.
   ============================================================ */
const SHEET_PILL_COLORS = [
  {bg:'#DCFCE7',fg:'#15803D'}, {bg:'#DBEAFE',fg:'#1D4ED8'}, {bg:'#FEE2E2',fg:'#B91C1C'},
  {bg:'#FEF3C7',fg:'#A16207'}, {bg:'#EDE9FE',fg:'#6D28D9'}, {bg:'#E5E7EB',fg:'#374151'},
  {bg:'#FCE7F3',fg:'#BE185D'}, {bg:'#CCFBF1',fg:'#0F766E'}, {bg:'#FFE4E6',fg:'#9F1239'},
  {bg:'#E0F2FE',fg:'#0369A1'},
];
function sheetColorFor(list, value){
  const idx = list.indexOf(value);
  return SHEET_PILL_COLORS[(idx>=0?idx:list.length) % SHEET_PILL_COLORS.length];
}
/* Builds the "X customers · ₩Y" per-payment-method breakdown HTML from a list of prepaid
   services — shared by Daily Report, Monthly Report, and the Dashboard widget so all three
   stay visually and numerically consistent rather than each having their own copy of this
   grouping logic. Postpaid isn't passed in here at all since it has no payment method
   concept the way prepaid does — every caller is expected to pre-filter to prepaid only.
   Blank/unset gets its own bucket rather than being silently dropped, since a customer with
   no payment method chosen yet is common and still needs to show up in the count. */
function paymentBreakdownHtml(prepaidServices, emptyMsg){
  const groups = {};
  prepaidServices.forEach(s=>{
    // a split payment counts in both of its methods, each with its own part
    payParts(s).forEach(p=>{
      const key = PAYMENT_METHODS.includes(p.m) ? p.m : '';
      groups[key] = groups[key] || {count:0, sum:0};
      groups[key].count++;
      groups[key].sum += p.split ? p.won : (Number(s.sellingPrice)||0);
    });
  });
  const rows = Object.entries(groups).sort((a,b)=> b[1].sum-a[1].sum);
  if(!rows.length) return `<div class="muted" style="padding:10px 4px;">${emptyMsg||(LANG==='zh'?'没有先付记录':'No prepaid signups')}</div>`;
  const grand = rows.reduce((a,[,v])=>a+v.sum,0) || 1;
  return rows.map(([method, v])=>{
    const label = method ? method : t('rep.daily.notSet');
    const c = method ? sheetColorFor(PAYMENT_METHODS, method) : {bg:'var(--gray-light)', fg:'var(--text-soft)'};
    return `<div class="pay-row">
      <div style="display:flex;align-items:center;gap:9px;min-width:0;">
        <span class="pill" style="background:${c.bg};color:${c.fg};">${escapeHtml(label)}</span>
        <span class="muted" style="font-size:12.5px;">${v.count} ${LANG==='zh'?'位':(v.count===1?'customer':'customers')}</span>
      </div>
      <div class="pay-share"><i style="width:${Math.round(v.sum/grand*100)}%;background:${c.fg}"></i></div>
      <span class="pay-pct">${Math.round(v.sum/grand*100)}%</span>
      <b>${fmtWon(v.sum)}</b>
    </div>`;
  }).join('');
}
/* Generic clickable "choose by tapping, not typing" option group — reused across the new
   postpaid customer form for every single-select field (work type, contract length, company,
   partner company, carrier type, ID type, contact method). Selection state lives on the
   container's data-selected attribute so callers don't need per-field JS state. */
function renderTileRadioGroup(containerId, options, currentVal){
  const el = document.getElementById(containerId);
  if(!el) return;
  delete el.dataset.auto; // see autoFillPostpaidFromPlan
  el.dataset.selected = currentVal || '';
  // payment method: a blank "Not paid yet" choice first — customers often haven't paid yet,
  // and the payment method must stay blank until they do
  const blank = /paymentMethod_group$/.test(containerId)
    ? `<div class="tile-radio tile-blank ${!currentVal?'selected':''}" data-val="">${LANG==='zh'?'未付款':'Not paid yet'}</div>` : '';
  el.innerHTML = blank + options.map(opt=>{
    const c = sheetColorFor(options, opt);
    const selected = opt===currentVal;
    return `<div class="tile-radio ${selected?'selected':''}" data-val="${escapeHtml(opt)}" style="background:${c.bg};color:${c.fg};">${escapeHtml(opt)}</div>`;
  }).join('')
    // prepaid forms only: pay with two methods (e.g. half cash, half card)
    + (/^(p3|pa)_paymentMethod_group$/.test(containerId) ? `<div class="tile-radio tile-split ${currentVal===SPLIT_VAL?'selected':''}" data-val="${SPLIT_VAL}">${LANG==='zh'?'分开付 (2种)':'Split (2)'}</div>` : '');
}
/* Same tile-radio pattern but for the prepaid catalog specifically — the visible label
   ("15 Days · ₩20,000") is friendlier than the stored value (just the day count). */
function renderPrepaidPlanTiles(currentVal, elId, plansList){
  const el = document.getElementById(elId||'p3_prepaidPlan_group');
  if(!el) return;
  el.dataset.selected = currentVal || '';
  applyPrepaidPlanConfig();
  let plans = plansList || PREPAID_PLANS.slice();
  // editing a customer on a hidden plan still shows their plan
  if(!plansList && currentVal && !plans.some(p=> String(p.days)===String(currentVal))){
    const h = allPrepaidPlans().find(p=> String(p.days)===String(currentVal));
    if(h) plans = plans.concat([{days:h.days, price:h.price}]).sort((a,b)=> a.days-b.days);
  }
  const values = plans.map(p=>String(p.days));
  el.innerHTML = plans.map(p=>{
    const val = String(p.days);
    const c = sheetColorFor(values, val);
    const selected = val===currentVal;
    return `<div class="tile-radio ${selected?'selected':''}" data-val="${val}" style="background:${c.bg};color:${c.fg};">${p.days} ${LANG==='zh'?'天':'Days'} · ${fmtWon(p.price)}</div>`;
  }).join('');
}
/* Renders the 9 fixed postpaid plan names as a tile-radio group, each tile showing its
   name and monthly fee. Used by New Postpaid, Change to Postpaid, and Edit Profile
   (postpaid) — all three read this same fixed price list rather than each hand-typing a
   plan name, so pricing stays consistent no matter which flow someone uses. */
function renderPostpaidPlanTiles(elId, currentVal){
  const el = document.getElementById(elId);
  if(!el) return;
  applyPlanConfig(); // plans added / hidden on the Plans page
  el.dataset.selected = currentVal || '';
  const values = POSTPAID_PLAN_OPTIONS.map(p=>p.name);
  // a plan that isn't in the list (typed by hand earlier) opens on "Other plan" with its name filled in
  const custom = !!currentVal && !values.includes(currentVal);
  { const old = document.getElementById(elId+'_otherRow'); if(old) old.remove(); }
  const zh = LANG==='zh';
  el.innerHTML = POSTPAID_PLAN_OPTIONS.map(p=>{
    const c = sheetColorFor(values, p.name);
    const selected = p.name===currentVal;
    return `<div class="tile-radio ${selected?'selected':''}" data-val="${escapeHtml(p.name)}" data-fee="${p.fee}" style="background:${c.bg};color:${c.fg};">${escapeHtml(p.name)} · ${fmtWon(p.fee)}</div>`;
  }).join('')
  + `<div class="tile-radio tile-other ${custom?'selected':''}" data-val="__other">${zh?'其他套餐…':'Other plan…'}</div>`
  + `<div class="plan-other-row" id="${elId}_otherRow" ${custom?'':'hidden'}><input class="plan-other-input" data-plan-other="${elId}" value="${custom?escapeHtml(currentVal):''}" placeholder="${zh?'输入套餐名称，例如 5G 프리미어':'Type the plan name, e.g. 5G Premier'}"><span class="plan-other-hint">${zh?'月费请在下面手动填写':'Type the monthly fee below'}</span></div>`;
}
/* "Other plan…": show a box to type the plan name; the typed name is what gets saved */
document.addEventListener('click', e=>{
  const tile = e.target.closest('.tile-radio-group .tile-radio');
  if(!tile) return;
  const group = tile.closest('.tile-radio-group'), row = group && document.getElementById(group.id+'_otherRow');
  if(!row) return;
  // when the tiles are shown as a dropdown (new-customer form), put the box under the dropdown
  if(group.style.display==='none' && row.parentNode===group) group.parentNode.appendChild(row);
  setTimeout(()=>{   // after the shared tile handler has set dataset.selected
    const other = tile.dataset.val==='__other', inp = row.querySelector('input');
    row.hidden = !other;
    if(other){ group.dataset.selected = inp.value.trim(); inp.focus(); }
  }, 0);
});
document.addEventListener('input', e=>{
  const inp = e.target.closest && e.target.closest('[data-plan-other]'); if(!inp) return;
  const group = document.getElementById(inp.dataset.planOther); if(group) group.dataset.selected = inp.value.trim();
});
/* SIM_TYPES stores the raw 'physical'/'esim' values used everywhere else in the data model,
   but shows a properly capitalized label on the tile itself rather than the raw value. */
function renderSimTypeTiles(elId, currentVal){
  const el = document.getElementById(elId);
  if(!el) return;
  el.dataset.selected = currentVal || 'physical';
  el.innerHTML = SIM_TYPES.map(val=>{
    const c = sheetColorFor(SIM_TYPES, val);
    const selected = val===(currentVal||'physical');
    const label = val==='esim' ? 'eSIM' : t('opt.physical');
    return `<div class="tile-radio ${selected?'selected':''}" data-val="${val}" style="background:${c.bg};color:${c.fg};">${label}</div>`;
  }).join('');
}
// which Monthly Fee input each plan-name tile-radio group should auto-fill when clicked —
// selecting a named plan is meant to save re-typing the fee that plan already implies,
// while still leaving the field editable afterward for a manual adjustment
const PLAN_TILES_FEE_TARGET = {pc_plan_group:'pc_monthlyFee', cs_plan_group:'cs_monthlyFee', pe_plan_group:'pe_monthlyFee'};
document.addEventListener('click', e=>{
  const tile = e.target.closest('.tile-radio[data-fee]');
  if(!tile) return;
  const group = tile.closest('.tile-radio-group');
  const feeInputId = group && PLAN_TILES_FEE_TARGET[group.id];
  if(feeInputId){
    const feeInput = document.getElementById(feeInputId);
    if(feeInput) feeInput.value = tile.dataset.fee;
    autoFillPostpaidFromPlan(group.id.split('_')[0], tile.dataset.val);
  }
});
/* ---- Plan → Company / Partner company / Carrier type auto-fill ----
   Picking a postpaid plan fills those three fields with the combination this store has
   used MOST OFTEN for that plan (learned from its own postpaid records, current and past).
   Staff can still change any of them afterwards; picking a different plan refills them.
   POSTPAID_PLAN_DEFAULTS can pin a fixed combination for a plan — it wins over the learned
   one. Fields are only filled with values that exist in today's option lists. */
const PLAN_SET_5G_EASY = {company:'청춘', partnerCompany:'SK',     svcCarrierType:'SKT', contractLength:'365'};
const PLAN_SET_5G_LG    = {company:'청춘', partnerCompany:'LG',     svcCarrierType:'LGU', contractLength:'365'};
const PLAN_SET_KT       = {company:'청춘', partnerCompany:'KTM',    svcCarrierType:'KT',  contractLength:'245'};
const POSTPAID_PLAN_DEFAULTS = {
  '5G EASY M': PLAN_SET_5G_EASY, '5G EASY L': PLAN_SET_5G_EASY, '5G EASY XL': PLAN_SET_5G_EASY,
  '5G PLAN C': PLAN_SET_5G_LG,   '5G PLAN D': PLAN_SET_5G_LG,   '5G PLAN E': PLAN_SET_5G_LG,
  'PLAN A': PLAN_SET_KT, 'PLAN B': PLAN_SET_KT, 'PLAN C': PLAN_SET_KT, 'PLAN D': PLAN_SET_KT,
};
/* ---- Plans page (Dec 2026): the shop adds new postpaid plans itself, changes prices and
   defaults, and hides old plans. Saved in reminderState 'cfg:postpaidPlans' (synced to every
   computer) as JSON {added:[{name, fee, company, partnerCompany, svcCarrierType, contractLength}],
   fees:{plan: fee}, defaults:{plan: {...}}, hidden:[plan names]}. POSTPAID_PLAN_OPTIONS and
   POSTPAID_PLAN_DEFAULTS are rebuilt in place from the built-in plans + that, by applyPlanConfig().
   A hidden plan is only left out of the pickers — customers on it keep it. ---- */
const BUILTIN_POSTPAID_PLANS = POSTPAID_PLAN_OPTIONS.map(p=> ({...p}));
const BUILTIN_PLAN_DEFAULTS = Object.assign({}, POSTPAID_PLAN_DEFAULTS);
function planConfig(){
  try{
    const raw = typeof DB!=='undefined' && DB && DB.reminderState && DB.reminderState['cfg:postpaidPlans'];
    const c = raw ? (typeof raw==='string' ? JSON.parse(raw) : raw) : {};
    return {added: Array.isArray(c.added)?c.added:[], fees: c.fees||{}, defaults: c.defaults||{}, hidden: Array.isArray(c.hidden)?c.hidden:[], renamed: c.renamed||{}};
  }catch(e){ return {added:[], fees:{}, defaults:{}, hidden:[], renamed:{}}; }
}
function savePlanConfig(cfg){
  DB.reminderState = DB.reminderState || {};
  DB.reminderState['cfg:postpaidPlans'] = JSON.stringify(cfg);
  saveDB(DB);
  applyPlanConfig();
}
/* every postpaid plan (built-in + added), with its current price, defaults and hidden flag */
function allPostpaidPlans(){
  const cfg = planConfig();
  const list = BUILTIN_POSTPAID_PLANS.map(p=> ({...p, builtin:true}))
    .concat(cfg.added.filter(p=> p && p.name).map(p=> ({...p, builtin:false})));
  return list.map(p=>{
    const own = p.builtin ? BUILTIN_PLAN_DEFAULTS[p.name] : {company:p.company||'', partnerCompany:p.partnerCompany||'', svcCarrierType:p.svcCarrierType||'', contractLength:p.contractLength?String(p.contractLength):''};
    const name = p.builtin ? (cfg.renamed[p.name] || p.name) : p.name; // built-in plans can be renamed too
    return {name, origName:p.name, builtin:p.builtin, fee: cfg.fees[name]!=null ? Number(cfg.fees[name])||0 : Number(p.fee)||0,
      hidden: cfg.hidden.includes(name), defaults: cfg.defaults[name] || own || null};
  });
}
function applyPlanConfig(){
  const all = allPostpaidPlans();
  POSTPAID_PLAN_OPTIONS.length = 0;
  all.filter(p=> !p.hidden).forEach(p=> POSTPAID_PLAN_OPTIONS.push({name:p.name, fee:p.fee}));
  Object.keys(POSTPAID_PLAN_DEFAULTS).forEach(k=> delete POSTPAID_PLAN_DEFAULTS[k]);
  all.forEach(p=>{ const d = p.defaults;
    if(d && (d.company || d.partnerCompany || d.svcCarrierType || d.contractLength))
      POSTPAID_PLAN_DEFAULTS[p.name] = {company:d.company||'', partnerCompany:d.partnerCompany||'', svcCarrierType:d.svcCarrierType||'', contractLength: d.contractLength ? String(d.contractLength) : ''}; });
}
/* ---- Prepaid plans on the Plans page: change prices (also the Recharge price), add new day
   lengths, hide ones no longer sold. Saved in reminderState 'cfg:prepaidPlans' as JSON
   {added:[{days, price}], prices:{days: price}, hidden:[days], recharge: price}. A prepaid plan
   is known by its number of days (that's what customer records keep), so its days can't change
   once a customer has used it. PREPAID_PLANS / RECHARGE_PLAN are rebuilt in place by
   applyPrepaidPlanConfig(). The 90-day plan can't be hidden (번호이동 starts on it). ---- */
const BUILTIN_PREPAID_PLANS = PREPAID_PLANS.map(p=> ({...p}));
const BUILTIN_RECHARGE_PRICE = RECHARGE_PLAN[0].price;
function prepaidPlanConfig(){
  try{
    const raw = typeof DB!=='undefined' && DB && DB.reminderState && DB.reminderState['cfg:prepaidPlans'];
    const c = raw ? (typeof raw==='string' ? JSON.parse(raw) : raw) : {};
    return {added: Array.isArray(c.added)?c.added:[], prices: c.prices||{}, hidden: Array.isArray(c.hidden)?c.hidden.map(Number):[], recharge: Number(c.recharge)||null};
  }catch(e){ return {added:[], prices:{}, hidden:[], recharge:null}; }
}
function savePrepaidPlanConfig(cfg){
  DB.reminderState = DB.reminderState || {};
  DB.reminderState['cfg:prepaidPlans'] = JSON.stringify(cfg);
  saveDB(DB);
  applyPrepaidPlanConfig();
}
/* every prepaid plan (built-in + added), shortest first, with its current price and hidden flag */
function allPrepaidPlans(){
  const cfg = prepaidPlanConfig();
  return BUILTIN_PREPAID_PLANS.map(p=> ({days:p.days, price:p.price, builtin:true}))
    .concat(cfg.added.filter(p=> p && Number(p.days)>0).map(p=> ({days:Number(p.days), price:Number(p.price)||0, builtin:false})))
    .map(p=> ({...p, price: cfg.prices[p.days]!=null ? Number(cfg.prices[p.days])||0 : p.price, hidden: p.days!==90 && cfg.hidden.includes(p.days)}))
    .sort((a,b)=> a.days-b.days);
}
function rechargePrice(){ return prepaidPlanConfig().recharge || BUILTIN_RECHARGE_PRICE; }
function applyPrepaidPlanConfig(){
  const all = allPrepaidPlans();
  PREPAID_PLANS.length = 0;
  all.filter(p=> !p.hidden).forEach(p=> PREPAID_PLANS.push({days:p.days, price:p.price, label:'Korea '+p.days}));
  RECHARGE_PLAN[0].price = rechargePrice();
}
// renamed plans also learn from sales recorded under their old name
const POSTPAID_PLAN_ALIASES = {'5G EASY L':['5G PLAN A'], '5G EASY XL':['5G PLAN B']};
function learnedPlanDefaults(planName){
  const names = [planName, ...(POSTPAID_PLAN_ALIASES[planName]||[])];
  const tally = new Map();
  DB.services.forEach(s=>{
    if(s.type!=='postpaid' || !names.includes(s.plan)) return;
    const combo = {company: s.company||'', partnerCompany: s.partnerCompany||'', svcCarrierType: s.svcCarrierType||s.carrier||''};
    if(!combo.company && !combo.partnerCompany && !combo.svcCarrierType) return;
    const key = combo.company+'|'+combo.partnerCompany+'|'+combo.svcCarrierType;
    const cur = tally.get(key) || {combo, n:0, last:''};
    cur.n++; if((s.activationDate||'') > cur.last) cur.last = s.activationDate||'';
    tally.set(key, cur);
  });
  // most used wins; on a tie, the one sold most recently
  const best = [...tally.values()].sort((a,b)=> b.n-a.n || (b.last>a.last?1:b.last<a.last?-1:0))[0];
  return best ? {...best.combo, count: best.n} : null;
}
function autoFillPostpaidFromPlan(prefix, planName){
  if(!prefix || !planName) return;
  applyPlanConfig();
  const fixed = POSTPAID_PLAN_DEFAULTS[planName];
  const d = fixed || learnedPlanDefaults(planName);
  const fields = [
    ['company', prefix+'_company_group', POSTPAID_COMPANIES, t('f.company')],
    ['partnerCompany', prefix+'_partnerCompany_group', POSTPAID_PARTNER_COMPANIES, t('f.partnerCompany')],
    ['svcCarrierType', prefix+'_svcCarrierType_group', POSTPAID_CARRIER_TYPES, t('f.svcCarrierType')],
    ['contractLength', prefix+'_contractLength_group', POSTPAID_CONTRACT_DAYS.map(String), t('f.contractLength')],
  ];
  // Edit Profile on a contract that has frozen days: its stored length includes them
  // (e.g. 365 + 10 = 375), so the plan default must keep those days or the freeze is lost
  let frozenExtra = 0;
  if(prefix==='pe' && typeof editingCustomerId!=='undefined' && editingCustomerId){
    const cur = activeSubscriptionFor(editingCustomerId);
    if(cur) frozenExtra = frozenDaysOf(cur);
  }
  const setField = (el, gid, opts, title, val)=>{
    if(el.dataset.options) renderCompactOptionField(gid, JSON.parse(el.dataset.options), val, el.dataset.title || title);
    else renderTileRadioGroup(gid, opts, val);
  };
  let filled = 0;
  fields.forEach(([key, gid, opts, title])=>{
    const el = document.getElementById(gid);
    if(!el) return;
    // an existing postpaid customer keeps the company they have when their plan is changed
    if(key==='company' && el.dataset.selected && !el.dataset.auto && (prefix==='pe' || (prefix==='cs' && changeSubMode==='plan_change'))) return;
    let val = d ? d[key] : '';
    if(key==='contractLength' && val && frozenExtra){
      // 375 isn't one of the tiles, but the tile group keeps any selected value — it's saved as-is
      el.dataset.selected = String(Number(val)+frozenExtra);
      el.querySelectorAll('.tile-radio').forEach(x=> x.classList.toggle('selected', x.dataset.val===val));
      el.dataset.auto = el.dataset.selected; filled++;
      return;
    }
    if(val && opts.includes(val)){
      setField(el, gid, opts, title, val);
      el.dataset.auto = val; // remembered so a later plan switch can undo only OUR fill
      filled++;
    } else if(el.dataset.auto && el.dataset.auto===el.dataset.selected){
      // this value came from the previous plan's auto-fill (not picked by hand) and the new
      // plan has no known default → clear it rather than leave a wrong carrier/company
      setField(el, gid, opts, title, '');
    }
  });
  if(filled && d){
    toast(fixed
      ? (LANG==='zh' ? `已按「${planName}」自动填写公司、合作公司、通信社类型和合约期限，可手动修改` : `Company, partner, carrier and contract length filled in for ${planName} — change them if needed`)
      : (LANG==='zh' ? `已按以往 ${d.count} 笔「${planName}」填写公司、合作公司和通信社类型，可手动修改` : `Company, partner and carrier filled in from ${d.count} past ${planName} sale(s) — change them if needed`));
  }
}
// Which currency badge each payment-method tile-radio group controls — Alipay and WeChat
// Pay are Chinese payment methods, so the price next to them is switched to show ¥ (RMB)
// instead of ₩ (KRW) as a visual cue for whoever's entering the amount. This only changes
// the currency SYMBOL shown, never the number itself — staff still type in whatever amount
// was actually agreed, in whichever currency that turned out to be; nothing is converted.
const PAYMENT_CURRENCY_TARGET = {p3_paymentMethod_group:'p3_currencyBadge', pa_paymentMethod_group:'pa_currencyBadge'};
function updateCurrencyBadgeFor(groupId){
  const badgeId = PAYMENT_CURRENCY_TARGET[groupId];
  if(!badgeId) return;
  const badge = document.getElementById(badgeId);
  const selected = document.getElementById(groupId)?.dataset.selected;
  if(badge) badge.textContent = '₩';   // prices are always typed in won; RMB has its own box
  rmbRowUpdate(groupId.slice(0,2)); splitRowUpdate(groupId.slice(0,2));
}
/* ---------------- Paid in RMB (Alipay / WeChat) ----------------
   Only when Alipay or WeChat is chosen, two boxes appear: how much RMB (¥) the customer paid
   and how much that is in KRW (₩) — staff work out the rate themselves. Saved in reminderState
   as 'rmb:<planId>' = {"y":180,"w":36000} (synced everywhere). Reports count the KRW amount
   (or the plan price when no KRW was typed) and show the yuan next to it: ¥180 · ₩36,000. */
function isRmbMethod(m){ return /alipay|wechat|支付宝|微信/i.test(String(m||'')); }
function rmbOf(s){
  const raw = DB.reminderState && DB.reminderState['rmb:'+s.id];
  let y = null, w = null;
  if(raw!=null && raw!==''){
    try{ const o = JSON.parse(raw); if(o && typeof o==='object'){ y = o.y==null||o.y==='' ? null : Number(o.y); w = o.w==null||o.w==='' ? null : Number(o.w); } else y = Number(o); }catch(e){ y = Number(raw); }
  }
  if(y!=null && isNaN(y)) y = null;
  if(w==null || isNaN(w) || !(w>0)) w = Number(s.sellingPrice)||0;
  return {yuan: y, won: w, typed: y!=null};
}
function rmbRowUpdate(prefix){
  const row = document.getElementById(prefix+'_rmbRow'), grp = document.getElementById(prefix+'_paymentMethod_group');
  if(!row || !grp) return;
  const on = isRmbMethod(grp.dataset.selected);
  row.hidden = !on;
  if(!on) return;
  const zh = LANG==='zh', won = prepaidTotal(prefix);
  document.getElementById(prefix+'_rmbLabel').textContent = zh ? '支付宝 / 微信付款' : 'Paid by Alipay / WeChat';
  document.getElementById(prefix+'_rmbYLbl').textContent = zh ? '人民币（实收）' : 'RMB received';
  document.getElementById(prefix+'_rmbWLbl').textContent = zh ? '折合韩元（算进报表）' : 'In KRW (counted in reports)';
  const kw = document.getElementById(prefix+'_rmbKrw'); kw.placeholder = won ? String(won) : '0';
  document.getElementById(prefix+'_rmbHint').textContent = zh ? `韩元不填就按套餐价格 ${fmtWon(won)} 计算` : `Leave KRW empty to use the plan price ${fmtWon(won)}`;
}
function rmbRowReset(prefix, svc){
  const y = document.getElementById(prefix+'_rmb'), w = document.getElementById(prefix+'_rmbKrw'); if(!y || !w) return;
  y.value = ''; w.value = '';
  if(svc){ const r = rmbOf(svc), raw = DB.reminderState && DB.reminderState['rmb:'+svc.id];
    if(raw){ if(r.yuan!=null) y.value = r.yuan; try{ const o = JSON.parse(raw); if(o && o.w) w.value = o.w; }catch(e){} } }
  rmbRowUpdate(prefix);
  splitRowReset(prefix, svc);
}
function rmbFromForm(prefix){
  const grp = document.getElementById(prefix+'_paymentMethod_group');
  if(!grp || !isRmbMethod(grp.dataset.selected)) return null;
  const y = document.getElementById(prefix+'_rmb').value, w = document.getElementById(prefix+'_rmbKrw').value;
  if(y==='' && w==='') return null;
  return {y: y==='' ? null : Number(y), w: w==='' ? null : Number(w)};
}
function rmbStore(serviceId, v){
  DB.reminderState = DB.reminderState || {};
  if(v==null){ if(DB.reminderState['rmb:'+serviceId]) DB.reminderState['rmb:'+serviceId] = ''; return; }
  DB.reminderState['rmb:'+serviceId] = JSON.stringify(v);
}
document.addEventListener('input', e=>{
  const m = (e.target.id || '').match(/^(p3|pa)_(price|discount|tax)$/); if(m) rmbRowUpdate(m[1]);
});
/* ---------------- Split payment (2 methods) ----------------
   A customer sometimes pays half cash, half card. The "Split (2)" tile opens two lines:
   method + amount, method + amount. The second amount fills itself with what's left of the
   total until it's typed by hand. Saved in reminderState as 'split:<planId>' =
   [{"m":"cash","w":20000},{"m":"card","w":16000}] (synced everywhere); the plan's own
   paymentMethod keeps the first method so older screens still show something. Reports and
   Closing count each part under its own method. */
const SPLIT_VAL = '__split';
function splitOf(s){
  const raw = s && DB.reminderState && DB.reminderState['split:'+s.id];
  if(!raw) return null;
  try{
    const o = JSON.parse(raw);
    if(Array.isArray(o) && o.length===2 && o.every(p=> p && p.m)) return o.map(p=>({m:String(p.m), w:Number(p.w)||0}));
  }catch(e){}
  return null;
}
function splitStore(serviceId, v){
  DB.reminderState = DB.reminderState || {};
  if(v==null){ if(DB.reminderState['split:'+serviceId]) DB.reminderState['split:'+serviceId] = ''; return; }
  DB.reminderState['split:'+serviceId] = JSON.stringify(v);
}
/* ---------------- Time of a sale ----------------
   Every prepaid plan, recharge and postpaid plan remembers when it was entered, filled in by
   itself (this computer's clock). Saved in reminderState as 'at:<planId>' = "2026-12-29T14:32"
   (synced everywhere, like rmb: and split:). Plans from before this, and plans imported from
   Excel, have none and show none — never guessed.
   The time belongs to the sale only when its day is the plan's own start date. Entered on
   another day (typed in late, or a start date in the future), it is shown as "Entered <day> <time>". */
function saleStampNow(){ const n = new Date(); return localISO(n)+'T'+pad2(n.getHours())+':'+pad2(n.getMinutes()); }
function saleStampOf(s){
  const v = s && DB.reminderState && DB.reminderState['at:'+s.id];
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v||'')) ? {day: v.slice(0,10), time: v.slice(11)} : null;
}
function saleStampStore(serviceId, v){
  DB.reminderState = DB.reminderState || {};
  if(!v){ if(DB.reminderState['at:'+serviceId]) DB.reminderState['at:'+serviceId] = ''; return; }
  DB.reminderState['at:'+serviceId] = v;
}
/* "14:32", or '' when there is none for that day */
function saleTimeOf(s){ const a = saleStampOf(s); return a && a.day===String(s.activationDate||'').slice(0,10) ? a.time : ''; }
/* "Entered Dec 29, 2026 14:32" when it was entered on another day than the start date, else '' */
function saleEnteredText(s){
  const a = saleStampOf(s); if(!a || saleTimeOf(s)) return '';
  return (LANG==='zh' ? '录入于 ' : 'Entered ') + fmtDateHuman(a.day) + ' ' + a.time;
}
/* under / next to a plan's start date in the customer profile */
function saleTimeHtml(s){ const v = saleTimeOf(s); return v ? ` <span class="sale-time">${v}</span>` : ''; }
function saleEnteredHtml(s){ const v = saleEnteredText(s); return v ? `<div class="muted sale-entered">${escapeHtml(v)}</div>` : ''; }
/* every payment of a prepaid plan, as [{m, k, won}] — one part normally, two when split */
function payParts(s){
  const sp = splitOf(s);
  if(sp) return sp.map(p=>({m:p.m, k:dcPayKey(p.m), won:p.w, split:true}));
  const k = dcPayKey(s.paymentMethod);
  return [{m:s.paymentMethod||'', k, won: k==='rmb' ? rmbOf(s).won : (Number(s.sellingPrice)||0)}];
}
function paidWon(s){ return payParts(s).reduce((x,p)=> x + (p.k==='unpaid' ? 0 : p.won), 0); }
/* text for exports: "cash ₩20,000 + card ₩16,000" */
function payLabel(s){
  const sp = splitOf(s);
  return sp ? sp.map(p=> `${p.m} ${fmtWon(p.w)}`).join(' + ') : (s.paymentMethod||'');
}
function splitMethodOptions(sel){
  return PAYMENT_METHODS.map(m=> `<option value="${escapeHtml(m)}" ${m===sel?'selected':''}>${escapeHtml(m)}</option>`).join('');
}
function splitRowUpdate(prefix){
  const row = document.getElementById(prefix+'_splitRow'), grp = document.getElementById(prefix+'_paymentMethod_group');
  if(!row || !grp) return;
  const on = grp.dataset.selected===SPLIT_VAL;
  row.hidden = !on;
  if(!on) return;
  const zh = LANG==='zh', total = prepaidTotal(prefix);
  const a1 = document.getElementById(prefix+'_splitA1'), a2 = document.getElementById(prefix+'_splitA2');
  if(!a2.dataset.typed){ const v1 = Number(a1.value)||0; a2.value = a1.value==='' ? '' : String(Math.max(0, total - v1)); }
  document.getElementById(prefix+'_splitLabel').textContent = zh ? '分开付款（两种方式）' : 'Split payment (2 methods)';
  const sum = (Number(a1.value)||0) + (Number(a2.value)||0), hint = document.getElementById(prefix+'_splitHint');
  const m1 = document.getElementById(prefix+'_splitM1').value, m2 = document.getElementById(prefix+'_splitM2').value;
  // a card part can carry card tax: the box here is the same "Tax (card)" field of the form
  const hasCard = m1==='card' || m2==='card', taxWrap = document.getElementById(prefix+'_splitTaxWrap');
  const taxMain = document.getElementById(prefix+'_tax'), taxHere = document.getElementById(prefix+'_splitTax');
  if(taxWrap){
    taxWrap.hidden = !hasCard;
    taxWrap.querySelector('label').textContent = zh ? '刷卡税费' : 'Card tax';
    if(document.activeElement!==taxHere) taxHere.value = (Number(taxMain.value)||0) ? taxMain.value : '';
  }
  hint.classList.remove('ok','bad');
  if(m1===m2){ hint.textContent = zh ? '两种付款方式不能一样' : 'Choose two different methods'; hint.classList.add('bad'); }
  else if(a1.value===''){ hint.textContent = zh ? `先填第一笔金额 · 总价 ${fmtWon(total)}` : `Type the first amount · total ${fmtWon(total)}`; }
  else if(sum===total){ const tx = Number(taxMain && taxMain.value)||0; hint.textContent = (zh ? '合计 ' : 'Together ') + fmtWon(sum) + ' ✓' + (tx>0 ? (zh ? `（含刷卡税费 ${fmtWon(tx)}）` : ` (incl. card tax ${fmtWon(tx)})`) : ''); hint.classList.add('ok'); }
  else {
    hint.textContent = zh ? `合计 ${fmtWon(sum)} · 总价是 ${fmtWon(total)}（差 ${fmtWon(Math.abs(total-sum))}）` : `Together ${fmtWon(sum)} · total is ${fmtWon(total)} (${fmtWon(Math.abs(total-sum))} ${sum<total?'short':'over'})`; hint.classList.add('bad');
    // paid more by card than the plan costs → offer to count the extra as card tax
    if(hasCard && sum>total){
      const extra = sum - total, b = document.createElement('button');
      b.type = 'button'; b.className = 'split-taxfix';
      b.textContent = zh ? `把 ${fmtWon(extra)} 记为刷卡税费` : `Add ${fmtWon(extra)} as card tax`;
      b.onclick = ()=>{ taxMain.value = String((Number(taxMain.value)||0) + extra); taxMain.dispatchEvent(new Event('input', {bubbles:true})); };
      hint.append(' ', b);
    }
  }
}
document.addEventListener('input', e=>{
  const m = (e.target.id || '').match(/^(p3|pa)_splitTax$/); if(!m) return;
  const main = document.getElementById(m[1]+'_tax'); main.value = e.target.value==='' ? '0' : e.target.value;
  main.dispatchEvent(new Event('input', {bubbles:true}));
});
function splitRowReset(prefix, svc){
  const grp = document.getElementById(prefix+'_paymentMethod_group');
  const m1 = document.getElementById(prefix+'_splitM1'), m2 = document.getElementById(prefix+'_splitM2');
  const a1 = document.getElementById(prefix+'_splitA1'), a2 = document.getElementById(prefix+'_splitA2');
  if(!grp || !m1) return;
  const sp = svc ? splitOf(svc) : null;
  m1.innerHTML = splitMethodOptions(sp ? sp[0].m : 'cash');
  m2.innerHTML = splitMethodOptions(sp ? sp[1].m : 'card');
  a1.value = sp ? sp[0].w : ''; a2.value = sp ? sp[1].w : '';
  if(sp) a2.dataset.typed = '1'; else delete a2.dataset.typed;
  if(sp){
    grp.dataset.selected = SPLIT_VAL;
    grp.querySelectorAll('.tile-radio').forEach(t=> t.classList.toggle('selected', t.dataset.val===SPLIT_VAL));
    rmbRowUpdate(prefix);
  }
  splitRowUpdate(prefix);
}
function splitFromForm(prefix){
  const grp = document.getElementById(prefix+'_paymentMethod_group');
  if(!grp || grp.dataset.selected!==SPLIT_VAL) return null;
  const m1 = document.getElementById(prefix+'_splitM1').value, m2 = document.getElementById(prefix+'_splitM2').value;
  return [{m:m1, w:Number(document.getElementById(prefix+'_splitA1').value)||0}, {m:m2, w:Number(document.getElementById(prefix+'_splitA2').value)||0}];
}
/* the plan's own paymentMethod: the first method of a split, otherwise the chosen tile */
function payMethodFromForm(prefix){
  const grp = document.getElementById(prefix+'_paymentMethod_group');
  const v = grp ? (grp.dataset.selected || '') : '';
  return v===SPLIT_VAL ? document.getElementById(prefix+'_splitM1').value : v;
}
/* stops saving when a split is chosen but doesn't make sense yet */
function splitFormProblem(prefix){
  const sp = splitFromForm(prefix); if(!sp) return '';
  const zh = LANG==='zh';
  if(sp[0].m===sp[1].m) return zh ? '分开付款：两种付款方式不能一样' : 'Split payment: choose two different methods';
  if(!(sp[0].w>0) || !(sp[1].w>0)) return zh ? '分开付款：请填两笔金额' : 'Split payment: type both amounts';
  return '';
}
document.addEventListener('input', e=>{
  const m = (e.target.id || '').match(/^(p3|pa)_(splitA1|splitA2|price|discount|tax)$/); if(!m) return;
  if(m[2]==='splitA2') e.target.dataset.typed = e.target.value==='' ? '' : '1';
  if(m[2]==='splitA2' && e.target.value==='') delete e.target.dataset.typed;
  splitRowUpdate(m[1]);
});
document.addEventListener('change', e=>{
  const m = (e.target.id || '').match(/^(p3|pa)_splitM[12]$/); if(m) splitRowUpdate(m[1]);
});

document.addEventListener('click', e=>{
  const tile = e.target.closest('.tile-radio-group[id$="paymentMethod_group"] .tile-radio');
  if(!tile) return;
  const group = tile.closest('.tile-radio-group');
  if(group) setTimeout(()=> updateCurrencyBadgeFor(group.id), 0); // after the click handler that sets dataset.selected runs
});
/* Compact alternative to a full tile-radio-group: a single button showing the current
   choice, click it and every option shows up in a popover (same interaction as Sheet
   View's tag cells) — keeps a form with many option fields from sprawling down the page.
   Selection state is stored the same way as a real tile-radio-group (dataset.selected on
   the container), so nothing about how a form reads its saved value needs to change. */
function renderCompactOptionField(groupId, options, currentVal, title){
  const el = document.getElementById(groupId);
  if(!el) return;
  delete el.dataset.auto; // see autoFillPostpaidFromPlan
  el.dataset.selected = currentVal || '';
  el.dataset.options = JSON.stringify(options);
  el.dataset.title = title;
  const c = currentVal ? sheetColorFor(options, currentVal) : null;
  el.innerHTML = `<button type="button" class="option-field-btn ${currentVal?'chosen':''}" style="${currentVal?`background:${c.bg};color:${c.fg};`:''}" data-option-trigger>${escapeHtml(currentVal || (LANG==='zh'?'点击选择':'Click to choose'))}<span class="arrow">▾</span></button>`;
}
function closeFormOptionPopover(){ document.getElementById('cellPopover').style.display = 'none'; }
function openFormOptionPopover(triggerBtn){
  const group = triggerBtn.closest('.tile-radio-group');
  if(!group) return;
  const options = JSON.parse(group.dataset.options||'[]');
  const current = group.dataset.selected || '';
  const pop = document.getElementById('cellPopover');
  document.getElementById('cellPopoverTitle').textContent = group.dataset.title || '';
  document.getElementById('cellPopoverOptions').innerHTML = options.map(opt=>{
    const c = sheetColorFor(options, opt);
    const selected = opt===current;
    return `<div class="cell-popover-opt ${selected?'selected':''}" style="background:${c.bg};color:${c.fg};" data-val="${escapeHtml(opt)}"><span>${escapeHtml(opt)}</span><span class="check">✓</span></div>`;
  }).join('');
  const rect = triggerBtn.getBoundingClientRect();
  pop.style.left = Math.min(rect.left, window.innerWidth-270)+'px';
  pop.style.bottom = 'auto';
  pop.style.top = (rect.bottom+6)+'px';
  pop.style.display = 'block';
  pop.querySelectorAll('[data-val]').forEach(opt=>{
    opt.onclick = ()=>{
      renderCompactOptionField(group.id, options, opt.dataset.val, group.dataset.title);
      closeFormOptionPopover();
      // the prepaid Company/Carrier fields depend on which plan tier is selected — keep
      // that filtering in sync if this popover belongs to the prepaid form
      if(group.id==='p3_company_group' || group.id==='p3_svcCarrierType_group') updatePrepaidPriceFromPlan();
    };
  });
}
document.addEventListener('click', e=>{
  const trigger = e.target.closest('[data-option-trigger]');
  if(trigger){ openFormOptionPopover(trigger); return; }
  if(!e.target.closest('#cellPopover') && !e.target.closest('[data-option-trigger]') && !e.target.closest('[data-sheet-select]')) closeFormOptionPopover();
});
document.addEventListener('click', e=>{
  const tile = e.target.closest('.tile-radio');
  if(!tile) return;
  const group = tile.closest('.tile-radio-group');
  if(!group) return;
  group.dataset.selected = tile.dataset.val;
  group.querySelectorAll('.tile-radio').forEach(t=> t.classList.toggle('selected', t===tile));
  if(group.id==='p3_company_group' || group.id==='p3_svcCarrierType_group') refreshP3TemplateOptions();
});
/* Renders a colored, clickable pill for a single-select field. `recordType` is 'customer'
   or 'service'; clicking it opens a popover with all `options`, and picking one writes
   straight back to the record and re-renders that cell in place. */
/* Sheet View pill colours (2026-11-11) — match the other tables instead of a different
   colour per value: Company / Carrier type / Partner company in the blue accent (the fields
   staff check most), payment method in the same colours as the Reports payment breakdown,
   everything else a calm neutral pill. */
const SHEET_ACCENT_FIELDS = ['company','svcCarrierType','partnerCompany'];
function sheetPillColour(field, options, value){
  if(SHEET_ACCENT_FIELDS.includes(field)) return {bg:'var(--blue-light)', fg:'var(--blue)'};
  if(field==='paymentMethod') return sheetColorFor(options, value);
  return {bg:'var(--gray-light)', fg:'var(--text)'};
}
function sheetPillCell(recordType, recordId, field, value, options, title){
  const c = value ? sheetPillColour(field, options, value) : null;
  const label = value ? escapeHtml(value) : '—';
  const style = value ? `background:${c.bg};color:${c.fg};` : '';
  return `<span class="sheet-pill ${value?'':'empty'}" style="${style}"
    data-sheet-select data-record-type="${recordType}" data-record-id="${recordId}" data-field="${field}"
    data-options='${escapeHtml(JSON.stringify(options))}' data-title="${escapeHtml(title)}">${label}</span>`;
}
/* Renders a free-text/number/date field that turns into an inline input on click. */
function sheetTextCell(recordType, recordId, field, value, inputType){
  const display = value===null||value===undefined||value===''? '—' : escapeHtml(String(value));
  return `<span class="sheet-text" data-sheet-text data-record-type="${recordType}" data-record-id="${recordId}"
    data-field="${field}" data-input-type="${inputType||'text'}" data-value="${escapeHtml(value==null?'':value)}">${display}</span>`;
}
function sheetReadonlyCell(text){
  return `<span class="sheet-readonly">${escapeHtml(text==null?'—':String(text))}</span>`;
}
function sheetRecordFor(type, id){ return type==='customer' ? getCustomer(id) : getService(id); }
/* Copies a customer's name straight to the clipboard from their row in Sheet View — for
   pasting into a messaging app, search box, print form, etc. without having to manually
   select the text first. Briefly swaps the button's icon to a checkmark as confirmation,
   since clipboard writes have no other visible feedback of their own. */
async function copyCustomerNameToClipboard(customerId, btnEl){
  const cust = getCustomer(customerId);
  if(!cust) return;
  try{
    await navigator.clipboard.writeText(cust.name);
    if(btnEl){
      const original = btnEl.textContent;
      btnEl.textContent = '✓';
      btnEl.classList.add('copied');
      setTimeout(()=>{ btnEl.textContent = original; btnEl.classList.remove('copied'); }, 1200);
    }
  }catch(err){
    // clipboard access can be blocked (e.g. insecure context, browser permission) — falls
    // back to the toast so the person still sees SOMETHING happened, even if not a silent copy
    toast(LANG==='zh'?'无法复制，请手动选择姓名':'Couldn\'t copy — please select the name manually');
  }
}
/* single choke point for writing a sheet edit back to the data model, keeping expiry dates
   in sync when activation date or contract length changes on a service */
/* Deferring the table rebuild after a commit (rather than doing it immediately) protects
   the click that triggered this commit in the first place — see the comment where this is
   called for why. But the deferred call itself would still eventually run and could wipe
   out an edit on a DIFFERENT cell that the person had already moved on to and started
   typing into in the meantime, since a full rebuild has no way to know about an in-progress,
   not-yet-committed edit elsewhere. Skipping the rebuild whenever that's the case is safe:
   the data from THIS commit is already saved, and whatever cell is now being edited will
   trigger its own rebuild once it, too, gets committed. */
// Set the instant a mousedown lands on any editable cell — deliberately BEFORE the click
// that follows it, and before any blur it triggers on a currently-open input. This is what
// lets the deferred rebuild below correctly recognize "someone is already mid-interaction
// with a different cell", even in the split second where that interaction has only gotten
// as far as mousedown and hasn't produced a live .sheet-text-input yet — checking only for
// an existing input/popover was too late to see that, since it runs before the SECOND
// click has had a chance to actually open anything.
let sheetMouseDownAt = 0;
document.addEventListener('mousedown', e=>{
  if(e.target.closest('#sheetTable [data-sheet-text], #sheetTable [data-sheet-select]')) sheetMouseDownAt = Date.now();
}, true);
function deferredSheetRerender(){
  const attempt = ()=>{
    const recentMouseDown = (Date.now()-sheetMouseDownAt) < 400; // a click sequence is still plausibly in flight
    const activeEdit = document.querySelector('.sheet-text-input') || document.getElementById('cellPopover')?.style.display==='block';
    if(activeEdit || recentMouseDown){ setTimeout(attempt, 150); return; } // retry rather than give up — the
    // rebuild still needs to happen eventually so derived cells like Final Price catch up
    renderSheetPage();
  };
  setTimeout(attempt, 0);
}
function sheetCommitEdit(recordType, recordId, field, value){
  const rec = sheetRecordFor(recordType, recordId);
  if(!rec) return;
  // Years in Korea: the cell shows the time left; leaving it as shown keeps the countdown,
  // typing a new value restarts it from today
  if(recordType==='customer' && field==='years'){
    if(Number(value)===stayLeftRounded(rec)) return;
    rec.years = value; markStaySet(rec); saveDB(DB); renderNav(); return;
  }
  rec[field] = value;
  if(recordType==='service' && field==='paymentMethod') splitStore(rec.id, null);   // picked one method by hand → no longer split
  if(recordType==='service' && (field==='activationDate' || field==='durationDays')){
    if(rec.activationDate && rec.durationDays){
      rec.expiryDate = expectedExpiryOf(rec); // start + length (+ days carried over from an early recharge)
    }
  }
  // prepaid's Final Price column is derived, not directly editable — editing either Price
  // or Discount here recomputes sellingPrice/received (the app's actual revenue fields)
  // the same way the New Customer form's live preview already does
  if(recordType==='service' && rec.type==='prepaid' && (field==='price' || field==='discount')){
    const finalPrice = Math.max(0, (Number(rec.price)||0) - (Number(rec.discount)||0));
    rec.sellingPrice = finalPrice;
    rec.received = finalPrice;
  }
  // "Carrier" and "Carrier Type" were merged into a single visible column (Carrier Type) —
  // keep the older internal "carrier" field matching it, since a few other places (print
  // templates, older history entries) may still read that field directly
  if(recordType==='service' && field==='svcCarrierType'){
    rec.carrier = value;
  }
  saveDB(DB);
  renderNav();
}
document.getElementById('cellPopover').addEventListener('click', e=> e.stopPropagation());
document.addEventListener('click', e=>{
  if(!e.target.closest('#cellPopover') && !e.target.closest('[data-sheet-select]') && !e.target.closest('[data-option-trigger]')) closeCellPopover();
  if(!e.target.closest('#statBreakdownPopover') && !e.target.closest('[data-stat-breakdown]')) document.getElementById('statBreakdownPopover').style.display = 'none';
});
document.getElementById('statBreakdownPopover').addEventListener('click', e=> e.stopPropagation());
function closeCellPopover(){ document.getElementById('cellPopover').style.display = 'none'; }
function openCellPopoverFor(anchorEl){
  const recordType = anchorEl.dataset.recordType, recordId = anchorEl.dataset.recordId, field = anchorEl.dataset.field;
  const options = JSON.parse(anchorEl.dataset.options);
  const current = sheetRecordFor(recordType, recordId)?.[field] || '';
  const pop = document.getElementById('cellPopover');
  document.getElementById('cellPopoverTitle').textContent = anchorEl.dataset.title || field;
  document.getElementById('cellPopoverOptions').innerHTML = options.map(opt=>{
    const c = sheetColorFor(options, opt);
    const selected = opt===current;
    return `<div class="cell-popover-opt ${selected?'selected':''}" style="background:${c.bg};color:${c.fg};" data-val="${escapeHtml(opt)}"><span>${escapeHtml(opt)}</span><span class="check">✓</span></div>`;
  }).join('') + `<div class="cell-popover-clear" data-val="">${LANG==='zh'?'清除':'Clear'}</div>`;
  const rect = anchorEl.getBoundingClientRect();
  pop.style.left = Math.min(rect.left, window.innerWidth-270)+'px';
  pop.style.bottom = 'auto';
  pop.style.top = (rect.bottom+6)+'px';
  pop.style.display = 'block';
  pop.querySelectorAll('[data-val]').forEach(opt=>{
    opt.onclick = ()=>{
      sheetCommitEdit(recordType, recordId, field, opt.dataset.val);
      closeCellPopover();
      // deferred for the same reason as the text-cell version above — a fast second click
      // elsewhere right after this one could otherwise race against this rebuild
      deferredSheetRerender();
    };
  });
}
function beginSheetTextEdit(anchorEl){
  const recordType = anchorEl.dataset.recordType, recordId = anchorEl.dataset.recordId, field = anchorEl.dataset.field;
  const inputType = anchorEl.dataset.inputType;
  const current = anchorEl.dataset.value || '';
  const input = document.createElement('input');
  input.className = 'sheet-text-input';
  input.type = inputType==='number' ? 'number' : (inputType==='date' ? 'date' : 'text');
  input.value = current;
  anchorEl.replaceWith(input);
  input.focus();
  input.select();
  const commit = () => {
    const val = inputType==='number' ? (Number(input.value)||0) : input.value.trim();
    sheetCommitEdit(recordType, recordId, field, val);
    // Converts THIS cell back to its display form immediately and directly — independent
    // of whatever else might currently be happening elsewhere in the table (like someone
    // having already moved on to a different cell). Without this, if the later full
    // rebuild below ends up skipped because another cell is mid-edit, this input would be
    // left dangling in the DOM as a second, orphaned .sheet-text-input — which is exactly
    // what caused edits to silently land on the wrong record before this fix.
    if(input.isConnected){
      const rec = sheetRecordFor(recordType, recordId);
      const temp = document.createElement('div');
      temp.innerHTML = sheetTextCell(recordType, recordId, field, (recordType==='customer' && field==='years' && rec) ? stayLeftRounded(rec) : rec?.[field], inputType);
      input.replaceWith(temp.firstElementChild);
    }
    // Deferred rather than called immediately: this blur handler can fire because the user
    // clicked directly into a DIFFERENT cell (not Enter, not clicking somewhere neutral).
    // If the table rebuild happened synchronously right here, it would destroy the DOM
    // node that second click's mousedown was tracking before its mouseup ever arrives —
    // browsers cancel the click entirely when that happens, since they can no longer
    // confirm mousedown and mouseup landed on the same element. The data is already safely
    // committed above either way; only the visual refresh (for derived fields like Final
    // Price) needs to wait a tick so the second click has a chance to land and start its
    // own edit.
    deferredSheetRerender();
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', e=>{
    if(e.key==='Enter') input.blur();
    if(e.key==='Escape'){ input.removeEventListener('blur', commit); renderSheetPage(); }
  });
}
document.getElementById('sheetTable').addEventListener('click', e=>{
  // Clicking directly from one editable cell into another (rather than pressing Enter or
  // clicking somewhere neutral first) fires the first cell's blur-triggered commit AND
  // re-render in the middle of handling this same click. That replaces the whole table's
  // HTML, which can leave e.target pointing at a node that's already been detached by the
  // time this handler actually runs — silently swallowing the second click entirely, which
  // is exactly what made it look like repeated edits kept reverting: the second cell's edit
  // never actually started, so its later value never overwrote anything, while the FIRST
  // cell's edit (which did commit) simply displayed correctly on visible fresh re-renders,
  // giving the impression the last cell you touched "won" unpredictably. Re-querying by the
  // same identifying attributes on a fresh, live element fixes this for both cell types.
  const pillEl = e.target.closest('[data-sheet-select]');
  if(pillEl){
    const live = pillEl.isConnected ? pillEl : findFreshSheetCell(pillEl, '[data-sheet-select]');
    if(live) openCellPopoverFor(live);
    return;
  }
  const textEl = e.target.closest('[data-sheet-text]');
  if(textEl){
    const live = textEl.isConnected ? textEl : findFreshSheetCell(textEl, '[data-sheet-text]');
    if(live) beginSheetTextEdit(live);
    return;
  }
});
function findFreshSheetCell(staleEl, selectorPrefix){
  const {recordType, recordId, field} = staleEl.dataset;
  return document.querySelector(`${selectorPrefix}[data-record-type="${recordType}"][data-record-id="${recordId}"][data-field="${field}"]`);
}
document.getElementById('sheetSearch').addEventListener('input', renderSheetPage);
document.getElementById('sheetNationalityFilter').addEventListener('change', renderSheetPage);
document.getElementById('sheetRatingFilter').addEventListener('change', renderSheetPage);
document.getElementById('sheetRecentFilter').addEventListener('change', renderSheetPage);
document.getElementById('sheetSortOrder').addEventListener('change', renderSheetPage);
document.getElementById('sheetExtraFilter').addEventListener('change', e=>{ sheetExtraFilterVals[sheetTypeTab] = e.target.value; renderSheetPage(); });
document.getElementById('sheetDateFrom').addEventListener('change', renderSheetPage);
document.getElementById('sheetDateTo').addEventListener('change', renderSheetPage);
document.getElementById('sheetDateRangeClear').addEventListener('click', ()=>{
  document.getElementById('sheetDateFrom').value = '';
  document.getElementById('sheetDateTo').value = '';
  renderSheetPage();
});

let sheetTypeTab = 'prepaid';
function renderSheetPage(){
  // Rebuilding the table's HTML on every edit (needed so derived columns like Final Price
  // stay in sync) was silently resetting the horizontal scroll position to something
  // unpredictable — editing a cell far to the right (like Payment Method, one of the
  // rightmost columns) would visibly snap the table back, looking exactly like the rows
  // themselves had jumped. Saving and restoring both scroll axes around the rebuild fixes
  // this without needing to change how or when the table actually re-renders.
  const scrollWrap = document.querySelector('.sheet-tbl-wrap');
  const savedScrollLeft = scrollWrap?.scrollLeft;
  const savedScrollTop = scrollWrap?.scrollTop;
  const dupeGroupsRaw = getDuplicateGroups();
  const dupeGroupsForTabCount = dupeGroupsRaw.map(g=>[...g].sort((a,b)=> new Date(customerJoinDate(b)||0)-new Date(customerJoinDate(a)||0)))
    .sort((a,b)=> new Date(customerJoinDate(b[0])||0)-new Date(customerJoinDate(a[0])||0));
  const tabs = [
    {key:'all', label:'custtab.all', n:DB.customers.length},
    {key:'prepaid', label:'custtab.prepaid', n:DB.customers.filter(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='prepaid';}).length},
    {key:'postpaid', label:'custtab.postpaid', n:DB.customers.filter(c=>{const a=activeSubscriptionFor(c.id); return a && a.type==='postpaid';}).length},
    {key:'inactive', label:'custtab.inactive', n:DB.customers.filter(c=>!activeSubscriptionFor(c.id)).length},
    {key:'dupes', label:'custtab.dupes', n:dupeGroupsForTabCount.reduce((n,g)=>n+g.length,0)},
  ];
  document.getElementById('sheetTypeTabs').innerHTML = tabs.map(tb=>`<button class="chip-tab ${sheetTypeTab===tb.key?'active':''} ${tb.key==='dupes'&&tb.n?'chip-tab-warn':''}" data-sheettab="${tb.key}">${t(tb.label)} <span class="n">${tb.n}</span></button>`).join('');
  document.querySelectorAll('[data-sheettab]').forEach(b=> b.addEventListener('click', ()=>{ sheetTypeTab=b.dataset.sheettab; renderSheetPage(); }));

  // nationality filter options — only populate once, preserving whatever's selected
  const natSel = document.getElementById('sheetNationalityFilter');
  { const prev = natSel.value; natSel.innerHTML = `<option value="">${t('filter.allNationalities')}</option>` + NATIONALITIES.map(n=>`<option value="${n}">${n}</option>`).join(''); natSel.value = prev; }
  const ratingSel = document.getElementById('sheetRatingFilter');
  { const prev = ratingSel.value; ratingSel.innerHTML = `<option value="">${t('filter.allRatings')}</option>` + [5,4,3,2,1].map(r=>`<option value="${r}">${'★'.repeat(r)}</option>`).join(''); ratingSel.value = prev; }
  // Prepaid tab: Carrier type filter · Postpaid tab: Partner company filter · other tabs: rating.
  // A real filter now (it used to hide rows after drawing, so the customer count ignored it).
  const extraSel = document.getElementById('sheetExtraFilter');
  const extraOn = sheetTypeTab==='prepaid' || sheetTypeTab==='postpaid';
  ratingSel.style.display = extraOn ? 'none' : '';
  extraSel.style.display = extraOn ? '' : 'none';
  if(extraOn){
    if(ratingSel.value) ratingSel.value = '';
    const key = sheetTypeTab==='prepaid' ? 'svcCarrierType' : 'partnerCompany';
    const opts = [...new Set(DB.services.filter(x=>x.type===sheetTypeTab).map(x=>String(x[key]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    const allLabel = sheetTypeTab==='prepaid' ? (LANG==='zh'?'全部运营商类型':'All carrier types') : (LANG==='zh'?'全部合作公司':'All partner companies');
    const html = `<option value="">${allLabel}</option>` + opts.map(o=>`<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('');
    if(extraSel.dataset.sig !== sheetTypeTab+'|'+LANG+'|'+html.length){ extraSel.innerHTML = html; extraSel.dataset.sig = sheetTypeTab+'|'+LANG+'|'+html.length; }
    extraSel.value = sheetExtraFilterVals[sheetTypeTab] || '';
  }
  const extraFilter = extraOn ? (sheetExtraFilterVals[sheetTypeTab] || '') : '';
  const natFilter = natSel.value;
  const ratingFilter = ratingSel.value;
  const recentFilter = document.getElementById('sheetRecentFilter').value;
  const search = (document.getElementById('sheetSearch').value||'').toLowerCase();
  const sortOrder = document.getElementById('sheetSortOrder').value;
  const dateFrom = document.getElementById('sheetDateFrom').value;
  const dateTo = document.getElementById('sheetDateTo').value;
  // visibly highlights the date-range pill whenever it's actively filtering, so it's never
  // silently left on and forgotten — the same kind of confusion that's happened before with
  // other filters left set from an earlier search
  document.getElementById('sheetDateRangePill').classList.toggle('active', !!(dateFrom || dateTo));
  if(window.dateRangeLabel) dateRangeLabel(); // the one-button range picker's text

  // Inactive / Duplicate / All don't have a single "current plan" to show in the
  // editable-spreadsheet format the way Prepaid/Postpaid do — those tabs render a simpler,
  // read-only summary table instead of the editable financial columns, sharing the same
  // filter values above.
  if(sheetTypeTab==='inactive' || sheetTypeTab==='dupes' || sheetTypeTab==='all'){
    renderSheetSimpleView(sheetTypeTab, dupeGroupsForTabCount, {natFilter, ratingFilter, recentFilter, search, dateFrom, dateTo, sortOrder});
    if(scrollWrap && savedScrollLeft!==undefined){
      scrollWrap.scrollLeft = savedScrollLeft;
      scrollWrap.scrollTop = savedScrollTop;
    }
    return;
  }

  let rows = DB.customers.map(c=>({c, svc:activeSubscriptionFor(c.id)})).filter(({svc})=> svc && svc.type===sheetTypeTab);
  rows = rows.filter(({c, svc})=>{
    if(natFilter && c.nationality!==natFilter) return false;
    if(ratingFilter && String(c.rating)!==ratingFilter) return false;
    // check THIS ROW'S service activation date, not the customer's overall join date —
    // a customer's record can be created at a very different time than a specific service
    // shown here (e.g. imported historical data), so those two dates can genuinely differ
    if(dateFrom || dateTo){ if(!matchesDateRange(svc.activationDate, dateFrom, dateTo)) return false; }
    else if(recentFilter){ if(!matchesRecentFilter(svc.activationDate, recentFilter)) return false; }
    if(search && !customerSearchHit(c, search, svc)) return false;
    if(extraFilter && String((sheetTypeTab==='prepaid' ? svc.svcCarrierType : svc.partnerCompany)||'').trim()!==extraFilter) return false;
    if(sortOrder==='u19' && !isUnder19(c)) return false;
    if(sortOrder==='unpaid' && !(customerUnpaid(c) > 0)) return false;
    return true;
  })
  .sort((a,b)=>{
    if(sortOrder==='unpaid') return customerUnpaid(b.c) - customerUnpaid(a.c); // biggest first
    if(sortOrder==='u19') return String(a.c.dob).localeCompare(String(b.c.dob)); // oldest first = turns 19 soonest
    if(sortOrder==='az') return a.c.name.localeCompare(b.c.name);
    if(sortOrder==='za') return b.c.name.localeCompare(a.c.name);
    // default: newest ACTIVATION DATE first — matches what's actually shown in the
    // Activation Date column. Previously sorted by the customer's overall record date
    // instead, which is a different thing (e.g. a customer whose record is from months
    // ago but who recharged today) — the table's default order looked wrong because it
    // didn't match the column people were actually looking at.
    return new Date(b.svc.activationDate||0)-new Date(a.svc.activationDate||0);
  });
  document.getElementById('sheetCount').textContent = `${rows.length} ${LANG==='zh'?'位客户':'customers'}${sortOrder==='u19'?(LANG==='zh'?' · 未满19岁':' under 19'):''}${sortOrder==='unpaid'?(LANG==='zh'?` · 未收款 ${fmtWon(rows.reduce((a,r)=>a+customerUnpaid(r.c),0))}`:` with unpaid balance · ${fmtWon(rows.reduce((a,r)=>a+customerUnpaid(r.c),0))}`):''}`;
  const u19 = sortOrder==='u19';
  const unpaid = sortOrder==='unpaid';

  /* Column order (2026-11-11): what staff check first comes first — name, phone, then
     Company / Carrier type and the plan-length tag (prepaid) or plan name / partner
     (postpaid), then dates and status. Rarely-filled fields (plan type, ID…) move right.
     Cells carry data-col so filters never depend on a column's position. */
  const usedCell = svc => sheetReadonlyCell((usedDaysFor(svc)??'—')+(usedDaysFor(svc)!==null?(LANG==='zh'?' 天':' d'):''));
  // same pill colours as the Status column in the other tables: green in contract, orange in
  // the last 7 days, red expired (prepaid), calm blue over contract (postpaid keeps working)
  const statusCell = svc => {
    const txt = contractStatusTextFor(svc, true);
    if(!txt || !svc.expiryDate) return sheetReadonlyCell('—');
    const rem = daysBetween(todayISO(), svc.expiryDate);
    const cls = rem < 0 ? (svc.type==='postpaid' ? 'pill-blue' : 'pill-red') : rem <= 7 ? 'pill-orange' : 'pill-green';
    return `<span class="pill ${cls} sheet-status">${escapeHtml(txt)}</span>`;
  };
  const nameCell = c => `<td class="name-cell sheet-name" title="${escapeHtml(c.name)}" style="cursor:pointer;" data-open-customer="${c.id}"><span class="avatar">${initials(c.name)}</span><span class="name-text">${escapeHtml(c.name)}</span><button class="copy-name-btn" data-copy-name="${c.id}" title="${t('btn.copyName')}" aria-label=\"${t('btn.copyName')}\"></button></td>`;
  const u19Head = u19 ? `<th>${t('col.u19')}</th>` : unpaid ? `<th>${t('col.outstanding')}</th>` : '';
  const prepaidHead = `<th class="sheet-name-th">${t('col.customer')}</th>${u19Head}<th>${t('f.phone')}</th><th>${t('f.company')}</th><th>${t('f.svcCarrierType')}</th><th>${LANG==='zh'?'套餐':'Plan'}</th>
    <th>${t('f.activationDate')}</th><th>${t('f.expiryDate')}</th><th>${t('col.contractStatus')}</th><th>${t('f.usedDays')}</th><th>${t('f.durationDays')}</th>
    <th>${t('f.price')}</th><th>${t('f.discount')}</th><th>${t('f.finalPrice')}</th><th>${t('f.paymentMethod')}</th><th>${t('f.planType')}</th>
    <th>${t('f.idType')}</th><th>${t('f.idNumber')}</th><th>${t('f.dob')}</th><th>${t('f.nationality')}</th><th>${t('f.years')}</th><th>${t('f.occupation')}</th><th>${t('f.handlerName')}</th><th>${t('f.simType')}</th>`;
  const postpaidHead = `<th class="sheet-name-th">${t('col.customer')}</th>${u19Head}<th>${t('f.phone')}</th><th>${t('f.plan')}</th><th>${t('f.company')}</th><th>${t('f.partnerCompany')}</th><th>${t('f.svcCarrierType')}</th>
    <th>${t('f.activationDate')}</th><th>${t('f.expiryDate')}</th><th>${t('col.contractStatus')}</th><th>${t('f.usedDays')}</th><th>${t('f.contractLength')}</th><th>${t('freeze.colHeader')}</th>
    <th>${t('f.monthlyFee')}</th><th>${t('f.expectedProfit')}</th><th>${t('f.actualProfit')}</th><th>${t('f.usimFee')}</th><th>${t('f.discountPerMonth')}</th><th>${t('f.discountMonths')}</th><th>${t('f.netExpectedProfit')}</th><th>${t('f.actualIncome')}</th>
    <th>${t('f.planType')}</th><th>${t('f.dob')}</th><th>${t('f.nationality')}</th><th>${t('f.years')}</th><th>${t('f.occupation')}</th><th>${t('f.handlerName')}</th><th>${t('f.simType')}</th>`;

  document.getElementById('sheetTable').innerHTML = `<thead><tr>${sheetTypeTab==='prepaid'?prepaidHead:postpaidHead}</tr></thead><tbody>${
    rows.length ? rows.map(({c,svc})=>{
      const planTypeCell = `<td>${sheetPillCell('customer',c.id,'planType',c.planType,['신규가입','번호이동','명의변경','기간연장','선불전환'], t('f.planType'))}</td>`;
      if(sheetTypeTab==='prepaid'){
        const finalPrice = Math.max(0, (Number(svc.price)||0) - (Number(svc.discount)||0));
        return `<tr>${nameCell(c)}${u19 ? u19Cell(c) : unpaid ? unpaidCell(customerUnpaid(c)) : ''}
          <td>${sheetTextCell('customer',c.id,'phone',c.phone,'text')}</td>
          <td data-col="company">${sheetPillCell('service',svc.id,'company',svc.company,PREPAID_COMPANIES, t('f.company'))}</td>
          <td data-col="svcCarrierType">${sheetPillCell('service',svc.id,'svcCarrierType',svc.svcCarrierType,POSTPAID_CARRIER_TYPES, t('f.svcCarrierType'))}</td>
          <td>${sheetPlanTagHtml(svc)}</td>
          <td>${sheetTextCell('service',svc.id,'activationDate',svc.activationDate,'date')}</td>
          <td>${sheetTextCell('service',svc.id,'expiryDate',svc.expiryDate,'date')}</td>
          <td>${statusCell(svc)}</td>
          <td>${usedCell(svc)}</td>
          <td>${sheetTextCell('service',svc.id,'durationDays',svc.durationDays,'number')}</td>
          <td>${sheetTextCell('service',svc.id,'price',svc.price,'number')}</td>
          <td>${sheetTextCell('service',svc.id,'discount',svc.discount,'number')}</td>
          <td>${sheetReadonlyCell(fmtWon(finalPrice))}</td>
          <td>${splitOf(svc) ? `<span class="split-pills" title="${escapeHtml(payLabel(svc))}">${splitOf(svc).map(p=> `<span class="sheet-pill" style="background:${sheetColorFor(PAYMENT_METHODS,p.m).bg};color:${sheetColorFor(PAYMENT_METHODS,p.m).fg}">${escapeHtml(p.m)} <small>${fmtWon(p.w)}</small></span>`).join('')}</span>` : sheetPillCell('service',svc.id,'paymentMethod',svc.paymentMethod,PAYMENT_METHODS, t('f.paymentMethod'))}</td>
          ${planTypeCell}
          <td>${sheetPillCell('customer',c.id,'idType',c.idType,['ARC','Passport'], t('f.idType'))}</td>
          <td>${sheetTextCell('customer',c.id,'idNumber',c.idNumber,'text')}</td>
          <td>${sheetTextCell('customer',c.id,'dob',c.dob,'date')}</td>
          <td>${sheetPillCell('customer',c.id,'nationality',c.nationality,NATIONALITIES, t('f.nationality'))}</td>
          <td>${sheetTextCell('customer',c.id,'years',stayLeftRounded(c),'number')}</td>
          <td>${sheetTextCell('customer',c.id,'occupation',c.occupation,'text')}</td>
          <td>${sheetPillCell('customer',c.id,'handlerName',c.handlerName,STAFF_MEMBERS, t('f.handlerName'))}</td>
          <td>${sheetPillCell('service',svc.id,'simType',svc.simType,SIM_TYPES, t('f.simType'))}</td>
        </tr>`;
      }
      const frozenNow = isServiceCurrentlyFrozen(svc);
      return `<tr${frozenNow ? ' style="background:#EFF6FF;"' : ''}>${nameCell(c)}${u19 ? u19Cell(c) : unpaid ? unpaidCell(customerUnpaid(c)) : ''}
        <td>${sheetTextCell('customer',c.id,'phone',c.phone,'text')}</td>
        <td>${svc.plan ? `<span class="plan-name-chip">${escapeHtml(svc.plan)}</span>` : sheetReadonlyCell('—')}</td>
        <td data-col="company">${sheetPillCell('service',svc.id,'company',svc.company,POSTPAID_COMPANIES, t('f.company'))}</td>
        <td data-col="partnerCompany">${sheetPillCell('service',svc.id,'partnerCompany',svc.partnerCompany,POSTPAID_PARTNER_COMPANIES, t('f.partnerCompany'))}</td>
        <td data-col="svcCarrierType">${sheetPillCell('service',svc.id,'svcCarrierType',svc.svcCarrierType,POSTPAID_CARRIER_TYPES, t('f.svcCarrierType'))}</td>
        <td>${sheetTextCell('service',svc.id,'activationDate',svc.activationDate,'date')}</td>
        <td>${sheetTextCell('service',svc.id,'expiryDate',svc.expiryDate,'date')}</td>
        <td>${statusCell(svc)}</td>
        <td>${usedCell(svc)}</td>
        <td>${sheetPillCell('service',svc.id,'durationDays',svc.durationDays?String(svc.durationDays):'',POSTPAID_CONTRACT_DAYS.map(String), t('f.contractLength'))}</td>
        <td>${frozenNow ? `<button class="btn btn-sm" style="background:#2563EB;color:#fff;border:none;" data-freeze-toggle="${svc.customerId}">${uiIcon('freeze')}${t('btn.unfreezeSim')}</button>` : sheetReadonlyCell('—')}</td>
        <td>${sheetTextCell('service',svc.id,'monthlyFee',svc.monthlyFee,'number')}</td>
        <td>${sheetTextCell('service',svc.id,'expectedProfit',svc.expectedProfit,'number')}</td>
        <td>${sheetTextCell('service',svc.id,'actualProfit',svc.actualProfit,'number')}</td>
        <td>${sheetTextCell('service',svc.id,'usimFee',svc.usimFee,'number')}</td>
        <td>${sheetTextCell('service',svc.id,'discountPerMonth',svc.discountPerMonth,'number')}</td>
        <td>${sheetTextCell('service',svc.id,'discountMonths',svc.discountMonths,'number')}</td>
        <td>${sheetReadonlyCell(fmtWon(expectedIncomeFor(svc)))}</td>
        <td>${sheetReadonlyCell(svc.actualProfit ? fmtWon(netProfitFor(svc)) : '—')}</td>
        ${planTypeCell}
        <td>${sheetTextCell('customer',c.id,'dob',c.dob,'date')}</td>
        <td>${sheetPillCell('customer',c.id,'nationality',c.nationality,NATIONALITIES, t('f.nationality'))}</td>
        <td>${sheetTextCell('customer',c.id,'years',stayLeftRounded(c),'number')}</td>
        <td>${sheetTextCell('customer',c.id,'occupation',c.occupation,'text')}</td>
        <td>${sheetPillCell('customer',c.id,'handlerName',c.handlerName,STAFF_MEMBERS, t('f.handlerName'))}</td>
        <td>${sheetPillCell('service',svc.id,'simType',svc.simType,SIM_TYPES, t('f.simType'))}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="28">${emptyState()}</td></tr>`
  }</tbody>`;
  document.getElementById('sheetTable').querySelectorAll('[data-open-customer]').forEach(el=>{
    el.addEventListener('click', ()=> openCustomerDetail(el.getAttribute('data-open-customer')));
  });
  document.getElementById('sheetTable').querySelectorAll('[data-copy-name]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.stopPropagation(); // otherwise this click also bubbles up and opens the customer's detail page
      copyCustomerNameToClipboard(btn.getAttribute('data-copy-name'), btn);
    });
  });
  document.getElementById('sheetTable').querySelectorAll('[data-freeze-toggle]').forEach(el=>{
    el.addEventListener('click', e=>{
      e.stopPropagation();
      const custId = el.getAttribute('data-freeze-toggle');
      unfreezeSim(custId, false); // asks for the customer's name, then redraws Sheet View
    });
  });
  if(scrollWrap && savedScrollLeft!==undefined){
    scrollWrap.scrollLeft = savedScrollLeft;
    scrollWrap.scrollTop = savedScrollTop;
    // the browser's own scroll-anchoring can override a same-tick assignment right after
    // this much DOM changed all at once — re-applying one frame later makes it stick
    requestAnimationFrame(()=>{ scrollWrap.scrollLeft = savedScrollLeft; scrollWrap.scrollTop = savedScrollTop; });
  }
}
/* Simple read-only table for Sheet View's Inactive / Duplicate tabs — these show WHY a
   customer has no active plan or which records look duplicated, not editable financial
   columns, so they don't fit the same shape as the Prepaid/Postpaid sheet. */
/* Prepaid plan-length tag for Sheet View — same rule as the profile (Recharge = a 30-day
   plan bought with the Recharge button or priced ₩36,000 / ₩36,300, except SAFARBAYEV BERIK),
   plus 15-day plans. Read-only: the editable length is the "Contract length (days)" column. */
function sheetPlanTagHtml(svc){
  if(!svc || svc.type!=='prepaid') return sheetReadonlyCell('—');
  const lab = planLengthLabel(svc);
  const d = Number(svc.durationDays);
  return lab ? `<span class="plan-tag ${lab[0]}" style="margin-left:0">${escapeHtml(lab[1])}</span>` : sheetReadonlyCell(d ? d+(LANG==='zh'?' 天':' days') : '—');
}
/* Under-19 view (Sheet View → Sort → "Under 19 only"): age and the date the customer turns 19 */
/* Unpaid balance = selling price − received, for every service except plans that were
   replaced (same rule as the dashboard's "Outstanding total", so the list adds up to it). */
function unpaidOf(s){ if(!s || (isSubscriptionType(s.type) && s.isActive===false)) return 0; return Math.max(0, (Number(s.sellingPrice)||0) - (Number(s.received)||0)); }
function customerUnpaid(c){ return customerServices(c.id).reduce((a,s)=>a+unpaidOf(s),0); }
function unpaidCell(amount){ return `<td><span class="pill pill-red">${fmtWon(amount)}</span></td>`; }
function isUnder19(c){ const a = calcAge(c && c.dob); return a!==null && a < 19; }
function turns19Date(dob){ return isIsoDate(dob) ? (Number(dob.slice(0,4))+19)+dob.slice(4,10) : ''; }
function u19Cell(c){
  const a = calcAge(c.dob), d = turns19Date(c.dob);
  if(a===null) return `<td>${sheetReadonlyCell('—')}</td>`;
  const days = d ? daysBetween(todayISO(), d) : null;
  const soon = days!==null && days <= 30;
  return `<td><span class="pill ${soon?'pill-orange':'pill-gray'}" title="${escapeHtml(d)}">${a} · ${LANG==='zh'?'满19岁 ':'19 on '}${escapeHtml(d)}${days!==null?` (${days}${LANG==='zh'?'天':'d'})`:''}</span></td>`;
}
const sheetExtraFilterVals = {prepaid:'', postpaid:''}; // remembered per tab
function renderSheetSimpleView(tab, dupeGroups, filters){
  const {natFilter, ratingFilter, recentFilter, search, dateFrom, dateTo, sortOrder} = filters;
  const u19 = sortOrder==='u19' && tab!=='dupes';
  const unpaid = sortOrder==='unpaid' && tab!=='dupes';
  const isDupeView = tab==='dupes';
  const isAllView = tab==='all';
  const groupIndexById = {};
  if(isDupeView) dupeGroups.forEach((g,i)=> g.forEach(c=> groupIndexById[c.id]=i));

  let list;
  if(isDupeView){
    list = dupeGroups.flat();
  } else if(isAllView){
    list = DB.customers; // every customer regardless of type or active/inactive status —
    // exists specifically so search isn't scoped to whichever tab happens to be open
  } else {
    list = DB.customers.filter(c=>!activeSubscriptionFor(c.id));
  }
  list = list.filter(c=>{
    if(natFilter && c.nationality!==natFilter) return false;
    if(ratingFilter && String(c.rating)!==ratingFilter) return false;
    // check the customer's most recent service activation date (whether or not it's still
    // active), not their overall record-creation date — same fix already applied to the
    // Prepaid/Postpaid tabs. A customer's record can be created long before a specific
    // service on it (e.g. converting from prepaid to postpaid today), so those two dates
    // genuinely differ and "Added: today" needs to mean "something happened today", not
    // "this customer record itself is new".
    if(dateFrom || dateTo || recentFilter){
      const svcs = customerServices(c.id);
      const mostRecentDate = svcs.length ? [...svcs].sort((a,b)=> new Date(b.activationDate||0)-new Date(a.activationDate||0))[0].activationDate : null;
      const relevantDate = mostRecentDate || customerJoinDate(c);
      if(dateFrom || dateTo){ if(!matchesDateRange(relevantDate, dateFrom, dateTo)) return false; }
      else if(!matchesRecentFilter(relevantDate, recentFilter)) return false;
    }
    if(search && !customerSearchHit(c, search, activeSubscriptionFor(c.id))) return false;
    return true;
  });
  if(u19) list = list.filter(isUnder19).sort((a,b)=> String(a.dob).localeCompare(String(b.dob)));
  else if(unpaid) list = list.filter(c=>customerUnpaid(c)>0).sort((a,b)=> customerUnpaid(b)-customerUnpaid(a));
  else if(!isDupeView) list.sort((a,b)=> new Date(customerJoinDate(b)||0)-new Date(customerJoinDate(a)||0));

  document.getElementById('sheetCount').textContent = isDupeView
    ? `${dupeGroups.length} ${LANG==='zh'?'组重复 · 共':'duplicate groups · '} ${list.length} ${LANG==='zh'?'位客户 · 按姓名或电话匹配':'customers involved · matched by name or phone'}`
    : `${list.length} ${LANG==='zh'?'位客户':'customers'}${u19?(LANG==='zh'?' · 未满19岁':' under 19'):''}${unpaid?(LANG==='zh'?` · 未收款 ${fmtWon(list.reduce((a,c)=>a+customerUnpaid(c),0))}`:` with unpaid balance · ${fmtWon(list.reduce((a,c)=>a+customerUnpaid(c),0))}`):''}`;

  const head = `<th>${t('col.customer')}</th>${u19?`<th>${t('col.u19')}</th>`:unpaid?`<th>${t('col.outstanding')}</th>`:''}<th>${t('f.phone')}</th><th>${t('f.nationality')}</th><th>${t('f.idType')}</th>
    <th>${isDupeView ? t('col.dupeReason') : (isAllView ? t('col.status') : t('col.contractStatus'))}</th><th>${t('col.recentActivity')}</th><th>${t('col.dateAdded')}</th><th>${t('col.rating')}</th><th></th>`;
  const rowsHtml = list.length ? list.map(c=>{
    const svcs = customerServices(c.id);
    const active = activeSubscriptionFor(c.id);
    const recent = [...svcs].sort((a,b)=> new Date(b.activationDate||0)-new Date(a.activationDate||0))[0];
    const groupBand = isDupeView ? (groupIndexById[c.id]%2===0 ? 'dupe-band-a' : 'dupe-band-b') : '';
    let statusCell;
    if(isDupeView){
      const group = dupeGroups[groupIndexById[c.id]];
      const isNewestInGroup = group[0].id === c.id;
      const sameName = group.filter(x=>x.id!==c.id).some(x=>x.name.trim().toLowerCase()===c.name.trim().toLowerCase());
      const samePhone = c.phone && group.filter(x=>x.id!==c.id).some(x=>x.phone===c.phone);
      const reasons = [sameName?t('dupe.reasonName'):null, samePhone?t('dupe.reasonPhone'):null].filter(Boolean).join(' + ');
      statusCell = `<td><span class="pill pill-red">${reasons||t('dupe.reasonName')}</span></td>`;
      var mergeBtn = isNewestInGroup ? `<button class="btn btn-sm btn-primary" data-merge-group="${groupIndexById[c.id]}" title="${LANG==='zh'?'将本组其他重复客户合并到这条最新记录中':'Merge the other duplicates in this group into this newest record'}">${uiIcon('merge')}${t('btn.merge')}</button> ` : '';
    } else if(isAllView){
      statusCell = active
        ? `<td><span class="pill ${active.type==='prepaid'?'pill-orange':'pill-blue'}">${t('opt.'+active.type+'Short')}</span></td>`
        : `<td><span class="pill pill-gray">${t('custtab.inactive')}</span></td>`;
      var mergeBtn = '';
    } else {
      const reasonTxt = recent && recent.changeReason==='cancelled' ? t('reason.cancelled') : (LANG==='zh'?'未续约':'Not renewed');
      const endedOn = recent && (recent.endedAt || recent.expiryDate);
      const daysAgo = endedOn ? daysBetween(endedOn, todayISO()) : null;
      statusCell = `<td><span style="color:var(--red);font-weight:700;font-size:12px;">${recent ? reasonTxt+(daysAgo!==null && daysAgo>=0 ? (LANG==='zh'?` · ${daysAgo}天前`:` · ${daysAgo}d ago`) : '') : '—'}</span></td>`;
      var mergeBtn = '';
    }
    return `<tr class="row-click ${groupBand}" data-open-customer="${c.id}">
      <td class="name-cell" title="${escapeHtml(c.name)}"><span class="avatar">${initials(c.name)}</span><span class="name-text">${escapeHtml(c.name)}</span><button class="copy-name-btn" data-copy-name="${c.id}" title="${t('btn.copyName')}" aria-label=\"${t('btn.copyName')}\"></button></td>${u19 ? u19Cell(c) : unpaid ? unpaidCell(customerUnpaid(c)) : ''}
      <td>${escapeHtml(c.phone||'—')}</td>
      <td><span class="cell-ellipsis">${escapeHtml(c.nationality)}</span></td>
      <td>${c.idType?t('idtype.'+c.idType):'—'}</td>
      ${statusCell}
      <td>${recent? t('type.'+recent.type) : '—'}</td>
      <td class="nowrap">${fmtDate(customerJoinDate(c))}</td>
      <td>${'★'.repeat(c.rating||0)}<span style="color:#DADEEA">${'★'.repeat(5-(c.rating||0))}</span></td>
      <td style="white-space:nowrap;">${mergeBtn}<button class="btn btn-sm btn-ghost" data-open-customer="${c.id}">${t('btn.view')}</button></td>
    </tr>`;
  }).join('') : `<tr><td colspan="9">${isDupeView ? emptyStateDupes() : emptyState()}</td></tr>`;

  document.getElementById('sheetTable').innerHTML = `<thead><tr>${head}</tr></thead><tbody>${rowsHtml}</tbody>`;
  document.getElementById('sheetTable').querySelectorAll('[data-open-customer]').forEach(el=>{
    el.addEventListener('click', ()=> openCustomerDetail(el.getAttribute('data-open-customer')));
  });
  document.getElementById('sheetTable').querySelectorAll('[data-copy-name]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      copyCustomerNameToClipboard(btn.getAttribute('data-copy-name'), btn);
    });
  });
  document.getElementById('sheetTable').querySelectorAll('[data-merge-group]').forEach(el=>{
    el.addEventListener('click', (e)=>{ e.stopPropagation(); mergeDuplicateGroup(dupeGroups[Number(el.dataset.mergeGroup)].map(c=>c.id)); renderSheetPage(); });
  });
}

const REFERRALS_KEY = ['friend','school','online','walk_in','agent','other'];
const REFERRALS_LABEL = {zh:{friend:'朋友介绍',school:'学校',online:'线上广告',walk_in:'路过进店',agent:'中介合作',other:'其他'},en:{friend:'Friend referral',school:'School',online:'Online ad',walk_in:'Walk-in',agent:'Agent partner',other:'Other'}};
const SERVICE_TYPES = ['prepaid','postpaid','porting','transfer','topup','cancel'];
const STATUSES = ['active','payment_pending','docs_pending','expiring_soon','expired','cancelled','superseded'];
const PAY_METHODS = ['cash','transfer','card','kakaopay','other'];
/* 프리티텔레콤 (Preeti Telecom) 업무구분 — plan/registration type shown in the "New customer" form */
const PLAN_TYPES = [['신규가입','plantype.new'],['번호이동','plantype.mnp'],['명의변경','plantype.transfer'],['기간연장','plantype.extend'],['선불전환','plantype.convert']];
/* fixed values used when auto-printing the Preeti Telecom prepaid application form */
const PREETI_FIXED_ADDRESS = '대전시 동구 동대전로 171';
const PREETI_FIXED_PLAN = '3개월 충전';
const PREETI_FIELD_FONT_SIZE = 10;
const CHANGE_REASONS = ['new','upgraded_to_postpaid','plan_change','cancelled','switched_carrier','expired_natural','other'];

function uid(prefix){ return prefix+'_'+Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-4); }
/* Local calendar date (the store's own clock), NOT UTC. toISOString() is UTC, which in
   Korea (UTC+9) still reads as yesterday until 9 am — that made early-morning signups get
   yesterday's activation date and shifted "due today" by a day. */
function pad2(n){ return String(n).padStart(2,'0'); }
function localISO(d){ return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate()); }
function todayISO(){ return localISO(new Date()); }
/* "YYYY-MM" for the month that is `offset` months from the current local month. Built from
   local year/month parts — new Date(y,m,1).toISOString() lands on the previous day in UTC
   for Korea, which silently shifted every month bucket back by one. */
function localMonthKey(offset){ const n=new Date(); const d=new Date(n.getFullYear(), n.getMonth()+(offset||0), 1); return d.getFullYear()+'-'+pad2(d.getMonth()+1); }
/* Adds whole days to an ISO date string using UTC arithmetic on both ends, so the result
   never depends on the computer's time zone. */
function addDaysISO(iso, days){ const d = new Date(String(iso).slice(0,10)+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+Number(days||0)); return d.toISOString().slice(0,10); }
function daysBetween(a,b){ return Math.round((new Date(b)-new Date(a))/86400000); }
/* "This month" means the current calendar month specifically (e.g. all of August), not a
   rolling 30-day window — those are genuinely different things: on August 27th, "last 30
   days" reaches back into late July, which isn't what "this month" means to someone
   reading it. The other options (today/7 days/30 days) stay as rolling windows, since
   those are correctly understood as rolling. */
function matchesRecentFilter(dateStr, recentFilter){
  if(!recentFilter) return true;
  if(!dateStr) return false;
  if(recentFilter==='thisMonth') return dateStr.slice(0,7)===todayISO().slice(0,7);
  return daysBetween(dateStr, todayISO())<=Number(recentFilter);
}
/* Custom activation-date range filter — a separate, more precise alternative to the preset
   "Added: today/7 days/etc." dropdown above. When either end of the range is set, it takes
   over from the preset entirely (rather than both applying together, which could silently
   over-restrict results if someone forgot a preset was still selected — the exact kind of
   confusion that's come up here before). Either end can be left blank for an open range. */
function matchesDateRange(dateStr, dateFrom, dateTo){
  if(!dateFrom && !dateTo) return true;
  if(!dateStr) return false;
  if(dateFrom && dateStr<dateFrom) return false;
  if(dateTo && dateStr>dateTo) return false;
  return true;
}
/* Whole calendar months elapsed since a date, used for "customer has passed 6/8/12 months" filters. */
function monthsSince(dateStr){
  if(!dateStr || !isIsoDate(dateStr)) return null;
  const d = new Date(dateStr), now = new Date();
  let months = (now.getFullYear()-d.getFullYear())*12 + (now.getMonth()-d.getMonth());
  if(now.getDate() < d.getDate()) months--;
  return Math.max(0, months);
}
function fmtDate(d){ if(!d) return '—'; if(!isIsoDate(d)) return '—'; return d.slice(0,10); }
/* Raw ISO dates ("2026-06-03") are fine in dense tables where quick scanning/sorting
   matters, but on the customer profile — where someone is actually reading, not scanning
   a spreadsheet — "Jun 3, 2026" is faster to actually parse at a glance. Kept as a
   separate function rather than changing fmtDate everywhere, since Sheet View and other
   dense table contexts are better served by the compact ISO form. */
function fmtDateHuman(d){
  if(!d || !isIsoDate(d)) return '—';
  const dt = new Date(d+'T00:00:00');
  if(isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString(LANG==='zh'?'zh-CN':'en-US', {year:'numeric', month:'short', day:'numeric'});
}
function fmtWon(n){ n = Math.round(Number(n)||0); return '₩'+n.toLocaleString('en-US'); }
/* Age from a YYYY-MM-DD birth date. Reads the year/month/day straight from the text (not via
   new Date(), which treats it as UTC midnight and can land on the previous day in some time
   zones), and compares with today's LOCAL date. */
function calcAge(dob){ if(!dob || !isIsoDate(dob)) return null; const y=+dob.slice(0,4), mo=+dob.slice(5,7), dd=+dob.slice(8,10); if(!y || mo<1 || mo>12 || dd<1 || dd>31) return null; const now=new Date(); let age = now.getFullYear()-y; const m = (now.getMonth()+1)-mo; if(m<0 || (m===0 && now.getDate()<dd)) age--; return age; }
/* The date someone turns `years` old, as YYYY-MM-DD. Built with UTC on both ends so it never
   shifts by a day: the old new Date(y,m,d).toISOString() put the 19th birthday one day early in
   Korea (local midnight is still the day before in UTC). A 29 Feb birthday rolls to 1 Mar in a
   non-leap year. */
function birthdayAtAgeISO(dob, years){ if(!dob || !isIsoDate(dob)) return ''; const d = new Date(Date.UTC(+dob.slice(0,4)+Number(years||0), +dob.slice(5,7)-1, +dob.slice(8,10))); return isNaN(d.getTime()) ? '' : d.toISOString().slice(0,10); }
function escapeHtml(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function isIsoDate(s){ return typeof s==='string' && /^\d{4}-\d{2}-\d{2}/.test(s); }
/* Real-world spreadsheets store dates in all kinds of formats — Excel serials, "2026/2/23",
   "2026年5月24日 星期日", etc. Parse whatever we're given into a clean ISO YYYY-MM-DD string,
   or '' if it truly can't be understood, rather than storing garbage that breaks date math later. */
function parseFlexibleDate(v){
  if(v===null || v===undefined || v==='') return '';
  // a Date object here is a local calendar date (e.g. made by Excel/SheetJS) — read its LOCAL
  // parts; toISOString() is UTC and gave the previous day in Korea
  if(v instanceof Date && !isNaN(v.getTime())) return localISO(v);
  if(typeof v === 'number' && isFinite(v)){
    // Excel serial date (days since 1899-12-30)
    const ms = Math.round((v - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0,10);
  }
  let s = String(v).trim();
  if(!s) return '';
  // strip trailing weekday text like "星期日" / "(星期日)" / "Sunday"
  s = s.replace(/[\(（]?星期[一二三四五六日天][\)）]?/g,'').trim();
  s = s.replace(/\b(sun|mon|tue|wed|thu|fri|sat)(day)?\b/gi,'').trim();
  let m = s.match(/^(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日?/);
  if(m) return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  m = s.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if(m) return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if(m){
    // Ambiguous D/M/Y vs M/D/Y formats — this app is used in Korea, where dates are
    // written day-first (or as YYYY-MM-DD), never in the US month-first style, so that's
    // the default assumption here. But if one of the two numbers is over 12, it can only
    // be a day regardless of position, so that case is resolved unambiguously either way —
    // "05/03/2026" defaults to 5th of March, while something like "15/03/2026" or
    // "03/15/2026" is read correctly regardless of which position the 15 is in.
    let day = Number(m[1]), month = Number(m[2]);
    if(month > 12 && day <= 12){ [day, month] = [month, day]; } // e.g. "03/15/2026" (US-style) — 15 can only be the day
    return `${m[3]}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  }
  // last resort for text like "Dec 5, 2026" — the browser reads that as a LOCAL date, so take
  // its local parts (toISOString() turned it into Dec 4 in Korea)
  const d = new Date(s);
  if(!isNaN(d.getTime())) return localISO(d);
  return '';
}
/* Korean-style 6-digit birth date (YYMMDD), e.g. "040728" -> 2004-07-28.
   Falls back to parseFlexibleDate for anything that isn't exactly 6 digits. */
function parseDobFlexible(v){
  const s = String(v==null?'':v).trim();
  if(/^\d{6}$/.test(s)){
    const yy = Number(s.slice(0,2));
    const curYY = Number(String(new Date().getFullYear()).slice(2));
    const century = yy <= curYY+5 ? '20' : '19';
    return `${century}${s.slice(0,2)}-${s.slice(2,4)}-${s.slice(4,6)}`;
  }
  return parseFlexibleDate(v);
}
/* ID expiry typed like the birth date: 6 digits YYMMDD, always 20YY (an ID expiry is never
   in the 1900s) — "290101" → 2029-01-01. Anything else falls back to parseFlexibleDate, so
   "2029-01-01" or "2029/1/1" still work. */
function parseExpiryFlexible(v){
  const s = String(v==null?'':v).trim();
  if(/^\d{6}$/.test(s)){
    const iso = `20${s.slice(0,2)}-${s.slice(2,4)}-${s.slice(4,6)}`;
    const d = new Date(iso+'T00:00:00Z');
    return (!isNaN(d.getTime()) && d.toISOString().slice(0,10)===iso) ? iso : '';
  }
  return parseFlexibleDate(v);
}
function initials(name){ if(!name) return '?'; const p=name.trim().split(/\s+/); return (p[0][0]+(p[1]?p[1][0]:'')).toUpperCase(); }

/* One-time (per-load, cheap) repair pass: fixes any dates that were stored in a non-ISO
   format by an earlier version of the importer (e.g. "2026年5月24日 星期日"), which otherwise
   silently break date math (NaN days-left) and date-badge rendering. Only touches fields that
   aren't already valid ISO dates, and only saves if something actually changed. */
function repairInvalidDates(db){
  let changed = false;
  (db.customers||[]).forEach(c=>{
    if(c.dob && !isIsoDate(c.dob)){ const fixed = parseDobFlexible(c.dob); if(fixed!==c.dob){ c.dob = fixed; changed = true; } }
    if(c.idExpiry && !isIsoDate(c.idExpiry)){ const fixed = parseFlexibleDate(c.idExpiry); if(fixed!==c.idExpiry){ c.idExpiry = fixed; changed = true; } }
  });
  (db.services||[]).forEach(s=>{
    if(s.activationDate && !isIsoDate(s.activationDate)){ const fixed = parseFlexibleDate(s.activationDate) || todayISO(); if(fixed!==s.activationDate){ s.activationDate = fixed; changed = true; } }
    if(s.expiryDate && !isIsoDate(s.expiryDate)){ const fixed = parseFlexibleDate(s.expiryDate); if(fixed!==s.expiryDate){ s.expiryDate = fixed; changed = true; } }
  });
  if(changed) saveDB(db);
}
/* Corrects createdAt values that were wrongly stamped with a push date instead of being
   left blank — this happened for any customer whose earliest known activity (a service's
   activation date) is BEFORE their stored createdAt, which is only possible if createdAt
   was set incorrectly (a customer can't have a service before becoming a customer). Nulling
   it out lets customerJoinDate() correctly fall back to that earlier, real date instead. */
function repairJoinDates(db){
  let changed = false;
  (db.customers||[]).forEach(c=>{
    if(!c.createdAt) return;
    const svcs = (db.services||[]).filter(s=>s.customerId===c.id).map(s=>s.activationDate).filter(isIsoDate).sort();
    if(svcs.length && svcs[0] < String(c.createdAt).slice(0,10)){
      c.createdAt = null;
      changed = true;
    }
  });
  if(changed) saveDB(db);
}
/* Fills in a missing expiry date for any service that has both an activation date and a
   duration but no expiry — this is exactly what happened to a large batch of imported
   customers whose spreadsheet had no explicitly-labeled "expiry date" column that the
   importer could recognize. Every "days remaining / expired / over contract" calculation in
   the app depends on expiryDate, so this one gap was silently breaking that everywhere for
   those customers until fixed here. */
function repairMissingExpiryDates(db){
  let changed = false;
  (db.services||[]).forEach(s=>{
    if(!s.expiryDate && s.activationDate && isIsoDate(s.activationDate) && s.durationDays){
      const d = new Date(s.activationDate); d.setDate(d.getDate()+Number(s.durationDays));
      s.expiryDate = d.toISOString().slice(0,10);
      changed = true;
    }
  });
  if(changed) saveDB(db);
}
/* One-time repair for prepaid services whose Expiry Date doesn't actually match Activation
   Date + Duration — e.g. a customer showing "30 days" but an expiry date 3 months out.
   Root cause: the general Excel importer used to trust the sheet's own "Expiry Date" column
   whenever present, even when it disagreed with the sheet's Contract Days column (a very
   common spreadsheet mistake — that cell left stale from an older plan or template). The
   importer itself is now fixed to always compute from activation+duration, but customers
   already imported before that fix still carry the bad expiry date, so this repairs them
   retroactively. Frozen services are skipped — a freeze legitimately pushes expiryDate
   beyond activation+duration on purpose, so a "mismatch" there isn't a bug. */
function repairMismatchedPrepaidExpiry(db){
  let changed = 0;
  (db.services||[]).forEach(s=>{
    if(s.type!=='prepaid') return;
    if(!s.activationDate || !isIsoDate(s.activationDate) || !s.durationDays || !s.expiryDate) return;
    if(s.freezes && s.freezes.length) return; // freezes legitimately shift expiry, don't touch
    const correct = expectedExpiryOf(s); // an early recharge carries its leftover days (carryDays)
    if(s.expiryDate !== correct){
      s.expiryDate = correct;
      changed++;
    }
  });
  if(changed) saveDB(db);
  return changed;
}

/* Partner company names were shortened on 2026-11-10: "LG本社" → "LG", "SK本社" → "SK".
   Renames only that one field on records still using an old name (also catches imports of
   older Excel files). Nothing else on the record changes and nothing is deleted. */
const PARTNER_RENAMES = {'LG本社':'LG', 'SK本社':'SK'};
function renamePartnerCompanies(db){
  let changed = false;
  (db.services||[]).forEach(s=>{
    const v = s.partnerCompany==null ? '' : String(s.partnerCompany).trim();
    if(PARTNER_RENAMES[v]){ s.partnerCompany = PARTNER_RENAMES[v]; changed = true; }
  });
  if(changed) saveDB(db);
}
function loadDB(){
  try{
    const raw = localStorage.getItem(DB_KEY);
    if(raw){
      const db = JSON.parse(raw);
      if(!db.templates) db.templates = [];
      if(!db.reminderState) db.reminderState = {};
      dropDeletedPlans(db);
      ensurePreetiTemplate(db);
      migrateIdChangeTemplatePairs(db);
      repairInvalidDates(db);
      repairActiveSubscriptions(db);
      repairJoinDates(db);
      repairMissingExpiryDates(db);
      renamePartnerCompanies(db);
      // repairMismatchedPrepaidExpiry() used to run here on every load and silently force
      // expiry = activation + contract days. When the stored contract days were the wrong
      // ones (e.g. an import that read a "days used" column as the plan length), it cut real
      // 3-month plans down to 1 month, and it also undid any expiry date staff corrected by
      // hand. Mismatches are now only REPORTED in Import / Export → Data check, never changed
      // automatically.
      return db;
    }
  }catch(e){}
  // Fresh install: start completely empty — no demo customers. The only default is the
  // built-in Preeti print template itself, which isn't customer data, just a form to print on.
  const empty = {customers:[], services:[], templates:[], reminderState:{}, meta:{createdAt:Date.now()}};
  ensurePreetiTemplate(empty);
  saveDB(empty);
  return empty;
}
function saveDB(db){
  saveDBToLocalStorage(db);
  scheduleServerSync();
}
/* localStorage has a hard size cap per browser (commonly 5-10MB) — a real customer base of
   hundreds of records plus print templates (which embed real scanned images as base64 data,
   often the single largest contributor) can exceed it. Without this safety net, a quota
   error here would throw and block whatever action triggered the save — including, as
   happened, the unlock flow itself. Falls back to caching without templates (the biggest
   and least time-critical piece — they're always available again on the next server pull)
   rather than losing the ability to work locally at all. */
function saveDBToLocalStorage(db){
  try{
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }catch(err){
    console.warn('Local cache write failed (likely storage quota), retrying without print templates:', err.message);
    try{
      localStorage.setItem(DB_KEY, JSON.stringify({...db, templates:[]}));
    }catch(err2){
      console.warn('Local cache write still failed even without templates — continuing with in-memory data only for this session:', err2.message);
    }
  }
}
// DB starts as a harmless empty placeholder — NOT loaded from localStorage yet. This is
// intentional: real (or previously-cached) customer data must never sit in memory before
// the lock screen is passed, even briefly. The real load happens explicitly, only after
// someone unlocks with the server + password, or deliberately chooses to skip and work
// with a blank local session (see the lock screen wiring in js/10-start.js).
let DB = {customers:[], services:[], templates:[], reminderState:{}, meta:{createdAt:Date.now()}};

/* ============================================================
   OPTIONAL SERVER SYNC — off by default. When configured, this keeps a shared PostgreSQL
   database (via the local API server) in sync with this browser's data, so multiple store
   computers can share one dataset. When NOT configured, the app behaves exactly as it always
   has: localStorage only. loadDB()/saveDB() above are untouched in their local behavior —
   this layer only ever ADDS a background push/pull on top, and always fails silently
   (falling back to local data) if the server is unreachable, so a store computer that's
   offline or a laptop away from the store keeps working normally.
   ============================================================ */
// No default and off by default — a fresh browser that's never had the server address
// entered shows nothing but local/demo data. Sync only starts once someone deliberately
// types in the server address and enables it; that choice is then remembered per-browser.
function getServerUrl(){ return (localStorage.getItem(SERVER_URL_KEY)||'').replace(/\/$/,''); }
function setServerUrl(url){ localStorage.setItem(SERVER_URL_KEY, (url||'').replace(/\/$/,'')); }
function isSyncEnabled(){ return localStorage.getItem(SYNC_ENABLED_KEY)==='1' && !!getServerUrl(); }
function setSyncEnabled(on){ localStorage.setItem(SYNC_ENABLED_KEY, on?'1':'0'); }
function getLastSync(){ return localStorage.getItem(LAST_SYNC_KEY) || ''; }
function getApiKey(){ return localStorage.getItem(API_KEY_STORAGE_KEY) || ''; }
function setApiKey(key){ localStorage.setItem(API_KEY_STORAGE_KEY, key||''); }
// every request to the server includes this header — the server rejects anything without
// the matching key, so only devices that have been deliberately given this key can read or
// change customer data, even if someone else is on the same store WiFi
function authHeaders(extra){ return Object.assign({'X-API-Key': getApiKey()}, extra||{}); }

async function testServerConnection(url){
  const base = (url||'').replace(/\/$/,'');
  if(!base) return {ok:false, error: LANG==='zh'?'请先输入服务器地址':'Please enter a server address'};
  try{
    const res = await fetch(base+'/api/health', {method:'GET'});
    if(!res.ok) return {ok:false, error:`HTTP ${res.status}`};
    const data = await res.json();
    return {ok: !!data.ok};
  }catch(err){
    return {ok:false, error: err.message || String(err)};
  }
}

// Pushes the current in-memory dataset to the server. Debounced so rapid consecutive saves
// (e.g. typing in Sheet View) batch into one request instead of one per keystroke.
// Blocks any automatic push while the app is loading and about to reconcile with the server
// for the first time this session. Without this, a repair function firing during loadDB()
// (using the LOCAL, possibly stale cache) could push that stale data to the server before
// the corrective initial pull ever gets a chance to run — this is exactly what silently
// undid a "Format Data" wipe from another computer once: the wiped computer's server state
// was correct for a moment, then a second computer's stale local cache got auto-repaired,
// auto-pushed, and the old data came right back.
let suppressAutoPush = false;
function scheduleServerSync(){
  if(!isSyncEnabled() || suppressAutoPush) return;
  clearTimeout(syncTimer);
  // marks a push as "owed" the moment something changes, not just while the request is
  // actually in flight — see hasPendingOrInFlightPush()'s comment for why this matters
  pushPending = true;
  // 400ms — short enough that changes reach the server almost immediately, while still
  // batching truly rapid-fire edits (e.g. typing in Sheet View) into one request instead
  // of one per keystroke. Previously 1000ms, which was part of why sync felt sluggish.
  syncTimer = setTimeout(pushToServer, 400);
}
/* Whether a push is scheduled-but-not-yet-sent, OR actually in flight right now. The
   background poll (every 15s) checks this before pulling — a pull fully replaces
   DB.customers/DB.services with whatever the server currently has, so if it runs while a
   recent local edit hasn't reached the server yet, that edit gets silently overwritten by
   the server's still-stale copy of the data. This is exactly what was happening: someone
   would edit one cell (scheduling a push 400ms later), immediately edit a second cell, and
   if the 15s poll happened to land in that narrow window, the first edit would vanish —
   revealed only when the second cell's own re-render displayed the now-reverted data. */
function hasPendingOrInFlightPush(){ return pushPending || pushInFlight; }
// Persistent "not connected" banner — only shown when sync is actually turned ON but a
// recent attempt failed (an unexpected disconnection), never for someone who deliberately
// chose to work locally (Skip / sync off), since that's an intentional, not broken, state.
function setOfflineBanner(show, errorMsg){
  const el = document.getElementById('offlineBanner');
  if(!el) return;
  if(show && isSyncEnabled()){
    document.getElementById('offlineBannerText').textContent = LANG==='zh'
      ? `未连接到服务器，更改仅保存在本机，其他电脑暂时看不到${errorMsg?'（'+errorMsg+'）':''}`
      : `Not connected to the server — changes are only saving on this computer, other computers won't see them yet${errorMsg?' ('+errorMsg+')':''}`;
    el.style.display = '';
  } else {
    el.style.display = 'none';
  }
}
// Checks the server's own schema self-check (added after a real outage where the database
// was missing columns the server code expected — every sync silently failed for as long as
// nobody happened to check the database directly in psql). Surfaced right in the app instead
// of a server console log nobody's watching, since the server runs headless in the background.
async function checkServerSchema(){
  const base = getServerUrl();
  if(!base) return;
  try{
    const res = await fetch(base+'/api/health', {method:'GET'});
    const data = await res.json();
    const el = document.getElementById('offlineBanner');
    if(data.schemaOk === false){
      document.getElementById('offlineBannerText').textContent = LANG==='zh'
        ? `服务器数据库需要更新（缺少字段：${data.missingColumns.join(', ')}）— 请在服务器电脑上重新运行 schema.sql，部分功能可能无法正常保存`
        : `Server database needs an update (missing: ${data.missingColumns.join(', ')}) — re-run schema.sql on the server computer, some data may not save correctly until then`;
      el.style.display = '';
    }
    // if schema IS ok, deliberately don't touch the banner here — it may already correctly
    // be showing/hiding based on connection status from the pull that triggered this check
  }catch(err){
    // silent — this is a supplementary check; a failure here shouldn't itself alarm anyone,
    // the regular connection check already covers "can't reach the server at all"
  }
}
/* ---------- change-only sync ----------
   syncBaseline remembers, per record id, exactly what the SERVER holds (as of the last pull
   or successful push, this session only). A push sends only records that differ from it.
   Why: pushing the whole database meant a computer that hadn't pulled for a few seconds
   re-uploaded its OLD copy of every customer — overwriting another computer's newer edits
   and bringing back customers that had just been deleted. /api/sync only upserts (it never
   deletes anything missing from a push), so sending fewer records is always safe. */
let syncBaseline = null; // {customers, services, templates, reminders: Map<id,json>} — null = not reconciled yet
// templates/reminders parts may be null (not known yet) → those are then sent whole, as before
function recordMap(list){ const m = new Map(); (list||[]).forEach(r=>{ if(r && r.id) m.set(r.id, JSON.stringify(r)); }); return m; }
function setSyncBaselineFrom(customers, services){
  const prev = syncBaseline || {};
  syncBaseline = {customers: recordMap(customers), services: recordMap(services), templates: prev.templates||null, reminders: prev.reminders||null};
}
/* Server's "templates version" code from the last full download (needs the updated
   snapshot.js; stays null with an older server, which keeps the old full-download behaviour). */
let templatesVersionSeen = null;
function changedRecords(list, baseMap){ return baseMap ? (list||[]).filter(r=> r && r.id && baseMap.get(r.id)!==JSON.stringify(r)) : (list||[]).slice(); }
/* Server copy wins EXCEPT for records changed on this computer since the last sync — those
   are kept (and pushed next). Records deleted on another computer (on the server baseline,
   untouched here, gone from the server) correctly disappear. */
function mergeServerWithLocalEdits(localList, serverList, baseMap){
  const dirty = new Map();
  (localList||[]).forEach(r=>{ if(r && r.id && baseMap.get(r.id)!==JSON.stringify(r)) dirty.set(r.id, r); });
  const out = (serverList||[]).map(r=> dirty.has(r.id) ? dirty.get(r.id) : r);
  const onServer = new Set((serverList||[]).map(r=>r.id));
  dirty.forEach((r,id)=>{ if(!onServer.has(id)) out.push(r); });
  return {list: out, kept: dirty.size};
}
/* Customers deleted here whose server delete hasn't been confirmed yet (offline, server
   off). Kept in this browser and retried, and filtered out of every pull meanwhile — so a
   deleted customer no longer reappears after the next pull. */
const PENDING_DELETES_KEY = 'himobile_pending_deletes';
function getPendingDeletes(){ try{ const a = JSON.parse(localStorage.getItem(PENDING_DELETES_KEY)||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function setPendingDeletes(a){ try{ if(a.length) localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(a)); else localStorage.removeItem(PENDING_DELETES_KEY); }catch(e){} }
async function retryPendingDeletes(){
  const ids = getPendingDeletes();
  for(const id of ids){ await deleteCustomerOnServer(id); }
}
async function pushToServer(opts){
  const base = getServerUrl();
  if(!base){ pushPending = false; return {ok:false, error:'no server configured'}; }
  pushPending = false; // no longer just "scheduled" — the request is starting now
  pushInFlight = true;
  try{
    const full = !!(opts && opts.full) || !syncBaseline;
    const custs = full ? DB.customers.slice() : changedRecords(DB.customers, syncBaseline.customers);
    const svcs = full ? DB.services.slice() : changedRecords(DB.services, syncBaseline.services);
    // exactly what is being sent, captured now — the record may change again while in flight
    const sentC = custs.map(r=>[r.id, JSON.stringify(r)]);
    const sentS = svcs.map(r=>[r.id, JSON.stringify(r)]);
    // Print templates hold scanned images (~400 KB for the Preeti form alone) — they used to
    // be re-uploaded with EVERY save. routes/sync.js upserts each template on its own and
    // ignores ones not sent, so only new/edited templates are sent now. Same for reminder
    // statuses (each key is its own row on the server).
    const tplBase = (!full && syncBaseline && syncBaseline.templates) || null;
    const tpls = tplBase ? changedRecords(DB.templates, tplBase) : (DB.templates||[]).slice();
    const sentT = tpls.map(r=>[r.id, JSON.stringify(r)]);
    const remBase = (!full && syncBaseline && syncBaseline.reminders) || null;
    const rems = {};
    Object.entries(DB.reminderState||{}).forEach(([k,v])=>{ if(!remBase || remBase.get(k)!==v) rems[k] = v; });
    const res = await fetch(base+'/api/sync', {
      method:'POST',
      headers: authHeaders({'Content-Type':'application/json'}),
      body: JSON.stringify({customers: custs, services: svcs, templates: tpls, reminderState: rems}),
    });
    if(res.status===401) throw new Error(LANG==='zh'?'密钥不正确，请检查服务器同步设置':'Incorrect API key — check server sync settings');
    if(!res.ok) throw new Error('HTTP '+res.status);
    const result = await res.json();
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    updateSyncStatusUI();
    setOfflineBanner(false);
    // the server processes each record independently now, so most records can succeed even
    // if a few specific ones fail — log it for debugging, but don't toast here since this
    // function also runs silently in the background after every save; the explicit "Push
    // now" button handler surfaces this to the user itself
    const failedCount = (result.failedCustomers?.length||0) + (result.failedServices?.length||0);
    if(failedCount > 0) console.warn('Some records failed to sync:', result.failedCustomers, result.failedServices);
    // the server now holds what was sent — except records it reported as failed, which stay
    // "changed" so they're retried on the next push
    const failedIds = new Set([...(result.failedCustomers||[]), ...(result.failedServices||[])].map(f=> (f && typeof f==='object') ? (f.id||f.customerId||'') : f));
    const failedTplIds = new Set((result.failedTemplates||[]).map(f=> (f && typeof f==='object') ? f.id : f));
    if(!syncBaseline) syncBaseline = {customers:new Map(), services:new Map(), templates:null, reminders:null};
    if(!syncBaseline.templates) syncBaseline.templates = new Map();
    if(!syncBaseline.reminders) syncBaseline.reminders = new Map();
    sentC.forEach(([id,json])=>{ if(!failedIds.has(id)) syncBaseline.customers.set(id, json); });
    sentS.forEach(([id,json])=>{ if(!failedIds.has(id)) syncBaseline.services.set(id, json); });
    sentT.forEach(([id,json])=>{ if(!failedTplIds.has(id)) syncBaseline.templates.set(id, json); });
    Object.entries(rems).forEach(([k,v])=> syncBaseline.reminders.set(k, v));
    if(sentT.length) templatesVersionSeen = null; // our own change → next background check fetches templates once
    return {ok:true, failedCustomers: result.failedCustomers, failedServices: result.failedServices, sentCustomers: sentC.length, sentServices: sentS.length};
  }catch(err){
    // silent by design: a store computer that's briefly offline, or the server not running
    // yet, should never interrupt someone mid-task — local data keeps working regardless
    console.warn('Server sync failed, continuing with local data only:', err.message);
    updateSyncStatusUI(err.message);
    setOfflineBanner(true, err.message);
    return {ok:false, error: err.message};
  }finally{
    pushInFlight = false;
  }
}
// Pulls the server's current dataset and replaces the in-memory DB with it — used once at
// boot (if sync is on) so this computer starts from whatever the other computers last saved,
// and available as a manual "Pull latest" action too.
async function pullFromServer(opts){
  const base = getServerUrl();
  if(!base) return {ok:false, error:'no server configured'};
  // "light" = the 15-second background check: asks for the templates' version code instead
  // of the template images themselves. Only used once a version code has been seen (i.e.
  // the server has the updated snapshot.js); otherwise it's a normal full download.
  const light = !!(opts && opts.light) && templatesVersionSeen!==null;
  try{
    // Without an explicit timeout, an unreachable server (wrong network, server PC off,
    // firewall) leaves fetch() hanging for a very long time with zero feedback — the
    // unlock button just sits there disabled and nothing visibly happens. 10 seconds is
    // long enough for a slow local network, short enough that a genuinely unreachable
    // server surfaces a clear error instead of looking like the app has frozen.
    const controller = new AbortController();
    const timeoutId = setTimeout(()=> controller.abort(), 10000);
    let res;
    try{
      res = await fetch(base+'/api/snapshot'+(light?'?templates=version':''), {method:'GET', headers: authHeaders(), signal: controller.signal});
    } finally {
      clearTimeout(timeoutId);
    }
    if(res.status===401) throw new Error(LANG==='zh'?'密钥不正确，请检查服务器同步设置':'Incorrect API key — check server sync settings');
    if(!res.ok) throw new Error('HTTP '+res.status);
    const data = await res.json();
    const gotTemplates = Array.isArray(data.templates);
    // templates changed on the server since we last downloaded them → get everything once
    if(light && !gotTemplates && data.templatesVersion && data.templatesVersion!==templatesVersionSeen) return pullFromServer();
    if(data.templatesVersion && gotTemplates) templatesVersionSeen = data.templatesVersion;
    const serverCustomers = data.customers || [];
    const serverServices = data.services || [];
    let keptLocalEdits = 0;
    if(syncBaseline){
      // already reconciled this session → don't let the pull wipe edits made here that
      // haven't reached the server yet (e.g. typed while this request was in flight)
      const mc = mergeServerWithLocalEdits(DB.customers, serverCustomers, syncBaseline.customers);
      const ms = mergeServerWithLocalEdits(DB.services, serverServices, syncBaseline.services);
      DB.customers = mc.list; DB.services = ms.list; keptLocalEdits = mc.kept + ms.kept;
    } else {
      // first pull of the session: the server is the truth (local cache may be stale)
      DB.customers = serverCustomers;
      DB.services = serverServices;
    }
    setSyncBaselineFrom(serverCustomers, serverServices);
    const pendingDel = new Set(getPendingDeletes());
    if(pendingDel.size){
      DB.customers = DB.customers.filter(c=>!pendingDel.has(c.id));
      DB.services = DB.services.filter(s=>!pendingDel.has(s.customerId));
      retryPendingDeletes();
    }
    if(gotTemplates){
      const prevTplBase = syncBaseline && syncBaseline.templates;
      if(data.templates.length){
        // keep templates edited here that haven't reached the server yet
        DB.templates = prevTplBase ? mergeServerWithLocalEdits(DB.templates, data.templates, prevTplBase).list : data.templates;
      }
      syncBaseline.templates = recordMap(data.templates);
    } // (light check with unchanged version: local templates are already current — keep them)
    if(data.reminderState){
      const prevRem = syncBaseline && syncBaseline.reminders;
      if(prevRem){
        const merged = {...data.reminderState};
        Object.entries(DB.reminderState||{}).forEach(([k,v])=>{ if(prevRem.get(k)!==v) merged[k] = v; }); // local, not yet pushed
        DB.reminderState = merged;
      } else {
        DB.reminderState = data.reminderState;
      }
      syncBaseline.reminders = new Map(Object.entries(data.reminderState));
    }
    dropDeletedPlans(DB);
    ensurePreetiTemplate(DB);
    migrateIdChangeTemplatePairs(DB);
    repairInvalidDates(DB);
    repairActiveSubscriptions(DB);
    repairJoinDates(DB);
    repairMissingExpiryDates(DB);
    renamePartnerCompanies(DB);
    // (no automatic expiry rewrite here any more — see loadDB)
    saveDBToLocalStorage(DB); // safe against storage-quota errors — a caching failure here
    // must never block the unlock/pull itself, since the real data was already successfully
    // retrieved from the server and is correctly sitting in memory at this point
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    setOfflineBanner(false);
    checkServerSchema(); // don't block the pull on this — just surface a warning if it's stale
    if(keptLocalEdits) scheduleServerSync(); // send the kept local edits up
    return {ok:true, keptLocalEdits};
  }catch(err){
    const message = err.name==='AbortError'
      ? (LANG==='zh'?'连接超时——请确认设备已连接到店内网络，且服务器电脑已开机':'Connection timed out — check that this device is on the store\'s network and the server computer is turned on')
      : err.message;
    console.warn('Could not reach server on load, using local data:', message);
    setOfflineBanner(true, message);
    return {ok:false, error: message};
  }
}
// Deletes a customer on the server too (cascades to their services automatically, via the
// database's foreign key). This is necessary because /api/sync is deliberately upsert-only
// (it never removes anything missing from a push, to protect against accidental data loss
// from an incomplete sync payload) — so a customer removed only from local state would keep
// reappearing after every pull unless this explicit delete also runs. Used by both "Delete
// customer" and merging duplicates (which removes the older, folded-in record).
async function deleteCustomerOnServer(id){
  if(syncBaseline) syncBaseline.customers.delete(id);
  if(!isSyncEnabled()) return {ok:true};
  const base = getServerUrl();
  const pend = getPendingDeletes(); if(!pend.includes(id)){ pend.push(id); setPendingDeletes(pend); }
  try{
    const res = await fetch(base+'/api/customers/'+id, {method:'DELETE', headers: authHeaders()});
    if(!res.ok && res.status!==404) throw new Error('HTTP '+res.status);
    setPendingDeletes(getPendingDeletes().filter(x=>x!==id));
    setOfflineBanner(false);
    return {ok:true};
  }catch(err){
    console.warn('Could not delete customer on the server — it may reappear after the next pull until this succeeds:', err.message);
    setOfflineBanner(true, err.message);
    return {ok:false, error: err.message};
  }
}
function updateSyncStatusUI(errorMsg){
  const el = document.getElementById('syncStatusText');
  if(!el) return;
  const pill = document.getElementById('syncStatusPill');
  const setPill = (cls, txt)=>{ if(pill){ pill.className = 'io-sync-pill '+cls; pill.textContent = txt; } };
  if(!isSyncEnabled()){ el.textContent = LANG==='zh'?'未启用服务器同步':'Server sync is off'; setPill('off', LANG==='zh'?'未连接':'Off'); return; }
  if(errorMsg){ el.textContent = (LANG==='zh'?'同步失败（使用本地数据）：':'Sync failed (using local data): ')+errorMsg; setPill('bad', LANG==='zh'?'同步失败':'Sync problem'); return; }
  const last = getLastSync();
  el.textContent = last ? (LANG==='zh'?'最近同步：':'Last synced: ')+new Date(last).toLocaleString() : (LANG==='zh'?'尚未同步':'Not synced yet');
  setPill('ok', last ? (LANG==='zh'?'已连接 · ':'Connected · ')+new Date(last).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : (LANG==='zh'?'已连接':'Connected'));
}


/* ---------------- modal plumbing ----------------
   Here (not in 07-app.js) because files 04 and 06 hand it to buttons while they load. */
function closeAllModals(){ document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('show')); if(window.refreshCustomerForms) refreshCustomerForms(); }
