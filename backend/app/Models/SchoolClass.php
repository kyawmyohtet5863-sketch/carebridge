<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A grade such as "Grade 7". Named SchoolClass because `class` is a reserved word in PHP.
 */
#[Fillable(['name', 'grade_level'])]
class SchoolClass extends Model
{
    protected $table = 'classes';

    /** @return HasMany<Section, $this> */
    public function sections(): HasMany
    {
        return $this->hasMany(Section::class, 'class_id');
    }
}
