<?php

namespace App\Services;

use App\Models\PaymentOrder;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentAdapterService
{
    public function __construct(private readonly AuthService $auth) {}

    public function allocateUniqueQrisCode(int $baseAmountIdr): int
    {
        $now = Carbon::now();
        $usedCodes = PaymentOrder::query()
            ->where('base_amount_idr', $baseAmountIdr)
            ->whereIn('status', ['pending', 'waiting_verification'])
            ->where('expires_at', '>', $now)
            ->pluck('unique_code')
            ->map(fn ($v) => (int) $v)
            ->flip()
            ->all();

        for ($i = 0; $i < 40; $i++) {
            $candidate = random_int(101, 599);
            if (! isset($usedCodes[$candidate])) {
                return $candidate;
            }
        }

        for ($code = 101; $code <= 899; $code++) {
            if (! isset($usedCodes[$code])) {
                return $code;
            }
        }

        return 101 + (time() % 790);
    }

    /**
     * @return array{
     *   invoiceNumber: string,
     *   provider: string,
     *   baseAmountIdr: int,
     *   uniqueCode: int,
     *   totalAmountIdr: int,
     *   expiresAt: Carbon,
     *   externalRef: string|null
     * }
     */
    public function buildCheckoutPayload(string $provider, int $baseAmountIdr): array
    {
        $dateTag = Carbon::now()->format('ymd');
        $invoiceNumber = "INV-{$dateTag}-".$this->auth->generateShortCode(5);
        $expiresAt = Carbon::now()->addHours(24);

        if ($provider === 'shopeepay_manual') {
            $uniqueCode = $this->allocateUniqueQrisCode($baseAmountIdr);

            return [
                'invoiceNumber' => $invoiceNumber,
                'provider' => 'shopeepay_manual',
                'baseAmountIdr' => $baseAmountIdr,
                'uniqueCode' => $uniqueCode,
                'totalAmountIdr' => $baseAmountIdr + $uniqueCode,
                'expiresAt' => $expiresAt,
                'externalRef' => null,
            ];
        }

        return [
            'invoiceNumber' => $invoiceNumber,
            'provider' => $provider,
            'baseAmountIdr' => $baseAmountIdr,
            'uniqueCode' => 0,
            'totalAmountIdr' => $baseAmountIdr,
            'expiresAt' => $expiresAt,
            'externalRef' => 'ext-'.strtolower($invoiceNumber),
        ];
    }

    /**
     * @param  array<string, mixed>  $body
     * @return array{verified: bool, invoiceNumber: string|null, externalRef: string|null, paid: bool}
     */
    public function verifyGatewayWebhookPayload(string $provider, array $body, ?string $signatureHeader = null): array
    {
        if ($provider === 'midtrans') {
            $serverKey = trim((string) config('robokoding.midtrans_server_key', ''));
            $orderId = (string) ($body['order_id'] ?? '');
            $statusCode = (string) ($body['status_code'] ?? '');
            $grossAmount = (string) ($body['gross_amount'] ?? '');
            $signatureKey = (string) ($body['signature_key'] ?? '');
            $txStatus = (string) ($body['transaction_status'] ?? '');

            if ($serverKey === '' || $orderId === '' || $signatureKey === '') {
                return ['verified' => false, 'invoiceNumber' => null, 'externalRef' => null, 'paid' => false];
            }

            $expectedHex = hash('sha512', "{$orderId}{$statusCode}{$grossAmount}{$serverKey}");

            return [
                'verified' => hash_equals($expectedHex, strtolower($signatureKey)),
                'invoiceNumber' => $orderId,
                'externalRef' => (string) ($body['transaction_id'] ?? $orderId),
                'paid' => in_array($txStatus, ['settlement', 'capture'], true),
            ];
        }

        if ($provider === 'mayar' || $provider === 'duitku') {
            $webhookToken = trim((string) config('robokoding.payment_webhook_secret', ''));
            $verified = $webhookToken !== '' && $signatureHeader !== null && hash_equals($webhookToken, $signatureHeader);
            $dataObj = is_array($body['data'] ?? null) ? $body['data'] : $body;
            $invoiceNumber = (string) ($dataObj['merchantOrderId'] ?? $dataObj['invoiceNumber'] ?? '');
            $status = strtoupper((string) ($dataObj['status'] ?? ''));

            return [
                'verified' => $verified,
                'invoiceNumber' => $invoiceNumber !== '' ? $invoiceNumber : null,
                'externalRef' => (string) ($dataObj['reference'] ?? $invoiceNumber),
                'paid' => in_array($status, ['SUCCESS', 'PAID', '00'], true),
            ];
        }

        return ['verified' => false, 'invoiceNumber' => null, 'externalRef' => null, 'paid' => false];
    }

    /**
     * Atomically transitions pending/waiting_verification -> paid and extends/creates subscription ONCE.
     *
     * @param  array{orderId?: string, invoiceNumber?: string}  $match
     * @return array{ok: bool, alreadyPaid: bool, notFound?: bool, rejected?: bool, activeUntil?: string}
     */
    public function activatePaymentOrderAtomically(
        array $match,
        ?string $verifiedByAccountId,
        ?string $externalRef = null
    ): array {
        $now = Carbon::now();
        $column = isset($match['orderId']) ? 'id' : 'invoice_number';
        $value = $match['orderId'] ?? ($match['invoiceNumber'] ?? '');

        $updateData = [
            'status' => 'paid',
            'paid_at' => $now,
            'verified_by_account_id' => $verifiedByAccountId,
        ];
        if ($externalRef !== null && $externalRef !== '') {
            $updateData['external_ref'] = $externalRef;
        }

        $claimedCount = DB::table('payment_orders')
            ->where($column, $value)
            ->whereIn('status', ['pending', 'waiting_verification'])
            ->update($updateData);

        if ($claimedCount === 0) {
            $existing = PaymentOrder::where($column, $value)->first(['status']);
            if (! $existing) {
                return ['ok' => false, 'alreadyPaid' => false, 'notFound' => true];
            }
            if ($existing->status === 'paid') {
                return ['ok' => true, 'alreadyPaid' => true];
            }

            return ['ok' => false, 'alreadyPaid' => false, 'rejected' => true];
        }

        $claimed = PaymentOrder::where($column, $value)->firstOrFail();
        $plan = SubscriptionPlan::find($claimed->plan_id);
        $durationDays = $plan?->duration_days ?? 30;
        $maxStudents = $plan?->max_students ?? 3;

        $existingActive = Subscription::query()
            ->where('account_id', $claimed->account_id)
            ->where('status', 'active')
            ->orderByDesc('current_period_end')
            ->first();

        $baseDate = ($existingActive && $existingActive->current_period_end->isFuture())
            ? $existingActive->current_period_end->copy()
            : $now->copy();
        $nextEnd = $baseDate->addDays($durationDays);

        if ($existingActive && $existingActive->current_period_end->isFuture()) {
            $existingActive->update([
                'plan_id' => $claimed->plan_id,
                'max_students' => max((int) $existingActive->max_students, $maxStudents),
                'current_period_end' => $nextEnd,
                'updated_at' => $now,
            ]);
        } else {
            Subscription::create([
                'id' => 'sub-'.substr((string) Str::uuid(), 0, 12),
                'account_id' => $claimed->account_id,
                'plan_id' => $claimed->plan_id,
                'status' => 'active',
                'max_students' => $maxStudents,
                'current_period_start' => $now,
                'current_period_end' => $nextEnd,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        return [
            'ok' => true,
            'alreadyPaid' => false,
            'activeUntil' => $nextEnd->toISOString(),
        ];
    }
}
