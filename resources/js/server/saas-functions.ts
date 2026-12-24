import type {
	AccountRow,
	ModuleRow,
	PaymentSettingsRow,
	SchoolClassRow,
	StudentRow,
	SubscriptionPlanRow,
} from "#/db";
import { rkGet, rkPost } from "#/lib/api-client";
import type { PdfReportConfig } from "#/lib/pdf-report";
import type {
	AccessTier,
	PaymentOrderStatus,
	PaymentProvider,
} from "#/lib/types";

export interface PublicAccountProfile {
	id: string;
	email: string;
	fullName: string;
	whatsapp: string | null;
	organizationName: string | null;
	role: AccountRow["role"];
	familyCode: string | null;
}

export interface AccountSubscriptionSummary {
	isPro: boolean;
	planId: string | null;
	planName: string;
	maxStudents: number;
	expiresAt: string | null;
	daysLeft: number | null;
}

export interface SchoolClassSummary {
	id: string;
	classCode: string;
	className: string;
	allowSelfJoin: boolean;
	joinPin: string | null;
	isActive: boolean;
	studentCount: number;
}

export interface LinkedChildSummary {
	id: string;
	token: string;
	nickname: string;
	avatarId: StudentRow["avatarId"];
	grade: number;
	phase: StudentRow["phase"];
	classCode: string | null;
}

export interface MyPaymentOrderSummary {
	id: string;
	invoiceNumber: string;
	planId: string;
	planName: string;
	baseAmountIdr: number;
	uniqueCode: number;
	totalAmountIdr: number;
	status: PaymentOrderStatus;
	payerName: string | null;
	payerNote: string | null;
	expiresAt: string;
	paidAt: string | null;
	createdAt: string;
}

export interface AdminPaymentOrderRow extends MyPaymentOrderSummary {
	accountId: string;
	customerName: string;
	customerEmail: string;
	customerWhatsapp: string | null;
	customerRole: AccountRow["role"] | null;
	durationDays: number;
}

export interface AdminAccountRow {
	id: string;
	email: string;
	fullName: string;
	whatsapp: string | null;
	organizationName: string | null;
	role: AccountRow["role"];
	familyCode: string | null;
	isPro: boolean;
	activeUntil: string | null;
	createdAt: string;
}

export function getCurrentAccountFn() {
	return rkGet<{
		dbConfigured: boolean;
		authenticated: boolean;
		account: PublicAccountProfile | null;
		subscription: AccountSubscriptionSummary | null;
		linkedChildren: LinkedChildSummary[];
		schoolClasses: SchoolClassSummary[];
		totalManagedStudents: number;
	}>("/api/rk/account/current");
}

export function registerAccountFn(args: {
	data: {
		fullName: string;
		email: string;
		password: string;
		whatsapp?: string;
		claimStudentTokens?: string[];
	};
}) {
	return rkPost<
		| { ok: true; account: PublicAccountProfile }
		| { ok: false; error: string }
	>("/api/rk/account/register", args.data);
}

export function loginAccountFn(args: {
	data: {
		email: string;
		password: string;
		claimStudentTokens?: string[];
	};
}) {
	return rkPost<
		| { ok: true; account: PublicAccountProfile }
		| { ok: false; error: string }
	>("/api/rk/account/login", args.data);
}

export function logoutAccountFn() {
	return rkPost<{ ok: true }>("/api/rk/account/logout");
}

export function claimLocalStudentsFn(args: { data: { tokens: string[] } }) {
	return rkPost<
		{ ok: true; linkedCount: number } | { ok: false; error: string }
	>("/api/rk/account/claim-students", args.data);
}

export function unlinkChildProfileFn(args: { data: { studentId: string } }) {
	return rkPost<{ ok: true }>("/api/rk/account/unlink-child", args.data);
}

