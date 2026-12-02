import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  PASSWORD_RECOVERY_COOKIE,
  passwordRecoveryCookieOptions,
  passwordRecoveryCookieValue,
} from '@/lib/supabase/password-recovery'

const RESET_PASSWORD_PATH = '/auth/reset-password'

function redirectWithClearedRecoveryCookie(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url))
  response.cookies.set(PASSWORD_RECOVERY_COOKIE, '', {
    ...passwordRecoveryCookieOptions(),
    maxAge: 0,
  })
  return response
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const flowId = searchParams.get('sb_flow_id')
  const recoveryRequested = searchParams.get('next') === RESET_PASSWORD_PATH
    || searchParams.get('type') === 'recovery'

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(
      code,
      flowId ? { flowId } : undefined,
    )
    if (!error) {
      const recoveryCode = 'redirectType' in data && data.redirectType === 'recovery'
      let recoverySessionId: string | null = null
      if (recoveryCode) {
        const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
        if (!claimsError && typeof claimsData?.claims.session_id === 'string') {
          recoverySessionId = claimsData.claims.session_id
        }
      }

      const isPasswordRecovery = recoverySessionId !== null
      const response = NextResponse.redirect(new URL(
        isPasswordRecovery
          ? RESET_PASSWORD_PATH
          : recoveryCode
            ? '/forgot-password?error=link'
            : '/dashboard',
        request.url,
      ))
      if (recoverySessionId !== null) {
        response.cookies.set(
          PASSWORD_RECOVERY_COOKIE,
          passwordRecoveryCookieValue(recoverySessionId),
          passwordRecoveryCookieOptions(),
        )
      } else {
        response.cookies.set(PASSWORD_RECOVERY_COOKIE, '', {
          ...passwordRecoveryCookieOptions(),
          maxAge: 0,
        })
      }
      return response
    }
  }

  return redirectWithClearedRecoveryCookie(
    request,
    recoveryRequested ? '/forgot-password?error=link' : '/auth/error',
  )
}
