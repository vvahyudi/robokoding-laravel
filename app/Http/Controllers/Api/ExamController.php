<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExamResult;
use App\Models\Level;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Services\AuthService;
use App\Services\CurriculumPlanService;
use App\Services\EntitlementService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ExamController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements
    ) {}

    public function getExamStationData(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'isPro' => $session['role'] === 'super_admin',
                'ownedClassCodes' => [],
                'students' => [],
                'levels' => [],
                'recentResults' => [],
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();
        $isSuperAdmin = $session['role'] === 'super_admin';
        $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);

        $ownedClassCodes = SchoolClass::where('teacher_account_id', $session['accountId'])
            ->pluck('class_code')
            ->all();

        $scopedStudents = $isSuperAdmin
            ? Student::orderBy('grade')->orderBy('nickname')->get()
            : (count($ownedClassCodes) > 0
                ? Student::whereIn('class_code', $ownedClassCodes)->orderBy('grade')->orderBy('nickname')->get()
                : collect());

        $publishedLevels = Level::query()
            ->where('is_published', true)
            ->when(! $isSuperAdmin, function ($q) use ($session) {
                $q->where(function ($inner) use ($session) {
                    $inner->whereNull('owner_account_id')
                        ->orWhere('owner_account_id', $session['accountId']);
                });
            })
            ->orderBy('phase')
            ->orderBy('order_index')
            ->get();

        $recentExams = $isSuperAdmin
            ? ExamResult::orderByDesc('created_at')->limit(100)->get()
            : ExamResult::query()
                ->where(function ($q) use ($session, $ownedClassCodes) {
                    $q->where('teacher_account_id', $session['accountId']);
                    if (count($ownedClassCodes) > 0) {
                        $q->orWhereIn('class_code', $ownedClassCodes);
                    }
                })
                ->orderByDesc('created_at')
                ->limit(100)
                ->get();

        return response()->json([
            'dbConfigured' => true,
            'isPro' => $sub['isPro'],
            'ownedClassCodes' => $ownedClassCodes,
            'students' => $scopedStudents->map(fn (Student $s) => $s->toFrontendArray())->values()->all(),
            'levels' => $publishedLevels->map(fn (Level $l) => $l->toFrontendArray())->values()->all(),
            'recentResults' => $recentExams->map(fn (ExamResult $r) => $r->toFrontendArray())->values()->all(),
        ]);
    }

    public function saveExamResult(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'studentId' => ['nullable', 'string'],
            'studentName' => ['required', 'string', 'min:2', 'max:40'],
            'avatarId' => ['nullable', 'in:bibo-sky,bibo-amber,bibo-mint,bibo-coral,bibo-violet,bibo-teal'],
            'grade' => ['required', 'integer', 'min:1', 'max:6'],
            'classCode' => ['nullable', 'string', 'max:10'],
            'levelId' => ['required', 'string', 'min:1'],
            'levelTitle' => ['required', 'string', 'min:1'],
            'levelType' => ['required', 'in:lesson,quiz,grid_puzzle'],
            'durationSeconds' => ['required', 'integer', 'min:30', 'max:600'],
            'timeTakenSeconds' => ['required', 'integer', 'min:0', 'max:600'],
            'timedOut' => ['required', 'boolean'],
            'completedGoal' => ['required', 'boolean'],
            'progressPercent' => ['required', 'integer', 'min:0', 'max:100'],
            'score' => ['required', 'integer', 'min:0', 'max:100'],
            'predicate' => ['required', 'in:A,B,C,D'],
            'summaryNote' => ['required', 'string', 'min:1', 'max:500'],
            'teacherNote' => ['nullable', 'string', 'max:300'],
        ]);

        $this->entitlements->ensureSaasBootstrap();
        $isSuperAdmin = $session['role'] === 'super_admin';
        $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);

        $ownedCodes = SchoolClass::where('teacher_account_id', $session['accountId'])
            ->pluck('class_code')
            ->all();

        if (! $isSuperAdmin && ! $sub['isPro']) {
            $existingCount = ExamResult::where('teacher_account_id', $session['accountId'])->count();
            if ($existingCount >= EntitlementService::FREE_TRIAL_TEACHER_MAX_STUDENTS) {
                abort(403, 'Batas uji coba gratis Stasiun Ujian ('.EntitlementService::FREE_TRIAL_TEACHER_MAX_STUDENTS.' siswa) sudah tercapai. Hubungi Admin RoboKoding untuk mengaktifkan kuota ujian penuh.');
            }
        }

        $phase = CurriculumPlanService::gradeToPhase((int) $data['grade']);
        $rawClass = isset($data['classCode']) ? strtoupper(trim($data['classCode'])) : '';
        $normalizedClass = $rawClass !== '' ? $rawClass : null;

        if (! $isSuperAdmin) {
            if ($normalizedClass !== null && ! in_array($normalizedClass, $ownedCodes, true)) {
                $normalizedClass = $ownedCodes[0] ?? null;
            } elseif ($normalizedClass === null && isset($ownedCodes[0])) {
                $normalizedClass = $ownedCodes[0];
            }
        }

        $now = Carbon::now();
        $resolvedStudentId = $data['studentId'] ?? null;
        if (! $resolvedStudentId) {
            $newId = (string) Str::uuid();
            Student::create([
                'id' => $newId,
                'token' => $this->auth->generateSecureToken(),
                'nickname' => trim($data['studentName']),
                'avatar_id' => $data['avatarId'] ?? 'bibo-sky',
                'grade' => (int) $data['grade'],
                'phase' => $phase,
                'class_code' => $normalizedClass,
                'created_at' => $now,
                'last_active_at' => $now,
            ]);
            $resolvedStudentId = $newId;
        }

        $inserted = ExamResult::create([
            'id' => (string) Str::uuid(),
            'student_id' => $resolvedStudentId,
            'student_name' => trim($data['studentName']),
            'grade' => (int) $data['grade'],
            'phase' => $phase,
            'class_code' => $normalizedClass,
            'teacher_account_id' => $session['accountId'],
            'level_id' => $data['levelId'],
            'level_title' => $data['levelTitle'],
            'level_type' => $data['levelType'],
            'duration_seconds' => (int) $data['durationSeconds'],
            'time_taken_seconds' => (int) $data['timeTakenSeconds'],
            'timed_out' => (bool) $data['timedOut'],
            'completed_goal' => (bool) $data['completedGoal'],
            'progress_percent' => (int) $data['progressPercent'],
            'score' => (int) $data['score'],
            'predicate' => $data['predicate'],
            'summary_note' => $data['summaryNote'],
            'teacher_note' => isset($data['teacherNote']) && trim($data['teacherNote']) !== '' ? trim($data['teacherNote']) : null,
            'created_at' => $now,
        ]);

        return response()->json($inserted->toFrontendArray());
    }

    public function updateExamTeacherNote(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['required', 'string', 'min:1'],
            'teacherNote' => ['nullable', 'string', 'max:300'],
        ]);

        $query = ExamResult::where('id', $data['id']);
        if ($session['role'] !== 'super_admin') {
            $query->where('teacher_account_id', $session['accountId']);
        }

        $row = $query->first();
        if (! $row) {
            abort(404, 'Data nilai ujian tidak ditemukan.');
        }

        $note = trim((string) ($data['teacherNote'] ?? ''));
        $row->update(['teacher_note' => $note !== '' ? $note : null]);

        return response()->json($row->fresh()->toFrontendArray());
    }

    public function deleteExamResult(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['required', 'string', 'min:1'],
        ]);

        $query = ExamResult::where('id', $data['id']);
        if ($session['role'] !== 'super_admin') {
            $query->where('teacher_account_id', $session['accountId']);
        }
        $query->delete();

        return response()->json(['ok' => true]);
    }
}
