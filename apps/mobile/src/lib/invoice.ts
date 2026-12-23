import { formatCardCode } from '@laundry/shared'
import { cardPageOrigin, cardUrl } from '@/lib/cardLink'
import type { OrderResponse, OrganizationResponse } from '@laundry/shared'
import { formatRupiah, formatTanggal } from './format'
import { id, paymentMethodLabel, paymentStatusLabel, serviceUnitLabel } from './i18n'

/** Semua teks dari pengguna (nama, catatan, alamat, rekening) wajib lewat sini sebelum masuk HTML. */
function escapeHtml(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const multiline = (value: string | null | undefined) => escapeHtml(value).replace(/\n/g, '<br />')

/** Logo hanya diterima sebagai data URI gambar, supaya tidak ada sumber lain yang ikut dimuat. */
const safeLogo = (logo: string | null | undefined) =>
  logo && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) ? logo : null

const statusColor: Record<OrderResponse['paymentStatus'], string> = {
  PAID: '#1B5E20',
  PARTIAL: '#E65100',
  UNPAID: '#B71C1C',
}

export function invoiceFileName(order: Pick<OrderResponse, 'orderNumber'>): string {
  return `Invoice-${order.orderNumber.replace(/[^A-Za-z0-9-]/g, '')}.pdf`
}

/**
 * HTML invoice siap dicetak ke PDF (A4) atau ditampilkan di WebView.
 * Dibentuk dari data pesanan terkini, sehingga pembayaran terbaru selalu tercermin.
 */
