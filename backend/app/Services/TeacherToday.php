<?php

namespace App\Services;

use App\Enums\FamilyRequestStatus;
use App\Enums\ReportStatus;
use App\Models\AcademicYear;
use App\Models\AssessmentResult;
use App\Models\AttendanceRecord;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * A teacher's unfinished work (planning report v1.1, section 3: "Today: open
 * assigned tasks and resume unfinished work"). Counts of work only, never a
 * comparison between children. Days off never count as missing attendance.
 */
class TeacherToday
{
    public function __construct(
        private readonly AttendanceService $attendance,
        private readonly SchoolCalendar $calendar,
        private readonly ResultsService $results,
        private readonly ReportService $reports,
        private readonly FamilyRequestService $requests,
        private readonly LessonCovers $covers,
    ) {}

    /** @return array<string, mixed> */
    public function for(Teacher $teacher): array
    {
        $today = $this->attendance->today();
        $assignments = TeacherAssignment::query()
            ->where('teacher_id', $teacher->id)
            ->where('is_active', true)
            // This year's classes only, as in My classes.
            ->whereHas('section', fn ($q) => $q->where('academic_year_id', AcademicYear::inEffect()?->id))
            ->with('section.schoolClass', 'section.academicYear', 'subject')
            ->get();
        $sections = $assignments->pluck('section')->unique('id')->sortBy(fn (Section $s) => [$s->schoolClass->grade_level, $s->name])->values();
        $periods = $this->currentPeriods($sections, $today);

        return [
            'date' => $today->toDateString(),
            'day_off' => $this->calendar->dayOff($today),
            // Lessons of absent colleagues this teacher takes today.
            'covers' => $this->covers->of($teacher, $today, $today),
            'attendance' => $sections->map(fn (Section $s) => $this->missingAttendance($s, $today))->filter()->values()->all(),
            'marks' => $assignments->map(function (TeacherAssignment $a) use ($periods) {
                $period = $periods[$a->section->academic_year_id] ?? null;

                return $period ? $this->missingMarks($a, $period) : null;
            })->filter()->values()->all(),
            'reports' => $sections->flatMap(fn (Section $s) => $this->reportWork($s, $periods[$s->academic_year_id] ?? null))
                ->concat($this->reopenedEarlier($teacher))
                ->values()->all(),
            // Family requests handed to this teacher and not answered yet.
            'family_requests' => $teacher->user
                ? $this->requests->ownedByTeacher($teacher->user)->where('status', FamilyRequestStatus::InProgress)->count()
                : 0,
        ];
    }

    /**
     * School days in the teacher's correction window (today included) when
     * some current students have no attendance yet.
     *
     * @return array<string, mixed>|null
     */
    private function missingAttendance(Section $section, CarbonImmutable $today): ?array
    {
        $students = $this->attendance->students($section);
        if ($students->isEmpty()) {
            return null;
        }
        $year = $section->academicYear;
        $from = $today->subDays((int) config('school.attendance_correction_days'));
        $recorded = AttendanceRecord::query()
            ->selectRaw('attendance_date, COUNT(*) as total')
            ->whereIn('student_id', $students->pluck('id'))
            ->whereDate('attendance_date', '>=', $from->toDateString())
            ->whereDate('attendance_date', '<=', $today->toDateString())
            ->groupBy('attendance_date')
            ->get()
            ->mapWithKeys(fn ($row) => [substr((string) $row->getRawOriginal('attendance_date'), 0, 10) => (int) $row->getAttribute('total')]);

        $days = [];
        for ($day = $from; $day <= $today; $day = $day->addDay()) {
            $date = $day->toDateString();
            if ($date < $year->starts_on->toDateString() || $date > $year->ends_on->toDateString() || $this->calendar->dayOff($day)) {
                continue;
            }
            $missing = $students->count() - ($recorded[$date] ?? 0);
            if ($missing > 0) {
                $days[] = ['date' => $date, 'missing' => $missing];
            }
        }

        return $days === [] ? null : ['section' => $this->section($section), 'days' => $days];
    }

