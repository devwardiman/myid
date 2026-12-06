const { ref, onMounted } = window.Vue;

const THEME_KEY = 'myid_theme';

export function useTheme() {
  const isDark = ref(true);

  function applyTheme(dark) {
    isDark.value = dark;
    document.documentElement.classList.toggle('dark', dark);
  }

  function initTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') {
        applyTheme(saved === 'dark');
        return;
      }
    } catch {
      // Ignore storage errors
    }
    applyTheme(true);
  }

  function toggleTheme() {
    const next = !isDark.value;
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }

  onMounted(initTheme);

  return {
    isDark,
    toggleTheme
  };
}
