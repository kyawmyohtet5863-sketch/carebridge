<?php

use App\Http\Controllers\Api\V1\AcademicYearController;
use App\Http\Controllers\Api\V1\AttendanceController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\GuardianController;
use App\Http\Controllers\Api\V1\MyAssignmentsController;
use App\Http\Controllers\Api\V1\SchoolClassController;
use App\Http\Controllers\Api\V1\SectionController;
use App\Http\Controllers\Api\V1\StudentController;
use App\Http\Controllers\Api\V1\StudentGuardianController;
use App\Http\Controllers\Api\V1\SubjectController;
use App\Http\Controllers\Api\V1\TeacherAssignmentController;
use App\Http\Controllers\Api\V1\TeacherController;
use Illuminate\Support\Facades\Route;

/*
| CareBridge REST API, version 1. All routes are prefixed with /api/v1.
| See docs/API_CONVENTIONS.md.
*/

Route::prefix('v1')->group(function () {
    // Public. Rate limited to slow down password guessing.
    Route::post('auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:10,1');

    // Everything below requires a valid bearer token.
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);

        // Administration: administrators only.
        Route::middleware('role:admin')->group(function () {
            // Academic structure
            Route::apiResource('academic-years', AcademicYearController::class);
            Route::apiResource('classes', SchoolClassController::class);
            Route::apiResource('sections', SectionController::class);
            Route::apiResource('subjects', SubjectController::class);

            // People and the guardian-student links that control what guardians can see
            Route::apiResource('students', StudentController::class);
            Route::apiResource('teachers', TeacherController::class);
            Route::apiResource('guardians', GuardianController::class);
            Route::post('students/{student}/guardians', [StudentGuardianController::class, 'store']);
            Route::delete('students/{student}/guardians/{guardian}', [StudentGuardianController::class, 'destroy']);

            // Who teaches which subject in which section
            Route::apiResource('teacher-assignments', TeacherAssignmentController::class);
        });

        // Attendance: administrators, and teachers for the sections they teach
        // (checked per section in AttendanceService).
        Route::middleware('role:admin,teacher')->group(function () {
            Route::get('attendance', [AttendanceController::class, 'index']);
            Route::post('attendance/bulk', [AttendanceController::class, 'bulk']);
            Route::get('attendance/summary', [AttendanceController::class, 'summary']);
        });

        // Teachers: their own work. The teacher always comes from the token.
        Route::middleware('role:teacher')->prefix('my')->group(function () {
            Route::get('assignments', MyAssignmentsController::class);
        });
    });
});
