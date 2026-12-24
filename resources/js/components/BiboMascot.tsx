import { Star } from "lucide-react";
import { AVATAR_OPTIONS, type AvatarId, type BiboMood } from "#/lib/types";
import { cn } from "#/lib/utils";
import { SpeakButton } from "./SpeakButton";

interface BiboMascotProps {
	avatarId?: AvatarId;
	mood?: BiboMood;
	size?: number;
	className?: string;
	animate?: boolean;
}

export function BiboMascot({
	avatarId = "bibo-sky",
	mood = "happy",
	size = 88,
	className = "",
	animate = false,
}: BiboMascotProps) {
	const palette =
		AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];

	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 120 120"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={cn(animate && "animate-star-pop", className)}
			role="img"
			aria-label={`Robot Bibo (${mood})`}
		>
			<line
				x1="60"
				y1="26"
				x2="60"
				y2="13"
				stroke="#334155"
				strokeWidth="4.5"
				strokeLinecap="round"
			/>
			<circle
				cx="60"
				cy="10"
				r="6.5"
				fill={mood === "cheering" ? "#FBBF24" : palette.accent}
				stroke="#0F172A"
				strokeWidth="2.5"
			/>
			{mood === "cheering" && (
				<path
					d="M42 10L36 6M78 10L84 6M60 2V0"
					stroke="#F59E0B"
					strokeWidth="2.5"
					strokeLinecap="round"
				/>
			)}

			<rect
				x="14"
				y="46"
				width="10"
				height="22"
				rx="5"
				fill={palette.accent}
				stroke="#0F172A"
				strokeWidth="2.5"
			/>
			<rect
				x="96"
				y="46"
				width="10"
				height="22"
				rx="5"
				fill={palette.accent}
				stroke="#0F172A"
				strokeWidth="2.5"
			/>

			<rect
				x="22"
				y="26"
				width="76"
				height="64"
				rx="22"
				fill={palette.primary}
				stroke="#0F172A"
				strokeWidth="3"
			/>

			<path
				d="M34 34H54"
				stroke="white"
				strokeOpacity="0.55"
				strokeWidth="4"
				strokeLinecap="round"
			/>

			<rect
				x="31"
				y="39"
				width="58"
				height="38"
				rx="14"
				fill="#0F172A"
				stroke={palette.secondary}
				strokeWidth="2.5"
			/>

			{mood === "cheering" ? (
				<>
					<path
						d="M42 56C44 50 50 50 52 56"
						stroke="#38BDF8"
						strokeWidth="4"
						strokeLinecap="round"
					/>
					<path
						d="M68 56C70 50 76 50 78 56"
						stroke="#38BDF8"
						strokeWidth="4"
						strokeLinecap="round"
					/>
				</>
			) : mood === "thinking" ? (
				<>
					<circle cx="47" cy="54" r="5" fill="#38BDF8" />
					<circle cx="73" cy="51" r="6" fill="#FBBF24" />
					<circle cx="48.5" cy="52.5" r="1.8" fill="white" />
					<circle cx="74.5" cy="49" r="2" fill="white" />
				</>
			) : mood === "encouraging" ? (
				<>
					<circle cx="47" cy="54" r="5.5" fill="#FB7185" />
					<circle cx="73" cy="54" r="5.5" fill="#FB7185" />
					<circle cx="49" cy="52" r="2" fill="white" />
					<circle cx="75" cy="52" r="2" fill="white" />
				</>
			) : (
				<>
					<circle cx="47" cy="54" r="5.5" fill="#38BDF8" />
					<circle cx="73" cy="54" r="5.5" fill="#38BDF8" />
					<circle cx="49" cy="52" r="2" fill="white" />
					<circle cx="75" cy="52" r="2" fill="white" />
				</>
			)}

			{mood === "cheering" ? (
				<path
					d="M50 64C53 71 67 71 70 64"
					stroke="#34D399"
					strokeWidth="3.5"
					strokeLinecap="round"
					fill="#34D399"
					fillOpacity="0.25"
				/>
			) : mood === "thinking" ? (
				<path
					d="M53 66H67"
					stroke="#FBBF24"
					strokeWidth="3.5"
					strokeLinecap="round"
				/>
			) : mood === "encouraging" ? (
				<path
					d="M52 67C56 64 64 64 68 67"
					stroke="#FDA4AF"
					strokeWidth="3.5"
					strokeLinecap="round"
				/>
			) : (
				<path
					d="M51 64C55 69 65 69 69 64"
					stroke="#34D399"
					strokeWidth="3.5"
					strokeLinecap="round"
				/>
			)}

			<rect
				x="38"
				y="90"
				width="44"
				height="22"
				rx="10"
				fill={palette.secondary}
				stroke="#0F172A"
				strokeWidth="3"
			/>
			<circle cx="52" cy="101" r="3.5" fill={palette.primary} />
			<circle cx="68" cy="101" r="3.5" fill={palette.accent} />
		</svg>
	);
}

export function StarRow({
	stars,
	max = 3,
	size = 20,
}: {
	stars: number;
	max?: number;
	size?: number;
}) {
	const slots = Array.from({ length: max }, (_, n) => n + 1);
	return (
		<div
			role="img"
			className="inline-flex items-center gap-1"
			aria-label={`${stars} dari ${max} bintang`}
		>
			{slots.map((slot) => {
				const filled = slot <= stars;
				return (
					<Star
						key={`star-slot-${slot}`}
						size={size}
						aria-hidden="true"
						className={
							filled
								? "fill-amber-400 text-amber-600"
								: "fill-surface-inset text-text-muted/35"
						}
					/>
				);
			})}
		</div>
	);
}

export function BiboDialogue({
	text,
	mood = "happy",
	avatarId = "bibo-sky",
	tone = "sky",
	showReadAloud = true,
}: {
	text: string;
	mood?: BiboMood;
	avatarId?: AvatarId;
	tone?: "sky" | "emerald" | "coral" | "amber";
	showReadAloud?: boolean;
}) {
	const toneClass = {
		sky: "rk-alert-info",
		emerald: "rk-alert-success",
		coral: "rk-alert-danger",
		amber: "rk-alert-warning",
	}[tone];

	return (
		<div
			className={cn(
				"rk-alert flex-col sm:flex-row items-center gap-3.5 p-4",
				toneClass,
			)}
		>
			<div className="shrink-0">
				<BiboMascot avatarId={avatarId} mood={mood} size={64} animate={false} />
			</div>
			<div className="min-w-0 w-full flex-1 text-center sm:text-left">
				<p className="break-words [overflow-wrap:anywhere] text-base font-bold leading-snug text-text-strong">
					{text}
				</p>
			</div>
			{showReadAloud && <SpeakButton text={text} mood={mood} />}
		</div>
	);
}
