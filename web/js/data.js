/* =====================================================================
   ميزان برو — Double-Entry Accounting Engine, Store, Tafqeet & Reports
   Sign convention: +d = مدين (Debit), -d = دائن (Credit)
   Every single journal entry in a single currency sums to exactly 0.
   ===================================================================== */

const STORE_KEY = 'mizan_pro_v1';
const LEGACY_KEY = 'acc1';

const ACC_TYPES = {
  cust:  { label: 'العملاء', icon: 'users', tone: 'info', normal: 1 },
  supp:  { label: 'الموردون', icon: 'truck', tone: 'warn', normal: -1 },
  cash:  { label: 'الصناديق والبنوك', icon: 'wallet', tone: 'in', normal: 1 },
  sale:  { label: 'المبيعات والإيرادات', icon: 'trendUp', tone: 'in', normal: -1 },
  buy:   { label: 'المشتريات', icon: 'cart', tone: 'out', normal: 1 },
  exp:   { label: 'المصاريف', icon: 'scissors', tone: 'out', normal: 1 },
  emp:   { label: 'الموظفون', icon: 'briefcase', tone: 'info', normal: 1 },
  asset: { label: 'الأصول الثابتة', icon: 'bank', tone: 'in', normal: 1 }
};

const SYS_TYPES = {
  cap:  { label: 'رأس المال وحقوق الملكية', normal: -1 },
  fx:   { label: 'صرف العملات', normal: -1 },
  comm: { label: 'إيرادات العمولات', normal: -1 },
  tax:  { label: 'ضريبة القيمة المضافة', normal: -1 },
  disc: { label: 'الخصم المسموح به', normal: 1 }
};

const PNL_TYPES = new Set(['sale', 'comm', 'buy', 'exp', 'disc']);

const TX_META = {
  'سند قبض':       { prefix: 'RV',  icon: 'arrowDown', tone: 'in',   cat: 'voucher' },
  'سند صرف':       { prefix: 'PV',  icon: 'arrowUp',   tone: 'out',  cat: 'voucher' },
  'فاتورة بيع':    { prefix: 'INV', icon: 'invoice',   tone: 'in',   cat: 'invoice' },
  'فاتورة شراء':   { prefix: 'PUR', icon: 'cart',      tone: 'out',  cat: 'invoice' },
  'مرتجع بيع':     { prefix: 'SRT', icon: 'returnIco', tone: 'out',  cat: 'return' },
  'مرتجع شراء':    { prefix: 'PRT', icon: 'returnIco', tone: 'in',   cat: 'return' },
  'قيد':           { prefix: 'JV',  icon: 'journal',   tone: 'info', cat: 'journal' },
  'قيد متعدد':     { prefix: 'JV',  icon: 'journal',   tone: 'info', cat: 'journal' },
  'حوالة':         { prefix: 'REM', icon: 'send',      tone: 'info', cat: 'remit' },
  'صرف عملة':      { prefix: 'FX',  icon: 'swap',      tone: 'warn', cat: 'fx' },
  'رصيد افتتاحي':  { prefix: 'OB',  icon: 'scale',     tone: 'info', cat: 'opening' }
};

const CUR_NAMES = {
  'ر.ي': { sing: 'ريال يمني', sub: 'فلس' },
  'ر.س': { sing: 'ريال سعودي', sub: 'هللة' },
  '$':   { sing: 'دولار أمريكي', sub: 'سنت' },
  'د.إ': { sing: 'درهم إماراتي', sub: 'فلس' },
  '€':   { sing: 'يورو', sub: 'سنت' }
};

