<script lang="ts">
  import { mdiCheck } from '@mdi/js'

  import { page } from '$app/stores'
  import type { Order, PaymentOptions } from 'types'
  import Card from '$lib/material/Card.svelte'
  import OrderState from '$lib/OrderState.svelte'
  import { formatAmount } from '$lib/utils/formatAmount'
  import Icon from '$lib/material/Icon.svelte'
  import OrderItem from '$lib/OrderItem.svelte'
  import OrderPayment from '$lib/OrderPayment.svelte'

  export let orders: Order[]
  export let paymentOptions: Record<string, PaymentOptions> = {}

  // /profile?order=… (après une commande) ouvre directement la commande à payer
  const openOrder = $page.url.searchParams.get('order')

  // Locale et fuseau fixés : le rendu serveur (conteneur en en-US / UTC)
  // doit donner la même date que le navigateur
  const formatDate = new Intl.DateTimeFormat('fr', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Zurich',
  }).format
</script>

<Card title="Mes commandes" active>
  <div class="flex flex-col gap-2">
    {#each orders as order (order.id)}
      <Card
        class="border rounded px-4 py-2"
        active={order.id === openOrder}
      >
        <div slot="header" class="grow flex gap-2 items-start">
          <div>
            <h3 class="text-lg">
              Commande n° {order.number}
            </h3>
            <span class="block text-sm">
              {order.items.length} article{order.items.length > 1 ? 's' : ''}
            </span>
            <span>{formatDate(new Date(order.createdAt))}</span>
            <span class="block text-sm">
              {order.delivery === 'shipping' ? 'Livraison' : 'Retrait sur place'}
              {#if order.delivery === 'shipping'}
                ({order.shippingFee ? formatAmount(order.shippingFee) : 'offerte'})
              {/if}
            </span>
          </div>
          <div class="ml-auto">
            <div class="flex">
              <OrderState state={order.stateOrder} class="ml-auto" />
            </div>
            <span
              class="flex gap-2"
              title={order.paymentOk ? 'Paiement enregistré' : 'Paiement dû'}
            >
              {#if order.paymentOk}
                <Icon path={mdiCheck} size={20} />
              {/if}
              {formatAmount(order.amountDue)}
            </span>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          {#each order.items as item}
            <OrderItem {item} large />
          {/each}
          {#if paymentOptions[order.id]}
            <OrderPayment {order} options={paymentOptions[order.id]} />
          {/if}
        </div>
      </Card>
    {:else}
      <span>Vous n'avez encore effectué aucune commande</span>
    {/each}
  </div>
</Card>
