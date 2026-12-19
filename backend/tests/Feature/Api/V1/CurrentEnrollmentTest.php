<?php

namespace Tests\Feature\Api\V1;

use App\Enums\UserRole;
use App\Models\AcademicYear;
use App\Models\Enrollment;
use App\Models\SchoolClass;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * A student's current class is their enrollment in the year the Main Admin
 * marked current (else their latest year not starting after it), so next
 * year's classes can be prepared without changing anyone's access.
 */
class CurrentEnrollmentTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $guardianOne;   // mother of S-0001 (Grade 7 A)

    private User $englishTeacher; // Grade 7 A this year

    private Student $studentOne;

    private AcademicYear $thisYear;  // 2026-2027, marked current

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-10 09:00:00');
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->studentOne = Student::where('student_number', 'S-0001')->first();
        $this->thisYear = AcademicYear::where('is_current', true)->sole();
    }

    private function year(string $name, string $startsOn, string $endsOn): AcademicYear
    {
        return AcademicYear::create(['name' => $name, 'starts_on' => $startsOn, 'ends_on' => $endsOn]);
    }

    private function enroll(Student $student, AcademicYear $year, string $class, string $section): Section
    {
        $section = Section::create([
            'class_id' => SchoolClass::firstOrCreate(['name' => $class], ['grade_level' => (int) filter_var($class, FILTER_SANITIZE_NUMBER_INT)])->id,
            'academic_year_id' => $year->id,
            'name' => $section,
        ]);
        Enrollment::create(['student_id' => $student->id, 'section_id' => $section->id, 'academic_year_id' => $year->id]);

        return $section;
    }

    private function childSection(): ?string
    {
        $child = collect($this->actingAs($this->guardianOne)->getJson('/api/v1/my/children')->assertOk()->json('data'))
            ->firstWhere('student_number', 'S-0001');

        return $child['section'] ? "{$child['section']['class']['name']} {$child['section']['name']} ({$child['section']['academic_year']['name']})" : null;
    }

    /** @return list<string> */
    private function studentsOf(User $teacher): array
    {
        return array_column($this->actingAs($teacher)->getJson('/api/v1/my/students')->assertOk()->json('data'), 'student_number');
    }

    private function updateYear(AcademicYear $year, array $changes): void
    {
        $this->actingAs($this->admin)->putJson("/api/v1/academic-years/{$year->id}", [
            'name' => $year->name,
            'starts_on' => $year->starts_on->toDateString(),
            'ends_on' => $year->ends_on->toDateString(),
            ...$changes,
        ])->assertOk();
    }

    public function test_next_years_class_takes_over_only_when_its_year_is_marked_current(): void
    {
        $nextYear = $this->year('2027-2028', '2027-06-01', '2028-03-31');
        $section8B = $this->enroll($this->studentOne, $nextYear, 'Grade 8', 'B');
        $user = User::create(['name' => 'Demo Next Teacher', 'email' => 'next.teacher@carebridge.test', 'password' => 'password', 'role' => UserRole::Teacher]);
        TeacherAssignment::create([
            'teacher_id' => Teacher::create(['user_id' => $user->id])->id,
            'section_id' => $section8B->id,
            'subject_id' => Subject::where('name', 'Mathematics')->value('id'),
        ]);

        // Prepared in advance: nothing changes yet, even after the start date.
        $this->travelTo('2027-06-02 09:00:00');
        $this->assertSame('Grade 7 A (2026-2027)', $this->childSection());
        $this->assertNotContains('S-0001', $this->studentsOf($user));
        $this->assertContains('S-0001', $this->studentsOf($this->englishTeacher));

        $this->updateYear($nextYear, ['is_current' => true]);

        $this->assertSame('Grade 8 B (2027-2028)', $this->childSection());
        $this->assertSame(['S-0001'], $this->studentsOf($user));
        $this->assertNotContains('S-0001', $this->studentsOf($this->englishTeacher));
    }

    public function test_an_earlier_year_added_later_does_not_become_current(): void
    {
        $this->enroll($this->studentOne, $this->year('2025-2026', '2025-06-01', '2026-03-31'), 'Grade 6', 'A');

        $this->assertSame('Grade 7 A (2026-2027)', $this->childSection());
        $this->assertContains('S-0001', $this->studentsOf($this->englishTeacher));
    }

    public function test_a_student_not_in_the_current_year_keeps_their_latest_earlier_class(): void
    {
        $nextYear = $this->year('2027-2028', '2027-06-01', '2028-03-31');
        $newcomer = Student::create(['student_number' => 'S-0100', 'name' => 'Demo Newcomer']);
        $this->enroll($newcomer, $nextYear, 'Grade 7', 'C');
        $this->updateYear($nextYear, ['is_current' => true]);

        // S-0001 has no class in 2027-2028 yet, so keeps 2026-2027.
        $this->assertSame('Grade 7 A (2026-2027)', $this->childSection());
        $this->assertSame('C', $newcomer->fresh()->currentEnrollment->section->name);

        // A student enrolled only in a later year has no current class.
        $this->updateYear($this->thisYear, ['is_current' => true]);
        $this->assertNull($newcomer->fresh()->currentEnrollment);
    }

    public function test_with_no_year_marked_current_the_latest_year_that_has_started_counts(): void
    {
        $this->thisYear->update(['is_current' => false]);
        $nextYear = $this->year('2027-2028', '2027-06-01', '2028-03-31');
        $this->enroll($this->studentOne, $nextYear, 'Grade 8', 'B');

        $this->assertSame('Grade 7 A (2026-2027)', $this->childSection());

        $this->travelTo('2027-06-01 09:00:00');
        $this->assertSame('Grade 8 B (2027-2028)', $this->childSection());
    }

    public function test_moving_a_years_start_date_moves_its_enrollments(): void
    {
        $this->thisYear->update(['is_current' => false]);
        $nextYear = $this->year('2027-2028', '2027-06-01', '2028-03-31');
        $this->enroll($this->studentOne, $nextYear, 'Grade 8', 'B');

        $this->updateYear($nextYear, ['starts_on' => '2026-12-01']);

        $this->assertSame('Grade 8 B (2027-2028)', $this->childSection());
        $this->assertSame('2026-12-01', Enrollment::where('academic_year_id', $nextYear->id)->sole()->year_starts_on->toDateString());
    }
}
