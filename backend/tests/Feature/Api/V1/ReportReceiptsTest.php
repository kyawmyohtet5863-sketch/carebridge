<?php

namespace Tests\Feature\Api\V1;

use App\Models\ExamPeriod;
use App\Models\Guardian;
use App\Models\GuardianLink;
use App\Models\MonthlyReport;
use App\Models\ReportReceipt;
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
 * Guardians confirm receiving a published report (planning report v1.1,
 * section 3): each for themselves, one exact version, receipt and not agreement.
 */
class ReportReceiptsTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $mathTeacher;

    private User $mother;      // of S-0001 and S-0003

    private User $father;      // linked to S-0001 here

    private User $stranger;    // guardian of S-0002 only

    private Student $student;

    private Section $section7A;

    private ExamPeriod $november;

    private MonthlyReport $report;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->mother = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->stranger = User::where('email', 'guardian.two@carebridge.test')->first();
        $this->student = Student::where('student_number', 'S-0001')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $this->november = ExamPeriod::first();

        $this->father = User::factory()->create(['name' => 'Demo Father']);
        $guardian = Guardian::create(['user_id' => $this->father->id]);
        $link = GuardianLink::where('student_id', $this->student->id)->first()->replicate();
        $link->guardian_id = $guardian->id;
        $link->relationship = 'father';
        $link->save();

        $this->mark('MATH', 88);
        $this->mark('ENG', 74, User::where('email', 'english.teacher@carebridge.test')->first());
        $this->report = MonthlyReport::where('student_id', $this->student->id)->firstOrFail();
        $this->submitAndPublish();
    }

    private function mark(string $subject, float $mark, ?User $teacher = null): void
    {
        $this->actingAs($teacher ?? $this->mathTeacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => $this->november->id,
            'records' => [['student_id' => $this->student->public_id, 'mark' => $mark]],
            'reason' => 'Typing mistake.',
        ]))->assertOk();
    }

    private function staff(string $action): TestResponse
    {
        return $this->postJson("/api/v1/monthly-reports/{$this->report->public_id}/{$action}", ['reason' => 'Typing mistake.']);
    }

    private function submitAndPublish(): void
    {
        $this->actingAs($this->mathTeacher);
        $this->staff('submit')->assertOk();
        $this->actingAs($this->admin);
        $this->staff('publish')->assertOk();
    }

    private function path(): string
    {
        return "/api/v1/my/children/{$this->student->public_id}/reports";
    }

    private function confirm(User $guardian, mixed $revision = 1): TestResponse
    {
        return $this->actingAs($guardian)
            ->postJson("{$this->path()}/{$this->report->public_id}/receipt", ['revision' => $revision]);
    }

    /** How many reports count as new for the guardian's child S-0001. */
    private function newFor(User $guardian): int
    {
        return collect($this->actingAs($guardian)->getJson('/api/v1/my/children')->assertOk()->json('data'))
            ->firstWhere('id', $this->student->public_id)['new_reports_count'];
    }

    public function test_each_guardian_confirms_for_themselves(): void
    {
        $this->assertSame(1, $this->newFor($this->mother));
        $this->actingAs($this->mother)->getJson("{$this->path()}/{$this->report->public_id}")->assertJsonPath('data.received_at', null);

        $this->confirm($this->mother)->assertOk()->assertJsonPath('data.received_at', '2026-12-01T09:00:00+00:00');

        $this->assertSame(0, $this->newFor($this->mother));
        $this->actingAs($this->mother)->getJson($this->path())->assertJsonPath('data.reports.0.received_at', '2026-12-01T09:00:00+00:00');
        $this->getJson("{$this->path()}/{$this->report->public_id}")->assertJsonPath('data.received_at', '2026-12-01T09:00:00+00:00');

        // The other parent sees only their own.
        $this->assertSame(1, $this->newFor($this->father));
        $this->actingAs($this->father)->getJson($this->path())->assertJsonPath('data.reports.0.received_at', null);
        $this->getJson("{$this->path()}/{$this->report->public_id}")->assertJsonPath('data.received_at', null);

        // Again later: the first time counts.
        $this->travel(2)->days();
        $this->confirm($this->mother)->assertOk()->assertJsonPath('data.received_at', '2026-12-01T09:00:00+00:00');
        $this->assertSame(1, ReportReceipt::count());
    }

    public function test_a_corrected_report_is_new_again_and_the_unread_version_cannot_be_confirmed(): void
    {
        $this->confirm($this->mother)->assertOk();

        $this->actingAs($this->admin);
        $this->staff('reopen')->assertOk();
        $this->assertSame(0, $this->newFor($this->mother)); // Still the version they confirmed.
        $this->mark('MATH', 68);
        $this->submitAndPublish();
        $this->assertSame(1, $this->newFor($this->mother));

        // The father still has version 1 on screen.
        $this->confirm($this->father, 1)->assertConflict();
        $this->confirm($this->father, 3)->assertConflict();
        $this->confirm($this->father, 2)->assertOk();

        $this->actingAs($this->mother)->getJson("{$this->path()}/{$this->report->public_id}")->assertJsonPath('data.received_at', null);
        $this->getJson("{$this->path()}/{$this->report->public_id}?revision=1")
            ->assertJsonPath('data.received_at', '2026-12-01T09:00:00+00:00');

        $this->actingAs($this->mathTeacher)->getJson("/api/v1/monthly-reports/{$this->report->public_id}")
            ->assertJsonPath('data.publications.0.receipts.0.name', 'Demo Father')
            ->assertJsonPath('data.publications.1.receipts.0.name', 'Demo Guardian One')
            ->assertJsonPath('data.waiting_for_receipt', ['Demo Guardian One']);
    }

    public function test_staff_see_who_has_confirmed(): void
    {
        $list = "/api/v1/monthly-reports?section_id={$this->section7A->id}&exam_period_id={$this->november->id}";
        $row = fn () => collect($this->actingAs($this->mathTeacher)->getJson($list)->assertOk()->json('data.students'))
            ->keyBy('student_number');

        $this->assertSame(['confirmed' => 0, 'guardians' => 2], $row()['S-0001']['receipts']);
        $this->assertNull($row()['S-0002']['receipts']); // Nothing published.

        $this->confirm($this->mother)->assertOk();
        $this->assertSame(['confirmed' => 1, 'guardians' => 2], $row()['S-0001']['receipts']);

        // A guardian whose link ended is no longer waited for or counted, but what they confirmed stays known.
        GuardianLink::where('guardian_id', $this->mother->guardian->id)->update(['revoked_at' => now()]);
        $this->assertSame(['confirmed' => 0, 'guardians' => 1], $row()['S-0001']['receipts']);
        $this->actingAs($this->admin)->getJson("/api/v1/monthly-reports/{$this->report->public_id}")
            ->assertJsonPath('data.publications.0.receipts.0.name', 'Demo Guardian One')
            ->assertJsonPath('data.waiting_for_receipt', ['Demo Father']);

        // Someone who cannot sign in cannot confirm.
        $this->father->update(['is_active' => false]);
        $this->getJson("/api/v1/monthly-reports/{$this->report->public_id}")->assertJsonPath('data.waiting_for_receipt', []);
    }

    public function test_only_a_linked_guardian_can_confirm_a_published_report(): void
    {
        $this->confirm($this->stranger)->assertNotFound();
        $this->confirm($this->mathTeacher)->assertForbidden();
        $this->confirm($this->mother, null)->assertUnprocessable()->assertJsonPath('error_codes.revision', ['required']);
        $this->confirm($this->mother, 'x')->assertUnprocessable();

        // A report of another of her children that is not published.
        $three = Student::where('student_number', 'S-0003')->first();
        $draft = MonthlyReport::create([
            'student_id' => $three->id, 'section_id' => $three->currentEnrollment->section_id, 'exam_period_id' => $this->november->id,
        ]);
        $this->actingAs($this->mother)
            ->postJson("/api/v1/my/children/{$three->public_id}/reports/{$draft->public_id}/receipt", ['revision' => 1])
            ->assertNotFound();

        GuardianLink::where('guardian_id', $this->mother->guardian->id)->update(['revoked_at' => now()]);
        $this->confirm($this->mother)->assertNotFound();
        $this->assertSame(0, ReportReceipt::count());
    }
}
