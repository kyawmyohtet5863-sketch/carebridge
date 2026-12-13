<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\Guardian;
use App\Models\GuardianLink;
use App\Models\LinkRequest;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Verified guardian links (planning report v1.1, section 5):
 * link request -> school verification -> active relationship -> expiry or revocation.
 *
 * Demo data: Guardian Three has pending requests for S-0002 (7A) and S-0004
 * (7B); Guardian One has a request for S-0099, which matches no student. The
 * Grade 7 A office holds guardian_links.verify for 7A only.
 */
class GuardianLinkWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private User $mainAdmin;

    private User $office7A;

    private User $guardianThree;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->mainAdmin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->guardianThree = User::where('email', 'guardian.three@carebridge.test')->first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    private function requestFor(string $claimedNumber): LinkRequest
    {
        return LinkRequest::where('claimed_student_number', $claimedNumber)->firstOrFail();
    }

    /** @return array<string, string> */
    private function approval(array $extra = []): array
    {
        return $extra + [
            'verification_method' => 'in_person',
            'evidence_note' => 'Checked national ID against the enrollment form.',
            'reason' => 'Aunt named as emergency contact; confirmed with the mother.',
        ];
    }

    // --- Guardian: asking ----------------------------------------------------

    public function test_a_request_does_not_reveal_whether_the_student_exists(): void
    {
        $guardian = User::factory()->guardian()->create();
        Guardian::create(['user_id' => $guardian->id]);

        $real = $this->actingAs($guardian)->postJson('/api/v1/my/link-requests', [
            'student_number' => 's-0005', 'student_name' => 'Demo Student Five', 'relationship' => 'father',
        ])->assertCreated()->json('data');
        $made_up = $this->actingAs($guardian)->postJson('/api/v1/my/link-requests', [
            'student_number' => 'S-7777', 'student_name' => 'Nobody', 'relationship' => 'father',
        ])->assertCreated()->json('data');

        $this->assertSame(array_keys($real), array_keys($made_up));
        $this->assertSame('pending', $real['status']);
        $this->assertSame($real['message'], $made_up['message']);
        $this->assertSame('S-0005', $real['student_number']);
        $this->assertArrayNotHasKey('student', $real);

        // Matched internally for the school, but the request grants nothing.
        $this->assertSame($this->student('S-0005')->id, LinkRequest::where('claimed_student_number', 'S-0005')->value('student_id'));
        $this->actingAs($guardian)->getJson('/api/v1/my/children')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($guardian)->getJson("/api/v1/my/children/{$this->student('S-0005')->public_id}/reports")->assertNotFound();
        $this->assertTrue(AuditLog::where('action', 'guardian_link_request.created')->exists());
    }

    public function test_a_guardian_cannot_flood_the_queue_or_repeat_a_request(): void
    {
        $this->actingAs($this->guardianThree)->postJson('/api/v1/my/link-requests', [
            'student_number' => 'S-0002', 'student_name' => 'Demo Student Two', 'relationship' => 'aunt',
        ])->assertUnprocessable()->assertJsonValidationErrors(['student_number']);

        foreach (['S-0101', 'S-0102', 'S-0103'] as $number) {
            $this->actingAs($this->guardianThree)->postJson('/api/v1/my/link-requests', [
                'student_number' => $number, 'student_name' => 'Someone', 'relationship' => 'aunt',
            ])->assertCreated();
        }
        // Two from the demo data plus three: the sixth is refused.
        $this->actingAs($this->guardianThree)->postJson('/api/v1/my/link-requests', [
            'student_number' => 'S-0104', 'student_name' => 'Someone', 'relationship' => 'aunt',
        ])->assertUnprocessable()->assertJsonValidationErrors(['student_number']);
    }

    public function test_a_guardian_already_linked_is_told_so(): void
    {
        $guardianTwo = User::where('email', 'guardian.two@carebridge.test')->first();

        $this->actingAs($guardianTwo)->postJson('/api/v1/my/link-requests', [
            'student_number' => 'S-0002', 'student_name' => 'Demo Student Two', 'relationship' => 'father',
        ])->assertUnprocessable()->assertJsonValidationErrors(['student_number']);
    }

    public function test_a_guardian_sees_and_withdraws_only_their_own_requests(): void
    {
        $this->actingAs($this->guardianThree)->getJson('/api/v1/my/link-requests')
            ->assertOk()->assertJsonCount(2, 'data');

        $other = $this->requestFor('S-0099'); // Guardian One's
        $this->actingAs($this->guardianThree)->postJson("/api/v1/my/link-requests/{$other->public_id}/withdraw")
            ->assertNotFound();

        $own = $this->requestFor('S-0004');
        $this->actingAs($this->guardianThree)->postJson("/api/v1/my/link-requests/{$own->public_id}/withdraw")
            ->assertOk()->assertJsonPath('data.status', 'withdrawn');
        $this->actingAs($this->guardianThree)->postJson("/api/v1/my/link-requests/{$own->public_id}/withdraw")
            ->assertConflict();
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$own->public_id}/approve", $this->approval())
            ->assertConflict();
    }

    // --- School: verifying ---------------------------------------------------

    public function test_approval_needs_a_method_and_a_reason_then_the_guardian_sees_the_child(): void
    {
        $request = $this->requestFor('S-0002');
        $child = $this->student('S-0002');

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/approve", [])
            ->assertUnprocessable()->assertJsonValidationErrors(['verification_method', 'reason']);
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval(['verification_method' => 'legacy']))
            ->assertUnprocessable()->assertJsonValidationErrors(['verification_method']);

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval())
            ->assertOk()
            ->assertJsonPath('data.request.status', 'approved')
            ->assertJsonPath('data.request.decision.by', 'Demo Administrator')
            ->assertJsonPath('data.link.state', 'active')
            ->assertJsonPath('data.link.relationship', 'aunt')
            ->assertJsonPath('data.link.verification_method', 'in_person');

        $this->actingAs($this->guardianThree)->getJson('/api/v1/my/children')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $child->public_id);
        $this->actingAs($this->guardianThree)->getJson("/api/v1/my/children/{$child->public_id}/reports")->assertOk();

        // The family sees the outcome, not the evidence or the school's reason.
        $mine = $this->actingAs($this->guardianThree)->getJson('/api/v1/my/link-requests')->json('data');
        $approved = collect($mine)->firstWhere('id', $request->public_id);
        $this->assertSame('approved', $approved['status']);
        $this->assertStringNotContainsString('national ID', json_encode($mine));
        $this->assertStringNotContainsString('emergency contact', json_encode($mine));

        $this->assertTrue(AuditLog::where('action', 'guardian_link.created')->exists());
        $this->assertTrue(AuditLog::where('action', 'guardian_link_request.approved')->exists());

        // Decided once only.
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/reject", ['reason' => 'Late'])
            ->assertConflict();
    }

    public function test_a_rejected_family_gets_a_neutral_message(): void
    {
        $request = $this->requestFor('S-0002');

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/reject", [])
            ->assertUnprocessable()->assertJsonValidationErrors(['reason']);
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/reject", [
            'reason' => 'The mother says this person has no permission.',
        ])->assertOk()->assertJsonPath('data.status', 'rejected');

        $mine = $this->actingAs($this->guardianThree)->getJson('/api/v1/my/link-requests')->json('data');
        $rejected = collect($mine)->firstWhere('id', $request->public_id);
        $this->assertSame('The school could not confirm this request. Please contact the school office.', $rejected['message']);
        $this->assertStringNotContainsString('no permission', json_encode($mine));
        $this->actingAs($this->guardianThree)->getJson('/api/v1/my/children')->assertJsonCount(0, 'data');
    }

    public function test_the_queue_shows_each_verifier_only_their_scope(): void
    {
        $this->actingAs($this->mainAdmin)->getJson('/api/v1/link-requests')
            ->assertOk()->assertJsonCount(3, 'data')
            // Oldest first.
            ->assertJsonPath('data.0.claim.student_number', 'S-0002');

        $this->actingAs($this->office7A)->getJson('/api/v1/link-requests')
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.claim.student_number', 'S-0002')
            ->assertJsonPath('data.0.student.name', 'Demo Student Two')
            ->assertJsonPath('data.0.checks.name_matches', true);
    }

    public function test_a_7a_verifier_cannot_see_or_decide_7b_or_unmatched_requests(): void
    {
        foreach (['S-0004', 'S-0099'] as $number) {
            $request = $this->requestFor($number);
            $this->actingAs($this->office7A)->getJson("/api/v1/link-requests/{$request->public_id}")->assertForbidden();
            $this->actingAs($this->office7A)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval())->assertForbidden();
            $this->actingAs($this->office7A)->postJson("/api/v1/link-requests/{$request->public_id}/reject", ['reason' => 'x'])->assertForbidden();
        }

        // Nor attach a 7A request to a 7B student.
        $request = $this->requestFor('S-0002');
        $this->actingAs($this->office7A)->getJson("/api/v1/link-requests/{$request->public_id}/lookup?student_number=S-0004")->assertNotFound();
        $this->actingAs($this->office7A)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval([
            'student_id' => $this->student('S-0004')->public_id,
        ]))->assertForbidden();
        $this->assertSame('pending', $request->fresh()->status->value);

        // Their own section works.
        $this->actingAs($this->office7A)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval())->assertOk();
        $this->assertTrue($this->guardianThree->guardian->isLinkedTo($this->student('S-0002')));
    }

    public function test_an_unmatched_request_needs_the_school_to_choose_the_student(): void
    {
        $request = $this->requestFor('S-0099');

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval())
            ->assertUnprocessable()->assertJsonValidationErrors(['student_id']);

        $found = $this->actingAs($this->mainAdmin)->getJson("/api/v1/link-requests/{$request->public_id}/lookup?student_number=s-0005")
            ->assertOk()->assertJsonPath('data.name', 'Demo Student Five')->json('data');

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval(['student_id' => $found['id']]))
            ->assertOk()->assertJsonPath('data.request.student.student_number', 'S-0005');

        $guardianOne = User::where('email', 'guardian.one@carebridge.test')->first()->guardian;
        $this->assertTrue($guardianOne->isLinkedTo($this->student('S-0005')));
    }

    public function test_nobody_can_approve_their_own_claim(): void
    {
        // An admin who is also a parent at the school.
        $parentAdmin = Guardian::create(['user_id' => $this->mainAdmin->id]);
        $own = LinkRequest::create([
            'guardian_id' => $parentAdmin->id,
            'claimed_student_number' => 'S-0004',
            'claimed_student_name' => 'Demo Student Four',
            'relationship' => 'father',
            'student_id' => $this->student('S-0004')->id,
        ]);

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$own->public_id}/approve", $this->approval())
            ->assertForbidden();
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/students/{$this->student('S-0004')->public_id}/guardians", [
            'guardian_id' => $this->mainAdmin->public_id, 'verification_method' => 'in_person', 'reason' => 'Me',
        ])->assertUnprocessable(); // not a guardian account
        $this->assertFalse($parentAdmin->isLinkedTo($this->student('S-0004')));
    }

    public function test_guardians_and_teachers_cannot_use_the_verification_queue(): void
    {
        $request = $this->requestFor('S-0002');
        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();

        foreach ([$this->guardianThree, $teacher] as $user) {
            $this->actingAs($user)->getJson('/api/v1/link-requests')->assertForbidden();
            $this->actingAs($user)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval())->assertForbidden();
        }

        // A Sub-admin without guardian_links.verify.
        $exams = User::factory()->subAdmin()->create();
        AccessGrant::create([
            'user_id' => $exams->id, 'capability' => Capability::StudentsManage,
            'section_id' => $this->student('S-0002')->currentEnrollment->section_id,
            'reason' => 'Test', 'granted_by' => $this->mainAdmin->id,
        ]);
        $this->actingAs($exams)->getJson('/api/v1/link-requests')->assertForbidden();

        // They manage the student, but do not see guardian contact details.
        $this->actingAs($exams)->getJson("/api/v1/students/{$this->student('S-0002')->public_id}")
            ->assertOk()->assertJsonMissingPath('data.guardians');
        $this->actingAs($this->office7A)->getJson("/api/v1/students/{$this->student('S-0002')->public_id}")
            ->assertOk()->assertJsonCount(1, 'data.guardians');
    }

    // --- Active relationship -> revocation or expiry -------------------------

    public function test_revoking_ends_access_on_the_next_request_and_keeps_the_history(): void
    {
        $child = $this->student('S-0001');
        $guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->actingAs($guardianOne)->getJson("/api/v1/my/children/{$child->public_id}/reports")->assertOk();

        $url = "/api/v1/students/{$child->public_id}/guardians/{$guardianOne->public_id}/revoke";
        $this->actingAs($this->office7A)->postJson($url, [])->assertUnprocessable()->assertJsonValidationErrors(['reason']);
        $this->actingAs($this->office7A)->postJson($url, ['reason' => 'Court order received.'])
            ->assertOk()
            ->assertJsonPath('data.state', 'revoked')
            ->assertJsonPath('data.revoked_by', 'Demo Grade 7 A Office');

        $this->actingAs($guardianOne)->getJson("/api/v1/my/children/{$child->public_id}/reports")->assertNotFound();
        $this->actingAs($guardianOne)->getJson('/api/v1/my/children')->assertJsonCount(1, 'data'); // S-0003 only

        $this->actingAs($this->office7A)->getJson("/api/v1/students/{$child->public_id}/guardian-links")
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.state', 'revoked')
            ->assertJsonPath('data.0.revoke_reason', 'Court order received.');
        $this->assertSame(1, AuditLog::where('action', 'guardian_link.revoked')->count());

        // A new, verified link is possible later; the old one stays in history.
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/students/{$child->public_id}/guardians", [
            'guardian_id' => $guardianOne->public_id, 'relationship' => 'mother',
            'verification_method' => 'signed_form', 'reason' => 'Order lifted.',
        ])->assertOk();
        $this->assertSame(2, GuardianLink::where('student_id', $child->id)->count());
        $this->actingAs($guardianOne)->getJson("/api/v1/my/children/{$child->public_id}/reports")->assertOk();
    }

    public function test_a_7a_verifier_cannot_revoke_a_link_outside_7a(): void
    {
        $guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $grade8Child = $this->student('S-0003');

        $this->actingAs($this->office7A)->postJson("/api/v1/students/{$grade8Child->public_id}/guardians/{$guardianOne->public_id}/revoke", ['reason' => 'x'])
            ->assertForbidden();
        $this->actingAs($this->office7A)->getJson("/api/v1/students/{$grade8Child->public_id}/guardian-links")->assertForbidden();
        $this->assertTrue($guardianOne->guardian->isLinkedTo($grade8Child));
    }

    public function test_an_expired_link_no_longer_gives_access(): void
    {
        $request = $this->requestFor('S-0002');
        $child = $this->student('S-0002');

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/link-requests/{$request->public_id}/approve", $this->approval([
            'expires_at' => '2026-12-31T23:59:59+00:00',
        ]))->assertOk();
        $this->actingAs($this->guardianThree)->getJson("/api/v1/my/children/{$child->public_id}/reports")->assertOk();

        $this->travelTo('2027-01-01 00:00:01');
        $this->actingAs($this->guardianThree)->getJson("/api/v1/my/children/{$child->public_id}/reports")->assertNotFound();
        $this->actingAs($this->mainAdmin)->getJson("/api/v1/students/{$child->public_id}/guardian-links")
            ->assertJsonPath('data.0.state', 'active') // Guardian Two
            ->assertJsonPath('data.1.state', 'expired');
    }
}
