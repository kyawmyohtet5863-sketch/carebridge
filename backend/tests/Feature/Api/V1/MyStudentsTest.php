<?php

namespace Tests\Feature\Api\V1;

use App\Models\AttendanceRecord;
use App\Models\GuardianLink;
use App\Models\Student;
use App\Models\SupportGoal;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * My students (planning report v1.1, section 3): a teacher sees the students
 * in the sections they teach now, with their verified family, and nothing
 * about other students.
 */
class MyStudentsTest extends TestCase
{
    use RefreshDatabase;

    private User $mathTeacher;     // Grade 7 A and Grade 8 A

    private User $englishTeacher;  // Grade 7 A only

    private Student $studentOne;   // Grade 7 A, mother: Demo Guardian One

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-10 09:00:00');

        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->studentOne = Student::where('student_number', 'S-0001')->first();
    }

    public function test_the_list_holds_the_students_the_teacher_teaches_by_section(): void
    {
        $math = $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/students')->assertOk()->json('data');
        $this->assertSame(['S-0001', 'S-0002', 'S-0003'], array_column($math, 'student_number'));
        $this->assertSame('Grade 8', $math[2]['section']['class']['name']);
        $this->assertSame(1, $math[0]['family_count']);

        $english = $this->actingAs($this->englishTeacher)->getJson('/api/v1/my/students')->json('data');
        $this->assertSame(['S-0001', 'S-0002'], array_column($english, 'student_number'));
    }

    public function test_a_student_shows_family_teachers_and_this_month(): void
    {
        AttendanceRecord::forceCreate(['student_id' => $this->studentOne->id, 'section_id' => $this->studentOne->currentEnrollment->section_id, 'attendance_date' => '2026-12-02', 'status' => 'absent', 'recorded_by' => $this->mathTeacher->id]);
        AttendanceRecord::forceCreate(['student_id' => $this->studentOne->id, 'section_id' => $this->studentOne->currentEnrollment->section_id, 'attendance_date' => '2026-12-03', 'status' => 'present', 'recorded_by' => $this->mathTeacher->id]);
        AttendanceRecord::forceCreate(['student_id' => $this->studentOne->id, 'section_id' => $this->studentOne->currentEnrollment->section_id, 'attendance_date' => '2026-11-28', 'status' => 'late', 'recorded_by' => $this->mathTeacher->id]);
        foreach ([['proposed', '2026-12-20'], ['active', '2026-12-05'], ['completed', '2026-11-01']] as [$status, $date]) {
            SupportGoal::forceCreate(['student_id' => $this->studentOne->id, 'proposed_by' => $this->mathTeacher->id, 'responsible_user_id' => $this->mathTeacher->id,
                'title' => "Goal {$status}", 'action' => 'One step.', 'follow_up_on' => $date, 'status' => $status, 'revision' => 1]);
        }

        $data = $this->actingAs($this->englishTeacher)->getJson("/api/v1/my/students/{$this->studentOne->public_id}")->assertOk()->json('data');

        $this->assertSame('Demo Student One', $data['student']['name']);
        $this->assertSame(['English'], $data['your_subjects']);
        $this->assertSame([['name' => 'Demo Guardian One', 'relationship' => 'mother', 'verified_on' => $data['family'][0]['verified_on']]], $data['family']);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}$/', $data['family'][0]['verified_on']);
        $this->assertEqualsCanonicalizing(['Demo English Teacher', 'Demo Math Teacher'], array_column($data['teachers'], 'name'));
        $this->assertTrue(collect($data['teachers'])->firstWhere('name', 'Demo English Teacher')['is_you']);
        $this->assertSame(['from' => '2026-12-01', 'to' => '2026-12-10', 'totals' => ['present' => 1, 'absent' => 1, 'late' => 0, 'leave' => 0]], $data['attendance']);
        $this->assertSame(['open' => 2, 'waiting_for_agreement' => 1, 'past_follow_up' => 1], $data['support']);
        $this->assertSame(['yours' => 0, 'shared_with_you' => 0], $data['portfolio']);
        // No dates of birth or contact details.
        $this->assertArrayNotHasKey('date_of_birth', $data['student']);
        $this->assertArrayNotHasKey('phone', $data['family'][0]);
        $this->assertArrayNotHasKey('email', $data['family'][0]);
    }

    public function test_a_revoked_link_leaves_the_family_list(): void
    {
        GuardianLink::where('student_id', $this->studentOne->id)->update(['revoked_at' => now()]);

        $this->assertSame([], $this->actingAs($this->mathTeacher)->getJson("/api/v1/my/students/{$this->studentOne->public_id}")->json('data.family'));
        $this->assertSame(0, $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/students')->json('data.0.family_count'));
    }

    public function test_other_students_and_other_roles_are_refused(): void
    {
        $grade8 = Student::where('student_number', 'S-0003')->first();
        $this->actingAs($this->englishTeacher)->getJson("/api/v1/my/students/{$grade8->public_id}")->assertNotFound();
        $this->actingAs($this->englishTeacher)->getJson('/api/v1/my/students/'.fake()->uuid())->assertNotFound();

        foreach (['admin', 'office.7a', 'guardian.one'] as $email) {
            $this->actingAs(User::where('email', "{$email}@carebridge.test")->first())->getJson('/api/v1/my/students')->assertForbidden();
        }
    }
}
