<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicYear;
use App\Models\AssessmentResult;
use App\Models\ExamPeriod;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExamPeriodTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $teacher;

    private AcademicYear $year; // 2026-06-01 to 2027-03-31

    private ExamPeriod $november;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->teacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->year = AcademicYear::first();
        $this->november = ExamPeriod::first();
    }

    /** @return array<string, mixed> */
    private function payload(array $overrides = []): array
    {
        return $overrides + [
            'academic_year_id' => $this->year->id,
            'name' => 'December 2026',
            'starts_on' => '2026-12-01',
            'ends_on' => '2026-12-31',
            'max_mark' => 50,
        ];
    }

    public function test_an_administrator_creates_an_exam_period(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/exam-periods', $this->payload())
            ->assertCreated()
            ->assertJsonPath('data.name', 'December 2026')
            ->assertJsonPath('data.max_mark', 50)
            ->assertJsonPath('data.academic_year.name', '2026-2027');

        $this->assertDatabaseHas('audit_logs', ['action' => 'exam_period.created']);
    }

    public function test_teachers_can_list_exam_periods_but_not_change_them(): void
    {
        $this->actingAs($this->teacher)->getJson("/api/v1/exam-periods?academic_year_id={$this->year->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'November 2026');

        $this->actingAs($this->teacher)->postJson('/api/v1/exam-periods', $this->payload())->assertForbidden();
        $this->actingAs($this->teacher)->deleteJson("/api/v1/exam-periods/{$this->november->id}")->assertForbidden();
    }

    public function test_guardians_cannot_see_exam_periods(): void
    {
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();

        $this->actingAs($guardian)->getJson('/api/v1/exam-periods')->assertForbidden();
    }

    public function test_the_period_must_fit_inside_the_academic_year(): void
    {
        $this->actingAs($this->admin)
            ->postJson('/api/v1/exam-periods', $this->payload(['starts_on' => '2027-03-15', 'ends_on' => '2027-04-15']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['starts_on' => 'within the 2026-2027 academic year']);
    }

    public function test_names_are_unique_within_a_year_and_dates_are_ordered(): void
    {
        $this->actingAs($this->admin)
            ->postJson('/api/v1/exam-periods', $this->payload(['name' => 'November 2026']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');

        $this->actingAs($this->admin)
            ->postJson('/api/v1/exam-periods', $this->payload(['starts_on' => '2026-12-20', 'ends_on' => '2026-12-01']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('ends_on');

        $this->actingAs($this->admin)
            ->postJson('/api/v1/exam-periods', $this->payload(['max_mark' => 0]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('max_mark');
    }

    public function test_the_maximum_mark_is_fixed_once_marks_exist(): void
    {
        $this->enterOneMark();
        $update = [
            'academic_year_id' => $this->year->id,
            'name' => 'November 2026',
            'starts_on' => '2026-11-01',
            'ends_on' => '2026-11-30',
        ];

        $this->actingAs($this->admin)
            ->putJson("/api/v1/exam-periods/{$this->november->id}", $update + ['max_mark' => 50])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['max_mark' => 'cannot change after marks have been entered']);

        // Renaming is still fine.
        $this->actingAs($this->admin)
            ->putJson("/api/v1/exam-periods/{$this->november->id}", ['name' => 'Term 1 test'] + $update + ['max_mark' => 100])
            ->assertOk()
            ->assertJsonPath('data.name', 'Term 1 test');
    }

    public function test_a_period_with_marks_cannot_be_deleted(): void
    {
        $this->enterOneMark();

        $this->actingAs($this->admin)->deleteJson("/api/v1/exam-periods/{$this->november->id}")
            ->assertStatus(409);

        $unused = ExamPeriod::create($this->payload());
        $this->actingAs($this->admin)->deleteJson("/api/v1/exam-periods/{$unused->id}")->assertNoContent();
        $this->assertDatabaseMissing('exam_periods', ['id' => $unused->id]);
    }

    private function enterOneMark(): void
    {
        AssessmentResult::create([
            'student_id' => Student::first()->id,
            'exam_period_id' => $this->november->id,
            'subject_id' => Subject::where('code', 'MATH')->first()->id,
            'mark' => 80,
            'max_mark' => 100,
            'entered_by' => $this->teacher->id,
        ]);
    }
}
