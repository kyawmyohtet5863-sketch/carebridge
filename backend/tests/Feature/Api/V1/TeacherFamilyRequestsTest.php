<?php

namespace Tests\Feature\Api\V1;

use App\Models\AuditLog;
use App\Models\Student;
use App\Models\TeacherAssignment;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Family responses by teachers (planning report v1.1, section 3, Teacher:
 * "Address context, corrections and conversation requests"): the school hands
 * a request to a teacher who teaches the student; the teacher answers it or
 * hands it back, only while they still teach the student.
 */
class TeacherFamilyRequestsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $mathTeacher;     // Grade 7 A and Grade 8 A

    private User $englishTeacher;  // Grade 7 A only

    private User $guardianOne;     // mother of S-0001 (Grade 7 A) and S-0003 (Grade 8 A)

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-07 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
    }

    private function submit(string $number = 'S-0001'): string
    {
        $student = Student::where('student_number', $number)->first();

        return $this->actingAs($this->guardianOne)->postJson("/api/v1/my/children/{$student->public_id}/requests", [
            'type' => 'conversation', 'topic' => 'report', 'details' => 'Could we talk about her English reading?',
        ])->assertCreated()->json('data.id');
    }

    private function assign(string $id, User $teacher): TestResponse
    {
        return $this->actingAs($this->admin)->postJson("/api/v1/family-requests/{$id}/assign", ['teacher' => $teacher->public_id]);
    }

    private function mine(User $teacher, string $query = ''): array
    {
        return $this->actingAs($teacher)->getJson('/api/v1/my/family-requests'.$query)->assertOk()->json('data');
    }

    public function test_the_school_hands_a_request_to_a_teacher_who_answers_it(): void
    {
        $id = $this->submit();
        $teachers = $this->actingAs($this->admin)->getJson("/api/v1/family-requests/{$id}")->assertOk()->json('data.teachers');
        $this->assertEqualsCanonicalizing(['Demo English Teacher', 'Demo Math Teacher'], array_column($teachers, 'name'));

        $this->assign($id, $this->englishTeacher)->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.owner', 'Demo English Teacher')
            ->assertJsonPath('data.owner_is_teacher', true);
        $this->assertSame(1, $this->actingAs($this->englishTeacher)->getJson('/api/v1/my/today')->json('data.family_requests'));

        $listed = $this->mine($this->englishTeacher);
        $this->assertSame([$id], array_column($listed, 'id'));
        $this->assertSame('Could we talk about her English reading?', $listed[0]['details']);
        $this->assertSame('Demo Guardian One', $listed[0]['guardian']['name']);
        $this->assertTrue($listed[0]['is_mine']);

        $this->actingAs($this->englishTeacher)->postJson("/api/v1/my/family-requests/{$id}/resolve", [
            'outcome' => 'arranged', 'response' => 'Let us meet on Thursday after school.',
        ])->assertOk()->assertJsonPath('data.status', 'resolved');

        $this->assertSame([], $this->mine($this->englishTeacher));
        $this->assertSame([$id], array_column($this->mine($this->englishTeacher, '?status=resolved'), 'id'));
        $this->assertSame(0, $this->actingAs($this->englishTeacher)->getJson('/api/v1/my/today')->json('data.family_requests'));
        $family = $this->actingAs($this->guardianOne)->getJson('/api/v1/my/requests')->json('data.0');
        $this->assertSame(['resolved', 'Demo English Teacher', 'Let us meet on Thursday after school.'], [$family['status'], $family['owner'], $family['response']]);
        $this->assertSame(
            ['family_request.submitted', 'family_request.assigned', 'family_request.resolved'],
            AuditLog::where('action', 'like', 'family_request.%')->orderBy('id')->pluck('action')->all(),
        );
    }

    public function test_only_a_teacher_who_teaches_the_student_can_be_chosen(): void
    {
        $grade8 = $this->submit('S-0003');

        $this->assign($grade8, $this->englishTeacher)->assertUnprocessable()
            ->assertJsonPath('error_codes.teacher', ['family_request_teacher_not_allowed']);
        $this->assign($grade8, $this->guardianOne)->assertUnprocessable();
        $this->actingAs($this->admin)->postJson("/api/v1/family-requests/{$grade8}/assign", ['teacher' => fake()->uuid()])->assertUnprocessable();
        $this->assign($grade8, $this->mathTeacher)->assertOk();
    }

    public function test_a_teacher_hands_it_back_unanswered(): void
    {
        $id = $this->submit();
        $this->assign($id, $this->englishTeacher)->assertOk();

        $this->actingAs($this->englishTeacher)->postJson("/api/v1/my/family-requests/{$id}/hand-back")->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.owner', null);

        $this->actingAs($this->englishTeacher)->getJson("/api/v1/my/family-requests/{$id}")->assertNotFound();
        $this->actingAs($this->admin)->postJson("/api/v1/family-requests/{$id}/take")->assertOk();
        $this->assertSame(1, AuditLog::where('action', 'family_request.handed_back')->count());
    }

    public function test_a_teacher_acts_only_on_their_own_requests_while_they_teach_the_student(): void
    {
        $id = $this->submit();
        $this->actingAs($this->englishTeacher)->getJson("/api/v1/my/family-requests/{$id}")->assertNotFound();

        $this->assign($id, $this->englishTeacher)->assertOk();
        $this->actingAs($this->mathTeacher)->getJson("/api/v1/my/family-requests/{$id}")->assertNotFound();
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/my/family-requests/{$id}/resolve", ['outcome' => 'arranged', 'response' => 'x'])->assertNotFound();

        // The teaching assignment ends: the request is out of reach, and the school takes it over.
        TeacherAssignment::whereHas('teacher', fn ($q) => $q->where('user_id', $this->englishTeacher->id))->update(['is_active' => false]);
        $this->assertSame([], $this->mine($this->englishTeacher));
        $this->actingAs($this->englishTeacher)->postJson("/api/v1/my/family-requests/{$id}/hand-back")->assertNotFound();
        $this->actingAs($this->admin)->postJson("/api/v1/family-requests/{$id}/take", ['take_over' => true])->assertOk()
            ->assertJsonPath('data.owner', 'Demo Administrator');

        foreach ([$this->admin, $this->guardianOne] as $user) {
            $this->actingAs($user)->getJson('/api/v1/my/family-requests')->assertForbidden();
        }
    }
}
