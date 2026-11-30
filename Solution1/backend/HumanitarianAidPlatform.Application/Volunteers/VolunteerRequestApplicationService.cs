
using HumanitarianAidPlatform.Application.Requests;
using HumanitarianAidPlatform.Application.Notifications;
using HumanitarianAidPlatform.Domain.Entities.Requests;
using HumanitarianAidPlatform.Domain.Entities.Volunteers;

namespace HumanitarianAidPlatform.Application.Volunteers;

public class VolunteerRequestApplicationService
    : IVolunteerRequestApplicationService
{
    private readonly IVolunteerRepository _volunteerRepository;
    private readonly IRequestRepository _requestRepository;
    private readonly IVolunteerRequestApplicationRepository _applicationRepository;
    private readonly INotificationService _notificationService;

    public VolunteerRequestApplicationService(
        IVolunteerRepository volunteerRepository,
        IRequestRepository requestRepository,
        IVolunteerRequestApplicationRepository applicationRepository,
        INotificationService notificationService)
    {
        _volunteerRepository = volunteerRepository;
        _requestRepository = requestRepository;
        _applicationRepository = applicationRepository;
        _notificationService = notificationService;
    }

    public async Task<bool> ApplyAsync(
        Guid volunteerId,
        Guid requestId,
        CancellationToken cancellationToken)
    {
        var volunteer = await _volunteerRepository.GetByIdAsync(volunteerId);

        if (volunteer is null || volunteer.Availability != "Available")
            return false;

        var request = await _requestRepository.GetByIdAsync(requestId);

        if (request is null || request.Status != RequestStatus.Approved)
            return false;

        var existingApplication =
            await _applicationRepository.GetByVolunteerAndRequestAsync(
                volunteerId,
                requestId,
                cancellationToken);

        if (existingApplication is not null)
            return false;

        var application = new VolunteerRequestApplication
        {
            Id = Guid.NewGuid(),
            VolunteerId = volunteerId,
            AssistanceRequestId = requestId,
            Status = "Pending",
            IsAssigned = false,
            AppliedAt = DateTime.UtcNow
        };

        await _applicationRepository.AddAsync(
            application,
            cancellationToken);

        return true;
    }

    public async Task<bool> ReviewAsync(
        Guid applicationId,
        string status,
        Guid reviewerUserId,
        CancellationToken cancellationToken)
    {
        if (status != "Approved" && status != "Rejected")
            return false;

        var application = await _applicationRepository.GetByIdAsync(
            applicationId,
            cancellationToken);

        if (application is null || application.Status != "Pending")
            return false;

        application.Status = status;
        application.ReviewedAt = DateTime.UtcNow;
        application.ReviewedByUserId = reviewerUserId;

        await _applicationRepository.UpdateAsync(
            application,
            cancellationToken);

        await _notificationService.SendAsync(
            new NotificationRequest
            {
                EventId = application.Id,
                Recipient = application.Volunteer.Email,
                Subject = $"Volunteer application {status}",
                Message = $"Your application for assistance request " +
                          $"{application.AssistanceRequestId} has been {status.ToLower()}."
            },
            cancellationToken);

        return true;
    }

    public async Task<List<VolunteerRequestApplicationDto>> GetByRequestIdAsync(
        Guid requestId,
        CancellationToken cancellationToken)
    {
        var applications =
            await _applicationRepository.GetByRequestIdAsync(
                requestId,
                cancellationToken);

        return applications.Select(application =>
            new VolunteerRequestApplicationDto(
                application.Id,
                application.VolunteerId,
                application.Volunteer.FullName,
                application.Volunteer.Skills,
                application.Volunteer.Availability,
                application.Status,
                application.AppliedAt
            )).ToList();
    }
}
