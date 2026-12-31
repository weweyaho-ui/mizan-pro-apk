/* =====================================================================
   ميزان برو — Modal Sheets, Transaction Forms, Inventory & Print Views
   ===================================================================== */

function openSheet(title, bodyHtml, onMount) {
  const root = $('modal-root');
  const sheet = $('modal-sheet');
  sheet.innerHTML = `
    <div class="sheet-handle"></div>
    <div class="sheet-head">
      <h3>${esc(title)}</h3>
      <button type="button" class="sheet-close" id="sheet-close-btn" aria-label="إغلاق">×</button>
    </div>
    <div id="sheet-body">${bodyHtml}</div>
  `;
  root.classList.remove('hidden');
  root.setAttribute('aria-hidden', 'false');
  $('sheet-close-btn').onclick = closeSheet;
  $('modal-backdrop').onclick = closeSheet;
  if (typeof onMount === 'function') onMount(sheet);
}

function closeSheet() {
  const root = $('modal-root');
  if (!root || root.classList.contains('hidden')) return false;
  root.classList.add('hidden');
  root.setAttribute('aria-hidden', 'true');
  $('modal-sheet').innerHTML = '';
  return true;
}

function selOpts(list, selectedId = '') {
  return list.map(o => `<option value="${esc(o.id)}" ${o.id === selectedId ? 'selected' : ''}>${esc(o.n)}</option>`).join('');
}

function curOpts(selectedCur = D.cur) {
  return getCurrencies().map(c => `<option value="${esc(c)}" ${c === selectedCur ? 'selected' : ''}>${esc(c)}</option>`).join('');
}

function partyBalanceLabel(accId, cur = D.cur) {
  if (!accId) return '';
  const a = getAcc(accId);
  const b = bal(accId, cur);
  if (Math.abs(b) < 0.005) return `الرصيد الحالي: 0 ${cur} (متوازن)`;
  if (a.t === 'cust' || a.t === 'supp' || a.t === 'emp') {
    return `الرصيد الحالي: ${fmtRaw(Math.abs(b))} ${cur} ${b > 0 ? '(عليه)' : '(له)'}`;
  }
  return `الرصيد الحالي: ${fmtRaw(a.t === 'sale' || a.t === 'comm' ? -b : b)} ${cur}`;
}

/* --- 1. Quick FAB Action Picker --- */
function openQuickFab() {
  const html = `
    <div class="quick-grid">
      <button type="button" class="q-btn" data-fab="voucher-in"><span class="q-ico in">${ICO.arrowDown}</span><span class="q-lbl">سند قبض</span></button>
      <button type="button" class="q-btn" data-fab="voucher-out"><span class="q-ico out">${ICO.arrowUp}</span><span class="q-lbl">سند صرف</span></button>
      <button type="button" class="q-btn" data-fab="inv-sale"><span class="q-ico in">${ICO.invoice}</span><span class="q-lbl">فاتورة بيع</span></button>
      <button type="button" class="q-btn" data-fab="inv-buy"><span class="q-ico out">${ICO.cart}</span><span class="q-lbl">فاتورة شراء</span></button>
      <button type="button" class="q-btn" data-fab="entry"><span class="q-ico info">${ICO.journal}</span><span class="q-lbl">قيد بسيط</span></button>
      <button type="button" class="q-btn" data-fab="multi"><span class="q-ico info">${ICO.list}</span><span class="q-lbl">قيد متعدد</span></button>
      <button type="button" class="q-btn" data-fab="remit"><span class="q-ico">${ICO.send}</span><span class="q-lbl">حوالة مالية</span></button>
      <button type="button" class="q-btn" data-fab="fx"><span class="q-ico gold">${ICO.swap}</span><span class="q-lbl">صرف عملات</span></button>
      <button type="button" class="q-btn" data-fab="ret-sale"><span class="q-ico out">${ICO.returnIco}</span><span class="q-lbl">مرتجع بيع</span></button>
      <button type="button" class="q-btn" data-fab="ret-buy"><span class="q-ico in">${ICO.returnIco}</span><span class="q-lbl">مرتجع شراء</span></button>
      <button type="button" class="q-btn" data-fab="doc"><span class="q-ico gold">${ICO.doc}</span><span class="q-lbl">عرض/طلبية</span></button>
      <button type="button" class="q-btn" data-fab="acc"><span class="q-ico">${ICO.users}</span><span class="q-lbl">حساب جديد</span></button>
    </div>
  `;
  openSheet('إضافة عملية جديدة', html, sheet => {
    sheet.querySelectorAll('[data-fab]').forEach(btn => {
      btn.onclick = () => {
        const act = btn.dataset.fab;
        closeSheet();
        if (act === 'voucher-in') openVoucherForm('in');
        else if (act === 'voucher-out') openVoucherForm('out');
        else if (act === 'inv-sale') openInvoiceForm('sale');
        else if (act === 'inv-buy') openInvoiceForm('buy');
        else if (act === 'ret-sale') openInvoiceForm('ret_sale');
        else if (act === 'ret-buy') openInvoiceForm('ret_buy');
        else if (act === 'entry') openSimpleEntryForm();
        else if (act === 'multi') openMultiEntryForm();
        else if (act === 'remit') openRemitForm();
        else if (act === 'fx') openExchangeForm();
        else if (act === 'doc') openDocForm();
        else if (act === 'acc') openAccountForm('cust');
      };
    });
  });
}

/* --- 2. Receipt / Payment Voucher (سند قبض / سند صرف) --- */
function openVoucherForm(defaultKind = 'in', defaultAccId = '') {
  let kind = defaultKind;
  const partyList = accOpts('cust', 'supp', 'emp', 'exp', 'asset', 'sale', 'comm', 'cap');
  const cashList = cashAccounts();
  if (!partyList.length) return toast('أضف حساباً أولاً', 'err');

  const html = `
    <div class="seg-tabs">
      <button type="button" class="seg-tab in ${kind === 'in' ? 'active' : ''}" data-k="in">سند قبض (دخل)</button>
      <button type="button" class="seg-tab out ${kind === 'out' ? 'active' : ''}" data-k="out">سند صرف (دفع)</button>
    </div>
    <div class="hint-box" id="v-bal-hint"></div>
    <form id="v-form">
      <div class="fld"><label>الحساب (العميل / المورد / المصروف...)</label><select name="a" id="v-acc">${selOpts(partyList, defaultAccId || partyList[0].id)}</select></div>
      <div class="form-grid">
        <div class="fld"><label>الصندوق / البنك</label><select name="b">${selOpts(cashList, firstCashId())}</select></div>
        <div class="fld"><label>طريقة الدفع</label><select name="method"><option>نقد</option><option>حوالة بنكية</option><option>محفظة إلكترونية</option><option>شيك</option></select></div>
        <div class="fld"><label>المبلغ</label><input name="x" type="number" step="any" min="0.01" placeholder="0.00" required inputmode="decimal"></div>
        <div class="fld"><label>العملة</label><select name="c" id="v-cur">${curOpts(D.cur)}</select></div>
        <div class="fld full"><label>التاريخ</label><input name="date" type="date" value="${today()}" required></div>
        <div class="fld full"><label>البيان / الملاحظة</label><input name="note" placeholder="مثال: دفعة من الحساب، إيجار، مبيعات..."></div>
      </div>
      <div class="form-err hidden" id="v-err"></div>
      <div class="btn-row" style="margin-top:8px">
        <button type="submit" class="btn ${kind === 'in' ? 'in' : 'out'}" id="v-submit">حفظ السند</button>
        <button type="button" class="btn ghost" id="v-cancel">إلغاء</button>
      </div>
    </form>
  `;

  openSheet('سند قبض / صرف', html, sheet => {
    const updateHint = () => {
      $('v-bal-hint').textContent = partyBalanceLabel($('v-acc').value, $('v-cur').value);
    };
    updateHint();
    $('v-acc').onchange = updateHint;
    $('v-cur').onchange = updateHint;
    $('v-cancel').onclick = closeSheet;
    sheet.querySelectorAll('.seg-tab').forEach(btn => {
      btn.onclick = () => {
        kind = btn.dataset.k;
        sheet.querySelectorAll('.seg-tab').forEach(t => t.classList.toggle('active', t.dataset.k === kind));
        $('v-submit').className = 'btn ' + (kind === 'in' ? 'in' : 'out');
      };
    });
    $('v-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const amt = Number(fd.get('x'));
      if (!(amt > 0)) { $('v-err').textContent = 'أدخل مبلغاً صحيحاً أكبر من صفر'; $('v-err').classList.remove('hidden'); return; }
      const a = fd.get('a'), b = fd.get('b'), c = fd.get('c'), s = kind === 'in' ? 1 : -1;
      const tx = postTx(kind === 'in' ? 'سند قبض' : 'سند صرف', {
        date: fd.get('date'), cur: c, method: fd.get('method'), party: a, total: amt, note: fd.get('note')
      }, [{ a: b, d: s * amt, c }, { a, d: -s * amt, c }]);
      Bridge.haptic();
      closeSheet();
      toast('تم حفظ ' + tx.k + ' (' + tx.ref + ')', 'ok');
      App.render();
      openTxReceipt(tx.id);
    };
  });
}

