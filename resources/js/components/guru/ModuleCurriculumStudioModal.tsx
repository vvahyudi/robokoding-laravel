import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	AlertTriangle,
	BookOpen,
	Check,
	CheckCircle2,
	ClipboardCheck,
	Compass,
	ExternalLink,
	FileDown,
	Loader2,
	Lock,
	MonitorPlay,
	Pencil,
	Plus,
	Save,
	Target,
	Trash2,
	Wand2,
	X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { Dialog } from "#/components/ui/dialog";
import {
	Field,
	FieldLabel,
	Input,
	Select,
	Textarea,
} from "#/components/ui/input";
import { TabItem, Tabs } from "#/components/ui/segmented";
import type { ModuleRow } from "#/db";
import {
	ASSESSMENT_ROLE_META,
	analyzeCurriculumAlignment,
	type CurriculumPillarId,
	LESSON_STAGE_LABEL,
	type LessonStageKind,
	MEDIA_REF_KIND_LABEL,
	type MediaRefKind,
	type ModuleCurriculumPlan,
	normalizeCurriculumPlan,
	STANDARD_LEARNING_APPROACHES,
} from "#/lib/curriculum-plan";
import { downloadCurriculumModulePdf } from "#/lib/pdf-curriculum";
import type { PdfReportConfig } from "#/lib/pdf-report";
import { type LevelType, PHASE_META } from "#/lib/types";
import { generateCurriculumPlanWithAiFn } from "#/server/ai-functions";
import {
	type TeacherLevelRow,
	updateModuleCurriculumPlanFn,
} from "#/server/functions";

const LEVEL_TYPE_LABEL: Record<LevelType, string> = {
	lesson: "Kartu Materi",
	quiz: "Kuis Seru",
	grid_puzzle: "Misi Robot",
};

const PILLAR_TABS: Array<{
	id: CurriculumPillarId;
	shortLabel: string;
	icon: typeof Target;
}> = [
	{ id: "goals", shortLabel: "1. Tujuan", icon: Target },
	{ id: "materials", shortLabel: "2. Materi", icon: BookOpen },
	{ id: "methods", shortLabel: "3. Metode", icon: Compass },
	{ id: "media", shortLabel: "4. Media", icon: MonitorPlay },
	{ id: "evaluation", shortLabel: "5. Evaluasi & Soal", icon: ClipboardCheck },
];

