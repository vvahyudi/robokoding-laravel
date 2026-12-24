<?php

namespace App\Services;

class CurriculumPlanService
{
    public const STANDARD_LEARNING_APPROACHES = [
        'Unplugged Coding (Tanpa Layar)',
        'Guided Discovery (Eksplorasi Terbimbing)',
        'Gamifikasi & Misi Interaktif',
        'Pair-Coding (Belajar Berpasangan)',
        'Problem-Based Learning',
        'Demonstrasi & Praktik Langsung',
    ];

    public static function gradeToPhase(int $grade): string
    {
        if ($grade <= 2) {
            return 'A';
        }
        if ($grade <= 4) {
            return 'B';
        }

        return 'C';
    }

    /**
     * @return array{code: string, label: string, grades: string, title: string, tagline: string}
     */
    public static function phaseMeta(string $phase): array
    {
        return match ($phase) {
            'B' => [
                'code' => 'B',
                'label' => 'Fase B',
                'grades' => 'Kelas 3-4 SD',
                'title' => 'Misi Perulangan & Detektif Bug',
                'tagline' => 'Pakai blok Ulangi dan perbaiki langkah Bibo yang keliru.',
            ],
            'C' => [
                'code' => 'C',
                'label' => 'Fase C',
                'grades' => 'Kelas 5-6 SD',
                'title' => 'Logika Pintar & Efisiensi',
                'tagline' => 'Gunakan logika Jika-Maka dan hemat langkah demi 3 bintang.',
            ],
            default => [
                'code' => 'A',
                'label' => 'Fase A',
                'grades' => 'Kelas 1-2 SD',
                'title' => 'Petualangan Arah & Pola',
                'tagline' => 'Susun arah panah dan temukan pola seru bersama Bibo.',
            ],
        };
    }

    public static function buildEmptyCurriculumPlan(string $phase): array
    {
        $defaultGrades = $phase === 'A' ? [1, 2] : ($phase === 'B' ? [3, 4] : [5, 6]);

        return [
            'goals' => [
                'targetGrades' => $defaultGrades,
                'durationJp' => '2 JP (70 menit)',
                'capaianPembelajaran' => '',
                'prerequisites' => [],
                'objectives' => [
                    [
                        'id' => 'tp-1',
                        'code' => 'TP-1',
                        'statement' => 'Memahami konsep inti yang dipelajari pada modul ini.',
                    ],
                ],
                'characterValues' => ['Bernalar Kritis', 'Mandiri', 'Teliti'],
            ],
            'materials' => [
                'coreConcepts' => [],
                'teacherBriefing' => '',
                'glossary' => [],
            ],
            'methods' => [
                'approaches' => ['Guided Discovery (Eksplorasi Terbimbing)'],
                'lessonFlow' => [
                    [
                        'stage' => 'pendahuluan',
                        'durationMinutes' => 10,
                        'title' => 'Doa, Apersepsi & Tujuan Belajar',
                        'teacherAction' => 'Membuka kelas dengan doa, mengaitkan topik dengan keseharian siswa, dan menyampaikan tujuan.',
                        'studentAction' => 'Menjawab pertanyaan pemantik dan menyimak tujuan belajar.',
                    ],
                    [
                        'stage' => 'inti',
                        'durationMinutes' => 45,
                        'title' => 'Eksplorasi Materi & Praktik Misi RoboKoding',
                        'teacherAction' => 'Mendemonstrasikan 1 contoh lalu membimbing siswa menyelesaikan aktivitas interaktif.',
                        'studentAction' => 'Membaca kartu materi, berdiskusi, dan menyelesaikan kuis/misi bersama Bibo.',
                    ],
                    [
                        'stage' => 'penutup',
                        'durationMinutes' => 15,
                        'title' => 'Refleksi, Umpan Balik & Doa Penutup',
                        'teacherAction' => 'Mengulas poin utama, memberi apresiasi usaha siswa, dan menutup pelajaran.',
                        'studentAction' => 'Menceritakan strategi terbaik atau kesalahan yang berhasil diperbaiki.',
                    ],
                ],
                'differentiation' => [
                    'support' => 'Siswa yang masih bingung didampingi mengerjakan contoh langkah demi langkah menggunakan alat peraga.',
                    'enrichment' => 'Siswa yang tuntas cepat ditantang meraih 3 bintang dengan jumlah blok seminimal mungkin.',
                ],
            ],
            'media' => [
                'physicalTools' => [
                    'Proyektor / layar kelas untuk demonstrasi guru',
                    'Perangkat tablet / laptop siswa',
                ],
                'references' => [],
            ],
            'evaluation' => [
                'assessmentSummary' => 'Penilaian gabungan dari ketercapaian latihan formatif (bintang misi) dan ujian praktik terukur.',
                'passingScore' => 75,
                'rubric' => [
                    [
                        'aspect' => 'Pemahaman Konsep & Ketepatan Langkah',
                        'needsGuidance' => 'Masih memerlukan bimbingan penuh untuk setiap langkah.',
                        'developing' => 'Dapat menyelesaikan sebagian tugas dengan bantuan petunjuk guru.',
                        'proficient' => 'Menyelesaikan misi dengan tepat secara mandiri sesuai tujuan.',
                        'exemplary' => 'Menyelesaikan misi dengan langkah paling efisien dan mampu menjelaskan alasannya.',
                    ],
                ],
            ],
        ];
    }
}
