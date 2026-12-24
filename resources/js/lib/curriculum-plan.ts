import { z } from "zod";
import type { LevelType, Phase } from "./types";

/* Assessment role and pedagogical enumerations */

export const assessmentRoleSchema = z.enum([
	"diagnostic",
	"formative",
	"summative",
]);
export type AssessmentRole = z.infer<typeof assessmentRoleSchema>;

export const ASSESSMENT_ROLE_META: Record<
	AssessmentRole,
	{ label: string; shortLabel: string; badgeClass: string }
> = {
	diagnostic: {
		label: "Asesmen Diagnostik",
		shortLabel: "Diagnostik",
		badgeClass: "rk-badge rk-badge-violet",
	},
	formative: {
		label: "Asesmen Formatif",
		shortLabel: "Formatif",
		badgeClass: "rk-badge rk-badge-info",
	},
	summative: {
		label: "Asesmen Sumatif / Ujian",
		shortLabel: "Sumatif",
		badgeClass: "rk-badge rk-badge-warning",
	},
};

export const lessonStageKindSchema = z.enum(["pendahuluan", "inti", "penutup"]);
export type LessonStageKind = z.infer<typeof lessonStageKindSchema>;

export const LESSON_STAGE_LABEL: Record<LessonStageKind, string> = {
	pendahuluan: "Pendahuluan & Apersepsi",
	inti: "Kegiatan Inti",
	penutup: "Refleksi & Penutup",
};

export const mediaRefKindSchema = z.enum(["lkpd", "video", "slide", "peraga"]);
export type MediaRefKind = z.infer<typeof mediaRefKindSchema>;

export const MEDIA_REF_KIND_LABEL: Record<MediaRefKind, string> = {
	lkpd: "LKPD / Lembar Kerja",
	video: "Video Pembelajaran",
	slide: "Slide / Bahan Tayang",
	peraga: "Alat Peraga Fisik",
};

export const STANDARD_LEARNING_APPROACHES = [
	"Unplugged Coding (Tanpa Layar)",
	"Guided Discovery (Eksplorasi Terbimbing)",
	"Gamifikasi & Misi Interaktif",
	"Pair-Coding (Belajar Berpasangan)",
	"Problem-Based Learning",
	"Demonstrasi & Praktik Langsung",
] as const;

/* 5-Pillar module curriculum plan schema */

export const curriculumObjectiveSchema = z.object({
	id: z.string().trim().min(1).max(40),
	code: z.string().trim().min(2).max(20),
	statement: z.string().trim().min(5).max(320),
});
export type CurriculumObjective = z.infer<typeof curriculumObjectiveSchema>;

export const glossaryItemSchema = z.object({
	term: z.string().trim().min(1).max(80),
	meaning: z.string().trim().min(3).max(280),
});
export type GlossaryItem = z.infer<typeof glossaryItemSchema>;

export const lessonFlowStepSchema = z.object({
	stage: lessonStageKindSchema,
	durationMinutes: z.number().int().min(1).max(180),
	title: z.string().trim().min(2).max(120),
	teacherAction: z.string().trim().min(3).max(400),
	studentAction: z.string().trim().min(3).max(400),
});
export type LessonFlowStep = z.infer<typeof lessonFlowStepSchema>;

export const mediaReferenceSchema = z.object({
	label: z.string().trim().min(2).max(120),
	kind: mediaRefKindSchema,
	note: z.string().trim().max(260).default(""),
	url: z
		.string()
		.trim()
		.max(300)
		.refine(
			(val) =>
				val === "" ||
				val.startsWith("https://") ||
				val.startsWith("http://") ||
				val.startsWith("/"),
			"Tautan media harus diawali https://, http://, atau /",
		)
		.optional()
		.default(""),
});
export type MediaReference = z.infer<typeof mediaReferenceSchema>;

