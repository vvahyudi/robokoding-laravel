import { Link } from "#/lib/router";
import {
	ArrowDown,
	ArrowLeft,
	ArrowRight,
	ArrowUp,
	CheckCircle2,
	Play,
	RotateCcw,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { playSoundEffect } from "#/lib/audio";
import { formatCommandLabel, simulatePuzzle } from "#/lib/puzzle-engine";
import type { BiboMood, GridPuzzlePayload, PuzzleCommand } from "#/lib/types";
import { cn } from "#/lib/utils";

const DEMO_PAYLOAD: GridPuzzlePayload = {
	kind: "grid_puzzle",
	gridSize: 4,
	commandMode: "arrows",
	start: { x: 0, y: 2, dir: "E" },
	goal: { x: 3, y: 1 },
	goalKind: "battery",
	obstacles: [
		{ x: 1, y: 2, kind: "rock" },
		{ x: 2, y: 0, kind: "rock" },
	],
	bonus: { x: 1, y: 1 },
	allowRepeat: false,
	allowConditional: false,
	maxBlocks: 8,
};

interface DemoProgramItem {
	id: string;
	cmd: PuzzleCommand;
}

const EXAMPLE_SOLUTION: PuzzleCommand[] = [
	{ type: "UP" },
	{ type: "RIGHT" },
	{ type: "RIGHT" },
	{ type: "RIGHT" },
];

export function MiniRobotDemo() {
	const nextIdRef = useRef(3);
	const [program, setProgram] = useState<DemoProgramItem[]>([
		{ id: "init-1", cmd: { type: "UP" } },
		{ id: "init-2", cmd: { type: "RIGHT" } },
	]);
	const [pos, setPos] = useState({ x: 0, y: 2 });
	const [collectedBonus, setCollectedBonus] = useState(false);
	const [mood, setMood] = useState<BiboMood>("happy");
	const [running, setRunning] = useState(false);
	const [solved, setSolved] = useState(false);
	const [feedback, setFeedback] = useState<string>(
		"Bantu Bibo naik menghindari batu, ambil Baut Emas, lalu raih Baterai.",
	);
	const timersRef = useRef<number[]>([]);

	const clearTimers = () => {
		for (const id of timersRef.current) {
			window.clearTimeout(id);
		}
		timersRef.current = [];
	};

	useEffect(
		() => () => {
			for (const id of timersRef.current) {
				window.clearTimeout(id);
			}
			timersRef.current = [];
		},
		[],
	);

	const resetBoard = () => {
		clearTimers();
		setRunning(false);
		setSolved(false);
		setPos({ x: DEMO_PAYLOAD.start.x, y: DEMO_PAYLOAD.start.y });
		setCollectedBonus(false);
		setMood("happy");
	};

	const addCommand = (cmd: PuzzleCommand) => {
		if (running || program.length >= DEMO_PAYLOAD.maxBlocks) return;
		playSoundEffect("tap");
		if (solved) resetBoard();
		const id = `step-${nextIdRef.current++}`;
		setProgram((prev) => [...prev, { id, cmd }]);
	};

	const removeCommand = (id: string) => {
		if (running) return;
		playSoundEffect("tap");
		if (solved) resetBoard();
		setProgram((prev) => prev.filter((item) => item.id !== id));
	};

	const handleRun = (customProgram?: PuzzleCommand[]) => {
		const seq = customProgram ?? program.map((item) => item.cmd);
		if (seq.length === 0 || running) return;

		resetBoard();
		const trace = simulatePuzzle(DEMO_PAYLOAD, seq, 4);
		const reducedMotion =
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;

		if (reducedMotion) {
			const last = trace.frames[trace.frames.length - 1];
			if (last) {
				setPos({ x: last.x, y: last.y });
				setCollectedBonus(last.collectedBonus);
			}
			setSolved(trace.outcome === "success");
			setMood(trace.outcome === "success" ? "cheering" : "encouraging");
			setFeedback(trace.feedbackMessage);
			playSoundEffect(trace.outcome === "success" ? "win" : "bump");
			return;
		}

		setRunning(true);
		setMood("thinking");
		setFeedback("Bibo menjalankan langkahmu...");

		trace.frames.forEach((frame, idx) => {
			const t = window.setTimeout(() => {
				setPos({ x: frame.x, y: frame.y });
				setCollectedBonus(frame.collectedBonus);
				if (frame.event === "bonus") {
					playSoundEffect("bonus");
				} else if (frame.event === "move") {
					playSoundEffect("step");
				}

				if (idx === trace.frames.length - 1) {
					setRunning(false);
					const ok = trace.outcome === "success";
					setSolved(ok);
					setMood(ok ? "cheering" : "encouraging");
					setFeedback(trace.feedbackMessage);
					playSoundEffect(ok ? "win" : "bump");
				}
			}, idx * 340);
			timersRef.current.push(t);
		});
	};

	const rows = [0, 1, 2];
	const cols = [0, 1, 2, 3];

	return (
		<Card elevation="lifted" className="p-5 sm:p-6">
			<div className="grid gap-6 lg:grid-cols-12 items-center">
				{/* Left: Live 4x3 interactive board */}
				<div className="min-w-0 lg:col-span-6 space-y-3">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div>
							<h3 className="font-display text-lg sm:text-xl font-bold text-text-strong">
								Coba Gerakkan Bibo Langsung
							</h3>
							<p className="text-xs font-medium text-text-muted">
								Simulasi asli mesin puzzle RoboKoding tanpa perlu login.
							</p>
						</div>
						<Badge variant={solved ? "success" : "info"}>
							{solved ? "Misi Tuntas" : "Demo 4 Blok"}
						</Badge>
					</div>

					<div className="rk-tray p-3 sm:p-4">
						<div
							role="img"
							aria-label={`Papan demo Bibo 4 kolom 3 baris. Posisi Bibo di kolom ${pos.x + 1} baris ${pos.y + 1}.`}
							className="grid grid-cols-4 gap-2"
						>
							{rows.map((y) =>
								cols.map((x) => {
									const isBibo = pos.x === x && pos.y === y;
									const isGoal =
										DEMO_PAYLOAD.goal.x === x && DEMO_PAYLOAD.goal.y === y;
									const isRock = DEMO_PAYLOAD.obstacles.some(
										(o) => o.x === x && o.y === y,
									);
									const isBonus =
										!collectedBonus &&
										DEMO_PAYLOAD.bonus?.x === x &&
										DEMO_PAYLOAD.bonus?.y === y;

									return (
										<div
											key={`${x}-${y}`}
											className={cn(
												"flex aspect-square items-center justify-center rounded-xl transition-colors",
												isGoal
													? "bg-[var(--rk-success-surface)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-success-line)]"
													: "rk-sheet-flat",
											)}
										>
											{isBibo ? (
												<BiboMascot mood={mood} size={46} animate={false} />
											) : isRock ? (
												<svg
													viewBox="0 0 48 48"
													className="h-9 w-9"
													aria-hidden="true"
												>
													<path
														d="M8 36 L14 16 L24 11 L35 16 L40 36 Z"
														fill="#94A3B8"
														stroke="#475569"
														strokeWidth="2.5"
														strokeLinejoin="round"
													/>
													<path
														d="M17 21 L24 17 L30 22"
														fill="none"
														stroke="#E2E8F0"
														strokeWidth="2.5"
														strokeLinecap="round"
													/>
												</svg>
											) : isBonus ? (
												<svg
													viewBox="0 0 48 48"
													className="h-8 w-8"
													aria-hidden="true"
												>
													<polygon
														points="24,6 39,15 39,33 24,42 9,33 9,15"
														fill="#F59E0B"
														stroke="#B45309"
														strokeWidth="2.5"
													/>
													<circle cx="24" cy="24" r="6" fill="#FEF3C7" />
												</svg>
											) : isGoal ? (
												<svg
													viewBox="0 0 48 48"
													className="h-9 w-9"
													aria-hidden="true"
												>
													<rect
														x="14"
														y="10"
														width="20"
														height="30"
														rx="4"
														fill="#10B981"
														stroke="#047857"
														strokeWidth="2.5"
													/>
													<rect
														x="20"
														y="6"
														width="8"
														height="4"
														rx="1.5"
														fill="#047857"
													/>
													<path
														d="M25 16 L19 26 H24 L23 34 L29 24 H24 Z"
														fill="#FEF08A"
													/>
												</svg>
											) : null}
										</div>
									);
								}),
							)}
						</div>
					</div>

					<Alert
						tone={
							solved ? "success" : mood === "encouraging" ? "warning" : "info"
						}
					>
						{feedback}
					</Alert>
				</div>

				{/* Right: Tap-first command buttons & live program tray */}
				<div className="min-w-0 lg:col-span-6 space-y-4">
					<div className="space-y-2">
						<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
							1. Ketuk Arah untuk Menambah Langkah
						</p>
						<div className="grid grid-cols-4 gap-2">
							<Button
								variant="sky"
								size="play"
								disabled={running || program.length >= DEMO_PAYLOAD.maxBlocks}
								onClick={() => addCommand({ type: "UP" })}
								className="flex-col gap-0.5 px-1 text-xs"
							>
								<ArrowUp className="h-4 w-4" aria-hidden="true" />
								<span>Atas</span>
							</Button>
							<Button
								variant="sky"
								size="play"
								disabled={running || program.length >= DEMO_PAYLOAD.maxBlocks}
								onClick={() => addCommand({ type: "DOWN" })}
								className="flex-col gap-0.5 px-1 text-xs"
							>
								<ArrowDown className="h-4 w-4" aria-hidden="true" />
								<span>Bawah</span>
							</Button>
							<Button
								variant="sky"
								size="play"
								disabled={running || program.length >= DEMO_PAYLOAD.maxBlocks}
								onClick={() => addCommand({ type: "LEFT" })}
								className="flex-col gap-0.5 px-1 text-xs"
							>
								<ArrowLeft className="h-4 w-4" aria-hidden="true" />
								<span>Kiri</span>
							</Button>
							<Button
								variant="sky"
								size="play"
								disabled={running || program.length >= DEMO_PAYLOAD.maxBlocks}
								onClick={() => addCommand({ type: "RIGHT" })}
								className="flex-col gap-0.5 px-1 text-xs"
							>
								<ArrowRight className="h-4 w-4" aria-hidden="true" />
								<span>Kanan</span>
							</Button>
						</div>
					</div>

					<div className="space-y-2">
						<div className="flex items-center justify-between gap-2">
							<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
								2. Susunan Langkah ({program.length}/{DEMO_PAYLOAD.maxBlocks})
							</p>
							<Button
								size="xs"
								variant="ghost"
								disabled={running}
								className="min-h-11 sm:min-h-8"
								onClick={() => {
									playSoundEffect("tap");
									const seeded = EXAMPLE_SOLUTION.map((cmd) => ({
										id: `ex-${nextIdRef.current++}`,
										cmd,
									}));
									setProgram(seeded);
									handleRun(EXAMPLE_SOLUTION);
								}}
							>
								<Play className="h-3.5 w-3.5" aria-hidden="true" />
								<span>Lihat Contoh Jalan</span>
							</Button>
						</div>

						<div className="rk-well min-h-16 p-3">
							{program.length === 0 ? (
								<p className="text-xs font-medium text-text-muted">
									Belum ada langkah. Ketuk tombol panah di atas untuk mulai.
								</p>
							) : (
								<div className="flex flex-wrap gap-1.5">
									{program.map((item, idx) => (
										<button
											key={item.id}
											type="button"
											disabled={running}
											onClick={() => removeCommand(item.id)}
											aria-label={`Hapus langkah ${idx + 1}: ${formatCommandLabel(item.cmd)}`}
											className="rk-btn rk-btn-sm min-h-11 sm:min-h-8 gap-1.5"
										>
											<span className="font-mono text-[11px] text-text-muted">
												{idx + 1}
											</span>
											<span>{formatCommandLabel(item.cmd)}</span>
											<X
												className="h-3 w-3 text-text-muted"
												aria-hidden="true"
											/>
										</button>
									))}
								</div>
							)}
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2.5">
						<Button
							variant="primary"
							size="play"
							disabled={running || program.length === 0}
							onClick={() => handleRun()}
							className="flex-1"
						>
							<Play className="h-4 w-4 fill-current" aria-hidden="true" />
							<span>{running ? "Bibo Berjalan..." : "Jalankan Bibo"}</span>
						</Button>
						<Button
							variant="default"
							size="play"
							disabled={running}
							onClick={() => {
								playSoundEffect("tap");
								resetBoard();
								setProgram([]);
								setFeedback("Papan dibersihkan. Susun langkah barumu.");
							}}
						>
							<RotateCcw className="h-4 w-4" aria-hidden="true" />
							<span>Ulangi</span>
						</Button>
					</div>

					{solved && (
						<div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-hair pt-3">
							<span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--rk-success-text)]">
								<CheckCircle2 className="h-4 w-4" aria-hidden="true" />
								<span>Berhasil! Siap coba misi lengkap?</span>
							</span>
							<Link
								to="/petualangan"
								className={buttonVariants({ variant: "amber", size: "sm" })}
							>
								<span>Buka Peta Petualangan</span>
								<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
							</Link>
						</div>
					)}
				</div>
			</div>
		</Card>
	);
}
