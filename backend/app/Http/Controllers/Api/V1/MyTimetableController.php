<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicYear;
use App\Models\TeacherAbsence;
use App\Services\LessonCovers;
use App\Services\SchoolClock;
use App\Services\Timetable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /my/timetable: the signed-in teacher's own lessons in the year in
 * effect, the lessons they cover from today on, and the days they are
 * recorded as away. The teacher always comes from the token.
 */
class MyTimetableController extends Controller
{
    public function __invoke(Request $request, Timetable $timetable, SchoolClock $clock, LessonCovers $covers): JsonResponse
    {
        $teacher = $request->user()->teacher;
        if (! $teacher) {
            abort(403, 'This account has no teacher profile.');
        }
        $yearId = AcademicYear::inEffect()?->id;

        return response()->json(['data' => [
            'today' => $clock->today()->dayOfWeekIso,
            'weekdays' => $timetable->weekdays(),
            'periods' => $timetable->periods(),
            'lessons' => $timetable->present($timetable->lessons(fn ($q) => $q
                ->whereHas('assignment', fn ($a) => $a->where('teacher_id', $teacher->id)->where('is_active', true))
                ->where('sections.academic_year_id', $yearId))),
            'covers' => $covers->of($teacher, $clock->today()),
            'absences' => TeacherAbsence::query()
                ->where('teacher_id', $teacher->id)
                ->whereDate('ends_on', '>=', $clock->today()->toDateString())
                ->orderBy('starts_on')
                ->get()
                ->map(fn (TeacherAbsence $a) => ['starts_on' => $a->starts_on->toDateString(), 'ends_on' => $a->ends_on->toDateString()]),
        ]]);
    }
}
