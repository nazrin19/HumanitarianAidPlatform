
using HumanitarianAidPlatform.Domain.Entities.Volunteers;

namespace HumanitarianAidPlatform.Application.Volunteers;

public sealed class VolunteerDashboardService : IVolunteerDashboardService
{
    private readonly IVolunteerRepository _repository;

    public VolunteerDashboardService(IVolunteerRepository repository)
    {
        _repository = repository;
    }

    public async Task<VolunteerDashboardDto?> GetMineAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var volunteer = await _repository.GetByUserIdAsync(
            userId,
            cancellationToken);

        if (volunteer is null)
            return null;

        return new VolunteerDashboardDto(
            volunteer.Id,
            volunteer.FullName,
            volunteer.Skills,
            volunteer.Availability,
            volunteer.Phone);
    }
}
