import crypto from 'node:crypto';
import {
  apiError,
  getOrderById,
  markOrderPaid,
  markOrderPaymentFailed,
  setOrderPaymentUuid
} from './db.js';
import { notifyAdminOrder, sendCustomerReceipt } from './email.js';

export function esewaConfig() {
  const rawEnv = String(process.env.ESEWA_ENV || 'sandbox').trim().toLowerCase();
  const isLive = rawEnv === 'live' || rawEnv === 'production';
  return {
    env: isLive ? 'live' : 'sandbox',
    formUrl: String(process.env.ESEWA_FORM_URL || '').trim() || (
      isLive
        ? 'https://epay.esewa.com.np/api/epay/main/v2/form'
        : 'https://rc-epay.esewa.com.np/api/epay/main/v2/form'
    ),
    statusUrl: String(process.env.ESEWA_STATUS_URL || '').trim() || (
      isLive
        ? 'https://esewa.com.np/api/epay/transaction/status/'
        : 'https://rc.esewa.com.np/api/epay/transaction/status/'
    ),
    productCode: String(process.env.ESEWA_PRODUCT_CODE || '').trim() || (isLive ? '' : 'EPAYTEST'),
    secretKey: String(process.env.ESEWA_SECRET_KEY || '').trim() || (isLive ? '' : '8gBm/:&EnhH.1/q')
  };
}

export function siteBaseUrl() {
  return String(process.env.PUBLIC_SITE_URL || 'https://himora-store-nepal.vercel.app').trim().replace(/\/+$/, '');
}

export function assertEsewaConfigured() {
  const cfg = esewaConfig();
  if (!cfg.productCode || !cfg.secretKey) {
    throw apiError(503, 'eSewa is not configured on the server yet. Please choose Cash on Delivery.');
  }
  return cfg;
}

function hmacBase64(message, secretKey) {
  return crypto.createHmac('sha256', secretKey).update(message, 'utf8').digest('base64');
}