/* --- 3. Simple Journal Entry (قيد بسيط) --- */
function openSimpleEntryForm() {
  const all = accOpts();
  const html = `
    <form id="je-form">
      <div class="fld"><label>الحساب المدين (من حـ/)</label><select name="a">${selOpts(all)}</select></div>
      <div class="fld"><label>الحساب الدائن (إلى حـ/)</label><select name="b">${selOpts(all, all[1] ? all[1].id : '')}</select></div>
      <div class="form-grid">
        <div class="fld"><label>المبلغ</label><input name="x" type="number" step="any" min="0.01" placeholder="0.00" required inputmode="decimal"></div>
        <div class="fld"><label>العملة</label><select name="c">${curOpts(D.cur)}</select></div>
        <div class="fld full"><label>التاريخ</label><input name="date" type="date" value="${today()}" required></div>
        <div class="fld full"><label>البيان</label><input name="note" placeholder="وصف القيد المحاسبي..."></div>
      </div>
      <div class="form-err hidden" id="je-err"></div>
      <div class="btn-row" style="margin-top:8px">
        <button type="submit" class="btn">ترحيل القيد</button>
        <button type="button" class="btn ghost" id="je-cancel">إلغاء</button>
      </div>
    </form>
  `;
  openSheet('قيد يومي بسيط', html, () => {
    $('je-cancel').onclick = closeSheet;
    $('je-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const a = fd.get('a'), b = fd.get('b'), x = Number(fd.get('x')), c = fd.get('c');
      const err = !(x > 0) ? 'أدخل مبلغاً أكبر من صفر' : a === b ? 'اختر حسابين مختلفين' : '';
      if (err) { $('je-err').textContent = err; $('je-err').classList.remove('hidden'); return; }
      const tx = postTx('قيد', { date: fd.get('date'), cur: c, total: x, note: fd.get('note') }, [{ a, d: x, c }, { a: b, d: -x, c }]);
      Bridge.haptic();
      closeSheet();
      toast('تم ترحيل القيد ' + tx.ref, 'ok');
      App.render();
    };
  });
}

/* --- 4. Compound Multi-line Journal Entry (قيد متعدد / مركب) --- */
function openMultiEntryForm() {
  const all = accOpts();
  const makeRow = () => `
    <div class="line-row j-row">
      <div class="line-row-top">
        <select class="j-acc">${selOpts(all)}</select>
        <button type="button" class="rm-line" title="حذف السطر">×</button>
      </div>
      <div class="line-row-cols cols-2">
        <input class="j-dr" type="number" step="any" min="0" placeholder="مدين" inputmode="decimal">
        <input class="j-cr" type="number" step="any" min="0" placeholder="دائن" inputmode="decimal">
      </div>
    </div>`;

  const html = `
    <form id="mj-form">
      <div class="form-grid">
        <div class="fld"><label>العملة</label><select name="c">${curOpts(D.cur)}</select></div>
        <div class="fld"><label>التاريخ</label><input name="date" type="date" value="${today()}" required></div>
        <div class="fld full"><label>البيان العام</label><input name="note" placeholder="وصف القيد المركب..."></div>
      </div>
      <div id="j-rows">${makeRow()}${makeRow()}</div>
      <div class="btn-row" style="margin-bottom:8px">
        <button type="button" class="btn soft sm" id="j-add">+ إضافة سطر</button>
        <button type="button" class="btn ghost sm" id="j-balance">موازنة الفرق</button>
      </div>
      <div class="totals-box">
        <div class="t-line"><span>إجمالي المدين:</span><b class="money" id="j-sum-dr">0</b></div>
        <div class="t-line"><span>إجمالي الدائن:</span><b class="money" id="j-sum-cr">0</b></div>
        <div class="t-line big"><span>الفرق:</span><b class="money" id="j-diff">0</b></div>
      </div>
      <div class="form-err hidden" id="mj-err"></div>
      <div class="btn-row"><button type="submit" class="btn">ترحيل القيد</button><button type="button" class="btn ghost" id="mj-cancel">إلغاء</button></div>
    </form>
  `;

  openSheet('قيد يومي متعدد (مركب)', html, sheet => {
    const calc = () => {
      let dr = 0, cr = 0;
      sheet.querySelectorAll('.j-row').forEach(r => {
        dr += Number(r.querySelector('.j-dr').value) || 0;
        cr += Number(r.querySelector('.j-cr').value) || 0;
      });
      const diff = round2(dr - cr);
      $('j-sum-dr').textContent = fmtRaw(dr);
      $('j-sum-cr').textContent = fmtRaw(cr);
      $('j-diff').textContent = fmtRaw(diff);
      $('j-diff').style.color = Math.abs(diff) < 0.01 ? 'var(--in)' : 'var(--out)';
      return diff;
    };
    const bindRow = r => {
      r.querySelector('.rm-line').onclick = () => { if (sheet.querySelectorAll('.j-row').length > 2) { r.remove(); calc(); } };
      r.querySelector('.j-dr').oninput = () => { if (r.querySelector('.j-dr').value) r.querySelector('.j-cr').value = ''; calc(); };
      r.querySelector('.j-cr').oninput = () => { if (r.querySelector('.j-cr').value) r.querySelector('.j-dr').value = ''; calc(); };
    };
    sheet.querySelectorAll('.j-row').forEach(bindRow);
    $('j-add').onclick = () => {
      $('j-rows').insertAdjacentHTML('beforeend', makeRow());
      bindRow($('j-rows').lastElementChild);
    };
    $('j-balance').onclick = () => {
      const diff = calc();
      if (Math.abs(diff) < 0.01) return;
      const last = $('j-rows').lastElementChild;
      if (diff > 0) { last.querySelector('.j-cr').value = round2(diff); last.querySelector('.j-dr').value = ''; }
      else { last.querySelector('.j-dr').value = round2(-diff); last.querySelector('.j-cr').value = ''; }
      calc();
    };
    $('mj-cancel').onclick = closeSheet;
    $('mj-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const c = fd.get('c');
      const lines = [];
      sheet.querySelectorAll('.j-row').forEach(r => {
        const dr = Number(r.querySelector('.j-dr').value) || 0;
        const cr = Number(r.querySelector('.j-cr').value) || 0;
        if (dr || cr) lines.push({ a: r.querySelector('.j-acc').value, d: round2(dr - cr), c });
      });
      const diff = calc();
      if (lines.length < 2) { $('mj-err').textContent = 'أدخل سطرين على الأقل'; $('mj-err').classList.remove('hidden'); return; }
      if (Math.abs(diff) > 0.01) { $('mj-err').textContent = 'القيد غير متوازن — الفرق: ' + fmtRaw(diff); $('mj-err').classList.remove('hidden'); return; }
      const total = round2(lines.filter(l => l.d > 0).reduce((s, l) => s + l.d, 0));
      const tx = postTx('قيد متعدد', { date: fd.get('date'), cur: c, total, note: fd.get('note') }, lines);
      Bridge.haptic();
      closeSheet();
      toast('تم ترحيل القيد المركب ' + tx.ref, 'ok');
      App.render();
    };
  });
}

