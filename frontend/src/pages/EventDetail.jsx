import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Ticket } from 'lucide-react'
import { useEvent } from '../hooks/useEvent.js'
import { useCheckoutConfig } from '../hooks/useCheckoutConfig.js'
import { calculateServiceFee } from '../lib/serviceFee.js'
import { formatEventDate, formatCurrency } from '../lib/format.js'
import GlassCard from '../components/ui/GlassCard.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import Button from '../components/Button.jsx'
import TicketTypeTicket from '../components/events/TicketTypeTicket.jsx'
import AdmissionConditions from '../components/events/AdmissionConditions.jsx'

// Edge-fade masks for the mobile ticket carousel (full literals so the
// Tailwind v4 scanner picks them up). Disabled on sm+ where the grid
// doesn't scroll.
const FADE_MASK = {
  none: '',
  right: '[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)]',
  left: '[mask-image:linear-gradient(to_right,transparent,black_2.5rem)]',
  both: '[mask-image:linear-gradient(to_right,transparent,black_2.5rem,black_calc(100%-2.5rem),transparent)]',
}

// ─── Loading skeleton ────────────────────────────────────────────────────

function DetailSkeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Hero skeleton */}
      <div className="relative w-full aspect-video overflow-hidden rounded-xl">
        <Skeleton width="100%" height="100%" variant="rectangular" />
      </div>

      {/* Ticket type skeletons */}
      <div className="grid grid-cols-[repeat(auto-fit,10.625rem)] justify-start gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <GlassCard key={i} className="rounded-none border-gris-oscuro/25 bg-[#f7f0fa] p-0 mx-auto w-full max-w-[170px]">
            <div className="space-y-3 p-4 text-center">
              <Skeleton width="50%" height="12px" variant="text" />
              <Skeleton width="70%" height="20px" variant="text" />
              <Skeleton width="40%" height="28px" variant="text" />
            </div>
            <div className="space-y-2 px-4 pb-4 text-center">
              <Skeleton width="60%" height="14px" variant="text" />
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  )
}

// Purchases hold a single ticket type ("sector" in buyer-facing copy).
const OTHER_TYPE_NOTICE = {
  title: '¿Querés comprar entradas para otro sector?',
  body: 'Para adquirir entradas de un sector diferente, finalizá esta compra y luego volvé a ingresar a TicketStart para seleccionar el otro sector.',
}

// ─── Page ─────────────────────────────────────────────────────────────────

