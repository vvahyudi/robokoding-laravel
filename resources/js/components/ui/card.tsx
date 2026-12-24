import type * as React from "react";
import { cn } from "#/lib/utils";

function Card({
	className,
	elevation = "raised",
	interactive = false,
	...props
}: React.ComponentProps<"div"> & {
	elevation?: "flat" | "raised" | "lifted";
	interactive?: boolean;
}) {
	const surface =
		elevation === "flat"
			? "rk-sheet-flat"
			: elevation === "lifted"
				? "rk-sheet-lifted"
				: "rk-sheet";

	return (
		<div
			data-slot="card"
			className={cn(surface, interactive && "rk-card-interactive", className)}
			{...props}
		/>
	);
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-header"
			className={cn("flex flex-col gap-1.5 p-5", className)}
			{...props}
		/>
	);
}

function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
	return (
		<h3
			data-slot="card-title"
			className={cn(
				"font-display text-base sm:text-lg font-bold leading-snug tracking-tight text-text-strong",
				className,
			)}
			{...props}
		/>
	);
}

function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="card-description"
			className={cn(
				"text-xs sm:text-sm font-medium text-text-muted",
				className,
			)}
			{...props}
		/>
	);
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-content"
			className={cn("p-5 pt-0", className)}
			{...props}
		/>
	);
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-footer"
			className={cn(
				"flex flex-wrap items-center justify-between gap-2 border-t border-line-hair px-5 py-3.5",
				className,
			)}
			{...props}
		/>
	);
}

export {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
};
