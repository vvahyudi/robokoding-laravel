<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SchoolClass extends Model
{
    protected $table = 'school_classes';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'grade_hint' => 'integer',
            'allow_self_join' => 'boolean',
            'is_active' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'teacher_account_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'classCode' => $this->class_code,
            'className' => $this->class_name,
            'teacherAccountId' => $this->teacher_account_id,
            'gradeHint' => $this->grade_hint,
            'allowSelfJoin' => (bool) $this->allow_self_join,
            'joinPin' => $this->join_pin,
            'isActive' => (bool) $this->is_active,
            'createdAt' => $this->created_at?->toISOString(),
        ];
    }
}
