import {
	AlertTriangle,
	CheckCircle2,
	Info,
	RefreshCw,
	XCircle,
} from "lucide-react";
import type * as React from "react";
import { cn } from "#/lib/utils";
import { Button } from "./button";

export type AlertTone =
	| "neutral"
	| "info"
	| "success"
	| "warning"
	| "violet"
	| "danger";

const TONE_CLASS: Record<AlertTone, string> = {
	neutral: "",
	info: "rk-alert-info",
	success: "rk-alert-success",
	warning: "rk-alert-warning",
	violet: "rk-alert-violet",
	danger: "rk-alert-danger",
};

function DefaultIcon({ tone }: { tone: AlertTone }) {
	switch (tone) {
		case "success":
			return (
				<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			);
		case "warning":
			return (
				<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			);
		case "danger":
			return <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />;
		default:
			return <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />;
	}
}

export function Alert({
	tone = "neutral",
	title,
	icon,
	action,
	children,
	className,
	...props
}: React.ComponentProps<"div"> & {
	tone?: AlertTone;
	title?: string;
	icon?: React.ReactNode;
	action?: React.ReactNode;
}) {
	return (
		<div
			role={tone === "danger" || tone === "warning" ? "alert" : "status"}
			className={cn("rk-alert", TONE_CLASS[tone], className)}
			{...props}
		>
			{icon !== undefined ? icon : <DefaultIcon tone={tone} />}
			<div className="min-w-0 flex-1 space-y-0.5">
				{title && <p className="font-bold text-text-strong">{title}</p>}
				<div className="text-xs sm:text-sm font-medium">{children}</div>
			</div>
			{action && <div className="shrink-0">{action}</div>}
		</div>
	);
}

export function QueryErrorPanel({
	title = "Gagal memuat data",
	message = "Terjadi gangguan koneksi saat mengambil data. Periksa jaringan lalu coba muat ulang.",
	onRetry,
	retrying = false,
	className,
}: {
	title?: string;
	message?: string;
	onRetry: () => void;
	retrying?: boolean;
	className?: string;
}) {
	return (
		<div className={cn("mx-auto max-w-2xl px-4 py-8", className)}>
			<Alert
				tone="danger"
				title={title}
				action={
					<Button
						size="sm"
						variant="default"
						disabled={retrying}
						onClick={onRetry}
					>
						<RefreshCw
							className={cn("h-3.5 w-3.5", retrying && "animate-spin")}
							aria-hidden="true"
						/>
						<span>{retrying ? "Memuat..." : "Coba Muat Ulang"}</span>
					</Button>
				}
			>
				{message}
			</Alert>
		</div>
	);
}
