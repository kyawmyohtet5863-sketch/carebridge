<?php

namespace Tests\Feature\Api\V1;

use App\Models\AccessGrant;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\PublicationPolicy;
use App\Models\ReportPublication;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

/**
 * Planning report v1.1, section 5: "a reviewer does not publish their own
 * report; a small-school exception requires an explicit audited school policy".
 */
class PublicationPolicyTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $office7A;

    private User $mathTeacher;

    private User $englishTeacher;

    private Section $section7A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->section7A = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->where('name', 'A')->first();
    }

    private function mark(User $user, string $subject, float $mark): void
    {
        $this->actingAs($user)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => ExamPeriod::first()->id,
            'records' => [['student_id' => Student::where('student_number', 'S-0001')->value('public_id'), 'mark' => $mark]],
        ]))->assertOk();
    }

    /** Marks by `$math` and the English teacher, submitted by `$submitter`. */
    private function submitted(User $math, User $submitter): MonthlyReport
    {
        $this->mark($math, 'MATH', 88);
        $this->mark($this->englishTeacher, 'ENG', 74);
        $report = MonthlyReport::firstOrFail();
        $this->step($submitter, $report, 'submit')->assertOk();

        return $report;
    }

    /** @param array<string, mixed> $body */
    private function step(User $user, MonthlyReport $report, string $step, array $body = []): TestResponse
    {
        return $this->actingAs($user)->postJson("/api/v1/monthly-reports/{$report->public_id}/{$step}", $body);
    }

    private function allow(bool $allows, string $reason = 'Only one administrator works here this term.'): TestResponse
    {
        return $this->actingAs($this->admin)->putJson('/api/v1/publication-policy', ['allows_own_reports' => $allows, 'reason' => $reason]);
    }

    private function assertBlocked(User $user, MonthlyReport $report): void
    {
        $this->actingAs($user)->getJson("/api/v1/monthly-reports/{$report->public_id}")
            ->assertJsonPath('data.can.publish', false)
            ->assertJsonPath('data.publish_blocked', 'own_report');
        $this->step($user, $report, 'publish')
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.report.0', 'own_report');
        $this->assertSame(0, ReportPublication::count());
        $this->assertSame('submitted', $report->fresh()->status->value);
    }

    public function test_someone_who_prepared_nothing_publishes_and_the_rule_is_recorded(): void
    {
        $report = $this->submitted($this->mathTeacher, $this->mathTeacher);

        $this->actingAs($this->admin)->getJson("/api/v1/monthly-reports/{$report->public_id}")
            ->assertJsonPath('data.can.publish', true)
            ->assertJsonPath('data.publish_blocked', null);
        $this->step($this->admin, $report, 'publish')->assertOk()->assertJsonPath('data.publications.0.own_report', false);

        $this->assertSame(PublicationPolicy::current()->id, ReportPublication::first()->publication_policy_id);
    }

    public function test_the_person_who_submitted_a_report_cannot_publish_it(): void
    {
        $this->assertBlocked($this->admin, $this->submitted($this->mathTeacher, $this->admin));
    }

    public function test_the_person_who_entered_a_mark_cannot_publish_the_report(): void
    {
        $this->assertBlocked($this->admin, $this->submitted($this->admin, $this->mathTeacher));
    }

    public function test_the_person_who_wrote_a_comment_cannot_publish_the_report(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 88);
        $this->mark($this->englishTeacher, 'ENG', 74);
        $report = MonthlyReport::firstOrFail();
        $this->actingAs($this->admin)->putJson("/api/v1/monthly-reports/{$report->public_id}/comment", ['body' => 'A settled month.'])->assertOk();
        $this->step($this->mathTeacher, $report, 'submit')->assertOk();

        $this->assertBlocked($this->admin, $report);
    }

    public function test_the_rule_applies_to_sub_admins_and_another_reviewer_can_publish(): void
    {
        foreach (['assessments.edit', 'reports.publish'] as $capability) {
            AccessGrant::create([
                'user_id' => $this->office7A->id, 'capability' => $capability, 'section_id' => $this->section7A->id,
                'reason' => 'Test', 'granted_by' => $this->admin->id,
            ]);
        }
        $report = $this->submitted($this->office7A, $this->mathTeacher);

        $this->assertBlocked($this->office7A, $report);
        $this->step($this->admin, $report, 'publish')->assertOk();
    }

    public function test_reviewing_is_not_preparing(): void
    {
        $report = $this->submitted($this->mathTeacher, $this->mathTeacher);
        $this->step($this->admin, $report, 'return', ['reason' => 'Check the mark.'])->assertOk();
        $this->step($this->mathTeacher, $report, 'submit')->assertOk();
        $this->step($this->admin, $report, 'publish')->assertOk();
        $this->step($this->admin, $report, 'reopen', ['reason' => 'Wrong mark.'])->assertOk();
        $this->step($this->mathTeacher, $report, 'submit')->assertOk();
        $this->step($this->admin, $report, 'publish')->assertOk();
    }

    public function test_someone_who_prepared_a_report_can_still_return_it(): void
    {
        $report = $this->submitted($this->mathTeacher, $this->admin);
        $this->step($this->admin, $report, 'return', ['reason' => 'Submitted too early.'])->assertOk();
    }

    public function test_the_school_can_allow_it_with_a_reason_and_take_it_back(): void
    {
        $report = $this->submitted($this->admin, $this->admin);
        $this->allow(true)->assertOk()
            ->assertJsonPath('data.allows_own_reports', true)
            ->assertJsonPath('data.changes.0.reason', 'Only one administrator works here this term.')
            ->assertJsonPath('data.changes.0.changed_by', 'Demo Administrator');
        $this->assertDatabaseHas('audit_logs', ['action' => 'publication_policy.created', 'user_id' => $this->admin->id]);

        $this->step($this->admin, $report, 'publish')->assertOk()->assertJsonPath('data.publications.0.own_report', true);
        $exception = ReportPublication::first()->publication_policy_id;

        $this->allow(false, 'A second reviewer has started.')->assertOk()->assertJsonCount(2, 'data.changes');
        $this->step($this->admin, $report, 'reopen', ['reason' => 'Wrong mark.'])->assertOk();
        $this->step($this->admin, $report, 'submit')->assertOk();
        $this->step($this->admin, $report, 'publish')->assertJsonPath('error_codes.report.0', 'own_report');

        // The earlier publication still names the rule it was made under.
        $this->assertTrue(PublicationPolicy::find($exception)->allows_own_reports);
        $this->assertSame($exception, ReportPublication::first()->publication_policy_id);
    }

    public function test_a_change_needs_a_reason_and_has_to_change_something(): void
    {
        $this->allow(true, '')->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->allow(false)->assertUnprocessable()->assertJsonPath('error_codes.allows_own_reports.0', 'publication_policy_unchanged');
        $this->assertSame(1, PublicationPolicy::count());
    }

    public function test_only_the_main_admin_sees_or_changes_the_rule(): void
    {
        foreach ([$this->office7A, $this->mathTeacher, User::where('email', 'guardian.one@carebridge.test')->first()] as $user) {
            $this->actingAs($user)->getJson('/api/v1/publication-policy')->assertForbidden();
            $this->actingAs($user)->putJson('/api/v1/publication-policy', ['allows_own_reports' => true, 'reason' => 'x'])->assertForbidden();
        }
        $this->actingAs($this->admin)->getJson('/api/v1/publication-policy')->assertOk()
            ->assertJsonPath('data', ['allows_own_reports' => false, 'changes' => []]);
    }

    public function test_families_do_not_see_how_the_rule_was_applied(): void
    {
        $report = $this->submitted($this->admin, $this->admin);
        $this->allow(true)->assertOk();
        $this->step($this->admin, $report, 'publish')->assertOk();

        $child = Student::where('student_number', 'S-0001')->value('public_id');
        $body = $this->actingAs(User::where('email', 'guardian.one@carebridge.test')->first())
            ->getJson("/api/v1/my/children/{$child}/reports/{$report->public_id}")->assertOk()->getContent();
        $this->assertStringNotContainsString('own_report', $body);
        $this->assertStringNotContainsString('policy', $body);
    }
}
