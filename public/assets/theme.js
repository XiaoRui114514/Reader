(() => {
  const key = "ennead:theme";

  function apply(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content =
      theme === "light" ? "#f8f4ee" : "#151311";
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.textContent = theme === "dark" ? "浅色模式" : "暗色模式";
    });
  }

  try {
    if (localStorage.getItem(key) === "light") apply("light");
  } catch {
    // The default also works when browser storage is unavailable.
  }

  document.addEventListener("DOMContentLoaded", () => {
    apply(document.documentElement.dataset.theme);
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        apply(theme);
        try {
          localStorage.setItem(key, theme);
        } catch {
          // Keep the change in this tab.
        }
      });
    });
  });
})();
