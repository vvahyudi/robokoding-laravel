<?php

namespace Tests\Feature;

use App\Services\AuthService;
use App\Services\EntitlementService;
use Database\Seeders\RoboKodingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class RoboKodingApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withCredentials();
        EntitlementService::resetBootstrapCache();
        config()->set('robokoding.teacher_passcode', 'guru1234');
        config()->set('robokoding.session_secret', 'test-session-secret-0123456789abcdef');
        $this->seed(RoboKodingSeeder::class);
    }

    public function test_all_pages_render_with_security_headers_and_guru_redirects_307(): void
    {
        foreach (['/', '/petualangan', '/ujian', '/murid', '/kurikulum', '/akun', '/berlangganan', '/admin'] as $path) {
            $res = $this->get($path);
            $res->assertStatus(200);
            $res->assertHeader('X-Frame-Options', 'DENY');
            $res->assertHeader('X-Content-Type-Options', 'nosniff');
            $res->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
            $res->assertHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
            $this->assertNotNull($res->headers->get('Content-Security-Policy'));
        }

        $this->get('/guru')->assertStatus(307)->assertRedirect('/admin');
        $this->get('/guru?tab=exams')->assertStatus(307)->assertRedirect('/murid?tab=exams');
        $this->get('/guru?tab=curriculum')->assertStatus(307)->assertRedirect('/kurikulum');
    }

    public function test_adventure_hub_and_strict_server_side_paywall(): void
    {
        $hub = $this->getJson('/api/rk/adventure-hub?guestGrade=1');
        $hub->assertOk()
            ->assertJsonPath('dbConfigured', true)
            ->assertJsonPath('needsSeed', false);

        $modules = $hub->json('modules');
        $levels = $hub->json('levels');
        $this->assertCount(7, $modules);
        $this->assertCount(30, $levels);

        $lockedLevel = collect($levels)->firstWhere('isLocked', true);
        $unlockedLevel = collect($levels)->firstWhere('isLocked', false);
        $this->assertNotNull($lockedLevel);
        $this->assertNotNull($unlockedLevel);

        // Locked level MUST NOT leak payloadJson
        $lockedRes = $this->getJson("/api/rk/levels/{$lockedLevel['id']}?guestGrade=1");
        $lockedRes->assertOk()
            ->assertJsonPath('locked', true)
            ->assertJsonPath('level', null);

        // Unlocked level returns full payloadJson
        $unlockedRes = $this->getJson("/api/rk/levels/{$unlockedLevel['id']}?guestGrade=1");
        $unlockedRes->assertOk()
            ->assertJsonPath('locked', false)
            ->assertJsonPath('level.id', $unlockedLevel['id']);
        $this->assertNotNull($unlockedRes->json('level.payloadJson'));
    }

    public function test_student_creation_and_server_side_puzzle_verification(): void
    {
        $createRes = $this->postJson('/api/rk/students', [
            'nickname' => 'Aisyah',
            'avatarId' => 'bibo-sky',
            'grade' => 2,
        ]);
        $createRes->assertOk()->assertJsonPath('ok', true);
        $token = $createRes->json('student.token');
        $this->assertNotEmpty($token);

        // Find an unlocked grid_puzzle level for Grade 2
        $hub = $this->getJson("/api/rk/adventure-hub?studentToken={$token}")->json();
        $gridLevel = collect($hub['levels'])->first(fn ($l) => ! $l['isLocked'] && $l['type'] === 'grid_puzzle');
        $this->assertNotNull($gridLevel);

        // Forged empty solution must be rejected with 422
        $forged = $this->postJson('/api/rk/progress', [
            'studentToken' => $token,
            'levelId' => $gridLevel['id'],
            'completed' => true,
            'stars' => 3,
            'submittedProgram' => [],
        ]);
        $forged->assertStatus(422);
    }

    public function test_parent_saas_checkout_and_atomic_admin_verification(): void
    {
        // 0. Pricing catalog exposes only single active Murid Pro plan (Rp 20.000)
        $catalog = $this->getJson('/api/rk/pricing');
        $catalog->assertOk()->assertJsonPath('dbConfigured', true);
        $plans = $catalog->json('plans');
        $this->assertCount(1, $plans);
        $this->assertSame('plan-murid-pro', $plans[0]['id']);
        $this->assertSame(20000, $plans[0]['priceIdr']);

        // 1. Register parent account (2-role model: always parent)
        $reg = $this->postJson('/api/rk/account/register', [
            'fullName' => 'Bunda Salma',
            'email' => 'bunda@example.com',
            'password' => 'rahasia123',
            'whatsapp' => '08123456789',
        ]);
        $reg->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('account.role', 'parent');
        $accountCookie = $reg->getCookie(AuthService::ACCOUNT_COOKIE_NAME, false);
        $this->assertNotNull($accountCookie);

        // 2. Create QRIS payment order as parent for Murid Pro
        $orderRes = $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $accountCookie->getValue())
            ->postJson('/api/rk/orders', ['planId' => 'plan-murid-pro']);
        $orderRes->assertOk()->assertJsonPath('ok', true);
        $order = $orderRes->json('order');
        $this->assertGreaterThanOrEqual(101, $order['uniqueCode']);
        $this->assertSame($order['baseAmountIdr'] + $order['uniqueCode'], $order['totalAmountIdr']);

        // 3. Mark submitted
        $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $accountCookie->getValue())
            ->postJson('/api/rk/orders/mark-submitted', [
                'orderId' => $order['id'],
                'payerName' => 'Bunda Salma',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        // 4. Login Super-Admin via passcode and verify atomically
        $adminLogin = $this->postJson('/api/rk/teacher/login', ['passcode' => 'guru1234']);
        $adminLogin->assertOk()->assertJsonPath('ok', true);
        $guruCookie = $adminLogin->getCookie(AuthService::TEACHER_COOKIE_NAME, false);
        $this->assertNotNull($guruCookie);

        $this->unencryptedCookies = [];
        $verify1 = $this->withUnencryptedCookie(AuthService::TEACHER_COOKIE_NAME, $guruCookie->getValue())
            ->postJson('/api/rk/admin/orders/verify', ['orderId' => $order['id']]);
        $verify1->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('alreadyPaid', false);

        // Second verify must be idempotent (alreadyPaid: true)
        $verify2 = $this->withUnencryptedCookie(AuthService::TEACHER_COOKIE_NAME, $guruCookie->getValue())
            ->postJson('/api/rk/admin/orders/verify', ['orderId' => $order['id']]);
        $verify2->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('alreadyPaid', true);

        // Parent account is now Pro
        $this->unencryptedCookies = [];
        $me = $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $accountCookie->getValue())
            ->getJson('/api/rk/account/current');
        $me->assertOk()->assertJsonPath('subscription.isPro', true);
    }

    public function test_two_role_guard_locks_internal_workspaces_to_super_admin_only(): void
    {
        // Unauthenticated -> 401
        $this->getJson('/api/rk/teacher/students-workspace')->assertStatus(401);
        $this->getJson('/api/rk/teacher/curriculum-workspace')->assertStatus(401);

        // Public registration always creates 'parent' even if 'role' => 'teacher' is sent
        $reg = $this->postJson('/api/rk/account/register', [
            'role' => 'teacher',
            'fullName' => 'Pengguna Publik',
            'email' => 'publik@example.com',
            'password' => 'rahasia123',
        ]);
        $reg->assertOk()->assertJsonPath('account.role', 'parent');
        $parentCookie = $reg->getCookie(AuthService::ACCOUNT_COOKIE_NAME, false);
        $this->assertNotNull($parentCookie);

        // Parent MUST receive 403 on Super-Admin workspaces and class creation
        $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $parentCookie->getValue())
            ->getJson('/api/rk/teacher/students-workspace')
            ->assertStatus(403);
        $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $parentCookie->getValue())
            ->getJson('/api/rk/teacher/curriculum-workspace')
            ->assertStatus(403);
        $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $parentCookie->getValue())
            ->getJson('/api/rk/exam/station')
            ->assertStatus(403);
        $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $parentCookie->getValue())
            ->postJson('/api/rk/classes', ['classCode' => 'TEST01', 'className' => 'Kelas Test'])
            ->assertStatus(403);

        // Super-Admin gets full access
        $this->unencryptedCookies = [];
        $login = $this->postJson('/api/rk/teacher/login', ['passcode' => 'guru1234']);
        $login->assertOk();
        $guruCookie = $login->getCookie(AuthService::TEACHER_COOKIE_NAME, false);

        $this->withUnencryptedCookie(AuthService::TEACHER_COOKIE_NAME, $guruCookie->getValue())
            ->getJson('/api/rk/teacher/students-workspace')
            ->assertOk()
            ->assertJsonPath('dbConfigured', true)
            ->assertJsonPath('role', 'super_admin');

        $curr = $this->withUnencryptedCookie(AuthService::TEACHER_COOKIE_NAME, $guruCookie->getValue())
            ->getJson('/api/rk/teacher/curriculum-workspace');
        $curr->assertOk()->assertJsonPath('dbConfigured', true);
        $this->assertCount(7, $curr->json('modules'));
        $this->assertCount(30, $curr->json('levels'));
    }

    public function test_non_destructive_legacy_plan_deactivation_on_bootstrap(): void
    {
        // Simulate existing production DB that still has a legacy plan and no plan-murid-pro yet
        DB::table('subscription_plans')->where('id', EntitlementService::SINGLE_STUDENT_PLAN_ID)->delete();
        DB::table('subscription_plans')->insert([
            'id' => 'plan-keluarga-bulanan',
            'code' => 'keluarga-bulanan',
            'target_role' => 'parent',
            'name' => 'Keluarga Pro Bulanan',
            'description' => 'Legacy plan',
            'price_idr' => 49000,
            'duration_days' => 30,
            'max_students' => 3,
            'features_json' => '[]',
            'badge_label' => 'Legacy',
            'order_index' => 1,
            'is_active' => true,
        ]);

        EntitlementService::resetBootstrapCache();
        $catalog = $this->getJson('/api/rk/pricing');
        $catalog->assertOk();

        // Legacy plan still exists in DB (FK safe) but isActive = false
        $legacy = DB::table('subscription_plans')->where('id', 'plan-keluarga-bulanan')->first();
        $this->assertNotNull($legacy);
        $this->assertFalse((bool) $legacy->is_active);

        // Catalog returns only Murid Pro
        $plans = $catalog->json('plans');
        $this->assertCount(1, $plans);
        $this->assertSame('plan-murid-pro', $plans[0]['id']);
    }

    public function test_payment_webhook_midtrans_signature_verification(): void
    {
        config()->set('robokoding.midtrans_server_key', 'SB-Mid-server-test-key');

        $reg = $this->postJson('/api/rk/account/register', [
            'fullName' => 'Ayah Budi',
            'email' => 'budi@example.com',
            'password' => 'rahasia123',
        ]);
        $accountCookie = $reg->getCookie(AuthService::ACCOUNT_COOKIE_NAME, false);

        $order = $this->withUnencryptedCookie(AuthService::ACCOUNT_COOKIE_NAME, $accountCookie->getValue())
            ->postJson('/api/rk/orders', ['planId' => 'plan-murid-pro'])
            ->json('order');

        // Bad signature -> 401
        $this->postJson('/api/webhooks/payment?provider=midtrans', [
            'order_id' => $order['invoiceNumber'],
            'status_code' => '200',
            'gross_amount' => (string) $order['totalAmountIdr'],
            'signature_key' => 'invalid',
            'transaction_status' => 'settlement',
        ])->assertStatus(401);

        // Valid SHA-512 signature -> 200 & activates Pro
        $validSig = hash('sha512', $order['invoiceNumber'].'200'.$order['totalAmountIdr'].'SB-Mid-server-test-key');
        $this->postJson('/api/webhooks/payment?provider=midtrans', [
            'order_id' => $order['invoiceNumber'],
            'status_code' => '200',
            'gross_amount' => (string) $order['totalAmountIdr'],
            'signature_key' => $validSig,
            'transaction_status' => 'settlement',
            'transaction_id' => 'tx-mid-001',
        ])->assertOk()->assertJsonPath('ok', true)->assertJsonPath('idempotent', false);
    }
}
