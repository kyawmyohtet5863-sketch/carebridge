<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\LinkRequestStatus;
use App\Enums\VerificationMethod;
use App\Models\Guardian;
use App\Models\GuardianLink;
use App\Models\LinkRequest;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Verified guardian links (planning report v1.1, section 5):
 * link request -> school verification -> active relationship -> expiry or revocation.
 *
 * - A request grants nothing. Knowing a child's name or student number is not
 *   proof, and the guardian is never told whether the student exists.
 * - Verifying needs `guardian_links.verify` for the student's current section
 *   (a Main Admin holds it everywhere). Requests that match no student need a
 *   school-wide verifier, who can choose the right student.
 * - Every decision records who, how (verification method), and why.
 * - Nobody can approve their own claim.
 */
class GuardianLinkService
{
    /** Stops one account from flooding the school's queue. */
    public const MAX_PENDING_PER_GUARDIAN = 5;

    public function __construct(
        private readonly AccessService $access,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * May this user verify links for this student? No student (an unmatched
     * request) needs school-wide verification rights.
     */
    public function canVerify(User $user, ?Student $student): bool
    {
        $sectionId = $student?->currentEnrollment?->section_id;
        if ($student !== null && $sectionId === null) {
            // Not enrolled anywhere: only a school-wide verifier.
            return $this->access->can($user, Capability::GuardianLinksVerify);
        }

        return $this->access->can($user, Capability::GuardianLinksVerify, $sectionId);
    }

    public function authorizeVerify(User $user, ?Student $student): void
    {
        if (! $this->canVerify($user, $student)) {
            abort(403, 'You do not have permission to verify guardian links for this student.');
        }
    }

    /**
     * Requests this user may see: all of them for a school-wide verifier,
     * otherwise those whose matched student is in one of their sections.
     *
     * @return Builder<LinkRequest>
     */
    public function visibleRequests(User $user): Builder
    {
        $sections = $this->access->sectionsFor($user, Capability::GuardianLinksVerify);
        if ($sections === []) {
            abort(403, 'You do not have permission to verify guardian links.');
        }

        return LinkRequest::query()->when($sections !== null, fn ($q) => $q->whereHas(
            'student.currentEnrollment',
            fn ($e) => $e->whereIn('section_id', $sections),
        ));
    }

    /**
     * A guardian asks to be linked to a child.
     *
     * @param  array{student_number: string, student_name: string, date_of_birth?: ?string, relationship: string, note?: ?string}  $data
     */
    public function submit(Guardian $guardian, array $data): LinkRequest
    {
        $number = mb_strtoupper(trim($data['student_number']));

        $pending = LinkRequest::query()->where('guardian_id', $guardian->id)->where('status', LinkRequestStatus::Pending);
        if ((clone $pending)->count() >= self::MAX_PENDING_PER_GUARDIAN) {
            throw ValidationException::withMessages([
                'student_number' => ['You already have '.self::MAX_PENDING_PER_GUARDIAN.' requests waiting. Please wait for the school to review them.'],
            ]);
        }
        if ((clone $pending)->whereRaw('UPPER(claimed_student_number) = ?', [$number])->exists()) {
            throw ValidationException::withMessages([
                'student_number' => ['You already have a request waiting for this student number.'],
            ]);
        }

        $student = Student::query()->whereRaw('UPPER(student_number) = ?', [$number])->first();
        if ($student && $guardian->isLinkedTo($student)) {
            // Only reveals a child the guardian can already see.
            throw ValidationException::withMessages([
                'student_number' => ['You can already see this child.'],
            ]);
        }

        return DB::transaction(function () use ($guardian, $data, $number, $student) {
            $request = LinkRequest::create([
                'guardian_id' => $guardian->id,
                'claimed_student_number' => $number,
                'claimed_student_name' => trim($data['student_name']),
                'claimed_date_of_birth' => $data['date_of_birth'] ?? null,
                'relationship' => trim($data['relationship']),
                'guardian_note' => $data['note'] ?? null,
                'student_id' => $student?->id,
            ]);
            $this->audit->created('guardian_link_request', $request);

            return $request;
        });
    }

    /** The guardian cancels their own pending request. */
    public function withdraw(LinkRequest $request): LinkRequest
    {
        return DB::transaction(function () use ($request) {
            $request = $this->lockPending($request);
            $request->status = LinkRequestStatus::Withdrawn;
            $request->decided_at = now();
            $request->save();
            $this->audit->updated('guardian_link_request', $request, 'withdrawn');

            return $request;
        });
    }

    /**
     * Approve a request: creates the active link.
     *
     * @param  array{student_id?: ?string, verification_method: string, evidence_note?: ?string, reason: string, relationship?: ?string, expires_at?: ?string}  $data
     */
    public function approve(LinkRequest $request, User $verifier, array $data): GuardianLink
    {
        // The verifier may correct which student it is (for example a mistyped
        // number), but needs verification rights for that student too.
        $student = ! empty($data['student_id'])
            ? Student::where('public_id', $data['student_id'])->firstOrFail()
            : $request->student;

        if ($student === null) {
            throw ValidationException::withMessages([
                'student_id' => ['No student matches this request. Choose the student before approving.'],
            ]);
        }
        $this->authorizeVerify($verifier, $request->student);
        $this->authorizeVerify($verifier, $student);
        $this->refuseOwnClaim($request->guardian, $verifier);

        return DB::transaction(function () use ($request, $verifier, $data, $student) {
            $request = $this->lockPending($request);

            $link = $this->createLink($student, $request->guardian, $verifier, [
                'relationship' => $data['relationship'] ?? $request->relationship,
                'verification_method' => $data['verification_method'],
                'reason' => $data['reason'],
                'expires_at' => $data['expires_at'] ?? null,
            ], $request);

            $request->student_id = $student->id;
            $request->status = LinkRequestStatus::Approved;
            $request->decided_by = $verifier->id;
            $request->decided_at = now();
            $request->verification_method = $data['verification_method'];
            $request->evidence_note = $data['evidence_note'] ?? null;
            $request->decision_reason = $data['reason'];
            $request->save();
            $this->audit->updated('guardian_link_request', $request, 'approved');

            return $link;
        });
    }

    /** Reject a request. The reason is for the school; the family sees a neutral message. */
    public function reject(LinkRequest $request, User $verifier, string $reason): LinkRequest
    {
        $this->authorizeVerify($verifier, $request->student);
        $this->refuseOwnClaim($request->guardian, $verifier);

        return DB::transaction(function () use ($request, $verifier, $reason) {
            $request = $this->lockPending($request);
            $request->status = LinkRequestStatus::Rejected;
            $request->decided_by = $verifier->id;
            $request->decided_at = now();
            $request->decision_reason = $reason;
            $request->save();
            $this->audit->updated('guardian_link_request', $request, 'rejected');

            return $request;
        });
    }

    /**
     * Link a guardian directly (for example after an in-person meeting),
     * still with a verification method and a reason.
     *
     * @param  array{relationship?: ?string, verification_method: string, reason: string, expires_at?: ?string}  $data
     */
    public function linkDirectly(Student $student, Guardian $guardian, User $verifier, array $data): GuardianLink
    {
        $this->authorizeVerify($verifier, $student);
        $this->refuseOwnClaim($guardian, $verifier);

        return DB::transaction(fn () => $this->createLink($student, $guardian, $verifier, $data));
    }

    /** End an active link. Kept as history with who and why. */
    public function revoke(GuardianLink $link, User $verifier, string $reason): GuardianLink
    {
        $this->authorizeVerify($verifier, $link->student);

        return DB::transaction(function () use ($link, $verifier, $reason) {
            $link = GuardianLink::query()->lockForUpdate()->findOrFail($link->id);
            if ($link->revoked_at !== null) {
                abort(409, 'This link has already been removed.');
            }

            $link->revoked_at = now();
            $link->revoked_by = $verifier->id;
            $link->revoke_reason = $reason;
            $link->save();
            $this->audit->updated('guardian_link', $link, 'revoked');

            return $link;
        });
    }

    /**
     * @param  array{relationship?: ?string, verification_method: string, reason: string, expires_at?: ?string}  $data
     */
    private function createLink(Student $student, Guardian $guardian, User $verifier, array $data, ?LinkRequest $request = null): GuardianLink
    {
        if ($guardian->isLinkedTo($student)) {
            abort(409, 'This guardian is already linked to the student.');
        }
        if (! $guardian->user->is_active) {
            abort(409, 'This guardian account is deactivated. Reactivate it before linking.');
        }

        $link = GuardianLink::create([
            'guardian_id' => $guardian->id,
            'student_id' => $student->id,
            'relationship' => $data['relationship'] ?? null,
            'verification_method' => VerificationMethod::from($data['verification_method']),
            'verification_reason' => $data['reason'],
            'verified_by' => $verifier->id,
            'verified_at' => now(),
            'link_request_id' => $request?->id,
            'expires_at' => $data['expires_at'] ?? null,
        ]);
        $this->audit->created('guardian_link', $link);

        return $link;
    }

    /** Lock the row and make sure nobody decided it in the meantime. */
    private function lockPending(LinkRequest $request): LinkRequest
    {
        $locked = LinkRequest::query()->lockForUpdate()->findOrFail($request->id);
        if ($locked->status !== LinkRequestStatus::Pending) {
            abort(409, "This request has already been {$locked->status->value}.");
        }

        return $locked;
    }

    private function refuseOwnClaim(Guardian $guardian, User $verifier): void
    {
        if ($guardian->user_id === $verifier->id) {
            abort(403, 'You cannot verify your own guardian link.');
        }
    }
}
