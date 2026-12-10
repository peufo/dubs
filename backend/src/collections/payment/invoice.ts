import PDFDocument from 'pdfkit'
import payload from 'payload'
import { SwissQRBill, Table } from 'swissqrbill/pdf'
import { mm2pt } from 'swissqrbill/utils'
import type { Order, Shop, User } from 'types'
import { getPaymentOptions } from './options'

// Module réservé au serveur : payload.config.ts l'exclut du bundle de l'admin

type Invoice = { filename: string; content: Buffer }

const MARGIN = mm2pt(20)

/** Facture PDF avec QR-facture, si la commande est à payer et qu'un IBAN est configuré */
export async function getInvoice(order: Order): Promise<Invoice | undefined> {
  const { remaining, reference, invoiceUrl } = await getPaymentOptions(order)
  if (!invoiceUrl) return undefined

  const { payment, contact } = (await payload.findGlobal({
    slug: 'shop',
  })) as Shop
  const client = order.client as User
  const clientName = [client.name, client.surname].filter(Boolean).join(' ')

  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    info: { Title: `Facture ${order.number}`, Author: payment.holder },
  })
  const content = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    doc.on('data', (chunk) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  doc.fontSize(10)
  writeLines(doc, MARGIN, mm2pt(20), [
    payment.holder,
    payment.street,
    `${payment.zipCode} ${payment.city}`,
    contact?.phone,
    contact?.email,
  ])
  writeLines(doc, mm2pt(120), mm2pt(45), [
    clientName,
    client.street,
    [client.zipCode, client.city].filter(Boolean).join(' '),
  ])

  doc
    .font('Helvetica-Bold')
    .fontSize(14)
    .text(`Facture n° ${order.number}`, MARGIN, mm2pt(75))
    .font('Helvetica')
    .fontSize(10)
    .text(`Commande du ${formatDate(order.createdAt)}`)
    .moveDown()

  getItemsTable(order, remaining).attachTo(doc)

  new SwissQRBill(
    {
      currency: 'CHF',
      amount: remaining,
      reference,
      message: `Commande ${order.number}`,
      creditor: {
        account: payment.iban,
        name: payment.holder,
        address: payment.street,
        zip: payment.zipCode,
        city: payment.city,
        country: 'CH',
      },
      // Sans adresse complète, le bulletin laisse un cadre à remplir
      debtor:
        client.street && client.zipCode && client.city
          ? {
              name: clientName.slice(0, 70),
              address: client.street,
              zip: client.zipCode,
              city: client.city.slice(0, 35),
              country: 'CH',
            }
          : undefined,
    },
    { language: 'FR' }
  ).attachTo(doc)
  doc.end()

  return {
    filename: `facture-${order.number}.pdf`,
    content: await content,
  }
}

function getItemsTable(order: Order, remaining: number): Table {
  const row = (
    cells: [string, string, string, string],
    style: { header?: boolean; fontName?: string } = {}
  ) => ({
    ...style,
    borderWidth: [0, 0, 0.5, 0] as [number, number, number, number],
    padding: [5, 0] as [number, number],
    columns: cells.map((text, index) => ({
      text,
      width: [undefined, mm2pt(15), mm2pt(28), mm2pt(28)][index],
      align: index ? ('right' as const) : ('left' as const),
    })),
  })
  const bold = { fontName: 'Helvetica-Bold' }
  const alreadyPaid = order.amountDue - remaining

  return new Table({
    width: mm2pt(170),
    fontSize: 10,
    borderColor: '#999999',
    rows: [
      row(['Article', 'Qté', 'Prix', 'Total CHF'], { ...bold, header: true }),
      ...order.items.map(({ product, options, quantity, price }) =>
        row([
          [
            typeof product === 'object' && product ? product.name : 'Article',
            ...(options || []).map(({ name, value }) => `${name} : ${value}`),
          ].join('\n'),
          `${quantity}`,
          price.toFixed(2),
          (price * quantity).toFixed(2),
        ])
      ),
      ...(order.delivery === 'shipping'
        ? [
            row([
              'Frais de livraison',
              '',
              '',
              (order.shippingFee || 0).toFixed(2),
            ]),
          ]
        : []),
      ...(alreadyPaid
        ? [row(['Déjà payé', '', '', (-alreadyPaid).toFixed(2)])]
        : []),
      row(['À payer', '', '', remaining.toFixed(2)], bold),
    ],
  })
}

function writeLines(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  lines: (string | null | undefined)[]
) {
  doc.text(lines.filter(Boolean).join('\n'), x, y)
}

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('fr-CH', {
    dateStyle: 'long',
    timeZone: 'Europe/Zurich',
  }).format(new Date(date))
