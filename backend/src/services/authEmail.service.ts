import { env } from '../config/env.js'

export type AuthCodePurpose = 'REGISTER' | 'RESET_PASSWORD' | 'SIGN_IN' | 'CLASSROOM'

function emailCopy(purpose: AuthCodePurpose, code: string) {
  const isRegistration = purpose === 'REGISTER'
  const title = purpose === 'CLASSROOM' ? 'Confirm your IvyGoo classroom email' : purpose === 'SIGN_IN' ? 'Sign in to IvyGoo' : isRegistration ? 'Confirm your IvyGoo account' : 'Reset your IvyGoo password'
  const lead = purpose === 'CLASSROOM' ? 'Enter this code only in the official @IvyGoo_bot to confirm your own email for Classes or Premium. Joining a class lets its teacher see your learning results.' : purpose === 'SIGN_IN'
    ? 'Use this verification code to sign in or create your IvyGoo account.'
    : isRegistration
    ? 'Use this verification code to finish creating your IvyGoo account.'
    : 'Use this verification code to choose a new IvyGoo password.'

  return {
    subject: `${code} is your IvyGoo verification code`,
    text: `${title}\n\n${lead}\n\nVerification code: ${code}\n\nThis code expires in 10 minutes. If you did not request it, you can ignore this email.`,
    html: `<!doctype html>
<html lang="en"><head>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${title}</title>
  <style>
    @media (prefers-color-scheme:dark){
      body,.canvas{background:#0b1323!important}
      .card{background:#14213a!important;border-color:#334669!important}
      .brand,h1{color:#f6f9ff!important}
      .codebox{background:#20365c!important}
      .copy,.fine{color:#c3d3eb!important}
      .key{color:#c1daff!important}
    }
  </style>
</head><body style="margin:0;background:#f1f5fc;color:#112346;font-family:Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">Use this code within 10 minutes. Keep it private.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="canvas"><tr><td align="center" style="padding:32px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:504px;border:1px solid #dce6f4;background:#fff;border-radius:24px">
  <tr><td style="padding:30px 24px;text-align:left">
    <div class="brand" style="font-size:25px;font-weight:800;letter-spacing:-1px;color:#112346">Ivy<span class="key" style="color:#164fd8">Goo</span></div>
    <h1 style="font-size:25px;line-height:1.22;letter-spacing:-.7px;margin:30px 0 12px">${title}</h1>
    <p class="copy" style="margin:0;font-size:16px;line-height:1.55;color:#4a607e">${lead}</p>
    <div class="codebox" style="background:#edf4ff;border-radius:16px;margin:24px 0;padding:22px 4px;text-align:center">
      <div class="key" style="font:700 34px/1.25 'Courier New',monospace;letter-spacing:5px;color:#133fa4;white-space:nowrap">${code}</div>
      <div class="copy" style="margin-top:8px;font-size:14px;color:#405d82">Valid for 10 minutes</div>
    </div>
    <p class="fine" style="color:#506582;font-size:14px;line-height:1.55;margin:0">Use this code once. Never share it with anyone. If you didn’t request it, you can ignore this email.</p>
  </td></tr></table></td></tr></table>
</body></html>`,
  }
}

export async function sendAuthCode(email: string, code: string, purpose: AuthCodePurpose): Promise<void> {
  if (!env.RESEND_API_KEY.trim()) {
    throw new Error('Email delivery is not configured.')
  }

  const copy = emailCopy(purpose, code)
  // Keep the verified sending address while using the public product name.
  const senderAddress = env.AUTH_EMAIL_FROM.match(/<([^>]+)>/)?.[1] || env.AUTH_EMAIL_FROM.trim()
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `Ivygoo <${senderAddress}>`,
      to: [email],
      subject: copy.subject,
      text: copy.text,
      html: copy.html,
    }),
  })

  if (!response.ok) {
    throw new Error(`Email provider rejected the request (${response.status}).`)
  }

}
