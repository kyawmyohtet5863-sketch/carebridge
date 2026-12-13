<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicYear;
use App\Models\Enrollment;
use App\Models\FamilyRequest;
use App\Models\Guardian;
use App\Models\GuardianLink;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Child profile (planning report v1.1, section 3, Family): a guardian checks
 * what the school records about a linked child; corrections are requests.
 */
class ChildProfileTest extends TestCase
{
    use RefreshDatabase;

    private User $guardianOne;   // mother of S-0001 and S-0003

    private Student $studentOne;  // Grade 7 A

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->studentOne = Student::where('student_number', 'S-0001')->first();
        $this->studentOne->update(['date_of_birth' => '2014-03-09']);
    }

    private function profile(User $user, Student $student)
    {
        return $this->actingAs($user)->getJson("/api/v1/my/children/{$student->public_id}/profile");
    }

    public function test_a_guardian_sees_the_record_their_link_and_the_teachers(): void
    {
        // Another family member, whose link is not shown here.
        GuardianLink::create(['guardian_id' => Guardian::whereHas('user', fn ($q) => $q->where('email', 'guardian.two@carebridge.test'))->value('id'),
            'student_id' => $this->studentOne->id, 'relationship' => 'father', 'verified_at' => now()]);

        $data = $this->profile($this->guardianOne, $this->studentOne)->assertOk()->json('data');

        $this->assertSame('Demo Student One', $data['name']);
        $this->assertSame('S-0001', $data['student_number']);
        $this->assertSame('2014-03-09', $data['date_of_birth']);
        $this->assertTrue($data['is_active']);
        $this->assertSame(['2026-2027'], array_column(array_column($data['classes'], 'academic_year'), 'name'));
        $this->assertSame('mother', $data['link']['relationship']);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}$/', $data['link']['verified_on']);
        $this->assertNull($data['link']['expires_on']);
        $this->assertEqualsCanonicalizing(['Demo English Teacher', 'Demo Math Teacher'], array_column($data['teachers'], 'name'));
        $this->assertSame(['name', 'subjects'], array_keys($data['teachers'][0]));
        $this->assertStringNotContainsString('Demo Guardian Two', json_encode($data));
        $this->assertSame([], $data['open_corrections']);
    }

    public function test_classes_are_listed_newest_year_first(): void
    {
        $current = $this->studentOne->currentEnrollment->section;
        $past = AcademicYear::create(['name' => '2025-2026', 'starts_on' => '2025-06-01', 'ends_on' => '2026-03-31']);
        $pastSection = Section::create(['class_id' => $current->class_id, 'academic_year_id' => $past->id, 'name' => 'B']);
        Enrollment::create(['student_id' => $this->studentOne->id, 'section_id' => $pastSection->id, 'academic_year_id' => $past->id]);

        $classes = $this->profile($this->guardianOne, $this->studentOne)->json('data.classes');

        $this->assertSame(['2026-2027', '2025-2026'], array_column(array_column($classes, 'academic_year'), 'name'));
        $this->assertSame(['A', 'B'], array_column($classes, 'name'));
    }

    public function test_only_linked_children_and_only_guardians(): void
    {
        $other = Student::where('student_number', 'S-0002')->first();
        $this->profile($this->guardianOne, $other)->assertNotFound();

        GuardianLink::where('student_id', $this->studentOne->id)->update(['revoked_at' => now()]);
        $this->profile($this->guardianOne, $this->studentOne)->assertNotFound();

        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->profile($teacher, $this->studentOne)->assertForbidden();
    }

    public function test_open_profile_corrections_are_listed(): void
    {
        $send = fn (string $topic, string $details) => $this->actingAs($this->guardianOne)
            ->postJson("/api/v1/my/children/{$this->studentOne->public_id}/requests", ['type' => 'correction', 'topic' => $topic, 'details' => $details])
            ->assertCreated()->json('data.id');
        $open = $send('profile', 'Date of birth: it is 9 April.');
        $send('attendance', 'She was there.');
        $withdrawn = $send('profile', 'Old one.');
        $this->actingAs($this->guardianOne)->postJson("/api/v1/my/requests/{$withdrawn}/withdraw")->assertOk();

        $data = $this->profile($this->guardianOne, $this->studentOne)->json('data');
        $this->assertSame('A', $data['section']['name']);
        $list = $data['open_corrections'];

        $this->assertSame([$open], array_column($list, 'id'));
        $this->assertSame('submitted', $list[0]['status']);
        $this->assertSame('Date of birth: it is 9 April.', $list[0]['details']);
        $this->assertSame(1, FamilyRequest::where('topic', 'attendance')->count());
    }
}
