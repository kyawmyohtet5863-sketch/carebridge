<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Portfolio sharing (planning report v1.1, section 6: "Portfolio audiences and
 * sharing defaults"): whom an author may share an entry with, and who is
 * ticked in advance. Every change is a new row. The first row is the default:
 * anyone in the student's circle, nobody ticked in advance.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_policies', function (Blueprint $table) {
            $table->id();
            $table->boolean('share_with_guardians');
            $table->boolean('share_with_teachers');
            $table->string('preselect', 10); // none | family | everyone
            $table->string('reason', 500)->nullable(); // only the default has none
            $table->foreignId('created_by')->nullable()->constrained('users');
            $table->timestamps();
        });
        DB::table('portfolio_policies')->insert([
            'share_with_guardians' => true, 'share_with_teachers' => true, 'preselect' => 'none',
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('portfolio_policies');
    }
};
