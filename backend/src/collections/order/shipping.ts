import type { Order, Shop } from 'types'

type Item = Pick<Order['items'][number], 'price' | 'quantity'>

export function getSubtotal(items: Item[]): number {
  return items.reduce((acc, cur) => acc + cur.price * cur.quantity, 0)
}

/** Frais de livraison d'une commande, selon la config de la boutique */
export function getShippingFee(
  shop: Shop,
  delivery: Order['delivery'],
  subtotal: number,
  zipCode?: string | null
): number {
  if (delivery !== 'shipping') return 0
  const { fee, freeFrom, freeZipCodes } = shop.shipping || {}
  if (isInZipCodes(freeZipCodes, zipCode)) return 0
  if (typeof freeFrom === 'number' && subtotal >= freeFrom) return 0
  return fee || 0
}

/** Le code postal fait-il partie de la liste ? Ex. de liste : « 2900-2954, 2882 » */
function isInZipCodes(zipCodes?: string | null, zipCode?: string | null): boolean {
  const zip = zipCode?.trim()
  if (!zipCodes || !zip || !/^\d{4}$/.test(zip)) return false
  return zipCodes.split(',').some((part) => {
    const [from, to = from] = part.split('-').map((code) => code.trim())
    return !!from && from <= zip && zip <= to
  })
}
