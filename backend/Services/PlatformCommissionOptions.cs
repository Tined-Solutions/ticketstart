namespace TicketeraOnline.Api.Services;

/// <summary>
/// Platform commission retained from the organizer's ticket revenue. Bound to the
/// <c>PlatformCommission</c> configuration section, which is REQUIRED at startup
/// (fail-fast in Program.cs) so the commission is never silently 0.
///
/// The organizer only ever sees the resulting net payout (revenue minus the
/// commission); the percentage itself is never exposed to organizers.
/// </summary>
public class PlatformCommissionOptions
{
    public const string SectionName = "PlatformCommission";

    /// <summary>Commission percentage over the organizer revenue (e.g. 5 = 5%). Range 0–100.</summary>
    public decimal Percentage { get; set; }

    /// <summary>
    /// Organizer net payout for a given revenue: revenue minus the commission,
    /// with the commission rounded to cents (midpoint away from zero), the same
    /// rounding rule as <see cref="ServiceFeeOptions.Calculate(decimal, decimal)"/>.
    /// </summary>
    public static decimal NetPayout(decimal revenue, decimal percentage) =>
        revenue - Math.Round(revenue * percentage / 100m, 2, MidpointRounding.AwayFromZero);

    public decimal NetPayout(decimal revenue) => NetPayout(revenue, Percentage);
}
