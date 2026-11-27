using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using Moq;
using TicketeraOnline.Api.Data;
using TicketeraOnline.Api.Models;
using TicketeraOnline.Api.Services;
using Xunit;

namespace TicketeraOnline.Api.Tests;

/// <summary>
/// Per-event admission conditions (minimum age, minors, adult companion, DNI,
/// free-text conditions): persisted on create/update, exposed to buyers on the
/// event detail, and validated for coherence.
/// </summary>
public class EventAdmissionConditionsTests : IDisposable
{
    private readonly ApplicationDbContext _context;
    private readonly EventService _eventService;

    public EventAdmissionConditionsTests()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;
        _context = new ApplicationDbContext(options);

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "CloudflareR2:BucketName", "test-bucket" },
                { "CloudflareR2:PublicUrl", "https://test.r2.dev" }
            })
            .Build();

        _eventService = new EventService(_context, new TestLogger<EventService>(), configuration,
            new Mock<IR2StorageClient>().Object, new Mock<IEventNotificationQueue>().Object, TimeProvider.System,
            Options.Create(new HideExpiredEventsOptions()));
    }

    public void Dispose()
    {
        _context.Database.EnsureDeleted();
        _context.Dispose();
    }

    private static CreateEventRequest NewCreateRequest(AdmissionConditionsRequest? conditions) => new()
    {
        Name = "Recital",
        Description = "Desc",
        Date = DateTime.UtcNow.AddDays(30),
        Location = "Estadio",
        ImageUrl = string.Empty,
        TicketTypes = new List<CreateTicketTypeRequest> { new() { Name = "General", Price = 100m, Quantity = 10 } },
        AdmissionConditions = conditions
    };

    private static UpdateEventRequest NewUpdateRequest(AdmissionConditionsRequest? conditions) => new()
    {
        Name = "Recital",
        Description = "Desc",
        Date = DateTime.UtcNow.AddDays(40),
        Location = "Estadio",
        AdmissionConditions = conditions
    };

    [Fact]
    public async Task CreateEvent_PersistsConditions_AndExposesThemOnTheEventDetail()
    {
        var created = await _eventService.CreateEventAsync(NewCreateRequest(new AdmissionConditionsRequest
        {
            MinimumAge = 16,
            MinorsAllowed = true,
            MinorsMustBeAccompanied = true,
            IdRequired = true,
            OtherConditions = "  No se permite el ingreso con mascotas.  "
        }), Guid.NewGuid());

        var details = await _eventService.GetEventByIdAsync(created.Id, includeExpired: true);

        Assert.NotNull(details);
        var c = details!.AdmissionConditions;
        Assert.Equal(16, c.MinimumAge);
        Assert.True(c.MinorsAllowed);
        Assert.True(c.MinorsMustBeAccompanied);
        Assert.True(c.IdRequired);
        Assert.Equal("No se permite el ingreso con mascotas.", c.OtherConditions);
    }

    [Fact]
    public async Task CreateEvent_WithoutConditions_DefaultsToNoRestrictions()
    {
        var created = await _eventService.CreateEventAsync(NewCreateRequest(null), Guid.NewGuid());

        var c = (await _eventService.GetEventByIdAsync(created.Id, includeExpired: true))!.AdmissionConditions;
        Assert.Null(c.MinimumAge);
        Assert.True(c.MinorsAllowed);
        Assert.False(c.MinorsMustBeAccompanied);
        Assert.False(c.IdRequired);
        Assert.Null(c.OtherConditions);
    }

    [Fact]
    public async Task CreateEvent_BlankOtherConditions_IsStoredAsNull()
    {
        var created = await _eventService.CreateEventAsync(
            NewCreateRequest(new AdmissionConditionsRequest { OtherConditions = "   " }), Guid.NewGuid());

        Assert.Null(created.OtherAdmissionConditions);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(100)]
    public async Task CreateEvent_MinimumAgeOutOfRange_Throws_AndSavesNothing(int age)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _eventService.CreateEventAsync(
            NewCreateRequest(new AdmissionConditionsRequest { MinimumAge = age }), Guid.NewGuid()));

        Assert.Empty(_context.Events);
    }

    [Fact]
    public async Task CreateEvent_AdultsOnlyWithMinimumAgeUnder18_Throws()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _eventService.CreateEventAsync(
            NewCreateRequest(new AdmissionConditionsRequest { MinorsAllowed = false, MinimumAge = 16 }), Guid.NewGuid()));
    }

    [Fact]
    public async Task CreateEvent_AdultsOnlyRequiringMinorsCompanion_Throws()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _eventService.CreateEventAsync(
            NewCreateRequest(new AdmissionConditionsRequest { MinorsAllowed = false, MinorsMustBeAccompanied = true }), Guid.NewGuid()));
    }

    [Fact]
    public async Task CreateEvent_OtherConditionsOver500Chars_Throws()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _eventService.CreateEventAsync(
            NewCreateRequest(new AdmissionConditionsRequest { OtherConditions = new string('x', 501) }), Guid.NewGuid()));
    }

    [Fact]
    public void Model_MinorsAllowedFalse_IsAlwaysWrittenOnInsert()
    {
        // The column defaults to true in the database. With the CLR default
        // (false) as sentinel, EF would omit an explicit false from the INSERT
        // and Postgres would store true — an adults-only event saved as open to
        // minors. The sentinel must be true so false is always sent.
        var property = _context.Model.FindEntityType(typeof(Event))!.FindProperty(nameof(Event.MinorsAllowed))!;

        Assert.Equal(true, property.Sentinel);
        Assert.Equal(true, property.GetDefaultValue());
    }

    [Fact]
    public async Task UpdateEvent_ReplacesConditions()
    {
        var created = await _eventService.CreateEventAsync(NewCreateRequest(new AdmissionConditionsRequest
        {
            IdRequired = true,
            OtherConditions = "Vieja condición"
        }), Guid.NewGuid());

        await _eventService.UpdateEventAsync(created.Id, NewUpdateRequest(new AdmissionConditionsRequest
        {
            MinorsAllowed = false,
            MinimumAge = 18
        }), Guid.NewGuid(), UserRole.Admin);

        var c = (await _eventService.GetEventByIdAsync(created.Id, includeExpired: true))!.AdmissionConditions;
        Assert.False(c.MinorsAllowed);
        Assert.Equal(18, c.MinimumAge);
        Assert.False(c.IdRequired);
        Assert.Null(c.OtherConditions);
    }

    [Fact]
    public async Task UpdateEvent_WhenConditionsOmitted_PreservesExistingConditions()
    {
        var created = await _eventService.CreateEventAsync(NewCreateRequest(new AdmissionConditionsRequest
        {
            IdRequired = true,
            MinimumAge = 13
        }), Guid.NewGuid());

        await _eventService.UpdateEventAsync(created.Id, NewUpdateRequest(null), Guid.NewGuid(), UserRole.Admin);

        var c = (await _eventService.GetEventByIdAsync(created.Id, includeExpired: true))!.AdmissionConditions;
        Assert.True(c.IdRequired);
        Assert.Equal(13, c.MinimumAge);
    }

    [Fact]
    public async Task UpdateEvent_InvalidConditions_Throws_AndKeepsPreviousValues()
    {
        var created = await _eventService.CreateEventAsync(
            NewCreateRequest(new AdmissionConditionsRequest { IdRequired = true }), Guid.NewGuid());

        await Assert.ThrowsAsync<ArgumentException>(() => _eventService.UpdateEventAsync(created.Id,
            NewUpdateRequest(new AdmissionConditionsRequest { MinimumAge = 150 }), Guid.NewGuid(), UserRole.Admin));

        var stored = await _context.Events.AsNoTracking().SingleAsync(e => e.Id == created.Id);
        Assert.True(stored.IdRequired);
        Assert.Null(stored.MinimumAge);
    }
}
