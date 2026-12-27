(function () {
  if (window.toast) return;
  function host() {
    var el = document.getElementById('qs-toasts');
    if (!el) {
      el = document.createElement('div');
      el.id = 'qs-toasts';
      (document.body || document.documentElement).appendChild(el);
    }
    return el;
  }
  window.toast = function (message, type) {
    var text = String(message == null ? '' : message);
    var kind = type || (/خطا|ناموفق|نشد|رد شد|پیدا نشد|لازم|باید/.test(text) ? 'error' : 'ok');
    var item = document.createElement('div');
    item.className = 'qs-toast ' + kind;
    item.setAttribute('role', 'status');
    item.textContent = text;
    host().appendChild(item);
    requestAnimationFrame(function () { item.classList.add('show'); });
    setTimeout(function () {
      item.classList.remove('show');
      setTimeout(function () { item.remove(); }, 280);
    }, 3400);
  };
  window.alert = function (message) { window.toast(message); };
})();
