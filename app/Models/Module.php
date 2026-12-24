<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Module extends Model
{
    protected $table = 'modules';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'order_index' => 'integer',
            'free_for_grades' => 'array',
            'curriculum_plan_json' => 'array',
            'is_published' => 'boolean',
        ];
    }

    public function levels(): HasMany
    {
        return $this->hasMany(Level::class, 'module_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'phase' => $this->phase,
            'title' => $this->title,
            'description' => $this->description,
            'orderIndex' => (int) $this->order_index,
            'icon' => $this->icon,
            'accessTier' => $this->access_tier,
            'freeForGrades' => is_array($this->free_for_grades) ? array_values(array_map('intval', $this->free_for_grades)) : [],
            'curriculumPlanJson' => $this->curriculum_plan_json,
            'ownerAccountId' => $this->owner_account_id,
            'isPublished' => (bool) $this->is_published,
        ];
    }
}
