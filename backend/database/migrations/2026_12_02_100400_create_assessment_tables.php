<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exam_periods', function (Blueprint $table) {
            $table->id();
            $table->foreignId('academic_year_id')->constrained();
            $table->string('name');                         // e.g. November 2026
            $table->date('starts_on');
            $table->date('ends_on');
            $table->decimal('max_mark', 5, 2)->default(100);
            $table->timestamps();

            $table->unique(['academic_year_id', 'name']);
        });

        Schema::create('assessment_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->constrained();
            $table->foreignId('exam_period_id')->constrained();
            $table->foreignId('subject_id')->constrained();
            $table->decimal('mark', 5, 2);
            // Copied from exam_periods.max_mark when the mark is saved, so the
            // database itself can enforce 0 <= mark <= max_mark.
            $table->decimal('max_mark', 5, 2);
            $table->foreignId('entered_by')->constrained('users');
            $table->timestamps();

            // One result per student, per exam period, per subject.
            $table->unique(['student_id', 'exam_period_id', 'subject_id']);
            $table->index(['exam_period_id', 'subject_id']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE exam_periods ADD CONSTRAINT exam_periods_max_mark_positive CHECK (max_mark > 0)');
            DB::statement('ALTER TABLE exam_periods ADD CONSTRAINT exam_periods_dates_ordered CHECK (starts_on <= ends_on)');
            DB::statement('ALTER TABLE assessment_results ADD CONSTRAINT assessment_results_mark_range CHECK (mark >= 0 AND mark <= max_mark)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('assessment_results');
        Schema::dropIfExists('exam_periods');
    }
};
