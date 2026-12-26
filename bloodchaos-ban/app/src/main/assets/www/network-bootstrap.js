/* BLOODCHAOS early network diagnostics bootstrap.
 * Runs before app.js so the diagnostic button still works if a later
 * application script fails during initialization.
 */
(function () {
  'use strict';
  function safeText(value) { return String(value == null ? '' : value).replace(/[<>]/g, ''); }
  window.addEventListener('error', function (event) {
    try { console.error('[BC-BOOT] JS error', event.message, event.filename, event.lineno); } catch (_) {}
  });
  window.addEventListener('unhandledrejection', function (event) {
    try {
      var reason = event && event.reason;
      console.error('[BC-BOOT] Unhandled promise rejection',
        reason && reason.name ? reason.name : 'Error');
    } catch (_) {}
  });
  window.addEventListener('bc:native-network-probe', function (event) {
    var detail = event && event.detail || {};
    var rows = [];
    function add(label, value) {
      rows.push('<div class="diagnostic-row"><span>' + safeText(label) +
        '</span><b>' + safeText(value) + '</b></div>');
    }
    var android = detail.android || {};
    add('Android default route', android.transport || 'unknown');
    add('Android INTERNET capability', android.internet === true ? 'YES' : 'NO');
    add('Android VALIDATED', android.validated === true ? 'YES' : 'NO');
    add('System DNS', Array.isArray(android.systemDnsServers) ?
      android.systemDnsServers.join(', ') : 'not available');
    add('System proxy', android.systemProxyConfigured ?
      ((android.systemProxyHost || 'configured') + ':' + (android.systemProxyPort || '?')) : 'not configured');
    ['google', 'supabase'].forEach(function (name) {
      var probe = detail[name] || {};
      add(name === 'google' ? 'HTTPS control endpoint' : 'Supabase HTTPS',
        (probe.state || 'not tested') +
        (probe.httpStatus ? ' · HTTP ' + probe.httpStatus : '') +
        (probe.errorType ? ' · ' + probe.errorType : '') +
        (probe.durationMs ? ' · ' + probe.durationMs + ' ms' : ''));
    });
    var list = document.getElementById('diagnosticList');
    if (list) list.innerHTML = rows.join('');
    var summary = document.getElementById('diagnosticSummary');
    if (summary) {
      var ok = detail.supabase && ['reachable', 'http_service_error'].indexOf(detail.supabase.state) >= 0;
      summary.innerHTML = '<span class="diagnostic-dot ' + (ok ? '' : 'warning') +
        '"></span><b>НАТИВНАЯ ПРОВЕРКА ЗАВЕРШЕНА</b><small>Проверены системный DNS, HTTPS, TLS и Supabase</small>';
    }
    var button = document.getElementById('runDiagnostics');
    if (button) { button.disabled = false; button.textContent = 'ПОВТОРИТЬ ДИАГНОСТИКУ'; }
  });
  document.addEventListener('DOMContentLoaded', function () {
    // Capture a baseline native DNS/TLS/HTTPS result automatically on launch.
    window.setTimeout(function () {
      try {
        if (window.BloodChaos && typeof window.BloodChaos.runNetworkProbe === 'function') {
          window.BloodChaos.runNetworkProbe();
        }
      } catch (_) {}
    }, 1200);
    var button = document.getElementById('runDiagnostics');
    if (!button || button.dataset.bcNativeProbeBound === '1') return;
    button.dataset.bcNativeProbeBound = '1';
    button.addEventListener('click', function () {
      button.disabled = true;
      button.textContent = 'ПРОВЕРЯЕМ DNS / TLS / SUPABASE…';
      var summary = document.getElementById('diagnosticSummary');
      if (summary) summary.innerHTML = '<b>ПРОВЕРКА СЕТИ</b><small>Проверяем Android напрямую, независимо от WebView fetch…</small>';
      try {
        if (window.BloodChaos && typeof window.BloodChaos.runNetworkProbe === 'function') {
          window.BloodChaos.runNetworkProbe();
        } else {
          throw new Error('Android network bridge unavailable');
        }
      } catch (error) {
        if (summary) summary.innerHTML = '<b>НАТИВНАЯ ПРОВЕРКА НЕДОСТУПНА</b><small>' + safeText(error.message) + '</small>';
        button.disabled = false;
        button.textContent = 'ПОВТОРИТЬ ДИАГНОСТИКУ';
      }
    }, true);
  }, { once: true });
})();