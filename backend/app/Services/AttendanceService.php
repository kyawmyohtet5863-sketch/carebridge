<?php

namespace App\Services;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Exceptions\CodedValidationException;
use App\Exceptions\RecordChangedException;
use App\Models\AttendanceRecord;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Attendance rules in one place:
 * - Administrators may record and correct attendance for sections where they
 *   hold `attendance.correct` (a Main Admin: every section), for any date in the year.
 * - Sub-admins with only `attendance.record` take recent registers like a
 *   teacher, but cannot change what was saved on an earlier day.
 * - Teachers may record attendance for sections where they have an active
 *   assignment (any subject), and only for recent dates.
 * - A teacher covering a lesson opens and saves that class's register on the
 *   day of the cover only, while it is today (LessonCovers).
 * - Dates must be inside the section's academic year, not in the future, and
 *   school days (SchoolCalendar).
 * - Students must be enrolled in the section.
 * - Saves are checked against the version each row was loaded with, and
 *   corrections of earlier-day values need a reason (RecordChanges).
 */
class AttendanceService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccessService $access,
        private readonly RecordChanges $changes,
        private readonly SchoolCalendar $calendar,
        private readonly SchoolClock $clock,
        private readonly LessonCovers $covers,
    ) {}

    /** "Today" in the school's timezone, not the server's. */
    public function today(): CarbonImmutable
    {
        return $this->clock->today();
    }

    /** `$date` is the day asked for, or null for more than one day, which covering a lesson never opens. */
    public function canRecord(User $user, Section $section, ?CarbonImmutable $date = null): bool
    {
        return match ($user->role) {
            UserRole::MainAdmin, UserRole::SubAdmin => $this->access->can($user, Capability::AttendanceRecord, $section->id)
                || $this->access->can($user, Capability::AttendanceCorrect, $section->id),
            UserRole::Teacher => $user->teacher !== null && ($user->teacher->teachesSection($section->id)
                || ($date?->toDateString() === $this->today()->toDateString() && $this->covers->coversToday($user->teacher, $section))),
            default => false,
        };
    }

    /**
     * Whether this user, who may record attendance here, may also change what
     * was saved on an earlier day. Teachers may, with a reason, for the same
     * recent dates they record.
     */
    public function canCorrect(User $user, Section $section): bool
    {
        return ! $user->role->isAdministrator() || $this->access->can($user, Capability::AttendanceCorrect, $section->id);
    }

    /** Whether this user may still change attendance for this date. */
    public function isEditable(User $user, Section $section, CarbonImmutable $date): bool
    {
        return ! $this->closedFor($user, $section)
            && $this->dateProblem($user, $section, $date) === null
            && $this->calendar->dayOff($date) === null;
    }

    /**
     * The section's year is before the year in effect (AcademicYear::isClosed):
     * only the Main Admin may still correct its attendance, with a reason.
     */
    public function closedFor(User $user, Section $section): bool
    {
        return $section->academicYear->isClosed() && $user->role !== UserRole::MainAdmin;
    }

    /**
     * Why there is no school on this date, or null (SchoolCalendar).
     *
     * @return array{type: 'weekly'|'closure', name: ?string}|null
     */
    public function dayOff(CarbonImmutable $date): ?array
    {
        return $this->calendar->dayOff($date);
    }

    /** Throws a validation error (field `date`) when the date may not be recorded. */
    public function assertDateAllowed(User $user, Section $section, CarbonImmutable $date): void
    {
        if ($this->closedFor($user, $section)) {
            throw CodedValidationException::withCodes(['date' => ['year_closed',
                "{$section->academicYear->name} is closed. Only the Main Admin can correct its attendance."]]);
        }
        if ($problem = $this->dateProblem($user, $section, $date)) {
            throw ValidationException::withMessages(['date' => [$problem]]);
        }
        // Never recorded on a day off, so a holiday cannot look like an absence.
        if ($off = $this->calendar->dayOff($date)) {
            throw CodedValidationException::withCodes(['date' => ['not_a_school_day', $off['name']
                ? "There is no school on this day ({$off['name']})."
                : 'There is no school on this day of the week.']]);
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

        // `attendance.correct` allows any date in the year.
        $days = config('school.attendance_correction_days');
        $anyDate = $user->role->isAdministrator() && $this->canCorrect($user, $section);
        if (! $anyDate && $day < $today->subDays($days)->toDateString()) {
            return "You can only record attendance for the last {$days} days. Ask an administrator who can correct attendance to change older records.";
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
     * What is saved for one student on one day, as compared and versioned.
     *
     * @return array{status: string, remarks: string|null}|null
     */
    public function values(?AttendanceRecord $record): ?array
    {
        return $record ? ['status' => $record->status->value, 'remarks' => $record->remarks] : null;
    }

    public function version(?AttendanceRecord $record): ?string
    {
        return $this->changes->version($this->values($record));
    }

    /** Whether changing this record now is a correction that needs a reason. */
    public function needsReason(?AttendanceRecord $record): bool
    {
        return $this->changes->isFromEarlierDay($record?->updated_at);
    }

    /**
     * Create or correct attendance for many students at once. Either every
     * record is saved or none is.
     *
     * Each entry carries the `version` it was loaded with (null for a student
     * with nothing saved). If anyone saved in between, nothing is saved and
     * the changed students are returned for review (409).
     *
     * @param  list<array{student_id: string, status: string, remarks?: string|null, version: string|null}>  $entries
     */
    public function saveMany(User $user, Section $section, CarbonImmutable $date, array $entries, ?string $reason = null): void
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

        try {
            DB::transaction(function () use ($user, $section, $date, $entries, $enrolled, $reason) {
                // Locked, so nobody can save these rows between the check and the save.
                $existing = AttendanceRecord::query()
                    ->with('recorder')
                    ->whereIn('student_id', $enrolled->pluck('id'))
                    ->whereDate('attendance_date', $date->toDateString())
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('student_id');

                $conflicts = [];
                $correctsEarlierDay = false;
                // A closed year: every change is a correction and needs a reason.
                $closedYear = $section->academicYear->isClosed();
                foreach ($entries as $entry) {
                    $student = $enrolled[$entry['student_id']];
                    $record = $existing->get($student->id);

                    if ($this->version($record) !== ($entry['version'] ?? null)) {
                        $conflicts[] = [
                            'student_id' => $student->public_id,
                            'name' => $student->name,
                            'current' => $this->values($record),
                            'version' => $this->version($record),
                            'changed_by' => $record?->recorder->name,
                            'changed_at' => $record?->updated_at?->toIso8601String(),
                        ];
                    }

                    $new = ['status' => $entry['status'], 'remarks' => $entry['remarks'] ?? null];
                    if ($this->values($record) !== $new && ($closedYear || ($record && $this->needsReason($record)))) {
                        $correctsEarlierDay = true;
                    }
                }
                if ($conflicts) {
                    throw new RecordChangedException($conflicts);
                }
                if ($correctsEarlierDay && ! $this->canCorrect($user, $section)) {
                    throw CodedValidationException::withCodes(['records' => [
                        'attendance_correction_not_allowed',
                        'You can take attendance, but not change what was saved on an earlier day.',
                    ]]);
                }
                $this->changes->assertReason($correctsEarlierDay, $reason);

                foreach ($entries as $entry) {
                    $student = $enrolled[$entry['student_id']];
                    $record = $existing->get($student->id);
                    $old = $this->values($record);
                    $new = ['status' => $entry['status'], 'remarks' => $entry['remarks'] ?? null];
                    if ($old === $new) {
                        continue;
                    }

                    if ($record) {
                        $record->fill($new);
                        $record->recorded_by = $user->id;
                        $record->section_id = $section->id;
                        $record->save();
                        $this->audit->updated('attendance', $record);
                    } else {
                        $record = AttendanceRecord::create($new + [
                            'student_id' => $student->id,
                            'section_id' => $section->id,
                            'attendance_date' => $date->toDateString(),
                            'recorded_by' => $user->id,
                        ]);
                        $this->audit->created('attendance', $record);
                    }

                    $this->changes->log('attendance', [
                        'student_id' => $student->id,
                        'section_id' => $section->id,
                        'attendance_date' => $date->toDateString(),
                    ], $old, $new, $user, $reason);
                }
            });
        } catch (UniqueConstraintViolationException) {
            // Someone else created a record for one of these students at the same moment.
            throw new RecordChangedException([]);
        }
    }

    /**
     * Correction history for one student on one day, newest first.
     *
     * @return list<array<string, mixed>>
     */
    public function history(Student $student, CarbonImmutable $date): array
    {
        return $this->changes->history('attendance', [
            'student_id' => $student->id,
            'attendance_date' => $date->toDateString(),
        ]);
    }

    /**
     * Ids of these students with any history on this day.
     *
     * @param  Collection<int, Student>  $students
     * @return array<int, true>
     */
    public function studentsWithHistory(Collection $students, CarbonImmutable $date): array
    {
        return $this->changes->studentsWithHistory('attendance', $students->pluck('id')->all(), [
            'attendance_date' => $date->toDateString(),
        ]);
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
