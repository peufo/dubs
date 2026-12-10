import payload from 'payload'
import { calculateSCORReferenceChecksum } from 'swissqrbill/utils'
import type { Order, PaymentOptions, Shop } from 'types'
import { getRemaining } from './status'

/** Moyens de payer une commande, selon la config de la boutique */
export async function getPaymentOptions(order: Order): Promise<PaymentOptions> {
  const { payment } = (await payload.findGlobal({ slug: 'shop' })) as Shop
  const remaining = order.paymentOk ? 0 : await getRemaining(order)
  const reference = getReference(order)
  if (order.stateOrder === 'canceled' || remaining <= 0)
    return { remaining: Math.max(remaining, 0), reference }
  return {
    remaining,
    reference,
    twintUrl: payment?.twintLink
      ? getTwintUrl(payment.twintLink, order, remaining)
      : undefined,
    invoiceUrl: payment?.iban ? `/api/order/${order.id}/invoice` : undefined,
  }
}

/** Référence structurée (SCOR, ISO 11649) du bulletin de versement */
export function getReference({ number }: Pick<Order, 'number'>): string {
  return `RF${calculateSCORReferenceChecksum(`${number}`)}${number}`
}

/**
 * Lien de paiement Twint prérempli pour une commande.
 * https://www.twint.ch/content/uploads/2024/11/Paylink_personalization_EN.pdf
 */
function getTwintUrl(link: string, order: Order, amount: number): string {
  const purpose = encodeURIComponent(`Commande ${order.number}`)
  return `${link}&trxInfo=${purpose}&amount=${amount.toFixed(2)}`
}
