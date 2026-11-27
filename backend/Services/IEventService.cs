using TicketeraOnline.Api.Models;

namespace TicketeraOnline.Api.Services;

/// <summary>
/// Service interface for event management operations.
/// Handles event CRUD operations with ownership validation and ticket availability calculations.
/// </summary>
public interface IEventService
{
    /// <summary>
    /// Creates a new event and assigns ownership to the specified organizer.
    /// </summary>
    /// <param name="request">Event creation request containing event details and ticket types</param>
    /// <param name="organizerId">ID of the user creating the event (becomes the owner)</param>
    /// <returns>The created event with all details</returns>
    Task<Event> CreateEventAsync(CreateEventRequest request, Guid organizerId);

    /// <summary>
    /// Retrieves an event by ID with ticket availability calculation.
    /// Availability = ticket type quantity - sold tickets.
    /// </summary>
    /// <param name="eventId">ID of the event to retrieve</param>
    /// <param name="includeExpired">
    /// When false (default), expired events are hidden from the caller — the query
    /// filters to future-dated events (EHE-003). Pass true from role-gated
    /// management paths (EventOwnership / RequireScanAccessRole) so organizers, staff
    /// and admins keep full access to past events (EHE-006/007).
    /// </param>
    /// <returns>The event with calculated ticket availability, or null if not found</returns>
    Task<EventWithAvailability?> GetEventByIdAsync(Guid eventId, bool includeExpired = false);

    /// <summary>
    /// Retrieves all published events with ticket availability calculations.
    /// </summary>
    /// <returns>List of all events with availability information</returns>
    Task<IEnumerable<EventWithAvailability>> GetAllPublishedEventsAsync();

    /// <summary>
    /// Retrieves the events the staff QR scanner can validate tickets for
    /// (EHE-007): future events that start within
    /// <see cref="EventService.ScanChooserWindowDays"/> days, plus events that
    /// ended within the QR validation window
    /// (<see cref="TicketService.ValidationWindowHours"/> hours). Ordered with
    /// future events first (ascending by date), then ended events descending
    /// (most recently ended first). This is a hard technical rule independent of
    /// the HideExpiredEvents feature flag.
    /// </summary>
    /// <returns>List of scannable events with availability information</returns>
    Task<IEnumerable<EventWithAvailability>> GetScannableEventsAsync();

    /// <summary>
    /// Updates an event. Admin-only: once created, an organizer changes their event
    /// only through Ticket-Start support (the owner is NOT allowed).
    /// </summary>
    /// <param name="eventId">ID of the event to update</param>
    /// <param name="request">Update request containing modified event details</param>
    /// <param name="userId">ID of the user attempting the update</param>
    /// <param name="userRole">Role of the user attempting the update</param>
    /// <returns>The updated event</returns>
    /// <exception cref="UnauthorizedAccessException">Thrown when the user is not an Admin (editing is Admin-only, owner included)</exception>
    /// <exception cref="KeyNotFoundException">Thrown when event is not found</exception>
    Task<Event> UpdateEventAsync(Guid eventId, UpdateEventRequest request, Guid userId, UserRole userRole);

    /// <summary>
    /// Deletes an event with image cleanup (ED-001: Admin-only authority).
    /// Only users with the Admin role can delete events — organizers are rejected
    /// for ANY event regardless of status or age. The check runs before the
    /// finalized-event guard, so an organizer never receives 409 from delete.
    /// </summary>
    /// <param name="eventId">ID of the event to delete</param>
    /// <param name="userId">ID of the user attempting the deletion (logging only)</param>
    /// <param name="userRole">Role of the user attempting the deletion</param>
    /// <exception cref="UnauthorizedAccessException">Thrown when the user is not an Admin (ED-001)</exception>
    /// <exception cref="KeyNotFoundException">Thrown when event is not found</exception>
    Task DeleteEventAsync(Guid eventId, Guid userId, UserRole userRole);

    /// <summary>
    /// Uploads an event image to Cloudflare R2 storage.
    /// Validates image file type (JPEG, PNG, WebP) and size (max 5MB).
    /// Generates a unique GUID-based identifier for the image.
    /// </summary>
    /// <param name="imageStream">Stream containing the image data</param>
    /// <param name="fileName">Original filename of the image</param>
    /// <param name="contentType">MIME type of the image</param>
    /// <returns>The public URL of the uploaded image in R2 storage</returns>
    /// <exception cref="ArgumentException">Thrown when image validation fails (invalid type or size)</exception>
    Task<string> UploadEventImageAsync(Stream imageStream, string fileName, string contentType);

    /// <summary>
    /// Increments an existing TicketType.Quantity under SELECT...FOR UPDATE. Mirrors ReservationService.
    /// </summary>
    /// <param name="eventId">ID of the event owning the ticket type</param>
    /// <param name="ticketTypeId">ID of the ticket type to increment</param>
    /// <param name="additionalQuantity">Positive quantity to add to the existing stock (≤ MaxAdditionalStock)</param>
    /// <returns>The updated ticket type with recomputed availability</returns>
    /// <exception cref="KeyNotFoundException">Event or ticket type not found, or EventId mismatch.</exception>
    /// <exception cref="ArgumentException">additionalQuantity <= 0 or > MaxAdditionalStock.</exception>
    Task<TicketTypeWithAvailability> AddTicketStockAsync(Guid eventId, Guid ticketTypeId, int additionalQuantity);

