<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Non-destructive, idempotent schema creation matching the exact RoboKoding
     * PostgreSQL (Neon) schema. Safe to run on both fresh SQLite/PostgreSQL
     * databases and existing production Neon databases.
     */
    public function up(): void
    {
        if (! Schema::hasTable('accounts')) {
            Schema::create('accounts', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('email')->unique();
                $table->text('password_hash');
                $table->text('full_name');
                $table->text('whatsapp')->nullable();
                $table->text('organization_name')->nullable();
                $table->text('role')->default('parent');
                $table->text('family_code')->nullable()->unique();
                $table->jsonb('pdf_report_config')->nullable();
                $table->timestampTz('created_at')->useCurrent();
                $table->timestampTz('last_login_at')->useCurrent();
            });
        }

        if (! Schema::hasTable('subscription_plans')) {
            Schema::create('subscription_plans', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('code')->unique();
                $table->text('target_role')->default('parent');
                $table->text('name');
                $table->text('description');
                $table->integer('price_idr');
                $table->integer('duration_days');
                $table->integer('max_students')->default(3);
                $table->jsonb('features_json')->default('[]');
                $table->text('badge_label')->nullable();
                $table->integer('order_index')->default(1);
                $table->boolean('is_active')->default(true);
            });
        }

        if (! Schema::hasTable('subscriptions')) {
            Schema::create('subscriptions', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('account_id');
                $table->text('plan_id')->nullable();
                $table->text('status')->default('active');
                $table->integer('max_students')->default(3);
                $table->timestampTz('current_period_start')->useCurrent();
                $table->timestampTz('current_period_end');
                $table->timestampTz('created_at')->useCurrent();
                $table->timestampTz('updated_at')->useCurrent();

                $table->foreign('account_id')->references('id')->on('accounts')->cascadeOnDelete();
                $table->foreign('plan_id')->references('id')->on('subscription_plans')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('payment_orders')) {
            Schema::create('payment_orders', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('invoice_number')->unique();
                $table->text('account_id');
                $table->text('plan_id');
                $table->text('provider')->default('shopeepay_manual');
                $table->integer('base_amount_idr');
                $table->integer('unique_code');
                $table->integer('total_amount_idr');
                $table->text('status')->default('pending');
                $table->text('payer_name')->nullable();
                $table->text('payer_note')->nullable();
                $table->text('external_ref')->nullable();
                $table->text('verified_by_account_id')->nullable();
                $table->timestampTz('expires_at');
                $table->timestampTz('paid_at')->nullable();
                $table->timestampTz('created_at')->useCurrent();

                $table->foreign('account_id')->references('id')->on('accounts')->cascadeOnDelete();
                $table->foreign('plan_id')->references('id')->on('subscription_plans')->restrictOnDelete();
                $table->foreign('verified_by_account_id')->references('id')->on('accounts')->nullOnDelete();
            });

            if (DB::getDriverName() === 'pgsql') {
                DB::statement(
                    "CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_active_unique_code_idx ON payment_orders (base_amount_idr, unique_code) WHERE status IN ('pending', 'waiting_verification') AND unique_code > 0"
                );
                DB::statement(
                    'CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_provider_ext_ref_idx ON payment_orders (provider, external_ref) WHERE external_ref IS NOT NULL'
                );
            }
        }

        if (! Schema::hasTable('payment_settings')) {
            Schema::create('payment_settings', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('merchant_name')->default('RoboKoding Indonesia');
                $table->text('qris_image_url')->nullable();
                $table->text('qris_instructions')->default(
                    'Scan kode QRIS di atas melalui aplikasi ShopeePay, GoPay, OVO, DANA, atau Mobile Banking. Pastikan transfer TEPAT hingga 3 digit kode unik terakhir agar mudah diverifikasi.'
                );
                $table->text('support_whatsapp')->nullable();
                $table->text('active_provider')->default('shopeepay_manual');
                $table->timestampTz('updated_at')->useCurrent();
            });
        }

        if (! Schema::hasTable('school_classes')) {
            Schema::create('school_classes', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('class_code')->unique();
                $table->text('class_name');
                $table->text('teacher_account_id');
                $table->integer('grade_hint')->nullable();
                $table->boolean('allow_self_join')->default(false);
                $table->text('join_pin')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestampTz('created_at')->useCurrent();

                $table->foreign('teacher_account_id')->references('id')->on('accounts')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('rate_limits')) {
            Schema::create('rate_limits', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->integer('count')->default(0);
                $table->timestampTz('window_start')->useCurrent();
                $table->timestampTz('locked_until')->nullable();
                $table->timestampTz('updated_at')->useCurrent();
            });
        }

        if (! Schema::hasTable('ai_usage_daily')) {
            Schema::create('ai_usage_daily', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('subject_key');
                $table->text('usage_date');
                $table->integer('tts_count')->default(0);
                $table->integer('chat_count')->default(0);
                $table->integer('generator_count')->default(0);
                $table->timestampTz('updated_at')->useCurrent();

                $table->unique(['subject_key', 'usage_date'], 'ai_usage_daily_subject_date_idx');
            });
        }

        if (! Schema::hasTable('students')) {
            Schema::create('students', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('token')->unique();
                $table->text('nickname');
                $table->text('avatar_id')->default('bibo-sky');
                $table->integer('grade');
                $table->text('phase');
                $table->text('class_code')->nullable();
                $table->text('parent_account_id')->nullable();
                $table->timestampTz('created_at')->useCurrent();
                $table->timestampTz('last_active_at')->useCurrent();

                $table->foreign('parent_account_id')->references('id')->on('accounts')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('modules')) {
            Schema::create('modules', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('slug')->unique();
                $table->text('phase');
                $table->text('title');
                $table->text('description');
                $table->integer('order_index')->default(1);
                $table->text('icon')->default('rocket');
                $table->text('access_tier')->default('pro');
                $table->jsonb('free_for_grades')->default('[]');
                $table->jsonb('curriculum_plan_json')->nullable();
                $table->text('owner_account_id')->nullable();
                $table->boolean('is_published')->default(true);

                $table->foreign('owner_account_id')->references('id')->on('accounts')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('levels')) {
            Schema::create('levels', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('module_id');
                $table->text('phase');
                $table->integer('order_index')->default(1);
                $table->text('title');
                $table->text('type');
                $table->text('instruction');
                $table->text('hint');
                $table->integer('par_steps')->nullable();
                $table->jsonb('payload_json');
                $table->jsonb('objective_ids')->default('[]');
                $table->text('assessment_role')->default('formative');
                $table->text('owner_account_id')->nullable();
                $table->boolean('is_published')->default(true);

                $table->foreign('module_id')->references('id')->on('modules')->cascadeOnDelete();
                $table->foreign('owner_account_id')->references('id')->on('accounts')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('student_progress')) {
            Schema::create('student_progress', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('student_id');
                $table->text('level_id');
                $table->boolean('completed')->default(false);
                $table->integer('stars')->default(0);
                $table->integer('attempts')->default(0);
                $table->integer('best_steps')->nullable();
                $table->timestampTz('updated_at')->useCurrent();

                $table->unique(['student_id', 'level_id'], 'student_progress_student_level_idx');
                $table->foreign('student_id')->references('id')->on('students')->cascadeOnDelete();
                $table->foreign('level_id')->references('id')->on('levels')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('exam_results')) {
            Schema::create('exam_results', function (Blueprint $table) {
                $table->text('id')->primary();
                $table->text('student_id')->nullable();
                $table->text('student_name');
                $table->integer('grade');
                $table->text('phase');
                $table->text('class_code')->nullable();
                $table->text('teacher_account_id')->nullable();
                $table->text('level_id');
                $table->text('level_title');
                $table->text('level_type');
                $table->integer('duration_seconds')->default(120);
                $table->integer('time_taken_seconds');
                $table->boolean('timed_out')->default(false);
                $table->boolean('completed_goal')->default(false);
                $table->integer('progress_percent')->default(0);
                $table->integer('score')->default(0);
                $table->text('predicate')->default('D');
                $table->text('summary_note');
                $table->text('teacher_note')->nullable();
                $table->timestampTz('created_at')->useCurrent();

                $table->foreign('student_id')->references('id')->on('students')->nullOnDelete();
                $table->foreign('teacher_account_id')->references('id')->on('accounts')->nullOnDelete();
                $table->foreign('level_id')->references('id')->on('levels')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        // Intentionally left empty to protect production Neon PostgreSQL data
        // from accidental destructive rollback.
    }
};
