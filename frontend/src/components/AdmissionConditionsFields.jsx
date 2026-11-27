import { Ban, Cake, IdCard, Info, Users } from 'lucide-react'
import { ADULT_AGE, MAX_AGE, MIN_AGE, OTHER_CONDITIONS_MAX_LENGTH } from '../lib/admissionConditions.js'

const inputStyle = {
  padding: '8px 10px',
  border: '1px solid var(--border)',
  borderRadius: '6px',
  fontSize: '16px',
  fontFamily: 'inherit',
  background: 'var(--bg)',
  color: 'var(--text-h)',
}

/**
 * One tickable option: the whole card is the label, so the organizer can click
 * anywhere on it. Extra inputs (age, free text) render inside when checked.
 */
function ConditionOption({ id, icon: Icon, label, hint, checked, disabled, onToggle, children }) {
  return (
    <div
      className={`rounded-lg border transition-colors ${
        checked ? 'border-purpura-dark/40 bg-purpura/10' : 'border-gris-oscuro/15 bg-white/60'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <label htmlFor={id} className={`flex items-start gap-3 p-3 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onToggle(e.target.checked)}
          className="mt-1 h-5 w-5 shrink-0 accent-[#6A2176]"
        />
        <span aria-hidden="true" className="mt-0.5 text-purpura-dark">
          <Icon className="h-5 w-5" />
        </span>
        <span className="flex flex-col">
          <span className="font-medium text-text-1">{label}</span>
          {hint && <span className="text-sm text-text-2">{hint}</span>}
        </span>
      </label>
      {checked && children && <div className="px-3 pb-3 pl-14">{children}</div>}
    </div>
  )
}

/**
 * Admission conditions block of the event form. All unticked means "no
 * restrictions"; each box adds one condition the buyer will see before paying.
 */
export default function AdmissionConditionsFields({ value, onChange, errors = {}, disabled = false }) {
  const set = (patch) => onChange({ ...value, ...patch })

  return (
    <fieldset className="form-group" disabled={disabled}>
      <legend>
        <span className="font-semibold">Condiciones de ingreso</span>
      </legend>
      <p className="mb-3 text-sm text-text-2">
        Tildá las que apliquen. Se muestran al comprador antes de que finalice la compra. Si no
        tildás ninguna, el evento no tiene restricciones.
      </p>

      <div className="grid gap-2">
        <ConditionOption
          id="admissionAdultsOnly"
          icon={Ban}
          label={`Solo mayores de ${ADULT_AGE} años`}
          hint="No se admiten menores de edad."
          checked={value.adultsOnly}
          onToggle={(checked) =>
            // Adults-only rules out the minors companion option.
            set({ adultsOnly: checked, ...(checked ? { minorsMustBeAccompanied: false } : {}) })
          }
        />

        <ConditionOption
          id="admissionHasMinimumAge"
          icon={Cake}
          label="Edad mínima de ingreso"
          hint="Indicá desde qué edad se puede ingresar."
          checked={value.hasMinimumAge}
          onToggle={(checked) => set({ hasMinimumAge: checked })}
        >
          <label htmlFor="admissionMinimumAge" className="mb-1 block text-sm text-text-2">
            Edad mínima (años)
          </label>
          <input
            id="admissionMinimumAge"
            type="number"
            inputMode="numeric"
            min={value.adultsOnly ? ADULT_AGE : MIN_AGE}
            max={MAX_AGE}
            step={1}
            value={value.minimumAge}
            onChange={(e) => set({ minimumAge: e.target.value })}
            aria-invalid={errors.minimumAge ? 'true' : undefined}
            aria-describedby={errors.minimumAge ? 'admissionMinimumAge-error' : undefined}
            style={{ ...inputStyle, width: '7rem' }}
          />
          {errors.minimumAge && (
            <span id="admissionMinimumAge-error" className="form-error">
              {errors.minimumAge}
            </span>
          )}
        </ConditionOption>

        <ConditionOption
          id="admissionAccompanied"
          icon={Users}
          label="Los menores deben ir acompañados por un adulto"
          hint={value.adultsOnly ? 'No aplica: el evento es solo para mayores.' : undefined}
          checked={!value.adultsOnly && value.minorsMustBeAccompanied}
          disabled={value.adultsOnly}
          onToggle={(checked) => set({ minorsMustBeAccompanied: checked })}
        />

        <ConditionOption
          id="admissionIdRequired"
          icon={IdCard}
          label="Presentar DNI en el ingreso"
          checked={value.idRequired}
          onToggle={(checked) => set({ idRequired: checked })}
        />

        <ConditionOption
          id="admissionHasOtherConditions"
          icon={Info}
          label="Otras condiciones"
          hint="Por ejemplo: no se permite el ingreso con mascotas."
          checked={value.hasOtherConditions}
          onToggle={(checked) => set({ hasOtherConditions: checked })}
        >
          <label htmlFor="admissionOtherConditions" className="mb-1 block text-sm text-text-2">
            Detalle de otras condiciones
          </label>
          <textarea
            id="admissionOtherConditions"
            rows={3}
            maxLength={OTHER_CONDITIONS_MAX_LENGTH}
            value={value.otherConditions}
            onChange={(e) => set({ otherConditions: e.target.value })}
            aria-invalid={errors.otherConditions ? 'true' : undefined}
            aria-describedby={errors.otherConditions ? 'admissionOtherConditions-error' : undefined}
            style={{ ...inputStyle, width: '100%', resize: 'vertical' }}
          />
          {errors.otherConditions && (
            <span id="admissionOtherConditions-error" className="form-error">
              {errors.otherConditions}
            </span>
          )}
        </ConditionOption>
      </div>
    </fieldset>
  )
}
