<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExamResult;
use App\Models\Level;
use App\Models\Module;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Services\AuthService;
use App\Services\CurriculumPlanService;
use App\Services\EntitlementService;
use App\Services\PuzzleEngineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TeacherController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements,
        private readonly PuzzleEngineService $puzzleEngine
    ) {}

    public function getTeacherSession(Request $request): JsonResponse
    {
        $session = $this->auth->getAccountSessionPayload($request);
        $authenticated = $this->auth->isTeacherAuthenticated($request);

        return response()->json([
            'authenticated' => $authenticated,
            'role' => $session['role'] ?? null,
            'accountId' => $session['accountId'] ?? null,
            'dbConfigured' => $this->auth->isDatabaseConfigured(),
            'passcodeConfigured' => $this->auth->getTeacherPasscodeConfig() !== null,
        ]);
    }

    public function loginTeacher(Request $request): JsonResponse
    {
        $data = $request->validate([
            'passcode' => ['required', 'string', 'min:1'],
        ]);

        $dbConfigured = $this->auth->isDatabaseConfigured();
        $ipKey = $this->auth->sha256ShortHex($this->auth->getClientIp($request));

        if ($dbConfigured) {
            $rl = $this->entitlements->checkRateLimitStatus('teacher_pin', $ipKey);
            if ($rl['blocked']) {
                return response()->json([
                    'ok' => false,
                    'error' => "Terlalu banyak percobaan PIN salah. Silakan tunggu {$rl['retryAfterMinutes']} menit.",
                ]);
            }
        }

        $result = $this->auth->verifyTeacherPasscode($data['passcode']);
        if (! $result['ok']) {
            if (($result['reason'] ?? null) === 'missing_env') {
                return response()->json([
                    'ok' => false,
                    'error' => 'TEACHER_PASSCODE belum diatur di environment server (.env).',
                ]);
            }
            if ($dbConfigured) {
                $res = $this->entitlements->recordRateLimitAttempt('teacher_pin', $ipKey, 5);
                if ($res['blocked']) {
                    return response()->json([
                        'ok' => false,
                        'error' => "Terlalu banyak percobaan PIN salah. Dikunci sementara selama {$res['retryAfterMinutes']} menit.",
                    ]);
                }
            }

            return response()->json([
                'ok' => false,
                'error' => 'PIN Super-Admin salah. Coba periksa kembali.',
            ]);
        }

        if ($dbConfigured) {
            $this->entitlements->clearRateLimit('teacher_pin', $ipKey);
        }

        $this->auth->clearAccountSessionCookie();
        $this->auth->queueTeacherSessionCookie();

        return response()->json(['ok' => true]);
    }

    public function logoutTeacher(): JsonResponse
    {
        $this->auth->clearTeacherSessionCookie();
        $this->auth->clearAccountSessionCookie();

        return response()->json(['ok' => true]);
    }

    /**
     * Pushdown SQL GROUP BY aggregation + O(S) Hash-Map join (compatible with PostgreSQL & SQLite).
     *
     * @param  Collection<int, Student>  $scopedStudents
     * @return array<int, array<string, mixed>>
     */
    private function buildAggregatedStudentRows(Collection $scopedStudents): array
    {
        if ($scopedStudents->isEmpty()) {
            return [];
        }

        $studentIds = $scopedStudents->pluck('id')->all();
        $driver = DB::getDriverName();

        $completedExpr = $driver === 'pgsql'
            ? 'COUNT(*) FILTER (WHERE completed = true)'
            : 'SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END)';

        $aggRows = DB::table('student_progress')
            ->whereIn('student_id', $studentIds)
            ->groupBy('student_id')
            ->selectRaw("student_id, {$completedExpr} as completed_count, COALESCE(SUM(stars), 0) as total_stars, COALESCE(SUM(attempts), 0) as total_attempts")
            ->get();

        $statsByStudent = [];
        foreach ($aggRows as $row) {
            $statsByStudent[$row->student_id] = [
                'completedCount' => (int) ($row->completed_count ?? 0),
                'totalStars' => (int) ($row->total_stars ?? 0),
                'totalAttempts' => (int) ($row->total_attempts ?? 0),
            ];
        }

        return $scopedStudents->map(function (Student $stu) use ($statsByStudent) {
            $stats = $statsByStudent[$stu->id] ?? ['completedCount' => 0, 'totalStars' => 0, 'totalAttempts' => 0];
            $completedCount = $stats['completedCount'];
            $totalStars = $stats['totalStars'];
            $averageStars = $completedCount > 0 ? round($totalStars / $completedCount, 2) : 0;

            return [
                'id' => $stu->id,
                'nickname' => $stu->nickname,
                'avatarId' => $stu->avatar_id,
                'grade' => (int) $stu->grade,
                'phase' => $stu->phase,
                'classCode' => $stu->class_code ?? 'Mandiri',
                'completedCount' => $completedCount,
                'totalStars' => $totalStars,
                'averageStars' => $averageStars,
                'totalAttempts' => $stats['totalAttempts'],
                'lastActiveAt' => $stu->last_active_at?->toISOString(),
            ];
        })->values()->all();
    }

    /**
     * @param  Collection<int, Module>  $allModules
     * @param  Collection<int, Level>  $allLevels
     * @return array<int, array<string, mixed>>
     */
    private function mapCurriculumLevelRows(
        Collection $allModules,
        Collection $allLevels,
        bool $isSuperAdmin,
        bool $isPro,
        string $accountId
    ): array {
        $moduleTitleById = [];
        foreach ($allModules as $mod) {
            $moduleTitleById[$mod->id] = $mod->title;
        }

        return $allLevels->map(function (Level $lvl) use ($moduleTitleById, $isSuperAdmin, $isPro, $accountId) {
            return array_merge($lvl->toFrontendArray(), [
                'moduleTitle' => $moduleTitleById[$lvl->module_id] ?? 'Modul',
                'isEditable' => $isSuperAdmin || ($isPro && $lvl->owner_account_id === $accountId),
            ]);
        })->values()->all();
    }

    public function getStudentsWorkspace(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'role' => $session['role'],
                'isPro' => $session['role'] === 'super_admin',
                'planName' => '',
                'maxStudents' => EntitlementService::FREE_TRIAL_TEACHER_MAX_STUDENTS,
                'ownedClassCodes' => [],
                'students' => [],
                'examResults' => [],
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();
        $isSuperAdmin = $session['role'] === 'super_admin';
        $subSummary = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);

        $ownedClassCodes = SchoolClass::where('teacher_account_id', $session['accountId'])
            ->orderBy('class_code')
            ->pluck('class_code')
            ->all();

        $scopedStudents = $isSuperAdmin
            ? Student::orderByDesc('last_active_at')->get()
            : (count($ownedClassCodes) > 0
                ? Student::whereIn('class_code', $ownedClassCodes)->orderByDesc('last_active_at')->get()
                : collect());

        $scopedExams = $isSuperAdmin
            ? ExamResult::orderByDesc('created_at')->get()
            : ExamResult::query()
                ->where(function ($q) use ($session, $ownedClassCodes) {
                    $q->where('teacher_account_id', $session['accountId']);
                    if (count($ownedClassCodes) > 0) {
                        $q->orWhereIn('class_code', $ownedClassCodes);
                    }
                })
                ->orderByDesc('created_at')
                ->get();

        return response()->json([
            'dbConfigured' => true,
            'role' => $session['role'],
            'isPro' => $subSummary['isPro'],
            'planName' => $subSummary['planName'],
            'maxStudents' => $subSummary['maxStudents'],
            'ownedClassCodes' => $ownedClassCodes,
            'students' => $this->buildAggregatedStudentRows($scopedStudents),
            'examResults' => $scopedExams->map(fn (ExamResult $r) => $r->toFrontendArray())->values()->all(),
        ]);
    }

    public function getCurriculumWorkspace(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'role' => $session['role'],
                'isPro' => $session['role'] === 'super_admin',
                'planName' => '',
                'modules' => [],
                'levels' => [],
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();
        $isSuperAdmin = $session['role'] === 'super_admin';
        $subSummary = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);

        $allModules = Module::query()
            ->when(! $isSuperAdmin, function ($q) use ($session) {
                $q->where(function ($inner) use ($session) {
                    $inner->whereNull('owner_account_id')
                        ->orWhere('owner_account_id', $session['accountId']);
                });
            })
            ->orderBy('phase')
            ->orderBy('order_index')
            ->get();

        $allLevels = Level::query()
            ->when(! $isSuperAdmin, function ($q) use ($session) {
                $q->where(function ($inner) use ($session) {
                    $inner->whereNull('owner_account_id')
                        ->orWhere('owner_account_id', $session['accountId']);
                });
            })
            ->orderBy('phase')
            ->orderBy('order_index')
            ->get();

        return response()->json([
            'dbConfigured' => true,
            'role' => $session['role'],
            'isPro' => $subSummary['isPro'],
            'planName' => $subSummary['planName'],
            'modules' => $allModules->map(fn (Module $m) => $m->toFrontendArray())->values()->all(),
            'levels' => $this->mapCurriculumLevelRows($allModules, $allLevels, $isSuperAdmin, $subSummary['isPro'], $session['accountId']),
        ]);
    }

    public function getTeacherDashboardData(Request $request): JsonResponse
    {
        $studentsRes = $this->getStudentsWorkspace($request)->getData(true);
        $currRes = $this->getCurriculumWorkspace($request)->getData(true);

        return response()->json(array_merge($studentsRes, [
            'modules' => $currRes['modules'] ?? [],
            'levels' => $currRes['levels'] ?? [],
        ]));
    }

    public function upsertModule(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['nullable', 'string'],
            'slug' => ['required', 'string', 'min:2', 'regex:/^[a-z0-9-]+$/'],
            'phase' => ['required', 'in:A,B,C'],
            'title' => ['required', 'string', 'min:3'],
            'description' => ['required', 'string', 'min:5'],
            'orderIndex' => ['required', 'integer', 'min:1', 'max:99'],
            'icon' => ['nullable', 'string', 'min:1'],
            'isPublished' => ['nullable', 'boolean'],
            'curriculumPlanJson' => ['nullable', 'array'],
        ]);

        $isSuperAdmin = $session['role'] === 'super_admin';
        $existingId = isset($data['id']) && trim($data['id']) !== '' ? trim($data['id']) : null;

        if (! $isSuperAdmin) {
            $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);
            if (! $sub['isPro']) {
                abort(403, 'Pembuatan modul hanya dapat dilakukan oleh Super-Admin.');
            }
            if ($existingId !== null) {
                $existing = Module::find($existingId);
                if ($existing && $existing->owner_account_id !== $session['accountId']) {
                    abort(403, 'Tidak dapat mengubah modul Kurikulum Global.');
                }
            }
        }

        $id = $existingId ?? 'mod-'.substr((string) Str::uuid(), 0, 8);
        $existing = Module::find($id);

        if ($existing) {
            $updateFields = [
                'phase' => $data['phase'],
                'title' => trim($data['title']),
                'description' => trim($data['description']),
                'order_index' => (int) $data['orderIndex'],
                'icon' => $data['icon'] ?? 'compass',
                'is_published' => (bool) ($data['isPublished'] ?? true),
            ];
            if (isset($data['curriculumPlanJson'])) {
                $updateFields['curriculum_plan_json'] = $data['curriculumPlanJson'];
            }
            $existing->update($updateFields);
            $saved = $existing->fresh();
        } else {
            $ownerAccountId = $isSuperAdmin ? null : $session['accountId'];
            $slugWithScope = $isSuperAdmin
                ? trim($data['slug'])
                : trim($data['slug']).'-'.substr($session['accountId'], -5);

            $saved = Module::create([
                'id' => $id,
                'slug' => $slugWithScope,
                'phase' => $data['phase'],
                'title' => trim($data['title']),
                'description' => trim($data['description']),
                'order_index' => (int) $data['orderIndex'],
                'icon' => $data['icon'] ?? 'compass',
                'access_tier' => 'pro',
                'free_for_grades' => [],
                'curriculum_plan_json' => $data['curriculumPlanJson'] ?? CurriculumPlanService::buildEmptyCurriculumPlan($data['phase']),
                'owner_account_id' => $ownerAccountId,
                'is_published' => (bool) ($data['isPublished'] ?? true),
            ]);
        }

        return response()->json($saved->toFrontendArray());
    }

    public function updateModuleCurriculumPlan(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'moduleId' => ['required', 'string', 'min:1'],
            'curriculumPlanJson' => ['required', 'array'],
        ]);

        $existing = Module::find($data['moduleId']);
        if (! $existing) {
            abort(404, 'Modul kurikulum tidak ditemukan.');
        }

        $isSuperAdmin = $session['role'] === 'super_admin';
        if (! $isSuperAdmin) {
            $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);
            if (! $sub['isPro']) {
                abort(403, 'Penyuntingan Modul Ajar hanya dapat dilakukan oleh Super-Admin.');
            }
            if ($existing->owner_account_id !== $session['accountId']) {
                abort(403, 'Hanya Super-Admin yang dapat menyunting Modul Kurikulum Resmi.');
            }
        }

        $existing->update(['curriculum_plan_json' => $data['curriculumPlanJson']]);

        return response()->json($existing->fresh()->toFrontendArray());
    }

    public function upsertLevel(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['nullable', 'string'],
            'moduleId' => ['required', 'string', 'min:1'],
            'phase' => ['required', 'in:A,B,C'],
            'orderIndex' => ['required', 'integer', 'min:1', 'max:99'],
            'title' => ['required', 'string', 'min:3'],
            'type' => ['required', 'in:lesson,quiz,grid_puzzle'],
            'instruction' => ['required', 'string', 'min:5'],
            'hint' => ['required', 'string', 'min:3'],
            'parSteps' => ['nullable', 'integer', 'min:1', 'max:50'],
            'payloadJson' => ['required', 'array'],
            'objectiveIds' => ['nullable', 'array', 'max:10'],
            'objectiveIds.*' => ['string', 'min:1', 'max:40'],
            'assessmentRole' => ['nullable', 'in:diagnostic,formative,summative'],
            'isPublished' => ['nullable', 'boolean'],
        ]);

        $payloadKind = $data['payloadJson']['kind'] ?? null;
        if ($payloadKind !== $data['type']) {
            abort(422, "Jenis payload ({$payloadKind}) harus sama dengan tipe level ({$data['type']}).");
        }

        if ($payloadKind === 'grid_puzzle') {
            $bfsCheck = $this->puzzleEngine->verifyPuzzleSolvableBfs($data['payloadJson']);
            if (! $bfsCheck['solvable']) {
                abort(422, $bfsCheck['reason'] ?? 'Peta misi robot tidak memiliki jalur menuju tujuan.');
            }
        }

        $isSuperAdmin = $session['role'] === 'super_admin';
        $targetModule = Module::find($data['moduleId']);
        if (! $targetModule) {
            abort(404, 'Modul tujuan tidak ditemukan.');
        }

        $existingId = isset($data['id']) && trim($data['id']) !== '' ? trim($data['id']) : null;
        if (! $isSuperAdmin) {
            $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);
            if (! $sub['isPro']) {
                abort(403, 'Pembuatan soal hanya dapat dilakukan oleh Super-Admin.');
            }
            if ($targetModule->owner_account_id !== $session['accountId']) {
                abort(403, 'Buat Modul Kustom milik kelasmu terlebih dahulu sebelum menambahkan soal (Kurikulum Global bersifat baca-saja).');
            }
            if ($existingId !== null) {
                $existingLvl = Level::find($existingId);
                if ($existingLvl && $existingLvl->owner_account_id !== $session['accountId']) {
                    abort(403, 'Tidak dapat mengubah soal Kurikulum Global.');
                }
            }
        }

        $id = $existingId ?? 'lvl-'.substr((string) Str::uuid(), 0, 8);
        $ownerAccountId = $isSuperAdmin ? $targetModule->owner_account_id : $session['accountId'];

        $attrs = [
            'module_id' => $data['moduleId'],
            'phase' => $data['phase'],
            'order_index' => (int) $data['orderIndex'],
            'title' => trim($data['title']),
            'type' => $data['type'],
            'instruction' => trim($data['instruction']),
            'hint' => trim($data['hint']),
            'par_steps' => $data['parSteps'] ?? null,
            'payload_json' => $data['payloadJson'],
            'objective_ids' => array_values($data['objectiveIds'] ?? []),
            'assessment_role' => $data['assessmentRole'] ?? 'formative',
            'is_published' => (bool) ($data['isPublished'] ?? true),
        ];

        $existing = Level::find($id);
        if ($existing) {
            $existing->update($attrs);
            $saved = $existing->fresh();
        } else {
            $saved = Level::create(array_merge(['id' => $id, 'owner_account_id' => $ownerAccountId], $attrs));
        }

        return response()->json($saved->toFrontendArray());
    }

    public function toggleLevelPublish(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['required', 'string', 'min:1'],
            'isPublished' => ['required', 'boolean'],
        ]);

        $existing = Level::find($data['id']);
        if (! $existing || ($session['role'] !== 'super_admin' && $existing->owner_account_id !== $session['accountId'])) {
            abort(403, 'Tidak berwenang mengubah status publikasi soal ini.');
        }

        $existing->update(['is_published' => (bool) $data['isPublished']]);

        return response()->json($existing->fresh()->toFrontendArray());
    }

    public function deleteLevel(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['required', 'string', 'min:1'],
        ]);

        $existing = Level::find($data['id']);
        if (! $existing || ($session['role'] !== 'super_admin' && $existing->owner_account_id !== $session['accountId'])) {
            abort(403, 'Tidak dapat menghapus soal Kurikulum Global.');
        }

        $existing->delete();

        return response()->json(['ok' => true]);
    }

    public function deleteStudents(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['string', 'min:1'],
            'deleteExamHistory' => ['nullable', 'boolean'],
        ]);

        $allowedIds = $data['ids'];
        if ($session['role'] !== 'super_admin') {
            $ownedCodes = SchoolClass::where('teacher_account_id', $session['accountId'])
                ->pluck('class_code')
                ->all();
            if (count($ownedCodes) === 0) {
                return response()->json(['ok' => true, 'deletedCount' => 0, 'deletedTokens' => []]);
            }
            $allowedIds = Student::whereIn('id', $data['ids'])
                ->whereIn('class_code', $ownedCodes)
                ->pluck('id')
                ->all();
        }

        if (count($allowedIds) === 0) {
            return response()->json(['ok' => true, 'deletedCount' => 0, 'deletedTokens' => []]);
        }

        if ($data['deleteExamHistory'] ?? true) {
            ExamResult::whereIn('student_id', $allowedIds)->delete();
        }

        $tokens = Student::whereIn('id', $allowedIds)->pluck('token')->all();
        $deletedCount = Student::whereIn('id', $allowedIds)->delete();

        return response()->json([
            'ok' => true,
            'deletedCount' => $deletedCount,
            'deletedTokens' => $tokens,
        ]);
    }
}
