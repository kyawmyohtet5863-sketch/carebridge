<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Correction history for attendance and marks (planning report v1.1,
 * section 5: "Later corrections preserve prior value, reason, actor and time").
 *
 * Rows are found by the record's natural key (student + date, or student +
 * exam period + subject), so history survives a mark being removed and
 * entered again. Rows are only ever added.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('record_changes', function (Blueprint $table) {
            $table->id();
            $table->string('kind', 20);                     // attendance | mark
            $table->foreignId('student_id')->constrained();
            $table->foreignId('section_id')->constrained();
            $table->date('attendance_date')->nullable();     // attendance
            $table->foreignId('exam_period_id')->nullable()->constrained(); // mark
            $table->foreignId('subject_id')->nullable()->constrained();     // mark
            $table->json('old_values')->nullable();          // null: first entry
            $table->json('new_values')->nullable();          // null: removed
            $table->text('reason')->nullable();
            $table->foreignId('changed_by')->constrained('users');
            $table->timestamp('created_at');

            $table->index(['kind', 'student_id', 'attendance_date']);
            $table->index(['kind', 'student_id', 'exam_period_id', 'subject_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('record_changes');
    }
};
