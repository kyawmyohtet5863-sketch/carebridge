<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AcademicYear;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\Enrollment;
use App\Models\SchoolClass;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Moving a class up: the students of one section are enrolled in a section
 * of another year in one go, keeping their earlier enrollment.
 */
class EnrollmentMoveTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $office7A;   // students.manage for Grade 7 A only

    private Section $section7A;  // S-0001, S-0002

    private Section $next8A;

    private Section $next8B;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->section7A = Student::where('student_number', 'S-0001')->first()->currentEnrollment->section;
        $nextYear = AcademicYear::create(['name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31']);
        $grade8 = SchoolClass::where('name', 'Grade 8')->sole();
        $this->next8A = Section::create(['class_id' => $grade8->id, 'academic_year_id' => $nextYear->id, 'name' => 'A']);
        $this->next8B = Section::create(['class_id' => $grade8->id, 'academic_year_id' => $nextYear->id, 'name' => 'B']);
    }

    private function preview(User $user, Section $to)
    {
        return $this->actingAs($user)->getJson("/api/v1/enrollment-moves?from_section_id={$this->section7A->id}&to_section_id={$to->id}");
    }

    /** @param list<string> $numbers */
    private function move(User $user, Section $to, array $numbers)
    {
        return $this->actingAs($user)->postJson('/api/v1/enrollment-moves', [
            'from_section_id' => $this->section7A->id,
            'to_section_id' => $to->id,
            'students' => Student::whereIn('student_number', $numbers)->pluck('public_id')->all(),
        ]);
    }

    public function test_the_preview_lists_the_class_and_where_each_student_already_is(): void
    {
        $two = Student::where('student_number', 'S-0002')->first();
        Enrollment::create(['student_id' => $two->id, 'section_id' => $this->next8B->id, 'academic_year_id' => $this->next8B->academic_year_id]);

        $data = $this->preview($this->admin, $this->next8A)->assertOk()->json('data');

        $this->assertSame('Grade 7', $data['from']['class']['name']);
        $this->assertSame('2027-2028', $data['to']['academic_year']['name']);
        $this->assertSame(['S-0001', 'S-0002'], array_column($data['students'], 'student_number'));
        $this->assertNull($data['students'][0]['in_target_year']);
        $this->assertSame('B', $data['students'][1]['in_target_year']['name']);
    }

    public function test_moving_enrols_the_chosen_students_and_keeps_their_earlier_class(): void
    {
        $two = Student::where('student_number', 'S-0002')->first();
        Enrollment::create(['student_id' => $two->id, 'section_id' => $this->next8B->id, 'academic_year_id' => $this->next8B->academic_year_id]);

        $data = $this->move($this->admin, $this->next8A, ['S-0001', 'S-0002'])->assertOk()->json('data');

        $this->assertSame(['enrolled' => 1, 'moved' => 1, 'unchanged' => 0], array_intersect_key($data, array_flip(['enrolled', 'moved', 'unchanged'])));
        $this->assertSame(['A', 'A'], array_column(array_column($data['students'], 'in_target_year'), 'name'));
        $one = Student::where('student_number', 'S-0001')->first();
        $this->assertSame(2, $one->enrollments()->count());
        // Nothing changes until 2027-2028 is marked current.
        $this->assertSame($this->section7A->id, $one->currentEnrollment->section_id);
        $this->assertSame(1, AuditLog::where('action', 'enrollment.created')->count());
        $this->assertSame(1, AuditLog::where('action', 'enrollment.updated')->count());

        $again = $this->move($this->admin, $this->next8A, ['S-0001'])->assertOk()->json('data');
        $this->assertSame([0, 0, 1], [$again['enrolled'], $again['moved'], $again['unchanged']]);
    }

    public function test_only_active_students_of_the_from_section(): void
    {
        $this->move($this->admin, $this->next8A, ['S-0001', 'S-0003'])  // S-0003 is in Grade 8 A this year
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.students', ['enrollment_move_student_not_in_section']);
        $this->assertSame(0, Enrollment::where('section_id', $this->next8A->id)->count());

        Student::where('student_number', 'S-0002')->update(['is_active' => false]);
        $this->assertSame(['S-0001'], array_column($this->preview($this->admin, $this->next8A)->json('data.students'), 'student_number'));
        $this->move($this->admin, $this->next8A, ['S-0002'])->assertUnprocessable();

        $this->actingAs($this->admin)->getJson("/api/v1/enrollment-moves?from_section_id={$this->section7A->id}&to_section_id={$this->section7A->id}")
            ->assertUnprocessable()->assertJsonValidationErrors('to_section_id');
    }

    public function test_it_needs_students_manage_for_both_sections(): void
    {
        $this->preview($this->office7A, $this->next8A)->assertForbidden();
        $this->move($this->office7A, $this->next8A, ['S-0001'])->assertForbidden();

        AccessGrant::create(['user_id' => $this->office7A->id, 'capability' => Capability::StudentsManage, 'section_id' => $this->next8A->id,
            'reason' => 'Test', 'granted_by' => $this->admin->id]);
        $this->move($this->office7A, $this->next8A, ['S-0001'])->assertOk();
        $this->preview($this->office7A, $this->next8B)->assertForbidden();

        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->preview($teacher, $this->next8A)->assertForbidden();
    }
}
