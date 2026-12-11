import { GlobalConfig, TextField } from 'payload/types'
import { isIBANValid, isQRIBAN } from 'swissqrbill/utils'
import { isRoleField } from '../collections/user/access'

type Validate = TextField['validate']

const validateTwintLink: Validate = (value) =>
  !value ||
  /^https:\/\/go\.twint\.ch\/[^\s?]+\?tw=[^\s&]+$/.test(value) ||
  'Collez le lien tel qu’il est copié depuis le portail Twint (https://go.twint.ch/…)'

const validateIBAN: Validate = (value) => {
  if (!value) return true
  if (!/^(CH|LI)/.test(value) || !isIBANValid(value))
    return 'Cet IBAN suisse n’est pas valide'
  // Un QR-IBAN impose un autre type de référence, propre à chaque banque
  if (isQRIBAN(value)) return 'Indiquez l’IBAN normal du compte, pas le QR-IBAN'
  return true
}

const validateZipCodes: Validate = (value) =>
  (value || '')
    .split(',')
    .filter((part) => part.trim())
    .every((part) => {
      const [, from, to = from] = part.match(/^\s*(\d{4})(?:\s*-\s*(\d{4}))?\s*$/) || []
      return !!from && from <= to
    }) ||
  'Indiquez des codes postaux ou des plages, séparés par des virgules (ex. 2900-2954, 2882)'

const requiredWithIBAN: Validate = (value, { siblingData }) =>
  !!value?.trim() ||
  !(siblingData as { iban?: string }).iban ||
  'Nécessaire pour le bulletin de versement'

export const Shop: GlobalConfig = {
  slug: 'shop',
  label: 'Boutique',
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'contact',
      type: 'group',
      label: 'Contact',
      admin: {
        description:
          'Affiché dans le mail de confirmation et sur la page des mentions légales',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'name', label: 'Nom et prénom', type: 'text' },
            { name: 'phone', label: 'Téléphone', type: 'text' },
            { name: 'email', label: 'Email', type: 'email' },
          ],
        },
        {
          name: 'address',
          label: 'Adresse postale',
          type: 'textarea',
          admin: {
            description: 'Obligatoire pour une boutique en ligne (mentions légales)',
          },
        },
      ],
    },
    {
      name: 'pickup',
      type: 'group',
      label: 'Retrait sur place',
      fields: [
        {
          name: 'enabled',
          label: 'Proposer le retrait sur place',
          type: 'checkbox',
          defaultValue: true,
        },
        {
          name: 'details',
          label: 'Informations de retrait',
          type: 'textarea',
          admin: {
            description: 'Adresse, horaires… Affiché dans le mail de confirmation',
          },
        },
      ],
    },
    {
      name: 'shipping',
      type: 'group',
      label: 'Livraison',
      fields: [
        {
          name: 'enabled',
          label: 'Proposer la livraison',
          type: 'checkbox',
          defaultValue: false,
        },
        {
          type: 'row',
          fields: [
            {
              name: 'fee',
              label: 'Frais de livraison (CHF)',
              type: 'number',
              min: 0,
              defaultValue: 0,
            },
            {
              name: 'freeFrom',
              label: 'Livraison offerte dès (CHF)',
              type: 'number',
              min: 0,
              admin: {
                description: 'Laisser vide pour ne jamais offrir la livraison',
              },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'freeZipCodes',
              label: 'Codes postaux livrés gratuitement',
              type: 'text',
              validate: validateZipCodes,
              admin: {
                description:
                  'Codes ou plages, séparés par des virgules. Pour l’Ajoie : 2900-2954',
              },
            },
            {
              name: 'freeZone',
              label: 'Nom de cette zone',
              type: 'text',
              maxLength: 50,
              admin: {
                placeholder: 'en Ajoie',
                description:
                  'Affiché dans le panier à la suite de « Livraison offerte »',
              },
            },
          ],
        },
        {
          name: 'details',
          label: 'Informations de livraison',
          type: 'textarea',
          admin: {
            description: 'Délai, mode d’envoi… Affiché dans le mail de confirmation',
          },
        },
      ],
    },
    {
      name: 'payment',
      type: 'group',
      label: 'Paiement',
      // La config de la boutique est publique, mais pas ces champs : les clients
      // reçoivent le lien et le bulletin de leur commande (collections/payment/options.ts)
      access: { read: isRoleField('editor') },
      admin: {
        description:
          'Un moyen de paiement est proposé aux clients dès qu’il est renseigné',
      },
      fields: [
        {
          name: 'twintLink',
          label: 'Lien de paiement Twint',
          type: 'text',
          validate: validateTwintLink,
          admin: {
            description:
              'À créer sur portal.twint.ch, avec les champs « Montant » et « Motif de paiement » activés',
          },
        },
        {
          name: 'iban',
          label: 'IBAN du bulletin de versement',
          type: 'text',
          hooks: {
            beforeValidate: [
              ({ value }) =>
                typeof value === 'string'
                  ? value.replace(/\s/g, '').toUpperCase()
                  : value,
            ],
          },
          validate: validateIBAN,
        },
        {
          name: 'holder',
          label: 'Titulaire du compte',
          type: 'text',
          maxLength: 70,
          validate: requiredWithIBAN,
        },
        {
          name: 'street',
          label: 'Rue et numéro',
          type: 'text',
          maxLength: 70,
          validate: requiredWithIBAN,
        },
        {
          type: 'row',
          fields: [
            {
              name: 'zipCode',
              label: 'Code postal',
              type: 'text',
              maxLength: 4,
              validate: requiredWithIBAN,
            },
            {
              name: 'city',
              label: 'Ville',
              type: 'text',
              maxLength: 35,
              validate: requiredWithIBAN,
            },
          ],
        },
      ],
    },
  ],
}
