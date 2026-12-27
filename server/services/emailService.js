import nodemailer from 'nodemailer';

function getEmailCredentials() {
  const user = (process.env.EMAIL_USER || process.env.SMTP_USER || '').trim();
  const pass = (process.env.EMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').trim();
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  return { user, pass, host, port };
}

export function isEmailConfigured() {
  const { user, pass } = getEmailCredentials();
  return Boolean(
    user &&
      pass &&
      !user.includes('yourstore@gmail.com') &&
      !pass.includes('xxxx')
  );
}

function createTransporter() {
  const { user, pass, host, port } = getEmailCredentials();
  if (host) {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {
        user,
        pass: pass.replace(/\s+/g, ''),
      },
    });
  }
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass: pass.replace(/\s+/g, ''),
    },
  });
}

export function buildEmailSubject({ shopName, statementNumber, language }) {
  const store = shopName || 'UdhaarEase Store';
  if (language === 'hi') {
    return `${store} — भुगतान अनुस्मारक (${statementNumber})`;
  }
  if (language === 'mr') {
    return `${store} — पेमेंट स्मरणपत्र (${statementNumber})`;
  }
  return `Payment Reminder from ${store} (${statementNumber})`;
}

export async function sendPaymentReminderEmail({
  toEmail,
  subject,
  bodyText,
  shopName,
  statementNumber,
  pdfBuffer,
}) {
  if (!isEmailConfigured()) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      error:
        'SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (or EMAIL_USER and EMAIL_APP_PASSWORD) in .env and restart the backend server.',
    };
  }

  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    return {
      ok: false,
      code: 'INVALID_EMAIL',
      error: 'Customer does not have a valid email address.',
    };
  }

  const { user } = getEmailCredentials();
  const transporter = createTransporter();
  const escapedHtml = String(bodyText || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');

  try {
    const info = await transporter.sendMail({
      from: `"${shopName || 'UdhaarEase Store'}" <${user}>`,
      to: toEmail,
      subject,
      text: bodyText,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#1F2421;line-height:1.6;">
          <div style="border-top:4px solid #1E4D3B;background:#FFFFFF;border:1px solid #E5E2DC;border-radius:6px;padding:24px;">
            <p style="margin:0 0 12px 0;font-size:16px;font-weight:600;color:#1E4D3B;">${shopName || 'UdhaarEase Store'}</p>
            <div style="font-size:14px;color:#1F2421;">${escapedHtml}</div>
            <hr style="border:none;border-top:1px solid #ECEAE4;margin:20px 0;" />
            <p style="margin:0;font-size:12px;color:#646B66;">
              Please find your itemized A4 PDF Payment Due Statement (<strong>${statementNumber}</strong>) attached.
            </p>
          </div>
        </div>
      `,
      attachments: pdfBuffer
        ? [
            {
              filename: `${statementNumber}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ]
        : [],
    });

    return {
      ok: true,
      messageId: info.messageId || null,
    };
  } catch (err) {
    return {
      ok: false,
      code: 'SMTP_ERROR',
      error: err.message || 'Failed to send email via SMTP.',
    };
  }
}
