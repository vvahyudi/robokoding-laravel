<?php

return [
    'teacher_passcode' => env('TEACHER_PASSCODE'),
    'session_secret' => env('SESSION_SECRET'),
    'admin_email' => env('ADMIN_EMAIL', 'admin@robokoding.id'),
    'admin_password' => env('ADMIN_PASSWORD'),
    'gemini_api_key' => env('GEMINI_API_KEY'),
    'midtrans_server_key' => env('MIDTRANS_SERVER_KEY'),
    'payment_webhook_secret' => env('PAYMENT_WEBHOOK_SECRET'),
    'database_url' => env('DATABASE_URL', env('DB_URL')),
];
