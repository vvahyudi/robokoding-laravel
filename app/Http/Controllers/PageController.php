<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PageController extends Controller
{
    public function home(): Response
    {
        return Inertia::render('Home');
    }

    public function petualangan(): Response
    {
        return Inertia::render('Petualangan');
    }

    public function mainLevel(Request $request, string $levelId): Response
    {
        $rawGrade = $request->query('grade');
        $grade = is_numeric($rawGrade) && (int) $rawGrade >= 1 && (int) $rawGrade <= 6
            ? (int) $rawGrade
            : null;

        return Inertia::render('MainLevel', [
            'levelId' => $levelId,
            'guestGradeParam' => $grade,
        ]);
    }

    public function ujian(): Response
    {
        return Inertia::render('Ujian');
    }

    public function guruRedirect(Request $request): RedirectResponse
    {
        $rawTab = $request->query('tab');
        if ($rawTab === 'curriculum' || $rawTab === 'kurikulum') {
            return redirect('/kurikulum', 307);
        }
        if ($rawTab === 'exams') {
            return redirect('/murid?tab=exams', 307);
        }

        return redirect('/admin', 307);
    }

    public function murid(Request $request): Response
    {
        $tab = $request->query('tab');
        $validTab = in_array($tab, ['roster', 'exams'], true) ? $tab : 'roster';

        return Inertia::render('Murid', [
            'initialTab' => $validTab,
        ]);
    }

    public function kurikulum(): Response
    {
        return Inertia::render('Kurikulum');
    }

    public function akun(): Response
    {
        return Inertia::render('Akun');
    }

    public function berlangganan(): Response
    {
        return Inertia::render('Berlangganan');
    }

    public function admin(Request $request): Response
    {
        $raw = $request->query('tab');
        $tab = match ($raw) {
            'qris', 'settings' => 'settings',
            'plans' => 'plans',
            'accounts' => 'accounts',
            default => 'orders',
        };

        return Inertia::render('Admin', [
            'initialTab' => $tab,
        ]);
    }

    public function notFound(): Response
    {
        return Inertia::render('NotFound');
    }
}
