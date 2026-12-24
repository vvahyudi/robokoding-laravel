<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Student extends Model
{
    protected $table = 'students';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'grade' => 'integer',
            'created_at' => 'datetime',
            'last_active_at' => 'datetime',
        ];
    }

    public function parentAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'parent_account_id');
    }

    public function progress(): HasMany
    {
        return $this->hasMany(StudentProgress::class, 'student_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'token' => $this->token,
            'nickname' => $this->nickname,
            'avatarId' => $this->avatar_id,
            'grade' => (int) $this->grade,
            'phase' => $this->phase,
            'classCode' => $this->class_code,
            'parentAccountId' => $this->parent_account_id,
            'createdAt' => $this->created_at?->toISOString(),
            'lastActiveAt' => $this->last_active_at?->toISOString(),
        ];
    }
}
