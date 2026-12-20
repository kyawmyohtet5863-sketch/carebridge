<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\TeacherToday;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /my/today: the signed-in teacher's unfinished work, from their own
 * active assignments only (TeacherToday).
 */
class MyTodayController extends Controller
{
    public function __invoke(Request $request, TeacherToday $today): JsonResponse
    {
        $teacher = $request->user()->teacher;
        if (! $teacher) {
            abort(403, 'This account has no teacher profile.');
        }

        return response()->json(['data' => $today->for($teacher)]);
    }
}
