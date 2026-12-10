import payload from 'payload'
import type { PayloadRequest } from 'payload/types'
import type { Order, Payment } from 'types'

export const roundAmount = (amount: number) => Math.round(amount * 100) / 100

/** Somme restant à payer, négative si le client a trop payé */
export async function getRemaining(
  order: Pick<Order, 'id' | 'amountDue'>
): Promise<number> {
  const { docs } = await payload.find({
    collection: 'payment',
    where: { order: { equals: order.id } },
    depth: 0,
    pagination: false,
  })
  const paid = (docs as unknown as Payment[]).reduce(
    (acc, { amount }) => acc + amount,
    0
  )
  return roundAmount(order.amountDue - paid)
}

/** Met à jour « Paiement effectué » d'après les paiements enregistrés */
export async function syncPaymentOk(
  orderId: string,
  req: PayloadRequest
): Promise<void> {
  const { docs } = await payload.find({
    collection: 'order',
    where: { id: { equals: orderId } },
    depth: 0,
    limit: 1,
  })
  const order = docs[0] as unknown as Order | undefined
  if (!order) return
  const paymentOk = (await getRemaining(order)) <= 0
  // Écriture directe : ni validation ni hooks, un ancien format de commande ne doit
  // pas empêcher d'enregistrer un paiement
  await payload.db.updateOne({
    collection: 'order',
    id: orderId,
    data: { paymentOk },
    req,
  })
}
