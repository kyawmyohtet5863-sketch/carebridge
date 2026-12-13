<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Grade bands per exam period (planning report v1.1, section 6: "version by
 * period"). Null: the school uses marks only, which is the default. No grade
 * scheme is built in; each school defines its own.
 *
 * [{ "grade": "A", "min_percent": 80, "meaning": "Excellent" }, ...], highest first.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('exam_periods', function (Blueprint $table) {
            $table->json('grade_bands')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('exam_periods', function (Blueprint $table) {
            $table->dropColumn('grade_bands');
        });
    }
};