export default function EventDetail() {
  const { id } = useParams()
  const navigate = useNavigate()

  const { data: event, isLoading, isError, error, refetch } = useEvent(id)
  // Service fee percentage comes from the backend (the authority on what
  // Mercado Pago charges). Reserving waits for it so the buyer always sees
  // the real total before committing.
  const { data: checkoutConfig } = useCheckoutConfig()
  const serviceFeePercentage = checkoutConfig?.serviceFeePercentage
  const isFeeReady = typeof serviceFeePercentage === 'number'

  const [selectedTicketTypeId, setSelectedTicketTypeId] = useState(null)
  const [quantities, setQuantities] = useState({})
  const [showOtherTypeNotice, setShowOtherTypeNotice] = useState(false)

  // ─── Mobile carousel affordance ─────────────────────────────────────
  // The snap carousel fits two full cards per view, so nothing hints that
  // more ticket types exist. Edge fade + page dots make the horizontal
  // scroll discoverable. Desktop keeps the grid.
  const trackRef = useRef(null)
  const [activePage, setActivePage] = useState(0)
  const [fade, setFade] = useState('none')
  const ticketCount = event?.ticketTypes?.length ?? 0
  const pageCount = Math.ceil(ticketCount / 2)

  useEffect(() => {
    const track = trackRef.current
    if (!track || ticketCount <= 2) {
      setFade('none')
      return
    }

    const updateFade = () => {
      const left = track.scrollLeft > 4
      const right = track.scrollLeft + track.clientWidth < track.scrollWidth - 4
      setFade(left && right ? 'both' : right ? 'right' : left ? 'left' : 'none')
    }
    updateFade()

    track.addEventListener('scroll', updateFade, { passive: true })
    window.addEventListener('resize', updateFade)

    // Dots follow the most visible card pair. Guarded: jsdom (tests) has no
    // IntersectionObserver, and the dots simply stay on the first page there.
    let observer
    if (typeof IntersectionObserver !== 'undefined') {
      const cards = track.querySelectorAll('[data-ticket-page]')
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setActivePage(Math.floor(Number(entry.target.dataset.index) / 2))
            }
          })
        },
        { root: track, threshold: 0.6 }
      )
      cards.forEach((card) => observer.observe(card))
    }

    return () => {
      track.removeEventListener('scroll', updateFade)
      window.removeEventListener('resize', updateFade)
      observer?.disconnect()
    }
  }, [ticketCount])

  const errorMessage = isError
    ? error?.response?.status === 404
      ? 'El evento no existe o no está disponible'
      : error?.response?.data?.error?.message ||
        error?.response?.data?.message ||
        'Ocurrió un error al cargar el evento'
    : ''

  const handleSelectTicketType = (ticketTypeId) => {
    // Single ticket type per purchase. Clicking the already chosen ticket keeps
    // its quantity. While a purchase is in progress (a type with quantity > 0),
    // choosing a different type does NOT replace it: a notice explains how to
    // buy the other type, and the current selection stays untouched. The buyer
    // can still switch by first decrementing the current type down to 0.
    if (selectedTicketTypeId === ticketTypeId) return
    if (selectedTicketTypeId && (quantities[selectedTicketTypeId] || 0) > 0) {
      setShowOtherTypeNotice(true)
      return
    }
    setShowOtherTypeNotice(false)
    setSelectedTicketTypeId(ticketTypeId)
    setQuantities({ [ticketTypeId]: 1 })
  }

  const updateQuantity = (ticketTypeId, nextQuantity) => {
    if (nextQuantity <= 0) {
      // Dropping to 0 cancels that ticket's selection, so another type can be
      // chosen freely and the notice no longer applies.
      setQuantities((prev) => ({ ...prev, [ticketTypeId]: 0 }))
      if (selectedTicketTypeId === ticketTypeId) {
        setSelectedTicketTypeId(null)
        setShowOtherTypeNotice(false)
      }
      return
    }
    setQuantities((prev) => ({ ...prev, [ticketTypeId]: nextQuantity }))
  }

  const selectedTicketType = event?.ticketTypes?.find(
    (ticketType) => ticketType.id === selectedTicketTypeId
  )
  const selectedQuantity = selectedTicketTypeId ? quantities[selectedTicketTypeId] || 0 : 0

  const totalTickets = selectedQuantity
  const subtotal = selectedTicketType ? selectedQuantity * (selectedTicketType.price || 0) : 0
  const serviceFee = isFeeReady ? calculateServiceFee(subtotal, serviceFeePercentage) : null
  const totalPrice = subtotal + (serviceFee ?? 0)
  const feeLabel = isFeeReady
    ? `Cargo por servicio (${serviceFeePercentage.toLocaleString('es-AR')}%)`
    : 'Cargo por servicio'

  const handleReserve = () => {
    if (!selectedTicketType || selectedQuantity === 0 || !isFeeReady) return

    navigate('/checkout', {
      state: {
        eventId: event.id,
        eventName: event.name,
        eventDate: event.date,
        eventLocation: event.location,
        eventImageUrl: event.imageUrl,
        admissionConditions: event.admissionConditions,
        selection: {
          ticketTypeId: selectedTicketType.id,
          name: selectedTicketType.name,
          price: selectedTicketType.price,
          quantity: selectedQuantity,
        },
        totalTickets,
        subtotal,
        serviceFeePercentage,
        serviceFee,
        totalPrice,
      },
    })
  }

  // ─── Loading state ──────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <p className="px-4 py-8 text-text-2">Cargando evento…</p>
        <DetailSkeleton />
      </div>
    )
  }

  // ─── Error state ────────────────────────────────────────────────────────

  if (isError) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <Link to="/events" className="inline-block text-text-2 hover:text-text-1 mb-6 transition-colors">
          ← Volver al catálogo
        </Link>
        <GlassCard className="py-12">
          <p className="text-text-1 mb-4">{errorMessage}</p>
          <Button variant="accent" onClick={() => refetch()}>
            Reintentar
          </Button>
        </GlassCard>
      </div>
    )
  }

  // ─── Event not found ────────────────────────────────────────────────────

  if (!event) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <Link to="/events" className="inline-block text-text-2 hover:text-text-1 mb-6 transition-colors">
          ← Volver al catálogo
        </Link>
        <p className="text-text-1 text-lg">El evento no esta disponible.</p>
      </div>
    )
  }

  // ─── Event loaded ───────────────────────────────────────────────────────

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6">
      {/* Back link */}
      <Link
        to="/events"
        className="inline-flex items-center gap-1 text-text-2 hover:text-text-1 px-4 pt-6 transition-colors"
      >
        ← Volver al catálogo
      </Link>

      {/* Hero section — banner image stays clean (no overlay): event data
          lives below so information inside the artwork is never hidden.
          Fixed 16:9 aspect (no h-72/h-96): matches the standard 16:9 photo
          so it isn't cropped, and the aspect-video wrapper keeps CLS in
          check while the image loads. */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
        className="w-full mt-4 mb-10"
      >
        <div className="relative w-full aspect-video overflow-hidden rounded-xl">
          {event.imageUrl ? (
            <img
              src={event.imageUrl}
              alt={event.name}
              width="1920"
              height="1080"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-surface-elevated flex items-center justify-center">
              <span className="text-text-muted">Sin imagen</span>
            </div>
          )}
        </div>

        {/* Event heading + data, aligned with the page sections below */}
        <div className="mt-6 px-4">
          <h1 className="text-3xl md:text-4xl font-display font-bold text-text-1 mb-2">
            {event.name}
          </h1>
          <div className="flex flex-wrap gap-4 text-text-2 text-sm md:text-base">
            <span>{formatEventDate(event.date)}</span>
            <span className="hidden sm:inline">·</span>
            <span>{event.location}</span>
          </div>
        </div>
      </motion.div>

      {/* Decorative-only banner (EHE-010): the backend is the enforcement
          authority — this simply informs the visitor that the event has
          started/ended. No effect on reservation flow. */}
      {new Date(event.date) < new Date() && (
        <div
          role="status"
          className="mx-4 mb-6 px-4 py-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-text-2 text-sm"
        >
          Este evento ya finalizó y sus entradas ya no están a la venta.
        </div>
      )}

      {/* Description */}
      <section className="px-4 mb-10">
        <h2 className="text-xl font-display font-semibold text-text-1 mb-3">
          Descripción
        </h2>
        <p className="text-text-2 leading-relaxed">
          {event.description || 'Sin descripción'}
        </p>
      </section>

      {/* Admission conditions: visible before choosing tickets (renders
          nothing when the event has no restrictions). */}
      <div className="px-4">
        <AdmissionConditions conditions={event.admissionConditions} className="mb-10" />
      </div>

      {/* Tickets section */}
      <section className="px-4 pb-12">
        <h2 className="text-xl font-display font-semibold text-text-1 mb-4">
          Entradas
        </h2>

        {!event.ticketTypes || event.ticketTypes.length === 0 ? (
          <GlassCard className="text-center py-8">
            <p className="text-text-2">No hay entradas disponibles para este evento.</p>
          </GlassCard>
        ) : (
          <>
            {/* Mobile: horizontal snap carousel (two cards per view, swipe for
                the rest) so the list never becomes a tall vertical stack. The
                -mx-4/px-4 pair lets the strip bleed to the screen edge while
                keeping the first card aligned with the page content; the scroll
                region is focusable so keyboard users can reach it. Desktop
                (sm+) keeps the fixed-width grid. */}
            <div
              ref={trackRef}
              role="group"
              aria-label="Tipos de entrada"
              tabIndex={0}
              className={`-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scroll-px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-1 focus-visible:ring-offset-2 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fit,10.625rem)] sm:justify-start sm:overflow-visible sm:px-0 sm:pb-0 ${FADE_MASK[fade]} sm:[mask-image:none]`}
            >
              {event.ticketTypes.map((ticketType, index) => (
                <div
                  key={ticketType.id}
                  data-ticket-page
                  data-index={index}
                  className="w-[calc(50%-0.375rem)] shrink-0 snap-start sm:w-auto"
                >
                  <TicketTypeTicket
                    ticketType={ticketType}
                    isSelected={selectedTicketTypeId === ticketType.id}
                    quantity={quantities[ticketType.id] || 0}
                    onSelect={handleSelectTicketType}
                    onChange={(nextQuantity) => updateQuantity(ticketType.id, nextQuantity)}
                  />
                </div>
              ))}
            </div>

            {/* Page dots (mobile only, only when scrolling exists): explicit
                affordance that more ticket types are a swipe away. Decorative;
                the live region announces the page to assistive tech. */}
            {pageCount > 1 && (
              <div className="mt-3 sm:hidden">
                <span className="sr-only" aria-live="polite">
                  Mostrando página {activePage + 1} de {pageCount} de tipos de entrada
                </span>
                <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
                  {Array.from({ length: pageCount }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${i === activePage ? 'w-5 bg-purpura-dark' : 'w-1.5 bg-gris-oscuro/25'}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Shown when the buyer tries to pick a second ticket type while a
                purchase is in progress; the current selection is kept. */}
            {showOtherTypeNotice && (
              <div
                role="alert"
                className="mt-6 flex flex-col gap-3 rounded-xl border border-purpura-dark/25 bg-purpura/10 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="text-sm text-text-1">
                  <p className="font-semibold">{OTHER_TYPE_NOTICE.title}</p>
                  <p className="mt-1 text-text-2">{OTHER_TYPE_NOTICE.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOtherTypeNotice(false)}
                  className="self-start whitespace-nowrap rounded-full border border-purpura-dark/30 bg-white/70 px-4 py-1.5 text-sm font-semibold text-purpura-dark transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-1 focus-visible:ring-offset-2"
                >
                  Entendido
                </button>
              </div>
            )}

            {/* Reservation summary — always visible, button disabled when no selection.
            Single ticket type per purchase: the summary reflects exactly the one
            active selection (backend reservation is single-type). No card: a
            horizontal divider separates the ticket grid from the detail below.
            The CTA is a local button (not the shared Button) so its hover stays
            subtle — no lift/translate — and its size stays contained. */}
            <section aria-label="Resumen de compra" className="mt-10">
              <div aria-hidden="true" className="h-px w-full bg-gris-oscuro/15" />
              <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-baseline sm:justify-between">
                <div>
                  <p className="text-sm text-text-2">Entradas seleccionadas</p>
                  <p className="mt-1 font-display text-lg font-semibold text-text-1">
                    {selectedTicketTypeId && selectedQuantity > 0
                      ? `${totalTickets} × ${selectedTicketType?.name}`
                      : 'Ninguna'}
                  </p>
                </div>
                {/* Price breakdown: the service fee is shown BEFORE reserving
                    (consumer-information requirement) and matches what
                    Mercado Pago charges. */}
                <dl className="grid grid-cols-[auto_auto] items-baseline gap-x-6 gap-y-1 sm:justify-end">
                  <dt className="text-sm text-text-2">Subtotal</dt>
                  <dd className="text-right text-sm text-text-1">{formatCurrency(subtotal)}</dd>
                  <dt className="text-sm text-text-2">{feeLabel}</dt>
                  <dd className="text-right text-sm text-text-1">{formatCurrency(serviceFee)}</dd>
                  <dt className="text-sm text-text-2">Total</dt>
                  <dd className="text-right font-display text-xl font-bold text-brand-1">
                    {isFeeReady ? formatCurrency(totalPrice) : formatCurrency(null)}
                  </dd>
                </dl>
              </div>
              <div className="mt-4 flex sm:justify-end">
                <button
                  type="button"
                  onClick={handleReserve}
                  disabled={!selectedTicketType || selectedQuantity === 0 || !isFeeReady}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-1 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  Reservar entradas
                </button>
              </div>
            </section>
          </>
        )}
      </section>
    </div>
  )
}
