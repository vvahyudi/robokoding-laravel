<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExamResult extends Model
{
    protected $table = 'exam_results';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'grade' => 'integer',
            'duration_seconds' => 'integer',
            'time_taken_seconds' => 'integer',
            'timed_out' => 'boolean',
            'completed_goal' => 'boolean',
            'progress_percent' => 'integer',
            'score' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function level(): BelongsTo
    {
        return $this->belongsTo(Level::class, 'level_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'studentId' => $this->student_id,
            'studentName' => $this->student_name,
            'grade' => (int) $this->grade,
            'phase' => $this->phase,
            'classCode' => $this->class_code ?? 'Mandiri',
            'levelId' => $this->level_id,
            'levelTitle' => $this->level_title,
            'levelType' => $this->level_type,
            'durationSeconds' => (int) $this->duration_seconds,
            'timeTakenSeconds' => (int) $this->time_taken_seconds,
            'timedOut' => (bool) $this->timed_out,
            'completedGoal' => (bool) $this->completed_goal,
            'progressPercent' => (int) $this->progress_percent,
            'score' => (int) $this->score,
            'predicate' => $this->predicate,
            'summaryNote' => $this->summary_note,
            'teacherNote' => $this->teacher_note,
            'createdAt' => $this->created_at?->toISOString(),
        ];
    }
}