export function redeemFamilyCodeFn(args: { data: { familyCode: string } }) {
	return rkPost<
		| {
				ok: true;
				parentName: string;
				children: Array<{
					token: string;
					nickname: string;
					avatarId: StudentRow["avatarId"];
					grade: number;
					phase: StudentRow["phase"];
					classCode: string | null;
				}>;
		  }
		| { ok: false; error: string }
	>("/api/rk/account/redeem-family-code", args.data);
}

export function createSchoolClassFn(args: {
	data: {
		classCode: string;
		className: string;
		allowSelfJoin?: boolean;
		joinPin?: string;
	};
}) {
	return rkPost<
		{ ok: true; schoolClass: SchoolClassRow } | { ok: false; error: string }
	>("/api/rk/classes", args.data);
}

export function toggleSchoolClassFn(args: {
	data: { id: string; isActive: boolean };
}) {
	return rkPost<{ ok: true }>("/api/rk/classes/toggle", args.data);
}

export function updateSchoolClassJoinPolicyFn(args: {
	data: { id: string; allowSelfJoin: boolean; joinPin?: string };
}) {
	return rkPost<{ ok: true; schoolClass: SchoolClassRow | null }>(
		"/api/rk/classes/join-policy",
		args.data,
	);
}

export function getPricingCatalogFn() {
	return rkGet<{
		dbConfigured: boolean;
		plans: SubscriptionPlanRow[];
		paymentSettings: PaymentSettingsRow | null;
		myOrders: MyPaymentOrderSummary[];
	}>("/api/rk/pricing");
}

export function createPaymentOrderFn(args: { data: { planId: string } }) {
	return rkPost<
		| { ok: true; order: MyPaymentOrderSummary }
		| { ok: false; error: string }
	>("/api/rk/orders", args.data);
}

export function markPaymentSubmittedFn(args: {
	data: { orderId: string; payerName: string; payerNote?: string };
}) {
	return rkPost<{ ok: true }>("/api/rk/orders/mark-submitted", args.data);
}

export function getSuperAdminDashboardFn() {
	return rkGet<{
		dbConfigured: boolean;
		orders: AdminPaymentOrderRow[];
		plans: SubscriptionPlanRow[];
		paymentSettings: PaymentSettingsRow | null;
		globalModules: ModuleRow[];
		accounts: AdminAccountRow[];
	}>("/api/rk/admin/dashboard");
}

export function verifyPaymentOrderFn(args: { data: { orderId: string } }) {
	return rkPost<{ ok: true; alreadyPaid: boolean; activeUntil?: string }>(
		"/api/rk/admin/orders/verify",
		args.data,
	);
}

export function rejectPaymentOrderFn(args: {
	data: { orderId: string; reason?: string };
}) {
	return rkPost<{ ok: true }>("/api/rk/admin/orders/reject", args.data);
}

export function updatePaymentSettingsFn(args: {
	data: {
		merchantName: string;
		qrisImageUrl?: string | null;
		qrisInstructions: string;
		supportWhatsapp?: string;
		activeProvider?: PaymentProvider;
	};
}) {
	return rkPost<PaymentSettingsRow>("/api/rk/admin/payment-settings", args.data);
}

export function updateSubscriptionPlanFn(args: {
	data: {
		id: string;
		name: string;
		priceIdr: number;
		durationDays: number;
		maxStudents: number;
		badgeLabel?: string;
		isActive: boolean;
	};
}) {
	return rkPost<SubscriptionPlanRow>("/api/rk/admin/plans", args.data);
}

export function updateModuleAccessFn(args: {
	data: {
		moduleId: string;
		accessTier: AccessTier;
		freeForGrades: number[];
	};
}) {
	return rkPost<ModuleRow>("/api/rk/admin/module-access", args.data);
}

export function getPdfReportConfigFn() {
	return rkGet<{
		ok: boolean;
		config: PdfReportConfig;
		persistedInDb: boolean;
	}>("/api/rk/pdf-config");
}

export function savePdfReportConfigFn(args: { data: PdfReportConfig }) {
	return rkPost<{
		ok: true;
		config: PdfReportConfig;
		persistedInDb: boolean;
	}>("/api/rk/pdf-config", args.data);
}
