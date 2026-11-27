import { useRef } from 'react'
import { motion } from 'framer-motion'
import { fadeInUp, heroTransition, useReducedMotion } from '../../lib/motion.js'
import { Disc3Icon } from '../icons/disc-3.jsx'
import { ClapIcon } from '../icons/clap.jsx'
import { LaughIcon } from '../icons/laugh.jsx'
import { PartyPopperIcon } from '../icons/party-popper.jsx'
import { PaletteIcon } from '../icons/palette.jsx'

// Representative icon per category, rendered as decorative hero chips.
const categoryIcons = {
  musica: Disc3Icon,
  teatro: ClapIcon,
  standup: LaughIcon,
  festivales: PartyPopperIcon,
  arte: PaletteIcon,
}

// Fill color per category, using the ORIGINAL logo colors (base tones from
// tokens.css, not the dark variants — the chip fill is decorative, so the
// AA text tones don't apply). Classes must stay full literals so the
// Tailwind v4 scanner picks them up; never interpolate the color name.
const chipFillColor = {
  naranja: 'bg-naranja',
  purpura: 'bg-purpura',
  amarillo: 'bg-amarillo',
  verde: 'bg-verde',
  cian: 'bg-cian',
}

// Decorative confetti scattered over the hero. Positions are percentages of
// the hero box; each piece bobs on its own period so the motion never syncs.
const confettiPieces = [
  { left: '6%', top: '6%', rotate: 12, drift: 10, duration: 7, delay: 0, className: 'h-2.5 w-2.5 rounded-full bg-naranja/60' },
  { left: '44%', top: '10%', rotate: -18, drift: 12, duration: 9, delay: 1.2, className: 'h-2 w-5 rounded-full bg-cian/60' },
  { left: '52%', top: '78%', rotate: 30, drift: 8, duration: 8, delay: 0.6, className: 'h-3 w-3 rounded-[3px] bg-amarillo/70' },
  { left: '3%', top: '82%', rotate: -10, drift: 9, duration: 10, delay: 2, className: 'h-2 w-2 rounded-full bg-purpura/60' },
  { left: '62%', top: '20%', rotate: 45, drift: 11, duration: 7.5, delay: 0.3, className: 'hidden sm:block h-2.5 w-2.5 rounded-[3px] bg-verde/60' },
  { left: '93%', top: '16%', rotate: -30, drift: 10, duration: 8.5, delay: 1.6, className: 'h-2 w-5 rounded-full bg-purpura/50' },
  { left: '88%', top: '84%', rotate: 20, drift: 12, duration: 9.5, delay: 0.9, className: 'h-3 w-3 rounded-full bg-naranja/50' },
  { left: '36%', top: '90%', rotate: -40, drift: 7, duration: 11, delay: 2.4, className: 'hidden sm:block h-2 w-4 rounded-full bg-verde/60' },
]


/**
 * Light Confetti hero (brand 2.5 / 9).
 *
 * Banner layout: a fixed-height band (≈340px on phones, ≈420px from tablet
 * up) with a centered ~64rem container split in two columns — copy (title,
 * subtitle, CTA) on the left, the logo as the visual on the right. The split
 * holds on every breakpoint. It sits below the always-visible fixed navbar.
 *
 * The Confetti language fills large surfaces with brand color, so the hero
 * uses a layered brand-tinted background (decorative, non-text) while the
 * title and subtitle stay in Gris Oscuro to pass WCAG AA. The logo uses a
 * crop wrapper to remove transparent padding from the source asset.
 */
