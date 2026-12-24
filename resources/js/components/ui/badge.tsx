import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "#/lib/utils";

const badgeVariants = cva("rk-badge", {
	variants: {
		variant: {
			default: "",
			info: "rk-badge-info",
			success: "rk-badge-success",
			warning: "rk-badge-warning",
			violet: "rk-badge-violet",
			destructive: "rk-badge-danger",
			ink: "rk-badge-ink",
			secondary: "",
			outline: "bg-transparent",
			muted: "",
			phaseA: "rk-badge-info",
			phaseB: "rk-badge-warning",
			phaseC: "rk-badge-success",
		},
	},
	defaultVariants: {
		variant: "default",
	},
});

function Badge({
	className,
	variant,
	...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
	return (
		<span
			data-slot="badge"
			className={cn(badgeVariants({ variant }), className)}
			{...props}
		/>
	);
}

export { Badge, badgeVariants };