/* --- 5. Invoice & Return Form (بيع / شراء / مرتجع + خصم + ضريبة + دفع جزئي + مخزون) --- */
function openInvoiceForm(defaultKind = 'sale', prefill = null) {
  let kind = defaultKind; // sale | buy | ret_sale | ret_buy
  const isSaleSide = () => kind === 'sale' || kind === 'ret_sale';
  const kindTitle = () => ({ sale: 'فاتورة بيع', buy: 'فاتورة شراء', ret_sale: 'مرتجع بيع', ret_buy: 'مرتجع شراء' }[kind]);
  const cashList = cashAccounts();

  const itemDataList = D.items.length
    ? `<datalist id="inv-items-dl">${D.items.map(it => `<option value="${esc(it.name)}"></option>`).join('')}</datalist>`
    : '';

  const makeRow = (pref = {}) => `
    <div class="line-row i-row" data-item-id="${esc(pref.itemId || '')}">
      <div class="line-row-top">
        <input class="i-name" list="inv-items-dl" placeholder="اسم الصنف أو الخدمة..." value="${esc(pref.n || '')}">
        <button type="button" class="rm-line" title="حذف">×</button>
      </div>
      <div class="line-row-cols">
        <input class="i-q" type="number" step="any" min="0" placeholder="الكمية" value="${pref.q || ''}" inputmode="decimal">
        <input class="i-p" type="number" step="any" min="0" placeholder="السعر" value="${pref.p || ''}" inputmode="decimal">
        <input class="i-tot" type="text" readonly placeholder="الإجمالي" style="background:var(--surface-2);font-weight:700">
      </div>
    </div>`;

  const initialRows = prefill && prefill.items && prefill.items.length
    ? prefill.items.map(makeRow).join('')
    : makeRow();

  const html = `
    ${itemDataList}
    <div class="seg-tabs cols-4">
      <button type="button" class="seg-tab in ${kind === 'sale' ? 'active' : ''}" data-ik="sale">بيع</button>
      <button type="button" class="seg-tab out ${kind === 'buy' ? 'active' : ''}" data-ik="buy">شراء</button>
      <button type="button" class="seg-tab out ${kind === 'ret_sale' ? 'active' : ''}" data-ik="ret_sale">م.بيع</button>
      <button type="button" class="seg-tab in ${kind === 'ret_buy' ? 'active' : ''}" data-ik="ret_buy">م.شراء</button>
    </div>
    <form id="inv-form">
      <div class="form-grid">
        <div class="fld"><label>طريقة الدفع</label><select name="pay" id="inv-pay"><option value="later">آجل (على الحساب)</option><option value="cash">نقداً (بالكامل)</option><option value="partial">دفع جزئي</option></select></div>
        <div class="fld"><label>العملة</label><select name="c" id="inv-cur">${curOpts(prefill?.cur || D.cur)}</select></div>
        <div class="fld full" id="inv-party-wrap"><label id="inv-party-lbl">العميل</label><select name="party" id="inv-party"></select></div>
        <div class="fld" id="inv-cash-wrap"><label>الصندوق / البنك</label><select name="cash">${selOpts(cashList, firstCashId())}</select></div>
        <div class="fld" id="inv-paid-wrap"><label>المدفوع الآن</label><input name="paid" id="inv-paid" type="number" step="any" min="0" placeholder="0" inputmode="decimal"></div>
        <div class="fld full"><label>التاريخ</label><input name="date" type="date" value="${today()}" required></div>
      </div>

      <div class="fld" style="margin-top:4px"><label>الأصناف / البنود ${D.items.length ? '(اختر من المخزون أو اكتب حراً)' : ''}</label></div>
      <div id="inv-rows">${initialRows}</div>
      <button type="button" class="btn soft sm block" id="inv-add" style="margin-bottom:8px">+ إضافة صنف</button>

      <div class="form-grid">
        <div class="fld"><label>خصم (مبلغ)</label><input name="disc" id="inv-disc" type="number" step="any" min="0" value="${prefill?.disc || 0}" inputmode="decimal"></div>
        <div class="fld"><label>الضريبة %</label><input name="taxPct" id="inv-tax" type="number" step="any" min="0" value="${prefill?.taxPct ?? D.settings.defaultTaxPct}" inputmode="decimal"></div>
        <div class="fld full"><label>ملاحظة</label><input name="note" value="${esc(prefill?.note || '')}" placeholder="رقم الفاتورة المرجعي أو ملاحظات..."></div>
      </div>

      <div class="totals-box">
        <div class="t-line"><span>المجموع الفرعي:</span><b class="money" id="inv-sub">0</b></div>
        <div class="t-line"><span>الخصم:</span><b class="money" id="inv-disc-v">0</b></div>
        <div class="t-line"><span>الضريبة:</span><b class="money" id="inv-tax-v">0</b></div>
        <div class="t-line big"><span>الإجمالي النهائي:</span><b class="money" id="inv-grand">0</b></div>
        <div class="t-line hidden" id="inv-rem-line"><span>المتبقي آجل:</span><b class="money" id="inv-rem-v" style="color:var(--out)">0</b></div>
      </div>
      <div class="form-err hidden" id="inv-err"></div>
      <div class="btn-row"><button type="submit" class="btn in" id="inv-submit">حفظ وترحيل</button><button type="button" class="btn ghost" id="inv-cancel">إلغاء</button></div>
    </form>
  `;

  openSheet(kindTitle(), html, sheet => {
    const syncParty = () => {
      const targetType = isSaleSide() ? 'cust' : 'supp';
      const list = accOpts(targetType);
      $('inv-party-lbl').textContent = isSaleSide() ? 'العميل' : 'المورد';
      $('inv-party').innerHTML = list.length ? selOpts(list, prefill?.a || list[0].id) : '<option value="">— أضف حساباً أولاً —</option>';
      $('inv-submit').className = 'btn ' + (kind === 'sale' || kind === 'ret_buy' ? 'in' : 'out');
    };
    const syncPay = () => {
      const p = $('inv-pay').value;
      $('inv-party-wrap').classList.toggle('hidden', p === 'cash');
      $('inv-cash-wrap').classList.toggle('hidden', p === 'later');
      $('inv-paid-wrap').classList.toggle('hidden', p !== 'partial');
      $('inv-rem-line').classList.toggle('hidden', p !== 'partial');
      recalc();
    };
    const recalc = () => {
      let sub = 0;
      sheet.querySelectorAll('.i-row').forEach(r => {
        const q = Number(r.querySelector('.i-q').value) || 0;
        const p = Number(r.querySelector('.i-p').value) || 0;
        const t = round2(q * p);
        sub += t;
        r.querySelector('.i-tot').value = t > 0 ? fmtRaw(t) : '';
      });
      const disc = Math.max(0, Number($('inv-disc').value) || 0);
      const afterDisc = Math.max(0, round2(sub - disc));
      const taxPct = Math.max(0, Number($('inv-tax').value) || 0);
      const tax = round2(afterDisc * taxPct / 100);
      const grand = round2(afterDisc + tax);
      const paid = Number($('inv-paid').value) || 0;
      $('inv-sub').textContent = fmtRaw(sub);
      $('inv-disc-v').textContent = fmtRaw(disc);
      $('inv-tax-v').textContent = fmtRaw(tax);
      $('inv-grand').textContent = fmtRaw(grand);
      $('inv-rem-v').textContent = fmtRaw(Math.max(0, grand - paid));
      return { sub: round2(sub), disc: round2(disc), afterDisc, taxPct, tax, grand };
    };
    const bindRow = r => {
      r.querySelector('.rm-line').onclick = () => { if (sheet.querySelectorAll('.i-row').length > 1) { r.remove(); recalc(); } };
      r.querySelector('.i-q').oninput = recalc;
      r.querySelector('.i-p').oninput = recalc;
      r.querySelector('.i-name').onchange = () => {
        const nm = r.querySelector('.i-name').value.trim();
        const found = D.items.find(it => it.name === nm);
        if (found) {
          r.dataset.itemId = found.id;
          r.querySelector('.i-p').value = isSaleSide() ? found.price : found.cost;
          if (!r.querySelector('.i-q').value) r.querySelector('.i-q').value = 1;
          recalc();
        } else {
          r.dataset.itemId = '';
        }
      };
    };

    syncParty();
    syncPay();
    sheet.querySelectorAll('.i-row').forEach(bindRow);
    $('inv-pay').onchange = syncPay;
    $('inv-disc').oninput = recalc;
    $('inv-tax').oninput = recalc;
    $('inv-paid').oninput = recalc;
    $('inv-add').onclick = () => {
      $('inv-rows').insertAdjacentHTML('beforeend', makeRow());
      bindRow($('inv-rows').lastElementChild);
    };
    sheet.querySelectorAll('[data-ik]').forEach(btn => {
      btn.onclick = () => {
        kind = btn.dataset.ik;
        sheet.querySelectorAll('[data-ik]').forEach(t => t.classList.toggle('active', t.dataset.ik === kind));
        sheet.querySelector('.sheet-head h3').textContent = kindTitle();
        syncParty();
      };
    });
    $('inv-cancel').onclick = closeSheet;

    $('inv-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const items = [];
      sheet.querySelectorAll('.i-row').forEach(r => {
        const n = r.querySelector('.i-name').value.trim() || 'صنف';
        const q = Number(r.querySelector('.i-q').value) || 0;
        const p = Number(r.querySelector('.i-p').value) || 0;
        if (q > 0 && p > 0) items.push({ itemId: r.dataset.itemId || '', n, q, p });
      });
      const showErr = msg => { $('inv-err').textContent = msg; $('inv-err').classList.remove('hidden'); };
      if (!items.length) return showErr('أدخل صنفاً واحداً على الأقل بكمية وسعر');

      const pay = fd.get('pay');
      const party = fd.get('party');
      const cashId = fd.get('cash');
      const c = fd.get('c');
      const { sub, disc, taxPct, tax, grand } = recalc();
      if (disc > sub) return showErr('الخصم لا يمكن أن يتجاوز المجموع الفرعي');
      if (pay !== 'cash' && !party) return showErr(isSaleSide() ? 'اختر أو أضف عميلاً أولاً' : 'اختر أو أضف مورداً أولاً');

      const paidNow = pay === 'cash' ? grand : pay === 'later' ? 0 : Math.min(grand, Math.max(0, Number(fd.get('paid')) || 0));
      const remAmt = round2(grand - paidNow);

      // Build strictly balanced double-entry lines
      const lines = [];
      if (kind === 'sale') {
        if (paidNow > 0) lines.push({ a: cashId, d: paidNow, c });
        if (remAmt > 0) lines.push({ a: party, d: remAmt, c });
        if (disc > 0) lines.push({ a: 'disc', d: disc, c });
        lines.push({ a: 'sale', d: -sub, c });
        if (tax > 0) lines.push({ a: 'tax', d: -tax, c });
        applyStockChange(items, -1);
      } else if (kind === 'buy') {
        lines.push({ a: 'buy', d: round2(sub - disc), c });
        if (tax > 0) lines.push({ a: 'tax', d: tax, c });
        if (paidNow > 0) lines.push({ a: cashId, d: -paidNow, c });
        if (remAmt > 0) lines.push({ a: party, d: -remAmt, c });
        applyStockChange(items, 1);
      } else if (kind === 'ret_sale') {
        lines.push({ a: 'sale', d: round2(sub - disc), c });
        if (tax > 0) lines.push({ a: 'tax', d: tax, c });
        if (paidNow > 0) lines.push({ a: cashId, d: -paidNow, c });
        if (remAmt > 0) lines.push({ a: party, d: -remAmt, c });
        applyStockChange(items, 1);
      } else if (kind === 'ret_buy') {
        if (paidNow > 0) lines.push({ a: cashId, d: paidNow, c });
        if (remAmt > 0) lines.push({ a: party, d: remAmt, c });
        lines.push({ a: 'buy', d: -round2(sub - disc), c });
        if (tax > 0) lines.push({ a: 'tax', d: -tax, c });
        applyStockChange(items, -1);
      }

      // Check credit limit warning (non-blocking toast)
      if (kind === 'sale' && remAmt > 0) {
        const pa = getAcc(party);
        const newBal = round2(bal(party, c) + remAmt);
        if (pa.limit > 0 && newBal > pa.limit) {
          toast(`تنبيه: تجاوز ${pa.n} الحد الائتماني (${fmtRaw(pa.limit)} ${c})`, 'err');
        }
      }

      const tx = postTx(kindTitle(), {
        date: fd.get('date'), cur: c, pay, party: pay === 'cash' ? '' : party,
        items, sub, disc, taxPct, tax, total: grand, paid: paidNow,
        note: fd.get('note') || items.map(i => `${i.n} ×${i.q}`).join('، ')
      }, lines);

      if (prefill && prefill.onConverted) prefill.onConverted();
      Bridge.haptic();
      closeSheet();
      toast('تم حفظ ' + tx.k + ' (' + tx.ref + ')', 'ok');
      App.render();
      openTxReceipt(tx.id);
    };
  });
}

