import type { Direction, GridPuzzlePayload, PuzzleCommand } from "./types";

export type FrameEvent =
	| "start"
	| "move"
	| "turn"
	| "sensor_clear"
	| "sensor_turn"
	| "bonus"
	| "bump_wall"
	| "bump_rock"
	| "bump_hole"
	| "goal";

export interface ExecutionFrame {
	stepNumber: number;
	blockIndex: number;
	repeatIteration?: number;
	x: number;
	y: number;
	dir: Direction;
	collectedBonus: boolean;
	event: FrameEvent;
	message: string;
}

export interface ExecutionTrace {
	frames: ExecutionFrame[];
	outcome: "success" | "bumped" | "incomplete";
	collectedBonus: boolean;
	blocksUsed: number;
	starsEarned: 0 | 1 | 2 | 3;
	feedbackMessage: string;
	failedBlockIndex: number | null;
}

const DIR_DELTAS: Record<Direction, { dx: number; dy: number }> = {
	N: { dx: 0, dy: -1 },
	E: { dx: 1, dy: 0 },
	S: { dx: 0, dy: 1 },
	W: { dx: -1, dy: 0 },
};

const RIGHT_TURN: Record<Direction, Direction> = {
	N: "E",
	E: "S",
	S: "W",
	W: "N",
};

const LEFT_TURN: Record<Direction, Direction> = {
	N: "W",
	W: "S",
	S: "E",
	E: "N",
};

function checkTileBlocked(
	payload: GridPuzzlePayload,
	x: number,
	y: number,
): "wall" | "rock" | "hole" | null {
	if (x < 0 || y < 0 || x >= payload.gridSize || y >= payload.gridSize) {
		return "wall";
	}
	const obs = payload.obstacles.find((o) => o.x === x && o.y === y);
	if (obs) {
		return obs.kind === "hole" ? "hole" : "rock";
	}
	return null;
}

function bumpMessage(
	kind: "wall" | "rock" | "hole",
	blockHumanNumber: number,
): string {
	if (kind === "rock") {
		return `Ups, Bibo mentok batu di blok ke-${blockHumanNumber}! Yuk ubah arahnya!`;
	}
	if (kind === "hole") {
		return `Hati-hati! Ada lubang di blok ke-${blockHumanNumber}. Coba putar arah dulu ya!`;
	}
	return `Ups, Bibo sampai di tepi papan pada blok ke-${blockHumanNumber}! Coba belokkan Bibo!`;
}

export function formatCommandLabel(cmd: PuzzleCommand): string {
	switch (cmd.type) {
		case "UP":
			return "Atas";
		case "DOWN":
			return "Bawah";
		case "LEFT":
			return "Kiri";
		case "RIGHT":
			return "Kanan";
		case "FORWARD":
			return "Maju";
		case "TURN_LEFT":
			return "Belok Kiri";
		case "TURN_RIGHT":
			return "Belok Kanan";
		case "IF_BLOCKED_RIGHT":
			return "Jika Batu → Kanan";
		case "IF_BLOCKED_LEFT":
			return "Jika Batu → Kiri";
		case "REPEAT": {
			const actionLabel =
				cmd.action === "FORWARD"
					? "Maju"
					: cmd.action === "SMART_RIGHT"
						? "Pintar Kanan"
						: "Pintar Kiri";
			return `Ulangi ${cmd.count}x [${actionLabel}]`;
		}
	}
}

