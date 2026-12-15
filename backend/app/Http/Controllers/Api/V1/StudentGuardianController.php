<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\GuardianLinkRequest;
use App\Http\Resources\GuardianLinkResource;
use App\Http\Resources\StudentResource;
use App\Models\Guardian;
use App\Models\GuardianLink;
use App\Models\Student;
use App\Services\GuardianLinkService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;

/**
 * Guardian-student links decide which children a guardian can see. Changing
 * them needs `guardian_links.verify` for the student's section, a verification
 * method and a reason; every change is audited (GuardianLinkService).
 */
class StudentGuardianController extends Controller
{
    private const LINK_RELATIONS = ['guardian.user', 'verifier', 'revoker'];

    public function __construct(private readonly GuardianLinkService $links) {}

    /** GET /students/{student}/guardian-links: every link, including removed and expired ones. */
    public function index(Request $request, Student $student): AnonymousResourceCollection
    {
        $this->links->authorizeVerify($request->user(), $student);

        return GuardianLinkResource::collection(
            // Current links first, then ended ones; newest first within each.
            $student->guardianLinks()->with(self::LINK_RELATIONS)->orderByDesc('id')->get()
                ->sortBy(fn (GuardianLink $link) => $link->isActive() ? 0 : 1)
                ->values(),
        );
    }

    /** POST /students/{student}/guardians: link directly, with a verification method and reason. */
    public function store(GuardianLinkRequest $request, Student $student): StudentResource
    {
        $guardian = Guardian::whereHas('user', fn ($q) => $q->where('public_id', $request->string('guardian_id')))->firstOrFail();
        if ($guardian->isLinkedTo($student)) {
            throw ValidationException::withMessages([
                'guardian_id' => ['This guardian is already linked to the student.'],
            ]);
        }

        $this->links->linkDirectly($student, $guardian, $request->user(), $request->validated());

        return new StudentResource($student->load('currentEnrollment.section.schoolClass', 'currentEnrollment.section.academicYear', 'guardians.user'));
    }

    /** POST /students/{student}/guardians/{guardian}/revoke { reason } */
    public function revoke(Request $request, Student $student, Guardian $guardian): GuardianLinkResource
    {
        $this->links->authorizeVerify($request->user(), $student);
        $data = $request->validate(
            ['reason' => ['required', 'string', 'max:500']],
            ['reason.required' => 'Record why this guardian should no longer see the student.'],
        );

        $link = GuardianLink::query()->active()
            ->where('student_id', $student->id)
            ->where('guardian_id', $guardian->id)
            ->first();
        if (! $link) {
            abort(404, 'This guardian is not linked to the student.');
        }

        return new GuardianLinkResource($this->links->revoke($link, $request->user(), $data['reason'])->load(self::LINK_RELATIONS));
    }
}
