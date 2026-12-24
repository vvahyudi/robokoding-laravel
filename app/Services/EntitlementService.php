<?php

namespace App\Services;

use App\Models\Account;
use App\Models\ExamResult;
use App\Models\Level;
use App\Models\Module;
use App\Models\RateLimit;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Subscription;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class EntitlementService
{
    public const FREE_TRIAL_TEACHER_MAX_STUDENTS = 5;

    public const FREE_TRIAL_PARENT_MAX_STUDENTS = 3;

    public const SINGLE_STUDENT_PLAN_ID = 'plan-murid-pro';

    public const LEGACY_SUBSCRIPTION_PLAN_IDS = [
        'plan-keluarga-bulanan',
        'plan-keluarga-tahunan',
        'plan-sekolah-bulanan',
        'plan-sekolah-semester',
    ];

    public const DAILY_AI_LIMITS = [
        'freeTts' => 45,
        'proTts' => 250,
        'proStudentChat' => 30,
        'proTeacherGenerator' => 25,
    ];

    private static float $lastBootstrapCheckAt = 0.0;

    public function __construct(private readonly AuthService $auth) {}

    public function getJakartaDateString(?Carbon $date = null): string
    {
        return ($date ?? Carbon::now('Asia/Jakarta'))->setTimezone('Asia/Jakarta')->format('Y-m-d');
    }

    /**
     * @return array{blocked: bool, retryAfterMinutes: int}
     */
    public function checkRateLimitStatus(string $bucket, string $subject): array
    {
        $id = "{$bucket}:{$subject}";
        $row = RateLimit::find($id);
        $now = Carbon::now();

        if ($row && $row->locked_until && $row->locked_until->isFuture()) {
            $retryAfterMinutes = max(1, (int) ceil($now->diffInSeconds($row->locked_until) / 60));

            return ['blocked' => true, 'retryAfterMinutes' => $retryAfterMinutes];
        }

        return ['blocked' => false, 'retryAfterMinutes' => 0];
    }

    /**
     * @return array{blocked: bool, retryAfterMinutes: int}
     */
    public function recordRateLimitAttempt(
        string $bucket,
        string $subject,
        int $maxAttempts = 5,
        int $windowMs = 900_000,
        int $lockoutMs = 900_000
    ): array {
        $id = "{$bucket}:{$subject}";
        $now = Carbon::now();
        $existing = RateLimit::find($id);

        $withinWindow = $existing && $existing->window_start
            && ($now->getTimestampMs() - $existing->window_start->getTimestampMs()) < $windowMs;

        $nextCount = $withinWindow ? ($existing->count + 1) : 1;
        $windowStart = $withinWindow ? $existing->window_start : $now;
        $lockedUntil = $nextCount >= $maxAttempts
            ? $now->copy()->addMilliseconds($lockoutMs)
            : null;

        RateLimit::updateOrCreate(
            ['id' => $id],
            [
                'count' => $nextCount,
                'window_start' => $windowStart,
                'locked_until' => $lockedUntil,
                'updated_at' => $now,
            ]
        );

        return [
            'blocked' => $lockedUntil !== null,
            'retryAfterMinutes' => $lockedUntil !== null ? (int) ceil($lockoutMs / 60_000) : 0,
        ];
    }

    public function clearRateLimit(string $bucket, string $subject): void
    {
        RateLimit::where('id', "{$bucket}:{$subject}")->delete();
    }

    /**
     * Idempotent, non-destructive SaaS bootstrapper (safe on live Neon DB).
     */
    public function ensureSaasBootstrap(bool $force = false): void
    {
        $nowSec = microtime(true);
        if (! $force && ($nowSec - self::$lastBootstrapCheckAt) < 60.0) {
            return;
        }

        $adminEmail = strtolower(trim((string) config('robokoding.admin_email', 'admin@robokoding.id'))) ?: 'admin@robokoding.id';
        $initialAdminPassword = trim((string) (config('robokoding.admin_password') ?: config('robokoding.teacher_passcode') ?: 'guru1234'));

        $existingAdmin = DB::table('accounts')->where('id', AuthService::SUPER_ADMIN_ACCOUNT_ID)->exists();
        if (! $existingAdmin) {
            DB::table('accounts')->insertOrIgnore([
                'id' => AuthService::SUPER_ADMIN_ACCOUNT_ID,
                'email' => $adminEmail,
                'password_hash' => $this->auth->hashPassword($initialAdminPassword),
                'full_name' => 'Super Admin RoboKoding',
                'organization_name' => 'RoboKoding Pusat',
                'role' => 'super_admin',
                'family_code' => 'RK'.$this->auth->generateShortCode(8),
                'created_at' => Carbon::now(),
                'last_login_at' => Carbon::now(),
            ]);
        }

        $existingSinglePlan = DB::table('subscription_plans')
            ->where('id', self::SINGLE_STUDENT_PLAN_ID)
            ->exists();

        if (! $existingSinglePlan) {
            $plansPath = database_path('seeders/data/subscription_plans.json');
            if (is_file($plansPath)) {
                $plans = json_decode((string) file_get_contents($plansPath), true) ?: [];
                foreach ($plans as $plan) {
                    DB::table('subscription_plans')->insertOrIgnore([
                        'id' => $plan['id'],
                        'code' => $plan['code'],
                        'target_role' => $plan['targetRole'] ?? 'parent',
                        'name' => $plan['name'],
                        'description' => $plan['description'],
                        'price_idr' => $plan['priceIdr'],
                        'duration_days' => $plan['durationDays'],
                        'max_students' => $plan['maxStudents'] ?? 1,
                        'features_json' => json_encode($plan['featuresJson'] ?? [], JSON_UNESCAPED_UNICODE),
                        'badge_label' => $plan['badgeLabel'] ?? null,
                        'order_index' => $plan['orderIndex'] ?? 1,
                        'is_active' => $plan['isActive'] ?? true,
                    ]);
                }
            }

            // Non-destructively deactivate legacy multi-tier/school plans while keeping historical order FKs intact
            DB::table('subscription_plans')
                ->whereIn('id', self::LEGACY_SUBSCRIPTION_PLAN_IDS)
                ->update(['is_active' => false]);
        }

        DB::table('payment_settings')->insertOrIgnore([
            'id' => 'default',
            'merchant_name' => 'RoboKoding Indonesia (ShopeePay / QRIS)',
            'qris_instructions' => 'Scan kode QRIS di atas melalui aplikasi ShopeePay, GoPay, OVO, DANA, atau Mobile Banking. Pastikan transfer TEPAT hingga 3 digit kode unik terakhir agar mudah diverifikasi.',
            'active_provider' => 'shopeepay_manual',
            'updated_at' => Carbon::now(),
        ]);

        // Link orphan class codes safely to Super-Admin with allow_self_join=false
        $existingCodes = DB::table('school_classes')->pluck('class_code')->map(fn ($c) => strtoupper(trim((string) $c)))->all();
        $registeredSet = array_flip($existingCodes);

        $studentCodes = DB::table('students')->whereNotNull('class_code')->distinct()->pluck('class_code')->all();
        $examCodes = DB::table('exam_results')->whereNotNull('class_code')->distinct()->pluck('class_code')->all();

        $orphanCodes = [];
        foreach (array_merge($studentCodes, $examCodes) as $rawCode) {
            $code = strtoupper(trim((string) $rawCode));
            if ($code !== '' && ! isset($registeredSet[$code])) {
                $orphanCodes[$code] = true;
            }
        }

        foreach (array_keys($orphanCodes) as $code) {
            $slug = preg_replace('/[^a-z0-9]/', '', strtolower($code));
            DB::table('school_classes')->insertOrIgnore([
                'id' => 'cls-'.$slug.'-'.strtolower($this->auth->generateShortCode(4)),
                'class_code' => $code,
                'class_name' => "Kelas {$code}",
                'teacher_account_id' => AuthService::SUPER_ADMIN_ACCOUNT_ID,
                'allow_self_join' => false,
                'join_pin' => null,
                'is_active' => true,
                'created_at' => Carbon::now(),
            ]);
        }

        DB::table('exam_results')
            ->whereNull('teacher_account_id')
            ->update(['teacher_account_id' => AuthService::SUPER_ADMIN_ACCOUNT_ID]);

        // Non-destructive backfill for 5-pillar curriculum plans when NULL
        $plansJsonPath = database_path('seeders/data/curriculum_plans.json');
        if (is_file($plansJsonPath)) {
            $unpopulatedModules = DB::table('modules')->whereNull('curriculum_plan_json')->pluck('id')->all();
            if (count($unpopulatedModules) > 0) {
                $seedPlans = json_decode((string) file_get_contents($plansJsonPath), true) ?: [];
                foreach ($unpopulatedModules as $modId) {
                    if (isset($seedPlans[$modId])) {
                        DB::table('modules')
                            ->where('id', $modId)
                            ->whereNull('curriculum_plan_json')
                            ->update(['curriculum_plan_json' => json_encode($seedPlans[$modId], JSON_UNESCAPED_UNICODE)]);
                    }
                }
            }
        }

        $alignPath = database_path('seeders/data/level_alignment.json');
        if (is_file($alignPath)) {
            $driver = DB::getDriverName();
            $unmappedLevels = $driver === 'pgsql'
                ? DB::table('levels')->whereRaw('jsonb_array_length(objective_ids) = 0')->pluck('id')->all()
                : DB::table('levels')->where('objective_ids', '[]')->pluck('id')->all();

            if (count($unmappedLevels) > 0) {
                $seedAlign = json_decode((string) file_get_contents($alignPath), true) ?: [];
                foreach ($unmappedLevels as $lvlId) {
                    if (isset($seedAlign[$lvlId])) {
                        DB::table('levels')
                            ->where('id', $lvlId)
                            ->update([
                                'objective_ids' => json_encode($seedAlign[$lvlId]['objectiveIds'] ?? [], JSON_UNESCAPED_UNICODE),
                                'assessment_role' => $seedAlign[$lvlId]['assessmentRole'] ?? 'formative',
                            ]);
                    }
                }
            }
        }

        self::$lastBootstrapCheckAt = $nowSec;
    }

    public static function resetBootstrapCache(): void
    {
        self::$lastBootstrapCheckAt = 0.0;
    }

    /**
     * @return array{isPro: bool, planId: string|null, planName: string, maxStudents: int, expiresAt: string|null, daysLeft: int|null}
     */
    public function getAccountSubscriptionSummary(string $accountId, string $role): array
    {
        if ($role === 'super_admin') {
            return [
                'isPro' => true,
                'planId' => 'lifetime-super-admin',
                'planName' => 'Super Admin (Akses Penuh Selamanya)',
                'maxStudents' => 999_999,
                'expiresAt' => null,
                'daysLeft' => null,
            ];
        }

        $now = Carbon::now();
        $activeSub = Subscription::query()
            ->leftJoin('subscription_plans', 'subscriptions.plan_id', '=', 'subscription_plans.id')
            ->where('subscriptions.account_id', $accountId)
            ->where('subscriptions.status', 'active')
            ->where('subscriptions.current_period_end', '>', $now)
            ->orderByDesc('subscriptions.current_period_end')
            ->select([
                'subscriptions.id',
                'subscriptions.plan_id',
                'subscriptions.max_students',
                'subscriptions.current_period_end',
                'subscription_plans.name as plan_name',
            ])
            ->first();

        if ($activeSub) {
            $end = Carbon::parse($activeSub->current_period_end);
            $daysLeft = max(1, (int) ceil($now->diffInSeconds($end) / 86400));

            return [
                'isPro' => true,
                'planId' => $activeSub->plan_id,
                'planName' => $activeSub->plan_name ?? 'Langganan Pro Aktif',
                'maxStudents' => (int) $activeSub->max_students,
                'expiresAt' => $end->toISOString(),
                'daysLeft' => $daysLeft,
            ];
        }

        return [
            'isPro' => false,
            'planId' => null,
            'planName' => 'Coba Gratis (1 Modul Pembuka)',
            'maxStudents' => self::FREE_TRIAL_PARENT_MAX_STUDENTS,
            'expiresAt' => null,
            'daysLeft' => null,
        ];
    }

    /**
     * @return array{isPro: bool, source: string, label: string, expiresAt: string|null, schoolClassName: string|null, teacherAccountId: string|null}
     */
    public function resolveStudentEntitlement(?Student $student, ?Account $viewerAccount): array
    {
        if ($viewerAccount && $viewerAccount->role === 'super_admin') {
            return [
                'isPro' => true,
                'source' => 'super_admin',
                'label' => 'Super Admin Pro',
                'expiresAt' => null,
                'schoolClassName' => null,
                'teacherAccountId' => $viewerAccount->id,
            ];
        }

        $parentIdToCheck = $student?->parent_account_id
            ?? ($viewerAccount && $viewerAccount->role === 'parent' ? $viewerAccount->id : null);

        if ($parentIdToCheck) {
            $parentSub = $this->getAccountSubscriptionSummary($parentIdToCheck, 'parent');
            if ($parentSub['isPro']) {
                return [
                    'isPro' => true,
                    'source' => 'parent',
                    'label' => 'Murid Pro',
                    'expiresAt' => $parentSub['expiresAt'],
                    'schoolClassName' => null,
                    'teacherAccountId' => null,
                ];
            }
        }

        $matchedClass = null;
        $normalizedCode = $student?->class_code ? strtoupper(trim($student->class_code)) : null;
        if ($normalizedCode) {
            $cls = SchoolClass::where('class_code', $normalizedCode)
                ->where('is_active', true)
                ->first();

            if ($cls) {
                $matchedClass = $cls;
                $teacher = Account::select(['id', 'role'])->find($cls->teacher_account_id);
                if ($teacher && $teacher->role === 'super_admin') {
                    return [
                        'isPro' => true,
                        'source' => 'school',
                        'label' => "Kelas SD ({$cls->class_code})",
                        'expiresAt' => null,
                        'schoolClassName' => $cls->class_name,
                        'teacherAccountId' => $teacher->id,
                    ];
                }
            }
        }

        return [
            'isPro' => false,
            'source' => 'free',
            'label' => $matchedClass ? "Kelas ({$matchedClass->class_code})" : 'Coba Gratis',
            'expiresAt' => null,
            'schoolClassName' => $matchedClass?->class_name,
            'teacherAccountId' => $matchedClass?->teacher_account_id,
        ];
    }

    public function isModuleUnlockedForViewer(Module $mod, int $viewerGrade, array $entitlement): bool
    {
        if (! empty($entitlement['isPro'])) {
            return true;
        }
        if ($mod->owner_account_id !== null) {
            return false;
        }
        if ($mod->access_tier !== 'free') {
            return false;
        }

        $grades = is_array($mod->free_for_grades) ? array_map('intval', $mod->free_for_grades) : [];
        if (count($grades) === 0) {
            return true;
        }

        return in_array($viewerGrade, $grades, true);
    }

    /**
     * Atomic daily AI/TTS quota consumption safe across PostgreSQL & SQLite.
     *
     * @param  'tts_count'|'chat_count'|'generator_count'  $column
     * @return array{allowed: bool, used: int, limit: int, remaining: int}
     */
    public function checkAndConsumeAiQuota(string $subjectKey, string $column, int $dailyLimit): array
    {
        $usageDate = $this->getJakartaDateString();
        $now = Carbon::now();

        DB::table('ai_usage_daily')->insertOrIgnore([
            'id' => (string) Str::uuid(),
            'subject_key' => $subjectKey,
            'usage_date' => $usageDate,
            'tts_count' => 0,
            'chat_count' => 0,
            'generator_count' => 0,
            'updated_at' => $now,
        ]);

        $affected = DB::table('ai_usage_daily')
            ->where('subject_key', $subjectKey)
            ->where('usage_date', $usageDate)
            ->where($column, '<', $dailyLimit)
            ->update([
                $column => DB::raw("{$column} + 1"),
                'updated_at' => $now,
            ]);

        if ($affected === 0) {
            return [
                'allowed' => false,
                'used' => $dailyLimit,
                'limit' => $dailyLimit,
                'remaining' => 0,
            ];
        }

        $used = (int) DB::table('ai_usage_daily')
            ->where('subject_key', $subjectKey)
            ->where('usage_date', $usageDate)
            ->value($column);

        return [
            'allowed' => true,
            'used' => $used,
            'limit' => $dailyLimit,
            'remaining' => max(0, $dailyLimit - $used),
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $progressRows
     * @param  array<int, array{id: string, phase: string}>  $allLevels
     * @return array<int, array{id: string, title: string, description: string, icon: string, earned: bool}>
     */
    public function computeBadges(array $progressRows, array $allLevels): array
    {
        $completedIds = [];
        $totalStars = 0;
        $perfectCount = 0;

        foreach ($progressRows as $p) {
            if (! empty($p['completed'])) {
                $completedIds[$p['levelId']] = true;
            }
            $stars = (int) ($p['stars'] ?? 0);
            $totalStars += $stars;
            if ($stars >= 3) {
                $perfectCount += 1;
            }
        }

        $phaseCheck = function (string $phase) use ($allLevels, $completedIds): bool {
            $phaseLevels = array_filter($allLevels, fn ($l) => $l['phase'] === $phase);
            if (count($phaseLevels) === 0) {
                return false;
            }
            foreach ($phaseLevels as $lvl) {
                if (! isset($completedIds[$lvl['id']])) {
                    return false;
                }
            }

            return true;
        };

        return [
            [
                'id' => 'first-step',
                'title' => 'Langkah Pertama',
                'description' => 'Selesaikan misi pertamamu bersama Bibo',
                'icon' => '🚀',
                'earned' => count($completedIds) >= 1,
            ],
            [
                'id' => 'star-collector',
                'title' => 'Pemburu Bintang',
                'description' => 'Kumpulkan minimal 9 bintang',
                'icon' => '⭐',
                'earned' => $totalStars >= 9,
            ],
            [
                'id' => 'perfectionist',
                'title' => 'Insinyur Teliti',
                'description' => 'Raih 3 bintang penuh di 3 level berbeda',
                'icon' => '🏆',
                'earned' => $perfectCount >= 3,
            ],
            [
                'id' => 'phase-a-hero',
                'title' => 'Juara Fase A',
                'description' => 'Tamatkan seluruh misi Fase A',
                'icon' => '🧭',
                'earned' => $phaseCheck('A'),
            ],
            [
                'id' => 'phase-b-hero',
                'title' => 'Detektif Loop Fase B',
                'description' => 'Tamatkan seluruh misi Fase B',
                'icon' => '🔍',
                'earned' => $phaseCheck('B'),
            ],
            [
                'id' => 'phase-c-hero',
                'title' => 'Master Logika Fase C',
                'description' => 'Tamatkan seluruh misi Fase C',
                'icon' => '🤖',
                'earned' => $phaseCheck('C'),
            ],
        ];
    }
}
