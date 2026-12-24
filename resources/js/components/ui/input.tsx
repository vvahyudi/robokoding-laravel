import type * as React from "react";
import { cn } from "#/lib/utils";

function Input({ className, ...props }: React.ComponentProps<"input">) {
	return (
		<input data-slot="input" className={cn("rk-input", className)} {...props} />
	);
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return (
		<textarea
			data-slot="textarea"
			className={cn("rk-input min-h-20 resize-y", className)}
			{...props}
		/>
	);
}

function Select({
	className,
	children,
	...props
}: React.ComponentProps<"select">) {
	return (
		<select
			data-slot="select"
			className={cn("rk-input pr-8", className)}
			{...props}
		>
			{children}
		</select>
	);
}

function Field({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="field"
			className={cn("flex flex-col gap-1.5", className)}
			{...props}
		/>
	);
}

function FieldLabel({
	htmlFor,
	className,
	children,
	...props
}: React.ComponentProps<"label"> & { htmlFor: string }) {
	return (
		<label
			htmlFor={htmlFor}
			data-slot="field-label"
			className={cn("text-xs font-bold text-text-strong", className)}
			{...props}
		>
			{children}
		</label>
	);
}

function FieldHint({ className, ...props }: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="field-hint"
			className={cn("text-xs font-medium text-text-muted", className)}
			{...props}
		/>
	);
}

function FieldError({ className, ...props }: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="field-error"
			role="alert"
			className={cn(
				"text-xs font-bold text-[var(--rk-danger-text)]",
				className,
			)}
			{...props}
		/>
	);
}

export { Field, FieldError, FieldHint, FieldLabel, Input, Select, Textarea };
