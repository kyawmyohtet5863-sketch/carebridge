<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SectionRequest;
use App\Http\Resources\SectionResource;
use App\Models\AttendanceRecord;
use App\Models\LessonCover;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class SectionController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** GET /sections?academic_year_id=1&class_id=2 (both filters optional). */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'academic_year_id' => ['sometimes', 'integer'],
            'class_id' => ['sometimes', 'integer'],
        ]);

        $sections = Section::query()
            ->with(['schoolClass', 'academicYear'])
            ->when($request->filled('academic_year_id'), fn ($q) => $q->where('academic_year_id', $request->integer('academic_year_id')))
            ->when($request->filled('class_id'), fn ($q) => $q->where('class_id', $request->integer('class_id')))
            ->join('classes', 'classes.id', '=', 'sections.class_id')
            ->orderBy('classes.grade_level')
            ->orderBy('sections.name')
            ->select('sections.*')
            ->get();

        return SectionResource::collection($sections);
    }

    public function store(SectionRequest $request): SectionResource
    {
        $section = DB::transaction(function () use ($request) {
            $section = Section::create($request->validated());
            $this->audit->created('section', $section);

            return $section;
        });

        return new SectionResource($section->load(['schoolClass', 'academicYear']));
    }

    public function show(Section $section): SectionResource
    {
        return new SectionResource($section->load(['schoolClass', 'academicYear']));
    }

    public function update(SectionRequest $request, Section $section): SectionResource
    {
        DB::transaction(function () use ($request, $section) {
            $section->update($request->validated());
            $this->audit->updated('section', $section);
        });

        return new SectionResource($section->load(['schoolClass', 'academicYear']));
    }

    public function destroy(Section $section): Response
    {
        $inUse = $section->enrollments()->exists()
            || $section->teacherAssignments()->exists()
            || AttendanceRecord::where('section_id', $section->id)->exists()
            || MonthlyReport::where('section_id', $section->id)->exists()
            || LessonCover::where('section_id', $section->id)->exists();

        if ($inUse) {
            abort(409, 'This section has students, teacher assignments, attendance, reports, or covered lessons and cannot be deleted.');
        }

        DB::transaction(function () use ($section) {
            $section->delete();
            $this->audit->deleted('section', $section);
        });

        return response()->noContent();
    }
}
