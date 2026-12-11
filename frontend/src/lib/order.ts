import type { Product, Order } from 'types'

type Variable = NonNullable<Product['variables']>[number]
type Option = Variable['options'][number]

const isAvailable = (option?: Option) => !!option && option.available !== false

/**
 * Option sélectionnée d'une variable : celle demandée si elle est disponible,
 * sinon l'option par défaut si elle est disponible, sinon la première disponible.
 */
export function getSelectedOption(
  variable: Variable,
  optionId?: string | null
): Option | undefined {
  const { options, defaultOption } = variable
  const requested = optionId && options.find(({ id }) => id === optionId)
  if (requested && isAvailable(requested)) return requested
  if (isAvailable(options[defaultOption])) return options[defaultOption]
  return options.find(isAvailable)
}

/**
 * Indique si un produit est non disponible : par son état, ou parce qu'une de
 * ses variables n'a plus aucune option disponible.
 */
export function isNotAvailable({ state, variables }: Product): boolean {
  if (state === 'notAvailable') return true
  return (
    state === 'available' &&
    (variables || []).some(({ options }) => !options.some(isAvailable))
  )
}

/**
 * Prix des options disponibles d'une variable. Si aucune n'est disponible,
 * elles sont toutes prises en compte, à titre indicatif.
 */
function getOptionPrices({ options }: Variable): number[] {
  const available = options.filter(isAvailable)
  return (available.length ? available : options).map(({ price }) => price)
}

/**
 * Prix minimum pour acquérir un produit : le prix de base plus, pour chaque
 * variable, l'option la moins chère.
 */
export function getMinPrice(product: Product): number {
  return (product.variables || [])
    .map(getOptionPrices)
    .filter((prices) => prices.length)
    .reduce((acc, prices) => acc + Math.min(...prices), product.price || 0)
}

/**
 * Indique si le prix d'un produit dépend des options choisies.
 */
export function hasVariablePrice(product: Product): boolean {
  return (product.variables || [])
    .map(getOptionPrices)
    .some((prices) => new Set(prices).size > 1)
}

/**
 * return order item option value from optionId
 */
export function getOrderItemOptions(
  product: Product,
  optionsId: string[]
): Order['items'][number]['options'] {
  if (!product.variables) return []

  const optionsValue = product.variables.map(
    (variable, index) => {
      const blockName = variable.blockName || 'option'
      const option = getSelectedOption(variable, optionsId[index])
      return {
        id: option?.id || '',
        name: blockName,
        value: option?.value || '-',
        price: option?.price || 0,
      }
    },
    0
  )

  return optionsValue
}
