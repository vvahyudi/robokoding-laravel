import { simulatePuzzle } from "./puzzle-engine";
import type {
	GridPuzzlePayload,
	LessonPayload,
	LevelPayload,
	PuzzleCommand,
	QuizPayload,
} from "./types";

export type ExamPredicate = "A" | "B" | "C" | "D";

export interface ScoreBreakdownItem {
	label: string;
	earned: number;
	max: number;
}

export interface ExamEvaluationResult {
	completedGoal: boolean;
	timedOut: boolean;
	progressPercent: number;
	score: number;
	predicate: ExamPredicate;
	summaryNote: string;
	breakdown: ScoreBreakdownItem[];
}

export type QuizExamSnapshot =
	| {
			format: "visual_choice";
			solvedCount: number;
			totalQuestions: number;
			mistakes: number;
			currentPickedCorrect: boolean;
	  }
	| {
			format: "order_steps";
			orderedIds: string[];
			mistakes: number;
			solved: boolean;
	  }
	| {
			format: "find_bug";
			solved: boolean;
			mistakes: number;
			attempted: boolean;
	  };

export interface LessonExamSnapshot {
	maxCardIndexReached: number;
	totalCards: number;
	quickCheckSolved: boolean;
	mistakes: number;
}

export type LiveExamSnapshot =
	| { kind: "grid_puzzle"; program: PuzzleCommand[] }
	| { kind: "quiz"; quiz: QuizExamSnapshot }
	| { kind: "lesson"; lesson: LessonExamSnapshot };

export function scoreToPredicate(score: number): ExamPredicate {
	if (score >= 85) return "A";
	if (score >= 70) return "B";
	if (score >= 50) return "C";
	return "D";
}

export function predicateLabel(predicate: ExamPredicate): string {
	switch (predicate) {
		case "A":
			return "Sangat Baik";
		case "B":
			return "Baik";
		case "C":
			return "Cukup";
		case "D":
			return "Perlu Bimbingan";
	}
}

function manhattan(x1: number, y1: number, x2: number, y2: number): number {
	return Math.abs(x1 - x2) + Math.abs(y1 - y2);
}

