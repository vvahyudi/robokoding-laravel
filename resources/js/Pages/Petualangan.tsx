import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "#/lib/router";
import { useServerFn } from "#/lib/use-server-fn";
import {
	Award,
	BookOpen,
	Bot,
	CheckCircle2,
	Compass,
	Cpu,
	Crown,
	Gift,
	HelpCircle,
	Layers,
	Lock,
	Play,
	Repeat,
	School,
	Star,
	Trophy,
	UserRoundPlus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BiboMascot, StarRow } from "#/components/BiboMascot";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { ParentalGateModal } from "#/components/ParentalGateModal";
import { Alert, QueryErrorPanel } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Progress } from "#/components/ui/progress";
import { playSoundEffect } from "#/lib/audio";
import { adventureHubQueryOptions } from "#/lib/query-options";
import {
	getActiveStudentToken,
	removeSavedStudentProfile,
	setActiveStudentProfile,
} from "#/lib/student-session";
import {
	gradeToPhase,
	type LevelType,
	PHASE_META,
	type Phase,
} from "#/lib/types";
import { cn } from "#/lib/utils";
import { updateStudentGradeFn } from "#/server/functions";

const PHASES: Phase[] = ["A", "B", "C"];

function levelTypeMeta(type: LevelType) {
	switch (type) {
		case "lesson":
			return {
				label: "Kartu Materi",
				icon: BookOpen,
				variant: "info" as const,
			};
		case "quiz":
			return {
				label: "Kuis Seru",
				icon: HelpCircle,
				variant: "warning" as const,
			};
		case "grid_puzzle":
			return {
				label: "Misi Robot",
				icon: Bot,
				variant: "success" as const,
			};
	}
}

function moduleIcon(icon: string) {
	switch (icon) {
		case "repeat":
			return Repeat;
		case "cpu":
			return Cpu;
		case "layers":
			return Layers;
		case "trophy":
			return Trophy;
		default:
			return Compass;
	}
}

