import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "#/lib/router";
import {
	BookOpenCheck,
	ChevronUp,
	CreditCard,
	Crown,
	ExternalLink,
	GraduationCap,
	LogOut,
	Map as MapIcon,
	Menu,
	MessageSquare,
	Settings,
	Timer,
	UserCog,
	UserRound,
	Users,
	X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { playSoundEffect } from "#/lib/audio";
import {
	currentAccountQueryOptions,
	superAdminQueryOptions,
	teacherSessionQueryOptions,
} from "#/lib/query-options";
import {
	clearActiveStudentToken,
	getActiveStudentToken,
	getSavedStudentProfiles,
	type LocalStudentProfile,
} from "#/lib/student-session";
import { PHASE_META } from "#/lib/types";
import { cn } from "#/lib/utils";
import { logoutTeacherFn } from "#/server/functions";
import { AppHeader } from "./AppHeader";
import { BiboMascot } from "./BiboMascot";
import { FloatingSoundToggle } from "./FloatingSoundToggle";
import { TanyaBiboModal } from "./TanyaBiboModal";
import { ThemeSwitch } from "./ThemeSwitch";

type SidebarPersona = "super_admin" | "parent" | "student";

export function AppShell({ children }: { children: React.ReactNode }) {
	const location = useRouterState({ select: (s) => s.location });
	const pathname = location.pathname;
	const searchTab =
		typeof (location.search as Record<string, unknown> | undefined)?.tab ===
		"string"
			? String((location.search as Record<string, unknown>).tab)
			: undefined;

	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const { data: teacherSession } = useQuery(teacherSessionQueryOptions());
	const { data: accountData } = useQuery(currentAccountQueryOptions());

	const [activeProfile, setActiveProfile] =
		useState<LocalStudentProfile | null>(null);
	const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
	const [chatOpen, setChatOpen] = useState(false);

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

	const accountRole = accountData?.authenticated
		? accountData.account?.role
		: undefined;
	const teacherRole = teacherSession?.authenticated
		? teacherSession.role
		: undefined;

	let persona: SidebarPersona | null = null;
	if (accountRole === "super_admin" || teacherRole === "super_admin") {
		persona = "super_admin";
	} else if (accountData?.authenticated) {
		persona = "parent";
	} else if (activeProfile) {
		persona = "student";
	}

	const isSuperAdmin = persona === "super_admin";
	const isProAccount = Boolean(
		accountData?.authenticated && accountData.subscription?.isPro,
	);

	const adminQuery = useQuery({
		...superAdminQueryOptions(),
		enabled: Boolean(isSuperAdmin && teacherSession?.dbConfigured),
	});

	const waitingCount =
		adminQuery.data?.orders.filter((o) => o.status === "waiting_verification")
			.length ?? 0;

	const logoutMutation = useMutation({
		mutationFn: async () => {
			if (persona === "student") {
				clearActiveStudentToken();
				return { wasSuperAdmin: false };
			}
			const wasSuperAdmin = persona === "super_admin";
			await logoutTeacherFn();
			return { wasSuperAdmin };
		},
		onSuccess: async ({ wasSuperAdmin }) => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["teacher-session"] }),
				queryClient.invalidateQueries({ queryKey: ["current-account"] }),
				queryClient.invalidateQueries({ queryKey: ["super-admin-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
				queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
				queryClient.invalidateQueries({ queryKey: ["pricing-catalog"] }),
			]);
			navigate({ to: wasSuperAdmin ? "/admin" : "/" });
		},
	});

	useEffect(() => {
		if (pathname || searchTab) {
			setMobileDrawerOpen(false);
		}
	}, [pathname, searchTab]);

	useEffect(() => {
		if (!mobileDrawerOpen) return;
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setMobileDrawerOpen(false);
		};
		document.addEventListener("keydown", onKey);
		return () => {
			document.body.style.overflow = prevOverflow;
			document.removeEventListener("keydown", onKey);
		};
	}, [mobileDrawerOpen]);

	if (!persona) {
		return (
			<>
				<AppHeader />
				<div className="flex-1">{children}</div>
				<footer className="mt-12 border-t border-line-hair bg-surface-tray py-5 text-center text-xs font-semibold text-text-muted">
					<p>
						RoboKoding: Petualangan Robot untuk SD Kelas 1-6 · Kurikulum Merdeka
						Fase A, B, dan C
					</p>
				</footer>
				<FloatingSoundToggle hasSidebar={false} />
			</>
		);
	}

	const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
	const normalizedAdminTab =
		searchTab === "qris" ? "settings" : (searchTab ?? "orders");

	const itemClass = (active: boolean) =>
		cn(
			"relative flex min-h-11 lg:min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-semibold no-underline transition-all",
			active
				? "bg-surface-raised text-text-strong shadow-[var(--shadow-raised)] before:absolute before:left-0 before:top-2 before:bottom-2 before:w-0.5 before:rounded-full before:bg-[var(--rk-primary)]"
				: "text-text-muted hover:bg-surface-chip hover:text-text-strong",
		);

	const personaMeta: Record<
		SidebarPersona,
		{
			subtitle: string;
			badge: string;
			homeTo: "/" | "/admin" | "/petualangan";
		}
	> = {
		super_admin: {
			subtitle: "Konsol Super Admin",
			badge: "Admin",
			homeTo: "/admin",
		},
		parent: {
			subtitle: "Portal Orang Tua & Murid",
			badge: "Keluarga",
			homeTo: "/petualangan",
		},
		student: {
			subtitle: "Mode Petualang",
			badge: "Murid",
			homeTo: "/petualangan",
		},
	};

	const meta = personaMeta[persona];
	const account = accountData?.authenticated ? accountData.account : null;

	const groupLabelClass =
		"px-3 pb-1 text-[11px] font-bold tracking-wide text-text-muted";

	const sidebarContent = (
		<div className="flex h-full flex-col">
			<div className="flex h-15 shrink-0 items-center justify-between border-b border-line-hair px-4">
				<Link
					to={meta.homeTo}
					className="flex min-w-0 items-center gap-2.5 no-underline"
				>
					<BiboMascot
						avatarId={activeProfile?.avatarId ?? "bibo-sky"}
						mood="happy"
						size={32}
						animate={false}
						className="shrink-0"
					/>
					<div className="min-w-0 leading-tight">
						<span className="font-display block truncate text-base font-bold tracking-tight text-text-strong">
							Robo<span className="text-[var(--rk-sky)]">Koding</span>
						</span>
						<span className="block truncate text-[11px] font-semibold text-text-muted">
							{meta.subtitle}
						</span>
					</div>
				</Link>
				<Button
					variant="ghost"
					size="icon"
					onClick={() => setMobileDrawerOpen(false)}
					aria-label="Tutup menu navigasi"
					className="lg:hidden text-text-muted"
				>
					<X className="h-4 w-4" aria-hidden="true" />
				</Button>
			</div>

			{persona !== "super_admin" && (
				<div className="mx-3 mt-3 rk-well px-3 py-2.5">
					{persona === "student" && activeProfile ? (
						<div className="flex items-center justify-between gap-2">
							<div className="min-w-0">
								<p className="truncate text-xs font-bold text-text-strong">
									{activeProfile.nickname}
								</p>
								<p className="text-[11px] font-medium text-text-muted">
									Kelas {activeProfile.grade} · Fase {activeProfile.phase}
								</p>
							</div>
							<Badge className={PHASE_META[activeProfile.phase].badgeClass}>
								Kls {activeProfile.grade}
							</Badge>
						</div>
					) : (
						<div className="flex items-center justify-between gap-2">
							<div className="min-w-0">
								<p className="truncate text-xs font-bold text-text-strong">
									{account?.fullName ?? "Akun Orang Tua"}
								</p>
								<p className="truncate text-[11px] font-medium text-text-muted">
									{account?.email ?? "Akun Keluarga"}
								</p>
							</div>
							<Badge variant={isProAccount ? "success" : "warning"}>
								{isProAccount ? "Pro" : "Gratis"}
							</Badge>
						</div>
					)}
				</div>
			)}

			<nav
				aria-label="Navigasi sidebar"
				className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
			>
				{persona === "super_admin" ? (
					<>
						<div className="space-y-1">
							<p className={groupLabelClass}>Manajemen Layanan</p>
							<Link
								to="/admin"
								search={{ tab: "orders" }}
								className={itemClass(
									isAdminPath && normalizedAdminTab === "orders",
								)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Transaksi & Tagihan</span>
								</span>
								{waitingCount > 0 && (
									<Badge variant="warning" className="font-mono">
										{waitingCount}
									</Badge>
								)}
							</Link>
							<Link
								to="/admin"
								search={{ tab: "plans" }}
								className={itemClass(
									isAdminPath && normalizedAdminTab === "plans",
								)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Paket & Akses Modul</span>
								</span>
							</Link>
							<Link
								to="/admin"
								search={{ tab: "accounts" }}
								className={itemClass(
									isAdminPath && normalizedAdminTab === "accounts",
								)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<Users className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Pelanggan</span>
								</span>
							</Link>
						</div>

						<div className="space-y-1">
							<p className={groupLabelClass}>Kelas SD Internal</p>
							<Link
								to="/murid"
								className={itemClass(pathname.startsWith("/murid"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<GraduationCap
										className="h-4 w-4 shrink-0"
										aria-hidden="true"
									/>
									<span className="truncate">Murid & Nilai</span>
								</span>
							</Link>
							<Link
								to="/kurikulum"
								className={itemClass(pathname.startsWith("/kurikulum"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<BookOpenCheck
										className="h-4 w-4 shrink-0"
										aria-hidden="true"
									/>
									<span className="truncate">Kurikulum & Soal</span>
								</span>
							</Link>
							<Link
								to="/ujian"
								className={itemClass(pathname.startsWith("/ujian"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Stasiun Ujian</span>
								</span>
							</Link>
							<Link
								to="/akun"
								className={itemClass(pathname.startsWith("/akun"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<UserCog className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Kode Kelas SD</span>
								</span>
							</Link>
						</div>

						<div className="space-y-1">
							<p className={groupLabelClass}>Sistem</p>
							<Link
								to="/admin"
								search={{ tab: "settings" }}
								className={itemClass(
									isAdminPath && normalizedAdminTab === "settings",
								)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Pengaturan</span>
								</span>
							</Link>
							<ThemeSwitch variant="row" />
						</div>
					</>
				) : persona === "parent" ? (
					<>
						<div className="space-y-1">
							<p className={groupLabelClass}>Belajar Anak</p>
							<Link
								to="/petualangan"
								className={itemClass(
									pathname.startsWith("/petualangan") ||
										pathname.startsWith("/main"),
								)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Peta Petualangan</span>
								</span>
							</Link>
							<Link to="/" className={itemClass(pathname === "/")}>
								<span className="flex items-center gap-2.5 truncate">
									<UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Profil Anak</span>
								</span>
							</Link>
							<button
								type="button"
								onClick={() => {
									playSoundEffect("tap");
									setMobileDrawerOpen(false);
									setChatOpen(true);
								}}
								className={itemClass(false)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<MessageSquare
										className="h-4 w-4 shrink-0"
										aria-hidden="true"
									/>
									<span className="truncate">Tanya Bibo</span>
								</span>
							</button>
						</div>

						<div className="space-y-1">
							<p className={groupLabelClass}>Keluarga & Paket</p>
							<Link
								to="/akun"
								className={itemClass(pathname.startsWith("/akun"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<UserCog className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Akun & Kode Keluarga</span>
								</span>
							</Link>
							<Link
								to="/berlangganan"
								className={itemClass(pathname.startsWith("/berlangganan"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">
										{isProAccount ? "Langganan Pro" : "Upgrade Pro"}
									</span>
								</span>
							</Link>
						</div>

						<div className="space-y-1">
							<p className={groupLabelClass}>Tampilan</p>
							<ThemeSwitch variant="row" />
						</div>
					</>
				) : (
					<>
						<div className="space-y-1">
							<p className={groupLabelClass}>Belajar & Bermain</p>
							<Link
								to="/petualangan"
								className={itemClass(
									pathname.startsWith("/petualangan") ||
										pathname.startsWith("/main"),
								)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Peta Petualangan</span>
								</span>
							</Link>
							<button
								type="button"
								onClick={() => {
									playSoundEffect("tap");
									setMobileDrawerOpen(false);
									setChatOpen(true);
								}}
								className={itemClass(false)}
							>
								<span className="flex items-center gap-2.5 truncate">
									<MessageSquare
										className="h-4 w-4 shrink-0"
										aria-hidden="true"
									/>
									<span className="truncate">Tanya Bibo</span>
								</span>
							</button>
						</div>

						<div className="space-y-1">
							<p className={groupLabelClass}>Profil & Akses</p>
							<Link to="/" className={itemClass(pathname === "/")}>
								<span className="flex items-center gap-2.5 truncate">
									<UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Ganti Profil Anak</span>
								</span>
							</Link>
							<Link
								to="/berlangganan"
								className={itemClass(pathname.startsWith("/berlangganan"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">RoboKoding Pro</span>
								</span>
							</Link>
							<Link
								to="/akun"
								className={itemClass(pathname.startsWith("/akun"))}
							>
								<span className="flex items-center gap-2.5 truncate">
									<UserCog className="h-4 w-4 shrink-0" aria-hidden="true" />
									<span className="truncate">Akun Orang Tua</span>
								</span>
							</Link>
						</div>

						<div className="space-y-1">
							<p className={groupLabelClass}>Tampilan</p>
							<ThemeSwitch variant="row" />
						</div>
					</>
				)}
			</nav>

			<div className="shrink-0 border-t border-line-hair p-3 space-y-1.5">
				{persona === "super_admin" && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								variant="default"
								size="sm"
								className="w-full justify-between"
							>
								<span className="flex items-center gap-2 truncate">
									<ExternalLink
										className="h-3.5 w-3.5 text-text-muted"
										aria-hidden="true"
									/>
									<span>Lihat Aplikasi</span>
								</span>
								<ChevronUp
									className="h-3.5 w-3.5 text-text-muted"
									aria-hidden="true"
								/>
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent side="top" align="start" className="w-56">
							<DropdownMenuLabel>Pratinjau Halaman Siswa</DropdownMenuLabel>
							<DropdownMenuSeparator />
							<DropdownMenuItem asChild>
								<Link to="/petualangan" className="no-underline">
									<MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
									<span>Peta Petualangan</span>
								</Link>
							</DropdownMenuItem>
							<DropdownMenuItem asChild>
								<Link to="/berlangganan" className="no-underline">
									<Crown className="h-3.5 w-3.5" aria-hidden="true" />
									<span>Halaman Paket Pro</span>
								</Link>
							</DropdownMenuItem>
							<DropdownMenuItem asChild>
								<Link to="/" className="no-underline">
									<UserRound className="h-3.5 w-3.5" aria-hidden="true" />
									<span>Beranda & Profil Anak</span>
								</Link>
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				)}

				<Button
					variant="ghost"
					size="sm"
					disabled={logoutMutation.isPending}
					onClick={() => logoutMutation.mutate()}
					className="w-full justify-start text-text-muted hover:text-[var(--rk-danger-text)]"
				>
					<LogOut className="h-3.5 w-3.5" aria-hidden="true" />
					<span>
						{logoutMutation.isPending
							? "Keluar..."
							: persona === "student"
								? "Keluar Profil Anak"
								: "Keluar"}
					</span>
				</Button>
			</div>
		</div>
	);

	return (
		<>
			<div className="flex min-h-dvh w-full">
				<aside className="hidden lg:block w-64 shrink-0 border-r border-line-hair bg-surface-tray sticky top-0 h-dvh">
					{sidebarContent}
				</aside>

				{mobileDrawerOpen &&
					typeof document !== "undefined" &&
					createPortal(
						<div
							role="dialog"
							aria-modal="true"
							aria-label="Sidebar Navigasi"
							className="fixed inset-0 z-50 flex lg:hidden"
							style={{ backgroundColor: "var(--rk-surface-scrim)" }}
						>
							<button
								type="button"
								aria-label="Tutup sidebar"
								className="fixed inset-0 cursor-default bg-transparent"
								onClick={() => setMobileDrawerOpen(false)}
							/>
							<aside className="relative z-10 h-dvh w-72 max-w-[85vw] border-r border-line-contour bg-surface-floating shadow-[var(--shadow-overlay)]">
								{sidebarContent}
							</aside>
						</div>,
						document.body,
					)}

				<div className="flex min-w-0 flex-1 flex-col">
					<header className="rk-header sticky top-0 z-40 flex h-14 items-center justify-between gap-2 px-3 sm:px-4 lg:hidden">
						<div className="flex min-w-0 items-center gap-2">
							<Button
								variant="default"
								size="sm"
								onClick={() => setMobileDrawerOpen(true)}
								aria-label="Buka menu sidebar"
								aria-expanded={mobileDrawerOpen}
								className="min-h-11 px-2.5"
							>
								<Menu className="h-4 w-4" aria-hidden="true" />
								<span className="text-xs">Menu</span>
							</Button>
							<Link
								to={meta.homeTo}
								className="flex min-w-0 items-center gap-1.5 no-underline"
							>
								<span className="font-display truncate text-base font-bold text-text-strong">
									Robo<span className="text-[var(--rk-sky)]">Koding</span>
								</span>
								<Badge variant="info">{meta.badge}</Badge>
							</Link>
						</div>

						{persona === "super_admin" ? (
							<Link
								to="/admin"
								search={{ tab: "settings" }}
								aria-label="Pengaturan"
								className={buttonVariants({
									variant: "default",
									size: "iconLg",
								})}
							>
								<Settings className="h-4 w-4" aria-hidden="true" />
							</Link>
						) : (
							<div className="flex shrink-0 items-center gap-1.5">
								{!isProAccount && (
									<Link
										to="/berlangganan"
										aria-current={
											pathname.startsWith("/berlangganan") ? "page" : undefined
										}
										className={buttonVariants({
											variant: "amber",
											size: "sm",
											className: cn(
												"min-h-11",
												pathname.startsWith("/berlangganan") &&
													"ring-2 ring-[var(--rk-focus)] ring-offset-1 ring-offset-surface-base",
											),
										})}
									>
										<Crown className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Pro</span>
									</Link>
								)}
								<Button
									variant="default"
									size="sm"
									onClick={() => {
										playSoundEffect("tap");
										setChatOpen(true);
									}}
									className="min-h-11"
								>
									<MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
									<span>Bibo</span>
								</Button>
							</div>
						)}
					</header>

					<div className="flex-1">{children}</div>
				</div>
			</div>

			{persona !== "super_admin" && (
				<TanyaBiboModal
					open={chatOpen}
					onClose={() => setChatOpen(false)}
					phase={activeProfile?.phase ?? "A"}
					avatarId={activeProfile?.avatarId ?? "bibo-sky"}
					nickname={activeProfile?.nickname}
				/>
			)}

			<FloatingSoundToggle hasSidebar />
		</>
	);
}