export function ModuleCurriculumStudioModal({
	module: mod,
	levels,
	canEdit,
	pdfConfig,
	onClose,
	onEditLevel,
	onAddLevel,
}: {
	module: ModuleRow;
	levels: TeacherLevelRow[];
	canEdit: boolean;
	pdfConfig: PdfReportConfig;
	onClose: () => void;
	onEditLevel: (level: TeacherLevelRow) => void;
	onAddLevel: (preset: {
		moduleId: string;
		phase: ModuleRow["phase"];
		nextOrderIndex: number;
		defaultType?: LevelType;
	}) => void;
}) {
	const queryClient = useQueryClient();
	const savePlan = useServerFn(updateModuleCurriculumPlanFn);
	const generatePlanAi = useServerFn(generateCurriculumPlanWithAiFn);

	const [activeTab, setActiveTab] = useState<CurriculumPillarId>("goals");
	const [draft, setDraft] = useState<ModuleCurriculumPlan>(() =>
		normalizeCurriculumPlan(mod.curriculumPlanJson, mod.phase),
	);
	const [rowKeys, setRowKeys] = useState(() => {
		const init = normalizeCurriculumPlan(mod.curriculumPlanJson, mod.phase);
		const mk = (prefix: string, count: number) =>
			Array.from(
				{ length: count },
				() => `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
			);
		return {
			glossary: mk("gl", init.materials.glossary.length),
			lessonFlow: mk("lf", init.methods.lessonFlow.length),
			references: mk("rf", init.media.references.length),
			rubric: mk("rb", init.evaluation.rubric.length),
		};
	});
	const [aiTopic, setAiTopic] = useState(mod.title);
	const [aiNotice, setAiNotice] = useState<string | null>(null);
	const [serverError, setServerError] = useState<string | null>(null);
	const [savedNotice, setSavedNotice] = useState<string | null>(null);
	const [exportingPdf, setExportingPdf] = useState(false);

	const [newPrereq, setNewPrereq] = useState("");
	const [newCharVal, setNewCharVal] = useState("");
	const [newConcept, setNewConcept] = useState("");
	const [newTool, setNewTool] = useState("");
	const [newApproach, setNewApproach] = useState("");

	const alignment = useMemo(
		() => analyzeCurriculumAlignment(draft, levels),
		[draft, levels],
	);

	const nextOrderIndex = (levels[levels.length - 1]?.orderIndex ?? 0) + 1;

	const saveMutation = useMutation({
		mutationFn: async (plan: ModuleCurriculumPlan) =>
			savePlan({
				data: {
					moduleId: mod.id,
					curriculumPlanJson: plan,
				},
			}),
		onSuccess: async () => {
			setServerError(null);
			setSavedNotice("Modul Ajar 5 Pilar berhasil disimpan.");
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
			]);
		},
		onError: (err) => {
			setSavedNotice(null);
			setServerError(
				err instanceof Error
					? err.message
					: "Gagal menyimpan Modul Ajar 5 Pilar.",
			);
		},
	});

	const aiMutation = useMutation({
		mutationFn: async () =>
			generatePlanAi({
				data: {
					topic: aiTopic.trim() || mod.title,
					moduleTitle: mod.title,
					phase: mod.phase,
					targetGrades: draft.goals.targetGrades,
					durationJp: draft.goals.durationJp,
				},
			}),
		onSuccess: (res) => {
			if (!res.ok) {
				setServerError(res.error);
				return;
			}
			setServerError(null);
			setDraft(res.plan);
			const mk = (prefix: string, count: number) =>
				Array.from(
					{ length: count },
					() => `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
				);
			setRowKeys({
				glossary: mk("gl", res.plan.materials.glossary.length),
				lessonFlow: mk("lf", res.plan.methods.lessonFlow.length),
				references: mk("rf", res.plan.media.references.length),
				rubric: mk("rb", res.plan.evaluation.rubric.length),
			});
			setAiNotice(
				"Draf 5 Pilar Modul Ajar berhasil disusun oleh Asisten AI. Tinjau tiap tab lalu klik Simpan.",
			);
		},
		onError: (err) => {
			setServerError(
				err instanceof Error
					? err.message
					: "Gagal menyusun draf Modul Ajar otomatis.",
			);
		},
	});

	const handleDownloadPdf = async () => {
		setExportingPdf(true);
		setServerError(null);
		try {
			await downloadCurriculumModulePdf(
				{ ...mod, curriculumPlanJson: draft },
				levels,
				pdfConfig,
			);
		} catch (err) {
			setServerError(
				err instanceof Error ? err.message : "Gagal mencetak PDF Modul Ajar.",
			);
		} finally {
			setExportingPdf(false);
		}
	};

	const pillarById = useMemo(() => {
		return new Map(alignment.pillars.map((p) => [p.id, p]));
	}, [alignment.pillars]);

	const lessonLevels = useMemo(
		() => levels.filter((l) => l.type === "lesson"),
		[levels],
	);

	const objectiveCodeById = useMemo(() => {
		const map = new Map<string, string>();
		for (const o of draft.goals.objectives) {
			map.set(o.id, o.code);
		}
		return map;
	}, [draft.goals.objectives]);

	return (
		<Dialog
			open
			onClose={onClose}
			ariaLabel={`Studio Modul Ajar ${mod.title}`}
			size="2xl"
		>
			<div className="flex flex-col gap-3 border-b border-line-hair bg-surface-tray px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0 space-y-1">
					<div className="flex flex-wrap items-center gap-1.5">
						<span className={PHASE_META[mod.phase].badgeClass}>
							Fase {mod.phase} · {PHASE_META[mod.phase].grades}
						</span>
						<Badge
							variant={
								alignment.completedPillarCount === 5 ? "success" : "warning"
							}
						>
							{alignment.completedPillarCount === 5 ? (
								<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
							) : (
								<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
							)}
							<span>
								{alignment.completedPillarCount}/5 Pilar (
								{alignment.completionPercent}%)
							</span>
						</Badge>
						{!canEdit && (
							<Badge>
								<Lock className="h-3 w-3" aria-hidden="true" />
								<span>Mode Baca (Kurikulum Resmi)</span>
							</Badge>
						)}
					</div>
					<h2 className="truncate font-display text-lg sm:text-2xl font-bold text-text-strong">
						Modul Ajar: {mod.title}
					</h2>
				</div>

				<div className="flex items-center gap-2 shrink-0">
					<Button
						variant="sky"
						size="sm"
						disabled={exportingPdf}
						onClick={() => void handleDownloadPdf()}
					>
						<FileDown className="h-4 w-4" aria-hidden="true" />
						<span>{exportingPdf ? "Mencetak..." : "Unduh Modul PDF"}</span>
					</Button>
					<Button
						variant="ghost"
						size="icon"
						onClick={onClose}
						aria-label="Tutup Studio Modul Ajar"
					>
						<X className="h-4 w-4" aria-hidden="true" />
					</Button>
				</div>
			</div>

			<div className="shrink-0 bg-surface-raised px-4">
				<Tabs aria-label="Pilar Modul Ajar">
					{PILLAR_TABS.map((tab) => {
						const Icon = tab.icon;
						const status = pillarById.get(tab.id);
						const active = activeTab === tab.id;
						return (
							<TabItem
								key={tab.id}
								active={active}
								onClick={() => setActiveTab(tab.id)}
							>
								<Icon className="h-3.5 w-3.5" aria-hidden="true" />
								<span>{tab.shortLabel}</span>
								<span
									className={`h-2 w-2 rounded-full ${
										status?.complete
											? "bg-[var(--rk-primary)]"
											: "bg-[var(--rk-amber)]"
									}`}
									aria-hidden="true"
								/>
								<span className="sr-only">
									{status?.complete ? "Lengkap" : "Belum lengkap"}
								</span>
							</TabItem>
						);
					})}
				</Tabs>
			</div>

			<div className="flex-1 overflow-y-auto p-5 space-y-5">
				{canEdit && (
					<div className="rk-alert rk-alert-violet flex-col items-stretch gap-2.5">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div className="flex items-center gap-2">
								<Wand2 className="h-4 w-4 shrink-0" aria-hidden="true" />
								<p className="font-display text-sm font-bold text-text-strong">
									Asisten AI: Susun Draf 5 Pilar Modul Ajar Sekaligus
								</p>
							</div>
							<span className="text-xs font-semibold text-text-muted">
								CP/TP · Bahan Ajar · Skenario JP · Media · Rubrik KKTP
							</span>
						</div>
						<div className="flex flex-col sm:flex-row gap-2">
							<label htmlFor="studio-ai-topic" className="sr-only">
								Fokus topik modul ajar untuk Asisten AI
							</label>
							<Input
								id="studio-ai-topic"
								type="text"
								value={aiTopic}
								onChange={(e) => setAiTopic(e.target.value)}
								placeholder="Tulis fokus materi, mis. Pengenalan Pola & Urutan untuk Kelas 2..."
								className="flex-1"
							/>
							<Button
								variant="violet"
								size="sm"
								disabled={aiTopic.trim().length < 3 || aiMutation.isPending}
								onClick={() => {
									setAiNotice(null);
									setSavedNotice(null);
									aiMutation.mutate();
								}}
								className="shrink-0"
							>
								{aiMutation.isPending ? (
									<>
										<Loader2
											className="h-3.5 w-3.5 animate-spin"
											aria-hidden="true"
										/>
										<span>Menyusun 5 Pilar...</span>
									</>
								) : (
									<>
										<Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Susun 5 Pilar AI</span>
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
				)}

				{alignment.warnings.length > 0 && (
					<Alert tone="warning" title="Catatan Keselarasan Kurikulum">
						<ul className="list-disc pl-4 space-y-0.5">
							{alignment.warnings.map((w) => (
								<li key={w}>{w}</li>
							))}
						</ul>
					</Alert>
				)}

				{activeTab === "goals" && (
					<div className="space-y-5">
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="rk-well p-4 space-y-2.5">
								<p className="text-xs font-bold text-text-strong">
									Target Kelas SD
								</p>
								<div className="flex flex-wrap gap-1.5">
									{[1, 2, 3, 4, 5, 6].map((g) => {
										const active = draft.goals.targetGrades.includes(g);
										return (
											<Button
												key={g}
												size="sm"
												variant={active ? "sky" : "default"}
												disabled={!canEdit}
												aria-pressed={active}
												onClick={() =>
													setDraft((prev) => ({
														...prev,
														goals: {
															...prev.goals,
															targetGrades: active
																? prev.goals.targetGrades.filter((x) => x !== g)
																: [...prev.goals.targetGrades, g].sort(
																		(a, b) => a - b,
																	),
														},
													}))
												}
											>
												Kls {g}
											</Button>
										);
									})}
								</div>
							</div>

							<div className="rk-well p-4">
								<Field>
									<FieldLabel htmlFor="cur-duration-jp">
										Alokasi Waktu (JP)
									</FieldLabel>
									<Input
										id="cur-duration-jp"
										type="text"
										disabled={!canEdit}
										value={draft.goals.durationJp}
										onChange={(e) =>
											setDraft((prev) => ({
												...prev,
												goals: { ...prev.goals, durationJp: e.target.value },
											}))
										}
										placeholder="Contoh: 2 JP (70 menit)"
									/>
								</Field>
							</div>
						</div>

						<Field>
							<FieldLabel htmlFor="cur-cp">
								Capaian Pembelajaran (CP Kurikulum Merdeka)
							</FieldLabel>
							<Textarea
								id="cur-cp"
								rows={3}
								disabled={!canEdit}
								value={draft.goals.capaianPembelajaran}
								onChange={(e) =>
									setDraft((prev) => ({
										...prev,
										goals: {
											...prev.goals,
											capaianPembelajaran: e.target.value,
										},
									}))
								}
								placeholder="Peserta didik mampu memahami dan menerapkan konsep..."
							/>
						</Field>

						<div className="space-y-2.5">
							<div className="flex items-center justify-between gap-2">
								<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
									Daftar Tujuan Pembelajaran (TP) & Keterhubungan Soal
								</p>
								{canEdit && (
									<Button
										size="xs"
										variant="primary"
										onClick={() =>
											setDraft((prev) => {
												const nextNum = prev.goals.objectives.length + 1;
												return {
													...prev,
													goals: {
														...prev.goals,
														objectives: [
															...prev.goals.objectives,
															{
																id: `tp-${Date.now().toString(36).slice(-4)}-${nextNum}`,
																code: `TP-${nextNum}`,
																statement: "",
															},
														],
													},
												};
											})
										}
									>
										<Plus className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Tambah TP</span>
									</Button>
								)}
							</div>

							<div className="space-y-2.5">
								{draft.goals.objectives.map((obj, idx) => {
									const cov = alignment.objectiveCoverage.find(
										(c) => c.objective.id === obj.id,
									);
									const linkedCount = cov?.linkedLevels.length ?? 0;

									return (
										<Card
											key={obj.id}
											elevation="flat"
											className="p-3.5 space-y-2"
										>
											<div className="flex flex-wrap items-center justify-between gap-2">
												<div className="flex items-center gap-2">
													<Input
														type="text"
														disabled={!canEdit}
														aria-label={`Kode TP ${idx + 1}`}
														value={obj.code}
														onChange={(e) =>
															setDraft((prev) => ({
																...prev,
																goals: {
																	...prev.goals,
																	objectives: prev.goals.objectives.map(
																		(item, i) =>
																			i === idx
																				? { ...item, code: e.target.value }
																				: item,
																	),
																},
															}))
														}
														className="min-h-8 w-24 py-1 font-mono text-xs"
													/>
													<Badge
														variant={linkedCount > 0 ? "success" : "warning"}
													>
														{linkedCount > 0 ? (
															<>
																<Check className="h-3 w-3" aria-hidden="true" />
																<span>Diuji di {linkedCount} aktivitas</span>
															</>
														) : (
															<>
																<AlertTriangle
																	className="h-3 w-3"
																	aria-hidden="true"
																/>
																<span>Belum ditautkan ke soal</span>
															</>
														)}
													</Badge>
												</div>

												{canEdit && draft.goals.objectives.length > 1 && (
													<Button
														variant="ghost"
														size="iconSm"
														aria-label={`Hapus ${obj.code}`}
														title="Hapus TP"
														onClick={() =>
															setDraft((prev) => ({
																...prev,
																goals: {
																	...prev.goals,
																	objectives: prev.goals.objectives.filter(
																		(_, i) => i !== idx,
																	),
																},
															}))
														}
														className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
													>
														<Trash2 className="h-4 w-4" aria-hidden="true" />
													</Button>
												)}
											</div>

											<Input
												type="text"
												disabled={!canEdit}
												aria-label={`Rumusan ${obj.code}`}
												value={obj.statement}
												onChange={(e) =>
													setDraft((prev) => ({
														...prev,
														goals: {
															...prev.goals,
															objectives: prev.goals.objectives.map(
																(item, i) =>
																	i === idx
																		? { ...item, statement: e.target.value }
																		: item,
															),
														},
													}))
												}
												placeholder="Rumusan tujuan pembelajaran yang operasional & terukur..."
											/>
										</Card>
									);
								})}
							</div>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<div className="rk-well p-4 space-y-2.5">
								<p className="text-xs font-bold text-text-strong">
									Prasyarat Pengetahuan Awal
								</p>
								<div className="space-y-1.5">
									{draft.goals.prerequisites.map((item) => (
										<div
											key={item}
											className="rk-sheet-flat flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-semibold text-text-body"
										>
											<span>{item}</span>
											{canEdit && (
												<Button
													variant="ghost"
													size="iconSm"
													aria-label={`Hapus prasyarat ${item}`}
													onClick={() =>
														setDraft((prev) => ({
															...prev,
															goals: {
																...prev.goals,
																prerequisites: prev.goals.prerequisites.filter(
																	(x) => x !== item,
																),
															},
														}))
													}
													className="h-7 w-7 min-h-0 text-[var(--rk-danger-text)]"
												>
													<X className="h-3.5 w-3.5" aria-hidden="true" />
												</Button>
											)}
										</div>
									))}
								</div>
								{canEdit && (
									<div className="flex gap-1.5">
										<Input
											type="text"
											aria-label="Tambah prasyarat pengetahuan awal"
											value={newPrereq}
											onChange={(e) => setNewPrereq(e.target.value)}
											placeholder="Tambah prasyarat..."
											className="flex-1"
										/>
										<Button
											size="sm"
											variant="sky"
											aria-label="Simpan prasyarat"
											onClick={() => {
												const trimmed = newPrereq.trim();
												if (!trimmed) return;
												setDraft((prev) =>
													prev.goals.prerequisites.includes(trimmed)
														? prev
														: {
																...prev,
																goals: {
																	...prev.goals,
																	prerequisites: [
																		...prev.goals.prerequisites,
																		trimmed,
																	],
																},
															},
												);
												setNewPrereq("");
											}}
										>
											<Plus className="h-4 w-4" aria-hidden="true" />
										</Button>
									</div>
								)}
							</div>

							<div className="rk-well p-4 space-y-2.5">
								<p className="text-xs font-bold text-text-strong">
									Nilai Karakter & Adab Belajar
								</p>
								<div className="flex flex-wrap gap-1.5">
									{draft.goals.characterValues.map((val) => (
										<Badge key={val} variant="success">
											<span>{val}</span>
											{canEdit && (
												<button
													type="button"
													aria-label={`Hapus karakter ${val}`}
													onClick={() =>
														setDraft((prev) => ({
															...prev,
															goals: {
																...prev.goals,
																characterValues:
																	prev.goals.characterValues.filter(
																		(x) => x !== val,
																	),
															},
														}))
													}
													className="ml-0.5 hover:text-[var(--rk-danger-text)]"
												>
													<X className="h-3 w-3" aria-hidden="true" />
												</button>
											)}
										</Badge>
									))}
								</div>
								{canEdit && (
									<div className="flex gap-1.5">
										<Input
											type="text"
											aria-label="Tambah nilai karakter"
											value={newCharVal}
											onChange={(e) => setNewCharVal(e.target.value)}
											placeholder="Mis. Teliti, Amanah, Bernalar Kritis..."
											className="flex-1"
										/>
										<Button
											size="sm"
											variant="primary"
											aria-label="Simpan nilai karakter"
											onClick={() => {
												const trimmed = newCharVal.trim();
												if (!trimmed) return;
												setDraft((prev) =>
													prev.goals.characterValues.includes(trimmed)
														? prev
														: {
																...prev,
																goals: {
																	...prev.goals,
																	characterValues: [
																		...prev.goals.characterValues,
																		trimmed,
																	],
																},
															},
												);
												setNewCharVal("");
											}}
										>
											<Plus className="h-4 w-4" aria-hidden="true" />
										</Button>
									</div>
								)}
							</div>
						</div>
					</div>
				)}

				{activeTab === "materials" && (
					<div className="space-y-5">
						<div className="rk-well p-4 space-y-2.5">
							<p className="text-xs font-bold text-text-strong">
								Poin Konsep Inti Bahan Ajar
							</p>
							<div className="space-y-1.5">
								{draft.materials.coreConcepts.map((concept) => (
									<div
										key={concept}
										className="rk-sheet-flat flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm font-semibold text-text-body"
									>
										<span>· {concept}</span>
										{canEdit && (
											<Button
												variant="ghost"
												size="iconSm"
												aria-label={`Hapus konsep ${concept}`}
												onClick={() =>
													setDraft((prev) => ({
														...prev,
														materials: {
															...prev.materials,
															coreConcepts: prev.materials.coreConcepts.filter(
																(x) => x !== concept,
															),
														},
													}))
												}
												className="h-7 w-7 min-h-0 text-[var(--rk-danger-text)]"
											>
												<X className="h-4 w-4" aria-hidden="true" />
											</Button>
										)}
									</div>
								))}
							</div>
							{canEdit && (
								<div className="flex gap-2">
									<Input
										type="text"
										aria-label="Tambah poin konsep inti"
										value={newConcept}
										onChange={(e) => setNewConcept(e.target.value)}
										placeholder="Tambah poin konsep inti..."
										className="flex-1"
									/>
									<Button
										size="sm"
										variant="sky"
										onClick={() => {
											const trimmed = newConcept.trim();
											if (!trimmed) return;
											setDraft((prev) =>
												prev.materials.coreConcepts.includes(trimmed)
													? prev
													: {
															...prev,
															materials: {
																...prev.materials,
																coreConcepts: [
																	...prev.materials.coreConcepts,
																	trimmed,
																],
															},
														},
											);
											setNewConcept("");
										}}
									>
										Tambah
									</Button>
								</div>
							)}
						</div>

						<Field>
							<FieldLabel htmlFor="cur-briefing">
								Panduan Penjelasan & Analogi untuk Guru (Ramah Guru Non-IT)
							</FieldLabel>
							<Textarea
								id="cur-briefing"
								rows={4}
								disabled={!canEdit}
								value={draft.materials.teacherBriefing}
								onChange={(e) =>
									setDraft((prev) => ({
										...prev,
										materials: {
											...prev.materials,
											teacherBriefing: e.target.value,
										},
									}))
								}
								placeholder="Jelaskan cara mudah menerangkan konsep ini ke anak SD menggunakan analogi sehari-hari..."
							/>
						</Field>

						<div className="space-y-2.5">
							<div className="flex items-center justify-between gap-2">
								<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
									Glosarium Istilah Ramah Anak
								</p>
								{canEdit && (
									<Button
										size="xs"
										variant="default"
										onClick={() => {
											setRowKeys((prev) => ({
												...prev,
												glossary: [
													...prev.glossary,
													`gl-${crypto.randomUUID().slice(0, 8)}`,
												],
											}));
											setDraft((prev) => ({
												...prev,
												materials: {
													...prev.materials,
													glossary: [
														...prev.materials.glossary,
														{ term: "", meaning: "" },
													],
												},
											}));
										}}
									>
										<Plus className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Tambah Istilah</span>
									</Button>
								)}
							</div>
							<div className="space-y-2">
								{draft.materials.glossary.map((item, idx) => (
									<Card
										key={rowKeys.glossary[idx] ?? item.term}
										elevation="flat"
										className="grid gap-2 p-3 sm:grid-cols-12 items-center"
									>
										<Input
											type="text"
											disabled={!canEdit}
											aria-label={`Istilah glosarium ${idx + 1}`}
											value={item.term}
											onChange={(e) =>
												setDraft((prev) => ({
													...prev,
													materials: {
														...prev.materials,
														glossary: prev.materials.glossary.map((g, i) =>
															i === idx ? { ...g, term: e.target.value } : g,
														),
													},
												}))
											}
											placeholder="Istilah (mis. Algoritma)"
											className="sm:col-span-4"
										/>
										<Input
											type="text"
											disabled={!canEdit}
											aria-label={`Penjelasan glosarium ${idx + 1}`}
											value={item.meaning}
											onChange={(e) =>
												setDraft((prev) => ({
													...prev,
													materials: {
														...prev.materials,
														glossary: prev.materials.glossary.map((g, i) =>
															i === idx ? { ...g, meaning: e.target.value } : g,
														),
													},
												}))
											}
											placeholder="Penjelasan sederhana untuk siswa SD..."
											className="sm:col-span-7"
										/>
										{canEdit && (
											<div className="flex justify-end sm:col-span-1">
												<Button
													variant="ghost"
													size="iconSm"
													aria-label={`Hapus istilah ${item.term || idx + 1}`}
													onClick={() => {
														setRowKeys((prev) => ({
															...prev,
															glossary: prev.glossary.filter(
																(_, i) => i !== idx,
															),
														}));
														setDraft((prev) => ({
															...prev,
															materials: {
																...prev.materials,
																glossary: prev.materials.glossary.filter(
																	(_, i) => i !== idx,
																),
															},
														}));
													}}
													className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
												>
													<Trash2 className="h-4 w-4" aria-hidden="true" />
												</Button>
											</div>
										)}
									</Card>
								))}
							</div>
						</div>

						<div className="rk-alert rk-alert-info flex-col items-stretch gap-2.5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-xs font-bold text-text-strong">
									Kartu Materi Interaktif Siswa di Modul Ini (
									{lessonLevels.length})
								</p>
								{canEdit && (
									<Button
										size="xs"
										variant="default"
										onClick={() =>
											onAddLevel({
												moduleId: mod.id,
												phase: mod.phase,
												nextOrderIndex,
												defaultType: "lesson",
											})
										}
									>
										<Plus className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Buat Kartu Materi Siswa</span>
									</Button>
								)}
							</div>
							{lessonLevels.length === 0 ? (
								<p className="text-xs font-medium text-text-muted">
									Belum ada Kartu Materi digital di modul ini.
								</p>
							) : (
								<div className="space-y-1.5">
									{lessonLevels.map((lvl) => (
										<div
											key={lvl.id}
											className="rk-sheet-flat flex items-center justify-between gap-2 px-3 py-2"
										>
											<div className="min-w-0">
												<p className="truncate text-xs font-bold text-text-strong">
													#{lvl.orderIndex} {lvl.title}
												</p>
												<p className="truncate text-xs font-medium text-text-muted">
													{lvl.instruction}
												</p>
											</div>
											<div className="flex items-center gap-1 shrink-0">
												<Link
													to="/main/$levelId"
													params={{ levelId: lvl.id }}
													aria-label={`Pratinjau ${lvl.title}`}
													title="Pratinjau"
													className={buttonVariants({
														variant: "ghost",
														size: "iconSm",
													})}
												>
													<ExternalLink
														className="h-3.5 w-3.5"
														aria-hidden="true"
													/>
												</Link>
												{lvl.isEditable && (
													<Button
														variant="ghost"
														size="iconSm"
														onClick={() => onEditLevel(lvl)}
														aria-label={`Edit ${lvl.title}`}
														title="Edit Kartu Materi"
													>
														<Pencil
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
													</Button>
												)}
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					</div>
				)}

				{activeTab === "methods" && (
					<div className="space-y-5">
						<div className="rk-well p-4 space-y-2.5">
							<p className="text-xs font-bold text-text-strong">
								Model & Pendekatan Pembelajaran
							</p>
							<div className="flex flex-wrap gap-1.5">
								{STANDARD_LEARNING_APPROACHES.map((approach) => {
									const active = draft.methods.approaches.includes(approach);
									return (
										<Button
											key={approach}
											size="xs"
											variant={active ? "violet" : "default"}
											disabled={!canEdit}
											aria-pressed={active}
											onClick={() =>
												setDraft((prev) => ({
													...prev,
													methods: {
														...prev.methods,
														approaches: active
															? prev.methods.approaches.filter(
																	(a) => a !== approach,
																)
															: [...prev.methods.approaches, approach],
													},
												}))
											}
										>
											{approach}
										</Button>
									);
								})}
							</div>

							{draft.methods.approaches.filter(
								(a) =>
									!(STANDARD_LEARNING_APPROACHES as readonly string[]).includes(
										a,
									),
							).length > 0 && (
								<div className="flex flex-wrap gap-1.5 pt-1">
									{draft.methods.approaches
										.filter(
											(a) =>
												!(
													STANDARD_LEARNING_APPROACHES as readonly string[]
												).includes(a),
										)
										.map((custom) => (
											<Badge key={custom} variant="violet">
												<span>{custom}</span>
												{canEdit && (
													<button
														type="button"
														aria-label={`Hapus pendekatan ${custom}`}
														onClick={() =>
															setDraft((prev) => ({
																...prev,
																methods: {
																	...prev.methods,
																	approaches: prev.methods.approaches.filter(
																		(x) => x !== custom,
																	),
																},
															}))
														}
													>
														<X className="h-3 w-3" aria-hidden="true" />
													</button>
												)}
											</Badge>
										))}
								</div>
							)}

							{canEdit && (
								<div className="flex gap-2 pt-1">
									<Input
										type="text"
										aria-label="Tambah pendekatan pembelajaran lain"
										value={newApproach}
										onChange={(e) => setNewApproach(e.target.value)}
										placeholder="Tambah pendekatan lain (opsional)..."
										className="flex-1"
									/>
									<Button
										size="sm"
										variant="violet"
										onClick={() => {
											if (!newApproach.trim()) return;
											setDraft((prev) => ({
												...prev,
												methods: {
													...prev.methods,
													approaches: [
														...prev.methods.approaches,
														newApproach.trim(),
													],
												},
											}));
											setNewApproach("");
										}}
									>
										Tambah
									</Button>
								</div>
							)}
						</div>

						<div className="space-y-2.5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-xs font-bold uppercase tracking-wide text-text-muted tabular-nums">
									Skenario Langkah Mengajar (Total:{" "}
									{alignment.totalDurationMinutes} menit)
								</p>
								{canEdit && (
									<Button
										size="xs"
										variant="primary"
										onClick={() => {
											setRowKeys((prev) => ({
												...prev,
												lessonFlow: [
													...prev.lessonFlow,
													`lf-${crypto.randomUUID().slice(0, 8)}`,
												],
											}));
											setDraft((prev) => ({
												...prev,
												methods: {
													...prev.methods,
													lessonFlow: [
														...prev.methods.lessonFlow,
														{
															stage: "inti",
															durationMinutes: 15,
															title: "",
															teacherAction: "",
															studentAction: "",
														},
													],
												},
											}));
										}}
									>
										<Plus className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Tambah Tahap</span>
									</Button>
								)}
							</div>

							<div className="space-y-3">
								{draft.methods.lessonFlow.map((step, idx) => (
									<Card
										key={rowKeys.lessonFlow[idx] ?? step.title}
										elevation="flat"
										className="p-4 space-y-3"
									>
										<div className="flex flex-wrap items-center gap-2">
											<Select
												disabled={!canEdit}
												aria-label={`Tahap kegiatan ${idx + 1}`}
												value={step.stage}
												onChange={(e) =>
													setDraft((prev) => ({
														...prev,
														methods: {
															...prev.methods,
															lessonFlow: prev.methods.lessonFlow.map((s, i) =>
																i === idx
																	? {
																			...s,
																			stage: e.target.value as LessonStageKind,
																		}
																	: s,
															),
														},
													}))
												}
												className="w-40"
											>
												<option value="pendahuluan">
													{LESSON_STAGE_LABEL.pendahuluan}
												</option>
												<option value="inti">{LESSON_STAGE_LABEL.inti}</option>
												<option value="penutup">
													{LESSON_STAGE_LABEL.penutup}
												</option>
											</Select>

											<div className="flex items-center gap-1.5">
												<Input
													type="number"
													min={1}
													max={180}
													disabled={!canEdit}
													aria-label={`Durasi tahap ${idx + 1} dalam menit`}
													value={step.durationMinutes}
													onChange={(e) =>
														setDraft((prev) => ({
															...prev,
															methods: {
																...prev.methods,
																lessonFlow: prev.methods.lessonFlow.map(
																	(s, i) =>
																		i === idx
																			? {
																					...s,
																					durationMinutes:
																						Number(e.target.value) || 5,
																				}
																			: s,
																),
															},
														}))
													}
													className="w-20 text-center font-mono tabular-nums"
												/>
												<span className="text-xs font-semibold text-text-muted">
													menit
												</span>
											</div>

											<Input
												type="text"
												disabled={!canEdit}
												aria-label={`Judul tahap ${idx + 1}`}
												value={step.title}
												onChange={(e) =>
													setDraft((prev) => ({
														...prev,
														methods: {
															...prev.methods,
															lessonFlow: prev.methods.lessonFlow.map((s, i) =>
																i === idx ? { ...s, title: e.target.value } : s,
															),
														},
													}))
												}
												placeholder="Judul kegiatan..."
												className="flex-1 min-w-[180px]"
											/>

											{canEdit && draft.methods.lessonFlow.length > 1 && (
												<Button
													variant="ghost"
													size="iconSm"
													aria-label={`Hapus tahap ${idx + 1}`}
													onClick={() => {
														setRowKeys((prev) => ({
															...prev,
															lessonFlow: prev.lessonFlow.filter(
																(_, i) => i !== idx,
															),
														}));
														setDraft((prev) => ({
															...prev,
															methods: {
																...prev.methods,
																lessonFlow: prev.methods.lessonFlow.filter(
																	(_, i) => i !== idx,
																),
															},
														}));
													}}
													className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
												>
													<Trash2 className="h-4 w-4" aria-hidden="true" />
												</Button>
											)}
										</div>

										<div className="grid gap-3 sm:grid-cols-2">
											<Field>
												<FieldLabel htmlFor={`step-teacher-${idx}`}>
													Aktivitas Guru
												</FieldLabel>
												<Textarea
													id={`step-teacher-${idx}`}
													rows={2}
													disabled={!canEdit}
													value={step.teacherAction}
													onChange={(e) =>
														setDraft((prev) => ({
															...prev,
															methods: {
																...prev.methods,
																lessonFlow: prev.methods.lessonFlow.map(
																	(s, i) =>
																		i === idx
																			? {
																					...s,
																					teacherAction: e.target.value,
																				}
																			: s,
																),
															},
														}))
													}
												/>
											</Field>
											<Field>
												<FieldLabel htmlFor={`step-student-${idx}`}>
													Aktivitas Siswa
												</FieldLabel>
												<Textarea
													id={`step-student-${idx}`}
													rows={2}
													disabled={!canEdit}
													value={step.studentAction}
													onChange={(e) =>
														setDraft((prev) => ({
															...prev,
															methods: {
																...prev.methods,
																lessonFlow: prev.methods.lessonFlow.map(
																	(s, i) =>
																		i === idx
																			? {
																					...s,
																					studentAction: e.target.value,
																				}
																			: s,
																),
															},
														}))
													}
												/>
											</Field>
										</div>
									</Card>
								))}
							</div>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel htmlFor="cur-diff-support">
									Diferensiasi: Pendampingan (Siswa Butuh Bimbingan)
								</FieldLabel>
								<Textarea
									id="cur-diff-support"
									rows={2}
									disabled={!canEdit}
									value={draft.methods.differentiation.support}
									onChange={(e) =>
										setDraft((prev) => ({
											...prev,
											methods: {
												...prev.methods,
												differentiation: {
													...prev.methods.differentiation,
													support: e.target.value,
												},
											},
										}))
									}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="cur-diff-enrich">
									Diferensiasi: Pengayaan (Siswa Cepat Tuntas)
								</FieldLabel>
								<Textarea
									id="cur-diff-enrich"
									rows={2}
									disabled={!canEdit}
									value={draft.methods.differentiation.enrichment}
									onChange={(e) =>
										setDraft((prev) => ({
											...prev,
											methods: {
												...prev.methods,
												differentiation: {
													...prev.methods.differentiation,
													enrichment: e.target.value,
												},
											},
										}))
									}
								/>
							</Field>
						</div>
					</div>
				)}

				{activeTab === "media" && (
					<div className="space-y-5">
						<Alert
							tone="success"
							title="Media Digital RoboKoding (Terdeteksi Otomatis dari Isi Modul)"
						>
							<ul className="mt-1 space-y-1">
								{alignment.digitalMediaDetected.map((m) => (
									<li key={m} className="flex items-center gap-2">
										<CheckCircle2
											className="h-3.5 w-3.5 shrink-0"
											aria-hidden="true"
										/>
										<span>{m}</span>
									</li>
								))}
							</ul>
						</Alert>

						<div className="rk-well p-4 space-y-2.5">
							<p className="text-xs font-bold text-text-strong">
								Alat Peraga Fisik / Kelas (Unplugged & Sarana)
							</p>
							<div className="space-y-1.5">
								{draft.media.physicalTools.map((tool) => (
									<div
										key={tool}
										className="rk-sheet-flat flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm font-semibold text-text-body"
									>
										<span>· {tool}</span>
										{canEdit && (
											<Button
												variant="ghost"
												size="iconSm"
												aria-label={`Hapus alat peraga ${tool}`}
												onClick={() =>
													setDraft((prev) => ({
														...prev,
														media: {
															...prev.media,
															physicalTools: prev.media.physicalTools.filter(
																(x) => x !== tool,
															),
														},
													}))
												}
												className="h-7 w-7 min-h-0 text-[var(--rk-danger-text)]"
											>
												<X className="h-4 w-4" aria-hidden="true" />
											</Button>
										)}
									</div>
								))}
							</div>
							{canEdit && (
								<div className="flex gap-2">
									<Input
										type="text"
										aria-label="Tambah alat peraga fisik"
										value={newTool}
										onChange={(e) => setNewTool(e.target.value)}
										placeholder="Mis. Kartu panah cetak, papan grid lantai, proyektor..."
										className="flex-1"
									/>
									<Button
										size="sm"
										variant="sky"
										onClick={() => {
											const trimmed = newTool.trim();
											if (!trimmed) return;
											setDraft((prev) =>
												prev.media.physicalTools.includes(trimmed)
													? prev
													: {
															...prev,
															media: {
																...prev.media,
																physicalTools: [
																	...prev.media.physicalTools,
																	trimmed,
																],
															},
														},
											);
											setNewTool("");
										}}
									>
										Tambah
									</Button>
								</div>
							)}
						</div>

						<div className="space-y-2.5">
							<div className="flex items-center justify-between gap-2">
								<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
									Sumber Belajar Pendamping (LKPD / Slide / Video / Peraga)
								</p>
								{canEdit && (
									<Button
										size="xs"
										variant="default"
										onClick={() => {
											setRowKeys((prev) => ({
												...prev,
												references: [
													...prev.references,
													`rf-${crypto.randomUUID().slice(0, 8)}`,
												],
											}));
											setDraft((prev) => ({
												...prev,
												media: {
													...prev.media,
													references: [
														...prev.media.references,
														{
															label: "",
															kind: "lkpd",
															note: "",
															url: "",
														},
													],
												},
											}));
										}}
									>
										<Plus className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Tambah Sumber</span>
									</Button>
								)}
							</div>

							<div className="space-y-2.5">
								{draft.media.references.map((ref, idx) => (
									<Card
										key={rowKeys.references[idx] ?? ref.label}
										elevation="flat"
										className="grid gap-2 p-3 sm:grid-cols-12 items-center"
									>
										<Select
											disabled={!canEdit}
											aria-label={`Jenis sumber ${idx + 1}`}
											value={ref.kind}
											onChange={(e) =>
												setDraft((prev) => ({
													...prev,
													media: {
														...prev.media,
														references: prev.media.references.map((r, i) =>
															i === idx
																? {
																		...r,
																		kind: e.target.value as MediaRefKind,
																	}
																: r,
														),
													},
												}))
											}
											className="sm:col-span-3"
										>
											{(
												Object.keys(MEDIA_REF_KIND_LABEL) as MediaRefKind[]
											).map((k) => (
												<option key={k} value={k}>
													{MEDIA_REF_KIND_LABEL[k]}
												</option>
											))}
										</Select>
										<Input
											type="text"
											disabled={!canEdit}
											aria-label={`Nama sumber ${idx + 1}`}
											value={ref.label}
											onChange={(e) =>
												setDraft((prev) => ({
													...prev,
													media: {
														...prev.media,
														references: prev.media.references.map((r, i) =>
															i === idx ? { ...r, label: e.target.value } : r,
														),
													},
												}))
											}
											placeholder="Nama media / LKPD..."
											className="sm:col-span-4"
										/>
										<Input
											type="text"
											disabled={!canEdit}
											aria-label={`Catatan penggunaan sumber ${idx + 1}`}
											value={ref.note}
											onChange={(e) =>
												setDraft((prev) => ({
													...prev,
													media: {
														...prev.media,
														references: prev.media.references.map((r, i) =>
															i === idx ? { ...r, note: e.target.value } : r,
														),
													},
												}))
											}
											placeholder="Catatan penggunaan..."
											className="sm:col-span-4"
										/>
										{canEdit && (
											<div className="flex justify-end sm:col-span-1">
												<Button
													variant="ghost"
													size="iconSm"
													aria-label={`Hapus sumber ${ref.label || idx + 1}`}
													onClick={() => {
														setRowKeys((prev) => ({
															...prev,
															references: prev.references.filter(
																(_, i) => i !== idx,
															),
														}));
														setDraft((prev) => ({
															...prev,
															media: {
																...prev.media,
																references: prev.media.references.filter(
																	(_, i) => i !== idx,
																),
															},
														}));
													}}
													className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
												>
													<Trash2 className="h-4 w-4" aria-hidden="true" />
												</Button>
											</div>
										)}
									</Card>
								))}
							</div>
						</div>
					</div>
				)}

				{activeTab === "evaluation" && (
					<div className="space-y-5">
						<div className="grid gap-4 sm:grid-cols-4">
							<Field className="sm:col-span-3">
								<FieldLabel htmlFor="cur-eval-summary">
									Strategi Asesmen & Evaluasi Modul
								</FieldLabel>
								<Textarea
									id="cur-eval-summary"
									rows={2}
									disabled={!canEdit}
									value={draft.evaluation.assessmentSummary}
									onChange={(e) =>
										setDraft((prev) => ({
											...prev,
											evaluation: {
												...prev.evaluation,
												assessmentSummary: e.target.value,
											},
										}))
									}
								/>
							</Field>
							<div className="rk-well p-3.5">
								<Field>
									<FieldLabel htmlFor="cur-passing">KKTP Minimal</FieldLabel>
									<Input
										id="cur-passing"
										type="number"
										min={40}
										max={100}
										disabled={!canEdit}
										value={draft.evaluation.passingScore}
										onChange={(e) =>
											setDraft((prev) => ({
												...prev,
												evaluation: {
													...prev.evaluation,
													passingScore: Number(e.target.value) || 75,
												},
											}))
										}
										className="text-center font-mono text-lg font-bold tabular-nums"
									/>
								</Field>
							</div>
						</div>

						<div className="rk-well flex flex-wrap items-center gap-2 px-4 py-2.5 text-xs font-bold">
							<span className="text-text-muted">Distribusi Aktivitas:</span>
							<Badge variant="violet">
								Diagnostik: {alignment.assessmentCounts.diagnostic}
							</Badge>
							<Badge variant="info">
								Formatif: {alignment.assessmentCounts.formative}
							</Badge>
							<Badge variant="warning">
								Sumatif / Ujian: {alignment.assessmentCounts.summative}
							</Badge>
						</div>

						<Card elevation="flat" className="overflow-hidden">
							<div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-hair bg-surface-tray px-4 py-3">
								<p className="text-xs font-bold text-text-strong">
									Pemetaan Aktivitas & Soal Evaluasi ({levels.length})
								</p>
								{canEdit && (
									<Button
										size="xs"
										variant="primary"
										onClick={() =>
											onAddLevel({
												moduleId: mod.id,
												phase: mod.phase,
												nextOrderIndex,
											})
										}
									>
										<Plus className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Tambah Soal / Evaluasi</span>
									</Button>
								)}
							</div>
							{levels.length === 0 ? (
								<p className="p-4 text-center text-xs font-medium text-text-muted">
									Belum ada aktivitas/soal di modul ini.
								</p>
							) : (
								<div className="divide-y divide-line-hair">
									{levels.map((lvl) => {
										const roleMeta =
											ASSESSMENT_ROLE_META[lvl.assessmentRole ?? "formative"];
										return (
											<div
												key={lvl.id}
												className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
											>
												<div className="min-w-0 space-y-1">
													<div className="flex flex-wrap items-center gap-1.5">
														<span className="font-mono text-xs font-bold text-text-muted tabular-nums">
															#{lvl.orderIndex}
														</span>
														<span className="text-xs sm:text-sm font-bold text-text-strong">
															{lvl.title}
														</span>
														<Badge>{LEVEL_TYPE_LABEL[lvl.type]}</Badge>
														<span className={roleMeta.badgeClass}>
															{roleMeta.shortLabel}
														</span>
													</div>
													<div className="flex flex-wrap items-center gap-1">
														{(lvl.objectiveIds ?? []).length > 0 ? (
															lvl.objectiveIds.map((oid) => (
																<Badge
																	key={oid}
																	variant="success"
																	className="font-mono"
																>
																	{objectiveCodeById.get(oid) ?? oid}
																</Badge>
															))
														) : (
															<span className="text-xs font-semibold text-[var(--rk-warning-text)]">
																Belum ditautkan ke TP
															</span>
														)}
													</div>
												</div>
												<div className="flex items-center gap-1.5">
													<Link
														to="/main/$levelId"
														params={{ levelId: lvl.id }}
														aria-label={`Pratinjau ${lvl.title}`}
														title="Pratinjau"
														className={buttonVariants({
															variant: "ghost",
															size: "iconSm",
														})}
													>
														<ExternalLink
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
													</Link>
													{lvl.isEditable && (
														<Button
															size="xs"
															variant="default"
															onClick={() => onEditLevel(lvl)}
														>
															<Pencil
																className="h-3.5 w-3.5"
																aria-hidden="true"
															/>
															<span>Edit & Tag TP</span>
														</Button>
													)}
												</div>
											</div>
										);
									})}
								</div>
							)}
						</Card>

						<div className="space-y-2.5">
							<div className="flex items-center justify-between gap-2">
								<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
									Rubrik Penilaian KKTP (4 Jenjang Ketercapaian)
								</p>
								{canEdit && (
									<Button
										size="xs"
										variant="primary"
										onClick={() => {
											setRowKeys((prev) => ({
												...prev,
												rubric: [
													...prev.rubric,
													`rb-${crypto.randomUUID().slice(0, 8)}`,
												],
											}));
											setDraft((prev) => ({
												...prev,
												evaluation: {
													...prev.evaluation,
													rubric: [
														...prev.evaluation.rubric,
														{
															aspect: "",
															needsGuidance: "",
															developing: "",
															proficient: "",
															exemplary: "",
														},
													],
												},
											}));
										}}
									>
										<Plus className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Tambah Kriteria Rubrik</span>
									</Button>
								)}
							</div>

							<div className="space-y-3">
								{draft.evaluation.rubric.map((rub, idx) => (
									<Card
										key={rowKeys.rubric[idx] ?? rub.aspect}
										elevation="flat"
										className="p-4 space-y-3"
									>
										<div className="flex items-center gap-2">
											<Input
												type="text"
												disabled={!canEdit}
												aria-label={`Aspek penilaian rubrik ${idx + 1}`}
												value={rub.aspect}
												onChange={(e) =>
													setDraft((prev) => ({
														...prev,
														evaluation: {
															...prev.evaluation,
															rubric: prev.evaluation.rubric.map((r, i) =>
																i === idx
																	? { ...r, aspect: e.target.value }
																	: r,
															),
														},
													}))
												}
												placeholder="Aspek Penilaian (mis. Ketepatan Algoritma & Efisiensi Loop)"
												className="flex-1"
											/>
											{canEdit && draft.evaluation.rubric.length > 1 && (
												<Button
													variant="ghost"
													size="iconSm"
													aria-label={`Hapus kriteria rubrik ${idx + 1}`}
													onClick={() => {
														setRowKeys((prev) => ({
															...prev,
															rubric: prev.rubric.filter((_, i) => i !== idx),
														}));
														setDraft((prev) => ({
															...prev,
															evaluation: {
																...prev.evaluation,
																rubric: prev.evaluation.rubric.filter(
																	(_, i) => i !== idx,
																),
															},
														}));
													}}
													className="text-[var(--rk-danger-text)] hover:bg-[var(--rk-danger-surface)]"
												>
													<Trash2 className="h-4 w-4" aria-hidden="true" />
												</Button>
											)}
										</div>

										<div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
											{(
												[
													{
														key: "needsGuidance",
														label: "Perlu Bimbingan (<65)",
														badgeVariant: "destructive" as const,
													},
													{
														key: "developing",
														label: "Mulai Berkembang (65–74)",
														badgeVariant: "warning" as const,
													},
													{
														key: "proficient",
														label: "Sesuai Harapan (75–89)",
														badgeVariant: "info" as const,
													},
													{
														key: "exemplary",
														label: "Sangat Mahir (90–100)",
														badgeVariant: "success" as const,
													},
												] as const
											).map((col) => (
												<div
													key={col.key}
													className="rk-well p-2.5 space-y-1.5"
												>
													<Badge variant={col.badgeVariant}>{col.label}</Badge>
													<Textarea
														rows={3}
														disabled={!canEdit}
														aria-label={`${col.label} untuk rubrik ${idx + 1}`}
														value={rub[col.key]}
														onChange={(e) =>
															setDraft((prev) => ({
																...prev,
																evaluation: {
																	...prev.evaluation,
																	rubric: prev.evaluation.rubric.map((r, i) =>
																		i === idx
																			? { ...r, [col.key]: e.target.value }
																			: r,
																	),
																},
															}))
														}
														className="min-h-16 text-xs"
													/>
												</div>
											))}
										</div>
									</Card>
								))}
							</div>
						</div>
					</div>
				)}

				{serverError && <Alert tone="danger">{serverError}</Alert>}
				{savedNotice && <Alert tone="success">{savedNotice}</Alert>}
			</div>

			<div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line-hair bg-surface-tray px-5 py-3.5">
				<p className="text-xs font-semibold text-text-muted tabular-nums">
					{canEdit
						? `Status: ${alignment.completedPillarCount}/5 Pilar lengkap · ${draft.goals.objectives.length} TP · ${levels.length} aktivitas`
						: "Kurikulum Resmi dapat dibaca & dicetak PDF sebagai panduan mengajar kelas."}
				</p>

				<div className="flex items-center gap-2">
					<Button variant="default" size="sm" onClick={onClose}>
						Tutup
					</Button>
					{canEdit && (
						<Button
							variant="primary"
							size="sm"
							disabled={saveMutation.isPending}
							onClick={() => {
								setSavedNotice(null);
								saveMutation.mutate(draft);
							}}
						>
							<Save className="h-4 w-4" aria-hidden="true" />
							<span>
								{saveMutation.isPending
									? "Menyimpan..."
									: "Simpan Modul Ajar (5 Pilar)"}
							</span>
						</Button>
					)}
				</div>
			</div>
		</Dialog>
	);
}
