import { z } from "zod";

export const phaseSchema = z.enum(["A", "B", "C"]);
export type Phase = z.infer<typeof phaseSchema>;

export const levelTypeSchema = z.enum(["lesson", "quiz", "grid_puzzle"]);
export type LevelType = z.infer<typeof levelTypeSchema>;

export const avatarIdSchema = z.enum([
	"bibo-sky",
	"bibo-amber",
	"bibo-mint",
	"bibo-coral",
	"bibo-violet",
	"bibo-teal",
]);
export type AvatarId = z.infer<typeof avatarIdSchema>;

export const directionSchema = z.enum(["N", "E", "S", "W"]);
export type Direction = z.infer<typeof directionSchema>;

export const biboMoodSchema = z.enum([
	"happy",
	"thinking",
	"cheering",
	"encouraging",
]);
export type BiboMood = z.infer<typeof biboMoodSchema>;

/* Lesson payload schemas */

export const lessonCardSchema = z.object({
	id: z.string().min(1),
	title: z.string().min(1),
	body: z.string().min(1),
	illustration: z.enum([
		"sequence",
		"arrows",
		"loop",
		"bug",
		"condition",
		"robot-star",
		"steps",
		"battery",
		"variable",
	]),
	biboMood: biboMoodSchema,
	callout: z.string().optional(),
});

export const lessonPayloadSchema = z.object({
	kind: z.literal("lesson"),
	cards: z.array(lessonCardSchema).min(1),
	quickCheck: z.object({
		question: z.string().min(1),
		options: z
			.array(
				z.object({
					id: z.string().min(1),
					label: z.string().min(1),
					emoji: z.string().min(1),
				}),
			)
			.min(2),
		correctOptionId: z.string().min(1),
		successFeedback: z.string().min(1),
		retryFeedback: z.string().min(1),
	}),
});
export type LessonPayload = z.infer<typeof lessonPayloadSchema>;

/* Quiz payload schemas */

export const visualTokenSchema = z.object({
	label: z.string(),
	color: z.string(),
	shape: z.enum([
		"circle",
		"square",
		"triangle",
		"star",
		"arrow-right",
		"arrow-up",
		"arrow-down",
		"arrow-left",
		"question",
	]),
});

export const quizVisualChoiceSchema = z.object({
	kind: z.literal("quiz"),
	format: z.literal("visual_choice"),
	questions: z
		.array(
			z.object({
				id: z.string().min(1),
				prompt: z.string().min(1),
				visualSequence: z.array(visualTokenSchema).optional(),
				options: z
					.array(
						z.object({
							id: z.string().min(1),
							label: z.string().min(1),
							emoji: z.string().min(1),
							color: z.string().optional(),
						}),
					)
					.min(2),
				correctOptionId: z.string().min(1),
				explanation: z.string().min(1),
			}),
		)
		.min(1),
});

export const quizOrderStepsSchema = z.object({
	kind: z.literal("quiz"),
	format: z.literal("order_steps"),
	prompt: z.string().min(1),
	steps: z
		.array(
			z.object({
				id: z.string().min(1),
				label: z.string().min(1),
				emoji: z.string().min(1),
			}),
		)
		.min(2),
	correctOrder: z.array(z.string().min(1)).min(2),
	explanation: z.string().min(1),
});

export const quizFindBugSchema = z.object({
	kind: z.literal("quiz"),
	format: z.literal("find_bug"),
	prompt: z.string().min(1),
	goalSummary: z.string().min(1),
	programSteps: z
		.array(
			z.object({
				id: z.string().min(1),
				label: z.string().min(1),
				icon: z.string().min(1),
			}),
		)
		.min(2),
	bugStepId: z.string().min(1),
	fixSuggestion: z.string().min(1),
	explanation: z.string().min(1),
});

export const quizPayloadSchema = z.union([
	quizVisualChoiceSchema,
	quizOrderStepsSchema,
	quizFindBugSchema,
]);
export type QuizPayload = z.infer<typeof quizPayloadSchema>;

/* Grid puzzle payload schemas */

export const gridCoordSchema = z.object({
	x: z.number().int().min(0).max(9),
	y: z.number().int().min(0).max(9),
});
export type GridCoord = z.infer<typeof gridCoordSchema>;

export const repeatActionSchema = z.enum([
	"FORWARD",
	"SMART_RIGHT",
	"SMART_LEFT",
]);
export type RepeatAction = z.infer<typeof repeatActionSchema>;

export const puzzleCommandSchema = z.discriminatedUnion("type", [
	z.object({ type: z.literal("UP") }),
	z.object({ type: z.literal("DOWN") }),
	z.object({ type: z.literal("LEFT") }),
	z.object({ type: z.literal("RIGHT") }),
	z.object({ type: z.literal("FORWARD") }),
	z.object({ type: z.literal("TURN_LEFT") }),
	z.object({ type: z.literal("TURN_RIGHT") }),
	z.object({ type: z.literal("IF_BLOCKED_RIGHT") }),
	z.object({ type: z.literal("IF_BLOCKED_LEFT") }),
	z.object({
		type: z.literal("REPEAT"),
		count: z.number().int().min(2).max(6),
		action: repeatActionSchema,
	}),
]);
export type PuzzleCommand = z.infer<typeof puzzleCommandSchema>;

