namespace HumanitarianAidPlatform.Application.Volunteers;

public sealed record VolunteerRequestApplicationDto(
    Guid ApplicationId,
    Guid VolunteerId,
    string VolunteerName,
    string? Skills,
    string Availability,
    string Status,
    DateTime AppliedAt);