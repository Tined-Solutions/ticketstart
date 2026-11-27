using TicketeraOnline.Api.Models;

namespace TicketeraOnline.Api.Services;

/// <summary>
/// Validation and mapping for per-event admission conditions. Validate before
/// mutating the entity so an invalid request never leaves a half-applied event.
/// </summary>
public static class AdmissionConditionRules
{
    public const int MinAge = 1;
    public const int MaxAge = 99;
    public const int AdultAge = 18;
    public const int OtherConditionsMaxLength = 500;

    /// <summary>
    /// Validates <paramref name="request"/> and returns a normalized copy (other
    /// conditions trimmed, blank → null). Null means "no restrictions".
    /// </summary>
    /// <exception cref="ArgumentException">The conditions are out of range or contradictory.</exception>
    public static AdmissionConditionsRequest Normalize(AdmissionConditionsRequest? request)
    {
        var conditions = request ?? new AdmissionConditionsRequest();

        if (conditions.MinimumAge is int age && (age < MinAge || age > MaxAge))
            throw new ArgumentException($"Minimum age must be between {MinAge} and {MaxAge}", nameof(request));

        if (!conditions.MinorsAllowed && conditions.MinimumAge is int adultAge && adultAge < AdultAge)
            throw new ArgumentException(
                $"Minimum age must be at least {AdultAge} when minors are not allowed", nameof(request));

        if (!conditions.MinorsAllowed && conditions.MinorsMustBeAccompanied)
            throw new ArgumentException(
                "Minors cannot require an adult companion when minors are not allowed", nameof(request));

        var other = string.IsNullOrWhiteSpace(conditions.OtherConditions)
            ? null
            : conditions.OtherConditions.Trim();
        if (other is { Length: > OtherConditionsMaxLength })
            throw new ArgumentException(
                $"Other admission conditions must be {OtherConditionsMaxLength} characters or fewer", nameof(request));

        return new AdmissionConditionsRequest
        {
            MinimumAge = conditions.MinimumAge,
            MinorsAllowed = conditions.MinorsAllowed,
            MinorsMustBeAccompanied = conditions.MinorsMustBeAccompanied,
            IdRequired = conditions.IdRequired,
            OtherConditions = other
        };
    }

    /// <summary>Copies already-normalized conditions onto the entity.</summary>
    public static void Apply(Event eventEntity, AdmissionConditionsRequest normalized)
    {
        eventEntity.MinimumAge = normalized.MinimumAge;
        eventEntity.MinorsAllowed = normalized.MinorsAllowed;
        eventEntity.MinorsMustBeAccompanied = normalized.MinorsMustBeAccompanied;
        eventEntity.IdRequired = normalized.IdRequired;
        eventEntity.OtherAdmissionConditions = normalized.OtherConditions;
    }

    public static AdmissionConditionsResponse ToResponse(Event eventEntity) => new()
    {
        MinimumAge = eventEntity.MinimumAge,
        MinorsAllowed = eventEntity.MinorsAllowed,
        MinorsMustBeAccompanied = eventEntity.MinorsMustBeAccompanied,
        IdRequired = eventEntity.IdRequired,
        OtherConditions = eventEntity.OtherAdmissionConditions
    };
}
