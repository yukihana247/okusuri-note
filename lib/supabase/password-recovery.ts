import { createHash } from 'node:crypto'

export const PASSWORD_RECOVERY_COOKIE = 'okusuri-password-recovery'
export const PASSWORD_RECOVERY_MAX_AGE = 15 * 60

export function passwordRecoveryCookieValue(sessionId: string) {
  return createHash('sha256').update(sessionId).digest('base64url')
}

export function passwordRecoveryCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/auth/reset-password',
    maxAge: PASSWORD_RECOVERY_MAX_AGE,
  }
}
