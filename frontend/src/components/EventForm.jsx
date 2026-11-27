import { useState, useRef, useEffect } from 'react'
import apiClient from '../api/client.js'
import { getErrorMessage } from '../lib/apiError.js'
import { formatCurrency, toDateTimeLocalValue } from '../lib/format.js'
import { prefersReducedMotion } from '../lib/motion.js'
import ImageDropzone from './ui/ImageDropzone.jsx'
import AdmissionConditionsFields from './AdmissionConditionsFields.jsx'
import {
  admissionFormErrors,
  admissionFormStateFrom,
  admissionPayloadFrom,
} from '../lib/admissionConditions.js'
import ImageCropPreviews from './ui/ImageCropPreviews.jsx'
import DateTimePicker from './ui/DateTimePicker.jsx'
import Modal from './Modal.jsx'
import Button from './Button.jsx'
import { getTicketPriceError, ticketPriceInputProps } from '../lib/ticketPrice.js'

let ticketTypeCounter = 0
function nextTicketTypeKey() {
  ticketTypeCounter += 1
  return `tt-new-${ticketTypeCounter}`
}

function emptyTicketType() {
  return { key: nextTicketTypeKey(), name: '', price: '', quantity: '' }
}

// Per-field validity rules returning the SAME error message validate() shows
// (`null` when valid). The submit path and the onChange path share them, so
// the two can never disagree about what counts as fixed.
function getNameError(value) {
  return value.trim() ? null : 'El nombre del evento es obligatorio'
}

function getDateError(value) {
  if (!value) return 'La fecha es obligatoria'
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp) || timestamp <= Date.now()) {
    return 'La fecha del evento debe ser futura'
  }
  return null
}

function getLocationError(value) {
  return value.trim() ? null : 'La ubicacion es obligatoria'
}

function getTicketNameError(value) {
  return value.trim() ? null : 'El nombre es obligatorio'
}

function getTicketQuantityError(value) {
  if (value === '' || Number.isNaN(Number(value))) {
    return 'La cantidad es obligatoria'
  }
  const quantity = Number(value)
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return 'La cantidad debe ser un numero entero mayor a 0'
  }
  return null
}

const TICKET_FIELD_RULES = {
  name: getTicketNameError,
  price: getTicketPriceError,
  quantity: getTicketQuantityError,
}

