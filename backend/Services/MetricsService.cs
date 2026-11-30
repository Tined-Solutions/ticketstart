using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using TicketeraOnline.Api.Data;
using TicketeraOnline.Api.Models;

namespace TicketeraOnline.Api.Services;

/// <summary>
/// Service implementation for calculating organizer dashboard metrics.
/// Performs real-time calculations based on current ticket, reservation, and event data.
/// </summary>
public class MetricsService : IMetricsService
{
    private readonly ApplicationDbContext _context;
    private readonly ILogger<MetricsService> _logger;
    private readonly PlatformCommissionOptions _commission;

    /// <param name="commissionOptions">
    /// Platform commission deducted from organizer revenue. Optional only so unit
    /// tests can omit it (0%); production registration is fail-fast in Program.cs.
    /// </param>
    public MetricsService(
        ApplicationDbContext context,
        ILogger<MetricsService> logger,
        IOptions<PlatformCommissionOptions>? commissionOptions = null)
    {
        _context = context;
        _logger = logger;
        _commission = commissionOptions?.Value ?? new PlatformCommissionOptions();
    }

    /// <summary>
    /// Calculates metrics for a single event in real-time.
    /// </summary>
    public async Task<EventMetrics?> GetEventMetricsAsync(Guid eventId)
    {
        _logger.LogInformation("Calculating metrics for event {EventId}", eventId);

        var eventEntity = await _context.Events
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == eventId);

        if (eventEntity == null)
        {
            _logger.LogWarning("Event {EventId} not found for metrics calculation", eventId);
            return null;
        }

        var metrics = await CalculateMetricsAsync(eventEntity);

        _logger.LogInformation(
            "Metrics for event {EventId}: Sold={TicketsSold}, Revenue={TotalRevenue}, Remaining={RemainingInventory}, Scanned={TicketsScanned}",
            eventId, metrics.TicketsSold, metrics.TotalRevenue, metrics.RemainingInventory, metrics.TicketsScanned);

