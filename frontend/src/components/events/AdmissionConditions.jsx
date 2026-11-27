import { Ban, Cake, IdCard, Info, Users } from 'lucide-react'
import { describeAdmissionConditions } from '../../lib/admissionConditions.js'

const ICONS = {
  'adults-only': Ban,
  'minimum-age': Cake,
  accompanied: Users,
  'id-required': IdCard,
  other: Info,
}

/**
 * Buyer-facing admission conditions of an event. Renders nothing when the
 * event has no restrictions. `compact` tightens spacing for the checkout.
 */
export default function AdmissionConditions({ conditions, compact = false, className = '' }) {
  const items = describeAdmissionConditions(conditions)
  if (items.length === 0) return null

  return (
    <section
      aria-label="Condiciones de ingreso"
      className={`rounded-xl border border-naranja/30 bg-naranja/10 ${compact ? 'p-4' : 'p-5'} ${className}`}
    >
      <h2 className={`font-display font-semibold text-text-1 ${compact ? 'text-base' : 'text-xl'}`}>
        Condiciones de ingreso
      </h2>
      <p className="mt-1 text-sm text-text-2">
        Tené en cuenta estas condiciones antes de comprar tus entradas.
      </p>
      <ul className={`${compact ? 'mt-3 space-y-2' : 'mt-4 grid gap-3 sm:grid-cols-2'}`}>
        {items.map((item) => {
          const Icon = ICONS[item.id] ?? Info
          return (
            <li key={item.id} className="flex items-start gap-3 text-sm text-text-1">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/80 text-naranja-dark shadow-sm"
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="pt-1.5 leading-snug">{item.text}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