/* --- 6. Remittance Form (حوالة مالية مع اختيار صندوق العمولة) --- */
function openRemitForm() {
  const parties = accOpts('cash', 'cust', 'supp');
  const cashList = cashAccounts();
  const html = `
    <form id="rm-form">
      <div class="form-grid">
        <div class="fld full"><label>من حساب (المرسل / الصندوق)</label><select name="b">${selOpts(parties, firstCashId())}</select></div>
        <div class="fld full"><label>إلى حساب (المستلم / الصندوق)</label><select name="a">${selOpts(parties, parties[1] ? parties[1].id : '')}</select></div>
        <div class="fld"><label>المبلغ</label><input name="x" type="number" step="any" min="0.01" required inputmode="decimal"></div>
        <div class="fld"><label>العملة</label><select name="c">${curOpts(D.cur)}</select></div>
        <div class="fld"><label>العمولة (تُقيد إيراداً)</label><input name="fee" type="number" step="any" min="0" value="0" inputmode="decimal"></div>
        <div class="fld"><label>صندوق العمولة</label><select name="feeCash">${selOpts(cashList, firstCashId())}</select></div>
        <div class="fld full"><label>التاريخ</label><input name="date" type="date" value="${today()}" required></div>
        <div class="fld full"><label>اسم المستلم ورقم الحوالة</label><input name="note" placeholder="رقم الحوالة / شبكة التحويل / اسم المستلم"></div>
      </div>
      <div class="form-err hidden" id="rm-err"></div>
      <div class="btn-row"><button type="submit" class="btn">حفظ الحوالة</button><button type="button" class="btn ghost" id="rm-cancel">إلغاء</button></div>
    </form>
  `;
  openSheet('حوالة مالية جديدة', html, () => {
    $('rm-cancel').onclick = closeSheet;
    $('rm-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const a = fd.get('a'), b = fd.get('b'), x = Number(fd.get('x')), fee = Number(fd.get('fee')) || 0, c = fd.get('c');
      const err = !(x > 0) ? 'أدخل مبلغ الحوالة' : a === b ? 'اختر حسابين مختلفين' : '';
      if (err) { $('rm-err').textContent = err; $('rm-err').classList.remove('hidden'); return; }
      const lines = [{ a, d: x, c }, { a: b, d: -x, c }];
      if (fee > 0) lines.push({ a: fd.get('feeCash'), d: fee, c }, { a: 'comm', d: -fee, c });
      const tx = postTx('حوالة', { date: fd.get('date'), cur: c, total: x, note: fd.get('note') }, lines);
      Bridge.haptic();
      closeSheet();
      toast('تم تسجيل الحوالة ' + tx.ref, 'ok');
      App.render();
    };
  });
}

