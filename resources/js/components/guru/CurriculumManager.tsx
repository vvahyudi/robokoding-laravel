import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	type ColumnFiltersState,
	columnFilteringFeature,
	createColumnHelper,
	createFilteredRowModel,
	createSortedRowModel,
	filterFn_equalsString,
	filterFn_includesString,
	globalFilteringFeature,
	rowSortingFeature,
	type SortingState,
	sortFn_alphanumeric,
	sortFn_basic,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import {
	AlertTriangle,
	ArrowUpDown,
	BookOpen,
	Check,
	CheckCircle2,
	Clock,
	ExternalLink,
	Eye,
	EyeOff,
	FileDown,
	FolderPlus,
	LayoutGrid,
	ListChecks,
	ListFilter,
	Loader2,
	Lock,
	Pencil,
	Plus,
	Puzzle,
	Search,
	SlidersHorizontal,
	Target,
	Trash2,
	Unlock,
	Wand2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { ConfirmDialog, Dialog } from "#/components/ui/dialog";
import {
	Field,
	FieldError,
	FieldLabel,
	Input,
	Select,
	Textarea,
} from "#/components/ui/input";
import { SegmentedControl } from "#/components/ui/segmented";
import type { ModuleRow } from "#/db";
import {
	ASSESSMENT_ROLE_META,
	type AssessmentRole,
	analyzeCurriculumAlignment,
	normalizeCurriculumPlan,
} from "#/lib/curriculum-plan";
import { downloadCurriculumModulePdf } from "#/lib/pdf-curriculum";
import {
	getStoredPdfReportConfig,
	type PdfReportConfig,
	saveStoredPdfReportConfig,
} from "#/lib/pdf-report";
import { verifyPuzzleSolvableBfs } from "#/lib/puzzle-engine";
import { pdfReportConfigQueryOptions } from "#/lib/query-options";
import {
	type AccountRole,
	type LevelPayload,
	type LevelType,
	levelPayloadSchema,
	PHASE_META,
	type Phase,
} from "#/lib/types";
import { generateLevelWithAiFn } from "#/server/ai-functions";
import {
	deleteLevelFn,
	type TeacherLevelRow,
	toggleLevelPublishFn,
	upsertLevelFn,
	upsertModuleFn,
} from "#/server/functions";
import { updateModuleAccessFn } from "#/server/saas-functions";
import { ModuleCurriculumStudioModal } from "./ModuleCurriculumStudioModal";
import { PdfLayoutSettingsModal } from "./PdfLayoutSettingsModal";

const levelTableFeatures = tableFeatures({
	columnFilteringFeature,
	globalFilteringFeature,
	filteredRowModel: createFilteredRowModel(),
	filterFns: {
		includesString: filterFn_includesString,
		equalsString: filterFn_equalsString,
	},
	rowSortingFeature,
	sortedRowModel: createSortedRowModel(),
	sortFns: {
		alphanumeric: sortFn_alphanumeric,
		basic: sortFn_basic,
	},
});

const helper = createColumnHelper<typeof levelTableFeatures, TeacherLevelRow>();

const EMPTY_LEVELS: TeacherLevelRow[] = [];

const PAYLOAD_TEMPLATES: Record<LevelType, LevelPayload> = {
	lesson: {
		kind: "lesson",
		cards: [
			{
				id: "card-1",
				title: "Belajar Konsep Baru Bersama Bibo",
				body: "Tuliskan penjelasan singkat dan ramah anak di sini (maksimal 2 kalimat).",
				illustration: "robot-star",
				biboMood: "happy",
				callout: "Tips penting dari Bibo!",
			},
		],
		quickCheck: {
			question: "Pertanyaan cek pemahaman singkat untuk siswa?",
			options: [
				{ id: "a", label: "Pilihan Benar", emoji: "✅" },
				{ id: "b", label: "Pilihan Lain", emoji: "🤔" },
			],
			correctOptionId: "a",
			successFeedback: "Hebat! Jawabanmu tepat sekali!",
			retryFeedback: "Yuk coba pilih jawaban yang paling sesuai!",
		},
	},
	quiz: {
		kind: "quiz",
		format: "visual_choice",
		questions: [
			{
				id: "q-1",
				prompt: "Pola warna apa yang selanjutnya muncul?",
				visualSequence: [
					{ label: "Biru", color: "#38BDF8", shape: "circle" },
					{ label: "Kuning", color: "#FBBF24", shape: "star" },
					{ label: "Biru", color: "#38BDF8", shape: "circle" },
					{ label: "?", color: "#CBD5E1", shape: "question" },
				],
				options: [
					{ id: "kuning", label: "Bintang Kuning", emoji: "⭐" },
					{ id: "biru", label: "Lingkaran Biru", emoji: "🔵" },
				],
				correctOptionId: "kuning",
				explanation: "Benar! Setelah Biru adalah Bintang Kuning.",
			},
		],
	},
	grid_puzzle: {
		kind: "grid_puzzle",
		gridSize: 4,
		commandMode: "arrows",
		start: { x: 0, y: 2, dir: "E" },
		goal: { x: 3, y: 2 },
		goalKind: "battery",
		obstacles: [{ x: 1, y: 1, kind: "rock" }],
		allowRepeat: false,
		allowConditional: false,
		maxBlocks: 10,
	},
};

const LEVEL_TYPE_LABEL: Record<LevelType, string> = {
	lesson: "Kartu Materi",
	quiz: "Kuis Seru",
	grid_puzzle: "Misi Robot",
};

const LEVEL_TYPE_VARIANT: Record<LevelType, "info" | "violet" | "success"> = {
	lesson: "info",
	quiz: "violet",
	grid_puzzle: "success",
};

type NewLevelPreset = {
	mode: "new";
	moduleId?: string;
	phase?: Phase;
	nextOrderIndex?: number;
	defaultType?: LevelType;
};

type ScopeFilter = "all" | "global" | "custom";
type ViewMode = "modules" | "table";
type PhaseFilter = "all" | Phase;

export function CurriculumManager({
	modules,
	levels,
	role = "super_admin",
	isPro = true,
}: {
	modules: ModuleRow[];
	levels: TeacherLevelRow[];
	role?: AccountRole;
	isPro?: boolean;
}) {
	const queryClient = useQueryClient();
	const togglePublish = useServerFn(toggleLevelPublishFn);
	const deleteLevel = useServerFn(deleteLevelFn);
	const saveModuleAccess = useServerFn(updateModuleAccessFn);

	const isSuperAdmin = role === "super_admin";

	const editableModules = useMemo(
		() =>
			isSuperAdmin ? modules : modules.filter((m) => m.ownerAccountId !== null),
		[modules, isSuperAdmin],
	);

	const [viewMode, setViewMode] = useState<ViewMode>("modules");
	const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>("all");
	const [typeFilter, setTypeFilter] = useState<"" | LevelType>("");
	const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
	const [globalFilter, setGlobalFilter] = useState("");

	const [sorting, setSorting] = useState<SortingState>([
		{ id: "phase", desc: false },
	]);
	const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);

	const [editingLevel, setEditingLevel] = useState<
		TeacherLevelRow | NewLevelPreset | null
	>(null);
	const [editingModule, setEditingModule] = useState<ModuleRow | "new" | null>(
		null,
	);
	const [deleteTarget, setDeleteTarget] = useState<TeacherLevelRow | null>(
		null,
	);
	const [studioModuleId, setStudioModuleId] = useState<string | null>(null);
	const [pdfConfig, setPdfConfig] = useState<PdfReportConfig>(() =>
		getStoredPdfReportConfig(),
	);
	const [pdfModalOpen, setPdfModalOpen] = useState(false);
	const [exportingModuleId, setExportingModuleId] = useState<string | null>(
		null,
	);

	const pdfConfigQuery = useQuery(pdfReportConfigQueryOptions());
	useEffect(() => {
		if (pdfConfigQuery.data?.config) {
			setPdfConfig(pdfConfigQuery.data.config);
			saveStoredPdfReportConfig(pdfConfigQuery.data.config);
		}
	}, [pdfConfigQuery.data?.config]);

	const invalidateCurriculumCaches = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
			queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
			queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
			queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
		]);
	};

	const publishMutation = useMutation({
		mutationFn: async (input: { id: string; isPublished: boolean }) =>
			togglePublish({ data: input }),
		onSuccess: invalidateCurriculumCaches,
	});

	const deleteMutation = useMutation({
		mutationFn: async (id: string) => deleteLevel({ data: { id } }),
		onSuccess: async () => {
			setDeleteTarget(null);
			await invalidateCurriculumCaches();
		},
	});

	const moduleAccessMutation = useMutation({
		mutationFn: async (input: {
			moduleId: string;
			accessTier: "free" | "pro";
			freeForGrades: number[];
		}) => saveModuleAccess({ data: input }),
		onSuccess: async () => {
			await Promise.all([
				invalidateCurriculumCaches(),
				queryClient.invalidateQueries({ queryKey: ["super-admin-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["pricing-catalog"] }),
			]);
		},
	});

	const groupedModules = useMemo(() => {
		const levelsByModule = new Map<string, TeacherLevelRow[]>();
		for (const lvl of levels) {
			const bucket = levelsByModule.get(lvl.moduleId);
			if (bucket) {
				bucket.push(lvl);
			} else {
				levelsByModule.set(lvl.moduleId, [lvl]);
			}
		}
		for (const bucket of levelsByModule.values()) {
			bucket.sort((a, b) => a.orderIndex - b.orderIndex);
		}

		const q = globalFilter.trim().toLowerCase();

		return modules
			.filter((mod) => {
				if (phaseFilter !== "all" && mod.phase !== phaseFilter) return false;
				if (scopeFilter === "global" && mod.ownerAccountId !== null)
					return false;
				if (scopeFilter === "custom" && mod.ownerAccountId === null)
					return false;
				return true;
			})
			.map((mod) => {
				const allModLevels = levelsByModule.get(mod.id) ?? [];
				const modMatchesQuery =
					q.length === 0 ||
					mod.title.toLowerCase().includes(q) ||
					mod.description.toLowerCase().includes(q);

				const filteredLevels = allModLevels.filter((lvl) => {
					if (typeFilter && lvl.type !== typeFilter) return false;
					if (q.length > 0 && !modMatchesQuery) {
						return (
							lvl.title.toLowerCase().includes(q) ||
							lvl.instruction.toLowerCase().includes(q)
						);
					}
					return true;
				});

				const alignment = analyzeCurriculumAlignment(
					mod.curriculumPlanJson,
					allModLevels,
				);
				const plan = normalizeCurriculumPlan(mod.curriculumPlanJson, mod.phase);
				const objectiveCodeById = new Map<string, string>();
				for (const obj of plan.goals.objectives) {
					objectiveCodeById.set(obj.id, obj.code);
				}

				return {
					module: mod,
					plan,
					alignment,
					objectiveCodeById,
					allModLevels,
					allCount: allModLevels.length,
					nextOrderIndex:
						(allModLevels[allModLevels.length - 1]?.orderIndex ?? 0) + 1,
					levels: filteredLevels,
					visible:
						(q.length === 0 && !typeFilter) ||
						filteredLevels.length > 0 ||
						(modMatchesQuery && !typeFilter),
				};
			})
			.filter((entry) => entry.visible);
	}, [modules, levels, phaseFilter, scopeFilter, typeFilter, globalFilter]);

	const filteredFlatLevels = useMemo(() => {
		return levels.filter((lvl) => {
			if (phaseFilter !== "all" && lvl.phase !== phaseFilter) return false;
			if (typeFilter && lvl.type !== typeFilter) return false;
			if (scopeFilter === "global" && lvl.ownerAccountId !== null) return false;
			if (scopeFilter === "custom" && lvl.ownerAccountId === null) return false;
			return true;
		});
	}, [levels, phaseFilter, typeFilter, scopeFilter]);

	const columns = useMemo(
		() =>
			helper.columns([
				helper.accessor("phase", {
					header: "Fase",
					filterFn: "equalsString",
					sortFn: "alphanumeric",
					cell: ({ getValue }) => {
						const p = getValue();
						return <span className={PHASE_META[p].badgeClass}>Fase {p}</span>;
					},
				}),
				helper.accessor("orderIndex", {
					header: "Urutan",
					sortFn: "basic",
					cell: ({ getValue }) => (
						<span className="font-mono text-xs font-bold text-text-muted tabular-nums">
							#{getValue()}
						</span>
					),
				}),
				helper.accessor("title", {
					header: "Judul Level & Modul",
					filterFn: "includesString",
					sortFn: "alphanumeric",
					cell: ({ row }) => (
						<div>
							<div className="flex flex-wrap items-center gap-1.5">
								<p className="font-bold text-text-strong">
									{row.original.title}
								</p>
								{row.original.ownerAccountId ? (
									<Badge variant="violet">Kustom Sekolah</Badge>
								) : (
									<Badge>Kurikulum Resmi</Badge>
								)}
							</div>
							<p className="text-xs font-medium text-text-muted">
								{row.original.moduleTitle}
							</p>
						</div>
					),
				}),
				helper.accessor("type", {
					header: "Tipe & Asesmen",
					filterFn: "equalsString",
					sortFn: "alphanumeric",
					cell: ({ row }) => {
						const roleMeta =
							ASSESSMENT_ROLE_META[row.original.assessmentRole ?? "formative"];
						return (
							<div className="flex flex-wrap items-center gap-1">
								<Badge variant={LEVEL_TYPE_VARIANT[row.original.type]}>
									{LEVEL_TYPE_LABEL[row.original.type]}
								</Badge>
								<span className={roleMeta.badgeClass}>
									{roleMeta.shortLabel}
								</span>
							</div>
						);
					},
				}),
				helper.accessor("isPublished", {
					header: "Status",
					sortFn: "basic",
					cell: ({ row }) =>
						row.original.isEditable ? (
							<Button
								size="xs"
								variant="ghost"
								disabled={publishMutation.isPending}
								onClick={() =>
									publishMutation.mutate({
										id: row.original.id,
										isPublished: !row.original.isPublished,
									})
								}
								className={
									row.original.isPublished
										? "text-[var(--rk-success-text)]"
										: "text-text-muted"
								}
							>
								{row.original.isPublished ? (
									<>
										<Eye className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Terbit</span>
									</>
								) : (
									<>
										<EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Draf</span>
									</>
								)}
							</Button>
						) : (
							<Badge>
								<Lock className="h-3 w-3" aria-hidden="true" />
								<span>Resmi</span>
							</Badge>
						),
				}),
				helper.display({
					id: "actions",
					header: "Aksi",
					cell: ({ row }) => (
						<div className="flex items-center gap-1">
							<Link
								to="/main/$levelId"
								params={{ levelId: row.original.id }}
								aria-label={`Pratinjau ${row.original.title}`}
								title="Pratinjau Level"
								className={buttonVariants({
									variant: "ghost",
									size: "iconSm",
								})}
							>
								<ExternalLink className="h-4 w-4" aria-hidden="true" />
							</Link>
							{row.original.isEditable && (
								<>
									<Button
										variant="ghost"
										size="iconSm"
										onClick={() => setEditingLevel(row.original)}
										aria-label={`Edit ${row.original.title}`}
										title="Edit Level"
									>
										<Pencil className="h-4 w-4" aria-hidden="true" />
									</Button>
									<Button
										variant="ghost"
										size="iconSm"
										disabled={deleteMutation.isPending}
										onClick={() => setDeleteTarget(row.original)}
										aria-label={`Hapus ${row.original.title}`}
										title="Hapus Level"
										className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
									>
										<Trash2 className="h-4 w-4" aria-hidden="true" />
									</Button>
								</>
							)}
						</div>
					),
				}),
			]),
		[deleteMutation.isPending, publishMutation],
	);

	const tableData =
		filteredFlatLevels.length > 0 ? filteredFlatLevels : EMPTY_LEVELS;

	const table = useTable({
		features: levelTableFeatures,
		data: tableData,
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

	const openNewLevelModal = (preset?: Omit<NewLevelPreset, "mode">) => {
		if (editableModules.length === 0) {
			setEditingModule("new");
			return;
		}
		setEditingLevel({ mode: "new", ...preset });
	};

	return (
		<div className="space-y-5">
			<Card className="space-y-3 p-4 sm:p-5">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<SegmentedControl
						ariaLabel="Filter fase kurikulum"
						value={phaseFilter}
						onChange={setPhaseFilter}
						className="max-w-full overflow-x-auto"
						options={[
							{ value: "all", label: "Semua Fase" },
							{ value: "A", label: "Fase A · Kls 1–2" },
							{ value: "B", label: "Fase B · Kls 3–4" },
							{ value: "C", label: "Fase C · Kls 5–6" },
						]}
					/>

					<div className="flex flex-wrap items-center gap-2">
						<Button
							variant="default"
							size="sm"
							onClick={() => setPdfModalOpen(true)}
							title="Atur Kop Surat & Tanda Tangan untuk Ekspor Modul Ajar PDF"
						>
							<SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
							<span>Kop PDF</span>
						</Button>
						{!isPro && !isSuperAdmin ? (
							<Badge>
								<Lock className="h-3.5 w-3.5" aria-hidden="true" />
								<span>Mode Baca Kurikulum Resmi</span>
							</Badge>
						) : (
							<>
								<Button
									variant="default"
									size="sm"
									onClick={() => setEditingModule("new")}
								>
									<FolderPlus className="h-4 w-4" aria-hidden="true" />
									<span>
										{isSuperAdmin ? "Tambah Modul" : "Tambah Modul Kelas"}
									</span>
								</Button>
								<Button
									variant="primary"
									size="sm"
									onClick={() => openNewLevelModal()}
								>
									<Plus className="h-4 w-4" aria-hidden="true" />
									<span>Buat Soal</span>
								</Button>
							</>
						)}
					</div>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line-hair pt-3">
					<div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
						<div className="relative flex-1 min-w-[200px] max-w-sm">
							<label htmlFor="cur-search-input" className="sr-only">
								Cari modul, judul soal, atau instruksi
							</label>
							<Search
								className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
								aria-hidden="true"
							/>
							<Input
								id="cur-search-input"
								type="search"
								value={globalFilter}
								onChange={(e) => setGlobalFilter(e.target.value)}
								placeholder="Cari modul, judul soal, atau instruksi..."
								className="pl-9"
							/>
						</div>

						{modules.some((m) => m.ownerAccountId !== null) && (
							<div className="min-w-44">
								<label htmlFor="cur-scope-filter" className="sr-only">
									Filter sumber kurikulum
								</label>
								<Select
									id="cur-scope-filter"
									value={scopeFilter}
									onChange={(e) =>
										setScopeFilter(e.target.value as ScopeFilter)
									}
								>
									<option value="all">Semua Sumber</option>
									<option value="global">Kurikulum Resmi</option>
									<option value="custom">Modul Kustom</option>
								</Select>
							</div>
						)}

						<div className="min-w-44">
							<label htmlFor="cur-type-filter" className="sr-only">
								Filter jenis aktivitas
							</label>
							<Select
								id="cur-type-filter"
								value={typeFilter}
								onChange={(e) =>
									setTypeFilter(e.target.value as "" | LevelType)
								}
							>
								<option value="">Semua Aktivitas</option>
								<option value="lesson">Kartu Materi</option>
								<option value="quiz">Kuis Seru</option>
								<option value="grid_puzzle">Misi Robot</option>
							</Select>
						</div>
					</div>

					<SegmentedControl
						ariaLabel="Pilih tampilan daftar kurikulum"
						value={viewMode}
						onChange={setViewMode}
						options={[
							{
								value: "modules",
								label: "Per Modul",
								icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
							},
							{
								value: "table",
								label: "Tabel Soal",
								icon: <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />,
							},
						]}
					/>
				</div>
			</Card>

			{viewMode === "modules" ? (
				groupedModules.length === 0 ? (
					<Card className="p-10 text-center">
						<p className="font-semibold text-text-muted">
							Belum ada modul atau soal yang cocok dengan filter saat ini.
						</p>
					</Card>
				) : (
					<div className="space-y-4">
						{groupedModules.map(
							({
								module: mod,
								plan,
								alignment,
								objectiveCodeById,
								allModLevels,
								levels: modLevels,
								allCount,
								nextOrderIndex,
							}) => {
								const canEditMod =
									isSuperAdmin || (isPro && mod.ownerAccountId !== null);
								const isGlobalMod = mod.ownerAccountId === null;
								const freeGrades = mod.freeForGrades ?? [];

								return (
									<Card key={mod.id} className="overflow-hidden">
										<div className="space-y-3.5 border-b border-line-hair bg-surface-tray/70 p-4 sm:p-5">
											<div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
												<div className="min-w-0 flex-1 space-y-1.5">
													<div className="flex flex-wrap items-center gap-1.5">
														<span className={PHASE_META[mod.phase].badgeClass}>
															Fase {mod.phase} · {PHASE_META[mod.phase].grades}
														</span>
														<Badge className="font-mono">
															Modul #{mod.orderIndex}
														</Badge>
														<Badge
															variant={
																alignment.completedPillarCount === 5
																	? "success"
																	: "warning"
															}
														>
															{alignment.completedPillarCount === 5 ? (
																<CheckCircle2
																	className="h-3 w-3"
																	aria-hidden="true"
																/>
															) : (
																<AlertTriangle
																	className="h-3 w-3"
																	aria-hidden="true"
																/>
															)}
															<span>
																{alignment.completedPillarCount}/5 Pilar
															</span>
														</Badge>
														{alignment.uncoveredObjectives.length > 0 && (
															<Badge variant="warning">
																<AlertTriangle
																	className="h-3 w-3"
																	aria-hidden="true"
																/>
																<span>
																	{alignment.uncoveredObjectives
																		.map((o) => o.code)
																		.join(", ")}{" "}
																	belum ada soal
																</span>
															</Badge>
														)}
													</div>

													<h3 className="font-display text-lg sm:text-xl font-bold text-text-strong">
														{mod.title}
													</h3>
													<p className="max-w-3xl text-xs sm:text-sm font-medium text-text-muted">
														{mod.description}
													</p>
												</div>

												<div className="flex flex-wrap items-center gap-2 shrink-0">
													<Button
														size="sm"
														variant="default"
														onClick={() => setStudioModuleId(mod.id)}
													>
														<BookOpen
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
														<span>
															{canEditMod ? "Modul Ajar" : "Lihat Modul Ajar"}
														</span>
													</Button>

													<Button
														size="sm"
														variant="default"
														disabled={exportingModuleId === mod.id}
														onClick={async () => {
															setExportingModuleId(mod.id);
															try {
																await downloadCurriculumModulePdf(
																	mod,
																	allModLevels,
																	pdfConfig,
																);
															} finally {
																setExportingModuleId(null);
															}
														}}
														title="Unduh Dokumen Modul Ajar Lengkap (PDF Berkop Surat)"
													>
														<FileDown
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
														<span>
															{exportingModuleId === mod.id
																? "Mencetak..."
																: "PDF"}
														</span>
													</Button>

													{canEditMod && (
														<>
															<Button
																size="sm"
																variant="default"
																onClick={() => setEditingModule(mod)}
															>
																<Pencil
																	className="h-3.5 w-3.5"
																	aria-hidden="true"
																/>
																<span>Edit</span>
															</Button>
															<Button
																size="sm"
																variant="primary"
																onClick={() =>
																	openNewLevelModal({
																		moduleId: mod.id,
																		phase: mod.phase,
																		nextOrderIndex,
																	})
																}
															>
																<Plus
																	className="h-3.5 w-3.5"
																	aria-hidden="true"
																/>
																<span>Tambah Soal</span>
															</Button>
														</>
													)}
												</div>
											</div>

											<div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-hair pt-3">
												<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-text-muted tabular-nums">
													<span className="inline-flex items-center gap-1">
														<Target
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
														<span>{plan.goals.objectives.length} TP</span>
													</span>
													<span aria-hidden="true">·</span>
													<span className="inline-flex items-center gap-1">
														<Clock className="h-3.5 w-3.5" aria-hidden="true" />
														<span>{plan.goals.durationJp}</span>
													</span>
													<span aria-hidden="true">·</span>
													<span className="inline-flex items-center gap-1">
														<Puzzle
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
														<span>{allCount} aktivitas</span>
													</span>
													<span aria-hidden="true">·</span>
													<span className="inline-flex items-center gap-1">
														<ListChecks
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
														<span>{plan.evaluation.rubric.length} rubrik</span>
													</span>
												</div>

												{isSuperAdmin && isGlobalMod && (
													<div className="flex flex-wrap items-center gap-2">
														<Button
															size="xs"
															variant={
																mod.accessTier === "free" ? "primary" : "amber"
															}
															disabled={moduleAccessMutation.isPending}
															onClick={() =>
																moduleAccessMutation.mutate({
																	moduleId: mod.id,
																	accessTier:
																		mod.accessTier === "free" ? "pro" : "free",
																	freeForGrades: freeGrades,
																})
															}
															title="Ubah status akses Gratis atau Khusus Pro"
														>
															{mod.accessTier === "free" ? (
																<>
																	<Unlock
																		className="h-3 w-3"
																		aria-hidden="true"
																	/>
																	<span>Gratis</span>
																</>
															) : (
																<>
																	<Lock
																		className="h-3 w-3"
																		aria-hidden="true"
																	/>
																	<span>Khusus Pro</span>
																</>
															)}
														</Button>

														{mod.accessTier === "free" && (
															<div
																className="flex items-center gap-1"
																title={
																	freeGrades.length > 0
																		? `Gratis khusus Kelas ${freeGrades.join(", ")}`
																		: "Gratis untuk semua kelas"
																}
															>
																<span className="text-xs font-semibold text-text-muted pr-0.5">
																	{freeGrades.length > 0 ? "Kelas:" : "Semua:"}
																</span>
																{[1, 2, 3, 4, 5, 6].map((g) => {
																	const active = freeGrades.includes(g);
																	return (
																		<Button
																			key={g}
																			size="xs"
																			variant={active ? "sky" : "default"}
																			disabled={moduleAccessMutation.isPending}
																			aria-label={`Gratis untuk Kelas ${g}`}
																			aria-pressed={active}
																			onClick={() => {
																				const nextGrades = active
																					? freeGrades.filter((x) => x !== g)
																					: [...freeGrades, g].sort(
																							(a, b) => a - b,
																						);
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
													</div>
												)}
											</div>
										</div>

										{modLevels.length === 0 ? (
											<div className="px-5 py-6 text-center text-xs font-semibold text-text-muted">
												Belum ada soal di modul ini.
												{canEditMod &&
													" Klik 'Tambah Soal' untuk membuat materi, kuis, atau misi robot baru."}
											</div>
										) : (
											<div className="divide-y divide-line-hair">
												{modLevels.map((lvl) => {
													const roleMeta =
														ASSESSMENT_ROLE_META[
															lvl.assessmentRole ?? "formative"
														];
													return (
														<div
															key={lvl.id}
															className="flex flex-col gap-3 px-4 py-3.5 hover:bg-surface-chip/60 transition sm:flex-row sm:items-center sm:justify-between sm:px-5"
														>
															<div className="flex items-start gap-3 min-w-0">
																<Badge className="mt-0.5 font-mono">
																	#{lvl.orderIndex}
																</Badge>
																<div className="min-w-0 space-y-1">
																	<div className="flex flex-wrap items-center gap-1.5">
																		<p className="font-bold text-text-strong">
																			{lvl.title}
																		</p>
																		<Badge
																			variant={LEVEL_TYPE_VARIANT[lvl.type]}
																		>
																			{LEVEL_TYPE_LABEL[lvl.type]}
																		</Badge>
																		<span className={roleMeta.badgeClass}>
																			{roleMeta.shortLabel}
																		</span>
																		{(lvl.objectiveIds ?? []).map((oid) => (
																			<Badge
																				key={oid}
																				variant="success"
																				className="font-mono"
																			>
																				{objectiveCodeById.get(oid) ?? oid}
																			</Badge>
																		))}
																		{lvl.parSteps !== null && (
																			<Badge className="font-mono">
																				Target {lvl.parSteps} blok
																			</Badge>
																		)}
																	</div>
																	<p className="truncate text-xs font-medium text-text-muted max-w-2xl">
																		{lvl.instruction}
																	</p>
																</div>
															</div>

															<div className="flex items-center justify-end gap-1.5 shrink-0">
																{lvl.isEditable ? (
																	<Button
																		size="xs"
																		variant="ghost"
																		disabled={publishMutation.isPending}
																		onClick={() =>
																			publishMutation.mutate({
																				id: lvl.id,
																				isPublished: !lvl.isPublished,
																			})
																		}
																		className={
																			lvl.isPublished
																				? "text-[var(--rk-success-text)]"
																				: "text-text-muted"
																		}
																	>
																		{lvl.isPublished ? (
																			<>
																				<Eye
																					className="h-3.5 w-3.5"
																					aria-hidden="true"
																				/>
																				<span>Terbit</span>
																			</>
																		) : (
																			<>
																				<EyeOff
																					className="h-3.5 w-3.5"
																					aria-hidden="true"
																				/>
																				<span>Draf</span>
																			</>
																		)}
																	</Button>
																) : (
																	<Badge>
																		<Lock
																			className="h-3 w-3"
																			aria-hidden="true"
																		/>
																		<span>Resmi</span>
																	</Badge>
																)}

																<Link
																	to="/main/$levelId"
																	params={{ levelId: lvl.id }}
																	aria-label={`Pratinjau ${lvl.title}`}
																	title="Pratinjau Level"
																	className={buttonVariants({
																		variant: "ghost",
																		size: "iconSm",
																	})}
																>
																	<ExternalLink
																		className="h-4 w-4"
																		aria-hidden="true"
																	/>
																</Link>

																{lvl.isEditable && (
																	<>
																		<Button
																			variant="ghost"
																			size="iconSm"
																			onClick={() => setEditingLevel(lvl)}
																			aria-label={`Edit ${lvl.title}`}
																			title="Edit Soal"
																		>
																			<Pencil
																				className="h-4 w-4"
																				aria-hidden="true"
																			/>
																		</Button>
																		<Button
																			variant="ghost"
																			size="iconSm"
																			disabled={deleteMutation.isPending}
																			onClick={() => setDeleteTarget(lvl)}
																			aria-label={`Hapus ${lvl.title}`}
																			title="Hapus Soal"
																			className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
																		>
																			<Trash2
																				className="h-4 w-4"
																				aria-hidden="true"
																			/>
																		</Button>
																	</>
																)}
															</div>
														</div>
													);
												})}
											</div>
										)}
									</Card>
								);
							},
						)}
					</div>
				)
			) : (
				<Card className="overflow-hidden">
					<div className="overflow-x-auto">
						<table className="rk-table min-w-[740px]">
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
											className="px-6 py-10 text-center font-semibold text-text-muted"
										>
											Belum ada soal yang cocok dengan filter.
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
			)}

			<ConfirmDialog
				open={deleteTarget !== null}
				onClose={() => setDeleteTarget(null)}
				onConfirm={() => {
					if (!deleteTarget) return;
					deleteMutation.mutate(deleteTarget.id);
				}}
				title="Hapus Level Kurikulum"
				description={
					deleteTarget
						? `Hapus level "${deleteTarget.title}" secara permanen dari modul "${deleteTarget.moduleTitle}"?`
						: ""
				}
				confirmLabel="Hapus Level"
				destructive
				pending={deleteMutation.isPending}
			/>

			{studioModuleId !== null &&
				(() => {
					const studioMod = modules.find((m) => m.id === studioModuleId);
					if (!studioMod) return null;
					const studioLevels = levels
						.filter((l) => l.moduleId === studioMod.id)
						.sort((a, b) => a.orderIndex - b.orderIndex);
					const canEditStudio =
						isSuperAdmin || (isPro && studioMod.ownerAccountId !== null);
					return (
						<ModuleCurriculumStudioModal
							module={studioMod}
							levels={studioLevels}
							canEdit={canEditStudio}
							pdfConfig={pdfConfig}
							onClose={() => setStudioModuleId(null)}
							onEditLevel={(lvl) => setEditingLevel(lvl)}
							onAddLevel={(preset) => openNewLevelModal(preset)}
						/>
					);
				})()}

			<PdfLayoutSettingsModal
				open={pdfModalOpen}
				onClose={() => setPdfModalOpen(false)}
				initialConfig={pdfConfig}
				onSaved={(next) => setPdfConfig(next)}
			/>

			{editingModule !== null && (
				<ModuleEditorModal
					existing={editingModule === "new" ? null : editingModule}
					onClose={() => setEditingModule(null)}
				/>
			)}

			{editingLevel !== null && (
				<LevelEditorModal
					modules={editableModules}
					existing={"mode" in editingLevel ? null : editingLevel}
					preset={"mode" in editingLevel ? editingLevel : undefined}
					onClose={() => setEditingLevel(null)}
				/>
			)}
		</div>
	);
}

function ModuleEditorModal({
	existing,
	onClose,
}: {
	existing: ModuleRow | null;
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const upsertModule = useServerFn(upsertModuleFn);
	const [serverError, setServerError] = useState<string | null>(null);

	const mutation = useMutation({
		mutationFn: async (values: {
			id?: string;
			slug: string;
			phase: Phase;
			title: string;
			description: string;
			orderIndex: number;
			icon: string;
			isPublished: boolean;
		}) => upsertModule({ data: values }),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
			]);
			onClose();
		},
		onError: (err) => {
			setServerError(
				err instanceof Error ? err.message : "Gagal menyimpan modul.",
			);
		},
	});

	const form = useForm({
		defaultValues: {
			slug: existing?.slug ?? "",
			phase: (existing?.phase ?? "A") as Phase,
			title: existing?.title ?? "",
			description: existing?.description ?? "",
			orderIndex: existing?.orderIndex ?? 2,
			icon: existing?.icon ?? "compass",
			isPublished: existing?.isPublished ?? true,
		},
		onSubmit: async ({ value }) => {
			setServerError(null);
			await mutation.mutateAsync({
				id: existing?.id,
				...value,
			});
		},
	});

	return (
		<Dialog
			open
			onClose={onClose}
			title={
				existing
					? `Edit Modul: ${existing.title}`
					: "Tambah Modul Kurikulum Baru"
			}
			description="Atur identitas fase, judul, dan deskripsi singkat modul belajar."
			size="md"
		>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					e.stopPropagation();
					void form.handleSubmit();
				}}
				className="space-y-4 overflow-y-auto p-5"
			>
				<div className="grid grid-cols-2 gap-3">
					<form.Field name="phase">
						{(field) => (
							<Field>
								<FieldLabel htmlFor="mod-phase">Fase</FieldLabel>
								<Select
									id="mod-phase"
									value={field.state.value}
									onChange={(e) => field.handleChange(e.target.value as Phase)}
								>
									<option value="A">Fase A (Kelas 1–2)</option>
									<option value="B">Fase B (Kelas 3–4)</option>
									<option value="C">Fase C (Kelas 5–6)</option>
								</Select>
							</Field>
						)}
					</form.Field>

					<form.Field name="orderIndex">
						{(field) => (
							<Field>
								<FieldLabel htmlFor="mod-order">Urutan Modul</FieldLabel>
								<Input
									id="mod-order"
									type="number"
									min={1}
									max={99}
									value={field.state.value}
									onChange={(e) =>
										field.handleChange(Number(e.target.value) || 1)
									}
								/>
							</Field>
						)}
					</form.Field>
				</div>

				<form.Field
					name="title"
					validators={{
						onChange: ({ value }) =>
							value.trim().length < 3 ? "Judul minimal 3 karakter" : undefined,
					}}
				>
					{(field) => (
						<Field>
							<FieldLabel htmlFor="mod-title">Judul Modul</FieldLabel>
							<Input
								id="mod-title"
								type="text"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) => field.handleChange(e.target.value)}
								placeholder="Contoh: Petualangan Pola Warna"
								aria-invalid={Boolean(field.state.meta.errors[0])}
							/>
							{field.state.meta.errors[0] && (
								<FieldError>{field.state.meta.errors[0]}</FieldError>
							)}
						</Field>
					)}
				</form.Field>

				<form.Field
					name="slug"
					validators={{
						onChange: ({ value }) =>
							/^[a-z0-9-]+$/.test(value.trim())
								? undefined
								: "Gunakan huruf kecil, angka, dan tanda hubung (-)",
					}}
				>
					{(field) => (
						<Field>
							<FieldLabel htmlFor="mod-slug">Slug Unik</FieldLabel>
							<Input
								id="mod-slug"
								type="text"
								disabled={Boolean(existing)}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) =>
									field.handleChange(e.target.value.toLowerCase())
								}
								placeholder="contoh: petualangan-pola-warna"
								className="font-mono"
								aria-invalid={Boolean(field.state.meta.errors[0])}
							/>
							{field.state.meta.errors[0] && (
								<FieldError>{field.state.meta.errors[0]}</FieldError>
							)}
						</Field>
					)}
				</form.Field>

				<form.Field
					name="description"
					validators={{
						onChange: ({ value }) =>
							value.trim().length < 5
								? "Deskripsi minimal 5 karakter"
								: undefined,
					}}
				>
					{(field) => (
						<Field>
							<FieldLabel htmlFor="mod-description">
								Deskripsi Singkat
							</FieldLabel>
							<Textarea
								id="mod-description"
								rows={2}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) => field.handleChange(e.target.value)}
								placeholder="Jelaskan apa yang akan dipelajari siswa di modul ini..."
								aria-invalid={Boolean(field.state.meta.errors[0])}
							/>
							{field.state.meta.errors[0] && (
								<FieldError>{field.state.meta.errors[0]}</FieldError>
							)}
						</Field>
					)}
				</form.Field>

				{serverError && <Alert tone="danger">{serverError}</Alert>}

				<div className="flex justify-end gap-2 border-t border-line-hair pt-4">
					<Button variant="default" onClick={onClose}>
						Batal
					</Button>
					<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
						{([canSubmit, isSubmitting]) => (
							<Button
								type="submit"
								variant="sky"
								disabled={!canSubmit || isSubmitting}
							>
								{isSubmitting ? "Menyimpan..." : "Simpan Modul"}
							</Button>
						)}
					</form.Subscribe>
				</div>
			</form>
		</Dialog>
	);
}

function LevelEditorModal({
	modules,
	existing,
	preset,
	onClose,
}: {
	modules: ModuleRow[];
	existing: TeacherLevelRow | null;
	preset?: NewLevelPreset;
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const upsertLevel = useServerFn(upsertLevelFn);
	const generateLevelWithAi = useServerFn(generateLevelWithAiFn);
	const [serverError, setServerError] = useState<string | null>(null);
	const [aiTopic, setAiTopic] = useState("");
	const [aiNotice, setAiNotice] = useState<string | null>(null);

	const defaultModule =
		modules.find((m) => m.id === preset?.moduleId) ?? modules[0];

	const aiMutation = useMutation({
		mutationFn: async (input: {
			topic: string;
			phase: Phase;
			type: LevelType;
		}) => generateLevelWithAi({ data: input }),
		onSuccess: (res) => {
			if (!res.ok) {
				setServerError(res.error);
				return;
			}
			setServerError(null);
			form.setFieldValue("title", res.draft.title);
			form.setFieldValue("instruction", res.draft.instruction);
			form.setFieldValue("hint", res.draft.hint);
			form.setFieldValue(
				"parStepsText",
				res.draft.parSteps !== null ? String(res.draft.parSteps) : "",
			);
			form.setFieldValue(
				"payloadText",
				JSON.stringify(res.draft.payloadJson, null, 2),
			);
			setAiNotice(
				"Draf soal berhasil disusun oleh Asisten AI dan lolos validasi jalur BFS. Tinjau lalu klik Simpan Level.",
			);
		},
		onError: (err) => {
			setServerError(
				err instanceof Error
					? err.message
					: "Gagal membuat draf level otomatis.",
			);
		},
	});

	const mutation = useMutation({
		mutationFn: async (input: {
			id?: string;
			moduleId: string;
			phase: Phase;
			orderIndex: number;
			title: string;
			type: LevelType;
			instruction: string;
			hint: string;
			parSteps: number | null;
			payloadJson: LevelPayload;
			objectiveIds: string[];
			assessmentRole: AssessmentRole;
			isPublished: boolean;
		}) => upsertLevel({ data: input }),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
				queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
			]);
			onClose();
		},
		onError: (err) => {
			setServerError(
				err instanceof Error ? err.message : "Gagal menyimpan level.",
			);
		},
	});

	const initialType: LevelType =
		existing?.type ?? preset?.defaultType ?? "grid_puzzle";

	const form = useForm({
		defaultValues: {
			moduleId: existing?.moduleId ?? defaultModule?.id ?? "",
			phase: (existing?.phase ??
				preset?.phase ??
				defaultModule?.phase ??
				"A") as Phase,
			orderIndex: existing?.orderIndex ?? preset?.nextOrderIndex ?? 1,
			title: existing?.title ?? "",
			type: initialType,
			assessmentRole: (existing?.assessmentRole ??
				(initialType === "lesson"
					? "diagnostic"
					: "formative")) as AssessmentRole,
			objectiveIds: existing?.objectiveIds ?? ([] as string[]),
			instruction: existing?.instruction ?? "",
			hint: existing?.hint ?? "",
			parStepsText:
				existing?.parSteps !== null && existing?.parSteps !== undefined
					? String(existing.parSteps)
					: "",
			payloadText: JSON.stringify(
				existing?.payloadJson ?? PAYLOAD_TEMPLATES[initialType],
				null,
				2,
			),
			isPublished: existing?.isPublished ?? true,
		},
		onSubmit: async ({ value }) => {
			setServerError(null);
			let parsedRaw: unknown;
			try {
				parsedRaw = JSON.parse(value.payloadText);
			} catch {
				setServerError("JSON Payload tidak valid. Periksa tanda kutip/koma.");
				return;
			}

			const parsed = levelPayloadSchema.safeParse(parsedRaw);
			if (!parsed.success) {
				setServerError(
					`Struktur Payload tidak valid: ${parsed.error.issues[0]?.message ?? "cek format JSON"}`,
				);
				return;
			}
			if (parsed.data.kind !== value.type) {
				setServerError(
					`Properti "kind" di JSON (${parsed.data.kind}) harus sama dengan tipe level (${value.type}).`,
				);
				return;
			}

			if (parsed.data.kind === "grid_puzzle") {
				const bfs = verifyPuzzleSolvableBfs(parsed.data);
				if (!bfs.solvable) {
					setServerError(
						bfs.reason ?? "Peta misi robot tidak memiliki jalur menuju tujuan.",
					);
					return;
				}
			}

			const parSteps = value.parStepsText.trim()
				? Number.parseInt(value.parStepsText.trim(), 10)
				: null;

			await mutation.mutateAsync({
				id: existing?.id,
				moduleId: value.moduleId,
				phase: value.phase,
				orderIndex: value.orderIndex,
				title: value.title,
				type: value.type,
				instruction: value.instruction,
				hint: value.hint,
				parSteps: Number.isNaN(parSteps) ? null : parSteps,
				payloadJson: parsed.data,
				objectiveIds: value.objectiveIds,
				assessmentRole: value.assessmentRole,
				isPublished: value.isPublished,
			});
		},
	});

	return (
		<Dialog
			open
			onClose={onClose}
			title={
				existing ? `Edit Soal: ${existing.title}` : "Buat Soal / Level Baru"
			}
			description="Susun kartu materi, kuis, atau misi robot dengan validasi jalur otomatis."
			size="lg"
		>
			<div className="flex-1 overflow-y-auto p-5 space-y-5">
				<div className="rk-alert rk-alert-violet flex-col items-stretch gap-2.5">
					<div className="flex items-center gap-2">
						<Wand2 className="h-4 w-4 shrink-0" aria-hidden="true" />
						<p className="font-display text-sm font-bold text-text-strong">
							Buat Draf Soal Otomatis dengan Asisten AI
						</p>
					</div>
					<div className="flex flex-col sm:flex-row gap-2">
						<label htmlFor="lvl-ai-topic" className="sr-only">
							Topik draf soal AI
						</label>
						<Input
							id="lvl-ai-topic"
							type="text"
							value={aiTopic}
							onChange={(e) => setAiTopic(e.target.value)}
							placeholder="Contoh: Kuis pola buah untuk Kelas 1, atau Labirin loop 5x5..."
							className="flex-1"
						/>
						<Button
							variant="violet"
							disabled={aiTopic.trim().length < 3 || aiMutation.isPending}
							onClick={() => {
								setAiNotice(null);
								aiMutation.mutate({
									topic: aiTopic.trim(),
									phase: form.getFieldValue("phase"),
									type: form.getFieldValue("type"),
								});
							}}
							className="shrink-0"
						>
							{aiMutation.isPending ? (
								<>
									<Loader2
										className="h-4 w-4 animate-spin"
										aria-hidden="true"
									/>
									<span>Membuat...</span>
								</>
							) : (
								<>
									<Wand2 className="h-4 w-4" aria-hidden="true" />
									<span>Buat Draf AI</span>
								</>
							)}
						</Button>
					</div>
					{aiNotice && (
						<p className="text-xs font-bold text-[var(--rk-success-text)]">
							{aiNotice}
						</p>
					)}
				</div>

				<form
					onSubmit={(e) => {
						e.preventDefault();
						e.stopPropagation();
						void form.handleSubmit();
					}}
					className="space-y-4"
				>
					<div className="grid gap-3 sm:grid-cols-3">
						<form.Field name="moduleId">
							{(field) => (
								<Field className="sm:col-span-2">
									<FieldLabel htmlFor="lvl-module">Modul Induk</FieldLabel>
									<Select
										id="lvl-module"
										value={field.state.value}
										onChange={(e) => {
											field.handleChange(e.target.value);
											const mod = modules.find((m) => m.id === e.target.value);
											if (mod) form.setFieldValue("phase", mod.phase);
										}}
									>
										{modules.map((m) => (
											<option key={m.id} value={m.id}>
												[Fase {m.phase}] {m.title}
											</option>
										))}
									</Select>
								</Field>
							)}
						</form.Field>

						<form.Field name="orderIndex">
							{(field) => (
								<Field>
									<FieldLabel htmlFor="lvl-order">Nomor Urut</FieldLabel>
									<Input
										id="lvl-order"
										type="number"
										min={1}
										max={99}
										value={field.state.value}
										onChange={(e) =>
											field.handleChange(Number(e.target.value) || 1)
										}
									/>
								</Field>
							)}
						</form.Field>
					</div>

					<div className="rk-well p-3.5 space-y-3">
						<div className="grid gap-3 sm:grid-cols-3">
							<form.Field name="assessmentRole">
								{(field) => (
									<Field>
										<FieldLabel htmlFor="lvl-assess-role">
											Peran Asesmen
										</FieldLabel>
										<Select
											id="lvl-assess-role"
											value={field.state.value}
											onChange={(e) =>
												field.handleChange(e.target.value as AssessmentRole)
											}
										>
											<option value="diagnostic">Diagnostik (Pengantar)</option>
											<option value="formative">
												Formatif (Latihan Harian)
											</option>
											<option value="summative">
												Sumatif (Evaluasi / Ujian)
											</option>
										</Select>
									</Field>
								)}
							</form.Field>

							<form.Subscribe selector={(s) => s.values.moduleId}>
								{(selectedModId) => {
									const targetMod = modules.find((m) => m.id === selectedModId);
									const objectives =
										targetMod?.curriculumPlanJson?.goals.objectives ?? [];
									return (
										<form.Field name="objectiveIds">
											{(field) => (
												<div className="sm:col-span-2 space-y-1.5">
													<p className="text-xs font-bold text-text-strong">
														Tautkan ke Tujuan Pembelajaran (TP)
													</p>
													{objectives.length === 0 ? (
														<p className="text-xs font-medium text-text-muted">
															Modul ini belum memiliki daftar TP. Tambahkan di
															Studio Modul Ajar (5 Pilar).
														</p>
													) : (
														<div className="flex flex-wrap gap-1.5">
															{objectives.map((obj) => {
																const checked = field.state.value.includes(
																	obj.id,
																);
																return (
																	<Button
																		key={obj.id}
																		size="xs"
																		variant={checked ? "primary" : "default"}
																		aria-pressed={checked}
																		title={obj.statement}
																		onClick={() => {
																			const next = checked
																				? field.state.value.filter(
																						(id) => id !== obj.id,
																					)
																				: [...field.state.value, obj.id];
																			field.handleChange(next);
																		}}
																	>
																		{checked ? (
																			<Check
																				className="h-3 w-3"
																				aria-hidden="true"
																			/>
																		) : (
																			<Plus
																				className="h-3 w-3"
																				aria-hidden="true"
																			/>
																		)}
																		<span>{obj.code}</span>
																	</Button>
																);
															})}
														</div>
													)}
												</div>
											)}
										</form.Field>
									);
								}}
							</form.Subscribe>
						</div>
					</div>

					<div className="grid gap-3 sm:grid-cols-3">
						<form.Field
							name="title"
							validators={{
								onChange: ({ value }) =>
									value.trim().length < 3
										? "Judul minimal 3 karakter"
										: undefined,
							}}
						>
							{(field) => (
								<Field className="sm:col-span-2">
									<FieldLabel htmlFor="lvl-title">Judul Level</FieldLabel>
									<Input
										id="lvl-title"
										type="text"
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(e) => field.handleChange(e.target.value)}
										placeholder="Contoh: Labirin Baterai Baru"
										aria-invalid={Boolean(field.state.meta.errors[0])}
									/>
									{field.state.meta.errors[0] && (
										<FieldError>{field.state.meta.errors[0]}</FieldError>
									)}
								</Field>
							)}
						</form.Field>

						<form.Field name="type">
							{(field) => (
								<Field>
									<FieldLabel htmlFor="lvl-type">Tipe Aktivitas</FieldLabel>
									<Select
										id="lvl-type"
										value={field.state.value}
										onChange={(e) => {
											const nextType = e.target.value as LevelType;
											field.handleChange(nextType);
											if (!existing) {
												form.setFieldValue(
													"payloadText",
													JSON.stringify(PAYLOAD_TEMPLATES[nextType], null, 2),
												);
											}
										}}
									>
										<option value="lesson">Kartu Materi (lesson)</option>
										<option value="quiz">Kuis Interaktif (quiz)</option>
										<option value="grid_puzzle">
											Puzzle Robot (grid_puzzle)
										</option>
									</Select>
								</Field>
							)}
						</form.Field>
					</div>

					<form.Field
						name="instruction"
						validators={{
							onChange: ({ value }) =>
								value.trim().length < 5
									? "Instruksi minimal 5 karakter"
									: undefined,
						}}
					>
						{(field) => (
							<Field>
								<FieldLabel htmlFor="lvl-instruction">
									Instruksi untuk Siswa (Bahasa Indonesia ramah anak)
								</FieldLabel>
								<Input
									id="lvl-instruction"
									type="text"
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(e) => field.handleChange(e.target.value)}
									placeholder="Bantu Bibo menuju baterai..."
									aria-invalid={Boolean(field.state.meta.errors[0])}
								/>
								{field.state.meta.errors[0] && (
									<FieldError>{field.state.meta.errors[0]}</FieldError>
								)}
							</Field>
						)}
					</form.Field>

					<div className="grid gap-3 sm:grid-cols-3">
						<form.Field
							name="hint"
							validators={{
								onChange: ({ value }) =>
									value.trim().length < 3
										? "Petunjuk minimal 3 karakter"
										: undefined,
							}}
						>
							{(field) => (
								<Field className="sm:col-span-2">
									<FieldLabel htmlFor="lvl-hint">
										Petunjuk Bibo (Hint)
									</FieldLabel>
									<Input
										id="lvl-hint"
										type="text"
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(e) => field.handleChange(e.target.value)}
										placeholder="Coba ketuk Kanan 3 kali..."
									/>
								</Field>
							)}
						</form.Field>

						<form.Field name="parStepsText">
							{(field) => (
								<Field>
									<FieldLabel htmlFor="lvl-par">
										Target Blok (Par, opsional)
									</FieldLabel>
									<Input
										id="lvl-par"
										type="number"
										min={1}
										max={50}
										value={field.state.value}
										onChange={(e) => field.handleChange(e.target.value)}
										placeholder="Contoh: 4"
									/>
								</Field>
							)}
						</form.Field>
					</div>

					<form.Field
						name="payloadText"
						validators={{
							onChange: ({ value }) => {
								try {
									const raw = JSON.parse(value);
									const res = levelPayloadSchema.safeParse(raw);
									if (!res.success) {
										return `Schema tidak cocok: ${res.error.issues[0]?.path.join(".")}: ${res.error.issues[0]?.message}`;
									}
									if (res.data.kind === "grid_puzzle") {
										const bfs = verifyPuzzleSolvableBfs(res.data);
										if (!bfs.solvable) {
											return bfs.reason ?? "Peta buntu (tidak lolos cek BFS)";
										}
									}
									return undefined;
								} catch {
									return "Format JSON belum valid";
								}
							},
						}}
					>
						{(field) => {
							let liveBfsStatus: {
								ok: boolean;
								text: string;
							} | null = null;
							try {
								const raw = JSON.parse(field.state.value);
								const res = levelPayloadSchema.safeParse(raw);
								if (res.success && res.data.kind === "grid_puzzle") {
									const bfs = verifyPuzzleSolvableBfs(res.data);
									liveBfsStatus = bfs.solvable
										? {
												ok: true,
												text: `Jalur BFS terverifikasi: dapat diselesaikan minimal ${bfs.minBasicSteps} langkah dasar${res.data.bonus ? (bfs.bonusReachable ? " · Baut Emas terjangkau" : " · Baut Emas opsional terhalang") : ""}.`,
											}
										: {
												ok: false,
												text:
													bfs.reason ??
													"Peta buntu: tidak ada jalur menuju tujuan.",
											};
								}
							} catch {
								// Handled by validator below
							}

							return (
								<Field>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<FieldLabel htmlFor="lvl-payload">
											Konfigurasi Soal / Papan (JSON + Validasi Jalur)
										</FieldLabel>
										<Button
											size="xs"
											variant="default"
											onClick={() => {
												const curType = form.getFieldValue("type");
												field.handleChange(
													JSON.stringify(PAYLOAD_TEMPLATES[curType], null, 2),
												);
											}}
										>
											Isi Template Bawaan
										</Button>
									</div>

									{liveBfsStatus && (
										<Alert tone={liveBfsStatus.ok ? "success" : "danger"}>
											{liveBfsStatus.text}
										</Alert>
									)}

									<Textarea
										id="lvl-payload"
										rows={10}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(e) => field.handleChange(e.target.value)}
										className="font-mono text-xs"
										aria-invalid={Boolean(field.state.meta.errors[0])}
									/>
									{field.state.meta.errors[0] && (
										<FieldError>{field.state.meta.errors[0]}</FieldError>
									)}
								</Field>
							);
						}}
					</form.Field>

					<form.Field name="isPublished">
						{(field) => (
							<label className="inline-flex items-center gap-2 text-sm font-semibold text-text-body">
								<input
									type="checkbox"
									checked={field.state.value}
									onChange={(e) => field.handleChange(e.target.checked)}
									className="h-4 w-4 rounded accent-[var(--rk-primary)]"
								/>
								<span>Langsung terbitkan agar terlihat oleh siswa</span>
							</label>
						)}
					</form.Field>

					{serverError && <Alert tone="danger">{serverError}</Alert>}

					<div className="flex justify-end gap-2 border-t border-line-hair pt-4">
						<Button variant="default" onClick={onClose}>
							Batal
						</Button>
						<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
							{([canSubmit, isSubmitting]) => (
								<Button
									type="submit"
									variant="primary"
									disabled={!canSubmit || isSubmitting}
								>
									{isSubmitting ? "Menyimpan..." : "Simpan Level"}
								</Button>
							)}
						</form.Subscribe>
					</div>
				</form>
			</div>
		</Dialog>
	);
}
