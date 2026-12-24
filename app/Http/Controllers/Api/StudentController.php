<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Services\AuthService;
use App\Services\CurriculumPlanService;
use App\Services\EntitlementService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class StudentController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements
    ) {}

    public function systemStatus(): JsonResponse
    {
        return response()->json([
            'dbConfigured' => $this->auth->isDatabaseConfigured(),
            'teacherPasscodeConfigured' => $this->auth->getTeacherPasscodeConfig() !== null,
        ]);
    }

    public function createStudent(Request $request): JsonResponse
    {
        $data = $request->validate([
            'nickname' => ['required', 'string', 'min:2', 'max:50'],
            'avatarId' => ['required', 'in:bibo-sky,bibo-amber,bibo-mint,bibo-coral,bibo-violet,bibo-teal'],
            'grade' => ['required', 'integer', 'min:1', 'max:6'],
            'classCode' => ['nullable', 'string', 'max:10'],
            'joinPin' => ['nullable', 'string', 'max:8'],
        ]);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'ok' => false,
                'dbConfigured' => false,
                'error' => 'DATABASE_URL belum diatur. Hubungkan database Neon terlebih dahulu.',
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();

        $rawClass = isset($data['classCode']) ? strtoupper(trim($data['classCode'])) : '';
        $classCode = $rawClass !== '' ? $rawClass : null;
        $seatGuardContext = null;

        if ($classCode !== null) {
            $cls = SchoolClass::where('class_code', $classCode)->first();
            if (! $cls || ! $cls->is_active) {
                return response()->json([
                    'ok' => false,
                    'dbConfigured' => true,
                    'error' => "Kode Kelas \"{$classCode}\" tidak ditemukan atau sedang tidak aktif. Kosongkan kolom Kode Kelas jika belajar mandiri di rumah.",
                ]);
            }

            if (! $cls->allow_self_join) {
                return response()->json([
                    'ok' => false,
                    'dbConfigured' => true,
                    'error' => "Pendaftaran mandiri untuk Kelas \"{$classCode}\" sedang ditutup oleh admin kelas. Kosongkan Kode Kelas jika belajar mandiri.",
                ]);
            }

            if ($cls->join_pin) {
                $providedPin = strtoupper(trim((string) ($data['joinPin'] ?? '')));
                if ($providedPin !== strtoupper(trim($cls->join_pin))) {
                    return response()->json([
                        'ok' => false,
                        'dbConfigured' => true,
                        'error' => "Kelas \"{$classCode}\" dilindungi PIN Gabung Kelas. Minta PIN kelas kepada pengelola kelas lalu coba lagi.",
                    ]);
                }
            }

            $teacher = Account::find($cls->teacher_account_id);
            if ($teacher && $teacher->role !== 'super_admin') {
                $teacherSub = $this->entitlements->getAccountSubscriptionSummary($teacher->id, $teacher->role);
                $ownedCodes = SchoolClass::where('teacher_account_id', $teacher->id)->pluck('class_code')->all();
                $currentSeats = count($ownedCodes) > 0
                    ? Student::whereIn('class_code', $ownedCodes)->count()
                    : 0;

                if ($currentSeats >= $teacherSub['maxStudents']) {
                    return response()->json([
                        'ok' => false,
                        'dbConfigured' => true,
                        'error' => "Kuota siswa untuk Kelas {$classCode} sudah penuh ({$teacherSub['maxStudents']} siswa). Hubungi Admin RoboKoding untuk menambah kuota kelas.",
                    ]);
                }

                $seatGuardContext = [
                    'ownedCodes' => $ownedCodes,
                    'maxStudents' => $teacherSub['maxStudents'],
                ];
            }
        }

        $parentAccountId = null;
        $session = $this->auth->getAccountSessionPayload($request);
        if ($session && $session['role'] === 'parent') {
            $existingKids = Student::where('parent_account_id', $session['accountId'])->count();
            if ($existingKids < EntitlementService::FREE_TRIAL_PARENT_MAX_STUDENTS) {
                $parentAccountId = $session['accountId'];
            }
        }

        $now = Carbon::now();
        $created = Student::create([
            'id' => (string) Str::uuid(),
            'token' => $this->auth->generateSecureToken(),
            'nickname' => trim($data['nickname']),
            'avatar_id' => $data['avatarId'],
            'grade' => (int) $data['grade'],
            'phase' => CurriculumPlanService::gradeToPhase((int) $data['grade']),
            'class_code' => $classCode,
            'parent_account_id' => $parentAccountId,
            'created_at' => $now,
            'last_active_at' => $now,
        ]);

        if ($seatGuardContext !== null && count($seatGuardContext['ownedCodes']) > 0) {
            $afterSeats = Student::whereIn('class_code', $seatGuardContext['ownedCodes'])->count();
            if ($afterSeats > $seatGuardContext['maxStudents']) {
                $created->delete();

                return response()->json([
                    'ok' => false,
                    'dbConfigured' => true,
                    'error' => "Kuota siswa untuk Kelas {$classCode} baru saja penuh ({$seatGuardContext['maxStudents']} siswa).",
                ]);
            }
        }

        return response()->json([
            'ok' => true,
            'dbConfigured' => true,
            'student' => $created->toFrontendArray(),
        ]);
    }

    public function getStudentByToken(Request $request): JsonResponse
    {
        $token = trim((string) $request->query('token', ''));
        if ($token === '') {
            return response()->json(['dbConfigured' => $this->auth->isDatabaseConfigured(), 'student' => null]);
        }

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json(['dbConfigured' => false, 'student' => null]);
        }

        $found = Student::where('token', $token)->first();
        if (! $found) {
            return response()->json(['dbConfigured' => true, 'student' => null]);
        }

        $found->update(['last_active_at' => Carbon::now()]);

        return response()->json([
            'dbConfigured' => true,
            'student' => $found->toFrontendArray(),
        ]);
    }

    public function verifyStudentTokens(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tokens' => ['required', 'array', 'max:20'],
            'tokens.*' => ['string', 'min:1'],
        ]);

        if (! $this->auth->isDatabaseConfigured() || count($data['tokens']) === 0) {
            return response()->json([
                'dbConfigured' => $this->auth->isDatabaseConfigured(),
                'validStudents' => [],
            ]);
        }

        $rows = Student::whereIn('token', $data['tokens'])->get();

        return response()->json([
            'dbConfigured' => true,
            'validStudents' => $rows->map(fn (Student $s) => [
                'token' => $s->token,
                'nickname' => $s->nickname,
                'avatarId' => $s->avatar_id,
                'grade' => (int) $s->grade,
                'phase' => $s->phase,
                'classCode' => $s->class_code,
            ])->values()->all(),
        ]);
    }

    public function updateStudentGrade(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string', 'min:1'],
            'grade' => ['required', 'integer', 'min:1', 'max:6'],
        ]);

        if (! $this->auth->isDatabaseConfigured()) {
            abort(503, 'DATABASE_URL belum diatur.');
        }

        $student = Student::where('token', $data['token'])->first();
        if (! $student) {
            abort(404, 'Profil siswa tidak ditemukan.');
        }

        $student->update([
            'grade' => (int) $data['grade'],
            'phase' => CurriculumPlanService::gradeToPhase((int) $data['grade']),
            'last_active_at' => Carbon::now(),
        ]);

        return response()->json($student->fresh()->toFrontendArray());
    }
}
