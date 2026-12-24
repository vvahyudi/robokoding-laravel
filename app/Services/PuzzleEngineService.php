<?php

namespace App\Services;

class PuzzleEngineService
{
    private const DIR_DELTAS = [
        'N' => ['dx' => 0, 'dy' => -1],
        'E' => ['dx' => 1, 'dy' => 0],
        'S' => ['dx' => 0, 'dy' => 1],
        'W' => ['dx' => -1, 'dy' => 0],
    ];

    private const RIGHT_TURN = [
        'N' => 'E',
        'E' => 'S',
        'S' => 'W',
        'W' => 'N',
    ];

    private const LEFT_TURN = [
        'N' => 'W',
        'W' => 'S',
        'S' => 'E',
        'E' => 'N',
    ];

    private const ALL_DIRECTIONS = ['N', 'E', 'S', 'W'];

    private const DIR_TO_INDEX = [
        'N' => 0,
        'E' => 1,
        'S' => 2,
        'W' => 3,
    ];

    private function checkTileBlocked(array $payload, int $x, int $y): ?string
    {
        $gridSize = (int) ($payload['gridSize'] ?? 4);
        if ($x < 0 || $y < 0 || $x >= $gridSize || $y >= $gridSize) {
            return 'wall';
        }
        foreach ($payload['obstacles'] ?? [] as $obs) {
            if ((int) ($obs['x'] ?? -1) === $x && (int) ($obs['y'] ?? -1) === $y) {
                return ($obs['kind'] ?? 'rock') === 'hole' ? 'hole' : 'rock';
            }
        }

        return null;
    }

    private function bumpMessage(string $kind, int $blockHumanNumber): string
    {
        if ($kind === 'rock') {
            return "Ups, Bibo mentok batu di blok ke-{$blockHumanNumber}! Yuk ubah arahnya!";
        }
        if ($kind === 'hole') {
            return "Hati-hati! Ada lubang di blok ke-{$blockHumanNumber}. Coba putar arah dulu ya!";
        }

        return "Ups, Bibo sampai di tepi papan pada blok ke-{$blockHumanNumber}! Coba belokkan Bibo!";
    }

