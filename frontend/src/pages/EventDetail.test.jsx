import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EventDetail from './EventDetail.jsx'
import { renderWithQueryClient } from '../test/queryClientUtils.jsx'

const mockNavigate = vi.fn()
const mockGet = vi.fn()

vi.mock('react-router-dom', () => ({
  Link: ({ to, children }) => <a href={to}>{children}</a>,
  useParams: () => ({ id: 'event-1' }),
  useNavigate: () => mockNavigate,
}))

// Checkout config (service fee) is served apart from the event; every test
// gets a 10% fee unless it overrides mockGet for that URL.
vi.mock('../api/client.js', () => ({
  default: {
    get: (url, ...rest) =>
      url === '/config/checkout'
        ? Promise.resolve({ data: { serviceFeePercentage: 10 } })
        : mockGet(url, ...rest),
  },
}))

const mockEvent = {
  id: 'event-1',
  name: 'Recital de Rock Nacional',
  description: 'Una noche imperdible de rock argentino.',
  date: '2026-08-15T21:00:00Z',
  location: 'Estadio Luna Park, Buenos Aires',
  imageUrl: 'https://example.com/rock.jpg',
  organizerId: 'user-1',
  ticketTypes: [
    { id: 'tt-1', name: 'Platea', price: 15000, quantity: 100, available: 80 },
    { id: 'tt-2', name: 'Campo', price: 25000, quantity: 200, available: 150 },
  ],
}

