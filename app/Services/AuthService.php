<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

class AuthService
{
    public const TEACHER_COOKIE_NAME = 'robokoding_guru_session';

    public const ACCOUNT_COOKIE_NAME = 'robokoding_account_session';

    public const TEACHER_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

    public const ACCOUNT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

    public const SUPER_ADMIN_ACCOUNT_ID = 'acct-super-admin';

    private const PBKDF2_ITERATIONS = 100_000;

    private static ?string $ephemeralDevSecret = null;

    public function isDatabaseConfigured(): bool
    {
        $conn = (string) config('database.default');
        if ($conn === 'sqlite') {
            return true;
        }
        $url = trim((string) (config('database.connections.'.$conn.'.url') ?? config('robokoding.database_url') ?? ''));
        $host = trim((string) (config('database.connections.'.$conn.'.host') ?? ''));

        return $url !== '' || $host !== '';
    }

    public function getTeacherPasscodeConfig(): ?string
    {
        $val = trim((string) config('robokoding.teacher_passcode', ''));

        return $val !== '' ? $val : null;
    }

    private function getSigningSecret(): string
    {
        $explicit = trim((string) config('robokoding.session_secret', ''));
        if (strlen($explicit) >= 16) {
            return $explicit;
        }

        $passcode = $this->getTeacherPasscodeConfig();
        if ($passcode !== null) {
            return 'rk-derived:'.$passcode;
        }

        if (app()->isProduction()) {
            throw new \RuntimeException(
                'SESSION_SECRET wajib diatur di environment production sebelum menandatangani sesi.'
            );
        }

        $appKey = trim((string) config('app.key', ''));
        if ($appKey !== '') {
            return 'rk-appkey:'.$appKey;
        }

        if (self::$ephemeralDevSecret === null) {
            self::$ephemeralDevSecret = bin2hex(random_bytes(32));
        }

        return self::$ephemeralDevSecret;
    }

    public function getClientIp(?Request $request = null): string
    {
        $req = $request ?? request();
        if (! $req instanceof Request) {
            return 'local-client';
        }

        $cfIp = trim((string) $req->header('cf-connecting-ip', ''));
        if ($cfIp !== '') {
            return $cfIp;
        }

        $xff = trim((string) $req->header('x-forwarded-for', ''));
        if ($xff !== '') {
            $first = trim(explode(',', $xff)[0] ?? '');
            if ($first !== '') {
                return $first;
            }
        }

        $realIp = trim((string) $req->header('x-real-ip', ''));
        if ($realIp !== '') {
            return $realIp;
        }

        return $req->ip() ?: 'local-client';
    }

    public function sha256ShortHex(string $input, int $chars = 16): string
    {
        return substr(hash('sha256', $input), 0, $chars);
    }

    /**
     * Exact PBKDF2-SHA256 password hash format interoperable with existing Neon rows:
     * pbkdf2_sha256$<iterations>$<salt_hex>$<derived_hex>
     */
    public function hashPassword(string $password): string
    {
        $salt = random_bytes(16);
        $derived = hash_pbkdf2('sha256', $password, $salt, self::PBKDF2_ITERATIONS, 32, true);

        return sprintf(
            'pbkdf2_sha256$%d$%s$%s',
            self::PBKDF2_ITERATIONS,
            bin2hex($salt),
            bin2hex($derived)
        );
    }

    public function verifyPassword(string $password, string $storedHash): bool
    {
        $parts = explode('$', $storedHash);
        if (count($parts) === 4 && $parts[0] === 'pbkdf2_sha256') {
            $iterations = (int) $parts[1];
            $salt = @hex2bin($parts[2]);
            $expected = @hex2bin($parts[3]);

            if ($iterations < 1000 || $salt === false || $expected === false || strlen($expected) === 0) {
                return false;
            }

            $derived = hash_pbkdf2('sha256', $password, $salt, $iterations, strlen($expected), true);

            return hash_equals($expected, $derived);
        }

        // Fallback for standard bcrypt/argon hashes if ever stored
        return password_verify($password, $storedHash);
    }

    public function generateShortCode(int $length = 8): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $alphaLen = strlen($alphabet);
        $bytes = random_bytes($length);
        $out = '';
        for ($i = 0; $i < $length; $i++) {
            $out .= $alphabet[ord($bytes[$i]) % $alphaLen];
        }

