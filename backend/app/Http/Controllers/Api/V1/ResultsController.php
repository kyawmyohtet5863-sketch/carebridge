<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\BulkResultsRequest;
use App\Http\Resources\ExamPeriodResource;
use App\Http\Resources\SectionResource;
use App\Http\Resources\SubjectResource;
use App\Models\ExamPeriod;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Services\ResultsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ResultsController extends Controller
{
    public function __construct(private readonly ResultsService $results) {}

    /**
     * GET /results?section_id=1&subject_id=1&exam_period_id=1
     * The mark sheet for one subject in one section: every enrolled student,
     * their mark and subject comment, and whether they can still be changed.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'section_id' => ['required', 'integer'],
            'subject_id' => ['required', 'integer'],
            'exam_period_id' => ['required', 'integer'],
        ]);

        [$section, $subject, $period] = $this->authorizedContext($request);

        return $this->sheet($section, $subject, $period);
    }

    /** POST /results/bulk: save marks and comments for a whole class at once. */
    public function bulk(BulkResultsRequest $request): JsonResponse
    {
        [$section, $subject, $period] = $this->authorizedContext($request);

        $this->results->saveMany(
            $request->user(),
            $section,
            $subject,
            $period,
            $request->validated('records'),
            $request->validated('reason'),
        );

        return $this->sheet($section, $subject, $period);
    }

    /**
     * GET /results/history?section_id=1&subject_id=1&exam_period_id=1&student_id={uuid}
     * Every change to one student's mark and subject comment, newest first.
     */
    public function history(Request $request): JsonResponse
    {
        $request->validate([
            'section_id' => ['required', 'integer'],
            'subject_id' => ['required', 'integer'],
            'exam_period_id' => ['required', 'integer'],
            'student_id' => ['required', 'uuid'],
        ]);

        [$section, $subject, $period] = $this->authorizedContext($request);
        $student = Student::query()
            ->where('public_id', $request->string('student_id'))
            ->whereHas('enrollments', fn ($q) => $q->where('section_id', $section->id))
            ->first();
        if (! $student) {
            abort(404, 'Student not found in this section.');
        }

        return response()->json(['data' => $this->results->history($student, $period, $subject)]);
    }

    /**
     * Load the section, subject and exam period; refuse users who do not teach
     * this subject in this section (403) and periods from another year (422).
     *
     * @return array{0: Section, 1: Subject, 2: ExamPeriod}
     */
    private function authorizedContext(Request $request): array
    {
        $section = Section::with(['schoolClass', 'academicYear'])->find($request->integer('section_id'));
        $subject = Subject::find($request->integer('subject_id'));
        $period = ExamPeriod::find($request->integer('exam_period_id'));

        if (! $section || ! $subject || ! $period) {
            abort(404, 'Section, subject, or exam period not found.');
        }

        if (! $this->results->canEnter($request->user(), $section, $subject)) {
            abort(403, 'You are not assigned to teach this subject in this section.');
        }

        $this->results->assertPeriodMatches($section, $period);

        return [$section, $subject, $period];
    }

    private function sheet(Section $section, Subject $subject, ExamPeriod $period): JsonResponse
    {
        $students = $this->results->students($section);
        $reports = $this->results->reportsFor($students, $period);
        $results = $this->results->resultsFor($students, $period, $subject);
        $comments = $this->results->commentsFor($reports, $subject);
        $withHistory = $this->results->studentsWithHistory($students, $period, $subject);
        $closedYear = $section->academicYear->isClosed();

        return response()->json([
            'data' => [
                'section' => new SectionResource($section),
                'subject' => new SubjectResource($subject),
                'exam_period' => new ExamPeriodResource($period),
                // An earlier year: marks change only on a report the Main Admin reopened.
                'year_closed' => $closedYear,
                'students' => $students->map(function (Student $student) use ($section, $reports, $results, $comments, $withHistory, $closedYear) {
                    $report = $reports->get($student->id);
                    $result = $results->get($student->id);
                    $comment = $comments->get($student->id);

                    return [
                        'id' => $student->public_id,
                        'student_number' => $student->student_number,
                        'name' => $student->name,
                        'mark' => $result?->markValue(),
                        // Recorded as not assessed: no mark, and not a zero.
                        'not_assessed' => (bool) $result?->not_assessed,
                        'comment' => $comment?->body,
                        'entered_by' => $result?->enteredBy->name,
                        // null until something has been saved for this student.
                        'report_status' => $report?->status->value,
                        // False once submitted, or in a closed year unless the Main Admin reopened the report.
                        'editable' => $this->results->isOpen($section, $report, $closedYear),
                        // Send back when saving; a different version means someone saved in between.
                        'version' => $this->results->version($result, $comment),
                        // Changing this row needs a reason: it was saved on an earlier day.
                        'needs_reason' => $this->results->needsReason($result, $comment),
                        'has_history' => isset($withHistory[$student->id]),
                    ];
                })->values(),
            ],
        ]);
    }
}
