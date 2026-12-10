import type { Endpoint } from 'payload/config'
import type { PayloadRequest } from 'payload/types'
import payload from 'payload'
import type { Order } from 'types'
import { getInvoice } from './invoice'
import { getPaymentOptions } from './options'

/** Commande demandée, si l'utilisateur connecté a le droit de la lire */
function findOrder(req: PayloadRequest): Promise<Order> {
  return payload.findByID({
    collection: 'order',
    id: req.params.id,
    depth: 1,
    overrideAccess: false,
    user: req.user,
  }) as unknown as Promise<Order>
}

/** Ajoutés à la collection des commandes : /api/order/:id/... */
export const paymentEndpoints: Omit<Endpoint, 'root'>[] = [
  {
    path: '/:id/payment',
    method: 'get',
    handler: async (req: PayloadRequest, res, next) => {
      try {
        res.json(await getPaymentOptions(await findOrder(req)))
      } catch (error) {
        next(error)
      }
    },
  },
  {
    path: '/:id/invoice',
    method: 'get',
    handler: async (req: PayloadRequest, res, next) => {
      try {
        const order = await findOrder(req)
        const invoice = await getInvoice(order)
        if (!invoice) {
          res.status(404).send('Aucun bulletin de versement pour cette commande')
          return
        }
        res
          .type('pdf')
          .set('Cache-Control', 'private, no-store')
          .set('Content-Disposition', `inline; filename="${invoice.filename}"`)
          .send(invoice.content)
      } catch (error) {
        next(error)
      }
    },
  },
]
