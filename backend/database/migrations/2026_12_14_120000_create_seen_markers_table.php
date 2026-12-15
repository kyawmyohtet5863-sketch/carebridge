<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * When a person last looked at a list, so the family overview can say what
 * is new (planning report v1.1, section 3, Family: "see newly published
 * information"). Keys: "requests" (their family requests) and
 * "portfolio:{student uuid}" (a child's growth portfolio).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('seen_markers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('key', 80);
            $table->timestamp('seen_at');

            $table->unique(['user_id', 'key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('seen_markers');
    }
};