export function evaluateGridPuzzleExam(
	payload: GridPuzzlePayload,
	program: PuzzleCommand[],
	parSteps: number | null,
	timedOut: boolean,
): ExamEvaluationResult {
	if (program.length === 0) {
		return {
			completedGoal: false,
			timedOut,
			progressPercent: 0,
			score: 0,
			predicate: "D",
			summaryNote: timedOut
				? "Waktu habis (2 menit). Siswa belum sempat menyusun blok perintah di papan."
				: "Belum ada blok perintah yang disusun.",
			breakdown: [
				{ label: "Penyusunan Blok", earned: 0, max: 15 },
				{ label: "Kemajuan ke Tujuan", earned: 0, max: 50 },
				{ label: "Ketepatan Navigasi", earned: 0, max: 20 },
				{ label: "Efisiensi & Bonus", earned: 0, max: 15 },
			],
		};
	}

	const trace = simulatePuzzle(payload, program, parSteps);

	// 1. Full Goal Completion (85 - 100 pts)
	if (trace.outcome === "success") {
		const efficiencyPts =
			parSteps === null
				? 10
				: program.length <= parSteps
					? 10
					: program.length <= parSteps + 2
						? 5
						: 0;
		const bonusPts = payload.bonus ? (trace.collectedBonus ? 5 : 0) : 5;
		const score = Math.min(100, 85 + efficiencyPts + bonusPts);

		return {
			completedGoal: true,
			timedOut,
			progressPercent: 100,
			score,
			predicate: scoreToPredicate(score),
			summaryNote: `Tuntas mencapai tujuan menggunakan ${program.length} blok${
				payload.bonus
					? trace.collectedBonus
						? " + meraih Baut Emas"
						: " (tanpa Baut Emas)"
					: ""
			}!`,
			breakdown: [
				{ label: "Penyusunan Blok", earned: 15, max: 15 },
				{ label: "Mencapai Tujuan", earned: 50, max: 50 },
				{ label: "Ketepatan Navigasi", earned: 20, max: 20 },
				{
					label: "Efisiensi & Bonus",
					earned: efficiencyPts + bonusPts,
					max: 15,
				},
			],
		};
	}

	// 2. Partial Progress Evaluation (when 2-minute timer expires mid-way or submitted incomplete)
	const initialDist = Math.max(
		1,
		manhattan(payload.start.x, payload.start.y, payload.goal.x, payload.goal.y),
	);

	let minRemainingDist = initialDist;
	let validMoveCount = 0;
	for (const frame of trace.frames) {
		const d = manhattan(frame.x, frame.y, payload.goal.x, payload.goal.y);
		if (d < minRemainingDist) {
			minRemainingDist = d;
		}
		if (frame.event === "move" || frame.event === "bonus") {
			validMoveCount += 1;
		}
	}

	const distanceClosedRatio = Math.max(
		0,
		Math.min(0.95, (initialDist - minRemainingDist) / initialDist),
	);
	const progressPercent = Math.max(
		validMoveCount > 0 ? 15 : 8,
		Math.round(distanceClosedRatio * 100),
	);

	// Rubric for partial completion (max 80 so full goal completion 85-100 is always higher):
	// - Effort & Block Structure: up to 15 pts
	const structurePts = Math.min(15, 7 + program.length * 4);
	// - Spatial Progress Toward Goal: up to 50 pts
	const distancePts = Math.round(distanceClosedRatio * 50);
	// - Safe Navigation (no collision vs bumped after moving): up to 10 pts
	const navPts =
		trace.outcome === "incomplete" ? 10 : validMoveCount > 0 ? 5 : 0;
	// - Concept / Bonus usage (used loop/conditional or picked up bonus): up to 5 pts
	const usedSmartConcept = program.some(
		(c) =>
			c.type === "REPEAT" ||
			c.type === "IF_BLOCKED_RIGHT" ||
			c.type === "IF_BLOCKED_LEFT",
	);
	const conceptBonusPts = trace.collectedBonus || usedSmartConcept ? 5 : 0;

	const score = Math.min(
		80,
		structurePts + distancePts + navPts + conceptBonusPts,
	);

	const statusPrefix = timedOut ? "Waktu habis (2 menit)." : "Dihentikan.";
	const detailText =
		trace.outcome === "incomplete"
			? `Siswa menyusun ${program.length} blok valid dan mengantar Bibo ${Math.round(distanceClosedRatio * 100)}% lebih dekat ke tujuan tanpa menabrak.`
			: `Siswa menyusun ${program.length} blok (${validMoveCount} langkah aman, mendekati tujuan ${Math.round(distanceClosedRatio * 100)}%), namun mentok pada blok ke-${(trace.failedBlockIndex ?? 0) + 1}.`;

	return {
		completedGoal: false,
		timedOut,
		progressPercent,
		score,
		predicate: scoreToPredicate(score),
		summaryNote: `${statusPrefix} ${detailText}`,
		breakdown: [
			{ label: "Penyusunan Blok", earned: structurePts, max: 15 },
			{ label: "Kemajuan ke Tujuan", earned: distancePts, max: 50 },
			{ label: "Ketepatan Navigasi", earned: navPts, max: 20 },
			{ label: "Konsep & Bonus", earned: conceptBonusPts, max: 15 },
		],
	};
}