/* --- 7. Currency Exchange Form (صرف عملات مع سعر الصرف التلقائي) --- */
function openExchangeForm() {
  const cashList = cashAccounts();
  const curs = getCurrencies();
  const c2Def = curs.find(x => x !== D.cur) || curs[0];
  const html = `
    <form id="fx-form">
      <div class="fld"><label>الصندوق / البنك</label><select name="a">${selOpts(cashList, firstCashId())}</select></div>
      <div class="form-grid">
        <div class="fld"><label>من عملة (مدفوع)</label><select name="c" id="fx-c1">${curOpts(D.cur)}</select></div>
        <div class="fld"><label>المبلغ المدفوع</label><input name="x" id="fx-x" type="number" step="any" min="0.01" required inputmode="decimal"></div>
        <div class="fld"><label>إلى عملة (مستلم)</label><select name="c2" id="fx-c2">${curOpts(c2Def)}</select></div>
        <div class="fld"><label>المبلغ المستلم</label><input name="y" id="fx-y" type="number" step="any" min="0.01" required inputmode="decimal"></div>
        <div class="fld full"><label>التاريخ</label><input name="date" type="date" value="${today()}" required></div>
      </div>
      <div class="hint-box" id="fx-rate-hint">سعر الصرف الضمني: —</div>
      <div class="form-err hidden" id="fx-err"></div>
      <div class="btn-row"><button type="submit" class="btn gold">تنفيذ الصرف</button><button type="button" class="btn ghost" id="fx-cancel">إلغاء</button></div>
    </form>
  `;
  openSheet('صرف ومصارفة عملات', html, () => {
    const updateRate = () => {
      const x = Number($('fx-x').value) || 0, y = Number($('fx-y').value) || 0;
      const c1 = $('fx-c1').value, c2 = $('fx-c2').value;
      if (x > 0 && y > 0 && c1 !== c2) {
        const r1 = y / x, r2 = x / y;
        $('fx-rate-hint').textContent = `1 ${c1} = ${fmtRaw(r1)} ${c2}  |  1 ${c2} = ${fmtRaw(r2)} ${c1}`;
      } else $('fx-rate-hint').textContent = 'سعر الصرف الضمني: —';
    };
    ['fx-x', 'fx-y', 'fx-c1', 'fx-c2'].forEach(id => $(id).oninput = updateRate);
    $('fx-cancel').onclick = closeSheet;
    $('fx-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const a = fd.get('a'), c1 = fd.get('c'), c2 = fd.get('c2');
      const x = Number(fd.get('x')), y = Number(fd.get('y'));
      const err = !(x > 0 && y > 0) ? 'أدخل المبلغين' : c1 === c2 ? 'اختر عملتين مختلفتين' : '';
      if (err) { $('fx-err').textContent = err; $('fx-err').classList.remove('hidden'); return; }
      const tx = postTx('صرف عملة', {
        date: fd.get('date'), cur: c1, total: x,
        note: `${fmtRaw(x)} ${c1} مقابل ${fmtRaw(y)} ${c2}`
      }, [
        { a, d: -x, c: c1 }, { a: 'fx', d: x, c: c1 },
        { a, d: y, c: c2 }, { a: 'fx', d: -y, c: c2 }
      ]);
      Bridge.haptic();
      closeSheet();
      toast('تم تنفيذ صرف العملة ' + tx.ref, 'ok');
      App.render();
    };
  });
}

/* --- 8. Quotation / Order Form (عرض سعر / طلبية) --- */
function openDocForm() {
  const custs = accOpts('cust');
  if (!custs.length) return toast('أضف عميلاً أولاً من تبويب الحسابات', 'err');
  const makeRow = () => `
    <div class="line-row d-row">
      <div class="line-row-top">
        <input class="d-name" list="doc-items-dl" placeholder="اسم الصنف...">
        <button type="button" class="rm-line">×</button>
      </div>
      <div class="line-row-cols cols-2">
        <input class="d-q" type="number" step="any" min="0" placeholder="الكمية" inputmode="decimal">
        <input class="d-p" type="number" step="any" min="0" placeholder="السعر" inputmode="decimal">
      </div>
    </div>`;
  const dl = D.items.length ? `<datalist id="doc-items-dl">${D.items.map(i => `<option value="${esc(i.name)}"></option>`).join('')}</datalist>` : '';

  const html = `
    ${dl}
    <form id="doc-form">
      <div class="form-grid">
        <div class="fld"><label>النوع</label><select name="k"><option value="q">عرض سعر</option><option value="o">طلبية عميل</option></select></div>
        <div class="fld"><label>العملة</label><select name="cur">${curOpts(D.cur)}</select></div>
        <div class="fld full"><label>العميل</label><select name="a">${selOpts(custs)}</select></div>
        <div class="fld"><label>التاريخ</label><input name="date" type="date" value="${today()}" required></div>
        <div class="fld"><label>صالح حتى</label><input name="validUntil" type="date" value="${addDays(today(), 7)}"></div>
      </div>
      <div id="d-rows">${makeRow()}</div>
      <button type="button" class="btn soft sm block" id="d-add" style="margin-bottom:8px">+ إضافة صنف</button>
      <div class="fld"><label>ملاحظة</label><input name="note" placeholder="شروط التسليم أو الدفع..."></div>
      <div class="form-err hidden" id="d-err"></div>
      <div class="btn-row"><button type="submit" class="btn gold">حفظ</button><button type="button" class="btn ghost" id="d-cancel">إلغاء</button></div>
    </form>
  `;
  openSheet('عرض سعر / طلبية جديدة', html, sheet => {
    const bindRow = r => {
      r.querySelector('.rm-line').onclick = () => { if (sheet.querySelectorAll('.d-row').length > 1) r.remove(); };
      r.querySelector('.d-name').onchange = () => {
        const found = D.items.find(i => i.name === r.querySelector('.d-name').value.trim());
        if (found) { r.querySelector('.d-p').value = found.price; if (!r.querySelector('.d-q').value) r.querySelector('.d-q').value = 1; }
      };
    };
    sheet.querySelectorAll('.d-row').forEach(bindRow);
    $('d-add').onclick = () => { $('d-rows').insertAdjacentHTML('beforeend', makeRow()); bindRow($('d-rows').lastElementChild); };
    $('d-cancel').onclick = closeSheet;
    $('doc-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const items = [];
      sheet.querySelectorAll('.d-row').forEach(r => {
        const n = r.querySelector('.d-name').value.trim() || 'صنف';
        const q = Number(r.querySelector('.d-q').value) || 0;
        const p = Number(r.querySelector('.d-p').value) || 0;
        if (q > 0 && p > 0) {
          const it = D.items.find(x => x.name === n);
          items.push({ itemId: it ? it.id : '', n, q, p });
        }
      });
      if (!items.length) { $('d-err').textContent = 'أدخل صنفاً واحداً على الأقل'; $('d-err').classList.remove('hidden'); return; }
      D.docs.push({ id: uid(), no: D.docs.length + 1, k: fd.get('k'), a: fd.get('a'), cur: fd.get('cur'), date: fd.get('date'), validUntil: fd.get('validUntil'), items, disc: 0, taxPct: D.settings.defaultTaxPct, note: fd.get('note') });
      saveStore();
      Bridge.haptic();
      closeSheet();
      toast('تم حفظ المستند بنجاح', 'ok');
      App.render();
    };
  });
}

