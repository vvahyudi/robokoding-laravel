import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	ArrowRight,
	Bot,
	Check,
	Compass,
	Crown,
	Gift,
	KeyRound,
	Layers,
	LogIn,
	MessageSquare,
	Plus,
	Rocket,
	Smartphone,
	Users,
	Volume2,
	X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BiboDialogue, BiboMascot } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { InteractiveAdventureMap } from "#/components/home/InteractiveAdventureMap";
import { MiniRobotDemo } from "#/components/home/MiniRobotDemo";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import {
	Field,
	FieldError,
	FieldHint,
	FieldLabel,
	Input,
} from "#/components/ui/input";
import { playSoundEffect } from "#/lib/audio";
import {
	adventureHubQueryOptions,
	currentAccountQueryOptions,
	systemStatusQueryOptions,
	teacherSessionQueryOptions,
} from "#/lib/query-options";
import {
	getActiveStudentToken,
	getSavedStudentProfiles,
	type LocalStudentProfile,
	removeSavedStudentProfile,
	replaceSavedStudentProfiles,
	setActiveStudentProfile,
} from "#/lib/student-session";
import {
	AVATAR_OPTIONS,
	type AvatarId,
	gradeToPhase,
	PHASE_META,
} from "#/lib/types";
import { cn } from "#/lib/utils";
import { createStudentFn, verifyStudentTokensFn } from "#/server/functions";
import { redeemFamilyCodeFn } from "#/server/saas-functions";
import { AuthFormsView } from "./Akun";

const GRADES = [1, 2, 3, 4, 5, 6] as const;
type EntryTab = "login" | "student" | "family";

interface ProductScreenshot {
	id: string;
	tabLabel: string;
	caption: string;
	detail: string;
	src: string;
	alt: string;
}

const PRODUCT_SCREENSHOTS: ProductScreenshot[] = [
	{
		id: "misi-robot",
		tabLabel: "Misi Robot",
		caption: "Arena Misi Robot · Hindari Batu Menuju Bintang",
		detail:
			"Anak menyusun perintah arah dengan sekali ketuk, menggeser urutan blok, dan langsung melihat Bibo berjalan di papan.",
		src: "/screenshots/misi-robot.webp",
		alt: "Tampilan misi robot RoboKoding dengan papan 4x4, karakter Bibo, batu rintangan, Baut Emas, dan tombol perintah ketuk",
	},
	{
		id: "peta-petualangan",
		tabLabel: "Peta Petualangan",
		caption: "Peta Petualangan · Fase A, B, dan C",
		detail:
			"Pilih kelas 1 sampai 6 untuk mencoba 1 modul pembuka gratis, pantau jumlah bintang, dan kumpulkan lencana misi.",
		src: "/screenshots/peta-petualangan.webp",
		alt: "Tampilan Peta Petualangan RoboKoding dengan pilihan kelas 1 sampai 6, tiga fase Kurikulum Merdeka, dan kartu misi",
	},
	{
		id: "kuis-pola",
		tabLabel: "Kuis Pola & Suara",
		caption: "Kuis Visual · Pola Warna & Panah Bibo",
		detail:
			"Soal bergambar besar dengan tombol Bacakan berbahasa Indonesia agar anak Kelas 1-2 tetap mandiri belajar.",
		src: "/screenshots/kuis-pola.webp",
		alt: "Tampilan kuis pola warna RoboKoding dengan pilihan kartu besar, tombol Bacakan suara Bibo, dan Bibo Coach",
	},
];

