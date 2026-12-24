import {
	ArrowDown,
	ArrowLeft,
	ArrowRight,
	ArrowUp,
	Award,
	ChevronLeft,
	ChevronRight,
	CornerUpLeft,
	CornerUpRight,
	Lightbulb,
	Loader2,
	Play,
	Repeat,
	RotateCcw,
	ShieldAlert,
	Star,
	Trash2,
	Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BiboCoachPanel } from "#/components/BiboCoachPanel";
import { BiboMascot } from "#/components/BiboMascot";
import { SpeakButton } from "#/components/SpeakButton";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { playSoundEffect } from "#/lib/audio";
import {
	type ExecutionFrame,
	formatCommandLabel,
	simulatePuzzle,
} from "#/lib/puzzle-engine";
import type {
	AvatarId,
	Direction,
	GridPuzzlePayload,
	Phase,
	PuzzleCommand,
} from "#/lib/types";
import { cn } from "#/lib/utils";

interface GridPuzzlePlayerProps {
	phase: Phase;
	levelTitle: string;
	instruction: string;
	payload: GridPuzzlePayload;
	hint: string;
	parSteps: number | null;
	avatarId: AvatarId;
	studentNickname?: string;
	examMode?: boolean;
	locked?: boolean;
	onProgramChange?: (commands: PuzzleCommand[], interacted: boolean) => void;
	onComplete: (
		stars: number,
		stepsUsed: number,
		commands: PuzzleCommand[],
	) => void;
}

const DIR_ROTATION: Record<Direction, number> = {
	N: -90,
	E: 0,
	S: 90,
	W: 180,
};