/* --- 9. Create / Edit Account --- */
function openAccountForm(defaultType = 'cust', editId = null) {
  const existing = editId ? D.acc.find(a => a.id === editId) : null;
  const typeOpts = Object.entries(ACC_TYPES).map(([k, v]) => `<option value="${k}" ${(existing ? existing.t : defaultType) === k ? 'selected' : ''}>${v.label}</option>`).join('');

  const html = `
    <form id="ac-form">
      <div class="fld"><label>اسم الحساب</label><input name="n" value="${esc(existing?.n || '')}" placeholder="مثال: شركة الأمل، مصروف وقود..." required></div>
      <div class="form-grid">
        <div class="fld"><label>التصنيف</label><select name="t" ${existing && ['box','bank','sale','buy','cap','fx','comm','tax','disc'].includes(existing.id) ? 'disabled' : ''}>${typeOpts}</select></div>
        <div class="fld"><label>رقم الهاتف</label><input name="p" type="tel" value="${esc(existing?.p || '')}" placeholder="77xxxxxxx أو 967..."></div>
        ${!existing ? `
          <div class="fld"><label>رصيد افتتاحي</label><input name="x" type="number" step="any" min="0" value="" placeholder="0" inputmode="decimal"></div>
          <div class="fld"><label>عملة الرصيد</label><select name="c">${curOpts(D.cur)}</select></div>
        ` : ''}
        <div class="fld full"><label>الحد الائتماني (اختياري للعملاء)</label><input name="limit" type="number" step="any" min="0" value="${existing?.limit || ''}" placeholder="0 = بدون حد" inputmode="decimal"></div>
        <div class="fld full"><label>العنوان / ملاحظات</label><textarea name="note" placeholder="معلومات إضافية...">${esc(existing?.note || '')}</textarea></div>
      </div>
      <div class="form-err hidden" id="ac-err"></div>
      <div class="btn-row">
        <button type="submit" class="btn">${existing ? 'حفظ التعديلات' : 'إضافة الحساب'}</button>
        <button type="button" class="btn ghost" id="ac-cancel">إلغاء</button>
      </div>
    </form>
  `;

  openSheet(existing ? 'تعديل الحساب' : 'حساب جديد', html, () => {
    $('ac-cancel').onclick = closeSheet;
    $('ac-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('n') || '').trim();
      if (!name) { $('ac-err').textContent = 'أدخل اسم الحساب'; $('ac-err').classList.remove('hidden'); return; }
      if (existing) {
        existing.n = name;
        if (fd.get('t')) existing.t = fd.get('t');
        existing.p = String(fd.get('p') || '').trim();
        existing.limit = Number(fd.get('limit')) || 0;
        existing.note = String(fd.get('note') || '').trim();
        saveStore();
        toast('تم تحديث الحساب', 'ok');
      } else {
        const id = uid();
        const t = fd.get('t');
        D.acc.push({ id, n: name, t, p: String(fd.get('p') || '').trim(), limit: Number(fd.get('limit')) || 0, note: String(fd.get('note') || '').trim() });
        const ob = Number(fd.get('x')) || 0;
        if (ob > 0) {
          const s = (ACC_TYPES[t] && ACC_TYPES[t].normal === -1) ? -1 : 1;
          postTx('رصيد افتتاحي', { date: today(), cur: fd.get('c'), total: ob, note: 'رصيد افتتاحي — ' + name }, [{ a: id, d: s * ob, c: fd.get('c') }, { a: 'cap', d: -s * ob, c: fd.get('c') }]);
        } else {
          saveStore();
        }
        Bridge.haptic();
        toast('تم إضافة الحساب: ' + name, 'ok');
      }
      closeSheet();
      App.render();
    };
  });
}

/* --- 10. Create / Edit Inventory Item --- */
function openItemForm(editId = null) {
  const it = editId ? D.items.find(x => x.id === editId) : null;
  const html = `
    <form id="it-form">
      <div class="fld"><label>اسم الصنف</label><input name="name" value="${esc(it?.name || '')}" required placeholder="مثال: أرز بسمتي 10 كجم"></div>
      <div class="form-grid">
        <div class="fld"><label>الكود / الباركود</label><input name="sku" value="${esc(it?.sku || '')}" placeholder="SKU-001"></div>
        <div class="fld"><label>الوحدة</label><input name="unit" value="${esc(it?.unit || 'حبة')}" placeholder="حبة / كرتون / كيس"></div>
        <div class="fld"><label>سعر التكلفة (الشراء)</label><input name="cost" type="number" step="any" min="0" value="${it?.cost ?? ''}" inputmode="decimal"></div>
        <div class="fld"><label>سعر البيع</label><input name="price" type="number" step="any" min="0" value="${it?.price ?? ''}" required inputmode="decimal"></div>
        <div class="fld"><label>الكمية الحالية</label><input name="qty" type="number" step="any" value="${it?.qty ?? 0}" inputmode="decimal"></div>
        <div class="fld"><label>حد التنبيه المنخفض</label><input name="minQty" type="number" step="any" min="0" value="${it?.minQty ?? 5}" inputmode="decimal"></div>
      </div>
      <div class="btn-row" style="margin-top:8px">
        <button type="submit" class="btn">${it ? 'تحديث الصنف' : 'إضافة للمخزون'}</button>
        ${it ? `<button type="button" class="btn out" id="it-del">حذف</button>` : ''}
      </div>
    </form>
  `;
  openSheet(it ? 'تعديل صنف' : 'صنف مخزون جديد', html, () => {
    if (it && $('it-del')) {
      $('it-del').onclick = () => {
        D.items = D.items.filter(x => x.id !== it.id);
        saveStore(); closeSheet(); toast('تم حذف الصنف', 'ok'); App.render();
      };
    }
    $('it-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const data = {
        id: it ? it.id : uid(),
        name: String(fd.get('name')).trim(),
        sku: String(fd.get('sku') || '').trim(),
        unit: String(fd.get('unit') || 'حبة').trim(),
        cost: Number(fd.get('cost')) || 0,
        price: Number(fd.get('price')) || 0,
        qty: Number(fd.get('qty')) || 0,
        minQty: Number(fd.get('minQty')) || 0
      };
      if (it) Object.assign(it, data);
      else D.items.push(data);
      saveStore(); closeSheet(); toast('تم حفظ الصنف', 'ok'); App.render();
    };
  });
}