export function simulatePuzzle(
	payload: GridPuzzlePayload,
	program: PuzzleCommand[],
	parSteps: number | null,
): ExecutionTrace {
	let x = payload.start.x;
	let y = payload.start.y;
	let dir: Direction = payload.start.dir;
	let collectedBonus = false;
	let stepNumber = 0;

	const frames: ExecutionFrame[] = [
		{
			stepNumber: 0,
			blockIndex: -1,
			x,
			y,
			dir,
			collectedBonus: false,
			event: "start",
			message: "Bibo siap meluncur!",
		},
	];

	const tryMoveDir = (
		moveDir: Direction,
		blockIndex: number,
		repeatIteration?: number,
	): "ok" | "goal" | "bumped" => {
		dir = moveDir;
		const { dx, dy } = DIR_DELTAS[moveDir];
		const nx = x + dx;
		const ny = y + dy;
		const blocked = checkTileBlocked(payload, nx, ny);
		stepNumber += 1;

		if (blocked) {
			frames.push({
				stepNumber,
				blockIndex,
				repeatIteration,
				x,
				y,
				dir,
				collectedBonus,
				event:
					blocked === "rock"
						? "bump_rock"
						: blocked === "hole"
							? "bump_hole"
							: "bump_wall",
				message: bumpMessage(blocked, blockIndex + 1),
			});
			return "bumped";
		}

		x = nx;
		y = ny;

		let gotBonusNow = false;
		if (
			payload.bonus &&
			!collectedBonus &&
			x === payload.bonus.x &&
			y === payload.bonus.y
		) {
			collectedBonus = true;
			gotBonusNow = true;
		}

		if (x === payload.goal.x && y === payload.goal.y) {
			frames.push({
				stepNumber,
				blockIndex,
				repeatIteration,
				x,
				y,
				dir,
				collectedBonus,
				event: "goal",
				message: "Hore! Bibo berhasil mencapai tujuan!",
			});
			return "goal";
		}

		frames.push({
			stepNumber,
			blockIndex,
			repeatIteration,
			x,
			y,
			dir,
			collectedBonus,
			event: gotBonusNow ? "bonus" : "move",
			message: gotBonusNow
				? "Asyik! Bibo dapat Baut Emas!"
				: `Bibo melangkah ke kotak (${x + 1}, ${y + 1}).`,
		});
		return "ok";
	};

	const computeSuccessStars = (): 1 | 2 | 3 => {
		const blocksUsed = program.length;
		const hasBonus = Boolean(payload.bonus);
		if (parSteps !== null) {
			if (blocksUsed <= parSteps && (!hasBonus || collectedBonus)) {
				return 3;
			}
			if (blocksUsed <= parSteps + 2 || collectedBonus) {
				return 2;
			}
			return 1;
		}
		if (hasBonus) {
			return collectedBonus ? 3 : 2;
		}
		return 3;
	};

	for (let blockIndex = 0; blockIndex < program.length; blockIndex++) {
		const cmd = program[blockIndex];
		if (!cmd) continue;

		if (
			cmd.type === "UP" ||
			cmd.type === "DOWN" ||
			cmd.type === "LEFT" ||
			cmd.type === "RIGHT"
		) {
			const dirMap: Record<"UP" | "DOWN" | "LEFT" | "RIGHT", Direction> = {
				UP: "N",
				DOWN: "S",
				LEFT: "W",
				RIGHT: "E",
			};
			const status = tryMoveDir(dirMap[cmd.type], blockIndex);
			if (status === "bumped") {
				return {
					frames,
					outcome: "bumped",
					collectedBonus,
					blocksUsed: program.length,
					starsEarned: 0,
					feedbackMessage: frames[frames.length - 1]?.message ?? "Ups, mentok!",
					failedBlockIndex: blockIndex,
				};
			}
			if (status === "goal") {
				const starsEarned = computeSuccessStars();
				return {
					frames,
					outcome: "success",
					collectedBonus,
					blocksUsed: program.length,
					starsEarned,
					feedbackMessage:
						starsEarned === 3
							? "Luar biasa! Kamu menyelesaikan misi dengan sempurna dan meraih 3 bintang!"
							: "Hebat! Bibo sampai ke tujuan! Coba ambil Baut Emas atau hemat blok untuk 3 bintang!",
					failedBlockIndex: null,
				};
			}
		} else if (cmd.type === "FORWARD") {
			const status = tryMoveDir(dir, blockIndex);
			if (status === "bumped") {
				return {
					frames,
					outcome: "bumped",
					collectedBonus,
					blocksUsed: program.length,
					starsEarned: 0,
					feedbackMessage: frames[frames.length - 1]?.message ?? "Ups, mentok!",
					failedBlockIndex: blockIndex,
				};
			}
			if (status === "goal") {
				const starsEarned = computeSuccessStars();
				return {
					frames,
					outcome: "success",
					collectedBonus,
					blocksUsed: program.length,
					starsEarned,
					feedbackMessage:
						starsEarned === 3
							? "Keren sekali! Programmu rapi dan Bibo meraih 3 bintang penuh!"
							: "Mantap! Bibo berhasil sampai! Coba pakai blok Ulangi supaya makin hemat blok!",
					failedBlockIndex: null,
				};
			}
		} else if (cmd.type === "TURN_LEFT" || cmd.type === "TURN_RIGHT") {
			dir = cmd.type === "TURN_LEFT" ? LEFT_TURN[dir] : RIGHT_TURN[dir];
			stepNumber += 1;
			frames.push({
				stepNumber,
				blockIndex,
				x,
				y,
				dir,
				collectedBonus,
				event: "turn",
				message:
					cmd.type === "TURN_LEFT"
						? "Bibo berbelok ke kiri."
						: "Bibo berbelok ke kanan.",
			});
		} else if (
			cmd.type === "IF_BLOCKED_RIGHT" ||
			cmd.type === "IF_BLOCKED_LEFT"
		) {
			const { dx, dy } = DIR_DELTAS[dir];
			const blocked = checkTileBlocked(payload, x + dx, y + dy);
			stepNumber += 1;
			if (blocked) {
				dir =
					cmd.type === "IF_BLOCKED_RIGHT" ? RIGHT_TURN[dir] : LEFT_TURN[dir];
				frames.push({
					stepNumber,
					blockIndex,
					x,
					y,
					dir,
					collectedBonus,
					event: "sensor_turn",
					message:
						cmd.type === "IF_BLOCKED_RIGHT"
							? "Sensor melihat halangan! Bibo otomatis belok kanan."
							: "Sensor melihat halangan! Bibo otomatis belok kiri.",
				});
			} else {
				frames.push({
					stepNumber,
					blockIndex,
					x,
					y,
					dir,
					collectedBonus,
					event: "sensor_clear",
					message: "Sensor cek depan: jalan aman, tidak perlu belok!",
				});
			}
		} else if (cmd.type === "REPEAT") {
			for (let iter = 1; iter <= cmd.count; iter++) {
				if (cmd.action === "SMART_RIGHT" || cmd.action === "SMART_LEFT") {
					const { dx, dy } = DIR_DELTAS[dir];
					const blocked = checkTileBlocked(payload, x + dx, y + dy);
					if (blocked) {
						dir =
							cmd.action === "SMART_RIGHT" ? RIGHT_TURN[dir] : LEFT_TURN[dir];
						stepNumber += 1;
						frames.push({
							stepNumber,
							blockIndex,
							repeatIteration: iter,
							x,
							y,
							dir,
							collectedBonus,
							event: "sensor_turn",
							message: `Ulangi #${iter}: Depan terhalang, Bibo belok ${cmd.action === "SMART_RIGHT" ? "kanan" : "kiri"}!`,
						});
					}
				}

				const status = tryMoveDir(dir, blockIndex, iter);
				if (status === "bumped") {
					return {
						frames,
						outcome: "bumped",
						collectedBonus,
						blocksUsed: program.length,
						starsEarned: 0,
						feedbackMessage:
							frames[frames.length - 1]?.message ?? "Ups, mentok!",
						failedBlockIndex: blockIndex,
					};
				}
				if (status === "goal") {
					const starsEarned = computeSuccessStars();
					return {
						frames,
						outcome: "success",
						collectedBonus,
						blocksUsed: program.length,
						starsEarned,
						feedbackMessage:
							starsEarned === 3
								? "Brilian! Loop dan logikamu sangat efisien, 3 bintang penuh!"
								: "Berhasil! Coba ringkas lagi jumlah blokmu untuk meraih 3 bintang.",
						failedBlockIndex: null,
					};
				}
			}
		}
	}

	return {
		frames,
		outcome: "incomplete",
		collectedBonus,
		blocksUsed: program.length,
		starsEarned: 0,
		feedbackMessage:
			program.length === 0
				? "Susun minimal satu blok perintah dulu sebelum menekan Mulai ya!"
				: "Hampir sampai! Bibo berhenti sebelum mencapai tujuan. Yuk tambahkan langkah lagi!",
		failedBlockIndex: null,
	};
}

