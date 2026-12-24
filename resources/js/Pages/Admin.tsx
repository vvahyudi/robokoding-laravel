import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchObject } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	Check,
	CheckCircle2,
	Clock,
	CreditCard,
	FileText,
	KeyRound,
	Layers,
	Lock,
	Palette,
	QrCode,
	RefreshCw,
	Save,
	Search,
	ShieldCheck,
	SlidersHorizontal,
	Unlock,
	Upload,
	Users,
	Volume2,
	VolumeX,
	Wallet,
	XCircle,
} from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { PdfLayoutSettingsModal } from "#/components/guru/PdfLayoutSettingsModal";
import { ThemeSwitch } from "#/components/ThemeSwitch";
import { Alert, QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import {
	Field,
	FieldHint,
	FieldLabel,
	Input,
	Textarea,
} from "#/components/ui/input";
import { PasswordInput } from "#/components/ui/password-input";
import { SegmentedControl } from "#/components/ui/segmented";
import { Switch } from "#/components/ui/switch";
import { getSoundEnabled, playSoundEffect, setSoundEnabled } from "#/lib/audio";
import {
	getStoredPdfReportConfig,
	type PdfReportConfig,
	saveStoredPdfReportConfig,
} from "#/lib/pdf-report";
import {
	pdfReportConfigQueryOptions,
	superAdminQueryOptions,
	teacherSessionQueryOptions,
} from "#/lib/query-options";
import { PHASE_META } from "#/lib/types";
import { loginTeacherFn } from "#/server/functions";
import {
	loginAccountFn,
	rejectPaymentOrderFn,
	updateModuleAccessFn,
	updatePaymentSettingsFn,
	updateSubscriptionPlanFn,
	verifyPaymentOrderFn,
} from "#/server/saas-functions";

export type AdminTab = "orders" | "plans" | "accounts" | "settings";

function formatRupiah(amount: number): string {
	return `Rp ${amount.toLocaleString("id-ID")}`;
}

function formatShortDate(iso: string): string {
	try {
		return new Date(iso).toLocaleDateString("id-ID", {
			day: "2-digit",
			month: "short",
			year: "numeric",
		});
	} catch {
		return "-";
	}
}

function formatDateTime(iso: string): string {
	try {
		return new Date(iso).toLocaleString("id-ID", {
			day: "2-digit",
			month: "short",
			hour: "2-digit",
			minute: "2-digit",
		});
	} catch {
		return "-";
	}
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
		reader.onload = () => {
			const img = new Image();
			img.onerror = () => reject(new Error("Format gambar tidak didukung."));
			img.onload = () => {
				const maxDim = 900;
				let { width, height } = img;
				if (width > maxDim || height > maxDim) {
					const ratio = Math.min(maxDim / width, maxDim / height);
					width = Math.round(width * ratio);
					height = Math.round(height * ratio);
				}
				const canvas = document.createElement("canvas");
				canvas.width = width;
				canvas.height = height;
				const ctx = canvas.getContext("2d");
				if (!ctx) {
					resolve(String(reader.result));
					return;
				}
				ctx.fillStyle = "#FFFFFF";
				ctx.fillRect(0, 0, width, height);
				ctx.drawImage(img, 0, 0, width, height);
				resolve(canvas.toDataURL("image/jpeg", 0.86));
			};
			img.src = String(reader.result);
		};
		reader.readAsDataURL(file);
	});
}

type OrderFilter =
	| "all"
	| "waiting_verification"
	| "paid"
	| "pending"
	| "closed";
type AccountFilter = "all" | "pro" | "free";

const SECTION_META: Record<AdminTab, { title: string; subtitle: string }> = {
	orders: {
		title: "Transaksi & Tagihan",
		subtitle:
			"Pantau pemasukan langganan dan verifikasi pembayaran QRIS murid.",
	},
	plans: {
		title: "Paket & Akses Modul",
		subtitle:
			"Atur harga paket Murid Pro serta akses modul Gratis atau Pro tiap kelas.",
	},
	accounts: {
		title: "Pelanggan Terdaftar",
		subtitle:
			"Daftar akun Orang Tua dan Murid beserta status langganan aktifnya.",
	},
	settings: {
		title: "Pengaturan",
		subtitle:
			"Atur tema tampilan, efek suara, kop PDF, dan konfigurasi pembayaran QRIS.",
	},
};

