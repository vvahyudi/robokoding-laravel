<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Services\AuthService;
use App\Services\EntitlementService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AccountController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements
    ) {}

    private function normalizeJoinPin(?string $raw): ?string
    {
        if ($raw === null) {
            return null;
        }
        $cleaned = preg_replace('/[^A-Z0-9]/', '', strtoupper(trim($raw))) ?? '';

        return strlen($cleaned) >= 4 ? substr($cleaned, 0, 8) : null;
    }

    public function getCurrentAccount(Request $request): JsonResponse
    {
        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'authenticated' => false,
                'account' => null,
                'subscription' => null,
                'linkedChildren' => [],
                'schoolClasses' => [],
                'totalManagedStudents' => 0,
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();

        $session = $this->auth->getAccountSessionPayload($request);
        if (! $session) {
            return response()->json([
                'dbConfigured' => true,
                'authenticated' => false,
                'account' => null,
                'subscription' => null,
                'linkedChildren' => [],
                'schoolClasses' => [],
                'totalManagedStudents' => 0,
            ]);
        }

        $account = Account::find($session['accountId']);
        if (! $account) {
            return response()->json([
                'dbConfigured' => true,
                'authenticated' => false,
                'account' => null,
                'subscription' => null,
                'linkedChildren' => [],
                'schoolClasses' => [],
                'totalManagedStudents' => 0,
            ]);
        }

        $subscription = $this->entitlements->getAccountSubscriptionSummary($account->id, $account->role);

        $linkedChildren = [];
        if ($account->role !== 'super_admin') {
            $linkedChildren = Student::where('parent_account_id', $account->id)
                ->orderBy('created_at')
                ->get()
                ->map(fn (Student $s) => [
                    'id' => $s->id,
                    'token' => $s->token,
                    'nickname' => $s->nickname,
                    'avatarId' => $s->avatar_id,
                    'grade' => (int) $s->grade,
                    'phase' => $s->phase,
                    'classCode' => $s->class_code,
                ])
                ->values()
                ->all();
        }

        $classSummaries = [];
        $totalManagedStudents = 0;
        if ($account->role === 'super_admin') {
            $ownedClasses = SchoolClass::where('teacher_account_id', $account->id)
                ->orderBy('class_code')
                ->get();
            $codes = $ownedClasses->pluck('class_code')->all();
            $classStudents = count($codes) > 0
                ? Student::whereIn('class_code', $codes)->get(['id', 'class_code'])
                : collect();

            $countByCode = [];
            foreach ($classStudents as $s) {
                if ($s->class_code) {
                    $countByCode[$s->class_code] = ($countByCode[$s->class_code] ?? 0) + 1;
                }
            }

            $classSummaries = $ownedClasses->map(fn (SchoolClass $c) => [
                'id' => $c->id,
                'classCode' => $c->class_code,
                'className' => $c->class_name,
                'allowSelfJoin' => (bool) $c->allow_self_join,
                'joinPin' => $c->join_pin,
                'isActive' => (bool) $c->is_active,
                'studentCount' => $countByCode[$c->class_code] ?? 0,
            ])->values()->all();

            $totalManagedStudents = $classStudents->count();
        }

        return response()->json([
            'dbConfigured' => true,
            'authenticated' => true,
            'account' => $account->toPublicArray(),
            'subscription' => $subscription,
            'linkedChildren' => $linkedChildren,
            'schoolClasses' => $classSummaries,
            'totalManagedStudents' => $totalManagedStudents,
        ]);
    }

    public function registerAccount(Request $request): JsonResponse
    {
        $data = $request->validate([
            'fullName' => ['required', 'string', 'min:2', 'max:60'],
            'email' => ['required', 'email', 'max:100'],
            'password' => ['required', 'string', 'min:6', 'max:100'],
            'whatsapp' => ['nullable', 'string', 'max:25'],
            'claimStudentTokens' => ['nullable', 'array', 'max:10'],
            'claimStudentTokens.*' => ['string', 'min:1'],
        ]);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json(['ok' => false, 'error' => 'DATABASE_URL belum diatur di server.']);
        }

        $this->entitlements->ensureSaasBootstrap();

        $ipKey = $this->auth->sha256ShortHex($this->auth->getClientIp($request));
        $rl = $this->entitlements->checkRateLimitStatus('register', $ipKey);
        if ($rl['blocked']) {
            return response()->json([
                'ok' => false,
                'error' => "Terlalu banyak pendaftaran dari perangkat ini. Coba lagi dalam {$rl['retryAfterMinutes']} menit.",
            ]);
        }

        $email = strtolower(trim($data['email']));
        if (Account::where('email', $email)->exists()) {
            return response()->json([
                'ok' => false,
                'error' => 'Email ini sudah terdaftar. Silakan masuk melalui tab Masuk Akun.',
            ]);
        }

        $this->entitlements->recordRateLimitAttempt('register', $ipKey, 8, 3_600_000, 1_800_000);

        $accountId = 'acct-'.substr((string) Str::uuid(), 0, 12);
        $now = Carbon::now();
        $familyCode = 'KLG'.$this->auth->generateShortCode(8);

        $created = Account::create([
            'id' => $accountId,
            'email' => $email,
            'password_hash' => $this->auth->hashPassword($data['password']),
            'full_name' => trim($data['fullName']),
            'whatsapp' => isset($data['whatsapp']) && trim($data['whatsapp']) !== '' ? trim($data['whatsapp']) : null,
            'organization_name' => null,
            'role' => 'parent',
            'family_code' => $familyCode,
            'created_at' => $now,
            'last_login_at' => $now,
        ]);

        if (! empty($data['claimStudentTokens'])) {
            $claimableIds = Student::whereIn('token', $data['claimStudentTokens'])
                ->whereNull('parent_account_id')
                ->limit(EntitlementService::FREE_TRIAL_PARENT_MAX_STUDENTS)
                ->pluck('id')
                ->all();

            if (count($claimableIds) > 0) {
                Student::whereIn('id', $claimableIds)->update(['parent_account_id' => $created->id]);
            }
        }

        $this->auth->queueAccountSessionCookie($created->id, $created->role);

        return response()->json([
            'ok' => true,
            'account' => $created->toPublicArray(),
        ]);
    }

    public function loginAccount(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:1'],
            'claimStudentTokens' => ['nullable', 'array', 'max:10'],
            'claimStudentTokens.*' => ['string', 'min:1'],
        ]);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json(['ok' => false, 'error' => 'DATABASE_URL belum diatur di server.']);
        }

        $this->entitlements->ensureSaasBootstrap();

        $email = strtolower(trim($data['email']));
        $rlKey = $this->auth->sha256ShortHex($this->auth->getClientIp($request).':'.$email);
        $rl = $this->entitlements->checkRateLimitStatus('login_account', $rlKey);
        if ($rl['blocked']) {
            return response()->json([
                'ok' => false,
                'error' => "Terlalu banyak percobaan login gagal. Coba lagi dalam {$rl['retryAfterMinutes']} menit.",
            ]);
        }

        $found = Account::where('email', $email)->first();
        if (! $found) {
            $this->entitlements->recordRateLimitAttempt('login_account', $rlKey, 5);

            return response()->json(['ok' => false, 'error' => 'Email atau kata sandi belum sesuai.']);
        }

        if (! $this->auth->verifyPassword($data['password'], $found->password_hash)) {
            $res = $this->entitlements->recordRateLimitAttempt('login_account', $rlKey, 5);

            return response()->json([
                'ok' => false,
                'error' => $res['blocked']
                    ? "Terlalu banyak percobaan login gagal. Akun dikunci sementara selama {$res['retryAfterMinutes']} menit."
                    : 'Email atau kata sandi belum sesuai.',
            ]);
        }

        $this->entitlements->clearRateLimit('login_account', $rlKey);
        $found->update(['last_login_at' => Carbon::now()]);

        if ($found->role === 'parent' && ! empty($data['claimStudentTokens'])) {
            $existingCount = Student::where('parent_account_id', $found->id)->count();
            $slotsLeft = max(0, EntitlementService::FREE_TRIAL_PARENT_MAX_STUDENTS - $existingCount);
            if ($slotsLeft > 0) {
                $claimableIds = Student::whereIn('token', $data['claimStudentTokens'])
                    ->whereNull('parent_account_id')
                    ->limit($slotsLeft)
                    ->pluck('id')
                    ->all();
                if (count($claimableIds) > 0) {
                    Student::whereIn('id', $claimableIds)->update(['parent_account_id' => $found->id]);
                }
            }
        }

        $this->auth->queueAccountSessionCookie($found->id, $found->role);

        return response()->json([
            'ok' => true,
            'account' => $found->toPublicArray(),
        ]);
    }

    public function logoutAccount(): JsonResponse
    {
        $this->auth->clearAccountSessionCookie();
        $this->auth->clearTeacherSessionCookie();

        return response()->json(['ok' => true]);
    }

    public function claimLocalStudents(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tokens' => ['required', 'array', 'min:1', 'max:10'],
            'tokens.*' => ['string', 'min:1'],
        ]);

        $session = $this->auth->getAccountSessionPayload($request);
        if (! $session || $session['role'] !== 'parent') {
            return response()->json(['ok' => false, 'error' => 'Silakan masuk sebagai akun Orang Tua terlebih dahulu.']);
        }

        $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], 'parent');
        $existingCount = Student::where('parent_account_id', $session['accountId'])->count();
        $slotsLeft = max(0, $sub['maxStudents'] - $existingCount);

        if ($slotsLeft <= 0) {
            return response()->json([
                'ok' => false,
                'error' => "Kuota maksimal {$sub['maxStudents']} profil anak pada akun ini sudah penuh.",
            ]);
        }

        $toLinkIds = Student::whereIn('token', $data['tokens'])
            ->whereNull('parent_account_id')
            ->limit($slotsLeft)
            ->pluck('id')
            ->all();

        if (count($toLinkIds) > 0) {
            Student::whereIn('id', $toLinkIds)->update(['parent_account_id' => $session['accountId']]);
        }

        return response()->json([
            'ok' => true,
            'linkedCount' => count($toLinkIds),
        ]);
    }

    public function unlinkChildProfile(Request $request): JsonResponse
    {
        $data = $request->validate([
            'studentId' => ['required', 'string', 'min:1'],
        ]);

        $session = $this->auth->getAccountSessionPayload($request);
        if (! $session || $session['role'] !== 'parent') {
            abort(403, 'Akses ditolak.');
        }

        Student::where('id', $data['studentId'])
            ->where('parent_account_id', $session['accountId'])
            ->update(['parent_account_id' => null]);

        return response()->json(['ok' => true]);
    }

    public function redeemFamilyCode(Request $request): JsonResponse
    {
        $data = $request->validate([
            'familyCode' => ['required', 'string', 'min:4', 'max:16'],
        ]);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json(['ok' => false, 'error' => 'DATABASE_URL belum diatur.']);
        }

        $ipKey = $this->auth->sha256ShortHex($this->auth->getClientIp($request));
        $rl = $this->entitlements->checkRateLimitStatus('family_code', $ipKey);
        if ($rl['blocked']) {
            return response()->json([
                'ok' => false,
                'error' => "Terlalu banyak percobaan Kode Keluarga salah. Coba lagi dalam {$rl['retryAfterMinutes']} menit.",
            ]);
        }

        $code = strtoupper(trim($data['familyCode']));
        $parent = Account::where('family_code', $code)->first();
        if (! $parent) {
            $res = $this->entitlements->recordRateLimitAttempt('family_code', $ipKey, 5);

            return response()->json([
                'ok' => false,
                'error' => $res['blocked']
                    ? "Terlalu banyak percobaan salah. Silakan tunggu {$res['retryAfterMinutes']} menit."
                    : 'Kode Keluarga tidak ditemukan. Cek kembali di menu Akun Orang Tua.',
            ]);
        }

        $this->entitlements->clearRateLimit('family_code', $ipKey);

        $children = Student::where('parent_account_id', $parent->id)
            ->orderBy('created_at')
            ->get()
            ->map(fn (Student $s) => [
                'token' => $s->token,
                'nickname' => $s->nickname,
                'avatarId' => $s->avatar_id,
                'grade' => (int) $s->grade,
                'phase' => $s->phase,
                'classCode' => $s->class_code,
            ])
            ->values()
            ->all();

        if (count($children) === 0) {
            return response()->json([
                'ok' => false,
                'error' => 'Akun Keluarga ditemukan, namun belum ada profil anak yang ditautkan. Buat profil anak dulu ya!',
            ]);
        }

        return response()->json([
            'ok' => true,
            'parentName' => $parent->full_name,
            'children' => $children,
        ]);
    }

    public function createSchoolClass(Request $request): JsonResponse
    {
        $session = $this->auth->requireSuperAdminAuth($request);

        $data = $request->validate([
            'classCode' => ['required', 'string', 'min:4', 'max:10', 'regex:/^[A-Za-z0-9]+$/'],
            'className' => ['required', 'string', 'min:3', 'max:60'],
            'allowSelfJoin' => ['nullable', 'boolean'],
            'joinPin' => ['nullable', 'string', 'max:8'],
        ]);

        $this->entitlements->ensureSaasBootstrap();

        $code = strtoupper(trim($data['classCode']));
        if (SchoolClass::where('class_code', $code)->exists()) {
            return response()->json([
                'ok' => false,
                'error' => "Kode Kelas {$code} sudah dipakai. Pilih kombinasi kode unik lain.",
            ]);
        }

        $created = SchoolClass::create([
            'id' => 'cls-'.substr((string) Str::uuid(), 0, 8),
            'class_code' => $code,
            'class_name' => trim($data['className']),
            'teacher_account_id' => $session['accountId'],
            'allow_self_join' => (bool) ($data['allowSelfJoin'] ?? true),
            'join_pin' => $this->normalizeJoinPin($data['joinPin'] ?? null) ?? $this->auth->generateShortCode(4),
            'is_active' => true,
            'created_at' => Carbon::now(),
        ]);

        return response()->json([
            'ok' => true,
            'schoolClass' => $created->toFrontendArray(),
        ]);
    }

    public function toggleSchoolClass(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['required', 'string', 'min:1'],
            'isActive' => ['required', 'boolean'],
        ]);

        $query = SchoolClass::where('id', $data['id']);
        if ($session['role'] !== 'super_admin') {
            $query->where('teacher_account_id', $session['accountId']);
        }
        $query->update(['is_active' => (bool) $data['isActive']]);

        return response()->json(['ok' => true]);
    }

    public function updateSchoolClassJoinPolicy(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'id' => ['required', 'string', 'min:1'],
            'allowSelfJoin' => ['required', 'boolean'],
            'joinPin' => ['nullable', 'string', 'max:8'],
        ]);

        $query = SchoolClass::where('id', $data['id']);
        if ($session['role'] !== 'super_admin') {
            $query->where('teacher_account_id', $session['accountId']);
        }
        $cls = $query->first();
        if ($cls) {
            $cls->update([
                'allow_self_join' => (bool) $data['allowSelfJoin'],
                'join_pin' => $this->normalizeJoinPin($data['joinPin'] ?? null),
            ]);
        }

        return response()->json([
            'ok' => true,
            'schoolClass' => $cls?->fresh()->toFrontendArray(),
        ]);
    }

    private function defaultPdfConfig(): array
    {
        return [
            'showKop' => true,
            'kopAlign' => 'center',
            'kopBorderStyle' => 'double',
            'institutionLine' => 'DINAS PENDIDIKAN / YAYASAN',
            'schoolName' => 'SD NUSANTARA · ROBOKODING',
            'schoolSubtitle' => 'Jl. Pendidikan No. 1 • Telp. (021) 000000 • Email: sekolah@sch.id',
            'logoLeftDataUrl' => null,
            'logoRightDataUrl' => null,
            'documentTitle' => 'DAFTAR NILAI UJIAN PRAKTIK KODING & ROBOTIKA',
            'academicPeriod' => 'Semester Ganjil • Tahun Pelajaran 2026/2027',
            'subjectName' => 'Koding & Berpikir Komputasional (SD Kelas 1–6)',
            'paperSize' => 'a4',
            'orientation' => 'portrait',
            'marginMm' => 14,
            'accentTheme' => 'sky',
            'fontSize' => 'md',
            'showSummaryStrip' => true,
            'columns' => [
                'grade' => true,
                'classCode' => true,
                'levelTitle' => true,
                'progress' => true,
                'duration' => true,
                'teacherNote' => true,
                'examDate' => true,
            ],
            'showSignature' => true,
            'signatureCity' => 'Jakarta',
            'showPrincipalSignature' => true,
            'principalRole' => "Mengetahui,\nKepala Sekolah",
            'principalName' => '',
            'principalNip' => '',
            'teacherRole' => 'Guru Mata Pelajaran',
            'teacherName' => '',
            'teacherNip' => '',
        ];
    }

    public function getPdfReportConfig(Request $request): JsonResponse
    {
        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'ok' => true,
                'config' => $this->defaultPdfConfig(),
                'persistedInDb' => false,
            ]);
        }

        $session = $this->auth->requireTeacherAuth($request);
        $this->entitlements->ensureSaasBootstrap();

        $account = Account::find($session['accountId']);
        $defaults = $this->defaultPdfConfig();

        if ($account && is_array($account->pdf_report_config)) {
            $merged = array_replace_recursive($defaults, $account->pdf_report_config);

            return response()->json([
                'ok' => true,
                'config' => $merged,
                'persistedInDb' => true,
            ]);
        }

        $defaults['schoolName'] = trim((string) ($account?->organization_name ?? '')) ?: $defaults['schoolName'];
        $defaults['teacherName'] = trim((string) ($account?->full_name ?? '')) ?: $defaults['teacherName'];

        return response()->json([
            'ok' => true,
            'config' => $defaults,
            'persistedInDb' => false,
        ]);
    }

    public function savePdfReportConfig(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);
        $config = $request->all();

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json(['ok' => true, 'config' => $config, 'persistedInDb' => false]);
        }

        $this->entitlements->ensureSaasBootstrap();
        Account::where('id', $session['accountId'])->update([
            'pdf_report_config' => $config,
        ]);

        return response()->json([
            'ok' => true,
            'config' => $config,
            'persistedInDb' => true,
        ]);
    }
}
