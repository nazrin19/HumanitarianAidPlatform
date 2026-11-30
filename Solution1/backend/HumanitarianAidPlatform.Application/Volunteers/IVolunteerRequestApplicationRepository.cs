using HumanitarianAidPlatform.Domain.Entities.Volunteers;

namespace HumanitarianAidPlatform.Application.Volunteers;

public interface IVolunteerRequestApplicationRepository
{
    Task AddAsync(
        VolunteerRequestApplication application,
        CancellationToken cancellationToken);

    Task<VolunteerRequestApplication?> GetByIdAsync(
        Guid applicationId,
        CancellationToken cancellationToken);

    Task<VolunteerRequestApplication?> GetByVolunteerAndRequestAsync(
        Guid volunteerId,
        Guid requestId,
        CancellationToken cancellationToken);

    Task<List<VolunteerRequestApplication>> GetByRequestIdAsync(
        Guid requestId,
        CancellationToken cancellationToken);

    Task UpdateAsync(
        VolunteerRequestApplication application,
        CancellationToken cancellationToken);
}