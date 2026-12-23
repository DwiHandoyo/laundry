import { formatCardCode } from '@laundry/shared'
import type { CardPageData } from './card-page.service'

const ORDER_STATUS: Record<string, string> = {
  RECEIVED: 'Diterima',
  IN_PROGRESS: 'Dikerjakan',
  READY: 'Siap Diambil',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
}
const PAYMENT_STATUS: Record<string, string> = { UNPAID: 'Belum Dibayar', PARTIAL: 'Sebagian', PAID: 'Lunas' }

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const rupiah = (n: number) => `Rp${n.toLocaleString('id-ID')}`

const STYLE = `
  :root { --bg:#f4f6f9; --card:#fff; --text:#1b1f24; --muted:#66707a; --line:#e3e7ec;
          --primary:#1565C0; --on-primary:#fff; --ok:#1B5E20; --ok-bg:#E8F5E9; --warn:#E65100; --bad:#B71C1C; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#0f1216; --card:#1a1f25; --text:#e8ecf0; --muted:#9aa4ae; --line:#2a3139;
            --primary:#64A6F0; --on-primary:#0f1216; --ok:#81C784; --ok-bg:#1d3320; --warn:#FFB74D; --bad:#EF9A9A; }
  }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--text);
         font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
  main { max-width:560px; margin:0 auto; padding:20px 16px 40px; }
  header { display:flex; align-items:center; gap:12px; margin-bottom:16px; }
  header img { width:52px; height:52px; object-fit:contain; border-radius:10px; background:#000; }
  h1 { font-size:18px; margin:0; } h2 { font-size:16px; margin:0 0 10px; }
  .muted { color:var(--muted); } .small { font-size:13px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px; margin-bottom:14px; }
  .stamps { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin:14px 0; }
  .stamp { aspect-ratio:1; border-radius:50%; border:2px dashed var(--line); display:flex;
           align-items:center; justify-content:center; font-weight:700; color:var(--muted); }
  .stamp.on { background:var(--primary); border:2px solid var(--primary); color:var(--on-primary); }
  .reward { background:var(--ok-bg); color:var(--ok); border-radius:10px; padding:10px 12px; font-weight:600; margin-top:10px; }
  .order { border-top:1px solid var(--line); padding:12px 0; }
  .order:first-of-type { border-top:0; padding-top:0; }
  .row { display:flex; justify-content:space-between; gap:12px; }
  .badge { font-size:12px; padding:2px 8px; border-radius:99px; border:1px solid currentColor; white-space:nowrap; }
  .s-COMPLETED { color:var(--ok); } .s-CANCELLED { color:var(--bad); } .s-READY { color:var(--primary); }
  .s-RECEIVED, .s-IN_PROGRESS { color:var(--warn); }
  .free { color:var(--ok); }
  form { display:flex; flex-direction:column; gap:10px; }
  input { font:inherit; font-size:20px; letter-spacing:3px; text-transform:uppercase; text-align:center;
          padding:12px; border-radius:10px; border:1px solid var(--line); background:var(--bg); color:var(--text); }
  button { font:inherit; font-weight:600; padding:12px; border:0; border-radius:10px;
           background:var(--primary); color:var(--on-primary); }
  .error { color:var(--bad); font-weight:600; }
  footer { text-align:center; margin-top:20px; }
`

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body><main>${body}</main></body>
</html>`
}

/** Halaman isian kode. `error` ditampilkan di atas formulir. */
export function renderCodeForm(error?: string): string {
  return page(
    'Cek Kartu Stempel',
    `<div class="card">
      <h1>Cek Kartu Stempel</h1>
      <p class="muted small">Masukkan kode kartu yang tertera di nota atau pesan WhatsApp dari kami.</p>
      ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
      <form method="get" action="/kartu">
        <input name="kode" placeholder="XXXXX-XXXXX" autocomplete="off" autocapitalize="characters"
               maxlength="16" required aria-label="Kode kartu">
        <button type="submit">Lihat Kartu</button>
      </form>
    </div>`,
  )
}

export function renderCardPage(data: CardPageData, code: string): string {
  const { organization: org, loyalty } = data
  const date = (d: Date) =>
    new Intl.DateTimeFormat('id-ID', { timeZone: data.timeZone, day: 'numeric', month: 'short', year: 'numeric' }).format(d)

  const stamps = Array.from({ length: loyalty.target }, (_, i) =>
    i < loyalty.stamps ? `<div class="stamp on">✓</div>` : `<div class="stamp">${i + 1}</div>`,
  ).join('')

  const rewardChoices = [
    loyalty.freeServiceName ? `gratis 1 pasang ${escapeHtml(loyalty.freeServiceName)}` : null,
    `voucher ${rupiah(loyalty.voucherValue)}`,
  ]
    .filter(Boolean)
    .join(' atau ')

  const orders = data.orders
    .map((o) => {
      const items = o.items
        .map(
          (i) =>
            `${escapeHtml(i.serviceName)} × ${i.quantity}${i.freeQuantity > 0 ? ` <span class="free">(${i.freeQuantity} gratis)</span>` : ''}`,
        )
        .join('<br>')
      return `<div class="order">
        <div class="row">
          <strong>${escapeHtml(o.orderNumber)}</strong>
          <span class="badge s-${o.status}">${ORDER_STATUS[o.status] ?? o.status}</span>
        </div>
        <div class="small muted">${date(o.receivedAt)}${o.completedAt ? ` · selesai ${date(o.completedAt)}` : ''}</div>
        <div class="small" style="margin:6px 0">${items}</div>
        <div class="row small">
          <span class="muted">${o.status === 'CANCELLED' ? '' : PAYMENT_STATUS[o.paymentStatus] ?? ''}${
            o.voucherDiscount > 0 ? ` <span class="free">· voucher −${rupiah(o.voucherDiscount)}</span>` : ''
          }</span>
          <strong>${rupiah(o.total)}</strong>
        </div>
      </div>`
    })
    .join('')

  const more =
    data.orderCount > data.orders.length
      ? `<p class="small muted">Menampilkan ${data.orders.length} pesanan terbaru dari ${data.orderCount}.</p>`
      : ''

  return page(
    `Kartu Stempel · ${org.name}`,
    `<header>
      ${org.logoDataUri ? `<img src="${escapeHtml(org.logoDataUri)}" alt="">` : ''}
      <div>
        <h1>${escapeHtml(org.name)}</h1>
        ${org.address ? `<div class="small muted">${escapeHtml(org.address)}</div>` : ''}
        ${org.phone ? `<div class="small muted">${escapeHtml(org.phone)}</div>` : ''}
      </div>
    </header>

    <section class="card">
      <div class="row"><h2>Kartu Stempel</h2><span class="small muted">${escapeHtml(formatCardCode(code))}</span></div>
      <div>Halo, <strong>${escapeHtml(data.customer.name)}</strong></div>
      <div class="stamps">${stamps}</div>
      <div><strong>${loyalty.stamps}</strong> dari ${loyalty.target} stempel</div>
      ${
        loyalty.rewardsAvailable > 0
          ? `<div class="reward">🎁 ${loyalty.rewardsAvailable} hadiah siap ditukar: ${rewardChoices}</div>`
          : `<div class="small muted">${loyalty.target - loyalty.stamps} pesanan lagi untuk hadiah berikutnya.</div>`
      }
      <p class="small muted" style="margin-bottom:0">Setiap ${loyalty.target} pesanan selesai = 1 hadiah: ${rewardChoices}.
        Tunjukkan halaman ini atau sebutkan nomor HP Anda di kasir untuk menukar.</p>
    </section>

    <section class="card">
      <h2>Riwayat Pesanan (${data.orderCount})</h2>
      ${orders || '<p class="muted">Belum ada pesanan.</p>'}
      ${more}
    </section>

    <footer class="small muted">Jangan bagikan link ini — siapa pun yang memegangnya bisa melihat riwayat Anda.</footer>`,
  )
}