/* --- 11. Reminder Form --- */
function openReminderForm() {
  const parties = [{ id: '', n: '— بدون حساب مرتبط —' }, ...accOpts('cust', 'supp', 'emp')];
  const html = `
    <form id="r-form">
      <div class="fld"><label>نص التذكير</label><input name="t" placeholder="مثال: تحصيل فاتورة العميل، سداد إيجار..." required></div>
      <div class="form-grid">
        <div class="fld"><label>التاريخ المستحق</label><input name="date" type="date" value="${today()}" required></div>
        <div class="fld"><label>الأولوية</label><select name="prio"><option value="normal">عادي</option><option value="high">مهم / عاجل</option></select></div>
        <div class="fld full"><label>حساب مرتبط (اختياري)</label><select name="accId">${selOpts(parties)}</select></div>
        <div class="fld"><label>المبلغ (اختياري)</label><input name="amt" type="number" step="any" min="0" inputmode="decimal"></div>
        <div class="fld"><label>العملة</label><select name="cur">${curOpts(D.cur)}</select></div>
      </div>
      <button type="submit" class="btn block" style="margin-top:6px">حفظ التذكير</button>
    </form>
  `;
  openSheet('إضافة تذكير وموعد استحقاق', html, () => {
    $('r-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      D.rem.push({ id: uid(), t: String(fd.get('t')).trim(), date: fd.get('date'), prio: fd.get('prio'), accId: fd.get('accId'), amt: Number(fd.get('amt')) || 0, cur: fd.get('cur'), done: false });
      saveStore(); closeSheet(); toast('تم حفظ التذكير', 'ok'); App.render();
    };
  });
}

/* --- 12. Transaction Edit (Note / Date / Party-independent quick edits) --- */
function openEditTxMeta(txId) {
  const tx = D.tx.find(x => x.id === txId);
  if (!tx) return;
  const html = `
    <div class="hint-box">لتعديل المبالغ بدقة محاسبية: احذف الحركة ثم أعد إدخالها أو أنشئ قيد تسوية. يمكنك هنا تعديل التاريخ والبيان مباشرة.</div>
    <form id="et-form">
      <div class="fld"><label>التاريخ</label><input name="date" type="date" value="${esc(tx.date)}" required></div>
      <div class="fld"><label>البيان / الملاحظة</label><textarea name="note">${esc(tx.note || '')}</textarea></div>
      <div class="btn-row"><button type="submit" class="btn">حفظ التعديل</button><button type="button" class="btn ghost" id="et-cancel">إلغاء</button></div>
    </form>
  `;
  openSheet(`تعديل ${tx.ref}`, html, () => {
    $('et-cancel').onclick = closeSheet;
    $('et-form').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      tx.date = fd.get('date');
      tx.note = fd.get('note');
      saveStore(); closeSheet(); toast('تم تحديث الحركة', 'ok'); App.render();
    };
  });
}

/* --- 13. Formatted Receipt / Invoice / Journal Preview + Print & Share --- */
function buildReceiptHtml(tx) {
  const cur = txDisplayCurrency(tx);
  const amt = txDisplayAmount(tx);
  const s = D.settings;
  const partyAcc = tx.party ? getAcc(tx.party) : null;

  let bodyHtml = '';
  if (tx.items && tx.items.length) {
    bodyHtml += `<table class="ledger" style="margin:8px 0;min-width:0">
      <thead><tr><th>الصنف</th><th class="num-cell">الكمية</th><th class="num-cell">السعر</th><th class="num-cell">الإجمالي</th></tr></thead>
      <tbody>${tx.items.map(i => `<tr><td>${esc(i.n)}</td><td class="num-cell">${fmtRaw(i.q)}</td><td class="num-cell">${fmtRaw(i.p)}</td><td class="num-cell">${fmtRaw(i.q * i.p)}</td></tr>`).join('')}</tbody>
    </table>`;
    if (tx.disc > 0 || tx.tax > 0) {
      bodyHtml += `<div style="font-size:12px;margin-top:6px">
        <div style="display:flex;justify-content:space-between"><span>المجموع الفرعي:</span><b>${fmtRaw(tx.sub)} ${esc(cur)}</b></div>
        ${tx.disc > 0 ? `<div style="display:flex;justify-content:space-between"><span>الخصم:</span><b>- ${fmtRaw(tx.disc)} ${esc(cur)}</b></div>` : ''}
        ${tx.tax > 0 ? `<div style="display:flex;justify-content:space-between"><span>الضريبة (${tx.taxPct}%):</span><b>${fmtRaw(tx.tax)} ${esc(cur)}</b></div>` : ''}
        ${tx.pay === 'partial' ? `<div style="display:flex;justify-content:space-between"><span>المدفوع:</span><b>${fmtRaw(tx.paid)} ${esc(cur)}</b></div><div style="display:flex;justify-content:space-between;color:#C62828"><span>المتبقي آجل:</span><b>${fmtRaw(amt - tx.paid)} ${esc(cur)}</b></div>` : ''}
      </div>`;
    }
  } else {
    bodyHtml += `<table class="ledger" style="margin:8px 0;min-width:0">
      <thead><tr><th>الحساب</th><th class="num-cell">مدين</th><th class="num-cell">دائن</th></tr></thead>
      <tbody>${tx.l.map(l => `<tr><td>${esc(getAcc(l.a).n)}</td><td class="num-cell">${l.d > 0 ? fmtRaw(l.d) + ' ' + esc(l.c) : ''}</td><td class="num-cell">${l.d < 0 ? fmtRaw(-l.d) + ' ' + esc(l.c) : ''}</td></tr>`).join('')}</tbody>
    </table>`;
  }

  return `
    <div class="receipt-card">
      <div class="rcp-head">
        <div style="display:flex;gap:8px;align-items:center">
          <img src="assets/logo.png" alt="">
          <div>
            <h4>${esc(s.companyName)}</h4>
            <p>${esc(s.companySub || '')}${s.companyPhone ? ' • ' + esc(s.companyPhone) : ''}</p>
            ${s.taxNo ? `<p>الرقم الضريبي: ${esc(s.taxNo)}</p>` : ''}
          </div>
        </div>
        <div class="rcp-badge">${esc(tx.k)}<br>${esc(tx.ref)}</div>
      </div>
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:12px;margin-bottom:6px">
        <span>التاريخ: <b class="num">${esc(tx.date)}</b></span>
        ${partyAcc ? `<span>الطرف: <b>${esc(partyAcc.n)}</b></span>` : ''}
        ${tx.method ? `<span>الطريقة: <b>${esc(tx.method)}</b></span>` : ''}
      </div>
      ${bodyHtml}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding-top:8px;border-top:2px solid #0F3D6E;font-size:15px">
        <b>الإجمالي</b>
        <b style="color:#0F3D6E"><span class="num">${fmtRaw(amt)}</span> ${esc(cur)}</b>
      </div>
      <div class="rcp-tafqeet">${esc(tafqeet(amt, cur))}</div>
      ${tx.note ? `<div style="font-size:12px;color:#475569">البيان: ${esc(tx.note)}</div>` : ''}
      <div style="text-align:center;font-size:11px;color:#64748B;margin-top:10px">${esc(s.footerNote || 'تم الإنشاء بواسطة ميزان برو')}</div>
    </div>
  `;
}

function buildReceiptText(tx) {
  const cur = txDisplayCurrency(tx);
  const amt = txDisplayAmount(tx);
  const lines = [
    `${D.settings.companyName}`,
    `── ${tx.k} | ${tx.ref} ──`,
    `التاريخ: ${tx.date}`
  ];
  if (tx.party) lines.push(`الحساب: ${getAcc(tx.party).n}`);
  if (tx.items && tx.items.length) {
    lines.push('الأصناف:');
    tx.items.forEach(i => lines.push(`• ${i.n}: ${i.q} × ${fmtRaw(i.p)} = ${fmtRaw(i.q * i.p)}`));
  }
  lines.push(`الإجمالي: ${fmtRaw(amt)} ${cur}`);
  lines.push(tafqeet(amt, cur));
  if (tx.note) lines.push(`البيان: ${tx.note}`);
  return lines.join('\n');
}

