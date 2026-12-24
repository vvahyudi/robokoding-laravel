import { Link } from "#/lib/router";
import {
	ArrowDown,
	ArrowRight,
	BookOpen,
	Bot,
	Compass,
	Crown,
	Gift,
	HelpCircle,
	Lock,
	MapPin,
	Play,
} from "lucide-react";
import { useMemo, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { Badge } from "#/components/ui/badge";
import { buttonVariants } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { SegmentedControl } from "#/components/ui/segmented";
import { playSoundEffect } from "#/lib/audio";
import { type LevelType, PHASE_META, type Phase } from "#/lib/types";
import { cn } from "#/lib/utils";

interface MapMissionPreview {
	title: string;
	type: LevelType;
}

interface MapStation {
	id: string;
	stopNumber: number;
	phase: Phase;
	gradeLabel: string;
	title: string;
	summary: string;
	isFree: boolean;
	freeGradeHint?: number;
	tryLevelId?: string;
	skills: string[];
	missions: MapMissionPreview[];
}

const ADVENTURE_STATIONS: MapStation[] = [
	{
		id: "mod-fase-a-k1",
		stopNumber: 1,
		phase: "A",
		gradeLabel: "Kelas 1 SD",
		title: "Urutan Abjad & Angka",
		summary:
			"Latihan dasar berpikir runtut untuk murid Kelas 1: menyusun urutan angka 1-10 dan huruf A-O lewat kartu ketuk bersuara.",
		isFree: true,
		freeGradeHint: 1,
		tryLevelId: "lvl-k1-angka-2",
		skills: ["Urutan Bilangan", "Urutan Abjad", "Ketelitian Langkah"],
		missions: [
			{ title: "Urutkan Angka 6 sampai 10", type: "quiz" },
			{ title: "Urutkan Angka 3 sampai 7", type: "quiz" },
			{ title: "Urutkan Abjad A sampai E", type: "quiz" },
			{ title: "Urutkan Abjad F sampai O", type: "quiz" },
		],
	},
	{
		id: "mod-fase-a-1",
		stopNumber: 2,
		phase: "A",
		gradeLabel: "Kelas 2 SD",
		title: "Langkah Pertama Bibo",
		summary:
			"Mengenal algoritma lewat arah panah atas, bawah, kiri, kanan, pola warna lampu robot, dan misi menghindari batu.",
		isFree: true,
		freeGradeHint: 2,
		tryLevelId: "lvl-a-2",
		skills: ["Algoritma Dasar", "Arah Panah", "Pola Warna"],
		missions: [
			{ title: "Apa Itu Urutan Langkah?", type: "lesson" },
			{ title: "Ambil Baterai Pertama", type: "grid_puzzle" },
			{ title: "Pola Warna & Panah Bibo", type: "quiz" },
			{ title: "Hindari Batu Menuju Bintang", type: "grid_puzzle" },
		],
	},
	{
		id: "mod-fase-a-2",
		stopNumber: 3,
		phase: "A",
		gradeLabel: "Kelas 1-2 SD",
		title: "Taman Pola & Rutinitas Bibo",
		summary:
			"Menyusun urutan rutinitas pagi sebelum sekolah dan merancang rute zig-zag melewati rintangan taman robot.",
		isFree: false,
		skills: ["Pengenalan Pola", "Urutan Rutinitas", "Navigasi Zig-Zag"],
		missions: [
			{ title: "Mencari Pola di Sekitar Kita", type: "lesson" },
			{ title: "Urutkan Pagi Ceria Bibo", type: "quiz" },
			{ title: "Jalur Zig-Zag Taman Robot", type: "grid_puzzle" },
			{ title: "Misi Bintang Puncak Menara", type: "grid_puzzle" },
		],
	},
	{
		id: "mod-fase-b-1",
		stopNumber: 4,
		phase: "B",
		gradeLabel: "Kelas 3-4 SD",
		title: "Perulangan & Detektif Bug",
		summary:
			"Menghemat langkah dengan blok Ulangi (loop) serta mencari dan memperbaiki perintah yang keliru (debugging).",
		isFree: true,
		freeGradeHint: 3,
		tryLevelId: "lvl-b-2",
		skills: ["Blok Ulangi (Loop)", "Detektif Bug", "Gerak Relatif"],
		missions: [
			{ title: "Kenalan dengan Loop (Ulangi)", type: "lesson" },
			{ title: "Lorong Lurus Pakai Loop", type: "grid_puzzle" },
			{ title: "Detektif Bug: Program Pagi Bibo", type: "quiz" },
			{ title: "Perbaiki Program Bibo", type: "grid_puzzle" },
		],
	},
	{
		id: "mod-fase-b-2",
		stopNumber: 5,
		phase: "B",
		gradeLabel: "Kelas 3-4 SD",
		title: "Dekomposisi & Misi Loop",
		summary:
			"Memecah jalur panjang menjadi bagian kecil, menggabungkan dua blok Ulangi dengan belokan, dan mengoreksi hitungan loop.",
		isFree: false,
		skills: ["Dekomposisi", "Loop Bertingkat", "Debug Hitungan"],
		missions: [
			{ title: "Jurus Dekomposisi: Pecah Misi Besar", type: "lesson" },
			{ title: "Tebak Hasil Blok Ulangi", type: "quiz" },
			{ title: "Jalur Siku Pakai 2 Loop", type: "grid_puzzle" },
			{ title: "Detektif Bug: Kelebihan Langkah Loop", type: "grid_puzzle" },
		],
	},
	{
		id: "mod-fase-c-1",
		stopNumber: 6,
		phase: "C",
		gradeLabel: "Kelas 5-6 SD",
		title: "Logika Jika-Maka & Efisiensi",
		summary:
			"Melatih Bibo mengambil keputusan otomatis saat sensor mendeteksi batu dan mengejar target 3 bintang dengan blok paling hemat.",
		isFree: true,
		freeGradeHint: 5,
		tryLevelId: "lvl-c-3",
		skills: ["Kondisi Jika-Maka", "Sensor Rintangan", "Efisiensi Blok"],
		missions: [
			{ title: "Logika Jika-Maka (Kondisi)", type: "lesson" },
			{ title: "Susun Algoritma Robot", type: "quiz" },
			{ title: "Labirin Sensor Pabrik Robot", type: "grid_puzzle" },
			{ title: "Misi Efisiensi: Jalur Keliling", type: "grid_puzzle" },
		],
	},
	{
		id: "mod-fase-c-2",
		stopNumber: 7,
		phase: "C",
		gradeLabel: "Kelas 5-6 SD",
		title: "Variabel, Skor & Labirin Juara",
		summary:
			"Memahami variabel penyimpan skor, melacak kesalahan logika sensor kiri, dan menaklukkan tantangan akhir labirin.",
		isFree: false,
		skills: ["Variabel Skor", "Debug Sensor", "Labirin Akhir"],
		missions: [
			{ title: "Variabel: Kotak Penyimpan Skor", type: "lesson" },
			{ title: "Tantangan Logika Variabel & Skor", type: "quiz" },
			{ title: "Detektif Logika: Bug di Sensor Kiri", type: "quiz" },
			{ title: "Tantangan Juara: Labirin Sensor Kiri", type: "grid_puzzle" },
		],
	},
];

const MISSION_TYPE_META: Record<
	LevelType,
	{ label: string; icon: typeof BookOpen }
> = {
	lesson: { label: "Materi", icon: BookOpen },
	quiz: { label: "Kuis", icon: HelpCircle },
	grid_puzzle: { label: "Misi Robot", icon: Bot },
};

const PHASE_ORDER: Phase[] = ["A", "B", "C"];

type MapPhaseFilter = "all" | Phase;

export function InteractiveAdventureMap() {
	const [phaseFilter, setPhaseFilter] = useState<MapPhaseFilter>("all");
	const [selectedId, setSelectedId] = useState<string>(
		ADVENTURE_STATIONS[1].id,
	);

	const visiblePhases = useMemo(
		() => (phaseFilter === "all" ? PHASE_ORDER : [phaseFilter]),
		[phaseFilter],
	);

	const activeStation =
		ADVENTURE_STATIONS.find(
			(s) =>
				s.id === selectedId &&
				(phaseFilter === "all" || s.phase === phaseFilter),
		) ??
		ADVENTURE_STATIONS.find(
			(s) => phaseFilter === "all" || s.phase === phaseFilter,
		) ??
		ADVENTURE_STATIONS[0];

	const handlePhaseChange = (next: MapPhaseFilter) => {
		playSoundEffect("tap");
		setPhaseFilter(next);
		if (next !== "all") {
			const firstInPhase = ADVENTURE_STATIONS.find((s) => s.phase === next);
			if (firstInPhase) setSelectedId(firstInPhase.id);
		}
	};

	const activePhaseMeta = PHASE_META[activeStation.phase];

	return (
		<section aria-labelledby="interactive-map-heading" className="space-y-5">
			<div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
				<div className="max-w-2xl space-y-2">
					<h2
						id="interactive-map-heading"
						className="font-display text-2xl sm:text-3xl font-bold text-text-strong"
					>
						Peta Interaktif Jalur Belajar Kelas 1-6
					</h2>
					<p className="text-sm sm:text-base font-medium text-text-muted">
						Ketuk pos mana saja pada peta untuk melihat materi, kuis, dan misi
						robot di tiap fase Kurikulum Merdeka. Empat pos pembuka bisa
						langsung dicoba gratis.
					</p>
				</div>

				<SegmentedControl
					ariaLabel="Saring peta berdasarkan fase"
					value={phaseFilter}
					onChange={handlePhaseChange}
					className="flex flex-wrap max-w-full self-start lg:self-auto"
					options={[
						{ value: "all", label: "Semua (7 Pos)" },
						{ value: "A", label: "Fase A · Kls 1-2" },
						{ value: "B", label: "Fase B · Kls 3-4" },
						{ value: "C", label: "Fase C · Kls 5-6" },
					]}
				/>
			</div>

			<div className="grid gap-5 lg:grid-cols-12 items-stretch">
				{/* Structured 3-terrace interactive trail map (zero overlap at every width) */}
				<div className="min-w-0 lg:col-span-7 rk-tray p-4 sm:p-5 flex flex-col justify-between gap-4">
					<div className="space-y-3">
						{visiblePhases.map((phase, phaseIdx) => {
							const meta = PHASE_META[phase];
							const stations = ADVENTURE_STATIONS.filter(
								(s) => s.phase === phase,
							);
							const isThreeCol = stations.length === 3;

							return (
								<div key={phase} className="space-y-3">
									<div className="rk-well p-3.5 sm:p-4 space-y-3">
										<div className="flex flex-wrap items-center justify-between gap-2">
											<div className="flex flex-wrap items-center gap-2">
												<span className={meta.badgeClass}>
													{meta.label} · {meta.grades}
												</span>
												<span className="text-xs font-bold text-text-strong">
													{meta.title}
												</span>
											</div>
											<span className="font-mono text-[11px] font-semibold text-text-muted">
												{stations.length} Pos
											</span>
										</div>

										<div
											className={cn(
												"grid gap-2.5",
												isThreeCol
													? "grid-cols-1 sm:grid-cols-3"
													: "grid-cols-1 sm:grid-cols-2",
											)}
										>
											{stations.map((station) => {
												const isSelected = station.id === activeStation.id;
												return (
													<button
														key={station.id}
														type="button"
														aria-pressed={isSelected}
														onClick={() => {
															playSoundEffect("tap");
															setSelectedId(station.id);
														}}
														className={cn(
															"flex min-h-20 flex-col justify-between gap-2 rounded-xl p-3 text-left transition-all",
															isSelected
																? "rk-sheet ring-2 ring-[var(--rk-focus)]"
																: "rk-sheet-flat hover:shadow-[var(--shadow-raised-hover)]",
														)}
													>
														<div className="flex items-center justify-between gap-2">
															<div className="flex items-center gap-2">
																{isSelected ? (
																	<BiboMascot
																		mood="cheering"
																		size={28}
																		animate={false}
																		className="shrink-0"
																	/>
																) : (
																	<span
																		className={cn(
																			"flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold",
																			phase === "A"
																				? "bg-[var(--rk-info-surface)] text-[var(--rk-info-text)]"
																				: phase === "B"
																					? "bg-[var(--rk-warning-surface)] text-[var(--rk-warning-text)]"
																					: "bg-[var(--rk-success-surface)] text-[var(--rk-success-text)]",
																		)}
																	>
																		#{station.stopNumber}
																	</span>
																)}
																<span className="text-[11px] font-semibold text-text-muted">
																	{station.gradeLabel}
																</span>
															</div>
															<Badge
																variant={station.isFree ? "success" : "warning"}
															>
																{station.isFree ? "Gratis" : "Pro"}
															</Badge>
														</div>

														<p className="font-display text-sm font-bold leading-snug text-text-strong">
															{station.title}
														</p>
													</button>
												);
											})}
										</div>
									</div>

									{phaseIdx < visiblePhases.length - 1 && (
										<div
											aria-hidden="true"
											className="flex items-center justify-center text-text-muted"
										>
											<span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface-raised shadow-[var(--shadow-flat)]">
												<ArrowDown className="h-3.5 w-3.5" />
											</span>
										</div>
									)}
								</div>
							);
						})}
					</div>

					<div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-hair pt-3 text-xs font-semibold text-text-muted">
						<div className="flex flex-wrap items-center gap-3">
							<span className="inline-flex items-center gap-1.5">
								<Gift
									className="h-3.5 w-3.5 text-[var(--rk-success-text)]"
									aria-hidden="true"
								/>
								<span>4 Pos Pembuka Gratis (Kls 1-6)</span>
							</span>
							<span className="inline-flex items-center gap-1.5">
								<Crown
									className="h-3.5 w-3.5 text-[var(--rk-warning-text)]"
									aria-hidden="true"
								/>
								<span>3 Pos Lanjutan Murid Pro</span>
							</span>
						</div>
						<span className="inline-flex items-center gap-1 text-text-body">
							<MapPin className="h-3.5 w-3.5" aria-hidden="true" />
							<span>Pos #{activeStation.stopNumber} dipilih</span>
						</span>
					</div>
				</div>

				{/* Selected Station Detail Panel */}
				<Card
					elevation="lifted"
					className="min-w-0 lg:col-span-5 flex flex-col justify-between p-5 sm:p-6 space-y-5"
				>
					<div className="space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div className="flex flex-wrap items-center gap-1.5">
								<span className={activePhaseMeta.badgeClass}>
									{activePhaseMeta.label} · {activeStation.gradeLabel}
								</span>
								<Badge className="font-mono">
									Pos #{activeStation.stopNumber}
								</Badge>
							</div>
							<Badge variant={activeStation.isFree ? "success" : "warning"}>
								{activeStation.isFree ? (
									<>
										<Gift className="h-3 w-3" aria-hidden="true" />
										<span>Gratis Dicoba</span>
									</>
								) : (
									<>
										<Lock className="h-3 w-3" aria-hidden="true" />
										<span>Murid Pro</span>
									</>
								)}
							</Badge>
						</div>

						<div className="space-y-1.5">
							<h3 className="font-display text-xl sm:text-2xl font-bold text-text-strong">
								{activeStation.title}
							</h3>
							<p className="text-sm font-medium leading-relaxed text-text-muted">
								{activeStation.summary}
							</p>
						</div>

						<div className="flex flex-wrap gap-1.5">
							{activeStation.skills.map((skill) => (
								<Badge key={skill}>{skill}</Badge>
							))}
						</div>

						<div className="space-y-2 border-t border-line-hair pt-4">
							<p className="text-xs font-bold uppercase tracking-wide text-text-muted">
								Daftar Aktivitas di Pos Ini
							</p>
							<ul className="space-y-2">
								{activeStation.missions.map((mission, idx) => {
									const meta = MISSION_TYPE_META[mission.type];
									const Icon = meta.icon;
									return (
										<li
											key={mission.title}
											className="rk-well flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm"
										>
											<span className="flex items-center gap-2 min-w-0 font-semibold text-text-strong">
												<span className="font-mono text-xs text-text-muted">
													{idx + 1}.
												</span>
												<span className="truncate">{mission.title}</span>
											</span>
											<span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-text-muted">
												<Icon className="h-3.5 w-3.5" aria-hidden="true" />
												<span>{meta.label}</span>
											</span>
										</li>
									);
								})}
							</ul>
						</div>
					</div>

					<div className="flex flex-col sm:flex-row gap-2.5 border-t border-line-hair pt-4">
						{activeStation.isFree && activeStation.tryLevelId ? (
							<Link
								to="/main/$levelId"
								params={{ levelId: activeStation.tryLevelId }}
								search={{ grade: activeStation.freeGradeHint ?? 1 }}
								className={buttonVariants({
									variant: "primary",
									size: "lg",
									className: "flex-1",
								})}
							>
								<Play className="h-4 w-4 fill-current" aria-hidden="true" />
								<span>Coba Misi Ini Gratis</span>
							</Link>
						) : (
							<Link
								to="/berlangganan"
								className={buttonVariants({
									variant: "amber",
									size: "lg",
									className: "flex-1",
								})}
							>
								<Crown className="h-4 w-4" aria-hidden="true" />
								<span>Buka dengan Murid Pro</span>
							</Link>
						)}
						<Link
							to="/petualangan"
							className={buttonVariants({
								variant: "default",
								size: "lg",
							})}
						>
							<Compass className="h-4 w-4" aria-hidden="true" />
							<span>Semua Misi</span>
							<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
						</Link>
					</div>
				</Card>
			</div>
		</section>
	);
}
