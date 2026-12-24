import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	BookOpenCheck,
	Check,
	Copy,
	Crown,
	KeyRound,
	LogOut,
	Palette,
	Plus,
	ShieldCheck,
	Timer,
	Trash2,
	UserCheck,
	UserPlus,
	Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { ThemeSwitch } from "#/components/ThemeSwitch";
import { Alert, QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { PromptDialog } from "#/components/ui/dialog";
import { Field, FieldLabel, Input } from "#/components/ui/input";
import { PasswordInput } from "#/components/ui/password-input";
import { SegmentedControl } from "#/components/ui/segmented";
import { playSoundEffect } from "#/lib/audio";
import { currentAccountQueryOptions } from "#/lib/query-options";
import {
	getSavedStudentProfiles,
	type LocalStudentProfile,
	setActiveStudentProfile,
} from "#/lib/student-session";
import { PHASE_META } from "#/lib/types";
import {
	claimLocalStudentsFn,
	createSchoolClassFn,
	loginAccountFn,
	logoutAccountFn,
	registerAccountFn,
	toggleSchoolClassFn,
	unlinkChildProfileFn,
	updateSchoolClassJoinPolicyFn,
} from "#/server/saas-functions";

function formatDateId(iso: string | null): string {
	if (!iso) return "-";
	return new Date(iso).toLocaleDateString("id-ID", {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

export default function AccountPage() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const accountQuery = useQuery(currentAccountQueryOptions());
	const data = accountQuery.data;

	const logoutAccount = useServerFn(logoutAccountFn);
	const claimLocal = useServerFn(claimLocalStudentsFn);
	const unlinkChild = useServerFn(unlinkChildProfileFn);
	const createSchoolClass = useServerFn(createSchoolClassFn);
	const toggleSchoolClass = useServerFn(toggleSchoolClassFn);
	const updateJoinPolicy = useServerFn(updateSchoolClassJoinPolicyFn);

	const [localProfiles, setLocalProfiles] = useState<LocalStudentProfile[]>([]);
	const [copiedKey, setCopiedKey] = useState<string | null>(null);
	const [newClassCode, setNewClassCode] = useState("");
	const [newClassName, setNewClassName] = useState("");
	const [classError, setClassError] = useState<string | null>(null);
	const [claimMessage, setClaimMessage] = useState<string | null>(null);
	const [pinTarget, setPinTarget] = useState<{
		id: string;
		classCode: string;
		allowSelfJoin: boolean;
		joinPin: string | null;
	} | null>(null);

	useEffect(() => {
		setLocalProfiles(getSavedStudentProfiles());
	}, []);

	const refreshAll = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["current-account"] }),
			queryClient.invalidateQueries({ queryKey: ["teacher-session"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
			queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
			queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
			queryClient.invalidateQueries({ queryKey: ["pricing-catalog"] }),
		]);
	};

	const logoutMutation = useMutation({
		mutationFn: () => logoutAccount(),
		onSuccess: async () => {
			await refreshAll();
		},
	});

	const claimMutation = useMutation({
		mutationFn: async (tokens: string[]) => claimLocal({ data: { tokens } }),
		onSuccess: async (res) => {
			if (!res.ok) {
				setClaimMessage(res.error);
				return;
			}
			setClaimMessage(
				res.linkedCount > 0
					? `Berhasil menautkan ${res.linkedCount} profil anak dari perangkat ini.`
					: "Semua profil di perangkat ini sudah tertaut.",
			);
			await refreshAll();
		},
	});

	const unlinkMutation = useMutation({
		mutationFn: async (studentId: string) =>
			unlinkChild({ data: { studentId } }),
		onSuccess: async () => {
			await refreshAll();
		},
	});

	const createClassMutation = useMutation({
		mutationFn: async () =>
			createSchoolClass({
				data: { classCode: newClassCode, className: newClassName },
			}),
		onSuccess: async (res) => {
			if (!res.ok) {
				setClassError(res.error);
				return;
			}
			setNewClassCode("");
			setNewClassName("");
			setClassError(null);
			await refreshAll();
		},
		onError: (err) => {
			setClassError(
				err instanceof Error ? err.message : "Gagal membuat kode kelas.",
			);
		},
	});

	const toggleClassMutation = useMutation({
		mutationFn: async (input: { id: string; isActive: boolean }) =>
			toggleSchoolClass({ data: input }),
		onSuccess: async () => {
			await refreshAll();
		},
	});

	const joinPolicyMutation = useMutation({
		mutationFn: async (input: {
			id: string;
			allowSelfJoin: boolean;
			joinPin: string;
		}) => updateJoinPolicy({ data: input }),
		onSuccess: async () => {
			setPinTarget(null);
			await refreshAll();
		},
		onError: (err) => {
			setClassError(
				err instanceof Error
					? err.message
					: "Gagal memperbarui aturan gabung kelas.",
			);
		},
	});

	const copyText = async (key: string, text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setCopiedKey(key);
			setTimeout(() => setCopiedKey(null), 2000);
		} catch {
			// ignore clipboard error
		}
	};

	if (accountQuery.isError) {
		return (
			<QueryErrorPanel
				title="Gagal memuat informasi akun"
				onRetry={() => void accountQuery.refetch()}
				retrying={accountQuery.isFetching}
			/>
		);
	}

	if (accountQuery.isLoading || !data) {
		return (
			<main className="mx-auto max-w-4xl px-4 py-12 text-center">
				<BiboMascot mood="thinking" size={84} className="mx-auto" />
				<p className="mt-3 font-display text-lg font-bold text-text-muted">
					Memuat informasi akun RoboKoding...
				</p>
			</main>
		);
	}

	if (!data.dbConfigured) {
		return (
			<main className="mx-auto max-w-4xl px-4 py-8">
				<DiagnosticBanner kind="missing-db" />
			</main>
		);
	}

	if (!data.authenticated || !data.account || !data.subscription) {
		return (
			<AuthFormsView
				localStudentTokens={localProfiles.map((p) => p.token)}
				onAuthenticated={refreshAll}
			/>
		);
	}

	const { account, subscription, linkedChildren, schoolClasses } = data;
	const linkedTokens = new Set(linkedChildren.map((c) => c.token));
	const unlinkedLocalProfiles = localProfiles.filter(
		(p) => !linkedTokens.has(p.token),
	);

	return (
		<main className="mx-auto max-w-5xl px-4 py-6 sm:py-8 space-y-6">
			<Card className="p-5 sm:p-6">
				<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
					<div className="space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
								{account.fullName}
							</h1>
							<Badge variant="info">
								{account.role === "super_admin"
									? "Super Admin"
									: "Akun Orang Tua / Murid"}
							</Badge>
							<Badge variant={subscription.isPro ? "warning" : "default"}>
								{subscription.isPro && (
									<Crown className="h-3.5 w-3.5" aria-hidden="true" />
								)}
								<span>{subscription.planName}</span>
							</Badge>
						</div>
						<p className="text-sm font-medium text-text-muted">
							{account.email}
							{account.organizationName ? ` · ${account.organizationName}` : ""}
							{subscription.expiresAt
								? ` · Aktif s/d ${formatDateId(subscription.expiresAt)} (${subscription.daysLeft} hari lagi)`
								: ""}
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						{account.role === "super_admin" && (
							<Link
								to="/admin"
								className={buttonVariants({ variant: "violet", size: "sm" })}
							>
								<ShieldCheck className="h-4 w-4" aria-hidden="true" />
								<span>Panel Super Admin</span>
							</Link>
						)}
						{account.role !== "super_admin" && (
							<Link
								to="/berlangganan"
								className={buttonVariants({ variant: "amber", size: "sm" })}
							>
								<Crown className="h-4 w-4" aria-hidden="true" />
								<span>
									{subscription.isPro
										? "Perpanjang Paket"
										: "Aktifkan Murid Pro"}
								</span>
							</Link>
						)}
						<Button
							variant="default"
							size="sm"
							disabled={logoutMutation.isPending}
							onClick={() => logoutMutation.mutate()}
							className="text-[var(--rk-danger-text)]"
						>
							<LogOut className="h-4 w-4" aria-hidden="true" />
							<span>Keluar</span>
						</Button>
					</div>
				</div>
			</Card>

			{account.role !== "super_admin" && (
				<div className="grid gap-6 lg:grid-cols-12">
					<Card className="lg:col-span-5 p-5 sm:p-6 space-y-4">
						<div className="flex items-center gap-2.5">
							<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--rk-success-surface)] text-[var(--rk-success-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-success-line)]">
								<KeyRound className="h-5 w-5" aria-hidden="true" />
							</div>
							<div>
								<h2 className="font-display text-lg font-bold text-text-strong">
									Kode Keluarga Lintas Perangkat
								</h2>
								<p className="text-xs font-medium text-text-muted">
									Anak bisa masuk di tablet/komputer lain tanpa ketik email.
								</p>
							</div>
						</div>

						<div className="rk-well flex items-center justify-between px-4 py-3">
							<span className="font-mono text-2xl font-bold tracking-widest text-text-strong tabular-nums">
								{account.familyCode ?? "-"}
							</span>
							{account.familyCode && (
								<Button
									size="xs"
									variant="default"
									onClick={() =>
										void copyText("family", account.familyCode ?? "")
									}
								>
									{copiedKey === "family" ? (
										<>
											<Check
												className="h-3.5 w-3.5 text-[var(--rk-success-text)]"
												aria-hidden="true"
											/>
											<span>Tersalin</span>
										</>
									) : (
										<>
											<Copy className="h-3.5 w-3.5" aria-hidden="true" />
											<span>Salin</span>
										</>
									)}
								</Button>
							)}
						</div>
						<p className="text-xs font-medium leading-relaxed text-text-muted">
							Di perangkat baru, buka halaman awal RoboKoding lalu masukkan{" "}
							<strong className="font-bold text-text-strong">
								Kode Keluarga
							</strong>{" "}
							di atas untuk langsung memuat profil anak.
						</p>
					</Card>

					<Card className="lg:col-span-7 p-5 sm:p-6 space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div className="flex items-center gap-2">
								<Users
									className="h-5 w-5 text-[var(--rk-info-text)]"
									aria-hidden="true"
								/>
								<h2 className="font-display text-lg font-bold text-text-strong tabular-nums">
									Profil Anak Tertaut ({linkedChildren.length}/
									{subscription.maxStudents})
								</h2>
							</div>
							<Link
								to="/"
								className={buttonVariants({ variant: "sky", size: "xs" })}
							>
								<Plus className="h-3.5 w-3.5" aria-hidden="true" />
								<span>Tambah Profil Anak</span>
							</Link>
						</div>

						{linkedChildren.length === 0 ? (
							<div className="rk-well p-6 text-center text-sm font-medium text-text-muted">
								Belum ada profil anak yang tertaut ke akun ini.
							</div>
						) : (
							<div className="space-y-2.5">
								{linkedChildren.map((child) => (
									<div
										key={child.id}
										className="rk-well flex flex-wrap items-center justify-between gap-3 p-3.5"
									>
										<div className="flex items-center gap-3">
											<BiboMascot
												avatarId={child.avatarId}
												mood="happy"
												size={44}
												animate={false}
											/>
											<div>
												<p className="font-display text-base font-bold text-text-strong">
													{child.nickname}
												</p>
												<p className="text-xs font-medium text-text-muted">
													Kelas {child.grade} · {PHASE_META[child.phase].label}
													{child.classCode ? ` · ${child.classCode}` : ""}
												</p>
											</div>
										</div>
										<div className="flex items-center gap-2">
											<Button
												size="xs"
												variant="primary"
												onClick={async () => {
													playSoundEffect("tap");
													setActiveStudentProfile(child);
													window.dispatchEvent(
														new Event("robokoding:profile-changed"),
													);
													await navigate({ to: "/petualangan" });
												}}
											>
												Mainkan
											</Button>
											<Button
												variant="ghost"
												size="iconSm"
												onClick={() => unlinkMutation.mutate(child.id)}
												aria-label={`Lepas tautan profil ${child.nickname}`}
												title="Lepas tautan profil anak"
												className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
											>
												<Trash2 className="h-4 w-4" aria-hidden="true" />
											</Button>
										</div>
									</div>
								))}
							</div>
						)}

						{unlinkedLocalProfiles.length > 0 &&
							linkedChildren.length < subscription.maxStudents && (
								<Alert tone="warning" title="Profil Perangkat Belum Tertaut">
									<div className="space-y-2.5">
										<p>
											Ada {unlinkedLocalProfiles.length} profil anak di
											perangkat ini (
											{unlinkedLocalProfiles.map((p) => p.nickname).join(", ")})
											yang belum ditautkan ke akun Orang Tua.
										</p>
										<Button
											size="xs"
											variant="amber"
											disabled={claimMutation.isPending}
											onClick={() =>
												claimMutation.mutate(
													unlinkedLocalProfiles.map((p) => p.token),
												)
											}
										>
											<UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
											<span>Tautkan Profil di Perangkat Ini Sekarang</span>
										</Button>
									</div>
								</Alert>
							)}

						{claimMessage && <Alert tone="success">{claimMessage}</Alert>}
					</Card>
				</div>
			)}

			{account.role === "super_admin" && (
				<Card className="p-5 sm:p-6 space-y-5">
					<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
						<div>
							<h2 className="font-display text-xl font-bold text-text-strong">
								Manajemen Kode Kelas SD Internal
							</h2>
							<p className="text-sm font-medium text-text-muted">
								Bagikan Kode Kelas di bawah ke murid SD internal agar progres,
								nilai ujian praktik, dan akses penuh langsung aktif.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<Link
								to="/murid"
								className={buttonVariants({ variant: "sky", size: "sm" })}
							>
								<Users className="h-4 w-4" aria-hidden="true" />
								<span>Murid & Nilai</span>
							</Link>
							<Link
								to="/kurikulum"
								className={buttonVariants({ variant: "default", size: "sm" })}
							>
								<BookOpenCheck className="h-4 w-4" aria-hidden="true" />
								<span>Kurikulum & Soal</span>
							</Link>
							<Link
								to="/ujian"
								className={buttonVariants({ variant: "primary", size: "sm" })}
							>
								<Timer className="h-4 w-4" aria-hidden="true" />
								<span>Stasiun Ujian</span>
							</Link>
						</div>
					</div>

					<div className="rk-well p-4">
						<div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-text-strong">
							<span>Kuota Kursi Siswa Aktif</span>
							<span className="tabular-nums">
								{data.totalManagedStudents} /{" "}
								{account.role === "super_admin"
									? "Tak Terbatas"
									: subscription.maxStudents}{" "}
								siswa
							</span>
						</div>
						{!subscription.isPro && (
							<p className="mt-1 text-xs font-medium text-text-muted">
								Hubungi Admin RoboKoding apabila membutuhkan tambahan kuota
								kursi siswa atau modul kustom kelas.
							</p>
						)}
					</div>

					<div className="grid gap-3 sm:grid-cols-2">
						{schoolClasses.map((cls) => (
							<Card key={cls.id} elevation="flat" className="p-4 space-y-3">
								<div className="flex items-start justify-between gap-2">
									<div>
										<div className="flex flex-wrap items-center gap-1.5">
											<span className="font-mono text-lg font-bold text-text-strong">
												{cls.classCode}
											</span>
											<Badge variant={cls.isActive ? "success" : "default"}>
												{cls.isActive ? "Aktif" : "Nonaktif"}
											</Badge>
											<Badge
												variant={cls.allowSelfJoin ? "warning" : "default"}
											>
												{cls.allowSelfJoin
													? cls.joinPin
														? `Gabung Terbuka (PIN: ${cls.joinPin})`
														: "Gabung Terbuka"
													: "Pendaftaran Ditutup"}
											</Badge>
										</div>
										<p className="mt-1 text-xs font-medium text-text-muted tabular-nums">
											{cls.className} · {cls.studentCount} siswa terdaftar
										</p>
									</div>
									<div className="flex items-center gap-1.5">
										<Button
											size="iconSm"
											variant="default"
											onClick={() => void copyText(cls.id, cls.classCode)}
											aria-label={`Salin Kode Kelas ${cls.classCode}`}
											title="Salin Kode Kelas"
										>
											{copiedKey === cls.id ? (
												<Check
													className="h-3.5 w-3.5 text-[var(--rk-success-text)]"
													aria-hidden="true"
												/>
											) : (
												<Copy className="h-3.5 w-3.5" aria-hidden="true" />
											)}
										</Button>
										<Button
											size="xs"
											variant="default"
											onClick={() =>
												toggleClassMutation.mutate({
													id: cls.id,
													isActive: !cls.isActive,
												})
											}
										>
											{cls.isActive ? "Matikan" : "Aktifkan"}
										</Button>
									</div>
								</div>

								<div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-hair pt-2.5">
									<Button
										size="xs"
										variant="link"
										disabled={joinPolicyMutation.isPending}
										onClick={() =>
											joinPolicyMutation.mutate({
												id: cls.id,
												allowSelfJoin: !cls.allowSelfJoin,
												joinPin: cls.joinPin ?? "",
											})
										}
									>
										{cls.allowSelfJoin
											? "Tutup Pendaftaran Mandiri"
											: "Buka Pendaftaran Mandiri"}
									</Button>
									<Button
										size="xs"
										variant="ghost"
										disabled={joinPolicyMutation.isPending}
										onClick={() =>
											setPinTarget({
												id: cls.id,
												classCode: cls.classCode,
												allowSelfJoin: cls.allowSelfJoin,
												joinPin: cls.joinPin,
											})
										}
									>
										{cls.joinPin ? "Ubah PIN Kelas" : "Pasang PIN Kelas"}
									</Button>
								</div>
							</Card>
						))}
					</div>

					<form
						onSubmit={(e) => {
							e.preventDefault();
							setClassError(null);
							createClassMutation.mutate();
						}}
						className="grid gap-2.5 sm:grid-cols-12 items-end pt-2"
					>
						<Field className="sm:col-span-3">
							<FieldLabel htmlFor="new-class-code">Kode Kelas Baru</FieldLabel>
							<Input
								id="new-class-code"
								type="text"
								required
								maxLength={10}
								autoComplete="off"
								data-protonpass-ignore="true"
								value={newClassCode}
								onChange={(e) =>
									setNewClassCode(
										e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
									)
								}
								placeholder="cth: SDN01KLS3"
								className="font-mono uppercase"
							/>
						</Field>
						<Field className="sm:col-span-6">
							<FieldLabel htmlFor="new-class-name">Nama Kelas</FieldLabel>
							<Input
								id="new-class-name"
								type="text"
								required
								maxLength={60}
								autoComplete="off"
								data-protonpass-ignore="true"
								value={newClassName}
								onChange={(e) => setNewClassName(e.target.value)}
								placeholder="cth: Kelas 3A SD Nusantara"
							/>
						</Field>
						<div className="sm:col-span-3">
							<Button
								type="submit"
								variant="sky"
								disabled={createClassMutation.isPending}
								className="w-full"
							>
								<Plus className="h-4 w-4" aria-hidden="true" />
								<span>Buat Kode Kelas</span>
							</Button>
						</div>
					</form>
					{classError && <Alert tone="danger">{classError}</Alert>}
				</Card>
			)}

			<Card className="p-5 sm:p-6 space-y-4">
				<div className="flex items-center gap-2.5">
					<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--rk-info-surface)] text-[var(--rk-info-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-info-line)]">
						<Palette className="h-5 w-5" aria-hidden="true" />
					</div>
					<div>
						<h2 className="font-display text-lg font-bold text-text-strong">
							Pengaturan Tema Tampilan
						</h2>
						<p className="text-xs font-medium text-text-muted">
							Pilih suasana warna favoritmu, langsung diterapkan ke seluruh
							halaman.
						</p>
					</div>
				</div>
				<ThemeSwitch variant="card" />
			</Card>

			<PromptDialog
				open={pinTarget !== null}
				onClose={() => setPinTarget(null)}
				onSubmit={(nextPin) => {
					if (!pinTarget) return;
					joinPolicyMutation.mutate({
						id: pinTarget.id,
						allowSelfJoin: pinTarget.allowSelfJoin,
						joinPin: nextPin.trim(),
					});
				}}
				title={
					pinTarget
						? `Atur PIN Gabung Kelas ${pinTarget.classCode}`
						: "Atur PIN Kelas"
				}
				description="Batasi siswa baru yang masuk ke kelas menggunakan PIN pendek."
				label="PIN Gabung Kelas (4–8 huruf/angka)"
				hint="Kosongkan bila siswa boleh bergabung tanpa PIN."
				placeholder="cth: 1234 atau KLS3"
				initialValue={pinTarget?.joinPin ?? ""}
				maxLength={8}
				confirmLabel="Simpan PIN"
				pending={joinPolicyMutation.isPending}
			/>
		</main>
	);
}

