import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	ArrowLeft,
	ArrowRight,
	Crown,
	Lock,
	Map as MapIcon,
	RotateCcw,
	Trophy,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BiboCoachPanel } from "#/components/BiboCoachPanel";
import { BiboMascot, StarRow } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { ParentalGateModal } from "#/components/ParentalGateModal";
import { GridPuzzlePlayer } from "#/components/players/GridPuzzlePlayer";
import { LessonPlayer } from "#/components/players/LessonPlayer";
import { QuizPlayer } from "#/components/players/QuizPlayer";
import { SpeakButton } from "#/components/SpeakButton";
import { Alert, QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Dialog } from "#/components/ui/dialog";
import { playSoundEffect } from "#/lib/audio";
import {
	adventureHubQueryOptions,
	levelDetailQueryOptions,
} from "#/lib/query-options";
import { getActiveStudentToken } from "#/lib/student-session";
import { PHASE_META, type PuzzleCommand } from "#/lib/types";
import { type AdventureHubResponse, saveProgressFn } from "#/server/functions";

export default function LevelPlayerPage({
	levelId,
	guestGradeParam: rawGuestGradeParam,
}: {
	levelId: string;
	guestGradeParam?: number | null;
}) {
	const guestGradeParam = rawGuestGradeParam ?? undefined;
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const saveProgress = useServerFn(saveProgressFn);

	const [studentToken, setStudentToken] = useState<string | undefined>(
		undefined,
	);
	const [playKey, setPlayKey] = useState(0);
	const [gateOpen, setGateOpen] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [lastAttempt, setLastAttempt] = useState<{
		stars: number;
		stepsUsed: number | null;
		submittedProgram?: PuzzleCommand[];
	} | null>(null);
	const [celebration, setCelebration] = useState<{
		stars: number;
		stepsUsed: number | null;
	} | null>(null);

	useEffect(() => {
		setStudentToken(getActiveStudentToken());
	}, []);

	const [lastLevelId, setLastLevelId] = useState(levelId);
	if (lastLevelId !== levelId) {
		setLastLevelId(levelId);
		setCelebration(null);
		setSaveError(null);
		setPlayKey((k) => k + 1);
	}

	const { data, isLoading, isError, refetch, isFetching } = useQuery(
		levelDetailQueryOptions(levelId, studentToken, guestGradeParam),
	);

	const saveMutation = useMutation({
		mutationFn: async (input: {
			stars: number;
			stepsUsed: number | null;
			submittedProgram?: PuzzleCommand[];
		}) => {
			if (!studentToken) return null;
			return saveProgress({
				data: {
					studentToken,
					levelId,
					completed: true,
					stars: input.stars,
					stepsUsed: input.stepsUsed,
					submittedProgram: input.submittedProgram,
				},
			});
		},
		onMutate: async (input) => {
			setSaveError(null);
			if (!studentToken) return;
			const hubKey = adventureHubQueryOptions(studentToken).queryKey;
			await queryClient.cancelQueries({ queryKey: hubKey });
			const previousHub =
				queryClient.getQueryData<AdventureHubResponse>(hubKey);

			if (previousHub) {
				const existing = previousHub.progressByLevelId[levelId];
				const nextStars = Math.max(existing?.stars ?? 0, input.stars);
				const starDiff = nextStars - (existing?.stars ?? 0);
				const newlyCompleted = existing?.completed ? 0 : 1;

				queryClient.setQueryData<AdventureHubResponse>(hubKey, {
					...previousHub,
					progressByLevelId: {
						...previousHub.progressByLevelId,
						[levelId]: {
							id: existing?.id ?? `optimistic-${levelId}`,
							studentId: existing?.studentId ?? previousHub.student?.id ?? "",
							levelId,
							completed: true,
							stars: nextStars,
							attempts: (existing?.attempts ?? 0) + 1,
							bestSteps: input.stepsUsed,
							updatedAt: new Date(),
						},
					},
					summary: {
						...previousHub.summary,
						totalStars: previousHub.summary.totalStars + starDiff,
						completedLevels:
							previousHub.summary.completedLevels + newlyCompleted,
					},
				});
			}

			return { previousHub };
		},
		onError: (err, _vars, ctx) => {
			setSaveError(
				err instanceof Error
					? err.message
					: "Gagal menyimpan bintang karena koneksi terputus. Coba simpan ulang.",
			);
			if (studentToken && ctx?.previousHub) {
				queryClient.setQueryData(
					adventureHubQueryOptions(studentToken).queryKey,
					ctx.previousHub,
				);
			}
		},
		onSettled: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["adventure-hub"] }),
				queryClient.invalidateQueries({ queryKey: ["level-detail", levelId] }),
			]);
		},
	});

	const handleLevelComplete = (
		stars: number,
		stepsUsed: number | null,
		submittedProgram?: PuzzleCommand[],
	) => {
		setCelebration({ stars, stepsUsed });
		setLastAttempt({ stars, stepsUsed, submittedProgram });
		if (studentToken) {
			saveMutation.mutate({ stars, stepsUsed, submittedProgram });
		}
	};

	if (isError) {
		return (
			<main>
				<QueryErrorPanel
					title="Gagal memuat misi"
					onRetry={() => void refetch()}
					retrying={isFetching}
				/>
			</main>
		);
	}

	if (isLoading || !data) {
		return (
			<main className="mx-auto max-w-5xl px-4 py-12 text-center space-y-3">
				<BiboMascot
					mood="thinking"
					size={84}
					animate={false}
					className="mx-auto"
				/>
				<p className="font-display text-xl font-bold text-text-strong">
					Menyiapkan misi Bibo...
				</p>
			</main>
		);
	}

	if (!data.dbConfigured) {
		return (
			<main className="mx-auto max-w-5xl px-4 py-8">
				<DiagnosticBanner kind="missing-db" />
			</main>
		);
	}

	if (data.locked) {
		return (
			<>
				<main className="mx-auto max-w-xl px-4 py-10">
					<Card className="text-center">
						<CardContent className="p-6 sm:p-8 space-y-5">
							<Badge variant="warning" className="mx-auto">
								<Lock className="h-3.5 w-3.5" aria-hidden="true" />
								<span>Misi RoboKoding Pro</span>
							</Badge>

							<BiboMascot
								avatarId={data.student?.avatarId ?? "bibo-sky"}
								mood="cheering"
								size={92}
								animate={false}
								className="mx-auto"
							/>

							<div className="space-y-2">
								<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
									{data.lockedTitle ?? data.module?.title ?? "Modul Lanjutan"}
								</h1>
								<p className="text-sm sm:text-base font-medium text-text-muted">
									Modul ini termasuk kurikulum penuh{" "}
									<strong>RoboKoding Pro</strong>. Ajak orang tua mengaktifkan
									paket Murid Pro untuk melanjutkan petualangan.
								</p>
							</div>

							<div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
								<Button
									variant="amber"
									size="play"
									onClick={() => setGateOpen(true)}
								>
									<Crown className="h-4 w-4" aria-hidden="true" />
									<span>Buka Akses RoboKoding Pro</span>
								</Button>
								<Link
									to="/petualangan"
									className={buttonVariants({
										variant: "default",
										size: "play",
									})}
								>
									<ArrowLeft className="h-4 w-4" aria-hidden="true" />
									<span>Kembali ke Peta</span>
								</Link>
							</div>
						</CardContent>
					</Card>
				</main>

				<ParentalGateModal
					open={gateOpen}
					onClose={() => setGateOpen(false)}
					featureTitle={data.module?.title ?? "Modul RoboKoding Pro"}
					avatarId={data.student?.avatarId ?? "bibo-sky"}
				/>
			</>
		);
	}

	if (!data.level) {
		return (
			<main className="mx-auto max-w-2xl px-4 py-12">
				<Card className="text-center">
					<CardContent className="p-8 space-y-4">
						<BiboMascot
							mood="encouraging"
							size={92}
							animate={false}
							className="mx-auto"
						/>
						<h1 className="font-display text-2xl font-bold text-text-strong">
							Misi Tidak Ditemukan
						</h1>
						<p className="text-sm font-medium text-text-muted">
							Level ini sudah dipindahkan atau belum tersedia.
						</p>
						<Link
							to="/petualangan"
							className={buttonVariants({ variant: "sky", size: "lg" })}
						>
							<ArrowLeft className="h-4 w-4" aria-hidden="true" />
							<span>Kembali ke Peta Petualangan</span>
						</Link>
					</CardContent>
				</Card>
			</main>
		);
	}

	const level = data.level;
	const avatarId = data.student?.avatarId ?? "bibo-sky";
	const phaseMeta = PHASE_META[level.phase];

	return (
		<main className="mx-auto max-w-6xl px-4 py-5 sm:py-7 space-y-5">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Link
					to="/petualangan"
					onClick={() => playSoundEffect("tap")}
					className={buttonVariants({ variant: "default", size: "lg" })}
				>
					<ArrowLeft className="h-4 w-4" aria-hidden="true" />
					<span>Peta Petualangan</span>
				</Link>

				<div className="flex flex-wrap items-center gap-2">
					<Badge className={phaseMeta.badgeClass}>
						{phaseMeta.label} · {data.module?.title ?? "Modul"}
					</Badge>
					{data.progress && (
						<div className="rk-badge rk-badge-warning px-2.5 py-1">
							<StarRow stars={data.progress.stars} size={15} />
						</div>
					)}
				</div>
			</div>

			<Card>
				<CardContent className="p-4 sm:p-5">
					<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
						<div>
							<h1 className="font-display text-xl sm:text-2xl font-bold text-text-strong">
								{level.title}
							</h1>
							<p className="mt-1 text-sm sm:text-base font-medium text-text-body">
								{level.instruction}
							</p>
						</div>
						<SpeakButton
							text={`${level.title}. ${level.instruction}`}
							mood="happy"
							label="Bacakan Misi"
						/>
					</div>
				</CardContent>
			</Card>

			<section key={`${level.id}-${playKey}`} className="space-y-5">
				{level.payloadJson.kind === "lesson" && (
					<>
						<LessonPlayer
							payload={level.payloadJson}
							avatarId={avatarId}
							onComplete={(stars) => handleLevelComplete(stars, null)}
						/>
						<div className="mx-auto max-w-3xl">
							<BiboCoachPanel
								phase={level.phase}
								levelTitle={level.title}
								levelType="lesson"
								instruction={level.instruction}
								baseHint={level.hint}
								parSteps={null}
								avatarId={avatarId}
								studentNickname={data.student?.nickname}
							/>
						</div>
					</>
				)}

				{level.payloadJson.kind === "quiz" && (
					<>
						<QuizPlayer
							payload={level.payloadJson}
							avatarId={avatarId}
							onComplete={(stars) => handleLevelComplete(stars, null)}
						/>
						<div className="mx-auto max-w-3xl">
							<BiboCoachPanel
								phase={level.phase}
								levelTitle={level.title}
								levelType="quiz"
								instruction={level.instruction}
								baseHint={level.hint}
								parSteps={null}
								avatarId={avatarId}
								studentNickname={data.student?.nickname}
							/>
						</div>
					</>
				)}

				{level.payloadJson.kind === "grid_puzzle" && (
					<GridPuzzlePlayer
						phase={level.phase}
						levelTitle={level.title}
						instruction={level.instruction}
						payload={level.payloadJson}
						hint={level.hint}
						parSteps={level.parSteps}
						avatarId={avatarId}
						studentNickname={data.student?.nickname}
						onComplete={(stars, stepsUsed, commands) =>
							handleLevelComplete(stars, stepsUsed, commands)
						}
					/>
				)}
			</section>

			<Dialog
				open={Boolean(celebration)}
				onClose={() => setCelebration(null)}
				ariaLabel="Misi Berhasil"
				size="sm"
				showCloseButton={false}
			>
				{celebration && (
					<div className="animate-star-pop p-6 sm:p-7 text-center space-y-5">
						<Badge variant="warning" className="mx-auto">
							<Trophy className="h-3.5 w-3.5" aria-hidden="true" />
							<span>Misi Berhasil</span>
						</Badge>

						<BiboMascot
							avatarId={avatarId}
							mood="cheering"
							size={96}
							animate={false}
							className="mx-auto"
						/>

						<div className="flex justify-center">
							<StarRow stars={celebration.stars} size={38} />
						</div>

						<div className="space-y-1.5">
							<h2 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
								{celebration.stars === 3
									? "Keren Sekali!"
									: "Hebat, Kamu Berhasil!"}
							</h2>
							<p className="text-sm font-medium text-text-body">
								{celebration.stars === 3
									? "Kamu meraih 3 bintang penuh. Bibo bangga sekali padamu."
									: "Misi selesai. Coba lagi dengan langkah lebih hemat untuk meraih 3 bintang penuh."}
							</p>
							{celebration.stepsUsed !== null && (
								<p className="font-mono text-xs font-bold text-[var(--rk-info-text)] tabular-nums">
									Jumlah blok digunakan: {celebration.stepsUsed} blok
									{level.parSteps ? ` (Target: <= ${level.parSteps} blok)` : ""}
								</p>
							)}
						</div>

						{!studentToken && (
							<Alert tone="warning" className="text-left">
								Kamu sedang mencoba tanpa daftar. Buat profil singkat di beranda
								supaya bintangmu tersimpan.
							</Alert>
						)}

						{saveError && lastAttempt && (
							<Alert
								tone="danger"
								className="text-left"
								action={
									<Button
										variant="destructive"
										size="sm"
										disabled={saveMutation.isPending}
										onClick={() => saveMutation.mutate(lastAttempt)}
									>
										Simpan Ulang
									</Button>
								}
							>
								{saveError}
							</Alert>
						)}

						<div className="flex flex-col gap-2.5 pt-1">
							{data.nextLevelId && (
								<Button
									variant="primary"
									size="play"
									onClick={() => {
										playSoundEffect("tap");
										setCelebration(null);
										void navigate({
											to: "/main/$levelId",
											params: { levelId: data.nextLevelId as string },
											search: studentToken ? {} : { grade: guestGradeParam },
										});
									}}
									className="w-full"
								>
									<span>Lanjut Level Berikutnya</span>
									<ArrowRight className="h-4 w-4" aria-hidden="true" />
								</Button>
							)}

							<div className="grid grid-cols-2 gap-2.5">
								<Button
									variant="default"
									size="lg"
									onClick={() => {
										playSoundEffect("tap");
										setCelebration(null);
										setPlayKey((k) => k + 1);
									}}
								>
									<RotateCcw className="h-4 w-4" aria-hidden="true" />
									<span>Main Lagi</span>
								</Button>

								<Link
									to="/petualangan"
									onClick={() => playSoundEffect("tap")}
									className={buttonVariants({ variant: "sky", size: "lg" })}
								>
									<MapIcon className="h-4 w-4" aria-hidden="true" />
									<span>Ke Peta</span>
								</Link>
							</div>
						</div>
					</div>
				)}
			</Dialog>
		</main>
	);
}
