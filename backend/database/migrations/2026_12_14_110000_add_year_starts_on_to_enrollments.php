<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A student's current class is their enrollment in the year the Main Admin
 * marked current, or else their latest year that does not start after it
 * (Student::currentEnrollment). enrollments.year_starts_on copies the year's
 * start date, as academic_year_id already copies the section's year, so that
 * rule can be one query. The Enrollment and AcademicYear models keep it in step.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('enrollments', function (Blueprint $table) {
            $table->date('year_starts_on')->nullable();
            $table->index(['student_id', 'year_starts_on']);
        });

        DB::table('enrollments')->update([
            'year_starts_on' => DB::table('academic_years')
                ->whereColumn('academic_years.id', 'enrollments.academic_year_id')
                ->select('starts_on'),
        ]);
    }

    public function down(): void
    {
        Schema::table('enrollments', function (Blueprint $table) {
            $table->dropIndex(['student_id', 'year_starts_on']);
            $table->dropColumn('year_starts_on');
        });
    }
};
