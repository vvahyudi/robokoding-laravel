<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SubscriptionPlan extends Model
{
    protected $table = 'subscription_plans';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'price_idr' => 'integer',
            'duration_days' => 'integer',
            'max_students' => 'integer',
            'features_json' => 'array',
            'order_index' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'targetRole' => $this->target_role,
            'name' => $this->name,
            'description' => $this->description,
            'priceIdr' => (int) $this->price_idr,
            'durationDays' => (int) $this->duration_days,
            'maxStudents' => (int) $this->max_students,
            'featuresJson' => is_array($this->features_json) ? array_values($this->features_json) : [],
            'badgeLabel' => $this->badge_label,
            'orderIndex' => (int) $this->order_index,
            'isActive' => (bool) $this->is_active,
        ];
    }
}
