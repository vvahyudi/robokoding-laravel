import { queryOptions } from "@tanstack/react-query";
import {
	getAdventureHubFn,
	getCurriculumWorkspaceFn,
	getExamStationDataFn,
	getLevelDetailFn,
	getStudentsWorkspaceFn,
	getSystemStatusFn,
	getTeacherDashboardDataFn,
	getTeacherSessionFn,
} from "#/server/functions";
import {
	getCurrentAccountFn,
	getPdfReportConfigFn,
	getPricingCatalogFn,
	getSuperAdminDashboardFn,
} from "#/server/saas-functions";

export const systemStatusQueryOptions = () =>
	queryOptions({
		queryKey: ["system-status"],
		queryFn: () => getSystemStatusFn(),
		staleTime: 60_000,
	});

export const adventureHubQueryOptions = (
	studentToken?: string,
	guestGrade?: number,
) =>
	queryOptions({
		queryKey: [
			"adventure-hub",
			studentToken ?? "guest",
			studentToken ? "profile" : (guestGrade ?? 1),
		],
		queryFn: () =>
			getAdventureHubFn({
				data: {
					studentToken,
					guestGrade: studentToken ? undefined : guestGrade,
				},
			}),
		staleTime: 15_000,
	});

export const levelDetailQueryOptions = (
	levelId: string,
	studentToken?: string,
	guestGrade?: number,
) =>
	queryOptions({
		queryKey: [
			"level-detail",
			levelId,
			studentToken ?? "guest",
			studentToken ? "profile" : (guestGrade ?? 1),
		],
		queryFn: () =>
			getLevelDetailFn({
				data: {
					levelId,
					studentToken,
					guestGrade: studentToken ? undefined : guestGrade,
				},
			}),
		staleTime: 15_000,
	});

export const teacherSessionQueryOptions = () =>
	queryOptions({
		queryKey: ["teacher-session"],
		queryFn: () => getTeacherSessionFn(),
		staleTime: 15_000,
	});

export const teacherDashboardQueryOptions = () =>
	queryOptions({
		queryKey: ["teacher-dashboard"],
		queryFn: () => getTeacherDashboardDataFn(),
		staleTime: 10_000,
	});

export const studentsWorkspaceQueryOptions = () =>
	queryOptions({
		queryKey: ["workspace-murid"],
		queryFn: () => getStudentsWorkspaceFn(),
		staleTime: 10_000,
	});

export const curriculumWorkspaceQueryOptions = () =>
	queryOptions({
		queryKey: ["workspace-kurikulum"],
		queryFn: () => getCurriculumWorkspaceFn(),
		staleTime: 15_000,
	});

export const examStationQueryOptions = () =>
	queryOptions({
		queryKey: ["exam-station"],
		queryFn: () => getExamStationDataFn(),
		staleTime: 5_000,
	});

export const currentAccountQueryOptions = () =>
	queryOptions({
		queryKey: ["current-account"],
		queryFn: () => getCurrentAccountFn(),
		staleTime: 15_000,
	});

export const pricingCatalogQueryOptions = () =>
	queryOptions({
		queryKey: ["pricing-catalog"],
		queryFn: () => getPricingCatalogFn(),
		staleTime: 15_000,
	});

export const superAdminQueryOptions = () =>
	queryOptions({
		queryKey: ["super-admin-dashboard"],
		queryFn: () => getSuperAdminDashboardFn(),
		staleTime: 10_000,
	});

export const pdfReportConfigQueryOptions = () =>
	queryOptions({
		queryKey: ["pdf-report-config"],
		queryFn: () => getPdfReportConfigFn(),
		staleTime: 30_000,
	});