    /**
     * Exact deterministic server-side simulator matching src/lib/puzzle-engine.ts.
     *
     * @param  array<string, mixed>  $payload
     * @param  array<int, array<string, mixed>>  $program
     * @return array{
     *   frames: array<int, array<string, mixed>>,
     *   outcome: string,
     *   collectedBonus: bool,
     *   blocksUsed: int,
     *   starsEarned: int,
     *   feedbackMessage: string,
     *   failedBlockIndex: int|null
     * }
     */
    public function simulatePuzzle(array $payload, array $program, ?int $parSteps): array
    {
        $x = (int) ($payload['start']['x'] ?? 0);
        $y = (int) ($payload['start']['y'] ?? 0);
        $dir = (string) ($payload['start']['dir'] ?? 'E');
        $collectedBonus = false;
        $stepNumber = 0;

        $frames = [[
            'stepNumber' => 0,
            'blockIndex' => -1,
            'x' => $x,
            'y' => $y,
            'dir' => $dir,
            'collectedBonus' => false,
            'event' => 'start',
            'message' => 'Bibo siap meluncur!',
        ]];

        $bonus = $payload['bonus'] ?? null;
        $goalX = (int) ($payload['goal']['x'] ?? 0);
        $goalY = (int) ($payload['goal']['y'] ?? 0);

        $tryMoveDir = function (string $moveDir, int $blockIndex, ?int $repeatIteration = null) use (
            &$x,
            &$y,
            &$dir,
            &$collectedBonus,
            &$stepNumber,
            &$frames,
            $payload,
            $bonus,
            $goalX,
            $goalY
        ): string {
            $dir = $moveDir;
            $delta = self::DIR_DELTAS[$moveDir];
            $nx = $x + $delta['dx'];
            $ny = $y + $delta['dy'];
            $blocked = $this->checkTileBlocked($payload, $nx, $ny);
            $stepNumber += 1;

            if ($blocked !== null) {
                $frame = [
                    'stepNumber' => $stepNumber,
                    'blockIndex' => $blockIndex,
                    'x' => $x,
                    'y' => $y,
                    'dir' => $dir,
                    'collectedBonus' => $collectedBonus,
                    'event' => $blocked === 'rock' ? 'bump_rock' : ($blocked === 'hole' ? 'bump_hole' : 'bump_wall'),
                    'message' => $this->bumpMessage($blocked, $blockIndex + 1),
                ];
                if ($repeatIteration !== null) {
                    $frame['repeatIteration'] = $repeatIteration;
                }
                $frames[] = $frame;

                return 'bumped';
            }

            $x = $nx;
            $y = $ny;

            $gotBonusNow = false;
            if (is_array($bonus) && ! $collectedBonus && $x === (int) $bonus['x'] && $y === (int) $bonus['y']) {
                $collectedBonus = true;
                $gotBonusNow = true;
            }

            if ($x === $goalX && $y === $goalY) {
                $frame = [
                    'stepNumber' => $stepNumber,
                    'blockIndex' => $blockIndex,
                    'x' => $x,
                    'y' => $y,
                    'dir' => $dir,
                    'collectedBonus' => $collectedBonus,
                    'event' => 'goal',
                    'message' => 'Hore! Bibo berhasil mencapai tujuan!',
                ];
                if ($repeatIteration !== null) {
                    $frame['repeatIteration'] = $repeatIteration;
                }
                $frames[] = $frame;

                return 'goal';
            }

            $frame = [
                'stepNumber' => $stepNumber,
                'blockIndex' => $blockIndex,
                'x' => $x,
                'y' => $y,
                'dir' => $dir,
                'collectedBonus' => $collectedBonus,
                'event' => $gotBonusNow ? 'bonus' : 'move',
                'message' => $gotBonusNow
                    ? 'Asyik! Bibo dapat Baut Emas!'
                    : 'Bibo melangkah ke kotak ('.($x + 1).', '.($y + 1).').',
            ];
            if ($repeatIteration !== null) {
                $frame['repeatIteration'] = $repeatIteration;
            }
            $frames[] = $frame;

            return 'ok';
        };

        $computeSuccessStars = function () use ($program, $bonus, &$collectedBonus, $parSteps): int {
            $blocksUsed = count($program);
            $hasBonus = is_array($bonus);
            if ($parSteps !== null) {
                if ($blocksUsed <= $parSteps && (! $hasBonus || $collectedBonus)) {
                    return 3;
                }
                if ($blocksUsed <= $parSteps + 2 || $collectedBonus) {
                    return 2;
                }

                return 1;
            }
            if ($hasBonus) {
                return $collectedBonus ? 3 : 2;
            }

            return 3;
        };

        foreach ($program as $blockIndex => $cmd) {
            if (! is_array($cmd) || ! isset($cmd['type'])) {
                continue;
            }
            $type = (string) $cmd['type'];

            if (in_array($type, ['UP', 'DOWN', 'LEFT', 'RIGHT'], true)) {
                $dirMap = ['UP' => 'N', 'DOWN' => 'S', 'LEFT' => 'W', 'RIGHT' => 'E'];
                $status = $tryMoveDir($dirMap[$type], (int) $blockIndex);
                if ($status === 'bumped') {
                    return [
                        'frames' => $frames,
                        'outcome' => 'bumped',
                        'collectedBonus' => $collectedBonus,
                        'blocksUsed' => count($program),
                        'starsEarned' => 0,
                        'feedbackMessage' => $frames[count($frames) - 1]['message'] ?? 'Ups, mentok!',
                        'failedBlockIndex' => (int) $blockIndex,
                    ];
                }
                if ($status === 'goal') {
                    $starsEarned = $computeSuccessStars();

                    return [
                        'frames' => $frames,
                        'outcome' => 'success',
                        'collectedBonus' => $collectedBonus,
                        'blocksUsed' => count($program),
                        'starsEarned' => $starsEarned,
                        'feedbackMessage' => $starsEarned === 3
                            ? 'Luar biasa! Kamu menyelesaikan misi dengan sempurna dan meraih 3 bintang!'
                            : 'Hebat! Bibo sampai ke tujuan! Coba ambil Baut Emas atau hemat blok untuk 3 bintang!',
                        'failedBlockIndex' => null,
                    ];
                }
            } elseif ($type === 'FORWARD') {
                $status = $tryMoveDir($dir, (int) $blockIndex);
                if ($status === 'bumped') {
                    return [
                        'frames' => $frames,
                        'outcome' => 'bumped',
                        'collectedBonus' => $collectedBonus,
                        'blocksUsed' => count($program),
                        'starsEarned' => 0,
                        'feedbackMessage' => $frames[count($frames) - 1]['message'] ?? 'Ups, mentok!',
                        'failedBlockIndex' => (int) $blockIndex,
                    ];
                }
                if ($status === 'goal') {
                    $starsEarned = $computeSuccessStars();

                    return [
                        'frames' => $frames,
                        'outcome' => 'success',
                        'collectedBonus' => $collectedBonus,
                        'blocksUsed' => count($program),
                        'starsEarned' => $starsEarned,
                        'feedbackMessage' => $starsEarned === 3
                            ? 'Keren sekali! Programmu rapi dan Bibo meraih 3 bintang penuh!'
                            : 'Mantap! Bibo berhasil sampai! Coba pakai blok Ulangi supaya makin hemat blok!',
                        'failedBlockIndex' => null,
                    ];
                }
            } elseif ($type === 'TURN_LEFT' || $type === 'TURN_RIGHT') {
                $dir = $type === 'TURN_LEFT' ? self::LEFT_TURN[$dir] : self::RIGHT_TURN[$dir];
                $stepNumber += 1;
                $frames[] = [
                    'stepNumber' => $stepNumber,
                    'blockIndex' => (int) $blockIndex,
                    'x' => $x,
                    'y' => $y,
                    'dir' => $dir,
                    'collectedBonus' => $collectedBonus,
                    'event' => 'turn',
                    'message' => $type === 'TURN_LEFT' ? 'Bibo berbelok ke kiri.' : 'Bibo berbelok ke kanan.',
                ];
            } elseif ($type === 'IF_BLOCKED_RIGHT' || $type === 'IF_BLOCKED_LEFT') {
                $delta = self::DIR_DELTAS[$dir];
                $blocked = $this->checkTileBlocked($payload, $x + $delta['dx'], $y + $delta['dy']);
                $stepNumber += 1;
                if ($blocked !== null) {
                    $dir = $type === 'IF_BLOCKED_RIGHT' ? self::RIGHT_TURN[$dir] : self::LEFT_TURN[$dir];
                    $frames[] = [
                        'stepNumber' => $stepNumber,
                        'blockIndex' => (int) $blockIndex,
                        'x' => $x,
                        'y' => $y,
                        'dir' => $dir,
                        'collectedBonus' => $collectedBonus,
                        'event' => 'sensor_turn',
                        'message' => $type === 'IF_BLOCKED_RIGHT'
                            ? 'Sensor melihat halangan! Bibo otomatis belok kanan.'
                            : 'Sensor melihat halangan! Bibo otomatis belok kiri.',
                    ];
                } else {
                    $frames[] = [
                        'stepNumber' => $stepNumber,
                        'blockIndex' => (int) $blockIndex,
                        'x' => $x,
                        'y' => $y,
                        'dir' => $dir,
                        'collectedBonus' => $collectedBonus,
                        'event' => 'sensor_clear',
                        'message' => 'Sensor cek depan: jalan aman, tidak perlu belok!',
                    ];
                }
            } elseif ($type === 'REPEAT') {
                $count = max(2, min(6, (int) ($cmd['count'] ?? 2)));
                $action = (string) ($cmd['action'] ?? 'FORWARD');
                for ($iter = 1; $iter <= $count; $iter++) {
                    if ($action === 'SMART_RIGHT' || $action === 'SMART_LEFT') {
                        $delta = self::DIR_DELTAS[$dir];
                        $blocked = $this->checkTileBlocked($payload, $x + $delta['dx'], $y + $delta['dy']);
                        if ($blocked !== null) {
                            $dir = $action === 'SMART_RIGHT' ? self::RIGHT_TURN[$dir] : self::LEFT_TURN[$dir];
                            $stepNumber += 1;
                            $frames[] = [
                                'stepNumber' => $stepNumber,
                                'blockIndex' => (int) $blockIndex,
                                'repeatIteration' => $iter,
                                'x' => $x,
                                'y' => $y,
                                'dir' => $dir,
                                'collectedBonus' => $collectedBonus,
                                'event' => 'sensor_turn',
                                'message' => "Ulangi #{$iter}: Depan terhalang, Bibo belok ".($action === 'SMART_RIGHT' ? 'kanan' : 'kiri').'!',
                            ];
                        }
                    }

                    $status = $tryMoveDir($dir, (int) $blockIndex, $iter);
                    if ($status === 'bumped') {
                        return [
                            'frames' => $frames,
                            'outcome' => 'bumped',
                            'collectedBonus' => $collectedBonus,
                            'blocksUsed' => count($program),
                            'starsEarned' => 0,
                            'feedbackMessage' => $frames[count($frames) - 1]['message'] ?? 'Ups, mentok!',
                            'failedBlockIndex' => (int) $blockIndex,
                        ];
                    }
                    if ($status === 'goal') {
                        $starsEarned = $computeSuccessStars();

                        return [
                            'frames' => $frames,
                            'outcome' => 'success',
                            'collectedBonus' => $collectedBonus,
                            'blocksUsed' => count($program),
                            'starsEarned' => $starsEarned,
                            'feedbackMessage' => $starsEarned === 3
                                ? 'Brilian! Loop dan logikamu sangat efisien, 3 bintang penuh!'
                                : 'Berhasil! Coba ringkas lagi jumlah blokmu untuk meraih 3 bintang.',
                            'failedBlockIndex' => null,
                        ];
                    }
                }
            }
        }

        return [
            'frames' => $frames,
            'outcome' => 'incomplete',
            'collectedBonus' => $collectedBonus,
            'blocksUsed' => count($program),
            'starsEarned' => 0,
            'feedbackMessage' => count($program) === 0
                ? 'Susun minimal satu blok perintah dulu sebelum menekan Mulai ya!'
                : 'Hampir sampai! Bibo berhenti sebelum mencapai tujuan. Yuk tambahkan langkah lagi!',
            'failedBlockIndex' => null,
        ];
    }