function defaultState() {
  return {
    version: 2,
    settings: {
      companyName: 'منشأتك التجارية',
      companySub: 'نظام محاسبي متكامل',
      companyPhone: '',
      companyAddr: '',
      taxNo: '',
      defaultTaxPct: 0,
      defaultCountryCode: '967',
      currencies: ['ر.ي', 'ر.س', '$'],
      ratesToBase: { 'ر.ي': 1, 'ر.س': 142, '$': 535 }, // editable exchange rates
      pinHash: '',
      hideBalances: false,
      footerNote: 'شكراً لتعاملكم معنا'
    },
    cur: 'ر.ي',
    dark: false,
    no: 1,
    acc: [
      { id: 'box',  n: 'الصندوق الرئيسي', t: 'cash', p: '', note: 'النقدية بالخزنة الرئيسية' },
      { id: 'bank', n: 'الحساب البنكي / المحفظة', t: 'cash', p: '', note: 'البنك أو المحفظة الإلكترونية' },
      { id: 'sale', n: 'المبيعات', t: 'sale', p: '', note: 'إيرادات المبيعات الرئيسية' },
      { id: 'buy',  n: 'المشتريات', t: 'buy', p: '', note: 'تكلفة البضاعة والمشتريات' },
      { id: 'cap',  n: 'رأس المال', t: 'cap', p: '', note: 'حقوق الملكية والأرصدة الافتتاحية' },
      { id: 'fx',   n: 'فروقات وصرف العملات', t: 'fx', p: '', note: 'وسيط تحويل العملات' },
      { id: 'comm', n: 'إيرادات العمولات', t: 'comm', p: '', note: 'عمولات الحوالات والخدمات' },
      { id: 'tax',  n: 'ضريبة القيمة المضافة', t: 'tax', p: '', note: 'حساب الضريبة' },
      { id: 'disc', n: 'الخصم المسموح به', t: 'disc', p: '', note: 'خصومات المبيعات' }
    ],
    items: [],   // { id, name, sku, unit, cost, price, qty, minQty }
    tx: [],      // { id, no, ref, k, date, note, pay, method, party, items, sub, disc, taxPct, tax, total, paid, cur, l:[{a,d,c}], del, delAt, createdAt }
    docs: [],    // { id, k:'q'|'o', no, a, cur, date, validUntil, items, disc, taxPct, note, status }
    rem: []      // { id, t, date, accId, amt, cur, done, prio }
  };
}

let D = defaultState();

/* --- Helpers --- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const fmtRaw = n => {
  const v = round2(n || 0);
  if (Object.is(v, -0)) return '0';
  return v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
};
const fmt = (n, forceShow = false) => {
  if (!forceShow && D.settings.hideBalances) return '••••';
  return fmtRaw(n);
};
const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const addDays = (base, days) => {
  const dt = new Date(base + 'T00:00:00');
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};
const daysBetween = (d1, d2) => Math.floor((new Date(d2 + 'T00:00:00') - new Date(d1 + 'T00:00:00')) / 86400000);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const hashPin = pin => {
  let h = 2166136261;
  const s = 'mz$' + String(pin);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
};

/* --- Arabic Number to Words (تفقيط) --- */
function tafqeet(num, currency = D.cur) {
  const abs = Math.abs(round2(num || 0));
  const intPart = Math.floor(abs);
  const fracPart = Math.round((abs - intPart) * 100);
  const curInfo = CUR_NAMES[currency] || { sing: currency, sub: 'جزء' };

  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة',
    'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function below1000(n) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    const parts = [];
    if (h) parts.push(hundreds[h]);
    if (r > 0 && r < 20) parts.push(ones[r]);
    else if (r >= 20) {
      const o = r % 10, t = Math.floor(r / 10);
      if (o) parts.push(ones[o] + ' و' + tens[t]);
      else parts.push(tens[t]);
    }
    return parts.join(' و');
  }

  function convert(n) {
    if (n === 0) return 'صفر';
    const scales = [
      { v: 1e9, s: 'مليار', d: 'ملياران', p: 'مليارات' },
      { v: 1e6, s: 'مليون', d: 'مليونان', p: 'ملايين' },
      { v: 1e3, s: 'ألف',   d: 'ألفان',   p: 'آلاف' }
    ];
    let rem = n;
    const out = [];
    for (const sc of scales) {
      const q = Math.floor(rem / sc.v);
      if (q) {
        rem %= sc.v;
        if (q === 1) out.push(sc.s);
        else if (q === 2) out.push(sc.d);
        else if (q >= 3 && q <= 10) out.push(below1000(q) + ' ' + sc.p);
        else out.push(below1000(q) + ' ' + sc.s);
      }
    }
    if (rem) out.push(below1000(rem));
    return out.join(' و');
  }

  let res = 'فقط ' + convert(intPart) + ' ' + curInfo.sing;
  if (fracPart > 0) res += ' و' + convert(fracPart) + ' ' + curInfo.sub;
  return res + ' لا غير';
}

/* --- Load / Save / Migrate --- */
function ensureCoreAccounts(state) {
  const core = defaultState().acc;
  const ids = new Set(state.acc.map(a => a.id));
  for (const c of core) {
    if (!ids.has(c.id)) state.acc.push({ ...c });
  }
}

