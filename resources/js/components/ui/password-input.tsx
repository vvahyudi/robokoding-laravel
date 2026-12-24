import { Eye, EyeOff } from "lucide-react";
import { type InputHTMLAttributes, type ReactNode, useState } from "react";
import { cn } from "#/lib/utils";

interface PasswordInputProps
	extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
	leadingIcon?: ReactNode;
	wrapperClassName?: string;
}

export function PasswordInput({
	className,
	leadingIcon,
	wrapperClassName,
	...props
}: PasswordInputProps) {
	const [visible, setVisible] = useState(false);

	return (
		<div className={cn("relative", wrapperClassName)}>
			{leadingIcon && (
				<span
					aria-hidden="true"
					className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
				>
					{leadingIcon}
				</span>
			)}
			<input
				type={visible ? "text" : "password"}
				className={cn(
					"rk-input",
					leadingIcon ? "pl-9 pr-11" : "pr-11",
					className,
				)}
				{...props}
			/>
			<button
				type="button"
				onClick={() => setVisible((v) => !v)}
				aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
				aria-pressed={visible}
				title={visible ? "Sembunyikan" : "Tampilkan"}
				className="rk-btn rk-btn-quiet rk-btn-sm rk-btn-square absolute right-1 top-1/2 -translate-y-1/2 text-text-muted"
			>
				{visible ? (
					<EyeOff className="h-4 w-4" aria-hidden="true" />
				) : (
					<Eye className="h-4 w-4" aria-hidden="true" />
				)}
			</button>
		</div>
	);
}