        return $out;
    }

    public function generateSecureToken(): string
    {
        return bin2hex(random_bytes(18));
    }

    /**
     * @return array{ok: bool, reason?: string}
     */
    public function verifyTeacherPasscode(string $provided): array
    {
        $expected = $this->getTeacherPasscodeConfig();
        if ($expected === null) {
            return ['ok' => false, 'reason' => 'missing_env'];
        }

        $providedDigest = hash('sha256', $provided, true);
        $expectedDigest = hash('sha256', $expected, true);

        return hash_equals($expectedDigest, $providedDigest)
            ? ['ok' => true]
            : ['ok' => false, 'reason' => 'invalid'];
    }

    public function signHmacPayload(string $payload): string
    {
        return hash_hmac('sha256', $payload, $this->getSigningSecret());
    }

    public function queueAccountSessionCookie(string $accountId, string $role): void
    {
        $expiresAtMs = (int) floor((microtime(true) + self::ACCOUNT_SESSION_TTL_SECONDS) * 1000);
        $nonce = bin2hex(random_bytes(12));
        $payload = "acct.{$accountId}.{$role}.{$expiresAtMs}.{$nonce}";
        $signature = $this->signHmacPayload($payload);
        $cookieValue = "{$payload}.{$signature}";

        Cookie::queue(Cookie::make(
            self::ACCOUNT_COOKIE_NAME,
            $cookieValue,
            (int) ceil(self::ACCOUNT_SESSION_TTL_SECONDS / 60),
            '/',
            null,
            app()->isProduction(),
            true,
            false,
            'lax'
        ));
    }

    public function clearAccountSessionCookie(): void
    {
        Cookie::queue(Cookie::forget(self::ACCOUNT_COOKIE_NAME, '/'));
    }

    public function queueTeacherSessionCookie(): void
    {
        $expiresAtMs = (int) floor((microtime(true) + self::TEACHER_SESSION_TTL_SECONDS) * 1000);
        $nonce = bin2hex(random_bytes(12));
        $payload = "guru.{$expiresAtMs}.{$nonce}";
        $signature = $this->signHmacPayload($payload);
        $cookieValue = "{$payload}.{$signature}";

        Cookie::queue(Cookie::make(
            self::TEACHER_COOKIE_NAME,
            $cookieValue,
            (int) ceil(self::TEACHER_SESSION_TTL_SECONDS / 60),
            '/',
            null,
            app()->isProduction(),
            true,
            false,
            'lax'
        ));
    }

    public function clearTeacherSessionCookie(): void
    {
        Cookie::queue(Cookie::forget(self::TEACHER_COOKIE_NAME, '/'));
    }

    /**
     * @return array{accountId: string, role: string, viaPasscode: bool}|null
     */
    public function getAccountSessionPayload(?Request $request = null): ?array
    {
        $req = $request ?? request();
        if (! $req instanceof Request) {
            return null;
        }

        $raw = $req->cookie(self::ACCOUNT_COOKIE_NAME);
        if (is_string($raw) && $raw !== '') {
            $parts = explode('.', $raw);
            if (count($parts) === 6) {
                [$prefix, $accountId, $role, $expiresRaw, $nonce, $providedSigHex] = $parts;
                if (
                    $prefix === 'acct' &&
                    $accountId !== '' &&
                    in_array($role, ['parent', 'teacher', 'super_admin'], true) &&
                    is_numeric($expiresRaw) &&
                    $nonce !== '' &&
                    $providedSigHex !== ''
                ) {
                    $expiresAtMs = (float) $expiresRaw;
                    $nowMs = microtime(true) * 1000;
                    if ($nowMs <= $expiresAtMs) {
                        $payload = "{$prefix}.{$accountId}.{$role}.{$expiresRaw}.{$nonce}";
                        $expectedSigHex = $this->signHmacPayload($payload);
                        if (hash_equals($expectedSigHex, strtolower($providedSigHex))) {
                            return [
                                'accountId' => $accountId,
                                'role' => $role,
                                'viaPasscode' => false,
                            ];
                        }
                    }
                }
            }
        }

        if ($this->isLegacyTeacherCookieValid($req)) {
            return [
                'accountId' => self::SUPER_ADMIN_ACCOUNT_ID,
                'role' => 'super_admin',
                'viaPasscode' => true,
            ];
        }

        return null;
    }

    private function isLegacyTeacherCookieValid(Request $req): bool
    {
        $raw = $req->cookie(self::TEACHER_COOKIE_NAME);
        if (! is_string($raw) || $raw === '') {
            return false;
        }

        $parts = explode('.', $raw);
        if (count($parts) !== 4) {
            return false;
        }

        [$role, $expiresRaw, $nonce, $providedSigHex] = $parts;
        if ($role !== 'guru' || ! is_numeric($expiresRaw) || $nonce === '' || $providedSigHex === '') {
            return false;
        }

        if (microtime(true) * 1000 > (float) $expiresRaw) {
            return false;
        }

        $payload = "{$role}.{$expiresRaw}.{$nonce}";
        $expectedSigHex = $this->signHmacPayload($payload);

        return hash_equals($expectedSigHex, strtolower($providedSigHex));
    }

    public function isTeacherAuthenticated(?Request $request = null): bool
    {
        $session = $this->getAccountSessionPayload($request);

        return $session !== null && $session['role'] === 'super_admin';
    }

    /**
     * @return array{accountId: string, role: string, viaPasscode: bool}
     */
    public function requireTeacherAuth(?Request $request = null): array
    {
        $session = $this->getAccountSessionPayload($request);
        if ($session === null) {
            throw new HttpException(401, 'Akses ditolak. Halaman ini khusus Super-Admin.');
        }
        if ($session['role'] !== 'super_admin') {
            throw new HttpException(403, 'Akses ditolak. Halaman ini khusus Super-Admin.');
        }

        return $session;
    }

    /**
     * @return array{accountId: string, role: string, viaPasscode: bool}
     */
    public function requireSuperAdminAuth(?Request $request = null): array
    {
        $session = $this->getAccountSessionPayload($request);
        if ($session === null || $session['role'] !== 'super_admin') {
            throw new HttpException(403, 'Akses ditolak. Halaman ini khusus Super-Admin.');
        }

        return $session;
    }

    public function pingDatabase(): bool
    {
        try {
            DB::connection()->getPdo();

            return true;
        } catch (\Throwable) {
            return false;
        }
    }
}
