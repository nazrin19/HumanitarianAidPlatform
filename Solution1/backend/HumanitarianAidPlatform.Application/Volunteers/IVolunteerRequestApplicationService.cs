namespace HumanitarianAidPlatform.Application.Volunteers;

public interface IVolunteerRequestApplicationService
{
    Task<bool> ApplyAsync(
        Guid volunteerId,
        Guid requestId,
        CancellationToken cancellationToken);

    Task<bool> ReviewAsync(
        Guid applicationId,
        string status,
        Guid reviewerUserId,
        CancellationToken cancellationToken);

    Task<List<VolunteerRequestApplicationDto>> GetByRequestIdAsync(
        Guid requestId,
        CancellationToken cancellationToken);
}