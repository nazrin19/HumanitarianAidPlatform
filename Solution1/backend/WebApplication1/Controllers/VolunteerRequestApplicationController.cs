
using HumanitarianAidPlatform.Api.Extensions;
using HumanitarianAidPlatform.Application.Volunteers;
using HumanitarianAidPlatform.Domain.Entities.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HumanitarianAidPlatform.Api.Controllers;

[ApiController]
[Route("api/volunteer-request-applications")]
[Authorize]
public class VolunteerRequestApplicationController : ControllerBase
{
    private readonly IVolunteerRequestApplicationService _service;
    private readonly IVolunteerRepository _volunteerRepository;

    public VolunteerRequestApplicationController(
        IVolunteerRequestApplicationService service,
        IVolunteerRepository volunteerRepository)
    {
        _service = service;
        _volunteerRepository = volunteerRepository;
    }

    // Volunteer submits an application.
    [HttpPost("{requestId:guid}/apply")]
    [Authorize(Roles = RoleNames.Volunteer)]
    public async Task<IActionResult> Apply(
        Guid requestId,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
            return Unauthorized();

        var volunteer = await _volunteerRepository.GetByUserIdAsync(
            userId.Value,
            cancellationToken);

        if (volunteer is null)
            return NotFound("Volunteer profile not found.");

        var applied = await _service.ApplyAsync(
            volunteer.Id,
            requestId,
            cancellationToken);

        if (!applied)
        {
            return BadRequest(
                "You cannot apply. The request may not be available, " +
                "you may not be available, or you may have already applied.");
        }

        return Ok(new
        {
            message = "Your application has been submitted successfully."
        });
    }

    // Coordinator views applicants for a request.
    [HttpGet("{requestId:guid}/applicants")]
    [Authorize(Roles = RoleNames.Coordinator + "," + RoleNames.Admin)]
    public async Task<IActionResult> GetApplicants(
        Guid requestId,
        CancellationToken cancellationToken)
    {
        var applications = await _service.GetByRequestIdAsync(
            requestId,
            cancellationToken);

        return Ok(applications);
    }

    // Coordinator approves or rejects an application.
    [HttpPut("{applicationId:guid}/review")]
    [Authorize(Roles = RoleNames.Coordinator + "," + RoleNames.Admin)]
    public async Task<IActionResult> Review(
        Guid applicationId,
        [FromBody] ReviewVolunteerApplicationDto dto,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
            return Unauthorized();

        var reviewed = await _service.ReviewAsync(
            applicationId,
            dto.Status,
            userId.Value,
            cancellationToken);

        if (!reviewed)
        {
            return BadRequest(
                "Application not found, already reviewed, or invalid status.");
        }

        return Ok(new
        {
            message = $"Application {dto.Status.ToLower()} successfully."
        });
    }
}