function openTxReceipt(txId) {
  const tx = D.tx.find(x => x.id === txId);
  if (!tx) return;
  const html = `
    ${buildReceiptHtml(tx)}
    <div class="btn-row" style="margin-bottom:8px">
      <button type="button" class="btn wa" id="rc-wa">${ICO.msg} واتساب</button>
      <button type="button" class="btn" id="rc-print">${ICO.print} طباعة / PDF</button>
      <button type="button" class="btn soft" id="rc-share">${ICO.share} مشاركة</button>
    </div>
    <div class="btn-row">
      ${!tx.del ? `<button type="button" class="btn ghost sm" id="rc-edit">${ICO.edit} تعديل</button>
      <button type="button" class="btn out sm" id="rc-del">${ICO.trash} نقل للسلة</button>` :
      `<button type="button" class="btn in sm" id="rc-restore">استرجاع</button>
      <button type="button" class="btn out sm" id="rc-purge">حذف نهائي</button>`}
    </div>
  `;
  openSheet(tx.ref, html, () => {
    const partyPhone = tx.party ? getAcc(tx.party).p : '';
    $('rc-wa').onclick = () => Bridge.openWhatsApp(partyPhone, buildReceiptText(tx));
    $('rc-print').onclick = () => Bridge.printHtml(buildReceiptHtml(tx), tx.ref);
    $('rc-share').onclick = () => Bridge.shareText(buildReceiptText(tx), tx.ref);
    if ($('rc-edit')) $('rc-edit').onclick = () => { closeSheet(); openEditTxMeta(tx.id); };
    if ($('rc-del')) $('rc-del').onclick = () => {
      tx.del = true; tx.delAt = today(); reverseStockForTx(tx);
      saveStore(); closeSheet(); toast('نُقلت الحركة إلى سلة المحذوفات', 'ok'); App.render();
    };
    if ($('rc-restore')) $('rc-restore').onclick = () => {
      tx.del = false; reapplyStockForTx(tx);
      saveStore(); closeSheet(); toast('تم استرجاع الحركة', 'ok'); App.render();
    };
    if ($('rc-purge')) $('rc-purge').onclick = () => {
      if (confirm('حذف هذه الحركة نهائياً لا يمكن التراجع عنه؟')) {
        D.tx = D.tx.filter(x => x.id !== tx.id);
        saveStore(); closeSheet(); toast('تم الحذف النهائي', 'ok'); App.render();
      }
    };
  });
}

/* --- 14. Quick Calculator & Currency Converter --- */
function openCalculator() {
  let expr = '';
  const curs = getCurrencies();
  const html = `
    <div class="seg-tabs">
      <button type="button" class="seg-tab active" data-ct="calc">آلة حاسبة</button>
      <button type="button" class="seg-tab" data-ct="conv">محول عملات</button>
    </div>
    <div id="ct-calc">
      <div class="calc-display" id="calc-disp">0</div>
      <div class="calc-grid">
        ${['C','⌫','%','÷','7','8','9','×','4','5','6','-','1','2','3','+','0','00','.','='].map(k => {
          const cls = k === '=' ? 'eq' : ['÷','×','-','+','%'].includes(k) ? 'op' : ['C','⌫'].includes(k) ? 'clr' : '';
          return `<button type="button" class="calc-key ${cls}" data-ck="${k}">${k}</button>`;
        }).join('')}
      </div>
    </div>
    <div id="ct-conv" class="hidden">
      <div class="form-grid">
        <div class="fld"><label>المبلغ</label><input id="cv-amt" type="number" value="100" inputmode="decimal"></div>
        <div class="fld"><label>من عملة</label><select id="cv-from">${curs.map(c => `<option ${c === '$' ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="fld full"><label>إلى عملة</label><select id="cv-to">${curs.map(c => `<option ${c === 'ر.ي' ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      </div>
      <div class="totals-box"><div class="t-line big"><span>الناتج التقريبي:</span><b class="money" id="cv-out">—</b></div></div>
      <div class="hint-box">يمكنك تعديل أسعار الصرف من الإعدادات ← أسعار الصرف</div>
    </div>
  `;
  openSheet('الحاسبة ومحول العملات', html, sheet => {
    const evalExpr = raw => {
      const clean = raw.replace(/×/g, '*').replace(/÷/g, '/').replace(/%/g, '/100').replace(/[^0-9+\-*/.()]/g, '');
      if (!clean) return '0';
      const fn = Function('"use strict";return (' + clean + ')');
      const v = fn();
      return isFinite(v) ? String(round2(v)) : 'خطأ';
    };
    sheet.querySelectorAll('[data-ck]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.ck;
        if (k === 'C') expr = '';
        else if (k === '⌫') expr = expr.slice(0, -1);
        else if (k === '=') { try { expr = evalExpr(expr); } catch { expr = 'خطأ'; } }
        else { if (expr === 'خطأ') expr = ''; expr += k; }
        $('calc-disp').textContent = expr || '0';
      };
    });
    const conv = () => {
      const r = D.settings.ratesToBase || { 'ر.ي': 1, 'ر.س': 142, '$': 535 };
      const amt = Number($('cv-amt').value) || 0;
      const from = r[$('cv-from').value] || 1;
      const to = r[$('cv-to').value] || 1;
      $('cv-out').textContent = `${fmtRaw(amt * from / to)} ${$('cv-to').value}`;
    };
    ['cv-amt', 'cv-from', 'cv-to'].forEach(id => $(id).oninput = conv);
    conv();
    sheet.querySelectorAll('[data-ct]').forEach(t => {
      t.onclick = () => {
        sheet.querySelectorAll('[data-ct]').forEach(x => x.classList.toggle('active', x === t));
        $('ct-calc').classList.toggle('hidden', t.dataset.ct !== 'calc');
        $('ct-conv').classList.toggle('hidden', t.dataset.ct !== 'conv');
      };
    });
  });
}

/* --- 15. PIN Setup Sheet --- */
function openPinSetup() {
  const has = !!D.settings.pinHash;
  const html = `
    <p style="font-size:13px;color:var(--muted);margin-top:0">${has ? 'القفل مفعل حالياً لحماية بياناتك المحاسبية.' : 'أضف رمز PIN من 4 أرقام لقفل التطبيق عند فتحه.'}</p>
    <form id="pin-form">
      <div class="fld"><label>${has ? 'رمز PIN جديد (أو اتركه لإلغاء القفل)' : 'رمز PIN (4 أرقام)'}</label><input name="p" type="password" inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder="••••"></div>
      <div class="btn-row">
        <button type="submit" class="btn">حفظ الرمز</button>
        ${has ? `<button type="button" class="btn out" id="pin-off">تعطيل القفل</button>` : ''}
      </div>
    </form>
  `;
  openSheet('قفل التطبيق برمز PIN', html, () => {
    if ($('pin-off')) $('pin-off').onclick = () => { D.settings.pinHash = ''; saveStore(); closeSheet(); toast('تم تعطيل قفل PIN', 'ok'); App.render(); };
    $('pin-form').onsubmit = e => {
      e.preventDefault();
      const p = String(new FormData(e.target).get('p') || '').trim();
      if (!/^\d{4}$/.test(p)) return toast('أدخل 4 أرقام بالضبط', 'err');
      D.settings.pinHash = hashPin(p);
      saveStore(); closeSheet(); toast('تم تفعيل قفل التطبيق', 'ok'); App.render();
    };
  });
}
