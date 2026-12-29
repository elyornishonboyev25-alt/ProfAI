import { useId } from 'react'
import { ArrowUpRight, CreditCard, QrCode, RefreshCw, ShieldCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useBillingText } from './copy'
import { productLabel } from './labels'
import { formatBillingMoney } from './PricingCards'
import { clickCheckoutUrl } from './clickCheckout'
import type { BillingOrder } from './store'
import './click-payment.css'

type Props = { order: BillingOrder; busy: boolean; onRefresh: () => Promise<void>; onCancel: () => void }

export default function ClickPayment({ order, busy, onRefresh, onCancel }: Props) {
  const text = useBillingText()
  const titleId = useId()
  const url = clickCheckoutUrl(order)
  const telegram = `https://t.me/IvyGoo_bot?start=pay_${encodeURIComponent(order.id)}`
  return <section className="billing-glass billing-click-payment" aria-labelledby={titleId}>
    <div className="billing-click-heading"><CreditCard size={24} /><div>
      <h2 id={titleId}>{text('Pay with CLICK', 'CLICK orqali to‘lash', 'Оплата через CLICK')}</h2>
      <p>{productLabel(order.plan, text)}</p>
    </div></div>
    <div className="billing-click-layout">
      <div className="billing-click-details">
        <span>{text('Amount to pay', 'To‘lanadigan summa', 'К оплате')}</span>
        <strong className="billing-click-total">{formatBillingMoney(order.amountMinor / 100, 'UZS')}</strong>
        {url ? <>
          <p>{text('Press Start in the bot to open your invoice, or scan the QR code to pay directly.', 'Hisobni ochish uchun botda Start bosing yoki to‘lash uchun QR-kodni skanerlang.', 'Нажмите Start в боте для получения счёта или оплатите по QR-коду.')}</p>
          <a className="billing-primary billing-click-open" href={telegram} target="_blank" rel="noopener noreferrer">
            {text('Continue in Telegram', 'Telegramda davom etish', 'Продолжить в Telegram')}<ArrowUpRight size={18} />
          </a>
          <a className="billing-text-button" href={url} target="_blank" rel="noopener noreferrer">
            {text('Open CLICK directly', 'CLICK orqali bevosita to‘lash', 'Открыть CLICK напрямую')}
          </a>
          <p className="billing-click-note"><ShieldCheck size={16} />{text('Card details are entered in CLICK. Your plan activates after payment is confirmed.', 'Karta ma’lumotlari CLICK’da kiritiladi. To‘lov tasdiqlangach, tarifingiz faollashadi.', 'Данные карты вводятся в CLICK. Тариф активируется после подтверждения оплаты.')}</p>
        </> : <p className="billing-error" role="alert">{text('This payment link is unavailable. Refresh the order or contact support.', 'To‘lov havolasi mavjud emas. Buyurtmani yangilang yoki yordamga murojaat qiling.', 'Ссылка на оплату недоступна. Обновите заказ или обратитесь в поддержку.')}</p>}
        <p className="billing-click-status" role="status">{order.status === 'PROCESSING'
          ? text('Waiting for payment confirmation from CLICK…', 'CLICK’dan to‘lov tasdig‘i kutilmoqda…', 'Ожидаем подтверждение оплаты от CLICK…')
          : text('Waiting for payment. The status updates automatically.', 'To‘lov kutilmoqda. Holat avtomatik yangilanadi.', 'Ожидаем оплату. Статус обновляется автоматически.')}</p>
        <div className="billing-click-actions">
          <button type="button" className="billing-text-button" disabled={busy} onClick={() => void onRefresh()}><RefreshCw size={16} />{text('Refresh status', 'Holatni yangilash', 'Обновить статус')}</button>
          {order.status === 'PENDING' && <button type="button" className="billing-text-button" disabled={busy} onClick={onCancel}>{text('Cancel order', 'Buyurtmani bekor qilish', 'Отменить заказ')}</button>}
        </div>
      </div>
      {url && <div className="billing-click-qr"><QRCodeSVG value={url} size={232} marginSize={4} level="M" bgColor="#ffffff" fgColor="#000000" title={text('QR code for this CLICK payment', 'Ushbu CLICK to‘lovi uchun QR-kod', 'QR-код для этой оплаты CLICK')} />
        <span><QrCode size={16} />{text('Scan to pay', 'To‘lash uchun skanerlang', 'Сканируйте для оплаты')}</span>
        <p>{text('This QR code and the button open the same order.', 'QR-kod va tugma bitta buyurtmani ochadi.', 'QR-код и кнопка открывают один и тот же заказ.')}</p>
      </div>}
    </div>
  </section>
}
