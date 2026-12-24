<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RateLimit extends Model
{
    protected $table = 'rate_limits';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'count' => 'integer',
            'window_start' => 'datetime',
            'locked_until' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }
}