    /**
     * Current students with nothing recorded (no mark, not "not assessed")
     * for the teacher's subject, while their report can still change.
     *
     * @return array<string, mixed>|null
     */
    private function missingMarks(TeacherAssignment $assignment, ExamPeriod $period): ?array
    {
        $students = $this->results->students($assignment->section);
        $done = $this->results->reportsFor($students, $period)
            ->reject(fn (MonthlyReport $r) => $r->status->isEditableByTeacher())
            ->keys();
        $marked = AssessmentResult::query()
            ->whereIn('student_id', $students->pluck('id'))
            ->where('exam_period_id', $period->id)
            ->where('subject_id', $assignment->subject_id)
            ->pluck('student_id');
        $missing = $students->pluck('id')->diff($done)->diff($marked)->count();

        return $missing === 0 ? null : [
            'section' => $this->section($assignment->section),
            'subject' => ['id' => $assignment->subject->id, 'name' => $assignment->subject->name],
            'exam_period' => $this->period($period),
            'missing' => $missing,
        ];
    }

    /**
     * Reports returned for correction (any period), and drafts in the current
     * period with every subject recorded: ready to submit.
     *
     * @return list<array<string, mixed>>
     */
    private function reportWork(Section $section, ?ExamPeriod $current): array
    {
        $students = $this->results->students($section)->pluck('id');
        $work = [];
        $returned = MonthlyReport::query()
            ->with('examPeriod')
            ->where('section_id', $section->id)
            ->whereIn('student_id', $students)
            ->where('status', ReportStatus::Returned)
            ->get()
            ->groupBy('exam_period_id');
        foreach ($returned as $reports) {
            $work[] = ['kind' => 'returned', 'section' => $this->section($section), 'exam_period' => $this->period($reports->first()->examPeriod), 'count' => $reports->count()];
        }

        if ($current) {
            $ready = MonthlyReport::query()
                ->with('section')
                ->where('section_id', $section->id)
                ->whereIn('student_id', $students)
                ->where('exam_period_id', $current->id)
                ->where('status', ReportStatus::Draft)
                ->get()
                ->filter(fn (MonthlyReport $r) => $this->reports->missingSubjects($r) === [])
                ->count();
            if ($ready > 0) {
                $work[] = ['kind' => 'ready', 'section' => $this->section($section), 'exam_period' => $this->period($current), 'count' => $ready];
            }
        }

        return $work;
    }

    /**
     * Reports from an earlier (closed) year that the Main Admin reopened for a
     * correction, in sections this teacher still has an active assignment in.
     *
     * @return list<array<string, mixed>>
     */
    private function reopenedEarlier(Teacher $teacher): array
    {
        $inEffect = AcademicYear::inEffect();
        if (! $inEffect) {
            return [];
        }

        return MonthlyReport::query()
            ->with('examPeriod', 'section.schoolClass', 'section.academicYear')
            ->where('status', ReportStatus::Returned)
            ->where('revision', '>', 0)
            ->whereHas('section', fn ($q) => $q
                ->whereHas('academicYear', fn ($q) => $q->where('starts_on', '<', $inEffect->starts_on))
                ->whereHas('teacherAssignments', fn ($q) => $q->where('teacher_id', $teacher->id)->where('is_active', true)))
            ->get()
            ->groupBy(fn (MonthlyReport $r) => $r->section_id.'-'.$r->exam_period_id)
            ->map(fn ($reports) => [
                'kind' => 'returned',
                'section' => $this->section($reports->first()->section),
                'exam_period' => $this->period($reports->first()->examPeriod),
                'count' => $reports->count(),
            ])
            ->values()
            ->all();
    }

    /**
     * Each academic year's current exam period: the latest one that has started.
     *
     * @param  Collection<int, Section>  $sections
     * @return array<int, ExamPeriod> academic year id => period
     */
    private function currentPeriods(Collection $sections, CarbonImmutable $today): array
    {
        return ExamPeriod::query()
            ->whereIn('academic_year_id', $sections->pluck('academic_year_id')->unique())
            ->whereDate('starts_on', '<=', $today->toDateString())
            ->orderBy('starts_on')
            ->get()
            ->keyBy('academic_year_id')
            ->all();
    }

    /** @return array<string, mixed> */
    private function section(Section $section): array
    {
        return [
            'id' => $section->id,
            'name' => $section->name,
            'class' => ['id' => $section->schoolClass->id, 'name' => $section->schoolClass->name, 'grade_level' => $section->schoolClass->grade_level],
            'academic_year' => ['id' => $section->academicYear->id, 'name' => $section->academicYear->name],
        ];
    }

    /** @return array{id: int, name: string} */
    private function period(ExamPeriod $period): array
    {
        return ['id' => $period->id, 'name' => $period->name];
    }
}
