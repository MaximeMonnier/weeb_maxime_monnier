import { useState } from "react";

export function useTheme() {
  // Le thème initial est posé par le script en ligne d'`index.html`, avant le rendu.
  const [isDark, setIsDark] = useState<boolean>(() =>
    document.documentElement.classList.contains("dark"),
  );

  // Écrit au seul basculement : au montage, la préférence du système resterait figée.
  const toggleTheme = () => {
    const sombre = !isDark;
    document.documentElement.classList.toggle("dark", sombre);
    localStorage.setItem("theme", sombre ? "dark" : "light");
    setIsDark(sombre);
  };

  return { isDark, toggleTheme };
}
