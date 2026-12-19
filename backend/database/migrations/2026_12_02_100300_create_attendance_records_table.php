<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->constrained();
            $table->foreignId('section_id')->constrained();
            $table->date('attendance_date');
            $table->enum('status', ['present', 'absent', 'late', 'leave']);
            $table->string('remarks')->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();

            // One attendance record per student per school day.
            $table->unique(['student_id', 'attendance_date']);
            $table->index(['section_id', 'attendance_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_records');
    }
};
