<?php

namespace Database\Seeders;

use App\Services\EntitlementService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RoboKodingSeeder extends Seeder
{
    public function run(): void
    {
        $dataDir = database_path('seeders/data');

        $plans = json_decode((string) file_get_contents($dataDir.'/subscription_plans.json'), true) ?: [];
        $modules = json_decode((string) file_get_contents($dataDir.'/modules.json'), true) ?: [];
        $levels = json_decode((string) file_get_contents($dataDir.'/levels.json'), true) ?: [];
        $curriculumPlans = json_decode((string) file_get_contents($dataDir.'/curriculum_plans.json'), true) ?: [];
        $levelAlignment = json_decode((string) file_get_contents($dataDir.'/level_alignment.json'), true) ?: [];

        foreach ($plans as $plan) {
            DB::table('subscription_plans')->insertOrIgnore([
                'id' => $plan['id'],
                'code' => $plan['code'],
                'target_role' => $plan['targetRole'] ?? 'parent',
                'name' => $plan['name'],
                'description' => $plan['description'],
                'price_idr' => $plan['priceIdr'],
                'duration_days' => $plan['durationDays'],
                'max_students' => $plan['maxStudents'] ?? 3,
                'features_json' => json_encode($plan['featuresJson'] ?? [], JSON_UNESCAPED_UNICODE),
                'badge_label' => $plan['badgeLabel'] ?? null,
                'order_index' => $plan['orderIndex'] ?? 1,
                'is_active' => $plan['isActive'] ?? true,
            ]);
        }

        foreach ($modules as $mod) {
            $planJson = $curriculumPlans[$mod['id']] ?? null;
            DB::table('modules')->insertOrIgnore([
                'id' => $mod['id'],
                'slug' => $mod['slug'],
                'phase' => $mod['phase'],
                'title' => $mod['title'],
                'description' => $mod['description'],
                'order_index' => $mod['orderIndex'] ?? 1,
                'icon' => $mod['icon'] ?? 'rocket',
                'access_tier' => $mod['accessTier'] ?? 'pro',
                'free_for_grades' => json_encode($mod['freeForGrades'] ?? [], JSON_UNESCAPED_UNICODE),
                'curriculum_plan_json' => $planJson !== null ? json_encode($planJson, JSON_UNESCAPED_UNICODE) : null,
                'owner_account_id' => null,
                'is_published' => $mod['isPublished'] ?? true,
            ]);
        }

        foreach ($levels as $lvl) {
            $align = $levelAlignment[$lvl['id']] ?? null;
            DB::table('levels')->insertOrIgnore([
                'id' => $lvl['id'],
                'module_id' => $lvl['moduleId'],
                'phase' => $lvl['phase'],
                'order_index' => $lvl['orderIndex'] ?? 1,
                'title' => $lvl['title'],
                'type' => $lvl['type'],
                'instruction' => $lvl['instruction'],
                'hint' => $lvl['hint'],
                'par_steps' => $lvl['parSteps'] ?? null,
                'payload_json' => json_encode($lvl['payloadJson'], JSON_UNESCAPED_UNICODE),
                'objective_ids' => json_encode($align['objectiveIds'] ?? [], JSON_UNESCAPED_UNICODE),
                'assessment_role' => $align['assessmentRole'] ?? 'formative',
                'owner_account_id' => null,
                'is_published' => $lvl['isPublished'] ?? true,
            ]);
        }

        app(EntitlementService::class)->ensureSaasBootstrap(true);
    }
}
