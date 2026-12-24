import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "#/lib/use-server-fn";
import { KeyRound, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { DiagnosticBanner } from "#/components/DiagnosticBanner";
import { Alert } from "#/components/ui/alert";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { Field, FieldError, FieldLabel, Input } from "#/components/ui/input";
import { PasswordInput } from "#/components/ui/password-input";
import { SegmentedControl } from "#/components/ui/segmented";
import { loginTeacherFn } from "#/server/functions";
import { loginAccountFn } from "#/server/saas-functions";

export function TeacherLoginGate({
	dbConfigured,
	passcodeConfigured,
	workspaceLabel = "Ruang Super Admin",
}: {
	dbConfigured: boolean;
	passcodeConfigured: boolean;
	workspaceLabel?: string;
}) {
	const queryClient = useQueryClient();
	const loginPin = useServerFn(loginTeacherFn);
	const loginAccount = useServerFn(loginAccountFn);
	const [authTab, setAuthTab] = useState<"pin" | "email">("pin");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const refreshSession = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["teacher-session"] }),
			queryClient.invalidateQueries({ queryKey: ["current-account"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-murid"] }),
			queryClient.invalidateQueries({ queryKey: ["workspace-kurikulum"] }),
			queryClient.invalidateQueries({ queryKey: ["exam-station"] }),
			queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] }),
			queryClient.invalidateQueries({ queryKey: ["super-admin-dashboard"] }),
		]);
	};

	const pinMutation = useMutation({
		mutationFn: async (passcode: string) => loginPin({ data: { passcode } }),
		onSuccess: async (res) => {
			if (!res.ok) {
				setErrorMsg(res.error);
				return;
			}
			await refreshSession();
		},
		onError: (err) => {
			setErrorMsg(
				err instanceof Error ? err.message : "Gagal memverifikasi PIN.",
			);
		},
	});

	const emailMutation = useMutation({
		mutationFn: async () => loginAccount({ data: { email, password } }),
		onSuccess: async (res) => {
			if (!res.ok) {
				setErrorMsg(res.error);
				return;
			}
			if (res.account.role !== "super_admin") {
				setErrorMsg("Halaman ini khusus untuk akun Super Admin.");
				return;
			}
			await refreshSession();
		},
		onError: (err) => {
			setErrorMsg(
				err instanceof Error
					? err.message
					: "Gagal memeriksa akun Super Admin.",
			);
		},
	});

	const form = useForm({
		defaultValues: { passcode: "" },
		onSubmit: async ({ value }) => {
			setErrorMsg(null);
			await pinMutation.mutateAsync(value.passcode);
		},
	});

	return (
		<main className="mx-auto max-w-md px-4 py-10 space-y-5">
			{!dbConfigured && <DiagnosticBanner kind="missing-db" />}

			<Card elevation="lifted" className="p-6 sm:p-7 space-y-5">
				<div className="space-y-2 text-center">
					<div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--rk-info-surface)] text-[var(--rk-info-text)] shadow-[inset_0_0_0_var(--contour-width)_var(--rk-info-line)]">
						<KeyRound className="h-6 w-6" aria-hidden="true" />
					</div>
					<h1 className="font-display text-2xl font-bold text-text-strong">
						Akses Super Admin
					</h1>
					<p className="text-sm font-medium text-text-muted">
						Masuk sebagai Super Admin untuk membuka{" "}
						<strong className="font-bold text-text-strong">
							{workspaceLabel}
						</strong>
						.
					</p>
				</div>

				<SegmentedControl
					ariaLabel="Pilih metode masuk Super Admin"
					fullWidth
					value={authTab}
					onChange={(next) => {
						setAuthTab(next);
						setErrorMsg(null);
					}}
					options={[
						{ value: "pin", label: "PIN Cepat" },
						{ value: "email", label: "Email Super Admin" },
					]}
				/>

				{authTab === "pin" ? (
					<>
						{!passcodeConfigured && (
							<Alert tone="warning" title="PIN Cepat Belum Aktif">
								PIN Cepat Super Admin belum diaktifkan pada server ini. Gunakan
								tab Email Super Admin.
							</Alert>
						)}

						<form
							onSubmit={(e) => {
								e.preventDefault();
								e.stopPropagation();
								void form.handleSubmit();
							}}
							className="space-y-4"
						>
							<form.Field
								name="passcode"
								validators={{
									onChange: ({ value }) =>
										value.trim().length === 0
											? "PIN Super Admin wajib diisi"
											: undefined,
								}}
							>
								{(field) => (
									<Field>
										<FieldLabel htmlFor="teacher-passcode">
											PIN Akses Super Admin
										</FieldLabel>
										<PasswordInput
											id="teacher-passcode"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="Masukkan PIN Super Admin..."
											aria-invalid={Boolean(
												field.state.meta.isTouched &&
													field.state.meta.errors[0],
											)}
											className="min-h-11"
										/>
										{field.state.meta.isTouched &&
											field.state.meta.errors[0] && (
												<FieldError>{field.state.meta.errors[0]}</FieldError>
											)}
									</Field>
								)}
							</form.Field>

							{errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

							<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
								{([canSubmit, isSubmitting]) => (
									<Button
										type="submit"
										variant="sky"
										size="lg"
										disabled={!canSubmit || isSubmitting}
										className="w-full"
									>
										<ShieldCheck className="h-5 w-5" aria-hidden="true" />
										<span>
											{isSubmitting ? "Memeriksa..." : `Buka ${workspaceLabel}`}
										</span>
									</Button>
								)}
							</form.Subscribe>
						</form>
					</>
				) : (
					<form
						onSubmit={(e) => {
							e.preventDefault();
							setErrorMsg(null);
							emailMutation.mutate();
						}}
						className="space-y-4"
					>
						<Field>
							<FieldLabel htmlFor="gate-admin-email">
								Email Super Admin
							</FieldLabel>
							<Input
								id="gate-admin-email"
								type="email"
								required
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								placeholder="admin@robokoding.id"
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor="gate-admin-password">Kata Sandi</FieldLabel>
							<PasswordInput
								id="gate-admin-password"
								required
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								placeholder="Masukkan kata sandi"
							/>
						</Field>

						{errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

						<Button
							type="submit"
							variant="sky"
							size="lg"
							disabled={emailMutation.isPending}
							className="w-full"
						>
							<ShieldCheck className="h-5 w-5" aria-hidden="true" />
							<span>
								{emailMutation.isPending
									? "Memeriksa..."
									: `Buka ${workspaceLabel}`}
							</span>
						</Button>
					</form>
				)}
			</Card>
		</main>
	);
}
