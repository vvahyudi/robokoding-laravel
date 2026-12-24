import type {
	AssessmentRole,
	ModuleCurriculumPlan,
} from "#/lib/curriculum-plan";
import type { PdfReportConfig } from "#/lib/pdf-report";
import type {
	AccessTier,
	AccountRole,
	AvatarId,
	LevelPayload,
	LevelType,
	PaymentOrderStatus,
	PaymentProvider,
	Phase,
	SubscriptionStatus,
} from "#/lib/types";

export interface AccountRow {
	id: string;
	email: string;
	fullName: string;
	whatsapp: string | null;
	organizationName: string | null;
	role: AccountRole;
	familyCode: string | null;
	pdfReportConfig?: PdfReportConfig | null;
	createdAt?: string | Date;
	lastLoginAt?: string | Date;
}

export interface SubscriptionPlanRow {
	id: string;
	code: string;
	targetRole: "parent" | "teacher";
	name: string;
	description: string;
	priceIdr: number;
	durationDays: number;
	maxStudents: number;
	featuresJson: string[];
	badgeLabel: string | null;
	orderIndex: number;
	isActive: boolean;
}

export interface SubscriptionRow {
	id: string;
	accountId: string;
	planId: string | null;
	status: SubscriptionStatus;
	maxStudents: number;
	currentPeriodStart: string | Date;
	currentPeriodEnd: string | Date;
	createdAt: string | Date;
	updatedAt: string | Date;
}

export interface PaymentOrderRow {
	id: string;
	invoiceNumber: string;
	accountId: string;
	planId: string;
	provider: PaymentProvider;
	baseAmountIdr: number;
	uniqueCode: number;
	totalAmountIdr: number;
	status: PaymentOrderStatus;
	payerName: string | null;
	payerNote: string | null;
	externalRef?: string | null;
	verifiedByAccountId?: string | null;
	expiresAt: string | Date;
	paidAt: string | Date | null;
	createdAt: string | Date;
}

export interface PaymentSettingsRow {
	id: string;
	merchantName: string;
	qrisImageUrl: string | null;
	qrisInstructions: string;
	supportWhatsapp: string | null;
	activeProvider: PaymentProvider;
	updatedAt: string | Date;
}

export interface SchoolClassRow {
	id: string;
	classCode: string;
	className: string;
	teacherAccountId: string;
	gradeHint?: number | null;
	allowSelfJoin: boolean;
	joinPin: string | null;
	isActive: boolean;
	createdAt: string | Date;
}

export interface StudentRow {
	id: string;
	token: string;
	nickname: string;
	avatarId: AvatarId;
	grade: number;
	phase: Phase;
	classCode: string | null;
	parentAccountId: string | null;
	createdAt: string | Date;
	lastActiveAt: string | Date;
}

export interface ModuleRow {
	id: string;
	slug: string;
	phase: Phase;
	title: string;
	description: string;
	orderIndex: number;
	icon: string;
	accessTier: AccessTier;
	freeForGrades: number[];
	curriculumPlanJson: ModuleCurriculumPlan | null;
	ownerAccountId: string | null;
	isPublished: boolean;
}

export interface LevelRow {
	id: string;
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
	ownerAccountId: string | null;
	isPublished: boolean;
}

export interface StudentProgressRow {
	id: string;
	studentId: string;
	levelId: string;
	completed: boolean;
	stars: number;
	attempts: number;
	bestSteps: number | null;
	updatedAt: string | Date;
}

export interface ExamResultRow {
	id: string;
	studentId: string | null;
	studentName: string;
	grade: number;
	phase: Phase;
	classCode: string | null;
	teacherAccountId: string | null;
	levelId: string;
	levelTitle: string;
	levelType: LevelType;
	durationSeconds: number;
	timeTakenSeconds: number;
	timedOut: boolean;
	completedGoal: boolean;
	progressPercent: number;
	score: number;
	predicate: string;
	summaryNote: string;
	teacherNote: string | null;
	createdAt: string | Date;
}
