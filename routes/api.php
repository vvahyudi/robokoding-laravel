<?php

use App\Http\Controllers\Api\PaymentWebhookController;
use Illuminate\Support\Facades\Route;

// CSRF-exempt payment gateway webhook adapter (Midtrans / Duitku / Mayar)
Route::post('/webhooks/payment', [PaymentWebhookController::class, 'handle']);
