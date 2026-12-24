<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Module;
use App\Models\PaymentOrder;
use App\Models\PaymentSetting;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Services\AuthService;
use App\Services\EntitlementService;
use App\Services\PaymentAdapterService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminController extends Controller
{
    private const SAFE_QRIS_IMAGE_REGEX = '/^(https:\/\/[^\s"\'<>]+|data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+\/=]+)$/';

    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements,
        private readonly PaymentAdapterService $payments
    ) {}

    public function getSuperAdminDashboard(Request $request): JsonResponse
    {
        $this->auth->requireSuperAdminAuth($request);

        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'orders' => [],
                'plans' => [],
                'paymentSettings' => null,
                'globalModules' => [],
                'accounts' => [],
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();

        $rawOrders = PaymentOrder::query()
            ->leftJoin('accounts', 'payment_orders.account_id', '=', 'accounts.id')
            ->leftJoin('subscription_plans', 'payment_orders.plan_id', '=', 'subscription_plans.id')
            ->orderByDesc('payment_orders.created_at')
            ->limit(100)
            ->select([
                'payment_orders.*',
                'accounts.full_name as customer_name',
                'accounts.email as customer_email',
                'accounts.whatsapp as customer_whatsapp',
                'accounts.role as customer_role',
                'subscription_plans.name as plan_name',
                'subscription_plans.duration_days as duration_days',
            ])
            ->get();

        $plans = SubscriptionPlan::where('target_role', 'parent')
            ->whereNotIn('id', EntitlementService::LEGACY_SUBSCRIPTION_PLAN_IDS)
            ->orderBy('order_index')
            ->get();
        $settings = PaymentSetting::find('default');
        $globalModules = Module::whereNull('owner_account_id')
            ->orderBy('phase')
            ->orderBy('order_index')
            ->get();

        $allAccounts = Account::orderByDesc('created_at')->limit(100)->get();
        $allSubs = Subscription::where('status', 'active')
            ->orderByDesc('current_period_end')
            ->get();

        $now = Carbon::now();
        $activeSubByAccount = [];
        foreach ($allSubs as $s) {
            if ($s->current_period_end->gt($now) && ! isset($activeSubByAccount[$s->account_id])) {
                $activeSubByAccount[$s->account_id] = $s->current_period_end;
            }
        }

        return response()->json([
            'dbConfigured' => true,
            'orders' => $rawOrders->map(fn ($o) => [
                'id' => $o->id,
                'invoiceNumber' => $o->invoice_number,
                'accountId' => $o->account_id,
                'customerName' => $o->customer_name ?? 'Pengguna',
                'customerEmail' => $o->customer_email ?? '-',
                'customerWhatsapp' => $o->customer_whatsapp,
                'customerRole' => $o->customer_role,
                'planId' => $o->plan_id,
                'planName' => $o->plan_name ?? 'Paket',
                'durationDays' => (int) ($o->duration_days ?? 30),
                'baseAmountIdr' => (int) $o->base_amount_idr,
                'uniqueCode' => (int) $o->unique_code,
                'totalAmountIdr' => (int) $o->total_amount_idr,
                'status' => $o->status,
                'payerName' => $o->payer_name,
                'payerNote' => $o->payer_note,
                'expiresAt' => Carbon::parse($o->expires_at)->toISOString(),
                'paidAt' => $o->paid_at ? Carbon::parse($o->paid_at)->toISOString() : null,
                'createdAt' => Carbon::parse($o->created_at)->toISOString(),
            ])->values()->all(),
            'plans' => $plans->map(fn (SubscriptionPlan $p) => $p->toFrontendArray())->values()->all(),
            'paymentSettings' => $settings?->toFrontendArray(),
            'globalModules' => $globalModules->map(fn (Module $m) => $m->toFrontendArray())->values()->all(),
            'accounts' => $allAccounts->map(function (Account $a) use ($activeSubByAccount) {
                $activeUntil = $activeSubByAccount[$a->id] ?? null;

                return [
                    'id' => $a->id,
                    'email' => $a->email,
                    'fullName' => $a->full_name,
                    'whatsapp' => $a->whatsapp,
                    'organizationName' => $a->organization_name,
                    'role' => $a->role,
                    'familyCode' => $a->family_code,
                    'isPro' => $a->role === 'super_admin' || $activeUntil !== null,
                    'activeUntil' => $activeUntil?->toISOString(),
                    'createdAt' => $a->created_at?->toISOString(),
                ];
            })->values()->all(),
        ]);
    }

    public function verifyPaymentOrder(Request $request): JsonResponse
    {
        $adminSession = $this->auth->requireSuperAdminAuth($request);

        $data = $request->validate([
            'orderId' => ['required', 'string', 'min:1'],
        ]);

        $result = $this->payments->activatePaymentOrderAtomically(
            ['orderId' => $data['orderId']],
            $adminSession['accountId']
        );

        if (! empty($result['notFound'])) {
            abort(404, 'Pesanan pembayaran tidak ditemukan.');
        }
        if (! empty($result['rejected'])) {
            abort(422, 'Pesanan ini sudah ditolak atau kadaluarsa dan tidak bisa dikonfirmasi lunas.');
        }

        return response()->json([
            'ok' => true,
            'alreadyPaid' => $result['alreadyPaid'],
            'activeUntil' => $result['activeUntil'] ?? null,
        ]);
    }

    public function rejectPaymentOrder(Request $request): JsonResponse
    {
        $adminSession = $this->auth->requireSuperAdminAuth($request);

        $data = $request->validate([
            'orderId' => ['required', 'string', 'min:1'],
            'reason' => ['nullable', 'string', 'max:200'],
        ]);

        $update = [
            'status' => 'rejected',
            'verified_by_account_id' => $adminSession['accountId'],
        ];
        if (isset($data['reason']) && trim($data['reason']) !== '') {
            $update['payer_note'] = '[Ditolak Admin: '.trim($data['reason']).']';
        }

        $affected = PaymentOrder::where('id', $data['orderId'])
            ->whereIn('status', ['pending', 'waiting_verification'])
            ->update($update);

        if ($affected === 0) {
            abort(422, 'Tagihan yang sudah lunas atau sudah diproses tidak dapat ditolak.');
        }

        return response()->json(['ok' => true]);
    }

    public function updatePaymentSettings(Request $request): JsonResponse
    {
        $this->auth->requireSuperAdminAuth($request);

        $data = $request->validate([
            'merchantName' => ['required', 'string', 'min:2', 'max:100'],
            'qrisImageUrl' => ['nullable', 'string', 'max:1200000'],
            'qrisInstructions' => ['required', 'string', 'min:10', 'max:500'],
            'supportWhatsapp' => ['nullable', 'string', 'max:25'],
            'activeProvider' => ['nullable', 'in:shopeepay_manual,midtrans,duitku,mayar'],
        ]);

        $qrisUrl = trim((string) ($data['qrisImageUrl'] ?? ''));
        if ($qrisUrl !== '' && ! preg_match(self::SAFE_QRIS_IMAGE_REGEX, $qrisUrl)) {
            abort(422, 'Gambar QRIS harus berupa URL https:// valid atau gambar PNG/JPEG/WebP yang diunggah.');
        }

        $wa = trim((string) ($data['supportWhatsapp'] ?? ''));

        $saved = PaymentSetting::updateOrCreate(
            ['id' => 'default'],
            [
                'merchant_name' => trim($data['merchantName']),
                'qris_image_url' => $qrisUrl !== '' ? $qrisUrl : null,
                'qris_instructions' => trim($data['qrisInstructions']),
                'support_whatsapp' => $wa !== '' ? $wa : null,
                'active_provider' => $data['activeProvider'] ?? 'shopeepay_manual',
                'updated_at' => Carbon::now(),
            ]
        );

        return response()->json($saved->toFrontendArray());
    }

    public function updateSubscriptionPlan(Request $request): JsonResponse
    {
        $this->auth->requireSuperAdminAuth($request);

        $data = $request->validate([
            'id' => ['required', 'string', 'min:1'],
            'name' => ['required', 'string', 'min:3', 'max:80'],
            'priceIdr' => ['required', 'integer', 'min:1000', 'max:50000000'],
            'durationDays' => ['required', 'integer', 'min:1', 'max:3650'],
            'maxStudents' => ['required', 'integer', 'min:1', 'max:5000'],
            'badgeLabel' => ['nullable', 'string', 'max:30'],
            'isActive' => ['required', 'boolean'],
        ]);

        $plan = SubscriptionPlan::findOrFail($data['id']);
        $badge = trim((string) ($data['badgeLabel'] ?? ''));
        $plan->update([
            'name' => trim($data['name']),
            'price_idr' => (int) $data['priceIdr'],
            'duration_days' => (int) $data['durationDays'],
            'max_students' => (int) $data['maxStudents'],
            'badge_label' => $badge !== '' ? $badge : null,
            'is_active' => (bool) $data['isActive'],
        ]);

        return response()->json($plan->fresh()->toFrontendArray());
    }

    public function updateModuleAccess(Request $request): JsonResponse
    {
        $this->auth->requireSuperAdminAuth($request);

        $data = $request->validate([
            'moduleId' => ['required', 'string', 'min:1'],
            'accessTier' => ['required', 'in:free,pro'],
            'freeForGrades' => ['required', 'array', 'max:6'],
            'freeForGrades.*' => ['integer', 'min:1', 'max:6'],
        ]);

        $mod = Module::findOrFail($data['moduleId']);
        $mod->update([
            'access_tier' => $data['accessTier'],
            'free_for_grades' => array_values(array_map('intval', $data['freeForGrades'])),
        ]);

        return response()->json($mod->fresh()->toFrontendArray());
    }
}
