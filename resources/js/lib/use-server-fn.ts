/**
 * Compatibility hook so ported RoboKoding components work identically
 * while calling Laravel REST endpoints under /api/rk/*.
 */
export function useServerFn<T>(fn: T): T {
	return fn;
}
