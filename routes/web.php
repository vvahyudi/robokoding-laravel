<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AdventureController;
use App\Http\Controllers\Api\AiController;
use App\Http\Controllers\Api\BillingController;
use App\Http\Controllers\Api\ExamController;
use App\Http\Controllers\Api\StudentController;
use App\Http\Controllers\Api\TeacherController;
use App\Http\Controllers\PageController;
use Illuminate\Support\Facades\Route;

// ─── Inertia SPA Pages ────────────────────────────────────────────────────────

Route::get('/', [PageController::class, 'home'])->name('home');
Route::get('/petualangan', [PageController::class, 'petualangan'])->name('petualangan');
Route::get('/main/{levelId}', [PageController::class, 'mainLevel'])->name('main.level');
Route::get('/ujian', [PageController::class, 'ujian'])->name('ujian');
Route::get('/guru', [PageController::class, 'guruRedirect'])->name('guru.redirect');
Route::get('/murid', [PageController::class, 'murid'])->name('murid');
Route::get('/kurikulum', [PageController::class, 'kurikulum'])->name('kurikulum');
Route::get('/akun', [PageController::class, 'akun'])->name('akun');
Route::get('/berlangganan', [PageController::class, 'berlangganan'])->name('berlangganan');
Route::get('/admin', [PageController::class, 'admin'])->name('admin');

// ─── Internal App JSON Endpoints (CSRF & HttpOnly Cookie Protected) ───────────

Route::prefix('api/rk')->group(function () {
    // System & AI status
    Route::get('/system-status', [StudentController::class, 'systemStatus']);
    Route::get('/ai-status', [AiController::class, 'getAiStatus']);

    // Students
    Route::post('/students', [StudentController::class, 'createStudent']);
    Route::get('/students/by-token', [StudentController::class, 'getStudentByToken']);
    Route::post('/students/verify-tokens', [StudentController::class, 'verifyStudentTokens']);
    Route::post('/students/grade', [StudentController::class, 'updateStudentGrade']);

    // Adventure Hub & Gameplay
    Route::get('/adventure-hub', [AdventureController::class, 'getAdventureHub']);
    Route::get('/levels/{levelId}', [AdventureController::class, 'getLevelDetail']);
    Route::post('/progress', [AdventureController::class, 'saveProgress']);

    // Teacher & Curriculum
    Route::get('/teacher/session', [TeacherController::class, 'getTeacherSession']);
    Route::post('/teacher/login', [TeacherController::class, 'loginTeacher']);
    Route::post('/teacher/logout', [TeacherController::class, 'logoutTeacher']);
    Route::get('/teacher/students-workspace', [TeacherController::class, 'getStudentsWorkspace']);
    Route::get('/teacher/curriculum-workspace', [TeacherController::class, 'getCurriculumWorkspace']);
    Route::get('/teacher/dashboard', [TeacherController::class, 'getTeacherDashboardData']);
    Route::post('/teacher/modules', [TeacherController::class, 'upsertModule']);
    Route::post('/teacher/modules/curriculum-plan', [TeacherController::class, 'updateModuleCurriculumPlan']);
    Route::post('/teacher/levels', [TeacherController::class, 'upsertLevel']);
    Route::post('/teacher/levels/publish', [TeacherController::class, 'toggleLevelPublish']);
    Route::post('/teacher/levels/delete', [TeacherController::class, 'deleteLevel']);
    Route::post('/teacher/students/delete', [TeacherController::class, 'deleteStudents']);

    // Practical Exam Station (/ujian)
    Route::get('/exam/station', [ExamController::class, 'getExamStationData']);
    Route::post('/exam/results', [ExamController::class, 'saveExamResult']);
    Route::post('/exam/results/note', [ExamController::class, 'updateExamTeacherNote']);
    Route::post('/exam/results/delete', [ExamController::class, 'deleteExamResult']);

    // SaaS Accounts, Family Code, School Classes & PDF Settings
    Route::get('/account/current', [AccountController::class, 'getCurrentAccount']);
    Route::post('/account/register', [AccountController::class, 'registerAccount']);
    Route::post('/account/login', [AccountController::class, 'loginAccount']);
    Route::post('/account/logout', [AccountController::class, 'logoutAccount']);
    Route::post('/account/claim-students', [AccountController::class, 'claimLocalStudents']);
    Route::post('/account/unlink-child', [AccountController::class, 'unlinkChildProfile']);
    Route::post('/account/redeem-family-code', [AccountController::class, 'redeemFamilyCode']);
    Route::post('/classes', [AccountController::class, 'createSchoolClass']);
    Route::post('/classes/toggle', [AccountController::class, 'toggleSchoolClass']);
    Route::post('/classes/join-policy', [AccountController::class, 'updateSchoolClassJoinPolicy']);
    Route::get('/pdf-config', [AccountController::class, 'getPdfReportConfig']);
    Route::post('/pdf-config', [AccountController::class, 'savePdfReportConfig']);

    // Pricing & QRIS Orders
    Route::get('/pricing', [BillingController::class, 'getPricingCatalog']);
    Route::post('/orders', [BillingController::class, 'createPaymentOrder']);
    Route::post('/orders/mark-submitted', [BillingController::class, 'markPaymentSubmitted']);

    // Super-Admin Console (/admin)
    Route::get('/admin/dashboard', [AdminController::class, 'getSuperAdminDashboard']);
    Route::post('/admin/orders/verify', [AdminController::class, 'verifyPaymentOrder']);
    Route::post('/admin/orders/reject', [AdminController::class, 'rejectPaymentOrder']);
    Route::post('/admin/payment-settings', [AdminController::class, 'updatePaymentSettings']);
    Route::post('/admin/plans', [AdminController::class, 'updateSubscriptionPlan']);
    Route::post('/admin/module-access', [AdminController::class, 'updateModuleAccess']);

    // Gemini AI & Natural Voice-Over
    Route::post('/ai/tts', [AiController::class, 'synthesizeSpeech']);
    Route::post('/ai/coach', [AiController::class, 'askBiboCoach']);
    Route::post('/ai/chat', [AiController::class, 'askBiboChat']);
    Route::post('/ai/generate-level', [AiController::class, 'generateLevelWithAi']);
    Route::post('/ai/generate-curriculum-plan', [AiController::class, 'generateCurriculumPlanWithAi']);
});

Route::fallback([PageController::class, 'notFound']);
