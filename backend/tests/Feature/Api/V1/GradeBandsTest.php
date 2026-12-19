<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Locale;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use App\Services\GradeBands;
use App\Services\ReportPdf;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

/**
 * Planning report v1.1, sections 5 and 6: reports use the grading policy of
 * their period, and published reports are never silently recalculated.
 */
class GradeBandsTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private const BANDS = [
        ['grade' => 'B', 'min_percent' => 50],
        ['grade' => 'A', 'min_percent' => 80, 'meaning' => 'Excellent'],
        ['grade' => 'C', 'min_percent' => 0, 'meaning' => null],
    ];

    private User $admin;

    private ExamPeriod $november;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->november = ExamPeriod::first();
    }

    private function teacher(string $subject): User
    {
        return User::where('email', ($subject === 'MATH' ? 'math' : 'english').'.teacher@carebridge.test')->first();
    }

    /** @param list<array<string, mixed>> $bands */
    private function set(array $bands, ?User $user = null): TestResponse
    {
        return $this->actingAs($user ?? $this->admin)->putJson("/api/v1/exam-periods/{$this->november->id}/grade-bands", ['bands' => $bands]);
    }

    /** @param array<string, mixed> $record */
    private function mark(string $subject, array $record): void
    {
        $this->actingAs($this->teacher($subject))->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->value('id'),
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => $this->november->id,
            'records' => [['student_id' => Student::where('student_number', 'S-0001')->value('public_id'), ...$record]],
        ]))->assertOk();
    }

    /** @param array<string, mixed> $body */
    private function step(User $user, MonthlyReport $report, string $step, array $body = []): TestResponse
    {
        return $this->actingAs($user)->postJson("/api/v1/monthly-reports/{$report->public_id}/{$step}", $body);
    }

    /** Mathematics 80, English not assessed. */
    private function published(): MonthlyReport
    {
        $this->mark('MATH', ['mark' => 80]);
        $this->mark('ENG', ['mark' => null, 'not_assessed' => true]);
        $report = MonthlyReport::firstOrFail();
        $this->step($this->teacher('MATH'), $report, 'submit')->assertOk();
        $this->step($this->admin, $report, 'publish')->assertOk();

        return $report;
    }

    /** @return array<string, mixed> */
    private function familyReport(MonthlyReport $report): array
    {
        $child = Student::where('student_number', 'S-0001')->value('public_id');

        return $this->actingAs(User::where('email', 'guardian.one@carebridge.test')->first())
            ->getJson("/api/v1/my/children/{$child}/reports/{$report->public_id}")->assertOk()->json('data');
    }

    public function test_grades_are_saved_highest_first_and_audited(): void
    {
        $this->set(self::BANDS)->assertOk()
            ->assertJsonPath('data.locked', false)
            ->assertJsonPath('data.exam_period.grade_bands', [
                ['grade' => 'A', 'min_percent' => 80, 'meaning' => 'Excellent'],
                ['grade' => 'B', 'min_percent' => 50, 'meaning' => null],
                ['grade' => 'C', 'min_percent' => 0, 'meaning' => null],
            ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'exam_period.updated', 'user_id' => $this->admin->id]);

        $this->set([])->assertOk()->assertJsonPath('data.exam_period.grade_bands', []);
        $this->assertNull($this->november->fresh()->grade_bands);
    }

    public function test_every_mark_must_get_exactly_one_grade(): void
    {
        $this->set([['grade' => 'A', 'min_percent' => 80], ['grade' => 'B', 'min_percent' => 40]])
            ->assertUnprocessable()->assertJsonPath('error_codes.bands.0', 'grade_bands_lowest');
        $this->set([['grade' => 'A', 'min_percent' => 0], ['grade' => 'a', 'min_percent' => 50]])
            ->assertUnprocessable()->assertJsonValidationErrors('bands.0.grade');
        $this->set([['grade' => 'A', 'min_percent' => 0], ['grade' => 'B', 'min_percent' => 0]])
            ->assertUnprocessable()->assertJsonValidationErrors('bands.0.min_percent');
        $this->set([['grade' => '', 'min_percent' => 101]])
            ->assertUnprocessable()->assertJsonValidationErrors(['bands.0.grade', 'bands.0.min_percent']);
        $this->assertNull($this->november->fresh()->grade_bands);
    }

    public function test_a_grade_starts_exactly_at_its_percentage_of_the_maximum(): void
    {
        $grades = app(GradeBands::class);
        $this->set(self::BANDS)->assertOk();
        $bands = $this->november->fresh()->grade_bands;

        $this->assertSame('A', $grades->gradeFor($bands, 80, 100));
        $this->assertSame('B', $grades->gradeFor($bands, 79.99, 100));
        $this->assertSame('A', $grades->gradeFor($bands, 24, 30)); // exactly 80%
        $this->assertSame('B', $grades->gradeFor($bands, 23.99, 30));
        $this->assertSame('C', $grades->gradeFor($bands, 0, 30));  // zero is a score
        $this->assertNull($grades->gradeFor($bands, null, 30));
        $this->assertNull($grades->gradeFor(null, 80, 100));
    }

    public function test_families_get_the_grade_and_what_it_means_but_none_when_not_assessed(): void
    {
        $this->set(self::BANDS)->assertOk();
        $report = $this->published();

        $seen = $this->familyReport($report);
        $this->assertSame(['ENG' => null, 'MATH' => 'A'], array_column($seen['subjects'], 'grade', 'code'));
        $this->assertSame(['A', 'B', 'C'], array_column($seen['grade_bands'], 'grade'));

        $this->actingAs($this->admin)->getJson("/api/v1/monthly-reports/{$report->public_id}")
            ->assertJsonPath('data.subjects.0.grade', null)->assertJsonPath('data.subjects.1.grade', 'A');

        $html = app(ReportPdf::class)->html(ReportPublication::firstOrFail(), Locale::English);
        $this->assertStringContainsString('A from 80% (Excellent)', $html);
        $this->assertStringContainsString('<td>A</td>', $html);
    }

    public function test_without_bands_reports_show_marks_only(): void
    {
        $seen = $this->familyReport($this->published());

        $this->assertSame([], $seen['grade_bands']);
        $this->assertSame([null, null], array_column($seen['subjects'], 'grade'));
        $this->assertStringNotContainsString('Grade</th>', app(ReportPdf::class)->html(ReportPublication::firstOrFail(), Locale::English));
    }

    public function test_bands_are_locked_once_a_report_of_the_period_is_published(): void
    {
        $this->set(self::BANDS)->assertOk();
        $report = $this->published();

        $this->set([['grade' => 'Pass', 'min_percent' => 0]])
            ->assertUnprocessable()->assertJsonPath('error_codes.bands.0', 'grade_bands_locked');
        $this->actingAs($this->admin)->getJson("/api/v1/exam-periods/{$this->november->id}/grade-bands")->assertJsonPath('data.locked', true);

        // Also while that report is being corrected, so the new version uses the same bands.
        $this->step($this->admin, $report, 'reopen', ['reason' => 'Wrong mark.'])->assertOk();
        $this->set([])->assertUnprocessable();

        // Another period keeps its own.
        $december = ExamPeriod::create([
            'academic_year_id' => $this->november->academic_year_id, 'name' => 'December 2026',
            'starts_on' => '2026-12-01', 'ends_on' => '2026-12-31', 'max_mark' => 50,
        ]);
        $this->actingAs($this->admin)->putJson("/api/v1/exam-periods/{$december->id}/grade-bands", ['bands' => [['grade' => 'Pass', 'min_percent' => 0]]])->assertOk();
        $this->assertSame('A', $this->november->fresh()->grade_bands[0]['grade']);
    }

    public function test_a_version_published_before_grades_existed_still_opens(): void
    {
        $report = $this->published();
        $publication = ReportPublication::firstOrFail();
        $old = $publication->snapshot;
        unset($old['grade_bands']);
        $old['subjects'] = array_map(fn ($row) => array_diff_key($row, ['grade' => 1]), $old['subjects']);
        $publication->forceFill(['snapshot' => $old])->save();

        $seen = $this->familyReport($report);
        $this->assertSame([], $seen['grade_bands']);
        $this->assertNull($seen['subjects'][0]['grade']);
    }

    public function test_only_school_structure_access_changes_grades(): void
    {
        foreach (['math.teacher', 'office.7a', 'guardian.one'] as $email) {
            $user = User::where('email', "{$email}@carebridge.test")->first();
            $this->set(self::BANDS, $user)->assertForbidden();
            $this->actingAs($user)->getJson("/api/v1/exam-periods/{$this->november->id}/grade-bands")->assertForbidden();
        }
    }
}
