import type { Order, Shop } from 'types'

/**
 * Frais de livraison, pour l'affichage dans le panier.
 * Le backend refait le calcul à la commande (backend/src/collections/order/shipping.ts).
 */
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

/** Modes de remise proposés par la boutique */
export function getDeliveryModes(shop: Shop): Order['delivery'][] {
  const modes: Order['delivery'][] = []
  if (shop.pickup?.enabled !== false) modes.push('pickup')
  if (shop.shipping?.enabled) modes.push('shipping')
  return modes
}