    private function isInGridBounds(int $gridSize, mixed $coord): bool
    {
        if (! is_array($coord) || ! isset($coord['x'], $coord['y'])) {
            return false;
        }
        $x = $coord['x'];
        $y = $coord['y'];

        return is_int($x) && is_int($y) && $x >= 0 && $y >= 0 && $x < $gridSize && $y < $gridSize;
    }

    /**
     * Exact O(|V| + |E|) State-Space Breadth-First Search (BFS) solvability validator.
     *
     * @param  array<string, mixed>  $payload
     * @return array{solvable: bool, minBasicSteps: int|null, bonusReachable: bool, reason?: string}
     */
    public function verifyPuzzleSolvableBfs(array $payload): array
    {
        $gridSize = (int) ($payload['gridSize'] ?? 4);
        $start = $payload['start'] ?? [];
        $goal = $payload['goal'] ?? [];
        $bonus = $payload['bonus'] ?? null;

        if (! $this->isInGridBounds($gridSize, $start)) {
            $sx = $start['x'] ?? '?';
            $sy = $start['y'] ?? '?';

            return [
                'solvable' => false,
                'minBasicSteps' => null,
                'bonusReachable' => false,
                'reason' => "Posisi awal Bibo ({$sx}, {$sy}) berada di luar ukuran papan {$gridSize}x{$gridSize}.",
            ];
        }

        if (! $this->isInGridBounds($gridSize, $goal)) {
            $gx = $goal['x'] ?? '?';
            $gy = $goal['y'] ?? '?';

            return [
                'solvable' => false,
                'minBasicSteps' => null,
                'bonusReachable' => false,
                'reason' => "Posisi tujuan ({$gx}, {$gy}) berada di luar ukuran papan {$gridSize}x{$gridSize}.",
            ];
        }

        if ($start['x'] === $goal['x'] && $start['y'] === $goal['y']) {
            return [
                'solvable' => false,
                'minBasicSteps' => null,
                'bonusReachable' => false,
                'reason' => 'Posisi awal Bibo dan posisi tujuan tidak boleh berada di kotak yang sama.',
            ];
        }

        if ($this->checkTileBlocked($payload, (int) $start['x'], (int) $start['y']) !== null) {
            return [
                'solvable' => false,
                'minBasicSteps' => null,
                'bonusReachable' => false,
                'reason' => 'Posisi awal Bibo tertutup rintangan batu/lubang. Geser start atau hapus rintangan di kotak tersebut.',
            ];
        }

        if ($this->checkTileBlocked($payload, (int) $goal['x'], (int) $goal['y']) !== null) {
            return [
                'solvable' => false,
                'minBasicSteps' => null,
                'bonusReachable' => false,
                'reason' => 'Posisi tujuan tertutup rintangan batu/lubang. Geser tujuan atau hapus rintangan di kotak tersebut.',
            ];
        }

        if (is_array($bonus)) {
            if (! $this->isInGridBounds($gridSize, $bonus)) {
                $bx = $bonus['x'] ?? '?';
                $by = $bonus['y'] ?? '?';

                return [
                    'solvable' => false,
                    'minBasicSteps' => null,
                    'bonusReachable' => false,
                    'reason' => "Posisi Baut Emas ({$bx}, {$by}) berada di luar ukuran papan {$gridSize}x{$gridSize}.",
                ];
            }
            if (
                ($bonus['x'] === $start['x'] && $bonus['y'] === $start['y']) ||
                ($bonus['x'] === $goal['x'] && $bonus['y'] === $goal['y'])
            ) {
                return [
                    'solvable' => false,
                    'minBasicSteps' => null,
                    'bonusReachable' => false,
                    'reason' => 'Posisi Baut Emas tidak boleh menumpuk di titik awal atau titik tujuan.',
                ];
            }
            if ($this->checkTileBlocked($payload, (int) $bonus['x'], (int) $bonus['y']) !== null) {
                return [
                    'solvable' => false,
                    'minBasicSteps' => null,
                    'bonusReachable' => false,
                    'reason' => 'Posisi Baut Emas tertutup rintangan batu/lubang.',
                ];
            }
        }

        $minBasicSteps = null;
        $bonusReachable = ! is_array($bonus);
        $commandMode = (string) ($payload['commandMode'] ?? 'arrows');

        if ($commandMode === 'arrows') {
            $visited = [];
            $queue = [['x' => (int) $start['x'], 'y' => (int) $start['y'], 'dist' => 0]];
            $visited[$start['y'] * $gridSize + $start['x']] = true;

            for ($head = 0; $head < count($queue); $head++) {
                $cur = $queue[$head];
                if (is_array($bonus) && $cur['x'] === (int) $bonus['x'] && $cur['y'] === (int) $bonus['y']) {
                    $bonusReachable = true;
                }
                if ($cur['x'] === (int) $goal['x'] && $cur['y'] === (int) $goal['y']) {
                    if ($minBasicSteps === null) {
                        $minBasicSteps = $cur['dist'];
                    }
                    continue;
                }
                foreach (self::ALL_DIRECTIONS as $moveDir) {
                    $delta = self::DIR_DELTAS[$moveDir];
                    $nx = $cur['x'] + $delta['dx'];
                    $ny = $cur['y'] + $delta['dy'];
                    if ($this->checkTileBlocked($payload, $nx, $ny) !== null) {
                        continue;
                    }
                    $key = $ny * $gridSize + $nx;
                    if (isset($visited[$key])) {
                        continue;
                    }
                    $visited[$key] = true;
                    $queue[] = ['x' => $nx, 'y' => $ny, 'dist' => $cur['dist'] + 1];
                }
            }
        } else {
            $visited = [];
            $encode = fn (int $x, int $y, string $d): int => ($y * $gridSize + $x) * 4 + self::DIR_TO_INDEX[$d];
            $startDir = (string) ($start['dir'] ?? 'E');
            $queue = [['x' => (int) $start['x'], 'y' => (int) $start['y'], 'dir' => $startDir, 'dist' => 0]];
            $visited[$encode((int) $start['x'], (int) $start['y'], $startDir)] = true;

            for ($head = 0; $head < count($queue); $head++) {
                $cur = $queue[$head];
                if (is_array($bonus) && $cur['x'] === (int) $bonus['x'] && $cur['y'] === (int) $bonus['y']) {
                    $bonusReachable = true;
                }
                if ($cur['x'] === (int) $goal['x'] && $cur['y'] === (int) $goal['y']) {
                    if ($minBasicSteps === null) {
                        $minBasicSteps = $cur['dist'];
                    }
                    continue;
                }

                // 1. FORWARD
                $delta = self::DIR_DELTAS[$cur['dir']];
                $nx = $cur['x'] + $delta['dx'];
                $ny = $cur['y'] + $delta['dy'];
                if ($this->checkTileBlocked($payload, $nx, $ny) === null) {
                    $fKey = $encode($nx, $ny, $cur['dir']);
                    if (! isset($visited[$fKey])) {
                        $visited[$fKey] = true;
                        $queue[] = ['x' => $nx, 'y' => $ny, 'dir' => $cur['dir'], 'dist' => $cur['dist'] + 1];
                    }
                }

                // 2. TURN_LEFT
                $leftDir = self::LEFT_TURN[$cur['dir']];
                $lKey = $encode($cur['x'], $cur['y'], $leftDir);
                if (! isset($visited[$lKey])) {
                    $visited[$lKey] = true;
                    $queue[] = ['x' => $cur['x'], 'y' => $cur['y'], 'dir' => $leftDir, 'dist' => $cur['dist'] + 1];
                }

                // 3. TURN_RIGHT
                $rightDir = self::RIGHT_TURN[$cur['dir']];
                $rKey = $encode($cur['x'], $cur['y'], $rightDir);
                if (! isset($visited[$rKey])) {
                    $visited[$rKey] = true;
                    $queue[] = ['x' => $cur['x'], 'y' => $cur['y'], 'dir' => $rightDir, 'dist' => $cur['dist'] + 1];
                }
            }
        }

        if ($minBasicSteps === null) {
            return [
                'solvable' => false,
                'minBasicSteps' => null,
                'bonusReachable' => false,
                'reason' => 'Peta buntu! Tidak ada jalur yang bisa dilalui Bibo dari titik awal menuju tujuan karena tertutup rintangan.',
            ];
        }

        $allowRepeat = (bool) ($payload['allowRepeat'] ?? false);
        $maxBlocks = (int) ($payload['maxBlocks'] ?? 14);
        if (! $allowRepeat && $minBasicSteps > $maxBlocks) {
            return [
                'solvable' => false,
                'minBasicSteps' => $minBasicSteps,
                'bonusReachable' => $bonusReachable,
                'reason' => "Jalur terpendek membutuhkan minimal {$minBasicSteps} blok langkah, tetapi batas maksimal blok (maxBlocks) disetel {$maxBlocks} tanpa fitur Ulangi (Repeat). Naikkan maxBlocks minimal ke {$minBasicSteps} atau aktifkan allowRepeat.",
            ];
        }

        return [
            'solvable' => true,
            'minBasicSteps' => $minBasicSteps,
            'bonusReachable' => $bonusReachable,
        ];
    }
}
