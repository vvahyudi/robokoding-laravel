import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Switch } from "#/components/ui/switch";
import { playSoundEffect } from "#/lib/audio";
import {
	applyTheme,
	DEFAULT_THEME,
	getStoredTheme,
	type RoboThemeId,
} from "#/lib/theme";
import { cn } from "#/lib/utils";

interface ThemeSwitchProps {
	variant?: "compact" | "row" | "card";
	playAudioFeedback?: boolean;
	className?: string;
}

export function ThemeSwitch({
	variant = "compact",
	playAudioFeedback = true,
	className,
}: ThemeSwitchProps) {
	const [theme, setTheme] = useState<RoboThemeId>(DEFAULT_THEME);

	useEffect(() => {
		setTheme(getStoredTheme());
		const sync = () => setTheme(getStoredTheme());
		window.addEventListener("robokoding:theme-changed", sync);
		window.addEventListener("storage", sync);
		return () => {
			window.removeEventListener("robokoding:theme-changed", sync);
			window.removeEventListener("storage", sync);
		};
	}, []);

	const isDark = theme === "cosmic-night";

	const handleToggle = (nextDark: boolean) => {
		const nextTheme: RoboThemeId = nextDark ? "cosmic-night" : "ocean-breeze";
		setTheme(nextTheme);
		applyTheme(nextTheme);
		if (playAudioFeedback) {
			playSoundEffect("tap");
		}
	};

	if (variant === "compact") {
		return (
			<button
				type="button"
				role="switch"
				aria-checked={isDark}
				aria-label={isDark ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
				title={
					isDark
						? "Mode Gelap aktif (klik untuk Mode Terang)"
						: "Mode Terang aktif (klik untuk Mode Gelap)"
				}
				onClick={() => handleToggle(!isDark)}
				className={cn(
					"group relative inline-flex min-h-11 sm:min-h-9 items-center justify-center rounded-full px-1 transition-colors",
					className,
				)}
			>
				<span
					className={cn(
						"relative inline-flex h-7 w-13 items-center rounded-full p-0.5 transition-colors duration-[var(--duration-quick)]",
						isDark
							? "bg-[var(--rk-primary)] shadow-[inset_0_1px_2px_oklch(0_0_0/0.3),0_0_0_var(--contour-width)_var(--rk-ink-edge)]"
							: "bg-surface-inset shadow-[var(--shadow-pressed)]",
					)}
				>
					<Sun
						className={cn(
							"pointer-events-none absolute left-1.5 h-3.5 w-3.5 transition-opacity",
							isDark ? "opacity-60 text-[var(--rk-primary-fg)]" : "opacity-0",
						)}
						aria-hidden="true"
					/>
					<Moon
						className={cn(
							"pointer-events-none absolute right-1.5 h-3.5 w-3.5 transition-opacity",
							isDark ? "opacity-0" : "opacity-55 text-text-muted",
						)}
						aria-hidden="true"
					/>
					<span
						aria-hidden="true"
						className={cn(
							"flex h-6 w-6 items-center justify-center rounded-full bg-surface-raised text-text-strong shadow-[var(--shadow-raised)] transition-transform duration-[var(--duration-quick)] ease-[var(--easing-glide)]",
							isDark ? "translate-x-6" : "translate-x-0",
						)}
					>
						{isDark ? (
							<Moon className="h-3.5 w-3.5 text-[var(--rk-primary)]" />
						) : (
							<Sun className="h-3.5 w-3.5 text-[var(--rk-warning-text)]" />
						)}
					</span>
				</span>
			</button>
		);
	}

	if (variant === "card") {
		return (
			<div
				className={cn(
					"rk-well flex items-center justify-between gap-3 p-4",
					className,
				)}
			>
				<div className="flex items-center gap-3 min-w-0">
					<div className="rk-sheet-flat flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-text-strong">
						{isDark ? (
							<Moon
								className="h-4 w-4 text-[var(--rk-primary)]"
								aria-hidden="true"
							/>
						) : (
							<Sun
								className="h-4 w-4 text-[var(--rk-warning-text)]"
								aria-hidden="true"
							/>
						)}
					</div>
					<div className="min-w-0">
						<p className="text-sm font-bold text-text-strong">Mode Gelap</p>
						<p className="text-xs text-text-muted">
							{isDark
								? "Cosmic Night aktif, nyaman untuk belajar di malam hari."
								: "Ocean Breeze aktif, tampilan cerah untuk belajar di kelas."}
						</p>
					</div>
				</div>

				<Switch
					checked={isDark}
					onCheckedChange={handleToggle}
					aria-label="Aktifkan mode gelap"
				/>
			</div>
		);
	}

	return (
		<div
			className={cn(
				"flex min-h-11 lg:min-h-9 items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold text-text-body",
				className,
			)}
		>
			<span className="flex items-center gap-2.5 truncate">
				{isDark ? (
					<Moon
						className="h-4 w-4 shrink-0 text-[var(--rk-primary)]"
						aria-hidden="true"
					/>
				) : (
					<Sun
						className="h-4 w-4 shrink-0 text-[var(--rk-warning-text)]"
						aria-hidden="true"
					/>
				)}
				<span className="truncate">Mode Gelap</span>
			</span>
			<Switch
				checked={isDark}
				onCheckedChange={handleToggle}
				aria-label="Aktifkan mode gelap"
			/>
		</div>
	);
}
