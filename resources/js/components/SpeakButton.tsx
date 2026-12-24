import { useServerFn } from "#/lib/use-server-fn";
import { Loader2, Square, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	getCachedTtsAudio,
	playAudioDataUri,
	setCachedTtsAudio,
	speakIndonesian,
	stopSpeaking,
} from "#/lib/audio";
import { getActiveStudentToken } from "#/lib/student-session";
import type { BiboMood } from "#/lib/types";
import { synthesizeSpeechFn } from "#/server/ai-functions";

interface SpeakButtonProps {
	text: string;
	mood?: BiboMood;
	label?: string;
	compact?: boolean;
	className?: string;
}

export function SpeakButton({
	text,
	mood = "happy",
	label = "Bacakan",
	compact = false,
	className = "",
}: SpeakButtonProps) {
	const synthesizeSpeech = useServerFn(synthesizeSpeechFn);
	const [status, setStatus] = useState<"idle" | "loading" | "playing">("idle");

	useEffect(() => {
		return () => {
			if (status === "playing") {
				stopSpeaking();
			}
		};
	}, [status]);

	const handleToggle = async () => {
		if (status === "playing") {
			stopSpeaking();
			setStatus("idle");
			return;
		}
		if (status === "loading") return;

		const trimmed = text.trim();
		if (!trimmed) return;

		const cacheKey = `${mood}:${trimmed}`;
		const cached = getCachedTtsAudio(cacheKey);
		if (cached) {
			setStatus("playing");
			playAudioDataUri(cached, () => setStatus("idle"));
			return;
		}

		setStatus("loading");
		try {
			const res = await synthesizeSpeech({
				data: {
					text: trimmed.slice(0, 600),
					mood,
					voice: "Puck",
					studentToken: getActiveStudentToken(),
				},
			});

			if (res.ok && res.audioBase64) {
				const dataUri = `data:${res.mimeType};base64,${res.audioBase64}`;
				setCachedTtsAudio(cacheKey, dataUri);
				setStatus("playing");
				playAudioDataUri(dataUri, () => setStatus("idle"));
				return;
			}
		} catch {
			// Fall back smoothly to browser speechSynthesis
		}

		setStatus("playing");
		const started = speakIndonesian(trimmed, () => setStatus("idle"));
		if (!started) {
			setStatus("idle");
		}
	};

	if (compact) {
		return (
			<Button
				variant={status === "playing" ? "primary" : "default"}
				size="iconLg"
				onClick={() => void handleToggle()}
				aria-label={
					status === "playing" ? "Hentikan suara" : "Bacakan dengan suara Bibo"
				}
				title={
					status === "playing" ? "Hentikan suara" : "Bacakan dengan suara Bibo"
				}
				className={className}
			>
				{status === "loading" ? (
					<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
				) : status === "playing" ? (
					<Square className="h-4 w-4 fill-current" aria-hidden="true" />
				) : (
					<Volume2 className="h-4 w-4" aria-hidden="true" />
				)}
			</Button>
		);
	}

	return (
		<Button
			variant={status === "playing" ? "primary" : "default"}
			size="lg"
			onClick={() => void handleToggle()}
			disabled={status === "loading"}
			title="Bacakan dengan suara natural Bibo"
			className={className}
		>
			{status === "loading" ? (
				<>
					<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
					<span>Menyiapkan...</span>
				</>
			) : status === "playing" ? (
				<>
					<Square className="h-4 w-4 fill-current" aria-hidden="true" />
					<span>Berhenti</span>
				</>
			) : (
				<>
					<Volume2 className="h-4 w-4" aria-hidden="true" />
					<span>{label}</span>
				</>
			)}
		</Button>
	);
}
