/* =====================================================================
   ميزان برو — App Controller, Router, Event Delegation, PIN & Toasts
   ===================================================================== */

let _toastTimer = null;
function toast(msg, kind = '') {
  const host = $('toast-host');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => { el.remove(); }, 2800);
}

const App = (() => {
  const state = {
    view: 'home',
    history: [],
    searchOpen: false,
    globalQ: '',
    accFilter: 'all',
    accQuery: '',
    txFilter: 'all',
    txCur: 'all',
    txFrom: '',
    txTo: '',
    txQuery: '',
    stmtAccId: null,
    stmtCur: null,
    stmtFrom: '',
    stmtTo: '',
    reportTab: 'pnl',
    repFrom: '',
    repTo: '',
    dailyDate: today(),
    unlocked: false
  };

  function initIcons() {
    $('search-btn').innerHTML = ICO.search;
    $('search-bar-ico').innerHTML = ICO.search;
    $('rem-ico').innerHTML = ICO.bell;
    $('fab-ico').innerHTML = ICO.plus;
    $('nav-ico-home').innerHTML = ICO.home;
    $('nav-ico-accounts').innerHTML = ICO.users;
    $('nav-ico-transactions').innerHTML = ICO.list;
    $('nav-ico-reports').innerHTML = ICO.chart;
    $('nav-ico-more').innerHTML = ICO.grid;
  }

  function nav(view, opts = {}) {
    if (view !== state.view && !opts.noHistory) state.history.push(state.view);
    state.view = view;
    if (state.searchOpen) {
      state.searchOpen = false;
      state.globalQ = '';
      $('global-q').value = '';
      $('search-bar').classList.add('hidden');
    }
    Object.assign(state, opts);
    render();
    window.scrollTo(0, 0);
  }

  function openStatement(accId) {
    state.stmtAccId = accId;
    state.stmtCur = D.cur;
    state.stmtFrom = '';
    state.stmtTo = '';
    nav('statement');
  }

  function syncChrome() {
    document.body.classList.toggle('dark', !!D.dark);
    Bridge.syncTheme(!!D.dark);
    $('header-title').textContent = D.settings.companyName || 'ميزان برو';
    $('header-sub').textContent = D.settings.companySub || 'النظام المحاسبي المتكامل';
    $('cur-btn').textContent = D.cur;
    $('privacy-btn').innerHTML = D.settings.hideBalances ? ICO.eyeOff : ICO.eye;
    $('theme-btn').innerHTML = D.dark ? ICO.sun : ICO.moon;

    const due = D.rem.filter(r => !r.done && r.date <= today()).length;
    const badge = $('rem-badge');
    badge.textContent = due;
    badge.classList.toggle('hidden', due === 0);

    const activeTab = ['home', 'accounts', 'transactions', 'reports', 'more'].includes(state.view)
      ? state.view
      : state.view === 'statement' ? 'accounts' : 'more';
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === activeTab));
    $('fab-btn').classList.toggle('hidden', ['reports', 'statement', 'settings', 'backup', 'trash'].includes(state.view));
  }

  function render() {
    syncChrome();
    const main = $('main-view');
    if (state.searchOpen && state.globalQ.trim()) {
      main.innerHTML = Views.searchResults(state.globalQ);
      return;
    }
    switch (state.view) {
      case 'home':         main.innerHTML = Views.home(); break;
      case 'accounts':     main.innerHTML = Views.accounts(state); break;
      case 'statement':    main.innerHTML = Views.statement(state); break;
      case 'transactions': main.innerHTML = Views.transactions(state); break;
      case 'reports':      main.innerHTML = Views.reports(state); break;
      case 'more':         main.innerHTML = Views.more(); break;
      case 'inventory':    main.innerHTML = Views.inventory(); break;
      case 'docs':         main.innerHTML = Views.docs(); break;
      case 'reminders':    main.innerHTML = Views.reminders(); break;
      case 'trash':        main.innerHTML = Views.trash(); break;
      case 'backup':       main.innerHTML = Views.backup(); break;
      case 'settings':     main.innerHTML = Views.settings(); break;
      default:             main.innerHTML = Views.home();
    }
    bindViewInputs();
  }

  function bindViewInputs() {
    if ($('acc-q')) {
      $('acc-q').oninput = e => {
        state.accQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const el = $('acc-q');
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      };
    }
    if ($('tx-q')) {
      $('tx-q').oninput = e => {
        state.txQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const el = $('tx-q');
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      };
    }
    if ($('tx-cur')) $('tx-cur').onchange = e => { state.txCur = e.target.value; render(); };
    if ($('tx-from')) $('tx-from').onchange = e => { state.txFrom = e.target.value; render(); };
    if ($('tx-to')) $('tx-to').onchange = e => { state.txTo = e.target.value; render(); };
    if ($('stmt-from')) $('stmt-from').onchange = e => { state.stmtFrom = e.target.value; render(); };
    if ($('stmt-to')) $('stmt-to').onchange = e => { state.stmtTo = e.target.value; render(); };
    if ($('rep-from')) $('rep-from').onchange = e => { state.repFrom = e.target.value; render(); };
    if ($('rep-to')) $('rep-to').onchange = e => { state.repTo = e.target.value; render(); };
    if ($('daily-date')) $('daily-date').onchange = e => { state.dailyDate = e.target.value; render(); };

    if ($('settings-form')) {
      $('settings-form').onsubmit = e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const s = D.settings;
        s.companyName = String(fd.get('companyName') || 'ميزان برو').trim();
        s.companySub = String(fd.get('companySub') || '').trim();
        s.companyPhone = String(fd.get('companyPhone') || '').trim();
        s.taxNo = String(fd.get('taxNo') || '').trim();
        s.defaultTaxPct = Number(fd.get('defaultTaxPct')) || 0;
        s.footerNote = String(fd.get('footerNote') || '').trim();
        const curs = String(fd.get('currencies') || '').split(',').map(x => x.trim()).filter(Boolean);
        if (curs.length) {
          s.currencies = curs;
          if (!curs.includes(D.cur)) D.cur = curs[0];
        }
        s.ratesToBase = s.ratesToBase || {};
        for (const c of getCurrencies()) {
          const val = Number(fd.get('rate_' + c));
          if (val > 0) s.ratesToBase[c] = val;
        }
        saveStore();
        toast('تم حفظ إعدادات المنشأة', 'ok');
        render();
      };
    }
  }

  function handleQuick(key) {
    if (key === 'voucher-in') openVoucherForm('in');
    else if (key === 'voucher-out') openVoucherForm('out');
    else if (key === 'inv-sale') openInvoiceForm('sale');
    else if (key === 'inv-buy') openInvoiceForm('buy');
    else if (key === 'ret-sale') openInvoiceForm('ret_sale');
    else if (key === 'ret-buy') openInvoiceForm('ret_buy');
    else if (key === 'entry') openSimpleEntryForm();
    else if (key === 'multi') openMultiEntryForm();
    else if (key === 'remit') openRemitForm();
    else if (key === 'fx') openExchangeForm();
    else if (key === 'doc') openDocForm();
    else if (key === 'calc') openCalculator();
  }

  function printStatement() {
    const a = getAcc(state.stmtAccId);
    const cur = state.stmtCur || D.cur;
    const st = statementData(a.id, cur, state.stmtFrom, state.stmtTo);
    const dir = st.closing > 0 ? 'عليكم' : st.closing < 0 ? 'لكم' : 'متوازن';
    const html = `
      <div style="border-bottom:2px solid #0F3D6E;padding-bottom:8px;margin-bottom:10px;display:flex;justify-content:space-between">
        <div><h2 style="margin:0;color:#0F3D6E">${esc(D.settings.companyName)}</h2><p style="margin:2px 0;font-size:11px">${esc(D.settings.companySub || '')} ${esc(D.settings.companyPhone || '')}</p></div>
        <div style="text-align:left"><b>كشف حساب</b><br><span style="font-size:11px">${today()}</span></div>
      </div>
      <p style="margin:4px 0"><b>الحساب:</b> ${esc(a.n)} | <b>العملة:</b> ${esc(cur)}${state.stmtFrom ? ' | من: ' + esc(state.stmtFrom) : ''}${state.stmtTo ? ' | إلى: ' + esc(state.stmtTo) : ''}</p>
      <table>
        <thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
        <tbody>
          ${state.stmtFrom ? `<tr><td>${esc(state.stmtFrom)}</td><td>رصيد ما قبل الفترة</td><td>-</td><td>-</td><td>${fmtRaw(st.bf)}</td></tr>` : ''}
          ${st.rows.map(r => `<tr><td>${esc(r.tx.date)}</td><td>${esc(r.tx.k)} #${r.tx.no} ${esc(r.tx.note || '')}</td><td>${r.dr ? fmtRaw(r.dr) : ''}</td><td>${r.cr ? fmtRaw(r.cr) : ''}</td><td>${fmtRaw(r.bal)}</td></tr>`).join('')}
          <tr style="font-weight:bold;background:#E8F0FA"><td colspan="2">الإجمالي / الختامي (${dir})</td><td>${fmtRaw(st.totalDr)}</td><td>${fmtRaw(st.totalCr)}</td><td>${fmtRaw(st.closing)}</td></tr>
        </tbody>
      </table>
      <p style="margin-top:8px;font-size:11.5px"><b>الرصيد النهائي:</b> ${fmtRaw(Math.abs(st.closing))} ${esc(cur)} (${dir}) — ${esc(tafqeet(st.closing, cur))}</p>
    `;
    Bridge.printHtml(html, 'كشف_' + a.n);
  }

  function handleAction(action, el) {
    if (action === 'cycle-cur') {
      const cs = getCurrencies();
      D.cur = cs[(cs.indexOf(D.cur) + 1) % cs.length];
      saveStore();
      render();
      toast('العملة النشطة: ' + D.cur);
    } else if (action === 'open-search') {
      state.searchOpen = true;
      $('search-bar').classList.remove('hidden');
      $('global-q').focus();
    } else if (action === 'close-search') {
      state.searchOpen = false;
      state.globalQ = '';
      $('global-q').value = '';
      $('search-bar').classList.add('hidden');
      render();
    } else if (action === 'toggle-privacy') {
      D.settings.hideBalances = !D.settings.hideBalances;
      saveStore();
      render();
    } else if (action === 'toggle-theme') {
      D.dark = !D.dark;
      saveStore();
      render();
    } else if (action === 'open-quick-fab') {
      openQuickFab();
    } else if (action === 'new-acc') {
      openAccountForm(el.dataset.type || 'cust');
    } else if (action === 'edit-acc') {
      openAccountForm('cust', el.dataset.id);
    } else if (action === 'new-item') {
      openItemForm();
    } else if (action === 'new-rem') {
      openReminderForm();
    } else if (action === 'pin-setup') {
      openPinSetup();
    } else if (action === 'stmt-wa') {
      const a = getAcc(state.stmtAccId), cur = state.stmtCur || D.cur, b = bal(a.id, cur);
      const dir = b > 0 ? 'عليكم' : b < 0 ? 'لكم' : 'متوازن';
      Bridge.openWhatsApp(a.p, `الأخ / ${a.n}\nتحية طيبة من ${D.settings.companyName}\nرصيدكم حتى ${today()}:\n${fmtRaw(Math.abs(b))} ${cur} (${dir})\n${tafqeet(b, cur)}`);
    } else if (action === 'stmt-sms') {
      const a = getAcc(state.stmtAccId), cur = state.stmtCur || D.cur, b = bal(a.id, cur);
      const dir = b > 0 ? 'عليكم' : b < 0 ? 'لكم' : 'متوازن';
      Bridge.openSms(a.p, `${D.settings.companyName}\nرصيدكم حتى ${today()}: ${fmtRaw(Math.abs(b))} ${cur} ${dir}`);
    } else if (action === 'stmt-call') {
      Bridge.dialPhone(getAcc(state.stmtAccId).p);
    } else if (action === 'stmt-print') {
      printStatement();
    } else if (action === 'stmt-csv') {
      const a = getAcc(state.stmtAccId), cur = state.stmtCur || D.cur, st = statementData(a.id, cur, state.stmtFrom, state.stmtTo);
      const csv = [['التاريخ','النوع','الرقم','البيان','مدين','دائن','الرصيد'], ...st.rows.map(r => [r.tx.date, r.tx.k, r.tx.ref, r.tx.note, r.dr, r.cr, r.bal])].map(r => r.map(csvCell).join(',')).join('\r\n');
      Bridge.saveFile(`statement-${today()}.csv`, 'text/csv', csv);
    } else if (action === 'rep-print') {
      const card = $('rep-card');
      if (!card) return;
      Bridge.printHtml(`<h2 style="color:#0F3D6E;margin:0 0 6px">${esc(D.settings.companyName)} — ${today()}</h2>` + card.innerHTML, 'تقرير_' + today());
    } else if (action === 'backup-json') {
      Bridge.saveFile(`mizan-backup-${today()}.json`, 'application/json', JSON.stringify(D, null, 2));
    } else if (action === 'restore-json') {
      Bridge.pickRestoreFile(txt => {
        try {
          const parsed = JSON.parse(txt);
          if (!parsed || !Array.isArray(parsed.acc) || !Array.isArray(parsed.tx)) throw new Error('invalid');
          if (confirm('استبدال البيانات الحالية بمحتوى النسخة الاحتياطية؟')) {
            D = migrateLegacy(parsed);
            saveStore();
            toast('تمت استعادة البيانات بنجاح', 'ok');
            nav('home', { noHistory: true });
          }
        } catch {
          toast('ملف النسخة الاحتياطية غير صالح', 'err');
        }
      });
    } else if (action === 'export-tx-csv') {
      Bridge.saveFile(`transactions-${today()}.csv`, 'text/csv', exportTransactionsCSV());
    } else if (action === 'export-acc-csv') {
      Bridge.saveFile(`accounts-${today()}.csv`, 'text/csv', exportAccountsCSV());
    } else if (action === 'load-demo') {
      if (liveTx().length > 0 && !confirm('سيتم استبدال البيانات الحالية ببيانات تجريبية، متابعة؟')) return;
      loadDemoData();
      toast('تم تحميل بيانات تجريبية جاهزة للاستكشاف', 'ok');
      nav('home', { noHistory: true });
    } else if (action === 'reset-all') {
      if (confirm('هل أنت متأكد من تصفير جميع الحركات والبيانات؟ يُنصح بأخذ نسخة احتياطية أولاً.')) {
        D = defaultState();
        saveStore();
        toast('تم تصفير البيانات', 'ok');
        nav('home', { noHistory: true });
      }
    } else if (action === 'empty-trash') {
      if (confirm('حذف جميع عناصر السلة نهائياً؟')) {
        D.tx = D.tx.filter(x => !x.del);
        saveStore();
        toast('تم إفراغ سلة المحذوفات', 'ok');
        render();
      }
    }
  }

  /* --- Global Event Delegation --- */
  function bindEvents() {
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-action],[data-tab],[data-nav],[data-quick],[data-cat-open],[data-acc-filter],[data-tx-filter],[data-open-stmt],[data-open-tx],[data-stmt-cur],[data-stmt-voucher],[data-rep-tab],[data-go-report],[data-edit-item],[data-conv-doc],[data-wa-doc],[data-del-doc],[data-toggle-rem],[data-del-rem],[data-remind-wa]');
      if (!t) return;

      if (t.dataset.action) return handleAction(t.dataset.action, t);
      if (t.dataset.tab) return nav(t.dataset.tab);
      if (t.dataset.nav) return nav(t.dataset.nav);
      if (t.dataset.quick) return handleQuick(t.dataset.quick);
      if (t.dataset.catOpen) { state.accFilter = t.dataset.catOpen; return nav('accounts'); }
      if (t.dataset.accFilter) { state.accFilter = t.dataset.accFilter; return render(); }
      if (t.dataset.txFilter) { state.txFilter = t.dataset.txFilter; return render(); }
      if (t.dataset.openStmt) return openStatement(t.dataset.openStmt);
      if (t.dataset.openTx) return openTxReceipt(t.dataset.openTx);
      if (t.dataset.stmtCur) { state.stmtCur = t.dataset.stmtCur; return render(); }
      if (t.dataset.stmtVoucher) return openVoucherForm(t.dataset.stmtVoucher, t.dataset.id);
      if (t.dataset.repTab) { state.reportTab = t.dataset.repTab; return render(); }
      if (t.dataset.goReport) { state.reportTab = t.dataset.goReport; return nav('reports'); }
      if (t.dataset.editItem) return openItemForm(t.dataset.editItem);
      if (t.dataset.convDoc !== undefined) {
        const idx = Number(t.dataset.convDoc);
        const d = D.docs[idx];
        if (!d) return;
        return openInvoiceForm('sale', {
          a: d.a, cur: d.cur, items: d.items, disc: d.disc || 0, taxPct: d.taxPct ?? D.settings.defaultTaxPct, note: d.note || '',
          onConverted: () => { D.docs.splice(idx, 1); saveStore(); }
        });
      }
      if (t.dataset.waDoc !== undefined) {
        const d = D.docs[Number(t.dataset.waDoc)];
        if (!d) return;
        const a = getAcc(d.a);
        const tot = d.items.reduce((s, i) => s + i.q * i.p, 0);
        const lines = [`${D.settings.companyName}`, `${d.k === 'q' ? 'عرض سعر' : 'طلبية'} — ${d.date}`, ...d.items.map(i => `• ${i.n}: ${i.q} × ${fmtRaw(i.p)}`), `الإجمالي: ${fmtRaw(tot)} ${d.cur}`];
        return Bridge.openWhatsApp(a.p, lines.join('\n'));
      }
      if (t.dataset.delDoc !== undefined) {
        if (confirm('حذف هذا المستند؟')) { D.docs.splice(Number(t.dataset.delDoc), 1); saveStore(); render(); }
        return;
      }
      if (t.dataset.toggleRem) {
        const r = D.rem.find(x => x.id === t.dataset.toggleRem);
        if (r) { r.done = !r.done; saveStore(); render(); }
        return;
      }
      if (t.dataset.delRem) {
        D.rem = D.rem.filter(x => x.id !== t.dataset.delRem);
        saveStore(); render();
        return;
      }
      if (t.dataset.remindWa) {
        const a = getAcc(t.dataset.remindWa);
        const amt = Number(t.dataset.amt) || 0;
        return Bridge.openWhatsApp(a.p, `الأخ / ${a.n}\nنود تذكيركم بلطف بمستحق حسابكم البالغ ${fmtRaw(amt)} ${D.cur}.\nمع التحية — ${D.settings.companyName}`);
      }
    });

    $('global-q').oninput = e => {
      state.globalQ = e.target.value;
      render();
    };
  }

  /* --- PIN Lock Screen --- */
  function showPinLock() {
    if (!D.settings.pinHash || state.unlocked) return;
    let entered = '';
    const scr = $('pin-screen');
    const draw = (err = false) => {
      scr.innerHTML = `
        <img src="assets/logo.png" alt="ميزان برو">
        <h2 style="margin:0;font-size:19px">${esc(D.settings.companyName)}</h2>
        <p style="margin:4px 0 0;font-size:13px;opacity:.8">${err ? 'رمز غير صحيح — حاول مرة أخرى' : 'أدخل رمز PIN لفتح التطبيق'}</p>
        <div class="pin-dots">${[0,1,2,3].map(i => `<span class="pin-dot ${i < entered.length ? 'filled' : ''}"></span>`).join('')}</div>
        <div class="pin-pad">
          ${['1','2','3','4','5','6','7','8','9','','0','⌫'].map(k => k ? `<button type="button" class="pin-key" data-pk="${k}">${k}</button>` : '<span></span>').join('')}
        </div>
      `;
      scr.querySelectorAll('[data-pk]').forEach(btn => {
        btn.onclick = () => {
          const k = btn.dataset.pk;
          if (k === '⌫') { entered = entered.slice(0, -1); draw(); return; }
          if (entered.length >= 4) return;
          entered += k;
          if (entered.length === 4) {
            if (hashPin(entered) === D.settings.pinHash) {
              state.unlocked = true;
              scr.classList.add('hidden');
              scr.setAttribute('aria-hidden', 'true');
            } else {
              entered = '';
              draw(true);
            }
          } else draw();
        };
      });
    };
    scr.classList.remove('hidden');
    scr.setAttribute('aria-hidden', 'false');
    draw();
  }

  /* --- Android Hardware Back Button Support --- */
  window.closeActiveOverlay = () => {
    if (closeSheet()) return true;
    if (state.searchOpen) { handleAction('close-search'); return true; }
    if (state.view !== 'home') {
      const prev = state.history.pop() || 'home';
      nav(prev, { noHistory: true });
      return true;
    }
    return false;
  };

  function boot() {
    loadStore();
    initIcons();
    bindEvents();
    render();
    showPinLock();
  }

  return { boot, render, nav, state };
})();

document.addEventListener('DOMContentLoaded', App.boot);
