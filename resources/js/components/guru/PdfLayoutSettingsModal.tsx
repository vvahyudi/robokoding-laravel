import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "#/lib/use-server-fn";
import {
	AlignCenter,
	AlignLeft,
	FileDown,
	ImagePlus,
	LayoutTemplate,
	PenTool,
	RotateCcw,
	Save,
	Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Alert } from "#/components/ui/alert";
import { Button } from "#/components/ui/button";
import { Dialog } from "#/components/ui/dialog";
import { Field, FieldLabel, Input, Select } from "#/components/ui/input";
import { SegmentedControl } from "#/components/ui/segmented";
import { Switch } from "#/components/ui/switch";
import {
	compressLogoFileToDataUrl,
	DEFAULT_PDF_REPORT_CONFIG,
	PDF_ACCENT_PALETTES,
	type PdfReportConfig,
	saveStoredPdfReportConfig,
} from "#/lib/pdf-report";
import { savePdfReportConfigFn } from "#/server/saas-functions";

interface PdfLayoutSettingsModalProps {
	open: boolean;
	onClose: () => void;
	initialConfig: PdfReportConfig;
	onSaved: (config: PdfReportConfig) => void;
	onDownloadWithConfig?: (config: PdfReportConfig) => Promise<void>;
	rowCount?: number;
}

type SettingsTab = "kop" | "layout" | "signature";

