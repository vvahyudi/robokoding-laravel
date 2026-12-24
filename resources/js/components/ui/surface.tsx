import type * as React from "react";
import { cn } from "#/lib/utils";

function Tray({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div data-slot="tray" className={cn("rk-tray p-4", className)} {...props} />
	);
}

function Well({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div data-slot="well" className={cn("rk-well p-4", className)} {...props} />
	);
}

function Sheet({
	elevation = "raised",
	interactive = false,
	className,
	...props
}: React.ComponentProps<"div"> & {
	elevation?: "flat" | "raised" | "lifted" | "floating";
	interactive?: boolean;
}) {
	const elevationClass =
		elevation === "flat"
			? "rk-sheet-flat"
			: elevation === "lifted"
				? "rk-sheet-lifted"
				: elevation === "floating"
					? "rk-sheet-floating"
					: "rk-sheet";

	return (
		<div
			data-slot="sheet"
			className={cn(
				elevationClass,
				interactive && "rk-card-interactive",
				className,
			)}
			{...props}
		/>
	);
}

export { Sheet, Tray, Well };