export const gridPuzzlePayloadSchema = z.object({
	kind: z.literal("grid_puzzle"),
	gridSize: z.number().int().min(4).max(6),
	commandMode: z.enum(["arrows", "relative", "smart"]),
	start: z.object({
		x: z.number().int().min(0).max(5),
		y: z.number().int().min(0).max(5),
		dir: directionSchema,
	}),
	goal: gridCoordSchema,
	goalKind: z.enum(["battery", "star"]).default("battery"),
	obstacles: z.array(
		z.object({
			x: z.number().int().min(0).max(5),
			y: z.number().int().min(0).max(5),
			kind: z.enum(["rock", "hole"]).default("rock"),
		}),
	),
	bonus: gridCoordSchema.optional(),
	allowRepeat: z.boolean().default(false),
	allowConditional: z.boolean().default(false),
	maxBlocks: z.number().int().min(3).max(20).default(14),
	initialProgram: z.array(puzzleCommandSchema).optional(),
	debugMode: z.boolean().optional(),
});
export type GridPuzzlePayload = z.infer<typeof gridPuzzlePayloadSchema>;

/* Unified level payload schema */

export const levelPayloadSchema = z.union([
	lessonPayloadSchema,
	quizPayloadSchema,
	gridPuzzlePayloadSchema,
]);
export type LevelPayload = z.infer<typeof levelPayloadSchema>;

/* Pedagogical phase metadata */

export function gradeToPhase(grade: number): Phase {
	if (grade <= 2) return "A";
	if (grade <= 4) return "B";
	return "C";
}

export const PHASE_META: Record<
	Phase,
	{
		code: Phase;
		label: string;
		grades: string;
		title: string;
		tagline: string;
		badgeClass: string;
		accentBg: string;
		borderClass: string;
	}
> = {
	A: {
		code: "A",
		label: "Fase A",
		grades: "Kelas 1-2 SD",
		title: "Petualangan Arah & Pola",
		tagline: "Susun arah panah dan temukan pola seru bersama Bibo.",
		badgeClass: "rk-badge rk-badge-info",
		accentBg: "rk-alert-info",
		borderClass: "border-[var(--rk-info-line)]",
	},
	B: {
		code: "B",
		label: "Fase B",
		grades: "Kelas 3-4 SD",
		title: "Misi Perulangan & Detektif Bug",
		tagline: "Pakai blok Ulangi dan perbaiki langkah Bibo yang keliru.",
		badgeClass: "rk-badge rk-badge-warning",
		accentBg: "rk-alert-warning",
		borderClass: "border-[var(--rk-warning-line)]",
	},
	C: {
		code: "C",
		label: "Fase C",
		grades: "Kelas 5-6 SD",
		title: "Logika Pintar & Efisiensi",
		tagline: "Gunakan logika Jika-Maka dan hemat langkah demi 3 bintang.",
		badgeClass: "rk-badge rk-badge-success",
		accentBg: "rk-alert-success",
		borderClass: "border-[var(--rk-success-line)]",
	},
};

export const AVATAR_OPTIONS: Array<{
	id: AvatarId;
	name: string;
	primary: string;
	secondary: string;
	accent: string;
}> = [
	{
		id: "bibo-sky",
		name: "Bibo Langit",
		primary: "#0EA5E9",
		secondary: "#BAE6FD",
		accent: "#F59E0B",
	},
	{
		id: "bibo-amber",
		name: "Bibo Surya",
		primary: "#F59E0B",
		secondary: "#FDE68A",
		accent: "#0EA5E9",
	},
	{
		id: "bibo-mint",
		name: "Bibo Mint",
		primary: "#10B981",
		secondary: "#A7F3D0",
		accent: "#F59E0B",
	},
	{
		id: "bibo-coral",
		name: "Bibo Koral",
		primary: "#FB7185",
		secondary: "#FECDD3",
		accent: "#38BDF8",
	},
	{
		id: "bibo-violet",
		name: "Bibo Galaksi",
		primary: "#8B5CF6",
		secondary: "#DDD6FE",
		accent: "#FBBF24",
	},
	{
		id: "bibo-teal",
		name: "Bibo Samudra",
		primary: "#14B8A6",
		secondary: "#99F6E4",
		accent: "#FB923C",
	},
];

/* SaaS roles, plans, payments, and entitlements */

export const accountRoleSchema = z.enum(["parent", "teacher", "super_admin"]);
export type AccountRole = z.infer<typeof accountRoleSchema>;

export const accessTierSchema = z.enum(["free", "pro"]);
export type AccessTier = z.infer<typeof accessTierSchema>;

export const paymentProviderSchema = z.enum([
	"shopeepay_manual",
	"midtrans",
	"duitku",
	"mayar",
]);
export type PaymentProvider = z.infer<typeof paymentProviderSchema>;

export const paymentOrderStatusSchema = z.enum([
	"pending",
	"waiting_verification",
	"paid",
	"rejected",
	"expired",
]);
export type PaymentOrderStatus = z.infer<typeof paymentOrderStatusSchema>;

export const subscriptionStatusSchema = z.enum([
	"active",
	"expired",
	"cancelled",
]);
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;

export interface StudentEntitlement {
	isPro: boolean;
	source: "free" | "parent" | "school" | "super_admin";
	label: string;
	expiresAt: string | null;
	schoolClassName: string | null;
	teacherAccountId: string | null;
}
