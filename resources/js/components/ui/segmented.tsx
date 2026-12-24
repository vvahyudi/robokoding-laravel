import type * as React from "react";
import { cn } from "#/lib/utils";

export interface SegmentedOption<T extends string> {
	value: T;
	label: string;
	icon?: React.ReactNode;
	count?: number;
}

export function SegmentedControl<T extends string>({
	options,
	value,
	onChange,
	ariaLabel,
	fullWidth = false,
	className,
}: {
	options: readonly SegmentedOption<T>[];
	value: T;
	onChange: (next: T) => void;
	ariaLabel: string;
	fullWidth?: boolean;
	className?: string;
}) {
	return (
		<div
			role="tablist"
			aria-label={ariaLabel}
			className={cn("rk-segmented", fullWidth && "flex w-full", className)}
		>
			{options.map((opt) => {
				const selected = opt.value === value;
				return (
					<button
						key={opt.value}
						type="button"
						role="tab"
						aria-selected={selected}
						onClick={() => onChange(opt.value)}
						className={cn("rk-segmented-item", fullWidth && "flex-1")}
					>
						{opt.icon}
						<span>{opt.label}</span>
						{typeof opt.count === "number" && (
							<span className="font-mono text-[11px] opacity-75 tabular-nums">
								{opt.count}
							</span>
						)}
					</button>
				);
			})}
		</div>
	);
}

export function Tabs({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			role="tablist"
			data-slot="tabs"
			className={cn("rk-tabs", className)}
			{...props}
		/>
	);
}

export function TabItem({
	active,
	className,
	...props
}: React.ComponentProps<"button"> & { active?: boolean }) {
	return (
		<button
			type="button"
			role="tab"
			aria-selected={Boolean(active)}
			data-slot="tabs-item"
			className={cn("rk-tabs-item", className)}
			{...props}
		/>
	);
}
