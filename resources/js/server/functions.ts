import type {
	LevelRow,
	ModuleRow,
	StudentProgressRow,
	StudentRow,
} from "#/db";
import { rkGet, rkPost } from "#/lib/api-client";
import type {
	AssessmentRole,
	ModuleCurriculumPlan,
} from "#/lib/curriculum-plan";
import type {
	AccountRole,
	AvatarId,
	LevelPayload,
	LevelType,
	Phase,
	PuzzleCommand,
	StudentEntitlement,
} from "#/lib/types";

export interface StudentBadge {
	id: string;
	title: string;
	description: string;
	icon: string;
	earned: boolean;
}

export interface HubModuleItem extends ModuleRow {
	isUnlocked: boolean;
	isCustomClassModule: boolean;
}

export interface HubLevelSummary {
	id: string;
	moduleId: string;
	phase: Phase;
	orderIndex: number;
	title: string;
	type: LevelRow["type"];
	instruction: string;
	parSteps: number | null;
	isLocked: boolean;
}

export interface AdventureHubResponse {
	dbConfigured: boolean;
	needsSeed: boolean;
	student: StudentRow | null;
	viewerGrade: number;
	entitlement: StudentEntitlement;
	modules: HubModuleItem[];
	levels: HubLevelSummary[];
	progressByLevelId: Record<string, StudentProgressRow>;
	summary: {
		totalStars: number;
		maxStars: number;
		completedLevels: number;
		totalLevels: number;
		badges: StudentBadge[];
	};
}

export interface TeacherStudentRow {
	id: string;
	nickname: string;
	avatarId: StudentRow["avatarId"];
	grade: number;
	phase: Phase;
	classCode: string;
	completedCount: number;
	totalStars: number;
	averageStars: number;
	totalAttempts: number;
	lastActiveAt: string;
}

export interface TeacherLevelRow {
	id: string;
	moduleId: string;
	moduleTitle: string;
	phase: Phase;
	orderIndex: number;
	title: string;
	type: LevelRow["type"];
	instruction: string;
	hint: string;
	parSteps: number | null;
	payloadJson: LevelRow["payloadJson"];
	objectiveIds: string[];
	assessmentRole: AssessmentRole;
	ownerAccountId: string | null;
	isEditable: boolean;
	isPublished: boolean;
}

export interface TeacherExamResultRow {
	id: string;
	studentId: string | null;
	studentName: string;
	grade: number;
	phase: Phase;
	classCode: string;
	levelId: string;
	levelTitle: string;
	levelType: LevelRow["type"];
	durationSeconds: number;
	timeTakenSeconds: number;
	timedOut: boolean;
	completedGoal: boolean;
	progressPercent: number;
	score: number;
	predicate: string;
	summaryNote: string;
	teacherNote: string | null;
	createdAt: string;
}

export function getSystemStatusFn() {
	return rkGet<{ dbConfigured: boolean; teacherPasscodeConfigured: boolean }>(
		"/api/rk/system-status",
	);
}

export function createStudentFn(args: {
	data: {
		nickname: string;
		avatarId: AvatarId;
		grade: number;
		classCode?: string;
		joinPin?: string;
	};
}) {
	return rkPost<
		| { ok: true; dbConfigured: true; student: StudentRow }
		| { ok: false; dbConfigured: boolean; error: string }
	>("/api/rk/students", args.data);
}

export function getStudentByTokenFn(args: { data: { token: string } }) {
	return rkGet<{ dbConfigured: boolean; student: StudentRow | null }>(
		"/api/rk/students/by-token",
		{ token: args.data.token },
	);
}

export function verifyStudentTokensFn(args: { data: { tokens: string[] } }) {
	return rkPost<{
		dbConfigured: boolean;
		validStudents: Array<{
			token: string;
			nickname: string;
			avatarId: AvatarId;
			grade: number;
			phase: Phase;
			classCode: string | null;
		}>;
	}>("/api/rk/students/verify-tokens", args.data);
}

export function updateStudentGradeFn(args: {
	data: { token: string; grade: number };
}) {
	return rkPost<StudentRow>("/api/rk/students/grade", args.data);
}

export function getAdventureHubFn(args: {
	data: { studentToken?: string; guestGrade?: number };
}) {
	return rkGet<AdventureHubResponse>("/api/rk/adventure-hub", {
		studentToken: args.data.studentToken,
		guestGrade: args.data.guestGrade,
	});
}

export function getLevelDetailFn(args: {
	data: { levelId: string; studentToken?: string; guestGrade?: number };
}) {
	return rkGet<{
		dbConfigured: boolean;
		locked: boolean;
		entitlement: StudentEntitlement;
		level: LevelRow | null;
		lockedTitle: string | null;
		module: ModuleRow | null;
		nextLevelId: string | null;
		prevLevelId: string | null;
		student: StudentRow | null;
		progress: StudentProgressRow | null;
	}>(`/api/rk/levels/${encodeURIComponent(args.data.levelId)}`, {
		studentToken: args.data.studentToken,
		guestGrade: args.data.guestGrade,
	});
}

