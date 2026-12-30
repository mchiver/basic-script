/*
 * The website's page: the theme (light or dark, the system's unless the toggle was used,
 * remembered in the browser), the lightbox a picture opens in, and the Run buttons, which
 * take the program above them to the Try it page. Loaded in the head, so
 * the theme is applied before the page is drawn.
 */
'use strict';

(function () {
  const KEY = 'basic-script-site.theme';
  const media = window.matchMedia('(prefers-color-scheme: dark)');

  function read() {
    try {
      return window.localStorage.getItem(KEY);
    } catch (error) {
      return null;
    }
  }

  function write(value) {
    try {
      window.localStorage.setItem(KEY, value);
    } catch (error) {
      /* Storage is a convenience only. */
    }
  }

  function isDark() {
    const saved = read();
    if (saved === 'light' || saved === 'dark') return saved === 'dark';
    return media.matches;
  }

  function apply() {
    document.documentElement.dataset.bsTheme = isDark() ? 'dark' : 'light';
  }

  function toggle() {
    write(isDark() ? 'light' : 'dark');
    apply();
  }

  function lightbox() {
    const box = document.getElementById('lightbox');
    if (!box) return;
    const image = box.querySelector('img');

    function open(source, alt) {
      image.src = source;
      image.alt = alt || '';
      box.hidden = false;
    }

    function close() {
      box.hidden = true;
      image.src = '';
    }

    document.querySelectorAll('figure.shot img').forEach(function (shot) {
      shot.addEventListener('click', function () { open(shot.currentSrc || shot.src, shot.alt); });
    });
    box.addEventListener('click', close);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !box.hidden) close();
    });
  }

  /* A Run button sends the program it stands under to the Try it page, in the address. */
  function runButtons() {
    document.querySelectorAll('a.try-button').forEach(function (button) {
      button.addEventListener('click', function (event) {
        const program = button.parentNode.querySelector('pre code');
        if (!program) return;
        event.preventDefault();
        window.location.href = button.href + '#code=' + encodeURIComponent(program.textContent.replace(/\n$/, ''));
      });
    });
  }

  apply();
  media.addEventListener('change', apply);

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      button.addEventListener('click', toggle);
    });
    lightbox();
    runButtons();
  });

  window.BasicScriptSite = { toggle: toggle, isDark: isDark };
})();
