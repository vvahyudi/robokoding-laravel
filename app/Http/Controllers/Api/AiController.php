<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Student;
use App\Services\AuthService;
use App\Services\CurriculumPlanService;
use App\Services\EntitlementService;
use App\Services\GeminiService;
use App\Services\PuzzleEngineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class AiController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
        private readonly EntitlementService $entitlements,
        private readonly GeminiService $gemini,
        private readonly PuzzleEngineService $puzzleEngine
    ) {}

    /**
     * @return array{hasDb: bool, isPro: bool, subjectKey: string}
     */
    private function loadAiEntitlementContext(Request $request, ?string $studentToken): array
    {
        if (! $this->auth->isDatabaseConfigured()) {
            return [
                'hasDb' => false,
                'isPro' => true,
                'subjectKey' => $studentToken ? "stu:{$studentToken}" : 'guest-local',
            ];
        }

        $this->entitlements->ensureSaasBootstrap();
        $session = $this->auth->getAccountSessionPayload($request);
        $viewerAccount = $session ? Account::find($session['accountId']) : null;
        $student = ($studentToken !== null && trim($studentToken) !== '')
            ? Student::where('token', trim($studentToken))->first()
            : null;

        $entitlement = $this->entitlements->resolveStudentEntitlement($student, $viewerAccount);
        $guestKey = 'guest:'.$this->auth->sha256ShortHex($this->auth->getClientIp($request));

        $subjectKey = $student
            ? "stu:{$student->id}"
            : ($viewerAccount ? "acc:{$viewerAccount->id}" : $guestKey);

        return [
            'hasDb' => true,
            'isPro' => (bool) $entitlement['isPro'],
            'subjectKey' => $subjectKey,
        ];
    }

    public function getAiStatus(): JsonResponse
    {
        return response()->json([
            'aiConfigured' => $this->gemini->isConfigured(),
            'textModel' => GeminiService::GEMINI_TEXT_MODEL,
            'ttsModel' => GeminiService::GEMINI_TTS_MODEL,
        ]);
    }

    public function synthesizeSpeech(Request $request): JsonResponse
    {
        $data = $request->validate([
            'text' => ['required', 'string', 'min:1', 'max:600'],
            'mood' => ['nullable', 'in:happy,thinking,cheering,encouraging'],
            'voice' => ['nullable', 'in:Puck,Kore'],
            'studentToken' => ['nullable', 'string'],
        ]);

        if (! $this->gemini->isConfigured()) {
            return response()->json([
                'ok' => false,
                'fallback' => true,
                'reason' => 'GEMINI_API_KEY belum diatur.',
            ]);
        }

        $ctx = $this->loadAiEntitlementContext($request, $data['studentToken'] ?? null);
        if ($ctx['hasDb']) {
            $limit = $ctx['isPro']
                ? EntitlementService::DAILY_AI_LIMITS['proTts']
                : EntitlementService::DAILY_AI_LIMITS['freeTts'];
            $quota = $this->entitlements->checkAndConsumeAiQuota($ctx['subjectKey'], 'tts_count', $limit);
            if (! $quota['allowed']) {
                return response()->json([
                    'ok' => false,
                    'fallback' => true,
                    'reason' => 'Batas harian suara HD tercapai, memakai suara browser.',
                ]);
            }
        }

        $mood = $data['mood'] ?? 'happy';
        $voice = $data['voice'] ?? 'Puck';
        $style = GeminiService::MOOD_SPEECH_STYLES[$mood] ?? GeminiService::MOOD_SPEECH_STYLES['happy'];

        try {
            $run = $this->gemini->runWithModelFallback(
                GeminiService::GEMINI_TTS_MODELS,
                fn (string $model) => $this->gemini->createInteraction([
                    'model' => $model,
                    'input' => [[
                        'type' => 'user_input',
                        'content' => [[
                            'type' => 'text',
                            'text' => trim($data['text']),
                            'annotations' => [[
                                'type' => 'speech_metadata',
                                'style' => $style,
                            ]],
                        ]],
                    ]],
                    'response_format' => ['type' => 'audio'],
                    'generation_config' => [
                        'speech_config' => [['voice' => $voice, 'language' => 'id-ID']],
                    ],
                    'store' => false,
                ], 'v1beta')
            );

            $audio = $run['result']['output_audio'] ?? null;
            if (! is_array($audio) || empty($audio['data'])) {
                return response()->json([
                    'ok' => false,
                    'fallback' => true,
                    'reason' => 'Audio tidak tersedia dari Gemini TTS.',
                ]);
            }

            return response()->json([
                'ok' => true,
                'audioBase64' => $audio['data'],
                'mimeType' => $audio['mime_type'] ?? 'audio/wav',
            ]);
        } catch (\Throwable $e) {
            Log::error('gemini_tts_failed', ['error' => $e->getMessage()]);

            return response()->json([
                'ok' => false,
                'fallback' => true,
                'reason' => 'Gagal memuat suara Gemini, memakai suara browser.',
            ]);
        }
    }

    public function askBiboCoach(Request $request): JsonResponse
    {
        $data = $request->validate([
            'phase' => ['required', 'in:A,B,C'],
            'levelTitle' => ['required', 'string', 'min:1', 'max:120'],
            'levelType' => ['required', 'in:lesson,quiz,grid_puzzle'],
            'instruction' => ['required', 'string', 'min:1', 'max:400'],
            'baseHint' => ['required', 'string', 'min:1', 'max:400'],
            'parSteps' => ['nullable', 'integer'],
            'currentBlocks' => ['nullable', 'array', 'max:25'],
            'currentBlocks.*' => ['string'],
            'lastFeedback' => ['nullable', 'string', 'max:300'],
            'studentNickname' => ['nullable', 'string', 'max:30'],
            'studentToken' => ['nullable', 'string'],
        ]);

        $ctx = $this->loadAiEntitlementContext($request, $data['studentToken'] ?? null);
        if (! $ctx['isPro']) {
            return response()->json([
                'ok' => false,
                'configured' => true,
                'requiresPro' => true,
                'message' => "Petunjuk Dasar: {$data['baseHint']}. Ingin Bibo memeriksa susunan blokmu secara personal? Aktifkan paket Murid Pro di halaman Berlangganan.",
                'mood' => 'happy',
            ]);
        }

        if (! $this->gemini->isConfigured()) {
            return response()->json([
                'ok' => false,
                'configured' => false,
                'requiresPro' => false,
                'message' => "Petunjuk Bibo: {$data['baseHint']} (Aktifkan GEMINI_API_KEY di .env untuk petunjuk AI personal!)",
                'mood' => 'thinking',
            ]);
        }

        if ($ctx['hasDb']) {
            $limit = EntitlementService::DAILY_AI_LIMITS['proStudentChat'];
            $quota = $this->entitlements->checkAndConsumeAiQuota($ctx['subjectKey'], 'chat_count', $limit);
            if (! $quota['allowed']) {
                return response()->json([
                    'ok' => false,
                    'configured' => true,
                    'requiresPro' => false,
                    'message' => "Energi AI Bibo hari ini sudah mencapai batas ({$limit}x). Besok penuh lagi! Sementara pakai petunjuk ini ya: {$data['baseHint']}",
                    'mood' => 'encouraging',
                ]);
            }
        }

        $phaseInfo = CurriculumPlanService::phaseMeta($data['phase']);
        $ageStyle = match ($data['phase']) {
            'A' => 'Siswa kelas 1–2 SD (usia 6–8 tahun). Gunakan maksimal 2 kalimat SANGAT pendek, hangat, dan kata-kata sederhana.',
            'B' => 'Siswa kelas 3–4 SD (usia 8–10 tahun). Gunakan maksimal 3 kalimat jelas, dorong berpikir tentang pola, perulangan (Ulangi), dan mencari bug.',
            default => 'Siswa kelas 5–6 SD (usia 10–12 tahun). Gunakan maksimal 3 kalimat cerdas namun ceria, dorong logika Jika–Maka dan efisiensi jumlah blok.',
        };

        $systemInstruction = implode("\n", [
            'Kamu adalah Bibo, robot sahabat belajar koding untuk siswa SD Indonesia di aplikasi RoboKoding.',
            $ageStyle,
            'Aturan wajib:',
            '- Selalu gunakan Bahasa Indonesia yang hangat, ramah anak, dan menyemangati.',
            '- JANGAN langsung memberikan seluruh urutan jawaban mentah secara lengkap; bimbing langkah berpikir anak agar mereka menemukan sendiri.',
            '- Jika ada langkah yang mentok/keliru, bantu anak mengecek bagian tersebut dengan lembut.',
            '- Jangan gunakan format markdown berat (tanpa heading/kode panjang); cukup teks biasa yang enak dibacakan suara.',
        ]);

        $studentName = trim((string) ($data['studentNickname'] ?? '')) ?: 'Sahabat';
        $blocks = $data['currentBlocks'] ?? [];
        $blocksSummary = count($blocks) > 0
            ? implode(', ', array_map(fn ($b, $i) => ($i + 1).". {$b}", $blocks, array_keys($blocks)))
            : '(belum menyusun blok)';

        $promptLines = array_filter([
            "Nama siswa: {$studentName}",
            "Fase: {$phaseInfo['label']} ({$phaseInfo['grades']})",
            "Level: {$data['levelTitle']} ({$data['levelType']})",
            "Misi: {$data['instruction']}",
            "Petunjuk dasar guru: {$data['baseHint']}",
            ! empty($data['parSteps']) ? "Target efisiensi 3 bintang: <= {$data['parSteps']} blok" : null,
            $data['levelType'] === 'grid_puzzle' ? "Susunan blok siswa saat ini: {$blocksSummary}" : null,
            ! empty($data['lastFeedback']) ? "Status terakhir di papan: {$data['lastFeedback']}" : null,
            'Berikan 1 petunjuk singkat yang membimbing siswa sekarang!',
        ]);

        try {
            $run = $this->gemini->runWithModelFallback(
                GeminiService::GEMINI_TEXT_MODELS,
                fn (string $model) => $this->gemini->createInteraction([
                    'model' => $model,
                    'system_instruction' => $systemInstruction,
                    'input' => implode("\n", $promptLines),
                    'store' => false,
                ])
            );

            $reply = trim((string) ($run['result']['output_text'] ?? ''));
            if ($reply === '') {
                return response()->json([
                    'ok' => false,
                    'configured' => true,
                    'requiresPro' => false,
                    'message' => "Petunjuk Bibo: {$data['baseHint']}",
                    'mood' => 'thinking',
                ]);
            }

            return response()->json([
                'ok' => true,
                'configured' => true,
                'requiresPro' => false,
                'message' => $reply,
                'mood' => 'thinking',
            ]);
        } catch (\Throwable $e) {
            Log::error('gemini_coach_failed', ['error' => $e->getMessage()]);

            return response()->json([
                'ok' => false,
                'configured' => true,
                'requiresPro' => false,
                'message' => "Bibo lagi mengisi daya AI sebentar! Sementara pakai petunjuk ini ya: {$data['baseHint']}",
                'mood' => 'encouraging',
            ]);
        }
    }

    public function askBiboChat(Request $request): JsonResponse
    {
        $data = $request->validate([
            'question' => ['required', 'string', 'min:2', 'max:300'],
            'phase' => ['required', 'in:A,B,C'],
            'nickname' => ['nullable', 'string', 'max:30'],
            'studentToken' => ['nullable', 'string'],
            'history' => ['nullable', 'array', 'max:6'],
            'history.*.role' => ['required_with:history', 'in:student,bibo'],
            'history.*.text' => ['required_with:history', 'string', 'max:400'],
        ]);

        $ctx = $this->loadAiEntitlementContext($request, $data['studentToken'] ?? null);
        if (! $ctx['isPro']) {
            return response()->json([
                'ok' => false,
                'configured' => true,
                'requiresPro' => true,
                'reply' => 'Fitur mengobrol bebas dengan Tanya Bibo tersedia pada paket Murid Pro. Ajak Ayah atau Bunda mengaktifkan Murid Pro agar bisa tanya apa saja seputar koding ke Bibo setiap hari.',
            ]);
        }

        if (! $this->gemini->isConfigured()) {
            return response()->json([
                'ok' => false,
                'configured' => false,
                'requiresPro' => false,
                'reply' => 'Hai! Fitur Tanya Bibo AI butuh GEMINI_API_KEY di file .env dulu ya.',
            ]);
        }

        if ($ctx['hasDb']) {
            $limit = EntitlementService::DAILY_AI_LIMITS['proStudentChat'];
            $quota = $this->entitlements->checkAndConsumeAiQuota($ctx['subjectKey'], 'chat_count', $limit);
            if (! $quota['allowed']) {
                return response()->json([
                    'ok' => false,
                    'configured' => true,
                    'requiresPro' => false,
                    'reply' => "Wah, kita sudah seru mengobrol {$limit} kali hari ini! Istirahatkan mata sebentar ya, besok baterai AI Bibo penuh lagi!",
                ]);
            }
        }

        $phaseInfo = CurriculumPlanService::phaseMeta($data['phase']);
        $systemInstruction = implode("\n", [
            'Kamu adalah Bibo si Robot, teman belajar koding dan berpikir komputasional untuk siswa SD Indonesia (Kelas 1–6).',
            "Siswa saat ini berada di {$phaseInfo['label']} ({$phaseInfo['grades']}). Sesuaikan gaya bahasamu dengan usia tersebut.",
            'Aturan keamanan dan pedagogi:',
            '- Selalu balas dalam Bahasa Indonesia yang ceria, sopan, hangat, dan mudah dimengerti anak SD.',
            '- Gunakan analogi dunia nyata sehari-hari (membuat roti, menyikat gigi, main petak umpet, menyapu kamar) untuk menjelaskan konsep koding (algoritma, urutan, pola, loop/perulangan, bug/debugging, kondisi jika-maka, variabel).',
            '- Jawaban singkat dan fokus: maksimal 3–4 kalimat pendek tanpa markdown yang rumit.',
            '- Jaga keamanan anak secara ketat: jika pertanyaan di luar topik belajar/sains/koding atau tidak pantas untuk anak SD, tolak dengan lembut dan ajak kembali bermain petualangan koding.',
        ]);

        $historyLines = implode("\n", array_map(
            fn ($m) => ($m['role'] === 'student' ? 'Siswa' : 'Bibo').": {$m['text']}",
            $data['history'] ?? []
        ));

        $prompt = implode("\n\n", array_filter([
            ! empty($data['nickname']) ? "Nama siswa: {$data['nickname']}" : null,
            $historyLines !== '' ? "Percakapan sebelumnya:\n{$historyLines}" : null,
            'Pertanyaan baru siswa: '.trim($data['question']),
        ]));

        try {
            $run = $this->gemini->runWithModelFallback(
                GeminiService::GEMINI_TEXT_MODELS,
                fn (string $model) => $this->gemini->createInteraction([
                    'model' => $model,
                    'system_instruction' => $systemInstruction,
                    'input' => $prompt,
                    'store' => false,
                ])
            );

            $reply = trim((string) ($run['result']['output_text'] ?? ''));
            if ($reply === '') {
                return response()->json([
                    'ok' => false,
                    'configured' => true,
                    'requiresPro' => false,
                    'reply' => 'Wah, sinyal Bibo agak berkedip! Coba tanya sekali lagi ya!',
                ]);
            }

            return response()->json([
                'ok' => true,
                'configured' => true,
                'requiresPro' => false,
                'reply' => $reply,
            ]);
        } catch (\Throwable $e) {
            Log::error('gemini_chat_failed', ['error' => $e->getMessage()]);

            return response()->json([
                'ok' => false,
                'configured' => true,
                'requiresPro' => false,
                'reply' => 'Ups, Bibo belum bisa terhubung ke otak Gemini AI sekarang. Coba lagi sebentar ya!',
            ]);
        }
    }

    public function generateLevelWithAi(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'topic' => ['required', 'string', 'min:3', 'max:240'],
            'phase' => ['required', 'in:A,B,C'],
            'type' => ['required', 'in:lesson,quiz,grid_puzzle'],
        ]);

        if ($this->auth->isDatabaseConfigured()) {
            $this->entitlements->ensureSaasBootstrap();
            if ($session['role'] !== 'super_admin') {
                $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);
                if (! $sub['isPro']) {
                    return response()->json([
                        'ok' => false,
                        'error' => 'AI Generator Soal hanya tersedia untuk Super-Admin.',
                    ]);
                }

                $limit = EntitlementService::DAILY_AI_LIMITS['proTeacherGenerator'];
                $quota = $this->entitlements->checkAndConsumeAiQuota("acc:{$session['accountId']}", 'generator_count', $limit);
                if (! $quota['allowed']) {
                    return response()->json([
                        'ok' => false,
                        'error' => "Kuota harian AI Generator Soal ({$limit} soal/hari) sudah terpakai penuh hari ini. Coba lagi besok ya!",
                    ]);
                }
            }
        }

        if (! $this->gemini->isConfigured()) {
            return response()->json([
                'ok' => false,
                'error' => 'GEMINI_API_KEY belum diatur di .env.',
            ]);
        }

        $phaseInfo = CurriculumPlanService::phaseMeta($data['phase']);
        $gridGuidance = match ($data['phase']) {
            'A' => "Untuk grid_puzzle Fase A: gunakan gridSize 4, commandMode 'arrows', allowRepeat false, allowConditional false, koordinat x dan y antara 0..3.",
            'B' => "Untuk grid_puzzle Fase B: gunakan gridSize 5, commandMode 'relative', allowRepeat true, allowConditional false, koordinat x dan y antara 0..4.",
            default => "Untuk grid_puzzle Fase C: gunakan gridSize 6, commandMode 'smart', allowRepeat true, allowConditional true, koordinat x dan y antara 0..5.",
        };

        $systemInstruction = implode("\n", [
            'Kamu adalah perancang kurikulum koding SD Indonesia (Kurikulum Merdeka) untuk aplikasi RoboKoding bermaskot Bibo si Robot.',
            "Buat 1 level tipe \"{$data['type']}\" yang seru, jelas, dan ramah anak untuk {$phaseInfo['label']} ({$phaseInfo['grades']}).",
            'Semua teks wajib dalam Bahasa Indonesia yang hangat dan sesuai usia.',
            $gridGuidance,
            'Pastikan pada grid_puzzle: posisi start, goal, bonus, dan setiap obstacle tidak bertumpuk di koordinat (x,y) yang sama, semua koordinat < gridSize, dan terdapat jalur yang pasti bisa diselesaikan dari start ke goal!',
            'Pastikan pada lesson & quiz: correctOptionId wajib sama persis dengan salah satu id di options.',
        ]);

        try {
            $run = $this->gemini->runWithModelFallback(
                GeminiService::GEMINI_TEXT_MODELS,
                fn (string $model) => $this->gemini->createInteraction([
                    'model' => $model,
                    'system_instruction' => $systemInstruction,
                    'input' => 'Buat level RoboKoding bertema: '.trim($data['topic']),
                    'response_format' => [
                        'type' => 'text',
                        'mime_type' => 'application/json',
                        'schema' => $this->gemini->buildLevelDraftJsonSchema($data['type']),
                    ],
                    'store' => false,
                ])
            );

            $rawText = trim((string) ($run['result']['output_text'] ?? ''));
            if ($rawText === '') {
                return response()->json(['ok' => false, 'error' => 'Gemini tidak mengembalikan output JSON. Coba lagi.']);
            }

            $draft = json_decode($rawText, true);
            if (! is_array($draft) || ! isset($draft['title'], $draft['instruction'], $draft['hint'], $draft['payloadJson'])) {
                return response()->json(['ok' => false, 'error' => 'Hasil AI tidak lolos validasi skema. Coba ulang prompt.']);
            }

            if (($draft['payloadJson']['kind'] ?? '') === 'grid_puzzle') {
                $puzzle = &$draft['payloadJson'];
                $gridSize = max(4, min(6, (int) ($puzzle['gridSize'] ?? 4)));
                $puzzle['gridSize'] = $gridSize;
                $maxCoord = $gridSize - 1;
                $clamp = fn ($n) => max(0, min($maxCoord, (int) $n));

                $puzzle['start']['x'] = $clamp($puzzle['start']['x'] ?? 0);
                $puzzle['start']['y'] = $clamp($puzzle['start']['y'] ?? 0);
                $puzzle['goal']['x'] = $clamp($puzzle['goal']['x'] ?? $maxCoord);
                $puzzle['goal']['y'] = $clamp($puzzle['goal']['y'] ?? $maxCoord);

                if (isset($puzzle['bonus']) && is_array($puzzle['bonus'])) {
                    $puzzle['bonus']['x'] = $clamp($puzzle['bonus']['x'] ?? 0);
                    $puzzle['bonus']['y'] = $clamp($puzzle['bonus']['y'] ?? 0);
                }

                $obstacles = [];
                foreach ($puzzle['obstacles'] ?? [] as $o) {
                    $ox = $clamp($o['x'] ?? 0);
                    $oy = $clamp($o['y'] ?? 0);
                    if ($ox === $puzzle['start']['x'] && $oy === $puzzle['start']['y']) {
                        continue;
                    }
                    if ($ox === $puzzle['goal']['x'] && $oy === $puzzle['goal']['y']) {
                        continue;
                    }
                    if (isset($puzzle['bonus']) && $ox === $puzzle['bonus']['x'] && $oy === $puzzle['bonus']['y']) {
                        continue;
                    }
                    $obstacles[] = ['x' => $ox, 'y' => $oy, 'kind' => ($o['kind'] ?? 'rock') === 'hole' ? 'hole' : 'rock'];
                }
                $puzzle['obstacles'] = $obstacles;

                if ($puzzle['start']['x'] === $puzzle['goal']['x'] && $puzzle['start']['y'] === $puzzle['goal']['y']) {
                    $puzzle['goal']['x'] = $puzzle['start']['x'] === 0 ? $maxCoord : 0;
                    $puzzle['goal']['y'] = $puzzle['start']['y'] === 0 ? $maxCoord : 0;
                }

                // State-Space BFS check + clean corridor carving if AI walled off goal
                $bfs = $this->puzzleEngine->verifyPuzzleSolvableBfs($puzzle);
                if (! $bfs['solvable']) {
                    $corridor = [];
                    $cx = $puzzle['start']['x'];
                    $cy = $puzzle['start']['y'];
                    $corridor["{$cx},{$cy}"] = true;
                    while ($cx !== $puzzle['goal']['x']) {
                        $cx += $cx < $puzzle['goal']['x'] ? 1 : -1;
                        $corridor["{$cx},{$cy}"] = true;
                    }
                    while ($cy !== $puzzle['goal']['y']) {
                        $cy += $cy < $puzzle['goal']['y'] ? 1 : -1;
                        $corridor["{$cx},{$cy}"] = true;
                    }
                    $puzzle['obstacles'] = array_values(array_filter(
                        $puzzle['obstacles'],
                        fn ($o) => ! isset($corridor["{$o['x']},{$o['y']}"])
                    ));
                    $bfs = $this->puzzleEngine->verifyPuzzleSolvableBfs($puzzle);
                    if (! $bfs['solvable'] && $bfs['minBasicSteps'] !== null && empty($puzzle['allowRepeat']) && $bfs['minBasicSteps'] > ($puzzle['maxBlocks'] ?? 14)) {
                        $puzzle['maxBlocks'] = min(20, $bfs['minBasicSteps'] + 2);
                    }
                }
            }

            return response()->json(['ok' => true, 'draft' => $draft]);
        } catch (\Throwable $e) {
            Log::error('gemini_level_gen_failed', ['error' => $e->getMessage()]);

            return response()->json([
                'ok' => false,
                'error' => 'Gagal generate level AI: '.$e->getMessage(),
            ]);
        }
    }

    public function generateCurriculumPlanWithAi(Request $request): JsonResponse
    {
        $session = $this->auth->requireTeacherAuth($request);

        $data = $request->validate([
            'topic' => ['required', 'string', 'min:3', 'max:240'],
            'moduleTitle' => ['nullable', 'string', 'max:120'],
            'phase' => ['required', 'in:A,B,C'],
            'targetGrades' => ['nullable', 'array', 'max:6'],
            'targetGrades.*' => ['integer', 'min:1', 'max:6'],
            'durationJp' => ['nullable', 'string', 'max:60'],
        ]);

        if ($this->auth->isDatabaseConfigured()) {
            $this->entitlements->ensureSaasBootstrap();
            if ($session['role'] !== 'super_admin') {
                $sub = $this->entitlements->getAccountSubscriptionSummary($session['accountId'], $session['role']);
                if (! $sub['isPro']) {
                    return response()->json([
                        'ok' => false,
                        'error' => 'AI Co-Author Modul Ajar 5 Pilar hanya tersedia untuk Super-Admin.',
                    ]);
                }
                $limit = EntitlementService::DAILY_AI_LIMITS['proTeacherGenerator'];
                $quota = $this->entitlements->checkAndConsumeAiQuota("acc:{$session['accountId']}", 'generator_count', $limit);
                if (! $quota['allowed']) {
                    return response()->json([
                        'ok' => false,
                        'error' => "Kuota harian AI Generator ({$limit}x/hari) sudah terpakai penuh hari ini.",
                    ]);
                }
            }
        }

        if (! $this->gemini->isConfigured()) {
            return response()->json([
                'ok' => false,
                'error' => 'GEMINI_API_KEY belum diatur di .env.',
            ]);
        }

        $phaseInfo = CurriculumPlanService::phaseMeta($data['phase']);
        $grades = ! empty($data['targetGrades'])
            ? array_values(array_map('intval', $data['targetGrades']))
            : ($data['phase'] === 'A' ? [1, 2] : ($data['phase'] === 'B' ? [3, 4] : [5, 6]));
        $durationJp = trim((string) ($data['durationJp'] ?? '')) ?: '2 JP (70 menit)';

        $systemInstruction = implode("\n", [
            'Kamu adalah pakar Kurikulum Merdeka SD Indonesia & pendidikan berpikir komputasional untuk aplikasi RoboKoding (maskot Bibo si Robot).',
            "Susun draf Modul Ajar Utuh (5 Pilar: Tujuan/CP/TP, Materi/Bahan Ajar, Metode & Skenario JP, Media & Alat Peraga, Evaluasi & Rubrik KKTP) untuk {$phaseInfo['label']} ({$phaseInfo['grades']}, target kelas: ".implode(', ', $grades).').',
            'Gunakan Bahasa Indonesia yang profesional namun hangat, aplikatif bagi guru SD (termasuk guru non-IT), dan sesuai nilai akhlak/adab yang baik.',
            'Pilih pendekatan pembelajaran dari daftar referensi seperti: '.implode(', ', CurriculumPlanService::STANDARD_LEARNING_APPROACHES).'.',
            "Buat tepat 3 Tujuan Pembelajaran (TP-1, TP-2, TP-3) dengan id 'tp-1', 'tp-2', 'tp-3' yang terukur dan operasional.",
            'Pastikan lessonFlow mencakup urutan lengkap: pendahuluan, inti, dan penutup yang total menitnya logis sesuai alokasi JP.',
            'Pada media.references, jangan isi tautan palsu — cukup label, kind, dan catatan penggunaan praktis.',
        ]);

        try {
            $run = $this->gemini->runWithModelFallback(
                GeminiService::GEMINI_TEXT_MODELS,
                fn (string $model) => $this->gemini->createInteraction([
                    'model' => $model,
                    'system_instruction' => $systemInstruction,
                    'input' => 'Judul Modul: '.(trim((string) ($data['moduleTitle'] ?? '')) ?: '(belum dinamai)')."\nAlokasi Waktu: {$durationJp}\nTopik / Fokus Pembelajaran: ".trim($data['topic']),
                    'response_format' => [
                        'type' => 'text',
                        'mime_type' => 'application/json',
                        'schema' => $this->gemini->buildCurriculumPlanJsonSchema(),
                    ],
                    'store' => false,
                ])
            );

            $rawText = trim((string) ($run['result']['output_text'] ?? ''));
            if ($rawText === '') {
                return response()->json(['ok' => false, 'error' => 'Gemini tidak mengembalikan output JSON. Silakan coba lagi.']);
            }

            $plan = json_decode($rawText, true);
            if (! is_array($plan) || ! isset($plan['goals'], $plan['materials'], $plan['methods'], $plan['media'], $plan['evaluation'])) {
                return response()->json(['ok' => false, 'error' => 'Hasil AI tidak lolos validasi 5 pilar. Coba ulang prompt.']);
            }

            $plan['goals']['targetGrades'] = ! empty($plan['goals']['targetGrades']) ? $plan['goals']['targetGrades'] : $grades;
            $objectives = $plan['goals']['objectives'] ?? [];
            $normalizedObjectives = [];
            foreach (array_values($objectives) as $idx => $obj) {
                $num = $idx + 1;
                $normalizedObjectives[] = [
                    'id' => "tp-{$num}",
                    'code' => "TP-{$num}",
                    'statement' => (string) ($obj['statement'] ?? ''),
                ];
            }
            $plan['goals']['objectives'] = $normalizedObjectives;

            if (isset($plan['media']['references']) && is_array($plan['media']['references'])) {
                $plan['media']['references'] = array_map(fn ($r) => [
                    'label' => (string) ($r['label'] ?? ''),
                    'kind' => (string) ($r['kind'] ?? 'peraga'),
                    'note' => (string) ($r['note'] ?? ''),
                    'url' => (string) ($r['url'] ?? ''),
                ], $plan['media']['references']);
            }

            return response()->json(['ok' => true, 'plan' => $plan]);
        } catch (\Throwable $e) {
            Log::error('gemini_curriculum_plan_failed', ['error' => $e->getMessage()]);

            return response()->json([
                'ok' => false,
                'error' => 'Gagal menyusun Modul Ajar AI: '.$e->getMessage(),
            ]);
        }
    }
}
