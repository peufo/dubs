import type {
  CollectionConfig,
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionBeforeValidateHook,
} from 'payload/types'
import payload from 'payload'
import { APIError } from 'payload/errors'
import type { Order, Email, Shop, User } from 'types'
import { getInvoice } from '../payment/invoice'
import { getPaymentOptions } from '../payment/options'
import { getRemaining, roundAmount } from '../payment/status'
import {
  getHTML,
  getContactHTML,
  getDeliveryHTML,
  getPaymentHTML,
} from './html'
import { getTrustedItems } from './items'
import { getNextOrderNumber } from './number'
import { getShippingFee, getSubtotal } from './shipping'

/**
 * À la création, calcule les frais de livraison et la somme due
 * à partir de la config de la boutique.
 */
const beforeValidate: CollectionBeforeValidateHook<Order> = async ({
  data,
  operation,
  req,
}) => {
  if (operation !== 'create' || !data) return data

  // Un client ne peut commander qu'en son nom ; l'équipe peut saisir pour un autre
  const user = req.user as User | undefined
  const isStaff = user?.role === 'admin' || user?.role === 'editor'
  // et ne choisit que ses articles et le mode de remise : ni les prix, ni l'état
  const isClient = !!user && !isStaff
  const displayedAmount = data.amountDue
  if (isClient)
    data = {
      client: user.id,
      stateOrder: 'open',
      delivery: data.delivery,
      items: await getTrustedItems(data.items),
    }

  const shop = (await payload.findGlobal({ slug: 'shop' })) as Shop
  const delivery = data.delivery || 'pickup'
  let zipCode: string | undefined

  if (delivery === 'pickup' && shop.pickup?.enabled === false)
    throw new APIError(`Le retrait sur place n'est pas disponible`, 400)
  if (delivery === 'shipping') {
    if (!shop.shipping?.enabled)
      throw new APIError(`La livraison n'est pas disponible`, 400)
    const client = data.client && (await ensureUser(data.client))
    if (!client || !client.street || !client.zipCode || !client.city)
      throw new APIError(
        'Complétez votre adresse dans votre profil pour être livré',
        400
      )
    zipCode = client.zipCode
  }

  const subtotal = getSubtotal(data.items || [])
  const shippingFee = getShippingFee(shop, delivery, subtotal, zipCode)
  const amountDue = roundAmount(subtotal + shippingFee)

  // Le panier est gardé dans le navigateur : ses prix peuvent dater
  if (
    isClient &&
    typeof displayedAmount === 'number' &&
    roundAmount(displayedAmount) !== amountDue
  )
    throw new APIError(
      'Les prix ont changé depuis votre ajout au panier. Retirez les articles du panier et ajoutez-les à nouveau.',
      409
    )

  return { ...data, delivery, shippingFee, amountDue }
}

const beforeChange: CollectionBeforeChangeHook<Order> = async ({
  data,
  operation,
  originalDoc,
}) => {
  if (operation === 'create')
    return {
      ...data,
      number: await getNextOrderNumber(payload),
      paymentOk: false,
    }

  // Somme due corrigée dans l'admin : la commande peut ne plus être payée, ou le devenir
  if (
    typeof data.amountDue === 'number' &&
    data.amountDue !== originalDoc.amountDue
  ) {
    const { id } = originalDoc
    const remaining = await getRemaining({ id, amountDue: data.amountDue })
    return { ...data, paymentOk: remaining <= 0 }
  }
  return data
}

const afterChange: CollectionAfterChangeHook<Order> = async ({
  doc,
  operation,
}) => {
  // Les mails ne partent qu'à la commande, pas à chaque modification dans l'admin
  if (operation !== 'create') return

  const emailConfig = (await payload.findGlobal({ slug: 'email' })) as Email
  const shop = (await payload.findGlobal({ slug: 'shop' })) as Shop

  const html = getHTML(doc)
  const client = await ensureUser(doc.client)
  const delivery = getDeliveryHTML(doc, shop, client)
  const order: Order = { ...doc, client }
  const paymentOptions = await getPaymentOptions(order)
  const invoice = await getInvoice(order).catch((error) => {
    // La commande est enregistrée : un bulletin en échec ne doit pas la faire échouer
    payload.logger.error(error, `Bulletin de la commande ${doc.number}`)
    return undefined
  })

  // Mail du client
  payload.sendEmail({
    from: 'Dubs-apiculture <info@dubs-apiculture.ch>',
    to: client.email,
    subject: `Votre commande n° ${doc.number}`,
    attachments: invoice ? [invoice] : [],
    html: html
      .replace('__TITLE__', emailConfig.order?.title || 'Votre commande')
      .replace('__MESSAGE__', emailConfig.order?.message || '')
      .replace('__PAYMENT__', getPaymentHTML(order, paymentOptions, !!invoice))
      .replace('__DELIVERY__', delivery)
      .replace('__CONTACT__', getContactHTML(shop)),
  })

  // Notification des admins
  let notify = await Promise.all(
    (emailConfig.order?.notify || []).map(ensureUser)
  )

  // TODO: place domain in env var
  const domain = 'https://dubs-apiculture.ch'
  const orderUrl = `${domain}/admin/collections/order/${doc.id}`

  payload.sendEmail({
    from: 'Dubs-apiculture <info@dubs-apiculture.ch>',
    to: notify.map((user) => user.email).join(';'),
    subject: `Nouvelle commande n° ${doc.number}`,
    html: html
      .replace(
        '__TITLE__',
        `Nouvelle commande de ${client.name} ${client.surname || ''}`
      )
      .replace(
        '__MESSAGE__',
        `👉 <a href="${orderUrl}">Voir la commande</a><br>
        Telephone: <b>${client.phone || ''}</b><br>
        Adresse: <b>${client.street || ''},
        ${client.zipCode || ''}
        ${client.city || ''}</b>`
      )
      .replace('__PAYMENT__', '')
      .replace('__DELIVERY__', delivery)
      .replace('__CONTACT__', ''),
  })
}

export const hooks: CollectionConfig['hooks'] = {
  beforeValidate: [beforeValidate],
  beforeChange: [beforeChange],
  afterChange: [afterChange],
}

async function ensureUser(userOrId: string | User): Promise<User> {
  if (typeof userOrId === 'object') return userOrId
  //@ts-ignore
  return payload.findByID({ collection: 'user', id: userOrId }) as Promise<User>
}
