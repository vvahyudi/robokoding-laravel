<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Level extends Model
{
    protected $table = 'levels';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'order_index' => 'integer',
            'par_steps' => 'integer',
            'payload_json' => 'array',
            'objective_ids' => 'array',
            'is_published' => 'boolean',
        ];
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'moduleId' => $this->module_id,
            'phase' => $this->phase,
            'orderIndex' => (int) $this->order_index,
            'title' => $this->title,
            'type' => $this->type,
            'instruction' => $this->instruction,
            'hint' => $this->hint,
            'parSteps' => $this->par_steps !== null ? (int) $this->par_steps : null,
            'payloadJson' => $this->payload_json,
            'objectiveIds' => is_array($this->objective_ids) ? array_values($this->objective_ids) : [],
            'assessmentRole' => $this->assessment_role ?: 'formative',
            'ownerAccountId' => $this->owner_account_id,
            'isPublished' => (bool) $this->is_published,
        ];
    }
}