describe('EventDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet.mockReset()
    mockNavigate.mockReset()
  })

  it('renders event info from API data', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /recital de rock nacional/i })).toBeInTheDocument()
    })
    expect(screen.getByText(/una noche imperdible/i)).toBeInTheDocument()
    expect(screen.getByText(/estadio luna park/i)).toBeInTheDocument()
    expect(screen.getByAltText(/recital de rock nacional/i)).toHaveAttribute(
      'src',
      'https://example.com/rock.jpg'
    )
  })

  it('shows ticket types with prices and availability', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    expect(screen.getByText(/\$\s*15\.000/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /campo/i })).toBeInTheDocument()
    expect(screen.getByText(/\$\s*25\.000/)).toBeInTheDocument()
    // The remaining stock count is never shown to the buyer.
    expect(screen.queryByText(/\d+\s+disponibles/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/últimas disponibles/i)).not.toBeInTheDocument()
  })

  it('shows "Últimas disponibles" only when 20% or less of the stock remains', async () => {
    mockGet.mockResolvedValue({
      data: {
        ...mockEvent,
        ticketTypes: [
          { id: 'tt-1', name: 'Platea', price: 15000, quantity: 100, available: 21 },
          { id: 'tt-2', name: 'Campo', price: 25000, quantity: 100, available: 20 },
          { id: 'tt-3', name: 'VIP', price: 40000, quantity: 50, available: 3 },
          { id: 'tt-4', name: 'Pullman', price: 30000, quantity: 10, available: 0 },
        ],
      },
    })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    const cardOf = (name) => screen.getByRole('heading', { name }).closest('.ticket-type-row')

    // 21% left: no notice at all.
    expect(within(cardOf('Platea')).queryByText(/últimas disponibles/i)).not.toBeInTheDocument()
    // Exactly 20% and below: the low-stock notice.
    expect(within(cardOf('Campo')).getByText('Últimas disponibles')).toBeInTheDocument()
    expect(within(cardOf('VIP')).getByText('Últimas disponibles')).toBeInTheDocument()
    // Sold out keeps its own state instead of the low-stock notice.
    expect(within(cardOf('Pullman')).getByText('Sin stock')).toBeInTheDocument()
    expect(within(cardOf('Pullman')).queryByText(/últimas disponibles/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\d+\s+disponibles/i)).not.toBeInTheDocument()
  })

  it('renders the ticket types in a focusable horizontal scroll region', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    const carousel = screen.getByRole('group', { name: /tipos de entrada/i })
    expect(carousel).toHaveAttribute('tabindex', '0')
    // The radios live inside the scroll region (no ticket is orphaned from it).
    expect(within(carousel).getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    expect(within(carousel).getByRole('radio', { name: /campo/i })).toBeInTheDocument()
  })

  it('shows loading state while fetching', () => {
    mockGet.mockImplementation(() => new Promise(() => {}))

    renderWithQueryClient(<EventDetail />)

    expect(screen.getByText(/cargando evento/i)).toBeInTheDocument()
  })

  it('shows error state for a non-existent event', async () => {
    mockGet.mockRejectedValue({ response: { status: 404 } })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByText(/el evento no existe o no est[aá] disponible/i)).toBeInTheDocument()
    })
  })

  it('shows error state with retry button for generic failures', async () => {
    mockGet.mockRejectedValue({
      response: { data: { error: { message: 'Error de servidor' } } },
    })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByText(/error de servidor/i)).toBeInTheDocument()
    })

    mockGet.mockResolvedValue({ data: mockEvent })
    await userEvent.click(screen.getByRole('button', { name: /reintentar/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /recital de rock nacional/i })).toBeInTheDocument()
    })
  })

  it('selects a ticket type and adjusts quantity', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    await userEvent.click(screen.getByRole('radio', { name: /platea/i }))

    const selectedRow = screen.getByRole('heading', { name: /platea/i }).closest('.ticket-type-row')
    const [decreaseButton, increaseButton] = selectedRow.querySelectorAll('button')
    const quantityDisplay = selectedRow.querySelector('span[aria-live="polite"]')

    expect(quantityDisplay).toHaveTextContent('1')

    await userEvent.click(increaseButton)
    expect(quantityDisplay).toHaveTextContent('2')

    await userEvent.click(increaseButton)
    expect(quantityDisplay).toHaveTextContent('3')

    await userEvent.click(decreaseButton)
    expect(quantityDisplay).toHaveTextContent('2')
  })

  it('disables increment when reaching available quantity', async () => {
    mockGet.mockResolvedValue({
      data: {
        ...mockEvent,
        ticketTypes: [{ id: 'tt-3', name: 'VIP', price: 50000, quantity: 2, available: 2 }],
      },
    })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /vip/i })).toBeInTheDocument()
    })

    await userEvent.click(screen.getByRole('radio', { name: /vip/i }))

    const selectedRow = screen.getByRole('heading', { name: /vip/i }).closest('.ticket-type-row')
    const [, increaseButton] = selectedRow.querySelectorAll('button')

    await userEvent.click(increaseButton)
    await userEvent.click(increaseButton)

    expect(increaseButton).toBeDisabled()
  })

  it('shows the subtotal, the 10% service fee and the total before reserving', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    await userEvent.click(screen.getByRole('radio', { name: /platea/i }))
    const selectedRow = screen.getByRole('heading', { name: /platea/i }).closest('.ticket-type-row')
    const [, increaseButton] = selectedRow.querySelectorAll('button')
    await userEvent.click(increaseButton)

    // 2 × $15.000 = $30.000 + 10% ($3.000) = $33.000
    const summary = screen.getByRole('region', { name: /resumen de compra/i })
    expect(within(summary).getByText('Subtotal')).toBeInTheDocument()
    expect(within(summary).getByText(/\$\s*30\.000/)).toBeInTheDocument()
    // Buyers see only the fee amount, never the percentage.
    expect(within(summary).getByText('Cargo por servicio')).toBeInTheDocument()
    expect(within(summary).queryByText(/%/)).not.toBeInTheDocument()
    expect(within(summary).getByText(/\$\s*3\.000/)).toBeInTheDocument()
    expect(within(summary).getByText('Total')).toBeInTheDocument()
    expect(within(summary).getByText(/\$\s*33\.000/)).toBeInTheDocument()
  })

  it('navigates to checkout with a single selection when clicking reserve', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    await userEvent.click(screen.getByRole('radio', { name: /platea/i }))

    const selectedRow = screen.getByRole('heading', { name: /platea/i }).closest('.ticket-type-row')
    const [, increaseButton] = selectedRow.querySelectorAll('button')
    await userEvent.click(increaseButton)
    await userEvent.click(increaseButton)

    const reserveButton = screen.getByRole('button', { name: /reservar entradas/i })
    await userEvent.click(reserveButton)

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/checkout', {
        state: expect.objectContaining({
          eventId: 'event-1',
          eventName: 'Recital de Rock Nacional',
          eventDate: '2026-08-15T21:00:00Z',
          eventLocation: 'Estadio Luna Park, Buenos Aires',
          eventImageUrl: 'https://example.com/rock.jpg',
          totalTickets: 3,
          subtotal: 45000,
          serviceFeePercentage: 10,
          serviceFee: 4500,
          totalPrice: 49500,
          selection: {
            ticketTypeId: 'tt-1',
            name: 'Platea',
            price: 15000,
            quantity: 3,
          },
        }),
      })
    })
  })

  it('disables reserve button when no ticket type is selected', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    const reserveButton = screen.getByRole('button', { name: /reservar entradas/i })
    expect(reserveButton).toBeDisabled()
  })

  it('explains how to buy another ticket type and keeps the current selection when choosing a different one', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    await userEvent.click(screen.getByRole('radio', { name: /platea/i }))
    const plateaRow = screen.getByRole('heading', { name: /platea/i }).closest('.ticket-type-row')
    const [, increaseButton] = plateaRow.querySelectorAll('button')
    await userEvent.click(increaseButton)

    await userEvent.click(screen.getByRole('radio', { name: /campo/i }))

    const notice = screen.getByRole('alert')
    expect(notice).toHaveTextContent('¿Querés comprar entradas para otro sector?')
    expect(notice).toHaveTextContent(
      'Para adquirir entradas de un sector diferente, finalizá esta compra y luego volvé a ingresar a TicketStart para seleccionar el otro sector'
    )

    // The in-progress purchase is untouched: Platea stays chosen with its quantity.
    expect(screen.getByRole('radio', { name: /platea/i })).toBeChecked()
    expect(screen.getByRole('radio', { name: /campo/i })).not.toBeChecked()
    expect(plateaRow.querySelector('span[aria-live="polite"]')).toHaveTextContent('2')
    expect(screen.getByText(/2 × platea/i)).toBeInTheDocument()
    expect(screen.queryByText(/× campo/i)).toBeNull()

    // Dismissing the notice still keeps the selection.
    await userEvent.click(within(notice).getByRole('button', { name: /entendido/i }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText(/2 × platea/i)).toBeInTheDocument()
  })

  it('shows the admission conditions in buyer-friendly language before the tickets', async () => {
    mockGet.mockResolvedValue({
      data: {
        ...mockEvent,
        admissionConditions: {
          minimumAge: 16,
          minorsAllowed: true,
          minorsMustBeAccompanied: true,
          idRequired: true,
          otherConditions: 'No se permite el ingreso con mascotas.',
        },
      },
    })

    renderWithQueryClient(<EventDetail />)

    const section = await screen.findByRole('region', { name: /condiciones de ingreso/i })
    expect(section).toHaveTextContent('Edad mínima de ingreso: 16 años')
    expect(section).toHaveTextContent('Los menores deben ingresar acompañados por un adulto')
    expect(section).toHaveTextContent('Presentá tu DNI en el ingreso')
    expect(section).toHaveTextContent('No se permite el ingreso con mascotas.')

    const ticketsHeading = screen.getByRole('heading', { name: /^entradas$/i })
    expect(section.compareDocumentPosition(ticketsHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows "Solo mayores de 18 años" for adults-only events', async () => {
    mockGet.mockResolvedValue({
      data: {
        ...mockEvent,
        admissionConditions: {
          minimumAge: null,
          minorsAllowed: false,
          minorsMustBeAccompanied: false,
          idRequired: false,
          otherConditions: null,
        },
      },
    })

    renderWithQueryClient(<EventDetail />)

    const section = await screen.findByRole('region', { name: /condiciones de ingreso/i })
    expect(section).toHaveTextContent('Solo mayores de 18 años')
  })

  it('omits the admission section when the event has no restrictions', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await screen.findByRole('radio', { name: /platea/i })
    expect(screen.queryByRole('region', { name: /condiciones de ingreso/i })).toBeNull()
  })

  it('carries the admission conditions into the checkout', async () => {
    const admissionConditions = {
      minimumAge: null,
      minorsAllowed: true,
      minorsMustBeAccompanied: false,
      idRequired: true,
      otherConditions: null,
    }
    mockGet.mockResolvedValue({ data: { ...mockEvent, admissionConditions } })

    renderWithQueryClient(<EventDetail />)

    await userEvent.click(await screen.findByRole('radio', { name: /platea/i }))
    const reserve = screen.getByRole('button', { name: /reservar entradas/i })
    await waitFor(() => expect(reserve).toBeEnabled())
    await userEvent.click(reserve)

    expect(mockNavigate).toHaveBeenCalledWith(
      '/checkout',
      expect.objectContaining({ state: expect.objectContaining({ admissionConditions }) })
    )
  })

  it('lets the buyer pick another ticket type without the notice once the current one is cleared', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    await userEvent.click(screen.getByRole('radio', { name: /platea/i }))
    const plateaRow = screen.getByRole('heading', { name: /platea/i }).closest('.ticket-type-row')
    const [decreaseButton] = plateaRow.querySelectorAll('button')
    await userEvent.click(decreaseButton)

    await userEvent.click(screen.getByRole('radio', { name: /campo/i }))

    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText(/1 × campo/i)).toBeInTheDocument()
  })

  it('deselects a ticket type when decrementing to zero', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /platea/i })).toBeInTheDocument()
    })

    await userEvent.click(screen.getByRole('radio', { name: /platea/i }))

    const selectedRow = screen.getByRole('heading', { name: /platea/i }).closest('.ticket-type-row')
    const [decreaseButton] = selectedRow.querySelectorAll('button')

    await userEvent.click(decreaseButton)

    expect(screen.getByText(/ninguna/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reservar entradas/i })).toBeDisabled()
    expect(
      screen.getByRole('heading', { name: /platea/i }).closest('.ticket-type-row')
    ).toHaveTextContent(/elegir entrada/i)
  })

  it('renders back link to the event catalog', async () => {
    mockGet.mockResolvedValue({ data: mockEvent })

    renderWithQueryClient(<EventDetail />)

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /volver al cat[aá]logo/i })).toHaveAttribute(
        'href',
        '/events'
      )
    })
  })
})
