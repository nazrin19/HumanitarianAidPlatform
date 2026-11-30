namespace HumanitarianAidPlatform.Application.Volunteers;

public sealed record VolunteerDashboardDto(
    Guid Id,
    string FullName,
    string? Skills,
    string Availability,
    string? Phone);