<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AcademicYear;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\LessonPeriod;
use App\Models\Section;
use App\Models\TeacherAssignment;
use App\Models\TimetableLesson;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** The weekly timetable: who teaches which class, on which day and at what time. */
class TimetableTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $office7A;

    private User $mathTeacher;

    private User $englishTeacher;

    private Section $section7A;

    private Section $section8A;

    private LessonPeriod $first;

    private LessonPeriod $second;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-11-10 09:00:00'); // a Tuesday

        $this->admin = $this->user('admin');
        $this->office7A = $this->user('office.7a');
        $this->mathTeacher = $this->user('math.teacher');
        $this->englishTeacher = $this->user('english.teacher');
        $this->section7A = $this->section(7, 'A');
        $this->section8A = $this->section(8, 'A');
        $this->second = LessonPeriod::create(['name' => 'Period 2', 'starts_at' => '08:50', 'ends_at' => '09:35']);
        $this->first = LessonPeriod::create(['name' => 'Period 1', 'starts_at' => '08:00', 'ends_at' => '08:45']);
    }

    private function user(string $name): User
    {
        return User::where('email', "{$name}@carebridge.test")->firstOrFail();
    }

    private function section(int $grade, string $name): Section
    {
        return Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', $grade))->where('name', $name)->firstOrFail();
    }

    private function assignment(User $teacher, Section $section): TeacherAssignment
    {
        return TeacherAssignment::where('teacher_id', $teacher->teacher->id)->where('section_id', $section->id)->firstOrFail();
    }

    private function plan(User $user, Section $section, int $weekday, LessonPeriod $period, ?TeacherAssignment $to, ?TeacherAssignment $seen = null): TestResponse
    {
        return $this->actingAs($user)->putJson("/api/v1/timetable/sections/{$section->id}/slot", [
            'weekday' => $weekday,
            'lesson_period_id' => $period->id,
            'assignment_id' => $to?->id,
            'seen_assignment_id' => $seen?->id,
        ]);
    }

    private function grant(Capability $capability, ?Section $section): void
    {
        AccessGrant::create([
            'user_id' => $this->office7A->id, 'capability' => $capability, 'section_id' => $section?->id,
            'reason' => 'Test.', 'granted_by' => $this->admin->id,
        ]);
    }

    public function test_lesson_times_are_in_order_and_do_not_overlap(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/lesson-periods')->assertOk()
            ->assertJsonPath('data.*.name', ['Period 1', 'Period 2']);

        $add = fn (string $from, string $to) => $this->postJson('/api/v1/lesson-periods', ['name' => 'Extra', 'starts_at' => $from, 'ends_at' => $to]);
        $add('08:30', '08:55')->assertUnprocessable()->assertJsonPath('error_codes.starts_at', ['lesson_period_overlap']);
        $add('11:00', '10:00')->assertUnprocessable()->assertJsonPath('error_codes.ends_at', ['lesson_period_end']);
        $add('8 am', '10:00')->assertUnprocessable();
        // One may start the moment the one before it ends.
        $add('09:35', '10:20')->assertCreated()->assertJsonPath('data.2.name', 'Extra');

        $this->putJson("/api/v1/lesson-periods/{$this->first->id}", ['name' => 'Period 1', 'starts_at' => '07:55', 'ends_at' => '08:40'])
            ->assertOk()->assertJsonPath('data.0.starts_at', '07:55');
        $this->assertTrue(AuditLog::where('action', 'lesson_period.updated')->exists());
    }

    public function test_a_lesson_time_in_use_is_not_deleted(): void
    {
        $this->plan($this->admin, $this->section7A, 2, $this->first, $this->assignment($this->mathTeacher, $this->section7A))->assertOk();

        $this->deleteJson("/api/v1/lesson-periods/{$this->first->id}")->assertConflict();
        $this->deleteJson("/api/v1/lesson-periods/{$this->second->id}")->assertNoContent();
    }

    public function test_the_admin_plans_changes_and_empties_a_lesson(): void
    {
        $math = $this->assignment($this->mathTeacher, $this->section7A);
        $english = $this->assignment($this->englishTeacher, $this->section7A);

        $this->plan($this->admin, $this->section7A, 2, $this->first, $math)->assertOk()
            ->assertJsonPath('data.weekdays', [1, 2, 3, 4, 5])
            ->assertJsonPath('data.lessons.0.subject.name', 'Mathematics')
            ->assertJsonPath('data.lessons.0.teacher.name', 'Demo Math Teacher')
            ->assertJsonPath('data.lessons.0.needs_teacher', false)
            ->assertJsonCount(2, 'data.assignments');
        $this->plan($this->admin, $this->section7A, 2, $this->first, $english, $math)->assertOk()
            ->assertJsonCount(1, 'data.lessons')->assertJsonPath('data.lessons.0.subject.name', 'English');

        $log = AuditLog::where('action', 'timetable.updated')->latest('id')->first();
        $this->assertSame('Mathematics · Demo Math Teacher', $log->old_values['lesson']);
        $this->assertSame('English · Demo English Teacher', $log->new_values['lesson']);
        $this->getJson('/api/v1/audit-log?category=school')->assertOk()
            ->assertJsonPath('data.0.action', 'timetable.updated')
            ->assertJsonPath('data.0.record', 'Grade 7 A (2026-2027)');

        $this->plan($this->admin, $this->section7A, 2, $this->first, null, $english)->assertOk()->assertJsonCount(0, 'data.lessons');
    }

    public function test_a_teacher_is_not_planned_in_two_classes_at_once(): void
    {
        $in7A = $this->assignment($this->mathTeacher, $this->section7A);
        $in8A = $this->assignment($this->mathTeacher, $this->section8A);
        $this->plan($this->admin, $this->section7A, 2, $this->first, $in7A)->assertOk();

        $this->plan($this->admin, $this->section8A, 2, $this->first, $in8A)->assertUnprocessable()
            ->assertJsonPath('error_codes.assignment_id', ['timetable_teacher_busy'])
            ->assertJsonPath('errors.assignment_id.0', 'Demo Math Teacher already teaches Grade 7 A at this time.');
        $this->plan($this->admin, $this->section8A, 2, $this->second, $in8A)->assertOk();
        $this->plan($this->admin, $this->section8A, 3, $this->first, $in8A)->assertOk();
    }

    public function test_only_current_teachers_of_the_class_on_school_days(): void
    {
        $math = $this->assignment($this->mathTeacher, $this->section7A);

        $this->plan($this->admin, $this->section7A, 2, $this->first, $this->assignment($this->mathTeacher, $this->section8A))
            ->assertUnprocessable()->assertJsonPath('error_codes.assignment_id', ['timetable_assignment_not_allowed']);
        $this->plan($this->admin, $this->section7A, 6, $this->first, $math)
            ->assertUnprocessable()->assertJsonPath('error_codes.weekday', ['not_a_school_day']);
        $math->update(['is_active' => false]);
        $this->plan($this->admin, $this->section7A, 2, $this->first, $math)
            ->assertUnprocessable()->assertJsonPath('error_codes.assignment_id', ['timetable_assignment_not_allowed']);
        $this->assertSame(0, TimetableLesson::count());
    }

    public function test_a_change_by_someone_else_is_not_overwritten(): void
    {
        $math = $this->assignment($this->mathTeacher, $this->section7A);
        $english = $this->assignment($this->englishTeacher, $this->section7A);
        $this->plan($this->admin, $this->section7A, 2, $this->first, $math)->assertOk();

        $this->plan($this->admin, $this->section7A, 2, $this->first, $english)->assertConflict();
        $this->plan($this->admin, $this->section7A, 2, $this->first, null, $english)->assertConflict();
        $this->assertSame($math->id, TimetableLesson::sole()->teacher_assignment_id);
    }

    public function test_a_lesson_stays_and_needs_a_teacher_when_the_assignment_is_switched_off(): void
    {
        $math = $this->assignment($this->mathTeacher, $this->section7A);
        $this->plan($this->admin, $this->section7A, 2, $this->first, $math)->assertOk();

        $this->deleteJson("/api/v1/teacher-assignments/{$math->id}")->assertConflict();
        $this->patchJson("/api/v1/teacher-assignments/{$math->id}", ['is_active' => false])->assertOk();

        $this->getJson("/api/v1/timetable/sections/{$this->section7A->id}")->assertOk()
            ->assertJsonPath('data.lessons.0.needs_teacher', true)->assertJsonCount(1, 'data.assignments');
        $this->getJson('/api/v1/timetable/day')->assertOk()->assertJsonPath('data.lessons.0.needs_teacher', true);
        $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/timetable')->assertOk()->assertJsonCount(0, 'data.lessons');
    }

    public function test_by_teacher_and_by_day(): void
    {
        $this->plan($this->admin, $this->section8A, 2, $this->second, $this->assignment($this->mathTeacher, $this->section8A))->assertOk();
        $this->plan($this->admin, $this->section7A, 2, $this->first, $this->assignment($this->mathTeacher, $this->section7A))->assertOk();
        $this->plan($this->admin, $this->section7A, 2, $this->second, $this->assignment($this->englishTeacher, $this->section7A))->assertOk();
        $this->plan($this->admin, $this->section7A, 3, $this->first, $this->assignment($this->englishTeacher, $this->section7A))->assertOk();

        $this->getJson("/api/v1/timetable/teachers/{$this->mathTeacher->public_id}")->assertOk()
            ->assertJsonPath('data.limited', false)
            ->assertJsonPath('data.lessons.*.section.class.name', ['Grade 7', 'Grade 8']);

        // Today at school is a Tuesday.
        $this->getJson('/api/v1/timetable/day')->assertOk()
            ->assertJsonPath('data.date', '2026-11-10')
            ->assertJsonPath('data.lessons.*.teacher.name', ['Demo Math Teacher', 'Demo English Teacher', 'Demo Math Teacher']);
        $this->getJson('/api/v1/timetable/day?date=2026-11-14')->assertOk()
            ->assertJsonPath('data.day_off.type', 'weekly')->assertJsonCount(0, 'data.lessons');
        // Outside every school year there are no classes.
        $this->getJson('/api/v1/timetable/day?date=2027-05-04')->assertOk()->assertJsonCount(0, 'data.lessons');
    }

    public function test_a_teacher_reads_only_their_own_timetable(): void
    {
        $this->plan($this->admin, $this->section7A, 2, $this->first, $this->assignment($this->mathTeacher, $this->section7A))->assertOk();
        $this->plan($this->admin, $this->section7A, 3, $this->first, $this->assignment($this->englishTeacher, $this->section7A))->assertOk();

        $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/timetable')->assertOk()
            ->assertJsonPath('data.today', 2)
            ->assertJsonCount(1, 'data.lessons')->assertJsonPath('data.lessons.0.subject.name', 'Mathematics');
        foreach (['timetable/day', "timetable/sections/{$this->section7A->id}", "timetable/teachers/{$this->englishTeacher->public_id}", 'lesson-periods'] as $path) {
            $this->getJson("/api/v1/{$path}")->assertForbidden();
        }
        $this->plan($this->mathTeacher, $this->section7A, 4, $this->first, $this->assignment($this->mathTeacher, $this->section7A))->assertForbidden();

        $this->actingAs($this->user('guardian.one'));
        foreach (['timetable/day', 'my/timetable', 'lesson-periods'] as $path) {
            $this->getJson("/api/v1/{$path}")->assertForbidden();
        }
    }

    public function test_a_sub_admin_stays_within_their_sections(): void
    {
        $this->plan($this->admin, $this->section8A, 2, $this->first, $this->assignment($this->mathTeacher, $this->section8A))->assertOk();
        $this->plan($this->admin, $this->section7A, 2, $this->second, $this->assignment($this->mathTeacher, $this->section7A))->assertOk();

        $this->actingAs($this->office7A)->getJson('/api/v1/timetable/day')->assertForbidden();
        $this->getJson("/api/v1/timetable/sections/{$this->section7A->id}")->assertForbidden();

        $this->grant(Capability::AssignmentsManage, $this->section7A);
        $this->actingAs($this->office7A)->getJson("/api/v1/timetable/sections/{$this->section7A->id}")->assertOk();
        $this->getJson("/api/v1/timetable/sections/{$this->section8A->id}")->assertForbidden();
        $this->getJson('/api/v1/timetable/day')->assertOk()->assertJsonPath('data.limited', true)->assertJsonCount(1, 'data.lessons');
        $this->getJson("/api/v1/timetable/teachers/{$this->mathTeacher->public_id}")->assertOk()->assertJsonCount(1, 'data.lessons');

        // The clash is refused without naming a class they may not see.
        $this->plan($this->office7A, $this->section7A, 2, $this->first, $this->assignment($this->mathTeacher, $this->section7A))
            ->assertUnprocessable()
            ->assertJsonPath('errors.assignment_id.0', 'Demo Math Teacher already teaches another class at this time.');
        // Lesson times belong to the school structure.
        $this->postJson('/api/v1/lesson-periods', ['name' => 'Extra', 'starts_at' => '10:00', 'ends_at' => '10:45'])->assertForbidden();
    }

    public function test_a_closed_year_is_not_changed_and_does_not_block_the_new_year(): void
    {
        $old = $this->assignment($this->mathTeacher, $this->section7A);
        $this->plan($this->admin, $this->section7A, 2, $this->first, $old)->assertOk();
        $next = AcademicYear::create(['name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31']);
        $newSection = Section::create(['class_id' => $this->section7A->class_id, 'academic_year_id' => $next->id, 'name' => 'A']);
        $new = TeacherAssignment::create(['teacher_id' => $old->teacher_id, 'section_id' => $newSection->id, 'subject_id' => $old->subject_id]);

        // Next year can be planned before it starts, at a time taken this year.
        $this->plan($this->admin, $newSection, 2, $this->first, $new)->assertOk();
        $this->getJson('/api/v1/timetable/day')->assertOk()->assertJsonCount(1, 'data.lessons');

        AcademicYear::query()->update(['is_current' => false]);
        $next->update(['is_current' => true]);
        $this->plan($this->admin, $this->section7A, 2, $this->first, null, $old)
            ->assertUnprocessable()->assertJsonPath('error_codes.section', ['year_closed']);
        $this->getJson("/api/v1/timetable/sections/{$this->section7A->id}")->assertOk()->assertJsonPath('data.editable', false);
    }
}