function migrateLegacy(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  if (raw.version >= 2 && raw.settings) {
    const merged = {
      ...base,
      ...raw,
      settings: { ...base.settings, ...raw.settings },
      items: Array.isArray(raw.items) ? raw.items : [],
      docs: Array.isArray(raw.docs) ? raw.docs : [],
      rem: Array.isArray(raw.rem) ? raw.rem : [],
      tx: Array.isArray(raw.tx) ? raw.tx : [],
      acc: Array.isArray(raw.acc) ? raw.acc : base.acc
    };
    ensureCoreAccounts(merged);
    merged.tx.forEach(t => { if (!t.ref) t.ref = makeRef(t.k, t.no); if (!t.cur && t.l && t.l[0]) t.cur = t.l[0].c; });
    return merged;
  }
  // Legacy acc1 format compatibility (from user's original HTML!)
  base.cur = raw.cur || 'ر.ي';
  base.dark = !!raw.dark;
  base.no = Number(raw.no) || 1;
  base.acc = (Array.isArray(raw.acc) ? raw.acc : []).map(a => ({
    id: a.id, n: a.n || 'حساب', t: a.t || 'exp', p: a.p || '', note: a.note || '', limit: 0
  }));
  ensureCoreAccounts(base);
  base.tx = (Array.isArray(raw.tx) ? raw.tx : []).map(x => ({
    id: x.id || uid(),
    no: Number(x.no) || 0,
    ref: makeRef(x.k || 'قيد', x.no || 0),
    k: x.k || 'قيد',
    date: x.date || today(),
    note: x.note || '',
    cur: (x.l && x.l[0] && x.l[0].c) || base.cur,
    l: Array.isArray(x.l) ? x.l.map(l => ({ a: l.a, d: Number(l.d) || 0, c: l.c || base.cur })) : [],
    del: !!x.del
  }));
  base.docs = (Array.isArray(raw.docs) ? raw.docs : []).map((d, i) => ({
    id: d.id || uid(), no: i + 1, k: d.k || 'q', a: d.a, cur: d.c || base.cur,
    date: d.date || today(), items: d.items || [], disc: 0, taxPct: 0, note: ''
  }));
  base.rem = (Array.isArray(raw.rem) ? raw.rem : []).map(r => ({
    id: r.id || uid(), t: r.t || '', date: r.date || today(), done: false, prio: 'normal'
  }));
  return base;
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (raw) D = migrateLegacy(JSON.parse(raw));
  } catch {
    D = defaultState();
  }
}

function saveStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(D));
    return true;
  } catch {
    toast('تعذر حفظ البيانات — مساحة التخزين ممتلئة', 'err');
    return false;
  }
}

function makeRef(kind, no) {
  const meta = TX_META[kind];
  const pfx = meta ? meta.prefix : 'TX';
  return `${pfx}-${String(no).padStart(4, '0')}`;
}

/* --- Query & Accounting Engine --- */
const getAcc = id => D.acc.find(a => a.id === id) || { id, n: 'حساب محذوف', t: 'exp', p: '' };
const getCurrencies = () => (D.settings.currencies && D.settings.currencies.length ? D.settings.currencies : ['ر.ي', 'ر.س', '$']);
const liveTx = () => D.tx.filter(x => !x.del);
const trashTx = () => D.tx.filter(x => x.del);
const cashAccounts = () => D.acc.filter(a => a.t === 'cash' && !a.archived);
const firstCashId = () => (cashAccounts()[0] || { id: 'box' }).id;
const accOpts = (...types) => D.acc
  .filter(a => !a.archived && (types.length ? types.includes(a.t) : true) && (ACC_TYPES[a.t] || SYS_TYPES[a.t]))
  .map(a => ({ id: a.id, n: a.n, t: a.t }));

const userAccOpts = (...types) => accOpts(...types).filter(a => ACC_TYPES[a.t] || (types.includes(a.t)));

function bal(accId, cur = D.cur, upToDate = null) {
  let s = 0;
  for (const tx of D.tx) {
    if (tx.del) continue;
    if (upToDate && tx.date > upToDate) continue;
    for (const l of tx.l) {
      if (l.a === accId && l.c === cur) s += Number(l.d) || 0;
    }
  }
  return round2(s);
}

function balAllCur(accId) {
  const m = {};
  for (const tx of D.tx) {
    if (tx.del) continue;
    for (const l of tx.l) {
      if (l.a === accId) m[l.c] = round2((m[l.c] || 0) + (Number(l.d) || 0));
    }
  }
  return m;
}

function typeTotal(type, cur = D.cur) {
  let s = 0;
  for (const a of D.acc) {
    if (a.t === type) s += bal(a.id, cur);
  }
  return round2(s);
}