export function AuthFormsView({
	localStudentTokens,
	defaultMode = "login",
	compactHeading = false,
	embedded = false,
	onAuthenticated,
}: {
	localStudentTokens: string[];
	defaultMode?: "login" | "register";
	compactHeading?: boolean;
	embedded?: boolean;
	onAuthenticated: (account?: {
		role: "parent" | "teacher" | "super_admin";
	}) => Promise<void> | void;
}) {
	const registerAccount = useServerFn(registerAccountFn);
	const loginAccount = useServerFn(loginAccountFn);

	const [mode, setMode] = useState<"register" | "login">(defaultMode);
	const [fullName, setFullName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [whatsapp, setWhatsapp] = useState("");
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const registerMutation = useMutation({
		mutationFn: () =>
			registerAccount({
				data: {
					fullName,
					email,
					password,
					whatsapp,
					claimStudentTokens: localStudentTokens,
				},
			}),
		onSuccess: async (res) => {
			if (!res.ok) {
				setErrorMsg(res.error);
				return;
			}
			playSoundEffect("win");
			await onAuthenticated(res.account);
		},
		onError: (err) => {
			setErrorMsg(
				err instanceof Error ? err.message : "Gagal mendaftarkan akun.",
			);
		},
	});

	const loginMutation = useMutation({
		mutationFn: () =>
			loginAccount({
				data: {
					email,
					password,
					claimStudentTokens: localStudentTokens,
				},
			}),
		onSuccess: async (res) => {
			if (!res.ok) {
				setErrorMsg(res.error);
				return;
			}
			playSoundEffect("tap");
			await onAuthenticated(res.account);
		},
		onError: (err) => {
			setErrorMsg(err instanceof Error ? err.message : "Gagal masuk ke akun.");
		},
	});

	const formBody = (
		<>
			{!compactHeading && (
				<div className="text-center space-y-1.5">
					<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
						Masuk / Daftar Akun Orang Tua & Murid
					</h1>
					<p className="text-sm font-medium text-text-muted">
						Simpan progres bintang, kelola profil anak, dan aktifkan langganan
						Murid Pro di satu tempat.
					</p>
				</div>
			)}

			<SegmentedControl
				ariaLabel="Pilih masuk atau daftar akun"
				fullWidth
				value={mode}
				onChange={(next) => {
					setMode(next);
					setErrorMsg(null);
				}}
				options={[
					{ value: "login", label: "Masuk Akun" },
					{ value: "register", label: "Daftar Akun Baru" },
				]}
			/>

			<form
				onSubmit={(e) => {
					e.preventDefault();
					setErrorMsg(null);
					if (mode === "register") {
						registerMutation.mutate();
					} else {
						loginMutation.mutate();
					}
				}}
				className="space-y-3.5"
			>
				{mode === "register" && (
					<Field>
						<FieldLabel htmlFor="acct-fullname">
							Nama Orang Tua / Murid
						</FieldLabel>
						<Input
							id="acct-fullname"
							type="text"
							required
							minLength={2}
							maxLength={60}
							value={fullName}
							onChange={(e) => setFullName(e.target.value)}
							placeholder="Contoh: Budi Santoso"
						/>
					</Field>
				)}

				<Field>
					<FieldLabel htmlFor="acct-email">Alamat Email</FieldLabel>
					<Input
						id="acct-email"
						type="email"
						required
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						placeholder="nama@email.com"
					/>
				</Field>

				<Field>
					<FieldLabel htmlFor="acct-password">Kata Sandi</FieldLabel>
					<PasswordInput
						id="acct-password"
						required
						minLength={mode === "register" ? 6 : 1}
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						placeholder={
							mode === "register" ? "Minimal 6 karakter" : "Masukkan kata sandi"
						}
					/>
				</Field>

				{mode === "register" && (
					<Field>
						<FieldLabel htmlFor="acct-wa">
							Nomor WhatsApp (Untuk Info Aktivasi Langganan)
						</FieldLabel>
						<Input
							id="acct-wa"
							type="tel"
							value={whatsapp}
							onChange={(e) => setWhatsapp(e.target.value)}
							placeholder="0812xxxxxxxx"
						/>
					</Field>
				)}

				{mode === "register" && localStudentTokens.length > 0 && (
					<Alert tone="success">
						Progres anak yang sudah dicoba di perangkat ini otomatis ditautkan
						ke akunmu sehingga bintang tidak hilang.
					</Alert>
				)}

				{errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

				<Button
					type="submit"
					variant="sky"
					size="lg"
					disabled={registerMutation.isPending || loginMutation.isPending}
					className="w-full"
				>
					<UserPlus className="h-5 w-5" aria-hidden="true" />
					<span>
						{mode === "register"
							? registerMutation.isPending
								? "Mendaftarkan Akun..."
								: "Buat Akun Sekarang"
							: loginMutation.isPending
								? "Memeriksa Akun..."
								: "Masuk ke Akun"}
					</span>
				</Button>
			</form>
		</>
	);

	if (embedded) {
		return <div className="space-y-5">{formBody}</div>;
	}

	return (
		<div className="mx-auto max-w-xl px-4 py-6 sm:py-8">
			<Card elevation="lifted" className="p-6 sm:p-8 space-y-5">
				{formBody}
			</Card>
		</div>
	);
}
