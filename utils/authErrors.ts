type AuthErrorLike = {
  message?: string;
  status?: number;
  code?: string;
  name?: string;
};

function contains(text: string, patterns: string[]) {
  return patterns.some((pattern) => text.includes(pattern));
}

export function getFriendlyAuthErrorMessage(error: AuthErrorLike | null | undefined): string {
  const raw = `${error?.message ?? ""} ${error?.code ?? ""} ${error?.name ?? ""}`.toLowerCase();

  if (!raw.trim()) {
    return "Something went wrong. Please try again.";
  }

  if (contains(raw, ["invalid login credentials", "invalid credentials"])) {
    return "Invalid email or password.";
  }

  if (contains(raw, ["email not confirmed", "email not verified"])) {
    return "Please verify your email before signing in.";
  }

  if (contains(raw, ["user already registered", "already registered", "already exists", "email_taken"])) {
    return "An account with this email already exists.";
  }

  if (contains(raw, ["weak password", "password should be at least", "password is too short"])) {
    return "Your password is too weak. Use at least 8 characters.";
  }

  if (contains(raw, ["network request failed", "network error", "failed to fetch"])) {
    return "Network error. Please check your connection and try again.";
  }

  if (contains(raw, ["jwt expired", "refresh token", "session", "token has expired"])) {
    return "Your session expired. Please sign in again.";
  }

  if (contains(raw, ["user not found"])) {
    return "No account was found for that email.";
  }

  return "Something went wrong. Please try again.";
}

export function getAuthAlertTitle(error: AuthErrorLike | null | undefined): string {
  const raw = `${error?.message ?? ""} ${error?.code ?? ""}`.toLowerCase();

  if (contains(raw, ["email not confirmed", "email not verified"])) {
    return "Email Verification Needed";
  }

  if (contains(raw, ["weak password", "password should be at least", "password is too short"])) {
    return "Weak Password";
  }

  if (contains(raw, ["network request failed", "network error", "failed to fetch"])) {
    return "Connection Problem";
  }

  if (contains(raw, ["jwt expired", "refresh token", "session", "token has expired"])) {
    return "Session Expired";
  }

  return "Authentication Error";
}
