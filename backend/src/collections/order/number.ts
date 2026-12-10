import type { MongooseAdapter } from '@payloadcms/db-mongodb'
import type { Payload } from 'payload'
import type { PayloadRequest } from 'payload/types'

/** Le premier numéro attribué est le suivant */
const START = 1000

type Counter = { _id: string; value: number }

const getCounters = (payload: Payload) =>
  (payload.db as unknown as MongooseAdapter).connection.collection<Counter>(
    'counters'
  )

/** Numéro suivant. L'incrément est atomique : deux commandes n'ont jamais le même. */
export async function getNextOrderNumber(payload: Payload): Promise<number> {
  const result = await getCounters(payload).findOneAndUpdate(
    { _id: 'order' },
    { $inc: { value: 1 } },
    { returnDocument: 'after' }
  )
  return result.value.value
}

/** Au démarrage : crée le compteur et numérote les commandes qui ne le sont pas encore */
export async function initOrderNumbers(payload: Payload): Promise<void> {
  await getCounters(payload).updateOne(
    { _id: 'order' },
    { $setOnInsert: { value: START } },
    { upsert: true }
  )
  const { docs } = await payload.find({
    collection: 'order',
    where: { number: { exists: false } },
    sort: 'createdAt',
    depth: 0,
    pagination: false,
  })
  for (const { id } of docs) {
    const number = await getNextOrderNumber(payload)
    await payload.db.updateOne({
      collection: 'order',
      id,
      data: { number },
      req: {} as PayloadRequest,
    })
  }
  if (docs.length) payload.logger.info(`${docs.length} commande(s) numérotée(s)`)
}
