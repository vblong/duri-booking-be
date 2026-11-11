import jwt from "jsonwebtoken";

/**
 * @deprecated Hard-coded and guessable. Kept only as a fallback so tokens signed before
 * JWT_SECRET existed stay valid. Do not use it to sign anything new.
 * TODO(security): remove SECRET_KEY and the fallback in jwtSecrets(). Until then anyone who
 * knows this string can forge a token. Set JWT_ALLOW_LEGACY_SECRET=false in .env to stop
 * accepting it without a deploy; access tokens last ~19 years (see ACCESS_TOKEN_TTL), so
 * waiting for them to expire is not an option.
 */
export const SECRET_KEY = "your_secret_key";

// Secrets a token may be verified with, preferred one first (it is also the one used to sign)
function jwtSecrets() {
  const secrets = [];
  if (process.env.JWT_SECRET) secrets.push(process.env.JWT_SECRET);
  if (!process.env.JWT_SECRET || process.env.JWT_ALLOW_LEGACY_SECRET !== "false")
    secrets.push(SECRET_KEY);
  return secrets;
}

/** Signs with JWT_SECRET, or with the deprecated hard-coded secret while JWT_SECRET is not set. */
export function signToken(payload, options) {
  return jwt.sign(payload, jwtSecrets()[0], options);
}

/** Verifies with JWT_SECRET first, then the deprecated fallback. Throws the first error. */
export function verifyToken(token) {
  let firstError;
  for (const secret of jwtSecrets()) {
    try {
      return jwt.verify(token, secret);
    } catch (err) {
      firstError ??= err;
    }
  }
  throw firstError;
}
