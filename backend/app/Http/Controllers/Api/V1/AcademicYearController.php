<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AcademicYearRequest;
use App\Http\Resources\AcademicYearResource;
use App\Models\AcademicYear;
use App\Services\AuditLogger;
use App\Services\ReportArchive;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class AcademicYearController extends Controller
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly ReportArchive $archive,
    ) {}

    public function index(): AnonymousResourceCollection
    {
        return AcademicYearResource::collection(AcademicYear::orderByDesc('starts_on')->get());
    }

    public function store(AcademicYearRequest $request): AcademicYearResource
    {
        $year = DB::transaction(function () use ($request) {
            $year = AcademicYear::create($request->validated());
            $this->keepOnlyOneCurrent($year);
            $this->audit->created('academic_year', $year);
            $this->archiveReports($year);

            return $year;
        });

        return new AcademicYearResource($year);
    }

    public function show(AcademicYear $academicYear): AcademicYearResource
    {
        return new AcademicYearResource($academicYear);
    }

    public function update(AcademicYearRequest $request, AcademicYear $academicYear): AcademicYearResource
    {
        DB::transaction(function () use ($request, $academicYear) {
            $academicYear->update($request->validated());
            $this->keepOnlyOneCurrent($academicYear);
            $this->audit->updated('academic_year', $academicYear);
            $this->archiveReports($academicYear);
        });

        return new AcademicYearResource($academicYear);
    }

    public function destroy(AcademicYear $academicYear): Response
    {
        if ($academicYear->sections()->exists() || $academicYear->examPeriods()->exists()) {
            abort(409, 'This academic year has sections or exam periods and cannot be deleted.');
        }

        DB::transaction(function () use ($academicYear) {
            $academicYear->delete();
            $this->audit->deleted('academic_year', $academicYear);
        });

        return response()->noContent();
    }

    /**
     * The year in effect may have changed: archive last year's published
     * reports (or publish them again), recorded on the year that caused it.
     */
    private function archiveReports(AcademicYear $year): void
    {
        $counts = $this->archive->sync();
        if ($counts['archived'] > 0 || $counts['restored'] > 0) {
            $this->audit->record('academic_year.reports_archived', $year, null, $counts);
        }
    }

    /** Marking a year as current un-marks every other year. */
    private function keepOnlyOneCurrent(AcademicYear $year): void
    {
        if ($year->is_current) {
            AcademicYear::whereKeyNot($year->getKey())->where('is_current', true)->update(['is_current' => false]);
        }
    }
}
