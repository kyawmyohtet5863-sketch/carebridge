<?php

/**
 * Fills the temporary picture database with a made-up class, so the guide's
 * pictures look like a school in use. Run only by shots.mjs, after DemoSeeder.
 * Every person here is fictional.
 */
use App\Enums\FamilyRequestOutcome;
use App\Models\AcademicYear;
use App\Models\Enrollment;
use App\Models\ExamPeriod;
use App\Models\Guardian;
use App\Models\LessonCover;
use App\Models\LessonPeriod;
use App\Models\LinkRequest;
use App\Models\MonthlyReport;
use App\Models\SchoolClosure;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAbsence;
use App\Models\TeacherAssignment;
use App\Models\TimetableLesson;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\FamilyRequestService;
use App\Services\GradeBands;
use App\Services\PortfolioService;
use App\Services\ReportService;
use App\Services\ResultsService;
use App\Services\SupportService;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;

require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (config('database.default') !== 'sqlite' || ! str_contains((string) config('database.connections.sqlite.database'), 'carebridge-guide')) {
    exit("Refused: this is not the temporary picture database.\n");
}

$today = CarbonImmutable::today();
$at = function (CarbonImmutable|string $day, string $time = '09:00') {
    $moment = CarbonImmutable::parse($day)->setTimeFromTimeString($time);
    Carbon::setTestNow($moment);
    CarbonImmutable::setTestNow($moment);
};
$as = function (User $user) {
    Auth::setUser($user);

    return $user;
};
$user = fn (string $name) => User::where('email', "{$name}@carebridge.test")->firstOrFail();

$admin = $user('admin');
$math = $user('math.teacher');
$english = $user('english.teacher');
$guardian = $user('guardian.one');
$year = AcademicYear::firstOrFail();
$section = fn (string $class, string $name) => Section::where('name', $name)->whereHas('schoolClass', fn ($q) => $q->where('name', $class))->firstOrFail();
$a7 = $section('Grade 7', 'A');
$a8 = $section('Grade 8', 'A');
$b7 = $section('Grade 7', 'B');
$subject = fn (string $name) => Subject::where('name', $name)->firstOrFail();

$start = CarbonImmutable::parse('2026-09-01');
$at($start);
$as($admin);

$scienceUser = User::create(['name' => 'Demo Science Teacher', 'email' => 'science.teacher@carebridge.test', 'password' => 'password', 'role' => 'teacher']);
$scienceTeacher = Teacher::create(['user_id' => $scienceUser->id, 'staff_number' => 'T-003']);
$assign = fn (User $who, Section $where, string $what) => TeacherAssignment::firstOrCreate(['teacher_id' => $who->teacher()->first()->id, 'section_id' => $where->id, 'subject_id' => $subject($what)->id]);
$assign($scienceUser, $a7, 'Science');
$assign($scienceUser, $b7, 'Science');
$assign($english, $a8, 'English');
$assign($math, $b7, 'Mathematics');

foreach (['Six', 'Seven', 'Eight', 'Ten', 'Eleven', 'Twelve'] as $i => $word) {
    $student = Student::create(['student_number' => 'S-00'.str_pad((string) ($i + 6), 2, '0', STR_PAD_LEFT), 'name' => "Demo Student {$word}"]);
    Enrollment::create(['student_id' => $student->id, 'section_id' => $a7->id, 'academic_year_id' => $year->id]);
}
$one = Student::where('student_number', 'S-0001')->firstOrFail();

// Timetable
$periods = collect([['Period 1', '08:00', '08:45'], ['Period 2', '08:50', '09:35'], ['Period 3', '09:55', '10:40'], ['Period 4', '10:45', '11:30']])
    ->map(fn ($p) => LessonPeriod::create(['name' => $p[0], 'starts_at' => $p[1], 'ends_at' => $p[2]]));
$week = [
    [$a7, [[$math, 'Mathematics'], [$english, 'English'], [$scienceUser, 'Science'], null]],
    [$a8, [[$english, 'English'], [$math, 'Mathematics'], null, [$english, 'English']]],
    [$b7, [[$scienceUser, 'Science'], null, [$math, 'Mathematics'], [$scienceUser, 'Science']]],
];
foreach ([1, 2, 3, 4, 5] as $weekday) {
    foreach ($week as [$where, $lessons]) {
        foreach ($lessons as $i => $lesson) {
            if ($lesson) {
                TimetableLesson::create(['section_id' => $where->id, 'weekday' => $weekday, 'lesson_period_id' => $periods[$i]->id, 'teacher_assignment_id' => $assign($lesson[0], $where, $lesson[1])->id]);
            }
        }
    }
}
// Next year, not current yet: for moving a class up
$nextYear = AcademicYear::create(['name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31', 'is_current' => false]);
Section::create(['class_id' => $a8->class_id, 'academic_year_id' => $nextYear->id, 'name' => 'A']);
SchoolClosure::create(['name' => 'Year-end holiday', 'starts_on' => '2026-12-28', 'ends_on' => '2027-01-01', 'created_by' => $admin->id]);