function txDisplayAmount(tx) {
  if (typeof tx.total === 'number' && tx.total > 0) return tx.total;
  const pos = tx.l.filter(l => l.d > 0);
  return round2(pos.reduce((s, l) => s + Number(l.d), 0));
}

function txDisplayCurrency(tx) {
  return tx.cur || (tx.l && tx.l[0] && tx.l[0].c) || D.cur;
}

function postTx(kind, meta, lines) {
  const clean = lines.filter(l => Math.abs(Number(l.d)) > 0.0001).map(l => ({ a: l.a, d: round2(l.d), c: l.c }));
  // Verify double-entry equilibrium per currency!
  const byCur = {};
  for (const l of clean) byCur[l.c] = round2((byCur[l.c] || 0) + l.d);
  for (const [c, diff] of Object.entries(byCur)) {
    if (Math.abs(diff) > 0.01) {
      throw new Error(`القيد غير متوازن في عملة ${c} (الفرق: ${diff})`);
    }
  }
  const no = D.no++;
  const tx = {
    id: uid(),
    no,
    ref: makeRef(kind, no),
    k: kind,
    date: meta.date || today(),
    note: meta.note || '',
    pay: meta.pay || '',
    method: meta.method || '',
    party: meta.party || '',
    cur: meta.cur || (clean[0] && clean[0].c) || D.cur,
    items: meta.items || null,
    sub: meta.sub ?? null,
    disc: meta.disc ?? null,
    taxPct: meta.taxPct ?? null,
    tax: meta.tax ?? null,
    total: meta.total ?? null,
    paid: meta.paid ?? null,
    l: clean,
    del: false,
    createdAt: new Date().toISOString()
  };
  D.tx.push(tx);
  saveStore();
  return tx;
}

function applyStockChange(items, direction) {
  // direction: -1 removes stock (sale / purchase return), +1 adds stock (purchase / sales return)
  if (!Array.isArray(items)) return;
  for (const row of items) {
    if (!row.itemId) continue;
    const it = D.items.find(x => x.id === row.itemId);
    if (it) it.qty = round2((Number(it.qty) || 0) + direction * (Number(row.q) || 0));
  }
}

function reverseStockForTx(tx) {
  if (!tx.items) return;
  if (tx.k === 'فاتورة بيع' || tx.k === 'مرتجع شراء') applyStockChange(tx.items, 1);
  else if (tx.k === 'فاتورة شراء' || tx.k === 'مرتجع بيع') applyStockChange(tx.items, -1);
}

function reapplyStockForTx(tx) {
  if (!tx.items) return;
  if (tx.k === 'فاتورة بيع' || tx.k === 'مرتجع شراء') applyStockChange(tx.items, -1);
  else if (tx.k === 'فاتورة شراء' || tx.k === 'مرتجع بيع') applyStockChange(tx.items, 1);
}

/* --- Account Statement with Balance Brought Forward --- */
function statementData(accId, cur = D.cur, fromDate = '', toDate = '') {
  const txs = liveTx()
    .filter(x => x.l.some(l => l.a === accId && l.c === cur))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.no - b.no));

  let bf = 0;
  let totalDr = 0;
  let totalCr = 0;
  const rows = [];

  for (const x of txs) {
    const net = round2(x.l.filter(l => l.a === accId && l.c === cur).reduce((s, l) => s + Number(l.d), 0));
    if (fromDate && x.date < fromDate) {
      bf = round2(bf + net);
      continue;
    }
    if (toDate && x.date > toDate) continue;
    const dr = net > 0 ? net : 0;
    const cr = net < 0 ? -net : 0;
    totalDr = round2(totalDr + dr);
    totalCr = round2(totalCr + cr);
    rows.push({ tx: x, dr, cr, net });
  }

  let running = bf;
  for (const r of rows) {
    running = round2(running + r.net);
    r.bal = running;
  }

  return { bf, rows, totalDr, totalCr, closing: running };
}

