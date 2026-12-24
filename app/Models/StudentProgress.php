<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentProgress extends Model
{
    protected $table = 'student_progress';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'completed' => 'boolean',
            'stars' => 'integer',
            'attempts' => 'integer',
            'best_steps' => 'integer',
            'updated_at' => 'datetime',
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
            'levelId' => $this->level_id,
            'completed' => (bool) $this->completed,
            'stars' => (int) $this->stars,
            'attempts' => (int) $this->attempts,
            'bestSteps' => $this->best_steps !== null ? (int) $this->best_steps : null,
            'updatedAt' => $this->updated_at?->toISOString(),
        ];
    }
}