export function evaluateQuizExam(
	payload: QuizPayload,
	snapshot: QuizExamSnapshot | undefined,
	timedOut: boolean,
): ExamEvaluationResult {
	if (!snapshot) {
		return {
			completedGoal: false,
			timedOut,
			progressPercent: 0,
			score: 0,
			predicate: "D",
			summaryNote: "Waktu habis sebelum siswa sempat memilih jawaban kuis.",
			breakdown: [{ label: "Jawaban Benar", earned: 0, max: 100 }],
		};
	}

	if (
		payload.format === "visual_choice" &&
		snapshot.format === "visual_choice"
	) {
		const total = Math.max(1, payload.questions.length);
		const solved = Math.min(
			total,
			snapshot.solvedCount + (snapshot.currentPickedCorrect ? 1 : 0),
		);
		const completedGoal = solved >= total;
		const progressPercent = Math.round((solved / total) * 100);
		const rawScore = Math.round((solved / total) * 100);
		const penalty = Math.min(15, snapshot.mistakes * 5);
		const score = solved === 0 ? 0 : Math.max(20, rawScore - penalty);

		return {
			completedGoal,
			timedOut,
			progressPercent,
			score,
			predicate: scoreToPredicate(score),
			summaryNote: completedGoal
				? `Menyelesaikan seluruh ${total} soal visual (${snapshot.mistakes} kali koreksi).`
				: `Waktu habis. Berhasil menjawab benar ${solved} dari ${total} soal (${progressPercent}%).`,
			breakdown: [
				{ label: "Soal Terjawab Benar", earned: rawScore, max: 100 },
				{
					label: "Ketelitian Percobaan",
					earned: Math.max(0, 15 - penalty),
					max: 15,
				},
			],
		};
	}

	if (payload.format === "order_steps" && snapshot.format === "order_steps") {
		const total = Math.max(1, payload.correctOrder.length);
		if (snapshot.solved) {
			const penalty = Math.min(15, snapshot.mistakes * 5);
			const score = Math.max(85, 100 - penalty);
			return {
				completedGoal: true,
				timedOut,
				progressPercent: 100,
				score,
				predicate: scoreToPredicate(score),
				summaryNote: `Berhasil menyusun seluruh ${total} langkah urutan dengan tepat!`,
				breakdown: [{ label: "Urutan Algoritma", earned: score, max: 100 }],
			};
		}

		let correctPositions = 0;
		for (let i = 0; i < snapshot.orderedIds.length; i++) {
			if (snapshot.orderedIds[i] === payload.correctOrder[i]) {
				correctPositions += 1;
			}
		}
		const placedCount = snapshot.orderedIds.length;

		// If the child already placed every card in the exact right order before timer expired (even without clicking Periksa), grant full completion!
		if (placedCount === total && correctPositions === total) {
			const penalty = Math.min(15, snapshot.mistakes * 5);
			const score = Math.max(85, 100 - penalty);
			return {
				completedGoal: true,
				timedOut,
				progressPercent: 100,
				score,
				predicate: scoreToPredicate(score),
				summaryNote: `Seluruh ${total} kartu sudah tersusun dalam urutan yang benar tepat saat waktu berakhir!`,
				breakdown: [{ label: "Urutan Algoritma", earned: score, max: 100 }],
			};
		}

		const progressPercent = Math.round(
			(Math.max(correctPositions, placedCount * 0.5) / total) * 100,
		);
		const posPts = Math.round((correctPositions / total) * 75);
		const effortPts = placedCount > 0 ? Math.min(15, 6 + placedCount * 4) : 0;
		const score = placedCount === 0 ? 0 : Math.min(80, posPts + effortPts);

		return {
			completedGoal: false,
			timedOut,
			progressPercent: Math.min(90, progressPercent),
			score,
			predicate: scoreToPredicate(score),
			summaryNote:
				placedCount === 0
					? "Waktu habis sebelum sempat menyusun kartu urutan."
					: `Waktu habis. Menyusun ${placedCount}/${total} kartu dengan ${correctPositions} langkah sudah di posisi urutan yang tepat.`,
			breakdown: [
				{ label: "Ketepatan Posisi Urutan", earned: posPts, max: 85 },
				{ label: "Usaha Penyusunan Kartu", earned: effortPts, max: 15 },
			],
		};
	}

	if (payload.format === "find_bug" && snapshot.format === "find_bug") {
		if (snapshot.solved) {
			const score =
				snapshot.mistakes === 0 ? 100 : snapshot.mistakes === 1 ? 88 : 78;
			return {
				completedGoal: true,
				timedOut,
				progressPercent: 100,
				score,
				predicate: scoreToPredicate(score),
				summaryNote: `Berhasil menemukan bug pada program Bibo (${snapshot.mistakes} salah pilih).`,
				breakdown: [
					{ label: "Ketepatan Deteksi Bug", earned: score, max: 100 },
				],
			};
		}
		const score = snapshot.attempted ? 30 : 0;
		return {
			completedGoal: false,
			timedOut,
			progressPercent: snapshot.attempted ? 40 : 0,
			score,
			predicate: scoreToPredicate(score),
			summaryNote: snapshot.attempted
				? "Waktu habis saat sedang menguji blok program untuk mencari bug."
				: "Waktu habis sebelum sempat memilih blok yang mengandung bug.",
			breakdown: [{ label: "Proses Investigasi Bug", earned: score, max: 100 }],
		};
	}

	return {
		completedGoal: false,
		timedOut,
		progressPercent: 0,
		score: 0,
		predicate: "D",
		summaryNote: "Tidak ada progres kuis yang tercatat.",
		breakdown: [],
	};
}

