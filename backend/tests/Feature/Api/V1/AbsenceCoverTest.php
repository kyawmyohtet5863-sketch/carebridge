<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\LessonCover;
use App\Models\LessonPeriod;
use App\Models\SchoolClosure;
use App\Models\Section;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\TeacherAbsence;
use App\Models\TeacherAssignment;
use App\Models\TimetableLesson;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * A teacher is away: their lessons, who covers them, and what covering opens.
 *
 * The week: Math teaches 7A on Tuesday (1) and Thursday (1), and 8A on Tuesday
 * (2). English teaches 7A on Tuesday (2). Science has no lessons.
 */
class AbsenceCoverTest extends TestCase
{
    use RefreshDatabase;

    private const TUESDAY = '2026-11-10';

    private const THURSDAY = '2026-11-12';

    private User $admin;

    private User $office7A;

    private User $math;

    private User $english;

    private User $science;

    private Section $section7A;

    private Section $section8A;

    private LessonPeriod $first;

    private LessonPeriod $second;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-11-09 03:00:00'); // a Monday

        $this->admin = $this->user('admin');
        $this->office7A = $this->user('office.7a');
        $this->math = $this->user('math.teacher');
        $this->english = $this->user('english.teacher');
        $this->science = User::factory()->create(['name' => 'Demo Science Teacher', 'role' => UserRole::Teacher]);
        Teacher::create(['user_id' => $this->science->id, 'staff_number' => 'T-003']);
        $this->section7A = $this->section(7);
        $this->section8A = $this->section(8);
        $this->first = LessonPeriod::create(['name' => 'Period 1', 'starts_at' => '08:00', 'ends_at' => '08:45']);
        $this->second = LessonPeriod::create(['name' => 'Period 2', 'starts_at' => '08:50', 'ends_at' => '09:35']);
        $this->lesson($this->math, $this->section7A, 2, $this->first);
        $this->lesson($this->math, $this->section7A, 4, $this->first);
        $this->lesson($this->math, $this->section8A, 2, $this->second);
        $this->lesson($this->english, $this->section7A, 2, $this->second);
    }

    private function user(string $name): User
    {
        return User::where('email', "{$name}@carebridge.test")->firstOrFail();
    }

    private function section(int $grade): Section
    {
        return Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', $grade))->where('name', 'A')->firstOrFail();
    }

    private function assignment(User $teacher, Section $section): TeacherAssignment
    {
        return TeacherAssignment::where('teacher_id', $teacher->teacher->id)->where('section_id', $section->id)->firstOrFail();
    }

    private function lesson(User $teacher, Section $section, int $weekday, LessonPeriod $period): void
    {
        TimetableLesson::create([
            'section_id' => $section->id, 'weekday' => $weekday, 'lesson_period_id' => $period->id,
            'teacher_assignment_id' => $this->assignment($teacher, $section)->id,
        ]);
    }

    private function record(User $teacher, string $from, string $to, ?string $note = null): TestResponse
    {
        return $this->actingAs($this->admin)->postJson('/api/v1/teacher-absences', [
            'teacher_id' => $teacher->public_id, 'starts_on' => $from, 'ends_on' => $to, 'note' => $note,
        ]);
    }

    private function away(User $teacher, string $from, ?string $to = null): TeacherAbsence
    {
        return TeacherAbsence::findOrFail($this->record($teacher, $from, $to ?? $from)->assertCreated()->json('data.id'));
    }

    private function cover(User $by, TeacherAbsence $absence, string $date, Section $section, LessonPeriod $period, ?User $teacher, ?User $seen = null): TestResponse
    {
        return $this->actingAs($by)->putJson("/api/v1/teacher-absences/{$absence->id}/cover", [
            'date' => $date, 'section_id' => $section->id, 'lesson_period_id' => $period->id,
            'teacher_id' => $teacher?->public_id, 'seen_teacher_id' => $seen?->public_id,
        ]);
    }

    private function grant(Capability $capability, ?Section $section): void
    {
        AccessGrant::create([
            'user_id' => $this->office7A->id, 'capability' => $capability, 'section_id' => $section?->id,
            'reason' => 'Test.', 'granted_by' => $this->admin->id,
        ]);
    }

    /** @return list<array<string, mixed>> */
    private function registerFor(Section $section): array
    {
        return Student::whereHas('enrollments', fn ($q) => $q->where('section_id', $section->id))->where('is_active', true)->get()
            ->map(fn (Student $s) => ['student_id' => $s->public_id, 'status' => 'present', 'version' => null])->all();
    }

    public function test_an_absence_lists_the_lessons_and_who_is_free(): void
    {
        $lessons = $this->record($this->math, self::TUESDAY, self::THURSDAY, 'Family matter')->assertCreated()
            ->assertJsonPath('data.teacher.name', 'Demo Math Teacher')
            ->assertJsonPath('data.note', 'Family matter')
            ->assertJsonPath('data.editable', true)
            ->json('data.lessons');

        $this->assertSame([self::TUESDAY, self::TUESDAY, self::THURSDAY], array_column($lessons, 'date'));
        $this->assertSame([$this->first->id, $this->second->id, $this->first->id], array_column($lessons, 'lesson_period_id'));
        $this->assertSame([null, null, null], array_column($lessons, 'cover'));
        // English knows 7A, so comes first. In the second period English teaches.
        $this->assertSame(
            [['Demo English Teacher', 'class'], ['Demo Science Teacher', null]],
            array_map(fn ($t) => [$t['name'], $t['knows']], $lessons[0]['free']),
        );
        $this->assertSame(['Demo Science Teacher'], array_column($lessons[1]['free'], 'name'));

        $this->getJson('/api/v1/teacher-absences')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.lessons', 3)->assertJsonPath('data.0.covered', 0)->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/teacher-absences?when=past')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/overview')->assertOk()->assertJsonPath('data.cover', ['lessons' => 3, 'first_on' => self::TUESDAY]);
        // The note is not copied to the audit log.
        $this->assertStringNotContainsString('Family matter', (string) json_encode(AuditLog::where('action', 'teacher_absence.created')->sole()->new_values));
    }

    public function test_days_off_have_no_lessons_to_cover(): void
    {
        SchoolClosure::create(['name' => 'Full moon', 'starts_on' => self::TUESDAY, 'ends_on' => self::TUESDAY, 'created_by' => $this->admin->id]);

        $this->record($this->math, self::TUESDAY, '2026-11-15')->assertCreated()
            ->assertJsonCount(1, 'data.lessons')->assertJsonPath('data.lessons.0.date', self::THURSDAY);
    }

    public function test_absence_dates_are_checked(): void
    {
        $this->record($this->math, self::THURSDAY, self::TUESDAY)->assertUnprocessable()->assertJsonPath('error_codes.ends_on', ['absence_end']);
        $this->record($this->math, '2026-11-01', '2026-12-02')->assertUnprocessable()->assertJsonPath('error_codes.ends_on', ['absence_too_long']);
        $this->record($this->admin, self::TUESDAY, self::TUESDAY)->assertUnprocessable()->assertJsonValidationErrors('teacher_id');

        $this->away($this->math, self::TUESDAY, self::THURSDAY);
        $this->record($this->math, self::THURSDAY, '2026-11-13')->assertUnprocessable()->assertJsonPath('error_codes.starts_on', ['absence_overlap']);
        $this->record($this->math, '2026-11-13', '2026-11-13')->assertCreated();
        $this->record($this->english, self::TUESDAY, self::TUESDAY)->assertCreated();
    }

    public function test_the_admin_chooses_changes_and_removes_cover(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);

        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->english)->assertOk()
            ->assertJsonPath('data.lessons.0.cover.name', 'Demo English Teacher')
            // Still listed for the lesson they cover.
            ->assertJsonPath('data.lessons.0.free.0.name', 'Demo English Teacher');
        $this->getJson('/api/v1/overview')->assertJsonPath('data.cover.lessons', 1);

        // Someone who still sees "nobody" does not overwrite it.
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertConflict();
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science, $this->english)->assertOk()
            ->assertJsonPath('data.lessons.0.cover.name', 'Demo Science Teacher');
        $log = AuditLog::where('action', 'lesson_cover.updated')->latest('id')->first();
        $this->assertSame(['Demo English Teacher', 'Demo Science Teacher'], [$log->old_values['cover'], $log->new_values['cover']]);
        $this->assertSame('Grade 7 A', $log->new_values['class']);
        $this->getJson('/api/v1/audit-log?category=school')->assertOk()
            ->assertJsonPath('data.0.action', 'lesson_cover.updated')->assertJsonPath('data.0.record', 'Demo Math Teacher');

        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, null, $this->science)->assertOk()
            ->assertJsonPath('data.lessons.0.cover', null);
        $this->assertSame(0, LessonCover::count());
    }

    public function test_only_a_teacher_who_is_here_and_free_can_cover(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $try = fn (Section $section, LessonPeriod $period, User $teacher) => $this->cover($this->admin, $absence, self::TUESDAY, $section, $period, $teacher);

        // Teaches 7A then.
        $try($this->section8A, $this->second, $this->english)->assertUnprocessable()->assertJsonPath('error_codes.teacher_id', ['cover_teacher_busy']);
        // Away, or not a teacher.
        $try($this->section8A, $this->second, $this->math)->assertUnprocessable()->assertJsonPath('error_codes.teacher_id', ['cover_teacher_not_allowed']);
        $try($this->section8A, $this->second, $this->admin)->assertUnprocessable()->assertJsonPath('error_codes.teacher_id', ['cover_teacher_not_allowed']);
        // Already covers another class then: English is away too, and Science takes 7A.
        $english = $this->away($this->english, self::TUESDAY);
        $this->cover($this->admin, $english, self::TUESDAY, $this->section7A, $this->second, $this->science)->assertOk();
        $try($this->section8A, $this->second, $this->science)->assertUnprocessable()->assertJsonPath('error_codes.teacher_id', ['cover_teacher_busy']);
        // Not a lesson of this absence.
        $this->cover($this->admin, $absence, self::THURSDAY, $this->section7A, $this->first, $this->science)->assertConflict();
    }

    public function test_cover_is_planned_for_today_or_later(): void
    {
        $absence = $this->away($this->math, '2026-11-05', self::TUESDAY);
        $this->cover($this->admin, $absence, '2026-11-05', $this->section7A, $this->first, $this->science)
            ->assertUnprocessable()->assertJsonPath('error_codes.date', ['cover_past']);
        $this->getJson("/api/v1/teacher-absences/{$absence->id}")->assertOk()
            ->assertJsonPath('data.lessons.0.open', false)->assertJsonPath('data.lessons.0.free', []);
    }

    public function test_a_past_cover_stays_when_the_timetable_changes(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();

        $this->travelTo('2026-11-11 03:00:00');
        $this->putJson("/api/v1/timetable/sections/{$this->section7A->id}/slot", [
            'weekday' => 2, 'lesson_period_id' => $this->first->id, 'assignment_id' => null,
            'seen_assignment_id' => $this->assignment($this->math, $this->section7A)->id,
        ])->assertOk();

        $this->getJson("/api/v1/teacher-absences/{$absence->id}")->assertOk()
            ->assertJsonPath('data.lessons.0.cover.name', 'Demo Science Teacher')
            ->assertJsonPath('data.lessons.0.subject.name', 'Mathematics');
        $this->deleteJson("/api/v1/lesson-periods/{$this->first->id}")->assertConflict();
    }

    public function test_a_planned_cover_ends_when_the_lesson_changes(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();

        $this->putJson("/api/v1/timetable/sections/{$this->section7A->id}/slot", [
            'weekday' => 2, 'lesson_period_id' => $this->first->id,
            'assignment_id' => $this->assignment($this->english, $this->section7A)->id,
            'seen_assignment_id' => $this->assignment($this->math, $this->section7A)->id,
        ])->assertOk();

        $this->assertSame(0, LessonCover::count());
        $this->assertSame('Demo Science Teacher', AuditLog::where('action', 'lesson_cover.updated')->latest('id')->first()->old_values['cover']);
    }

    public function test_a_cover_teacher_who_gets_a_lesson_then_no_longer_covers(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section8A, $this->second, $this->science)->assertOk();
        $new = TeacherAssignment::create([
            'teacher_id' => $this->science->teacher->id, 'section_id' => $this->section7A->id,
            'subject_id' => $this->assignment($this->math, $this->section7A)->subject_id, 'is_active' => true,
        ]);

        $this->putJson("/api/v1/timetable/sections/{$this->section7A->id}/slot", [
            'weekday' => 2, 'lesson_period_id' => $this->second->id, 'assignment_id' => $new->id,
            'seen_assignment_id' => $this->assignment($this->english, $this->section7A)->id,
        ])->assertOk();
        $this->assertSame(0, LessonCover::count());
    }

    public function test_changing_or_removing_an_absence_takes_its_covers_away(): void
    {
        $absence = $this->away($this->math, self::TUESDAY, self::THURSDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();
        $this->cover($this->admin, $absence, self::THURSDAY, $this->section7A, $this->first, $this->science)->assertOk();

        $this->patchJson("/api/v1/teacher-absences/{$absence->id}", ['ends_on' => '2026-11-11'])->assertOk()
            ->assertJsonPath('data.ends_on', '2026-11-11')->assertJsonCount(2, 'data.lessons');
        $this->assertSame([self::TUESDAY], LessonCover::all()->map(fn (LessonCover $c) => $c->date->toDateString())->all());
        $this->patchJson("/api/v1/teacher-absences/{$absence->id}", ['ends_on' => '2026-11-09'])->assertUnprocessable()
            ->assertJsonPath('error_codes.ends_on', ['absence_end']);

        $this->deleteJson("/api/v1/teacher-absences/{$absence->id}")->assertNoContent();
        $this->assertSame([0, 0], [LessonCover::count(), TeacherAbsence::count()]);
        $this->assertTrue(AuditLog::where('action', 'teacher_absence.deleted')->exists());
    }

    public function test_someone_who_covers_and_is_then_away_no_longer_covers(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();

        $this->away($this->science, '2026-11-09', self::TUESDAY);
        $this->assertSame(0, LessonCover::count());
    }

    public function test_a_switched_off_account_is_no_cover(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();
        $this->science->update(['is_active' => false]);

        $this->getJson("/api/v1/teacher-absences/{$absence->id}")->assertJsonPath('data.lessons.0.cover', null);
        $this->getJson('/api/v1/timetable/day?date='.self::TUESDAY)->assertJsonPath('data.lessons.0.away.cover', null);
        // Someone else can take it over.
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->english)->assertOk()
            ->assertJsonPath('data.lessons.0.cover.name', 'Demo English Teacher');
    }

    public function test_the_day_shows_who_is_away_and_who_covers(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();

        $lessons = $this->getJson('/api/v1/timetable/day?date='.self::TUESDAY)->assertOk()->json('data.lessons');
        $this->assertSame(['Mathematics', 'English', 'Mathematics'], array_column(array_column($lessons, 'subject'), 'name'));
        $this->assertSame([$absence->id, 'Demo Science Teacher'], [$lessons[0]['away']['absence_id'], $lessons[0]['away']['cover']['name']]);
        $this->assertNull($lessons[1]['away']);
        $this->assertSame(['absence_id' => $absence->id, 'cover' => null, 'cancelled' => false], $lessons[2]['away']);
        $this->assertSame([null], array_column($this->getJson('/api/v1/timetable/day?date='.self::THURSDAY)->json('data.lessons'), 'away'));
    }

    public function test_covering_opens_attendance_for_that_class_on_that_day_only(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();
        $id = $this->section7A->id;
        $open = fn (string $query = '') => $this->actingAs($this->science)->getJson("/api/v1/attendance?section_id={$id}{$query}");

        // The day before: not yet.
        $open()->assertForbidden();
        $open('&date='.self::TUESDAY)->assertForbidden();

        $this->travelTo(self::TUESDAY.' 03:00:00');
        $open()->assertOk()->assertJsonPath('data.editable', true);
        $this->postJson('/api/v1/attendance/bulk', ['section_id' => $id, 'date' => self::TUESDAY, 'records' => $this->registerFor($this->section7A)])
            ->assertOk()->assertJsonPath('data.students.0.recorded_by', 'Demo Science Teacher');
        $student = $this->registerFor($this->section7A)[0]['student_id'];
        $this->getJson("/api/v1/attendance/history?section_id={$id}&date=".self::TUESDAY."&student_id={$student}")->assertOk();

        // No other day, class, or kind of record.
        $open('&date=2026-11-09')->assertForbidden();
        $this->postJson('/api/v1/attendance/bulk', ['section_id' => $id, 'date' => '2026-11-09', 'records' => $this->registerFor($this->section7A)])->assertForbidden();
        $this->getJson("/api/v1/attendance/summary?section_id={$id}&from=".self::TUESDAY.'&to='.self::TUESDAY)->assertForbidden();
        $this->getJson("/api/v1/attendance?section_id={$this->section8A->id}")->assertForbidden();
        $this->getJson("/api/v1/my/students/{$student}")->assertNotFound();
        $this->getJson('/api/v1/my/assignments')->assertOk()->assertJsonCount(0, 'data');

        // The day after: closed again.
        $this->travelTo('2026-11-11 03:00:00');
        $open('&date='.self::TUESDAY)->assertForbidden();
        $open()->assertForbidden();
    }

    public function test_the_covering_teacher_sees_it_in_today_and_their_timetable(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();

        $this->actingAs($this->science)->getJson('/api/v1/my/today')->assertOk()->assertJsonPath('data.covers', []);
        $this->getJson('/api/v1/my/timetable')->assertOk()
            ->assertJsonPath('data.covers.0.date', self::TUESDAY)
            ->assertJsonPath('data.covers.0.for_teacher', 'Demo Math Teacher')
            ->assertJsonPath('data.covers.0.period.name', 'Period 1')
            ->assertJsonPath('data.absences', []);
        // The absent teacher sees the days, not the note.
        $this->assertSame([['starts_on' => self::TUESDAY, 'ends_on' => self::TUESDAY]],
            $this->actingAs($this->math)->getJson('/api/v1/my/timetable')->json('data.absences'));

        $this->travelTo(self::TUESDAY.' 03:00:00');
        $this->actingAs($this->science)->getJson('/api/v1/my/today')->assertOk()->assertJsonPath('data.covers.0.subject.name', 'Mathematics');

        // A closure announced that morning: nothing to cover.
        SchoolClosure::create(['name' => 'Flood', 'starts_on' => self::TUESDAY, 'ends_on' => self::TUESDAY, 'created_by' => $this->admin->id]);
        $this->getJson('/api/v1/my/today')->assertJsonPath('data.covers', []);
    }

    public function test_a_sub_admin_for_one_class_covers_only_that_class(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $absence->update(['note' => 'Private']);
        $this->actingAs($this->office7A)->getJson('/api/v1/teacher-absences')->assertForbidden();

        $this->grant(Capability::AssignmentsManage, $this->section7A);
        $this->getJson('/api/v1/teacher-absences')->assertOk()->assertJsonPath('data.0.lessons', 1)->assertJsonPath('data.0.note', null);
        $this->getJson("/api/v1/teacher-absences/{$absence->id}")->assertOk()
            ->assertJsonPath('data.editable', false)->assertJsonPath('data.limited', true)
            ->assertJsonPath('data.note', null)->assertJsonCount(1, 'data.lessons');
        $this->getJson('/api/v1/overview')->assertJsonPath('data.cover.lessons', 1);
        $this->cover($this->office7A, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();
        $this->cover($this->office7A, $absence, self::TUESDAY, $this->section8A, $this->second, $this->science)->assertForbidden();

        // Absences themselves are for school-wide administrators.
        $this->postJson('/api/v1/teacher-absences', ['teacher_id' => $this->english->public_id, 'starts_on' => self::TUESDAY, 'ends_on' => self::TUESDAY])->assertForbidden();
        $this->patchJson("/api/v1/teacher-absences/{$absence->id}", ['ends_on' => self::TUESDAY])->assertForbidden();
        $this->deleteJson("/api/v1/teacher-absences/{$absence->id}")->assertForbidden();

        // A teacher without lessons in their class.
        $other = $this->away($this->science, self::THURSDAY);
        $this->actingAs($this->office7A)->getJson("/api/v1/teacher-absences/{$other->id}")->assertNotFound();
        $this->getJson('/api/v1/teacher-absences')->assertJsonCount(1, 'data');
    }

    private function cancel(TeacherAbsence $absence, Section $section, LessonPeriod $period, array $more = []): TestResponse
    {
        return $this->actingAs($this->admin)->putJson("/api/v1/teacher-absences/{$absence->id}/cover", $more + [
            'date' => self::TUESDAY, 'section_id' => $section->id, 'lesson_period_id' => $period->id,
            'teacher_id' => null, 'cancelled' => true, 'seen_teacher_id' => null,
        ]);
    }

    public function test_a_lesson_is_cancelled_instead_of_covered(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        $this->cancel($absence, $this->section7A, $this->first)->assertOk()
            ->assertJsonPath('data.lessons.0.cancelled', true)->assertJsonPath('data.lessons.0.cover', null);
        $this->getJson('/api/v1/overview')->assertJsonPath('data.cover.lessons', 1);
        $this->getJson('/api/v1/teacher-absences')->assertJsonPath('data.0.covered', 1);
        $this->getJson('/api/v1/timetable/day?date='.self::TUESDAY)->assertJsonPath('data.lessons.0.away.cancelled', true);
        $this->assertSame('cancelled', AuditLog::where('action', 'lesson_cover.updated')->latest('id')->first()->new_values['cover']);

        // Two lessons at the same time may both be cancelled.
        $english = $this->away($this->english, self::TUESDAY);
        $this->cancel($absence, $this->section8A, $this->second)->assertOk();
        $this->cancel($english, $this->section7A, $this->second)->assertOk();

        // Someone who still sees "undecided" does not overwrite it.
        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertConflict();
        $this->cancel($absence, $this->section7A, $this->first, [
            'teacher_id' => $this->science->public_id, 'cancelled' => false, 'seen_cancelled' => true,
        ])->assertOk()->assertJsonPath('data.lessons.0.cover.name', 'Demo Science Teacher')->assertJsonPath('data.lessons.0.cancelled', false);
        $this->cancel($absence, $this->section7A, $this->first, ['teacher_id' => $this->science->public_id])->assertUnprocessable();
    }

    public function test_families_see_cover_and_cancelled_lessons_but_never_an_absence(): void
    {
        $guardian = $this->user('guardian.one');
        $child = $guardian->guardian->students()->where('student_number', 'S-0001')->firstOrFail();
        $this->assertSame($this->section7A->id, $child->currentEnrollment->section_id);
        $week = fn (string $query = '') => $this->actingAs($guardian)->getJson("/api/v1/my/children/{$child->public_id}/timetable{$query}");

        $absence = $this->away($this->math, self::TUESDAY, self::THURSDAY);
        $absence->update(['note' => 'Private']);
        // Nothing decided yet: the plan as usual.
        $response = $week()->assertOk()->assertJsonPath('data.section.name', 'A')->assertJsonPath('data.today', '2026-11-09');
        $this->assertSame(['2026-11-09', self::TUESDAY, '2026-11-11', self::THURSDAY, '2026-11-13'], $response->json('data.days.*.date'));
        $this->assertSame([
            ['Mathematics', 'Demo Math Teacher', null, false], ['English', 'Demo English Teacher', null, false],
        ], array_map(fn ($l) => [$l['subject']['name'], $l['teacher'], $l['cover_teacher'], $l['cancelled']], $response->json('data.days.1.lessons')));
        $this->assertStringNotContainsStringIgnoringCase('absen', $response->getContent());
        $this->assertStringNotContainsString('away', $response->getContent());

        $this->cover($this->admin, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertOk();
        $this->cancel($absence, $this->section7A, $this->first, ['date' => self::THURSDAY])->assertOk();
        $response = $week()->assertOk()
            ->assertJsonPath('data.days.1.lessons.0.cover_teacher', 'Demo Science Teacher')
            ->assertJsonPath('data.days.3.lessons.0.cancelled', true)
            ->assertJsonPath('data.days.3.lessons.0.cover_teacher', null);
        $this->assertStringNotContainsString('Private', $response->getContent());

        // Next week is the plan again; a holiday has no lessons.
        SchoolClosure::create(['name' => 'Full moon', 'starts_on' => '2026-11-19', 'ends_on' => '2026-11-19', 'created_by' => $this->admin->id]);
        $week('?week=next')->assertOk()->assertJsonPath('data.days.0.date', '2026-11-16')
            ->assertJsonPath('data.days.1.lessons.0.cover_teacher', null)
            ->assertJsonPath('data.days.3.day_off.name', 'Full moon')->assertJsonPath('data.days.3.lessons', []);
        $week('?week=2020-01-01')->assertUnprocessable();

        // A covering account switched off since is no cover.
        $this->science->update(['is_active' => false]);
        $week()->assertJsonPath('data.days.1.lessons.0.cover_teacher', null);
    }

    public function test_a_family_sees_only_their_own_childs_timetable(): void
    {
        $guardian = $this->user('guardian.one');
        $own = $guardian->guardian->students()->where('student_number', 'S-0001')->firstOrFail();
        $other = Student::whereDoesntHave('guardians', fn ($q) => $q->whereKey($guardian->guardian->id))->firstOrFail();

        $this->actingAs($guardian)->getJson("/api/v1/my/children/{$other->public_id}/timetable")->assertNotFound();
        $this->actingAs($this->admin)->getJson("/api/v1/my/children/{$own->public_id}/timetable")->assertForbidden();
        $this->actingAs($this->math)->getJson("/api/v1/my/children/{$own->public_id}/timetable")->assertForbidden();

        // A child who left has no class any more.
        $own->update(['is_active' => false]);
        $this->actingAs($guardian)->getJson("/api/v1/my/children/{$own->public_id}/timetable")->assertOk()
            ->assertJsonPath('data.section', null)->assertJsonPath('data.days', []);
    }

    public function test_teachers_and_guardians_do_not_see_absences(): void
    {
        $absence = $this->away($this->math, self::TUESDAY);
        foreach ([$this->science, $this->user('guardian.one')] as $user) {
            $this->actingAs($user)->getJson('/api/v1/teacher-absences')->assertForbidden();
            $this->getJson("/api/v1/teacher-absences/{$absence->id}")->assertForbidden();
            $this->cover($user, $absence, self::TUESDAY, $this->section7A, $this->first, $this->science)->assertForbidden();
        }
    }
}
