<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GeminiService
{
    public const GEMINI_TEXT_MODEL = 'gemini-4-hydrogen';

    public const GEMINI_TEXT_MODELS = [
        'gemini-4-hydrogen',
        'gemini-3.5-flash-lite',
        'gemini-4-argon',
    ];

    public const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

    public const GEMINI_TTS_MODELS = [
        'gemini-3.8-flash-lite-tts',
        'gemini-3.8-flash-tts',
    ];

    public const MOOD_SPEECH_STYLES = [
        'happy' => 'warm, cheerful, friendly Indonesian narrator voice for elementary school children, clear articulation and comfortable natural pace',
        'cheering' => 'excited, joyful, celebratory Indonesian narrator voice praising a child warmly, clear and natural',
        'thinking' => 'curious, gentle, thoughtful Indonesian teacher voice guiding a child step by step, clear and calm',
        'encouraging' => 'kind, patient, supportive Indonesian companion voice encouraging a child to try again warmly without sounding disappointed',
    ];

    public function getApiKey(): ?string
    {
        $key = trim((string) config('robokoding.gemini_api_key', ''));

        return $key !== '' ? $key : null;
    }

    public function isConfigured(): bool
    {
        return $this->getApiKey() !== null;
    }

    private function isRetryableError(string $msg): bool
    {
        $lower = strtolower($msg);

        return str_contains($msg, '503')
            || str_contains($msg, '429')
            || str_contains($msg, '500')
            || str_contains($lower, 'high demand')
            || str_contains($lower, 'unavailable')
            || str_contains($lower, 'overloaded')
            || str_contains($lower, 'resource_exhausted');
    }

    /**
     * Calls Google Gemini Interactions REST API (`POST /{apiVersion}/interactions`)
     * matching @google/genai SDK wire contract & response extraction.
     *
     * @param  array<string, mixed>  $body
     * @return array{raw: array<string, mixed>, output_text: string, output_audio: array<string, mixed>|null}
     */
    public function createInteraction(array $body, string $apiVersion = 'v1beta'): array
    {
        $apiKey = $this->getApiKey();
        if ($apiKey === null) {
            throw new \RuntimeException('GEMINI_API_KEY belum diatur di .env.');
        }

        $url = "https://generativelanguage.googleapis.com/{$apiVersion}/interactions";
        $response = Http::timeout(45)
            ->withHeaders([
                'x-goog-api-key' => $apiKey,
                'Content-Type' => 'application/json',
                'Accept' => 'application/json',
            ])
            ->post($url, $body);

        if ($response->failed()) {
            throw new \RuntimeException("Gemini API error ({$response->status()}): ".$response->body());
        }

        $json = $response->json();
        if (! is_array($json)) {
            throw new \RuntimeException('Respons Gemini bukan JSON valid.');
        }

        return $this->extractOutputs($json);
    }

    /**
     * Mirrors @google/genai addOutputProperties() extraction over `steps` / `outputs`.
     *
     * @param  array<string, mixed>  $interaction
     * @return array{raw: array<string, mixed>, output_text: string, output_audio: array<string, mixed>|null}
     */
    private function extractOutputs(array $interaction): array
    {
        $steps = $interaction['steps'] ?? null;
        if (! is_array($steps) && is_array($interaction['outputs'] ?? null)) {
            $steps = [['type' => 'model_output', 'content' => $interaction['outputs']]];
        }
        if (! is_array($steps)) {
            $steps = [];
        }

        $textParts = [];
        $collecting = false;
        for ($i = count($steps) - 1; $i >= 0; $i--) {
            $step = $steps[$i];
            if (! is_array($step)) {
                continue;
            }
            $stepType = $step['type'] ?? '';
            if ($stepType === 'user_input') {
                break;
            }
            if ($stepType === 'thought') {
                continue;
            }
            if ($stepType !== 'model_output') {
                if ($collecting) {
                    break;
                }
                continue;
            }
            $content = $step['content'] ?? null;
            if (! is_array($content)) {
                continue;
            }
            for ($j = count($content) - 1; $j >= 0; $j--) {
                $item = $content[$j];
                if (is_array($item) && ($item['type'] ?? '') === 'text') {
                    $collecting = true;
                    $textParts[] = (string) ($item['text'] ?? '');
                } elseif ($collecting) {
                    break 2;
                }
            }
        }

        $outputAudio = null;
        for ($i = count($steps) - 1; $i >= 0; $i--) {
            $step = $steps[$i];
            if (! is_array($step)) {
                continue;
            }
            if (($step['type'] ?? '') === 'user_input') {
                break;
            }
            if (($step['type'] ?? '') === 'model_output' && is_array($step['content'] ?? null)) {
                for ($j = count($step['content']) - 1; $j >= 0; $j--) {
                    $item = $step['content'][$j];
                    if (is_array($item) && ($item['type'] ?? '') === 'audio' && $outputAudio === null) {
                        $outputAudio = $item;
                    }
                }
            }
        }

        return [
            'raw' => $interaction,
            'output_text' => implode('', array_reverse($textParts)),
            'output_audio' => $outputAudio,
        ];
    }

    /**
     * @param  array<int, string>  $models
     * @param  callable(string): array<string, mixed>  $fn
     * @return array{result: array<string, mixed>, modelUsed: string}
     */
    public function runWithModelFallback(array $models, callable $fn): array
    {
        $lastError = null;
        $count = count($models);
        foreach ($models as $i => $model) {
            try {
                return [
                    'result' => $fn($model),
                    'modelUsed' => $model,
                ];
            } catch (\Throwable $e) {
                $lastError = $e;
                $hasNext = $i < $count - 1;
                if (! $hasNext || ! $this->isRetryableError($e->getMessage())) {
                    throw $e;
                }
                Log::warning('gemini_model_fallback', [
                    'failedModel' => $model,
                    'nextModel' => $models[$i + 1] ?? null,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        throw $lastError ?? new \RuntimeException('Semua model Gemini sedang sibuk.');
    }

    /**
     * @return array<string, mixed>
     */
    public function buildLevelDraftJsonSchema(string $type): array
    {
        if ($type === 'lesson') {
            return [
                'type' => 'object',
                'properties' => [
                    'title' => ['type' => 'string'],
                    'instruction' => ['type' => 'string'],
                    'hint' => ['type' => 'string'],
                    'parSteps' => ['type' => ['integer', 'null']],
                    'payloadJson' => [
                        'type' => 'object',
                        'properties' => [
                            'kind' => ['type' => 'string', 'enum' => ['lesson']],
                            'cards' => [
                                'type' => 'array',
                                'minItems' => 2,
                                'maxItems' => 4,
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'id' => ['type' => 'string'],
                                        'title' => ['type' => 'string'],
                                        'body' => ['type' => 'string'],
                                        'illustration' => [
                                            'type' => 'string',
                                            'enum' => ['sequence', 'arrows', 'loop', 'bug', 'condition', 'robot-star', 'steps', 'battery', 'variable'],
                                        ],
                                        'biboMood' => [
                                            'type' => 'string',
                                            'enum' => ['happy', 'thinking', 'cheering', 'encouraging'],
                                        ],
                                        'callout' => ['type' => 'string'],
                                    ],
                                    'required' => ['id', 'title', 'body', 'illustration', 'biboMood'],
                                ],
                            ],
                            'quickCheck' => [
                                'type' => 'object',
                                'properties' => [
                                    'question' => ['type' => 'string'],
                                    'options' => [
                                        'type' => 'array',
                                        'minItems' => 3,
                                        'maxItems' => 3,
                                        'items' => [
                                            'type' => 'object',
                                            'properties' => [
                                                'id' => ['type' => 'string'],
                                                'label' => ['type' => 'string'],
                                                'emoji' => ['type' => 'string'],
                                            ],
                                            'required' => ['id', 'label', 'emoji'],
                                        ],
                                    ],
                                    'correctOptionId' => ['type' => 'string'],
                                    'successFeedback' => ['type' => 'string'],
                                    'retryFeedback' => ['type' => 'string'],
                                ],
                                'required' => ['question', 'options', 'correctOptionId', 'successFeedback', 'retryFeedback'],
                            ],
                        ],
                        'required' => ['kind', 'cards', 'quickCheck'],
                    ],
                ],
                'required' => ['title', 'instruction', 'hint', 'parSteps', 'payloadJson'],
            ];
        }

        if ($type === 'quiz') {
            return [
                'type' => 'object',
                'properties' => [
                    'title' => ['type' => 'string'],
                    'instruction' => ['type' => 'string'],
                    'hint' => ['type' => 'string'],
                    'parSteps' => ['type' => ['integer', 'null']],
                    'payloadJson' => [
                        'type' => 'object',
                        'properties' => [
                            'kind' => ['type' => 'string', 'enum' => ['quiz']],
                            'format' => ['type' => 'string', 'enum' => ['visual_choice']],
                            'questions' => [
                                'type' => 'array',
                                'minItems' => 2,
                                'maxItems' => 3,
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'id' => ['type' => 'string'],
                                        'prompt' => ['type' => 'string'],
                                        'visualSequence' => [
                                            'type' => 'array',
                                            'items' => [
                                                'type' => 'object',
                                                'properties' => [
                                                    'label' => ['type' => 'string'],
                                                    'color' => ['type' => 'string'],
                                                    'shape' => [
                                                        'type' => 'string',
                                                        'enum' => ['circle', 'square', 'triangle', 'star', 'arrow-right', 'arrow-up', 'arrow-down', 'arrow-left', 'question'],
                                                    ],
                                                ],
                                                'required' => ['label', 'color', 'shape'],
                                            ],
                                        ],
                                        'options' => [
                                            'type' => 'array',
                                            'minItems' => 3,
                                            'maxItems' => 3,
                                            'items' => [
                                                'type' => 'object',
                                                'properties' => [
                                                    'id' => ['type' => 'string'],
                                                    'label' => ['type' => 'string'],
                                                    'emoji' => ['type' => 'string'],
                                                ],
                                                'required' => ['id', 'label', 'emoji'],
                                            ],
                                        ],
                                        'correctOptionId' => ['type' => 'string'],
                                        'explanation' => ['type' => 'string'],
                                    ],
                                    'required' => ['id', 'prompt', 'options', 'correctOptionId', 'explanation'],
                                ],
                            ],
                        ],
                        'required' => ['kind', 'format', 'questions'],
                    ],
                ],
                'required' => ['title', 'instruction', 'hint', 'parSteps', 'payloadJson'],
            ];
        }

        // grid_puzzle
        return [
            'type' => 'object',
            'properties' => [
                'title' => ['type' => 'string'],
                'instruction' => ['type' => 'string'],
                'hint' => ['type' => 'string'],
                'parSteps' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 12],
                'payloadJson' => [
                    'type' => 'object',
                    'properties' => [
                        'kind' => ['type' => 'string', 'enum' => ['grid_puzzle']],
                        'gridSize' => ['type' => 'integer', 'minimum' => 4, 'maximum' => 6],
                        'commandMode' => ['type' => 'string', 'enum' => ['arrows', 'relative', 'smart']],
                        'start' => [
                            'type' => 'object',
                            'properties' => [
                                'x' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                                'y' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                                'dir' => ['type' => 'string', 'enum' => ['N', 'E', 'S', 'W']],
                            ],
                            'required' => ['x', 'y', 'dir'],
                        ],
                        'goal' => [
                            'type' => 'object',
                            'properties' => [
                                'x' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                                'y' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                            ],
                            'required' => ['x', 'y'],
                        ],
                        'goalKind' => ['type' => 'string', 'enum' => ['battery', 'star']],
                        'obstacles' => [
                            'type' => 'array',
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'x' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                                    'y' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                                    'kind' => ['type' => 'string', 'enum' => ['rock', 'hole']],
                                ],
                                'required' => ['x', 'y', 'kind'],
                            ],
                        ],
                        'bonus' => [
                            'type' => 'object',
                            'properties' => [
                                'x' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                                'y' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 5],
                            ],
                            'required' => ['x', 'y'],
                        ],
                        'allowRepeat' => ['type' => 'boolean'],
                        'allowConditional' => ['type' => 'boolean'],
                        'maxBlocks' => ['type' => 'integer', 'minimum' => 4, 'maximum' => 16],
                    ],
                    'required' => [
                        'kind', 'gridSize', 'commandMode', 'start', 'goal', 'goalKind',
                        'obstacles', 'allowRepeat', 'allowConditional', 'maxBlocks',
                    ],
                ],
            ],
            'required' => ['title', 'instruction', 'hint', 'parSteps', 'payloadJson'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function buildCurriculumPlanJsonSchema(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'goals' => [
                    'type' => 'object',
                    'properties' => [
                        'targetGrades' => ['type' => 'array', 'items' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 6]],
                        'durationJp' => ['type' => 'string'],
                        'capaianPembelajaran' => ['type' => 'string'],
                        'prerequisites' => ['type' => 'array', 'items' => ['type' => 'string']],
                        'objectives' => [
                            'type' => 'array',
                            'minItems' => 2,
                            'maxItems' => 4,
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'id' => ['type' => 'string'],
                                    'code' => ['type' => 'string'],
                                    'statement' => ['type' => 'string'],
                                ],
                                'required' => ['id', 'code', 'statement'],
                            ],
                        ],
                        'characterValues' => ['type' => 'array', 'items' => ['type' => 'string']],
                    ],
                    'required' => ['targetGrades', 'durationJp', 'capaianPembelajaran', 'prerequisites', 'objectives', 'characterValues'],
                ],
                'materials' => [
                    'type' => 'object',
                    'properties' => [
                        'coreConcepts' => ['type' => 'array', 'minItems' => 2, 'maxItems' => 5, 'items' => ['type' => 'string']],
                        'teacherBriefing' => ['type' => 'string'],
                        'glossary' => [
                            'type' => 'array',
                            'minItems' => 2,
                            'maxItems' => 5,
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'term' => ['type' => 'string'],
                                    'meaning' => ['type' => 'string'],
                                ],
                                'required' => ['term', 'meaning'],
                            ],
                        ],
                    ],
                    'required' => ['coreConcepts', 'teacherBriefing', 'glossary'],
                ],
                'methods' => [
                    'type' => 'object',
                    'properties' => [
                        'approaches' => ['type' => 'array', 'minItems' => 1, 'maxItems' => 4, 'items' => ['type' => 'string']],
                        'lessonFlow' => [
                            'type' => 'array',
                            'minItems' => 3,
                            'maxItems' => 4,
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'stage' => ['type' => 'string', 'enum' => ['pendahuluan', 'inti', 'penutup']],
                                    'durationMinutes' => ['type' => 'integer', 'minimum' => 5, 'maximum' => 90],
                                    'title' => ['type' => 'string'],
                                    'teacherAction' => ['type' => 'string'],
                                    'studentAction' => ['type' => 'string'],
                                ],
                                'required' => ['stage', 'durationMinutes', 'title', 'teacherAction', 'studentAction'],
                            ],
                        ],
                        'differentiation' => [
                            'type' => 'object',
                            'properties' => [
                                'support' => ['type' => 'string'],
                                'enrichment' => ['type' => 'string'],
                            ],
                            'required' => ['support', 'enrichment'],
                        ],
                    ],
                    'required' => ['approaches', 'lessonFlow', 'differentiation'],
                ],
                'media' => [
                    'type' => 'object',
                    'properties' => [
                        'physicalTools' => ['type' => 'array', 'minItems' => 2, 'maxItems' => 5, 'items' => ['type' => 'string']],
                        'references' => [
                            'type' => 'array',
                            'minItems' => 1,
                            'maxItems' => 3,
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'label' => ['type' => 'string'],
                                    'kind' => ['type' => 'string', 'enum' => ['lkpd', 'video', 'slide', 'peraga']],
                                    'note' => ['type' => 'string'],
                                ],
                                'required' => ['label', 'kind', 'note'],
                            ],
                        ],
                    ],
                    'required' => ['physicalTools', 'references'],
                ],
                'evaluation' => [
                    'type' => 'object',
                    'properties' => [
                        'assessmentSummary' => ['type' => 'string'],
                        'passingScore' => ['type' => 'integer', 'minimum' => 65, 'maximum' => 90],
                        'rubric' => [
                            'type' => 'array',
                            'minItems' => 2,
                            'maxItems' => 3,
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'aspect' => ['type' => 'string'],
                                    'needsGuidance' => ['type' => 'string'],
                                    'developing' => ['type' => 'string'],
                                    'proficient' => ['type' => 'string'],
                                    'exemplary' => ['type' => 'string'],
                                ],
                                'required' => ['aspect', 'needsGuidance', 'developing', 'proficient', 'exemplary'],
                            ],
                        ],
                    ],
                    'required' => ['assessmentSummary', 'passingScore', 'rubric'],
                ],
            ],
            'required' => ['goals', 'materials', 'methods', 'media', 'evaluation'],
        ];
    }
}
