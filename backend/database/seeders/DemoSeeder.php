<?php

namespace Database\Seeders;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Enums\VerificationMethod;
use App\Models\AcademicYear;
use App\Models\AccessGrant;
use App\Models\Enrollment;
use App\Models\ExamPeriod;
use App\Models\Guardian;
use App\Models\GuardianLink;
use App\Models\LinkRequest;
use App\Models\SchoolClass;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Synthetic demonstration data. Every person here is fictional.
 * All demo accounts use the password "password" (local development only).
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        // Academic structure
        $year = AcademicYear::create([
            'name' => '2026-2027',
            'starts_on' => '2026-06-01',
            'ends_on' => '2027-03-31',
            'is_current' => true,
        ]);

        $grade7 = SchoolClass::create(['name' => 'Grade 7', 'grade_level' => 7]);
        $grade8 = SchoolClass::create(['name' => 'Grade 8', 'grade_level' => 8]);

        $section7A = Section::create(['class_id' => $grade7->id, 'academic_year_id' => $year->id, 'name' => 'A']);
        $section8A = Section::create(['class_id' => $grade8->id, 'academic_year_id' => $year->id, 'name' => 'A']);
        // Grade 7 B shows scoped access: the Grade 7 A office Sub-admin cannot see it.
        $section7B = Section::create(['class_id' => $grade7->id, 'academic_year_id' => $year->id, 'name' => 'B']);

        $math = Subject::create(['code' => 'MATH', 'name' => 'Mathematics']);
        $english = Subject::create(['code' => 'ENG', 'name' => 'English']);
        Subject::create(['code' => 'SCI', 'name' => 'Science']);

        ExamPeriod::create([
            'academic_year_id' => $year->id,
            'name' => 'November 2026',
            'starts_on' => '2026-11-01',
            'ends_on' => '2026-11-30',
            'max_mark' => 100,
        ]);

        // Accounts
        $mainAdmin = User::create([
            'name' => 'Demo Administrator',
            'email' => 'admin@carebridge.test',
            'password' => 'password',
            'role' => UserRole::MainAdmin,
        ]);

        // A Sub-admin who looks after Grade 7 A only (planning report v1.1, section 3).
        $office7A = User::create([
            'name' => 'Demo Grade 7 A Office',
            'email' => 'office.7a@carebridge.test',
            'password' => 'password',
            'role' => UserRole::SubAdmin,
        ]);
        foreach ([Capability::StudentsManage, Capability::AttendanceCorrect, Capability::GuardianLinksVerify] as $capability) {
            AccessGrant::create([
                'user_id' => $office7A->id,
                'capability' => $capability,
                'section_id' => $section7A->id,
                'reason' => 'Demo: class office for Grade 7 A.',
                'granted_by' => $mainAdmin->id,
            ]);
        }

        $mathTeacher = $this->teacher('Demo Math Teacher', 'math.teacher@carebridge.test', 'T-001');
        $englishTeacher = $this->teacher('Demo English Teacher', 'english.teacher@carebridge.test', 'T-002');

        // Teacher assignments: who may write what
        TeacherAssignment::create(['teacher_id' => $mathTeacher->id, 'section_id' => $section7A->id, 'subject_id' => $math->id]);
        TeacherAssignment::create(['teacher_id' => $mathTeacher->id, 'section_id' => $section8A->id, 'subject_id' => $math->id]);
        TeacherAssignment::create(['teacher_id' => $englishTeacher->id, 'section_id' => $section7A->id, 'subject_id' => $english->id]);

        // Students and enrollments
        $students = [];
        foreach ([
            ['S-0001', 'Demo Student One', $section7A],
            ['S-0002', 'Demo Student Two', $section7A],
            ['S-0003', 'Demo Student Three', $section8A],
            ['S-0004', 'Demo Student Four', $section7B],
            ['S-0005', 'Demo Student Five', $section7B],
        ] as [$number, $name, $section]) {
            $student = Student::create(['student_number' => $number, 'name' => $name]);
            Enrollment::create([
                'student_id' => $student->id,
                'section_id' => $section->id,
                'academic_year_id' => $year->id,
            ]);
            $students[$number] = $student;
        }

        // Verified guardian links: who may read what.
        // Guardian One has two children (in different grades); Guardian Two has one.
        $guardianOne = $this->guardian('Demo Guardian One', 'guardian.one@carebridge.test');
        $this->link($guardianOne, $students['S-0001'], 'mother', $mainAdmin);
        $this->link($guardianOne, $students['S-0003'], 'mother', $mainAdmin);

        $guardianTwo = $this->guardian('Demo Guardian Two', 'guardian.two@carebridge.test');
        $this->link($guardianTwo, $students['S-0002'], 'father', $mainAdmin);

        // Link requests waiting for the school. Guardian Three sees no child yet.
        // The Grade 7 A office can verify the 7A request only; the 7B request
        // and the one that matches no student need the Main Admin.
        $guardianThree = $this->guardian('Demo Guardian Three', 'guardian.three@carebridge.test');
        $this->request($guardianThree, 'S-0002', 'Demo Student Two', 'aunt', $students['S-0002'], 'I collect her from school on Tuesdays.');
        $this->request($guardianThree, 'S-0004', 'Demo Student Four', 'aunt', $students['S-0004']);
        $this->request($guardianOne, 'S-0099', 'Demo Student Nine', 'mother', null, 'My younger child starts this year.');
    }

    private function link(Guardian $guardian, Student $student, string $relationship, User $verifier): void
    {
        GuardianLink::create([
            'guardian_id' => $guardian->id,
            'student_id' => $student->id,
            'relationship' => $relationship,
            'verification_method' => VerificationMethod::EnrollmentRecords,
            'verification_reason' => 'Demo: named on the enrollment form.',
            'verified_by' => $verifier->id,
            'verified_at' => now(),
        ]);
    }

    private function request(Guardian $guardian, string $number, string $name, string $relationship, ?Student $match, ?string $note = null): void
    {
        LinkRequest::create([
            'guardian_id' => $guardian->id,
            'claimed_student_number' => $number,
            'claimed_student_name' => $name,
            'relationship' => $relationship,
            'guardian_note' => $note,
            'student_id' => $match?->id,
        ]);
    }

    private function teacher(string $name, string $email, string $staffNumber): Teacher
    {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => 'password', 'role' => UserRole::Teacher]);

        return Teacher::create(['user_id' => $user->id, 'staff_number' => $staffNumber]);
    }

    private function guardian(string $name, string $email): Guardian
    {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => 'password', 'role' => UserRole::Guardian]);

        return Guardian::create(['user_id' => $user->id]);
    }
}
