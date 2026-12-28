export type ThemePref = "system" | "light" | "dark";

export const THEME_KEY = "bloques:theme";

/** The band's colour per theme — what the browser chrome is tinted with. */
export const THEME_COLOR = { light: "#1e1236", dark: "#0d0a14" } as const;

/**
 * Runs as the first thing in the body, before anything paints: resolves
 * "system" against the OS and stamps `data-theme` on <html>. The CSS only
 * knows two themes, so there is never a third state to render.
 */
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"})()`;
