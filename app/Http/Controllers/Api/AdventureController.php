<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Level;
use App\Models\Module;
use App\Models\Student;
use App\Models\StudentProgress;
use App\Services\AuthService;
use App\Services\EntitlementService;
use App\Services\PuzzleEngineService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AdventureController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements,
        private readonly PuzzleEngineService $puzzleEngine
    ) {}

    public function getAdventureHub(Request $request): JsonResponse
    {
        $studentToken = trim((string) $request->query('studentToken', ''));
        $rawGuestGrade = $request->query('guestGrade');
        $guestGrade = is_numeric($rawGuestGrade) && (int) $rawGuestGrade >= 1 && (int) $rawGuestGrade <= 6
            ? (int) $rawGuestGrade
            : 1;

        $fallbackEntitlement = [
            'isPro' => false,
            'source' => 'free',
            'label' => 'Coba Gratis',
            'expiresAt' => null,
            'schoolClassName' => null,
            'teacherAccountId' => null,
        ];

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'needsSeed' => false,
                'student' => null,
                'viewerGrade' => $guestGrade,
                'entitlement' => $fallbackEntitlement,
                'modules' => [],
                'levels' => [],
                'progressByLevelId' => (object) [],
                'summary' => [
                    'totalStars' => 0,
                    'maxStars' => 0,
                    'completedLevels' => 0,
                    'totalLevels' => 0,
                    'badges' => [],
                ],
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();

        $session = $this->auth->getAccountSessionPayload($request);
        $viewerAccount = $session ? Account::find($session['accountId']) : null;

        $student = null;
        $progressRows = [];
        if ($studentToken !== '') {
            $student = Student::where('token', $studentToken)->first();
            if ($student) {
                $progressRows = StudentProgress::where('student_id', $student->id)
                    ->get()
                    ->map(fn (StudentProgress $p) => $p->toFrontendArray())
                    ->all();
            }
        }

        $entitlement = $this->entitlements->resolveStudentEntitlement($student, $viewerAccount);
        $customTeacherId = $entitlement['teacherAccountId'];

        $allModules = Module::query()
            ->where('is_published', true)
            ->where(function ($q) use ($customTeacherId) {
                $q->whereNull('owner_account_id');
                if ($customTeacherId) {
                    $q->orWhere('owner_account_id', $customTeacherId);
                }
            })
            ->orderBy('phase')
            ->orderBy('order_index')
            ->get();

        $allLevels = Level::query()
            ->where('is_published', true)
            ->where(function ($q) use ($customTeacherId) {
                $q->whereNull('owner_account_id');
                if ($customTeacherId) {
                    $q->orWhere('owner_account_id', $customTeacherId);
                }
            })
            ->orderBy('phase')
            ->orderBy('order_index')
            ->get(['id', 'module_id', 'phase', 'order_index', 'title', 'type', 'instruction', 'par_steps', 'owner_account_id']);

        $viewerGrade = $student ? (int) $student->grade : $guestGrade;
        $unlockedModuleIds = [];
        $visibleModuleIds = [];
        $hubModules = [];

        foreach ($allModules as $mod) {
            $isUnlocked = $this->entitlements->isModuleUnlockedForViewer($mod, $viewerGrade, $entitlement);
            if ($isUnlocked) {
                $unlockedModuleIds[$mod->id] = true;
            }
            $visibleModuleIds[$mod->id] = true;
            $hubModules[] = array_merge($mod->toFrontendArray(), [
                'isUnlocked' => $isUnlocked,
                'isCustomClassModule' => $mod->owner_account_id !== null,
            ]);
        }

        $hubLevels = [];
        foreach ($allLevels as $lvl) {
            if (! isset($visibleModuleIds[$lvl->module_id])) {
                continue;
            }
            $hubLevels[] = [
                'id' => $lvl->id,
                'moduleId' => $lvl->module_id,
                'phase' => $lvl->phase,
                'orderIndex' => (int) $lvl->order_index,
                'title' => $lvl->title,
                'type' => $lvl->type,
                'instruction' => $lvl->instruction,
                'parSteps' => $lvl->par_steps !== null ? (int) $lvl->par_steps : null,
                'isLocked' => ! isset($unlockedModuleIds[$lvl->module_id]),
            ];
        }

        $progressByLevelId = [];
        $totalStars = 0;
        $completedLevels = 0;
        foreach ($progressRows as $row) {
            $progressByLevelId[$row['levelId']] = $row;
            $totalStars += (int) $row['stars'];
            if (! empty($row['completed'])) {
                $completedLevels += 1;
            }
        }

        return response()->json([
            'dbConfigured' => true,
            'needsSeed' => count($hubModules) === 0 || count($hubLevels) === 0,
            'student' => $student?->toFrontendArray(),
            'viewerGrade' => $viewerGrade,
            'entitlement' => $entitlement,
            'modules' => $hubModules,
            'levels' => $hubLevels,
            'progressByLevelId' => count($progressByLevelId) > 0 ? $progressByLevelId : (object) [],
            'summary' => [
                'totalStars' => $totalStars,
                'maxStars' => count($hubLevels) * 3,
                'completedLevels' => $completedLevels,
                'totalLevels' => count($hubLevels),
                'badges' => $this->entitlements->computeBadges($progressRows, $hubLevels),
            ],
        ]);
    }

    public function getLevelDetail(Request $request, string $levelId): JsonResponse
    {
        $studentToken = trim((string) $request->query('studentToken', ''));
        $rawGuestGrade = $request->query('guestGrade');
        $guestGrade = is_numeric($rawGuestGrade) && (int) $rawGuestGrade >= 1 && (int) $rawGuestGrade <= 6
            ? (int) $rawGuestGrade
            : null;

        $fallbackEntitlement = [
            'isPro' => false,
            'source' => 'free',
            'label' => 'Coba Gratis',
            'expiresAt' => null,
            'schoolClassName' => null,
            'teacherAccountId' => null,
        ];

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'locked' => false,
                'entitlement' => $fallbackEntitlement,
                'level' => null,
                'lockedTitle' => null,
                'module' => null,
                'nextLevelId' => null,
                'prevLevelId' => null,
                'student' => null,
                'progress' => null,
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();

        $level = Level::find($levelId);
        if (! $level) {
            return response()->json([
                'dbConfigured' => true,
                'locked' => false,
                'entitlement' => $fallbackEntitlement,
                'level' => null,
                'lockedTitle' => null,
                'module' => null,
                'nextLevelId' => null,
                'prevLevelId' => null,
                'student' => null,
                'progress' => null,
            ]);
        }

        $session = $this->auth->getAccountSessionPayload($request);
        $viewerAccount = $session ? Account::find($session['accountId']) : null;

        $student = null;
        $progress = null;
        if ($studentToken !== '') {
            $student = Student::where('token', $studentToken)->first();
            if ($student) {
                $progress = StudentProgress::where('student_id', $student->id)
                    ->where('level_id', $level->id)
                    ->first();
            }
        }

        $mod = Module::find($level->module_id);
        $siblingLevels = Level::query()
            ->where('module_id', $level->module_id)
            ->where('is_published', true)
            ->orderBy('order_index')
            ->pluck('id')
            ->all();

        $entitlement = $this->entitlements->resolveStudentEntitlement($student, $viewerAccount);

        // Prevent cross-tenant access to another teacher's custom module
        if (
            $mod &&
            $mod->owner_account_id !== null &&
            ($viewerAccount?->role !== 'super_admin') &&
            $mod->owner_account_id !== $entitlement['teacherAccountId']
        ) {
            return response()->json([
                'dbConfigured' => true,
                'locked' => false,
                'entitlement' => $entitlement,
                'level' => null,
                'lockedTitle' => null,
                'module' => null,
                'nextLevelId' => null,
                'prevLevelId' => null,
                'student' => $student?->toFrontendArray(),
                'progress' => null,
            ]);
        }

        // Strict grade resolution (no cross-grade URL bypass)
        $viewerGrade = $student ? (int) $student->grade : ($guestGrade ?? 1);
        $isUnlocked = $mod
            ? $this->entitlements->isModuleUnlockedForViewer($mod, $viewerGrade, $entitlement)
            : (bool) $entitlement['isPro'];

        // STRICT SERVER-SIDE PAYWALL: never leak payloadJson when locked
        if (! $isUnlocked) {
            return response()->json([
                'dbConfigured' => true,
                'locked' => true,
                'entitlement' => $entitlement,
                'level' => null,
                'lockedTitle' => $level->title,
                'module' => $mod?->toFrontendArray(),
                'nextLevelId' => null,
                'prevLevelId' => null,
                'student' => $student?->toFrontendArray(),
                'progress' => null,
            ]);
        }

        $currentIdx = array_search($level->id, $siblingLevels, true);
        $nextLevelId = ($currentIdx !== false && isset($siblingLevels[$currentIdx + 1]))
            ? $siblingLevels[$currentIdx + 1]
            : null;
        $prevLevelId = ($currentIdx !== false && $currentIdx > 0)
            ? $siblingLevels[$currentIdx - 1]
            : null;

        return response()->json([
            'dbConfigured' => true,
            'locked' => false,
            'entitlement' => $entitlement,
            'level' => $level->toFrontendArray(),
            'lockedTitle' => null,
            'module' => $mod?->toFrontendArray(),
            'nextLevelId' => $nextLevelId,
            'prevLevelId' => $prevLevelId,
            'student' => $student?->toFrontendArray(),
            'progress' => $progress?->toFrontendArray(),
        ]);
    }

    public function saveProgress(Request $request): JsonResponse
    {
        $data = $request->validate([
            'studentToken' => ['required', 'string', 'min:1'],
            'levelId' => ['required', 'string', 'min:1'],
            'completed' => ['required', 'boolean'],
            'stars' => ['required', 'integer', 'min:0', 'max:3'],
            'stepsUsed' => ['nullable', 'integer', 'min:1', 'max:100'],
            'submittedProgram' => ['nullable', 'array', 'max:30'],
        ]);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json(['ok' => false, 'dbConfigured' => false, 'progress' => null]);
        }

        $this->entitlements->ensureSaasBootstrap();

        $student = Student::where('token', $data['studentToken'])->first();
        $level = Level::find($data['levelId']);
        if (! $student || ! $level) {
            abort(404, 'Profil siswa atau level tidak ditemukan.');
        }

        $session = $this->auth->getAccountSessionPayload($request);
        $viewerAccount = $session ? Account::find($session['accountId']) : null;
        $mod = Module::find($level->module_id);
        $entitlement = $this->entitlements->resolveStudentEntitlement($student, $viewerAccount);

        if ($mod && ! $this->entitlements->isModuleUnlockedForViewer($mod, (int) $student->grade, $entitlement)) {
            abort(403, 'Modul ini membutuhkan langganan RoboKoding Pro yang aktif.');
        }

        $verifiedCompleted = (bool) $data['completed'];
        $verifiedStars = $verifiedCompleted ? max(1, min(3, (int) $data['stars'])) : 0;
        $verifiedSteps = isset($data['stepsUsed']) ? (int) $data['stepsUsed'] : null;

        // Server-side solution & star verification for Grid Puzzles (prevents client score forgery!)
        $payloadJson = is_array($level->payload_json) ? $level->payload_json : [];
        if (($payloadJson['kind'] ?? '') === 'grid_puzzle' && $verifiedCompleted) {
            $submittedProgram = $data['submittedProgram'] ?? null;
            if (! is_array($submittedProgram) || count($submittedProgram) === 0) {
                abort(422, 'Susunan blok program diperlukan untuk memverifikasi penyelesaian misi robot.');
            }
            $sim = $this->puzzleEngine->simulatePuzzle(
                $payloadJson,
                $submittedProgram,
                $level->par_steps !== null ? (int) $level->par_steps : null
            );
            if ($sim['outcome'] !== 'success') {
                abort(422, 'Verifikasi server gagal: susunan blok belum membawa Bibo sampai tujuan.');
            }
            $verifiedCompleted = true;
            $verifiedSteps = $sim['blocksUsed'];
            $verifiedStars = max(1, (int) $sim['starsEarned']);
        }

        $existing = StudentProgress::where('student_id', $student->id)
            ->where('level_id', $level->id)
            ->first();

        $now = Carbon::now();
        if ($existing) {
            $nextBestSteps = $existing->best_steps;
            if ($verifiedCompleted && $verifiedSteps !== null) {
                $nextBestSteps = $existing->best_steps === null
                    ? $verifiedSteps
                    : min((int) $existing->best_steps, $verifiedSteps);
            }

            $existing->update([
                'completed' => (bool) $existing->completed || $verifiedCompleted,
                'stars' => max((int) $existing->stars, $verifiedStars),
                'attempts' => (int) $existing->attempts + 1,
                'best_steps' => $nextBestSteps,
                'updated_at' => $now,
            ]);
            $saved = $existing->fresh();
        } else {
            $saved = StudentProgress::create([
                'id' => (string) Str::uuid(),
                'student_id' => $student->id,
                'level_id' => $level->id,
                'completed' => $verifiedCompleted,
                'stars' => $verifiedStars,
                'attempts' => 1,
                'best_steps' => $verifiedCompleted && $verifiedSteps !== null ? $verifiedSteps : null,
                'updated_at' => $now,
            ]);
        }

        $student->update(['last_active_at' => $now]);

        return response()->json([
            'ok' => true,
            'dbConfigured' => true,
            'progress' => $saved->toFrontendArray(),
        ]);
    }
}
