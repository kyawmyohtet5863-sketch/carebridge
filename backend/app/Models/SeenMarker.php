<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** When a user last looked at a list (see SeenMarkers). */
class SeenMarker extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['seen_at' => 'datetime'];
    }
}
