import path from 'path'
import PDFDocument from 'pdfkit'
import payload from 'payload'
import { SwissQRBill, Table } from 'swissqrbill/pdf'
import type { PDFRow } from 'swissqrbill/pdf'
import { mm2pt } from 'swissqrbill/utils'
import type { Order, Shop, User } from 'types'
import { getPaymentOptions } from './options'

// Module réservé au serveur : payload.config.ts l'exclut du bundle de l'admin

type Invoice = { filename: string; content: Buffer }

const COMPANY = 'Dubs Apiculture'
// Copié à côté du fichier compilé par le script build:assets
const LOGO = path.resolve(__dirname, 'logo.png')

const MARGIN = mm2pt(20)
const WIDTH = mm2pt(170)
/** Colonne de droite de l'en-tête, qui contient le titre et les références */
const RIGHT_COLUMN = mm2pt(130)
const BILL_HEIGHT = mm2pt(105)

const FONT_SIZE = 9
const LINE_GAP = 3
const GOLD = '#EDBC21'
const HONEY = '#FFD966'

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

  doc.image(LOGO, MARGIN, mm2pt(9), { height: mm2pt(25) })
  doc
    .font('Helvetica-BoldOblique')
    .fontSize(18)
    .fillColor(GOLD)
    .text('FACTURE', RIGHT_COLUMN, mm2pt(31))
    .fillColor('black')

  writeBlock(doc, mm2pt(40), COMPANY, [
    payment.holder,
    payment.street,
    `${payment.zipCode} ${payment.city}`,
    [contact?.phone, contact?.email].filter(Boolean).join(' | '),
  ])
  writeReferences(doc, mm2pt(40), [
    ['FACTURE N° :', `${order.number}`],
    ['COMMANDE DU :', formatDate(order.createdAt)],
  ])
  writeBlock(doc, mm2pt(69), 'ADRESSE DE FACTURATION :', [
    clientName,
    client.street,
    [client.zipCode, client.city].filter(Boolean).join(' '),
  ])

  getItemsTable(order, remaining).attachTo(doc, MARGIN, mm2pt(92))
  writeThanks(doc, [COMPANY, contact?.email, contact?.phone])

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
  const alreadyPaid = order.amountDue - remaining
  return new Table({
    width: WIDTH,
    fontSize: FONT_SIZE,
    verticalAlign: 'center',
    rows: [
      {
        ...getRow(['Description', 'Quantité', 'Prix unitaire', 'Total']),
        header: true,
        fontName: 'Helvetica-Bold',
        backgroundColor: HONEY,
        borderWidth: [0, 0, 0, 0],
        padding: [8, 6],
      },
      ...order.items.flatMap(getItemRows),
      ...(order.delivery === 'shipping'
        ? [
            getRow([
              'Frais de livraison',
              '',
              '',
              formatAmount(order.shippingFee || 0),
            ]),
          ]
        : []),
      ...(alreadyPaid
        ? [getSummaryRow('Déjà payé', formatAmount(-alreadyPaid), 0.5)]
        : []),
      {
        ...getSummaryRow('À payer', formatAmount(remaining), 2),
        fontName: 'Helvetica-Bold',
      },
    ],
  })
}

/** Ligne de l'article, suivie de ses options en plus petit */
function getItemRows({
  product,
  options,
  quantity,
  price,
}: Order['items'][number]): PDFRow[] {
  const item = getRow([
    typeof product === 'object' && product ? product.name : 'Article',
    `${quantity}`,
    formatAmount(price),
    formatAmount(price * quantity),
  ])
  item.columns[0].fontName = 'Helvetica-Bold'
  if (!options?.length) return [item]

  const details = options.map(({ name, value }) => `${name} : ${value}`)
  return [
    { ...item, borderWidth: [0, 0, 0, 0], padding: [6, 6, 1, 6] },
    {
      ...getRow([details.join('\n'), '', '', '']),
      fontSize: FONT_SIZE - 1,
      textColor: '#555555',
      padding: [0, 6, 6, 6],
    },
  ]
}

function getRow(cells: [string, string, string, string]): PDFRow {
  const widths = [undefined, mm2pt(22), mm2pt(32), mm2pt(32)]
  return {
    borderWidth: [0, 0, 0.5, 0],
    padding: [6, 6],
    columns: cells.map((text, index) => ({
      text,
      width: widths[index],
      align: index ? 'right' : 'left',
    })),
  }
}

/** Ligne de récapitulatif, soulignée seulement sous les deux dernières colonnes */
function getSummaryRow(
  label: string,
  amount: string,
  borderWidth: number
): PDFRow {
  const row = getRow(['', '', label, amount])
  row.borderWidth = [0, 0, 0, 0]
  for (const column of row.columns.slice(2))
    column.borderWidth = [0, 0, borderWidth, 0]
  return row
}

function writeBlock(
  doc: PDFKit.PDFDocument,
  y: number,
  title: string,
  lines: (string | null | undefined)[]
) {
  doc
    .fontSize(FONT_SIZE)
    .font('Helvetica-Bold')
    .text(title, MARGIN, y, { lineGap: LINE_GAP })
    .font('Helvetica')
    .text(lines.filter(Boolean).join('\n'), {
      width: RIGHT_COLUMN - MARGIN,
      lineGap: LINE_GAP,
    })
}

function writeReferences(
  doc: PDFKit.PDFDocument,
  y: number,
  references: [label: string, value: string][]
) {
  doc.fontSize(FONT_SIZE)
  references.forEach(([label, value], index) => {
    const lineY = y + index * (doc.currentLineHeight(true) + LINE_GAP)
    doc
      .font('Helvetica-Bold')
      .text(label, RIGHT_COLUMN, lineY)
      .font('Helvetica')
      .text(value, RIGHT_COLUMN + mm2pt(30), lineY)
  })
}

/** Remerciements juste au-dessus du bulletin, ou en bas de page s'il passe à la suivante */
function writeThanks(
  doc: PDFKit.PDFDocument,
  contacts: (string | null | undefined)[]
) {
  const height = mm2pt(15)
  const billTop = doc.page.height - BILL_HEIGHT
  const bottom = doc.y + height <= billTop ? billTop : doc.page.height
  // Sinon pdfkit changerait de page pour écrire dans la marge
  doc.page.margins.bottom = 0
  doc
    .fontSize(FONT_SIZE)
    .font('Helvetica-Bold')
    .text('Merci pour votre confiance.', MARGIN, bottom - height, {
      width: WIDTH,
      align: 'center',
      lineGap: LINE_GAP,
    })
    .font('Helvetica')
    .text(contacts.filter(Boolean).join(' – '), {
      width: WIDTH,
      align: 'center',
    })
}

const formatAmount = (amount: number) => `${amount.toFixed(2)} CHF`

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('fr-CH', {
    dateStyle: 'long',
    timeZone: 'Europe/Zurich',
  }).format(new Date(date))
