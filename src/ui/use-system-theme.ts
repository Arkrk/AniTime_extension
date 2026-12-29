import { useEffect, useState } from "react";

/**
 * OS のカラースキーム（light / dark）を監視し、html 要素の .dark クラスを自動同期するカスタムフック
 * @returns 現在のテーマ（"light" または "dark"）
 */
export function useSystemTheme(): "light" | "dark" {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") {
      return "light";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = (isDark: boolean) => {
      const next = isDark ? "dark" : "light";
      setTheme(next);
      document.documentElement.classList.toggle("dark", isDark);
    };

    applyTheme(media.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      applyTheme(event.matches);
    };

    media.addEventListener("change", handleChange);
    return () => {
      media.removeEventListener("change", handleChange);
    };
  }, []);

  return theme;
}
