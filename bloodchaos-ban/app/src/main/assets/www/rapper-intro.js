/* BLOODCHAOS classic boot: static branding, no remote portraits, no fake network wait. */
(function () {
  'use strict';
  const boot = document.getElementById('bootScreen');
  const host = document.getElementById('bootSnoopFinale');
  if (!boot || !host) return;

  host.innerHTML = '<section class="bc-classic-boot" aria-label="BLOODCHAOS запуск">'
    + '<div class="bc-classic-boot-mark" aria-hidden="true">BC</div>'
    + '<small class="bc-classic-boot-kicker">COMMANDER SYSTEM</small>'
    + '<h1>BLOODCHAOS</h1>'
    + '<p>ЗАПУСК ПРИЛОЖЕНИЯ</p>'
    + '<div class="bc-classic-boot-progress" aria-hidden="true"><i></i></div>'
    + '</section>';

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    boot.classList.add('boot-screen-out');
    boot.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => boot.remove(), 420);
  };

  // This file is loaded at the end of index.html, so the boot DOM already exists.
  // Start immediately instead of waiting for DOMContentLoaded and remote font requests.
  window.requestAnimationFrame(() => {
    const progress = host.querySelector('.bc-classic-boot-progress i');
    if (progress) progress.style.width = '100%';
  });
  window.setTimeout(finish, 1150);
  window.addEventListener('pageshow', () => {
    if (!finished && document.readyState === 'complete') window.setTimeout(finish, 250);
  }, { once: true });
})();
