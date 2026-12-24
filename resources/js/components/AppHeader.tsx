import { Link, useRouterState } from "#/lib/router";
import {
	Crown,
	Home,
	LogIn,
	Map as MapIcon,
	Menu,
	MessageSquare,
	X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "#/components/ui/button";
import { playSoundEffect } from "#/lib/audio";
import {
	getActiveStudentToken,
	getSavedStudentProfiles,
	type LocalStudentProfile,
} from "#/lib/student-session";
import { cn } from "#/lib/utils";
import { BiboMascot } from "./BiboMascot";
import { TanyaBiboModal } from "./TanyaBiboModal";
import { ThemeSwitch } from "./ThemeSwitch";

export function AppHeader() {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const [activeProfile, setActiveProfile] =
		useState<LocalStudentProfile | null>(null);
	const [chatOpen, setChatOpen] = useState(false);
	const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

	useEffect(() => {
		const syncProfile = () => {
			const token = getActiveStudentToken();
			if (!token) {
				setActiveProfile(null);
				return;
			}
			const found =
				getSavedStudentProfiles().find((p) => p.token === token) ?? null;
			setActiveProfile(found);
		};
		syncProfile();
		window.addEventListener("robokoding:profile-changed", syncProfile);
		window.addEventListener("storage", syncProfile);
		return () => {
			window.removeEventListener("robokoding:profile-changed", syncProfile);
			window.removeEventListener("storage", syncProfile);
		};
	}, []);

	useEffect(() => {
		if (pathname) {
			setMobileMenuOpen(false);
		}
	}, [pathname]);

	useEffect(() => {
		if (!mobileMenuOpen) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setMobileMenuOpen(false);
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [mobileMenuOpen]);

	const isHome = pathname === "/";
	const isAdventure =
		pathname.startsWith("/petualangan") || pathname.startsWith("/main");
	const isAccount = pathname.startsWith("/akun");
	const isProPage = pathname.startsWith("/berlangganan");

	const navLinkClass = (active: boolean) =>
		cn(
			"inline-flex min-h-11 md:min-h-8 items-center gap-1.5 rounded-[var(--radius-control-sm)] px-3 py-1.5 text-sm font-semibold no-underline transition-colors",
			active
				? "bg-surface-raised text-text-strong shadow-[var(--shadow-raised)]"
				: "text-text-muted hover:bg-surface-chip hover:text-text-strong",
		);

	const mainNavLinks = (
		<>
			<Link
				to="/"
				aria-current={isHome ? "page" : undefined}
				className={navLinkClass(isHome)}
			>
				<Home className="h-4 w-4 shrink-0" aria-hidden="true" />
				<span>Beranda</span>
			</Link>
			<Link
				to="/petualangan"
				aria-current={isAdventure ? "page" : undefined}
				className={navLinkClass(isAdventure)}
			>
				<MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
				<span>Petualangan</span>
			</Link>
		</>
	);

	return (
		<>
			<header className="rk-header sticky top-0 z-40">
				<div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
					<Link
						to="/"
						className="flex min-h-11 min-w-0 items-center gap-2.5 py-1 no-underline"
					>
						<BiboMascot
							avatarId={activeProfile?.avatarId ?? "bibo-sky"}
							mood="happy"
							size={34}
							animate={false}
							className="shrink-0"
						/>
						<div className="min-w-0 leading-tight">
							<span className="font-display block truncate text-base sm:text-lg font-bold tracking-tight text-text-strong">
								Robo<span className="text-[var(--rk-sky)]">Koding</span>
							</span>
							<span className="hidden sm:block text-[11px] font-semibold text-text-muted">
								Belajar Koding SD Kelas 1-6
							</span>
						</div>
					</Link>

					<nav
						aria-label="Navigasi utama"
						className="hidden md:flex items-center gap-1"
					>
						{mainNavLinks}
					</nav>

					<div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
						<Button
							variant="default"
							size="sm"
							onClick={() => {
								playSoundEffect("tap");
								setChatOpen(true);
							}}
							className="hidden sm:inline-flex min-h-9"
						>
							<MessageSquare
								className="h-3.5 w-3.5 shrink-0"
								aria-hidden="true"
							/>
							<span>Tanya Bibo</span>
						</Button>

						<Link
							to="/akun"
							aria-current={isAccount ? "page" : undefined}
							className={buttonVariants({
								variant: "default",
								size: "sm",
								className: cn(
									"hidden md:inline-flex min-h-9",
									isAccount && "ring-2 ring-[var(--rk-focus)]",
								),
							})}
						>
							<LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
							<span>Masuk</span>
						</Link>

						<Link
							to="/berlangganan"
							aria-current={isProPage ? "page" : undefined}
							className={buttonVariants({
								variant: "amber",
								size: "sm",
								className: cn(
									"min-h-11 sm:min-h-9",
									isProPage &&
										"ring-2 ring-[var(--rk-focus)] ring-offset-1 ring-offset-surface-base",
								),
							})}
						>
							<Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
							<span>Pro</span>
						</Link>

						<ThemeSwitch variant="compact" className="hidden sm:inline-flex" />

						<Button
							variant="default"
							size="sm"
							onClick={() => setMobileMenuOpen((v) => !v)}
							aria-label={
								mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"
							}
							aria-expanded={mobileMenuOpen}
							className="min-h-11 px-2.5 md:hidden"
						>
							{mobileMenuOpen ? (
								<X className="h-4 w-4" aria-hidden="true" />
							) : (
								<Menu className="h-4 w-4" aria-hidden="true" />
							)}
							<span>Menu</span>
						</Button>
					</div>
				</div>

				{mobileMenuOpen && (
					<nav
						aria-label="Menu navigasi ponsel"
						className="border-t border-line-hair bg-surface-raised px-3 py-3 md:hidden space-y-3"
					>
						<div className="grid grid-cols-2 gap-1.5">
							{mainNavLinks}
							<Link
								to="/akun"
								aria-current={isAccount ? "page" : undefined}
								className={cn(navLinkClass(isAccount), "col-span-2")}
							>
								<LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
								<span>Masuk Akun</span>
							</Link>
						</div>

						<div className="space-y-2 border-t border-line-hair pt-2.5">
							<Button
								variant="default"
								size="lg"
								onClick={() => {
									setMobileMenuOpen(false);
									playSoundEffect("tap");
									setChatOpen(true);
								}}
								className="w-full text-xs"
							>
								<MessageSquare className="h-4 w-4" aria-hidden="true" />
								<span>Tanya Bibo</span>
							</Button>

							<ThemeSwitch variant="row" className="rk-tray rounded-xl px-3" />
						</div>
					</nav>
				)}
			</header>

			<TanyaBiboModal
				open={chatOpen}
				onClose={() => setChatOpen(false)}
				phase={activeProfile?.phase ?? "A"}
				avatarId={activeProfile?.avatarId ?? "bibo-sky"}
				nickname={activeProfile?.nickname}
			/>
		</>
	);
}