export default function SuperAdminPage({
	initialTab,
}: {
	initialTab?: AdminTab;
}) {
	const search = useSearchObject();
	const rawTab = search.tab;
	const tab: AdminTab =
		rawTab === "qris"
			? "settings"
			: rawTab === "orders" ||
					rawTab === "plans" ||
					rawTab === "accounts" ||
					rawTab === "settings"
				? rawTab
				: (initialTab ?? "orders");
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const sessionQuery = useQuery(teacherSessionQueryOptions());
	const session = sessionQuery.data;

	const isSuperAdmin = Boolean(
		session?.authenticated && session.role === "super_admin",
	);

	const adminQuery = useQuery({
		...superAdminQueryOptions(),
		enabled: Boolean(isSuperAdmin && session?.dbConfigured),
	});

	const pdfConfigQuery = useQuery({
		...pdfReportConfigQueryOptions(),
		enabled: Boolean(isSuperAdmin && session?.dbConfigured),
	});

	const [pdfConfig, setPdfConfig] = useState<PdfReportConfig>(() =>
		getStoredPdfReportConfig(),
	);
	const [pdfModalOpen, setPdfModalOpen] = useState(false);

	useEffect(() => {
		if (pdfConfigQuery.data?.config) {
			setPdfConfig(pdfConfigQuery.data.config);
			saveStoredPdfReportConfig(pdfConfigQuery.data.config);
		}
	}, [pdfConfigQuery.data?.config]);

	const verifyOrder = useServerFn(verifyPaymentOrderFn);
	const rejectOrder = useServerFn(rejectPaymentOrderFn);
	const savePaymentSettings = useServerFn(updatePaymentSettingsFn);
	const savePlan = useServerFn(updateSubscriptionPlanFn);
	const saveModuleAccess = useServerFn(updateModuleAccessFn);

	const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
	const [orderSearch, setOrderSearch] = useState("");
	const [accountFilter, setAccountFilter] = useState<AccountFilter>("all");
	const [accountSearch, setAccountSearch] = useState("");
	const [soundOn, setSoundOn] = useState(true);

	const [merchantName, setMerchantName] = useState("");
	const [qrisImageUrl, setQrisImageUrl] = useState("");
	const [qrisInstructions, setQrisInstructions] = useState("");
	const [supportWhatsapp, setSupportWhatsapp] = useState("");
	const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
	const [actionNotice, setActionNotice] = useState<string | null>(null);
	const [actionError, setActionError] = useState<string | null>(null);

	useEffect(() => {
		setSoundOn(getSoundEnabled());
		const syncSound = () => setSoundOn(getSoundEnabled());
		window.addEventListener("robokoding:sound-changed", syncSound);
		window.addEventListener("storage", syncSound);
		return () => {
			window.removeEventListener("robokoding:sound-changed", syncSound);
			window.removeEventListener("storage", syncSound);
		};
	}, []);

	useEffect(() => {
		const ps = adminQuery.data?.paymentSettings;
		if (ps) {
			setMerchantName(ps.merchantName);
			setQrisImageUrl(ps.qrisImageUrl ?? "");
			setQrisInstructions(ps.qrisInstructions);
			setSupportWhatsapp(ps.supportWhatsapp ?? "");
		}
	}, [adminQuery.data?.paymentSettings]);

	const toggleSound = (next: boolean) => {
		setSoundOn(next);
		setSoundEnabled(next);
		if (next) {
			playSoundEffect("tap", false);
		}
	};

	const setActiveTab = (next: AdminTab) => {
		void navigate({ to: "/admin", search: { tab: next } });
	};

	const invalidateAll = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["super-admin-dashboard"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
			queryClient.invalidateQueries({ queryKey: ["pricing-catalog"] }),
			queryClient.invalidateQueries({ queryKey: ["current-account"] }),
			queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
		]);
	};

	const flashNotice = (msg: string) => {
		setActionNotice(msg);
		setTimeout(() => setActionNotice(null), 3500);
	};

	const verifyMutation = useMutation({
		mutationFn: (orderId: string) => verifyOrder({ data: { orderId } }),
		onSuccess: async () => {
			setActionError(null);
			flashNotice("Pembayaran dikonfirmasi lunas dan paket Pro diaktifkan.");
			await invalidateAll();
		},
		onError: (err) => {
			setActionError(
				err instanceof Error
					? err.message
					: "Gagal mengonfirmasi pembayaran. Periksa koneksi internet.",
			);
		},
	});

	const rejectMutation = useMutation({
		mutationFn: (orderId: string) => rejectOrder({ data: { orderId } }),
		onSuccess: async () => {
			setActionError(null);
			flashNotice("Tagihan berhasil ditandai ditolak.");
			await invalidateAll();
		},
		onError: (err) => {
			setActionError(
				err instanceof Error
					? err.message
					: "Gagal menolak tagihan. Periksa koneksi internet.",
			);
		},
	});

	const settingsMutation = useMutation({
		mutationFn: () =>
			savePaymentSettings({
				data: {
					merchantName,
					qrisImageUrl: qrisImageUrl || null,
					qrisInstructions,
					supportWhatsapp,
					activeProvider: "shopeepay_manual",
				},
			}),
		onSuccess: async () => {
			setActionError(null);
			setSettingsSavedMsg("Pengaturan QRIS tersimpan.");
			setTimeout(() => setSettingsSavedMsg(null), 3500);
			await invalidateAll();
		},
		onError: (err) => {
			setActionError(
				err instanceof Error ? err.message : "Gagal menyimpan pengaturan QRIS.",
			);
		},
	});

	const moduleAccessMutation = useMutation({
		mutationFn: (input: {
			moduleId: string;
			accessTier: "free" | "pro";
			freeForGrades: number[];
		}) => saveModuleAccess({ data: input }),
		onSuccess: async () => {
			setActionError(null);
			flashNotice("Status akses modul diperbarui.");
			await invalidateAll();
		},
		onError: (err) => {
			setActionError(
				err instanceof Error
					? err.message
					: "Gagal mengubah status akses modul.",
			);
		},
	});

	const adminData = adminQuery.data;

	const metrics = useMemo(() => {
		const orders = adminData?.orders ?? [];
		const accounts = adminData?.accounts ?? [];
		const modules = adminData?.globalModules ?? [];

		const paidOrders = orders.filter((o) => o.status === "paid");
		const paidRevenue = paidOrders.reduce(
			(sum, o) => sum + o.totalAmountIdr,
			0,
		);
		const waitingCount = orders.filter(
			(o) => o.status === "waiting_verification",
		).length;

		const nonAdminAccounts = accounts.filter((a) => a.role !== "super_admin");
		const proCustomersCount = nonAdminAccounts.filter((a) => a.isPro).length;

		const freeModulesCount = modules.filter(
			(m) => m.accessTier === "free",
		).length;
		const proModulesCount = modules.length - freeModulesCount;

		return {
			paidRevenue,
			paidOrdersCount: paidOrders.length,
			waitingCount,
			totalCustomers: nonAdminAccounts.length,
			proCustomersCount,
			freeModulesCount,
			proModulesCount,
			totalModules: modules.length,
		};
	}, [adminData]);

	const filteredOrders = useMemo(() => {
		const orders = adminData?.orders ?? [];
		const q = orderSearch.trim().toLowerCase();
		return orders.filter((ord) => {
			if (
				orderFilter === "waiting_verification" &&
				ord.status !== "waiting_verification"
			)
				return false;
			if (orderFilter === "paid" && ord.status !== "paid") return false;
			if (orderFilter === "pending" && ord.status !== "pending") return false;
			if (
				orderFilter === "closed" &&
				ord.status !== "rejected" &&
				ord.status !== "expired"
			)
				return false;

			if (!q) return true;
			return (
				ord.invoiceNumber.toLowerCase().includes(q) ||
				ord.customerName.toLowerCase().includes(q) ||
				ord.customerEmail.toLowerCase().includes(q) ||
				(ord.payerName ?? "").toLowerCase().includes(q) ||
				String(ord.totalAmountIdr).includes(q)
			);
		});
	}, [adminData?.orders, orderFilter, orderSearch]);

	const filteredAccounts = useMemo(() => {
		const accounts = adminData?.accounts ?? [];
		const q = accountSearch.trim().toLowerCase();
		return accounts.filter((acc) => {
			if (accountFilter === "pro" && !acc.isPro) return false;
			if (accountFilter === "free" && acc.isPro) return false;

			if (!q) return true;
			return (
				acc.fullName.toLowerCase().includes(q) ||
				acc.email.toLowerCase().includes(q) ||
				(acc.organizationName ?? "").toLowerCase().includes(q) ||
				(acc.whatsapp ?? "").toLowerCase().includes(q)
			);
		});
	}, [adminData?.accounts, accountFilter, accountSearch]);

	if (sessionQuery.isError) {
		return (
			<QueryErrorPanel
				title="Gagal memeriksa sesi Super Admin"
				onRetry={() => void sessionQuery.refetch()}
				retrying={sessionQuery.isFetching}
			/>
		);
	}

	if (sessionQuery.isLoading || !session) {
		return (
			<main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
				<div className="h-8 w-56 animate-pulse rounded-lg bg-surface-inset" />
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					{["kpi-1", "kpi-2", "kpi-3", "kpi-4"].map((k) => (
						<Card key={k} className="h-24 animate-pulse" />
					))}
				</div>
				<Card className="h-64 animate-pulse" />
			</main>
		);
	}

	if (!isSuperAdmin) {
		return <SuperAdminLoginGate />;
	}

	const qrisReady = Boolean(adminData?.paymentSettings?.qrisImageUrl);
	const sectionMeta = SECTION_META[tab];

	return (
		<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
			{!session.dbConfigured && <DiagnosticBanner kind="missing-db" />}

			<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div className="space-y-1">
					<div className="flex flex-wrap items-center gap-2.5">
						<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
							{sectionMeta.title}
						</h1>
						{tab === "orders" && (
							<Button
								size="xs"
								variant="ghost"
								onClick={() => setActiveTab("settings")}
								className={
									qrisReady
										? "text-[var(--rk-success-text)]"
										: "text-[var(--rk-warning-text)]"
								}
							>
								<span
									className={`h-2 w-2 rounded-full ${
										qrisReady
											? "bg-[var(--rk-primary)]"
											: "bg-[var(--rk-amber)]"
									}`}
									aria-hidden="true"
								/>
								<span>{qrisReady ? "QRIS Aktif" : "QRIS Belum Diunggah"}</span>
							</Button>
						)}
					</div>
					<p className="text-sm font-medium text-text-muted">
						{sectionMeta.subtitle}
					</p>
				</div>

				<Button
					variant="default"
					size="sm"
					disabled={adminQuery.isFetching}
					onClick={() => void adminQuery.refetch()}
				>
					<RefreshCw
						className={`h-3.5 w-3.5 ${adminQuery.isFetching ? "animate-spin" : ""}`}
						aria-hidden="true"
					/>
					<span>{adminQuery.isFetching ? "Memuat..." : "Muat Ulang"}</span>
				</Button>
			</div>

			{actionError && (
				<Alert
					tone="danger"
					action={
						<Button
							size="xs"
							variant="ghost"
							onClick={() => setActionError(null)}
						>
							Tutup
						</Button>
					}
				>
					{actionError}
				</Alert>
			)}

			{actionNotice && <Alert tone="success">{actionNotice}</Alert>}

			{tab === "orders" && (
				<section
					aria-label="Ringkasan transaksi dan pelanggan"
					className="grid grid-cols-2 gap-3 lg:grid-cols-4"
				>
					<Card className="p-4">
						<div className="flex items-center justify-between text-xs font-semibold text-text-muted">
							<span>Pemasukan Lunas</span>
							<Wallet className="h-4 w-4 opacity-70" aria-hidden="true" />
						</div>
						<p className="mt-2 font-mono text-xl sm:text-2xl font-bold tracking-tight text-text-strong tabular-nums">
							{formatRupiah(metrics.paidRevenue)}
						</p>
						<p className="mt-1 text-xs text-text-muted tabular-nums">
							{metrics.paidOrdersCount} transaksi lunas
						</p>
					</Card>

					<button
						type="button"
						onClick={() =>
							setOrderFilter(
								metrics.waitingCount > 0 ? "waiting_verification" : "all",
							)
						}
						className="rk-sheet rk-card-interactive p-4 text-left"
					>
						<div className="flex items-center justify-between text-xs font-semibold text-text-muted">
							<span>Perlu Verifikasi</span>
							<Clock
								className={`h-4 w-4 ${
									metrics.waitingCount > 0
										? "text-[var(--rk-warning-text)]"
										: "opacity-70"
								}`}
								aria-hidden="true"
							/>
						</div>
						<p
							className={`mt-2 font-mono text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
								metrics.waitingCount > 0
									? "text-[var(--rk-warning-text)]"
									: "text-text-strong"
							}`}
						>
							{metrics.waitingCount}
						</p>
						<p className="mt-1 text-xs text-text-muted">
							{metrics.waitingCount > 0
								? "Klik untuk filter antrean QRIS"
								: "Tidak ada antrean tertunda"}
						</p>
					</button>

					<button
						type="button"
						onClick={() => {
							setAccountFilter("pro");
							setActiveTab("accounts");
						}}
						className="rk-sheet rk-card-interactive p-4 text-left"
					>
						<div className="flex items-center justify-between text-xs font-semibold text-text-muted">
							<span>Pelanggan Pro Aktif</span>
							<Users className="h-4 w-4 opacity-70" aria-hidden="true" />
						</div>
						<p className="mt-2 font-mono text-xl sm:text-2xl font-bold tracking-tight text-text-strong tabular-nums">
							{metrics.proCustomersCount}
						</p>
						<p className="mt-1 text-xs text-text-muted tabular-nums">
							dari {metrics.totalCustomers} akun terdaftar
						</p>
					</button>

					<button
						type="button"
						onClick={() => setActiveTab("plans")}
						className="rk-sheet rk-card-interactive p-4 text-left"
					>
						<div className="flex items-center justify-between text-xs font-semibold text-text-muted">
							<span>Modul Kurikulum</span>
							<Layers className="h-4 w-4 opacity-70" aria-hidden="true" />
						</div>
						<p className="mt-2 font-mono text-xl sm:text-2xl font-bold tracking-tight text-text-strong tabular-nums">
							{metrics.freeModulesCount} Gratis / {metrics.proModulesCount} Pro
						</p>
						<p className="mt-1 text-xs text-text-muted tabular-nums">
							{metrics.totalModules} modul aktif
						</p>
					</button>
				</section>
			)}

			{adminQuery.isError ? (
				<QueryErrorPanel
					title="Gagal memuat data konsol Super Admin"
					onRetry={() => void adminQuery.refetch()}
					retrying={adminQuery.isFetching}
				/>
			) : !adminData ? (
				<Card className="p-12 text-center text-sm font-medium text-text-muted">
					Memuat data konsol Super Admin...
				</Card>
			) : tab === "orders" ? (
				<Card className="overflow-hidden">
					<div className="flex flex-col gap-3 border-b border-line-hair p-4 sm:flex-row sm:items-center sm:justify-between">
						<SegmentedControl
							ariaLabel="Filter status transaksi"
							value={orderFilter}
							onChange={setOrderFilter}
							className="max-w-full overflow-x-auto"
							options={[
								{ value: "all", label: "Semua" },
								{
									value: "waiting_verification",
									label: "Siap Verifikasi",
									count: metrics.waitingCount,
								},
								{ value: "paid", label: "Lunas" },
								{ value: "pending", label: "Menunggu Bayar" },
								{ value: "closed", label: "Ditolak / Habis" },
							]}
						/>

						<div className="relative w-full sm:w-72">
							<label htmlFor="admin-order-search" className="sr-only">
								Cari invoice, email, atau nominal
							</label>
							<Search
								className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
								aria-hidden="true"
							/>
							<Input
								id="admin-order-search"
								type="search"
								value={orderSearch}
								onChange={(e) => setOrderSearch(e.target.value)}
								placeholder="Cari invoice, email, atau nominal..."
								className="pl-9"
							/>
						</div>
					</div>

					{filteredOrders.length === 0 ? (
						<div className="px-6 py-14 text-center space-y-1">
							<CreditCard
								className="mx-auto h-8 w-8 text-text-muted opacity-50"
								aria-hidden="true"
							/>
							<p className="text-sm font-bold text-text-strong">
								Tidak ada transaksi yang cocok
							</p>
							<p className="text-xs text-text-muted">
								{adminData.orders.length === 0
									? "Tagihan QRIS dari akun orang tua atau murid akan muncul di sini."
									: "Coba ubah filter status atau kata kunci pencarian."}
							</p>
						</div>
					) : (
						<div className="overflow-x-auto">
							<table className="rk-table">
								<thead>
									<tr>
										<th>Invoice</th>
										<th>Pelanggan</th>
										<th>Paket</th>
										<th>Nominal Unik</th>
										<th>Info Pengirim</th>
										<th>Status</th>
										<th className="text-right">Aksi</th>
									</tr>
								</thead>
								<tbody>
									{filteredOrders.map((ord) => {
										const canAct =
											ord.status === "pending" ||
											ord.status === "waiting_verification";
										return (
											<tr
												key={ord.id}
												className={
													ord.status === "waiting_verification"
														? "bg-[var(--rk-warning-surface)]/40"
														: undefined
												}
											>
												<td className="whitespace-nowrap">
													<p className="font-mono text-xs font-bold text-text-strong tabular-nums">
														{ord.invoiceNumber}
													</p>
													<p className="text-xs text-text-muted tabular-nums">
														{formatDateTime(ord.createdAt)}
													</p>
												</td>
												<td>
													<p className="text-sm font-bold text-text-strong">
														{ord.customerName}
													</p>
													<p className="text-xs text-text-muted">
														{ord.customerEmail}
														{ord.customerWhatsapp
															? ` · ${ord.customerWhatsapp}`
															: ""}
													</p>
												</td>
												<td className="text-xs font-semibold text-text-body whitespace-nowrap">
													{ord.planName}
												</td>
												<td className="whitespace-nowrap">
													<Badge className="font-mono tabular-nums">
														{formatRupiah(ord.totalAmountIdr)}
													</Badge>
												</td>
												<td className="text-xs">
													{ord.payerName ? (
														<>
															<p className="font-bold text-text-strong">
																{ord.payerName}
															</p>
															{ord.payerNote && (
																<p className="max-w-[200px] truncate text-text-muted">
																	{ord.payerNote}
																</p>
															)}
														</>
													) : (
														<span className="text-text-muted">
															Belum konfirmasi bayar
														</span>
													)}
												</td>
												<td className="whitespace-nowrap">
													<OrderStatusBadge status={ord.status} />
												</td>
												<td className="text-right whitespace-nowrap">
													{canAct ? (
														<div className="inline-flex items-center gap-1.5">
															<Button
																size="xs"
																variant="primary"
																disabled={
																	verifyMutation.isPending ||
																	rejectMutation.isPending
																}
																onClick={() => verifyMutation.mutate(ord.id)}
															>
																<CheckCircle2
																	className="h-3.5 w-3.5"
																	aria-hidden="true"
																/>
																<span>Konfirmasi</span>
															</Button>
															<Button
																size="iconSm"
																variant="ghost"
																disabled={
																	rejectMutation.isPending ||
																	verifyMutation.isPending
																}
																onClick={() => rejectMutation.mutate(ord.id)}
																aria-label={`Tolak tagihan ${ord.invoiceNumber}`}
																title="Tolak tagihan"
																className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
															>
																<XCircle
																	className="h-4 w-4"
																	aria-hidden="true"
																/>
															</Button>
														</div>
													) : (
														<span className="text-xs text-text-muted">-</span>
													)}
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					)}
				</Card>
			) : tab === "plans" ? (
				<div className="space-y-6">
					<Card className="p-5 sm:p-6 space-y-4">
						<div className="border-b border-line-hair pb-3">
							<h2 className="font-display text-lg font-bold text-text-strong">
								Harga & Kuota Paket Murid
							</h2>
							<p className="mt-0.5 text-xs text-text-muted">
								Paket tunggal khusus murid. Perubahan harga langsung berlaku
								pada tagihan baru.
							</p>
						</div>
						<div
							className={
								adminData.plans.length <= 1
									? "space-y-4"
									: "grid gap-4 md:grid-cols-2"
							}
						>
							{adminData.plans.map((plan) => (
								<PlanEditorCard
									key={plan.id}
									plan={plan}
									onSave={async (values) => {
										setActionError(null);
										try {
											await savePlan({ data: values });
											flashNotice(`Paket "${values.name}" diperbarui.`);
											await invalidateAll();
										} catch (err) {
											setActionError(
												err instanceof Error
													? err.message
													: "Gagal menyimpan perubahan paket.",
											);
										}
									}}
								/>
							))}
						</div>
					</Card>

					<Card className="overflow-hidden">
						<div className="border-b border-line-hair px-5 py-4">
							<h2 className="font-display text-lg font-bold text-text-strong">
								Akses Modul per Kelas (Gratis vs Pro)
							</h2>
							<p className="mt-0.5 text-xs text-text-muted">
								Pilih modul pembuka gratis untuk tiap kelas (1-6) dan modul
								khusus Murid Pro.
							</p>
						</div>

						<div className="divide-y divide-line-hair">
							{adminData.globalModules.map((mod) => {
								const grades = Array.isArray(mod.freeForGrades)
									? mod.freeForGrades
									: [];
								return (
									<div
										key={mod.id}
										className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-surface-chip/60 transition"
									>
										<div className="min-w-0">
											<div className="flex flex-wrap items-center gap-2">
												<span className={PHASE_META[mod.phase].badgeClass}>
													Fase {mod.phase}
												</span>
												<p className="text-sm font-bold text-text-strong">
													{mod.title}
												</p>
											</div>
											<p className="mt-0.5 text-xs text-text-muted">
												{mod.accessTier === "free"
													? grades.length > 0
														? `Gratis khusus Kelas ${grades.join(", ")}`
														: "Gratis untuk semua kelas"
													: "Khusus Murid Pro"}
											</p>
										</div>

										<div className="flex flex-wrap items-center gap-2.5">
											{mod.accessTier === "free" && (
												<div className="flex items-center gap-1">
													<span className="mr-1 text-xs font-semibold text-text-muted">
														Kelas:
													</span>
													{[1, 2, 3, 4, 5, 6].map((g) => {
														const active = grades.includes(g);
														return (
															<Button
																key={g}
																size="xs"
																variant={active ? "sky" : "default"}
																disabled={moduleAccessMutation.isPending}
																aria-label={`Toggle gratis untuk Kelas ${g}`}
																aria-pressed={active}
																onClick={() => {
																	const nextGrades = active
																		? grades.filter((x) => x !== g)
																		: [...grades, g].sort((a, b) => a - b);
																	moduleAccessMutation.mutate({
																		moduleId: mod.id,
																		accessTier: "free",
																		freeForGrades: nextGrades,
																	});
																}}
																className="w-7 px-0 font-mono"
															>
																{g}
															</Button>
														);
													})}
												</div>
											)}

											<Button
												size="sm"
												variant={
													mod.accessTier === "free" ? "primary" : "amber"
												}
												disabled={moduleAccessMutation.isPending}
												onClick={() =>
													moduleAccessMutation.mutate({
														moduleId: mod.id,
														accessTier:
															mod.accessTier === "free" ? "pro" : "free",
														freeForGrades: grades,
													})
												}
												className="min-w-[116px]"
											>
												{mod.accessTier === "free" ? (
													<>
														<Unlock
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
														<span>Gratis</span>
													</>
												) : (
													<>
														<Lock className="h-3.5 w-3.5" aria-hidden="true" />
														<span>Khusus Pro</span>
													</>
												)}
											</Button>
										</div>
									</div>
								);
							})}
						</div>
					</Card>
				</div>
			) : tab === "accounts" ? (
				<Card className="overflow-hidden">
					<div className="flex flex-col gap-3 border-b border-line-hair p-4 sm:flex-row sm:items-center sm:justify-between">
						<SegmentedControl
							ariaLabel="Filter status akun pelanggan"
							value={accountFilter}
							onChange={setAccountFilter}
							className="max-w-full overflow-x-auto"
							options={[
								{ value: "all", label: "Semua Akun" },
								{ value: "pro", label: "Pro Aktif" },
								{ value: "free", label: "Gratis" },
							]}
						/>

						<div className="relative w-full sm:w-72">
							<label htmlFor="admin-account-search" className="sr-only">
								Cari nama, email, atau WhatsApp
							</label>
							<Search
								className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
								aria-hidden="true"
							/>
							<Input
								id="admin-account-search"
								type="search"
								value={accountSearch}
								onChange={(e) => setAccountSearch(e.target.value)}
								placeholder="Cari nama, email, atau WhatsApp..."
								className="pl-9"
							/>
						</div>
					</div>

					{filteredAccounts.length === 0 ? (
						<div className="px-6 py-14 text-center space-y-1">
							<Users
								className="mx-auto h-8 w-8 text-text-muted opacity-50"
								aria-hidden="true"
							/>
							<p className="text-sm font-bold text-text-strong">
								Tidak ada akun pelanggan yang cocok
							</p>
							<p className="text-xs text-text-muted">
								Ubah filter status atau kata kunci pencarian.
							</p>
						</div>
					) : (
						<div className="overflow-x-auto">
							<table className="rk-table">
								<thead>
									<tr>
										<th>Nama</th>
										<th>Email & WhatsApp</th>
										<th>Peran</th>
										<th>Status Langganan</th>
										<th className="text-right">Terdaftar</th>
									</tr>
								</thead>
								<tbody>
									{filteredAccounts.map((acc) => (
										<tr key={acc.id}>
											<td>
												<p className="text-sm font-bold text-text-strong">
													{acc.fullName}
												</p>
												{acc.organizationName && (
													<p className="text-xs text-text-muted">
														{acc.organizationName}
													</p>
												)}
											</td>
											<td className="text-xs">
												<p className="font-semibold text-text-body">
													{acc.email}
												</p>
												{acc.whatsapp && (
													<p className="font-mono text-text-muted tabular-nums">
														{acc.whatsapp}
													</p>
												)}
											</td>
											<td className="whitespace-nowrap">
												<Badge
													variant={
														acc.role === "super_admin" ? "violet" : "default"
													}
												>
													{acc.role === "super_admin"
														? "Super Admin"
														: "Orang Tua / Murid"}
												</Badge>
											</td>
											<td className="whitespace-nowrap">
												<Badge
													variant={acc.isPro ? "success" : "default"}
													className="tabular-nums"
												>
													{acc.role === "super_admin"
														? "Akses Penuh"
														: acc.isPro
															? `Pro · s/d ${formatShortDate(acc.activeUntil ?? "")}`
															: "Gratis / Trial"}
												</Badge>
											</td>
											<td className="text-right font-mono text-xs text-text-muted whitespace-nowrap tabular-nums">
												{formatShortDate(acc.createdAt)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</Card>
			) : (
				<div className="space-y-6">
					<Card className="p-5 sm:p-6 space-y-5">
						<div className="flex items-center gap-3 border-b border-line-hair pb-4">
							<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--rk-info-surface)] text-[var(--rk-info-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-info-line)]">
								<Palette className="h-5 w-5" aria-hidden="true" />
							</div>
							<div>
								<h2 className="font-display text-lg font-bold text-text-strong">
									Tema Tampilan & Suasana Aplikasi
								</h2>
								<p className="mt-0.5 text-xs text-text-muted">
									Pilih mode terang atau gelap RoboKoding, langsung berubah
									seketika tanpa memuat ulang halaman.
								</p>
							</div>
						</div>

						<ThemeSwitch variant="card" playAudioFeedback={false} />

						<div className="rk-well flex items-center justify-between gap-3 p-4">
							<div className="flex items-center gap-3 min-w-0">
								<div className="rk-sheet-flat flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-text-strong">
									{soundOn ? (
										<Volume2
											className="h-4 w-4 text-[var(--rk-success-text)]"
											aria-hidden="true"
										/>
									) : (
										<VolumeX
											className="h-4 w-4 text-text-muted"
											aria-hidden="true"
										/>
									)}
								</div>
								<div className="min-w-0">
									<p className="text-sm font-bold text-text-strong">
										Efek Suara Aplikasi
									</p>
									<p className="text-xs text-text-muted">
										{soundOn
											? "Efek suara tombol dan interaksi aktif di perangkat ini."
											: "Mode senyap aktif di perangkat ini."}
									</p>
								</div>
							</div>

							<Switch
								aria-label="Efek Suara Aplikasi"
								checked={soundOn}
								onCheckedChange={toggleSound}
							/>
						</div>
					</Card>

					<Card className="p-5 sm:p-6">
						<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
							<div className="flex items-start gap-3">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-violet-surface)] text-[var(--rk-violet-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-violet-line)]">
									<FileText className="h-5 w-5" aria-hidden="true" />
								</div>
								<div>
									<h2 className="font-display text-lg font-bold text-text-strong">
										Kop Surat & Layout PDF Nilai Ujian Praktik
									</h2>
									<p className="mt-0.5 text-xs text-text-muted">
										Kop aktif:{" "}
										<strong className="font-bold text-text-strong">
											{pdfConfig.showKop
												? pdfConfig.schoolName || "Belum diisi"
												: "Kop disembunyikan"}
										</strong>{" "}
										· Kertas {pdfConfig.paperSize.toUpperCase()} (
										{pdfConfig.orientation === "landscape"
											? "Landscape"
											: "Portrait"}
										) · Margin {pdfConfig.marginMm} mm
									</p>
								</div>
							</div>

							<Button
								variant="primary"
								size="sm"
								onClick={() => setPdfModalOpen(true)}
								className="shrink-0"
							>
								<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
								<span>Atur Kop & Layout PDF</span>
							</Button>
						</div>

						<PdfLayoutSettingsModal
							open={pdfModalOpen}
							onClose={() => setPdfModalOpen(false)}
							initialConfig={pdfConfig}
							onSaved={(next) => {
								setPdfConfig(next);
								flashNotice("Pengaturan Kop & Layout PDF diperbarui.");
							}}
						/>
					</Card>

					<Card className="p-5 sm:p-6">
						<div className="mb-5 flex items-center gap-3 border-b border-line-hair pb-4">
							<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--rk-success-surface)] text-[var(--rk-success-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-success-line)]">
								<QrCode className="h-5 w-5" aria-hidden="true" />
							</div>
							<div>
								<h2 className="font-display text-lg font-bold text-text-strong">
									Pembayaran QRIS ShopeePay Partner
								</h2>
								<p className="mt-0.5 text-xs text-text-muted">
									Gambar QRIS dan instruksi ini tampil langsung di halaman
									checkout pelanggan.
								</p>
							</div>
						</div>

						<div className="grid gap-6 md:grid-cols-12">
							<div className="md:col-span-5 rk-well flex flex-col items-center justify-center p-5 text-center">
								{qrisImageUrl ? (
									<div
										data-qris-frame="true"
										className="rounded-xl border border-line-contour bg-white p-2 shadow-xs"
									>
										<img
											src={qrisImageUrl}
											alt="Preview QRIS Shopee Partner"
											width={280}
											height={280}
											className="max-h-72 w-auto rounded-lg object-contain"
										/>
									</div>
								) : (
									<div className="py-12 text-text-muted">
										<QrCode
											className="mx-auto h-12 w-12 stroke-[1.5]"
											aria-hidden="true"
										/>
										<p className="mt-2.5 text-xs font-bold text-text-strong">
											Belum ada gambar QRIS diunggah
										</p>
										<p className="mt-1 text-xs">
											Format PNG/JPG, otomatis dikompresi &lt; 900px
										</p>
									</div>
								)}
								<label className="rk-btn rk-btn-sm mt-4 cursor-pointer">
									<Upload className="h-3.5 w-3.5" aria-hidden="true" />
									<span>
										{qrisImageUrl ? "Ganti Gambar QRIS" : "Unggah Gambar QRIS"}
									</span>
									<input
										type="file"
										accept="image/png,image/jpeg,image/webp"
										className="hidden"
										onChange={async (e) => {
											const file = e.target.files?.[0];
											if (!file) return;
											try {
												setActionError(null);
												const compressed =
													await compressImageFileToDataUrl(file);
												setQrisImageUrl(compressed);
											} catch (err) {
												setActionError(
													err instanceof Error
														? err.message
														: "Gagal memproses file gambar.",
												);
											}
										}}
									/>
								</label>
							</div>

							<form
								onSubmit={(e) => {
									e.preventDefault();
									settingsMutation.mutate();
								}}
								className="md:col-span-7 space-y-4"
							>
								<Field>
									<FieldLabel htmlFor="qris-merchant">
										Nama Merchant QRIS
									</FieldLabel>
									<Input
										id="qris-merchant"
										type="text"
										required
										value={merchantName}
										onChange={(e) => setMerchantName(e.target.value)}
									/>
								</Field>

								<Field>
									<FieldLabel htmlFor="qris-wa">
										Nomor WhatsApp Admin Konfirmasi
									</FieldLabel>
									<Input
										id="qris-wa"
										type="text"
										value={supportWhatsapp}
										onChange={(e) => setSupportWhatsapp(e.target.value)}
										placeholder="6281234567890"
										className="font-mono"
									/>
									<FieldHint>
										Gunakan awalan kode negara tanpa tanda plus, contoh:
										6281234567890.
									</FieldHint>
								</Field>

								<Field>
									<FieldLabel htmlFor="qris-inst">
										Instruksi Pembayaran untuk Pelanggan
									</FieldLabel>
									<Textarea
										id="qris-inst"
										rows={4}
										required
										value={qrisInstructions}
										onChange={(e) => setQrisInstructions(e.target.value)}
									/>
								</Field>

								<div className="flex flex-wrap items-center gap-3 pt-1">
									<Button
										type="submit"
										variant="primary"
										size="sm"
										disabled={settingsMutation.isPending}
									>
										<Save className="h-3.5 w-3.5" aria-hidden="true" />
										<span>
											{settingsMutation.isPending
												? "Menyimpan..."
												: "Simpan Pengaturan QRIS"}
										</span>
									</Button>

									{settingsSavedMsg && (
										<span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--rk-success-text)]">
											<Check className="h-3.5 w-3.5" aria-hidden="true" />
											{settingsSavedMsg}
										</span>
									)}
								</div>
							</form>
						</div>
					</Card>
				</div>
			)}
		</main>
	);
}

function OrderStatusBadge({ status }: { status: string }) {
	if (status === "paid") {
		return <Badge variant="success">Lunas</Badge>;
	}
	if (status === "waiting_verification") {
		return <Badge variant="warning">Siap Verifikasi</Badge>;
	}
	if (status === "rejected") {
		return <Badge variant="destructive">Ditolak</Badge>;
	}
	if (status === "expired") {
		return <Badge>Kedaluwarsa</Badge>;
	}
	return <Badge>Menunggu Bayar</Badge>;
}

function PlanEditorCard({
	plan,
	onSave,
}: {
	plan: {
		id: string;
		name: string;
		targetRole: "parent" | "teacher";
		priceIdr: number;
		durationDays: number;
		maxStudents: number;
		badgeLabel: string | null;
		isActive: boolean;
	};
	onSave: (values: {
		id: string;
		name: string;
		priceIdr: number;
		durationDays: number;
		maxStudents: number;
		badgeLabel: string;
		isActive: boolean;
	}) => Promise<void>;
}) {
	const idPrefix = useId();
	const [name, setName] = useState(plan.name);
	const [priceIdr, setPriceIdr] = useState(plan.priceIdr);
	const [durationDays, setDurationDays] = useState(plan.durationDays);
	const [maxStudents, setMaxStudents] = useState(plan.maxStudents);
	const [badgeLabel, setBadgeLabel] = useState(plan.badgeLabel ?? "");
	const [isActive, setIsActive] = useState(plan.isActive);
	const [saving, setSaving] = useState(false);

	return (
		<form
			onSubmit={async (e) => {
				e.preventDefault();
				setSaving(true);
				try {
					await onSave({
						id: plan.id,
						name,
						priceIdr,
						durationDays,
						maxStudents,
						badgeLabel,
						isActive,
					});
				} finally {
					setSaving(false);
				}
			}}
			className="rk-well p-4 sm:p-5 space-y-4"
		>
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-hair pb-3">
				<div className="flex items-center gap-2">
					<Badge variant="warning">Paket Murid</Badge>
					<span className="font-mono text-xs font-semibold text-text-muted tabular-nums">
						{formatRupiah(priceIdr)} / {durationDays} hari
					</span>
				</div>
				<label className="inline-flex items-center gap-1.5 text-xs font-bold text-text-strong">
					<input
						type="checkbox"
						checked={isActive}
						onChange={(e) => setIsActive(e.target.checked)}
						className="h-4 w-4 rounded accent-[var(--rk-primary)]"
					/>
					<span>Aktif</span>
				</label>
			</div>

			<div className="grid gap-3.5 sm:grid-cols-2">
				<Field>
					<FieldLabel htmlFor={`${idPrefix}-name`}>Nama Paket</FieldLabel>
					<Input
						id={`${idPrefix}-name`}
						type="text"
						required
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${idPrefix}-badge`}>Label Paket</FieldLabel>
					<Input
						id={`${idPrefix}-badge`}
						type="text"
						value={badgeLabel}
						onChange={(e) => setBadgeLabel(e.target.value)}
						placeholder="cth: Paket Murid"
					/>
				</Field>
			</div>

			<div className="grid gap-3.5 sm:grid-cols-3 lg:grid-cols-4 items-end">
				<Field>
					<FieldLabel htmlFor={`${idPrefix}-price`}>Harga (Rp)</FieldLabel>
					<Input
						id={`${idPrefix}-price`}
						type="number"
						required
						min={1000}
						value={priceIdr}
						onChange={(e) => setPriceIdr(Number(e.target.value))}
						className="font-mono tabular-nums"
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${idPrefix}-days`}>Durasi (Hari)</FieldLabel>
					<Input
						id={`${idPrefix}-days`}
						type="number"
						required
						min={1}
						value={durationDays}
						onChange={(e) => setDurationDays(Number(e.target.value))}
						className="font-mono tabular-nums"
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${idPrefix}-seats`}>Maks Murid</FieldLabel>
					<Input
						id={`${idPrefix}-seats`}
						type="number"
						required
						min={1}
						value={maxStudents}
						onChange={(e) => setMaxStudents(Number(e.target.value))}
						className="font-mono tabular-nums"
					/>
				</Field>
				<Button
					type="submit"
					variant="primary"
					size="default"
					disabled={saving}
					className="w-full"
				>
					<Save className="h-4 w-4" aria-hidden="true" />
					<span>{saving ? "Menyimpan..." : "Simpan Paket"}</span>
				</Button>
			</div>
		</form>
	);
}

function SuperAdminLoginGate() {
	const queryClient = useQueryClient();
	const loginPin = useServerFn(loginTeacherFn);
	const loginAccount = useServerFn(loginAccountFn);

	const [mode, setMode] = useState<"pin" | "email">("pin");
	const [passcode, setPasscode] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const refresh = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["teacher-session"] }),
			queryClient.invalidateQueries({ queryKey: ["current-account"] }),
			queryClient.invalidateQueries({ queryKey: ["super-admin-dashboard"] }),
		]);
	};

	return (
		<div className="px-4 py-14">
			<main className="mx-auto max-w-sm">
				<Card elevation="lifted" className="p-6 sm:p-7 space-y-5">
					<div className="space-y-1.5">
						<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--rk-primary)] text-[var(--rk-primary-fg)]">
							<ShieldCheck className="h-5 w-5" aria-hidden="true" />
						</div>
						<h1 className="pt-1 font-display text-xl font-bold text-text-strong">
							Konsol Super Admin
						</h1>
						<p className="text-xs leading-relaxed text-text-muted">
							Masuk untuk mengelola verifikasi pembayaran QRIS, harga paket, dan
							akses modul RoboKoding.
						</p>
					</div>

					<SegmentedControl
						ariaLabel="Pilih metode masuk Super Admin"
						fullWidth
						value={mode}
						onChange={(next) => {
							setMode(next);
							setErrorMsg(null);
						}}
						options={[
							{ value: "pin", label: "PIN Cepat" },
							{ value: "email", label: "Email Admin" },
						]}
					/>

					{mode === "pin" ? (
						<form
							onSubmit={async (e) => {
								e.preventDefault();
								if (submitting) return;
								setErrorMsg(null);
								setSubmitting(true);
								try {
									const res = await loginPin({ data: { passcode } });
									if (!res.ok) {
										setErrorMsg(res.error);
										return;
									}
									await refresh();
								} catch {
									setErrorMsg(
										"Koneksi terputus saat memeriksa PIN. Coba lagi.",
									);
								} finally {
									setSubmitting(false);
								}
							}}
							className="space-y-3"
						>
							<Field>
								<FieldLabel htmlFor="admin-pin-input">
									PIN Akses Super Admin
								</FieldLabel>
								<PasswordInput
									id="admin-pin-input"
									required
									leadingIcon={<KeyRound className="h-4 w-4" />}
									value={passcode}
									onChange={(e) => setPasscode(e.target.value)}
									placeholder="Masukkan PIN Super Admin"
								/>
							</Field>
							{errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
							<Button
								type="submit"
								variant="primary"
								size="lg"
								disabled={submitting}
								className="w-full"
							>
								{submitting ? "Memeriksa..." : "Masuk Konsol"}
							</Button>
						</form>
					) : (
						<form
							onSubmit={async (e) => {
								e.preventDefault();
								if (submitting) return;
								setErrorMsg(null);
								setSubmitting(true);
								try {
									const res = await loginAccount({ data: { email, password } });
									if (!res.ok) {
										setErrorMsg(res.error);
										return;
									}
									if (res.account.role !== "super_admin") {
										setErrorMsg("Akun ini bukan Super Admin.");
										return;
									}
									await refresh();
								} catch {
									setErrorMsg(
										"Koneksi terputus saat memeriksa akun. Coba lagi.",
									);
								} finally {
									setSubmitting(false);
								}
							}}
							className="space-y-3"
						>
							<Field>
								<FieldLabel htmlFor="admin-email-input">
									Email Super Admin
								</FieldLabel>
								<Input
									id="admin-email-input"
									type="email"
									required
									value={email}
									onChange={(e) => setEmail(e.target.value)}
									placeholder="admin@robokoding.id"
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="admin-pw-input">Kata Sandi</FieldLabel>
								<PasswordInput
									id="admin-pw-input"
									required
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									placeholder="Masukkan kata sandi"
								/>
							</Field>
							{errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
							<Button
								type="submit"
								variant="primary"
								size="lg"
								disabled={submitting}
								className="w-full"
							>
								{submitting ? "Memeriksa..." : "Masuk Konsol"}
							</Button>
						</form>
					)}
				</Card>
			</main>
		</div>
	);
}
