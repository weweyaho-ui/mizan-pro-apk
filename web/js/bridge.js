/* Native Android WebView bridge with graceful browser fallbacks */
const Bridge = (() => {
  const hasNative = () => typeof window.AndroidBridge === 'object' && window.AndroidBridge !== null;
  let _fileCallback = null;

  window.onNativeFilePicked = (content, filename) => {
    if (typeof _fileCallback === 'function') {
      const cb = _fileCallback;
      _fileCallback = null;
      cb(content, filename || 'backup.json');
    }
  };

  function normalizePhone(phone, defaultCC = '967') {
    let p = String(phone || '').replace(/[^\d+]/g, '');
    if (p.startsWith('+')) p = p.slice(1);
    if (p.startsWith('00')) p = p.slice(2);
    if (/^7\d{8}$/.test(p)) p = defaultCC + p; // Yemen mobile shorthand
    else if (/^07\d{8}$/.test(p)) p = defaultCC + p.slice(1);
    else if (/^05\d{8}$/.test(p)) p = '966' + p.slice(1);
    return p;
  }

  function openExternal(url) {
    if (hasNative() && AndroidBridge.openExternal) {
      AndroidBridge.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  function openWhatsApp(phone, text) {
    const p = normalizePhone(phone);
    const enc = encodeURIComponent(text || '');
    const url = p ? `https://wa.me/${p}?text=${enc}` : `https://wa.me/?text=${enc}`;
    openExternal(url);
  }

  function openSms(phone, text) {
    const p = normalizePhone(phone);
    const url = `sms:${p ? '+' + p : ''}?body=${encodeURIComponent(text || '')}`;
    openExternal(url);
  }

  function dialPhone(phone) {
    const p = normalizePhone(phone);
    if (!p) return toast('لا يوجد رقم هاتف مسجل لهذا الحساب', 'err');
    openExternal(`tel:+${p}`);
  }

  function shareText(text, title = 'مشاركة') {
    if (hasNative() && AndroidBridge.shareText) {
      AndroidBridge.shareText(String(text || ''), title);
      return;
    }
    if (navigator.share) {
      navigator.share({ title, text }).catch(() => copyText(text));
    } else {
      copyText(text);
    }
  }

  function copyText(text) {
    if (hasNative() && AndroidBridge.copyText) {
      AndroidBridge.copyText(String(text || ''));
      toast('تم النسخ إلى الحافظة', 'ok');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(text || '')).then(() => toast('تم النسخ إلى الحافظة', 'ok')).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = String(text || '');
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('تم النسخ إلى الحافظة', 'ok'); }
    catch { toast('تعذر النسخ', 'err'); }
    ta.remove();
  }

  function saveFile(filename, mime, content) {
    if (hasNative() && AndroidBridge.saveFile) {
      AndroidBridge.saveFile(filename, mime, content);
      return;
    }
    const blob = new Blob([mime.includes('csv') ? '\uFEFF' + content : content], { type: mime + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('تم تصدير الملف: ' + filename, 'ok');
  }

  function pickRestoreFile(callback) {
    _fileCallback = callback;
    if (hasNative() && AndroidBridge.pickRestoreFile) {
      AndroidBridge.pickRestoreFile();
      return;
    }
    const inp = document.getElementById('hidden-file-input');
    inp.value = '';
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      f.text().then(txt => {
        if (typeof _fileCallback === 'function') {
          const cb = _fileCallback;
          _fileCallback = null;
          cb(txt, f.name);
        }
      });
    };
    inp.click();
  }

  function printHtml(html, title = 'ميزان برو') {
    const area = document.getElementById('print-area');
    area.innerHTML = html;
    if (hasNative() && AndroidBridge.printDocument) {
      setTimeout(() => AndroidBridge.printDocument(title), 120);
    } else {
      setTimeout(() => window.print(), 120);
    }
  }

  function syncTheme(isDark) {
    if (hasNative() && AndroidBridge.setBarTheme) {
      AndroidBridge.setBarTheme(!!isDark);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#0B1220' : '#0F3D6E');
  }

  function haptic() {
    try {
      if (hasNative() && AndroidBridge.haptic) AndroidBridge.haptic();
      else if (navigator.vibrate) navigator.vibrate(14);
    } catch {}
  }

  return { hasNative, normalizePhone, openExternal, openWhatsApp, openSms, dialPhone, shareText, copyText, saveFile, pickRestoreFile, printHtml, syncTheme, haptic };
})();
