import {
	ArrowLeft,
	ArrowRight,
	BatteryCharging,
	Box,
	Bug,
	CheckCircle2,
	CornerDownRight,
	Lightbulb,
	Repeat,
	ShieldAlert,
	Star,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BiboMascot } from "#/components/BiboMascot";
import { SpeakButton } from "#/components/SpeakButton";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { playSoundEffect } from "#/lib/audio";
import type { LessonExamSnapshot } from "#/lib/exam-grading";
import type { AvatarId, LessonPayload } from "#/lib/types";
import { cn } from "#/lib/utils";

interface LessonPlayerProps {
	payload: LessonPayload;
	avatarId: AvatarId;
	locked?: boolean;
	onProgressChange?: (snapshot: LessonExamSnapshot) => void;
	onComplete: (stars: number) => void;
}

function CardIllustration({
	kind,
	avatarId,
}: {
	kind: LessonPayload["cards"][number]["illustration"];
	avatarId: AvatarId;
}) {
	switch (kind) {
		case "sequence":
		case "steps":
			return (
				<div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-3">
					{[
						{ n: "1", label: "Ambil Roti" },
						{ n: "2", label: "Oles Selai" },
						{ n: "3", label: "Siap Dimakan" },
					].map((item, idx) => (
						<div key={item.n} className="flex items-center gap-2">
							<div className="rk-well flex flex-col items-center gap-1.5 px-4 py-3">
								<Badge variant="info">Langkah {item.n}</Badge>
								<span className="text-sm font-bold text-text-strong">
									{item.label}
								</span>
							</div>
							{idx < 2 && (
								<ArrowRight
									className="h-4 w-4 text-text-muted shrink-0"
									aria-hidden="true"
								/>
							)}
						</div>
					))}
				</div>
			);
		case "arrows":
			return (
				<div className="flex flex-wrap items-center justify-center gap-2.5 py-3">
					{[
						{ label: "Atas", tone: "rk-badge-info" },
						{ label: "Bawah", tone: "rk-badge-warning" },
						{ label: "Kiri", tone: "rk-badge-violet" },
						{ label: "Kanan", tone: "rk-badge-success" },
					].map((d) => (
						<div
							key={d.label}
							className={cn(
								"flex flex-col items-center rounded-xl px-5 py-3 text-sm font-bold",
								d.tone,
							)}
						>
							<span>{d.label}</span>
						</div>
					))}
				</div>
			);
		case "loop":
			return (
				<div className="flex flex-col sm:flex-row items-center justify-center gap-3 py-3">
					<div className="rk-well px-4 py-3 text-center">
						<p className="text-xs font-semibold text-text-muted">
							Cara Panjang
						</p>
						<p className="mt-1 font-mono text-sm font-bold text-text-strong">
							Maju + Maju + Maju + Maju
						</p>
					</div>
					<ArrowRight
						className="h-5 w-5 text-text-muted rotate-90 sm:rotate-0"
						aria-hidden="true"
					/>
					<div className="rk-alert rk-alert-violet flex-col items-center gap-1 px-5 py-3 text-center">
						<p className="text-xs font-bold">Cara Hemat (Loop)</p>
						<p className="inline-flex items-center gap-1.5 font-display text-base font-bold text-text-strong">
							<Repeat className="h-4 w-4" aria-hidden="true" />
							<span>Ulangi 4x [Maju]</span>
						</p>
					</div>
				</div>
			);
		case "bug":
			return (
				<div className="flex flex-wrap items-center justify-center gap-2 py-3">
					<Badge variant="success" className="px-3 py-1.5 text-xs">
						<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
						<span>1. Maju</span>
					</Badge>
					<Badge variant="destructive" className="px-3 py-1.5 text-xs">
						<Bug className="h-3.5 w-3.5" aria-hidden="true" />
						<span>2. Belok Salah</span>
					</Badge>
					<Badge variant="success" className="px-3 py-1.5 text-xs">
						<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
						<span>3. Maju</span>
					</Badge>
				</div>
			);
		case "condition":
			return (
				<div className="flex flex-col sm:flex-row items-center justify-center gap-3 py-3">
					<div className="rk-alert rk-alert-warning flex-col items-center gap-1 px-4 py-3 text-center">
						<span className="inline-flex items-center gap-1 text-xs font-bold">
							<ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
							JIKA Sensor
						</span>
						<p className="text-sm font-bold text-text-strong">
							Ada Batu di Depan?
						</p>
					</div>
					<ArrowRight
						className="h-5 w-5 text-text-muted rotate-90 sm:rotate-0"
						aria-hidden="true"
					/>
					<div className="rk-alert rk-alert-success flex-col items-center gap-1 px-4 py-3 text-center">
						<span className="inline-flex items-center gap-1 text-xs font-bold">
							<CornerDownRight className="h-3.5 w-3.5" aria-hidden="true" />
							MAKA Aksi
						</span>
						<p className="text-sm font-bold text-text-strong">Belok Kanan</p>
					</div>
				</div>
			);
		case "variable":
			return (
				<div className="flex flex-col sm:flex-row items-center justify-center gap-3 py-3">
					<div className="rk-alert rk-alert-info flex-col items-center gap-1 px-5 py-3 text-center">
						<p className="text-xs font-bold">Kotak Variabel: skor</p>
						<p className="inline-flex items-center gap-1.5 font-display text-2xl font-bold text-text-strong tabular-nums">
							<Box className="h-5 w-5" aria-hidden="true" />
							<span>10</span>
						</p>
					</div>
					<Badge variant="warning" className="px-3 py-1 font-mono text-sm">
						+ 5
					</Badge>
					<ArrowRight
						className="h-5 w-5 text-text-muted rotate-90 sm:rotate-0"
						aria-hidden="true"
					/>
					<div className="rk-alert rk-alert-success flex-col items-center gap-1 px-5 py-3 text-center">
						<p className="text-xs font-bold">Isi Baru: skor</p>
						<p className="inline-flex items-center gap-1.5 font-display text-2xl font-bold text-text-strong tabular-nums">
							<Box className="h-5 w-5" aria-hidden="true" />
							<span>15</span>
						</p>
					</div>
				</div>
			);
		case "battery":
			return (
				<div className="flex items-center justify-center gap-4 py-3">
					<BiboMascot
						avatarId={avatarId}
						mood="cheering"
						size={72}
						animate={false}
					/>
					<ArrowRight className="h-6 w-6 text-text-muted" aria-hidden="true" />
					<div className="rk-alert rk-alert-success flex h-18 w-18 items-center justify-center p-0">
						<BatteryCharging className="h-9 w-9" aria-hidden="true" />
					</div>
				</div>
			);
		default:
			return (
				<div className="flex items-center justify-center gap-4 py-3">
					<BiboMascot
						avatarId={avatarId}
						mood="happy"
						size={82}
						animate={false}
					/>
					<div className="rk-alert rk-alert-warning flex h-18 w-18 items-center justify-center p-0">
						<Star className="h-9 w-9 fill-current" aria-hidden="true" />
					</div>
				</div>
			);
	}
}

