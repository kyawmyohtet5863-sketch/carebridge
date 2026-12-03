<?php

namespace Tests\Concerns;

use App\Models\AssessmentResult;
use App\Models\AttendanceRecord;
use App\Models\MonthlyReport;
use App\Models\ReportComment;
use App\Models\Student;
use App\Services\AttendanceService;
use App\Services\ResultsService;

/**
 * Saves send the version each row was loaded with. Tests that are not about
 * conflicts fill in the current version, as a client that just loaded the
 * page would.
 */
trait SendsRecordVersions
{
    /**
     * @param  array<string, mixed>  $payload  a POST /attendance/bulk body
     * @return array<string, mixed>
     */
    protected function withAttendanceVersions(array $payload): array
    {
        foreach ($payload['records'] as $i => $row) {
            if (array_key_exists('version', $row) || ! is_string($row['student_id'] ?? null)) {
                continue;
            }
            $student = Student::where('public_id', $row['student_id'])->first();
            $record = $student
                ? AttendanceRecord::where('student_id', $student->id)->whereDate('attendance_date', $payload['date'])->first()
                : null;
            $payload['records'][$i]['version'] = app(AttendanceService::class)->version($record);
        }

        return $payload;
    }

    /**
     * @param  array<string, mixed>  $payload  a POST /results/bulk body
     * @return array<string, mixed>
     */
    protected function withMarkVersions(array $payload): array
    {
        foreach ($payload['records'] as $i => $row) {
            if (array_key_exists('version', $row) || ! is_string($row['student_id'] ?? null)) {
                continue;
            }
            $student = Student::where('public_id', $row['student_id'])->first();
            $result = $student ? AssessmentResult::where([
                'student_id' => $student->id,
                'exam_period_id' => $payload['exam_period_id'],
                'subject_id' => $payload['subject_id'],
            ])->first() : null;
            $report = $student ? MonthlyReport::where([
                'student_id' => $student->id,
                'exam_period_id' => $payload['exam_period_id'],
            ])->first() : null;
            $comment = $report ? ReportComment::where([
                'monthly_report_id' => $report->id,
                'subject_id' => $payload['subject_id'],
            ])->first() : null;
            $payload['records'][$i]['version'] = app(ResultsService::class)->version($result, $comment);
        }

        return $payload;
    }
}