// Attendance: every school day since September, but not today
$attendance = app(AttendanceService::class);
$as($math);
foreach ([$a7, $a8] as $where) {
    for ($day = $start; $day < $today; $day = $day->addDay()) {
        if ($day->isWeekend()) {
            continue;
        }
        $at($day, '08:10');
        $attendance->saveMany($math, $where, $day, $attendance->students($where)->values()->map(fn ($s, $i) => [
            'student_id' => $s->public_id,
            'status' => match (($day->dayOfYear * 3 + $i * 7) % 29) {
                1 => 'absent', 2, 3 => 'late', 4 => 'leave', default => 'present',
            },
            'version' => null,
        ])->all());
    }
}

// Marks, grades and reports
$bands = [
    ['grade' => 'A', 'min_percent' => 80, 'meaning' => 'Excellent'],
    ['grade' => 'B', 'min_percent' => 65, 'meaning' => 'Good'],
    ['grade' => 'C', 'min_percent' => 50, 'meaning' => 'Satisfactory'],
    ['grade' => 'D', 'min_percent' => 0, 'meaning' => 'Needs more practice'],
];
$marks = [
    'Mathematics' => [$math, [62, 68, 75], 'Works carefully and asks good questions.'],
    'English' => [$english, [70, 74, 73], 'Reads aloud with more confidence.'],
    'Science' => [$scienceUser, [58, 64, 71], 'Enjoys experiments.'],
];
$results = app(ResultsService::class);
$reports = app(ReportService::class);
$students = $results->students($a7)->values();
foreach (['September' => '2026-09', 'October' => '2026-10', 'November' => '2026-11'] as $name => $month) {
    $index = ['2026-09' => 0, '2026-10' => 1, '2026-11' => 2][$month];
    $at("{$month}-25");
    $as($admin);
    $period = ExamPeriod::firstOrCreate(['name' => "{$name} 2026"], ['academic_year_id' => $year->id, 'starts_on' => "{$month}-01", 'ends_on' => "{$month}-28", 'max_mark' => 100]);
    app(GradeBands::class)->save($period, $bands);
    foreach ($marks as $what => [$teacher, $scores, $comment]) {
        $as($teacher);
        $results->saveMany($teacher, $a7->fresh(), $subject($what), $period->fresh(), $students->map(fn ($s, $i) => [
            'student_id' => $s->public_id,
            'mark' => min(98, $scores[$index] + [0, 9, -6, 14, 4, -11, 18, 7][$i % 8]),
            'not_assessed' => false,
            'comment' => $s->id === $one->id ? $comment : null,
            'version' => null,
        ])->all());
    }
    foreach ($students as $i => $s) {
        $report = MonthlyReport::where('student_id', $s->id)->where('exam_period_id', $period->id)->firstOrFail();
        if ($index === 2 && $i >= 5) {
            continue; // November is still being prepared.
        }
        $as($math);
        $results->saveComment($math, $report, null, 'A good month. Please keep reading at home for a few minutes each day.');
        $reports->submit($math, $report->fresh());
        if ($index < 2) {
            $at("{$month}-27");
            $as($admin);
            $reports->publish($admin, $report->fresh());
            $at("{$month}-25");
        }
    }
}
$at('2026-12-01');
$as($admin);
$december = ExamPeriod::create(['academic_year_id' => $year->id, 'name' => 'December 2026', 'starts_on' => '2026-12-01', 'ends_on' => '2026-12-24', 'max_mark' => 100]);
app(GradeBands::class)->save($december, $bands);

// Growth portfolio
$portfolio = app(PortfolioService::class);
foreach ([
    [$math, 40, 'achievement', 'school', 'Explained a hard problem to the class', 'Showed two ways to solve it and answered questions.', true],
    [$math, 21, 'activity', 'school', 'Helped in the school garden', 'Planned the rows and watered the plants all week.', true],
    [$math, 8, 'interest', 'school', 'Likes drawing maps', 'Drew a map of the school with a scale.', true],
    [$math, 2, 'activity', 'school', 'Football club', 'Joined the team on Tuesday.', false],
    [$guardian, 12, 'activity', 'home', 'Cooked dinner with the family', 'Measured the rice and the water without help.', true],
] as [$author, $ago, $kind, $context, $title, $observation, $share]) {
    $at($today->subDays($ago), '15:00');
    $as($author);
    $entry = $portfolio->create($author, $one, ['kind' => $kind, 'context' => $context, 'occurred_on' => $today->subDays($ago)->toDateString(), 'title' => $title, 'observation' => $observation]);
    if ($share) {
        $portfolio->share($entry, [$author->id === $guardian->id ? $math->public_id : $guardian->public_id]);
    }
}

