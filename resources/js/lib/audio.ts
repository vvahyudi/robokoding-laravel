const SOUND_STORAGE_KEY = "robokoding_sound_enabled";
const MAX_TTS_CACHE_ENTRIES = 40;

const ttsAudioCache = new Map<string, string>();
let activeHtmlAudio: HTMLAudioElement | null = null;

export function getSoundEnabled(): boolean {
	if (typeof window === "undefined") return true;
	try {
		const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
		return raw === null ? true : raw === "true";
	} catch {
		return true;
	}
}

export function setSoundEnabled(enabled: boolean): void {
	if (typeof window === "undefined") return;
	if (!enabled) {
		stopSpeaking();
	}
	try {
		window.localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
		window.dispatchEvent(
			new CustomEvent("robokoding:sound-changed", { detail: enabled }),
		);
	} catch {
		// ignore storage quota errors
	}
}

type SoundEffect = "tap" | "step" | "turn" | "bonus" | "bump" | "win";

function getAudioContext(): AudioContext | null {
	if (typeof window === "undefined") return null;
	const AudioCtx =
		window.AudioContext ||
		(window as unknown as { webkitAudioContext?: typeof AudioContext })
			.webkitAudioContext;
	if (!AudioCtx) return null;
	return new AudioCtx();
}

export function playSoundEffect(effect: SoundEffect, muted?: boolean): void {
	if (muted || !getSoundEnabled()) return;
	const ctx = getAudioContext();
	if (!ctx) return;

	try {
		const now = ctx.currentTime;
		const playTone = (
			freq: number,
			startOffset: number,
			duration: number,
			type: OscillatorType = "sine",
			gainPeak = 0.12,
		) => {
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.type = type;
			osc.frequency.setValueAtTime(freq, now + startOffset);
			gain.gain.setValueAtTime(0.001, now + startOffset);
			gain.gain.exponentialRampToValueAtTime(
				gainPeak,
				now + startOffset + 0.02,
			);
			gain.gain.exponentialRampToValueAtTime(
				0.001,
				now + startOffset + duration,
			);
			osc.connect(gain);
			gain.connect(ctx.destination);
			osc.start(now + startOffset);
			osc.stop(now + startOffset + duration + 0.02);
		};

		switch (effect) {
			case "tap":
				playTone(520, 0, 0.07, "triangle", 0.09);
				break;
			case "step":
				playTone(390, 0, 0.09, "sine", 0.08);
				break;
			case "turn":
				playTone(460, 0, 0.07, "triangle", 0.08);
				playTone(580, 0.06, 0.07, "triangle", 0.07);
				break;
			case "bonus":
				playTone(660, 0, 0.1, "sine", 0.11);
				playTone(880, 0.09, 0.14, "sine", 0.11);
				break;
			case "bump":
				playTone(210, 0, 0.12, "sawtooth", 0.08);
				playTone(165, 0.1, 0.16, "triangle", 0.08);
				break;
			case "win":
				playTone(523.25, 0, 0.12, "triangle", 0.12);
				playTone(659.25, 0.11, 0.12, "triangle", 0.12);
				playTone(783.99, 0.22, 0.14, "triangle", 0.12);
				playTone(1046.5, 0.35, 0.28, "sine", 0.13);
				break;
		}
		window.setTimeout(() => {
			void ctx.close().catch(() => {});
		}, 900);
	} catch {
		// ignore Web Audio autoplay blocks
	}
}

export function getCachedTtsAudio(cacheKey: string): string | undefined {
	return ttsAudioCache.get(cacheKey);
}

export function setCachedTtsAudio(cacheKey: string, dataUri: string): void {
	if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
		const oldestKey = ttsAudioCache.keys().next().value;
		if (oldestKey) ttsAudioCache.delete(oldestKey);
	}
	ttsAudioCache.set(cacheKey, dataUri);
}

export function stopSpeaking(): void {
	if (activeHtmlAudio) {
		try {
			activeHtmlAudio.pause();
			activeHtmlAudio.currentTime = 0;
		} catch {
			// ignore
		}
		activeHtmlAudio = null;
	}
	if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
	try {
		window.speechSynthesis.cancel();
	} catch {
		// ignore
	}
}

export function playAudioDataUri(
	dataUri: string,
	onEnd?: () => void,
): HTMLAudioElement | null {
	if (typeof window === "undefined") return null;
	stopSpeaking();
	try {
		const audio = new Audio(dataUri);
		activeHtmlAudio = audio;
		audio.onended = () => {
			if (activeHtmlAudio === audio) activeHtmlAudio = null;
			onEnd?.();
		};
		audio.onerror = () => {
			if (activeHtmlAudio === audio) activeHtmlAudio = null;
			onEnd?.();
		};
		void audio.play().catch(() => {
			if (activeHtmlAudio === audio) activeHtmlAudio = null;
			onEnd?.();
		});
		return audio;
	} catch {
		onEnd?.();
		return null;
	}
}

export function speakIndonesian(text: string, onEnd?: () => void): boolean {
	if (typeof window === "undefined" || !("speechSynthesis" in window)) {
		onEnd?.();
		return false;
	}
	try {
		stopSpeaking();
		const utterance = new SpeechSynthesisUtterance(text);
		utterance.lang = "id-ID";
		utterance.rate = 0.94;
		utterance.pitch = 1.08;

		const voices = window.speechSynthesis.getVoices();
		const idVoice =
			voices.find((v) => v.lang.toLowerCase().startsWith("id")) ??
			voices.find((v) => v.lang.toLowerCase().includes("ms"));
		if (idVoice) {
			utterance.voice = idVoice;
		}
		utterance.onend = () => onEnd?.();
		utterance.onerror = () => onEnd?.();
		window.speechSynthesis.speak(utterance);
		return true;
	} catch {
		onEnd?.();
		return false;
	}
}
