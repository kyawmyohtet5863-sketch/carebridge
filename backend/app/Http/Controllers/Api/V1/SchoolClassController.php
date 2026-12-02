<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SchoolClassRequest;
use App\Http\Resources\SchoolClassResource;
use App\Models\SchoolClass;
use App\Services\AuditLogger;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class SchoolClassController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(): AnonymousResourceCollection
    {
        return SchoolClassResource::collection(SchoolClass::orderBy('grade_level')->get());
    }

    public function store(SchoolClassRequest $request): SchoolClassResource
    {
        $class = DB::transaction(function () use ($request) {
            $class = SchoolClass::create($request->validated());
            $this->audit->created('class', $class);

            return $class;
        });

        return new SchoolClassResource($class);
    }

    public function show(SchoolClass $class): SchoolClassResource
    {
        return new SchoolClassResource($class);
    }

    public function update(SchoolClassRequest $request, SchoolClass $class): SchoolClassResource
    {
        DB::transaction(function () use ($request, $class) {
            $class->update($request->validated());
            $this->audit->updated('class', $class);
        });

        return new SchoolClassResource($class);
    }

    public function destroy(SchoolClass $class): Response
    {
        if ($class->sections()->exists()) {
            abort(409, 'This class has sections and cannot be deleted.');
        }

        DB::transaction(function () use ($class) {
            $class->delete();
            $this->audit->deleted('class', $class);
        });

        return response()->noContent();
    }
}
