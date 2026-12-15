<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Enums\FamilyRequestStatus;
use App\Enums\LinkRequestStatus;
use App\Enums\ReportStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\SectionResource;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Models\User;
use App\Services\AbsenceCover;
use App\Services\AccessService;
use App\Services\FamilyRequestService;
use App\Services\GuardianLinkService;
use App\Services\SupportOversight;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /api/v1/overview
 *
 * The Administration overview's work queue (planning report v1.1, section 3):
 * what is waiting for this administrator, within what they may handle, with
 * when the oldest item started waiting. Counts only: no names and no student
 * rankings. A part the user has no capability for is null, not zero.
 */
class OverviewController extends Controller
{
    public function __construct(
        private readonly AccessService $access,
        private readonly GuardianLinkService $links,
        private readonly FamilyRequestService $requests,
        private readonly SupportOversight $support,
        private readonly AbsenceCover $cover,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'data' => [
                'cover' => $this->cover($user),
                'link_requests' => $this->linkRequests($user),
                'family_requests' => $this->familyRequests($user),
                'reports' => $this->reports($user),
                'support' => $this->support($user),
            ],
        ]);
    }

    /**
     * Lessons of absent teachers, from today on, that nobody covers yet.
     *
     * @return array{lessons: int, first_on: ?string}|null
     */
    private function cover(User $user): ?array
    {
        $sections = $this->access->sectionsFor($user, Capability::AssignmentsManage);

        return $sections === [] ? null : $this->cover->uncovered($sections);
    }

    /** @return array{waiting: int, oldest_at: ?string}|null */
    private function linkRequests(User $user): ?array
    {
        if (! $this->access->canAnywhere($user, Capability::GuardianLinksVerify)) {
            return null;
        }
        $pending = $this->links->visibleRequests($user)->where('status', LinkRequestStatus::Pending);

        return [
            'waiting' => (clone $pending)->count(),
            'oldest_at' => $this->time((clone $pending)->min('created_at')),
        ];
    }

    /**
     * New requests nobody has taken yet, and the ones this user is handling.
     * Requests someone else is handling are theirs to finish.
     *
     * @return array{new: int, mine: int, oldest_at: ?string}|null
     */
    private function familyRequests(User $user): ?array
    {
        if (! $this->access->canAnywhere($user, Capability::RequestsManage)) {
            return null;
        }
        $new = $this->requests->visibleTo($user)->where('status', FamilyRequestStatus::Submitted);
        $mine = $this->requests->visibleTo($user)->where('status', FamilyRequestStatus::InProgress)->where('owner_id', $user->id);

        return [
            'new' => (clone $new)->count(),
            'mine' => (clone $mine)->count(),
            'oldest_at' => $this->time(collect([(clone $new)->min('created_at'), (clone $mine)->min('created_at')])->filter()->min()),
        ];
    }

    /**
     * Submitted reports waiting for review or publication, one row per
     * section and exam period, oldest first.
     *
     * @return list<array<string, mixed>>|null
     */
    private function reports(User $user): ?array
    {
        $review = $this->access->sectionsFor($user, Capability::ReportsReview);
        $publish = $this->access->sectionsFor($user, Capability::ReportsPublish);
        if ($review === [] && $publish === []) {
            return null;
        }
        $sections = $review === null || $publish === null ? null : array_values(array_unique([...$review, ...$publish]));

        $groups = MonthlyReport::query()
            ->selectRaw('section_id, exam_period_id, COUNT(*) as submitted, MIN(submitted_at) as oldest_at')
            ->where('status', ReportStatus::Submitted)
            ->when($sections !== null, fn ($q) => $q->whereIn('section_id', $sections))
            ->groupBy('section_id', 'exam_period_id')
            ->orderBy('oldest_at')
            ->get();
        $sectionsById = Section::with('schoolClass', 'academicYear')->findMany($groups->pluck('section_id'))->keyBy('id');
        $periods = ExamPeriod::findMany($groups->pluck('exam_period_id'))->keyBy('id');

        return $groups->map(fn (MonthlyReport $group) => [
            'section' => new SectionResource($sectionsById[$group->section_id]),
            'exam_period' => ['id' => $group->exam_period_id, 'name' => $periods[$group->exam_period_id]->name],
            'submitted' => (int) $group->getAttribute('submitted'),
            'oldest_at' => $this->time($group->getAttribute('oldest_at')),
        ])->all();
    }

    /**
     * Support goals past their follow-up date, with the earliest such date.
     *
     * @return array{past_follow_up: int, earliest_follow_up_on: ?string}|null
     */
    private function support(User $user): ?array
    {
        if (! $this->access->canAnywhere($user, Capability::SupportManage)) {
            return null;
        }
        $past = $this->support->pastFollowUp($this->support->visibleTo($user));
        $earliest = (clone $past)->min('follow_up_on');

        return [
            'past_follow_up' => (clone $past)->count(),
            'earliest_follow_up_on' => $earliest === null ? null : substr((string) $earliest, 0, 10),
        ];
    }

    private function time(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        return ($value instanceof CarbonInterface ? $value : now()->parse($value))->toIso8601String();
    }
}