    /// <summary>
    /// Creates a new TicketType on an existing event (transaction-only, no row lock).
    /// </summary>
    /// <param name="eventId">ID of the event to attach the new ticket type to</param>
    /// <param name="name">Ticket type name (non-empty, trimmed, ≤ 100 chars)</param>
    /// <param name="price">Ticket price (≥ 0)</param>
    /// <param name="quantity">Initial stock quantity (&gt; 0 and ≤ MaxTicketQuantityPerOperation)</param>
    /// <returns>The created ticket type with recomputed availability</returns>
    /// <exception cref="KeyNotFoundException">Event not found.</exception>
    /// <exception cref="ArgumentException">Invalid name/price/quantity.</exception>
    Task<TicketTypeWithAvailability> AddTicketTypeAsync(Guid eventId, string name, decimal price, int quantity);

    /// <summary>
    /// ATE-001/ATE-002: atomically replaces the COMPLETE ticket-type list of a
    /// pre-approval event (Pending/Rejected without commercial history). Types present
    /// on the event but absent from the payload are deleted; supplied ids are updated;
    /// id-less items are inserted. Guards run in pinned order: event exists →
    /// <c>EventFinalizedGuard.EnsureMutable</c> (PEM-001) → eligibility/history
    /// (ATE-002/003) → payload validation (ATE-004) → id references (ATE-005). Returns
    /// the recomputed availability list (ATE-006).
    /// </summary>
    /// <param name="eventId">ID of the event whose ticket types are replaced</param>
    /// <param name="request">The complete desired ticket-type list</param>
    /// <returns>The resulting ticket types with recomputed availability</returns>
    /// <exception cref="KeyNotFoundException">Event not found.</exception>
    /// <exception cref="EventFinalizedException">Past event (PEM-001).</exception>
    /// <exception cref="TicketTypesNotEditableException">Approved event (ATE-002).</exception>
    /// <exception cref="TicketTypesReferencedException">Commercial history exists (ATE-003).</exception>
    /// <exception cref="ArgumentException">Invalid payload or foreign id (ATE-004/005).</exception>
    Task<IReadOnlyList<TicketTypeWithAvailability>> ReplaceTicketTypesAsync(Guid eventId, ReplaceTicketTypesRequest request);
}

/// <summary>
/// Request body for incrementing the stock of an existing ticket type.
/// </summary>
public record AddTicketStockRequest(int AdditionalQuantity);

/// <summary>
/// Request body for creating a new ticket type on an existing event.
/// </summary>
public record AddTicketTypeRequest(string Name, decimal Price, int Quantity);

/// <summary>
/// ATE-001: request body for the atomic full replacement of an event's ticket
/// types. The list is COMPLETE — types present on the event but absent from the
/// payload MUST be deleted.
/// </summary>
public sealed class ReplaceTicketTypesRequest
{
    public List<ReplaceTicketTypeRequest> TicketTypes { get; set; } = new();
}

/// <summary>
/// ATE-001: one item of the replacement payload. A null <c>Id</c> inserts a new
/// type; a supplied id updates the matching existing type of the target event.
/// </summary>
public sealed record ReplaceTicketTypeRequest(Guid? Id, string Name, decimal Price, int Quantity);

/// <summary>
/// Request model for creating a new event.
/// </summary>
public class CreateEventRequest
{
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime Date { get; set; }
    public string Location { get; set; } = string.Empty;
    public string ImageUrl { get; set; } = string.Empty;
    public List<CreateTicketTypeRequest> TicketTypes { get; set; } = new();

    /// <summary>Admission conditions; null means "no restrictions".</summary>
    public AdmissionConditionsRequest? AdmissionConditions { get; set; }
}

/// <summary>
/// Admission conditions sent when creating or updating an event. The defaults
/// mean "no restrictions".
/// </summary>
public class AdmissionConditionsRequest
{
    public int? MinimumAge { get; set; }
    public bool MinorsAllowed { get; set; } = true;
    public bool MinorsMustBeAccompanied { get; set; }
    public bool IdRequired { get; set; }
    public string? OtherConditions { get; set; }
}

/// <summary>Admission conditions exposed to buyers on the event detail.</summary>
public class AdmissionConditionsResponse
{
    public int? MinimumAge { get; set; }
    public bool MinorsAllowed { get; set; } = true;
    public bool MinorsMustBeAccompanied { get; set; }
    public bool IdRequired { get; set; }
    public string? OtherConditions { get; set; }
}

/// <summary>
/// Request model for creating a ticket type within an event.
/// </summary>
public class CreateTicketTypeRequest
{
    public string Name { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public int Quantity { get; set; }
}

/// <summary>
/// Request model for updating an existing event.
/// </summary>
public class UpdateEventRequest
{
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime Date { get; set; }
    public string Location { get; set; } = string.Empty;
    /// <summary>
    /// Image URL semantics: null (omitted) preserves the existing image,
    /// an empty string clears it, a value replaces it. Never wipe the image
    /// just because a text edit did not include it.
    /// </summary>
    public string? ImageUrl { get; set; }

    /// <summary>
    /// Admission conditions: null (omitted) preserves the current ones; a value
    /// replaces them entirely.
    /// </summary>
    public AdmissionConditionsRequest? AdmissionConditions { get; set; }
}

/// <summary>
/// Response model for events with calculated ticket availability.
/// </summary>
public class EventWithAvailability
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
    public List<TicketTypeWithAvailability> TicketTypes { get; set; } = new();

    /// <summary>Admission conditions to show buyers before they purchase.</summary>
    public AdmissionConditionsResponse AdmissionConditions { get; set; } = new();

    /// <summary>
    /// EA-007: approval status, serialized as "Pending"/"Approved"/"Rejected"
    /// (per-enum <see cref="System.Text.Json.Serialization.JsonStringEnumConverter"/>).
    /// </summary>
    public EventStatus Status { get; set; }
}

/// <summary>
/// Ticket type with calculated availability.
/// Availability = Quantity - Sold Tickets
/// </summary>
public class TicketTypeWithAvailability
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public int Quantity { get; set; }
    public int Available { get; set; }
}