export function buildInvoiceHtml(
  order: OrderResponse,
  organization: OrganizationResponse,
  logoDataUri?: string | null,
): string {
  const t = id.invoice
  const logo = safeLogo(logoDataUri)
  const remaining = Math.max(order.total - order.paidAmount, 0)
  const cancelled = order.status === 'CANCELLED'

  const items = order.items
    .map(
      (item) => `
        <tr>
          <td>
            <div class="item-name">${escapeHtml(item.serviceName)}</div>
            ${item.freeQuantity > 0 ? `<div class="small free">${escapeHtml(id.loyalty.freeLine(item.freeQuantity))}</div>` : ''}
            ${item.notes ? `<div class="muted small">${multiline(item.notes)}</div>` : ''}
          </td>
          <td class="num">${item.quantity} ${escapeHtml(serviceUnitLabel(item.serviceUnit))}</td>
          <td class="num">${formatRupiah(item.unitPrice)}</td>
          <td class="num">${formatRupiah(item.subtotal)}</td>
        </tr>`,
    )
    .join('')

  const banks = organization.bankAccounts.length
    ? `<p class="small">${t.payTo}</p>
       <table class="banks">
         ${organization.bankAccounts
           .map(
             (a) => `
           <tr>
             <td class="bank">${escapeHtml(a.bankName)}</td>
             <td class="account">${escapeHtml(a.accountNumber)}</td>
             <td>${t.accountHolder} ${escapeHtml(a.accountHolder)}</td>
           </tr>`,
           )
           .join('')}
       </table>`
    : `<p class="muted small">${t.noBankAccounts}</p>`

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(order.orderNumber)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #222; font-size: 13px; margin: 0; padding: 16px; position: relative; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #1565C0; padding-bottom: 12px; }
  .org { display: flex; gap: 12px; align-items: center; }
  .org img { width: 64px; height: 64px; object-fit: contain; border-radius: 8px; }
  .org-name { font-size: 18px; font-weight: 700; }
  .title { text-align: right; }
  .title h1 { margin: 0; font-size: 24px; letter-spacing: 2px; color: #1565C0; }
  .meta { display: flex; justify-content: space-between; gap: 16px; margin: 16px 0; }
  .label { color: #666; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
  table { width: 100%; border-collapse: collapse; }
  .items th { text-align: left; font-size: 11px; color: #666; text-transform: uppercase; border-bottom: 1px solid #ccc; padding: 6px 4px; }
  .items th.num { text-align: right; }
  .items td { border-bottom: 1px solid #eee; padding: 8px 4px; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .item-name { font-weight: 600; }
  .totals { width: 55%; margin-left: auto; margin-top: 12px; }
  .totals td { padding: 4px; }
  .totals .grand td { font-size: 16px; font-weight: 700; border-top: 2px solid #222; padding-top: 8px; }
  .status { display: inline-block; padding: 2px 10px; border-radius: 12px; color: #fff; font-weight: 700; font-size: 11px; }
  .payment { margin-top: 24px; padding: 12px; background: #F5F7FB; border-radius: 8px; }
  .banks { width: auto; }
  .banks td { padding: 4px 24px 4px 0; }
  .bank { font-weight: 700; }
  .account { font-family: 'Courier New', monospace; font-size: 14px; letter-spacing: 1px; }
  .muted { color: #666; }
  .small { font-size: 11px; }
  .notes { margin-top: 16px; }
  .loyalty { margin-top: 16px; padding: 10px 12px; border: 1px dashed #90A4AE; border-radius: 8px; }
  .loyalty .stamps { margin-left: 8px; letter-spacing: 2px; color: #1565C0; }
  .free { color: #1B5E20; }
  .footer { margin-top: 24px; text-align: center; color: #666; font-size: 11px; }
  .stamp { position: absolute; top: 40%; left: 50%; transform: translate(-50%, -50%) rotate(-20deg); font-size: 64px; font-weight: 800; color: rgba(183, 28, 28, .18); border: 6px solid rgba(183, 28, 28, .18); padding: 8px 24px; border-radius: 12px; pointer-events: none; }
</style>
</head>
<body>
  ${cancelled ? `<div class="stamp">${t.cancelled}</div>` : ''}
  <div class="header">
    <div class="org">
      ${logo ? `<img src="${logo}" alt="" />` : ''}
      <div>
        <div class="org-name">${escapeHtml(organization.name)}</div>
        ${organization.address ? `<div class="muted small">${multiline(organization.address)}</div>` : ''}
        ${organization.phone ? `<div class="muted small">${escapeHtml(organization.phone)}</div>` : ''}
      </div>
    </div>
    <div class="title">
      <h1>${t.title}</h1>
      <div class="muted small">${t.number}</div>
      <div><strong>${escapeHtml(order.orderNumber)}</strong></div>
    </div>
  </div>

  <div class="meta">
    <div>
      <div class="label">${t.billTo}</div>
      <div><strong>${escapeHtml(order.customer.name)}</strong></div>
      <div>${escapeHtml(order.customer.phone)}</div>
    </div>
    <div style="text-align:right">
      <div class="label">${t.date}</div>
      <div>${formatTanggal(order.receivedAt)}</div>
      <div class="label" style="margin-top:6px">${t.estimatedDone}</div>
      <div>${formatTanggal(order.estimatedDoneAt)}</div>
    </div>
  </div>

  <table class="items">
    <thead>
      <tr><th>${t.service}</th><th class="num">${t.quantity}</th><th class="num">${t.price}</th><th class="num">${t.amount}</th></tr>
    </thead>
    <tbody>${items}</tbody>
  </table>

  <table class="totals">
    <tr><td>${t.subtotal}</td><td class="num">${formatRupiah(order.subtotal)}</td></tr>
    ${order.discount > 0 ? `<tr><td>${t.discount}</td><td class="num">-${formatRupiah(order.discount)}</td></tr>` : ''}
    ${order.voucherDiscount > 0 ? `<tr><td>${escapeHtml(id.loyalty.voucherLine(order.voucherCount))}</td><td class="num free">-${formatRupiah(order.voucherDiscount)}</td></tr>` : ''}
    <tr class="grand"><td>${t.total}</td><td class="num">${formatRupiah(order.total)}</td></tr>
    <tr><td>${t.paid}${order.paymentMethod ? ` (${escapeHtml(paymentMethodLabel(order.paymentMethod))})` : ''}</td><td class="num">${formatRupiah(order.paidAmount)}</td></tr>
    <tr><td><strong>${t.remaining}</strong></td><td class="num"><strong>${formatRupiah(remaining)}</strong></td></tr>
    <tr><td></td><td class="num"><span class="status" style="background:${statusColor[order.paymentStatus]}">${escapeHtml(paymentStatusLabel(order.paymentStatus).toUpperCase())}</span></td></tr>
  </table>

  ${
    order.loyalty && !cancelled
      ? `<div class="loyalty">
    <div><strong>${escapeHtml(id.loyalty.invoiceStatus(order.loyalty.stamps, order.loyalty.target))}</strong>
      <span class="stamps">${'●'.repeat(order.loyalty.stamps)}${'○'.repeat(order.loyalty.target - order.loyalty.stamps)}</span></div>
    ${order.loyalty.rewardsAvailable > 0 ? `<div class="free">${escapeHtml(id.loyalty.invoiceAvailable(order.loyalty.rewardsAvailable))}</div>` : ''}
    <div class="muted small">${escapeHtml(id.loyalty.rule(order.loyalty.target, order.loyalty.freeServiceName, formatRupiah(order.loyalty.voucherValue)))}</div>
    ${
      order.customerCardCode
        ? `<div class="small" style="margin-top:6px">${escapeHtml(id.loyalty.invoiceLink)}<br>
      <strong>${escapeHtml(cardUrl(order.customerCardCode))}</strong><br>
      <span class="muted">${escapeHtml(id.loyalty.invoiceCode(`${cardPageOrigin}/kartu`, formatCardCode(order.customerCardCode)))}</span></div>`
        : ''
    }
  </div>`
      : ''
  }

  ${order.notes ? `<div class="notes"><div class="label">${t.notes}</div><div>${multiline(order.notes)}</div></div>` : ''}

  <div class="payment">${banks}</div>

  <div class="footer">${t.thanks}</div>
</body>
</html>`
}
