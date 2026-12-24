<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Account extends Model
{
    protected $table = 'accounts';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'pdf_report_config' => 'array',
            'created_at' => 'datetime',
            'last_login_at' => 'datetime',
        ];
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class, 'account_id');
    }

    public function paymentOrders(): HasMany
    {
        return $this->hasMany(PaymentOrder::class, 'account_id');
    }

    public function schoolClasses(): HasMany
    {
        return $this->hasMany(SchoolClass::class, 'teacher_account_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(Student::class, 'parent_account_id');
    }

    public function toPublicArray(): array
    {
        return [
            'id' => $this->id,
            'email' => $this->email,
            'fullName' => $this->full_name,
            'whatsapp' => $this->whatsapp,
            'organizationName' => $this->organization_name,
            'role' => $this->role,
            'familyCode' => $this->family_code,
        ];
    }
}
