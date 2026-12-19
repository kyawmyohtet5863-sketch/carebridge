<?php

namespace Tests\Feature\Api\V1;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\Section;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TeacherAssignmentTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $mathTeacher;

    private User $englishTeacher;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
    }

    private function section(int $gradeLevel): Section
    {
        return Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', $gradeLevel))->where('name', 'A')->firstOrFail();
    }

    private function subject(string $code): Subject
    {
        return Subject::where('code', $code)->first();
    }

    // --- Admin management -----------------------------------------------

    public function test_only_administrators_manage_assignments(): void
    {
        $this->actingAs($this->mathTeacher)->getJson('/api/v1/teacher-assignments')->assertForbidden();
        $this->actingAs(User::where('role', UserRole::Guardian)->first())
            ->postJson('/api/v1/teacher-assignments', [])->assertForbidden();
    }

    public function test_admin_lists_assignments_in_timetable_order(): void
    {
        $response = $this->actingAs($this->admin)->getJson('/api/v1/teacher-assignments')->assertOk();

        // Demo data: Grade 7 English, Grade 7 Mathematics, Grade 8 Mathematics.
        $this->assertSame(
            [[7, 'English'], [7, 'Mathematics'], [8, 'Mathematics']],
            collect($response->json('data'))->map(fn ($a) => [$a['section']['class']['grade_level'], $a['subject']['name']])->all(),
        );
        $response->assertJsonPath('data.0.teacher.id', $this->englishTeacher->public_id);
    }

    public function test_admin_filters_assignments_by_teacher_and_section(): void
    {
        $this->actingAs($this->admin)->getJson("/api/v1/teacher-assignments?teacher_id={$this->mathTeacher->public_id}")
            ->assertOk()->assertJsonCount(2, 'data');

        $this->actingAs($this->admin)->getJson('/api/v1/teacher-assignments?section_id='.$this->section(8)->id)
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.subject.code', 'MATH');
    }

    public function test_admin_assigns_a_teacher_and_it_is_audited(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/teacher-assignments', [
            'teacher_id' => $this->englishTeacher->public_id,
            'section_id' => $this->section(8)->id,
            'subject_id' => $this->subject('ENG')->id,
        ])->assertCreated()
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('data.teacher.name', 'Demo English Teacher')
            ->assertJsonPath('data.section.class.grade_level', 8)
            ->assertJsonPath('data.subject.code', 'ENG');

        $this->assertTrue($this->englishTeacher->teacher->isAssignedTo($this->section(8)->id, $this->subject('ENG')->id));
        $this->assertTrue(AuditLog::where('action', 'teacher_assignment.created')->exists());
    }

    public function test_the_same_assignment_cannot_be_created_twice(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/teacher-assignments', [
            'teacher_id' => $this->mathTeacher->public_id,
            'section_id' => $this->section(7)->id,
            'subject_id' => $this->subject('MATH')->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['subject_id']);
    }

    public function test_only_teacher_accounts_can_be_assigned(): void
    {
        $guardian = User::where('role', UserRole::Guardian)->first();

        $this->actingAs($this->admin)->postJson('/api/v1/teacher-assignments', [
            'teacher_id' => $guardian->public_id,
            'section_id' => $this->section(7)->id,
            'subject_id' => $this->subject('SCI')->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['teacher_id']);
    }

    public function test_deactivating_an_assignment_removes_the_teachers_permission(): void
    {
        $assignment = TeacherAssignment::where('teacher_id', $this->mathTeacher->teacher->id)
            ->where('section_id', $this->section(7)->id)->first();

        $this->actingAs($this->admin)->patchJson("/api/v1/teacher-assignments/{$assignment->id}", ['is_active' => false])
            ->assertOk()->assertJsonPath('data.is_active', false);

        $this->assertFalse($this->mathTeacher->teacher->isAssignedTo($this->section(7)->id, $this->subject('MATH')->id));
        $log = AuditLog::where('action', 'teacher_assignment.updated')->sole();
        $this->assertSame(['is_active' => false], $log->new_values);
    }

    public function test_patch_cannot_move_an_assignment_to_another_teacher(): void
    {
        $assignment = TeacherAssignment::first();
        $originalTeacher = $assignment->teacher_id;

        $this->actingAs($this->admin)->patchJson("/api/v1/teacher-assignments/{$assignment->id}", [
            'is_active' => true,
            'teacher_id' => $this->englishTeacher->public_id,
            'subject_id' => $this->subject('SCI')->id,
        ])->assertOk();

        $this->assertSame($originalTeacher, $assignment->fresh()->teacher_id);
    }

    public function test_admin_removes_an_assignment(): void
    {
        $assignment = TeacherAssignment::first();

        $this->actingAs($this->admin)->deleteJson("/api/v1/teacher-assignments/{$assignment->id}")->assertNoContent();

        $this->assertModelMissing($assignment);
        $this->assertTrue(AuditLog::where('action', 'teacher_assignment.deleted')->exists());
    }

    // --- Teacher's own view ---------------------------------------------

    public function test_a_teacher_sees_only_their_own_active_assignments_with_student_counts(): void
    {
        $response = $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/assignments')->assertOk();

        $response->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.section.class.grade_level', 7)
            ->assertJsonPath('data.0.subject.code', 'MATH')
            ->assertJsonPath('data.0.student_count', 2)  // Grade 7 A has two demo students
            ->assertJsonPath('data.1.section.class.grade_level', 8)
            ->assertJsonPath('data.1.student_count', 1);

        TeacherAssignment::where('teacher_id', $this->mathTeacher->teacher->id)
            ->where('section_id', $this->section(8)->id)->update(['is_active' => false]);

        $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/assignments')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_my_assignments_ignores_a_teacher_id_in_the_request(): void
    {
        $this->actingAs($this->englishTeacher)
            ->getJson("/api/v1/my/assignments?teacher_id={$this->mathTeacher->public_id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.subject.code', 'ENG');
    }

    public function test_only_teachers_have_my_assignments(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/my/assignments')->assertForbidden();
        $this->actingAs(User::where('role', UserRole::Guardian)->first())->getJson('/api/v1/my/assignments')->assertForbidden();
    }

    public function test_a_teacher_without_a_profile_gets_an_empty_list(): void
    {
        $orphan = User::factory()->teacher()->create();
        $this->assertNull(Teacher::where('user_id', $orphan->id)->first());

        $this->actingAs($orphan)->getJson('/api/v1/my/assignments')->assertOk()->assertJsonCount(0, 'data');
    }
}
