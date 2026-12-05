<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\PortfolioEntryRequest;
use App\Http\Requests\Api\V1\SharePortfolioEntryRequest;
use App\Http\Resources\SectionResource;
use App\Models\PortfolioEntry;
use App\Models\Student;
use App\Models\User;
use App\Services\PortfolioService;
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
    public function __construct(private readonly PortfolioService $portfolio) {}

    /** GET /portfolio/students: the students the user may write about. */
    public function students(Request $request): JsonResponse
    {
        $students = $this->portfolio->studentsFor($request->user())
            ->with('latestEnrollment.section.schoolClass', 'latestEnrollment.section.academicYear')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $students->map(fn (Student $student) => [
                ...$this->studentSummary($student),
                'section' => $student->latestEnrollment?->section
                    ? new SectionResource($student->latestEnrollment->section)
                    : null,
            ])->values(),
        ]);
    }

    /**
     * GET /portfolio/students/{student}: the entries the user may read, and
     * the people an entry can be shared with.
     */
    public function show(Request $request, string $student): JsonResponse
    {
        $user = $request->user();
        $child = $this->student($request, $student);

        return response()->json([
            'data' => [
                'student' => $this->studentSummary($child),
                'circle' => $this->portfolio->circle($child)
                    ->reject(fn (array $member) => $member['user']->id === $user->id)
                    ->map(fn (array $member) => [
                        'id' => $member['user']->public_id,
                        'name' => $member['user']->name,
                        'role' => $member['role'],
                        'detail' => $member['detail'],
                    ])->values(),
                'entries' => $this->portfolio->visibleEntries($user, $child)
                    ->map(fn (PortfolioEntry $entry) => $this->entry($entry, $user))->values(),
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
        if (! $student || ! $this->portfolio->inCircle($request->user(), $student)) {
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
            'shared_at' => $entry->shared_at?->toIso8601String(),
            ...($mine ? [
                'status' => $entry->status->value,
                'was_shared' => $entry->wasShared(),
                'audience' => $entry->audience->sortBy('name')->map(fn (User $u) => [
                    'id' => $u->public_id,
                    'name' => $u->name,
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
