<?php

namespace Database\Seeders;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Models\AcademicYear;
use App\Models\AccessGrant;
use App\Models\Enrollment;
use App\Models\ExamPeriod;
use App\Models\Guardian;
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
        foreach ([Capability::StudentsManage, Capability::AttendanceCorrect] as $capability) {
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

        // Guardian links: who may read what.
        // Guardian One has two children (in different grades); Guardian Two has one.
        $guardianOne = $this->guardian('Demo Guardian One', 'guardian.one@carebridge.test');
        $guardianOne->students()->attach($students['S-0001']->id, ['relationship' => 'mother']);
        $guardianOne->students()->attach($students['S-0003']->id, ['relationship' => 'mother']);

        $guardianTwo = $this->guardian('Demo Guardian Two', 'guardian.two@carebridge.test');
        $guardianTwo->students()->attach($students['S-0002']->id, ['relationship' => 'father']);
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
