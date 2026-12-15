<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\FamilyRequestOutcome;
use App\Enums\FamilyRequestStatus;
use App\Enums\UserRole;
use App\Exceptions\CodedValidationException;
use App\Models\FamilyRequest;
use App\Models\Guardian;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Requests from families (planning report v1.1, section 5).
 *
 * - A guardian asks about a child they are linked to now, and sees only
 *   their own requests: another guardian of the same child does not.
 * - Administrators with `requests.manage` for the student's current section
 *   handle them. Someone takes a request and becomes its owner; only the
 *   owner resolves it. Taking over from someone else is deliberate.
 * - An administrator may hand a request to a teacher who teaches the student
 *   now (planning report v1.1, section 3, Teacher: "Family responses"). The
 *   teacher answers it or hands it back to the school, and can act on it
 *   only while they still teach the student.
 * - Resolving needs an outcome and a written response, so a decline always
 *   has a reason. It never changes a school record by itself: corrections are
 *   made on the record's own screen, with that screen's permissions.
 * - The audit log records each step, not what the family wrote.
 */
class FamilyRequestService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccessService $access,
        private readonly StudentCircle $circle,
    ) {}

    /**
     * Requests handed to this teacher, for students they still teach.
     *
     * @return Builder<FamilyRequest>
     */
    public function ownedByTeacher(User $teacher): Builder
    {
        return FamilyRequest::query()
            ->where('owner_id', $teacher->id)
            ->whereIn('student_id', $this->circle->studentsFor($teacher)->select('students.id'));
    }

    /** Teachers who teach the student now: the people a request can be handed to. @return \Illuminate\Support\Collection<int, User> */
    public function teachersFor(Student $student)
    {
        return $this->circle->members($student)->where('role', UserRole::Teacher->value)->pluck('user')->values();
    }

    /** Hand a request to a teacher who teaches the student now; they become its owner. */
    public function assign(FamilyRequest $request, User $teacher): FamilyRequest
    {
        if (! $this->teachersFor($request->student)->contains('id', $teacher->id)) {
            throw CodedValidationException::withCodes([
                'teacher' => ['family_request_teacher_not_allowed', 'Choose a teacher who teaches this student now.'],
            ]);
        }

        return $this->step($request, 'assigned', function (FamilyRequest $r) use ($teacher) {
            $r->status = FamilyRequestStatus::InProgress;
            $r->owner_id = $teacher->id;
            $r->taken_at = now();
        });
    }

    /** The teacher it was handed to gives it back to the school, unanswered. */
    public function handBack(User $teacher, FamilyRequest $request): FamilyRequest
    {
        return $this->step($request, 'handed_back', function (FamilyRequest $r) use ($teacher) {
            if ($r->owner_id !== $teacher->id) {
                abort(409, 'This request is no longer yours.');
            }
            $r->status = FamilyRequestStatus::Submitted;
            $r->owner_id = null;
            $r->taken_at = null;
        });
    }

    /** Requests the administrator may handle. @return Builder<FamilyRequest> */
    public function visibleTo(User $user): Builder
    {
        $sections = $this->access->sectionsFor($user, Capability::RequestsManage);
        if ($sections === []) {
            abort(403, 'You do not have permission to handle family requests.');
        }

        return FamilyRequest::query()->when($sections !== null, fn ($q) => $q->whereHas(
            'student.currentEnrollment',
            fn ($e) => $e->whereIn('section_id', $sections),
        ));
    }

    /** The guardian's own requests, for children they are linked to now. @return Builder<FamilyRequest> */
    public function ownedBy(Guardian $guardian): Builder
    {
        return FamilyRequest::query()
            ->where('guardian_id', $guardian->id)
            ->whereIn('student_id', $guardian->students()->pluck('students.id'));
    }

    /** @param array<string, mixed> $data type, topic, details, related_on */
    public function submit(Guardian $guardian, Student $student, array $data): FamilyRequest
    {
        return DB::transaction(function () use ($guardian, $student, $data) {
            $request = new FamilyRequest($data);
            $request->student_id = $student->id;
            $request->guardian_id = $guardian->id;
            $request->save();
            $this->audit->record('family_request.submitted', $request, null, [
                'student_id' => $student->id,
                'type' => $request->type->value,
                'topic' => $request->topic->value,
            ]);

            return $request;
        });
    }

    public function withdraw(FamilyRequest $request): FamilyRequest
    {
        return $this->step($request, 'withdrawn', function (FamilyRequest $r) {
            $r->status = FamilyRequestStatus::Withdrawn;
            $r->withdrawn_at = now();
        });
    }

    /** Become the owner. A request someone else owns needs `$takeOver`. */
    public function take(User $user, FamilyRequest $request, bool $takeOver): FamilyRequest
    {
        return $this->step($request, 'taken', function (FamilyRequest $r) use ($user, $takeOver) {
            if ($r->owner_id !== null && $r->owner_id !== $user->id && ! $takeOver) {
                abort(409, 'Someone else is already handling this request.');
            }
            $r->status = FamilyRequestStatus::InProgress;
            $r->owner_id = $user->id;
            $r->taken_at = now();
        });
    }

    public function resolve(User $user, FamilyRequest $request, FamilyRequestOutcome $outcome, string $response): FamilyRequest
    {
        if (! in_array($outcome, $request->type->outcomes(), true)) {
            throw CodedValidationException::withCodes([
                'outcome' => ['in', 'This outcome does not fit this kind of request.'],
            ]);
        }

        return $this->step($request, 'resolved', function (FamilyRequest $r) use ($user, $outcome, $response) {
            if ($r->owner_id !== $user->id) {
                abort(409, 'Take this request before you answer it.');
            }
            $r->status = FamilyRequestStatus::Resolved;
            $r->outcome = $outcome;
            $r->response = $response;
            $r->resolved_at = now();
        });
    }

    /** Lock an open request, change it, and record who did what. */
    private function step(FamilyRequest $request, string $action, callable $change): FamilyRequest
    {
        return DB::transaction(function () use ($request, $action, $change) {
            $locked = FamilyRequest::query()->lockForUpdate()->findOrFail($request->id);
            if (! $locked->status->isOpen()) {
                abort(409, 'This request is already closed.');
            }
            $state = fn () => [
                'status' => $locked->status->value,
                'owner_id' => $locked->owner_id,
                'outcome' => $locked->outcome?->value,
            ];
            $before = $state();
            $change($locked);
            $locked->save();
            $this->audit->record("family_request.{$action}", $locked, $before, $state());

            return $locked;
        });
    }
}
