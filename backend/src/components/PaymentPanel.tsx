import React, { useCallback, useEffect, useState } from 'react'
import { Button } from 'payload/components/elements'
import { useField } from 'payload/components/forms'
import { useDocumentInfo } from 'payload/components/utilities'
import type { Payment, PaymentOptions } from 'types'

const methods: Record<Payment['method'], string> = {
  twint: 'Twint',
  invoice: 'Bulletin de versement',
  cash: 'Espèces',
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/${path}`, { credentials: 'include', ...init })
  const json = await res.json()
  if (!res.ok) throw new Error(json.errors?.[0]?.message || 'Erreur')
  return json
}

/** Dans une commande : paiements reçus et saisie d'un nouveau paiement */
export const PaymentPanel: React.FC = () => {
  const { id } = useDocumentInfo()
  const { setValue: setPaymentOk } = useField<boolean>({ path: 'paymentOk' })
  const [payments, setPayments] = useState<Payment[]>([])
  const [options, setOptions] = useState<PaymentOptions>()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<Payment['method']>('twint')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [{ docs }, newOptions] = await Promise.all([
      request<{ docs: Payment[] }>(
        `payment?where[order][equals]=${id}&sort=paidAt&depth=0&limit=100`
      ),
      request<PaymentOptions>(`order/${id}/payment`),
    ])
    setPayments(docs)
    setOptions(newOptions)
    setAmount(newOptions.remaining ? newOptions.remaining.toFixed(2) : '')
    return newOptions
  }, [id])

  useEffect(() => {
    if (id) load().catch((err: Error) => setError(err.message))
  }, [id, load])

  async function handleAdd() {
    if (isLoading) return
    setIsLoading(true)
    setError('')
    try {
      await request('payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: id, amount: Number(amount), method }),
      })
      await load()
      const order = await request<{ paymentOk?: boolean }>(
        `order/${id}?depth=0`
      )
      // Sans marquer le formulaire comme modifié : la commande est déjà à jour
      setPaymentOk(!!order.paymentOk, true)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setIsLoading(false)
    }
  }

  if (!id) return null

  return (
    <div className="field-type">
      <h4 style={{ marginBottom: '0.5em' }}>Paiements reçus</h4>

      {payments.length ? (
        <ul style={{ paddingLeft: '1.25em' }}>
          {payments.map((payment) => (
            <li key={payment.id}>
              <a href={`/admin/collections/payment/${payment.id}`}>
                {payment.amount.toFixed(2)} CHF – {methods[payment.method]} –{' '}
                {new Date(payment.paidAt).toLocaleDateString('fr-CH')}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucun paiement enregistré</p>
      )}

      {!!options?.remaining && (
        <>
          <p>
            Reste à payer : <b>{options.remaining.toFixed(2)} CHF</b>
            <br />
            Référence sur le relevé bancaire : <b>{options.reference}</b>
          </p>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '0.75em',
            }}
          >
            <label>
              Montant reçu{' '}
              <input
                type="number"
                step="0.05"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                style={{ width: '7em', padding: '0.4em' }}
              />
            </label>
            <label>
              Moyen{' '}
              <select
                value={method}
                onChange={(event) =>
                  setMethod(event.target.value as Payment['method'])
                }
                style={{ padding: '0.4em' }}
              >
                {Object.entries(methods).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Button
              buttonStyle="secondary"
              size="small"
              disabled={isLoading || !Number(amount)}
              onClick={handleAdd}
            >
              Enregistrer le paiement
            </Button>
          </div>
        </>
      )}
      {error && <p style={{ color: 'var(--theme-error-500)' }}>{error}</p>}
    </div>
  )
}