/* --- Profit & Loss (Income Statement) --- */
function profitAndLoss(cur = D.cur, fromDate = '', toDate = '') {
  const map = {};
  for (const x of liveTx()) {
    if (fromDate && x.date < fromDate) continue;
    if (toDate && x.date > toDate) continue;
    for (const l of x.l) {
      if (l.c !== cur) continue;
      map[l.a] = round2((map[l.a] || 0) + Number(l.d));
    }
  }
  let sales = 0, comm = 0, disc = 0, buys = 0, exp = 0;
  const salesList = [], expList = [], buyList = [];

  for (const a of D.acc) {
    const b = map[a.id] || 0;
    if (Math.abs(b) < 0.005) continue;
    if (a.t === 'sale') { sales += -b; salesList.push({ a, v: -b }); }
    else if (a.t === 'comm') { comm += -b; salesList.push({ a, v: -b }); }
    else if (a.t === 'disc') { disc += b; }
    else if (a.t === 'buy') { buys += b; buyList.push({ a, v: b }); }
    else if (a.t === 'exp' || a.t === 'emp') {
      // Only direct expense accounts belong in P&L; employees salary/advances depend on usage —
      // Keep exp strictly in P&L so Balance Sheet balances cleanly with PNL_TYPES!
      if (a.t === 'exp') { exp += b; expList.push({ a, v: b }); }
    }
  }
  const grossRev = round2(sales + comm);
  const netRev = round2(grossRev - disc);
  const grossProfit = round2(netRev - buys);
  const netProfit = round2(grossProfit - exp);
  const margin = netRev > 0 ? round2((netProfit / netRev) * 100) : 0;

  return { sales: round2(sales), comm: round2(comm), grossRev, disc: round2(disc), netRev, buys: round2(buys), grossProfit, exp: round2(exp), netProfit, margin, salesList, buyList, expList };
}

/* --- Balance Sheet (Strictly Balanced Equation: A = L + E) --- */
function balanceSheet(cur = D.cur) {
  const assets = [];
  const liabilities = [];
  const equity = [];

  for (const a of D.acc) {
    if (PNL_TYPES.has(a.t)) continue;
    const b = bal(a.id, cur);
    if (Math.abs(b) < 0.005) continue;

    if (a.t === 'cap') {
      equity.push({ a, label: a.n, group: 'capital', v: round2(-b) });
    } else if (a.t === 'fx') {
      equity.push({ a, label: a.n, group: 'fx', v: round2(-b) });
    } else if (a.t === 'tax') {
      if (b > 0) assets.push({ a, label: 'ضريبة مدخلات (لك)', group: 'tax', v: b });
      else liabilities.push({ a, label: 'ضريبة مستحقة (عليك)', group: 'tax', v: round2(-b) });
    } else {
      // cash, asset, cust, supp, emp
      if (b > 0) assets.push({ a, label: a.n, group: a.t, v: b });
      else liabilities.push({ a, label: a.n, group: a.t, v: round2(-b) });
    }
  }

  const pnl = profitAndLoss(cur);
  if (Math.abs(pnl.netProfit) >= 0.005) {
    equity.push({ a: null, label: pnl.netProfit >= 0 ? 'صافي ربح الفترة' : 'صافي خسارة الفترة', group: 'pnl', v: pnl.netProfit });
  }

  const totalAssets = round2(assets.reduce((s, r) => s + r.v, 0));
  const totalLiab = round2(liabilities.reduce((s, r) => s + r.v, 0));
  const totalEquity = round2(equity.reduce((s, r) => s + r.v, 0));
  const diff = round2(totalAssets - (totalLiab + totalEquity));

  return { assets, liabilities, equity, totalAssets, totalLiab, totalEquity, diff };
}

/* --- Trial Balance --- */
function trialBalance(cur = D.cur) {
  const rows = [];
  let sumDr = 0, sumCr = 0, sumEndDr = 0, sumEndCr = 0;

  for (const a of D.acc) {
    let dr = 0, cr = 0;
    for (const x of liveTx()) {
      for (const l of x.l) {
        if (l.a === a.id && l.c === cur) {
          if (l.d > 0) dr += Number(l.d);
          else cr += -Number(l.d);
        }
      }
    }
    if (dr === 0 && cr === 0) continue;
    dr = round2(dr); cr = round2(cr);
    const end = round2(dr - cr);
    const endDr = end > 0 ? end : 0;
    const endCr = end < 0 ? -end : 0;
    sumDr += dr; sumCr += cr; sumEndDr += endDr; sumEndCr += endCr;
    rows.push({ a, dr, cr, endDr, endCr });
  }
  return {
    rows,
    sumDr: round2(sumDr), sumCr: round2(sumCr),
    sumEndDr: round2(sumEndDr), sumEndCr: round2(sumEndCr),
    balanced: Math.abs(sumEndDr - sumEndCr) < 0.01 && Math.abs(sumDr - sumCr) < 0.01
  };
}

