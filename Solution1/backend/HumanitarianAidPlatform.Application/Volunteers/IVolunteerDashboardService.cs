namespace HumanitarianAidPlatform.Application.Volunteers;

public interface IVolunteerDashboardService
{
    Task<VolunteerDashboardDto?> GetMineAsync(
        Guid userId,
        CancellationToken cancellationToken);
}