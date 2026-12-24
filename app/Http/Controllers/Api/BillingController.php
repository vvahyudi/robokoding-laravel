<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PaymentOrder;
use App\Models\PaymentSetting;
use App\Models\SubscriptionPlan;
use App\Services\AuthService;
use App\Services\EntitlementService;
use App\Services\PaymentAdapterService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class BillingController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements,
        private readonly PaymentAdapterService $payments
    ) {}

    public function getPricingCatalog(Request $request): JsonResponse
    {
        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json([
                'dbConfigured' => false,
                'plans' => [],
                'paymentSettings' => null,
                'myOrders' => [],
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();
        $session = $this->auth->getAccountSessionPayload($request);

        $plans = SubscriptionPlan::where('is_active', true)
            ->where('target_role', 'parent')
            ->whereNotIn('id', EntitlementService::LEGACY_SUBSCRIPTION_PLAN_IDS)
            ->orderBy('order_index')
            ->get()
            ->map(fn (SubscriptionPlan $p) => $p->toFrontendArray())
            ->values()
            ->all();

        $settings = PaymentSetting::find('default');

        $myOrders = [];
        if ($session) {
            $now = Carbon::now();
            $rows = PaymentOrder::query()
                ->leftJoin('subscription_plans', 'payment_orders.plan_id', '=', 'subscription_plans.id')
                ->where('payment_orders.account_id', $session['accountId'])
                ->orderByDesc('payment_orders.created_at')
                ->limit(15)
                ->select([
                    'payment_orders.*',
                    'subscription_plans.name as plan_name',
                ])
                ->get();

            $myOrders = $rows->map(function ($o) use ($now) {
                $expiresAt = Carbon::parse($o->expires_at);
                $status = ($o->status === 'pending' && $expiresAt->lt($now)) ? 'expired' : $o->status;

                return [
                    'id' => $o->id,
                    'invoiceNumber' => $o->invoice_number,
                    'planId' => $o->plan_id,
                    'planName' => $o->plan_name ?? 'Paket RoboKoding',
                    'baseAmountIdr' => (int) $o->base_amount_idr,
                    'uniqueCode' => (int) $o->unique_code,
                    'totalAmountIdr' => (int) $o->total_amount_idr,
                    'status' => $status,
                    'payerName' => $o->payer_name,
                    'payerNote' => $o->payer_note,
                    'expiresAt' => $expiresAt->toISOString(),
                    'paidAt' => $o->paid_at ? Carbon::parse($o->paid_at)->toISOString() : null,
                    'createdAt' => Carbon::parse($o->created_at)->toISOString(),
                ];
            })->values()->all();
        }

        return response()->json([
            'dbConfigured' => true,
            'plans' => $plans,
            'paymentSettings' => $settings?->toFrontendArray(),
            'myOrders' => $myOrders,
        ]);
    }

    public function createPaymentOrder(Request $request): JsonResponse
    {
        $data = $request->validate([
            'planId' => ['required', 'string', 'min:1'],
        ]);

        $session = $this->auth->getAccountSessionPayload($request);
        if (! $session) {
            return response()->json([
                'ok' => false,
                'error' => 'Silakan daftar atau masuk akun terlebih dahulu sebelum membuat tagihan QRIS.',
            ]);
        }

        $this->entitlements->ensureSaasBootstrap();

        $plan = SubscriptionPlan::find($data['planId']);
        if (! $plan || ! $plan->is_active) {
            return response()->json([
                'ok' => false,
                'error' => 'Paket langganan tidak ditemukan atau sedang tidak aktif.',
            ]);
        }

        $settings = PaymentSetting::find('default');
        $now = Carbon::now();

        $existingActive = PaymentOrder::where('account_id', $session['accountId'])
            ->where('plan_id', $plan->id)
            ->whereIn('status', ['pending', 'waiting_verification'])
            ->orderByDesc('created_at')
            ->first();

        if ($existingActive && $existingActive->expires_at->gt($now)) {
            return response()->json([
                'ok' => true,
                'order' => [
                    'id' => $existingActive->id,
                    'invoiceNumber' => $existingActive->invoice_number,
                    'planId' => $existingActive->plan_id,
                    'planName' => $plan->name,
                    'baseAmountIdr' => (int) $existingActive->base_amount_idr,
                    'uniqueCode' => (int) $existingActive->unique_code,
                    'totalAmountIdr' => (int) $existingActive->total_amount_idr,
                    'status' => $existingActive->status,
                    'payerName' => $existingActive->payer_name,
                    'payerNote' => $existingActive->payer_note,
                    'expiresAt' => $existingActive->expires_at->toISOString(),
                    'paidAt' => null,
                    'createdAt' => $existingActive->created_at->toISOString(),
                ],
            ]);
        }

        if ($existingActive && $existingActive->expires_at->lte($now)) {
            $existingActive->update(['status' => 'expired']);
        }

        $provider = $settings?->active_provider ?? 'shopeepay_manual';

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $checkout = $this->payments->buildCheckoutPayload($provider, (int) $plan->price_idr);
            try {
                $created = PaymentOrder::create([
                    'id' => 'ord-'.substr((string) Str::uuid(), 0, 12),
                    'invoice_number' => $checkout['invoiceNumber'],
                    'account_id' => $session['accountId'],
                    'plan_id' => $plan->id,
                    'provider' => $checkout['provider'],
                    'base_amount_idr' => $checkout['baseAmountIdr'],
                    'unique_code' => $checkout['uniqueCode'],
                    'total_amount_idr' => $checkout['totalAmountIdr'],
                    'status' => 'pending',
                    'external_ref' => $checkout['externalRef'],
                    'expires_at' => $checkout['expiresAt'],
                    'created_at' => Carbon::now(),
                ]);

                return response()->json([
                    'ok' => true,
                    'order' => [
                        'id' => $created->id,
                        'invoiceNumber' => $created->invoice_number,
                        'planId' => $created->plan_id,
                        'planName' => $plan->name,
                        'baseAmountIdr' => (int) $created->base_amount_idr,
                        'uniqueCode' => (int) $created->unique_code,
                        'totalAmountIdr' => (int) $created->total_amount_idr,
                        'status' => $created->status,
                        'payerName' => $created->payer_name,
                        'payerNote' => $created->payer_note,
                        'expiresAt' => $created->expires_at->toISOString(),
                        'paidAt' => null,
                        'createdAt' => $created->created_at->toISOString(),
                    ],
                ]);
            } catch (\Throwable $e) {
                $msg = $e->getMessage();
                if (str_contains($msg, '23505') || stripos($msg, 'unique') !== false) {
                    continue;
                }
                throw $e;
            }
        }

        return response()->json([
            'ok' => false,
            'error' => 'Antrean pembayaran sedang sangat ramai. Silakan klik sekali lagi dalam beberapa detik.',
        ]);
    }

    public function markPaymentSubmitted(Request $request): JsonResponse
    {
        $session = $this->auth->getAccountSessionPayload($request);
        if (! $session) {
            abort(401, 'Sesi login berakhir. Silakan masuk kembali.');
        }

        $data = $request->validate([
            'orderId' => ['required', 'string', 'min:1'],
            'payerName' => ['required', 'string', 'min:2', 'max:60'],
            'payerNote' => ['nullable', 'string', 'max:200'],
        ]);

        $order = PaymentOrder::where('id', $data['orderId'])
            ->where('account_id', $session['accountId'])
            ->first();

        if (! $order) {
            abort(404, 'Tagihan tidak ditemukan.');
        }

        if (in_array($order->status, ['paid', 'waiting_verification'], true)) {
            return response()->json(['ok' => true]);
        }

        if ($order->status === 'rejected') {
            abort(422, 'Tagihan ini sudah ditolak oleh Admin. Silakan buat tagihan baru.');
        }

        if ($order->status === 'expired' || $order->expires_at->isPast()) {
            $order->update(['status' => 'expired']);
            abort(422, 'Batas waktu 24 jam tagihan QRIS ini sudah habis. Silakan pilih paket lagi untuk membuat tagihan baru.');
        }

        $note = trim((string) ($data['payerNote'] ?? ''));
        PaymentOrder::where('id', $order->id)
            ->where('status', 'pending')
            ->update([
                'status' => 'waiting_verification',
                'payer_name' => trim($data['payerName']),
                'payer_note' => $note !== '' ? $note : null,
            ]);

        return response()->json(['ok' => true]);
    }
}
