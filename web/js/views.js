/* =====================================================================
   ميزان برو — All App Screens & Financial Reports
   ===================================================================== */

const Views = (() => {
  /* --- Shared Small Renderers --- */
  function accountRow(a) {
    const b = bal(a.id, D.cur);
    const all = balAllCur(a.id);
    const secTags = Object.entries(all)
      .filter(([c, v]) => c !== D.cur && Math.abs(v) >= 0.01)
      .map(([c, v]) => `<span class="cur-tag">${fmt(Math.abs(v))} ${esc(c)} ${v > 0 ? 'عليه' : 'له'}</span>`).join('');
    const tInfo = ACC_TYPES[a.t] || { label: a.t, icon: 'doc', tone: 'info' };
    const isParty = a.t === 'cust' || a.t === 'supp' || a.t === 'emp';
    let balClass = '', subLbl = '';
    if (isParty) {
      if (b > 0.005) { balClass = a.t === 'supp' ? 'pos' : 'pos'; subLbl = 'عليه'; }
      else if (b < -0.005) { balClass = 'neg'; subLbl = 'له'; }
      else subLbl = 'متوازن';
    } else if (a.t === 'sale' || a.t === 'comm') {
      subLbl = 'إيراد';
      balClass = (-b) > 0 ? 'pos' : '';
    } else if (a.t === 'exp' || a.t === 'buy') {
      subLbl = 'مصروف';
      balClass = b > 0 ? 'neg' : '';
    } else {
      subLbl = 'رصيد';
      balClass = b >= 0 ? 'pos' : 'neg';
    }
    const dispVal = (a.t === 'sale' || a.t === 'comm') ? -b : Math.abs(b);
    const overLimit = a.limit > 0 && b > a.limit;
    const initials = (a.n || '؟').trim().slice(0, 1);

    return `
      <div class="row-card" data-open-stmt="${esc(a.id)}">
        <div class="row-avatar ${tInfo.tone}">${isParty ? esc(initials) : (ICO[tInfo.icon] || ICO.doc)}</div>
        <div class="row-body">
          <div class="row-title">
            <span>${esc(a.n)}</span>
            ${overLimit ? '<span class="pill out">تجاوز الحد</span>' : ''}
          </div>
          <div class="row-meta">${esc(tInfo.label)}${a.p ? ' • ' + esc(a.p) : ''}</div>
          ${secTags ? `<div class="sec-cur-tags">${secTags}</div>` : ''}
        </div>
        <div class="row-end">
          <span class="row-amt money ${balClass}">${fmt(dispVal)}</span>
          <span class="row-sub">${subLbl}</span>
        </div>
      </div>`;
  }

  function txRow(tx) {
    const meta = TX_META[tx.k] || { icon: 'doc', tone: 'info' };
    const cur = txDisplayCurrency(tx);
    const amt = txDisplayAmount(tx);
    const accNames = [...new Set(tx.l.map(l => getAcc(l.a).n))].slice(0, 2).join(' ← ');
    const amtClass = meta.tone === 'in' ? 'pos' : meta.tone === 'out' ? 'neg' : '';
    return `
      <div class="row-card" data-open-tx="${esc(tx.id)}">
        <div class="row-avatar ${meta.tone}">${ICO[meta.icon] || ICO.doc}</div>
        <div class="row-body">
          <div class="row-title">
            <span>${esc(tx.k)}</span>
            <span class="pill">${esc(tx.ref)}</span>
            ${tx.pay === 'later' ? '<span class="pill warn">آجل</span>' : tx.pay === 'partial' ? '<span class="pill info">جزئي</span>' : ''}
          </div>
          <div class="row-meta">${esc(tx.date)} • ${esc(tx.note || accNames)}</div>
        </div>
        <div class="row-end">
          <span class="row-amt money ${amtClass}">${fmt(amt)}</span>
          <span class="row-sub">${esc(cur)}</span>
        </div>
      </div>`;
  }

  function buildBarChartSvg(series) {
    const maxV = Math.max(1, ...series.flatMap(d => [d.rev, d.out]));
    const W = 360, H = 120, base = 96, slotW = W / series.length;
    const bars = series.map((d, i) => {
      const x = i * slotW + 8;
      const hRev = Math.max(d.rev > 0 ? 4 : 0, (d.rev / maxV) * 78);
      const hOut = Math.max(d.out > 0 ? 4 : 0, (d.out / maxV) * 78);
      const bw = Math.max(8, (slotW - 22) / 2);
      return `
        <rect x="${x.toFixed(1)}" y="${(base - hRev).toFixed(1)}" width="${bw.toFixed(1)}" height="${hRev.toFixed(1)}" rx="3" fill="var(--in)" opacity="0.9"/>
        <rect x="${(x + bw + 3).toFixed(1)}" y="${(base - hOut).toFixed(1)}" width="${bw.toFixed(1)}" height="${hOut.toFixed(1)}" rx="3" fill="var(--out)" opacity="0.82"/>
        <text x="${(x + bw + 1.5).toFixed(1)}" y="114" text-anchor="middle" font-size="9.5" fill="var(--muted)">${d.label}</text>`;
    }).join('');
    return `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      <line x1="6" y1="${base}" x2="${W - 6}" y2="${base}" stroke="var(--line)" stroke-width="1"/>
      ${bars}
    </svg>`;
  }

  /* --- 1. HOME (Executive Dashboard) --- */
  function home() {
    const pnl = profitAndLoss(D.cur);
    const cash = typeTotal('cash', D.cur);
    const recv = D.acc.filter(a => a.t === 'cust').reduce((s, a) => s + Math.max(0, bal(a.id, D.cur)), 0);
    const payb = D.acc.filter(a => a.t === 'supp').reduce((s, a) => s + Math.max(0, -bal(a.id, D.cur)), 0);
    const lowStock = D.items.filter(i => Number(i.qty) <= Number(i.minQty)).length;
    const dueRem = D.rem.filter(r => !r.done && r.date <= today()).length;
    const hasTx = liveTx().length > 0;
    const recent = liveTx().sort((a, b) => b.date.localeCompare(a.date) || b.no - a.no).slice(0, 5);

    const catOrder = ['cust', 'supp', 'cash', 'sale', 'buy', 'exp', 'emp', 'asset'];
    const catHtml = catOrder.map(t => {
      const meta = ACC_TYPES[t];
      const cnt = D.acc.filter(a => a.t === t && !a.archived).length;
      let val = typeTotal(t, D.cur);
      if (t === 'supp' || t === 'sale') val = -val;
      const cls = val === 0 ? '' : (t === 'exp' || t === 'buy') ? 'neg' : (t === 'supp' && val > 0) ? 'neg' : 'pos';
      return `
        <button type="button" class="cat-tile" data-cat-open="${t}">
          <span class="cat-ico">${ICO[meta.icon]}</span>
          <div class="cat-info">
            <div class="cat-title">${meta.label}</div>
            <div class="cat-count">${cnt} حساب</div>
            <div class="cat-bal money ${cls}">${fmt(Math.abs(val))}</div>
          </div>
        </button>`;
    }).join('');

    return `
      <div class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-label">صافي الأرباح (${esc(D.cur)})</div>
            <div class="hero-value money ${pnl.netProfit < 0 ? 'neg' : ''}">${fmt(pnl.netProfit)}</div>
          </div>
          <span class="hero-period">${pnl.netRev > 0 ? `هامش ${pnl.margin}%` : 'كل الفترات'}</span>
        </div>
        <div class="hero-stats">
          <div class="hero-stat"><span>الإيرادات</span><b class="money pos">${fmt(pnl.netRev)}</b></div>
          <div class="hero-stat"><span>المصروفات</span><b class="money neg">${fmt(pnl.buys + pnl.exp)}</b></div>
          <div class="hero-stat"><span>النقدية</span><b class="money gold">${fmt(cash)}</b></div>
        </div>
      </div>

      <div class="summary-strip cols-2">
        <div class="sum-box" data-go-report="aging-cust" style="cursor:pointer">
          <span>لك عند العملاء</span>
          <b class="money pos">${fmt(recv)} ${esc(D.cur)}</b>
        </div>
        <div class="sum-box" data-go-report="aging-supp" style="cursor:pointer">
          <span>عليك للموردين</span>
          <b class="money neg">${fmt(payb)} ${esc(D.cur)}</b>
        </div>
      </div>

      ${!hasTx ? `
        <div class="starter-card">
          <div>
            <h4>ابدأ بسرعة أو جرّب بيانات جاهزة</h4>
            <p>أضف أول سند أو حمّل نموذج بيانات تجارية متكاملة للتجربة.</p>
          </div>
          <button type="button" class="btn gold sm" data-action="load-demo">بيانات تجريبية</button>
        </div>` : ''}

      ${(lowStock > 0 || dueRem > 0) ? `
        <div class="alert-strip" data-nav="${dueRem > 0 ? 'reminders' : 'inventory'}">
          ${ICO.alert}
          <span>${dueRem > 0 ? `لديك <b>${dueRem}</b> تذكير مستحق` : ''}${dueRem > 0 && lowStock > 0 ? ' • ' : ''}${lowStock > 0 ? `<b>${lowStock}</b> صنف منخفض المخزون` : ''}</span>
        </div>` : ''}

      <div class="sec-head"><h2>العمليات السريعة</h2></div>
      <div class="quick-grid">
        <button type="button" class="q-btn" data-quick="voucher-in"><span class="q-ico in">${ICO.arrowDown}</span><span class="q-lbl">سند قبض</span></button>
        <button type="button" class="q-btn" data-quick="voucher-out"><span class="q-ico out">${ICO.arrowUp}</span><span class="q-lbl">سند صرف</span></button>
        <button type="button" class="q-btn" data-quick="inv-sale"><span class="q-ico in">${ICO.invoice}</span><span class="q-lbl">فاتورة بيع</span></button>
        <button type="button" class="q-btn" data-quick="inv-buy"><span class="q-ico out">${ICO.cart}</span><span class="q-lbl">فاتورة شراء</span></button>
        <button type="button" class="q-btn" data-quick="entry"><span class="q-ico info">${ICO.journal}</span><span class="q-lbl">قيد يومي</span></button>
        <button type="button" class="q-btn" data-quick="remit"><span class="q-ico">${ICO.send}</span><span class="q-lbl">حوالة</span></button>
        <button type="button" class="q-btn" data-quick="fx"><span class="q-ico gold">${ICO.swap}</span><span class="q-lbl">صرف عملات</span></button>
        <button type="button" class="q-btn" data-quick="calc"><span class="q-ico">${ICO.calc}</span><span class="q-lbl">آلة حاسبة</span></button>
      </div>

      ${hasTx ? `
        <div class="sec-head"><h2>نشاط آخر 7 أيام</h2><button type="button" class="sec-link" data-nav="reports">التقارير ←</button></div>
        <div class="card">
          <div class="chart-head">
            <h3>الإيرادات مقابل المصروفات (${esc(D.cur)})</h3>
            <div class="legend"><span><i style="background:var(--in)"></i>دخل</span><span><i style="background:var(--out)"></i>صرف</span></div>
          </div>
          ${buildBarChartSvg(last7DaysSeries(D.cur))}
        </div>` : ''}

      <div class="sec-head"><h2>دليل الحسابات</h2><button type="button" class="sec-link" data-nav="accounts">عرض الكل ←</button></div>
      <div class="cat-grid">${catHtml}</div>

      <div class="sec-head"><h2>آخر الحركات</h2><button type="button" class="sec-link" data-nav="transactions">مراجعة الكل ←</button></div>
      ${recent.length ? `<div class="list">${recent.map(txRow).join('')}</div>` : `<div class="empty">${ICO.journal}<p>لا توجد حركات مسجلة بعد</p></div>`}
    `;
  }

  /* --- 2. ACCOUNTS (Chart of Accounts) --- */
  function accounts(state) {
    const fType = state.accFilter || 'all';
    const q = (state.accQuery || '').trim().toLowerCase();
    const list = D.acc.filter(a => {
      if (!ACC_TYPES[a.t] || a.archived) return false;
      if (fType !== 'all' && a.t !== fType) return false;
      if (q && !(a.n.toLowerCase().includes(q) || (a.p || '').includes(q))) return false;
      return true;
    });
    const sumForUs = list.reduce((s, a) => s + Math.max(0, bal(a.id, D.cur)), 0);
    const sumOnUs = list.reduce((s, a) => s + Math.max(0, -bal(a.id, D.cur)), 0);

    return `
      <div class="search-inline">
        <span class="si-ico">${ICO.search}</span>
        <input id="acc-q" type="search" value="${esc(state.accQuery || '')}" placeholder="ابحث بالاسم أو رقم الهاتف...">
      </div>
      <div class="chips">
        <button type="button" class="chip ${fType === 'all' ? 'active' : ''}" data-acc-filter="all">الكل</button>
        ${Object.entries(ACC_TYPES).map(([k, v]) => `<button type="button" class="chip ${fType === k ? 'active' : ''}" data-acc-filter="${k}">${v.label}</button>`).join('')}
      </div>
      <div class="summary-strip cols-2">
        <div class="sum-box"><span>إجمالي مدين (له / عليه+)</span><b class="money pos">${fmt(sumForUs)}</b></div>
        <div class="sum-box"><span>إجمالي دائن</span><b class="money neg">${fmt(sumOnUs)}</b></div>
      </div>
      <div style="margin-bottom:10px">
        <button type="button" class="btn block" data-action="new-acc" data-type="${fType === 'all' ? 'cust' : fType}">${ICO.plus} إضافة حساب جديد</button>
      </div>
      ${list.length ? `<div class="list">${list.map(accountRow).join('')}</div>` : `<div class="empty">${ICO.users}<p>لا توجد حسابات مطابقة</p></div>`}
    `;
  }

  /* --- 3. ACCOUNT STATEMENT (Onyx / Qoyod Style with BF & Date Range) --- */
  function statement(state) {
    const a = getAcc(state.stmtAccId);
    const cur = state.stmtCur || D.cur;
    const from = state.stmtFrom || '';
    const to = state.stmtTo || '';
    const st = statementData(a.id, cur, from, to);

    const rowsHtml = [
      from ? `<tr class="bf-row"><td><span class="num" style="font-size:10px">${esc(from)}</span></td><td>رصيد سابق</td><td class="num-cell">—</td><td class="num-cell">—</td><td class="num-cell">${fmt(st.bf)}</td></tr>` : '',
      ...st.rows.map(r => `
        <tr data-open-tx="${esc(r.tx.id)}" style="cursor:pointer">
          <td style="white-space:nowrap"><span class="num" style="font-size:10px;color:var(--ink-2)">${esc(r.tx.date.slice(2))}</span></td>
          <td><b>${esc(r.tx.k)}</b> <span style="color:var(--muted);font-size:10px">#${r.tx.no}</span>${r.tx.note ? `<br><small style="color:var(--muted);font-size:10px">${esc(r.tx.note)}</small>` : ''}</td>
          <td class="num-cell" style="color:var(--in)">${r.dr > 0 ? fmt(r.dr) : ''}</td>
          <td class="num-cell" style="color:var(--out)">${r.cr > 0 ? fmt(r.cr) : ''}</td>
          <td class="num-cell" style="font-weight:700">${fmt(r.bal)}</td>
        </tr>`),
      `<tr class="tot-row"><td colspan="2">الإجمالي / الختامي</td><td class="num-cell">${fmt(st.totalDr)}</td><td class="num-cell">${fmt(st.totalCr)}</td><td class="num-cell">${fmt(st.closing)}</td></tr>`
    ].join('');

    const dirWord = st.closing > 0 ? 'عليكم' : st.closing < 0 ? 'لكم' : 'متوازن';
    return `
      <div class="view-bar">
        <button type="button" class="back-btn" data-nav="accounts">${ICO.arrowRight}</button>
        <h2>${esc(a.n)}</h2>
        <button type="button" class="back-btn" data-action="edit-acc" data-id="${esc(a.id)}" title="تعديل">${ICO.edit}</button>
      </div>

      <div class="chips">
        ${getCurrencies().map(c => `<button type="button" class="chip ${cur === c ? 'active' : ''}" data-stmt-cur="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>

      <div class="filter-row">
        <input type="date" id="stmt-from" value="${esc(from)}" aria-label="من تاريخ">
        <input type="date" id="stmt-to" value="${esc(to)}" aria-label="إلى تاريخ">
      </div>

      <div class="summary-strip">
        <div class="sum-box"><span>إجمالي مدين</span><b class="money pos">${fmt(st.totalDr)}</b></div>
        <div class="sum-box"><span>إجمالي دائن</span><b class="money neg">${fmt(st.totalCr)}</b></div>
        <div class="sum-box"><span>الرصيد (${dirWord})</span><b class="money ${st.closing > 0 ? 'pos' : st.closing < 0 ? 'neg' : ''}">${fmt(Math.abs(st.closing))}</b></div>
      </div>

      <div class="btn-row" style="margin-bottom:8px">
        <button type="button" class="btn in sm" data-stmt-voucher="in" data-id="${esc(a.id)}">${ICO.arrowDown} قبض</button>
        <button type="button" class="btn out sm" data-stmt-voucher="out" data-id="${esc(a.id)}">${ICO.arrowUp} صرف</button>
        <button type="button" class="btn wa sm" data-action="stmt-wa">${ICO.msg} واتساب</button>
        <button type="button" class="btn soft sm" data-action="stmt-print">${ICO.print} PDF</button>
      </div>
      <div class="btn-row" style="margin-bottom:10px">
        <button type="button" class="btn ghost sm" data-action="stmt-sms">رسالة SMS</button>
        <button type="button" class="btn ghost sm" data-action="stmt-call">${ICO.phone} اتصال</button>
        <button type="button" class="btn ghost sm" data-action="stmt-csv">${ICO.download} CSV</button>
      </div>

      <div class="table-wrap">
        <table class="ledger">
          <thead><tr><th>التاريخ</th><th>البيان</th><th class="num-cell">مدين</th><th class="num-cell">دائن</th><th class="num-cell">الرصيد</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${a.note ? `<div class="hint-box" style="margin-top:10px">ملاحظة الحساب: ${esc(a.note)}</div>` : ''}
    `;
  }

  /* --- 4. TRANSACTIONS (Full Ledger with Powerful Filters) --- */
  function transactions(state) {
    const tf = state.txFilter || 'all';
    const tc = state.txCur || 'all';
    const from = state.txFrom || '';
    const to = state.txTo || '';
    const q = (state.txQuery || '').trim().toLowerCase();

    const rows = liveTx().filter(x => {
      if (tc !== 'all' && txDisplayCurrency(x) !== tc) return false;
      if (from && x.date < from) return false;
      if (to && x.date > to) return false;
      if (tf !== 'all') {
        const meta = TX_META[x.k];
        if (!meta || meta.cat !== tf) return false;
      }
      if (q) {
        const hay = [x.ref, x.k, x.note, ...x.l.map(l => getAcc(l.a).n)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date) || b.no - a.no);

    const sumTotal = rows.reduce((s, x) => s + txDisplayAmount(x), 0);

    return `
      <div class="search-inline">
        <span class="si-ico">${ICO.search}</span>
        <input id="tx-q" type="search" value="${esc(state.txQuery || '')}" placeholder="ابحث بالرقم المرجعي، البيان، أو الحساب...">
      </div>
      <div class="chips">
        ${[['all','الكل'],['voucher','سندات'],['invoice','فواتير'],['return','مرتجعات'],['journal','قيود'],['remit','حوالات'],['fx','صرف عملات']].map(([k, l]) =>
          `<button type="button" class="chip ${tf === k ? 'active' : ''}" data-tx-filter="${k}">${l}</button>`).join('')}
      </div>
      <div class="filter-row cols-3">
        <select id="tx-cur"><option value="all">كل العملات</option>${getCurrencies().map(c => `<option ${tc === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <input type="date" id="tx-from" value="${esc(from)}" title="من تاريخ">
        <input type="date" id="tx-to" value="${esc(to)}" title="إلى تاريخ">
      </div>
      <div class="summary-strip cols-2">
        <div class="sum-box"><span>عدد الحركات</span><b>${rows.length}</b></div>
        <div class="sum-box"><span>إجمالي القيم</span><b class="money">${fmt(sumTotal)}</b></div>
      </div>
      ${rows.length ? `<div class="list">${rows.map(txRow).join('')}</div>` : `<div class="empty">${ICO.list}<p>لا توجد حركات مطابقة للتصفية</p></div>`}
    `;
  }

  /* --- 5. REPORTS HUB (P&L, Balance Sheet, Trial Balance, Aging, Daily Cash, Multi-Cur) --- */
  function reports(state) {
    const r = state.reportTab || 'pnl';
    const tabs = [
      ['pnl', 'الأرباح والخسائر'],
      ['bs', 'الميزانية العمومية'],
      ['tb', 'ميزان المراجعة'],
      ['aging-cust', 'ديون العملاء'],
      ['aging-supp', 'مستحقات الموردين'],
      ['daily', 'صندوق اليوم'],
      ['cur', 'كل العملات']
    ];
    let body = '';
    let printBtn = `<button type="button" class="btn soft sm" data-action="rep-print">${ICO.print} طباعة / PDF</button>`;

    if (r === 'pnl') {
      const from = state.repFrom || '', to = state.repTo || '';
      const p = profitAndLoss(D.cur, from, to);
      const totalFlow = Math.max(1, p.netRev + p.buys + p.exp);
      body = `
        <div class="filter-row">
          <input type="date" id="rep-from" value="${esc(from)}">
          <input type="date" id="rep-to" value="${esc(to)}">
        </div>
        <div class="card" id="rep-card">
          <div class="chart-head"><h3>قائمة الدخل (${esc(D.cur)})</h3>${printBtn}</div>
          <div class="progress-bar">
            <div class="progress-seg" style="width:${(p.netRev / totalFlow * 100).toFixed(1)}%;background:var(--in)"></div>
            <div class="progress-seg" style="width:${(p.buys / totalFlow * 100).toFixed(1)}%;background:var(--gold)"></div>
            <div class="progress-seg" style="width:${(p.exp / totalFlow * 100).toFixed(1)}%;background:var(--out)"></div>
          </div>
          <div class="report-line"><span>المبيعات</span><b class="money pos">${fmt(p.sales)}</b></div>
          <div class="report-line"><span>إيرادات العمولات</span><b class="money pos">${fmt(p.comm)}</b></div>
          ${p.disc > 0 ? `<div class="report-line"><span>(-) الخصم المسموح به</span><b class="money neg">${fmt(p.disc)}</b></div>` : ''}
          <div class="report-line sub"><span>صافي الإيرادات</span><b class="money">${fmt(p.netRev)}</b></div>
          <div class="report-line"><span>(-) المشتريات وتكلفة البضاعة</span><b class="money neg">${fmt(p.buys)}</b></div>
          <div class="report-line sub"><span>مجمل الربح</span><b class="money ${p.grossProfit >= 0 ? 'pos' : 'neg'}">${fmt(p.grossProfit)}</b></div>
          <div class="report-line"><span>(-) المصاريف التشغيلية</span><b class="money neg">${fmt(p.exp)}</b></div>
          <div class="report-line grand"><span>صافي الربح / (الخسارة)</span><b class="money" style="color:${p.netProfit >= 0 ? 'var(--in)' : 'var(--out)'}">${fmt(p.netProfit)} ${esc(D.cur)}</b></div>
          <div class="hint-box" style="margin-top:8px;margin-bottom:0"><span>هامش صافي الربح:</span><b>${p.margin}%</b></div>
        </div>
        ${p.expList.length ? `<div class="card"><h3 style="margin:0 0 8px;font-size:13.5px">تفصيل المصاريف</h3>${p.expList.map(x => `<div class="report-line"><span>${esc(x.a.n)}</span><b class="money neg">${fmt(x.v)}</b></div>`).join('')}</div>` : ''}
      `;
    } else if (r === 'bs') {
      const bs = balanceSheet(D.cur);
      const balanced = Math.abs(bs.diff) < 0.01;
      body = `
        <div class="card" id="rep-card">
          <div class="chart-head"><h3>الميزانية العمومية (${esc(D.cur)})</h3>${printBtn}</div>
          <div class="hint-box" style="background:${balanced ? 'var(--in-soft)' : 'var(--out-soft)'};color:${balanced ? 'var(--in)' : 'var(--out)'}">
            <span>${balanced ? '✓ المعادلة المحاسبية متوازنة (الأصول = الخصوم + الملكية)' : '⚠ يوجد فرق: ' + fmt(bs.diff)}</span>
          </div>
          <h4 style="margin:8px 0 4px;font-size:13px;color:var(--primary)">الأصول (ما تملكه المنشأة)</h4>
          ${bs.assets.map(x => `<div class="report-line"><span>${esc(x.label)}</span><b class="money">${fmt(x.v)}</b></div>`).join('') || '<p style="font-size:12px;color:var(--muted)">لا توجد أصول</p>'}
          <div class="report-line sub"><span>إجمالي الأصول</span><b class="money pos">${fmt(bs.totalAssets)}</b></div>

          <h4 style="margin:12px 0 4px;font-size:13px;color:var(--out)">الالتزامات والخصوم (ما عليك للغير)</h4>
          ${bs.liabilities.map(x => `<div class="report-line"><span>${esc(x.label)}</span><b class="money">${fmt(x.v)}</b></div>`).join('') || '<p style="font-size:12px;color:var(--muted)">لا توجد التزامات</p>'}
          <div class="report-line sub"><span>إجمالي الالتزامات</span><b class="money neg">${fmt(bs.totalLiab)}</b></div>

          <h4 style="margin:12px 0 4px;font-size:13px;color:var(--gold)">حقوق الملكية</h4>
          ${bs.equity.map(x => `<div class="report-line"><span>${esc(x.label)}</span><b class="money">${fmt(x.v)}</b></div>`).join('') || '<p style="font-size:12px;color:var(--muted)">لا يوجد رأس مال</p>'}
          <div class="report-line sub"><span>إجمالي حقوق الملكية</span><b class="money">${fmt(bs.totalEquity)}</b></div>

          <div class="report-line grand"><span>الالتزامات + حقوق الملكية</span><b class="money">${fmt(bs.totalLiab + bs.totalEquity)} ${esc(D.cur)}</b></div>
        </div>
      `;
    } else if (r === 'tb') {
      const tb = trialBalance(D.cur);
      body = `
        <div class="card" id="rep-card">
          <div class="chart-head"><h3>ميزان المراجعة (${esc(D.cur)})</h3>${printBtn}</div>
          <div class="hint-box" style="background:${tb.balanced ? 'var(--in-soft)' : 'var(--out-soft)'};color:${tb.balanced ? 'var(--in)' : 'var(--out)'}">
            <span>${tb.balanced ? '✓ الميزان متوازن — إجمالي المدين يساوي إجمالي الدائن' : '⚠ الميزان غير متوازن'}</span>
          </div>
          <div class="table-wrap" style="border:0;box-shadow:none">
            <table class="ledger">
              <thead><tr><th>الحساب</th><th class="num-cell">حركة مدين</th><th class="num-cell">حركة دائن</th><th class="num-cell">رصيد مدين</th><th class="num-cell">رصيد دائن</th></tr></thead>
              <tbody>
                ${tb.rows.map(x => `<tr><td>${esc(x.a.n)}</td><td class="num-cell">${fmt(x.dr)}</td><td class="num-cell">${fmt(x.cr)}</td><td class="num-cell">${x.endDr ? fmt(x.endDr) : ''}</td><td class="num-cell">${x.endCr ? fmt(x.endCr) : ''}</td></tr>`).join('')}
                <tr class="tot-row"><td>الإجمالي</td><td class="num-cell">${fmt(tb.sumDr)}</td><td class="num-cell">${fmt(tb.sumCr)}</td><td class="num-cell">${fmt(tb.sumEndDr)}</td><td class="num-cell">${fmt(tb.sumEndCr)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (r === 'aging-cust' || r === 'aging-supp') {
      const isCust = r === 'aging-cust';
      const rows = agingReport(isCust ? 'cust' : 'supp', D.cur);
      const tot = rows.reduce((s, x) => s + x.owed, 0);
      body = `
        <div class="card" id="rep-card">
          <div class="chart-head"><h3>${isCust ? 'أعمار ديون العملاء' : 'أعمار مستحقات الموردين'} (${esc(D.cur)})</h3>${printBtn}</div>
          <div class="report-line sub"><span>الإجمالي</span><b class="money ${isCust ? 'pos' : 'neg'}">${fmt(tot)} ${esc(D.cur)}</b></div>
          ${rows.length ? rows.map(x => `
            <div style="border-top:1px solid var(--line);padding:10px 0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b data-open-stmt="${esc(x.a.id)}" style="cursor:pointer;color:var(--primary)">${esc(x.a.n)}</b>
                <b class="money ${isCust ? 'pos' : 'neg'}">${fmt(x.owed)}</b>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;font-size:11px;color:var(--muted);margin-top:4px">
                <span>0-30 يوم: <b>${fmt(x.b0)}</b></span>
                <span>31-60 يوم: <b>${fmt(x.b30)}</b></span>
                <span style="color:${x.b60 > 0 ? 'var(--out)' : ''}">+60 يوم: <b>${fmt(x.b60)}</b></span>
              </div>
              ${isCust ? `<div class="mini-actions"><button type="button" class="btn wa sm" data-remind-wa="${esc(x.a.id)}" data-amt="${x.owed}">${ICO.msg} تذكير واتساب</button></div>` : ''}
            </div>`).join('') : `<div class="empty"><p>لا توجد أرصدة مستحقة حالياً</p></div>`}
        </div>
      `;
    } else if (r === 'daily') {
      const dt = state.dailyDate || today();
      const dcs = dailyCashSummary(dt, D.cur);
      body = `
        <div class="fld"><label>تاريخ اليومية</label><input type="date" id="daily-date" value="${esc(dt)}"></div>
        <div class="card" id="rep-card">
          <div class="chart-head"><h3>حركة الصندوق اليومية (${esc(dt)})</h3>${printBtn}</div>
          <div class="report-line"><span>رصيد افتتاحي للصناديق</span><b class="money">${fmt(dcs.opening)}</b></div>
          <div class="report-line"><span>(+) المقبوضات النقدية اليوم</span><b class="money pos">${fmt(dcs.inflows)}</b></div>
          <div class="report-line"><span>(-) المدفوعات النقدية اليوم</span><b class="money neg">${fmt(dcs.outflows)}</b></div>
          <div class="report-line grand"><span>الرصيد الختامي للصناديق</span><b class="money">${fmt(dcs.closing)} ${esc(D.cur)}</b></div>
        </div>
        ${dcs.moves.length ? `<div class="list">${dcs.moves.map(m => txRow(m.tx)).join('')}</div>` : `<div class="empty"><p>لا توجد حركات نقدية في هذا التاريخ</p></div>`}
      `;
    } else if (r === 'cur') {
      body = `
        <div class="card" id="rep-card">
          <div class="chart-head"><h3>ملخص الأرصدة بجميع العملات</h3>${printBtn}</div>
          ${getCurrencies().map(c => {
            const p = profitAndLoss(c);
            const cash = typeTotal('cash', c);
            const recv = D.acc.filter(a => a.t === 'cust').reduce((s, a) => s + Math.max(0, bal(a.id, c)), 0);
            const payb = D.acc.filter(a => a.t === 'supp').reduce((s, a) => s + Math.max(0, -bal(a.id, c)), 0);
            return `<div style="border-top:1px solid var(--line);padding:10px 0">
              <div style="font-weight:700;margin-bottom:4px;color:var(--primary)">عملة: ${esc(c)}</div>
              <div class="summary-strip cols-2" style="margin-bottom:6px">
                <div class="sum-box"><span>النقدية</span><b class="money">${fmt(cash)}</b></div>
                <div class="sum-box"><span>صافي الربح</span><b class="money ${p.netProfit >= 0 ? 'pos' : 'neg'}">${fmt(p.netProfit)}</b></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted)">
                <span>لك عند العملاء: <b class="money">${fmt(recv)}</b></span>
                <span>عليك للموردين: <b class="money">${fmt(payb)}</b></span>
              </div>
            </div>`;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="chips">
        ${tabs.map(([k, l]) => `<button type="button" class="chip ${r === k ? 'active' : ''}" data-rep-tab="${k}">${l}</button>`).join('')}
      </div>
      ${body}
    `;
  }

  /* --- 6. MORE MENU --- */
  function more() {
    const lowStock = D.items.filter(i => Number(i.qty) <= Number(i.minQty)).length;
    const dueRem = D.rem.filter(r => !r.done && r.date <= today()).length;
    const trCnt = trashTx().length;

    return `
      <div class="menu-group">
        <div class="menu-group-title">إدارة الأعمال</div>
        <button type="button" class="menu-item" data-nav="inventory">
          <span class="menu-ico gold">${ICO.box}</span>
          <span class="menu-txt"><b>المخزون والأصناف</b><span>${D.items.length} صنف${lowStock ? ` • ${lowStock} منخفض` : ''}</span></span>
          ${ICO.chevronLeft}
        </button>
        <button type="button" class="menu-item" data-nav="docs">
          <span class="menu-ico">${ICO.doc}</span>
          <span class="menu-txt"><b>العروض والطلبيات</b><span>${D.docs.length} مستند قيد الانتظار</span></span>
          ${ICO.chevronLeft}
        </button>
        <button type="button" class="menu-item" data-quick="ret-sale">
          <span class="menu-ico out">${ICO.returnIco}</span>
          <span class="menu-txt"><b>مرتجع بيع / مرتجع شراء</b><span>عكس فاتورة وتحديث المخزون</span></span>
          ${ICO.chevronLeft}
        </button>
        <button type="button" class="menu-item" data-nav="reminders">
          <span class="menu-ico warn">${ICO.bell}</span>
          <span class="menu-txt"><b>التذكيرات والمستحقات</b><span>${dueRem ? `${dueRem} مستحق الآن` : 'إدارة مواعيد السداد'}</span></span>
          ${ICO.chevronLeft}
        </button>
        <button type="button" class="menu-item" data-quick="calc">
          <span class="menu-ico in">${ICO.calc}</span>
          <span class="menu-txt"><b>آلة حاسبة ومحول عملات</b><span>حساب سريع بأسعار الصرف</span></span>
          ${ICO.chevronLeft}
        </button>
      </div>

      <div class="menu-group">
        <div class="menu-group-title">البيانات والأمان</div>
        <button type="button" class="menu-item" data-nav="backup">
          <span class="menu-ico in">${ICO.shield}</span>
          <span class="menu-txt"><b>النسخ الاحتياطي وتصدير Excel/CSV</b><span>حفظ/استعادة JSON + تصدير جداول</span></span>
          ${ICO.chevronLeft}
        </button>
        <button type="button" class="menu-item" data-nav="settings">
          <span class="menu-ico">${ICO.settings}</span>
          <span class="menu-txt"><b>إعدادات المنشأة والضريبة والعملات</b><span>الاسم، الرقم الضريبي، أسعار الصرف</span></span>
          ${ICO.chevronLeft}
        </button>
        <button type="button" class="menu-item" data-action="pin-setup">
          <span class="menu-ico gold">${ICO.lock}</span>
          <span class="menu-txt"><b>قفل التطبيق برمز PIN</b><span>${D.settings.pinHash ? 'مفعل حالياً' : 'غير مفعل'}</span></span>
          ${ICO.chevronLeft}
        </button>
        <button type="button" class="menu-item" data-nav="trash">
          <span class="menu-ico out">${ICO.trash}</span>
          <span class="menu-txt"><b>سلة المحذوفات</b><span>${trCnt} حركة محذوفة</span></span>
          ${ICO.chevronLeft}
        </button>
      </div>
      <div style="text-align:center;font-size:11.5px;color:var(--muted);padding:6px">ميزان برو — الإصدار 1.0.0 • يعمل 100% بدون إنترنت</div>
    `;
  }

  /* --- 7. SUB-VIEWS: Inventory, Docs, Reminders, Trash, Backup, Settings --- */
  function inventory() {
    const val = D.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.cost) || 0), 0);
    return `
      <div class="view-bar"><button type="button" class="back-btn" data-nav="more">${ICO.arrowRight}</button><h2>المخزون والأصناف</h2></div>
      <div class="summary-strip cols-2">
        <div class="sum-box"><span>عدد الأصناف</span><b>${D.items.length}</b></div>
        <div class="sum-box"><span>قيمة المخزون بالتكلفة</span><b class="money pos">${fmt(val)}</b></div>
      </div>
      <button type="button" class="btn block" data-action="new-item" style="margin-bottom:10px">${ICO.plus} إضافة صنف جديد</button>
      ${D.items.length ? `<div class="list">${D.items.map(it => {
        const low = Number(it.qty) <= Number(it.minQty);
        return `<div class="row-card" data-edit-item="${esc(it.id)}">
          <div class="row-avatar ${low ? 'warn' : 'info'}">${ICO.box}</div>
          <div class="row-body">
            <div class="row-title"><span>${esc(it.name)}</span>${low ? '<span class="pill warn">منخفض</span>' : ''}</div>
            <div class="row-meta">${it.sku ? esc(it.sku) + ' • ' : ''}التكلفة: ${fmtRaw(it.cost)} • البيع: ${fmtRaw(it.price)}</div>
          </div>
          <div class="row-end"><span class="row-amt money ${low ? 'neg' : 'pos'}">${fmtRaw(it.qty)}</span><span class="row-sub">${esc(it.unit)}</span></div>
        </div>`;
      }).join('')}</div>` : `<div class="empty">${ICO.box}<p>لم تضف أي أصناف مخزون بعد.<br>يمكنك اختيارها تلقائياً داخل الفواتير.</p></div>`}
    `;
  }

  function docs() {
    return `
      <div class="view-bar"><button type="button" class="back-btn" data-nav="more">${ICO.arrowRight}</button><h2>العروض والطلبيات</h2></div>
      <button type="button" class="btn gold block" data-quick="doc" style="margin-bottom:10px">${ICO.plus} عرض سعر / طلبية جديدة</button>
      ${D.docs.length ? `<div class="list">${D.docs.map((d, i) => {
        const total = d.items.reduce((s, it) => s + it.q * it.p, 0);
        return `<div class="card" style="margin:0">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b>${d.k === 'q' ? 'عرض سعر' : 'طلبية'} #${d.no || i + 1} — ${esc(getAcc(d.a).n)}</b>
            <b class="money">${fmtRaw(total)} ${esc(d.cur)}</b>
          </div>
          <div style="font-size:12px;color:var(--muted);margin:4px 0">${esc(d.date)}${d.validUntil ? ' ← صالح حتى ' + esc(d.validUntil) : ''} • ${d.items.length} صنف</div>
          <div class="btn-row" style="margin-top:8px">
            <button type="button" class="btn in sm" data-conv-doc="${i}">تحويل لفاتورة</button>
            <button type="button" class="btn wa sm" data-wa-doc="${i}">${ICO.msg} واتساب</button>
            <button type="button" class="btn out sm" data-del-doc="${i}">${ICO.trash}</button>
          </div>
        </div>`;
      }).join('')}</div>` : `<div class="empty">${ICO.doc}<p>لا توجد عروض أسعار أو طلبيات حالياً</p></div>`}
    `;
  }

  function reminders() {
    const sorted = [...D.rem].sort((a, b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date));
    return `
      <div class="view-bar"><button type="button" class="back-btn" data-nav="more">${ICO.arrowRight}</button><h2>التذكيرات والمستحقات</h2></div>
      <button type="button" class="btn block" data-action="new-rem" style="margin-bottom:10px">${ICO.plus} تذكير جديد</button>
      ${sorted.length ? `<div class="list">${sorted.map(r => {
        const overdue = !r.done && r.date <= today();
        return `<div class="row-card" style="opacity:${r.done ? '.6' : '1'}">
          <div class="row-avatar ${r.done ? 'in' : overdue ? 'out' : 'warn'}">${r.done ? ICO.check : ICO.clock}</div>
          <div class="row-body">
            <div class="row-title"><span style="${r.done ? 'text-decoration:line-through' : ''}">${esc(r.t)}</span>${r.prio === 'high' && !r.done ? '<span class="pill out">عاجل</span>' : ''}</div>
            <div class="row-meta">${esc(r.date)}${r.accId ? ' • ' + esc(getAcc(r.accId).n) : ''}${r.amt > 0 ? ' • ' + fmtRaw(r.amt) + ' ' + esc(r.cur) : ''}</div>
          </div>
          <div style="display:flex;gap:4px">
            <button type="button" class="btn ${r.done ? 'ghost' : 'in'} sm" data-toggle-rem="${esc(r.id)}">${r.done ? 'إعادة' : 'تم'}</button>
            <button type="button" class="btn out sm" data-del-rem="${esc(r.id)}">×</button>
          </div>
        </div>`;
      }).join('')}</div>` : `<div class="empty">${ICO.bell}<p>لا توجد تذكيرات مسجلة</p></div>`}
    `;
  }

  function trash() {
    const rows = trashTx();
    return `
      <div class="view-bar"><button type="button" class="back-btn" data-nav="more">${ICO.arrowRight}</button><h2>سلة المحذوفات</h2></div>
      ${rows.length ? `
        <button type="button" class="btn out sm" data-action="empty-trash" style="margin-bottom:10px">${ICO.trash} إفراغ السلة نهائياً</button>
        <div class="list">${rows.map(txRow).join('')}</div>` : `<div class="empty">${ICO.trash}<p>سلة المحذوفات فارغة</p></div>`}
    `;
  }

  function backup() {
    return `
      <div class="view-bar"><button type="button" class="back-btn" data-nav="more">${ICO.arrowRight}</button><h2>النسخ الاحتياطي والتصدير</h2></div>
      <div class="card">
        <h3 style="margin:0 0 6px;font-size:14.5px">النسخ الاحتياطي الكامل (JSON)</h3>
        <p style="margin:0 0 10px;font-size:12.5px;color:var(--muted)">يحفظ جميع الحسابات، الفواتير، السندات، المخزون، التذكيرات، والإعدادات. يدعم أيضاً استيراد نسخ الإصدار السابق <code>acc1</code>.</p>
        <div class="btn-row">
          <button type="button" class="btn in" data-action="backup-json">${ICO.download} حفظ نسخة</button>
          <button type="button" class="btn soft" data-action="restore-json">${ICO.upload} استعادة نسخة</button>
        </div>
      </div>
      <div class="card">
        <h3 style="margin:0 0 6px;font-size:14.5px">تصدير جداول Excel / CSV</h3>
        <p style="margin:0 0 10px;font-size:12.5px;color:var(--muted)">ملفات متوافقة مع Microsoft Excel و Google Sheets بالعربية (UTF-8).</p>
        <div class="btn-row">
          <button type="button" class="btn ghost" data-action="export-tx-csv">${ICO.download} الحركات CSV</button>
          <button type="button" class="btn ghost" data-action="export-acc-csv">${ICO.download} الحسابات CSV</button>
        </div>
      </div>
      <div class="card">
        <h3 style="margin:0 0 6px;font-size:14.5px">إدارة البيانات</h3>
        <div class="btn-row">
          <button type="button" class="btn gold sm" data-action="load-demo">تحميل بيانات تجريبية</button>
          <button type="button" class="btn out sm" data-action="reset-all">تصفير البيانات</button>
        </div>
      </div>
    `;
  }

  function settings() {
    const s = D.settings;
    const rates = s.ratesToBase || {};
    return `
      <div class="view-bar"><button type="button" class="back-btn" data-nav="more">${ICO.arrowRight}</button><h2>إعدادات المنشأة</h2></div>
      <form id="settings-form" class="card">
        <div class="fld"><label>اسم المنشأة / المتجر</label><input name="companyName" value="${esc(s.companyName)}"></div>
        <div class="fld"><label>العنوان / الوصف</label><input name="companySub" value="${esc(s.companySub || '')}"></div>
        <div class="form-grid">
          <div class="fld"><label>هاتف المنشأة</label><input name="companyPhone" value="${esc(s.companyPhone || '')}"></div>
          <div class="fld"><label>الرقم الضريبي</label><input name="taxNo" value="${esc(s.taxNo || '')}"></div>
          <div class="fld"><label>الضريبة الافتراضية %</label><input name="defaultTaxPct" type="number" step="any" min="0" value="${s.defaultTaxPct || 0}"></div>
          <div class="fld"><label>العملات (مفصولة بفاصلة)</label><input name="currencies" value="${esc(getCurrencies().join(','))}"></div>
        </div>
        <div class="fld"><label>أسعار الصرف التقريبية مقابل ${esc(getCurrencies()[0])}</label>
          <div class="form-grid">
            ${getCurrencies().map(c => `<div class="fld" style="margin:0"><label>1 ${esc(c)}</label><input name="rate_${esc(c)}" type="number" step="any" value="${rates[c] || 1}"></div>`).join('')}
          </div>
        </div>
        <div class="fld"><label>تذييل الفواتير والسندات</label><input name="footerNote" value="${esc(s.footerNote || '')}"></div>
        <button type="submit" class="btn block" style="margin-top:8px">حفظ الإعدادات</button>
      </form>
    `;
  }

  /* --- Global Search Overlay Results --- */
  function searchResults(q) {
    const term = q.trim().toLowerCase();
    const accs = D.acc.filter(a => ACC_TYPES[a.t] && (a.n.toLowerCase().includes(term) || (a.p || '').includes(term)));
    const txs = liveTx().filter(x => [x.ref, x.k, x.note, ...x.l.map(l => getAcc(l.a).n)].join(' ').toLowerCase().includes(term));
    const its = D.items.filter(i => i.name.toLowerCase().includes(term) || (i.sku || '').toLowerCase().includes(term));
    if (!accs.length && !txs.length && !its.length) return `<div class="empty">${ICO.search}<p>لا توجد نتائج للبحث عن "${esc(q)}"</p></div>`;
    return `
      ${accs.length ? `<div class="sec-head"><h3>الحسابات (${accs.length})</h3></div><div class="list">${accs.map(accountRow).join('')}</div>` : ''}
      ${txs.length ? `<div class="sec-head"><h3>الحركات (${txs.length})</h3></div><div class="list">${txs.map(txRow).join('')}</div>` : ''}
      ${its.length ? `<div class="sec-head"><h3>الأصناف (${its.length})</h3></div><div class="list">${its.map(it => `<div class="row-card" data-edit-item="${esc(it.id)}"><div class="row-avatar info">${ICO.box}</div><div class="row-body"><div class="row-title">${esc(it.name)}</div><div class="row-meta">${fmtRaw(it.qty)} ${esc(it.unit)} • بيع ${fmtRaw(it.price)}</div></div></div>`).join('')}</div>` : ''}
    `;
  }

  return { home, accounts, statement, transactions, reports, more, inventory, docs, reminders, trash, backup, settings, searchResults };
})();