export function evaluateLessonExam(
	payload: LessonPayload,
	snapshot: LessonExamSnapshot | undefined,
	timedOut: boolean,
): ExamEvaluationResult {
	const totalCards = Math.max(1, payload.cards.length);
	if (!snapshot) {
		return {
			completedGoal: false,
			timedOut,
			progressPercent: 0,
			score: 0,
			predicate: "D",
			summaryNote: "Belum membuka kartu materi.",
			breakdown: [],
		};
	}
	if (snapshot.quickCheckSolved) {
		const score = snapshot.mistakes === 0 ? 100 : 90;
		return {
			completedGoal: true,
			timedOut,
			progressPercent: 100,
			score,
			predicate: scoreToPredicate(score),
			summaryNote: "Menyelesaikan seluruh kartu materi dan cek pemahaman.",
			breakdown: [
				{ label: "Membaca Materi", earned: 60, max: 60 },
				{ label: "Cek Pemahaman", earned: score - 60, max: 40 },
			],
		};
	}
	const cardsRead = Math.min(totalCards, snapshot.maxCardIndexReached + 1);
	const readPts = Math.round((cardsRead / totalCards) * 60);
	const progressPercent = Math.round((cardsRead / (totalCards + 1)) * 100);
	return {
		completedGoal: false,
		timedOut,
		progressPercent,
		score: readPts,
		predicate: scoreToPredicate(readPts),
		summaryNote: `Waktu habis. Membaca ${cardsRead} dari ${totalCards} kartu materi (belum menyelesaikan kuis akhir).`,
		breakdown: [
			{ label: "Membaca Materi", earned: readPts, max: 60 },
			{ label: "Cek Pemahaman", earned: 0, max: 40 },
		],
	};
}

export function evaluateExamAttempt(
	payload: LevelPayload,
	snapshot: LiveExamSnapshot | null,
	parSteps: number | null,
	timedOut: boolean,
): ExamEvaluationResult {
	if (payload.kind === "grid_puzzle") {
		const prog = snapshot?.kind === "grid_puzzle" ? snapshot.program : [];
		return evaluateGridPuzzleExam(payload, prog, parSteps, timedOut);
	}
	if (payload.kind === "quiz") {
		const qSnap = snapshot?.kind === "quiz" ? snapshot.quiz : undefined;
		return evaluateQuizExam(payload, qSnap, timedOut);
	}
	const lSnap = snapshot?.kind === "lesson" ? snapshot.lesson : undefined;
	return evaluateLessonExam(payload, lSnap, timedOut);
}
