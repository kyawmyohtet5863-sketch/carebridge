<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\PortfolioEntryRequest;
use App\Http\Requests\Api\V1\SharePortfolioEntryRequest;
use App\Http\Resources\SectionResource;
use App\Models\AcademicYear;
use App\Models\PortfolioEntry;
use App\Models\PortfolioEntryRevision;
use App\Models\PortfolioPolicy;
use App\Models\Student;
use App\Models\User;
use App\Services\PortfolioService;
use App\Services\SeenMarkers;
use App\Services\StudentCircle;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Growth portfolio for teachers and guardians (see PortfolioService for the rules).
 *
 * - The user always comes from the token.
 * - A student outside the user's portfolio circle, or an entry the user may
 *   not read, is a 404, so nothing is revealed. Only the author may change an
 *   entry; a reader who tries gets 403.
 */
class PortfolioController extends Controller
{
    public function __construct(
        private readonly PortfolioService $portfolio,
        private readonly StudentCircle $circle,
        private readonly SeenMarkers $seen,
    ) {}

    /** GET /portfolio/students: the students the user may write about. */
    public function students(Request $request): JsonResponse
    {
        $students = $this->circle->studentsFor($request->user())
            ->with('currentEnrollment.section.schoolClass', 'currentEnrollment.section.academicYear')
            ->orderBy('name')
            ->get();
        $new = $this->seen->newEntries($request->user(), $students);

        return response()->json([
            'data' => $students->map(fn (Student $student) => [
                ...$this->studentSummary($student),
                'section' => $student->currentEnrollment?->section
                    ? new SectionResource($student->currentEnrollment->section)
                    : null,
                // Shared with the reader since they last opened this portfolio.
                'new_entries' => $new[$student->id] ?? 0,
            ])->values(),
        ]);
    }

    /**
     * GET /portfolio/students/{student}: the entries the user may read, the
     * people in the student's circle, and the school's sharing rule (who of
     * them may be chosen, and who is ticked in advance).
     */
    public function show(Request $request, string $student): JsonResponse
    {
        $user = $request->user();
        $child = $this->student($request, $student);
        $asOf = now();
        $lastSeen = $this->seen->lastSeen($user, SeenMarkers::portfolio($child->public_id));

        return response()->json([
            'data' => [
                'student' => $this->studentSummary($child),
                'circle' => $this->circle->present($child, except: $user),
                'sharing' => PortfolioPolicy::current()->summary(),
                // The year in effect, to count its entries by kind.
                'school_year' => ($year = AcademicYear::inEffect()) ? [
                    'name' => $year->name,
                    'starts_on' => $year->starts_on->toDateString(),
                    'ends_on' => $year->ends_on->toDateString(),
                ] : null,
                'entries' => $this->portfolio->visibleEntries($user, $child)
                    ->map(fn (PortfolioEntry $entry) => [
                        ...$this->entry($entry, $user),
                        // Shared or changed since this reader last looked; never for the author.
                        'is_new' => ! $entry->isAuthor($user)
                            && SeenMarkers::isNew($entry->revised_at?->max($entry->shared_at) ?? $entry->shared_at, $lastSeen),
                    ])->values(),
                // Send back to POST /seen once shown.
                'seen_as_of' => $asOf->toIso8601String(),
            ],
        ]);
    }

    /** POST /portfolio/students/{student}/entries: a new private draft. */
    public function store(PortfolioEntryRequest $request, string $student): JsonResponse
    {
        $child = $this->student($request, $student);
        $entry = $this->portfolio->create($request->user(), $child, $request->content());

        return response()->json(['data' => $this->entry($entry->load('author', 'audience'), $request->user())], 201);
    }

    /** PATCH /portfolio/entries/{entry} */
    public function update(PortfolioEntryRequest $request, string $entry): JsonResponse
    {
        $own = $this->ownEntry($request, $entry);
        $this->portfolio->update($own, $request->content(), $request->input('reason'));

        return response()->json(['data' => $this->entry($own->load('author', 'audience'), $request->user())]);
    }

    /** POST /portfolio/entries/{entry}/share */
    public function share(SharePortfolioEntryRequest $request, string $entry): JsonResponse
    {
        $own = $this->ownEntry($request, $entry);
        $this->portfolio->share($own, $request->validated('audience'));

        return response()->json(['data' => $this->entry($own->load('author', 'audience'), $request->user())]);
    }