        return metrics;
    }

    /// <summary>
    /// Calculates metrics for all events owned by the specified organizer.
    /// Uses consolidated GroupBy projections — one query per aggregate dimension
    /// (tickets, inventory, reservations, charged money, refunded money) instead of
    /// per-event N+1 loops.
    /// </summary>
    public async Task<IEnumerable<EventMetrics>> GetOrganizerMetricsAsync(Guid organizerId)
    {
        _logger.LogInformation("Calculating metrics for organizer {OrganizerId}", organizerId);

        var events = await _context.Events
            .AsNoTracking()
            .Where(e => e.OrganizerId == organizerId)
            .OrderBy(e => e.Date)
            .ToListAsync();

        if (events.Count == 0)
        {
            _logger.LogInformation("No events found for organizer {OrganizerId}", organizerId);
            return Enumerable.Empty<EventMetrics>();
        }

        var eventIds = events.Select(e => e.Id).ToList();

        // Single GroupBy query: ticket aggregates (sold, scanned) per event.
        // Refunded tickets are excluded from sold (APR-005); TicketsScanned is
        // unchanged because a refund is blocked when IsUsed (no overlap).
        var ticketAggregates = await _context.Tickets
            .AsNoTracking()
            .Where(t => eventIds.Contains(t.EventId) && !t.IsRefunded)
            .GroupBy(t => t.EventId)
            .Select(g => new
            {
                EventId = g.Key,
                TicketsSold = g.Count(),
                TicketsScanned = g.Count(t => t.IsUsed)
            })
            .ToListAsync();

        // APR-017: charged money per event — Σ Transaction.Amount for Approved|Refunded
        // transactions whose reservation is Confirmed. Same filters as
        // AdminPurchaseService.GetPurchasesAsync so the values match by construction.
        var chargedAggregates = await _context.Transactions
            .AsNoTracking()
            .Join(
                _context.Reservations
                    .AsNoTracking()
                    .Where(r => eventIds.Contains(r.EventId) && r.Status == ReservationStatus.Confirmed),
                t => t.ReservationId,
                r => r.Id,
                (t, r) => new { r.EventId, t.Amount, t.Status })
            .Where(x => x.Status == TransactionStatus.Approved || x.Status == TransactionStatus.Refunded)
            .GroupBy(x => x.EventId)
            .Select(g => new
            {
                EventId = g.Key,
                Charged = g.Sum(x => (decimal?)x.Amount) ?? 0m
            })
            .ToListAsync();

        // APR-017: refunded money per event — Σ Refunds.Amount for the same Confirmed
        // reservations. Both aggregates feed TotalRevenue = charged − refunded.
        var refundedAggregates = await _context.Refunds
            .AsNoTracking()
            .Join(
                _context.Reservations
                    .AsNoTracking()
                    .Where(r => eventIds.Contains(r.EventId) && r.Status == ReservationStatus.Confirmed),
                rf => rf.ReservationId,
                r => r.Id,
                (rf, r) => new { r.EventId, rf.Amount })
            .GroupBy(x => x.EventId)
            .Select(g => new
            {
                EventId = g.Key,
                Refunded = g.Sum(x => (decimal?)x.Amount) ?? 0m
            })
            .ToListAsync();

        // Single GroupBy query: inventory totals per event
        var inventoryAggregates = await _context.TicketTypes
            .AsNoTracking()
            .Where(tt => eventIds.Contains(tt.EventId))
            .GroupBy(tt => tt.EventId)
            .Select(g => new
            {
                EventId = g.Key,
                TotalInventory = g.Sum(tt => (int?)tt.Quantity) ?? 0
            })
            .ToListAsync();

        // Single GroupBy query: active reservations per event
        var reservationAggregates = await _context.Reservations
            .AsNoTracking()
            .Where(r => eventIds.Contains(r.EventId) &&
                        r.Status == ReservationStatus.Active &&
                        r.ExpiresAt > DateTime.UtcNow)
            .GroupBy(r => r.EventId)
            .Select(g => new
            {
                EventId = g.Key,
                ActiveReservations = g.Sum(r => (int?)r.Quantity) ?? 0
            })
            .ToListAsync();

        // Merge results: O(events) with O(1) lookups (dictionaries)
        var ticketLookup = ticketAggregates.ToDictionary(a => a.EventId);
        var inventoryLookup = inventoryAggregates.ToDictionary(a => a.EventId);
        var reservationLookup = reservationAggregates.ToDictionary(a => a.EventId);
        var chargedLookup = chargedAggregates.ToDictionary(a => a.EventId);
        var refundedLookup = refundedAggregates.ToDictionary(a => a.EventId);

        var metrics = events.Select(e =>
        {
            ticketLookup.TryGetValue(e.Id, out var t);
            inventoryLookup.TryGetValue(e.Id, out var inv);
            reservationLookup.TryGetValue(e.Id, out var res);
            chargedLookup.TryGetValue(e.Id, out var charged);
            refundedLookup.TryGetValue(e.Id, out var refunded);

            var ticketsSold = t?.TicketsSold ?? 0;
            var activeReservations = res?.ActiveReservations ?? 0;
            var totalInventory = inv?.TotalInventory ?? 0;

            // APR-017: money-based revenue — charged minus recorded refunds
            // (missing aggregate → 0). Never derived from TicketType.Price.
            // The organizer sees its net payout: the platform commission is deducted.
            var totalRevenue = _commission.NetPayout(
                (charged?.Charged ?? 0m) - (refunded?.Refunded ?? 0m));

            return new EventMetrics
            {
                Id = e.Id,
                EventId = e.Id,
                EventName = e.Name,
                EventDate = e.Date,
                TicketsSold = ticketsSold,
                TotalRevenue = totalRevenue,
                RemainingInventory = totalInventory - ticketsSold - activeReservations,
                TicketsScanned = t?.TicketsScanned ?? 0,
                // EA-007: organizer dashboard renders the moderation badge
                Status = e.Status
            };
        }).ToList();

        _logger.LogInformation("Retrieved consolidated metrics for {EventCount} events owned by organizer {OrganizerId}",
            metrics.Count, organizerId);

        return metrics;
    }

    /// <summary>
    /// Calculates admin-wide monetary metrics across ALL events (APR-017
    /// money-based semantics): Σ charged − Σ refunded, windowed by charge /
    /// refund / ticket-creation dates and optionally filtered by event
    /// lifecycle. Uses the exact same filters as GetOrganizerMetricsAsync; the
    /// admin figure is gross (before the platform commission), while the
    /// organizer revenue is the net payout after it.
    /// </summary>
    public async Task<AdminMonetaryMetrics> GetAdminMonetaryMetricsAsync(AdminMetricsFilter filter)
    {
        var now = DateTime.UtcNow;
        _logger.LogInformation(
            "Calculating admin monetary metrics (from {From}, to {To}, event state {EventState})",
            filter.From, filter.To, filter.EventState);

        var eventsQuery = _context.Events.AsNoTracking().AsQueryable();
        if (filter.EventState == "upcoming")
        {
            eventsQuery = eventsQuery.Where(e => e.Date >= now);
        }
        else if (filter.EventState == "past")
        {
            eventsQuery = eventsQuery.Where(e => e.Date < now);
        }

        var events = await eventsQuery.OrderBy(e => e.Date).ToListAsync();
        if (events.Count == 0)
        {
            return new AdminMonetaryMetrics();
        }

        var eventIds = events.Select(e => e.Id).ToList();

        // Charged money: Σ Transaction.Amount (and, separately, Σ ServiceFee) for
        // Approved|Refunded transactions of Confirmed reservations, windowed by
        // the charge date.
        var chargedQuery = _context.Transactions
            .AsNoTracking()
            .Join(
                _context.Reservations
                    .AsNoTracking()
                    .Where(r => eventIds.Contains(r.EventId) && r.Status == ReservationStatus.Confirmed),
                t => t.ReservationId,
                r => r.Id,
                (t, r) => new { r.EventId, t.Amount, t.ServiceFee, t.Status, t.CreatedAt })
            .Where(x => x.Status == TransactionStatus.Approved || x.Status == TransactionStatus.Refunded);

        if (filter.From.HasValue)
        {
            chargedQuery = chargedQuery.Where(x => x.CreatedAt >= filter.From.Value);
        }

        if (filter.To.HasValue)
        {
            chargedQuery = chargedQuery.Where(x => x.CreatedAt <= filter.To.Value);
        }

        var chargedAggregates = await chargedQuery
            .GroupBy(x => x.EventId)
            .Select(g => new
            {
                EventId = g.Key,
                Charged = g.Sum(x => (decimal?)x.Amount) ?? 0m,
                ServiceFee = g.Sum(x => (decimal?)x.ServiceFee) ?? 0m
            })
            .ToListAsync();

        // Refunded money: Σ Refunds.Amount (the recorded ledger), windowed by
        // the refund date; the row count is the operation count.
        var refundedQuery = _context.Refunds
            .AsNoTracking()
            .Join(
                _context.Reservations
                    .AsNoTracking()
                    .Where(r => eventIds.Contains(r.EventId) && r.Status == ReservationStatus.Confirmed),
                rf => rf.ReservationId,
                r => r.Id,
                (rf, r) => new { r.EventId, rf.Amount, rf.CreatedAt });

        if (filter.From.HasValue)
        {
            refundedQuery = refundedQuery.Where(x => x.CreatedAt >= filter.From.Value);
        }

        if (filter.To.HasValue)
        {
            refundedQuery = refundedQuery.Where(x => x.CreatedAt <= filter.To.Value);
        }

        var refundedAggregates = await refundedQuery
            .GroupBy(x => x.EventId)
            .Select(g => new
            {
                EventId = g.Key,
                Refunded = g.Sum(x => (decimal?)x.Amount) ?? 0m,
                Operations = g.Count()
            })
            .ToListAsync();

        // Tickets sold: non-refunded tickets created inside the same window
        // (APR-005: refunded tickets never count as sold).
        var ticketsQuery = _context.Tickets
            .AsNoTracking()
            .Where(t => eventIds.Contains(t.EventId) && !t.IsRefunded);

        if (filter.From.HasValue)
        {
            ticketsQuery = ticketsQuery.Where(t => t.CreatedAt >= filter.From.Value);
        }

        if (filter.To.HasValue)
        {
            ticketsQuery = ticketsQuery.Where(t => t.CreatedAt <= filter.To.Value);
        }

        var ticketAggregates = await ticketsQuery
            .GroupBy(t => t.EventId)
            .Select(g => new { EventId = g.Key, TicketsSold = g.Count() })
            .ToListAsync();

        // Merge results: O(events) with O(1) lookups (dictionaries).
        var chargedLookup = chargedAggregates.ToDictionary(a => a.EventId);
        var refundedLookup = refundedAggregates.ToDictionary(a => a.EventId);
        var ticketLookup = ticketAggregates.ToDictionary(a => a.EventId);

        var rows = events
            .Select(e =>
            {
                chargedLookup.TryGetValue(e.Id, out var charged);
                refundedLookup.TryGetValue(e.Id, out var refunded);
                ticketLookup.TryGetValue(e.Id, out var tickets);

                var chargedAmount = charged?.Charged ?? 0m;
                var refundedAmount = refunded?.Refunded ?? 0m;

                return new AdminEventMonetaryMetrics
                {
                    EventId = e.Id,
                    EventName = e.Name,
                    EventDate = e.Date,
                    IsPast = e.Date < now,
                    TicketsSold = tickets?.TicketsSold ?? 0,
                    Charged = chargedAmount,
                    Refunded = refundedAmount,
                    Net = chargedAmount - refundedAmount,
                    // Admin refunds never return the fee, so it is not netted.
                    ServiceFee = charged?.ServiceFee ?? 0m
                };
            })
            // Money view: biggest net first, ties by name for stable pagination.
            .OrderByDescending(r => r.Net)
            .ThenBy(r => r.EventName)
            .ToList();

        var result = new AdminMonetaryMetrics
        {
            Charged = rows.Sum(r => r.Charged),
            Refunded = rows.Sum(r => r.Refunded),
            Net = rows.Sum(r => r.Net),
            ServiceFee = rows.Sum(r => r.ServiceFee),
            TicketsSold = rows.Sum(r => r.TicketsSold),
            RefundOperations = refundedAggregates.Sum(a => a.Operations),
            Events = rows
        };

        _logger.LogInformation(
            "Admin monetary metrics calculated: {EventCount} events, charged {Charged}, refunded {Refunded}, net {Net}",
            rows.Count, result.Charged, result.Refunded, result.Net);

        return result;
    }

    /// <summary>
    /// Calculates metrics for a single event entity.
    /// </summary>
    private async Task<EventMetrics> CalculateMetricsAsync(Event eventEntity)
    {
        var eventId = eventEntity.Id;

        // Total tickets sold: confirmed tickets in the database for this event.
        // Refunded tickets do not count (APR-005).
        var ticketsSold = await _context.Tickets
            .AsNoTracking()
            .CountAsync(t => t.EventId == eventId && !t.IsRefunded);

        // APR-017: money-based revenue for this event — Σ charged transaction amounts
        // (Approved|Refunded) of its Confirmed reservations minus Σ recorded refunds
        // for those same reservations. Same filters as AdminPurchaseService so the
        // organizer figure equals the admin purchases "Neto" (APR-016).
        var charged = await _context.Transactions
            .AsNoTracking()
            .Join(
                _context.Reservations
                    .AsNoTracking()
                    .Where(r => r.EventId == eventId && r.Status == ReservationStatus.Confirmed),
                t => t.ReservationId,
                r => r.Id,
                (t, r) => t)
            .Where(t => t.Status == TransactionStatus.Approved || t.Status == TransactionStatus.Refunded)
            .SumAsync(t => (decimal?)t.Amount) ?? 0m;

        var refunded = await _context.Refunds
            .AsNoTracking()
            .Join(
                _context.Reservations
                    .AsNoTracking()
                    .Where(r => r.EventId == eventId && r.Status == ReservationStatus.Confirmed),
                rf => rf.ReservationId,
                r => r.Id,
                (rf, r) => rf)
            .SumAsync(rf => (decimal?)rf.Amount) ?? 0m;

        // Organizer net payout: platform commission deducted.
        var totalRevenue = _commission.NetPayout(charged - refunded);

        // Tickets scanned: tickets marked as used
        var ticketsScanned = await _context.Tickets
            .AsNoTracking()
            .CountAsync(t => t.EventId == eventId && t.IsUsed);

        // Total inventory across all ticket types for the event
        var totalInventory = await _context.TicketTypes
            .AsNoTracking()
            .Where(tt => tt.EventId == eventId)
            .SumAsync(tt => (int?)tt.Quantity) ?? 0;

        // Active reservations: non-expired reservations with Active status
        var activeReservations = await _context.Reservations
            .AsNoTracking()
            .Where(r => r.EventId == eventId &&
                        r.Status == ReservationStatus.Active &&
                        r.ExpiresAt > DateTime.UtcNow)
            .SumAsync(r => (int?)r.Quantity) ?? 0;

        var remainingInventory = totalInventory - ticketsSold - activeReservations;

        return new EventMetrics
        {
            Id = eventEntity.Id,
            EventId = eventEntity.Id,
            EventName = eventEntity.Name,
            EventDate = eventEntity.Date,
            TicketsSold = ticketsSold,
            TotalRevenue = totalRevenue,
            RemainingInventory = remainingInventory,
            TicketsScanned = ticketsScanned,
            // EA-007: organizer dashboard renders the moderation badge
            Status = eventEntity.Status
        };
    }
}
