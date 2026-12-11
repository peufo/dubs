import type { PageLoad } from './$types'
import { useApi } from '$lib/api'
import { isNotAvailable } from '$lib/order'

export const load = (async ({ fetch }) => {
  const api = useApi(fetch)
  const products = await api.get('product', {
    limit: 100,
    sort: '-updatedAt',
    where: {
      state: { not_in: ['draft', 'archived'] },
    },
  })
  // Tri stable : l'ordre par date est conservé au sein de chaque groupe
  products.docs.sort(
    (a, b) => Number(isNotAvailable(a)) - Number(isNotAvailable(b))
  )
  return { products }
}) satisfies PageLoad
