<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AuthService;
use App\Services\PaymentAdapterService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentWebhookController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly PaymentAdapterService $payments
    ) {}

    public function handle(Request $request): JsonResponse
    {
        if (! $this->auth->isDatabaseConfigured()) {
            return response()->json(['ok' => false, 'error' => 'Database belum dikonfigurasi.'], 503);
        }

        $provider = (string) $request->query('provider', 'midtrans');
        if (! in_array($provider, ['midtrans', 'duitku', 'mayar'], true)) {
            return response()->json(['ok' => false, 'error' => 'Provider webhook tidak valid.'], 400);
        }

        $body = $request->json()->all();
        if (! is_array($body) || array_is_list($body)) {
            return response()->json(['ok' => false, 'error' => 'Payload JSON tidak valid.'], 400);
        }

        $signatureHeader = $request->header('x-webhook-signature')
            ?? $request->header('x-callback-token')
            ?? $request->header('authorization');

        $verification = $this->payments->verifyGatewayWebhookPayload($provider, $body, $signatureHeader);
        if (! $verification['verified'] || $verification['invoiceNumber'] === null) {
            return response()->json(['ok' => false, 'error' => 'Signature webhook tidak valid.'], 401);
        }

        if (! $verification['paid']) {
            return response()->json(['ok' => true, 'ignored' => true, 'reason' => 'Status belum lunas.'], 200);
        }

        $activation = $this->payments->activatePaymentOrderAtomically(
            ['invoiceNumber' => $verification['invoiceNumber']],
            null,
            $verification['externalRef']
        );

        if (! empty($activation['notFound'])) {
            return response()->json(['ok' => false, 'error' => 'Invoice tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'idempotent' => $activation['alreadyPaid'],
            'activeUntil' => $activation['activeUntil'] ?? null,
        ], 200);
    }
}
