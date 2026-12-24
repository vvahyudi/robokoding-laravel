import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	Check,
	CheckCircle2,
	Clock,
	Copy,
	Crown,
	QrCode,
	ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { Alert, QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { Field, FieldLabel, Input } from "#/components/ui/input";
import { playSoundEffect } from "#/lib/audio";
import {
	currentAccountQueryOptions,
	pricingCatalogQueryOptions,
} from "#/lib/query-options";
import { getSavedStudentProfiles } from "#/lib/student-session";
import {
	createPaymentOrderFn,
	markPaymentSubmittedFn,
} from "#/server/saas-functions";
import { AuthFormsView } from "./Akun";

function formatRupiah(amount: number): string {
	return `Rp ${amount.toLocaleString("id-ID")}`;
}

function splitUniqueAmount(total: number): { prefix: string; last3: string } {
	const formatted = total.toLocaleString("id-ID");
	if (formatted.length <= 3) {
		return { prefix: "Rp ", last3: formatted };
	}
	return {
		prefix: `Rp ${formatted.slice(0, -3)}`,
		last3: formatted.slice(-3),
	};
}

export default function SubscriptionPricingPage() {
	const queryClient = useQueryClient();
	const { data: accountData } = useQuery(currentAccountQueryOptions());
	const catalogQuery = useQuery(pricingCatalogQueryOptions());
	const catalog = catalogQuery.data;

	const createOrder = useServerFn(createPaymentOrderFn);
	const markSubmitted = useServerFn(markPaymentSubmittedFn);

	const [selectedPlanIdForGuest, setSelectedPlanIdForGuest] = useState<
		string | null
	>(null);
	const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
	const [payerName, setPayerName] = useState("");
	const [payerNote, setPayerNote] = useState("");
	const [copiedAmount, setCopiedAmount] = useState(false);
	const [copyErrorMsg, setCopyErrorMsg] = useState<string | null>(null);
	const [qrisImgError, setQrisImgError] = useState(false);
	const [qrisImgRetryKey, setQrisImgRetryKey] = useState(0);
	const [orderError, setOrderError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [localTokens, setLocalTokens] = useState<string[]>([]);

	useEffect(() => {
		setLocalTokens(getSavedStudentProfiles().map((p) => p.token));
	}, []);

	const refreshAll = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["current-account"] }),
			queryClient.invalidateQueries({ queryKey: ["pricing-catalog"] }),
			queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
		]);
	};

	const createOrderMutation = useMutation({
		mutationFn: async (planId: string) => createOrder({ data: { planId } }),
		onSuccess: async (res) => {
			if (!res.ok) {
				setOrderError(res.error);
				return;
			}
			playSoundEffect("tap");
			setOrderError(null);
			setActiveOrderId(res.order.id);
			if (accountData?.account?.fullName && !payerName) {
				setPayerName(accountData.account.fullName);
			}
			await refreshAll();
		},
		onError: (err) => {
			setOrderError(
				err instanceof Error
					? err.message
					: "Gagal membuat tagihan QRIS karena koneksi terputus. Coba klik lagi.",
			);
		},
	});

	const submitPaymentMutation = useMutation({
		mutationFn: async (orderId: string) =>
			markSubmitted({
				data: {
					orderId,
					payerName,
					payerNote,
				},
			}),
		onSuccess: async () => {
			playSoundEffect("win");
			setSubmitError(null);
			await refreshAll();
		},
		onError: (err) => {
			setSubmitError(
				err instanceof Error
					? err.message
					: "Gagal mengirim konfirmasi bayar karena koneksi terputus. Coba lagi.",
			);
		},
	});

	if (catalogQuery.isError) {
		return (
			<QueryErrorPanel
				title="Gagal memuat paket Murid Pro"
				onRetry={() => void catalogQuery.refetch()}
				retrying={catalogQuery.isFetching}
			/>
		);
	}

	if (catalogQuery.isLoading || !catalog) {
		return (
			<main className="mx-auto max-w-4xl px-4 py-12 text-center">
				<BiboMascot mood="thinking" size={84} className="mx-auto" />
				<p className="mt-3 font-display text-lg font-bold text-text-muted">
					Menyiapkan paket Murid Pro...
				</p>
			</main>
		);
	}

	if (!catalog.dbConfigured) {
		return (
			<main className="mx-auto max-w-4xl px-4 py-8">
				<DiagnosticBanner kind="missing-db" />
			</main>
		);
	}

	const primaryPlan = catalog.plans[0] ?? null;
	const activeOrder =
		catalog.myOrders.find((o) => o.id === activeOrderId) ??
		catalog.myOrders.find(
			(o) => o.status === "pending" || o.status === "waiting_verification",
		) ??
		null;

	const handleSelectPlan = (planId: string) => {
		playSoundEffect("tap");
		if (!accountData?.authenticated) {
			setSelectedPlanIdForGuest(planId);
			return;
		}
		createOrderMutation.mutate(planId);
	};

	return (
		<main className="mx-auto max-w-4xl px-4 py-6 sm:py-10 space-y-8">
			<section className="text-center space-y-3">
				<h1 className="font-display text-3xl sm:text-5xl font-bold text-text-strong">
					Satu Paket Belajar untuk Murid SD
				</h1>
				<p className="mx-auto max-w-2xl text-sm sm:text-base font-medium text-text-muted">
					Coba gratis 1 modul pembuka sesuai kelasnya tanpa daftar. Aktifkan{" "}
					<strong className="font-bold text-text-strong">
						{primaryPlan
							? `${primaryPlan.name} (${formatRupiah(primaryPlan.priceIdr)})`
							: "Murid Pro (Rp 20.000)"}
					</strong>{" "}
					via QRIS ShopeePay atau m-Banking untuk membuka seluruh misi belajar
					koding Kelas 1–6 dan fitur Tanya Bibo.
				</p>
			</section>

			{activeOrder && (
				<Card
					elevation="lifted"
					className="mx-auto max-w-3xl p-5 sm:p-7 space-y-5"
				>
					<div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-hair pb-4">
						<div>
							<p className="font-mono text-xs font-bold uppercase tracking-wide text-text-muted">
								Invoice #{activeOrder.invoiceNumber}
							</p>
							<h2 className="font-display text-2xl font-bold text-text-strong">
								{activeOrder.planName}
							</h2>
						</div>
						<Badge
							variant={
								activeOrder.status === "waiting_verification"
									? "info"
									: "warning"
							}
						>
							<Clock className="h-3.5 w-3.5" aria-hidden="true" />
							<span>
								{activeOrder.status === "waiting_verification"
									? "Menunggu Verifikasi Admin"
									: "Menunggu Pembayaran QRIS"}
							</span>
						</Badge>
					</div>

					<div className="grid gap-6 md:grid-cols-12 items-center">
						<div className="md:col-span-5 rk-well flex flex-col items-center p-4 text-center">
							<p className="mb-2 text-xs font-bold uppercase tracking-wide text-text-muted">
								{catalog.paymentSettings?.merchantName ??
									"ShopeePay Partner / QRIS"}
							</p>
							{catalog.paymentSettings?.qrisImageUrl && !qrisImgError ? (
								<div
									data-qris-frame="true"
									className="rounded-xl border border-line-contour bg-white p-2"
								>
									<img
										key={qrisImgRetryKey}
										src={catalog.paymentSettings.qrisImageUrl}
										alt="Kode QRIS Pembayaran RoboKoding"
										width={256}
										height={256}
										onError={() => setQrisImgError(true)}
										className="max-h-64 w-auto rounded-lg object-contain"
									/>
								</div>
							) : qrisImgError ? (
								<Alert tone="danger" className="w-full flex-col items-center">
									<QrCode className="h-8 w-8" aria-hidden="true" />
									<p className="text-xs font-bold">
										Gambar QRIS gagal dimuat karena koneksi lambat.
									</p>
									<Button
										size="xs"
										variant="default"
										onClick={() => {
											setQrisImgError(false);
											setQrisImgRetryKey((k) => k + 1);
										}}
									>
										Muat Ulang QRIS
									</Button>
								</Alert>
							) : (
								<Alert tone="warning" className="w-full flex-col items-center">
									<QrCode className="h-10 w-10" aria-hidden="true" />
									<p className="text-xs font-bold">
										Gambar QRIS belum diunggah oleh Super Admin.
									</p>
									<p className="text-[11px]">
										Hubungi admin atau unggah melalui halaman Pengaturan QRIS.
									</p>
								</Alert>
							)}
							<p className="mt-2.5 text-xs font-medium text-text-muted">
								Mendukung ShopeePay, GoPay, OVO, DANA, & seluruh Mobile Banking
							</p>
						</div>

						<div className="md:col-span-7 space-y-4">
							<div className="rk-well p-4">
								<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
									Nominal Transfer Tepat (Wajib Sesuai 3 Digit Terakhir)
								</p>
								<div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
									<p className="font-display text-3xl sm:text-4xl font-bold text-text-strong tabular-nums">
										{splitUniqueAmount(activeOrder.totalAmountIdr).prefix}
										<span className="rounded-md bg-[var(--rk-warning-surface)] px-1.5 py-0.5 text-[var(--rk-warning-text)] underline">
											{splitUniqueAmount(activeOrder.totalAmountIdr).last3}
										</span>
									</p>
									<Button
										size="sm"
										variant="default"
										onClick={async () => {
											setCopyErrorMsg(null);
											try {
												await navigator.clipboard.writeText(
													String(activeOrder.totalAmountIdr),
												);
												setCopiedAmount(true);
												setTimeout(() => setCopiedAmount(false), 2000);
											} catch {
												setCopyErrorMsg(
													`Browser menolak salin otomatis. Ketik nominal tepat: ${activeOrder.totalAmountIdr}`,
												);
											}
										}}
									>
										{copiedAmount ? (
											<>
												<Check
													className="h-4 w-4 text-[var(--rk-success-text)]"
													aria-hidden="true"
												/>
												<span>Tersalin</span>
											</>
										) : (
											<>
												<Copy className="h-4 w-4" aria-hidden="true" />
												<span>Salin Angka</span>
											</>
										)}
									</Button>
								</div>
								<p className="mt-2 text-xs font-medium text-text-muted tabular-nums">
									Harga paket {formatRupiah(activeOrder.baseAmountIdr)} + kode
									unik{" "}
									<strong className="font-bold text-text-strong">
										Rp {activeOrder.uniqueCode}
									</strong>{" "}
									agar pembayaran langsung cocok saat diverifikasi oleh Admin.
								</p>
								{copyErrorMsg && (
									<p className="mt-1.5 text-xs font-bold text-[var(--rk-warning-text)]">
										{copyErrorMsg}
									</p>
								)}
							</div>

							<p className="text-xs font-medium leading-relaxed text-text-muted">
								{catalog.paymentSettings?.qrisInstructions}
							</p>

							{activeOrder.status === "waiting_verification" ? (
								<Alert tone="success" title="Konfirmasi Pembayaran Diterima">
									<div className="space-y-2.5">
										<p>
											Pengirim:{" "}
											<strong className="font-bold">
												{activeOrder.payerName}
											</strong>
											. Admin sedang mencocokkan mutasi ShopeePay Partner
											senilai{" "}
											<strong className="font-bold tabular-nums">
												{formatRupiah(activeOrder.totalAmountIdr)}
											</strong>{" "}
											dan segera mengaktifkan akses Murid Pro akunmu.
										</p>
										{catalog.paymentSettings?.supportWhatsapp && (
											<a
												href={`https://wa.me/${catalog.paymentSettings.supportWhatsapp.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Halo Admin RoboKoding, saya sudah bayar QRIS untuk Invoice ${activeOrder.invoiceNumber} sebesar ${formatRupiah(activeOrder.totalAmountIdr)} atas nama ${activeOrder.payerName}.`)}`}
												target="_blank"
												rel="noreferrer"
												className={buttonVariants({
													variant: "primary",
													size: "sm",
												})}
											>
												Kirim Bukti Cepat via WhatsApp
											</a>
										)}
									</div>
								</Alert>
							) : (
								<form
									onSubmit={(e) => {
										e.preventDefault();
										submitPaymentMutation.mutate(activeOrder.id);
									}}
									className="space-y-3"
								>
									<Field>
										<FieldLabel htmlFor="qris-payer-name">
											Nama Pengirim (ShopeePay / m-Banking)
										</FieldLabel>
										<Input
											id="qris-payer-name"
											type="text"
											required
											minLength={2}
											maxLength={60}
											value={payerName}
											onChange={(e) => setPayerName(e.target.value)}
											placeholder="Nama sesuai akun pengirim"
										/>
									</Field>
									<Field>
										<FieldLabel htmlFor="qris-payer-note">
											Catatan / 4 Digit Referensi (Opsional)
										</FieldLabel>
										<Input
											id="qris-payer-note"
											type="text"
											maxLength={150}
											value={payerNote}
											onChange={(e) => setPayerNote(e.target.value)}
											placeholder="Contoh: Ref 4821"
										/>
									</Field>
									{submitError && <Alert tone="danger">{submitError}</Alert>}
									<Button
										type="submit"
										variant="primary"
										size="lg"
										disabled={submitPaymentMutation.isPending}
										className="w-full"
									>
										<CheckCircle2 className="h-4 w-4" aria-hidden="true" />
										<span>
											{submitPaymentMutation.isPending
												? "Mengirim Konfirmasi..."
												: "Saya Sudah Membayar via QRIS"}
										</span>
									</Button>
								</form>
							)}
						</div>
					</div>
				</Card>
			)}

			{selectedPlanIdForGuest && !accountData?.authenticated && (
				<Card className="mx-auto max-w-2xl p-5 sm:p-6 space-y-4">
					<div className="flex justify-center">
						<Badge variant="info">
							<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
							<span>
								Langkah 1 dari 2: Buat / Masuk Akun untuk Menerima Akses Murid
								Pro
							</span>
						</Badge>
					</div>
					<AuthFormsView
						localStudentTokens={localTokens}
						compactHeading
						embedded
						onAuthenticated={async () => {
							await refreshAll();
							const targetPlan = selectedPlanIdForGuest;
							setSelectedPlanIdForGuest(null);
							if (targetPlan) {
								createOrderMutation.mutate(targetPlan);
							}
						}}
					/>
				</Card>
			)}

			{orderError && (
				<div className="mx-auto max-w-2xl">
					<Alert tone="danger">{orderError}</Alert>
				</div>
			)}

			<section className="grid gap-6 md:grid-cols-12 items-stretch">
				<Card
					elevation="flat"
					className="md:col-span-5 flex flex-col justify-between p-6"
				>
					<div className="space-y-4">
						<div className="space-y-2">
							<Badge>Tanpa Kartu / Tanpa Daftar</Badge>
							<h2 className="font-display text-2xl font-bold text-text-strong">
								Coba Gratis
							</h2>
							<p className="font-display text-3xl font-bold text-text-strong tabular-nums">
								Rp 0
								<span className="text-sm font-medium text-text-muted">
									{" "}
									/ selamanya
								</span>
							</p>
						</div>
						<ul className="space-y-2.5 text-sm font-medium text-text-body">
							<li className="flex items-start gap-2">
								<Check
									className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
									aria-hidden="true"
								/>
								<span>
									Gratis{" "}
									<strong className="font-bold text-text-strong">
										1 Modul Pembuka
									</strong>{" "}
									sesuai kelas murid (Kelas 1–6)
								</span>
							</li>
							<li className="flex items-start gap-2">
								<Check
									className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
									aria-hidden="true"
								/>
								<span>
									<strong className="font-bold text-text-strong">
										Suara Natural Bibo HD
									</strong>{" "}
									aktif di modul gratis
								</span>
							</li>
							<li className="flex items-start gap-2">
								<Check
									className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
									aria-hidden="true"
								/>
								<span>Langsung main tanpa wajib daftar email</span>
							</li>
						</ul>
					</div>

					<Link
						to="/petualangan"
						className={buttonVariants({
							variant: "default",
							size: "lg",
							className: "mt-6 w-full",
						})}
					>
						Coba Modul Gratis
					</Link>
				</Card>

				{primaryPlan ? (
					<Card
						elevation="lifted"
						className="md:col-span-7 flex flex-col justify-between p-6 sm:p-7 ring-1 ring-[var(--rk-warning-line)]"
					>
						<div className="space-y-5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<Badge variant="warning">
									<Crown className="h-3.5 w-3.5" aria-hidden="true" />
									<span>{primaryPlan.badgeLabel ?? "Paket Murid"}</span>
								</Badge>
								<Badge className="tabular-nums">
									Aktif {primaryPlan.durationDays} hari
								</Badge>
							</div>

							<div>
								<h2 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
									{primaryPlan.name}
								</h2>
								<p className="mt-1.5 font-display text-4xl font-bold text-text-strong tabular-nums">
									{formatRupiah(primaryPlan.priceIdr)}
									<span className="text-sm font-medium text-text-muted">
										{" "}
										/ {primaryPlan.durationDays} hari
									</span>
								</p>
								<p className="mt-2 text-sm font-medium text-text-muted">
									{primaryPlan.description}
								</p>
							</div>

							<ul className="space-y-2.5 text-sm font-medium text-text-body">
								{primaryPlan.featuresJson.map((feat) => (
									<li key={feat} className="flex items-start gap-2.5">
										<Check
											className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
											aria-hidden="true"
										/>
										<span>{feat}</span>
									</li>
								))}
							</ul>
						</div>

						<Button
							variant="amber"
							size="lg"
							disabled={createOrderMutation.isPending}
							onClick={() => handleSelectPlan(primaryPlan.id)}
							className="mt-7 w-full"
						>
							<Crown className="h-4 w-4" aria-hidden="true" />
							<span>
								{createOrderMutation.isPending
									? "Menyiapkan QRIS..."
									: `Aktifkan ${primaryPlan.name} via QRIS`}
							</span>
						</Button>
					</Card>
				) : (
					<Card
						elevation="flat"
						className="md:col-span-7 flex items-center justify-center p-6 text-center"
					>
						<p className="text-sm font-medium text-text-muted">
							Paket Murid Pro sedang tidak aktif sementara. Silakan coba modul
							gratis atau hubungi Admin RoboKoding.
						</p>
					</Card>
				)}
			</section>

			{catalog.myOrders.length > 0 && (
				<Card className="overflow-hidden">
					<div className="border-b border-line-hair px-5 py-4">
						<h2 className="font-display text-xl font-bold text-text-strong">
							Riwayat Tagihan Akun Saya
						</h2>
					</div>
					<div className="overflow-x-auto">
						<table className="rk-table">
							<thead>
								<tr>
									<th>Invoice</th>
									<th>Paket</th>
									<th>Nominal Unik</th>
									<th>Status</th>
									<th>Aksi</th>
								</tr>
							</thead>
							<tbody>
								{catalog.myOrders.map((ord) => (
									<tr key={ord.id}>
										<td className="font-mono text-xs font-bold tabular-nums">
											{ord.invoiceNumber}
										</td>
										<td className="font-semibold text-text-strong">
											{ord.planName}
										</td>
										<td className="font-bold text-text-strong tabular-nums">
											{formatRupiah(ord.totalAmountIdr)}
										</td>
										<td>
											<Badge
												variant={
													ord.status === "paid"
														? "success"
														: ord.status === "waiting_verification"
															? "info"
															: ord.status === "rejected"
																? "destructive"
																: "warning"
												}
											>
												{ord.status === "paid"
													? "Lunas & Aktif"
													: ord.status === "waiting_verification"
														? "Menunggu Verifikasi"
														: ord.status === "rejected"
															? "Ditolak"
															: "Belum Dibayar"}
											</Badge>
										</td>
										<td>
											{(ord.status === "pending" ||
												ord.status === "waiting_verification") && (
												<Button
													size="xs"
													variant="link"
													onClick={() => setActiveOrderId(ord.id)}
												>
													Lihat QRIS
												</Button>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</Card>
			)}
		</main>
	);
}