// Support goals: one running, one waiting for the family's answer
$support = app(SupportService::class);
$at($today->subDays(20));
$as($math);
$goal = $support->propose($math, $one, ['title' => 'Read for ten minutes every evening', 'student_preference' => 'I like stories about animals.', 'action' => 'Choose a book together on Monday and talk about it on Friday.', 'responsible' => $guardian->public_id, 'follow_up_on' => $today->addDays(5)->toDateString()]);
$at($today->subDays(18));
$as($guardian);
$goal = $support->agree($guardian, $goal->fresh(), $goal->fresh()->revision, 'We will read after dinner.');
$at($today->subDays(17));
$as($math);
$support->start($math, $goal->fresh());
$at($today->subDay());
$support->propose($math, $one, ['title' => 'Practise fractions at home', 'student_preference' => 'I learn better with food examples.', 'action' => 'Use fruit or bread to show halves and quarters, twice a week.', 'responsible' => $guardian->public_id, 'follow_up_on' => $today->addDays(21)->toDateString()]);

// Family requests: one answered, one with the teacher, one new
$requests = app(FamilyRequestService::class);
$ask = function (int $ago, array $data) use ($requests, $guardian, $one, $today, $at, $as) {
    $at($today->subDays($ago), '18:30');
    $as($guardian);

    return $requests->submit($guardian->guardian()->first(), $one, $data);
};
$answered = $ask(9, ['type' => 'correction', 'topic' => 'attendance', 'related_on' => $today->subDays(12)->toDateString(), 'details' => 'My child was at school that day, but arrived late because of the bus.']);
$at($today->subDays(8));
$as($admin);
$requests->take($admin, $answered, false);
$requests->resolve($admin, $answered->fresh(), FamilyRequestOutcome::cases()[0], 'Thank you for telling us. We checked the register and corrected it.');
$toTeacher = $ask(3, ['type' => 'conversation', 'topic' => 'report', 'details' => 'Could we talk about how to help with fractions at home?']);
$at($today->subDays(2));
$as($admin);
$requests->assign($toTeacher->fresh(), $math);
$new = $ask(1, ['type' => 'correction', 'topic' => 'profile', 'details' => 'The spelling of my child’s name is not quite right. Could you check it with me?']);

// One teacher away for two days; the first lesson is covered, the others are open
$at($today, '07:15');
$as($admin);
$first = $today->isWeekend() ? $today->next('Monday') : $today;
$absence = TeacherAbsence::create(['teacher_id' => $english->teacher()->first()->id, 'starts_on' => $first->toDateString(), 'ends_on' => $first->toDateString(), 'note' => 'Phoned at 7:00.', 'recorded_by' => $admin->id]);
LessonCover::create(['teacher_absence_id' => $absence->id, 'date' => $first->toDateString(), 'section_id' => $a7->id, 'subject_id' => $subject('English')->id, 'lesson_period_id' => $periods[1]->id, 'teacher_id' => $scienceTeacher->id, 'assigned_by' => $admin->id]);

// A new parent who has not chosen a password yet
$newParent = User::create(['name' => 'Demo New Parent', 'email' => 'new.parent@carebridge.test', 'password' => 'password', 'role' => 'guardian']);
$newParent->forceFill(['must_change_password' => true])->save();
Guardian::create(['user_id' => $newParent->id]);

// Addresses of the pages that shots.mjs opens
$report = fn (string $period) => MonthlyReport::where('student_id', $one->id)->whereHas('examPeriod', fn ($q) => $q->where('name', $period))->firstOrFail();
echo 'seeded '.json_encode([
    'child' => $one->public_id,
    'published' => $report('October 2026')->getRouteKey(),
    'submitted' => $report('November 2026')->getRouteKey(),
    'draft' => MonthlyReport::where('status', 'draft')->firstOrFail()->getRouteKey(),
    'section' => $a7->id,
    'math' => $subject('Mathematics')->id,
    'link' => LinkRequest::where('claimed_student_number', 'S-0002')->firstOrFail()->getRouteKey(),
    'request' => $new->public_id,
    'teacherRequest' => $toTeacher->public_id,
    'absence' => $absence->id,
    'subAdmin' => $user('office.7a')->public_id,
]), "\n";