export function LessonPlayer({
	payload,
	avatarId,
	locked = false,
	onProgressChange,
	onComplete,
}: LessonPlayerProps) {
	const [cardIndex, setCardIndex] = useState(0);
	const [maxReached, setMaxReached] = useState(0);
	const [showCheck, setShowCheck] = useState(false);
	const [selectedOption, setSelectedOption] = useState<string | null>(null);
	const [mistakes, setMistakes] = useState(0);
	const [solved, setSolved] = useState(false);

	useEffect(() => {
		setMaxReached((prev) => Math.max(prev, cardIndex));
	}, [cardIndex]);

	useEffect(() => {
		onProgressChange?.({
			maxCardIndexReached: maxReached,
			totalCards: payload.cards.length,
			quickCheckSolved: solved,
			mistakes,
		});
	}, [maxReached, payload.cards.length, solved, mistakes, onProgressChange]);

	const totalCards = payload.cards.length;
	const currentCard = payload.cards[cardIndex];

	if (!showCheck && currentCard) {
		const isLast = cardIndex === totalCards - 1;
		return (
			<div className="mx-auto max-w-3xl space-y-4">
				<div
					className="flex flex-wrap items-center justify-center gap-2"
					role="tablist"
					aria-label="Navigasi kartu materi"
				>
					{payload.cards.map((c, idx) => (
						<Button
							key={c.id}
							variant={
								idx === cardIndex
									? "sky"
									: idx < cardIndex
										? "primary"
										: "default"
							}
							size="sm"
							disabled={locked}
							onClick={() => {
								playSoundEffect("tap");
								setCardIndex(idx);
							}}
							aria-label={`Kartu ${idx + 1}`}
							aria-current={idx === cardIndex ? "step" : undefined}
							className="min-w-10 font-mono"
						>
							{idx + 1}
						</Button>
					))}
				</div>

				<Card>
					<CardContent className="p-6 sm:p-8 space-y-5">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<Badge variant="info">
								Kartu {cardIndex + 1} dari {totalCards}
							</Badge>
							<SpeakButton
								text={`${currentCard.title}. ${currentCard.body}${currentCard.callout ? `. ${currentCard.callout}` : ""}`}
								mood={currentCard.biboMood}
							/>
						</div>

						<CardIllustration
							kind={currentCard.illustration}
							avatarId={avatarId}
						/>

						<div className="text-center space-y-3">
							<h2 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
								{currentCard.title}
							</h2>
							<p className="mx-auto max-w-xl text-base sm:text-lg font-semibold leading-relaxed text-text-body">
								{currentCard.body}
							</p>
							{currentCard.callout && (
								<div className="mx-auto max-w-xl pt-1 text-left">
									<Alert
										tone="warning"
										icon={
											<Lightbulb
												className="mt-0.5 h-4 w-4 shrink-0"
												aria-hidden="true"
											/>
										}
									>
										<span className="font-bold">{currentCard.callout}</span>
									</Alert>
								</div>
							)}
						</div>

						<div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line-hair">
							<Button
								variant="default"
								size="play"
								disabled={cardIndex === 0}
								onClick={() => {
									playSoundEffect("tap");
									setCardIndex((i) => Math.max(0, i - 1));
								}}
							>
								<ArrowLeft className="h-4 w-4" aria-hidden="true" />
								<span>Sebelumnya</span>
							</Button>

							<Button
								variant="sky"
								size="play"
								onClick={() => {
									playSoundEffect("tap");
									if (isLast) {
										setShowCheck(true);
									} else {
										setCardIndex((i) => i + 1);
									}
								}}
							>
								<span>{isLast ? "Lanjut Cek Pemahaman" : "Berikutnya"}</span>
								<ArrowRight className="h-4 w-4" aria-hidden="true" />
							</Button>
						</div>
					</CardContent>
				</Card>
			</div>
		);
	}

	const check = payload.quickCheck;
	const isCorrect = selectedOption === check.correctOptionId;

	const handleSelect = (optionId: string) => {
		if (solved || locked) return;
		setSelectedOption(optionId);
		if (optionId === check.correctOptionId) {
			playSoundEffect("win");
			setSolved(true);
			const stars = mistakes === 0 ? 3 : 2;
			onComplete(stars);
		} else {
			playSoundEffect("bump");
			setMistakes((m) => m + 1);
		}
	};

	return (
		<div className="mx-auto max-w-3xl">
			<Card>
				<CardContent className="p-6 sm:p-8 space-y-6">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<Badge variant="success">
							<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
							<span>Cek Pemahaman Kilat</span>
						</Badge>
						<SpeakButton text={check.question} mood="thinking" />
					</div>

					<div className="flex flex-col sm:flex-row items-center gap-4">
						<BiboMascot
							avatarId={avatarId}
							mood={
								solved
									? "cheering"
									: selectedOption && !isCorrect
										? "encouraging"
										: "thinking"
							}
							size={72}
							animate={false}
						/>
						<h2 className="font-display text-xl sm:text-2xl font-bold text-text-strong text-center sm:text-left">
							{check.question}
						</h2>
					</div>

					<div className="grid gap-3">
						{check.options.map((opt) => {
							const picked = selectedOption === opt.id;
							const right = picked && opt.id === check.correctOptionId;
							const wrong = picked && opt.id !== check.correctOptionId;
							return (
								<button
									key={opt.id}
									type="button"
									onClick={() => handleSelect(opt.id)}
									className={cn(
										"rk-sheet rk-card-interactive flex min-h-16 items-center gap-4 px-5 py-3.5 text-left text-base sm:text-lg font-bold text-text-strong",
										right && "rk-alert-success ring-2 ring-[var(--rk-primary)]",
										wrong && "rk-alert-danger ring-2 ring-[var(--rk-danger)]",
									)}
								>
									<span className="text-2xl" aria-hidden="true">
										{opt.emoji}
									</span>
									<span className="flex-1">{opt.label}</span>
									{right && (
										<CheckCircle2
											className="h-5 w-5 shrink-0 text-[var(--rk-success-text)]"
											aria-hidden="true"
										/>
									)}
								</button>
							);
						})}
					</div>

					{selectedOption && (
						<Alert tone={isCorrect ? "success" : "danger"}>
							<span className="font-bold">
								{isCorrect ? check.successFeedback : check.retryFeedback}
							</span>
						</Alert>
					)}

					<div className="flex justify-start pt-2 border-t border-line-hair">
						<Button
							variant="default"
							size="lg"
							onClick={() => {
								playSoundEffect("tap");
								setShowCheck(false);
							}}
						>
							<ArrowLeft className="h-4 w-4" aria-hidden="true" />
							<span>Baca Kartu Lagi</span>
						</Button>
					</div>
				</CardContent>
			</Card>
		</div>
	);
}
