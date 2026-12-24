import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	type ColumnFiltersState,
	columnFacetingFeature,
	columnFilteringFeature,
	createColumnHelper,
	createFacetedRowModel,
	createFacetedUniqueValues,
	createFilteredRowModel,
	createSortedRowModel,
	filterFn_equalsString,
	filterFn_includesString,
	filterFn_weakEquals,
	globalFilteringFeature,
	rowSortingFeature,
	type SortingState,
	sortFn_alphanumeric,
	sortFn_basic,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import {
	ArrowUpDown,
	CheckCircle2,
	ClipboardList,
	Download,
	FileDown,
	Play,
	Search,
	SlidersHorizontal,
	Timer,
	Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { ConfirmDialog } from "#/components/ui/dialog";
import { Input, Select } from "#/components/ui/input";
import {
	downloadExamResultsPdf,
	getStoredPdfReportConfig,
	type PdfReportConfig,
	saveStoredPdfReportConfig,
} from "#/lib/pdf-report";
import { pdfReportConfigQueryOptions } from "#/lib/query-options";
import { PHASE_META } from "#/lib/types";
import {
	deleteExamResultFn,
	type TeacherExamResultRow,
} from "#/server/functions";
import { PdfLayoutSettingsModal } from "./PdfLayoutSettingsModal";

const examTableFeatures = tableFeatures({
	columnFilteringFeature,
	globalFilteringFeature,
	filteredRowModel: createFilteredRowModel(),
	filterFns: {
		includesString: filterFn_includesString,
		equalsString: filterFn_equalsString,
		weakEquals: filterFn_weakEquals,
	},
	columnFacetingFeature,
	facetedRowModel: createFacetedRowModel(),
	facetedUniqueValues: createFacetedUniqueValues(),
	rowSortingFeature,
	sortedRowModel: createSortedRowModel(),
	sortFns: {
		alphanumeric: sortFn_alphanumeric,
		basic: sortFn_basic,
	},
});

const helper = createColumnHelper<
	typeof examTableFeatures,
	TeacherExamResultRow
>();

const EMPTY_EXAMS: TeacherExamResultRow[] = [];

function formatDurationShort(sec: number): string {
	const m = Math.floor(sec / 60);
	const s = sec % 60;
	return `${m}m ${String(s).padStart(2, "0")}d`;
}

function predicateBadgeVariant(
	pred: string,
): "success" | "info" | "warning" | "destructive" {
	switch (pred) {
		case "A":
			return "success";
		case "B":
			return "info";
		case "C":
			return "warning";
		default:
			return "destructive";
	}
}

export function ExamResultsTable({
	examResults,
}: {
	examResults: TeacherExamResultRow[];
}) {
	const queryClient = useQueryClient();
	const deleteExam = useServerFn(deleteExamResultFn);

	const [sorting, setSorting] = useState<SortingState>([
		{ id: "createdAt", desc: true },
	]);
	const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
	const [globalFilter, setGlobalFilter] = useState("");
	const [pdfConfig, setPdfConfig] = useState<PdfReportConfig>(() =>
		getStoredPdfReportConfig(),
	);
	const [pdfModalOpen, setPdfModalOpen] = useState(false);
	const [exportingPdf, setExportingPdf] = useState(false);
	const [pdfError, setPdfError] = useState<string | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<TeacherExamResultRow | null>(
		null,
	);

	const pdfConfigQuery = useQuery(pdfReportConfigQueryOptions());

	useEffect(() => {
		if (pdfConfigQuery.data?.config) {
			setPdfConfig(pdfConfigQuery.data.config);
			saveStoredPdfReportConfig(pdfConfigQuery.data.config);
		}
	}, [pdfConfigQuery.data?.config]);

	const deleteMutation = useMutation({
		mutationFn: async (id: string) => deleteExam({ data: { id } }),
		onSuccess: async () => {
			setDeleteTarget(null);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
			]);
		},
	});

	const columns = useMemo(
		() =>
			helper.columns([
				helper.accessor("studentName", {
					header: "Nama Siswa",
					filterFn: "includesString",
					sortFn: "alphanumeric",
					cell: ({ row }) => (
						<div>
							<p className="font-bold text-text-strong">
								{row.original.studentName}
							</p>
							<p className="text-xs font-medium text-text-muted">
								Kelas {row.original.grade} · {row.original.classCode}
							</p>
						</div>
					),
				}),
				helper.accessor("grade", {
					header: "Kelas",
					filterFn: "weakEquals",
					sortFn: "basic",
					cell: ({ row }) => (
						<span className={PHASE_META[row.original.phase].badgeClass}>
							Kls {row.original.grade} · Fase {row.original.phase}
						</span>
					),
				}),
				helper.accessor("levelTitle", {
					header: "Soal Ujian",
					filterFn: "includesString",
					sortFn: "alphanumeric",
					cell: ({ row }) => (
						<div className="max-w-[230px]">
							<p className="truncate font-bold text-text-strong">
								{row.original.levelTitle}
							</p>
							<p
								className="truncate text-xs font-medium text-text-muted"
								title={row.original.summaryNote}
							>
								{row.original.summaryNote}
							</p>
							{row.original.teacherNote && (
								<p className="mt-0.5 truncate text-xs font-semibold text-[var(--rk-info-text)]">
									Catatan: {row.original.teacherNote}
								</p>
							)}
						</div>
					),
				}),
				helper.accessor("progressPercent", {
					header: "Status & Progres",
					sortFn: "basic",
					cell: ({ row }) => {
						const r = row.original;
						return (
							<div className="space-y-1">
								{r.completedGoal ? (
									<Badge variant="success">
										<CheckCircle2 className="h-3 w-3" aria-hidden="true" />
										<span>Tuntas (100%)</span>
									</Badge>
								) : (
									<Badge variant="warning">
										<Timer className="h-3 w-3" aria-hidden="true" />
										<span>Progres {r.progressPercent}%</span>
									</Badge>
								)}
								<p className="text-xs font-medium text-text-muted tabular-nums">
									Waktu: {formatDurationShort(r.timeTakenSeconds)}
								</p>
							</div>
						);
					},
				}),
				helper.accessor("score", {
					header: "Nilai & Predikat",
					sortFn: "basic",
					cell: ({ row }) => (
						<div className="flex items-center gap-2">
							<span className="font-display text-xl font-bold text-text-strong tabular-nums">
								{row.original.score}
							</span>
							<Badge variant={predicateBadgeVariant(row.original.predicate)}>
								{row.original.predicate}
							</Badge>
						</div>
					),
				}),
				helper.accessor("createdAt", {
					header: "Waktu Ujian",
					sortFn: "alphanumeric",
					cell: ({ getValue }) => (
						<span className="text-xs font-medium text-text-muted tabular-nums">
							{new Intl.DateTimeFormat("id-ID", {
								day: "2-digit",
								month: "short",
								hour: "2-digit",
								minute: "2-digit",
							}).format(new Date(getValue()))}
						</span>
					),
				}),
				helper.display({
					id: "actions",
					header: "Aksi",
					cell: ({ row }) => (
						<Button
							variant="ghost"
							size="iconSm"
							disabled={deleteMutation.isPending}
							onClick={() => setDeleteTarget(row.original)}
							aria-label={`Hapus nilai ujian ${row.original.studentName}`}
							title={`Hapus nilai ujian ${row.original.studentName}`}
							className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
						>
							<Trash2 className="h-4 w-4" aria-hidden="true" />
						</Button>
					),
				}),
			]),
		[deleteMutation.isPending],
	);

	const data = examResults.length > 0 ? examResults : EMPTY_EXAMS;

	const table = useTable({
		features: examTableFeatures,
		data,
		columns,
		getRowId: (row) => row.id,
		state: {
			sorting,
			columnFilters,
			globalFilter,
		},
		onSortingChange: setSorting,
		onColumnFiltersChange: setColumnFilters,
		onGlobalFilterChange: setGlobalFilter,
		globalFilterFn: "includesString",
	});

	const rows = table.getRowModel().rows;
	const avgScore =
		rows.length > 0
			? (
					rows.reduce((sum, r) => sum + r.original.score, 0) / rows.length
				).toFixed(1)
			: "0.0";
	const partialGradedCount = rows.filter(
		(r) => !r.original.completedGoal,
	).length;

	const handleExportCsv = () => {
		const headers = [
			"Nama Siswa",
			"Kelas",
			"Fase",
			"Kode Kelas",
			"Soal Ujian",
			"Status",
			"Progres (%)",
			"Waktu Pakai (detik)",
			"Nilai Akhir",
			"Predikat",
			"Ringkasan Penilaian",
			"Catatan Guru",
			"Tanggal",
		];
		const escapeCsv = (val: string | number) =>
			`"${String(val).replace(/"/g, '""')}"`;
		const lines = [
			headers.map(escapeCsv).join(","),
			...rows.map((r) => {
				const d = r.original;
				return [
					d.studentName,
					d.grade,
					d.phase,
					d.classCode,
					d.levelTitle,
					d.completedGoal ? "Tuntas" : "Waktu Habis (Dinilai Progres)",
					d.progressPercent,
					d.timeTakenSeconds,
					d.score,
					d.predicate,
					d.summaryNote,
					d.teacherNote ?? "",
					d.createdAt,
				]
					.map(escapeCsv)
					.join(",");
			}),
		];
		const blob = new Blob([lines.join("\n")], {
			type: "text/csv;charset=utf-8;",
		});
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `nilai-ujian-praktik-robokoding-${new Date().toISOString().slice(0, 10)}.csv`;
		a.click();
		URL.revokeObjectURL(url);
	};

	const handleExportPdf = async (configOverride?: PdfReportConfig) => {
		if (rows.length === 0) return;
		setPdfError(null);
		setExportingPdf(true);
		try {
			await downloadExamResultsPdf(
				rows.map((r) => r.original),
				configOverride ?? pdfConfig,
			);
		} catch (err) {
			setPdfError(
				err instanceof Error
					? err.message
					: "Gagal membuat file PDF. Coba lagi sebentar.",
			);
		} finally {
			setExportingPdf(false);
		}
	};

	return (
		<div className="space-y-5">
			<div className="grid gap-3 sm:grid-cols-4">
				<Card className="p-4">
					<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
						Peserta Ujian
					</p>
					<p className="mt-1 font-display text-3xl font-bold text-text-strong tabular-nums">
						{rows.length}
					</p>
				</Card>
				<Card className="p-4">
					<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
						Rata-rata Nilai
					</p>
					<p className="mt-1 font-display text-3xl font-bold text-text-strong tabular-nums">
						{avgScore}
					</p>
				</Card>
				<Card className="p-4">
					<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
						Dinilai Progres Parsial
					</p>
					<p className="mt-1 font-display text-3xl font-bold text-text-strong tabular-nums">
						{partialGradedCount}
					</p>
				</Card>
				<Card className="flex items-center justify-center p-3">
					<Link
						to="/ujian"
						className={buttonVariants({
							variant: "primary",
							size: "lg",
							className: "w-full",
						})}
					>
						<Play className="h-4 w-4 fill-current" aria-hidden="true" />
						<span>Mulai Ruang Ujian</span>
					</Link>
				</Card>
			</div>

			<Card className="flex flex-wrap items-center justify-between gap-3 p-4">
				<div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
					<div className="relative flex-1 min-w-[180px] max-w-xs">
						<label htmlFor="exam-search-input" className="sr-only">
							Cari nama siswa atau soal ujian
						</label>
						<Search
							className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
							aria-hidden="true"
						/>
						<Input
							id="exam-search-input"
							type="search"
							value={globalFilter}
							onChange={(e) => setGlobalFilter(e.target.value)}
							placeholder="Cari nama siswa atau soal..."
							className="pl-9"
						/>
					</div>

					<div className="w-40">
						<label htmlFor="exam-grade-filter" className="sr-only">
							Filter Kelas Ujian
						</label>
						<Select
							id="exam-grade-filter"
							value={
								(table.getColumn("grade")?.getFilterValue() as
									| string
									| undefined) ?? ""
							}
							onChange={(e) =>
								table
									.getColumn("grade")
									?.setFilterValue(e.target.value || undefined)
							}
						>
							<option value="">Semua Kelas</option>
							{[1, 2, 3, 4, 5, 6].map((g) => (
								<option key={g} value={String(g)}>
									Kelas {g}
								</option>
							))}
						</Select>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Button
						variant="default"
						size="sm"
						onClick={() => setPdfModalOpen(true)}
						title="Atur Kop Surat, ukuran kertas A4/F4, kolom tabel, dan tanda tangan PDF"
					>
						<SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
						<span>Atur Layout PDF</span>
					</Button>

					<Button
						variant="sky"
						size="sm"
						disabled={rows.length === 0 || exportingPdf}
						onClick={() => void handleExportPdf()}
					>
						<FileDown className="h-4 w-4" aria-hidden="true" />
						<span>{exportingPdf ? "Membuat PDF..." : "Unduh PDF"}</span>
					</Button>

					<Button
						variant="default"
						size="sm"
						disabled={rows.length === 0}
						onClick={handleExportCsv}
					>
						<Download className="h-4 w-4" aria-hidden="true" />
						<span>CSV</span>
					</Button>
				</div>
			</Card>

			{pdfError && <Alert tone="danger">{pdfError}</Alert>}

			<Card className="overflow-hidden">
				<div className="overflow-x-auto">
					<table className="rk-table min-w-[820px]">
						<thead>
							{table.getHeaderGroups().map((group) => (
								<tr key={group.id}>
									{group.headers.map((header) => (
										<th key={header.id}>
											{header.isPlaceholder ? null : header.column.getCanSort() ? (
												<button
													type="button"
													onClick={header.column.getToggleSortingHandler()}
													className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold text-text-muted hover:text-text-strong"
												>
													<table.FlexRender header={header} />
													<ArrowUpDown
														className="h-3.5 w-3.5 shrink-0 opacity-60"
														aria-hidden="true"
													/>
												</button>
											) : (
												<table.FlexRender header={header} />
											)}
										</th>
									))}
								</tr>
							))}
						</thead>
						<tbody>
							{rows.length === 0 ? (
								<tr>
									<td
										colSpan={columns.length}
										className="px-6 py-10 text-center"
									>
										<ClipboardList
											className="mx-auto h-8 w-8 text-text-muted opacity-50"
											aria-hidden="true"
										/>
										<p className="mt-2 font-semibold text-text-muted">
											Belum ada data nilai Ujian Praktik. Buka Ruang Ujian untuk
											memulai penilaian siswa.
										</p>
									</td>
								</tr>
							) : (
								rows.map((row) => (
									<tr key={row.id}>
										{row.getAllCells().map((cell) => (
											<td key={cell.id}>
												<table.FlexRender cell={cell} />
											</td>
										))}
									</tr>
								))
							)}
						</tbody>
					</table>
				</div>
			</Card>

			<ConfirmDialog
				open={deleteTarget !== null}
				onClose={() => setDeleteTarget(null)}
				onConfirm={() => {
					if (!deleteTarget) return;
					deleteMutation.mutate(deleteTarget.id);
				}}
				title="Hapus Nilai Ujian Praktik"
				description={
					deleteTarget
						? `Hapus riwayat nilai ujian praktik "${deleteTarget.studentName}" pada soal "${deleteTarget.levelTitle}" secara permanen?`
						: ""
				}
				confirmLabel="Hapus Nilai"
				destructive
				pending={deleteMutation.isPending}
			/>

			<PdfLayoutSettingsModal
				open={pdfModalOpen}
				onClose={() => setPdfModalOpen(false)}
				initialConfig={pdfConfig}
				onSaved={(next) => setPdfConfig(next)}
				onDownloadWithConfig={async (next) => {
					setPdfConfig(next);
					await handleExportPdf(next);
				}}
				rowCount={rows.length}
			/>
		</div>
	);
}
