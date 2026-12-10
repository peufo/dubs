import type { CollectionConfig } from 'payload/types'
import type { Order, Payment as PaymentDoc } from 'types'
import { isRole } from '../user/access'
import { syncPaymentOk } from './status'

const getOrderId = (order: string | Order) =>
  typeof order === 'object' ? order.id : order

/** Paiements reçus, saisis par l'équipe */
export const Payment: CollectionConfig = {
  slug: 'payment',
  labels: {
    singular: 'Paiement',
    plural: 'Paiements',
  },
  admin: {
    useAsTitle: 'id',
    defaultColumns: ['paidAt', 'order', 'amount', 'method'],
    description:
      'Paiements reçus. Le plus simple est de les enregistrer depuis la commande.',
  },
  access: {
    create: isRole('editor'),
    read: isRole('editor'),
    update: isRole('editor'),
    delete: isRole('editor'),
  },
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        const orderId = getOrderId((doc as PaymentDoc).order)
        await syncPaymentOk(orderId, req)
        // Paiement déplacé vers une autre commande : l'ancienne est aussi à recalculer
        const previousId = previousDoc?.order && getOrderId(previousDoc.order)
        if (previousId && previousId !== orderId)
          await syncPaymentOk(previousId, req)
      },
    ],
    afterDelete: [
      ({ doc, req }) =>
        syncPaymentOk(getOrderId((doc as PaymentDoc).order), req),
    ],
  },
  fields: [
    {
      name: 'order',
      label: 'Commande',
      type: 'relationship',
      relationTo: 'order',
      required: true,
      index: true,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'amount',
          label: 'Montant reçu (CHF)',
          type: 'number',
          required: true,
          validate: (value) =>
            (typeof value === 'number' && value !== 0) ||
            'Indiquez le montant reçu',
          admin: {
            step: 0.05,
            description: 'Négatif pour un remboursement',
          },
        },
        {
          name: 'method',
          label: 'Moyen de paiement',
          type: 'select',
          required: true,
          options: [
            { label: 'Twint', value: 'twint' },
            { label: 'Bulletin de versement', value: 'invoice' },
            { label: 'Espèces', value: 'cash' },
          ],
        },
        {
          name: 'paidAt',
          label: 'Reçu le',
          type: 'date',
          required: true,
          defaultValue: () => new Date().toISOString(),
          admin: { date: { displayFormat: 'dd.MM.yyyy' } },
        },
      ],
    },
    {
      name: 'note',
      label: 'Remarque',
      type: 'text',
    },
  ],
}