export const rubricCriterionSchema = z.object({
	aspect: z.string().trim().min(2).max(120),
	needsGuidance: z.string().trim().min(3).max(240),
	developing: z.string().trim().min(3).max(240),
	proficient: z.string().trim().min(3).max(240),
	exemplary: z.string().trim().min(3).max(240),
});
export type RubricCriterion = z.infer<typeof rubricCriterionSchema>;

export const moduleCurriculumPlanSchema = z.object({
	// Pilar 1: Tujuan & Alur Tujuan Pembelajaran (ATP)
	goals: z.object({
		targetGrades: z.array(z.number().int().min(1).max(6)).max(6).default([]),
		durationJp: z.string().trim().min(2).max(80).default("2 JP (70 menit)"),
		capaianPembelajaran: z.string().trim().max(800).default(""),
		prerequisites: z
			.array(z.string().trim().min(1).max(180))
			.max(8)
			.default([]),
		objectives: z.array(curriculumObjectiveSchema).max(10).default([]),
		characterValues: z
			.array(z.string().trim().min(1).max(80))
			.max(8)
			.default([]),
	}),

	// Pilar 2: Materi / Bahan Ajar
	materials: z.object({
		coreConcepts: z
			.array(z.string().trim().min(1).max(200))
			.max(10)
			.default([]),
		teacherBriefing: z.string().trim().max(1200).default(""),
		glossary: z.array(glossaryItemSchema).max(12).default([]),
	}),

	// Pilar 3: Metode & Skenario Pembelajaran
	methods: z.object({
		approaches: z.array(z.string().trim().min(1).max(120)).max(8).default([]),
		lessonFlow: z.array(lessonFlowStepSchema).max(10).default([]),
		differentiation: z
			.object({
				support: z.string().trim().max(400).default(""),
				enrichment: z.string().trim().max(400).default(""),
			})
			.default({ support: "", enrichment: "" }),
	}),

	// Pilar 4: Media & Alat Peraga
	media: z.object({
		physicalTools: z
			.array(z.string().trim().min(1).max(160))
			.max(12)
			.default([]),
		references: z.array(mediaReferenceSchema).max(10).default([]),
	}),

	// Pilar 5: Evaluasi & Rubrik KKTP
	evaluation: z.object({
		assessmentSummary: z.string().trim().max(600).default(""),
		passingScore: z.number().int().min(40).max(100).default(75),
		rubric: z.array(rubricCriterionSchema).max(8).default([]),
	}),
});

export type ModuleCurriculumPlan = z.infer<typeof moduleCurriculumPlanSchema>;

