import {
	ArrowDown,
	ArrowUp,
	Bug,
	CheckCircle2,
	ListOrdered,
	RotateCcw,
	Target,
	Wrench,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { SpeakButton } from "#/components/SpeakButton";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { playSoundEffect } from "#/lib/audio";
import type { QuizExamSnapshot } from "#/lib/exam-grading";
import type { AvatarId, QuizPayload } from "#/lib/types";
import { cn } from "#/lib/utils";

interface QuizPlayerProps {
	payload: QuizPayload;
	avatarId: AvatarId;
	locked?: boolean;
	onProgressChange?: (snapshot: QuizExamSnapshot) => void;
	onComplete: (stars: number) => void;
}

function VisualTokenShape({
	shape,
	color,
	label,
}: {
	shape: string;
	color: string;
	label: string;
}) {
	return (
		<div className="rk-sheet-flat flex min-w-[68px] flex-col items-center gap-1.5 px-3 py-2.5">
			<svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
				{shape === "circle" && <circle cx="20" cy="20" r="15" fill={color} />}
				{shape === "square" && (
					<rect x="6" y="6" width="28" height="28" rx="6" fill={color} />
				)}
				{shape === "triangle" && (
					<polygon points="20,5 35,34 5,34" fill={color} />
				)}
				{shape === "star" && (
					<polygon
						points="20,3 25,14 37,15 28,23 30,35 20,29 10,35 12,23 3,15 15,14"
						fill={color}
					/>
				)}
				{shape === "arrow-right" && (
					<path
						d="M7 20H31M22 10L32 20L22 30"
						stroke={color}
						strokeWidth="5"
						strokeLinecap="round"
						strokeLinejoin="round"
						fill="none"
					/>
				)}
				{shape === "arrow-up" && (
					<path
						d="M20 33V9M10 18L20 8L30 18"
						stroke={color}
						strokeWidth="5"
						strokeLinecap="round"
						strokeLinejoin="round"
						fill="none"
					/>
				)}
				{shape === "arrow-down" && (
					<path
						d="M20 7V31M10 22L20 32L30 22"
						stroke={color}
						strokeWidth="5"
						strokeLinecap="round"
						strokeLinejoin="round"
						fill="none"
					/>
				)}
				{shape === "arrow-left" && (
					<path
						d="M33 20H9M18 10L8 20L18 30"
						stroke={color}
						strokeWidth="5"
						strokeLinecap="round"
						strokeLinejoin="round"
						fill="none"
					/>
				)}
				{shape === "question" && (
					<>
						<rect
							x="4"
							y="4"
							width="32"
							height="32"
							rx="10"
							fill="#F1F5F9"
							stroke="#64748B"
							strokeWidth="2.5"
							strokeDasharray="4 3"
						/>
						<text
							x="20"
							y="27"
							textAnchor="middle"
							fontSize="20"
							fontWeight="800"
							fill="#334155"
						>
							?
						</text>
					</>
				)}
			</svg>
			<span className="text-[11px] font-bold text-text-body">{label}</span>
		</div>
	);
}

export function QuizPlayer({
	payload,
	avatarId,
	locked = false,
	onProgressChange,
	onComplete,
}: QuizPlayerProps) {
	if (payload.format === "visual_choice") {
		return (
			<VisualChoiceQuiz
				payload={payload}
				avatarId={avatarId}
				locked={locked}
				onProgressChange={onProgressChange}
				onComplete={onComplete}
			/>
		);
	}
	if (payload.format === "order_steps") {
		return (
			<OrderStepsQuiz
				payload={payload}
				avatarId={avatarId}
				locked={locked}
				onProgressChange={onProgressChange}
				onComplete={onComplete}
			/>
		);
	}
	return (
		<FindBugQuiz
			payload={payload}
			avatarId={avatarId}
			locked={locked}
			onProgressChange={onProgressChange}
			onComplete={onComplete}
		/>
	);
}

function VisualChoiceQuiz({
	payload,
	avatarId,
	locked,
	onProgressChange,
	onComplete,
}: {
	payload: Extract<QuizPayload, { format: "visual_choice" }>;
	avatarId: AvatarId;
	locked: boolean;
	onProgressChange?: (snapshot: QuizExamSnapshot) => void;
	onComplete: (stars: number) => void;
}) {
	const [qIndex, setQIndex] = useState(0);
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [mistakes, setMistakes] = useState(0);
	const [answeredCorrect, setAnsweredCorrect] = useState(false);

	useEffect(() => {
		onProgressChange?.({
			format: "visual_choice",
			solvedCount: qIndex,
			totalQuestions: payload.questions.length,
			mistakes,
			currentPickedCorrect: answeredCorrect,
		});
	}, [
		qIndex,
		payload.questions.length,
		mistakes,
		answeredCorrect,
		onProgressChange,
	]);

	const q = payload.questions[qIndex];
	if (!q) return null;

	const handlePick = (optId: string) => {
		if (answeredCorrect || locked) return;
		setPickedId(optId);
		if (optId === q.correctOptionId) {
			playSoundEffect("bonus");
			setAnsweredCorrect(true);
		} else {
			playSoundEffect("bump");
			setMistakes((m) => m + 1);
		}
	};

	const handleNext = () => {
		playSoundEffect("tap");
		if (qIndex + 1 < payload.questions.length) {
			setQIndex((i) => i + 1);
			setPickedId(null);
			setAnsweredCorrect(false);
		} else {
			playSoundEffect("win");
			const stars = mistakes === 0 ? 3 : 2;
			onComplete(stars);
		}
	};

	return (
		<Card className="mx-auto max-w-3xl">
			<CardContent className="p-6 sm:p-8 space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<Badge variant="warning">
						Soal {qIndex + 1} dari {payload.questions.length}
					</Badge>
					<SpeakButton text={q.prompt} mood="thinking" />
				</div>

				<div className="flex flex-col sm:flex-row items-center gap-4">
					<BiboMascot
						avatarId={avatarId}
						mood={
							answeredCorrect
								? "cheering"
								: pickedId && !answeredCorrect
									? "encouraging"
									: "thinking"
						}
						size={70}
						animate={false}
					/>
					<h2 className="font-display text-xl sm:text-2xl font-bold text-text-strong text-center sm:text-left">
						{q.prompt}
					</h2>
				</div>

				{q.visualSequence && q.visualSequence.length > 0 && (
					<div className="rk-tray flex flex-wrap items-center justify-center gap-2.5 p-4">
						{q.visualSequence
							.map((tok, pos) => ({ ...tok, keyId: `${q.id}-pos-${pos + 1}` }))
							.map((tok) => (
								<VisualTokenShape
									key={tok.keyId}
									shape={tok.shape}
									color={tok.color}
									label={tok.label}
								/>
							))}
					</div>
				)}

				<div className="grid gap-3 sm:grid-cols-3">
					{q.options.map((opt) => {
						const isPicked = pickedId === opt.id;
						const isRight = answeredCorrect && opt.id === q.correctOptionId;
						const isWrong = isPicked && opt.id !== q.correctOptionId;
						return (
							<button
								key={opt.id}
								type="button"
								onClick={() => handlePick(opt.id)}
								className={cn(
									"rk-sheet rk-card-interactive flex min-h-26 flex-col items-center justify-center gap-2 p-4 text-center text-text-strong",
									isRight && "rk-alert-success ring-2 ring-[var(--rk-primary)]",
									isWrong && "rk-alert-danger ring-2 ring-[var(--rk-danger)]",
								)}
							>
								<span className="text-3xl" aria-hidden="true">
									{opt.emoji}
								</span>
								<span className="text-base font-bold">{opt.label}</span>
							</button>
						);
					})}
				</div>

				{pickedId && (
					<Alert tone={answeredCorrect ? "success" : "danger"}>
						<span className="font-bold">
							{answeredCorrect
								? q.explanation
								: "Belum pas, amati polanya sekali lagi pelan-pelan."}
						</span>
					</Alert>
				)}

				{answeredCorrect && (
					<div className="flex justify-end">
						<Button variant="primary" size="play" onClick={handleNext}>
							<CheckCircle2 className="h-5 w-5" aria-hidden="true" />
							<span>
								{qIndex + 1 < payload.questions.length
									? "Soal Berikutnya"
									: "Selesaikan Kuis"}
							</span>
						</Button>
					</div>
				)}
			</CardContent>
		</Card>
	);
}

function OrderStepsQuiz({
	payload,
	avatarId,
	locked,
	onProgressChange,
	onComplete,
}: {
	payload: Extract<QuizPayload, { format: "order_steps" }>;
	avatarId: AvatarId;
	locked: boolean;
	onProgressChange?: (snapshot: QuizExamSnapshot) => void;
	onComplete: (stars: number) => void;
}) {
	const bankSteps = useMemo(() => {
		const isSameAsCorrect =
			payload.steps.length === payload.correctOrder.length &&
			payload.steps.every((s, idx) => s.id === payload.correctOrder[idx]);
		if (!isSameAsCorrect) {
			return payload.steps;
		}
		const evens = payload.steps.filter((_, idx) => idx % 2 === 1);
		const odds = payload.steps.filter((_, idx) => idx % 2 === 0).reverse();
		return [...evens, ...odds];
	}, [payload.steps, payload.correctOrder]);

	const [orderedIds, setOrderedIds] = useState<string[]>([]);
	const [feedback, setFeedback] = useState<{
		tone: "success" | "danger";
		text: string;
	} | null>(null);
	const [mistakes, setMistakes] = useState(0);
	const [solved, setSolved] = useState(false);

	useEffect(() => {
		onProgressChange?.({
			format: "order_steps",
			orderedIds,
			mistakes,
			solved,
		});
	}, [orderedIds, mistakes, solved, onProgressChange]);

	const stepMap = useMemo(() => {
		const m = new Map<string, (typeof payload.steps)[number]>();
		for (const s of payload.steps) m.set(s.id, s);
		return m;
	}, [payload.steps]);

	const availableSteps = bankSteps.filter((s) => !orderedIds.includes(s.id));

	const addStep = (id: string) => {
		if (solved || locked) return;
		playSoundEffect("tap");
		setFeedback(null);
		setOrderedIds((prev) => [...prev, id]);
	};

	const removeStep = (id: string) => {
		if (solved || locked) return;
		playSoundEffect("tap");
		setFeedback(null);
		setOrderedIds((prev) => prev.filter((item) => item !== id));
	};

	const moveStep = (index: number, delta: -1 | 1) => {
		if (solved || locked) return;
		const nextIdx = index + delta;
		if (nextIdx < 0 || nextIdx >= orderedIds.length) return;
		playSoundEffect("tap");
		setFeedback(null);
		setOrderedIds((prev) => {
			const next = [...prev];
			const temp = next[index];
			next[index] = next[nextIdx] as string;
			next[nextIdx] = temp as string;
			return next;
		});
	};

	const handleCheck = () => {
		if (orderedIds.length !== payload.correctOrder.length) {
			playSoundEffect("bump");
			setFeedback({
				tone: "danger",
				text: "Susun semua langkah terlebih dahulu sebelum diperiksa.",
			});
			return;
		}
		const allMatch = orderedIds.every(
			(id, idx) => id === payload.correctOrder[idx],
		);
		if (allMatch) {
			playSoundEffect("win");
			setSolved(true);
			setFeedback({ tone: "success", text: payload.explanation });
			onComplete(mistakes === 0 ? 3 : 2);
		} else {
			playSoundEffect("bump");
			setMistakes((m) => m + 1);
			const wrongIdx = orderedIds.findIndex(
				(id, idx) => id !== payload.correctOrder[idx],
			);
			setFeedback({
				tone: "danger",
				text: `Hampir tepat. Cek lagi langkah ke-${wrongIdx + 1}, lalu gunakan tombol panah atas/bawah untuk menukar posisinya.`,
			});
		}
	};

	return (
		<Card className="mx-auto max-w-4xl">
			<CardContent className="p-6 sm:p-8 space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<Badge variant="info">
						<ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
						<span>Urutkan Langkah (Ketuk untuk Menyusun)</span>
					</Badge>
					<SpeakButton text={payload.prompt} mood="thinking" />
				</div>

				<div className="flex flex-col sm:flex-row items-center gap-4">
					<BiboMascot
						avatarId={avatarId}
						mood={
							solved
								? "cheering"
								: feedback?.tone === "danger"
									? "encouraging"
									: "thinking"
						}
						size={70}
						animate={false}
					/>
					<h2 className="font-display text-xl sm:text-2xl font-bold text-text-strong text-center sm:text-left">
						{payload.prompt}
					</h2>
				</div>

				<div className="grid gap-5 md:grid-cols-2">
					<div className="rk-tray p-4 space-y-3">
						<h3 className="font-display text-base font-bold text-text-strong">
							1. Ketuk Kartu Langkah
						</h3>
						{availableSteps.length === 0 ? (
							<div className="rk-well p-4 text-center text-sm font-semibold text-text-muted">
								Semua langkah sudah dipindahkan ke kanan. Tekan Periksa Urutan.
							</div>
						) : (
							<div className="space-y-2.5">
								{availableSteps.map((step) => (
									<button
										key={step.id}
										type="button"
										onClick={() => addStep(step.id)}
										className="rk-sheet rk-card-interactive flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-sm sm:text-base font-bold text-text-strong"
									>
										<span className="text-xl" aria-hidden="true">
											{step.emoji}
										</span>
										<span>{step.label}</span>
									</button>
								))}
							</div>
						)}
					</div>

					<div className="rk-tray p-4 space-y-3">
						<h3 className="font-display text-base font-bold text-text-strong tabular-nums">
							2. Urutan Algoritmamu ({orderedIds.length}/{payload.steps.length})
						</h3>
						{orderedIds.length === 0 ? (
							<div className="rk-well p-5 text-center text-sm font-semibold text-text-muted">
								Belum ada langkah dipilih. Ketuk kartu di sebelah kiri mulai
								dari langkah pertama.
							</div>
						) : (
							<div className="space-y-2.5">
								{orderedIds.map((id, idx) => {
									const step = stepMap.get(id);
									if (!step) return null;
									return (
										<div
											key={id}
											className="rk-sheet flex min-h-14 items-center gap-2 px-3 py-2"
										>
											<Badge variant="ink" className="h-7 w-7 p-0 font-mono">
												{idx + 1}
											</Badge>
											<button
												type="button"
												onClick={() => removeStep(id)}
												title="Ketuk untuk melepas langkah ini"
												className="flex min-h-11 flex-1 items-center gap-2 text-left text-sm font-bold text-text-strong"
											>
												<span className="text-xl" aria-hidden="true">
													{step.emoji}
												</span>
												<span>{step.label}</span>
											</button>
											<div className="flex items-center gap-1 shrink-0">
												<Button
													variant="default"
													size="iconLg"
													disabled={idx === 0 || solved || locked}
													onClick={() => moveStep(idx, -1)}
													aria-label="Geser langkah ke atas"
												>
													<ArrowUp className="h-4 w-4" aria-hidden="true" />
												</Button>
												<Button
													variant="default"
													size="iconLg"
													disabled={
														idx === orderedIds.length - 1 || solved || locked
													}
													onClick={() => moveStep(idx, 1)}
													aria-label="Geser langkah ke bawah"
												>
													<ArrowDown className="h-4 w-4" aria-hidden="true" />
												</Button>
											</div>
										</div>
									);
								})}
							</div>
						)}
					</div>
				</div>

				{feedback && (
					<Alert tone={feedback.tone}>
						<span className="font-bold">{feedback.text}</span>
					</Alert>
				)}

				<div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line-hair">
					<Button
						variant="default"
						size="play"
						disabled={solved || locked}
						onClick={() => {
							playSoundEffect("tap");
							setOrderedIds([]);
							setFeedback(null);
						}}
					>
						<RotateCcw className="h-4 w-4" aria-hidden="true" />
						<span>Ulangi Susun</span>
					</Button>

					<Button
						variant="primary"
						size="play"
						disabled={solved || locked}
						onClick={handleCheck}
					>
						<CheckCircle2 className="h-5 w-5" aria-hidden="true" />
						<span>Periksa Urutan</span>
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}

function FindBugQuiz({
	payload,
	avatarId,
	locked,
	onProgressChange,
	onComplete,
}: {
	payload: Extract<QuizPayload, { format: "find_bug" }>;
	avatarId: AvatarId;
	locked: boolean;
	onProgressChange?: (snapshot: QuizExamSnapshot) => void;
	onComplete: (stars: number) => void;
}) {
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [mistakes, setMistakes] = useState(0);
	const [solved, setSolved] = useState(false);

	useEffect(() => {
		onProgressChange?.({
			format: "find_bug",
			solved,
			mistakes,
			attempted: pickedId !== null,
		});
	}, [solved, mistakes, pickedId, onProgressChange]);

	const handleTapStep = (stepId: string) => {
		if (solved || locked) return;
		setPickedId(stepId);
		if (stepId === payload.bugStepId) {
			playSoundEffect("win");
			setSolved(true);
			onComplete(mistakes === 0 ? 3 : 2);
		} else {
			playSoundEffect("bump");
			setMistakes((m) => m + 1);
		}
	};

	return (
		<Card className="mx-auto max-w-3xl">
			<CardContent className="p-6 sm:p-8 space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<Badge variant="destructive">
						<Bug className="h-3.5 w-3.5" aria-hidden="true" />
						<span>Misi Detektif Bug</span>
					</Badge>
					<SpeakButton
						text={`${payload.goalSummary}. ${payload.prompt}`}
						mood="thinking"
					/>
				</div>

				<Alert
					tone="info"
					icon={
						<Target className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
					}
				>
					<span className="font-bold text-text-strong">
						{payload.goalSummary}
					</span>
				</Alert>

				<div className="flex flex-col sm:flex-row items-center gap-4">
					<BiboMascot
						avatarId={avatarId}
						mood={
							solved
								? "cheering"
								: pickedId && !solved
									? "encouraging"
									: "thinking"
						}
						size={70}
						animate={false}
					/>
					<h2 className="font-display text-xl sm:text-2xl font-bold text-text-strong text-center sm:text-left">
						{payload.prompt}
					</h2>
				</div>

				<div className="space-y-3">
					{payload.programSteps.map((step) => {
						const isPicked = pickedId === step.id;
						const isBugFound = solved && step.id === payload.bugStepId;
						const isWrongPick = isPicked && step.id !== payload.bugStepId;

						return (
							<button
								key={step.id}
								type="button"
								onClick={() => handleTapStep(step.id)}
								className={cn(
									"rk-sheet rk-card-interactive flex min-h-16 w-full items-center gap-4 px-5 py-3.5 text-left text-base sm:text-lg font-bold text-text-strong",
									isBugFound &&
										"rk-alert-success ring-2 ring-[var(--rk-primary)]",
									isWrongPick &&
										"rk-alert-danger ring-2 ring-[var(--rk-danger)]",
								)}
							>
								<span className="text-xl" aria-hidden="true">
									{step.icon}
								</span>
								<span className="flex-1">{step.label}</span>
								{isBugFound && (
									<Badge variant="ink">
										<Bug className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Bug Ditemukan</span>
									</Badge>
								)}
							</button>
						);
					})}
				</div>

				{pickedId && (
					<Alert tone={solved ? "success" : "danger"}>
						{solved ? (
							<div className="space-y-1">
								<p className="font-bold">{payload.explanation}</p>
								<p className="inline-flex items-center gap-1.5 font-semibold">
									<Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
									<span>Perbaikan: {payload.fixSuggestion}</span>
								</p>
							</div>
						) : (
							<p className="font-bold">
								Langkah ini sudah benar. Periksa langkah lain yang membuat Bibo
								keliru.
							</p>
						)}
					</Alert>
				)}
			</CardContent>
		</Card>
	);
}