export default function OnboardingPage() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const createStudent = useServerFn(createStudentFn);
	const verifyTokens = useServerFn(verifyStudentTokensFn);
	const redeemFamilyCode = useServerFn(redeemFamilyCodeFn);

	const { data: status } = useQuery(systemStatusQueryOptions());
	const { data: accountData } = useQuery(currentAccountQueryOptions());
	const { data: teacherSession } = useQuery(teacherSessionQueryOptions());

	const isAccountLoggedIn = Boolean(
		accountData?.authenticated || teacherSession?.authenticated,
	);

	const [activeShotIndex, setActiveShotIndex] = useState(0);
	const [entryTab, setEntryTab] = useState<EntryTab>("student");
	const [savedProfiles, setSavedProfiles] = useState<LocalStudentProfile[]>([]);
	const [activeToken, setActiveToken] = useState<string | undefined>(undefined);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [familyCodeInput, setFamilyCodeInput] = useState("");
	const [familyCodeLoading, setFamilyCodeLoading] = useState(false);
	const [familyCodeMsg, setFamilyCodeMsg] = useState<{
		ok: boolean;
		text: string;
	} | null>(null);

	useEffect(() => {
		if (isAccountLoggedIn && entryTab === "login") {
			setEntryTab("student");
		}
	}, [isAccountLoggedIn, entryTab]);

	useEffect(() => {
		const local = getSavedStudentProfiles();
		setSavedProfiles(local);
		setActiveToken(getActiveStudentToken());

		if (local.length > 0) {
			void verifyTokens({
				data: { tokens: local.map((p) => p.token) },
			}).then((res) => {
				if (!res.dbConfigured) return;
				const byToken = new Map(res.validStudents.map((s) => [s.token, s]));
				const synced = local
					.map((p) => byToken.get(p.token))
					.filter((s): s is LocalStudentProfile => Boolean(s));
				if (synced.length !== local.length) {
					replaceSavedStudentProfiles(synced);
					setSavedProfiles(synced);
					setActiveToken(getActiveStudentToken());
				}
			});
		}
	}, [verifyTokens]);

	const createMutation = useMutation({
		mutationFn: async (values: {
			nickname: string;
			avatarId: AvatarId;
			grade: number;
			classCode: string;
			joinPin: string;
		}) => {
			return createStudent({ data: values });
		},
		onSuccess: async (res) => {
			if (!res.ok) {
				setSubmitError(res.error);
				return;
			}
			playSoundEffect("win");
			const profile: LocalStudentProfile = {
				token: res.student.token,
				nickname: res.student.nickname,
				avatarId: res.student.avatarId,
				grade: res.student.grade,
				phase: res.student.phase,
				classCode: res.student.classCode,
			};
			setActiveStudentProfile(profile);
			await queryClient.prefetchQuery(
				adventureHubQueryOptions(res.student.token),
			);
			await navigate({ to: "/petualangan" });
		},
		onError: (err) => {
			setSubmitError(
				err instanceof Error
					? err.message
					: "Gagal membuat profil. Coba lagi sebentar.",
			);
		},
	});

	const form = useForm({
		defaultValues: {
			nickname: "",
			avatarId: "bibo-sky" as AvatarId,
			grade: 1,
			classCode: "",
			joinPin: "",
		},
		onSubmit: async ({ value }) => {
			setSubmitError(null);
			await createMutation.mutateAsync(value);
		},
	});

	const handleResumeProfile = async (profile: LocalStudentProfile) => {
		playSoundEffect("tap");
		setActiveStudentProfile(profile);
		await queryClient.prefetchQuery(adventureHubQueryOptions(profile.token));
		await navigate({ to: "/petualangan" });
	};

	const handleAccountAuthenticated = async (account?: {
		role: "parent" | "teacher" | "super_admin";
	}) => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["current-account"] }),
			queryClient.invalidateQueries({ queryKey: ["teacher-session"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
			queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
			queryClient.invalidateQueries({ queryKey: ["super-admin-dashboard"] }),
			queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
			queryClient.invalidateQueries({ queryKey: ["pricing-catalog"] }),
		]);
		if (account?.role === "super_admin") {
			await navigate({ to: "/admin", search: { tab: "orders" } });
		} else {
			await navigate({ to: "/akun" });
		}
	};

	const effectiveTab: EntryTab =
		isAccountLoggedIn && entryTab === "login" ? "student" : entryTab;
	const activeShot =
		PRODUCT_SCREENSHOTS[activeShotIndex] ?? PRODUCT_SCREENSHOTS[0];

	return (
		<main className="mx-auto max-w-6xl px-4 py-6 sm:py-10 space-y-14 sm:space-y-18">
			{status && !status.dbConfigured && <DiagnosticBanner kind="missing-db" />}

			{/* Quick-resume bar for returning students with saved device profiles */}
			{savedProfiles.length > 0 && (
				<section
					aria-label="Lanjutkan petualangan anak"
					className="rk-tray p-4 sm:p-5 space-y-3"
				>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div className="flex items-center gap-2">
							<Users
								className="h-4 w-4 text-[var(--rk-primary)]"
								aria-hidden="true"
							/>
							<h2 className="font-display text-base sm:text-lg font-bold text-text-strong">
								Lanjutkan Petualangan Anak
							</h2>
						</div>
						<Badge variant="success">Tersimpan di Perangkat Ini</Badge>
					</div>
					<div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
						{savedProfiles.map((prof) => {
							const isCurrent = prof.token === activeToken;
							return (
								<div
									key={prof.token}
									className={cn(
										"rk-sheet rk-card-interactive flex items-center gap-2 p-2.5",
										isCurrent && "ring-2 ring-[var(--rk-primary)]",
									)}
								>
									<button
										type="button"
										onClick={() => void handleResumeProfile(prof)}
										className="flex min-w-0 flex-1 items-center gap-3 text-left"
									>
										<BiboMascot
											avatarId={prof.avatarId}
											mood="happy"
											size={42}
											animate={false}
										/>
										<div className="min-w-0 flex-1">
											<p className="truncate font-display text-sm sm:text-base font-bold text-text-strong">
												{prof.nickname}
											</p>
											<p className="text-xs font-semibold text-text-muted">
												Kelas {prof.grade} · Fase {prof.phase}
												{prof.classCode ? ` · ${prof.classCode}` : ""}
											</p>
										</div>
										<ArrowRight
											className="h-4 w-4 shrink-0 text-[var(--rk-primary)]"
											aria-hidden="true"
										/>
									</button>
									<Button
										variant="ghost"
										size="icon"
										onClick={() => {
											playSoundEffect("tap");
											removeSavedStudentProfile(prof.token);
											setSavedProfiles(getSavedStudentProfiles());
											setActiveToken(getActiveStudentToken());
										}}
										aria-label={`Hapus pintasan ${prof.nickname} dari perangkat ini`}
										title="Lupakan profil dari perangkat ini"
										className="shrink-0 text-text-muted hover:text-[var(--rk-danger-text)]"
									>
										<X className="h-4 w-4" aria-hidden="true" />
									</Button>
								</div>
							);
						})}
					</div>
				</section>
			)}

			{/* 1. Asymmetric Split Hero + Real Interactive Product Screenshots */}
			<section className="grid gap-8 lg:grid-cols-12 items-center">
				<div className="min-w-0 lg:col-span-5 space-y-5">
					<h1 className="font-display text-[clamp(1.9rem,3.1vw+1rem,2.95rem)] font-bold leading-[1.12] tracking-tight text-text-strong">
						Belajar Koding dan Logika SD Kelas 1-6 Bersama{" "}
						<span className="text-[var(--rk-sky)]">Bibo</span>
					</h1>

					<p className="text-sm sm:text-base font-medium leading-relaxed text-text-muted">
						Anak menyusun langkah robot, melengkapi pola, dan melatih berpikir
						komputasional selaras Kurikulum Merdeka. Langsung coba 1 modul
						pembuka gratis sesuai kelas tanpa perlu mendaftar.
					</p>

					<div className="flex flex-wrap items-center gap-2.5 pt-1">
						<Link
							to="/petualangan"
							className={buttonVariants({
								variant: "primary",
								size: "play",
							})}
						>
							<Gift className="h-4 w-4" aria-hidden="true" />
							<span>Coba Modul Gratis</span>
						</Link>
						<a
							href="#mulai"
							className={buttonVariants({
								variant: "default",
								size: "play",
							})}
						>
							<Rocket className="h-4 w-4" aria-hidden="true" />
							<span>
								{isAccountLoggedIn ? "Kelola Profil Anak" : "Buat Profil Anak"}
							</span>
						</a>
					</div>

					<dl className="grid grid-cols-3 gap-2.5 border-t border-line-hair pt-4">
						<div>
							<dt className="text-[11px] font-semibold text-text-muted">
								Jenjang
							</dt>
							<dd className="font-display text-base sm:text-lg font-bold text-text-strong tabular-nums">
								Kelas 1-6
							</dd>
						</div>
						<div>
							<dt className="text-[11px] font-semibold text-text-muted">
								Kurikulum
							</dt>
							<dd className="font-display text-base sm:text-lg font-bold text-text-strong tabular-nums">
								7 Modul · 30 Misi
							</dd>
						</div>
						<div>
							<dt className="text-[11px] font-semibold text-text-muted">
								Akses Awal
							</dt>
							<dd className="font-display text-base sm:text-lg font-bold text-[var(--rk-success-text)]">
								Gratis Dicoba
							</dd>
						</div>
					</dl>
				</div>

				{/* Right: Real live RoboKoding screenshots with interactive switcher */}
				<div className="min-w-0 lg:col-span-7 space-y-3">
					<Card elevation="lifted" className="overflow-hidden">
						<div className="flex items-center justify-between gap-2 border-b border-line-hair bg-surface-tray px-4 py-2.5">
							<div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
								<span className="h-2.5 w-2.5 rounded-full bg-[var(--rk-line-strong)]" />
								<span className="h-2.5 w-2.5 rounded-full bg-[var(--rk-line-strong)]" />
								<span className="h-2.5 w-2.5 rounded-full bg-[var(--rk-line-strong)]" />
							</div>
							<p className="min-w-0 flex-1 truncate text-xs font-bold text-text-muted">
								{activeShot.caption}
							</p>
							<Badge variant="info" className="shrink-0">Tampilan Asli</Badge>
						</div>

						<div className="bg-[var(--rk-surface-inset)]">
							<img
								src={activeShot.src}
								alt={activeShot.alt}
								width={1000}
								height={720}
								fetchPriority="high"
								className="block h-auto w-full object-cover"
							/>
						</div>

						<div className="border-t border-line-hair bg-surface-raised px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
							<p className="text-xs font-medium text-text-muted">
								{activeShot.detail}
							</p>
							<div
								role="tablist"
								aria-label="Pilih tampilan layar RoboKoding"
								className="flex flex-wrap shrink-0 items-center gap-1.5"
							>
								{PRODUCT_SCREENSHOTS.map((shot, idx) => {
									const active = idx === activeShotIndex;
									return (
										<button
											key={shot.id}
											type="button"
											role="tab"
											aria-selected={active}
											onClick={() => {
												playSoundEffect("tap");
												setActiveShotIndex(idx);
											}}
											className={cn(
												"min-h-11 sm:min-h-9 rounded-[var(--radius-control-sm)] px-3 sm:px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap",
												active
													? "bg-[var(--rk-sky)] text-[var(--rk-sky-fg)] shadow-[var(--shadow-ink)]"
													: "bg-surface-inset text-text-muted hover:text-text-strong",
											)}
										>
											{shot.tabLabel}
										</button>
									);
								})}
							</div>
						</div>
					</Card>
				</div>
			</section>

			{/* 2. Why Students Should Use RoboKoding (Editorial 4+8 layout with hierarchy variation) */}
			<section
				aria-labelledby="why-robokoding-heading"
				className="grid gap-6 lg:grid-cols-12 items-start"
			>
				<div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
					<h2
						id="why-robokoding-heading"
						className="font-display text-2xl sm:text-3xl font-bold leading-snug text-text-strong"
					>
						Kenapa Murid SD Mudah Betah Belajar di RoboKoding
					</h2>
					<p className="text-sm sm:text-base font-medium leading-relaxed text-text-muted">
						Banyak platform koding memakai bahasa Inggris dan geser blok kecil
						yang menyulitkan anak SD di layar ponsel. RoboKoding dibangun khusus
						agar anak usia 6-12 tahun bisa langsung paham sejak menit pertama.
					</p>
					<div className="rk-well flex items-center gap-3 p-3.5">
						<BiboMascot
							mood="cheering"
							size={52}
							animate={false}
							className="shrink-0"
						/>
						<p className="text-xs sm:text-sm font-semibold text-text-body">
							Seluruh materi ditulis dalam Bahasa Indonesia yang ringan dan
							ditemani robot Bibo di setiap misi.
						</p>
					</div>
					<div>
						<a
							href="#peta-interaktif"
							className={buttonVariants({
								variant: "default",
								size: "lg",
							})}
						>
							<Compass className="h-4 w-4" aria-hidden="true" />
							<span>Jelajahi Peta Interaktif</span>
						</a>
					</div>
				</div>

				<div className="lg:col-span-8 grid gap-4 sm:grid-cols-2">
					{/* Flagship full-span card */}
					<Card className="sm:col-span-2 p-5 sm:p-6">
						<div className="flex flex-col sm:flex-row sm:items-start gap-4">
							<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-info-surface)] text-[var(--rk-info-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-info-line)]">
								<Volume2 className="h-5 w-5" aria-hidden="true" />
							</div>
							<div className="space-y-1.5">
								<h3 className="font-display text-lg sm:text-xl font-bold text-text-strong">
									Cukup Ketuk Blok Besar + Suara Natural Bahasa Indonesia
								</h3>
								<p className="text-sm font-medium leading-relaxed text-text-muted">
									Tidak perlu menyeret blok kecil yang sering meleset di HP atau
									tablet. Anak cukup mengetuk tombol perintah berukuran besar
									(48px) untuk menyusun langkah, dan menekan tombol{" "}
									<strong className="font-bold text-text-strong">
										Bacakan
									</strong>{" "}
									agar Bibo membacakan instruksi dengan suara natural yang ramah
									anak Kelas 1-2.
								</p>
							</div>
						</div>
					</Card>

					<Card elevation="flat" className="p-5 space-y-2.5">
						<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--rk-success-surface)] text-[var(--rk-success-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-success-line)]">
							<Layers className="h-5 w-5" aria-hidden="true" />
						</div>
						<h3 className="font-display text-lg font-bold text-text-strong">
							Naik Tingkat Sesuai Fase SD
						</h3>
						<p className="text-sm font-medium leading-relaxed text-text-muted">
							Fase A melatih urutan angka, abjad, dan arah panah. Fase B
							mengenalkan blok Ulangi dan Detektif Bug. Fase C melatih kondisi
							Jika-Maka, variabel skor, dan efisiensi langkah.
						</p>
					</Card>

					<Card elevation="flat" className="p-5 space-y-2.5">
						<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--rk-violet-surface)] text-[var(--rk-violet-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-violet-line)]">
							<MessageSquare className="h-5 w-5" aria-hidden="true" />
						</div>
						<h3 className="font-display text-lg font-bold text-text-strong">
							Bibo Coach Saat Anak Kesulitan
						</h3>
						<p className="text-sm font-medium leading-relaxed text-text-muted">
							Jika robot menabrak batu atau langkah belum sampai tujuan, Bibo
							memberi petunjuk bertahap dan menjawab pertanyaan koding lewat
							fitur Tanya Bibo tanpa langsung memberi kunci jawaban.
						</p>
					</Card>

					<Card elevation="flat" className="sm:col-span-2 p-5">
						<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
							<div className="flex items-start gap-3.5">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-warning-surface)] text-[var(--rk-warning-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-warning-line)]">
									<Smartphone className="h-5 w-5" aria-hidden="true" />
								</div>
								<div className="space-y-1">
									<h3 className="font-display text-lg font-bold text-text-strong">
										Progres Tersimpan Lintas HP, Tablet, dan Laptop
									</h3>
									<p className="text-sm font-medium text-text-muted">
										Bintang, lencana, dan langkah terbaik tersimpan di profil
										anak. Gunakan Kode Keluarga untuk pindah perangkat tanpa
										mengetik ulang email orang tua.
									</p>
								</div>
							</div>
							<Badge variant="info" className="self-start sm:self-center">
								Tanpa Instal Aplikasi
							</Badge>
						</div>
					</Card>
				</div>
			</section>

			{/* 3. Interactive Learning Journey Map + Live Playable Mini Robot Demo */}
			<div id="peta-interaktif" className="scroll-mt-20 space-y-6">
				<InteractiveAdventureMap />
				<MiniRobotDemo />
			</div>

			{/* 4. Transparent Free vs Murid Pro Strip (2 focused options, no 3-tier template) */}
			<section aria-labelledby="pricing-summary-heading" className="space-y-4">
				<div className="max-w-2xl space-y-1.5">
					<h2
						id="pricing-summary-heading"
						className="font-display text-2xl sm:text-3xl font-bold text-text-strong"
					>
						Coba Gratis Dulu, Lanjut Penuh Rp 20.000 per Bulan
					</h2>
					<p className="text-sm sm:text-base font-medium text-text-muted">
						Tidak ada paket berlapis yang membingungkan. Satu harga terjangkau
						khusus murid untuk membuka seluruh modul Kelas 1-6.
					</p>
				</div>

				<div className="grid gap-5 md:grid-cols-12 items-stretch">
					<Card
						elevation="flat"
						className="md:col-span-5 flex flex-col justify-between p-5 sm:p-6"
					>
						<div className="space-y-3">
							<div className="flex items-center justify-between gap-2">
								<h3 className="font-display text-xl font-bold text-text-strong">
									Coba Gratis
								</h3>
								<Badge>Rp 0</Badge>
							</div>
							<ul className="space-y-2 text-sm font-medium text-text-body">
								<li className="flex items-start gap-2">
									<Check
										className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
										aria-hidden="true"
									/>
									<span>1 modul pembuka gratis sesuai kelas anak (1-6)</span>
								</li>
								<li className="flex items-start gap-2">
									<Check
										className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
										aria-hidden="true"
									/>
									<span>Suara Natural Bibo HD aktif di modul gratis</span>
								</li>
								<li className="flex items-start gap-2">
									<Check
										className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
										aria-hidden="true"
									/>
									<span>Langsung bermain tanpa wajib membuat akun</span>
								</li>
							</ul>
						</div>
						<Link
							to="/petualangan"
							className={buttonVariants({
								variant: "default",
								size: "lg",
								className: "mt-5 w-full",
							})}
						>
							Coba Modul Gratis
						</Link>
					</Card>

					<Card
						elevation="lifted"
						className="md:col-span-7 flex flex-col justify-between p-5 sm:p-6 ring-1 ring-[var(--rk-warning-line)]"
					>
						<div className="space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex items-center gap-2">
									<h3 className="font-display text-xl sm:text-2xl font-bold text-text-strong">
										Murid Pro
									</h3>
									<Badge variant="warning">
										<Crown className="h-3 w-3" aria-hidden="true" />
										<span>Paket Murid</span>
									</Badge>
								</div>
								<p className="font-display text-2xl font-bold text-text-strong tabular-nums">
									Rp 20.000
									<span className="text-xs font-semibold text-text-muted">
										{" "}
										/ 30 hari
									</span>
								</p>
							</div>
							<ul className="grid gap-2 sm:grid-cols-2 text-sm font-medium text-text-body">
								<li className="flex items-start gap-2">
									<Check
										className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
										aria-hidden="true"
									/>
									<span>Seluruh 7 modul & semua misi SD Kelas 1-6</span>
								</li>
								<li className="flex items-start gap-2">
									<Check
										className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
										aria-hidden="true"
									/>
									<span>Akses penuh Tanya Bibo dan Bibo Coach</span>
								</li>
								<li className="flex items-start gap-2">
									<Check
										className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
										aria-hidden="true"
									/>
									<span>Suara Natural Bibo HD di seluruh materi</span>
								</li>
								<li className="flex items-start gap-2">
									<Check
										className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
										aria-hidden="true"
									/>
									<span>Bayar praktis via QRIS ShopeePay & m-Banking</span>
								</li>
							</ul>
						</div>
						<Link
							to="/berlangganan"
							className={buttonVariants({
								variant: "amber",
								size: "lg",
								className: "mt-5 w-full",
							})}
						>
							<Crown className="h-4 w-4" aria-hidden="true" />
							<span>Lihat Paket Murid Pro</span>
						</Link>
					</Card>
				</div>
			</section>

			{/* 5. Anchored Entry Hub: Create Student Profile, Login Account, or Redeem Family Code */}
			<section
				id="mulai"
				aria-labelledby="start-hub-heading"
				className="scroll-mt-20 space-y-4"
			>
				<div className="max-w-2xl space-y-1.5">
					<h2
						id="start-hub-heading"
						className="font-display text-2xl sm:text-3xl font-bold text-text-strong"
					>
						{isAccountLoggedIn
							? "Tambah atau Muat Profil Anak"
							: "Mulai Belajar atau Masuk ke Akun"}
					</h2>
					<p className="text-sm sm:text-base font-medium text-text-muted">
						{isAccountLoggedIn
							? "Buat profil anak baru untuk mencatat bintang secara terpisah, atau muat profil lewat Kode Keluarga."
							: "Buat profil anak tanpa kata sandi agar progres bintang tersimpan, masuk akun orang tua, atau masukkan Kode Keluarga."}
					</p>
				</div>

				<Card>
					<CardContent className="p-4 sm:p-6 space-y-6">
						<div
							role="tablist"
							aria-label="Pilih cara masuk RoboKoding"
							className={cn(
								"rk-tray grid gap-2 p-2",
								isAccountLoggedIn
									? "grid-cols-1 sm:grid-cols-2"
									: "grid-cols-1 sm:grid-cols-3",
							)}
						>
							<button
								type="button"
								role="tab"
								aria-selected={effectiveTab === "student"}
								onClick={() => {
									playSoundEffect("tap");
									setEntryTab("student");
								}}
								className={cn(
									"flex min-h-14 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all",
									effectiveTab === "student"
										? "rk-sheet ring-2 ring-[var(--rk-primary)]"
										: "hover:bg-surface-chip",
								)}
							>
								<span
									className={cn(
										"rk-badge h-9 w-9 p-0",
										effectiveTab === "student" && "rk-badge-success",
									)}
								>
									<Plus className="h-4 w-4" aria-hidden="true" />
								</span>
								<div className="min-w-0">
									<p className="font-display text-sm sm:text-base font-bold text-text-strong">
										Buat Profil Anak
									</p>
									<p className="text-xs font-medium text-text-muted">
										Pilih robot dan kelas tanpa sandi
									</p>
								</div>
							</button>

							{!isAccountLoggedIn && (
								<button
									type="button"
									role="tab"
									aria-selected={effectiveTab === "login"}
									onClick={() => {
										playSoundEffect("tap");
										setEntryTab("login");
									}}
									className={cn(
										"flex min-h-14 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all",
										effectiveTab === "login"
											? "rk-sheet ring-2 ring-[var(--rk-sky)]"
											: "hover:bg-surface-chip",
									)}
								>
									<span
										className={cn(
											"rk-badge h-9 w-9 p-0",
											effectiveTab === "login" && "rk-badge-info",
										)}
									>
										<LogIn className="h-4 w-4" aria-hidden="true" />
									</span>
									<div className="min-w-0">
										<p className="font-display text-sm sm:text-base font-bold text-text-strong">
											Masuk Akun
										</p>
										<p className="text-xs font-medium text-text-muted">
											Pakai Email & Kata Sandi
										</p>
									</div>
								</button>
							)}

							<button
								type="button"
								role="tab"
								aria-selected={effectiveTab === "family"}
								onClick={() => {
									playSoundEffect("tap");
									setEntryTab("family");
								}}
								className={cn(
									"flex min-h-14 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all",
									effectiveTab === "family"
										? "rk-sheet ring-2 ring-[var(--rk-amber)]"
										: "hover:bg-surface-chip",
								)}
							>
								<span
									className={cn(
										"rk-badge h-9 w-9 p-0",
										effectiveTab === "family" && "rk-badge-warning",
									)}
								>
									<KeyRound className="h-4 w-4" aria-hidden="true" />
								</span>
								<div className="min-w-0">
									<p className="font-display text-sm sm:text-base font-bold text-text-strong">
										Pakai Kode Keluarga
									</p>
									<p className="text-xs font-medium text-text-muted">
										Muat profil Pro di HP atau tablet lain
									</p>
								</div>
							</button>
						</div>

						{effectiveTab === "login" && !isAccountLoggedIn && (
							<div className="mx-auto max-w-lg space-y-4 pt-1">
								<Alert tone="info">
									Sudah pernah mendaftar? Masukkan <strong>Email</strong> dan{" "}
									<strong>Kata Sandi</strong> di bawah. Klik ikon mata untuk
									memeriksa ketikan kata sandi.
								</Alert>

								<AuthFormsView
									embedded
									compactHeading
									defaultMode="login"
									localStudentTokens={savedProfiles.map((p) => p.token)}
									onAuthenticated={handleAccountAuthenticated}
								/>
							</div>
						)}

						{effectiveTab === "student" && (
							<form
								onSubmit={(e) => {
									e.preventDefault();
									e.stopPropagation();
									void form.handleSubmit();
								}}
								className="space-y-6 pt-1"
							>
								<form.Subscribe
									selector={(state) => ({
										avatarId: state.values.avatarId,
										grade: state.values.grade,
										nickname: state.values.nickname,
									})}
								>
									{({ avatarId, grade, nickname }) => {
										const phase = gradeToPhase(grade);
										const meta = PHASE_META[phase];
										const greeting = nickname.trim()
											? `Halo ${nickname.trim()}! Untuk Kelas ${grade} (${meta.label}), kita akan main "${meta.title}".`
											: "Halo teman baru! Pilih warna robot Bibo kesukaanmu, lalu ketik nama panggilanmu.";
										return (
											<BiboDialogue
												avatarId={avatarId}
												mood={nickname.trim() ? "cheering" : "happy"}
												text={greeting}
												tone="sky"
											/>
										);
									}}
								</form.Subscribe>

								<form.Field name="avatarId">
									{(field) => (
										<div className="space-y-3">
											<p className="font-display text-base sm:text-lg font-bold text-text-strong">
												1. Pilih Robot Bibo Kesukaanmu
											</p>
											<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
												{AVATAR_OPTIONS.map((opt) => {
													const selected = field.state.value === opt.id;
													return (
														<button
															key={opt.id}
															type="button"
															aria-pressed={selected}
															onClick={() => {
																playSoundEffect("tap");
																field.handleChange(opt.id);
															}}
															className={cn(
																"rk-sheet rk-card-interactive flex flex-col items-center gap-1.5 p-3",
																selected && "ring-2 ring-[var(--rk-sky)]",
															)}
														>
															<BiboMascot
																avatarId={opt.id}
																mood={selected ? "cheering" : "happy"}
																size={54}
																animate={false}
															/>
															<span className="text-xs font-bold text-text-strong">
																{opt.name}
															</span>
														</button>
													);
												})}
											</div>
										</div>
									)}
								</form.Field>

								<div className="grid gap-5 sm:grid-cols-2">
									<form.Field
										name="nickname"
										validators={{
											onChange: ({ value }) => {
												const trimmed = value.trim();
												if (trimmed.length === 0) {
													return "Tulis nama panggilan anak terlebih dahulu.";
												}
												if (trimmed.length < 2) {
													return "Minimal 2 huruf.";
												}
												if (trimmed.length > 50) {
													return "Maksimal 50 huruf.";
												}
												return undefined;
											},
										}}
									>
										{(field) => {
											const err =
												field.state.meta.isTouched &&
												field.state.meta.errors.length > 0
													? String(field.state.meta.errors[0])
													: undefined;
											return (
												<Field>
													<FieldLabel
														htmlFor="student-nickname"
														className="font-display text-base"
													>
														2. Nama Panggilan Anak
													</FieldLabel>
													<Input
														id="student-nickname"
														type="text"
														autoComplete="off"
														data-protonpass-ignore="true"
														data-lpignore="true"
														data-1p-ignore
														aria-invalid={Boolean(err)}
														value={field.state.value}
														onBlur={field.handleBlur}
														onChange={(e) => field.handleChange(e.target.value)}
														placeholder="Contoh: Aisyah atau Bima"
														maxLength={50}
														className="min-h-12 text-base"
													/>
													{err && <FieldError>{err}</FieldError>}
												</Field>
											);
										}}
									</form.Field>

									<form.Field
										name="classCode"
										validators={{
											onChange: ({ value }) => {
												const trimmed = value.trim();
												if (trimmed.length > 0 && trimmed.length < 4) {
													return "Kode kelas biasanya 4-6 karakter (atau kosongkan saja).";
												}
												return undefined;
											},
										}}
									>
										{(field) => {
											const err =
												field.state.meta.isTouched &&
												field.state.meta.errors.length > 0
													? String(field.state.meta.errors[0])
													: undefined;
											return (
												<Field>
													<FieldLabel
														htmlFor="student-class-code"
														className="font-display text-base"
													>
														Kode Kelas{" "}
														<span className="font-sans text-xs font-medium text-text-muted">
															(Opsional)
														</span>
													</FieldLabel>
													<Input
														id="student-class-code"
														type="text"
														autoComplete="off"
														data-protonpass-ignore="true"
														data-lpignore="true"
														data-1p-ignore
														aria-invalid={Boolean(err)}
														value={field.state.value}
														onBlur={field.handleBlur}
														onChange={(e) =>
															field.handleChange(e.target.value.toUpperCase())
														}
														placeholder="Contoh: SDN01A"
														maxLength={10}
														className="min-h-12 font-mono text-base uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
													/>
													<FieldHint>
														Kosongkan jika belajar mandiri, atau isi kode kelas
														SD jika diberikan.
													</FieldHint>
													{err && <FieldError>{err}</FieldError>}
												</Field>
											);
										}}
									</form.Field>
								</div>

								<form.Subscribe selector={(s) => s.values.classCode.trim()}>
									{(codeVal) =>
										codeVal.length > 0 ? (
											<form.Field name="joinPin">
												{(field) => (
													<div className="rk-tray p-4">
														<Field>
															<FieldLabel htmlFor="student-join-pin">
																PIN Gabung Kelas (Isi jika diberikan PIN kelas)
															</FieldLabel>
															<Input
																id="student-join-pin"
																type="text"
																autoComplete="off"
																data-protonpass-ignore="true"
																value={field.state.value}
																onChange={(e) =>
																	field.handleChange(
																		e.target.value
																			.toUpperCase()
																			.replace(/[^A-Z0-9]/g, ""),
																	)
																}
																placeholder="Contoh: 7B4K (opsional)"
																maxLength={8}
																className="min-h-11 w-full sm:w-72 font-mono uppercase tracking-widest"
															/>
														</Field>
													</div>
												)}
											</form.Field>
										) : null
									}
								</form.Subscribe>

								<form.Field name="grade">
									{(field) => (
										<div className="space-y-3">
											<p className="font-display text-base sm:text-lg font-bold text-text-strong">
												3. Pilih Kelas Anak Sekarang
											</p>
											<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
												{GRADES.map((g) => {
													const phase = gradeToPhase(g);
													const meta = PHASE_META[phase];
													const selected = field.state.value === g;
													return (
														<button
															key={g}
															type="button"
															aria-pressed={selected}
															onClick={() => {
																playSoundEffect("tap");
																field.handleChange(g);
															}}
															className={cn(
																"flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl p-3 transition-all",
																selected
																	? "rk-btn rk-btn-sky flex-col"
																	: "rk-sheet rk-card-interactive text-text-strong",
															)}
														>
															<span className="font-display text-lg font-bold">
																Kelas {g}
															</span>
															<span
																className={cn(
																	"rk-badge text-[11px]",
																	selected
																		? "bg-white/20 text-current shadow-none"
																		: meta.badgeClass,
																)}
															>
																{meta.label}
															</span>
														</button>
													);
												})}
											</div>
										</div>
									)}
								</form.Field>

								{submitError && <Alert tone="danger">{submitError}</Alert>}

								<div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-line-hair pt-4">
									<p className="text-xs sm:text-sm font-medium text-text-muted">
										Progres bintang otomatis tersimpan agar bisa dilanjutkan
										kapan saja.
									</p>
									<form.Subscribe
										selector={(state) => [state.canSubmit, state.isSubmitting]}
									>
										{([canSubmit, isSubmitting]) => (
											<Button
												type="submit"
												variant="primary"
												size="play"
												disabled={
													!canSubmit || isSubmitting || !status?.dbConfigured
												}
												className="w-full sm:w-auto px-8 text-base"
											>
												<Bot className="h-5 w-5" aria-hidden="true" />
												<span>
													{isSubmitting
														? "Menyiapkan Petualangan..."
														: "Mulai Petualangan"}
												</span>
											</Button>
										)}
									</form.Subscribe>
								</div>
							</form>
						)}

						{effectiveTab === "family" && (
							<div className="mx-auto max-w-lg py-2 space-y-4">
								<Alert
									tone="warning"
									title="Muat Profil Anak dengan Kode Keluarga"
									icon={
										<KeyRound
											className="mt-0.5 h-4 w-4 shrink-0"
											aria-hidden="true"
										/>
									}
								>
									Cocok saat anak belajar di HP atau tablet lain tanpa mengetik
									email orang tua. Kode Keluarga tersedia di menu{" "}
									<strong>Akun & Kode Keluarga</strong>.
								</Alert>

								<form
									onSubmit={async (e) => {
										e.preventDefault();
										if (!familyCodeInput.trim() || familyCodeLoading) return;
										setFamilyCodeMsg(null);
										setFamilyCodeLoading(true);
										try {
											const res = await redeemFamilyCode({
												data: { familyCode: familyCodeInput },
											});
											if (!res.ok) {
												setFamilyCodeMsg({ ok: false, text: res.error });
												return;
											}
											playSoundEffect("win");
											for (const child of res.children) {
												setActiveStudentProfile(child);
											}
											setSavedProfiles(getSavedStudentProfiles());
											setActiveToken(getActiveStudentToken());
											setFamilyCodeInput("");
											setFamilyCodeMsg({
												ok: true,
												text: `Berhasil memuat ${res.children.length} profil anak dari keluarga ${res.parentName}. Ketuk profil anak di atas untuk bermain.`,
											});
										} catch {
											setFamilyCodeMsg({
												ok: false,
												text: "Koneksi terputus saat memeriksa Kode Keluarga. Coba lagi sebentar.",
											});
										} finally {
											setFamilyCodeLoading(false);
										}
									}}
									className="space-y-3"
								>
									<Field>
										<FieldLabel htmlFor="home-family-code">
											Kode Keluarga
										</FieldLabel>
										<Input
											id="home-family-code"
											type="text"
											maxLength={14}
											autoComplete="off"
											data-protonpass-ignore="true"
											value={familyCodeInput}
											onChange={(e) =>
												setFamilyCodeInput(
													e.target.value
														.toUpperCase()
														.replace(/[^A-Z0-9]/g, ""),
												)
											}
											placeholder="Contoh: KLG7M4P2K9A"
											className="min-h-12 font-mono text-base uppercase tracking-wider"
										/>
									</Field>

									{familyCodeMsg && (
										<Alert tone={familyCodeMsg.ok ? "success" : "danger"}>
											{familyCodeMsg.text}
										</Alert>
									)}

									<Button
										type="submit"
										variant="amber"
										size="play"
										disabled={familyCodeLoading || !familyCodeInput.trim()}
										className="w-full"
									>
										<KeyRound className="h-4 w-4" aria-hidden="true" />
										<span>
											{familyCodeLoading
												? "Memeriksa Kode..."
												: "Muat Profil Anak"}
										</span>
									</Button>
								</form>
							</div>
						)}
					</CardContent>
				</Card>
			</section>
		</main>
	);
}
