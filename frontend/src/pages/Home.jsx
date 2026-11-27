import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GradientHero from '../components/ui/GradientHero.jsx'
import EventCard from '../components/events/EventCard.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import { useEvents } from '../hooks/useEvents.js'
import { staggerContainer, staggerItem } from '../lib/motion.js'
import { buildWhatsAppUrl, CREATE_EVENT_MESSAGE } from '../lib/whatsapp.js'

export default function Home() {
  const { data: events = [], isLoading } = useEvents()
  const featured = events.slice(0, 3)

  return (
    <div className="home-page">
      {/* Banner hero: copy on the left, logo as the visual on the right */}
      <GradientHero
        imageUrl={null}
        logo="/ticketera-logo.webp"
        title={
          <>
            {/* Two lines from desktop up; narrower columns wrap naturally. */}
            <span className="lg:block lg:whitespace-nowrap">La plataforma más simple para</span>{' '}
            <span className="text-purpura-dark lg:block">descubrir eventos</span>
          </>
        }
        subtitle="Reservá tus entradas en minutos y gestioná tus propios shows, todo en un solo lugar."
        cta={
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <Link
            to="/events"
            className="group relative inline-flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-1 focus-visible:ring-offset-2 transition-transform duration-300 hover:-translate-y-0.5 hover:scale-[1.03] active:translate-y-0 active:scale-100 motion-reduce:transition-none"
          >
            {/* Soft gradient halo behind the button, glows in on hover */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-full bg-[linear-gradient(90deg,#F78B2D,#F5C01F,#67CF65,#18C8DB,#B65DC2)] opacity-0 blur-md transition-opacity duration-300 group-hover:opacity-40 motion-reduce:transition-none"
            />
            <span className="relative rounded-full bg-[linear-gradient(90deg,#F78B2D,#F5C01F,#67CF65,#18C8DB,#B65DC2)] p-[1.5px] shadow-[0_8px_22px_rgba(74,74,74,0.22)] transition-shadow duration-300 group-hover:shadow-[0_12px_30px_rgba(74,74,74,0.32)] motion-reduce:transition-none">
              <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 py-1.5 font-display text-[11px] font-semibold text-gris-oscuro transition-colors duration-300 group-hover:bg-[#fffdf8] sm:gap-2 sm:px-4 sm:py-2 sm:text-xs md:px-5 md:text-sm motion-reduce:transition-none">
                Ver catálogo de eventos
              </span>
            </span>
          </Link>
          <a
            href={buildWhatsAppUrl(CREATE_EVENT_MESSAGE)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center whitespace-nowrap rounded-full bg-purpura-dark px-3 py-1.5 font-display text-[11px] font-semibold text-white shadow-[0_8px_22px_rgba(106,33,118,0.28)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#5a1c64] hover:shadow-[0_12px_30px_rgba(106,33,118,0.36)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purpura-dark focus-visible:ring-offset-2 active:translate-y-0 sm:px-4 sm:py-2 sm:text-xs md:px-5 md:text-sm motion-reduce:transition-none"
          >
            Crear mi evento
          </a>
          </div>
        }
      />

      {/* Featured events grid */}
      <motion.section
        variants={staggerContainer}
        initial="initial"
        whileInView="animate"
        viewport={{ once: true, margin: '-100px' }}
        className="relative overflow-hidden bg-gradient-to-b from-cian/10 via-canvas to-amarillo/10 px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="relative z-10 max-w-7xl mx-auto">
          <motion.div variants={staggerItem} className="mb-12 text-center">
            <motion.h2
              variants={staggerItem}
              className="text-3xl font-display font-bold text-gris-oscuro md:text-4xl"
            >
              Eventos destacados
            </motion.h2>
          </motion.div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="glass-surface p-0 overflow-hidden rounded-[var(--radius-card)]">
                  <Skeleton width="100%" height="200px" variant="rectangular" />
                  <div className="p-4 space-y-3">
                    <Skeleton width="75%" height="20px" variant="text" />
                    <Skeleton width="50%" height="14px" variant="text" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <motion.div
              variants={staggerContainer}
              initial="initial"
              animate="animate"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {featured.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </motion.div>
          )}

          <motion.div variants={staggerItem} className="text-center mt-12">
            <Link
              to="/events"
              className="group relative inline-flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-1 focus-visible:ring-offset-2 transition-transform duration-300 hover:-translate-y-0.5 active:translate-y-0 motion-reduce:transition-none"
            >
              <span className="relative inline-flex items-center gap-2 rounded-full border border-gris-oscuro/15 bg-white/60 px-6 py-2.5 font-display text-sm font-semibold text-purpura-dark backdrop-blur-sm transition-all duration-300 group-hover:border-purpura/40 group-hover:bg-white/80 group-hover:shadow-[0_10px_24px_rgba(74,74,74,0.16)] motion-reduce:transition-none">
                Ver todos
                <span
                  aria-hidden="true"
                  className="text-purpura-dark transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none"
                >
                  →
                </span>
              </span>
            </Link>
          </motion.div>
        </div>
      </motion.section>
    </div>
  )
}