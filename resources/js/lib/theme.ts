export type RoboThemeId = "ocean-breeze" | "cosmic-night";

export interface RoboThemeOption {
	id: RoboThemeId;
	name: string;
	tweakcnPreset: string;
	tagline: string;
	mode: "light" | "dark";
	swatches: [string, string, string];
}

export const THEME_STORAGE_KEY = "robokoding_theme";
export const DEFAULT_THEME: RoboThemeId = "ocean-breeze";

export const ROBO_THEMES: readonly RoboThemeOption[] = [
	{
		id: "ocean-breeze",
		name: "Ocean Breeze",
		tweakcnPreset: "ocean-breeze",
		tagline: "Mode terang cerah & segar untuk belajar di kelas",
		mode: "light",
		swatches: ["#0ea5e9", "#10b981", "#f0f9ff"],
	},
	{
		id: "cosmic-night",
		name: "Cosmic Night",
		tweakcnPreset: "cosmic-night",
		tagline: "Mode gelap galaksi bintang yang nyaman di malam hari",
		mode: "dark",
		swatches: ["#a78bfa", "#38bdf8", "#161428"],
	},
] as const;

export function isValidThemeId(value: unknown): value is RoboThemeId {
	return value === "ocean-breeze" || value === "cosmic-night";
}

export function getStoredTheme(): RoboThemeId {
	if (typeof window === "undefined") return DEFAULT_THEME;
	try {
		const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
		if (isValidThemeId(raw)) return raw;
	} catch {
		// ignore private browsing storage errors
	}
	return DEFAULT_THEME;
}

export function applyTheme(themeId: RoboThemeId): void {
	if (typeof document === "undefined") return;
	const root = document.documentElement;
	root.setAttribute("data-theme", themeId);
	if (themeId === "cosmic-night") {
		root.classList.add("dark");
	} else {
		root.classList.remove("dark");
	}
	try {
		window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
		window.dispatchEvent(
			new CustomEvent("robokoding:theme-changed", { detail: themeId }),
		);
	} catch {
		// ignore storage errors
	}
}

/**
 * Tiny synchronous inline boot script injected into <head> to prevent
 * white flash (FOUC) when reloading in Cosmic Night mode.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="ocean-breeze"&&t!=="cosmic-night"){t="${DEFAULT_THEME}";}var r=document.documentElement;r.setAttribute("data-theme",t);if(t==="cosmic-night"){r.classList.add("dark");}else{r.classList.remove("dark");}}catch(e){}})();`;
