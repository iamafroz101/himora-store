const RESEND_ENDPOINT = 'https://api.resend.com/emails';

function resendConfig() {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const toRaw = String(process.env.HIMORA_NOTIFY_EMAIL || process.env.ADMIN_NOTIFY_EMAIL || '').trim();
  const to = toRaw.split(',').map((s) => s.trim()).filter(Boolean);
  const from = String(process.env.RESEND_FROM || '').trim() || 'HIMORA Orders <onboarding@resend.dev>';
  return { apiKey, to, from };
}

export function isEmailConfigured() {
  const { apiKey, to } = resendConfig();
  return Boolean(apiKey && to.length > 0);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendResendEmail({ to, from, subject, html, replyTo, idempotencyKey }) {
  const { apiKey } = resendConfig();
  if (!apiKey) return { sent: false, skipped: true };

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {})
      },
      body: JSON.stringify({
        from: from || resendConfig().from,
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
        ...(replyTo ? { reply_to: replyTo } : {})
      }),
      signal: AbortSignal.timeout(8000)
    });

    const bodyText = await response.text();
    if (!response.ok) {
      console.error(`[resend] Email failed (${response.status}): ${bodyText.slice(0, 300)}`);
      return { sent: false, error: bodyText };
    }
    const parsed = JSON.parse(bodyText || '{}');
    console.log(`[resend] Sent "${subject}" to ${Array.isArray(to) ? to.join(', ') : to} (id: ${parsed.id || 'ok'})`);
    return { sent: true, id: parsed.id };
  } catch (err) {
    console.error(`[resend] Email error for "${subject}": ${err.message}`);
    return { sent: false, error: err.message };
  }
}