export default function AdventureHubPage() {
	const queryClient = useQueryClient();
	const updateGrade = useServerFn(updateStudentGradeFn);
	const [studentToken, setStudentToken] = useState<string | undefined>(
		undefined,
	);
	const [guestGrade, setGuestGrade] = useState<number>(1);
	const [selectedPhase, setSelectedPhase] = useState<Phase>("A");
	const [phaseInitialized, setPhaseInitialized] = useState(false);
	const [gateTargetTitle, setGateTargetTitle] = useState<string | null>(null);

	useEffect(() => {
		setStudentToken(getActiveStudentToken());
	}, []);

	const { data, isLoading, isError, refetch, isFetching } = useQuery(
		adventureHubQueryOptions(studentToken, guestGrade),
	);

	useEffect(() => {
		if (!phaseInitialized && data?.student?.phase) {
			setSelectedPhase(data.student.phase);
			setPhaseInitialized(true);
		}
		if (studentToken && data?.dbConfigured && data.student === null) {
			removeSavedStudentProfile(studentToken);
			setStudentToken(getActiveStudentToken());
		}
	}, [data?.student, data?.dbConfigured, phaseInitialized, studentToken]);

	const gradeMutation = useMutation({
		mutationFn: async (grade: number) => {
			if (!studentToken) throw new Error("Belum ada profil aktif.");
			return updateGrade({ data: { token: studentToken, grade } });
		},
		onSuccess: async (updated) => {
			playSoundEffect("tap");
			setSelectedPhase(updated.phase);
			setActiveStudentProfile({
				token: updated.token,
				nickname: updated.nickname,
				avatarId: updated.avatarId,
				grade: updated.grade,
				phase: updated.phase,
				classCode: updated.classCode,
			});
			window.dispatchEvent(new Event("robokoding:profile-changed"));
			await queryClient.invalidateQueries({ queryKey: ["adventure-hub"] });
		},
	});

	if (isError) {
		return (
			<main>
				<QueryErrorPanel
					title="Gagal memuat Peta Petualangan"
					onRetry={() => void refetch()}
					retrying={isFetching}
				/>
			</main>
		);
	}

	if (isLoading || !data) {
		return (
			<main className="mx-auto max-w-6xl px-4 py-12 text-center space-y-3">
				<BiboMascot
					mood="thinking"
					size={88}
					animate={false}
					className="mx-auto"
				/>
				<p className="font-display text-xl font-bold text-text-strong">
					Menyiapkan peta petualangan...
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

	if (data.needsSeed) {
		return (
			<main className="mx-auto max-w-5xl px-4 py-8">
				<DiagnosticBanner kind="needs-seed" />
			</main>
		);
	}

	const phaseModules = data.modules.filter((m) => m.phase === selectedPhase);
	const phaseMeta = PHASE_META[selectedPhase];
	const earnedBadges = data.summary.badges.filter((b) => b.earned);
	const progressPct =
		data.summary.totalLevels > 0
			? Math.round(
					(data.summary.completedLevels / data.summary.totalLevels) * 100,
				)
			: 0;

	return (
		<>
			<main className="mx-auto max-w-6xl px-4 py-6 sm:py-8 space-y-6">
				<Card>
					<CardContent className="p-5 sm:p-6 space-y-5">
						<div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
							<div className="flex min-w-0 items-start sm:items-center gap-4">
								<BiboMascot
									avatarId={data.student?.avatarId ?? "bibo-sky"}
									mood={data.summary.completedLevels > 0 ? "cheering" : "happy"}
									size={72}
									animate={false}
									className="shrink-0"
								/>
								<div className="min-w-0 flex-1 space-y-1.5">
									{data.student ? (
										<>
											<div className="flex flex-wrap items-center gap-2">
												<h1 className="font-display break-words [overflow-wrap:anywhere] text-2xl sm:text-3xl font-bold text-text-strong">
													Halo, {data.student.nickname}
												</h1>
												<Badge
													className={PHASE_META[data.student.phase].badgeClass}
												>
													Kelas {data.student.grade} · Fase {data.student.phase}
												</Badge>
												<Badge
													variant={
														data.entitlement.isPro ? "warning" : "success"
													}
												>
													{data.entitlement.isPro && (
														<Crown className="h-3 w-3" aria-hidden="true" />
													)}
													<span>{data.entitlement.label}</span>
												</Badge>
											</div>
											<p className="text-sm font-medium text-text-muted">
												{data.entitlement.isPro
													? "Semua modul petualangan Kelas 1-6 dan Tanya Bibo terbuka untukmu."
													: `Kamu sedang mencoba gratis 1 modul pembuka Kelas ${data.student.grade}.`}
											</p>
											<div className="flex flex-wrap items-center gap-1.5 pt-1">
												<span className="text-xs font-semibold text-text-muted mr-1">
													Ganti kelas:
												</span>
												{[1, 2, 3, 4, 5, 6].map((g) => (
													<Button
														key={g}
														variant={
															data.student?.grade === g ? "sky" : "default"
														}
														size="sm"
														disabled={gradeMutation.isPending}
														onClick={() => gradeMutation.mutate(g)}
														aria-pressed={data.student?.grade === g}
														className="min-w-9 font-mono"
													>
														{g}
													</Button>
												))}
												{!data.entitlement.isPro && (
													<Button
														variant="amber"
														size="sm"
														onClick={() =>
															setGateTargetTitle("Seluruh Modul RoboKoding Pro")
														}
														className="ml-1"
													>
														<Crown className="h-3.5 w-3.5" aria-hidden="true" />
														<span>Buka Semua Modul</span>
													</Button>
												)}
											</div>
										</>
									) : (
										<>
											<div className="flex flex-wrap items-center gap-2">
												<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
													Coba Gratis Tanpa Daftar
												</h1>
												<Badge variant="success">
													<Gift className="h-3 w-3" aria-hidden="true" />
													<span>1 Modul Pembuka Gratis</span>
												</Badge>
											</div>
											<p className="text-sm font-medium text-text-muted">
												Pilih kelas anak untuk mencoba modul pembuka gratis,
												atau simpan profil agar bintang tercatat.
											</p>
											<div className="flex flex-wrap items-center gap-1.5 pt-1">
												<span className="text-xs font-semibold text-text-muted mr-1">
													Coba untuk kelas:
												</span>
												{[1, 2, 3, 4, 5, 6].map((g) => (
													<Button
														key={g}
														variant={guestGrade === g ? "sky" : "default"}
														size="sm"
														aria-pressed={guestGrade === g}
														onClick={() => {
															playSoundEffect("tap");
															setGuestGrade(g);
															setSelectedPhase(gradeToPhase(g));
														}}
														className="font-mono"
													>
														Kls {g}
													</Button>
												))}
												<Link
													to="/"
													className={buttonVariants({
														variant: "primary",
														size: "sm",
														className: "ml-1",
													})}
												>
													<UserRoundPlus
														className="h-3.5 w-3.5"
														aria-hidden="true"
													/>
													<span>Simpan Profil</span>
												</Link>
											</div>
										</>
									)}
								</div>
							</div>

							<div className="rk-tray grid grid-cols-3 gap-2 p-2 sm:min-w-[320px]">
								<div className="rk-sheet-flat p-2.5 text-center">
									<Star
										className="mx-auto h-4 w-4 fill-amber-400 text-amber-600"
										aria-hidden="true"
									/>
									<p className="mt-1 font-mono text-lg sm:text-xl font-bold text-text-strong tabular-nums">
										{data.summary.totalStars}
										<span className="text-xs font-semibold text-text-muted">
											/{data.summary.maxStars}
										</span>
									</p>
									<p className="text-[11px] font-semibold text-text-muted">
										Bintang
									</p>
								</div>
								<div className="rk-sheet-flat p-2.5 text-center">
									<CheckCircle2
										className="mx-auto h-4 w-4 text-[var(--rk-primary)]"
										aria-hidden="true"
									/>
									<p className="mt-1 font-mono text-lg sm:text-xl font-bold text-text-strong tabular-nums">
										{data.summary.completedLevels}
										<span className="text-xs font-semibold text-text-muted">
											/{data.summary.totalLevels}
										</span>
									</p>
									<p className="text-[11px] font-semibold text-text-muted">
										Selesai
									</p>
								</div>
								<div className="rk-sheet-flat p-2.5 text-center">
									<Award
										className="mx-auto h-4 w-4 text-[var(--rk-violet)]"
										aria-hidden="true"
									/>
									<p className="mt-1 font-mono text-lg sm:text-xl font-bold text-text-strong tabular-nums">
										{earnedBadges.length}
										<span className="text-xs font-semibold text-text-muted">
											/{data.summary.badges.length}
										</span>
									</p>
									<p className="text-[11px] font-semibold text-text-muted">
										Lencana
									</p>
								</div>
							</div>
						</div>

						<div className="space-y-1.5">
							<div className="flex items-center justify-between text-xs font-bold text-text-muted tabular-nums">
								<span>Progres Petualangan Semua Fase</span>
								<span className="text-text-strong">{progressPct}%</span>
							</div>
							<Progress
								value={progressPct}
								label="Progres petualangan semua fase"
							/>
						</div>
					</CardContent>
				</Card>

				<section aria-label="Pilih fase kurikulum">
					<div className="grid gap-3 sm:grid-cols-3">
						{PHASES.map((phase) => {
							const meta = PHASE_META[phase];
							const isActive = selectedPhase === phase;
							const isMyPhase =
								(data.student?.phase ?? gradeToPhase(guestGrade)) === phase;
							const phaseLevels = data.levels.filter((l) => l.phase === phase);
							const doneCount = phaseLevels.filter(
								(l) => data.progressByLevelId[l.id]?.completed,
							).length;

							return (
								<button
									key={phase}
									type="button"
									aria-pressed={isActive}
									onClick={() => {
										playSoundEffect("tap");
										setSelectedPhase(phase);
									}}
									className={cn(
										"rk-sheet rk-card-interactive p-4 text-left space-y-2",
										isActive && "ring-2 ring-[var(--rk-sky)]",
									)}
								>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<Badge className={meta.badgeClass}>
											{meta.label} · {meta.grades}
										</Badge>
										{isMyPhase && <Badge variant="info">Kelasmu</Badge>}
									</div>
									<div>
										<h2 className="font-display text-base sm:text-lg font-bold text-text-strong">
											{meta.title}
										</h2>
										<p className="mt-0.5 text-xs font-medium text-text-muted tabular-nums">
											{doneCount} dari {phaseLevels.length} misi selesai
										</p>
									</div>
								</button>
							);
						})}
					</div>
				</section>

				<section className="space-y-5">
					<Alert
						tone={
							selectedPhase === "A"
								? "info"
								: selectedPhase === "B"
									? "warning"
									: "success"
						}
						icon={null}
						className="p-5 sm:p-6"
					>
						<div className="space-y-1.5">
							<Badge className={phaseMeta.badgeClass}>
								{phaseMeta.label} · {phaseMeta.grades}
							</Badge>
							<h2 className="font-display text-xl sm:text-2xl font-bold text-text-strong">
								{phaseMeta.title}
							</h2>
							<p className="text-sm sm:text-base font-medium text-text-body">
								{phaseMeta.tagline}
							</p>
						</div>
					</Alert>

					{phaseModules.map((mod) => {
						const modLevels = data.levels.filter((l) => l.moduleId === mod.id);
						const IconComp = moduleIcon(mod.icon);
						const moduleLocked = !mod.isUnlocked;

						return (
							<div key={mod.id} className="rk-tray p-4 sm:p-5 space-y-4">
								<div className="flex flex-wrap items-center justify-between gap-3">
									<div className="flex items-start sm:items-center gap-3">
										<span
											className={cn(
												"rk-badge h-11 w-11 p-0",
												moduleLocked ? "rk-badge-warning" : "rk-badge-info",
											)}
										>
											{moduleLocked ? (
												<Lock className="h-5 w-5" aria-hidden="true" />
											) : (
												<IconComp className="h-5 w-5" aria-hidden="true" />
											)}
										</span>
										<div>
											<div className="flex flex-wrap items-center gap-2">
												<h3 className="font-display text-lg sm:text-xl font-bold text-text-strong">
													{mod.title}
												</h3>
												{mod.isCustomClassModule ? (
													<Badge variant="violet">
														<School className="h-3 w-3" aria-hidden="true" />
														<span>Materi Khusus Kelasmu</span>
													</Badge>
												) : moduleLocked ? (
													<Badge variant="warning">
														<Crown className="h-3 w-3" aria-hidden="true" />
														<span>Langganan Pro</span>
													</Badge>
												) : !data.entitlement.isPro ? (
													<Badge variant="success">
														<Gift className="h-3 w-3" aria-hidden="true" />
														<span>Gratis Dicoba</span>
													</Badge>
												) : null}
											</div>
											<p className="text-sm font-medium text-text-muted">
												{mod.description}
											</p>
										</div>
									</div>

									{moduleLocked && (
										<Button
											variant="amber"
											size="lg"
											onClick={() => {
												playSoundEffect("tap");
												setGateTargetTitle(mod.title);
											}}
										>
											<Crown className="h-4 w-4" aria-hidden="true" />
											<span>Buka Modul Pro</span>
										</Button>
									)}
								</div>

								<div className="grid gap-3.5 sm:grid-cols-2">
									{modLevels.map((lvl, idx) => {
										const prog = data.progressByLevelId[lvl.id];
										const typeInfo = levelTypeMeta(lvl.type);
										const TypeIcon = typeInfo.icon;
										const isCompleted = Boolean(prog?.completed);

										if (lvl.isLocked) {
											return (
												<button
													key={lvl.id}
													type="button"
													onClick={() => {
														playSoundEffect("tap");
														setGateTargetTitle(mod.title);
													}}
													className="rk-sheet-flat rk-card-interactive flex flex-col justify-between gap-4 p-5 text-left"
												>
													<div className="space-y-2">
														<div className="flex items-center justify-between gap-2">
															<Badge className="h-8 w-8 p-0 font-mono text-sm">
																{idx + 1}
															</Badge>
															<Badge variant="warning">
																<Lock className="h-3 w-3" aria-hidden="true" />
																<span>Terkunci Pro</span>
															</Badge>
														</div>

														<h4 className="font-display text-lg font-bold text-text-strong">
															{lvl.title}
														</h4>
														<p className="text-sm font-medium text-text-muted line-clamp-2">
															{lvl.instruction}
														</p>
													</div>

													<div className="flex items-center justify-between gap-3 border-t border-line-hair pt-3">
														<span className="text-xs font-semibold text-text-muted">
															Buka bersama orang tua
														</span>
														<span
															className={buttonVariants({
																variant: "amber",
																size: "sm",
															})}
														>
															<Crown
																className="h-3.5 w-3.5"
																aria-hidden="true"
															/>
															<span>Buka Pro</span>
														</span>
													</div>
												</button>
											);
										}

										return (
											<Link
												key={lvl.id}
												to="/main/$levelId"
												params={{ levelId: lvl.id }}
												search={studentToken ? {} : { grade: guestGrade }}
												onClick={() => playSoundEffect("tap")}
												className={cn(
													"rk-sheet rk-card-interactive flex flex-col justify-between gap-4 p-5 no-underline",
													isCompleted && "ring-1 ring-[var(--rk-success-line)]",
												)}
											>
												<div className="space-y-2">
													<div className="flex items-center justify-between gap-2">
														<Badge
															variant={isCompleted ? "ink" : "default"}
															className="h-8 w-8 p-0 font-mono text-sm"
														>
															{idx + 1}
														</Badge>
														<Badge variant={typeInfo.variant}>
															<TypeIcon
																className="h-3 w-3"
																aria-hidden="true"
															/>
															<span>{typeInfo.label}</span>
														</Badge>
													</div>

													<h4 className="font-display text-lg font-bold text-text-strong">
														{lvl.title}
													</h4>
													<p className="text-sm font-medium text-text-muted line-clamp-2">
														{lvl.instruction}
													</p>
												</div>

												<div className="flex items-center justify-between gap-3 border-t border-line-hair pt-3">
													<StarRow stars={prog?.stars ?? 0} size={20} />
													<span
														className={buttonVariants({
															variant: isCompleted ? "amber" : "primary",
															size: "default",
														})}
													>
														<Play
															className="h-3.5 w-3.5 fill-current"
															aria-hidden="true"
														/>
														<span>{isCompleted ? "Main Lagi" : "Mainkan"}</span>
													</span>
												</div>
											</Link>
										);
									})}
								</div>
							</div>
						);
					})}
				</section>

				<Card>
					<CardContent className="p-5 sm:p-6 space-y-4">
						<div className="flex items-center gap-2">
							<Award
								className="h-5 w-5 text-[var(--rk-warning-text)]"
								aria-hidden="true"
							/>
							<h2 className="font-display text-lg sm:text-xl font-bold text-text-strong">
								Koleksi Lencana Robotmu
							</h2>
						</div>
						<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
							{data.summary.badges.map((badge) => (
								<div
									key={badge.id}
									className={cn(
										"p-3.5 text-center transition",
										badge.earned ? "rk-sheet" : "rk-well opacity-65 grayscale",
									)}
								>
									<div className="text-2xl" aria-hidden="true">
										{badge.icon}
									</div>
									<p className="mt-1.5 font-display text-sm font-bold text-text-strong">
										{badge.title}
									</p>
									<p className="mt-0.5 text-[11px] font-medium text-text-muted">
										{badge.description}
									</p>
								</div>
							))}
						</div>
					</CardContent>
				</Card>
			</main>

			<ParentalGateModal
				open={Boolean(gateTargetTitle)}
				onClose={() => setGateTargetTitle(null)}
				featureTitle={gateTargetTitle ?? "Modul RoboKoding Pro"}
				avatarId={data.student?.avatarId ?? "bibo-sky"}
			/>
		</>
	);
}
