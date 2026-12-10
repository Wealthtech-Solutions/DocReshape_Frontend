export function authReturnTo(value: string | null) {
  return value === "lock" || value === "pricing" || value === "history" || value === "private" || value === "admin" || value === "support" ? value : null;
}

export function authReturnQuery(search: string) {
  const next = authReturnTo(new URLSearchParams(search).get("next"));
  return next ? `?next=${next}` : "";
}

export function signupVerificationPath(challengeId: string, ownerSetup: boolean, search: string) {
  const params = new URLSearchParams(authReturnQuery(search));
  params.set("challenge", challengeId);
  if (ownerSetup) params.set("owner", "1");
  return (ownerSetup ? "/reset-password?" : "/verify-email?") + params;
}
