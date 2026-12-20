<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** A lesson of an absent teacher may be cancelled instead of covered: lesson_covers without a teacher. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lesson_covers', function (Blueprint $table) {
            $table->foreignId('teacher_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        DB::table('lesson_covers')->whereNull('teacher_id')->delete();
        Schema::table('lesson_covers', function (Blueprint $table) {
            $table->foreignId('teacher_id')->nullable(false)->change();
        });
    }
};
