import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { getSoundEnabled, playSoundEffect, setSoundEnabled } from "#/lib/audio";
import { cn } from "#/lib/utils";

interface FloatingSoundToggleProps {
	hasSidebar?: boolean;
}

export function FloatingSoundToggle({
	hasSidebar = false,
}: FloatingSoundToggleProps) {
	const [soundOn, setSoundOn] = useState(true);

	useEffect(() => {
		setSoundOn(getSoundEnabled());
		const sync = () => setSoundOn(getSoundEnabled());
		window.addEventListener("robokoding:sound-changed", sync);
		window.addEventListener("storage", sync);
		return () => {
			window.removeEventListener("robokoding:sound-changed", sync);
			window.removeEventListener("storage", sync);
		};
	}, []);

	const handleToggle = () => {
		const next = !soundOn;
		setSoundOn(next);
		setSoundEnabled(next);
		if (next) {
			playSoundEffect("tap", false);
		}
	};

	return (
		<button
			type="button"
			aria-pressed={soundOn}
			aria-label={
				soundOn
					? "Matikan efek suara dan audio Bibo"
					: "Aktifkan efek suara dan audio Bibo"
			}
			title={
				soundOn
					? "Suara aktif (klik untuk senyapkan)"
					: "Mode senyap (klik untuk aktifkan suara)"
			}
			onClick={handleToggle}
			className={cn(
				"rk-sheet-floating rk-card-interactive fixed bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex h-11 w-11 items-center justify-center rounded-full opacity-85 transition-opacity hover:opacity-100 focus-visible:opacity-100",
				hasSidebar ? "left-4 lg:left-[17rem]" : "left-4",
			)}
		>
			{soundOn ? (
				<>
					<Volume2
						className="h-4.5 w-4.5 text-[var(--rk-primary)]"
						aria-hidden="true"
					/>
					<span
						aria-hidden="true"
						className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[var(--rk-primary)]"
					/>
				</>
			) : (
				<VolumeX className="h-4.5 w-4.5 text-text-muted" aria-hidden="true" />
			)}
		</button>
	);
}