export default function GradientHero({
  imageUrl,
  title,
  subtitle,
  cta,
  logo = null,
  chips = [],
}) {
  const shouldReduceMotion = useReducedMotion()

  // Refs to drive each chip icon imperatively: hovering anywhere on the chip
  // (not just the 20px icon) starts/stops its animation through the handle
  // every icon exposes. Passing a ref also switches the icon to controlled
  // mode, so its own hover no longer double-triggers.
  const iconRefs = useRef({})
  const startChipIcon = (id) => iconRefs.current[id]?.startAnimation?.()
  const stopChipIcon = (id) => iconRefs.current[id]?.stopAnimation?.()

  return (
    <div
      id="home-hero"
      className="relative w-full overflow-hidden bg-canvas"
    >
      {/* Confetti surface — saturated brand layers remain decorative */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-naranja/35 via-amarillo/20 to-cian/35 z-0"
      />
      {/* Drifting color blobs: slow loops give the surface depth and motion */}
      <motion.div
        aria-hidden="true"
        animate={shouldReduceMotion ? undefined : { x: [0, 60, 0], y: [0, 30, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -left-24 top-8 h-72 w-72 rounded-full bg-purpura/30 blur-3xl z-[1]"
      />
      <motion.div
        aria-hidden="true"
        animate={shouldReduceMotion ? undefined : { x: [0, -50, 0], y: [0, -25, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-verde/30 blur-3xl z-[1]"
      />
      <motion.div
        aria-hidden="true"
        animate={shouldReduceMotion ? undefined : { x: [0, -40, 0], y: [0, 40, 0], scale: [1, 1.15, 1] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute right-[18%] -top-24 h-64 w-64 rounded-full bg-naranja/25 blur-3xl z-[1]"
      />
      {/* Fine dot texture, faded toward the edges, so the surface isn't flat */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] bg-[radial-gradient(rgba(74,74,74,0.10)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
      />
      {/* Floating confetti pieces in brand colors */}
      {confettiPieces.map((piece, index) => (
        <motion.span
          key={index}
          aria-hidden="true"
          animate={
            shouldReduceMotion
              ? undefined
              : { y: [0, -piece.drift, 0], rotate: [piece.rotate, piece.rotate + 25, piece.rotate] }
          }
          transition={{ duration: piece.duration, repeat: Infinity, ease: 'easeInOut', delay: piece.delay }}
          style={{ left: piece.left, top: piece.top, rotate: piece.rotate }}
          className={`absolute z-[2] ${piece.className}`}
        />
      ))}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-cian/20 via-canvas/25 to-transparent z-[2]"
      />

      {/* Background image (optional, below content) */}
      {imageUrl && (
        <img
          src={imageUrl}
          className="absolute inset-0 w-full h-full object-cover"
          alt=""
        />
      )}

      {/* Content: two-column banner (copy left, visual right) */}
      <div className="relative z-10 mx-auto grid h-[340px] w-full max-w-[72rem] grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] items-center gap-3 px-5 sm:h-[420px] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-8 sm:px-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:px-6">
      <motion.div
        variants={fadeInUp}
        initial="initial"
        animate="animate"
        transition={shouldReduceMotion ? { duration: 0 } : heroTransition}
        className="text-left"
      >
        {title && (
          <h1 className="mb-2 font-display text-base font-bold leading-tight tracking-[-0.02em] text-gris-oscuro sm:mb-3 sm:text-3xl lg:text-[2rem] lg:leading-[1.15]">
            {title}
          </h1>
        )}

        {subtitle && (
          <p className="mb-4 max-w-xl text-xs font-medium leading-snug text-gris-oscuro sm:mb-6 sm:text-[15px] lg:text-base">
            {subtitle}
          </p>
        )}

        {chips.length > 0 && (
          <motion.div
            initial={shouldReduceMotion ? false : 'hidden'}
            animate={shouldReduceMotion ? undefined : 'show'}
            className="flex flex-wrap items-center gap-3 mb-8"
          >
            {chips.map((chip, index) => {
              const Icon = categoryIcons[chip.id]
              return (
                <motion.span
                  key={chip.id}
                  onMouseEnter={() => startChipIcon(chip.id)}
                  onMouseLeave={() => stopChipIcon(chip.id)}
                  variants={{
                    hidden: { opacity: 0, y: -22 },
                    show: {
                      opacity: 1,
                      y: 0,
                      transition: {
                        duration: 0.5,
                        ease: [0.16, 1, 0.3, 1],
                        // Wait until the title has been read, then fall in one by one.
                        delay: 0.7 + index * 0.08,
                      },
                    },
                  }}
                  className="group relative flex h-11 w-11 items-center justify-center rounded-full border border-gris-oscuro/10 bg-white/60 text-gris-oscuro/70 shadow-sm backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-transparent motion-reduce:transition-none"
                  role="img"
                  aria-label={chip.label}
                >
                  {/* Fill layer: rises from the bottom on hover, tinted with
                      the category's original logo color. The chip keeps
                      overflow visible for the tooltip; the layer itself is
                      rounded-full so it never spills outside the circle. */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 origin-bottom scale-y-0 rounded-full transition-transform duration-300 group-hover:scale-y-100 motion-reduce:transition-none ${chipFillColor[chip.colorKey] ?? ''}`}
                  />
                  {Icon && (
                    <Icon
                      ref={(node) => {
                        if (node) iconRefs.current[chip.id] = node
                        else delete iconRefs.current[chip.id]
                      }}
                      size={20}
                      className="relative"
                    />
                  )}

                  {/* Tooltip with the category name on hover */}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-gris-oscuro px-2 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-all duration-200 group-hover:-translate-y-0.5 group-hover:opacity-100 motion-reduce:transition-none"
                  >
                    {chip.label}
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-gris-oscuro"
                    />
                  </span>
                </motion.span>
              )
            })}
          </motion.div>
        )}

        {cta && <div>{cta}</div>}
      </motion.div>

      {/* Visual column: the logo, fitted to its column on every breakpoint. */}
      {logo && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.8, rotate: -6, y: 14 }}
            animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: 0.08 }
            }
            className="relative aspect-[2.6] w-full"
          >
            {/* Glow behind the logo: pulses slowly after the entrance */}
            <motion.span
              aria-hidden="true"
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.65 }}
              animate={
                shouldReduceMotion
                  ? { opacity: 0.5, scale: 1.15 }
                  : { opacity: [0.35, 0.6, 0.35], scale: [1.05, 1.25, 1.05] }
              }
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.14 }
              }
              className="absolute left-[18%] top-[28%] h-24 w-44 rounded-full bg-naranja/45 blur-3xl"
            />
            <motion.span
              aria-hidden="true"
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.6 }}
              animate={
                shouldReduceMotion
                  ? { opacity: 0.42, scale: 1.1 }
                  : { opacity: [0.5, 0.3, 0.5], scale: [1.2, 1, 1.2] }
              }
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }
              }
              className="absolute right-[16%] top-[24%] h-28 w-40 rounded-full bg-purpura/40 blur-3xl"
            />
            {/* Ground shadow: shrinks and fades while the logo floats up */}
            <motion.span
              aria-hidden="true"
              animate={
                shouldReduceMotion
                  ? undefined
                  : { scaleX: [1, 0.82, 1], opacity: [0.35, 0.18, 0.35] }
              }
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -bottom-[14%] left-[20%] h-[12%] w-[60%] rounded-[50%] bg-gris-oscuro/40 opacity-35 blur-md"
            />
            {/* Constant float: gentle bob with a slight sway */}
            <motion.div
              animate={
                shouldReduceMotion
                  ? undefined
                  : { y: ['0%', '-6%', '0%'], rotate: [0, -1.5, 0, 1.5, 0] }
              }
              transition={{
                y: { duration: 6, repeat: Infinity, ease: 'easeInOut' },
                rotate: { duration: 12, repeat: Infinity, ease: 'easeInOut' },
              }}
              className="relative h-full w-full"
            >
              <img
                src={logo}
                alt="TicketStart"
                width="1594"
                height="1063"
                className="h-full w-full object-cover object-center drop-shadow-[0_16px_18px_rgba(74,74,74,0.22)]"
              />
            </motion.div>
          </motion.div>
      )}
      </div>
    </div>
  )
}
