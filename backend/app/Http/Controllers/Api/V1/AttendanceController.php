<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\BulkAttendanceRequest;
use App\Http\Resources\SectionResource;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use App\Services\AttendanceService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    public function __construct(private readonly AttendanceService $attendance) {}

    /**
     * GET /attendance?section_id=1&date=2026-11-02
     * The class register for one day: every enrolled student and their status (or null).
     * `date` defaults to today in the school's timezone.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'section_id' => ['required', 'integer'],
            'date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $date = $request->filled('date')
            ? CarbonImmutable::createFromFormat('!Y-m-d', $request->string('date'))
            : $this->attendance->today();
        $section = $this->authorizedSection($request, $date);

        return $this->register($request->user(), $section, $date);
    }

    /** POST /attendance/bulk: save or correct a whole class register at once. */
    public function bulk(BulkAttendanceRequest $request): JsonResponse
    {
        $date = CarbonImmutable::createFromFormat('!Y-m-d', $request->string('date'));
        $section = $this->authorizedSection($request, $date);

        $this->attendance->assertDateAllowed($request->user(), $section, $date);
        $this->attendance->saveMany(
            $request->user(),
            $section,
            $date,
            $request->validated('records'),
            $request->validated('reason'),
        );

        return $this->register($request->user(), $section, $date);
    }

    /**
     * GET /attendance/history?section_id=1&date=2026-11-02&student_id={uuid}
     * Every change to one student's attendance on one day, newest first:
     * old and new values, who, when, and why.
     */
    public function history(Request $request): JsonResponse
    {
        $request->validate([
            'section_id' => ['required', 'integer'],
            'date' => ['required', 'date_format:Y-m-d'],
            'student_id' => ['required', 'uuid'],
        ]);

        $date = CarbonImmutable::createFromFormat('!Y-m-d', $request->string('date'));
        $section = $this->authorizedSection($request, $date);
        $student = $this->enrolledStudent($section, $request->string('student_id'));

        return response()->json(['data' => $this->attendance->history($student, $date)]);
    }

    /**
     * GET /attendance/summary?section_id=1&from=2026-11-01&to=2026-11-30
     * Present, absent, late, and leave counts per student.
     */
    public function summary(Request $request): JsonResponse
    {
        $request->validate([
            'section_id' => ['required', 'integer'],
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);

        $section = $this->authorizedSection($request);
        $students = $this->attendance->students($section);
        $counts = $this->attendance->summary(
            $students,
            CarbonImmutable::createFromFormat('!Y-m-d', $request->string('from')),
            CarbonImmutable::createFromFormat('!Y-m-d', $request->string('to')),
        );

        return response()->json([
            'data' => [
                'section' => new SectionResource($section),
                'from' => $request->string('from'),
                'to' => $request->string('to'),
                'students' => $students->map(fn (Student $student) => [
                    'id' => $student->public_id,
                    'student_number' => $student->student_number,
                    'name' => $student->name,
                    'present' => $counts[$student->id]['present'] ?? 0,
                    'absent' => $counts[$student->id]['absent'] ?? 0,
                    'late' => $counts[$student->id]['late'] ?? 0,
                    'leave' => $counts[$student->id]['leave'] ?? 0,
                ])->values(),
            ],
        ]);
    }

    /** Load the section and refuse users who may not take its attendance, on this day if one is given (403). */
    private function authorizedSection(Request $request, ?CarbonImmutable $date = null): Section
    {
        $section = Section::with(['schoolClass', 'academicYear'])->find($request->integer('section_id'));

        if (! $section) {
            abort(404, 'Section not found.');
        }

        if (! $this->attendance->canRecord($request->user(), $section, $date)) {
            abort(403, 'You are not assigned to this section.');
        }

        return $section;
    }

    /** A student enrolled in this section (current or former), or 404. */
    private function enrolledStudent(Section $section, string $publicId): Student
    {
        $student = Student::query()
            ->where('public_id', $publicId)
            ->whereHas('enrollments', fn ($q) => $q->where('section_id', $section->id))
            ->first();

        if (! $student) {
            abort(404, 'Student not found in this section.');
        }

        return $student;
    }

    private function register(User $user, Section $section, CarbonImmutable $date): JsonResponse
    {
        $students = $this->attendance->students($section);
        $records = $this->attendance->recordsFor($students, $date);
        $withHistory = $this->attendance->studentsWithHistory($students, $date);
        $canCorrect = $this->attendance->canCorrect($user, $section);
        $closedYear = $section->academicYear->isClosed();

        return response()->json([
            'data' => [
                'section' => new SectionResource($section),
                'date' => $date->toDateString(),
                // The school's own date: no attendance after it.
                'today' => $this->attendance->today()->toDateString(),
                // False when this user may not change this date (future, outside the year, or too old).
                'editable' => $this->attendance->isEditable($user, $section, $date),
                // Why there is no school on this date ({ type: weekly|closure, name }), or null.
                'day_off' => $this->attendance->dayOff($date),
                // An earlier year: the Main Admin corrects it with a reason; nobody else changes it.
                'year_closed' => $closedYear,
                'students' => $students->map(function (Student $student) use ($records, $withHistory, $canCorrect, $closedYear) {
                    $record = $records->get($student->id);

                    return [
                        'id' => $student->public_id,
                        'student_number' => $student->student_number,
                        'name' => $student->name,
                        'status' => $record?->status->value,
                        'remarks' => $record?->remarks,
                        'recorded_by' => $record?->recorder->name,
                        'recorded_at' => $record?->updated_at?->toIso8601String(),
                        // Send back when saving; a different version means someone saved in between.
                        'version' => $this->attendance->version($record),
                        // Changing this row needs a reason: it was saved on an earlier day.
                        'needs_reason' => $closedYear || $this->attendance->needsReason($record),
                        // Saved on an earlier day, and this user may not correct attendance.
                        'locked' => ! $canCorrect && $this->attendance->needsReason($record),
                        'has_history' => isset($withHistory[$student->id]),
                    ];
                })->values(),
            ],
        ]);
    }
}