/* --- Aging Report (Receivables & Payables) --- */
function agingReport(type = 'cust', cur = D.cur) {
  const now = today();
  const rows = [];
  for (const a of D.acc.filter(x => x.t === type)) {
    const b = bal(a.id, cur);
    const owed = type === 'cust' ? b : -b;
    if (owed <= 0.005) continue;

    // Approximate FIFO aging by finding oldest positive/unpaid activity dates
    const txs = liveTx()
      .filter(x => x.l.some(l => l.a === a.id && l.c === cur))
      .sort((x, y) => y.date.localeCompare(x.date));

    let b0 = 0, b30 = 0, b60 = 0;
    let remaining = owed;
    for (const tx of txs) {
      if (remaining <= 0.005) break;
      const net = tx.l.filter(l => l.a === a.id && l.c === cur).reduce((s, l) => s + Number(l.d), 0);
      const contrib = type === 'cust' ? net : -net;
      if (contrib <= 0) continue;
      const take = Math.min(remaining, contrib);
      const age = daysBetween(tx.date, now);
      if (age <= 30) b0 += take;
      else if (age <= 60) b30 += take;
      else b60 += take;
      remaining -= take;
    }
    if (remaining > 0.005) b60 += remaining;

    const lastDate = txs[0] ? txs[0].date : '-';
    rows.push({ a, owed: round2(owed), b0: round2(b0), b30: round2(b30), b60: round2(b60), lastDate, maxAge: txs[0] ? daysBetween(txs[0].date, now) : 0 });
  }
  rows.sort((x, y) => y.owed - x.owed);
  return rows;
}

/* --- Daily Cash Box Summary --- */
function dailyCashSummary(date = today(), cur = D.cur) {
  const ids = new Set(D.acc.filter(a => a.t === 'cash').map(a => a.id));
  let opening = 0, inflows = 0, outflows = 0;
  const moves = [];
  for (const x of liveTx().sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no)) {
    const net = round2(x.l.filter(l => ids.has(l.a) && l.c === cur).reduce((s, l) => s + Number(l.d), 0));
    if (Math.abs(net) < 0.005) continue;
    if (x.date < date) opening = round2(opening + net);
    else if (x.date === date) {
      if (net > 0) inflows = round2(inflows + net);
      else outflows = round2(outflows + -net);
      moves.push({ tx: x, net });
    }
  }
  return { date, opening, inflows, outflows, closing: round2(opening + inflows - outflows), moves };
}

/* --- 7-Day Trend Chart Data --- */
function last7DaysSeries(cur = D.cur) {
  const labels = [];
  const t = today();
  for (let i = 6; i >= 0; i--) {
    const d = addDays(t, -i);
    let rev = 0, out = 0;
    for (const x of liveTx()) {
      if (x.date !== d) continue;
      for (const l of x.l) {
        if (l.c !== cur) continue;
        const a = getAcc(l.a);
        if (a.t === 'sale' || a.t === 'comm') rev += -Number(l.d);
        else if (a.t === 'exp' || a.t === 'buy') out += Number(l.d);
      }
    }
    labels.push({ date: d, label: d.slice(8) + '/' + d.slice(5, 7), rev: Math.max(0, round2(rev)), out: Math.max(0, round2(out)) });
  }
  return labels;
}

