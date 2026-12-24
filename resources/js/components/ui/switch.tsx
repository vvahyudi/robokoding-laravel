import type * as React from "react";
import { cn } from "#/lib/utils";

export function Switch({
	checked,
	onCheckedChange,
	className,
	...props
}: Omit<React.ComponentProps<"button">, "onChange" | "role"> & {
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
}) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			onClick={() => onCheckedChange(!checked)}
			className={cn("rk-switch", className)}
			{...props}
		>
			<span className="rk-switch-thumb" aria-hidden="true" />
		</button>
	);
}