export function buildEmptyCurriculumPlan(phase: Phase): ModuleCurriculumPlan {
	const defaultGrades =
		phase === "A" ? [1, 2] : phase === "B" ? [3, 4] : [5, 6];
	return {
		goals: {
			targetGrades: defaultGrades,
			durationJp: "2 JP (70 menit)",
			capaianPembelajaran: "",
			prerequisites: [],
			objectives: [
				{
					id: "tp-1",
					code: "TP-1",
					statement: "Memahami konsep inti yang dipelajari pada modul ini.",
				},
			],
			characterValues: ["Bernalar Kritis", "Mandiri", "Teliti"],
		},
		materials: {
			coreConcepts: [],
			teacherBriefing: "",
			glossary: [],
		},
		methods: {
			approaches: ["Guided Discovery (Eksplorasi Terbimbing)"],
			lessonFlow: [
				{
					stage: "pendahuluan",
					durationMinutes: 10,
					title: "Doa, Apersepsi & Tujuan Belajar",
					teacherAction:
						"Membuka kelas dengan doa, mengaitkan topik dengan keseharian siswa, dan menyampaikan tujuan.",
					studentAction:
						"Menjawab pertanyaan pemantik dan menyimak tujuan belajar.",
				},
				{
					stage: "inti",
					durationMinutes: 45,
					title: "Eksplorasi Materi & Praktik Misi RoboKoding",
					teacherAction:
						"Mendemonstrasikan 1 contoh lalu membimbing siswa menyelesaikan aktivitas interaktif.",
					studentAction:
						"Membaca kartu materi, berdiskusi, dan menyelesaikan kuis/misi bersama Bibo.",
				},
				{
					stage: "penutup",
					durationMinutes: 15,
					title: "Refleksi, Umpan Balik & Doa Penutup",
					teacherAction:
						"Mengulas poin utama, memberi apresiasi usaha siswa, dan menutup pelajaran.",
					studentAction:
						"Menceritakan strategi terbaik atau kesalahan yang berhasil diperbaiki.",
				},
			],
			differentiation: {
				support:
					"Siswa yang masih bingung didampingi mengerjakan contoh langkah demi langkah menggunakan alat peraga.",
				enrichment:
					"Siswa yang tuntas cepat ditantang meraih 3 bintang dengan jumlah blok seminimal mungkin.",
			},
		},
		media: {
			physicalTools: [
				"Proyektor / layar kelas untuk demonstrasi guru",
				"Perangkat tablet / laptop siswa",
			],
			references: [],
		},
		evaluation: {
			assessmentSummary:
				"Penilaian gabungan dari ketercapaian latihan formatif (bintang misi) dan ujian praktik terukur.",
			passingScore: 75,
			rubric: [
				{
					aspect: "Pemahaman Konsep & Ketepatan Langkah",
					needsGuidance:
						"Masih memerlukan bimbingan penuh untuk setiap langkah.",
					developing:
						"Dapat menyelesaikan sebagian tugas dengan bantuan petunjuk guru.",
					proficient:
						"Menyelesaikan misi dengan tepat secara mandiri sesuai tujuan.",
					exemplary:
						"Menyelesaikan misi dengan langkah paling efisien dan mampu menjelaskan alasannya.",
				},
			],
		},
	};
}

export function normalizeCurriculumPlan(
	raw: ModuleCurriculumPlan | null | undefined,
	phase: Phase,
): ModuleCurriculumPlan {
	if (!raw) {
		return buildEmptyCurriculumPlan(phase);
	}
	const parsed = moduleCurriculumPlanSchema.safeParse(raw);
	return parsed.success ? parsed.data : buildEmptyCurriculumPlan(phase);
}

// ─── Alignment Coverage Analyzer (O(T + L)) ────────────────────────────────────

export type CurriculumPillarId =
	| "goals"
	| "materials"
	| "methods"
	| "media"
	| "evaluation";

export interface CurriculumPillarStatus {
	id: CurriculumPillarId;
	label: string;
	complete: boolean;
	summary: string;
	issues: string[];
}

export interface AlignmentLevelInput {
	id: string;
	title: string;
	type: LevelType;
	isPublished: boolean;
	objectiveIds?: string[] | null;
	assessmentRole?: AssessmentRole | null;
}

export interface ObjectiveCoverageRow {
	objective: CurriculumObjective;
	linkedLevels: Array<{
		id: string;
		title: string;
		type: LevelType;
		assessmentRole: AssessmentRole;
		isPublished: boolean;
	}>;
}

export interface CurriculumAlignmentReport {
	hasSavedPlan: boolean;
	pillars: CurriculumPillarStatus[];
	completedPillarCount: number;
	completionPercent: number;
	totalDurationMinutes: number;
	objectiveCoverage: ObjectiveCoverageRow[];
	uncoveredObjectives: CurriculumObjective[];
	unmappedLevels: AlignmentLevelInput[];
	assessmentCounts: Record<AssessmentRole, number>;
	levelTypeCounts: Record<LevelType, number>;
	digitalMediaDetected: string[];
	warnings: string[];
}

/**
 * Deterministic O(T + L) Constructive Alignment Analyzer.
 * Maps Learning Objectives (TP) <-> Interactive Activities/Assessments (Levels)
 * via Hash-Map indexing and scores completeness across all 5 curriculum pillars.
 */
