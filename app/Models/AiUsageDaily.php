<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiUsageDaily extends Model
{
    protected $table = 'ai_usage_daily';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'tts_count' => 'integer',
            'chat_count' => 'integer',
            'generator_count' => 'integer',
            'updated_at' => 'datetime',
        ];
    }
}
