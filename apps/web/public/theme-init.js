// Sets the stored theme before the first paint. src/lib/theme-preference.ts owns the key. A file
// rather than an inline script, because the deployed Content Security Policy blocks inline script.
try {
  var theme = localStorage.getItem('armada.theme-preference');
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
  }
} catch (error) {}
