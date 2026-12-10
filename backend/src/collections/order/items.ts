import payload from 'payload'
import { APIError } from 'payload/errors'
import type { Order, Product } from 'types'

type Item = Order['items'][number]

/**
 * Reconstruit les articles d'un client à partir des produits de la boutique.
 * Le prix et les options envoyés par le navigateur ne sont jamais repris tels quels.
 */
export function getTrustedItems(items?: Partial<Item>[]): Promise<Item[]> {
  if (!Array.isArray(items) || !items.length)
    throw new APIError('Le panier est vide', 400)
  return Promise.all(items.map(getTrustedItem))
}

async function getTrustedItem(item: Partial<Item>): Promise<Item> {
  const { quantity } = item
  if (!Number.isInteger(quantity) || quantity < 1)
    throw new APIError('La quantité doit être un nombre entier positif', 400)

  const product = await findProduct(item.product)
  if (product?.state !== 'available')
    throw new APIError(
      `${product?.name || 'Un produit du panier'} n'est plus disponible`,
      400
    )

  // Le panier contient une option par variable du produit, dans le même ordre
  const options = (product.variables || []).map((variable, index) => {
    const requested = item.options?.[index]?.id
    const option = variable.options.find(({ id }) => id === requested)
    if (!option || option.available === false)
      throw new APIError(
        `Une option choisie pour ${product.name} n'est plus disponible`,
        400
      )
    return {
      id: option.id,
      name: variable.blockName || 'option',
      value: option.value || '-',
      price: option.price,
    }
  })

  const price = options.reduce((acc, cur) => acc + cur.price, product.price || 0)
  return { product: product.id, quantity, price, options }
}

async function findProduct(
  productOrId?: string | Product
): Promise<Product | undefined> {
  const id = typeof productOrId === 'object' ? productOrId?.id : productOrId
  // Un identifiant qui n'est pas du texte serait interprété comme un filtre
  if (typeof id !== 'string') return undefined
  const { docs } = await payload.find({
    collection: 'product',
    where: { id: { equals: id } },
    depth: 0,
    limit: 1,
  })
  return docs[0] as unknown as Product | undefined
}