export function PdfLayoutSettingsModal({
	open,
	onClose,
	initialConfig,
	onSaved,
	onDownloadWithConfig,
	rowCount = 0,
}: PdfLayoutSettingsModalProps) {
	const queryClient = useQueryClient();
	const saveConfigServer = useServerFn(savePdfReportConfigFn);

	const [tab, setTab] = useState<SettingsTab>("kop");
	const [draft, setDraft] = useState<PdfReportConfig>(initialConfig);
	const [statusMsg, setStatusMsg] = useState<string | null>(null);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [downloading, setDownloading] = useState(false);

	useEffect(() => {
		if (open) {
			setDraft(initialConfig);
			setStatusMsg(null);
			setErrorMsg(null);
		}
	}, [open, initialConfig]);

	const saveMutation = useMutation({
		mutationFn: async (cfg: PdfReportConfig) => {
			saveStoredPdfReportConfig(cfg);
			return saveConfigServer({ data: cfg });
		},
		onSuccess: async (res) => {
			setErrorMsg(null);
			onSaved(res.config);
			await queryClient.invalidateQueries({ queryKey: ["pdf-report-config"] });
		},
		onError: (err) => {
			onSaved(draft);
			setErrorMsg(
				err instanceof Error
					? `Tersimpan di perangkat ini (sinkronisasi cloud tertunda: ${err.message})`
					: "Tersimpan di perangkat ini. Koneksi cloud sedang terputus.",
			);
		},
	});

	const update = <K extends keyof PdfReportConfig>(
		key: K,
		value: PdfReportConfig[K],
	) => {
		setDraft((prev) => ({ ...prev, [key]: value }));
	};

	const updateColumn = (
		key: keyof PdfReportConfig["columns"],
		value: boolean,
	) => {
		setDraft((prev) => ({
			...prev,
			columns: { ...prev.columns, [key]: value },
		}));
	};

	const handleLogoUpload = async (
		side: "logoLeftDataUrl" | "logoRightDataUrl",
		file: File | undefined,
	) => {
		if (!file) return;
		try {
			setErrorMsg(null);
			const dataUrl = await compressLogoFileToDataUrl(file);
			update(side, dataUrl);
		} catch (err) {
			setErrorMsg(
				err instanceof Error ? err.message : "Gagal memproses file logo.",
			);
		}
	};

	const handleSaveOnly = async () => {
		setStatusMsg(null);
		try {
			await saveMutation.mutateAsync(draft);
			setStatusMsg("Pengaturan Kop & Layout PDF berhasil disimpan.");
		} catch {
			// handled by onError
		}
	};

	const handleSaveAndDownload = async () => {
		setStatusMsg(null);
		setDownloading(true);
		try {
			try {
				await saveMutation.mutateAsync(draft);
			} catch {
				// still proceed with local draft download
			}
			if (onDownloadWithConfig) {
				await onDownloadWithConfig(draft);
			}
			onClose();
		} finally {
			setDownloading(false);
		}
	};

	const accent = PDF_ACCENT_PALETTES[draft.accentTheme];

	return (
		<Dialog
			open={open}
			onClose={onClose}
			title="Pengaturan Kop & Layout PDF Nilai Ujian"
			description="Atur Kop Surat sekolah, ukuran kertas A4/F4, kolom tabel, dan tanda tangan resmi."
			size="2xl"
		>
			<div className="grid flex-1 gap-0 overflow-y-auto lg:grid-cols-12">
				<div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-line-hair p-5 space-y-5">
					<SegmentedControl
						ariaLabel="Pilih bagian pengaturan PDF"
						fullWidth
						value={tab}
						onChange={setTab}
						options={[
							{
								value: "kop",
								label: "Kop Surat",
								icon: <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />,
							},
							{
								value: "layout",
								label: "Kertas & Tabel",
								icon: (
									<LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
								),
							},
							{
								value: "signature",
								label: "Tanda Tangan",
								icon: <PenTool className="h-3.5 w-3.5" aria-hidden="true" />,
							},
						]}
					/>

					{tab === "kop" ? (
						<div className="space-y-4">
							<div className="rk-well flex items-center justify-between gap-3 px-4 py-3">
								<div>
									<p className="text-sm font-bold text-text-strong">
										Tampilkan Kop Surat Sekolah
									</p>
									<p className="text-xs text-text-muted">
										Header resmi di bagian paling atas halaman pertama PDF.
									</p>
								</div>
								<Switch
									aria-label="Tampilkan Kop Surat Sekolah"
									checked={draft.showKop}
									onCheckedChange={(checked) => update("showKop", checked)}
								/>
							</div>

							{draft.showKop && (
								<>
									<div className="grid grid-cols-2 gap-3">
										{(
											[
												{
													key: "logoLeftDataUrl",
													label: "Logo Kiri (Sekolah)",
												},
												{
													key: "logoRightDataUrl",
													label: "Logo Kanan (Opsional)",
												},
											] as const
										).map((slot) => {
											const value = draft[slot.key];
											return (
												<div
													key={slot.key}
													className="rk-well flex flex-col items-center justify-between gap-2 p-3 text-center"
												>
													<span className="text-xs font-bold text-text-muted">
														{slot.label}
													</span>
													{value ? (
														<div className="relative">
															<img
																src={value}
																alt={slot.label}
																width={56}
																height={56}
																data-qris-frame="true"
																className="h-14 w-14 rounded-lg border border-line-contour bg-white object-contain p-1"
															/>
															<Button
																variant="destructive"
																size="iconSm"
																onClick={() => update(slot.key, null)}
																aria-label={`Hapus ${slot.label}`}
																className="absolute -top-2 -right-2 h-6 w-6 min-h-0 rounded-full"
															>
																<Trash2
																	className="h-3 w-3"
																	aria-hidden="true"
																/>
															</Button>
														</div>
													) : (
														<div className="rk-sheet-flat flex h-14 w-14 items-center justify-center rounded-xl text-text-muted">
															<ImagePlus
																className="h-5 w-5"
																aria-hidden="true"
															/>
														</div>
													)}
													<label className="rk-btn rk-btn-xs cursor-pointer">
														<span>{value ? "Ganti" : "Pilih PNG/JPG"}</span>
														<input
															type="file"
															accept="image/png,image/jpeg,image/webp"
															className="hidden"
															onChange={(e) =>
																void handleLogoUpload(
																	slot.key,
																	e.target.files?.[0],
																)
															}
														/>
													</label>
												</div>
											);
										})}
									</div>

									<div className="space-y-3">
										<Field>
											<FieldLabel htmlFor="pdf-inst-line">
												Baris 1: Instansi / Dinas / Yayasan
											</FieldLabel>
											<Input
												id="pdf-inst-line"
												type="text"
												maxLength={120}
												value={draft.institutionLine}
												onChange={(e) =>
													update("institutionLine", e.target.value)
												}
												placeholder="PEMERINTAH KABUPATEN ... / YAYASAN ..."
											/>
										</Field>

										<Field>
											<FieldLabel htmlFor="pdf-school-name">
												Baris 2: Nama Sekolah (Cetak Tebal Besar)
											</FieldLabel>
											<Input
												id="pdf-school-name"
												type="text"
												maxLength={120}
												value={draft.schoolName}
												onChange={(e) => update("schoolName", e.target.value)}
												placeholder="SDN 01 NUSANTARA"
											/>
										</Field>

										<Field>
											<FieldLabel htmlFor="pdf-school-sub">
												Baris 3: Alamat, Telepon, Email / Website
											</FieldLabel>
											<Input
												id="pdf-school-sub"
												type="text"
												maxLength={200}
												value={draft.schoolSubtitle}
												onChange={(e) =>
													update("schoolSubtitle", e.target.value)
												}
												placeholder="Jl. Merdeka No. 12 · Telp. (021) 123456 · www.sekolah.sch.id"
											/>
										</Field>
									</div>

									<div className="grid gap-3 sm:grid-cols-2">
										<Field>
											<span className="text-xs font-bold text-text-strong">
												Posisi Teks Kop
											</span>
											<SegmentedControl
												ariaLabel="Posisi teks kop surat"
												fullWidth
												value={draft.kopAlign}
												onChange={(next) => update("kopAlign", next)}
												options={[
													{
														value: "center",
														label: "Tengah",
														icon: (
															<AlignCenter
																className="h-3.5 w-3.5"
																aria-hidden="true"
															/>
														),
													},
													{
														value: "left",
														label: "Rata Kiri",
														icon: (
															<AlignLeft
																className="h-3.5 w-3.5"
																aria-hidden="true"
															/>
														),
													},
												]}
											/>
										</Field>

										<Field>
											<FieldLabel htmlFor="pdf-kop-border">
												Garis Bawah Kop
											</FieldLabel>
											<Select
												id="pdf-kop-border"
												value={draft.kopBorderStyle}
												onChange={(e) =>
													update(
														"kopBorderStyle",
														e.target.value as PdfReportConfig["kopBorderStyle"],
													)
												}
											>
												<option value="double">Garis Ganda Resmi</option>
												<option value="single">Garis Tunggal Aksen</option>
												<option value="none">Tanpa Garis</option>
											</Select>
										</Field>
									</div>
								</>
							)}
						</div>
					) : tab === "layout" ? (
						<div className="space-y-4">
							<div className="space-y-3">
								<Field>
									<FieldLabel htmlFor="pdf-doc-title">
										Judul Dokumen Nilai
									</FieldLabel>
									<Input
										id="pdf-doc-title"
										type="text"
										maxLength={120}
										value={draft.documentTitle}
										onChange={(e) => update("documentTitle", e.target.value)}
									/>
								</Field>

								<div className="grid gap-3 sm:grid-cols-2">
									<Field>
										<FieldLabel htmlFor="pdf-subject">
											Mata Pelajaran / Ekskul
										</FieldLabel>
										<Input
											id="pdf-subject"
											type="text"
											maxLength={120}
											value={draft.subjectName}
											onChange={(e) => update("subjectName", e.target.value)}
										/>
									</Field>
									<Field>
										<FieldLabel htmlFor="pdf-period">
											Semester & Tahun Pelajaran
										</FieldLabel>
										<Input
											id="pdf-period"
											type="text"
											maxLength={120}
											value={draft.academicPeriod}
											onChange={(e) => update("academicPeriod", e.target.value)}
										/>
									</Field>
								</div>
							</div>

							<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
								<Field>
									<FieldLabel htmlFor="pdf-paper">Ukuran Kertas</FieldLabel>
									<Select
										id="pdf-paper"
										value={draft.paperSize}
										onChange={(e) =>
											update(
												"paperSize",
												e.target.value as PdfReportConfig["paperSize"],
											)
										}
									>
										<option value="a4">A4 (210×297)</option>
										<option value="f4">F4 / Folio</option>
										<option value="letter">Letter</option>
									</Select>
								</Field>

								<Field>
									<FieldLabel htmlFor="pdf-orient">Orientasi</FieldLabel>
									<Select
										id="pdf-orient"
										value={draft.orientation}
										onChange={(e) =>
											update(
												"orientation",
												e.target.value as PdfReportConfig["orientation"],
											)
										}
									>
										<option value="portrait">Portrait (Tegak)</option>
										<option value="landscape">Landscape (Lebar)</option>
									</Select>
								</Field>

								<Field>
									<FieldLabel htmlFor="pdf-font">Ukuran Teks</FieldLabel>
									<Select
										id="pdf-font"
										value={draft.fontSize}
										onChange={(e) =>
											update(
												"fontSize",
												e.target.value as PdfReportConfig["fontSize"],
											)
										}
									>
										<option value="sm">Kecil (8pt)</option>
										<option value="md">Normal (9pt)</option>
										<option value="lg">Besar (10pt)</option>
									</Select>
								</Field>

								<Field>
									<FieldLabel htmlFor="pdf-margin">
										Margin ({draft.marginMm} mm)
									</FieldLabel>
									<input
										id="pdf-margin"
										type="range"
										min={10}
										max={25}
										value={draft.marginMm}
										onChange={(e) => update("marginMm", Number(e.target.value))}
										className="mt-2.5 w-full accent-[var(--rk-primary)]"
									/>
								</Field>
							</div>

							<Field>
								<span className="text-xs font-bold text-text-strong">
									Warna Header Tabel
								</span>
								<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
									{(
										Object.entries(PDF_ACCENT_PALETTES) as Array<
											[
												PdfReportConfig["accentTheme"],
												(typeof PDF_ACCENT_PALETTES)["sky"],
											]
										>
									).map(([id, pal]) => {
										const active = draft.accentTheme === id;
										return (
											<button
												key={id}
												type="button"
												aria-pressed={active}
												onClick={() => update("accentTheme", id)}
												className={`rk-btn rk-btn-sm justify-start ${
													active
														? "ring-2 ring-[var(--rk-focus)]"
														: "opacity-85 hover:opacity-100"
												}`}
											>
												<span
													className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
													style={{ backgroundColor: pal.hex }}
												/>
												<span className="truncate">{pal.label}</span>
											</button>
										);
									})}
								</div>
							</Field>

							<div className="rk-well space-y-3 p-3.5">
								<div className="flex items-center justify-between gap-2">
									<span className="text-xs font-bold text-text-strong">
										Tampilkan Ringkasan Statistik di Atas Tabel
									</span>
									<Switch
										aria-label="Tampilkan Ringkasan Statistik di Atas Tabel"
										checked={draft.showSummaryStrip}
										onCheckedChange={(checked) =>
											update("showSummaryStrip", checked)
										}
									/>
								</div>

								<div className="border-t border-line-hair pt-2.5">
									<p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-text-muted">
										Kolom Tabel yang Ditampilkan
									</p>
									<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
										{(
											[
												{ key: "grade", label: "Kelas & Fase" },
												{ key: "classCode", label: "Kode Kelas" },
												{ key: "levelTitle", label: "Soal Ujian" },
												{ key: "progress", label: "Status / Progres" },
												{ key: "duration", label: "Durasi" },
												{ key: "teacherNote", label: "Catatan Guru" },
												{ key: "examDate", label: "Tanggal Ujian" },
											] as const
										).map((col) => (
											<label
												key={col.key}
												className="inline-flex items-center gap-2 text-xs font-semibold text-text-body"
											>
												<input
													type="checkbox"
													checked={draft.columns[col.key]}
													onChange={(e) =>
														updateColumn(col.key, e.target.checked)
													}
													className="h-4 w-4 accent-[var(--rk-primary)]"
												/>
												<span>{col.label}</span>
											</label>
										))}
									</div>
								</div>
							</div>
						</div>
					) : (
						<div className="space-y-4">
							<div className="rk-well flex items-center justify-between gap-3 px-4 py-3">
								<div>
									<p className="text-sm font-bold text-text-strong">
										Tampilkan Blok Tanda Tangan Resmi
									</p>
									<p className="text-xs text-text-muted">
										Area pengesahan guru dan kepala sekolah di bagian bawah
										dokumen.
									</p>
								</div>
								<Switch
									aria-label="Tampilkan Blok Tanda Tangan Resmi"
									checked={draft.showSignature}
									onCheckedChange={(checked) =>
										update("showSignature", checked)
									}
								/>
							</div>

							{draft.showSignature && (
								<>
									<Field>
										<FieldLabel htmlFor="pdf-sig-city">
											Kota / Kabupaten Cetak (Tanggal otomatis hari ini)
										</FieldLabel>
										<Input
											id="pdf-sig-city"
											type="text"
											maxLength={60}
											value={draft.signatureCity}
											onChange={(e) => update("signatureCity", e.target.value)}
											placeholder="Jakarta"
										/>
									</Field>

									<div className="rk-well p-3.5 space-y-2.5">
										<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
											Sisi Kanan: Guru Pengampu
										</p>
										<div className="grid gap-2.5 sm:grid-cols-2">
											<Field>
												<FieldLabel htmlFor="pdf-teacher-role">
													Jabatan Guru
												</FieldLabel>
												<Input
													id="pdf-teacher-role"
													type="text"
													maxLength={80}
													value={draft.teacherRole}
													onChange={(e) =>
														update("teacherRole", e.target.value)
													}
													placeholder="Guru Mata Pelajaran"
												/>
											</Field>
											<Field>
												<FieldLabel htmlFor="pdf-teacher-name">
													Nama Lengkap Guru
												</FieldLabel>
												<Input
													id="pdf-teacher-name"
													type="text"
													maxLength={80}
													value={draft.teacherName}
													onChange={(e) =>
														update("teacherName", e.target.value)
													}
													placeholder="Nama Lengkap Guru, S.Pd."
												/>
											</Field>
										</div>
										<Field>
											<FieldLabel htmlFor="pdf-teacher-nip">
												NIP / NIY Guru (Opsional)
											</FieldLabel>
											<Input
												id="pdf-teacher-nip"
												type="text"
												maxLength={40}
												value={draft.teacherNip}
												onChange={(e) => update("teacherNip", e.target.value)}
												placeholder="NIP / NIY (opsional)"
												className="font-mono"
											/>
										</Field>
									</div>

									<div className="rk-well p-3.5 space-y-2.5">
										<div className="flex items-center justify-between gap-2">
											<span className="text-xs font-bold uppercase tracking-wide text-text-muted">
												Sisi Kiri: Mengetahui Kepala Sekolah
											</span>
											<Switch
												aria-label="Tampilkan tanda tangan kepala sekolah"
												checked={draft.showPrincipalSignature}
												onCheckedChange={(checked) =>
													update("showPrincipalSignature", checked)
												}
											/>
										</div>

										{draft.showPrincipalSignature && (
											<>
												<div className="grid gap-2.5 sm:grid-cols-2">
													<Field>
														<FieldLabel htmlFor="pdf-principal-role">
															Jabatan Kepala Sekolah
														</FieldLabel>
														<Input
															id="pdf-principal-role"
															type="text"
															maxLength={80}
															value={draft.principalRole}
															onChange={(e) =>
																update("principalRole", e.target.value)
															}
															placeholder="Mengetahui, Kepala Sekolah"
														/>
													</Field>
													<Field>
														<FieldLabel htmlFor="pdf-principal-name">
															Nama Kepala Sekolah
														</FieldLabel>
														<Input
															id="pdf-principal-name"
															type="text"
															maxLength={80}
															value={draft.principalName}
															onChange={(e) =>
																update("principalName", e.target.value)
															}
															placeholder="Nama Kepala Sekolah, M.Pd."
														/>
													</Field>
												</div>
												<Field>
													<FieldLabel htmlFor="pdf-principal-nip">
														NIP / NIY Kepala Sekolah (Opsional)
													</FieldLabel>
													<Input
														id="pdf-principal-nip"
														type="text"
														maxLength={40}
														value={draft.principalNip}
														onChange={(e) =>
															update("principalNip", e.target.value)
														}
														placeholder="NIP / NIY Kepala Sekolah (opsional)"
														className="font-mono"
													/>
												</Field>
											</>
										)}
									</div>
								</>
							)}
						</div>
					)}

					{statusMsg && <Alert tone="success">{statusMsg}</Alert>}
					{errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
				</div>

				<div className="lg:col-span-5 flex flex-col items-center justify-start bg-surface-tray p-5 space-y-3">
					<div className="flex w-full items-center justify-between text-xs font-bold text-text-muted">
						<span>
							Pratinjau Kertas ({draft.paperSize.toUpperCase()} ·{" "}
							{draft.orientation})
						</span>
						<Button
							variant="ghost"
							size="xs"
							onClick={() => setDraft(DEFAULT_PDF_REPORT_CONFIG)}
						>
							<RotateCcw className="h-3 w-3" aria-hidden="true" />
							<span>Reset</span>
						</Button>
					</div>

					{/* Paper sheet preview stays white to mirror real printed A4/F4 output */}
					<div
						data-qris-frame="true"
						className={`w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-md transition-all duration-200 ${
							draft.orientation === "landscape"
								? "aspect-[297/210] max-w-[380px]"
								: "aspect-[210/297] max-w-[310px]"
						}`}
						style={{
							padding: `${Math.max(10, Math.round(draft.marginMm * 0.9))}px`,
						}}
					>
						<div className="flex h-full flex-col justify-between text-[7px] leading-tight">
							<div className="space-y-2">
								{draft.showKop && (
									<div className="space-y-1">
										<div className="flex items-center gap-2">
											{draft.logoLeftDataUrl && (
												<img
													src={draft.logoLeftDataUrl}
													alt="Logo kiri"
													width={32}
													height={32}
													className="h-8 w-8 shrink-0 object-contain"
												/>
											)}
											<div
												className={`min-w-0 flex-1 ${
													draft.kopAlign === "center"
														? "text-center"
														: "text-left"
												}`}
											>
												{draft.institutionLine && (
													<p className="truncate text-[6.5px] font-bold uppercase text-slate-600">
														{draft.institutionLine}
													</p>
												)}
												<p className="truncate text-[9px] font-black uppercase text-slate-900">
													{draft.schoolName || "NAMA SEKOLAH"}
												</p>
												{draft.schoolSubtitle && (
													<p className="truncate text-[6px] text-slate-500">
														{draft.schoolSubtitle}
													</p>
												)}
											</div>
											{draft.logoRightDataUrl && (
												<img
													src={draft.logoRightDataUrl}
													alt="Logo kanan"
													width={32}
													height={32}
													className="h-8 w-8 shrink-0 object-contain"
												/>
											)}
										</div>
										{draft.kopBorderStyle === "double" && (
											<div className="space-y-[1.5px]">
												<div className="h-[1.5px] w-full bg-slate-900" />
												<div className="h-[0.5px] w-full bg-slate-900" />
											</div>
										)}
										{draft.kopBorderStyle === "single" && (
											<div
												className="h-[1.2px] w-full"
												style={{ backgroundColor: accent.hex }}
											/>
										)}
									</div>
								)}

								<div className="text-center space-y-1 pt-0.5">
									<p className="text-[8px] font-extrabold uppercase text-slate-900">
										{draft.documentTitle || "DAFTAR NILAI UJIAN PRAKTIK"}
									</p>
									<div>
										<span
											className="inline-block rounded border px-2 py-0.5 text-[6.5px] font-extrabold uppercase tracking-wide"
											style={{
												backgroundColor: `rgb(${accent.lightRgb.join(",")})`,
												borderColor: accent.hex,
												color: accent.hex,
											}}
										>
											KELAS 1
										</span>
									</div>
									<p className="truncate text-[6px] text-slate-500">
										{[draft.subjectName, draft.academicPeriod]
											.filter(Boolean)
											.join(" · ")}
									</p>
								</div>

								{draft.showSummaryStrip && (
									<div className="grid grid-cols-4 gap-1">
										{["Peserta", "Rata-rata", "Tuntas", "Tertinggi"].map(
											(lbl) => (
												<div
													key={lbl}
													className="rounded border border-slate-200 px-1 py-0.5"
													style={{
														backgroundColor: `rgb(${accent.lightRgb.join(",")})`,
													}}
												>
													<p className="text-[5px] text-slate-500">{lbl}</p>
													<p className="text-[7px] font-extrabold text-slate-900">
														{lbl === "Peserta"
															? `${rowCount || 24}`
															: lbl === "Rata-rata"
																? "92.5"
																: lbl === "Tuntas"
																	? "95%"
																	: "100"}
													</p>
												</div>
											),
										)}
									</div>
								)}

								<div className="overflow-hidden rounded border border-slate-200">
									<div
										className="flex items-center gap-1 px-1.5 py-1 text-[5.5px] font-bold text-white"
										style={{ backgroundColor: accent.hex }}
									>
										<span className="w-3">No</span>
										<span className="flex-1">Nama Siswa</span>
										{draft.columns.grade && <span>Kls</span>}
										{draft.columns.levelTitle && (
											<span className="flex-1">Soal</span>
										)}
										<span>Nilai</span>
										<span>Pred</span>
									</div>
									{[
										{ n: "1", name: "Aqeel", g: "1", s: "98", p: "A" },
										{ n: "2", name: "Aisyah", g: "2", s: "90", p: "A" },
										{ n: "3", name: "Bima", g: "3", s: "84", p: "B" },
									].map((r, i) => (
										<div
											key={r.n}
											className={`flex items-center gap-1 border-t border-slate-100 px-1.5 py-0.5 text-[5.5px] text-slate-700 ${
												i % 2 === 1 ? "bg-slate-50" : "bg-white"
											}`}
										>
											<span className="w-3">{r.n}</span>
											<span className="flex-1 font-semibold">{r.name}</span>
											{draft.columns.grade && <span>Kls {r.g}</span>}
											{draft.columns.levelTitle && (
												<span className="flex-1 truncate">Misi Robot</span>
											)}
											<span className="font-bold">{r.s}</span>
											<span className="font-bold text-emerald-700">{r.p}</span>
										</div>
									))}
								</div>
							</div>

							{draft.showSignature && (
								<div className="grid grid-cols-2 gap-3 pt-2 text-center text-[5.5px] text-slate-700">
									<div>
										{draft.showPrincipalSignature && (
											<>
												<p className="whitespace-pre-line">
													{draft.principalRole || "Mengetahui,\nKepala Sekolah"}
												</p>
												<p className="mt-4 font-bold underline">
													{draft.principalName ||
														"( ........................ )"}
												</p>
											</>
										)}
									</div>
									<div>
										<p>{draft.signatureCity || "Jakarta"}, ...</p>
										<p>{draft.teacherRole || "Guru Mata Pelajaran"}</p>
										<p className="mt-3.5 font-bold underline">
											{draft.teacherName || "( ........................ )"}
										</p>
									</div>
								</div>
							)}
						</div>
					</div>

					<p className="text-center text-xs text-text-muted">
						Pengaturan Kop & Layout otomatis tersimpan ke akun Super Admin.
					</p>
				</div>
			</div>

			<div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line-hair bg-surface-tray px-5 py-3.5">
				<Button variant="default" size="sm" onClick={onClose}>
					Batal
				</Button>

				<div className="flex flex-wrap items-center gap-2">
					<Button
						variant="default"
						size="sm"
						disabled={saveMutation.isPending || downloading}
						onClick={() => void handleSaveOnly()}
					>
						<Save className="h-4 w-4" aria-hidden="true" />
						<span>
							{saveMutation.isPending ? "Menyimpan..." : "Simpan Pengaturan"}
						</span>
					</Button>

					{onDownloadWithConfig && (
						<Button
							variant="sky"
							size="sm"
							disabled={rowCount === 0 || downloading}
							onClick={() => void handleSaveAndDownload()}
						>
							<FileDown className="h-4 w-4" aria-hidden="true" />
							<span>
								{downloading ? "Membuat PDF..." : "Simpan & Unduh PDF"}
							</span>
						</Button>
					)}
				</div>
			</div>
		</Dialog>
	);
}
