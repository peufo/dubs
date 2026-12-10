<script lang="ts">
  import type { Order, PaymentOptions } from 'types'
  import { formatAmount } from '$lib/utils/formatAmount'

  export let order: Order
  export let options: PaymentOptions
</script>

{#if options.twintUrl || options.invoiceUrl}
  <section class="flex flex-col gap-3 pt-3 border-t">
    <div class="flex text-lg">
      <h4>À payer</h4>
      <b class="ml-auto">{formatAmount(options.remaining)}</b>
    </div>

    {#if options.twintUrl}
      <a
        href={options.twintUrl}
        target="_blank"
        rel="noreferrer"
        class="px-4 py-2 rounded text-lg text-center bg-black text-white hover:ring-1 ring-black"
      >
        Payer avec TWINT
      </a>
    {/if}
    {#if options.invoiceUrl}
      <a
        href={options.invoiceUrl}
        target="_blank"
        class="px-4 py-2 rounded text-lg text-center bg-secondary-light/50 text-secondary-dark hover:ring-1 ring-secondary-dark"
      >
        Bulletin de versement (PDF)
      </a>
    {/if}

    <p class="text-sm text-secondary-dark">
      {#if order.delivery === 'pickup'}
        Vous pouvez aussi payer sur place, lors du retrait.
      {/if}
      Votre paiement apparaîtra ici une fois que nous l'aurons vérifié.
    </p>
  </section>
{/if}
