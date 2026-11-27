// Per-event admission conditions (minimum age, minors, adult companion, DNI,
// free-text conditions). Mirrors backend AdmissionConditionRules.

export const ADULT_AGE = 18
export const MIN_AGE = 1
export const MAX_AGE = 99
export const OTHER_CONDITIONS_MAX_LENGTH = 500

export const NO_ADMISSION_RESTRICTIONS = Object.freeze({
  minimumAge: null,
  minorsAllowed: true,
  minorsMustBeAccompanied: false,
  idRequired: false,
  otherConditions: null,
})

/**
 * Buyer-facing lines describing `conditions`, in reading order. Empty when the
 * event has no restrictions (or no conditions at all, e.g. older payloads).
 */
export function describeAdmissionConditions(conditions) {
  if (!conditions) return []
  const items = []
  const age = conditions.minimumAge

  if (conditions.minorsAllowed === false) {
    const adultAge = age != null && age > ADULT_AGE ? age : ADULT_AGE
    items.push({ id: 'adults-only', text: `Solo mayores de ${adultAge} años` })
  } else {
    if (age != null) {
      items.push({ id: 'minimum-age', text: `Edad mínima de ingreso: ${age} años` })
    }
    if (conditions.minorsMustBeAccompanied) {
      items.push({
        id: 'accompanied',
        text: 'Los menores deben ingresar acompañados por un adulto',
      })
    }
  }

  if (conditions.idRequired) {
    items.push({ id: 'id-required', text: 'Presentá tu DNI en el ingreso' })
  }

  const other = conditions.otherConditions?.trim()
  if (other) items.push({ id: 'other', text: other })

  return items
}

/** Initial checkbox state for the event form from saved conditions. */
export function admissionFormStateFrom(conditions) {
  const c = conditions ?? NO_ADMISSION_RESTRICTIONS
  return {
    adultsOnly: c.minorsAllowed === false,
    hasMinimumAge: c.minimumAge != null,
    minimumAge: c.minimumAge != null ? String(c.minimumAge) : '',
    minorsMustBeAccompanied: c.minorsAllowed !== false && Boolean(c.minorsMustBeAccompanied),
    idRequired: Boolean(c.idRequired),
    hasOtherConditions: Boolean(c.otherConditions?.trim()),
    otherConditions: c.otherConditions ?? '',
  }
}

/** API payload from the form checkbox state. */
export function admissionPayloadFrom(form) {
  const other = form.hasOtherConditions ? form.otherConditions.trim() : ''
  return {
    minimumAge: form.hasMinimumAge ? Number(form.minimumAge) : null,
    minorsAllowed: !form.adultsOnly,
    minorsMustBeAccompanied: !form.adultsOnly && form.minorsMustBeAccompanied,
    idRequired: form.idRequired,
    otherConditions: other || null,
  }
}

/** Field errors for the form state, keyed like the form fields. */
export function admissionFormErrors(form) {
  const errors = {}
  if (form.hasMinimumAge) {
    const raw = String(form.minimumAge).trim()
    const age = Number(raw)
    if (raw === '' || !Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE) {
      errors.minimumAge = `Ingresá una edad entre ${MIN_AGE} y ${MAX_AGE}`
    } else if (form.adultsOnly && age < ADULT_AGE) {
      errors.minimumAge = `Si el evento es solo para mayores, la edad mínima debe ser ${ADULT_AGE} o más`
    }
  }
  if (form.hasOtherConditions) {
    const text = form.otherConditions.trim()
    if (text === '') {
      errors.otherConditions = 'Escribí las condiciones o destildá esta opción'
    } else if (text.length > OTHER_CONDITIONS_MAX_LENGTH) {
      errors.otherConditions = `Máximo ${OTHER_CONDITIONS_MAX_LENGTH} caracteres`
    }
  }
  return errors
}
