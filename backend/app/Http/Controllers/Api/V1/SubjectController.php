<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SubjectRequest;
use App\Http\Resources\SubjectResource;
use App\Models\AssessmentResult;
use App\Models\LessonCover;
use App\Models\Subject;
use App\Models\TeacherAssignment;
use App\Services\AuditLogger;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class SubjectController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(): AnonymousResourceCollection
    {
        return SubjectResource::collection(Subject::orderBy('name')->get());
    }

    public function store(SubjectRequest $request): SubjectResource
    {
        $subject = DB::transaction(function () use ($request) {
            $subject = Subject::create($request->validated());
            $this->audit->created('subject', $subject);

            return $subject;
        });

        return new SubjectResource($subject);
    }

    public function show(Subject $subject): SubjectResource
    {
        return new SubjectResource($subject);
    }

    public function update(SubjectRequest $request, Subject $subject): SubjectResource
    {
        DB::transaction(function () use ($request, $subject) {
            $subject->update($request->validated());
            $this->audit->updated('subject', $subject);
        });

        return new SubjectResource($subject);
    }

    public function destroy(Subject $subject): Response
    {
        $inUse = TeacherAssignment::where('subject_id', $subject->id)->exists()
            || AssessmentResult::where('subject_id', $subject->id)->exists()
            || LessonCover::where('subject_id', $subject->id)->exists();

        if ($inUse) {
            abort(409, 'This subject has teacher assignments, results or covered lessons and cannot be deleted.');
        }

        DB::transaction(function () use ($subject) {
            $subject->delete();
            $this->audit->deleted('subject', $subject);
        });

        return response()->noContent();
    }
}
