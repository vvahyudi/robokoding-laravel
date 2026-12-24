import { useQuery } from "@tanstack/react-query";
import { Link } from "#/lib/router";
import {
	BookOpenCheck,
	CheckCircle2,
	Compass,
	Crown,
	FileText,
	ShieldCheck,
	Target,
} from "lucide-react";
import { useMemo } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { CurriculumManager } from "#/components/guru/CurriculumManager";
import { TeacherLoginGate } from "#/components/guru/TeacherLoginGate";
import { QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { analyzeCurriculumAlignment } from "#/lib/curriculum-plan";
import {
	curriculumWorkspaceQueryOptions,
	teacherSessionQueryOptions,
} from "#/lib/query-options";

export default function KurikulumWorkspacePage() {
	const sessionQuery = useQuery(teacherSessionQueryOptions());
	const session = sessionQuery.data;

	const workspaceQuery = useQuery({
		...curriculumWorkspaceQueryOptions(),
		enabled: Boolean(session?.authenticated && session?.dbConfigured),
	});

	const data = workspaceQuery.data;

	const curriculumHealth = useMemo(() => {
		if (!data) {
			return {
				completeModules: 0,
				totalObjectives: 0,
				publishedLevels: 0,
				customModules: 0,
			};
		}
		const levelsByMod = new Map<string, typeof data.levels>();
		for (const lvl of data.levels) {
			const list = levelsByMod.get(lvl.moduleId) ?? [];
			list.push(lvl);
			levelsByMod.set(lvl.moduleId, list);
		}
		let completeModules = 0;
		let totalObjectives = 0;
		for (const mod of data.modules) {
			const report = analyzeCurriculumAlignment(
				mod.curriculumPlanJson,
				levelsByMod.get(mod.id) ?? [],
			);
			if (report.completedPillarCount === 5) completeModules += 1;
			totalObjectives += mod.curriculumPlanJson?.goals.objectives.length ?? 0;
		}
		return {
			completeModules,
			totalObjectives,
			publishedLevels: data.levels.filter((l) => l.isPublished).length,
			customModules: data.modules.filter((m) => m.ownerAccountId !== null)
				.length,
		};
	}, [data]);

	if (sessionQuery.isError) {
		return (
			<QueryErrorPanel
				title="Gagal memeriksa sesi Super Admin"
				onRetry={() => void sessionQuery.refetch()}
				retrying={sessionQuery.isFetching}
			/>
		);
	}

	if (sessionQuery.isLoading || !session) {
		return (
			<main className="mx-auto max-w-4xl px-4 py-12 text-center">
				<BiboMascot mood="thinking" size={82} className="mx-auto" />
				<p className="mt-3 font-display text-lg font-bold text-text-muted">
					Memuat Studio Kurikulum & Modul Ajar (5 Pilar)...
				</p>
			</main>
		);
	}

	if (!session.authenticated) {
		return (
			<TeacherLoginGate
				dbConfigured={session.dbConfigured}
				passcodeConfigured={session.passcodeConfigured}
				workspaceLabel="Studio Kurikulum & Modul Ajar"
			/>
		);
	}

	return (
		<main className="mx-auto max-w-6xl px-4 py-6 sm:py-8 space-y-6">
			{!session.dbConfigured && <DiagnosticBanner kind="missing-db" />}

			<Card className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 sm:p-6">
				<div className="flex items-start sm:items-center gap-3.5">
					<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-violet-surface)] text-[var(--rk-violet-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-violet-line)]">
						<BookOpenCheck className="h-6 w-6" aria-hidden="true" />
					</div>
					<div className="space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
								Kurikulum & Modul Ajar
							</h1>
							<Badge variant={data?.isPro ? "warning" : "default"}>
								{data?.isPro ? (
									<Crown className="h-3.5 w-3.5" aria-hidden="true" />
								) : (
									<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
								)}
								<span>Super Admin</span>
							</Badge>
						</div>

						<p className="text-xs sm:text-sm font-medium text-text-muted">
							{data ? (
								<>
									Atur{" "}
									<strong className="font-bold text-text-strong tabular-nums">
										{data.modules.length} modul ajar
									</strong>{" "}
									dan{" "}
									<strong className="font-bold text-text-strong tabular-nums">
										{curriculumHealth.publishedLevels} aktivitas aktif
									</strong>
									, cetak PDF berkop surat, serta atur akses Gratis atau Pro.
								</>
							) : (
								"Perangkat kurikulum Kurikulum Merdeka SD (Fase A-C): tujuan, materi, metode, media, dan evaluasi."
							)}
						</p>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Link
						to="/petualangan"
						className={buttonVariants({ variant: "default", size: "sm" })}
					>
						<Compass className="h-4 w-4" aria-hidden="true" />
						<span>Pratinjau Peta Siswa</span>
					</Link>
				</div>
			</Card>

			{data && (
				<div className="grid gap-3 sm:grid-cols-3">
					<Card className="flex items-center gap-3 p-4">
						<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-success-surface)] text-[var(--rk-success-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-success-line)]">
							<CheckCircle2 className="h-5 w-5" aria-hidden="true" />
						</div>
						<div>
							<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
								Modul Ajar Utuh (5 Pilar)
							</p>
							<p className="font-display text-lg font-bold text-text-strong tabular-nums">
								{curriculumHealth.completeModules} / {data.modules.length} Modul
								Lengkap
							</p>
						</div>
					</Card>

					<Card className="flex items-center gap-3 p-4">
						<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-info-surface)] text-[var(--rk-info-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-info-line)]">
							<Target className="h-5 w-5" aria-hidden="true" />
						</div>
						<div>
							<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
								Keselarasan Tujuan & Evaluasi
							</p>
							<p className="font-display text-lg font-bold text-text-strong tabular-nums">
								{curriculumHealth.totalObjectives} TP ·{" "}
								{curriculumHealth.publishedLevels} Aktivitas
							</p>
						</div>
					</Card>

					<Card className="flex items-center gap-3 p-4">
						<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-violet-surface)] text-[var(--rk-violet-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-violet-line)]">
							<FileText className="h-5 w-5" aria-hidden="true" />
						</div>
						<div>
							<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
								Validasi & Ekspor PDF
							</p>
							<p className="font-display text-sm font-bold text-text-strong">
								Cek jalur misi · Modul PDF berkop surat
							</p>
						</div>
					</Card>
				</div>
			)}

			{session.dbConfigured &&
				(workspaceQuery.isError ? (
					<QueryErrorPanel
						title="Gagal memuat data kurikulum"
						onRetry={() => void workspaceQuery.refetch()}
						retrying={workspaceQuery.isFetching}
					/>
				) : workspaceQuery.isLoading || !data ? (
					<Card className="p-10 text-center">
						<p className="font-semibold text-text-muted">
							Memuat Modul Ajar 5 Pilar dan bank soal...
						</p>
					</Card>
				) : (
					<CurriculumManager
						modules={data.modules}
						levels={data.levels}
						role={data.role}
						isPro={data.isPro}
					/>
				))}
		</main>
	);
}