/* --- CSV Export Helper --- */
function csvCell(v) {
  const s = String(v ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

function exportTransactionsCSV() {
  const head = ['الرقم المرجعي', 'النوع', 'التاريخ', 'الحسابات', 'البيان', 'المبلغ', 'العملة', 'طريقة الدفع'];
  const rows = liveTx().sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no).map(tx => [
    tx.ref, tx.k, tx.date,
    [...new Set(tx.l.map(l => getAcc(l.a).n))].join(' / '),
    tx.note || '',
    txDisplayAmount(tx),
    txDisplayCurrency(tx),
    tx.method || tx.pay || ''
  ]);
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

function exportAccountsCSV() {
  const head = ['الاسم', 'التصنيف', 'الهاتف', 'الرصيد (' + D.cur + ')', 'الحالة', 'ملاحظات'];
  const rows = D.acc.filter(a => ACC_TYPES[a.t]).map(a => {
    const b = bal(a.id, D.cur);
    return [a.n, ACC_TYPES[a.t].label, a.p || '', Math.abs(b), b > 0 ? 'عليه/مدين' : b < 0 ? 'له/دائن' : 'متوازن', a.note || ''];
  });
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

/* --- Demo Data Loader (Optional 1-tap sample Yemeni store data) --- */
function loadDemoData() {
  const t = today();
  D = defaultState();
  D.settings.companyName = 'مؤسسة النور للتجارة والتوزيع';
  D.settings.companySub = 'صنعاء — شارع حدة';
  D.settings.companyPhone = '967770001122';
  D.settings.defaultTaxPct = 0;

  const cust1 = { id: 'c1', n: 'شركة الأمل للتجارة', t: 'cust', p: '967771234567', limit: 500000, note: 'عميل جملة ممتاز' };
  const cust2 = { id: 'c2', n: 'محلات البركة', t: 'cust', p: '967775554433', limit: 300000, note: '' };
  const cust3 = { id: 'c3', n: 'عبدالله الصلاحي', t: 'cust', p: '967733221100', limit: 150000, note: '' };
  const supp1 = { id: 's1', n: 'مؤسسة السعيد للاستيراد', t: 'supp', p: '967779998877', note: 'مورد رئيسي' };
  const supp2 = { id: 's2', n: 'تجار عدن الدولية', t: 'supp', p: '967711223344', note: '' };
  const exp1  = { id: 'e1', n: 'إيجار المحل', t: 'exp', p: '', note: '' };
  const exp2  = { id: 'e2', n: 'كهرباء وإنترنت', t: 'exp', p: '', note: '' };
  const emp1  = { id: 'm1', n: 'أحمد علي (محاسب)', t: 'emp', p: '967774445566', note: 'راتب شهري' };
  const ast1  = { id: 'a1', n: 'أجهزة ومعدات المحل', t: 'asset', p: '', note: '' };
  D.acc.push(cust1, cust2, cust3, supp1, supp2, exp1, exp2, emp1, ast1);

  D.items = [
    { id: 'i1', name: 'أرز بسمتي 10 كجم', sku: 'SKU-101', unit: 'كيس', cost: 11500, price: 13500, qty: 42, minQty: 10 },
    { id: 'i2', name: 'زيت طبخ 5 لتر', sku: 'SKU-102', unit: 'جالون', cost: 5800, price: 7000, qty: 6, minQty: 12 },
    { id: 'i3', name: 'سكر أبيض 50 كجم', sku: 'SKU-103', unit: 'كيس', cost: 24000, price: 27500, qty: 25, minQty: 8 },
    { id: 'i4', name: 'حليب مجفف 2.5 كجم', sku: 'SKU-104', unit: 'علبة', cost: 7200, price: 8800, qty: 18, minQty: 5 }
  ];

  // Capital + Assets
  postTx('رصيد افتتاحي', { date: addDays(t, -45), cur: 'ر.ي', note: 'رأس المال الافتتاحي بالصندوق' }, [{ a: 'box', d: 1500000, c: 'ر.ي' }, { a: 'cap', d: -1500000, c: 'ر.ي' }]);
  postTx('رصيد افتتاحي', { date: addDays(t, -45), cur: '$', note: 'رصيد دولاري افتتاحي بالبنك' }, [{ a: 'bank', d: 2000, c: '$' }, { a: 'cap', d: -2000, c: '$' }]);
  postTx('قيد', { date: addDays(t, -40), cur: 'ر.ي', note: 'شراء أرفف وأجهزة كمبيوتر' }, [{ a: 'a1', d: 250000, c: 'ر.ي' }, { a: 'box', d: -250000, c: 'ر.ي' }]);

  // Purchase (Credit): 20*11500 + 10*24000 = 470,000
  postTx('فاتورة شراء', { date: addDays(t, -35), cur: 'ر.ي', pay: 'later', party: 's1', total: 470000, sub: 470000, note: 'توريد بضاعة غذائية دفعة أولى', items: [{ n: 'أرز بسمتي 10 كجم', q: 20, p: 11500 }, { n: 'سكر أبيض 50 كجم', q: 10, p: 24000 }] }, [{ a: 'buy', d: 470000, c: 'ر.ي' }, { a: 's1', d: -470000, c: 'ر.ي' }]);
  postTx('سند صرف', { date: addDays(t, -25), cur: 'ر.ي', method: 'نقد', party: 's1', total: 200000, note: 'دفعة على حساب المورد' }, [{ a: 's1', d: 200000, c: 'ر.ي' }, { a: 'box', d: -200000, c: 'ر.ي' }]);

  // Sales (Mix of Cash & Credit across last week for nice SVG chart!)
  postTx('فاتورة بيع', { date: addDays(t, -6), cur: 'ر.ي', pay: 'cash', total: 148000, sub: 148000, note: 'مبيعات نقدية متنوعة' }, [{ a: 'box', d: 148000, c: 'ر.ي' }, { a: 'sale', d: -148000, c: 'ر.ي' }]);
  postTx('فاتورة بيع', { date: addDays(t, -5), cur: 'ر.ي', pay: 'later', party: 'c1', total: 270000, sub: 270000, note: 'أرز بسمتي 20 كيس' }, [{ a: 'c1', d: 270000, c: 'ر.ي' }, { a: 'sale', d: -270000, c: 'ر.ي' }]);
  postTx('فاتورة بيع', { date: addDays(t, -4), cur: 'ر.ي', pay: 'cash', total: 96000, sub: 96000, note: 'مبيعات اليوم' }, [{ a: 'box', d: 96000, c: 'ر.ي' }, { a: 'sale', d: -96000, c: 'ر.ي' }]);
  postTx('سند صرف', { date: addDays(t, -3), cur: 'ر.ي', method: 'نقد', party: 'e1', total: 120000, note: 'إيجار شهر ديسمبر' }, [{ a: 'e1', d: 120000, c: 'ر.ي' }, { a: 'box', d: -120000, c: 'ر.ي' }]);
  postTx('فاتورة بيع', { date: addDays(t, -2), cur: 'ر.ي', pay: 'later', party: 'c2', total: 165000, sub: 165000, note: 'سكر وزيت طبخ' }, [{ a: 'c2', d: 165000, c: 'ر.ي' }, { a: 'sale', d: -165000, c: 'ر.ي' }]);
  postTx('سند قبض', { date: addDays(t, -1), cur: 'ر.ي', method: 'نقد', party: 'c1', total: 120000, note: 'سداد جزء من الفاتورة' }, [{ a: 'box', d: 120000, c: 'ر.ي' }, { a: 'c1', d: -120000, c: 'ر.ي' }]);
  postTx('سند صرف', { date: addDays(t, -1), cur: 'ر.ي', method: 'نقد', party: 'e2', total: 28000, note: 'فاتورة الكهرباء والنت' }, [{ a: 'e2', d: 28000, c: 'ر.ي' }, { a: 'box', d: -28000, c: 'ر.ي' }]);
  postTx('فاتورة بيع', { date: t, cur: 'ر.ي', pay: 'cash', total: 192000, sub: 192000, note: 'مبيعات الصباح' }, [{ a: 'box', d: 192000, c: 'ر.ي' }, { a: 'sale', d: -192000, c: 'ر.ي' }]);
  postTx('فاتورة بيع', { date: t, cur: 'ر.ي', pay: 'later', party: 'c3', total: 55000, sub: 55000, note: 'كيسين سكر' }, [{ a: 'c3', d: 55000, c: 'ر.ي' }, { a: 'sale', d: -55000, c: 'ر.ي' }]);

  // Remittance with fee + FX exchange
  postTx('حوالة', { date: addDays(t, -2), cur: 'ر.ي', total: 50000, note: 'حوالة مالية — رقم 88421' }, [
    { a: 's2', d: 50000, c: 'ر.ي' }, { a: 'box', d: -50000, c: 'ر.ي' },
    { a: 'box', d: 1000, c: 'ر.ي' }, { a: 'comm', d: -1000, c: 'ر.ي' }
  ]);
  postTx('صرف عملة', { date: addDays(t, -1), cur: '$', total: 300, note: '300 $ مقابل 160,500 ر.ي (سعر 535)' }, [
    { a: 'bank', d: -300, c: '$' }, { a: 'fx', d: 300, c: '$' },
    { a: 'box', d: 160500, c: 'ر.ي' }, { a: 'fx', d: -160500, c: 'ر.ي' }
  ]);

  D.docs = [
    { id: uid(), no: 1, k: 'q', a: 'c1', cur: 'ر.ي', date: t, validUntil: addDays(t, 7), disc: 0, taxPct: 0, note: 'عرض أسعار شامل التوصيل', items: [{ n: 'أرز بسمتي 10 كجم', q: 15, p: 13500 }, { n: 'زيت طبخ 5 لتر', q: 10, p: 7000 }] }
  ];
  D.rem = [
    { id: uid(), t: 'تحصيل باقي حساب شركة الأمل للتجارة', date: t, accId: 'c1', amt: 150000, cur: 'ر.ي', done: false, prio: 'high' },
    { id: uid(), t: 'شراء كمية إضافية من زيت الطبخ (مخزون منخفض)', date: addDays(t, 1), accId: 's1', amt: 0, cur: 'ر.ي', done: false, prio: 'normal' }
  ];
  saveStore();
}
