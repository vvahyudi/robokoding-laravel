<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentSetting extends Model
{
    protected $table = 'payment_settings';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'updated_at' => 'datetime',
        ];
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'merchantName' => $this->merchant_name,
            'qrisImageUrl' => $this->qris_image_url,
            'qrisInstructions' => $this->qris_instructions,
            'supportWhatsapp' => $this->support_whatsapp,
            'activeProvider' => $this->active_provider,
            'updatedAt' => $this->updated_at?->toISOString(),
        ];
    }
}
