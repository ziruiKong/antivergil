// Site admins: the official account plus subjects listed in ANTIVERGIL_PLAZA_ADMINS (comma-separated).
// Read on each call so a changed env var applies on the next cold start without code changes.
export function adminSubjects(env = process.env) {
  return new Set([
    "official:antivergil",
    ...String(env.ANTIVERGIL_PLAZA_ADMINS || "").split(",").map((value) => value.trim()).filter(Boolean),
  ]);
}

export const isAdminSubject = (subject, env = process.env) => Boolean(subject) && adminSubjects(env).has(subject);
