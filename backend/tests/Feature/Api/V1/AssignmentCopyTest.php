<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicYear;
use App\Models\AuditLog;
use App\Models\SchoolClass;
use App\Models\Section;
use App\Models\Student;
use App\Models\TeacherAssignment;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Preparing next year's teaching: a section's assignments are copied into
 * next year's section, and teachers see next year's classes in their own
 * lists only once that year is in effect.
 */
class AssignmentCopyTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $office7A;       // no assignments.manage

    private User $mathTeacher;    // Grade 7 A and Grade 8 A: Mathematics

    private User $englishTeacher; // Grade 7 A: English

    private Section $section7A;

    private AcademicYear $nextYear;

    private Section $next8A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-10 09:00:00');
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->section7A = Student::where('student_number', 'S-0001')->first()->currentEnrollment->section;
        $this->nextYear = AcademicYear::create(['name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31']);
        $this->next8A = Section::create(['class_id' => SchoolClass::where('name', 'Grade 8')->value('id'), 'academic_year_id' => $this->nextYear->id, 'name' => 'A']);
    }

    private function path(): string
    {
        return "/api/v1/assignment-copies?from_section_id={$this->section7A->id}&to_section_id={$this->next8A->id}";
    }

    private function copy(User $user)
    {
        return $this->actingAs($user)->postJson('/api/v1/assignment-copies', ['from_section_id' => $this->section7A->id, 'to_section_id' => $this->next8A->id]);
    }

    /** @return list<string> "subject: teacher" for each status */
    private function rows(array $data, string $status): array
    {
        return array_values(array_map(fn ($r) => "{$r['subject']['name']}: {$r['teacher']['name']}",
            array_filter($data['assignments'], fn ($r) => $r['status'] === $status)));
    }

    public function test_it_copies_the_active_assignments_once(): void
    {
        $preview = $this->actingAs($this->admin)->getJson($this->path())->assertOk()->json('data');
        $this->assertSame('2027-2028', $preview['to']['academic_year']['name']);
        $this->assertSame(['English: Demo English Teacher', 'Mathematics: Demo Math Teacher'], $this->rows($preview, 'new'));

        $data = $this->copy($this->admin)->assertOk()->json('data');

        $this->assertSame(2, $data['created']);
        $this->assertSame(['English: Demo English Teacher', 'Mathematics: Demo Math Teacher'], $this->rows($data, 'exists'));
        $this->assertSame(2, TeacherAssignment::where('section_id', $this->next8A->id)->where('is_active', true)->count());
        $this->assertSame(2, AuditLog::where('action', 'teacher_assignment.created')->count());
        $this->assertSame(0, $this->copy($this->admin)->json('data.created'));
    }

    public function test_inactive_assignments_and_teachers_are_not_copied(): void
    {
        TeacherAssignment::where('section_id', $this->section7A->id)
            ->whereHas('teacher.user', fn ($q) => $q->where('email', 'math.teacher@carebridge.test'))
            ->update(['is_active' => false]);
        $this->englishTeacher->update(['is_active' => false]);

        $data = $this->copy($this->admin)->assertOk()->json('data');

        $this->assertSame(0, $data['created']);
        $this->assertSame(['English: Demo English Teacher'], $this->rows($data, 'teacher_inactive'));
        $this->assertSame(0, TeacherAssignment::where('section_id', $this->next8A->id)->count());
    }

    public function test_it_needs_assignments_manage_for_both_sections(): void
    {
        $this->actingAs($this->office7A)->getJson($this->path())->assertForbidden();
        $this->copy($this->office7A)->assertForbidden();
        $this->copy($this->mathTeacher)->assertForbidden();
        $this->actingAs($this->admin)->postJson('/api/v1/assignment-copies', ['from_section_id' => $this->section7A->id, 'to_section_id' => $this->section7A->id])
            ->assertUnprocessable();
    }

    public function test_teachers_see_next_years_classes_once_that_year_is_in_effect(): void
    {
        $this->copy($this->admin)->assertOk();
        $sections = fn () => array_map(
            fn ($a) => "{$a['section']['class']['name']} {$a['section']['name']} ({$a['section']['academic_year']['name']})",
            $this->actingAs($this->englishTeacher)->getJson('/api/v1/my/assignments')->assertOk()->json('data'),
        );

        $this->assertSame(['Grade 7 A (2026-2027)'], $sections());
        $this->assertSame([], array_filter(
            $this->actingAs($this->englishTeacher)->getJson('/api/v1/my/today')->json('data.attendance'),
            fn ($row) => $row['section']['academic_year']['name'] === '2027-2028',
        ));

        $this->nextYear->update(['is_current' => true]);
        AcademicYear::whereKeyNot($this->nextYear->id)->update(['is_current' => false]);

        $this->assertSame(['Grade 8 A (2027-2028)'], $sections());
    }
}