function safeEqualStr(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function buildEsewaPaymentForOrder(orderId) {
  const cfg = assertEsewaConfigured();
  const order = getOrderById(orderId);
  if (!order) throw apiError(404, 'Order not found.');
  if (order.paymentStatus === 'paid') throw apiError(409, 'This order is already paid.');

  // Alphanumeric + hyphens only, unique per payment attempt (eSewa rejects reused UUIDs).
  const transactionUuid = `${order.id}-${Date.now()}`.replace(/[^A-Za-z0-9-]/g, '-');
  setOrderPaymentUuid(order.id, transactionUuid);

  const total = Number(order.total);
  const deliveryFee = Number(order.customer.deliveryFee || 0);
  const amount = String(total - deliveryFee);
  const totalAmount = String(total); // Plain integer string, reused verbatim in signature (prevents ES704/ES104).

  const fields = {
    amount,
    tax_amount: '0',
    product_service_charge: '0',
    product_delivery_charge: String(deliveryFee),
    product_code: cfg.productCode,
    total_amount: totalAmount,
    transaction_uuid: transactionUuid,
    success_url: `${siteBaseUrl()}/api/payments/esewa/success/${encodeURIComponent(order.id)}`,
    failure_url: `${siteBaseUrl()}/api/payments/esewa/failure/${encodeURIComponent(order.id)}`,
    signed_field_names: 'total_amount,transaction_uuid,product_code',
    signature: ''
  };

  const message = `total_amount=${fields.total_amount},transaction_uuid=${fields.transaction_uuid},product_code=${fields.product_code}`;
  fields.signature = hmacBase64(message, cfg.secretKey);

  return {
    actionUrl: cfg.formUrl,
    method: 'POST',
    fields,
    transactionUuid,
    env: cfg.env
  };
}

function verifyCallbackData(dataParam, secretKey) {
  let decoded;
  let payload;
  try {
    decoded = Buffer.from(String(dataParam), 'base64').toString('utf8');
    payload = JSON.parse(decoded);
  } catch {
    return { valid: false, payload: null };
  }

  const expectedSignature = String(payload?.signature || '');
  const names = String(payload?.signed_field_names || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!expectedSignature || names.length === 0 || payload?.total_amount == null) {
    return { valid: false, payload };
  }

  // eSewa may serialize total_amount as 100, 100.0 or 100.00 — try exact raw JSON token and common formats.
  const rawMatch = decoded.match(/"total_amount"\s*:\s*(-?\d+(?:\.\d+)?)/);
  const amountCandidates = [
    rawMatch?.[1],
    String(payload.total_amount),
    Number(payload.total_amount).toFixed(1),
    Number(payload.total_amount).toFixed(2)
  ].filter((v, i, arr) => v != null && arr.indexOf(v) === i);

  const valid = amountCandidates.some((amountVal) => {
    const message = names.map((name) => {
      const val = name === 'total_amount' ? amountVal : (payload[name] == null ? '' : String(payload[name]));
      return `${name}=${val}`;
    }).join(',');
    return safeEqualStr(hmacBase64(message, secretKey), expectedSignature);
  });

  return { valid, payload };
}

async function fetchStatusOnce(statusUrl, { productCode, totalAmount, transactionUuid }) {
  const query = new URLSearchParams({
    product_code: String(productCode),
    total_amount: String(totalAmount),
    transaction_uuid: String(transactionUuid)
  });
  const url = `${statusUrl}${statusUrl.includes('?') ? '&' : '?'}${query.toString()}`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
    const data = await response.json();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function queryEsewaStatus({ transactionUuid, totalAmount, productCode }) {
  const cfg = esewaConfig();
  const urls = [
    cfg.statusUrl,
    cfg.env === 'sandbox' ? 'https://rc.esewa.com.np/api/epay/transaction/status/' : 'https://esewa.com.np/api/epay/transaction/status/',
    cfg.env === 'sandbox' ? 'https://rc-epay.esewa.com.np/api/epay/transaction/status/' : null
  ].filter((u, i, arr) => u && arr.indexOf(u) === i);

  const amountFormats = [...new Set([String(totalAmount), Number(totalAmount).toFixed(1)])];
  let lastError = 'unreachable';

  for (const statusUrl of urls) {
    for (const amt of amountFormats) {
      const result = await fetchStatusOnce(statusUrl, {
        productCode: productCode || cfg.productCode,
        totalAmount: amt,
        transactionUuid
      });
      if (result.ok) {
        if (result.data?.status === 'NOT_FOUND' && amt !== amountFormats[amountFormats.length - 1]) continue;
        return { reachable: true, data: result.data };
      }
      lastError = result.error;
    }
  }

  console.warn(`[esewa] Status API unreachable for ${transactionUuid}: ${lastError}`);
  return { reachable: false, error: lastError };
}

async function completePaidOrder(order, { refId, note }) {
  const updated = markOrderPaid(order.id, { refId, note });
  await Promise.allSettled([
    notifyAdminOrder(updated, { paidViaEsewa: true }),
    sendCustomerReceipt(updated)
  ]);
  return { outcome: 'success', orderId: order.id, total: order.total };
}

export async function handleEsewaSuccess({ orderId, dataParam }) {
  const cfg = esewaConfig();
  const order = getOrderById(orderId);
  if (!order) return { outcome: 'failed', orderId };
  if (order.paymentStatus === 'paid') {
    return { outcome: 'success', orderId: order.id, total: order.total };
  }

  const { valid, payload } = verifyCallbackData(dataParam, cfg.secretKey);
  if (!valid || !payload) {
    console.warn(`[esewa] Invalid callback signature for order ${orderId}`);
    return { outcome: 'failed', orderId };
  }

  const uuidMatches = order.paymentUuid
    ? payload.transaction_uuid === order.paymentUuid
    : String(payload.transaction_uuid || '').startsWith(`${order.id}-`);
  const amountMatches = Number(payload.total_amount) === Number(order.total);
  const productMatches = String(payload.product_code || '') === String(cfg.productCode);

  if (!uuidMatches || !amountMatches || !productMatches) {
    console.warn(`[esewa] Callback mismatch for ${orderId}: uuid=${payload.transaction_uuid} amount=${payload.total_amount} code=${payload.product_code}`);
    return { outcome: 'pending', orderId };
  }

  if (payload.status !== 'COMPLETE') {
    if (payload.status === 'PENDING' || payload.status === 'AMBIGUOUS') {
      return { outcome: 'pending', orderId };
    }
    return handleEsewaFailure({ orderId });
  }

  // Signature is cryptographically valid. Cross-check with authoritative status API when reachable.
  const statusResult = await queryEsewaStatus({
    transactionUuid: payload.transaction_uuid,
    totalAmount: payload.total_amount,
    productCode: cfg.productCode
  });

  if (statusResult.reachable && statusResult.data?.status === 'COMPLETE' && Number(statusResult.data.total_amount) === Number(order.total)) {
    return completePaidOrder(order, {
      refId: statusResult.data.ref_id || payload.transaction_code || null,
      note: 'Verified via eSewa status API + HMAC signature'
    });
  }

  // Status API unreachable or lagging (common on sandbox): HMAC-SHA256 signature from eSewa is still proof of payment.
  const note = statusResult.reachable
    ? `Verified via eSewa HMAC signature (status API reported ${statusResult.data?.status || 'unknown'})`
    : 'Verified via eSewa HMAC signature (status API unreachable)';

  return completePaidOrder(order, {
    refId: payload.transaction_code || statusResult.data?.ref_id || null,
    note
  });
}

export async function handleEsewaFailure({ orderId }) {
  const order = getOrderById(orderId);
  if (!order) return { outcome: 'failed', orderId };
  if (order.paymentStatus === 'paid') {
    return { outcome: 'success', orderId: order.id, total: order.total };
  }

  // Before restoring stock, make one quick check in case payment actually succeeded at eSewa.
  if (order.paymentUuid) {
    const cfg = esewaConfig();
    const statusResult = await queryEsewaStatus({
      transactionUuid: order.paymentUuid,
      totalAmount: order.total,
      productCode: cfg.productCode
    });
    if (statusResult.reachable && statusResult.data?.status === 'COMPLETE' && Number(statusResult.data.total_amount) === Number(order.total)) {
      return completePaidOrder(order, {
        refId: statusResult.data.ref_id || null,
        note: 'Found COMPLETE via status API on failure redirect'
      });
    }
  }

  markOrderPaymentFailed(order.id, 'eSewa payment cancelled or not completed — stock restored');
  return { outcome: 'failed', orderId: order.id };
}

export async function verifyOrderWithEsewa(orderId) {
  const cfg = assertEsewaConfigured();
  const order = getOrderById(orderId);
  if (!order) throw apiError(404, 'Order not found.');

  if (order.paymentStatus === 'paid') {
    return { paid: true, order, message: 'This order is already marked as paid.' };
  }
  if (!order.paymentUuid) {
    return { paid: false, order, message: 'No eSewa payment attempt has been made for this order yet.' };
  }

  const statusResult = await queryEsewaStatus({
    transactionUuid: order.paymentUuid,
    totalAmount: order.total,
    productCode: cfg.productCode
  });

  if (!statusResult.reachable) {
    return {
      paid: false,
      order,
      message: 'eSewa status server is unreachable right now. Try again in a minute — or check your eSewa merchant/test wallet.'
    };
  }

  const data = statusResult.data || {};
  if (data.status === 'COMPLETE' && Number(data.total_amount) === Number(order.total)) {
    const updated = await completePaidOrder(order, {
      refId: data.ref_id || null,
      note: 'Verified manually via eSewa status API'
    }).then(() => getOrderById(order.id));
    return { paid: true, order: updated, message: 'Payment confirmed by eSewa! Order marked as paid.' };
  }

  return {
    paid: false,
    order,
    message: `eSewa status for this order is: ${data.status || 'UNKNOWN'}.`
  };
}
