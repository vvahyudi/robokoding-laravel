import { cn } from "#/lib/utils";

export function Progress({
	value,
	label,
	tone = "primary",
	className,
}: {
	value: number;
	label?: string;
	tone?: "primary" | "warning" | "danger";
	className?: string;
}) {
	const clamped = Math.max(0, Math.min(100, value));
	const fillColor =
		tone === "danger"
			? "var(--rk-danger)"
			: tone === "warning"
				? "var(--rk-amber)"
				: "var(--rk-primary)";

	return (
		<div
			role="progressbar"
			aria-valuenow={Math.round(clamped)}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-label={label}
			className={cn("rk-progress", className)}
		>
			<div
				className="rk-progress-fill"
				style={{ width: `${clamped}%`, backgroundColor: fillColor }}
			/>
		</div>
	);
}
