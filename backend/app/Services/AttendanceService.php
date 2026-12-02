<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Models\AttendanceRecord;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Attendance rules in one place:
 * - Administrators may record and correct attendance for sections where they
 *   hold `attendance.correct` (a Main Admin: every section), for any date in the year.
 * - Teachers may record attendance for sections where they have an active
 *   assignment (any subject), and only for recent dates.
 * - Dates must be inside the section's academic year and not in the future.
 * - Students must be enrolled in the section.
 */
class AttendanceService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccessService $access,
    ) {}

    /** "Today" in the school's timezone, not the server's. */
    public function today(): CarbonImmutable
    {
        return CarbonImmutable::now(config('school.timezone'))->startOfDay();
    }

    public function canRecord(User $user, Section $section): bool
    {
        return match ($user->role) {
            UserRole::MainAdmin, UserRole::SubAdmin => $this->access->can($user, Capability::AttendanceCorrect, $section->id),
            UserRole::Teacher => (bool) $user->teacher?->teachesSection($section->id),
            default => false,
        };
    }

    /** Whether this user may still change attendance for this date. */
    public function isEditable(User $user, Section $section, CarbonImmutable $date): bool
    {
        return $this->dateProblem($user, $section, $date) === null;
    }

    /** Throws a validation error (field `date`) when the date may not be recorded. */
    public function assertDateAllowed(User $user, Section $section, CarbonImmutable $date): void
    {
        if ($problem = $this->dateProblem($user, $section, $date)) {
            throw ValidationException::withMessages(['date' => [$problem]]);
        }
    }

    private function dateProblem(User $user, Section $section, CarbonImmutable $date): ?string
    {
        // Compare calendar dates as Y-m-d strings: the values come from
        // different timezones (school vs. server), so comparing instants could
        // be off by a day.
        $day = $date->toDateString();
        $today = $this->today();
        $year = $section->academicYear;

        if ($day > $today->toDateString()) {
            return 'Attendance cannot be recorded for a future date.';
        }

        if ($day < $year->starts_on->toDateString() || $day > $year->ends_on->toDateString()) {
            return "The date must be within the {$year->name} academic year.";
        }

        // Administrators only get here with `attendance.correct`, which allows any date in the year.
        $days = config('school.attendance_correction_days');
        if (! $user->role->isAdministrator() && $day < $today->subDays($days)->toDateString()) {
            return "Teachers can only record attendance for the last {$days} days. Ask an administrator to correct older records.";
        }

        return null;
    }

    /**
     * Active students enrolled in the section, ordered by name.
     *
     * @return Collection<int, Student>
     */
    public function students(Section $section): Collection
    {
        return Student::query()
            ->whereHas('enrollments', fn ($q) => $q->where('section_id', $section->id))
            ->where('is_active', true)
            ->orderBy('name')
            ->get();
    }

    /**
     * Each student's record for the date, keyed by student id.
     *
     * @param  Collection<int, Student>  $students
     * @return Collection<int, AttendanceRecord>
     */
    public function recordsFor(Collection $students, CarbonImmutable $date): Collection
    {
        return AttendanceRecord::query()
            ->with('recorder')
            ->whereIn('student_id', $students->pluck('id'))
            ->whereDate('attendance_date', $date->toDateString())
            ->get()
            ->keyBy('student_id');
    }

    /**
     * Create or correct attendance for many students at once. Either every
     * record is saved or none is.
     *
     * @param  list<array{student_id: string, status: string, remarks?: string|null}>  $entries
     */
    public function saveMany(User $user, Section $section, CarbonImmutable $date, array $entries): void
    {
        $enrolled = $this->students($section)->keyBy('public_id');

        // Reject the whole request if any student is not in this section.
        $errors = [];
        foreach ($entries as $index => $entry) {
            if (! $enrolled->has($entry['student_id'])) {
                $errors["records.{$index}.student_id"] = ['This student is not enrolled in the section.'];
            }
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        DB::transaction(function () use ($user, $section, $date, $entries, $enrolled) {
            $existing = $this->recordsFor($enrolled->values(), $date);

            foreach ($entries as $entry) {
                $student = $enrolled[$entry['student_id']];
                $values = [
                    'status' => $entry['status'],
                    'remarks' => $entry['remarks'] ?? null,
                ];

                if ($record = $existing->get($student->id)) {
                    $record->fill($values);
                    if ($record->isDirty()) {
                        $record->recorded_by = $user->id;
                        $record->section_id = $section->id;
                        $record->save();
                        $this->audit->updated('attendance', $record);
                    }
                } else {
                    $record = AttendanceRecord::create($values + [
                        'student_id' => $student->id,
                        'section_id' => $section->id,
                        'attendance_date' => $date->toDateString(),
                        'recorded_by' => $user->id,
                    ]);
                    $this->audit->created('attendance', $record);
                }
            }
        });
    }

    /**
     * Count of each status per student between two dates (inclusive).
     *
     * @param  Collection<int, Student>  $students
     * @return Collection<int, array<string, int>> keyed by student id
     */
    public function summary(Collection $students, CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        $rows = AttendanceRecord::query()
            ->selectRaw('student_id, status, COUNT(*) as total')
            ->whereIn('student_id', $students->pluck('id'))
            ->whereDate('attendance_date', '>=', $from->toDateString())
            ->whereDate('attendance_date', '<=', $to->toDateString())
            ->groupBy('student_id', 'status')
            ->get();

        return $rows->groupBy('student_id')->map(
            fn ($group) => $group->mapWithKeys(fn ($row) => [$row->status->value => (int) $row->total])->all(),
        );
    }
}
