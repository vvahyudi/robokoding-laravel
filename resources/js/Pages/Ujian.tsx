import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	ArrowRight,
	CheckCircle2,
	ClipboardCheck,
	ClipboardList,
	Clock,
	FileDown,
	Play,
	RotateCcw,
	Scale,
	Shuffle,
	SlidersHorizontal,
	Target,
	Timer,
	Trash2,
	UserPlus,
	Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { PdfLayoutSettingsModal } from "#/components/guru/PdfLayoutSettingsModal";
import { TeacherLoginGate } from "#/components/guru/TeacherLoginGate";
import { GridPuzzlePlayer } from "#/components/players/GridPuzzlePlayer";
import { LessonPlayer } from "#/components/players/LessonPlayer";
import { QuizPlayer } from "#/components/players/QuizPlayer";
import { SpeakButton } from "#/components/SpeakButton";
import { Alert, QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { ConfirmDialog } from "#/components/ui/dialog";
import { Field, FieldLabel, Input, Select } from "#/components/ui/input";
import { Progress } from "#/components/ui/progress";
import { SegmentedControl } from "#/components/ui/segmented";
import type { LevelRow } from "#/db";
import { playSoundEffect } from "#/lib/audio";
import {
	type ExamEvaluationResult,
	evaluateExamAttempt,
	type LessonExamSnapshot,
	type LiveExamSnapshot,
	predicateLabel,
	type QuizExamSnapshot,
} from "#/lib/exam-grading";
import {
	downloadExamResultsPdf,
	getStoredPdfReportConfig,
	type PdfReportConfig,
	saveStoredPdfReportConfig,
} from "#/lib/pdf-report";
import {
	examStationQueryOptions,
	pdfReportConfigQueryOptions,
	teacherSessionQueryOptions,
} from "#/lib/query-options";
import { removeSavedStudentProfile } from "#/lib/student-session";
import {
	AVATAR_OPTIONS,
	type AvatarId,
	gradeToPhase,
	PHASE_META,
	type PuzzleCommand,
} from "#/lib/types";
import { cn } from "#/lib/utils";
import {
	deleteStudentsFn,
	saveExamResultFn,
	type TeacherExamResultRow,
	updateExamTeacherNoteFn,
} from "#/server/functions";

function formatClock(totalSec: number): string {
	const clamped = Math.max(0, Math.ceil(totalSec));
	const m = Math.floor(clamped / 60);
	const s = clamped % 60;
	return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface CandidateDraft {
	studentId: string | null;
	studentName: string;
	avatarId: AvatarId;
	grade: number;
	classCode: string;
}

export default function PracticalExamPage() {
	const queryClient = useQueryClient();
	const saveResult = useServerFn(saveExamResultFn);
	const updateNote = useServerFn(updateExamTeacherNoteFn);
	const deleteStudents = useServerFn(deleteStudentsFn);

	const [deleteTarget, setDeleteTarget] = useState<{
		id: string;
		nickname: string;
	} | null>(null);

	const removeStudentMutation = useMutation({
		mutationFn: async (ids: string[]) =>
			deleteStudents({ data: { ids, deleteExamHistory: true } }),
		onSuccess: async (res, ids) => {
			if (res.deletedTokens) {
				for (const t of res.deletedTokens) {
					removeSavedStudentProfile(t);
				}
			}
			if (candidate.studentId && ids.includes(candidate.studentId)) {
				setCandidate({
					studentId: null,
					studentName: "",
					avatarId: "bibo-sky",
					grade: 1,
					classCode: "",
				});
			}
			setDeleteTarget(null);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
				queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
				queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
			]);
		},
	});

	const {
		data: session,
		isLoading: sessionLoading,
		isError: sessionError,
		refetch: refetchSession,
		isFetching: sessionFetching,
	} = useQuery(teacherSessionQueryOptions());
	const stationQuery = useQuery({
		...examStationQueryOptions(),
		enabled: Boolean(session?.authenticated && session?.dbConfigured),
	});
	const pdfConfigQuery = useQuery({
		...pdfReportConfigQueryOptions(),
		enabled: Boolean(session?.authenticated && session?.dbConfigured),
	});

	const [pdfConfig, setPdfConfig] = useState<PdfReportConfig>(() =>
		getStoredPdfReportConfig(),
	);
	const [pdfModalOpen, setPdfModalOpen] = useState(false);
	const [exportingPdf, setExportingPdf] = useState(false);

	useEffect(() => {
		if (pdfConfigQuery.data?.config) {
			setPdfConfig(pdfConfigQuery.data.config);
			saveStoredPdfReportConfig(pdfConfigQuery.data.config);
		}
	}, [pdfConfigQuery.data?.config]);

	const [stage, setStage] = useState<"setup" | "running" | "result">("setup");
	const [entryMode, setEntryMode] = useState<"roster" | "manual">("roster");
	const [rosterGradeFilter, setRosterGradeFilter] = useState<string>("");
	const [rosterSearch, setRosterSearch] = useState("");

	const [candidate, setCandidate] = useState<CandidateDraft>({
		studentId: null,
		studentName: "",
		avatarId: "bibo-sky",
		grade: 1,
		classCode: "",
	});
	const [selectedLevelId, setSelectedLevelId] = useState<string>("");
	const [showAllPhases, setShowAllPhases] = useState(false);
	const [grade1Category, setGrade1Category] = useState<
		"all" | "angka" | "abjad"
	>("all");
	const [durationSeconds, setDurationSeconds] = useState<number>(120);

	const [remainingSeconds, setRemainingSeconds] = useState<number>(120);
	const [examLocked, setExamLocked] = useState(false);
	const [runKey, setRunKey] = useState(0);
	const startTimestampRef = useRef<number>(0);
	const finalizedRef = useRef<boolean>(false);
	const latestSnapshotRef = useRef<LiveExamSnapshot | null>(null);

	const [evaluation, setEvaluation] = useState<{
		evalResult: ExamEvaluationResult;
		timeTakenSeconds: number;
		savedRow: TeacherExamResultRow | null;
	} | null>(null);
	const [teacherNoteText, setTeacherNoteText] = useState("");
	const [noteSavedBanner, setNoteSavedBanner] = useState(false);
	const [noteErrorMsg, setNoteErrorMsg] = useState<string | null>(null);
	const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
	const [pendingExamPayload, setPendingExamPayload] = useState<
		Parameters<typeof saveResult>[0] | null
	>(null);

	const stationData = stationQuery.data;

	const latestExamByStudentId = useMemo(() => {
		const m = new Map<string, TeacherExamResultRow>();
		for (const r of stationData?.recentResults ?? []) {
			if (r.studentId && !m.has(r.studentId)) {
				m.set(r.studentId, r);
			}
		}
		return m;
	}, [stationData?.recentResults]);

	const filteredRoster = useMemo(() => {
		const list = stationData?.students ?? [];
		return list
			.filter((s) => {
				if (rosterGradeFilter && String(s.grade) !== rosterGradeFilter) {
					return false;
				}
				if (
					rosterSearch.trim() &&
					!s.nickname
						.toLowerCase()
						.includes(rosterSearch.trim().toLowerCase()) &&
					!(s.classCode ?? "")
						.toLowerCase()
						.includes(rosterSearch.trim().toLowerCase())
				) {
					return false;
				}
				return true;
			})
			.sort((a, b) => {
				const aDone = latestExamByStudentId.has(a.id) ? 1 : 0;
				const bDone = latestExamByStudentId.has(b.id) ? 1 : 0;
				if (aDone !== bDone) return aDone - bDone;
				if (a.grade !== b.grade) return a.grade - b.grade;
				return a.nickname.localeCompare(b.nickname);
			});
	}, [
		stationData?.students,
		rosterGradeFilter,
		rosterSearch,
		latestExamByStudentId,
	]);

	useEffect(() => {
		if (
			entryMode === "roster" &&
			!candidate.studentId &&
			filteredRoster.length > 0
		) {
			const first = filteredRoster[0];
			if (first) {
				setCandidate({
					studentId: first.id,
					studentName: first.nickname,
					avatarId: first.avatarId,
					grade: first.grade,
					classCode: first.classCode ?? "",
				});
			}
		}
	}, [entryMode, candidate.studentId, filteredRoster]);

	const candidatePhase = gradeToPhase(candidate.grade);

	const eligibleLevels = useMemo(() => {
		const all = (stationData?.levels ?? []).filter(
			(l) => l.type === "grid_puzzle" || l.type === "quiz",
		);
		if (showAllPhases) return all;

		if (candidate.grade === 1) {
			const k1Levels = all.filter(
				(l) =>
					l.id.startsWith("lvl-k1-") ||
					(l.phase === "A" &&
						l.payloadJson.kind === "quiz" &&
						l.payloadJson.format === "order_steps" &&
						(l.title.toLowerCase().includes("angka") ||
							l.title.toLowerCase().includes("abjad"))),
			);
			const filteredByCat = k1Levels.filter((l) => {
				if (grade1Category === "angka") {
					return (
						l.id.includes("angka") || l.title.toLowerCase().includes("angka")
					);
				}
				if (grade1Category === "abjad") {
					return (
						l.id.includes("abjad") || l.title.toLowerCase().includes("abjad")
					);
				}
				return true;
			});
			return filteredByCat.length > 0 ? filteredByCat : k1Levels;
		}

		return all.filter(
			(l) => l.phase === candidatePhase && !l.id.startsWith("lvl-k1-"),
		);
	}, [
		stationData?.levels,
		showAllPhases,
		candidate.grade,
		candidatePhase,
		grade1Category,
	]);

	useEffect(() => {
		if (eligibleLevels.length === 0) return;
		if (!eligibleLevels.some((l) => l.id === selectedLevelId)) {
			const firstPuzzle =
				eligibleLevels.find((l) => l.type === "grid_puzzle") ??
				eligibleLevels[0];
			if (firstPuzzle) {
				setSelectedLevelId(firstPuzzle.id);
			}
		}
	}, [eligibleLevels, selectedLevelId]);

	const activeLevel: LevelRow | undefined = useMemo(
		() => (stationData?.levels ?? []).find((l) => l.id === selectedLevelId),
		[stationData?.levels, selectedLevelId],
	);

	const saveMutation = useMutation({
		mutationFn: saveResult,
		onSuccess: async (saved) => {
			setSaveErrorMsg(null);
			setPendingExamPayload(null);
			try {
				window.localStorage.removeItem("robokoding_pending_exam_save");
			} catch {
				// ignore
			}
			setEvaluation((prev) => (prev ? { ...prev, savedRow: saved } : prev));
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
				queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
			]);
		},
		onError: (err) => {
			setSaveErrorMsg(
				err instanceof Error
					? err.message
					: "Koneksi terputus saat menyimpan nilai ujian ke server. Nilai tetap aman di layar ini, klik Simpan Ulang saat sinyal stabil.",
			);
		},
	});

	const noteMutation = useMutation({
		mutationFn: updateNote,
		onSuccess: async (updated) => {
			setNoteErrorMsg(null);
			setEvaluation((prev) => (prev ? { ...prev, savedRow: updated } : prev));
			setNoteSavedBanner(true);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
				queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
				queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
			]);
		},
		onError: (err) => {
			setNoteErrorMsg(
				err instanceof Error
					? err.message
					: "Gagal menyimpan catatan guru karena koneksi terputus.",
			);
		},
	});

	const finalizeExam = useCallback(
		(timedOut: boolean, overrideCompleted?: boolean) => {
			if (finalizedRef.current || !activeLevel) return;
			finalizedRef.current = true;
			setExamLocked(true);

			const elapsedRaw = Math.round(
				(Date.now() - startTimestampRef.current) / 1000,
			);
			const timeTakenSeconds = timedOut
				? durationSeconds
				: Math.max(1, Math.min(durationSeconds, elapsedRaw));

			const evalResult = evaluateExamAttempt(
				activeLevel.payloadJson,
				latestSnapshotRef.current,
				activeLevel.parSteps,
				timedOut,
			);

			if (overrideCompleted && !evalResult.completedGoal) {
				evalResult.completedGoal = true;
				evalResult.progressPercent = 100;
				evalResult.score = Math.max(85, evalResult.score);
				evalResult.predicate = "A";
			}

			if (timedOut) {
				playSoundEffect("turn");
			} else {
				playSoundEffect("win");
			}

			setEvaluation({
				evalResult,
				timeTakenSeconds,
				savedRow: null,
			});
			setTeacherNoteText("");
			setNoteSavedBanner(false);
			setStage("result");

			const examSaveInput = {
				data: {
					studentId: candidate.studentId,
					studentName: candidate.studentName.trim(),
					avatarId: candidate.avatarId,
					grade: candidate.grade,
					classCode: candidate.classCode,
					levelId: activeLevel.id,
					levelTitle: activeLevel.title,
					levelType: activeLevel.type,
					durationSeconds,
					timeTakenSeconds,
					timedOut,
					completedGoal: evalResult.completedGoal,
					progressPercent: evalResult.progressPercent,
					score: evalResult.score,
					predicate: evalResult.predicate,
					summaryNote: evalResult.summaryNote,
				},
			};
			setSaveErrorMsg(null);
			setPendingExamPayload(examSaveInput);
			try {
				window.localStorage.setItem(
					"robokoding_pending_exam_save",
					JSON.stringify(examSaveInput),
				);
			} catch {
				// ignore storage quota errors
			}
			saveMutation.mutate(examSaveInput);
		},
		[activeLevel, candidate, durationSeconds, saveMutation],
	);

	useEffect(() => {
		if (stage !== "running") return;
		let lastWholeSec = durationSeconds;

		const intervalId = window.setInterval(() => {
			const elapsed = (Date.now() - startTimestampRef.current) / 1000;
			const left = Math.max(0, durationSeconds - elapsed);
			const wholeLeft = Math.ceil(left);
			setRemainingSeconds(wholeLeft);

			if (wholeLeft <= 5 && wholeLeft > 0 && wholeLeft !== lastWholeSec) {
				playSoundEffect("tap");
			}
			lastWholeSec = wholeLeft;

			if (left <= 0) {
				window.clearInterval(intervalId);
				finalizeExam(true);
			}
		}, 250);

		return () => window.clearInterval(intervalId);
	}, [stage, durationSeconds, finalizeExam]);

	const handlePuzzleProgramChange = useCallback(
		(commands: PuzzleCommand[], interacted: boolean) => {
			latestSnapshotRef.current = {
				kind: "grid_puzzle",
				program: interacted ? commands : [],
			};
		},
		[],
	);

	const handleQuizProgressChange = useCallback((quiz: QuizExamSnapshot) => {
		latestSnapshotRef.current = { kind: "quiz", quiz };
	}, []);

	const handleLessonProgressChange = useCallback(
		(lesson: LessonExamSnapshot) => {
			latestSnapshotRef.current = { kind: "lesson", lesson };
		},
		[],
	);

	const handleStartExam = () => {
		if (!activeLevel || candidate.studentName.trim().length < 2) return;
		playSoundEffect("bonus");
		finalizedRef.current = false;
		latestSnapshotRef.current = null;
		setExamLocked(false);
		setEvaluation(null);
		setRemainingSeconds(durationSeconds);
		startTimestampRef.current = Date.now();
		setRunKey((k) => k + 1);
		setStage("running");
	};

	const handlePickRandomLevel = () => {
		if (eligibleLevels.length === 0) return;
		playSoundEffect("tap");
		const others = eligibleLevels.filter((l) => l.id !== selectedLevelId);
		const pool = others.length > 0 ? others : eligibleLevels;
		const randomItem = pool[Math.floor(Math.random() * pool.length)];
		if (randomItem) setSelectedLevelId(randomItem.id);
	};

	const handleNextStudent = () => {
		playSoundEffect("tap");
		setEvaluation(null);
		setStage("setup");

		if (entryMode === "roster") {
			const currentDoneId = candidate.studentId;
			const nextUntested = filteredRoster.find(
				(s) => s.id !== currentDoneId && !latestExamByStudentId.has(s.id),
			);
			if (nextUntested) {
				setCandidate({
					studentId: nextUntested.id,
					studentName: nextUntested.nickname,
					avatarId: nextUntested.avatarId,
					grade: nextUntested.grade,
					classCode: nextUntested.classCode ?? "",
				});
			}
		} else {
			setCandidate((prev) => ({
				...prev,
				studentId: null,
				studentName: "",
			}));
		}
	};

	if (sessionError) {
		return (
			<main>
				<QueryErrorPanel
					title="Gagal memuat sesi Ruang Ujian"
					onRetry={() => void refetchSession()}
					retrying={sessionFetching}
				/>
			</main>
		);
	}

	if (sessionLoading || !session) {
		return (
			<main className="mx-auto max-w-4xl px-4 py-12 text-center space-y-3">
				<BiboMascot
					mood="thinking"
					size={80}
					animate={false}
					className="mx-auto"
				/>
				<p className="font-display text-lg font-bold text-text-strong">
					Menyiapkan Ruang Ujian Praktik...
				</p>
			</main>
		);
	}

	if (!session.authenticated) {
		return (
			<TeacherLoginGate
				dbConfigured={session.dbConfigured}
				passcodeConfigured={session.passcodeConfigured}
				workspaceLabel="Stasiun Ujian Praktik"
			/>
		);
	}

	if (!session.dbConfigured) {
		return (
			<main className="mx-auto max-w-4xl px-4 py-8">
				<DiagnosticBanner kind="missing-db" />
			</main>
		);
	}

	if (stationQuery.isError) {
		return (
			<main>
				<QueryErrorPanel
					title="Gagal memuat data Stasiun Ujian"
					onRetry={() => void stationQuery.refetch()}
					retrying={stationQuery.isFetching}
				/>
			</main>
		);
	}

	if (stage === "running" && activeLevel) {
		const pctLeft = Math.max(
			0,
			Math.min(100, (remainingSeconds / durationSeconds) * 100),
		);
		const timerTone =
			remainingSeconds <= 15
				? "danger"
				: remainingSeconds <= 35
					? "warning"
					: "primary";

		const clockBadgeClass =
			remainingSeconds <= 15
				? "rk-badge-danger"
				: remainingSeconds <= 35
					? "rk-badge-warning"
					: "rk-badge-success";

		return (
			<main className="mx-auto max-w-6xl px-4 py-4 sm:py-6 space-y-5">
				<Card className="sticky top-14 lg:top-0 z-30">
					<CardContent className="p-4 space-y-3">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<div className="flex items-center gap-3">
								<BiboMascot
									avatarId={candidate.avatarId}
									mood={remainingSeconds <= 15 ? "encouraging" : "happy"}
									size={48}
									animate={false}
								/>
								<div>
									<div className="flex flex-wrap items-center gap-2">
										<Badge variant="ink">Ujian Praktik</Badge>
										<span className="font-display text-lg font-bold text-text-strong">
											{candidate.studentName}
										</span>
										<Badge>
											Kelas {candidate.grade} · Fase {candidatePhase}
										</Badge>
									</div>
									<p className="text-xs sm:text-sm font-semibold text-text-muted">
										Soal: {activeLevel.title}
									</p>
								</div>
							</div>

							<div className="flex items-center gap-2.5">
								<div
									className={cn(
										"inline-flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums",
										clockBadgeClass,
									)}
								>
									<Clock className="h-5 w-5" aria-hidden="true" />
									<span>{formatClock(remainingSeconds)}</span>
								</div>

								<Button
									variant="default"
									size="lg"
									onClick={() => finalizeExam(false)}
									title="Akhiri giliran dan langsung nilai progres saat ini"
								>
									<CheckCircle2 className="h-4 w-4" aria-hidden="true" />
									<span>Nilai Sekarang</span>
								</Button>
							</div>
						</div>

						<Progress
							value={pctLeft}
							tone={timerTone}
							label="Sisa waktu ujian"
						/>
					</CardContent>
				</Card>

				<Card>
					<CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5">
						<div>
							<h1 className="font-display text-xl sm:text-2xl font-bold text-text-strong">
								{activeLevel.title}
							</h1>
							<p className="mt-1 text-sm sm:text-base font-medium text-text-body">
								{activeLevel.instruction}
							</p>
						</div>
						<SpeakButton
							text={`${activeLevel.title}. ${activeLevel.instruction}`}
							mood="happy"
							label="Bacakan Soal"
						/>
					</CardContent>
				</Card>

				<section key={`exam-run-${activeLevel.id}-${runKey}`}>
					{activeLevel.payloadJson.kind === "grid_puzzle" && (
						<GridPuzzlePlayer
							phase={activeLevel.phase}
							levelTitle={activeLevel.title}
							instruction={activeLevel.instruction}
							payload={activeLevel.payloadJson}
							hint={activeLevel.hint}
							parSteps={activeLevel.parSteps}
							avatarId={candidate.avatarId}
							studentNickname={candidate.studentName}
							examMode
							locked={examLocked}
							onProgramChange={handlePuzzleProgramChange}
							onComplete={() => {
								window.setTimeout(() => finalizeExam(false, true), 450);
							}}
						/>
					)}

					{activeLevel.payloadJson.kind === "quiz" && (
						<QuizPlayer
							payload={activeLevel.payloadJson}
							avatarId={candidate.avatarId}
							locked={examLocked}
							onProgressChange={handleQuizProgressChange}
							onComplete={() => {
								window.setTimeout(() => finalizeExam(false, true), 450);
							}}
						/>
					)}

					{activeLevel.payloadJson.kind === "lesson" && (
						<LessonPlayer
							payload={activeLevel.payloadJson}
							avatarId={candidate.avatarId}
							locked={examLocked}
							onProgressChange={handleLessonProgressChange}
							onComplete={() => {
								window.setTimeout(() => finalizeExam(false, true), 450);
							}}
						/>
					)}
				</section>
			</main>
		);
	}

	if (stage === "result" && evaluation && activeLevel) {
		const { evalResult, timeTakenSeconds, savedRow } = evaluation;
		const predicateTone = {
			A: "rk-badge-success",
			B: "rk-badge-info",
			C: "rk-badge-warning",
			D: "rk-badge-danger",
		}[evalResult.predicate];

		return (
			<main className="mx-auto max-w-3xl px-4 py-8">
				<Card className="animate-star-pop">
					<CardContent className="p-6 sm:p-8 space-y-6">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<Badge variant={evalResult.completedGoal ? "success" : "warning"}>
								{evalResult.completedGoal ? (
									<>
										<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Tuntas Sebelum Waktu Habis</span>
									</>
								) : (
									<>
										<Timer className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Waktu Habis, Progres Tetap Dinilai</span>
									</>
								)}
							</Badge>

							<span className="font-mono text-xs font-bold text-text-muted tabular-nums">
								Waktu: {formatClock(timeTakenSeconds)} /{" "}
								{formatClock(durationSeconds)}
							</span>
						</div>

						<div className="rk-tray flex flex-col sm:flex-row items-center justify-between gap-5 p-5">
							<div className="flex items-center gap-4">
								<BiboMascot
									avatarId={candidate.avatarId}
									mood={evalResult.score >= 70 ? "cheering" : "encouraging"}
									size={76}
									animate={false}
								/>
								<div>
									<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
										{candidate.studentName}
									</h1>
									<p className="text-sm font-semibold text-text-muted">
										Kelas {candidate.grade} (Fase {candidatePhase})
										{candidate.classCode ? ` · ${candidate.classCode}` : ""}
									</p>
									<p className="mt-0.5 text-xs font-bold text-[var(--rk-info-text)]">
										Soal: {activeLevel.title}
									</p>
								</div>
							</div>

							<div className="flex items-center gap-3">
								<div className="rk-sheet px-5 py-3 text-center">
									<p className="text-[11px] font-bold text-text-muted">
										Nilai Akhir
									</p>
									<p className="font-mono text-3xl sm:text-4xl font-bold text-text-strong tabular-nums">
										{evalResult.score}
										<span className="text-sm font-semibold text-text-muted">
											/100
										</span>
									</p>
								</div>
								<div
									className={cn(
										"rounded-xl px-4 py-3 text-center",
										predicateTone,
									)}
								>
									<p className="text-[11px] font-bold">Predikat</p>
									<p className="font-display text-3xl font-bold">
										{evalResult.predicate}
									</p>
									<p className="text-[11px] font-bold">
										{predicateLabel(evalResult.predicate)}
									</p>
								</div>
							</div>
						</div>

						<div className="space-y-2.5">
							<div className="flex items-center justify-between text-xs font-bold text-text-muted tabular-nums">
								<span>Capaian Progres Penyelesaian Soal</span>
								<span className="text-text-strong">
									{evalResult.progressPercent}%
								</span>
							</div>
							<Progress
								value={evalResult.progressPercent}
								label="Capaian progres penyelesaian soal"
							/>
							<Alert
								tone="neutral"
								icon={
									<ClipboardList
										className="mt-0.5 h-4 w-4 shrink-0"
										aria-hidden="true"
									/>
								}
							>
								<span className="font-semibold text-text-strong">
									{evalResult.summaryNote}
								</span>
							</Alert>
						</div>

						{evalResult.breakdown.length > 0 && (
							<div className="grid gap-2.5 sm:grid-cols-2">
								{evalResult.breakdown.map((item) => (
									<div
										key={item.label}
										className="rk-sheet-flat flex items-center justify-between px-4 py-2.5 text-xs font-bold"
									>
										<span className="text-text-muted">{item.label}</span>
										<Badge variant="info" className="font-mono">
											{item.earned} / {item.max} poin
										</Badge>
									</div>
								))}
							</div>
						)}

						{saveErrorMsg && pendingExamPayload && (
							<Alert
								tone="danger"
								title="Nilai Ujian Belum Tersimpan ke Server"
								action={
									<Button
										variant="destructive"
										size="sm"
										disabled={saveMutation.isPending}
										onClick={() => saveMutation.mutate(pendingExamPayload)}
									>
										{saveMutation.isPending
											? "Menyimpan..."
											: "Simpan Ulang Nilai"}
									</Button>
								}
							>
								{saveErrorMsg}
							</Alert>
						)}

						{savedRow && (
							<div className="rk-tray p-4 space-y-2.5">
								<Field>
									<FieldLabel htmlFor="exam-teacher-note">
										Catatan Tambahan Guru (Opsional, tersimpan di Rekap Nilai)
									</FieldLabel>
									<div className="flex flex-col sm:flex-row gap-2">
										<Input
											id="exam-teacher-note"
											type="text"
											value={teacherNoteText}
											onChange={(e) => {
												setNoteSavedBanner(false);
												setTeacherNoteText(e.target.value);
											}}
											placeholder="Contoh: Sudah paham arah, perlu latihan menghitung kotak..."
											className="flex-1"
										/>
										<Button
											variant="default"
											disabled={noteMutation.isPending}
											onClick={() =>
												noteMutation.mutate({
													data: {
														id: savedRow.id,
														teacherNote: teacherNoteText,
													},
												})
											}
										>
											{noteMutation.isPending
												? "Menyimpan..."
												: "Simpan Catatan"}
										</Button>
									</div>
								</Field>
								{noteSavedBanner && (
									<Alert tone="success">Catatan guru tersimpan.</Alert>
								)}
								{noteErrorMsg && <Alert tone="danger">{noteErrorMsg}</Alert>}
							</div>
						)}

						<div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-line-hair pt-4">
							<div className="flex items-center gap-2 w-full sm:w-auto">
								<Button
									variant="default"
									size="lg"
									onClick={handleStartExam}
									className="flex-1 sm:flex-initial"
								>
									<RotateCcw className="h-4 w-4" aria-hidden="true" />
									<span>Ulangi Siswa Ini</span>
								</Button>
								<Link
									to="/murid"
									search={{ tab: "exams" }}
									className={buttonVariants({
										variant: "default",
										size: "lg",
										className: "flex-1 sm:flex-initial",
									})}
								>
									<ClipboardCheck className="h-4 w-4" aria-hidden="true" />
									<span>Lihat Rekap Nilai</span>
								</Link>
							</div>

							<Button
								variant="primary"
								size="play"
								onClick={handleNextStudent}
								className="w-full sm:w-auto px-7"
							>
								<span>Panggil Siswa Berikutnya</span>
								<ArrowRight className="h-5 w-5" aria-hidden="true" />
							</Button>
						</div>
					</CardContent>
				</Card>
			</main>
		);
	}

	const testedCount = latestExamByStudentId.size;
	const totalRosterCount = stationData?.students.length ?? 0;

	return (
		<main className="mx-auto max-w-6xl px-4 py-6 sm:py-8 space-y-6">
			<Card>
				<CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6">
					<div className="flex items-start sm:items-center gap-3.5">
						<span className="rk-badge rk-badge-success h-12 w-12 p-0">
							<Timer className="h-6 w-6" aria-hidden="true" />
						</span>
						<div>
							<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
								Ujian Praktik
							</h1>
							<p className="text-sm font-medium text-text-muted">
								Panggil murid maju satu per satu dengan timer. Progres tetap
								dinilai saat waktu habis.
							</p>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2 shrink-0">
						<Badge variant="success" className="px-3 py-1.5 font-mono text-xs">
							<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
							<span>
								{testedCount} / {totalRosterCount} Sudah Maju
							</span>
						</Badge>
						<Button
							variant="default"
							onClick={() => setPdfModalOpen(true)}
							title="Atur Kop Surat dan Layout PDF"
						>
							<SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
							<span className="hidden sm:inline">Kop PDF</span>
						</Button>
						<Button
							variant="sky"
							disabled={
								(stationData?.recentResults.length ?? 0) === 0 || exportingPdf
							}
							onClick={async () => {
								const rows = stationData?.recentResults ?? [];
								if (rows.length === 0) return;
								setExportingPdf(true);
								try {
									await downloadExamResultsPdf(rows, pdfConfig);
								} finally {
									setExportingPdf(false);
								}
							}}
						>
							<FileDown className="h-4 w-4" aria-hidden="true" />
							<span>{exportingPdf ? "Membuat..." : "Unduh PDF"}</span>
						</Button>
						<Link
							to="/murid"
							search={{ tab: "exams" }}
							className={buttonVariants({ variant: "default" })}
						>
							<ClipboardCheck className="h-4 w-4" aria-hidden="true" />
							<span>Rekap Nilai</span>
						</Link>
					</div>
				</CardContent>
			</Card>

			<PdfLayoutSettingsModal
				open={pdfModalOpen}
				onClose={() => setPdfModalOpen(false)}
				initialConfig={pdfConfig}
				onSaved={(next) => setPdfConfig(next)}
				onDownloadWithConfig={async (next) => {
					setPdfConfig(next);
					const rows = stationData?.recentResults ?? [];
					if (rows.length > 0) {
						await downloadExamResultsPdf(rows, next);
					}
				}}
				rowCount={stationData?.recentResults.length ?? 0}
			/>

			<div className="grid gap-5 lg:grid-cols-12 items-start">
				<Card className="lg:col-span-6">
					<CardContent className="p-5 sm:p-6 space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<h2 className="font-display text-lg sm:text-xl font-bold text-text-strong">
								1. Panggil Siswa yang Maju
							</h2>
							<SegmentedControl
								ariaLabel="Mode pemilihan siswa"
								value={entryMode}
								onChange={(next) => {
									setEntryMode(next);
									if (next === "manual") {
										setCandidate({
											studentId: null,
											studentName: "",
											avatarId: "bibo-sky",
											grade: 1,
											classCode: "",
										});
									}
								}}
								options={[
									{
										value: "roster",
										label: "Daftar Siswa",
										icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
									},
									{
										value: "manual",
										label: "Siswa Baru",
										icon: (
											<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
										),
									},
								]}
							/>
						</div>

						{entryMode === "roster" ? (
							<div className="space-y-3">
								<div className="grid grid-cols-3 gap-2">
									<div className="col-span-2">
										<label htmlFor="exam-roster-search" className="sr-only">
											Cari nama siswa atau kode kelas
										</label>
										<Input
											id="exam-roster-search"
											type="search"
											autoComplete="off"
											data-protonpass-ignore="true"
											data-lpignore="true"
											data-1p-ignore
											value={rosterSearch}
											onChange={(e) => setRosterSearch(e.target.value)}
											placeholder="Cari nama atau kode kelas..."
										/>
									</div>
									<div>
										<label htmlFor="exam-roster-grade" className="sr-only">
											Filter kelas siswa
										</label>
										<Select
											id="exam-roster-grade"
											value={rosterGradeFilter}
											onChange={(e) => setRosterGradeFilter(e.target.value)}
										>
											<option value="">Semua Kelas</option>
											{[1, 2, 3, 4, 5, 6].map((g) => (
												<option key={g} value={String(g)}>
													Kelas {g}
												</option>
											))}
										</Select>
									</div>
								</div>

								<div className="-mx-1 max-h-[360px] space-y-2 overflow-y-auto px-1 py-1">
									{filteredRoster.length === 0 ? (
										<div className="rk-well p-6 text-center text-sm font-medium text-text-muted">
											Belum ada siswa di daftar ini. Pilih tab Siswa Baru untuk
											langsung mengetik nama siswa.
										</div>
									) : (
										filteredRoster.map((stu) => {
											const isSelected = candidate.studentId === stu.id;
											const prevExam = latestExamByStudentId.get(stu.id);
											return (
												<div
													key={stu.id}
													className={cn(
														"rk-sheet rk-card-interactive flex w-full items-center justify-between gap-2 p-3",
														isSelected && "ring-2 ring-[var(--rk-sky)]",
													)}
												>
													<button
														type="button"
														onClick={() => {
															playSoundEffect("tap");
															setCandidate({
																studentId: stu.id,
																studentName: stu.nickname,
																avatarId: stu.avatarId,
																grade: stu.grade,
																classCode: stu.classCode ?? "",
															});
														}}
														className="flex flex-1 items-center justify-between gap-2 min-w-0 text-left"
													>
														<div className="flex items-center gap-3 min-w-0">
															<BiboMascot
																avatarId={stu.avatarId}
																mood="happy"
																size={38}
																animate={false}
															/>
															<div className="min-w-0">
																<p className="truncate font-display text-base font-bold text-text-strong">
																	{stu.nickname}
																</p>
																<p className="text-xs font-medium text-text-muted">
																	Kelas {stu.grade} (Fase {stu.phase})
																	{stu.classCode ? ` · ${stu.classCode}` : ""}
																</p>
															</div>
														</div>

														{prevExam ? (
															<Badge variant="success" className="font-mono">
																Nilai {prevExam.score} ({prevExam.predicate})
															</Badge>
														) : (
															<Badge variant="warning">Belum Maju</Badge>
														)}
													</button>

													<Button
														variant="ghost"
														size="icon"
														disabled={removeStudentMutation.isPending}
														onClick={() =>
															setDeleteTarget({
																id: stu.id,
																nickname: stu.nickname,
															})
														}
														aria-label={`Hapus ${stu.nickname}`}
														title={`Hapus ${stu.nickname}`}
														className="shrink-0 text-text-muted hover:text-[var(--rk-danger-text)]"
													>
														<Trash2 className="h-4 w-4" aria-hidden="true" />
													</Button>
												</div>
											);
										})
									)}
								</div>
							</div>
						) : (
							<div className="space-y-4">
								<Field>
									<FieldLabel htmlFor="walkup-name">
										Nama Siswa yang Dipanggil
									</FieldLabel>
									<Input
										id="walkup-name"
										type="text"
										autoComplete="off"
										data-protonpass-ignore="true"
										data-lpignore="true"
										data-1p-ignore
										value={candidate.studentName}
										onChange={(e) =>
											setCandidate((c) => ({
												...c,
												studentName: e.target.value,
											}))
										}
										placeholder="Ketik nama siswa..."
										className="min-h-11"
									/>
								</Field>

								<div className="grid grid-cols-2 gap-3">
									<Field>
										<FieldLabel htmlFor="walkup-grade">Kelas SD</FieldLabel>
										<Select
											id="walkup-grade"
											value={candidate.grade}
											onChange={(e) =>
												setCandidate((c) => ({
													...c,
													grade: Number(e.target.value) || 1,
												}))
											}
										>
											{[1, 2, 3, 4, 5, 6].map((g) => (
												<option key={g} value={g}>
													Kelas {g} (Fase {gradeToPhase(g)})
												</option>
											))}
										</Select>
									</Field>

									<Field>
										<FieldLabel htmlFor="walkup-class">
											Kode Kelas (Opsional)
										</FieldLabel>
										<Input
											id="walkup-class"
											type="text"
											autoComplete="off"
											data-protonpass-ignore="true"
											data-lpignore="true"
											data-1p-ignore
											value={candidate.classCode}
											onChange={(e) =>
												setCandidate((c) => ({
													...c,
													classCode: e.target.value.toUpperCase(),
												}))
											}
											placeholder="SDN01A"
											maxLength={10}
											className="font-mono uppercase"
										/>
									</Field>
								</div>

								<div className="space-y-2">
									<p className="text-xs font-bold text-text-strong">
										Pilih Warna Robot Pendamping
									</p>
									<div className="grid grid-cols-6 gap-2">
										{AVATAR_OPTIONS.map((opt) => (
											<button
												key={opt.id}
												type="button"
												aria-label={opt.name}
												aria-pressed={candidate.avatarId === opt.id}
												onClick={() =>
													setCandidate((c) => ({ ...c, avatarId: opt.id }))
												}
												className={cn(
													"rk-sheet flex min-h-12 flex-col items-center justify-center p-1.5",
													candidate.avatarId === opt.id &&
														"ring-2 ring-[var(--rk-sky)]",
												)}
											>
												<BiboMascot
													avatarId={opt.id}
													mood="happy"
													size={34}
													animate={false}
												/>
											</button>
										))}
									</div>
								</div>
							</div>
						)}
					</CardContent>
				</Card>

				<Card className="lg:col-span-6">
					<CardContent className="p-5 sm:p-6 space-y-5">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div>
								<h2 className="font-display text-lg sm:text-xl font-bold text-text-strong">
									2. Pilih 1 Soal & Durasi Timer
								</h2>
								<p className="text-xs font-medium text-text-muted">
									{candidate.grade === 1 && !showAllPhases
										? "Khusus Kelas 1 SD: Mengurutkan Abjad & Angka"
										: `Menampilkan soal ${PHASE_META[candidatePhase].label} (${PHASE_META[candidatePhase].grades})`}
								</p>
							</div>

							<Button
								variant="default"
								size="sm"
								onClick={handlePickRandomLevel}
							>
								<Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
								<span>Acak Soal</span>
							</Button>
						</div>

						<div className="space-y-3">
							{candidate.grade === 1 && !showAllPhases && (
								<SegmentedControl
									ariaLabel="Filter jenis soal Kelas 1"
									value={grade1Category}
									onChange={(next) => {
										playSoundEffect("tap");
										setGrade1Category(next);
									}}
									options={[
										{ value: "all", label: "Semua" },
										{ value: "angka", label: "Urutkan Angka" },
										{ value: "abjad", label: "Urutkan Abjad" },
									]}
								/>
							)}

							<div className="flex items-center justify-between gap-2">
								<FieldLabel htmlFor="exam-level-select">
									Soal Ujian Praktik
								</FieldLabel>
								<label className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted">
									<input
										type="checkbox"
										checked={showAllPhases}
										onChange={(e) => setShowAllPhases(e.target.checked)}
										className="h-4 w-4 accent-[var(--rk-primary)]"
									/>
									<span>Tampilkan semua fase</span>
								</label>
							</div>

							<Select
								id="exam-level-select"
								value={selectedLevelId}
								onChange={(e) => setSelectedLevelId(e.target.value)}
							>
								{eligibleLevels.map((lvl) => (
									<option key={lvl.id} value={lvl.id}>
										[Fase {lvl.phase} ·{" "}
										{lvl.type === "grid_puzzle" ? "Puzzle Robot" : "Kuis"}]{" "}
										{lvl.title}
									</option>
								))}
							</Select>

							{activeLevel && (
								<Alert
									tone="info"
									icon={
										<Target
											className="mt-0.5 h-4 w-4 shrink-0"
											aria-hidden="true"
										/>
									}
								>
									<p className="font-bold text-text-strong">
										Instruksi Soal: {activeLevel.instruction}
									</p>
									{activeLevel.parSteps !== null && (
										<p className="mt-0.5 font-mono text-xs">
											Target ideal efisiensi (100 poin): &lt;={" "}
											{activeLevel.parSteps} blok perintah
										</p>
									)}
								</Alert>
							)}
						</div>

						<div className="space-y-2">
							<p className="text-xs font-bold text-text-strong">
								Batas Waktu Pengerjaan per Anak
							</p>
							<div className="grid grid-cols-3 gap-2.5">
								{[
									{ sec: 90, label: "90 Detik", sub: "Cepat" },
									{ sec: 120, label: "2 Menit", sub: "Standar" },
									{ sec: 180, label: "3 Menit", sub: "Longgar" },
								].map((opt) => (
									<button
										key={opt.sec}
										type="button"
										aria-pressed={durationSeconds === opt.sec}
										onClick={() => {
											playSoundEffect("tap");
											setDurationSeconds(opt.sec);
										}}
										className={cn(
											"rk-sheet rk-card-interactive min-h-16 p-3 text-center",
											durationSeconds === opt.sec &&
												"ring-2 ring-[var(--rk-primary)]",
										)}
									>
										<p className="font-display text-base font-bold text-text-strong">
											{opt.label}
										</p>
										<p className="text-[11px] font-medium text-text-muted">
											{opt.sub}
										</p>
									</button>
								))}
							</div>
						</div>

						<Alert
							tone="warning"
							title="Aturan Penilaian (0-100)"
							icon={
								<Scale className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
							}
						>
							<p>
								<strong>Tuntas mencapai tujuan:</strong>{" "}
								{activeLevel?.type === "grid_puzzle"
									? "nilai 85-100 dengan bonus efisiensi blok dan Baut Emas."
									: "nilai 85-100 sesuai ketepatan jawaban."}
							</p>
							<p className="mt-0.5">
								<strong>Waktu habis di tengah jalan:</strong> tetap dinilai
								hingga 80 poin berdasarkan progres yang sudah dikerjakan.
							</p>
						</Alert>

						<Button
							variant="primary"
							size="play"
							disabled={!activeLevel || candidate.studentName.trim().length < 2}
							onClick={handleStartExam}
							className="w-full text-base"
						>
							<Play className="h-5 w-5 fill-current" aria-hidden="true" />
							<span>
								{candidate.studentName.trim().length >= 2
									? `Mulai Giliran ${candidate.studentName.trim()} (${formatClock(durationSeconds)})`
									: "Pilih Siswa Dulu untuk Memulai"}
							</span>
						</Button>
					</CardContent>
				</Card>
			</div>

			<ConfirmDialog
				open={Boolean(deleteTarget)}
				onClose={() => setDeleteTarget(null)}
				onConfirm={() => {
					if (deleteTarget) removeStudentMutation.mutate([deleteTarget.id]);
				}}
				title="Hapus Data Murid"
				description={`Hapus murid "${deleteTarget?.nickname ?? ""}" beserta riwayat progres dan nilai ujiannya? Tindakan ini tidak dapat dibatalkan.`}
				confirmLabel="Hapus Permanen"
				destructive
				pending={removeStudentMutation.isPending}
			/>
		</main>
	);
}
