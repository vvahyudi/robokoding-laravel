import { useMutation, useQueryClient } from "@tanstack/react-query";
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
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	RotateCcw,
	Search,
	Star,
	Trash2,
	Users,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { ConfirmDialog } from "#/components/ui/dialog";
import { Field, FieldLabel, Input, Select } from "#/components/ui/input";
import { removeSavedStudentProfile } from "#/lib/student-session";
import { PHASE_META } from "#/lib/types";
import { deleteStudentsFn, type TeacherStudentRow } from "#/server/functions";

const studentTableFeatures = tableFeatures({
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
	typeof studentTableFeatures,
	TeacherStudentRow
>();

const EMPTY_STUDENTS: TeacherStudentRow[] = [];

function formatRelativeDate(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "-";
	return new Intl.DateTimeFormat("id-ID", {
		day: "2-digit",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	}).format(d);
}

export function StudentProgressTable({
	students,
}: {
	students: TeacherStudentRow[];
}) {
	const queryClient = useQueryClient();
	const deleteStudents = useServerFn(deleteStudentsFn);

	const data = students.length > 0 ? students : EMPTY_STUDENTS;
	const [sorting, setSorting] = useState<SortingState>([
		{ id: "totalStars", desc: true },
	]);
	const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
	const [globalFilter, setGlobalFilter] = useState("");
	const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
	const [confirmTarget, setConfirmTarget] = useState<{
		ids: string[];
		names: string[];
		modeLabel: string;
	} | null>(null);
	const [deleteExamHistory, setDeleteExamHistory] = useState(true);

	const deleteMutation = useMutation({
		mutationFn: async (input: { ids: string[]; deleteExamHistory: boolean }) =>
			deleteStudents({ data: input }),
		onSuccess: async (res, vars) => {
			for (const tok of res.deletedTokens) {
				removeSavedStudentProfile(tok);
			}
			setSelectedIds((prev) => {
				const next = new Set(prev);
				for (const id of vars.ids) next.delete(id);
				return next;
			});
			setConfirmTarget(null);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
				queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
			]);
		},
	});

	const toggleRowSelected = useCallback((id: string) => {
		setSelectedIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			return next;
		});
	}, []);

	const studentColumns = useMemo(
		() =>
			helper.columns([
				helper.display({
					id: "select",
					header: () => <span className="sr-only">Pilih</span>,
					cell: ({ row }) => (
						<input
							type="checkbox"
							aria-label={`Pilih ${row.original.nickname}`}
							checked={selectedIds.has(row.original.id)}
							onChange={() => toggleRowSelected(row.original.id)}
							className="h-4 w-4 rounded accent-[var(--rk-primary)]"
						/>
					),
				}),
				helper.accessor("nickname", {
					header: "Nama Siswa",
					filterFn: "includesString",
					sortFn: "alphanumeric",
					cell: ({ row }) => (
						<div className="flex min-w-[200px] max-w-[280px] items-center gap-3">
							<div className="shrink-0">
								<BiboMascot
									avatarId={row.original.avatarId}
									mood="happy"
									size={36}
									animate={false}
								/>
							</div>
							<span className="font-bold leading-snug text-text-strong">
								{row.original.nickname}
							</span>
						</div>
					),
				}),
				helper.accessor("grade", {
					header: "Kelas",
					filterFn: "weakEquals",
					sortFn: "basic",
					cell: ({ getValue }) => <Badge>Kelas {getValue()}</Badge>,
				}),
				helper.accessor("phase", {
					header: "Fase",
					filterFn: "equalsString",
					sortFn: "alphanumeric",
					cell: ({ getValue }) => {
						const phase = getValue();
						return (
							<span className={PHASE_META[phase].badgeClass}>Fase {phase}</span>
						);
					},
				}),
				helper.accessor("classCode", {
					header: "Kode Kelas",
					filterFn: "equalsString",
					sortFn: "alphanumeric",
					cell: ({ getValue }) => (
						<Badge className="font-mono">{getValue()}</Badge>
					),
				}),
				helper.accessor("completedCount", {
					header: "Misi Selesai",
					sortFn: "basic",
					cell: ({ getValue }) => (
						<span className="whitespace-nowrap font-bold text-[var(--rk-success-text)] tabular-nums">
							{getValue()} misi
						</span>
					),
				}),
				helper.accessor("totalStars", {
					header: "Total Bintang",
					sortFn: "basic",
					cell: ({ getValue }) => (
						<span className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-[var(--rk-warning-text)] tabular-nums">
							<Star
								className="h-4 w-4 shrink-0 fill-current"
								aria-hidden="true"
							/>
							<span>{getValue()}</span>
						</span>
					),
				}),
				helper.accessor("averageStars", {
					header: "Rata-rata Bintang",
					sortFn: "basic",
					cell: ({ getValue }) => (
						<span className="whitespace-nowrap font-semibold text-text-body tabular-nums">
							{getValue().toFixed(1)} / 3.0
						</span>
					),
				}),
				helper.accessor("lastActiveAt", {
					header: "Terakhir Aktif",
					sortFn: "alphanumeric",
					cell: ({ getValue }) => (
						<span className="whitespace-nowrap text-xs font-medium text-text-muted tabular-nums">
							{formatRelativeDate(getValue())}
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
							onClick={() =>
								setConfirmTarget({
									ids: [row.original.id],
									names: [row.original.nickname],
									modeLabel: `Hapus murid "${row.original.nickname}"`,
								})
							}
							aria-label={`Hapus ${row.original.nickname}`}
							title={`Hapus ${row.original.nickname}`}
							className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
						>
							<Trash2 className="h-4 w-4" aria-hidden="true" />
						</Button>
					),
				}),
			]),
		[selectedIds, toggleRowSelected],
	);

	const table = useTable({
		features: studentTableFeatures,
		data,
		columns: studentColumns,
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

	const gradeFacets = table.getColumn("grade")?.getFacetedUniqueValues();
	const phaseFacets = table.getColumn("phase")?.getFacetedUniqueValues();
	const classCodeFacets = table
		.getColumn("classCode")
		?.getFacetedUniqueValues();

	const uniqueClassCodes = useMemo(() => {
		if (!classCodeFacets) return [] as Array<[string, number]>;
		return Array.from(classCodeFacets.entries())
			.map(([k, count]) => [String(k), count] as [string, number])
			.sort((a, b) => a[0].localeCompare(b[0]));
	}, [classCodeFacets]);

	const gradeFilterValue =
		(table.getColumn("grade")?.getFilterValue() as string | undefined) ?? "";
	const phaseFilterValue =
		(table.getColumn("phase")?.getFilterValue() as string | undefined) ?? "";
	const classCodeFilterValue =
		(table.getColumn("classCode")?.getFilterValue() as string | undefined) ??
		"";

	const filteredRows = table.getRowModel().rows;
	const allVisibleSelected =
		filteredRows.length > 0 &&
		filteredRows.every((r) => selectedIds.has(r.original.id));

	const selectedRows = data.filter((s) => selectedIds.has(s.id));

	const totalStarsFiltered = filteredRows.reduce(
		(sum, r) => sum + r.original.totalStars,
		0,
	);
	const avgCompleted =
		filteredRows.length > 0
			? (
					filteredRows.reduce((sum, r) => sum + r.original.completedCount, 0) /
					filteredRows.length
				).toFixed(1)
			: "0.0";

	const hasActiveFilters = globalFilter.length > 0 || columnFilters.length > 0;

	const handleToggleSelectAllVisible = () => {
		setSelectedIds((prev) => {
			const next = new Set(prev);
			if (allVisibleSelected) {
				for (const r of filteredRows) next.delete(r.original.id);
			} else {
				for (const r of filteredRows) next.add(r.original.id);
			}
			return next;
		});
	};

	return (
		<div className="space-y-5">
			<div className="grid gap-3 sm:grid-cols-3">
				<Card className="p-4">
					<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
						Siswa Ditampilkan
					</p>
					<p className="mt-1 font-display text-3xl font-bold text-text-strong tabular-nums">
						{filteredRows.length}{" "}
						<span className="text-sm font-semibold text-text-muted">
							/ {data.length} siswa
						</span>
					</p>
				</Card>
				<Card className="p-4">
					<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
						Akumulasi Bintang
					</p>
					<p className="mt-1 inline-flex items-center gap-2 font-display text-3xl font-bold text-text-strong tabular-nums">
						<Star
							className="h-6 w-6 fill-current text-[var(--rk-warning-text)]"
							aria-hidden="true"
						/>
						<span>{totalStarsFiltered}</span>
					</p>
				</Card>
				<Card className="p-4">
					<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
						Rata-rata Misi Selesai
					</p>
					<p className="mt-1 font-display text-3xl font-bold text-text-strong tabular-nums">
						{avgCompleted}{" "}
						<span className="text-sm font-semibold text-text-muted">
							misi/siswa
						</span>
					</p>
				</Card>
			</div>

			<Card className="p-4 space-y-3">
				<div className="grid gap-3 md:grid-cols-12 items-end">
					<Field className="md:col-span-4">
						<FieldLabel htmlFor="guru-search-student">
							Cari Nama Siswa / Kode Kelas
						</FieldLabel>
						<div className="relative">
							<Search
								className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
								aria-hidden="true"
							/>
							<Input
								id="guru-search-student"
								type="search"
								autoComplete="off"
								data-protonpass-ignore="true"
								value={globalFilter}
								onChange={(e) => setGlobalFilter(e.target.value)}
								placeholder="Ketik nama siswa..."
								className="pl-9"
							/>
						</div>
					</Field>

					<Field className="md:col-span-2">
						<FieldLabel htmlFor="guru-filter-grade">Filter Kelas</FieldLabel>
						<Select
							id="guru-filter-grade"
							value={gradeFilterValue}
							onChange={(e) =>
								table
									.getColumn("grade")
									?.setFilterValue(e.target.value || undefined)
							}
						>
							<option value="">Semua Kelas</option>
							{[1, 2, 3, 4, 5, 6].map((g) => (
								<option key={g} value={String(g)}>
									Kelas {g} ({gradeFacets?.get(g) ?? 0})
								</option>
							))}
						</Select>
					</Field>

					<Field className="md:col-span-2">
						<FieldLabel htmlFor="guru-filter-phase">Filter Fase</FieldLabel>
						<Select
							id="guru-filter-phase"
							value={phaseFilterValue}
							onChange={(e) =>
								table
									.getColumn("phase")
									?.setFilterValue(e.target.value || undefined)
							}
						>
							<option value="">Semua Fase</option>
							{(["A", "B", "C"] as const).map((p) => (
								<option key={p} value={p}>
									Fase {p} ({phaseFacets?.get(p) ?? 0})
								</option>
							))}
						</Select>
					</Field>

					<Field className="md:col-span-2">
						<FieldLabel htmlFor="guru-filter-classcode">Kode Kelas</FieldLabel>
						<Select
							id="guru-filter-classcode"
							value={classCodeFilterValue}
							onChange={(e) =>
								table
									.getColumn("classCode")
									?.setFilterValue(e.target.value || undefined)
							}
						>
							<option value="">Semua Kode</option>
							{uniqueClassCodes.map(([code, count]) => (
								<option key={code} value={code}>
									{code} ({count})
								</option>
							))}
						</Select>
					</Field>

					<div className="md:col-span-2">
						<Button
							variant="default"
							disabled={!hasActiveFilters}
							onClick={() => {
								setGlobalFilter("");
								setColumnFilters([]);
							}}
							className="w-full"
						>
							<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
							<span>Reset Filter</span>
						</Button>
					</div>
				</div>

				{data.length > 0 && (
					<div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-hair pt-3">
						<label className="inline-flex items-center gap-2 text-xs font-semibold text-text-muted">
							<input
								type="checkbox"
								checked={allVisibleSelected}
								disabled={filteredRows.length === 0}
								onChange={handleToggleSelectAllVisible}
								className="h-4 w-4 rounded accent-[var(--rk-primary)]"
							/>
							<span>Pilih semua yang tampil ({filteredRows.length} murid)</span>
						</label>

						<div className="flex flex-wrap items-center gap-2">
							{selectedRows.length > 0 && (
								<Button
									size="sm"
									variant="destructive"
									onClick={() =>
										setConfirmTarget({
											ids: selectedRows.map((s) => s.id),
											names: selectedRows.map((s) => s.nickname),
											modeLabel: `Hapus ${selectedRows.length} murid terpilih`,
										})
									}
								>
									<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
									<span>Hapus Terpilih ({selectedRows.length})</span>
								</Button>
							)}

							<Button
								size="sm"
								variant="outline"
								disabled={filteredRows.length === 0}
								onClick={() =>
									setConfirmTarget({
										ids: filteredRows.map((r) => r.original.id),
										names: filteredRows.map((r) => r.original.nickname),
										modeLabel: hasActiveFilters
											? `Hapus ${filteredRows.length} murid hasil filter`
											: `Kosongkan seluruh daftar murid (${filteredRows.length} murid)`,
									})
								}
								className="text-[var(--rk-danger-text)]"
							>
								<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
								<span>
									{hasActiveFilters
										? `Hapus Daftar Terfilter (${filteredRows.length})`
										: "Hapus Semua Daftar Murid"}
								</span>
							</Button>
						</div>
					</div>
				)}
			</Card>

			<Card className="overflow-hidden">
				<div className="overflow-x-auto">
					<table className="rk-table min-w-[920px]">
						<thead>
							{table.getHeaderGroups().map((headerGroup) => (
								<tr key={headerGroup.id}>
									{headerGroup.headers.map((header) => {
										const canSort = header.column.getCanSort();
										const sorted = header.column.getIsSorted();
										const isCenter =
											header.id === "select" || header.id === "actions";
										return (
											<th
												key={header.id}
												className={isCenter ? "w-12 text-center" : ""}
											>
												{header.isPlaceholder ? null : header.id ===
													"select" ? (
													<input
														type="checkbox"
														aria-label="Pilih semua murid di tabel"
														checked={allVisibleSelected}
														disabled={filteredRows.length === 0}
														onChange={handleToggleSelectAllVisible}
														className="h-4 w-4 rounded accent-[var(--rk-primary)] align-middle"
													/>
												) : canSort ? (
													<button
														type="button"
														onClick={header.column.getToggleSortingHandler()}
														className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold transition ${
															sorted
																? "text-[var(--rk-info-text)]"
																: "text-text-muted hover:text-text-strong"
														}`}
													>
														<table.FlexRender header={header} />
														{sorted === "asc" ? (
															<ArrowUp
																className="h-3.5 w-3.5 shrink-0"
																aria-hidden="true"
															/>
														) : sorted === "desc" ? (
															<ArrowDown
																className="h-3.5 w-3.5 shrink-0"
																aria-hidden="true"
															/>
														) : (
															<ArrowUpDown
																className="h-3.5 w-3.5 shrink-0 opacity-60"
																aria-hidden="true"
															/>
														)}
													</button>
												) : (
													<table.FlexRender header={header} />
												)}
											</th>
										);
									})}
								</tr>
							))}
						</thead>
						<tbody>
							{filteredRows.length === 0 ? (
								<tr>
									<td
										colSpan={studentColumns.length}
										className="px-6 py-10 text-center"
									>
										<Users
											className="mx-auto h-8 w-8 text-text-muted opacity-50"
											aria-hidden="true"
										/>
										<p className="mt-2 font-semibold text-text-muted">
											Belum ada data murid di daftar ini.
										</p>
									</td>
								</tr>
							) : (
								filteredRows.map((row) => (
									<tr
										key={row.id}
										className={
											selectedIds.has(row.original.id)
												? "bg-[var(--rk-danger-surface)]/60"
												: undefined
										}
									>
										{row.getAllCells().map((cell) => {
											const isCenter =
												cell.column.id === "select" ||
												cell.column.id === "actions";
											return (
												<td
													key={cell.id}
													className={isCenter ? "text-center" : ""}
												>
													<table.FlexRender cell={cell} />
												</td>
											);
										})}
									</tr>
								))
							)}
						</tbody>
					</table>
				</div>
			</Card>

			<ConfirmDialog
				open={confirmTarget !== null}
				onClose={() => setConfirmTarget(null)}
				onConfirm={() => {
					if (!confirmTarget) return;
					deleteMutation.mutate({
						ids: confirmTarget.ids,
						deleteExamHistory,
					});
				}}
				title="Konfirmasi Hapus Daftar Murid"
				description={confirmTarget?.modeLabel ?? ""}
				confirmLabel="Ya, Hapus Permanen"
				destructive
				pending={deleteMutation.isPending}
			>
				{confirmTarget && (
					<div className="space-y-3">
						<div className="rk-well p-3.5 text-xs font-semibold text-text-body space-y-1">
							<p>Murid yang akan dihapus ({confirmTarget.names.length}):</p>
							<p className="font-bold text-text-strong">
								{confirmTarget.names.slice(0, 8).join(", ")}
								{confirmTarget.names.length > 8
									? `, dan ${confirmTarget.names.length - 8} lainnya`
									: ""}
							</p>
						</div>

						<Alert tone="warning" icon={null}>
							<label className="flex items-start gap-2.5 text-xs font-semibold">
								<input
									type="checkbox"
									checked={deleteExamHistory}
									onChange={(e) => setDeleteExamHistory(e.target.checked)}
									className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--rk-danger)]"
								/>
								<span>
									Sekalian hapus riwayat nilai Ujian Praktik milik murid ini
									agar rekap kelas bersih.
								</span>
							</label>
						</Alert>
					</div>
				)}
			</ConfirmDialog>
		</div>
	);
}