    /** POST /portfolio/entries/{entry}/withdraw { reason? } */
    public function withdraw(Request $request, string $entry): JsonResponse
    {
        $own = $this->ownEntry($request, $entry);
        $request->validate(['reason' => ['sometimes', 'nullable', 'string', 'max:1000']]);
        $this->portfolio->withdraw($own, $request->input('reason'));

        return response()->json(['data' => $this->entry($own->load('author', 'audience'), $request->user())]);
    }

    /**
     * GET /portfolio/entries/{entry}/revisions: the entry's earlier shared
     * versions, newest first, for anyone who may read the entry now.
     */
    public function revisions(Request $request, string $entry): JsonResponse
    {
        $found = PortfolioEntry::where('public_id', $entry)->with('student')->first();
        if (! $found || ! $this->portfolio->canRead($request->user(), $found)) {
            abort(404, 'Entry not found.');
        }

        return response()->json([
            'data' => $found->revisions()->orderByDesc('revision')->get()->map(fn (PortfolioEntryRevision $r) => [
                'revision' => $r->revision,
                'kind' => $r->kind->value,
                'context' => $r->context->value,
                'occurred_on' => $r->occurred_on->toDateString(),
                'title' => $r->title,
                'observation' => $r->observation,
                'interpretation' => $r->interpretation,
                'student_words' => $r->student_words,
                'next_step' => $r->next_step,
                'reason' => $r->reason,
                'made_at' => $r->made_at?->toIso8601String(),
                'replaced_at' => $r->replaced_at->toIso8601String(),
            ])->values(),
        ]);
    }

    /** DELETE /portfolio/entries/{entry}: drafts that were never shared. */
    public function destroy(Request $request, string $entry): Response
    {
        $this->portfolio->delete($this->ownEntry($request, $entry));

        return response()->noContent();
    }

    /** A student in the user's portfolio circle, or 404. */
    private function student(Request $request, string $publicId): Student
    {
        $student = Student::where('public_id', $publicId)->first();
        if (! $student || ! $this->circle->contains($request->user(), $student)) {
            abort(404, 'Student not found.');
        }

        return $student;
    }

    /** An entry the user wrote: 404 when they may not read it, 403 when they may read but did not write it. */
    private function ownEntry(Request $request, string $publicId): PortfolioEntry
    {
        $user = $request->user();
        $entry = PortfolioEntry::where('public_id', $publicId)->with('student')->first();
        if (! $entry || ! $this->portfolio->canRead($user, $entry)) {
            abort(404, 'Entry not found.');
        }
        if (! $entry->isAuthor($user)) {
            abort(403, 'Only the author can change this entry.');
        }

        return $entry;
    }

    /**
     * One entry. Its status, audience and withdrawal note are the author's
     * business; readers see the content and whether it was revised and why.
     *
     * @return array<string, mixed>
     */
    private function entry(PortfolioEntry $entry, User $user): array
    {
        $mine = $entry->isAuthor($user);

        return [
            'id' => $entry->public_id,
            'kind' => $entry->kind->value,
            'context' => $entry->context->value,
            'occurred_on' => $entry->occurred_on->toDateString(),
            'title' => $entry->title,
            'observation' => $entry->observation,
            'interpretation' => $entry->interpretation,
            'student_words' => $entry->student_words,
            'next_step' => $entry->next_step,
            'author' => ['name' => $entry->author->name, 'role' => $entry->author->role->value],
            'is_mine' => $mine,
            'revision' => $entry->revision,
            'revised_at' => $entry->revised_at?->toIso8601String(),
            'revision_reason' => $entry->revision_reason,
            // Earlier shared versions the reader can open (GET /portfolio/entries/{id}/revisions).
            'earlier_versions' => $entry->revisions_count ?? $entry->revisions()->count(),
            'shared_at' => $entry->shared_at?->toIso8601String(),
            ...($mine ? [
                'status' => $entry->status->value,
                'was_shared' => $entry->wasShared(),
                'audience' => $entry->audience->sortBy('name')->map(fn (User $u) => [
                    'id' => $u->public_id,
                    'name' => $u->name,
                    'role' => $u->role->value,
                ])->values(),
                'student_agreed_at' => $entry->student_agreed_at?->toIso8601String(),
                'withdrawn_at' => $entry->withdrawn_at?->toIso8601String(),
                'withdrawal_reason' => $entry->withdrawal_reason,
            ] : []),
        ];
    }

    /** @return array<string, mixed> */
    private function studentSummary(Student $student): array
    {
        return ['id' => $student->public_id, 'student_number' => $student->student_number, 'name' => $student->name];
    }
}
