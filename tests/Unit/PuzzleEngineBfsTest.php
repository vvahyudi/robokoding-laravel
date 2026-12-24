<?php

namespace Tests\Unit;

use App\Services\AuthService;
use App\Services\PuzzleEngineService;
use Tests\TestCase;

class PuzzleEngineBfsTest extends TestCase
{
    public function test_validates_every_official_seed_grid_puzzle_as_solvable(): void
    {
        $engine = new PuzzleEngineService;
        $levels = json_decode((string) file_get_contents(database_path('seeders/data/levels.json')), true);
        $gridLevels = array_values(array_filter($levels, fn ($l) => ($l['payloadJson']['kind'] ?? '') === 'grid_puzzle'));

        $this->assertNotEmpty($gridLevels);

        foreach ($gridLevels as $lvl) {
            $res = $engine->verifyPuzzleSolvableBfs($lvl['payloadJson']);
            $this->assertTrue($res['solvable'], "Level {$lvl['id']} should be solvable: ".($res['reason'] ?? ''));
            $this->assertNotNull($res['minBasicSteps']);
        }
    }

    public function test_computes_exact_shortest_path_in_arrows_mode(): void
    {
        $engine = new PuzzleEngineService;
        $payload = [
            'kind' => 'grid_puzzle',
            'gridSize' => 4,
            'commandMode' => 'arrows',
            'start' => ['x' => 0, 'y' => 0, 'dir' => 'E'],
            'goal' => ['x' => 2, 'y' => 1],
            'goalKind' => 'battery',
            'obstacles' => [['x' => 1, 'y' => 0, 'kind' => 'rock']],
            'allowRepeat' => false,
            'allowConditional' => false,
            'maxBlocks' => 8,
        ];

        $res = $engine->verifyPuzzleSolvableBfs($payload);
        $this->assertTrue($res['solvable']);
        $this->assertSame(3, $res['minBasicSteps']);
    }

    public function test_computes_exact_directed_shortest_path_in_relative_mode(): void
    {
        $engine = new PuzzleEngineService;
        $payload = [
            'kind' => 'grid_puzzle',
            'gridSize' => 5,
            'commandMode' => 'relative',
            'start' => ['x' => 0, 'y' => 0, 'dir' => 'N'],
            'goal' => ['x' => 2, 'y' => 0],
            'goalKind' => 'star',
            'obstacles' => [],
            'allowRepeat' => true,
            'allowConditional' => false,
            'maxBlocks' => 6,
        ];

        $res = $engine->verifyPuzzleSolvableBfs($payload);
        $this->assertTrue($res['solvable']);
        $this->assertSame(3, $res['minBasicSteps']);
    }

    public function test_rejects_walled_off_unsolvable_maps(): void
    {
        $engine = new PuzzleEngineService;
        $blocked = [
            'kind' => 'grid_puzzle',
            'gridSize' => 4,
            'commandMode' => 'arrows',
            'start' => ['x' => 0, 'y' => 0, 'dir' => 'E'],
            'goal' => ['x' => 3, 'y' => 3],
            'goalKind' => 'battery',
            'obstacles' => [
                ['x' => 1, 'y' => 0, 'kind' => 'rock'],
                ['x' => 0, 'y' => 1, 'kind' => 'hole'],
            ],
            'allowRepeat' => false,
            'allowConditional' => false,
            'maxBlocks' => 10,
        ];

        $res = $engine->verifyPuzzleSolvableBfs($blocked);
        $this->assertFalse($res['solvable']);
        $this->assertNull($res['minBasicSteps']);
        $this->assertStringContainsString('Peta buntu', (string) ($res['reason'] ?? ''));
    }

    public function test_rejects_insufficient_max_blocks_without_repeat(): void
    {
        $engine = new PuzzleEngineService;
        $tooFew = [
            'kind' => 'grid_puzzle',
            'gridSize' => 5,
            'commandMode' => 'arrows',
            'start' => ['x' => 0, 'y' => 0, 'dir' => 'E'],
            'goal' => ['x' => 4, 'y' => 4],
            'goalKind' => 'battery',
            'obstacles' => [],
            'allowRepeat' => false,
            'allowConditional' => false,
            'maxBlocks' => 4,
        ];

        $res = $engine->verifyPuzzleSolvableBfs($tooFew);
        $this->assertFalse($res['solvable']);
        $this->assertSame(8, $res['minBasicSteps']);
        $this->assertStringContainsString('maxBlocks', (string) ($res['reason'] ?? ''));
    }

    public function test_simulate_puzzle_verifies_success_and_stars(): void
    {
        $engine = new PuzzleEngineService;
        $payload = [
            'kind' => 'grid_puzzle',
            'gridSize' => 4,
            'commandMode' => 'arrows',
            'start' => ['x' => 0, 'y' => 0, 'dir' => 'E'],
            'goal' => ['x' => 2, 'y' => 0],
            'goalKind' => 'battery',
            'obstacles' => [],
            'allowRepeat' => false,
            'allowConditional' => false,
            'maxBlocks' => 6,
        ];

        $ok = $engine->simulatePuzzle($payload, [['type' => 'RIGHT'], ['type' => 'RIGHT']], 2);
        $this->assertSame('success', $ok['outcome']);
        $this->assertSame(3, $ok['starsEarned']);

        $bad = $engine->simulatePuzzle($payload, [['type' => 'UP']], 2);
        $this->assertSame('bumped', $bad['outcome']);
        $this->assertSame(0, $bad['starsEarned']);
    }

    public function test_pbkdf2_password_hash_is_compatible(): void
    {
        $auth = new AuthService;
        $hash = $auth->hashPassword('rahasia123');
        $this->assertStringStartsWith('pbkdf2_sha256$100000$', $hash);
        $this->assertTrue($auth->verifyPassword('rahasia123', $hash));
        $this->assertFalse($auth->verifyPassword('salah', $hash));
    }
}
