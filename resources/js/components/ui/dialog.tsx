import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "#/lib/utils";
import { Button } from "./button";
import { Field, FieldHint, FieldLabel, Input } from "./input";

interface DialogProps {
	open: boolean;
	onClose: () => void;
	title?: string;
	description?: string;
	ariaLabel?: string;
	size?: "sm" | "md" | "lg" | "xl" | "2xl";
	closeOnBackdrop?: boolean;
	showCloseButton?: boolean;
	children: React.ReactNode;
	className?: string;
}

const SIZE_CLASSES: Record<NonNullable<DialogProps["size"]>, string> = {
	sm: "max-w-md",
	md: "max-w-lg",
	lg: "max-w-2xl",
	xl: "max-w-4xl",
	"2xl": "max-w-5xl",
};

export function Dialog({
	open,
	onClose,
	title,
	description,
	ariaLabel,
	size = "md",
	closeOnBackdrop = true,
	showCloseButton = true,
	children,
	className,
}: DialogProps) {
	const titleId = useId();
	const descId = useId();

	useEffect(() => {
		if (!open) return;
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.body.style.overflow = prevOverflow;
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [open, onClose]);

	if (!open || typeof document === "undefined") return null;

	return createPortal(
		<div
			role="dialog"
			aria-modal="true"
			aria-labelledby={title ? titleId : undefined}
			aria-describedby={description ? descId : undefined}
			aria-label={!title ? ariaLabel : undefined}
			className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 animate-in fade-in-0 duration-150"
			style={{ backgroundColor: "var(--rk-surface-scrim)" }}
		>
			{closeOnBackdrop && (
				<button
					type="button"
					aria-label="Tutup jendela"
					onClick={onClose}
					className="fixed inset-0 cursor-default bg-transparent"
				/>
			)}
			<div
				className={cn(
					"rk-dialog-panel relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden animate-in zoom-in-95 duration-150",
					SIZE_CLASSES[size],
					className,
				)}
			>
				{title && (
					<div className="flex shrink-0 items-start justify-between gap-3 border-b border-line-hair px-5 py-4">
						<div className="min-w-0 space-y-0.5">
							<h2
								id={titleId}
								className="font-display text-lg sm:text-xl font-bold text-text-strong"
							>
								{title}
							</h2>
							{description && (
								<p id={descId} className="text-xs sm:text-sm text-text-muted">
									{description}
								</p>
							)}
						</div>
						{showCloseButton && (
							<Button
								variant="ghost"
								size="icon"
								onClick={onClose}
								aria-label="Tutup jendela"
								className="shrink-0 text-text-muted"
							>
								<X className="h-4 w-4" aria-hidden="true" />
							</Button>
						)}
					</div>
				)}
				{children}
			</div>
		</div>,
		document.body,
	);
}

export function ConfirmDialog({
	open,
	onClose,
	onConfirm,
	title,
	description,
	confirmLabel = "Ya, Lanjutkan",
	cancelLabel = "Batal",
	destructive = false,
	pending = false,
	children,
}: {
	open: boolean;
	onClose: () => void;
	onConfirm: () => void;
	title: string;
	description: string;
	confirmLabel?: string;
	cancelLabel?: string;
	destructive?: boolean;
	pending?: boolean;
	children?: React.ReactNode;
}) {
	return (
		<Dialog
			open={open}
			onClose={onClose}
			title={title}
			description={description}
			size="sm"
		>
			{children && <div className="px-5 pt-4">{children}</div>}
			<div className="flex flex-wrap items-center justify-end gap-2 px-5 py-4">
				<Button variant="default" disabled={pending} onClick={onClose}>
					{cancelLabel}
				</Button>
				<Button
					variant={destructive ? "destructive" : "primary"}
					disabled={pending}
					onClick={onConfirm}
				>
					{pending ? "Memproses..." : confirmLabel}
				</Button>
			</div>
		</Dialog>
	);
}

export function PromptDialog({
	open,
	onClose,
	onSubmit,
	title,
	description,
	label,
	hint,
	placeholder,
	initialValue = "",
	maxLength = 32,
	confirmLabel = "Simpan",
	pending = false,
}: {
	open: boolean;
	onClose: () => void;
	onSubmit: (value: string) => void;
	title: string;
	description?: string;
	label: string;
	hint?: string;
	placeholder?: string;
	initialValue?: string;
	maxLength?: number;
	confirmLabel?: string;
	pending?: boolean;
}) {
	const inputId = useId();
	const [value, setValue] = useState(initialValue);

	useEffect(() => {
		if (open) setValue(initialValue);
	}, [open, initialValue]);

	return (
		<Dialog
			open={open}
			onClose={onClose}
			title={title}
			description={description}
			size="sm"
		>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					onSubmit(value);
				}}
				className="space-y-4 p-5"
			>
				<Field>
					<FieldLabel htmlFor={inputId}>{label}</FieldLabel>
					<Input
						id={inputId}
						value={value}
						maxLength={maxLength}
						placeholder={placeholder}
						onChange={(e) => setValue(e.target.value)}
					/>
					{hint && <FieldHint>{hint}</FieldHint>}
				</Field>
				<div className="flex items-center justify-end gap-2 pt-1">
					<Button variant="default" disabled={pending} onClick={onClose}>
						Batal
					</Button>
					<Button type="submit" variant="primary" disabled={pending}>
						{pending ? "Menyimpan..." : confirmLabel}
					</Button>
				</div>
			</form>
		</Dialog>
	);
}
