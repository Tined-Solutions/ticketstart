namespace TicketeraOnline.Api.Models;

public class Event
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime Date { get; set; }
    public string Location { get; set; } = string.Empty;
    public string ImageUrl { get; set; } = string.Empty;
    public Guid OrganizerId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    /// <summary>
    /// EA-001: approval status of the event. New events start <see cref="EventStatus.Pending"/>;
    /// only <see cref="EventStatus.Approved"/> events surface in the buyer-facing catalog.
    /// DB default is Pending (0); the migration backfills pre-existing rows to Approved.
    /// </summary>
    public EventStatus Status { get; set; } = EventStatus.Pending;

    // ── Admission conditions, shown to buyers before they complete a purchase.
    //    The defaults mean "no restrictions". Validated by AdmissionConditionRules. ──

    /// <summary>Minimum age to enter (1–99), or null when there is none.</summary>
    public int? MinimumAge { get; set; }

    /// <summary>False when the event is adults-only (18+).</summary>
    public bool MinorsAllowed { get; set; } = true;

    /// <summary>Minors must attend with an adult. Only meaningful when minors are allowed.</summary>
    public bool MinorsMustBeAccompanied { get; set; }

    /// <summary>Attendees must show their DNI at the entrance.</summary>
    public bool IdRequired { get; set; }

    /// <summary>Free-text conditions set by the organizer (max 500 chars), or null.</summary>
    public string? OtherAdmissionConditions { get; set; }

    /// <summary>
    /// EHE-001: an event is expired when its start instant is strictly BEFORE
    /// <paramref name="asOf"/>. At the exact start instant (Date == asOf) the event
    /// is NOT expired — the predicate uses strict &lt;, not &lt;=. Pure function,
    /// no side effects; unit-testable in isolation.
    /// </summary>
    public bool IsExpired(DateTime asOf) => Date < asOf;

    // Navigation properties
    public User Organizer { get; set; } = null!;
    public ICollection<TicketType> TicketTypes { get; set; } = new List<TicketType>();
    public ICollection<Ticket> Tickets { get; set; } = new List<Ticket>();
}