function buildOrderHtml(order, { paidViaEsewa = false, forCustomer = false } = {}) {
  const c = order.customer || {};
  const isEsewa = c.payment === 'eSewa';
  const badgeBg = isEsewa ? (order.paymentStatus === 'paid' ? '#1f4d2b' : '#5c4413') : '#4a3a1d';
  const badgeText = isEsewa
    ? (order.paymentStatus === 'paid' ? 'PAID VIA ESEWA' : 'ESEWA PAYMENT PENDING')
    : 'CASH ON DELIVERY';
  const badgeColor = isEsewa && order.paymentStatus === 'paid' ? '#8fd19e' : '#f3d38a';

  const itemRows = (order.items || []).map((item) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #2c2823;color:#eee9df;font-size:13px;">
        ${escapeHtml(item.name)}
        <div style="color:#9e9689;font-size:11px;margin-top:3px;">Size ${escapeHtml(item.size)} · ${escapeHtml(item.color)}</div>
      </td>
      <td style="padding:10px 0;border-bottom:1px solid #2c2823;color:#eee9df;font-size:13px;text-align:center;">${Number(item.qty)}</td>
      <td style="padding:10px 0;border-bottom:1px solid #2c2823;color:#c5a36a;font-size:13px;text-align:right;">NPR ${(Number(item.price) * Number(item.qty)).toLocaleString()}</td>
    </tr>
  `).join('');

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#11100f;font-family:Arial,Helvetica,sans-serif;color:#eee9df;">
    <div style="max-width:600px;margin:0 auto;padding:28px 16px;">
      <div style="background:#181613;border:1px solid #4b3f2c;padding:28px;">
        <div style="font-size:22px;letter-spacing:4px;color:#f5efe4;font-weight:bold;">HIMORA<span style="color:#c5a36a;">®</span></div>
        <div style="font-size:10px;letter-spacing:2px;color:#c5a36a;margin-top:4px;">THE AURA OF HIMALAYAS</div>

        <div style="margin:24px 0 12px;">
          <span style="display:inline-block;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:bold;letter-spacing:1px;padding:6px 12px;border-radius:2px;">${badgeText}</span>
        </div>

        <h1 style="font-size:20px;margin:14px 0 6px;color:#f5efe4;font-weight:normal;">
          ${forCustomer ? 'Thank you for your HIMORA order!' : paidViaEsewa ? 'New paid eSewa order received' : 'New order placed on HIMORA'}
        </h1>
        <p style="margin:0 0 20px;color:#b7afa2;font-size:13px;">
          Order ID: <strong style="color:#f5efe4;">${escapeHtml(order.id)}</strong>
          ${order.date ? ` · ${escapeHtml(order.date)} UTC` : ''}
        </p>

        <table style="width:100%;border-collapse:collapse;margin-bottom:8px;">
          <thead>
            <tr>
              <th style="text-align:left;font-size:10px;letter-spacing:1px;color:#c5a36a;padding-bottom:8px;border-bottom:1px solid #4b3f2c;">ITEM</th>
              <th style="text-align:center;font-size:10px;letter-spacing:1px;color:#c5a36a;padding-bottom:8px;border-bottom:1px solid #4b3f2c;">QTY</th>
              <th style="text-align:right;font-size:10px;letter-spacing:1px;color:#c5a36a;padding-bottom:8px;border-bottom:1px solid #4b3f2c;">AMOUNT</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
        </table>

        <div style="margin:12px 0 22px;font-size:13px;color:#b7afa2;">
          <div style="display:flex;justify-content:space-between;padding:3px 0;">
            <span>Delivery (${escapeHtml(c.deliveryMethod || 'standard')})</span>
            <span style="float:right;">${Number(c.deliveryFee || 0) === 0 ? 'FREE' : `NPR ${Number(c.deliveryFee).toLocaleString()}`}</span>
          </div>
          <div style="border-top:1px solid #4b3f2c;margin-top:8px;padding-top:10px;font-size:16px;color:#f5efe4;font-weight:bold;">
            <span>Total</span>
            <span style="float:right;color:#c5a36a;">NPR ${Number(order.total).toLocaleString()}</span>
          </div>
        </div>

        <div style="background:#11100f;border:1px solid #322b20;padding:16px;font-size:13px;line-height:1.7;color:#d8d0c2;">
          <div style="font-size:10px;letter-spacing:1.5px;color:#c5a36a;margin-bottom:6px;">DELIVERY DETAILS</div>
          <div><strong>${escapeHtml(c.name)}</strong></div>
          <div>Phone: <a href="tel:${escapeHtml(c.phone)}" style="color:#c5a36a;">${escapeHtml(c.phone)}</a></div>
          ${c.email ? `<div>Email: ${escapeHtml(c.email)}</div>` : ''}
          <div>City: ${escapeHtml(c.city)}</div>
          <div style="white-space:pre-line;">Address: ${escapeHtml(c.address)}</div>
          ${order.paymentRef ? `<div style="margin-top:6px;color:#8fd19e;">eSewa Ref ID: ${escapeHtml(order.paymentRef)}</div>` : ''}
        </div>

        <p style="margin:18px 0 0;font-size:11px;color:#8d867b;">
          ${forCustomer ? 'We will contact you shortly to confirm your delivery schedule.' : 'Open Admin Studio → Orders on your HIMORA website to update status and stock.'}
        </p>
      </div>
    </div>
  </body>
</html>`;
}

export async function notifyAdminOrder(order, { paidViaEsewa = false } = {}) {
  if (!isEmailConfigured()) {
    if (!notifyAdminOrder.warned) {
      console.log('[resend] Skipping order emails — set RESEND_API_KEY and HIMORA_NOTIFY_EMAIL on the server to enable.');
      notifyAdminOrder.warned = true;
    }
    return { skipped: true };
  }
  const { to, from } = resendConfig();
  const subject = paidViaEsewa
    ? `PAID via eSewa: Order ${order.id} — NPR ${Number(order.total).toLocaleString()}`
    : `New COD Order ${order.id} — NPR ${Number(order.total).toLocaleString()}`;

  return sendResendEmail({
    to,
    from,
    subject,
    html: buildOrderHtml(order, { paidViaEsewa }),
    replyTo: order.customer?.email || undefined,
    idempotencyKey: `order-${order.id}-${paidViaEsewa ? 'esewa-paid' : 'placed'}`
  });
}

export async function sendCustomerReceipt(order) {
  if (!isEmailConfigured() || !order.customer?.email) return { skipped: true };
  const { from } = resendConfig();
  // Free Resend sandbox sender (onboarding@resend.dev) can only deliver to the account owner's email.
  if (from.includes('onboarding@resend.dev')) return { skipped: true };
  return sendResendEmail({
    to: order.customer.email,
    from,
    subject: `Your HIMORA order ${order.id} is confirmed`,
    html: buildOrderHtml(order, { paidViaEsewa: order.paymentStatus === 'paid', forCustomer: true }),
    idempotencyKey: `order-${order.id}-receipt`
  });
}