function RockSvg() {
	return (
		<svg viewBox="0 0 64 64" className="h-4/5 w-4/5" aria-label="Batu">
			<path
				d="M12 46L18 22L34 15L50 24L54 46C54 50 50 53 45 53H19C14 53 11 50 12 46Z"
				fill="#94A3B8"
				stroke="#475569"
				strokeWidth="3.5"
				strokeLinejoin="round"
			/>
			<path
				d="M22 25L33 20L43 26"
				stroke="#CBD5E1"
				strokeWidth="3.5"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function HoleSvg() {
	return (
		<svg viewBox="0 0 64 64" className="h-4/5 w-4/5" aria-label="Lubang">
			<ellipse
				cx="32"
				cy="36"
				rx="22"
				ry="14"
				fill="#1E293B"
				stroke="#475569"
				strokeWidth="3"
			/>
			<ellipse cx="32" cy="39" rx="14" ry="8" fill="#0F172A" />
		</svg>
	);
}

function GoalSvg({ kind }: { kind: "battery" | "star" }) {
	if (kind === "star") {
		return (
			<svg
				viewBox="0 0 64 64"
				className="h-4/5 w-4/5"
				aria-label="Bintang Tujuan"
			>
				<polygon
					points="32,6 40,22 58,24 45,36 48,54 32,45 16,54 19,36 6,24 24,22"
					fill="#FBBF24"
					stroke="#B45309"
					strokeWidth="3.5"
					strokeLinejoin="round"
				/>
				<circle cx="28" cy="26" r="3" fill="#FEF3C7" />
			</svg>
		);
	}
	return (
		<svg
			viewBox="0 0 64 64"
			className="h-4/5 w-4/5"
			aria-label="Baterai Tujuan"
		>
			<rect
				x="24"
				y="8"
				width="16"
				height="6"
				rx="2"
				fill="#059669"
				stroke="#064E3B"
				strokeWidth="2.5"
			/>
			<rect
				x="16"
				y="14"
				width="32"
				height="42"
				rx="8"
				fill="#10B981"
				stroke="#064E3B"
				strokeWidth="3"
			/>
			<polygon points="34,22 25,36 32,36 30,48 40,33 33,33" fill="#FEF08A" />
		</svg>
	);
}

function BonusBoltSvg() {
	return (
		<svg viewBox="0 0 64 64" className="h-3/4 w-3/4" aria-label="Baut Emas">
			<polygon
				points="32,10 50,20 50,44 32,54 14,44 14,20"
				fill="#F59E0B"
				stroke="#B45309"
				strokeWidth="3"
			/>
			<circle
				cx="32"
				cy="32"
				r="9"
				fill="#FEF3C7"
				stroke="#B45309"
				strokeWidth="2.5"
			/>
		</svg>
	);
}

interface ProgramEntry {
	id: string;
	cmd: PuzzleCommand;
}

function makeProgramEntries(commands: PuzzleCommand[]): ProgramEntry[] {
	return commands.map((cmd, i) => ({
		id: `init-${i}-${cmd.type}`,
		cmd,
	}));
}

export function GridPuzzlePlayer({
	phase,
	levelTitle,
	instruction,
	payload,
	hint,
	parSteps,
	avatarId,
	studentNickname,
	examMode = false,
	locked = false,
	onProgramChange,
	onComplete,
}: GridPuzzlePlayerProps) {
	const nextEntryIdRef = useRef(1);
	const interactedRef = useRef(false);
	const [program, setProgram] = useState<ProgramEntry[]>(() =>
		makeProgramEntries(payload.initialProgram ?? []),
	);
	const [repeatCount, setRepeatCount] = useState<number>(
		payload.commandMode === "smart" ? 5 : 3,
	);
	const [isRunning, setIsRunning] = useState(false);
	const [showHint, setShowHint] = useState(false);

	const [robotPos, setRobotPos] = useState({
		x: payload.start.x,
		y: payload.start.y,
		dir: payload.start.dir,
	});
	const [bonusCollected, setBonusCollected] = useState(false);
	const [activeBlockIdx, setActiveBlockIdx] = useState<number | null>(null);
	const [activeRepeatIter, setActiveRepeatIter] = useState<number | null>(null);
	const [failedBlockIdx, setFailedBlockIdx] = useState<number | null>(null);
	const [bumping, setBumping] = useState(false);
	const [statusMsg, setStatusMsg] = useState<{
		tone: "info" | "success" | "danger" | "warning";
		mood: "happy" | "thinking" | "cheering" | "encouraging";
		text: string;
	}>({
		tone: "info",
		mood: "happy",
		text: payload.debugMode
			? "Ada 1 blok keliru di program Bibo. Tekan Mulai untuk melihatnya, lalu perbaiki."
			: "Ketuk blok perintah di kanan untuk menyusun langkah Bibo, lalu tekan Mulai.",
	});

	const timersRef = useRef<number[]>([]);

	const clearTimers = useCallback(() => {
		for (const id of timersRef.current) {
			window.clearTimeout(id);
		}
		timersRef.current = [];
	}, []);

	useEffect(() => {
		return () => clearTimers();
	}, [clearTimers]);

	useEffect(() => {
		onProgramChange?.(
			program.map((e) => e.cmd),
			interactedRef.current,
		);
	}, [program, onProgramChange]);

	const isBusy = isRunning || locked;

	const resetBoardVisual = (clearProgram: boolean) => {
		clearTimers();
		setIsRunning(false);
		setRobotPos({
			x: payload.start.x,
			y: payload.start.y,
			dir: payload.start.dir,
		});
		setBonusCollected(false);
		setActiveBlockIdx(null);
		setActiveRepeatIter(null);
		setFailedBlockIdx(null);
		setBumping(false);
		if (clearProgram) {
			setProgram(makeProgramEntries(payload.initialProgram ?? []));
		}
	};

	const addCommand = (cmd: PuzzleCommand) => {
		if (isBusy) return;
		if (program.length >= payload.maxBlocks) {
			playSoundEffect("bump");
			setStatusMsg({
				tone: "warning",
				mood: "thinking",
				text: `Maksimal ${payload.maxBlocks} blok perintah. Hapus blok yang tidak perlu atau pakai blok Ulangi.`,
			});
			return;
		}
		interactedRef.current = true;
		playSoundEffect("tap");
		setFailedBlockIdx(null);
		const entryId = `blk-${nextEntryIdRef.current++}`;
		setProgram((prev) => [...prev, { id: entryId, cmd }]);
	};

	const removeCommand = (idx: number) => {
		if (isBusy) return;
		interactedRef.current = true;
		playSoundEffect("tap");
		setFailedBlockIdx(null);
		setProgram((prev) => prev.filter((_, i) => i !== idx));
	};

	const moveCommand = (idx: number, delta: -1 | 1) => {
		if (isBusy) return;
		const nextIdx = idx + delta;
		if (nextIdx < 0 || nextIdx >= program.length) return;
		interactedRef.current = true;
		playSoundEffect("tap");
		setFailedBlockIdx(null);
		setProgram((prev) => {
			const next = [...prev];
			const tmp = next[idx];
			next[idx] = next[nextIdx] as ProgramEntry;
			next[nextIdx] = tmp as ProgramEntry;
			return next;
		});
	};

	const handleRun = () => {
		if (isBusy) return;
		interactedRef.current = true;
		onProgramChange?.(
			program.map((e) => e.cmd),
			true,
		);
		resetBoardVisual(false);

		const commands = program.map((entry) => entry.cmd);
		const trace = simulatePuzzle(payload, commands, parSteps);
		if (program.length === 0) {
			playSoundEffect("bump");
			setStatusMsg({
				tone: "warning",
				mood: "encouraging",
				text: trace.feedbackMessage,
			});
			return;
		}

		setIsRunning(true);
		setStatusMsg({
			tone: "info",
			mood: "happy",
			text: "Bibo sedang menjalankan programmu...",
		});

		const STEP_DELAY_MS = 450;

		trace.frames.forEach((frame: ExecutionFrame, idx: number) => {
			const timerId = window.setTimeout(() => {
				setRobotPos({ x: frame.x, y: frame.y, dir: frame.dir });
				setBonusCollected(frame.collectedBonus);
				setActiveBlockIdx(frame.blockIndex >= 0 ? frame.blockIndex : null);
				setActiveRepeatIter(frame.repeatIteration ?? null);

				if (frame.event === "move") {
					playSoundEffect("step");
				} else if (frame.event === "turn" || frame.event === "sensor_turn") {
					playSoundEffect("turn");
				} else if (frame.event === "bonus") {
					playSoundEffect("bonus");
				} else if (
					frame.event === "bump_rock" ||
					frame.event === "bump_wall" ||
					frame.event === "bump_hole"
				) {
					playSoundEffect("bump");
					setBumping(true);
				} else if (frame.event === "goal") {
					playSoundEffect("win");
				}

				if (idx > 0) {
					setStatusMsg({
						tone:
							frame.event === "goal"
								? "success"
								: frame.event.startsWith("bump")
									? "danger"
									: "info",
						mood:
							frame.event === "goal"
								? "cheering"
								: frame.event.startsWith("bump")
									? "encouraging"
									: "happy",
						text: frame.message,
					});
				}
			}, idx * STEP_DELAY_MS);
			timersRef.current.push(timerId);
		});

		const finishTimer = window.setTimeout(
			() => {
				setIsRunning(false);
				setActiveBlockIdx(null);
				setActiveRepeatIter(null);
				if (trace.outcome === "success") {
					setStatusMsg({
						tone: "success",
						mood: "cheering",
						text: trace.feedbackMessage,
					});
					onComplete(trace.starsEarned, trace.blocksUsed, commands);
				} else if (trace.outcome === "bumped") {
					setFailedBlockIdx(trace.failedBlockIndex);
					setStatusMsg({
						tone: "danger",
						mood: "encouraging",
						text: trace.feedbackMessage,
					});
				} else {
					setStatusMsg({
						tone: "warning",
						mood: "thinking",
						text: trace.feedbackMessage,
					});
				}
			},
			trace.frames.length * STEP_DELAY_MS + 120,
		);
		timersRef.current.push(finishTimer);
	};

	const obstacleMap = new Map<string, "rock" | "hole">();
	for (const obs of payload.obstacles) {
		obstacleMap.set(`${obs.x},${obs.y}`, obs.kind);
	}

	const chipTone = (cmd: PuzzleCommand) => {
		if (cmd.type === "REPEAT") return "rk-badge-violet";
		if (cmd.type === "IF_BLOCKED_RIGHT" || cmd.type === "IF_BLOCKED_LEFT") {
			return "rk-badge-warning";
		}
		if (cmd.type === "TURN_LEFT" || cmd.type === "TURN_RIGHT") {
			return "rk-badge-success";
		}
		return "rk-badge-info";
	};

	return (
		<div className="grid gap-5 lg:grid-cols-12 items-start">
			<div className="lg:col-span-6 space-y-4">
				<Card>
					<CardContent className="p-4 sm:p-5 space-y-3.5">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<Badge variant="info">
								Papan {payload.gridSize}x{payload.gridSize}
							</Badge>
							<div className="flex flex-wrap items-center gap-1.5">
								{parSteps !== null && (
									<Badge variant="warning">
										<Star className="h-3 w-3 fill-current" aria-hidden="true" />
										<span>Target 3 Bintang: &le; {parSteps} blok</span>
									</Badge>
								)}
								{payload.bonus && (
									<Badge variant={bonusCollected ? "success" : "default"}>
										<Award className="h-3 w-3" aria-hidden="true" />
										<span>{bonusCollected ? "Baut Emas" : "Bonus Baut"}</span>
									</Badge>
								)}
							</div>
						</div>

						<div
							className="rk-well mx-auto grid aspect-square max-w-[420px] gap-1.5 p-2"
							style={{
								gridTemplateColumns: `repeat(${payload.gridSize}, minmax(0, 1fr))`,
							}}
						>
							{Array.from({ length: payload.gridSize * payload.gridSize }).map(
								(_, cellIndex) => {
									const x = cellIndex % payload.gridSize;
									const y = Math.floor(cellIndex / payload.gridSize);
									const key = `${x},${y}`;
									const obstacle = obstacleMap.get(key);
									const isGoal = payload.goal.x === x && payload.goal.y === y;
									const isBonus =
										!bonusCollected &&
										payload.bonus?.x === x &&
										payload.bonus?.y === y;
									const isRobot = robotPos.x === x && robotPos.y === y;
									const isStart =
										payload.start.x === x && payload.start.y === y;
									const isEven = (x + y) % 2 === 0;

									return (
										<div
											key={key}
											className={cn(
												"relative flex items-center justify-center rounded-lg transition-colors",
												isGoal
													? "bg-[var(--rk-success-surface)] shadow-[inset_0_0_0_1px_var(--rk-success-line)]"
													: obstacle
														? "bg-surface-tray shadow-[var(--shadow-flat)]"
														: isEven
															? "bg-surface-raised shadow-[var(--shadow-flat)]"
															: "bg-surface-raised-low shadow-[var(--shadow-flat)]",
											)}
										>
											{isStart && !isRobot && (
												<span className="absolute bottom-1 right-1 text-[10px] font-bold text-text-muted">
													START
												</span>
											)}
											{obstacle === "rock" && <RockSvg />}
											{obstacle === "hole" && <HoleSvg />}
											{isGoal && !isRobot && (
												<GoalSvg kind={payload.goalKind} />
											)}
											{isBonus && !isRobot && <BonusBoltSvg />}

											{isRobot && (
												<div
													className={cn(
														"relative z-10 flex h-full w-full items-center justify-center",
														bumping && "animate-bibo-bump",
													)}
												>
													<BiboMascot
														avatarId={avatarId}
														mood={statusMsg.mood}
														size={payload.gridSize >= 6 ? 44 : 54}
														animate={false}
													/>
													<div
														className="pointer-events-none absolute inset-0 flex items-center justify-end pr-0.5 transition-transform duration-200"
														style={{
															transform: `rotate(${DIR_ROTATION[robotPos.dir]}deg)`,
														}}
													>
														<span
															aria-hidden="true"
															className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--rk-amber)] text-[9px] font-bold text-[var(--rk-amber-fg)]"
														>
															▶
														</span>
													</div>
												</div>
											)}
										</div>
									);
								},
							)}
						</div>
					</CardContent>
				</Card>

				<Alert
					tone={statusMsg.tone}
					icon={
						<BiboMascot
							avatarId={avatarId}
							mood={statusMsg.mood}
							size={52}
							animate={false}
							className="shrink-0"
						/>
					}
					action={
						<SpeakButton text={statusMsg.text} mood={statusMsg.mood} compact />
					}
					className="items-center"
				>
					<p className="text-sm sm:text-base font-bold leading-snug text-text-strong">
						{statusMsg.text}
					</p>
				</Alert>

				{!examMode && (
					<BiboCoachPanel
						phase={phase}
						levelTitle={levelTitle}
						levelType="grid_puzzle"
						instruction={instruction}
						baseHint={hint}
						parSteps={parSteps}
						avatarId={avatarId}
						studentNickname={studentNickname}
						currentBlocks={program.map((entry) =>
							formatCommandLabel(entry.cmd),
						)}
						lastFeedback={statusMsg.text}
					/>
				)}
			</div>

			<div className="lg:col-span-6 space-y-4">
				<Card>
					<CardContent className="p-4 sm:p-5 space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<h3 className="font-display text-lg font-bold text-text-strong">
								1. Ketuk Blok Perintah
							</h3>
							{!examMode && (
								<Button
									variant="default"
									size="sm"
									onClick={() => {
										playSoundEffect("tap");
										setShowHint((h) => !h);
									}}
									className="min-h-10 sm:min-h-8"
								>
									<Lightbulb className="h-4 w-4" aria-hidden="true" />
									<span>{showHint ? "Tutup Petunjuk" : "Petunjuk Bibo"}</span>
								</Button>
							)}
						</div>

						{!examMode && showHint && (
							<Alert
								tone="warning"
								icon={
									<Lightbulb
										className="mt-0.5 h-4 w-4 shrink-0"
										aria-hidden="true"
									/>
								}
							>
								<span className="font-semibold">{hint}</span>
							</Alert>
						)}

						{payload.commandMode === "arrows" && (
							<div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
								<Button
									variant="sky"
									size="play"
									disabled={isBusy}
									onClick={() => addCommand({ type: "UP" })}
									className="flex-col py-3.5"
								>
									<ArrowUp className="h-5 w-5" aria-hidden="true" />
									<span>Atas</span>
								</Button>
								<Button
									variant="sky"
									size="play"
									disabled={isBusy}
									onClick={() => addCommand({ type: "DOWN" })}
									className="flex-col py-3.5"
								>
									<ArrowDown className="h-5 w-5" aria-hidden="true" />
									<span>Bawah</span>
								</Button>
								<Button
									variant="sky"
									size="play"
									disabled={isBusy}
									onClick={() => addCommand({ type: "LEFT" })}
									className="flex-col py-3.5"
								>
									<ArrowLeft className="h-5 w-5" aria-hidden="true" />
									<span>Kiri</span>
								</Button>
								<Button
									variant="sky"
									size="play"
									disabled={isBusy}
									onClick={() => addCommand({ type: "RIGHT" })}
									className="flex-col py-3.5"
								>
									<ArrowRight className="h-5 w-5" aria-hidden="true" />
									<span>Kanan</span>
								</Button>
							</div>
						)}

						{payload.commandMode !== "arrows" && (
							<div className="space-y-3.5">
								<div className="grid grid-cols-3 gap-2.5">
									<Button
										variant="sky"
										size="play"
										disabled={isBusy}
										onClick={() => addCommand({ type: "FORWARD" })}
										className="flex-col py-3 text-sm sm:text-base"
									>
										<ArrowUp className="h-5 w-5" aria-hidden="true" />
										<span>Maju</span>
									</Button>
									<Button
										variant="default"
										size="play"
										disabled={isBusy}
										onClick={() => addCommand({ type: "TURN_LEFT" })}
										className="flex-col py-3 text-sm sm:text-base"
									>
										<CornerUpLeft className="h-5 w-5" aria-hidden="true" />
										<span>Belok Kiri</span>
									</Button>
									<Button
										variant="default"
										size="play"
										disabled={isBusy}
										onClick={() => addCommand({ type: "TURN_RIGHT" })}
										className="flex-col py-3 text-sm sm:text-base"
									>
										<CornerUpRight className="h-5 w-5" aria-hidden="true" />
										<span>Belok Kanan</span>
									</Button>
								</div>

								{payload.allowConditional && (
									<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
										<Button
											variant="amber"
											size="play"
											disabled={isBusy}
											onClick={() => addCommand({ type: "IF_BLOCKED_RIGHT" })}
											className="text-sm"
										>
											<ShieldAlert
												className="h-4 w-4 shrink-0"
												aria-hidden="true"
											/>
											<span>Jika Batu, Belok Kanan</span>
										</Button>
										<Button
											variant="amber"
											size="play"
											disabled={isBusy}
											onClick={() => addCommand({ type: "IF_BLOCKED_LEFT" })}
											className="text-sm"
										>
											<ShieldAlert
												className="h-4 w-4 shrink-0"
												aria-hidden="true"
											/>
											<span>Jika Batu, Belok Kiri</span>
										</Button>
									</div>
								)}

								{payload.allowRepeat && (
									<div className="rk-tray p-3.5 space-y-3">
										<div className="flex flex-wrap items-center justify-between gap-2">
											<span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-strong">
												<Repeat className="h-4 w-4" aria-hidden="true" />
												<span>Pembuat Blok Ulangi (Loop)</span>
											</span>
											<div className="flex flex-wrap items-center gap-1.5">
												{[2, 3, 4, 5, 6].map((n) => (
													<Button
														key={n}
														variant={repeatCount === n ? "violet" : "default"}
														size="iconLg"
														disabled={isBusy}
														aria-pressed={repeatCount === n}
														onClick={() => {
															playSoundEffect("tap");
															setRepeatCount(n);
														}}
														className="font-mono text-xs"
													>
														{n}x
													</Button>
												))}
											</div>
										</div>

										<div className="grid gap-2 sm:grid-cols-3">
											<Button
												variant="violet"
												size="play"
												disabled={isBusy}
												onClick={() =>
													addCommand({
														type: "REPEAT",
														count: repeatCount,
														action: "FORWARD",
													})
												}
												className="text-xs sm:text-sm"
											>
												<Repeat
													className="h-4 w-4 shrink-0"
													aria-hidden="true"
												/>
												<span>Ulangi {repeatCount}x [Maju]</span>
											</Button>

											{payload.allowConditional && (
												<>
													<Button
														variant="violet"
														size="play"
														disabled={isBusy}
														onClick={() =>
															addCommand({
																type: "REPEAT",
																count: repeatCount,
																action: "SMART_RIGHT",
															})
														}
														className="text-xs sm:text-sm"
													>
														<Zap
															className="h-4 w-4 shrink-0"
															aria-hidden="true"
														/>
														<span>Ulangi {repeatCount}x [Pintar Kanan]</span>
													</Button>
													<Button
														variant="violet"
														size="play"
														disabled={isBusy}
														onClick={() =>
															addCommand({
																type: "REPEAT",
																count: repeatCount,
																action: "SMART_LEFT",
															})
														}
														className="text-xs sm:text-sm"
													>
														<Zap
															className="h-4 w-4 shrink-0"
															aria-hidden="true"
														/>
														<span>Ulangi {repeatCount}x [Pintar Kiri]</span>
													</Button>
												</>
											)}
										</div>
									</div>
								)}
							</div>
						)}
					</CardContent>
				</Card>

				<Card>
					<CardContent className="p-4 sm:p-5 space-y-4">
						<div className="flex items-center justify-between gap-2">
							<h3 className="font-display text-lg font-bold text-text-strong">
								2. Susunan Program Bibo
							</h3>
							<Badge className="font-mono">
								{program.length} / {payload.maxBlocks} blok
							</Badge>
						</div>

						{program.length === 0 ? (
							<div className="rk-well p-6 text-center text-sm font-semibold text-text-muted">
								Belum ada perintah. Ketuk tombol di atas untuk mulai menyusun
								langkah Bibo.
							</div>
						) : (
							<div className="rk-well flex flex-wrap gap-2 p-3">
								{program.map((entry, idx) => {
									const { cmd } = entry;
									const isExecuting = activeBlockIdx === idx;
									const isFailed = failedBlockIdx === idx;
									return (
										<div
											key={entry.id}
											className={cn(
												"inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs sm:text-sm font-bold transition-all",
												isExecuting
													? "rk-badge-success ring-2 ring-[var(--rk-primary)]"
													: isFailed
														? "rk-badge-danger ring-2 ring-[var(--rk-danger)]"
														: chipTone(cmd),
											)}
										>
											<span className="flex h-5 w-5 items-center justify-center rounded-md bg-surface-raised text-[11px] font-mono font-bold text-text-strong">
												{idx + 1}
											</span>
											<button
												type="button"
												disabled={isBusy}
												onClick={() => removeCommand(idx)}
												title="Ketuk untuk menghapus blok ini"
												className="min-h-9 px-1.5 font-bold"
											>
												{formatCommandLabel(cmd)}
												{isExecuting && activeRepeatIter !== null && (
													<Badge variant="ink" className="ml-1.5 font-mono">
														#{activeRepeatIter}
													</Badge>
												)}
											</button>
											<div className="flex items-center gap-0.5">
												<Button
													variant="ghost"
													size="iconSm"
													disabled={isBusy || idx === 0}
													onClick={() => moveCommand(idx, -1)}
													aria-label="Geser blok ke kiri"
												>
													<ChevronLeft className="h-4 w-4" aria-hidden="true" />
												</Button>
												<Button
													variant="ghost"
													size="iconSm"
													disabled={isBusy || idx === program.length - 1}
													onClick={() => moveCommand(idx, 1)}
													aria-label="Geser blok ke kanan"
												>
													<ChevronRight
														className="h-4 w-4"
														aria-hidden="true"
													/>
												</Button>
												<Button
													variant="ghost"
													size="iconSm"
													disabled={isBusy}
													onClick={() => removeCommand(idx)}
													aria-label="Hapus blok"
													className="text-[var(--rk-danger-text)]"
												>
													<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
												</Button>
											</div>
										</div>
									);
								})}
							</div>
						)}

						<p className="text-xs font-medium text-text-muted">
							Ketuk nama blok untuk menghapus, atau pakai tombol panah kiri dan
							kanan untuk menggeser urutan.
						</p>

						<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
							<Button
								variant="primary"
								size="play"
								onClick={handleRun}
								disabled={isBusy}
								className="text-base"
							>
								{isRunning ? (
									<>
										<Loader2
											className="h-5 w-5 animate-spin"
											aria-hidden="true"
										/>
										<span>Bibo Berjalan...</span>
									</>
								) : (
									<>
										<Play className="h-5 w-5 fill-current" aria-hidden="true" />
										<span>Jalankan Program</span>
									</>
								)}
							</Button>

							<Button
								variant="default"
								size="play"
								disabled={locked}
								onClick={() => {
									playSoundEffect("tap");
									resetBoardVisual(true);
									setStatusMsg({
										tone: "info",
										mood: "happy",
										text: "Papan dan susunan blok sudah direset. Silakan coba lagi.",
									});
								}}
								className="text-base"
							>
								<RotateCcw className="h-5 w-5" aria-hidden="true" />
								<span>Ulangi Susun</span>
							</Button>
						</div>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
