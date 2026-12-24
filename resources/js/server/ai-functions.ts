import { rkGet, rkPost } from "#/lib/api-client";
import type { ModuleCurriculumPlan } from "#/lib/curriculum-plan";
import type { BiboMood, LevelPayload, LevelType, Phase } from "#/lib/types";

export function getAiStatusFn() {
	return rkGet<{
		aiConfigured: boolean;
		textModel: string;
		ttsModel: string;
	}>("/api/rk/ai-status");
}

export function synthesizeSpeechFn(args: {
	data: {
		text: string;
		mood?: BiboMood;
		voice?: "Puck" | "Kore";
		studentToken?: string;
	};
}) {
	return rkPost<
		| { ok: true; audioBase64: string; mimeType: string }
		| { ok: false; fallback: true; reason: string }
	>("/api/rk/ai/tts", args.data);
}

export function askBiboCoachFn(args: {
	data: {
		phase: Phase;
		levelTitle: string;
		levelType: LevelType;
		instruction: string;
		baseHint: string;
		parSteps?: number | null;
		currentBlocks?: string[];
		lastFeedback?: string;
		studentNickname?: string;
		studentToken?: string;
	};
}) {
	return rkPost<{
		ok: boolean;
		configured: boolean;
		requiresPro: boolean;
		message: string;
		mood: BiboMood;
	}>("/api/rk/ai/coach", args.data);
}

export function askBiboChatFn(args: {
	data: {
		question: string;
		phase: Phase;
		nickname?: string;
		studentToken?: string;
		history?: Array<{ role: "student" | "bibo"; text: string }>;
	};
}) {
	return rkPost<{
		ok: boolean;
		configured: boolean;
		requiresPro: boolean;
		reply: string;
	}>("/api/rk/ai/chat", args.data);
}

export function generateLevelWithAiFn(args: {
	data: {
		topic: string;
		phase: Phase;
		type: LevelType;
	};
}) {
	return rkPost<
		| {
				ok: true;
				draft: {
					title: string;
					instruction: string;
					hint: string;
					parSteps: number | null;
					payloadJson: LevelPayload;
				};
		  }
		| { ok: false; error: string }
	>("/api/rk/ai/generate-level", args.data);
}

export function generateCurriculumPlanWithAiFn(args: {
	data: {
		topic: string;
		moduleTitle?: string;
		phase: Phase;
		targetGrades?: number[];
		durationJp?: string;
	};
}) {
	return rkPost<
		| { ok: true; plan: ModuleCurriculumPlan }
		| { ok: false; error: string }
	>("/api/rk/ai/generate-curriculum-plan", args.data);
}
