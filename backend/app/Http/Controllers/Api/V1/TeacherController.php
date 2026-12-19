<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\TeacherRequest;
use App\Http\Resources\TeacherResource;
use App\Models\AssessmentResult;
use App\Models\AttendanceRecord;
use App\Models\ReportComment;
use App\Models\Teacher;
use App\Services\AccessService;
use App\Services\AccountService;
use App\Services\AuditLogger;
use App\Services\SafeDelete;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class TeacherController extends Controller
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AccountService $accounts,
        private readonly AccessService $access,
    ) {}

    /**
     * GET /teachers?q= (a school has few teachers, so this is not paginated).
     * Also open to Sub-admins who assign teachers, to pick from.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        if (! $this->access->canAnywhere($request->user(), Capability::AssignmentsManage)) {
            abort(403, 'You do not have permission to perform this action.');
        }

        $request->validate(['q' => ['sometimes', 'string', 'max:100']]);

        $teachers = Teacher::query()
            ->with('user')
            ->join('users', 'users.id', '=', 'teachers.user_id')
            ->when($request->filled('q'), function ($query) use ($request) {
                $term = '%'.mb_strtolower($request->string('q')).'%';
                $query->where(fn ($q) => $q
                    ->whereRaw('LOWER(users.name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(users.email) LIKE ?', [$term]));
            })
            ->orderBy('users.name')
            ->select('teachers.*')
            ->get();

        return TeacherResource::collection($teachers);
    }

    public function store(TeacherRequest $request): TeacherResource
    {
        $teacher = DB::transaction(function () use ($request) {
            $user = $this->accounts->create(UserRole::Teacher, $request->validated());
            $teacher = Teacher::create(['user_id' => $user->id, 'staff_number' => $request->input('staff_number')]);
            $this->audit->created('user', $user);

            return $teacher;
        });

        return new TeacherResource($teacher->load('user'));
    }

    public function show(Teacher $teacher): TeacherResource
    {
        return new TeacherResource($teacher->load('user'));
    }

    public function update(TeacherRequest $request, Teacher $teacher): TeacherResource
    {
        DB::transaction(function () use ($request, $teacher) {
            $this->accounts->update($teacher->user, $request->validated());
            $this->audit->updated('user', $teacher->user);

            if ($request->has('staff_number')) {
                $teacher->update(['staff_number' => $request->input('staff_number')]);
                $this->audit->updated('teacher', $teacher);
            }
        });

        return new TeacherResource($teacher->load('user'));
    }

    /**
     * A teacher who has assignments or has entered attendance or results must
     * be kept for the record; deactivate them instead.
     */
    public function destroy(Teacher $teacher): Response
    {
        $hasHistory = $teacher->assignments()->exists()
            || AttendanceRecord::where('recorded_by', $teacher->user_id)->exists()
            || AssessmentResult::where('entered_by', $teacher->user_id)->exists()
            || ReportComment::where('author_id', $teacher->user_id)->exists();

        if ($hasHistory) {
            abort(409, 'This teacher has assignments, attendance, results, or report comments. Deactivate the account instead of deleting.');
        }

        SafeDelete::run(function () use ($teacher) {
            $user = $teacher->user;
            $user->tokens()->delete();
            $user->delete(); // cascades to teachers
            $this->audit->deleted('user', $user);
        }, 'This teacher has portfolio entries, support goals or other records. Deactivate the account instead of deleting.');

        return response()->noContent();
    }
}
