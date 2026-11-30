using HumanitarianAidPlatform.Api.Extensions;
using HumanitarianAidPlatform.Application.Volunteers;
using HumanitarianAidPlatform.Domain.Entities.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HumanitarianAidPlatform.Api.Controllers;

[ApiController]
[Route("api/volunteer-dashboard")]
[Authorize(Roles = RoleNames.Volunteer)]
public sealed class VolunteerDashboardController : ControllerBase
{
    private readonly IVolunteerDashboardService _service;

    public VolunteerDashboardController(IVolunteerDashboardService service)
    {
        _service = service;
    }

    [HttpGet("me")]
    [ProducesResponseType(typeof(VolunteerDashboardDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<VolunteerDashboardDto>> GetMine(
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        var dashboard = await _service.GetMineAsync(
            userId.Value,
            cancellationToken);

        return dashboard is null ? NotFound() : Ok(dashboard);
    }
}