export function analyzeCurriculumAlignment(
	plan: ModuleCurriculumPlan | null | undefined,
	levels: AlignmentLevelInput[],
): CurriculumAlignmentReport {
	const hasSavedPlan = Boolean(plan);
	const objectives = plan?.goals.objectives ?? [];

	// Index objectives by id in O(T)
	const linkedByObjId = new Map<string, ObjectiveCoverageRow["linkedLevels"]>();
	for (const obj of objectives) {
		linkedByObjId.set(obj.id, []);
	}

	const assessmentCounts: Record<AssessmentRole, number> = {
		diagnostic: 0,
		formative: 0,
		summative: 0,
	};
	const levelTypeCounts: Record<LevelType, number> = {
		lesson: 0,
		quiz: 0,
		grid_puzzle: 0,
	};
	const unmappedLevels: AlignmentLevelInput[] = [];

	// Single linear pass over levels: O(L)
	for (const lvl of levels) {
		const role: AssessmentRole = lvl.assessmentRole ?? "formative";
		assessmentCounts[role] += 1;
		levelTypeCounts[lvl.type] += 1;

		const rawIds = Array.isArray(lvl.objectiveIds) ? lvl.objectiveIds : [];
		let matchedAtLeastOne = false;
		const seen = new Set<string>();

		for (const objId of rawIds) {
			if (seen.has(objId)) continue;
			seen.add(objId);
			const bucket = linkedByObjId.get(objId);
			if (bucket) {
				bucket.push({
					id: lvl.id,
					title: lvl.title,
					type: lvl.type,
					assessmentRole: role,
					isPublished: lvl.isPublished,
				});
				matchedAtLeastOne = true;
			}
		}

		if (!matchedAtLeastOne) {
			unmappedLevels.push(lvl);
		}
	}

	const objectiveCoverage: ObjectiveCoverageRow[] = objectives.map((obj) => ({
		objective: obj,
		linkedLevels: linkedByObjId.get(obj.id) ?? [],
	}));

	const uncoveredObjectives = objectiveCoverage
		.filter((row) => row.linkedLevels.length === 0)
		.map((row) => row.objective);

	// Auto-detect active RoboKoding digital media from module levels
	const digitalMediaDetected: string[] = [];
	if (levelTypeCounts.lesson > 0) {
		digitalMediaDetected.push(
			`Kartu Materi Interaktif & Suara Bibo (${levelTypeCounts.lesson} aktivitas)`,
		);
	}
	if (levelTypeCounts.quiz > 0) {
		digitalMediaDetected.push(
			`Kuis Visual Interaktif RoboKoding (${levelTypeCounts.quiz} aktivitas)`,
		);
	}
	if (levelTypeCounts.grid_puzzle > 0) {
		digitalMediaDetected.push(
			`Simulator Papan Robot & Blok Koding (${levelTypeCounts.grid_puzzle} misi)`,
		);
	}
	digitalMediaDetected.push("Asisten Bibo AI Coach & Suara Natural TTS");

	const totalDurationMinutes = (plan?.methods.lessonFlow ?? []).reduce(
		(sum, step) => sum + step.durationMinutes,
		0,
	);

	// Evaluate each of the 5 pillars
	const goalsIssues: string[] = [];
	if (!plan?.goals.capaianPembelajaran.trim()) {
		goalsIssues.push("Capaian Pembelajaran (CP) belum diisi.");
	}
	if (objectives.length === 0) {
		goalsIssues.push("Belum ada Tujuan Pembelajaran (TP).");
	}
	const goalsComplete = goalsIssues.length === 0;

	const materialsIssues: string[] = [];
	if ((plan?.materials.coreConcepts.length ?? 0) === 0) {
		materialsIssues.push("Konsep inti bahan ajar belum diisi.");
	}
	if (!plan?.materials.teacherBriefing.trim() && levelTypeCounts.lesson === 0) {
		materialsIssues.push(
			"Tambahkan panduan guru atau minimal 1 Kartu Materi siswa.",
		);
	}
	const materialsComplete = materialsIssues.length === 0;

	const methodsIssues: string[] = [];
	if ((plan?.methods.approaches.length ?? 0) === 0) {
		methodsIssues.push("Model/pendekatan pembelajaran belum dipilih.");
	}
	if ((plan?.methods.lessonFlow.length ?? 0) < 2) {
		methodsIssues.push(
			"Skenario pembelajaran minimal memuat tahap Pembuka & Inti.",
		);
	}
	const methodsComplete = methodsIssues.length === 0;

	const mediaIssues: string[] = [];
	if (
		(plan?.media.physicalTools.length ?? 0) === 0 &&
		(plan?.media.references.length ?? 0) === 0
	) {
		mediaIssues.push(
			"Tambahkan alat peraga kelas / media pendamping (unplugged atau LKPD).",
		);
	}
	const mediaComplete = mediaIssues.length === 0;

	const evaluationIssues: string[] = [];
	if (levels.length === 0) {
		evaluationIssues.push("Belum ada aktivitas/soal evaluasi di modul ini.");
	}
	if ((plan?.evaluation.rubric.length ?? 0) === 0) {
		evaluationIssues.push("Rubrik penilaian KKTP (4 jenjang) belum diisi.");
	}
	if (objectives.length > 0 && uncoveredObjectives.length > 0) {
		evaluationIssues.push(
			`${uncoveredObjectives.map((o) => o.code).join(", ")} belum tertaut ke soal/aktivitas evaluasi.`,
		);
	}
	const evaluationComplete = evaluationIssues.length === 0;

	const pillars: CurriculumPillarStatus[] = [
		{
			id: "goals",
			label: "1. Tujuan & ATP",
			complete: goalsComplete,
			summary: `${objectives.length} TP • ${plan?.goals.durationJp || "Belum diatur"}`,
			issues: goalsIssues,
		},
		{
			id: "materials",
			label: "2. Materi & Bahan Ajar",
			complete: materialsComplete,
			summary: `${plan?.materials.coreConcepts.length ?? 0} konsep inti • ${levelTypeCounts.lesson} kartu siswa`,
			issues: materialsIssues,
		},
		{
			id: "methods",
			label: "3. Metode & Skenario",
			complete: methodsComplete,
			summary: `${plan?.methods.lessonFlow.length ?? 0} tahap (${totalDurationMinutes} mnt)`,
			issues: methodsIssues,
		},
		{
			id: "media",
			label: "4. Media & Peraga",
			complete: mediaComplete,
			summary: `${digitalMediaDetected.length} media digital • ${plan?.media.physicalTools.length ?? 0} peraga kelas`,
			issues: mediaIssues,
		},
		{
			id: "evaluation",
			label: "5. Evaluasi & KKTP",
			complete: evaluationComplete,
			summary: `${levels.length} aktivitas • ${plan?.evaluation.rubric.length ?? 0} kriteria rubrik`,
			issues: evaluationIssues,
		},
	];

	const completedPillarCount = pillars.filter((p) => p.complete).length;
	const completionPercent = Math.round((completedPillarCount / 5) * 100);

	const warnings: string[] = [
		...goalsIssues,
		...materialsIssues,
		...methodsIssues,
		...mediaIssues,
		...evaluationIssues,
	];
	if (objectives.length > 0 && unmappedLevels.length > 0) {
		warnings.push(
			`${unmappedLevels.length} soal belum ditautkan ke Tujuan Pembelajaran (TP).`,
		);
	}

	return {
		hasSavedPlan,
		pillars,
		completedPillarCount,
		completionPercent,
		totalDurationMinutes,
		objectiveCoverage,
		uncoveredObjectives,
		unmappedLevels,
		assessmentCounts,
		levelTypeCounts,
		digitalMediaDetected,
		warnings,
	};
}
