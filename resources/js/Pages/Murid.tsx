import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearchObject } from "#/lib/router";
import {
	Check,
	Copy,
	Crown,
	FileDown,
	Play,
	ShieldCheck,
	Timer,
	UserCog,
	Users,
} from "lucide-react";
import { useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { ExamResultsTable } from "#/components/guru/ExamResultsTable";
import { StudentProgressTable } from "#/components/guru/StudentProgressTable";
import { TeacherLoginGate } from "#/components/guru/TeacherLoginGate";
import { QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { SegmentedControl } from "#/components/ui/segmented";
import {
	studentsWorkspaceQueryOptions,
	teacherSessionQueryOptions,
} from "#/lib/query-options";

export type MuridWorkspaceTab = "roster" | "exams";

export default function MuridWorkspacePage({
	initialTab,
}: {
	initialTab?: MuridWorkspaceTab;
}) {
	const navigate = useNavigate({ from: "/murid" });
	const searchObj = useSearchObject();
	const tab: MuridWorkspaceTab | undefined =
		searchObj.tab === "exams" || searchObj.tab === "roster"
			? searchObj.tab
			: initialTab;
	const activeTab: MuridWorkspaceTab = tab ?? "roster";
	const [copiedCode, setCopiedCode] = useState<string | null>(null);

	const sessionQuery = useQuery(teacherSessionQueryOptions());
	const session = sessionQuery.data;

	const workspaceQuery = useQuery({
		...studentsWorkspaceQueryOptions(),
		enabled: Boolean(session?.authenticated && session?.dbConfigured),
	});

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
					Memuat Ruang Murid & Evaluasi...
				</p>
			</main>
		);
	}

	if (!session.authenticated) {
		return (
			<TeacherLoginGate
				dbConfigured={session.dbConfigured}
				passcodeConfigured={session.passcodeConfigured}
				workspaceLabel="Murid & Evaluasi"
			/>
		);
	}

	const data = workspaceQuery.data;

	const handleCopyCode = async (code: string) => {
		try {
			await navigator.clipboard.writeText(code);
			setCopiedCode(code);
			window.setTimeout(() => setCopiedCode(null), 1800);
		} catch {
			// Ignore clipboard failures in non-secure contexts
		}
	};

	const setActiveTab = (next: MuridWorkspaceTab) => {
		void navigate({
			search: next === "roster" ? {} : { tab: next },
			replace: true,
		});
	};

	return (
		<main className="mx-auto max-w-6xl px-4 py-6 sm:py-8 space-y-6">
			{!session.dbConfigured && <DiagnosticBanner kind="missing-db" />}

			<Card className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 sm:p-6">
				<div className="flex items-start sm:items-center gap-3.5">
					<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--rk-info-surface)] text-[var(--rk-info-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-info-line)]">
						<Users className="h-6 w-6" aria-hidden="true" />
					</div>
					<div className="space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
								Murid & Evaluasi Kelas
							</h1>
							<Badge variant={data?.isPro ? "warning" : "default"}>
								{data?.isPro ? (
									<Crown className="h-3.5 w-3.5" aria-hidden="true" />
								) : (
									<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
								)}
								<span>{data?.planName || "Terverifikasi"}</span>
							</Badge>
						</div>

						<div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-text-muted">
							{data ? (
								<>
									<span>
										Terdaftar:{" "}
										<strong className="font-bold text-text-strong tabular-nums">
											{data.students.length} siswa terdaftar
										</strong>
									</span>
									{data.ownedClassCodes.length > 0 && (
										<span className="inline-flex flex-wrap items-center gap-1.5">
											<span aria-hidden="true">·</span>
											<span>Kode Kelas:</span>
											{data.ownedClassCodes.map((code) => (
												<Button
													key={code}
													size="xs"
													variant="default"
													onClick={() => void handleCopyCode(code)}
													title="Salin Kode Kelas"
													className="font-mono"
												>
													<span>{code}</span>
													{copiedCode === code ? (
														<Check
															className="h-3 w-3 text-[var(--rk-success-text)]"
															aria-hidden="true"
														/>
													) : (
														<Copy className="h-3 w-3" aria-hidden="true" />
													)}
												</Button>
											))}
										</span>
									)}
								</>
							) : (
								<span>
									Pantau progres belajar harian dan rekap nilai ujian praktik
									siswa.
								</span>
							)}
						</div>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Link
						to="/akun"
						className={buttonVariants({ variant: "default", size: "sm" })}
					>
						<UserCog className="h-4 w-4" aria-hidden="true" />
						<span>Atur Kode Kelas</span>
					</Link>
					<Link
						to="/ujian"
						className={buttonVariants({ variant: "primary", size: "sm" })}
					>
						<Play className="h-4 w-4 fill-current" aria-hidden="true" />
						<span>Mulai Ujian Praktik</span>
					</Link>
				</div>
			</Card>

			<div className="flex flex-wrap items-center justify-between gap-3">
				<SegmentedControl
					ariaLabel="Pilih tab ruang murid"
					value={activeTab}
					onChange={setActiveTab}
					options={[
						{
							value: "roster",
							label: "Daftar & Progres Murid",
							icon: <Users className="h-4 w-4" aria-hidden="true" />,
							count: data?.students.length,
						},
						{
							value: "exams",
							label: "Nilai Ujian Praktik & PDF",
							icon: <Timer className="h-4 w-4" aria-hidden="true" />,
							count: data?.examResults.length,
						},
					]}
				/>

				{activeTab === "roster" && (data?.examResults.length ?? 0) > 0 && (
					<Button
						size="sm"
						variant="default"
						onClick={() => setActiveTab("exams")}
					>
						<FileDown className="h-3.5 w-3.5" aria-hidden="true" />
						<span>Buka Rekap PDF Kop Surat</span>
					</Button>
				)}
			</div>

			{session.dbConfigured &&
				(workspaceQuery.isError ? (
					<QueryErrorPanel
						title="Gagal memuat data murid"
						onRetry={() => void workspaceQuery.refetch()}
						retrying={workspaceQuery.isFetching}
					/>
				) : workspaceQuery.isLoading || !data ? (
					<Card className="p-10 text-center">
						<p className="font-semibold text-text-muted">
							Memuat daftar murid dan riwayat evaluasi kelas...
						</p>
					</Card>
				) : activeTab === "roster" ? (
					<StudentProgressTable students={data.students} />
				) : (
					<ExamResultsTable examResults={data.examResults} />
				))}
		</main>
	);
}