export interface PuzzleBfsCheckResult {
	solvable: boolean;
	minBasicSteps: number | null;
	bonusReachable: boolean;
	reason?: string;
}

const ALL_DIRECTIONS: readonly Direction[] = ["N", "E", "S", "W"];
const DIR_TO_INDEX: Record<Direction, number> = {
	N: 0,
	E: 1,
	S: 2,
	W: 3,
};

function isInGridBounds(
	gridSize: number,
	coord: { x: number; y: number },
): boolean {
	return (
		Number.isInteger(coord.x) &&
		Number.isInteger(coord.y) &&
		coord.x >= 0 &&
		coord.y >= 0 &&
		coord.x < gridSize &&
		coord.y < gridSize
	);
}

/**
 * State-space Breadth-First Search (BFS) validator for GridPuzzlePayload.
 *
 * Guarantees O(|V| + |E|) exact shortest-path verification:
 * - "arrows" mode: undirected grid graph V = {(x, y)}, max 6x6 = 36 states.
 * - "relative" / "smart" mode: directed orientation graph V = {(x, y, dir)}, max 6x6x4 = 144 states.
 */
export function verifyPuzzleSolvableBfs(
	payload: GridPuzzlePayload,
): PuzzleBfsCheckResult {
	const { gridSize, start, goal, bonus } = payload;

	if (!isInGridBounds(gridSize, start)) {
		return {
			solvable: false,
			minBasicSteps: null,
			bonusReachable: false,
			reason: `Posisi awal Bibo (${start.x}, ${start.y}) berada di luar ukuran papan ${gridSize}x${gridSize}.`,
		};
	}

	if (!isInGridBounds(gridSize, goal)) {
		return {
			solvable: false,
			minBasicSteps: null,
			bonusReachable: false,
			reason: `Posisi tujuan (${goal.x}, ${goal.y}) berada di luar ukuran papan ${gridSize}x${gridSize}.`,
		};
	}

	if (start.x === goal.x && start.y === goal.y) {
		return {
			solvable: false,
			minBasicSteps: null,
			bonusReachable: false,
			reason:
				"Posisi awal Bibo dan posisi tujuan tidak boleh berada di kotak yang sama.",
		};
	}

	if (checkTileBlocked(payload, start.x, start.y) !== null) {
		return {
			solvable: false,
			minBasicSteps: null,
			bonusReachable: false,
			reason:
				"Posisi awal Bibo tertutup rintangan batu/lubang. Geser start atau hapus rintangan di kotak tersebut.",
		};
	}

	if (checkTileBlocked(payload, goal.x, goal.y) !== null) {
		return {
			solvable: false,
			minBasicSteps: null,
			bonusReachable: false,
			reason:
				"Posisi tujuan tertutup rintangan batu/lubang. Geser tujuan atau hapus rintangan di kotak tersebut.",
		};
	}

	if (bonus) {
		if (!isInGridBounds(gridSize, bonus)) {
			return {
				solvable: false,
				minBasicSteps: null,
				bonusReachable: false,
				reason: `Posisi Baut Emas (${bonus.x}, ${bonus.y}) berada di luar ukuran papan ${gridSize}x${gridSize}.`,
			};
		}
		if (
			(bonus.x === start.x && bonus.y === start.y) ||
			(bonus.x === goal.x && bonus.y === goal.y)
		) {
			return {
				solvable: false,
				minBasicSteps: null,
				bonusReachable: false,
				reason:
					"Posisi Baut Emas tidak boleh menumpuk di titik awal atau titik tujuan.",
			};
		}
		if (checkTileBlocked(payload, bonus.x, bonus.y) !== null) {
			return {
				solvable: false,
				minBasicSteps: null,
				bonusReachable: false,
				reason: "Posisi Baut Emas tertutup rintangan batu/lubang.",
			};
		}
	}

	let minBasicSteps: number | null = null;
	let bonusReachable = !bonus;

	if (payload.commandMode === "arrows") {
		const visited = new Uint8Array(gridSize * gridSize);
		const queue: Array<{ x: number; y: number; dist: number }> = [
			{ x: start.x, y: start.y, dist: 0 },
		];
		visited[start.y * gridSize + start.x] = 1;

		for (let head = 0; head < queue.length; head++) {
			const cur = queue[head];
			if (!cur) continue;

			if (bonus && cur.x === bonus.x && cur.y === bonus.y) {
				bonusReachable = true;
			}

			if (cur.x === goal.x && cur.y === goal.y) {
				if (minBasicSteps === null) {
					minBasicSteps = cur.dist;
				}
				// Execution stops as soon as Bibo steps onto the goal tile
				continue;
			}

			for (const moveDir of ALL_DIRECTIONS) {
				const { dx, dy } = DIR_DELTAS[moveDir];
				const nx = cur.x + dx;
				const ny = cur.y + dy;
				if (checkTileBlocked(payload, nx, ny) !== null) continue;
				const key = ny * gridSize + nx;
				if (visited[key]) continue;
				visited[key] = 1;
				queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
			}
		}
	} else {
		const visited = new Uint8Array(gridSize * gridSize * 4);
		const encode = (x: number, y: number, d: Direction) =>
			(y * gridSize + x) * 4 + DIR_TO_INDEX[d];

		const queue: Array<{ x: number; y: number; dir: Direction; dist: number }> =
			[{ x: start.x, y: start.y, dir: start.dir, dist: 0 }];
		visited[encode(start.x, start.y, start.dir)] = 1;

		for (let head = 0; head < queue.length; head++) {
			const cur = queue[head];
			if (!cur) continue;

			if (bonus && cur.x === bonus.x && cur.y === bonus.y) {
				bonusReachable = true;
			}

			if (cur.x === goal.x && cur.y === goal.y) {
				if (minBasicSteps === null) {
					minBasicSteps = cur.dist;
				}
				continue;
			}

			// 1. FORWARD
			const { dx, dy } = DIR_DELTAS[cur.dir];
			const nx = cur.x + dx;
			const ny = cur.y + dy;
			if (checkTileBlocked(payload, nx, ny) === null) {
				const fKey = encode(nx, ny, cur.dir);
				if (!visited[fKey]) {
					visited[fKey] = 1;
					queue.push({ x: nx, y: ny, dir: cur.dir, dist: cur.dist + 1 });
				}
			}

			// 2. TURN_LEFT
			const leftDir = LEFT_TURN[cur.dir];
			const lKey = encode(cur.x, cur.y, leftDir);
			if (!visited[lKey]) {
				visited[lKey] = 1;
				queue.push({ x: cur.x, y: cur.y, dir: leftDir, dist: cur.dist + 1 });
			}

			// 3. TURN_RIGHT
			const rightDir = RIGHT_TURN[cur.dir];
			const rKey = encode(cur.x, cur.y, rightDir);
			if (!visited[rKey]) {
				visited[rKey] = 1;
				queue.push({ x: cur.x, y: cur.y, dir: rightDir, dist: cur.dist + 1 });
			}
		}
	}

	if (minBasicSteps === null) {
		return {
			solvable: false,
			minBasicSteps: null,
			bonusReachable: false,
			reason:
				"Peta buntu! Tidak ada jalur yang bisa dilalui Bibo dari titik awal menuju tujuan karena tertutup rintangan.",
		};
	}

	if (!payload.allowRepeat && minBasicSteps > payload.maxBlocks) {
		return {
			solvable: false,
			minBasicSteps,
			bonusReachable,
			reason: `Jalur terpendek membutuhkan minimal ${minBasicSteps} blok langkah, tetapi batas maksimal blok (maxBlocks) disetel ${payload.maxBlocks} tanpa fitur Ulangi (Repeat). Naikkan maxBlocks minimal ke ${minBasicSteps} atau aktifkan allowRepeat.`,
		};
	}

	return {
		solvable: true,
		minBasicSteps,
		bonusReachable,
	};
}
