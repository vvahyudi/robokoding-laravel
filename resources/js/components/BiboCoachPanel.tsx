import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "#/lib/use-server-fn";
import { Bot, Crown, Lightbulb, Loader2 } from "lucide-react";
import { useState } from "react";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { playSoundEffect } from "#/lib/audio";
import { getActiveStudentToken } from "#/lib/student-session";
import type { AvatarId, BiboMood, LevelType, Phase } from "#/lib/types";
import { askBiboCoachFn } from "#/server/ai-functions";
import { BiboMascot } from "./BiboMascot";
import { ParentalGateModal } from "./ParentalGateModal";
import { SpeakButton } from "./SpeakButton";

interface BiboCoachPanelProps {
	phase: Phase;
	levelTitle: string;
	levelType: LevelType;
	instruction: string;
	baseHint: string;
	parSteps: number | null;
	avatarId: AvatarId;
	studentNickname?: string;
	currentBlocks?: string[];
	lastFeedback?: string;
}

export function BiboCoachPanel({
	phase,
	levelTitle,
	levelType,
	instruction,
	baseHint,
	parSteps,
	avatarId,
	studentNickname,
	currentBlocks,
	lastFeedback,
}: BiboCoachPanelProps) {
	const askCoach = useServerFn(askBiboCoachFn);
	const [showBaseHint, setShowBaseHint] = useState(false);
	const [gateOpen, setGateOpen] = useState(false);
	const [coachReply, setCoachReply] = useState<{
		message: string;
		mood: BiboMood;
		aiPowered: boolean;
		requiresPro: boolean;
	} | null>(null);

	const coachMutation = useMutation({
		mutationFn: async () =>
			askCoach({
				data: {
					phase,
					levelTitle,
					levelType,
					instruction,
					baseHint,
					parSteps,
					currentBlocks,
					lastFeedback,
					studentNickname,
					studentToken: getActiveStudentToken(),
				},
			}),
		onSuccess: (res) => {
			playSoundEffect("bonus");
			setCoachReply({
				message: res.message,
				mood: res.mood,
				aiPowered: res.ok,
				requiresPro: Boolean(res.requiresPro),
			});
		},
		onError: () => {
			playSoundEffect("bump");
			setCoachReply({
				message: `Koneksi ke Asisten Bibo terputus. Sementara gunakan petunjuk guru ini: ${baseHint}`,
				mood: "encouraging",
				aiPowered: false,
				requiresPro: false,
			});
		},
	});

	return (
		<>
			<Card>
				<CardContent className="p-4 space-y-3">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div className="flex items-center gap-2.5">
							<span className="rk-badge rk-badge-violet h-9 w-9 p-0">
								<Bot className="h-4 w-4" aria-hidden="true" />
							</span>
							<div>
								<p className="font-display text-sm font-bold text-text-strong">
									Pendamping Belajar Bibo
								</p>
								<p className="text-xs font-medium text-text-muted">
									Butuh arahan? Buka petunjuk guru atau minta saran langkah.
								</p>
							</div>
						</div>

						<div className="flex flex-wrap items-center gap-2">
							<Button
								variant="default"
								size="lg"
								onClick={() => {
									playSoundEffect("tap");
									setShowBaseHint((v) => !v);
								}}
								className="text-xs"
							>
								<Lightbulb className="h-4 w-4" aria-hidden="true" />
								<span>
									{showBaseHint ? "Tutup Petunjuk" : "Petunjuk Gratis"}
								</span>
							</Button>

							<Button
								variant="violet"
								size="lg"
								disabled={coachMutation.isPending}
								onClick={() => {
									playSoundEffect("tap");
									coachMutation.mutate();
								}}
								className="text-xs sm:text-sm"
							>
								{coachMutation.isPending ? (
									<>
										<Loader2
											className="h-4 w-4 animate-spin"
											aria-hidden="true"
										/>
										<span>Bibo Berpikir...</span>
									</>
								) : (
									<>
										<Bot className="h-4 w-4" aria-hidden="true" />
										<span>
											{coachReply ? "Minta Saran Lagi" : "Tanya Bibo Coach"}
										</span>
									</>
								)}
							</Button>
						</div>
					</div>

					{showBaseHint && (
						<Alert
							tone="warning"
							icon={
								<Lightbulb
									className="mt-0.5 h-4 w-4 shrink-0"
									aria-hidden="true"
								/>
							}
							action={<SpeakButton text={baseHint} mood="thinking" compact />}
						>
							<span className="font-semibold">Petunjuk: {baseHint}</span>
						</Alert>
					)}

					{coachReply && (
						<div className="rk-well flex items-start gap-3 p-3.5">
							<div className="shrink-0">
								<BiboMascot
									avatarId={avatarId}
									mood={coachReply.mood}
									size={48}
									animate={false}
								/>
							</div>
							<div className="flex-1 space-y-2">
								<p className="text-sm font-semibold leading-relaxed text-text-strong">
									{coachReply.message}
								</p>
								{coachReply.aiPowered && (
									<Badge variant="violet">Saran Bibo Coach</Badge>
								)}
								{coachReply.requiresPro && (
									<div>
										<Button
											variant="amber"
											size="sm"
											onClick={() => setGateOpen(true)}
										>
											<Crown className="h-3.5 w-3.5" aria-hidden="true" />
											<span>Buka Bibo Coach Pro</span>
										</Button>
									</div>
								)}
							</div>
							<SpeakButton
								text={coachReply.message}
								mood={coachReply.mood}
								compact
							/>
						</div>
					)}
				</CardContent>
			</Card>

			<ParentalGateModal
				open={gateOpen}
				onClose={() => setGateOpen(false)}
				featureTitle="Pendamping Belajar Bibo Coach"
				avatarId={avatarId}
			/>
		</>
	);
}
