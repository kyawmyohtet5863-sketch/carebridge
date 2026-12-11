<?php

namespace Tests\Feature;

use App\Enums\ReportStatus;
use App\Models\AttendanceRecord;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Checks that the schema and demo data enforce the rules in docs/DATABASE.md.
 */
class SchemaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
    }

    public function test_demo_data_links_guardians_and_teachers_correctly(): void
    {
        $guardianOne = User::where('email', 'guardian.one@carebridge.test')->first()->guardian;
        $this->assertSame(['S-0001', 'S-0003'], $guardianOne->students()->orderBy('student_number')->pluck('student_number')->all());

        $mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first()->teacher;
        $section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $math = Subject::where('code', 'MATH')->first();
        $english = Subject::where('code', 'ENG')->first();

        $this->assertTrue($mathTeacher->isAssignedTo($section7A->id, $math->id));
        $this->assertFalse($mathTeacher->isAssignedTo($section7A->id, $english->id));
    }

    public function test_guardian_is_only_linked_to_their_own_children(): void
    {
        $guardianTwo = User::where('email', 'guardian.two@carebridge.test')->first()->guardian;

        $this->assertTrue($guardianTwo->isLinkedTo(Student::where('student_number', 'S-0002')->first()));
        $this->assertFalse($guardianTwo->isLinkedTo(Student::where('student_number', 'S-0001')->first()));
    }

    public function test_only_one_attendance_record_per_student_per_day(): void
    {
        $student = Student::first();
        $section = Section::first();
        $recorder = User::where('role', 'teacher')->first();

        $record = fn () => AttendanceRecord::create([
            'student_id' => $student->id,
            'section_id' => $section->id,
            'attendance_date' => '2026-11-02',
            'status' => 'present',
            'recorded_by' => $recorder->id,
        ]);

        $record();
        $this->expectException(QueryException::class);
        $record();
    }

    public function test_new_report_starts_as_draft_and_is_hidden_from_guardians(): void
    {
        $student = Student::first();
        $report = MonthlyReport::create([
            'student_id' => $student->id,
            'section_id' => $student->enrollments()->first()->section_id,
            'exam_period_id' => ExamPeriod::first()->id,
        ])->refresh();

        $this->assertSame(ReportStatus::Draft, $report->status);
        $this->assertNotEmpty($report->public_id);
        $this->assertSame(0, MonthlyReport::visibleToGuardians()->count());
    }

    public function test_report_workflow_transitions(): void
    {
        $this->assertTrue(ReportStatus::Draft->canTransitionTo(ReportStatus::Submitted));
        $this->assertTrue(ReportStatus::Submitted->canTransitionTo(ReportStatus::Published));
        $this->assertTrue(ReportStatus::Submitted->canTransitionTo(ReportStatus::Returned));
        $this->assertTrue(ReportStatus::Returned->canTransitionTo(ReportStatus::Draft));
        $this->assertTrue(ReportStatus::Returned->canTransitionTo(ReportStatus::Submitted));
        $this->assertTrue(ReportStatus::Published->canTransitionTo(ReportStatus::Archived));
        $this->assertTrue(ReportStatus::Published->canTransitionTo(ReportStatus::Returned)); // reopened for correction

        $this->assertFalse(ReportStatus::Draft->canTransitionTo(ReportStatus::Published));
        $this->assertFalse(ReportStatus::Archived->canTransitionTo(ReportStatus::Draft));
    }

    public function test_workflow_fields_cannot_be_mass_assigned(): void
    {
        $report = new MonthlyReport(['status' => 'published', 'published_by' => 1]);

        $this->assertSame(ReportStatus::Draft, $report->status);
        $this->assertNull($report->published_by);
    }
}
