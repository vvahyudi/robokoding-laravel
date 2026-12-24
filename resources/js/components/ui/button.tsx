import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "#/lib/utils";

const buttonVariants = cva(
	"rk-btn whitespace-nowrap [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
	{
		variants: {
			variant: {
				default: "",
				primary: "rk-btn-primary",
				sky: "rk-btn-sky",
				amber: "rk-btn-amber",
				violet: "rk-btn-violet",
				destructive: "rk-btn-danger",
				outline: "rk-btn-outline",
				secondary: "",
				ghost: "rk-btn-quiet",
				link: "rk-btn-quiet text-[var(--rk-sky)] underline-offset-4 hover:underline",
			},
			size: {
				xs: "rk-btn-xs",
				sm: "rk-btn-sm",
				default: "",
				lg: "rk-btn-lg",
				play: "rk-btn-play",
				icon: "rk-btn-square",
				iconSm: "rk-btn-sm rk-btn-square",
				iconLg: "rk-btn-lg rk-btn-square",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Button({
	className,
	variant,
	size,
	asChild = false,
	type = "button",
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	}) {
	const Comp = asChild ? Slot : "button";
	return (
		<Comp
			data-slot="button"
			{...(asChild ? {} : { type })}
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