export function saveProgressFn(args: {
	data: {
		studentToken: string;
		levelId: string;
		completed: boolean;
		stars: number;
		stepsUsed?: number | null;
		submittedProgram?: PuzzleCommand[];
	};
}) {
	return rkPost<{
		ok: boolean;
		dbConfigured: boolean;
		progress: StudentProgressRow | null;
	}>("/api/rk/progress", args.data);
}

export function getTeacherSessionFn() {
	return rkGet<{
		authenticated: boolean;
		role: AccountRole | null;
		accountId: string | null;
		dbConfigured: boolean;
		passcodeConfigured: boolean;
	}>("/api/rk/teacher/session");
}

export function loginTeacherFn(args: { data: { passcode: string } }) {
	return rkPost<{ ok: true } | { ok: false; error: string }>(
		"/api/rk/teacher/login",
		args.data,
	);
}

export function logoutTeacherFn() {
	return rkPost<{ ok: true }>("/api/rk/teacher/logout");
}

export function getStudentsWorkspaceFn() {
	return rkGet<{
		dbConfigured: boolean;
		role: AccountRole;
		isPro: boolean;
		planName: string;
		maxStudents: number;
		ownedClassCodes: string[];
		students: TeacherStudentRow[];
		examResults: TeacherExamResultRow[];
	}>("/api/rk/teacher/students-workspace");
}

export function getCurriculumWorkspaceFn() {
	return rkGet<{
		dbConfigured: boolean;
		role: AccountRole;
		isPro: boolean;
		planName: string;
		modules: ModuleRow[];
		levels: TeacherLevelRow[];
	}>("/api/rk/teacher/curriculum-workspace");
}

export function getTeacherDashboardDataFn() {
	return rkGet<{
		dbConfigured: boolean;
		role: AccountRole;
		isPro: boolean;
		planName: string;
		maxStudents: number;
		ownedClassCodes: string[];
		students: TeacherStudentRow[];
		modules: ModuleRow[];
		levels: TeacherLevelRow[];
		examResults: TeacherExamResultRow[];
	}>("/api/rk/teacher/dashboard");
}

export function upsertModuleFn(args: {
	data: {
		id?: string;
		slug: string;
		phase: Phase;
		title: string;
		description: string;
		orderIndex: number;
		icon?: string;
		isPublished?: boolean;
		curriculumPlanJson?: ModuleCurriculumPlan;
	};
}) {
	return rkPost<ModuleRow>("/api/rk/teacher/modules", args.data);
}

export function updateModuleCurriculumPlanFn(args: {
	data: { moduleId: string; curriculumPlanJson: ModuleCurriculumPlan };
}) {
	return rkPost<ModuleRow>("/api/rk/teacher/modules/curriculum-plan", args.data);
}

export function upsertLevelFn(args: {
	data: {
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
		objectiveIds?: string[];
		assessmentRole?: AssessmentRole;
		isPublished?: boolean;
	};
}) {
	return rkPost<LevelRow>("/api/rk/teacher/levels", args.data);
}

export function toggleLevelPublishFn(args: {
	data: { id: string; isPublished: boolean };
}) {
	return rkPost<LevelRow>("/api/rk/teacher/levels/publish", args.data);
}

export function deleteLevelFn(args: { data: { id: string } }) {
	return rkPost<{ ok: true }>("/api/rk/teacher/levels/delete", args.data);
}

export function getExamStationDataFn() {
	return rkGet<{
		dbConfigured: boolean;
		isPro: boolean;
		ownedClassCodes: string[];
		students: StudentRow[];
		levels: LevelRow[];
		recentResults: TeacherExamResultRow[];
	}>("/api/rk/exam/station");
}

export function saveExamResultFn(args: {
	data: {
		studentId?: string | null;
		studentName: string;
		avatarId?: AvatarId;
		grade: number;
		classCode?: string;
		levelId: string;
		levelTitle: string;
		levelType: LevelType;
		durationSeconds: number;
		timeTakenSeconds: number;
		timedOut: boolean;
		completedGoal: boolean;
		progressPercent: number;
		score: number;
		predicate: "A" | "B" | "C" | "D";
		summaryNote: string;
		teacherNote?: string;
	};
}) {
	return rkPost<TeacherExamResultRow>("/api/rk/exam/results", args.data);
}

export function updateExamTeacherNoteFn(args: {
	data: { id: string; teacherNote: string };
}) {
	return rkPost<TeacherExamResultRow>("/api/rk/exam/results/note", args.data);
}

export function deleteExamResultFn(args: { data: { id: string } }) {
	return rkPost<{ ok: true }>("/api/rk/exam/results/delete", args.data);
}

export function deleteStudentsFn(args: {
	data: { ids: string[]; deleteExamHistory?: boolean };
}) {
	return rkPost<{
		ok: true;
		deletedCount: number;
		deletedTokens: string[];
	}>("/api/rk/teacher/students/delete", args.data);
}
