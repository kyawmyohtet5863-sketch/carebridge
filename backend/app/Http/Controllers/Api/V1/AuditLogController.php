<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\AcademicYear;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\Enrollment;
use App\Models\ExamPeriod;
use App\Models\Guardian;
use App\Models\GuardianLink;
use App\Models\LessonPeriod;
use App\Models\LinkRequest;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\SchoolClass;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAbsence;
use App\Models\TeacherAssignment;
use App\Models\User;
use App\Services\AccessService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * GET /api/v1/audit-log?category=&page=
 *
 * Governance events (planning report v1.1, sections 3 and 4: "Settings and
 * audit: inspect relevant changes"). Newest first, 25 a page.
 *
 * The Main Admin reads every category. A Sub-admin with `audit.read` (a
 * school-wide grant: "an explicit limited grant") reads school setup and
 * reports only. Accounts and access stay with the Main Admin, who alone
 * delegates; family links stay out because link requests carry the
 * verification evidence, which is not shown broadly (section 6). Asking for
 * a category one may not read is a 403.
 *
 * Only the kinds of event listed below. Everything else stays out on purpose:
 * portfolio entries are private to their author, with no administrator
 * override; attendance, marks and comments have their own history on their
 * pages; family requests and support goals are read where they are handled.
 * Addresses and browsers are kept in the table but not shown.
 */
class AuditLogController extends Controller
{
    /** Category => action patterns; `type.*` means every action on that type. */
    private const CATEGORIES = [
        'accounts' => ['user.*', 'teacher.*', 'guardian.*', 'access_grant.*'],
        'families' => ['guardian_link_request.*', 'guardian_link.*'],
        'school' => [
            'academic_year.*', 'class.*', 'section.*', 'subject.*', 'exam_period.*', 'teacher_assignment.*',
            'lesson_period.*', 'timetable.*', 'teacher_absence.*', 'lesson_cover.*', 'student.*', 'enrollment.*', 'school_setting.*', 'school_closure.*', 'branding.*', 'publication_policy.*', 'portfolio_policy.*',
        ],
        'reports' => [
            'monthly_report.submitted', 'monthly_report.returned', 'monthly_report.reopened',
            'monthly_report.published', 'report_publication.exported',
        ],
    ];

    /** What a Sub-admin with `audit.read` may read. */
    private const LIMITED = ['school', 'reports'];

    public function __construct(private readonly AccessService $access) {}

    public function __invoke(Request $request): JsonResponse
    {
        $readable = $this->readable($request->user());
        $request->validate([
            'category' => ['sometimes', Rule::in(['all', ...array_keys(self::CATEGORIES)])],
        ]);
        $category = $request->input('category', 'all');
        if ($category !== 'all' && ! in_array($category, $readable, true)) {
            abort(403, 'You do not have permission to read this part of the change history.');
        }
        $chosen = $category === 'all' ? $readable : [$category];
        $patterns = array_merge(...array_map(fn (string $c) => self::CATEGORIES[$c], $chosen));

        $page = AuditLog::query()
            ->with('user')
            ->where(fn (Builder $q) => $this->matching($q, $patterns))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(25)
            ->withQueryString();

        $page->getCollection()->loadMorph('auditable', [
            Section::class => ['schoolClass', 'academicYear'],
            Teacher::class => ['user'],
            Guardian::class => ['user'],
            TeacherAssignment::class => ['teacher.user', 'subject', 'section.schoolClass'],
            AccessGrant::class => ['user'],
            GuardianLink::class => ['guardian.user', 'student'],
            MonthlyReport::class => ['student', 'examPeriod'],
            ReportPublication::class => ['report.student', 'report.examPeriod'],
            Enrollment::class => ['student'],
        ]);

        return response()->json([
            'data' => $page->getCollection()->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'at' => $log->created_at->toIso8601String(),
                'action' => $log->action,
                'category' => $this->categoryOf($log->action),
                'actor' => $log->user ? ['name' => $log->user->name, 'role' => $log->user->role->value] : null,
                'record' => $this->describe($log),
                'old_values' => $log->old_values,
                'new_values' => $log->new_values,
            ])->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'categories' => $readable,
            ],
        ]);
    }

    /**
     * Categories the user may read; 403 when none.
     *
     * @return list<string>
     */
    private function readable(User $user): array
    {
        if ($user->role === UserRole::MainAdmin && $user->is_active) {
            return array_keys(self::CATEGORIES);
        }
        if ($this->access->can($user, Capability::AuditRead)) {
            return self::LIMITED;
        }
        abort(403, 'You do not have permission to read the change history.');
    }

    /** @param list<string> $patterns */
    private function matching(Builder $query, array $patterns): void
    {
        foreach ($patterns as $pattern) {
            str_ends_with($pattern, '.*')
                ? $query->orWhere('action', 'like', substr($pattern, 0, -1).'%')
                : $query->orWhere('action', $pattern);
        }
    }

    private function categoryOf(string $action): ?string
    {
        foreach (self::CATEGORIES as $category => $patterns) {
            foreach ($patterns as $pattern) {
                if ($pattern === $action || (str_ends_with($pattern, '.*') && str_starts_with($action, substr($pattern, 0, -1)))) {
                    return $category;
                }
            }
        }

        return null;
    }

    /** Which record changed, in words. A deleted record keeps the name it had, when it had one. */
    private function describe(AuditLog $log): ?string
    {
        $record = $log->auditable;
        if (! $record instanceof Model) {
            $name = $log->old_values['name'] ?? $log->old_values['teacher'] ?? null;

            return is_string($name) ? $name : null;
        }

        return match (true) {
            $record instanceof Student => "{$record->name} ({$record->student_number})",
            $record instanceof User, $record instanceof Subject, $record instanceof SchoolClass,
            $record instanceof AcademicYear, $record instanceof ExamPeriod, $record instanceof LessonPeriod => $record->name,
            $record instanceof Teacher, $record instanceof Guardian => $record->user?->name,
            $record instanceof TeacherAbsence => $record->teacher?->user?->name,
            $record instanceof Section => $this->section($record),
            $record instanceof TeacherAssignment => implode(' · ', array_filter([
                $record->teacher?->user?->name, $record->subject?->name,
                $record->section ? $record->section->schoolClass?->name.' '.$record->section->name : null,
            ])),
            $record instanceof AccessGrant => $record->user?->name,
            $record instanceof GuardianLink => $record->guardian?->user?->name.' → '.$record->student?->name,
            $record instanceof LinkRequest => $record->student_name,
            $record instanceof MonthlyReport => $record->student?->name.' · '.$record->examPeriod?->name,
            $record instanceof ReportPublication => $record->report?->student?->name.' · '.$record->report?->examPeriod?->name,
            $record instanceof Enrollment => $record->student?->name,
            default => null,
        };
    }

    private function section(Section $section): string
    {
        return "{$section->schoolClass?->name} {$section->name} ({$section->academicYear?->name})";
    }
}
