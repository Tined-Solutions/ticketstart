/**
 * Accessible on/off toggle (WAI-ARIA `switch` pattern) with a visible label.
 * The state is also spelled out inside the track (not conveyed by color alone).
 * Controlled: the parent owns `checked` and receives the next value in `onChange`.
 *
 * Visual adapted from "Inner Text ON / OFF Switch" by CodeFronts (MIT):
 * https://codefronts.com/components/css-toggles-switches/inner-text-on-off-switch/
 */
export default function Switch({ id, checked, onChange, label, onText = 'SÍ', offText = 'NO' }) {
  const motion = 'transition duration-300 ease-micro motion-reduce:transition-none'

  return (
    <label htmlFor={id} className="inline-flex items-center gap-2 cursor-pointer select-none">
      <span className="text-xs font-medium text-text-2">{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-14 shrink-0 rounded-full text-[10px] font-extrabold tracking-wider text-white shadow-inner focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-1 focus-visible:ring-offset-2 ${motion} ${
          checked ? 'bg-brand-1' : 'bg-text-muted'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 left-2 flex items-center ${motion} ${
            checked ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-1.5'
          }`}
        >
          {onText}
        </span>
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 right-2 flex items-center ${motion} ${
            checked ? 'opacity-0 translate-x-1.5' : 'opacity-100 translate-x-0'
          }`}
        >
          {offText}
        </span>
        <span
          aria-hidden="true"
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow ${motion} ${
            checked ? 'translate-x-8' : 'translate-x-0'
          }`}
        />
      </button>
    </label>
  )
}
