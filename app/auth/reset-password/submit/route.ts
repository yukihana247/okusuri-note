import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import {
  PASSWORD_RECOVERY_COOKIE,
  passwordRecoveryCookieOptions,
  passwordRecoveryCookieValue,
} from '@/lib/supabase/password-recovery'

function clearRecoveryCookie(response: NextResponse) {
  response.cookies.set(PASSWORD_RECOVERY_COOKIE, '', {
    ...passwordRecoveryCookieOptions(),
    maxAge: 0,
  })
  return response
}

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'リクエストを確認できませんでした。画面を開き直してください。' }, { status: 403 })
  }

  const cookieStore = await cookies()
  const recoveryCookie = cookieStore.get(PASSWORD_RECOVERY_COOKIE)?.value
  if (!recoveryCookie) {
    return NextResponse.json({ error: '再設定リンクを確認できません。メールからリンクを開き直してください。' }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: '入力内容を確認してください。' }, { status: 400 })
  }

  const password = payload && typeof payload === 'object' && 'password' in payload
    ? payload.password
    : null
  if (typeof password !== 'string' || password.length < 8) {
    return NextResponse.json({ error: 'パスワードは8文字以上で入力してください。' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const sessionId = claimsData?.claims.session_id
  if (
    userError
    || !user
    || claimsError
    || typeof sessionId !== 'string'
    || recoveryCookie !== passwordRecoveryCookieValue(sessionId)
  ) {
    return NextResponse.json({ error: '再設定リンクの有効期限が切れています。メールから再設定をやり直してください。' }, { status: 401 })
  }

  const { error: updateError } = await supabase.auth.updateUser({ password })
  if (updateError) {
    const detail = updateError.message.toLowerCase()
    const message = detail.includes('rate limit')
      || detail.includes('too many')
      || detail.includes('security purposes')
      ? '操作が集中しています。少し時間をおいてから再度お試しください。'
      : 'パスワードを更新できませんでした。入力内容を確認するか、再設定メールをもう一度お試しください。'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
  if (signOutError) {
    return clearRecoveryCookie(NextResponse.json({
      error: 'パスワードは更新されましたが、セッションを終了できませんでした。ログイン画面からログインし直してください。',
      updated: true,
    }, { status: 500 }))
  }

  return clearRecoveryCookie(NextResponse.json({ success: true }))
}