export default function EventForm({
  initialData,
  mode,
  onSuccess,
  // D-6: read-only consultation mode — disables every input, hides the submit
  // button and the image upload control (preview stays). Used by
  // EventReadOnlyView for past/finalized events.
  readOnly = false,
  // Organizers can't edit an event once created (only Ticket-Start support
  // can), so their create flow asks for an explicit confirmation first.
  confirmBeforeCreate = false,
}) {
  const [name, setName] = useState(initialData?.name || '')
  const [date, setDate] = useState(toDateTimeLocalValue(initialData?.date) || '')
  const [location, setLocation] = useState(initialData?.location || '')
  const [description, setDescription] = useState(initialData?.description || '')
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(initialData?.imageUrl || '')
  const [ticketTypes, setTicketTypes] = useState(() => {
    if (initialData?.ticketTypes?.length) {
      return initialData.ticketTypes.map((tt) => ({
        key: tt.id || nextTicketTypeKey(),
        name: tt.name || '',
        price: tt.price != null ? String(tt.price) : '',
        quantity: tt.quantity != null ? String(tt.quantity) : '',
      }))
    }
    return [emptyTicketType()]
  })
  const [admission, setAdmission] = useState(() =>
    admissionFormStateFrom(initialData?.admissionConditions)
  )
  const [errors, setErrors] = useState({})
  // EIM-003/004: two-phase submit — '' | 'uploading' | 'saving'. The upload
  // happens BEFORE the event save and blocks it: a failed upload never reaches
  // POST /events / PUT /events/{id} and shows an honest red error instead of the
  // old green false-success.
  const [phase, setPhase] = useState('')
  const submitting = phase !== ''
  const [feedback, setFeedback] = useState({ type: '', message: '' })
  // Image rejects are shown INLINE under the dropzone (where the user is), not
  // in the global banner — the banner is reserved for backend/submit errors.
  const [imageError, setImageError] = useState('')
  const feedbackRef = useRef(null)

  // Backend/submit errors land in the global banner at the TOP of the form,
  // which can be off-screen. Bring it into view when one appears. Guarded for
  // jsdom, which doesn't implement scrollIntoView.
  useEffect(() => {
    if (feedback.type === 'error' && feedback.message) {
      const node = feedbackRef.current
      if (node && typeof node.scrollIntoView === 'function') {
        node.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'center',
        })
      }
    }
  }, [feedback])

  const isCreate = mode === 'create'

  // Live preview of the buyer-visible order (price descending, ties by name
  // ascending). Mirrors the backend shared mapping so the organizer sees
  // exactly how the event page will list the ticket types.
  const orderedTicketTypesPreview =
    isCreate && !readOnly
      ? ticketTypes
          .filter(
            (tt) =>
              tt.name.trim() !== '' &&
              String(tt.price).trim() !== '' &&
              Number.isFinite(Number(tt.price))
          )
          .sort((a, b) => {
            const priceDiff = Number(b.price) - Number(a.price)
            if (priceDiff !== 0) return priceDiff
            return a.name.trim().localeCompare(b.name.trim(), 'es')
          })
      : []

  function validate() {
    const newErrors = {}

    const nameError = getNameError(name)
    if (nameError) newErrors.name = nameError

    const dateError = getDateError(date)
    if (dateError) newErrors.date = dateError

    const locationError = getLocationError(location)
    if (locationError) newErrors.location = locationError

    Object.assign(newErrors, admissionFormErrors(admission))

    const ticketErrors = []
    let hasTicketError = false

    // Ticket types are only validated in create mode: edit mode hides the fieldset
    // and the PUT body omits ticket types (D-2 / ATS-008 — no silent no-op).
    if (isCreate) {
      for (let i = 0; i < ticketTypes.length; i++) {
        const tt = ticketTypes[i]
        const rowErrors = {}

        for (const field of Object.keys(TICKET_FIELD_RULES)) {
          const fieldError = TICKET_FIELD_RULES[field](tt[field])
          if (fieldError) {
            rowErrors[field] = fieldError
            hasTicketError = true
          }
        }

        ticketErrors.push(rowErrors)
      }

      if (hasTicketError) {
        newErrors.ticketTypes = ticketErrors
      }

      if (ticketTypes.length === 0) {
        newErrors.ticketTypes = 'Debe agregar al menos un tipo de entrada'
      }
    }

    return newErrors
  }

  // Drop an existing error only when the new value already satisfies the SAME
  // rule validate() applies on submit (`error` is that rule's message or null).
  // A still-invalid value keeps its message until the next submit — typing
  // alone must not mark the field as fixed.
  function clearFieldError(field, error) {
    if (error) return
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev))
  }

  // Scrolls a field into view and focuses it. scrollIntoView is guarded:
  // jsdom (tests) doesn't implement it. Focus is skipped on disabled fields
  // (during submit everything is disabled and browsers ignore focus there).
  function scrollToField(selector) {
    const node = document.querySelector(selector)
    if (!node || typeof node.scrollIntoView !== 'function') return
    node.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    })
    if (!node.disabled) node.focus({ preventScroll: true })
  }

  // After a failed validation, bring the first invalid field into view and
  // focus it so keyboard users land on it too. The ticket-types fallback has
  // no single focusable target, so it only scrolls the section.
  function scrollToFirstError(validationErrors) {
    let selector = null
    if (validationErrors.name) selector = '#eventName'
    else if (validationErrors.date) selector = '#eventDate'
    else if (validationErrors.location) selector = '#eventLocation'
    else if (validationErrors.minimumAge) selector = '#admissionMinimumAge'
    else if (validationErrors.otherConditions) selector = '#admissionOtherConditions'
    else if (Array.isArray(validationErrors.ticketTypes)) {
      const index = validationErrors.ticketTypes.findIndex(
        (row) => row && Object.keys(row).length > 0
      )
      if (index >= 0 && ticketTypes[index]) {
        selector = `#tt-name-${ticketTypes[index].key}`
      }
    }
    if (selector) {
      scrollToField(selector)
      return
    }
    const section = document.querySelector('.ticket-types-section')
    if (section && typeof section.scrollIntoView === 'function') {
      section.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
      })
    }
  }

  // The backend still enforces a future date (clock skew / midnight race). If
  // its English message slips through, show Spanish instead.
  function translatePastDateError(message) {
    return /event date must be in the future/i.test(message)
      ? 'La fecha del evento debe ser futura'
      : null
  }

  const [confirmOpen, setConfirmOpen] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setFeedback({ type: '', message: '' })

    const validationErrors = validate()
    setErrors(validationErrors)

    if (Object.keys(validationErrors).length > 0) {
      scrollToFirstError(validationErrors)
      return
    }

    // Only a VALID form reaches the confirmation: the organizer reviews data
    // that can actually be created.
    if (isCreate && confirmBeforeCreate) {
      setConfirmOpen(true)
      return
    }

    await submitEvent()
  }

  async function handleConfirmCreate() {
    setConfirmOpen(false)
    await submitEvent()
  }

  async function submitEvent() {
    const payload = {
      name: name.trim(),
      date: new Date(date).toISOString(),
      location: location.trim(),
      description: description.trim(),
      admissionConditions: admissionPayloadFrom(admission),
      ticketTypes: ticketTypes.map((tt) => ({
        name: tt.name.trim(),
        price: Number(tt.price),
        quantity: Number(tt.quantity),
      })),
    }

    let eventId = initialData?.id

    try {
      // EIM-004: upload FIRST — a failed upload blocks the save in both modes.
      // No manual multipart Content-Type header: axios sets the boundary itself.
      let uploadedUrl = null
      if (imageFile) {
        setPhase('uploading')
        const formData = new FormData()
        formData.append('image', imageFile)
        // The explicit multipart header is REQUIRED: without it, axios's
        // transformRequest JSON-serializes the FormData because the client
        // default Content-Type is application/json — the adapter only strips
        // that header for real FormData, too late. The browser still adds the
        // boundary to the Content-Type it sends.
        const uploadResponse = await apiClient.post('/uploads/event-image', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        uploadedUrl = uploadResponse.data.imageUrl
      }

      setPhase('saving')

      if (isCreate) {
        const response = await apiClient.post('/events', {
          ...payload,
          // CreateEventRequest.ImageUrl is non-nullable — no photo means ""
          imageUrl: uploadedUrl || '',
        })
        eventId = response.data.id
        // EA-009: new events start Pending — communicate the moderation gate
        setFeedback({ type: 'success', message: 'Evento creado correctamente. Queda pendiente de aprobacion.' })
      } else {
        if (!eventId) {
          setFeedback({ type: 'error', message: 'No se pudo identificar el evento para actualizar' })
          return
        }
        await apiClient.put(`/events/${eventId}`, {
          name: payload.name,
          date: payload.date,
          location: payload.location,
          description: payload.description,
          // EIM-004/005: a fresh upload wins; without one the CURRENT URL is
          // re-sent so a text-only edit never wipes the image (old ≠ new guard).
          imageUrl: uploadedUrl ?? (initialData?.imageUrl || ''),
          admissionConditions: payload.admissionConditions,
        })
        setFeedback({ type: 'success', message: 'Evento actualizado correctamente' })
      }

      if (onSuccess) {
        onSuccess(eventId)
      }
    } catch (error) {
      const message = getErrorMessage(error)
      const translated = translatePastDateError(message)
      setFeedback({ type: 'error', message: translated ?? message })
      if (translated) scrollToField('#eventDate')
    } finally {
      setPhase('')
    }
  }

  // Image selection comes pre-validated from the dropzone (JPEG/PNG/WebP,
  // 5 MB max) — no manual type/size checks needed here.
  function handleImageSelect(file) {
    if (!file) {
      handleImageClear()
      return
    }
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
    // A fresh valid selection clears any previous inline rejection.
    setImageError('')
  }

  function handleImageClear() {
    setImageFile(null)
    setImagePreview(initialData?.imageUrl || '')
    setImageError('')
  }

  // Image rejects are shown INLINE under the dropzone, not in the global
  // banner (the banner is off-screen at that moment and the user never sees
  // the rejection there).
  function handleImageReject(message) {
    setImageError(message)
  }

  function handleTicketTypeChange(index, field, value) {
    setTicketTypes((prev) => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: value }
      return updated
    })

    // Same rule as validate(): a still-invalid value keeps its row error until
    // the next submit.
    if (TICKET_FIELD_RULES[field](value)) return

    setErrors((prev) => {
      const rowErrors = Array.isArray(prev.ticketTypes) ? prev.ticketTypes[index] : null
      if (!rowErrors?.[field]) return prev
      const nextTicketErrors = [...prev.ticketTypes]
      nextTicketErrors[index] = { ...rowErrors, [field]: undefined }
      return { ...prev, ticketTypes: nextTicketErrors }
    })
  }

  function handleAddTicketType() {
    setTicketTypes((prev) => [...prev, emptyTicketType()])
  }

  function handleRemoveTicketType(index) {
    setTicketTypes((prev) => prev.filter((_, i) => i !== index))
  }

  return (
    <form onSubmit={handleSubmit} className="event-form" noValidate>
      {feedback.message && (
        <div
          ref={feedbackRef}
          className={`feedback-message feedback-message--${feedback.type}`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          {feedback.message}
        </div>
      )}

      <div className="form-group">
        <label htmlFor="eventName">Nombre del evento</label>
        <input
          id="eventName"
          type="text"
          value={name}
          onChange={(e) => {
            const value = e.target.value
            setName(value)
            clearFieldError('name', getNameError(value))
          }}
          required
          disabled={submitting || readOnly}
          aria-invalid={errors.name ? 'true' : undefined}
          aria-describedby={errors.name ? 'eventName-error' : undefined}
        />
        {errors.name && (
          <span id="eventName-error" className="form-error">
            {errors.name}
          </span>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="eventDate">Fecha y hora</label>
        <DateTimePicker
          id="eventDate"
          value={date}
          onChange={(value) => {
            setDate(value)
            clearFieldError('date', getDateError(value))
          }}
          disabled={submitting}
          readOnly={readOnly}
          aria-invalid={errors.date ? 'true' : undefined}
          aria-describedby={errors.date ? 'eventDate-error' : undefined}
        />
        {errors.date && (
          <span id="eventDate-error" className="form-error">
            {errors.date}
          </span>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="eventLocation">Ubicacion</label>
        <input
          id="eventLocation"
          type="text"
          value={location}
          onChange={(e) => {
            const value = e.target.value
            setLocation(value)
            clearFieldError('location', getLocationError(value))
          }}
          required
          disabled={submitting || readOnly}
          aria-invalid={errors.location ? 'true' : undefined}
          aria-describedby={errors.location ? 'eventLocation-error' : undefined}
        />
        {errors.location && (
          <span id="eventLocation-error" className="form-error">
            {errors.location}
          </span>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="eventDescription">Descripcion</label>
        <textarea
          id="eventDescription"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          disabled={submitting || readOnly}
          style={{
            padding: '10px 12px',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            fontSize: '16px',
            fontFamily: 'inherit',
            background: 'var(--bg)',
            color: 'var(--text-h)',
            resize: 'vertical',
          }}
        />
      </div>

      <AdmissionConditionsFields
        value={admission}
        onChange={(next) => {
          setAdmission(next)
          // Drop each error only once the new value satisfies its rule.
          const nextErrors = admissionFormErrors(next)
          clearFieldError('minimumAge', nextErrors.minimumAge)
          clearFieldError('otherConditions', nextErrors.otherConditions)
        }}
        errors={errors}
        disabled={submitting || readOnly}
      />

      <div className="form-group">
        <label htmlFor="eventImage">Imagen del evento</label>
        {!readOnly ? (
          <>
            <ImageDropzone
              preview={imagePreview}
              disabled={submitting}
              error={imageError}
              onSelect={handleImageSelect}
              onClear={handleImageClear}
              onReject={handleImageReject}
            />
            {imagePreview && (
              <ImageCropPreviews
                src={imagePreview}
                alt={name.trim() || 'Imagen del evento'}
              />
            )}
          </>
        ) : (
          imagePreview && (
            <>
              <div style={{ marginTop: '8px' }}>
                <img
                  src={imagePreview}
                  alt="Vista previa"
                  style={{
                    maxWidth: '200px',
                    maxHeight: '150px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    objectFit: 'cover',
                  }}
                />
              </div>
              <ImageCropPreviews
                src={imagePreview}
                alt={name.trim() || 'Imagen del evento'}
              />
            </>
          )
        )}
      </div>

      {isCreate ? (
        <fieldset className="ticket-types-section" disabled={submitting || readOnly}>
          <legend>
            <h2>Tipos de entrada</h2>
          </legend>

          {typeof errors.ticketTypes === 'string' && (
            <div className="error-container" role="alert">
              <p>{errors.ticketTypes}</p>
            </div>
          )}

          {ticketTypes.map((tt, index) => (
            <div key={tt.key} className="ticket-type-row">
              <div className="ticket-type-fields">
                <div className="form-group ticket-type-name-group">
                  <label htmlFor={`tt-name-${tt.key}`}>Nombre</label>
                  <input
                    id={`tt-name-${tt.key}`}
                    type="text"
                    value={tt.name}
                    onChange={(e) =>
                      handleTicketTypeChange(index, 'name', e.target.value)
                    }
                    placeholder="Ej: General, VIP"
                    required
                    disabled={submitting}
                    aria-invalid={
                      errors.ticketTypes?.[index]?.name ? 'true' : undefined
                    }
                  />
                  {errors.ticketTypes?.[index]?.name && (
                    <span className="form-error">
                      {errors.ticketTypes[index].name}
                    </span>
                  )}
                </div>

                <div className="form-group ticket-type-price-group">
                  <label htmlFor={`tt-price-${tt.key}`}>Precio ($)</label>
                  <input
                    id={`tt-price-${tt.key}`}
                    {...ticketPriceInputProps}
                    value={tt.price}
                    onChange={(e) =>
                      handleTicketTypeChange(index, 'price', e.target.value)
                    }
                    placeholder="15000"
                    required
                    disabled={submitting}
                    aria-invalid={
                      errors.ticketTypes?.[index]?.price ? 'true' : undefined
                    }
                  />
                  {errors.ticketTypes?.[index]?.price && (
                    <span className="form-error">
                      {errors.ticketTypes[index].price}
                    </span>
                  )}
                </div>

                <div className="form-group ticket-type-quantity-group">
                  <label htmlFor={`tt-quantity-${tt.key}`}>Cantidad</label>
                  <input
                    id={`tt-quantity-${tt.key}`}
                    type="number"
                    value={tt.quantity}
                    onChange={(e) =>
                      handleTicketTypeChange(index, 'quantity', e.target.value)
                    }
                    placeholder="100"
                    min="1"
                    step="1"
                    required
                    disabled={submitting}
                    aria-invalid={
                      errors.ticketTypes?.[index]?.quantity ? 'true' : undefined
                    }
                  />
                  {errors.ticketTypes?.[index]?.quantity && (
                    <span className="form-error">
                      {errors.ticketTypes[index].quantity}
                    </span>
                  )}
                </div>
              </div>

              {ticketTypes.length > 1 && (
                <button
                  type="button"
                  className="button-secondary ticket-type-remove"
                  onClick={() => handleRemoveTicketType(index)}
                  disabled={submitting}
                  aria-label={`Eliminar tipo de entrada ${tt.name || index + 1}`}
                >
                  Eliminar
                </button>
              )}
            </div>
          ))}

          <button
            type="button"
            className="button-secondary ticket-type-add"
            onClick={handleAddTicketType}
            disabled={submitting}
          >
            + Agregar tipo de entrada
          </button>

          {orderedTicketTypesPreview.length > 0 && (
            <>
              <p className="ticket-types-preview-label">
                Así se van a mostrar en la página del evento:
              </p>
              <ol className="ticket-types-preview">
                {orderedTicketTypesPreview.map((tt) => (
                  <li key={tt.key}>
                    {tt.name.trim()} — {formatCurrency(tt.price)}
                  </li>
                ))}
              </ol>
            </>
          )}
        </fieldset>
      ) : readOnly ? (
        // Read-only preview (moderation review / past-event consultation):
        // show EVERYTHING the organizer entered — prices are public catalog
        // content, so the reviewer must see them before approving.
        <div className="ticket-types-section">
          <h2>Tipos de entrada</h2>
          {ticketTypes.filter((tt) => tt.name.trim()).length === 0 ? (
            <p>El organizador no cargo tipos de entrada.</p>
          ) : (
            <ul className="ticket-types-preview">
              {ticketTypes
                .filter((tt) => tt.name.trim())
                .map((tt) => (
                  <li key={tt.key}>
                    {tt.name} — {formatCurrency(tt.price)} — {tt.quantity} entradas
                  </li>
                ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="ticket-types-section" role="note">
          <h2>Tipos de entrada</h2>
          <p>
            El stock de entradas se gestiona desde el panel de administracion
            (accion &quot;Agregar entradas&quot;). Los tipos de entrada no se
            editan aqui.
          </p>
        </div>
      )}

      {!readOnly && (
        <div className="form-actions">
          <button
            type="submit"
            className="button-accent"
            disabled={submitting}
          >
            {/* One label for the whole submit (upload + save): the organizer
                cares that the event is being created, not about the steps. */}
            {submitting
              ? isCreate
                ? 'Creando evento…'
                : 'Guardando…'
              : isCreate
                ? 'Crear evento'
                : 'Guardar cambios'}
          </button>
        </div>
      )}

      {/* Organizer-only confirmation: after creation the event can only be
          changed through Ticket-Start support. Buttons are type="button" so
          they never re-submit the surrounding form. */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Antes de crear el evento"
        footer={
          <>
            <Button type="button" variant="glass" onClick={() => setConfirmOpen(false)}>
              Revisar datos
            </Button>
            <Button type="button" variant="primary" onClick={handleConfirmCreate}>
              Confirmar y crear
            </Button>
          </>
        }
      >
        <p className="text-text-2">
          Por favor, revise que todos los datos ingresados para el evento sean correctos. Una vez
          creado, sólo se podrá modificar comunicándose con el soporte de Ticket-Start
        </p>
      </Modal>
    </form>
  )
}
