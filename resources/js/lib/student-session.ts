import type { AvatarId, Phase } from "./types";

const ACTIVE_TOKEN_KEY = "robokoding_student_token";
const SAVED_PROFILES_KEY = "robokoding_saved_profiles";

export interface LocalStudentProfile {
	token: string;
	nickname: string;
	avatarId: AvatarId;
	grade: number;
	phase: Phase;
	classCode: string | null;
}

export function getActiveStudentToken(): string | undefined {
	if (typeof window === "undefined") return undefined;
	try {
		const token = window.localStorage.getItem(ACTIVE_TOKEN_KEY);
		return token?.trim() ? token.trim() : undefined;
	} catch {
		return undefined;
	}
}

export function setActiveStudentProfile(profile: LocalStudentProfile): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(ACTIVE_TOKEN_KEY, profile.token);
		const existing = getSavedStudentProfiles().filter(
			(p) => p.token !== profile.token,
		);
		const updated = [profile, ...existing].slice(0, 6);
		window.localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(updated));
		window.dispatchEvent(new Event("robokoding:profile-changed"));
	} catch {
		// ignore storage errors
	}
}

export function clearActiveStudentToken(): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.removeItem(ACTIVE_TOKEN_KEY);
		window.dispatchEvent(new Event("robokoding:profile-changed"));
	} catch {
		// ignore
	}
}

export function removeSavedStudentProfile(token: string): void {
	if (typeof window === "undefined") return;
	try {
		const currentActive = getActiveStudentToken();
		const remaining = getSavedStudentProfiles().filter(
			(p) => p.token !== token,
		);
		window.localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(remaining));
		if (currentActive === token) {
			if (remaining[0]) {
				window.localStorage.setItem(ACTIVE_TOKEN_KEY, remaining[0].token);
			} else {
				window.localStorage.removeItem(ACTIVE_TOKEN_KEY);
			}
		}
		window.dispatchEvent(new Event("robokoding:profile-changed"));
	} catch {
		// ignore
	}
}

export function replaceSavedStudentProfiles(
	validProfiles: LocalStudentProfile[],
): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(
			SAVED_PROFILES_KEY,
			JSON.stringify(validProfiles.slice(0, 6)),
		);
		const currentActive = getActiveStudentToken();
		const stillValid = validProfiles.some((p) => p.token === currentActive);
		if (!stillValid) {
			if (validProfiles[0]) {
				window.localStorage.setItem(ACTIVE_TOKEN_KEY, validProfiles[0].token);
			} else {
				window.localStorage.removeItem(ACTIVE_TOKEN_KEY);
			}
		}
		window.dispatchEvent(new Event("robokoding:profile-changed"));
	} catch {
		// ignore
	}
}

export function getSavedStudentProfiles(): LocalStudentProfile[] {
	if (typeof window === "undefined") return [];
	try {
		const raw = window.localStorage.getItem(SAVED_PROFILES_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? (parsed as LocalStudentProfile[]) : [];
	} catch {
		return [];
	}
}
